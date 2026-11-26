import { access, mkdtemp, rm, statfs } from 'node:fs/promises';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './http.js';
import { check7Zip } from './storage.js';

const staticRoot = fileURLToPath(new URL('../../dist/server/', import.meta.url));
const executable = process.env.SEVEN_ZIP ?? '7zz';
const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 8787);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT は1から65535の整数にしてください');
}

try {
  await access(join(staticRoot, 'receive.html'));
} catch {
  throw new Error('先に npm run build:server を実行してください');
}

try {
  await check7Zip(executable);
} catch {
  throw new Error('7-Zip を起動できません。PATH または SEVEN_ZIP を確認してください');
}

const temporaryDirectory = tmpdir();
if (process.env.QRTP_REQUIRE_TMPFS === '1' && (await statfs(temporaryDirectory)).type !== 0x01021994) {
  throw new Error('受信データ用の tmpfs が必要です。Docker Compose で起動してください');
}

const root = await mkdtemp(join(temporaryDirectory, 'qrtp-'));
const app = createApp({ root, staticRoot, executable });
const removeTemporaryData = () => rm(root, { recursive: true, force: true });

try {
  app.listen(port, host);
  await once(app, 'listening');
} catch (error) {
  await removeTemporaryData();
  throw error;
}

let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  app.close(async () => {
    try {
      await removeTemporaryData();
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
console.log(`QRTP  http://${host.includes(':') ? `[${host}]` : host}:${port}/receive`);
