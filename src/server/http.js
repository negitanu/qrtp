import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { decodeFrame, MAX_FRAME_BYTES } from '../shared/frame.js';
import { createStorage, HttpError } from './storage.js';

const publicFiles = new Map([
  ['/', ['receive.html', 'text/html; charset=utf-8']],
  ['/receive', ['receive.html', 'text/html; charset=utf-8']],
  ['/files', ['files.html', 'text/html; charset=utf-8']],
  ['/apple-touch-icon.png', ['apple-touch-icon.png', 'image/png']],
  ['/assets/receive.js', ['receive.js', 'text/javascript; charset=utf-8']],
  ['/assets/scanner.worker.js', ['scanner.worker.js', 'text/javascript; charset=utf-8']],
  ['/assets/files.js', ['files.js', 'text/javascript; charset=utf-8']],
  ['/assets/app.css', ['app.css', 'text/css; charset=utf-8']],
  ['/assets/third-party.txt', ['third-party.txt', 'text/plain; charset=utf-8']],
]);

function json(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(data));
}

async function readFrame(request) {
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/octet-stream') {
    throw new HttpError(415, 'application/octet-stream で送信してください');
  }
  if (Number(request.headers['content-length']) > MAX_FRAME_BYTES) {
    throw new HttpError(413, 'フレームが大きすぎます');
  }
  let length = 0;
  const parts = [];
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    length += part.length;
    if (length > MAX_FRAME_BYTES) throw new HttpError(413, 'フレームが大きすぎます');
    parts.push(part);
  }
  try {
    return decodeFrame(Buffer.concat(parts, length));
  } catch (error) {
    throw new HttpError(400, error.message);
  }
}

function checkOrigin(request, required = false) {
  const origin = request.headers.origin;
  const site = request.headers['sec-fetch-site'];
  if (site === 'cross-site' || (required && !origin && site !== 'same-origin') ||
      (origin && ![ `https://${request.headers.host}`, `http://${request.headers.host}` ].includes(origin))) {
    throw new HttpError(403, 'このオリジンからは送信できません');
  }
}

async function sendDownload(request, response, storage, session) {
  checkOrigin(request, true);
  const type = request.headers['content-type']?.split(';')[0].trim();
  if (type !== 'application/x-www-form-urlencoded') {
    throw new HttpError(415, 'Web画面からダウンロードしてください');
  }
  request.resume();
  const { file, stream } = await storage.download(session);
  const encoded = encodeURIComponent(file.name).replace(/['()*]/g,
    character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
  response.writeHead(200, {
    'Content-Type': 'application/octet-stream',
    'Content-Length': file.size,
    'Content-Disposition': `attachment; filename="restored.bin"; filename*=UTF-8''${encoded}`,
  });
  await pipeline(stream, response);
}

export function createApp({ root, staticRoot, executable }) {
  const storage = createStorage(root, executable);
  return createServer({ requestTimeout: 20_000, headersTimeout: 10_000 }, async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('Permissions-Policy', 'camera=(self), microphone=()');
    response.setHeader('Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
      "worker-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'");

    try {
      const { pathname } = new URL(request.url, 'http://localhost');
      const { method } = request;
      const session = /^\/api\/sessions\/([a-f0-9]{32})$/.exec(pathname)?.[1];
      const download = /^\/api\/files\/([a-f0-9]{32})\/download$/.exec(pathname)?.[1];

      if (download) {
        if (method === 'POST') return await sendDownload(request, response, storage, download);
        response.setHeader('Allow', 'POST');
        throw new HttpError(405, 'Web画面からダウンロードしてください');
      }

      if (method === 'DELETE' && session) {
        checkOrigin(request);
        request.resume();
        await storage.remove(session);
        response.writeHead(204);
        return response.end();
      }

      if (method === 'POST') {
        checkOrigin(request);
        if (pathname === '/api/chunks') {
          const frame = await readFrame(request);
          return json(response, 200, await storage.ingest(frame));
        }
        const decode = /^\/api\/sessions\/([a-f0-9]{32})\/decode$/.exec(pathname);
        if (decode) {
          request.resume();
          return json(response, 200, await storage.restore(decode[1]));
        }
      }

      if (method === 'GET' || method === 'HEAD') {
        if (pathname === '/healthz') {
          response.writeHead(204);
          return response.end();
        }
        const asset = publicFiles.get(pathname);
        if (asset) {
          const [name, type] = asset;
          const body = await readFile(join(staticRoot, name));
          response.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length });
          return response.end(method === 'HEAD' ? undefined : body);
        }
        if (method === 'GET') {
          if (session) return json(response, 200, await storage.inspect(session));
          if (pathname === '/api/sessions') {
            return json(response, 200, { sessions: await storage.listSessions() });
          }
          if (pathname === '/api/files') {
            const sessions = await storage.listSessions();
            const files = sessions.flatMap(entry => entry.file ? [entry.file] : [])
              .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
            return json(response, 200, { files });
          }
        }
      }
      throw new HttpError(404, 'ページが見つかりません');
    } catch (error) {
      if (response.headersSent) return response.destroy(error);
      if (!request.complete) {
        response.setHeader('Connection', 'close');
        request.resume();
      }
      if (error instanceof HttpError) return json(response, error.status, { error: error.message });
      if (error.code === 'ENOSPC') {
        return json(response, 507, { error: '一時保存領域がいっぱいです。不要なセッションを削除してください' });
      }
      console.error(error);
      json(response, 500, { error: 'サーバーで処理に失敗しました' });
    }
  });
}
