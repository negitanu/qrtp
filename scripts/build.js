import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const web = join(root, 'src', 'web');
const mode = process.argv[2];
if (mode && !['sender', 'server'].includes(mode)) throw new Error('build mode: sender or server');

async function bundle(filename, options = {}) {
  const result = await build({
    absWorkingDir: root, entryPoints: [join(web, filename)],
    bundle: true, minify: true, write: false, logLevel: 'warning',
    target: ['chrome110', 'safari16.4'], legalComments: 'inline', ...options,
  });
  return result.outputFiles[0].text;
}

async function notices(paths) {
  const entries = await Promise.all(paths.map(async ([name, path]) => {
    const source = await readFile(join(root, 'node_modules', path), 'utf8');
    return `${name}\n${source}`;
  }));
  return entries.join('\n\n');
}

function inlineScript(code, attributes = '') {
  if (/<\/script/i.test(code)) throw new Error('Script contains an HTML closing tag');
  return `<script${attributes}>${code}</script>`;
}

const css = await bundle('app.css');
const senderNotices = [
  ['7z-wasm 1.2.0 source, patches and build scripts — https://github.com/use-strict/7z-wasm/tree/v1.2.0\n7-Zip 24.09 source — https://www.7-zip.org/a/7z2409-src.tar.xz', '7z-wasm/License.txt'],
  ['7z-wasm unRAR restriction', '7z-wasm/unRarLicense.txt'],
  ['node-qrcode — https://github.com/soldair/node-qrcode', 'qrcode/license'],
  ['dijkstrajs — https://github.com/tcort/dijkstrajs', 'dijkstrajs/LICENSE.md'],
];

async function buildSender() {
  const [template, worker, script, licenses, lgpl] = await Promise.all([
    readFile(join(web, 'sender.html'), 'utf8'),
    bundle('compress.worker.js', {
      format: 'iife', platform: 'browser', external: ['module'],
      define: { 'import.meta.url': '""', process: 'undefined' },
      loader: { '.wasm': 'binary' },
    }),
    bundle('sender.js', { format: 'iife', platform: 'browser' }),
    notices(senderNotices),
    readFile(join(web, 'licenses', 'LGPL-2.1.txt'), 'utf8'),
  ]);
  const embeddedNotices = [licenses, lgpl].join('\n\n')
    .replaceAll('\r\n', '\n').replace(/[ \t]+$/gm, '').trimEnd().replaceAll('-->', '-- >');
  const html = template
    .replace('<!-- INLINE_STYLE -->', () => `<style>${css}</style>`)
    .replace('<!-- INLINE_WORKER -->', () => inlineScript(worker, ' id="worker-source" type="text/plain"'))
    .replace('<!-- INLINE_SCRIPT -->', () => inlineScript(script))
    .replace('<!-- INLINE_NOTICES -->', () => `<!--\n${embeddedNotices}\n-->`);
  const destination = join(root, 'dist', 'sender');
  await mkdir(destination, { recursive: true });
  await writeFile(join(destination, 'index.html'), html);
  console.log('dist/sender/index.html');
}

async function buildServer() {
  const files = ['receive.html', 'files.html', 'apple-touch-icon.png', 'receive.js', 'files.js', 'scanner.worker.js'];
  const destination = join(root, 'dist', 'server');
  const assets = await Promise.all(files.map(async file => {
    const contents = file.endsWith('.js') ? await bundle(file, { format: 'iife' }) : await readFile(join(web, file));
    return [file, contents];
  }));
  assets.push(['app.css', css], ['third-party.txt', await notices([
    ['jsQR — https://github.com/cozmo/jsQR', 'jsqr/LICENSE'],
  ])]);
  await mkdir(destination, { recursive: true });
  await Promise.all(assets.map(([name, contents]) => writeFile(join(destination, name), contents)));
  console.log('dist/server/');
}

if (mode !== 'server') await buildSender();
if (mode !== 'sender') await buildServer();
