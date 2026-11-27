import { decodeFrame, missingRanges } from '../shared/frame.js';
import { configureDownload, requestJson } from './api.js';

const byId = id => document.getElementById(id);
const video = byId('camera');
const cameraWindow = byId('camera-window');
const cameraDisplay = byId('camera-display');
const toggle = byId('camera-toggle');
const retryButton = byId('retry');
const resetButton = byId('reset-session');
const scanSize = 800;
const canvas = document.createElement('canvas');
canvas.width = canvas.height = scanSize;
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
  updateCamera(label);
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
    return;
  }
  if (!transfer) {
    transfer = {
      session: frame.session, frameVersion: frame.frameVersion, total: frame.total, sha256: frame.sha256,
      received: new Set(), pending: new Map(), file: null,
    };
  }
  const model = transfer;
  if (model.file || model.restoring || model.deleted) return;
  if (frame.session !== model.session || frame.frameVersion !== model.frameVersion ||
      frame.sha256 !== model.sha256) {
    if (!model.failed && !model.pending.size) {
      progressText('別セッションのQR');
    }
    return;
  }
  if (model.received.has(frame.number) || model.pending.has(frame.number)) return;
  model.pending.set(frame.number, bytes);
  signalRead(frame);
  if (!model.failed) progressText('保存中');
  render(model);
  void flush(model);
}

function scan(current) {
  if (camera !== current) return;
  const size = Math.min(video.videoWidth, video.videoHeight);
  if (!size || video.readyState < 2 || document.hidden) {
    current.timer = setTimeout(() => scan(current), 120);
    return;
  }
  const x = (video.videoWidth - size) / 2;
  const y = (video.videoHeight - size) / 2;
  context.drawImage(video, x, y, size, size, 0, 0, scanSize, scanSize);
  const { data } = context.getImageData(0, 0, scanSize, scanSize);
  current.decoder.postMessage({ pixels: data.buffer, size: scanSize }, [data.buffer]);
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
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false, video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 }, height: { ideal: 1280 },
      },
    });
    if (attempt !== startAttempt) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    const current = { stream };
    camera = current;
    video.muted = true;
    video.srcObject = stream;
    video.hidden = false;
    await video.play();
    if (camera !== current) return;
    current.decoder = new Worker('/assets/scanner.worker.js');
    current.decoder.onmessage = ({ data }) => {
      if (camera !== current) return;
      if (data) handleScan(data);
      if (camera === current) current.timer = setTimeout(() => scan(current), 90);
    };
    current.decoder.onerror = () => {
      if (camera === current) stopCamera('読取エラー');
    };
    for (const track of stream.getVideoTracks()) {
      track.addEventListener('ended', () => {
        if (camera === current) stopCamera('カメラ切断');
      });
    }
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
