import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import SevenZip from '7z-wasm';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import { createApp } from '../src/server/http.js';
import {
  FIXED_QR_FRAME_VERSION, FRAME_VERSION, HEADER_BYTES, LEGACY_FRAME_VERSION,
  MAX_ARCHIVE_BYTES, MAX_FRAME_BYTES, MAX_FRAME_PAYLOAD_BYTES, MAX_FRAMES, MAX_QR_VERSION, MIN_QR_VERSION,
  crc32, decodeFrame, encodeFrame, frameCount, missingRanges,
} from '../src/shared/frame.js';
import { ARCHIVE_ENTRY, makePayload, readPayload } from '../src/shared/payload.js';

test('frame validation catches bit errors and reports missing ranges', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
  const archive = randomBytes(2 * MAX_FRAME_PAYLOAD_BYTES + 1);
  const last = encodeFrame(archive, randomBytes(16), randomBytes(32), 3);
  assert.equal(decodeFrame(last).number, 3);
  assert.equal(decodeFrame(last).payload.at(-1), archive.at(-1));
  last[last.length - 1] ^= 1;
  assert.throws(() => decodeFrame(last), /CRC32/);
  assert.deepEqual(missingRanges(8, new Set([2, 4, 5, 8])), ['1', '3', '6–7']);
});

test('v2 uses the fewest frames and balances their payloads', () => {
  const session = randomBytes(16);
  const digest = randomBytes(32);
  for (const [size, expectedCount] of [
    [1, 1],
    [MAX_FRAME_PAYLOAD_BYTES, 1],
    [MAX_FRAME_PAYLOAD_BYTES + 1, 2],
    [2 * MAX_FRAME_PAYLOAD_BYTES - 1, 2],
    [2 * MAX_FRAME_PAYLOAD_BYTES + 1, 3],
  ]) {
    const archive = randomBytes(size);
    const frames = Array.from({ length: expectedCount }, (_, index) =>
      decodeFrame(encodeFrame(archive, session, digest, index + 1)));
    const lengths = frames.map(frame => frame.payload.length);
    assert.equal(frameCount(size), expectedCount);
    assert.equal(frames[0].total, expectedCount);
    assert.equal(frames[0].frameVersion, FRAME_VERSION);
    assert.ok(Math.max(...lengths) <= MAX_FRAME_PAYLOAD_BYTES);
    assert.ok(Math.max(...lengths) - Math.min(...lengths) <= 1);
    assert.deepEqual(Buffer.concat(frames.map(frame => frame.payload)), archive);
  }
  assert.equal(frameCount(MAX_ARCHIVE_BYTES), MAX_FRAMES);
  assert.throws(() => frameCount(MAX_ARCHIVE_BYTES + 1), /アーカイブ長/);
});

test('the payload preserves Unicode names, zero bytes and empty files', () => {
  const input = new Uint8Array([0, 255, 128, 254, 192]);
  assert.deepEqual(readPayload(makePayload('サンプル.bin', input)), { name: 'サンプル.bin', bytes: input });
  assert.equal(readPayload(makePayload('空.txt', new Uint8Array())).bytes.length, 0);
  assert.throws(() => makePayload('../bad', input));
  assert.throws(() => readPayload(makePayload('test', input).subarray(0, -1)));
});

function opticalRoundTrip(frame, expectedVersion, version) {
  const symbol = QRCode.create([{ data: frame, mode: 'byte' }], { errorCorrectionLevel: 'M', version });
  if (expectedVersion !== undefined) assert.equal(symbol.version, expectedVersion);
  const { modules } = symbol;
  const scale = 4;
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

test('Model 2 selects a small symbol and can read a full version 40 frame', () => {
  const session = randomBytes(16);
  const digest = randomBytes(32);
  opticalRoundTrip(encodeFrame(new Uint8Array([255]), session, digest, 1), 5);
  const archive = Uint8Array.from({ length: MAX_FRAME_PAYLOAD_BYTES }, (_, index) => index ^ (index >>> 3));
  const frame = encodeFrame(archive, session, digest, 1);
  assert.equal(frame.length, MAX_FRAME_BYTES);
  assert.deepEqual(decodeFrame(opticalRoundTrip(frame, 40)).payload, archive);
  assert.throws(() => QRCode.create([{ data: frame, mode: 'byte' }], {
    version: 39, errorCorrectionLevel: 'M',
  }));
});

test('fixed QR versions fit the selected Model 2 capacity and keep v1/v2 headers valid', () => {
  const session = randomBytes(16);
  const digest = randomBytes(32);
  const atCapacity = new Uint8Array(MAX_FRAME_PAYLOAD_BYTES);
  const count = (length, version) => frameCount(length, FIXED_QR_FRAME_VERSION, version);
  for (let version = MIN_QR_VERSION; version <= MAX_QR_VERSION; version++) {
    const length = atCapacity.findIndex((_, offset) => count(offset + 1, version) === 2);
    const capacity = length < 0 ? atCapacity.length : length;
    const frame = encodeFrame(atCapacity.subarray(0, capacity), session, digest, 1, FIXED_QR_FRAME_VERSION, version);
    assert.equal(count(capacity, version), 1);
    assert.equal(count(capacity + 1, version), 2);
    assert.equal(frame.length, HEADER_BYTES + capacity);
    const input = [{ data: frame, mode: 'byte' }];
    assert.equal(QRCode.create(input, { errorCorrectionLevel: 'M' }).version, version);
    assert.throws(() => QRCode.create([{ data: new Uint8Array(frame.length + 1), mode: 'byte' }], {
      errorCorrectionLevel: 'M', version,
    }));
    assert.equal(decodeFrame(frame).qrVersion, version);
  }
  assert.equal(count(12 * MAX_FRAMES, 5), MAX_FRAMES);
  assert.throws(() => count(12 * MAX_FRAMES + 1, 5));
  for (const version of [0, 4, 7.5, 41]) assert.throws(() => count(1, version));
  for (const version of [LEGACY_FRAME_VERSION, FRAME_VERSION]) {
    const original = encodeFrame(atCapacity, session, digest, 1, version);
    assert.equal(decodeFrame(original).qrVersion, 0);
    original[5] = 5;
    assert.throws(() => decodeFrame(original), /対応する QRTP/);
  }
});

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
  const fixture = randomBytes(6500);
  const name = '検証用データ 01.bin';
  const zip = await SevenZip({ print() {}, printErr() {} });
  zip.FS.writeFile(ARCHIVE_ENTRY, makePayload(name, fixture));
  assert.equal(zip.callMain(['a', '-t7z', '-m0=LZMA2', '-mx=9', '-mmt=1', 'test.7z', ARCHIVE_ENTRY]), 0);
  const archive = zip.FS.readFile('test.7z');
  const sessionBytes = randomBytes(16);
  const session = sessionBytes.toString('hex');
  const hash = createHash('sha256').update(archive).digest();
  const count = frameCount(archive.length);
  assert.ok(count > 2);
  assert.equal((await post(new Uint8Array(MAX_FRAME_BYTES + 1))).status, 413);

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

  const legacyId = randomBytes(16);
  const legacySession = legacyId.toString('hex');
  const legacyCount = frameCount(archive.length, LEGACY_FRAME_VERSION);
  const legacyFrame = number => encodeFrame(archive, legacyId, hash, number, LEGACY_FRAME_VERSION);
  assert.ok(legacyCount > count);
  assert.equal((await post(opticalRoundTrip(legacyFrame(1)))).status, 200);
  const metadataPath = join(root, legacySession, 'session.json');
  const metadata = JSON.parse(await readFile(metadataPath, 'utf8'));
  delete metadata.frameVersion;
  await writeFile(metadataPath, JSON.stringify(metadata));
  for (let number = 2; number <= legacyCount; number++) {
    assert.equal((await post(legacyFrame(number))).status, 200);
  }
  assert.equal((await decode(legacySession)).status, 200);
  const legacyDownload = await fetch(`${base}/api/files/${legacySession}/download`, downloadOptions);
  assert.equal(legacyDownload.status, 200);
  assert.deepEqual(Buffer.from(await legacyDownload.arrayBuffer()), fixture);

  const mixedId = randomBytes(16);
  const small = archive.subarray(0, 30);
  const smallHash = createHash('sha256').update(small).digest();
  assert.equal((await post(encodeFrame(small, mixedId, smallHash, 1, LEGACY_FRAME_VERSION))).status, 200);
  const mixed = await post(encodeFrame(small, mixedId, smallHash, 1));
  assert.equal(mixed.status, 409);
  assert.equal((await details(mixedId.toString('hex'))).receivedCount, 1);

  const fixedId = randomBytes(16);
  const fixedSession = fixedId.toString('hex');
  const fixedVersion = 24;
  const fixedCount = frameCount(archive.length, FIXED_QR_FRAME_VERSION, fixedVersion);
  const fixedFrame = (number, version = fixedVersion) => encodeFrame(archive, fixedId, hash, number, FIXED_QR_FRAME_VERSION, version);
  assert.ok(fixedCount > count);
  assert.equal((await post(opticalRoundTrip(fixedFrame(1), fixedVersion, fixedVersion))).status, 200);
  assert.equal((await post(fixedFrame(1, fixedVersion + 1))).status, 409);
  for (let number = fixedCount; number > 1; number--) assert.equal((await post(fixedFrame(number))).status, 200);
  assert.equal((await decode(fixedSession)).status, 200);
  const fixedDownload = await fetch(`${base}/api/files/${fixedSession}/download`, downloadOptions);
  assert.equal(fixedDownload.status, 200);
  assert.deepEqual(Buffer.from(await fixedDownload.arrayBuffer()), fixture);
});
