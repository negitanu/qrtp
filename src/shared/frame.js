export const HEADER_BYTES = 72;
export const MAX_FRAMES = 8192;
export const LEGACY_FRAME_VERSION = 1;
export const FRAME_VERSION = 2;
export const FIXED_QR_FRAME_VERSION = 3;
export const MIN_QR_VERSION = 5; // Version 4 cannot hold the header in Byte Mode at level M.
export const MAX_QR_VERSION = 40;
// Model 2 Byte Mode at level M, starting with version 5.
// https://www.qrcode.com/en/about/version.html
const qrCapacities = [
  84, 106, 122, 152, 180, 213, 251, 287, 331, 362, 412, 450,
  504, 560, 624, 666, 711, 779, 857, 911, 997, 1059, 1125, 1190,
  1264, 1370, 1452, 1538, 1628, 1722, 1809, 1911, 1989, 2099, 2213, 2331,
];
export const MAX_FRAME_BYTES = qrCapacities.at(-1);
export const MAX_FRAME_PAYLOAD_BYTES = MAX_FRAME_BYTES - HEADER_BYTES;
export const MAX_ARCHIVE_BYTES = MAX_FRAME_PAYLOAD_BYTES * MAX_FRAMES;

const MAGIC = 0x51525450; // QRTP
const LEGACY_CHUNK_BYTES = 352;
function payloadLimit(frameVersion, qrVersion) {
  if (frameVersion === FIXED_QR_FRAME_VERSION && Number.isInteger(qrVersion)) {
    return (qrCapacities[qrVersion - MIN_QR_VERSION] ?? 0) - HEADER_BYTES;
  }
  if (qrVersion === 0) {
    if (frameVersion === LEGACY_FRAME_VERSION) return LEGACY_CHUNK_BYTES;
    if (frameVersion === FRAME_VERSION) return MAX_FRAME_PAYLOAD_BYTES;
  }
  return 0;
}

const crcTable = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  }
  return value;
});

export function crc32(bytes) {
  let value = 0xffffffff;
  for (const byte of bytes) value = (value >>> 8) ^ crcTable[(value ^ byte) & 255];
  return (value ^ 0xffffffff) >>> 0;
}

export function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function frameCount(archiveSize, frameVersion = FRAME_VERSION, qrVersion = 0) {
  const limit = payloadLimit(frameVersion, qrVersion);
  if (limit <= 0 || !Number.isSafeInteger(archiveSize) || archiveSize < 1 || archiveSize > limit * MAX_FRAMES) {
    throw new Error('アーカイブ長またはフレームバージョンが正しくありません');
  }
  return Math.ceil(archiveSize / limit);
}

function payloadBounds(archiveSize, total, number, frameVersion) {
  const index = number - 1;
  if (frameVersion === LEGACY_FRAME_VERSION) {
    const start = index * LEGACY_CHUNK_BYTES;
    return { start, length: Math.min(LEGACY_CHUNK_BYTES, archiveSize - start) };
  }

  const base = Math.floor(archiveSize / total);
  const extra = archiveSize % total;
  return {
    start: index * base + Math.min(index, extra),
    length: base + Number(index < extra),
  };
}

export function encodeFrame(archive, session, digest, number, frameVersion = FRAME_VERSION, qrVersion = 0) {
  const total = frameCount(archive.length, frameVersion, qrVersion);
  if (!Number.isInteger(number) || number < 1 || number > total ||
      session.length !== 16 || digest.length !== 32) {
    throw new Error('QR フレームを作成できません');
  }
  const { start, length } = payloadBounds(archive.length, total, number, frameVersion);
  const payload = archive.subarray(start, start + length);
  const bytes = new Uint8Array(HEADER_BYTES + payload.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC);
  view.setUint8(4, frameVersion);
  view.setUint8(5, qrVersion);
  view.setUint16(6, HEADER_BYTES);
  bytes.set(session, 8);
  view.setUint32(24, number);
  view.setUint32(28, total);
  view.setUint32(32, archive.length);
  view.setUint32(36, crc32(payload));
  bytes.set(digest, 40);
  bytes.set(payload, HEADER_BYTES);
  return bytes;
}

export function decodeFrame(bytes) {
  if (bytes.length <= HEADER_BYTES || bytes.length > MAX_FRAME_BYTES) {
    throw new Error('フレーム長が正しくありません');
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const frameVersion = view.getUint8(4);
  const qrVersion = view.getUint8(5);
  if (view.getUint32(0) !== MAGIC || payloadLimit(frameVersion, qrVersion) <= 0 || view.getUint16(6) !== HEADER_BYTES) {
    throw new Error('対応する QRTP フレームではありません');
  }
  const number = view.getUint32(24);
  const total = view.getUint32(28);
  const archiveSize = view.getUint32(32);
  if (total !== frameCount(archiveSize, frameVersion, qrVersion) || number < 1 || number > total) {
    throw new Error('フレーム番号またはアーカイブ長が正しくありません');
  }
  const payload = bytes.subarray(HEADER_BYTES);
  if (payload.length !== payloadBounds(archiveSize, total, number, frameVersion).length) {
    throw new Error('チャンクの長さが正しくありません');
  }
  if (crc32(payload) !== view.getUint32(36)) throw new Error('CRC32 が一致しません');
  return {
    session: toHex(bytes.subarray(8, 24)), frameVersion, qrVersion, number, total, archiveSize,
    sha256: toHex(bytes.subarray(40, 72)), payload,
  };
}

export function missingRanges(total, received) {
  const ranges = [];
  let start = null;
  for (let number = 1; number <= total + 1; number++) {
    if (number <= total && !received.has(number)) {
      start ??= number;
    } else if (start !== null) {
      ranges.push(start === number - 1 ? String(start) : `${start}–${number - 1}`);
      start = null;
    }
  }
  return ranges;
}
