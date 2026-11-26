export const HEADER_BYTES = 72;
export const CHUNK_BYTES = 352;
export const MAX_FRAMES = 8192;
export const MAX_ARCHIVE_BYTES = CHUNK_BYTES * MAX_FRAMES;
export const MAX_FRAME_BYTES = HEADER_BYTES + CHUNK_BYTES;

const MAGIC = 0x51525450; // QRTP
const VERSION = 1;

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

export function encodeFrame(archive, session, digest, number) {
  const total = Math.ceil(archive.length / CHUNK_BYTES);
  if (total < 1 || total > MAX_FRAMES ||
      !Number.isInteger(number) || number < 1 || number > total ||
      session.length !== 16 || digest.length !== 32) {
    throw new Error('QR フレームを作成できません');
  }
  const payload = archive.subarray((number - 1) * CHUNK_BYTES, number * CHUNK_BYTES);
  const bytes = new Uint8Array(HEADER_BYTES + payload.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC);
  view.setUint8(4, VERSION);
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
  if (view.getUint32(0) !== MAGIC || view.getUint8(4) !== VERSION ||
      view.getUint8(5) !== 0 || view.getUint16(6) !== HEADER_BYTES) {
    throw new Error('QRTP v1 のフレームではありません');
  }
  const number = view.getUint32(24);
  const total = view.getUint32(28);
  const archiveSize = view.getUint32(32);
  const payload = bytes.subarray(HEADER_BYTES);
  const expectedSize = Math.min(CHUNK_BYTES, archiveSize - (number - 1) * CHUNK_BYTES);
  if (archiveSize < 1 || archiveSize > MAX_ARCHIVE_BYTES ||
      total !== Math.ceil(archiveSize / CHUNK_BYTES) ||
      number < 1 || number > total || payload.length !== expectedSize) {
    throw new Error('フレーム番号またはアーカイブ長が正しくありません');
  }
  if (crc32(payload) !== view.getUint32(36)) throw new Error('CRC32 が一致しません');
  return {
    session: toHex(bytes.subarray(8, 24)), number, total, archiveSize,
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
