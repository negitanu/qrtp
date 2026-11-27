import { decodeFrame, missingRanges } from '../shared/frame.js';
import { configureDownload, requestJson } from './api.js';

const byId = id => document.getElementById(id);
const video = byId('camera');
const cameraWindow = byId('camera-window');
const cameraDisplay = byId('camera-display');
const toggle = byId('camera-toggle');
const zoomControls = byId('camera-zoom');
const zoomOut = byId('zoom-out');
const zoomIn = byId('zoom-in');
const retryButton = byId('retry');
const resetButton = byId('reset-session');
const fastScanSize = 800;
const detailedScanSize = 1440;
const zoomLevels = [1, 1.25, 1.5, 2, 2.5, 3];
const canvas = document.createElement('canvas');
const context = canvas.getContext('2d', { willReadFrequently: true });

let camera = null;
let startAttempt = 0;
let audio;
let transfer = null;
let flashTimer;

function updateCamera(label, running = false) {
  byId('camera-state').textContent = label;
  byId('camera-light').dataset.tone = running ? 'active' : 'idle';
  cameraWindow.toggleAttribute('data-running', running);
  toggle.textContent = running ? 'カメラを停止' : 'カメラを開始';
  toggle.disabled = false;
}

function stopCamera(label = '停止中') {
  startAttempt++;
  if (camera) {
    clearTimeout(camera.timer);
    camera.decoder?.terminate();
    camera.stream.getTracks().forEach(track => track.stop());
    camera = null;
  }
  video.srcObject = null;
  video.hidden = true;
  updateZoomControls();
  updateCamera(label);
}

function updateZoomControls(current) {
  zoomControls.hidden = !current;
  zoomOut.disabled = !current || current.zooming || current.zoomIndex === 0;
  zoomIn.disabled = !current || current.zooming || current.zoomIndex === zoomLevels.length - 1;
  const cropZoom = current?.cropZoom ?? 1;
  const factor = current ? cropZoom * current.nativeZoom / current.baseZoom : 1;
  byId('zoom-value').textContent = `${Number(factor.toFixed(2))}×`;
  video.style.setProperty('--camera-zoom', cropZoom);
}

async function adjustZoom(direction) {
  const current = camera;
  if (!current?.decoder || current.zooming) return;
  const index = current.zoomIndex + direction;
  if (index < 0 || index >= zoomLevels.length) return;
  const factor = zoomLevels[index];
  const { track, zoomRange, baseZoom } = current;
  if (zoomRange) {
    const { min, max, step } = zoomRange;
    const target = Math.min(baseZoom * factor, max);
    const snapped = step > 0 ? min + Math.floor((target - min) / step + 1e-8) * step : target;
    const zoom = Math.max(baseZoom, Number(snapped.toFixed(6)));
    if (zoom !== current.nativeZoom) {
      current.zooming = true;
      updateZoomControls(current);
      try {
        await track.applyConstraints({ ...track.getConstraints(), zoom: { exact: zoom } });
      } catch {
        // Keep the actual track zoom and make up the difference by cropping.
      }
      if (camera !== current) return;
      current.nativeZoom = track.getSettings().zoom || baseZoom;
      current.zooming = false;
    }
  }
  current.zoomIndex = index;
  current.cropZoom = Math.max(1, factor * baseZoom / current.nativeZoom);
  updateZoomControls(current);
}

function enableAudio() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (Audio) {
    try {
      audio ??= new Audio();
      void audio.resume().catch(() => {});
    } catch {
      // Visual feedback remains available.
    }
  }
}

function signalRead(frame) {
  byId('last-frame').textContent = `${frame.number} / ${frame.total}`;
  clearTimeout(flashTimer);
  cameraWindow.removeAttribute('data-flash');
  void cameraWindow.offsetWidth;
  cameraWindow.setAttribute('data-flash', '');
  flashTimer = setTimeout(() => cameraWindow.removeAttribute('data-flash'), 260);
  navigator.vibrate?.(35);
  if (audio?.state === 'running') {
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.frequency.value = 740;
    gain.gain.value = .075;
    gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .09);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start();
    oscillator.stop(audio.currentTime + .09);
  }
}

function progressText(text, error = false) {
  const label = byId('receive-status');
  label.textContent = text;
  label.toggleAttribute('data-error', error);
}

function render(model) {
  const meter = byId('receive-meter');
  meter.max = model?.total ?? 1;
  meter.value = model?.received.size ?? 0;
  byId('received-count').textContent = meter.value;
  byId('received-total').textContent = model?.total ?? '—';

  const session = byId('receive-session');
  session.textContent = model?.session.slice(0, 8) ?? '—';
  session.title = model?.session ?? '';
  const missing = model ? missingRanges(model.total, model.received) : [];
  byId('missing-frames').textContent = model ? missing.join(', ') || 'なし' : '—';
  resetButton.hidden = !model;
  resetButton.disabled = Boolean(model?.restoring);
  retryButton.hidden = !model?.failed || model.deleted;
  cameraDisplay.hidden = Boolean(model?.file);
  byId('completed').hidden = !model?.file;
  if (model?.file) {
    byId('restored-name').textContent = model.file.name;
    configureDownload(byId('download-file'), model.file);
  }
}

function showComplete(model, file) {
  model.file = file;
  model.pending.clear();
  model.received = new Set(Array.from({ length: model.total }, (_, index) => index + 1));
  progressText('復元完了');
  stopCamera('復元完了');
  render(model);
}

function showTransferError(model, error, prefix) {
  model.failed = true;
  model.deleted = error.status === 410;
  progressText(model.deleted
    ? 'セッション削除済み · 送信側でファイルを選び直す'
    : `${prefix} · ${error.message}`, true);
}

async function restore(model) {
  model.restoring = true;
  render(model);
  progressText('復元中');
  try {
    const file = await requestJson(`/api/sessions/${model.session}/decode`, { method: 'POST' }, 65_000);
    if (transfer === model) showComplete(model, file);
  } catch (error) {
    if (transfer === model) {
      showTransferError(model, error, '復元失敗');
    }
  } finally {
    model.restoring = false;
    if (transfer === model) render(model);
  }
}

async function postChunk(model, bytes) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await requestJson('/api/chunks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: bytes,
      });
    } catch (error) {
      const transient = error.status === 0 || error.status === 429 || error.status >= 500;
      if (!transient || attempt === 2 || transfer !== model) throw error;
      progressText('再接続中');
      await new Promise(resolve => setTimeout(resolve, 400 * (2 ** attempt)));
      if (transfer !== model) throw error;
    }
  }
}

async function flush(model) {
  if (model.flushing || model.failed || model.file) return;
  model.flushing = true;
  try {
    while (model.pending.size && transfer === model) {
      const [number, bytes] = model.pending.entries().next().value;
      const result = await postChunk(model, bytes);
      if (transfer !== model) return;
      model.received = new Set(result.received);
      for (const accepted of model.received) model.pending.delete(accepted);
      model.pending.delete(number);
      if (result.file) return showComplete(model, result.file);
      progressText(model.pending.size ? '保存中' : '次のQR待ち');
      render(model);
    }
    if (transfer === model && model.received.size === model.total) await restore(model);
  } catch (error) {
    if (transfer === model) {
      showTransferError(model, error, '保存失敗');
      render(model);
    }
  } finally {
    model.flushing = false;
  }
}

function handleScan(bytes) {
  let frame;
  try {
    frame = decodeFrame(bytes);
  } catch {
    return false;
  }
  if (!transfer) {
    transfer = {
      session: frame.session, frameVersion: frame.frameVersion, qrVersion: frame.qrVersion,
      total: frame.total, sha256: frame.sha256,
      received: new Set(), pending: new Map(), file: null,
    };
  }
  const model = transfer;
  if (model.file || model.restoring || model.deleted) return true;
  if (frame.session !== model.session || frame.frameVersion !== model.frameVersion ||
      frame.qrVersion !== model.qrVersion || frame.total !== model.total || frame.sha256 !== model.sha256) {
    if (!model.failed && !model.pending.size) {
      progressText('別セッションのQR');
    }
    return true;
  }
  if (model.received.has(frame.number) || model.pending.has(frame.number)) return true;
  model.pending.set(frame.number, bytes);
  signalRead(frame);
  if (!model.failed) progressText('保存中');
  render(model);
  void flush(model);
  return true;
}

function scan(current, detailed = false) {
  if (camera !== current) return;
  const { videoWidth: width, videoHeight: height } = video;
  if (!width || !height || video.readyState < 2 || document.hidden || current.zooming) {
    current.timer = setTimeout(() => scan(current, detailed), 120);
    return;
  }
  // A square object-fit: cover preview shows the central square of the camera image.
  const crop = Math.max(1, Math.floor(Math.min(width, height) / current.cropZoom));
  const size = Math.min(crop, detailed ? detailedScanSize : fastScanSize);
  if (canvas.width !== size || canvas.height !== size) {
    canvas.width = canvas.height = size;
    context.imageSmoothingQuality = 'high';
  }
  const x = Math.floor((width - crop) / 2);
  const y = Math.floor((height - crop) / 2);
  context.drawImage(video, x, y, crop, crop, 0, 0, size, size);
  const { data } = context.getImageData(0, 0, size, size);
  current.detailed = detailed;
  current.canScanLarger = crop > fastScanSize;
  current.decoder.postMessage({ pixels: data.buffer, size }, [data.buffer]);
}

async function openCamera() {
  const media = navigator.mediaDevices;
  const video = {
    facingMode: { ideal: 'environment' },
    width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 },
  };
  if (media.getSupportedConstraints?.().zoom) {
    try {
      return await media.getUserMedia({ audio: false, video: { ...video, zoom: true } });
    } catch (error) {
      if (error.name !== 'NotAllowedError' && error.name !== 'OverconstrainedError') throw error;
    }
  }
  return media.getUserMedia({ audio: false, video });
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    updateCamera('HTTPSが必要');
    return;
  }
  enableAudio();
  const attempt = ++startAttempt;
  toggle.disabled = true;
  byId('camera-state').textContent = 'カメラ許可待ち';
  try {
    const stream = await openCamera();
    if (attempt !== startAttempt) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const [track] = stream.getVideoTracks();
    const capabilities = track.getCapabilities?.();
    const range = capabilities?.zoom;
    const baseZoom = track.getSettings().zoom;
    const zoomRange = range?.min > 0 && range.max > range.min && baseZoom > 0 ? range : null;
    const initialZoom = zoomRange ? baseZoom : 1;
    const current = { stream, track, zoomRange, baseZoom: initialZoom, nativeZoom: initialZoom, zoomIndex: 0, cropZoom: 1 };
    camera = current;
    video.muted = true;
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    if (camera !== current) return;
    if (capabilities?.focusMode?.includes('continuous')) {
      await track.applyConstraints({ ...track.getConstraints(), focusMode: { ideal: 'continuous' } }).catch(() => {});
      if (camera !== current) return;
    }
    current.decoder = new Worker('/assets/scanner.worker.js');
    current.decoder.onmessage = ({ data }) => {
      if (camera !== current) return;
      const found = data && handleScan(data);
      if (camera !== current) return;
      const detailed = !found && !current.detailed && current.canScanLarger;
      current.timer = setTimeout(() => scan(current, detailed), detailed ? 0 : 70);
    };
    current.decoder.onerror = () => {
      if (camera === current) stopCamera('読取エラー');
    };
    track.addEventListener('ended', () => {
      if (camera === current) stopCamera('カメラ切断');
    });
    updateZoomControls(current);
    updateCamera('読み取り中', true);
    scan(current);
  } catch (error) {
    if (attempt !== startAttempt) return;
    stopCamera(!camera && error.name === 'NotAllowedError'
      ? 'カメラの許可が必要'
      : 'カメラ起動失敗');
  }
}

toggle.addEventListener('click', () => {
  if (camera) {
    stopCamera();
    return;
  }
  void startCamera();
});
zoomOut.addEventListener('click', () => void adjustZoom(-1));
zoomIn.addEventListener('click', () => void adjustZoom(1));

function resetSession() {
  transfer = null;
  byId('last-frame').textContent = '';
  progressText('QR待ち');
  render(null);
}

resetButton.addEventListener('click', () => {
  resetSession();
  toggle.focus();
});
retryButton.addEventListener('click', () => {
  if (!transfer || transfer.deleted) return;
  transfer.failed = false;
  progressText('再試行中');
  render(transfer);
  void flush(transfer);
});
window.addEventListener('pagehide', () => stopCamera());
