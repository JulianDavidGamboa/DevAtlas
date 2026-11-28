// Draws the icons and the social card into public/. Run `npm run assets` after
// changing the brand, the tokens or the texts below, and commit the results.
//
// It adds no dependency: an installed Chrome or Edge renders the pictures, with
// the fonts of the project and the colors of tokens.css. Set CHROME_PATH when the
// browser is not in one of the usual places.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { block, connect } from '../src/lib/isometric.ts';
import { withBrowser } from './devtools.mjs';

const root = new URL('../', import.meta.url);
const publicDir = new URL('public/', root);
const tokens = await readFile(new URL('src/styles/tokens.css', root), 'utf8');

/** Value of a color token; the dark theme is the last block that declares it. */
function token(name, theme = 'light') {
  const found = [...tokens.matchAll(new RegExp(`--color-${name}:\\s*([^;]+);`, 'g'))];
  if (found.length === 0) throw new Error(`tokens.css has no --color-${name}`);

  return (theme === 'light' ? found[0] : found.at(-1))[1].trim();
}

// ---------------------------------------------------------------- icon

/** The two braces of the brand mark, as strokes on a 32 unit square. */
const BRACES =
  'M13 8c-2.4 0-3.2 1-3.2 3v2.3c0 1.5-.8 2.4-2.3 2.7 1.5.3 2.3 1.2 2.3 2.7V21c0 2 .8 3 3.2 3' +
  'M19 8c2.4 0 3.2 1 3.2 3v2.3c0 1.5.8 2.4 2.3 2.7-1.5.3-2.3 1.2-2.3 2.7V21c0 2-.8 3-3.2 3';

function icon({ radius, themed = false }) {
  const colors = (theme) =>
    `.tile{fill:${token('ink', theme)}}.braces{stroke:${token('bg', theme)}}`;
  const dark = themed ? `@media (prefers-color-scheme: dark){${colors('dark')}}` : '';

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
    `<style>${colors('light')}${dark}</style>` +
    `<rect class="tile" width="32" height="32" rx="${radius}"/>` +
    `<path class="braces" d="${BRACES}" fill="none" stroke-width="2.4" ` +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>'
  );
}

/** An .ico file that carries one PNG per size. */
function ico(images) {
  const header = Buffer.alloc(6 + images.length * 16);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, index) => {
    const entry = 6 + index * 16;
    header.writeUInt8(size, entry);
    header.writeUInt8(size, entry + 1);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });

  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

// ---------------------------------------------------------------- social card

function solid(center, size, color) {
  const [w, h, depth] = size;
  const faces = block(center, w, h, depth);
  const paint = (face) => `var(--color-diagram-${color}-${face})`;

  return (
    `<path d="${faces.shadow}" transform="translate(6 12)" fill="var(--color-diagram-shadow)" opacity="0.18"/>` +
    `<path d="${faces.left}" fill="${paint('side-from')}"/>` +
    `<path d="${faces.right}" fill="${paint('side-to')}"/>` +
    `<path d="${faces.top}" fill="${paint('top-from')}"/>` +
    `<path d="${faces.edges}M${center[0]} ${center[1] - h}" class="line"/>` +
    `<path d="${faces.outline}" class="line"/>`
  );
}

/** A balancer sending requests to three servers, in the style of the diagrams. */
function drawing() {
  const balancer = [90, 215];
  const servers = [
    [330, 70],
    [370, 215],
    [330, 360],
  ];
  const links = servers.map((server) => connect(balancer, server, 80, 74));
  const packets = links
    .map((link, index) => {
      const at = [0.62, 0.38, 0.55][index];
      const x = link.from[0] + (link.to[0] - link.from[0]) * at;
      const y = link.from[1] + (link.to[1] - link.from[1]) * at;

      return `<circle cx="${x}" cy="${y}" r="8" class="packet"/>`;
    })
    .join('');

  return (
    '<svg class="drawing" viewBox="0 0 450 440" width="450" height="440">' +
    links.map((link) => `<path d="${link.d}" class="line"/>`).join('') +
    packets +
    solid(balancer, [64, 32, 34], 'orange') +
    servers.map((server) => solid(server, [52, 26, 36], 'blue')).join('') +
    '</svg>'
  );
}

const LEVELS = [
  ['trainee', 'Trainee'],
  ['junior', 'Junior'],
  ['semisenior', 'Semisenior'],
  ['senior', 'Senior'],
  ['master', 'Master'],
];

function fontFace(family, path) {
  const url = pathToFileURL(
    fileURLToPath(new URL(`node_modules/@fontsource-variable/${path}`, root)),
  ).href;

  return `@font-face{font-family:'${family}';font-weight:100 900;src:url('${url}') format('woff2')}`;
}

function socialCard() {
  // The theme is explicit, so a dark system preference of this machine is ignored.
  return `<!doctype html>
<html lang="es" data-theme="light">
<meta charset="utf-8">
<link rel="stylesheet" href="${new URL('src/styles/tokens.css', root).href}">
<style>
${fontFace('Fraunces Variable', 'fraunces/files/fraunces-latin-opsz-normal.woff2')}
${fontFace('Inter Variable', 'inter/files/inter-latin-wght-normal.woff2')}
${fontFace('JetBrains Mono Variable', 'jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2')}
body{position:relative;width:1200px;height:630px;margin:0;overflow:hidden;background:var(--color-bg);color:var(--color-ink);font-family:var(--font-sans)}
.copy{position:absolute;top:70px;left:76px;display:flex;flex-direction:column;width:640px;height:490px}
.brand{display:flex;align-items:center;gap:18px;font:600 38px var(--font-display)}
.brand svg{width:56px;height:56px}
h1{margin:62px 0 0;font:500 66px/1.1 var(--font-display);letter-spacing:-0.02em;text-wrap:balance}
p{margin:24px 0 0;color:var(--color-text-muted);font-size:27px;line-height:1.45}
ul{display:flex;gap:10px;margin:auto 0 0;padding:0;list-style:none}
li{padding:11px 16px;border-radius:999px;color:var(--color-on-level);font:600 14px var(--font-mono);letter-spacing:0.08em;text-transform:uppercase}
.drawing{position:absolute;top:95px;right:36px;overflow:visible}
.line{fill:none;stroke:var(--color-diagram-ink);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}
.packet{fill:var(--color-diagram-packet);stroke:var(--color-diagram-ink);stroke-width:2}
</style>
<body>
<div class="copy">
  <div class="brand">${icon({ radius: 9 })}<span>Dev Atlas</span></div>
  <h1>Cada concepto de programación, paso a paso.</h1>
  <p>Diagramas animados, de trainee a master.</p>
  <ul>${LEVELS.map(([id, name]) => `<li style="background:var(--color-level-${id})">${name}</li>`).join('')}</ul>
</div>
${drawing()}
</body>
</html>`;
}

// ---------------------------------------------------------------- browser

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const found = candidates.find((path) => path && existsSync(path));
  if (!found) throw new Error('No Chrome or Edge found. Set CHROME_PATH to its executable.');

  return found;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const launchBrowser = (profile) =>
  spawn(
    findBrowser(),
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--allow-file-access-from-files',
      '--hide-scrollbars',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

/** PNG of an HTML document at the given size, transparent where nothing is drawn. */
async function render(send, workDir, html, width, height) {
  const file = join(workDir, 'page.html');
  await writeFile(file, html);
  await send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send('Emulation.setDefaultBackgroundColorOverride', {
    color: { r: 0, g: 0, b: 0, a: 0 },
  });
  await send('Page.navigate', { url: pathToFileURL(file).href });
  await delay(200);
  await send('Runtime.evaluate', {
    expression:
      'new Promise(r => document.readyState === "complete" ? r() : onload = r)' +
      '.then(() => document.fonts.ready).then(() => new Promise(r => setTimeout(r, 300)))',
    awaitPromise: true,
  });
  const { data } = await send('Page.captureScreenshot', { format: 'png' });

  return Buffer.from(data, 'base64');
}

// ---------------------------------------------------------------- output

await withBrowser({ launch: launchBrowser }, async (send, workDir) => {
  await mkdir(publicDir, { recursive: true });
  const save = (name, data) => writeFile(new URL(name, publicDir), data);
  const square = (size, radius) =>
    render(
      send,
      workDir,
      `<!doctype html><meta charset="utf-8"><style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${icon({ radius })}`,
      size,
      size,
    );

  await save('favicon.svg', `${icon({ radius: 7, themed: true })}\n`);
  const small = [];
  for (const size of [16, 32, 48]) small.push({ size, data: await square(size, 7) });
  await save('favicon.ico', ico(small));
  // Phones cut their own shape out of these, so they fill the whole square.
  await save('apple-touch-icon.png', await square(180, 0));
  await save('icon-192.png', await square(192, 7));
  await save('icon-512.png', await square(512, 7));
  await save('og-image.png', await render(send, workDir, socialCard(), 1200, 630));
  await save(
    'site.webmanifest',
    `${JSON.stringify(
      {
        name: 'Dev Atlas',
        short_name: 'Dev Atlas',
        lang: 'es',
        start_url: '/',
        display: 'browser',
        background_color: token('bg'),
        theme_color: token('bg'),
        icons: [192, 512].map((size) => ({
          src: `/icon-${size}.png`,
          sizes: `${size}x${size}`,
          type: 'image/png',
        })),
      },
      null,
      2,
    )}\n`,
  );
  console.log(`Brand assets written to ${fileURLToPath(publicDir)}`);
});
