// Draws the home-screen icons from the same bird drawings the game uses, with
// this computer's own Chrome (or Edge), hidden.
//
// Usage: node tools/make-icons.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconSVG } from '../birds.js';
import { launchBrowser, sleep } from './chrome.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'icons');
mkdirSync(out, { recursive: true });

writeFileSync(join(out, 'icon.svg'), iconSVG({ px: 512 }));

const SIZES = [
  ['icon-512.png', 512],
  ['icon-192.png', 192],
  ['apple-touch-icon.png', 180],
];

const browser = await launchBrowser();
try {
  for (const [name, px] of SIZES) {
    const page = await browser.newPage({ width: px, height: px, scale: 1, mobile: false });
    const html = `<!DOCTYPE html><html><head><style>html,body{margin:0;background:#2f7fcf}svg{display:block}</style></head><body>${iconSVG({ px })}</body></html>`;
    await page.goto('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    await sleep(200);
    await page.shot(join(out, name), { x: 0, y: 0, width: px, height: px });
    await page.close();
    console.log(`icons/${name}: ${px} x ${px}`);
  }
} finally {
  await browser.close();
}
