import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import SevenZip from '7z-wasm';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { createApp } from '../src/server/http.js';
import { CHUNK_BYTES, crc32, decodeFrame, encodeFrame, missingRanges } from '../src/shared/frame.js';
import { ARCHIVE_ENTRY, makePayload, readPayload } from '../src/shared/payload.js';

test('frame validation catches bit errors and reports missing ranges', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const archive = randomBytes(2 * CHUNK_BYTES + 1);
  const last = encodeFrame(archive, randomBytes(16), randomBytes(32), 3);
  assert.equal(decodeFrame(last).number, 3);
  assert.equal(decodeFrame(last).payload[0], archive.at(-1));
  last[last.length - 1] ^= 1;
  assert.throws(() => decodeFrame(last), /CRC32/);
  assert.deepEqual(missingRanges(8, new Set([2, 4, 5, 8])), ['1', '3', '6–7']);
});

test('the payload preserves Unicode names, zero bytes and empty files', () => {
  const input = new Uint8Array([0, 255, 128, 254, 192]);
  assert.deepEqual(readPayload(makePayload('サンプル.bin', input)), { name: 'サンプル.bin', bytes: input });
  assert.equal(readPayload(makePayload('空.txt', new Uint8Array())).bytes.length, 0);
  assert.throws(() => makePayload('../bad', input));
  assert.throws(() => readPayload(makePayload('test', input).subarray(0, -1)));
});

function opticalRoundTrip(frame) {
  const { modules } = QRCode.create([{ data: frame, mode: 'byte' }], { errorCorrectionLevel: 'M' });
  const scale = 6;
  const size = (modules.size + 8) * scale;
  const rgba = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let row = 0; row < modules.size; row++) {
    for (let column = 0; column < modules.size; column++) {
      if (!modules.get(row, column)) continue;
      for (let y = 0; y < scale; y++) {
        for (let x = 0; x < scale; x++) {
          const pixel = ((row + 4) * scale + y) * size + (column + 4) * scale + x;
          rgba.fill(0, pixel * 4, pixel * 4 + 3);
        }
      }
    }
  }
  const qr = jsQR(rgba, size, size, { inversionAttempts: 'dontInvert' });
  assert.ok(qr);
  assert.deepEqual(qr.chunks.map(chunk => chunk.type), ['byte']);
  const decoded = Uint8Array.from(qr.binaryData);
  assert.deepEqual(decoded, frame);
  return decoded;
}

test('WASM Ultra → binary QR → temporary frames → native 7z and download', async t => {
  const root = await mkdtemp(join(tmpdir(), 'qrtp-test-'));
  const app = createApp({ root, executable: process.env.SEVEN_ZIP, staticRoot: 'dist/server' });
  t.after(async () => {
    app.closeAllConnections();
    await new Promise(resolve => app.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  app.listen(0, '127.0.0.1');
  await once(app, 'listening');
  const base = `http://127.0.0.1:${app.address().port}`;
  const post = async bytes => fetch(`${base}/api/chunks`, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes,
  });
  const decode = async session => fetch(`${base}/api/sessions/${session}/decode`, { method: 'POST' });
  const details = async session => (await fetch(`${base}/api/sessions/${session}`)).json();
  const list = async () => (await fetch(`${base}/api/sessions`)).json();
  const downloadOptions = {
    method: 'POST', headers: { Origin: base, 'Content-Type': 'application/x-www-form-urlencoded' },
  };
  const fixture = randomBytes(2048);
  const name = '検証用データ 01.bin';
  const zip = await SevenZip({ print() {}, printErr() {} });
  zip.FS.writeFile(ARCHIVE_ENTRY, makePayload(name, fixture));
  assert.equal(zip.callMain(['a', '-t7z', '-m0=LZMA2', '-mx=9', '-mmt=1', 'test.7z', ARCHIVE_ENTRY]), 0);
  const archive = zip.FS.readFile('test.7z');
  const sessionBytes = randomBytes(16);
  const session = sessionBytes.toString('hex');
  const hash = createHash('sha256').update(archive).digest();
  const count = Math.ceil(archive.length / CHUNK_BYTES);
  assert.ok(count > 2);

  const last = opticalRoundTrip(encodeFrame(archive, sessionBytes, hash, count));
  const delayed = encodeFrame(archive, sessionBytes, hash, 1);
  const corrupt = delayed.slice();
  corrupt[corrupt.length - 1] ^= 1;
  assert.equal((await post(corrupt)).status, 400);
  const repeats = await Promise.all([post(last), post(last)]);
  for (const response of repeats) {
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).received, [count]);
  }

  const alternate = archive.slice();
  alternate[alternate.length - 1] ^= 1;
  assert.equal((await post(encodeFrame(alternate, sessionBytes, hash, count))).status, 409);
  assert.equal((await decode(session)).status, 409);
  assert.deepEqual(await (await fetch(`${base}/api/files`)).json(), { files: [] });
  const partial = await details(session);
  assert.equal(partial.state, 'receiving');
  assert.equal(partial.receivedCount, 1);
  assert.deepEqual(partial.missing, [`1–${count - 1}`]);
  assert.equal((await list()).sessions[0].state, 'receiving');

  for (let number = 2; number < count; number++) {
    assert.equal((await post(opticalRoundTrip(encodeFrame(archive, sessionBytes, hash, number)))).status, 200);
  }
  const status = await post(opticalRoundTrip(delayed));
  assert.equal((await status.json()).received.length, count);
  assert.equal((await details(session)).state, 'ready');

  const responses = await Promise.all([decode(session), decode(session)]);
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  const [file, same] = await Promise.all(responses.map(response => response.json()));
  assert.deepEqual(file, same);
  assert.equal(file.name, name);
  assert.equal(file.size, fixture.length);
  assert.ok(Number.isFinite(Date.parse(file.savedAt)));
  assert.deepEqual(await (await fetch(`${base}/api/files`)).json(), { files: [file] });
  const url = `${base}/api/files/${session}/download`;
  for (const method of ['GET', 'HEAD']) {
    const direct = await fetch(url, { method });
    assert.equal(direct.status, 405);
    assert.equal(direct.headers.get('Content-Disposition'), null);
  }
  assert.equal((await fetch(url, { method: 'POST' })).status, 403);
  assert.equal((await fetch(url, { ...downloadOptions,
    headers: { ...downloadOptions.headers, Origin: 'https://other.example' },
  })).status, 403);
  const download = await fetch(url, downloadOptions);
  assert.equal(download.status, 200);
  assert.ok(download.headers.get('Content-Disposition').includes(encodeURIComponent(name)));
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), fixture);
  assert.equal(download.headers.get('Cache-Control'), 'no-store');
  assert.equal((await details(session)).state, 'restored');
  await assert.rejects(access(join(root, session, 'restored', 'archive.7z')), { code: 'ENOENT' });

  const wrongSession = randomBytes(16);
  const wrongHash = randomBytes(32);
  for (let number = 1; number <= count; number++) {
    assert.equal((await post(encodeFrame(archive, wrongSession, wrongHash, number))).status, 200);
  }
  const invalid = await decode(wrongSession.toString('hex'));
  assert.equal(invalid.status, 422);
  assert.match((await invalid.json()).error, /SHA-256/);
  const failed = await details(wrongSession.toString('hex'));
  assert.equal(failed.state, 'failed');
  assert.match(failed.failure.message, /SHA-256/);
  assert.deepEqual(await (await fetch(`${base}/api/files`)).json(), { files: [file] });

  assert.equal((await fetch(`${base}/api/sessions/${session}`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(`${base}/api/sessions/${session}`, { method: 'DELETE' })).status, 204);
  assert.equal((await fetch(url, downloadOptions)).status, 410);
  assert.equal((await post(last)).status, 410);
  assert.equal((await decode(session)).status, 410);
  assert.deepEqual((await list()).sessions.map(entry => entry.session), [wrongSession.toString('hex')]);
  await assert.rejects(access(join(root, session)), { code: 'ENOENT' });
});
