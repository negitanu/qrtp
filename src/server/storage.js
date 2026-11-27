import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, open, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { LEGACY_FRAME_VERSION, missingRanges } from '../shared/frame.js';
import { ARCHIVE_ENTRY, MAX_PAYLOAD_BYTES, readPayload } from '../shared/payload.js';

const run = promisify(execFile);
const SESSION_ID = /^[a-f0-9]{32}$/;
const CHUNK_FILE = /^([1-9]\d*)\.bin$/;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readOptional(path, encoding) {
  try {
    return await readFile(path, encoding);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

async function writeAtomic(path, bytes) {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 });
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

function serialQueue() {
  const pending = new Map();
  return (key, operation) => {
    const previous = pending.get(key) ?? Promise.resolve();
    const current = previous.catch(() => {}).then(operation);
    pending.set(key, current);
    return current.finally(() => {
      if (pending.get(key) === current) pending.delete(key);
    });
  };
}

export async function check7Zip(executable) {
  await run(executable, ['i'], { timeout: 5000 });
}

export function createStorage(root, executable = '7zz') {
  const serializeSession = serialQueue();
  const serializeExtraction = serialQueue();
  const deleted = new Set();
  const restoring = new Set();

  function directory(session) {
    if (!SESSION_ID.test(session)) throw new HttpError(404, 'セッションが見つかりません');
    return join(root, session);
  }

  function checkDeleted(session) {
    if (deleted.has(session)) throw new HttpError(410, 'このセッションは削除済みです');
  }

  async function metadata(path) {
    return JSON.parse(await readOptional(join(path, 'session.json'), 'utf8'));
  }

  async function result(path) {
    return JSON.parse(await readOptional(join(path, 'restored', 'file.json'), 'utf8'));
  }

  async function progress(path, manifest) {
    const files = await readdir(join(path, 'chunks'));
    const received = files.flatMap(file => {
      const match = CHUNK_FILE.exec(file);
      const number = Number(match?.[1]);
      return number <= manifest.total ? [number] : [];
    }).sort((a, b) => a - b);
    return {
      session: manifest.session, total: manifest.total, received,
      file: await result(path),
    };
  }

  async function ingest(frame) {
    const path = directory(frame.session);
    return serializeSession(frame.session, async () => {
      checkDeleted(frame.session);
      const chunks = join(path, 'chunks');
      await mkdir(chunks, { recursive: true, mode: 0o700 });
      let manifest = await metadata(path);
      if (!manifest) {
        const { session, frameVersion, qrVersion, total, archiveSize, sha256 } = frame;
        manifest = { session, frameVersion, qrVersion, total, archiveSize, sha256, createdAt: new Date().toISOString() };
        await writeAtomic(join(path, 'session.json'), JSON.stringify(manifest));
      }
      if (frame.frameVersion !== (manifest.frameVersion ?? LEGACY_FRAME_VERSION) ||
          frame.qrVersion !== (manifest.qrVersion ?? 0) ||
          frame.total !== manifest.total || frame.archiveSize !== manifest.archiveSize ||
          frame.sha256 !== manifest.sha256) {
        throw new HttpError(409, 'セッションのヘッダー情報が一致しません');
      }
      const target = join(chunks, `${frame.number}.bin`);
      const old = await readOptional(target);
      if (old && !old.equals(frame.payload)) {
        throw new HttpError(409, '保存済みチャンクと内容が一致しません');
      }
      if (!old) {
        await writeAtomic(target, frame.payload);
      }
      return progress(path, manifest);
    });
  }

  async function extract(archivePath) {
    try {
      const { stdout } = await run(executable, [
        'e', '-so', '-bso0', '-bsp0', '-bd', '-y', '-spd', '-t7z', '--', archivePath, ARCHIVE_ENTRY,
      ], { encoding: 'buffer', maxBuffer: MAX_PAYLOAD_BYTES, timeout: 45_000, killSignal: 'SIGKILL' });
      return readPayload(stdout);
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'EACCES') throw error;
      throw new HttpError(422, '7z からファイルを復元できませんでした');
    }
  }

  async function restore(session) {
    const path = directory(session);
    return serializeSession(session, async () => {
      checkDeleted(session);
      const manifest = await metadata(path);
      if (!manifest) throw new HttpError(404, 'セッションが見つかりません');
      const status = await progress(path, manifest);
      if (status.file) return status.file;
      if (status.received.length !== manifest.total) {
        throw new HttpError(409, '未取得のチャンクがあります');
      }

      restoring.add(session);
      try {
        return await serializeExtraction('7z', () => restoreArchive(path, manifest, status.received));
      } catch (error) {
        const failure = { message: error instanceof HttpError ? error.message : 'サーバーで復元に失敗しました',
          failedAt: new Date().toISOString() };
        await writeAtomic(join(path, 'failure.json'), JSON.stringify(failure));
        throw error;
      } finally {
        restoring.delete(session);
      }
    });
  }

  async function restoreArchive(path, manifest, received) {
    const parts = [];
    for (const number of received) {
      parts.push(await readFile(join(path, 'chunks', `${number}.bin`)));
    }
    const archive = Buffer.concat(parts);
    if (archive.length !== manifest.archiveSize ||
        createHash('sha256').update(archive).digest('hex') !== manifest.sha256) {
      throw new HttpError(422, 'アーカイブの長さまたは SHA-256 が一致しません');
    }

    const temporary = await mkdtemp(join(path, '.restore-'));
    try {
      const archivePath = join(temporary, 'archive.7z');
      await writeFile(archivePath, archive, { mode: 0o600 });
      const { name, bytes } = await extract(archivePath);
      await rm(archivePath);
      const file = { session: manifest.session, name, size: bytes.length, savedAt: new Date().toISOString() };
      await writeFile(join(temporary, 'file.bin'), bytes, { mode: 0o600 });
      await writeFile(join(temporary, 'file.json'), JSON.stringify(file), { mode: 0o600 });
      await rename(temporary, join(path, 'restored'));
      return file;
    } finally {
      await rm(temporary, { recursive: true, force: true });
    }
  }

  async function describe(session, details = false) {
    if (deleted.has(session)) return null;
    const path = directory(session);
    try {
      const manifest = await metadata(path);
      if (!manifest) return null;
      const { received, file } = await progress(path, manifest);
      const failure = JSON.parse(await readOptional(join(path, 'failure.json'), 'utf8'));
      const { mtime } = await stat(join(path, 'chunks'));
      let state = 'receiving';
      if (file) state = 'restored';
      else if (restoring.has(session)) state = 'restoring';
      else if (failure) state = 'failed';
      else if (received.length === manifest.total) state = 'ready';
      const updatedAt = [manifest.createdAt, mtime.toISOString(), file?.savedAt, failure?.failedAt]
        .filter(Boolean).sort().at(-1);
      const summary = { session, state, total: manifest.total, receivedCount: received.length,
        updatedAt, file };
      if (!details) return summary;
      return { ...summary, createdAt: manifest.createdAt, archiveSize: manifest.archiveSize,
        missing: missingRanges(manifest.total, new Set(received)),
        failure: state === 'failed' ? failure : null };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      return null;
    }
  }

  async function inspect(session) {
    const details = await describe(session, true);
    if (!details) throw new HttpError(404, 'セッションが見つかりません');
    return details;
  }

  async function listSessions() {
    const entries = await readdir(root, { withFileTypes: true });
    const sessions = await Promise.all(entries
      .filter(entry => entry.isDirectory() && SESSION_ID.test(entry.name))
      .map(entry => describe(entry.name)));
    return sessions.filter(Boolean).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async function remove(session) {
    const path = directory(session);
    return serializeSession(session, async () => {
      if (deleted.has(session)) return;
      if (!await metadata(path)) throw new HttpError(404, 'セッションが見つかりません');
      await rm(path, { recursive: true, force: true });
      deleted.add(session);
    });
  }

  async function download(session) {
    const path = directory(session);
    return serializeSession(session, async () => {
      checkDeleted(session);
      const file = await result(path);
      if (!file) throw new HttpError(404, '復元済みファイルが見つかりません');
      const handle = await open(join(path, 'restored', 'file.bin'), 'r');
      return { file, stream: handle.createReadStream() };
    });
  }

  return { ingest, restore, listSessions, inspect, remove, download };
}
