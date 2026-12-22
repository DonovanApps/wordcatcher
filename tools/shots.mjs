// Screenshots of Wordcatcher for review, taken with this computer's own Chrome
// (or Edge), hidden, against a local copy of the game. Nothing leaves this
// computer and nothing in the game's folder changes.
//
// Usage: node tools/shots.mjs <output folder> [scene ...]
// With no scenes named, every scene runs. Page errors are printed at the end.

import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser, serveFolder, sleep } from './chrome.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [outDir, ...wanted] = process.argv.slice(2);
if (!outDir) {
  console.error('Usage: node tools/shots.mjs <output folder> [scene ...]');
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

const IPHONE = { width: 390, height: 844, scale: 2 };
const SMALL_KEYBOARD = { width: 375, height: 380, scale: 2 };
const ANDROID = { width: 412, height: 915, scale: 2 };

// Plays looks that are never the catch: words between the current branches.
const PLAY_LOOKS = (n) => `(async () => {
  const wc = window.__wc;
  for (let i = 0; i < ${n}; i++) {
    const w = wc.safeLook();
    if (!w) break;
    wc.typeAndGo(w);
    await new Promise((r) => setTimeout(r, 450));
  }
  return wc.hunt ? wc.hunt.looks.length : 'hunt ended';
})()`;

// Each scene starts as a first visit: nothing saved on the phone yet.
async function open(p, url) {
  await p.goto(url);
  await p.eval('localStorage.clear()');
  await p.goto(url);
}

const SCENES = {
  async gallery(b, base) {
    const p = await b.newPage({ width: 1000, height: 1500, scale: 1, mobile: false });
    await p.goto(base + 'tools/birds.html');
    await sleep(600);
    await p.shot(join(outDir, 'gallery.png'));
    return p;
  },
  async 'gallery-hats'(b, base) {
    const p = await b.newPage({ width: 1000, height: 1500, scale: 1, mobile: false });
    await p.goto(base + 'tools/birds.html?hat');
    await sleep(600);
    await p.shot(join(outDir, 'gallery-hats.png'));
    return p;
  },
  async closeup(b, base) {
    const p = await b.newPage({ width: 1000, height: 1300, scale: 1, mobile: false });
    await p.goto(base + 'tools/birds.html?px=170&only=vermilion-flycatcher,sandhill-crane,bald-eagle,mallard,indian-peafowl,ruby-throated-hummingbird');
    await sleep(600);
    await p.shot(join(outDir, 'closeup.png'));
    return p;
  },
  async start(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html');
    await sleep(12500);
    await p.shot(join(outDir, 'start-advent.png'));
    return p;
  },
  async hunt(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(500);
    await p.eval(PLAY_LOOKS(4));
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(1500);
    await p.shot(join(outDir, 'hunt-advent.png'));
    return p;
  },
  async caught(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(3));
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(800);
    await p.eval(`window.__wc.typeAndGo(window.__wc.hunt.answer)`);
    await sleep(1500);
    await p.shot(join(outDir, 'caught-1.png'));
    await sleep(2500);
    await p.shot(join(outDir, 'caught-2.png'));
    return p;
  },
  async revealed(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=everyday');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(10));
    await sleep(2600);
    await p.shot(join(outDir, 'revealed-everyday.png'));
    return p;
  },
  async christmas(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=christmas');
    await sleep(800);
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(1200);
    await p.shot(join(outDir, 'start-christmas.png'));
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(5));
    await sleep(1200);
    await p.shot(join(outDir, 'hunt-christmas.png'));
    await p.eval(`window.__wc.typeAndGo(window.__wc.hunt.answer)`);
    await sleep(2000);
    await p.shot(join(outDir, 'caught-christmas.png'));
    return p;
  },
  async everyday(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=everyday');
    await sleep(800);
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(1200);
    await p.shot(join(outDir, 'start-everyday.png'));
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(6));
    await sleep(1000);
    await p.shot(join(outDir, 'hunt-everyday.png'));
    return p;
  },
  async keyboard(b, base) {
    const p = await b.newPage(SMALL_KEYBOARD);
    await open(p, base + 'index.html');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(7));
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(1200);
    await p.shot(join(outDir, 'small-phone-keyboard-open.png'));
    return p;
  },
  async android(b, base) {
    const p = await b.newPage(ANDROID);
    await open(p, base + 'index.html');
    await sleep(800);
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(1200);
    await p.shot(join(outDir, 'start-android-size.png'));
    return p;
  },
  async help(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html');
    await sleep(800);
    await p.eval(`document.getElementById('help-btn').click()`);
    await sleep(500);
    await p.shot(join(outDir, 'help.png'));
    return p;
  },
};

const names = wanted.length ? wanted : Object.keys(SCENES);
const server = await serveFolder(root);
const browser = await launchBrowser();
const problems = [];
try {
  for (const name of names) {
    const scene = SCENES[name];
    if (!scene) {
      problems.push(`${name}: no such scene`);
      continue;
    }
    const started = Date.now();
    let page;
    try {
      page = await scene(browser, server.url);
      console.log(`${name}: done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    } catch (err) {
      problems.push(`${name}: ${err.message}`);
    }
    if (page) {
      for (const e of page.errors) problems.push(`${name}: page error: ${e}`);
      await page.close();
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (problems.length) {
  console.log('\nProblems:');
  for (const p of problems) console.log(' - ' + p);
  process.exitCode = 1;
} else {
  console.log('\nNo page errors.');
}
