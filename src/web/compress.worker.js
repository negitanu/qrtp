import SevenZip from '7z-wasm';
import wasmBinary from '7z-wasm/7zz.wasm';
import { CHUNK_BYTES, MAX_ARCHIVE_BYTES } from '../shared/frame.js';
import { ARCHIVE_ENTRY, makePayload } from '../shared/payload.js';

const ARCHIVE_NAME = 'transfer.7z';

self.onmessage = async ({ data: file }) => {
  try {
    const payload = makePayload(file.name, new Uint8Array(await file.arrayBuffer()));
    const sevenZip = await SevenZip({
      wasmBinary, locateFile: name => name, print() {}, printErr() {},
    });
    sevenZip.FS.writeFile(ARCHIVE_ENTRY, payload);
    const code = sevenZip.callMain([
      'a', '-t7z', '-m0=LZMA2', '-mx=9', '-mmt=1', '-bd', ARCHIVE_NAME, ARCHIVE_ENTRY,
    ]);
    if (code !== 0) throw new Error(`7-Zip の圧縮に失敗しました（終了コード ${code}）`);
    const archive = sevenZip.FS.readFile(ARCHIVE_NAME);
    if (archive.length > MAX_ARCHIVE_BYTES) {
      throw new Error('圧縮後もQR転送の容量上限を超えています。ファイルを小さくしてください');
    }
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', archive));
    const session = crypto.getRandomValues(new Uint8Array(16));
    const total = Math.ceil(archive.length / CHUNK_BYTES);
    self.postMessage({ archive, digest, session, total }, [archive.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
