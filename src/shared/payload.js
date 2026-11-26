export const MAX_FILE_BYTES = 32 * 1024 * 1024;
export const ARCHIVE_ENTRY = 'payload.bin';
const MAGIC = 0x51524631; // QRF1
const HEADER_BYTES = 10;
const MAX_NAME_BYTES = 255;
export const MAX_PAYLOAD_BYTES = HEADER_BYTES + MAX_NAME_BYTES + MAX_FILE_BYTES;

function validateName(name) {
  if (!name || name === '.' || name === '..' || /[/\\\u0000-\u001f\u007f]/u.test(name)) {
    throw new Error('ファイル名に使用できない文字が含まれています');
  }
}

export function makePayload(name, bytes) {
  validateName(name);
  const encodedName = new TextEncoder().encode(name);
  if (encodedName.length > MAX_NAME_BYTES) throw new Error('ファイル名は UTF-8 で255バイトまでです');
  if (bytes.length > MAX_FILE_BYTES) throw new Error('元ファイルは32 MiBまでです');

  const payload = new Uint8Array(HEADER_BYTES + encodedName.length + bytes.length);
  const view = new DataView(payload.buffer);
  view.setUint32(0, MAGIC);
  view.setUint16(4, encodedName.length);
  view.setUint32(6, bytes.length);
  payload.set(encodedName, HEADER_BYTES);
  payload.set(bytes, HEADER_BYTES + encodedName.length);
  return payload;
}

export function readPayload(payload) {
  if (payload.length < HEADER_BYTES) throw new Error('復元データが短すぎます');
  const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
  const nameSize = view.getUint16(4);
  const size = view.getUint32(6);
  const dataOffset = HEADER_BYTES + nameSize;
  if (view.getUint32(0) !== MAGIC || nameSize < 1 || nameSize > MAX_NAME_BYTES ||
      size > MAX_FILE_BYTES || payload.length !== dataOffset + size) {
    throw new Error('復元データのヘッダーまたは長さが正しくありません');
  }
  const name = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
    .decode(payload.subarray(HEADER_BYTES, dataOffset));
  validateName(name);
  return { name, bytes: payload.subarray(dataOffset) };
}
