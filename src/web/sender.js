import QRCode from 'qrcode';
import { encodeFrame, toHex } from '../shared/frame.js';
import { MAX_FILE_BYTES } from '../shared/payload.js';
import { formatSize } from './presentation.js';

const byId = id => document.getElementById(id);
const drop = byId('drop-zone');
const input = byId('source-file');
const well = byId('qr-well');
const canvas = byId('qr-canvas');
const back = byId('qr-back');
const previous = byId('previous-frame');
const next = byId('next-frame');
const jump = byId('frame-number');
const jumpButton = byId('jump-button');
const autoButton = byId('auto-advance');
const interval = byId('auto-interval');
const message = byId('send-message');
const context = canvas.getContext('2d');

let data = null;
let current = 1;
let prefetch;
let autoAdvance = false;
let autoTimer;
const matrixCache = new Map();

function status(label, tone) {
  byId('send-state').textContent = label;
  byId('send-light').dataset.tone = tone;
}

function showError(text) {
  message.textContent = text;
  message.toggleAttribute('data-error', Boolean(text));
  message.hidden = !text;
}

function compress(file) {
  const source = byId('worker-source').textContent;
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
  let worker;
  return new Promise((resolve, reject) => {
    worker = new Worker(url);
    worker.onmessage = ({ data: result }) => {
      if (result.error) reject(new Error(result.error));
      else resolve(result);
    };
    worker.onerror = event => {
      console.error(event.message);
      reject(new Error('圧縮を開始できません。このHTMLを Edge または Chrome で開いてください'));
    };
    worker.onmessageerror = () => reject(new Error('圧縮結果を読み込めませんでした'));
    worker.postMessage(file);
  }).finally(() => {
    worker?.terminate();
    URL.revokeObjectURL(url);
  });
}

function matrixFor(number) {
  if (matrixCache.has(number)) return matrixCache.get(number);
  const frame = encodeFrame(data.archive, data.session, data.digest, number);
  const qr = QRCode.create([{ data: frame, mode: 'byte' }], { errorCorrectionLevel: 'M' });
  if (matrixCache.size >= 8) matrixCache.delete(matrixCache.keys().next().value);
  matrixCache.set(number, qr.modules);
  return qr.modules;
}

function fitCanvas() {
  if (!data) return;
  const modules = matrixFor(current).size + 8;
  const available = Math.min(well.clientWidth, well.clientHeight) - 24;
  const pixelRatio = window.devicePixelRatio;
  const scale = Math.max(1, Math.floor(available * pixelRatio / modules));
  canvas.style.width = `${modules * scale / pixelRatio}px`;
  canvas.style.height = canvas.style.width;
}

function draw() {
  const { size, data: cells } = matrixFor(current);
  const quiet = 4;
  const scale = 8;
  const pixels = (size + 2 * quiet) * scale;
  if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, pixels, pixels);
  context.fillStyle = '#000';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (cells[y * size + x]) context.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    }
  }
  canvas.setAttribute('aria-label', `転送用QRコード ${current} / ${data.total}`);
  fitCanvas();
}

function syncControls() {
  byId('current-frame').textContent = data ? current : '—';
  byId('total-frames').textContent = data?.total ?? '—';
  byId('qr-idle').hidden = Boolean(data);
  back.hidden = !data;
  back.toggleAttribute('data-first', current === 1);
  back.setAttribute('aria-disabled', String(current === 1));
  back.tabIndex = current === 1 ? -1 : 0;
  back.title = current > 1 ? '前へ戻る' : '';
  previous.disabled = !data || current === 1;
  autoButton.disabled = next.disabled = !data || current === data.total;
  jump.disabled = jumpButton.disabled = !data;
  jump.max = data?.total ?? 1;
  jump.value = data ? current : '';
}

function scheduleAutoAdvance() {
  clearTimeout(autoTimer);
  if (autoAdvance && !document.hidden && interval.validity.valid) {
    autoTimer = setTimeout(() => go(current + 1, true), interval.valueAsNumber);
  }
}

function setAutoAdvance(enabled) {
  autoAdvance = enabled;
  autoButton.setAttribute('aria-pressed', String(enabled));
  byId('auto-state').textContent = enabled ? 'オン' : 'オフ';
  scheduleAutoAdvance();
}

function go(number, automatic = false) {
  if (!data || !Number.isInteger(number) || number < 1 || number > data.total || number === current) return;
  current = number;
  draw();
  syncControls();
  queueNeighbors();
  if (automatic && current < data.total) scheduleAutoAdvance();
  else setAutoAdvance(false);
}

function queueNeighbors() {
  clearTimeout(prefetch);
  prefetch = setTimeout(() => {
    if (!data) return;
    if (current < data.total) matrixFor(current + 1);
    if (current > 1) matrixFor(current - 1);
  }, 30);
}

async function selectFiles(files) {
  if (input.disabled || !files.length) return;
  if (files.length !== 1) return showError('一度に送信できるファイルは1つです');
  const [file] = files;
  if (file.size > MAX_FILE_BYTES) return showError('元ファイルは32 MiBまでです');

  input.disabled = true;
  setAutoAdvance(false);
  data = null;
  current = 1;
  matrixCache.clear();
  syncControls();
  showError('');
  byId('file-facts').hidden = false;
  byId('file-name').textContent = file.name;
  byId('original-size').textContent = formatSize(file.size);
  byId('archive-size').textContent = '—';
  byId('session-label').textContent = '—';
  status('圧縮中', 'active');

  try {
    data = await compress(file);
    draw();
    syncControls();
    queueNeighbors();
    byId('archive-size').textContent = formatSize(data.archive.length);
    const session = toHex(data.session);
    const label = byId('session-label');
    label.textContent = session.slice(0, 8);
    label.title = session;
    status('表示中', 'active');
  } catch (error) {
    data = null;
    syncControls();
    status('ファイル待ち', 'idle');
    showError(error.message);
  } finally {
    input.disabled = false;
  }
}

input.addEventListener('change', () => {
  const files = Array.from(input.files);
  input.value = '';
  void selectFiles(files);
});

for (const eventName of ['dragover', 'drop']) {
  window.addEventListener(eventName, event => {
    if (event.dataTransfer.types.includes('Files')) event.preventDefault();
  });
}
drop.addEventListener('dragover', event => {
  if (event.dataTransfer.types.includes('Files') && !input.disabled) {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    drop.setAttribute('data-dragging', '');
  }
});
drop.addEventListener('dragleave', event => {
  if (!drop.contains(event.relatedTarget)) drop.removeAttribute('data-dragging');
});
drop.addEventListener('drop', event => {
  event.preventDefault();
  drop.removeAttribute('data-dragging');
  void selectFiles(Array.from(event.dataTransfer.files));
});

back.addEventListener('click', () => go(current - 1));
previous.addEventListener('click', () => go(current - 1));
next.addEventListener('click', () => go(current + 1));
autoButton.addEventListener('click', () => {
  if (autoAdvance || interval.reportValidity()) setAutoAdvance(!autoAdvance);
});
interval.addEventListener('input', scheduleAutoAdvance);
interval.addEventListener('change', () => {
  if (autoAdvance && !interval.reportValidity()) setAutoAdvance(false);
});
document.addEventListener('visibilitychange', scheduleAutoAdvance);
jump.addEventListener('input', () => setAutoAdvance(false));
byId('jump-form').addEventListener('submit', event => {
  event.preventDefault();
  go(jump.valueAsNumber);
});
document.addEventListener('keydown', event => {
  if (!data || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
  if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
    event.preventDefault();
    go(current + (event.key === 'ArrowRight' ? 1 : -1));
  }
});
new ResizeObserver(fitCanvas).observe(well);
