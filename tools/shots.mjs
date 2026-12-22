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
  // The goldfinch up close, without and with its Christmas hat.
  async goldfinch(b, base) {
    const p = await b.newPage({ width: 1000, height: 720, scale: 1, mobile: false });
    await p.goto(base + 'tools/birds.html?px=170&only=american-goldfinch');
    await sleep(600);
    await p.shot(join(outDir, 'goldfinch.png'));
    await p.goto(base + 'tools/birds.html?px=170&only=american-goldfinch&hat');
    await sleep(600);
    await p.shot(join(outDir, 'goldfinch-hat.png'));
    return p;
  },
  // The home-screen icon: large, at an iPhone's size, and in Android's round crop.
  async icon(b, base) {
    const p = await b.newPage({ width: 760, height: 544, scale: 1, mobile: false });
    // Any page of the local copy will do, so the pictures load from it.
    await p.goto(base + 'tools/birds.html');
    await p.eval(`(async () => {
      document.body.innerHTML =
        '<div style="display:flex;gap:16px;align-items:flex-start">' +
        '<img src="../icons/icon-512.png" width="512" height="512">' +
        '<div style="display:grid;gap:16px"><img src="../icons/apple-touch-icon.png" width="180" height="180">' +
        '<img src="../icons/icon-192.png" width="192" height="192" style="border-radius:50%"></div></div>';
      await Promise.all([...document.images].map((i) => i.decode()));
    })()`);
    await sleep(200);
    await p.shot(join(outDir, 'icon.png'));
    return p;
  },
  async start(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html');
    await sleep(12500);
    await p.shot(join(outDir, 'start-advent.png'));
    return p;
  },
  // The flycatcher turning his head to a lit word: ahead and up, behind him,
  // and nearly overhead.
  async 'start-look'(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html');
    await sleep(800);
    await p.eval(`window.__wc.fillFlock()`);
    for (const [i, name] of [[1, 'ahead'], [7, 'behind'], [2, 'overhead']]) {
      await p.eval(`window.__wc.look(${i})`);
      await sleep(900);
      await p.shot(join(outDir, `start-look-${name}.png`));
    }
    return p;
  },
  // At the start of a hunt: a bird's name sits beside the "Clue?" tag, not behind it.
  async 'name-by-tag'(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=advent');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(300);
    await p.eval(`window.__wc.nameByTag()`);
    await sleep(700);
    await p.shot(join(outDir, 'name-by-tag.png'));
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
  // A wide opening gap, so ten looks always fit before the catch is found.
  async revealed(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=everyday');
    await sleep(800);
    await p.eval(`window.__wc.stage({ answer: 'market', top: 'apple', bottom: 'yellow' })`);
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
  // The goldfinch on its perch, saying hello at the start of a hunt.
  async 'clue-perch'(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=advent');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(1600);
    await p.shot(join(outDir, 'clue-perch-advent.png'));
    return p;
  },
  // Out with its clue, then home again with the clue in the message line.
  async clue(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=everyday');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(3));
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(600);
    await p.eval(`window.__wc.clue()`);
    await sleep(1600);
    await p.shot(join(outDir, 'clue-out-everyday.png'));
    await p.eval(`window.__wc.clueHome()`);
    await sleep(1200);
    await p.shot(join(outDir, 'clue-home-everyday.png'));
    return p;
  },
  // Brad's own example: joy between joust and juice, at Christmas.
  async 'clue-joy'(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=christmas');
    await sleep(800);
    await p.eval(`window.__wc.stage({ answer: 'joy', top: 'joust', bottom: 'juice', seasonal: true, pool: 'seasonal' })`);
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(800);
    await p.eval(`window.__wc.clue()`);
    await sleep(1600);
    await p.shot(join(outDir, 'clue-joy-christmas.png'));
    return p;
  },
  // A small phone with the keyboard up: the usual clue, then the longest clue of all.
  async 'clue-keyboard'(b, base) {
    const p = await b.newPage(SMALL_KEYBOARD);
    await open(p, base + 'index.html?season=advent');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(6));
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(600);
    await p.eval(`window.__wc.clue()`);
    await sleep(1600);
    await p.shot(join(outDir, 'clue-small-keyboard.png'));
    await p.eval(`window.__wc.longestClue()`);
    await sleep(800);
    await p.shot(join(outDir, 'clue-longest-small-keyboard.png'));
    return p;
  },
  async 'clue-android'(b, base) {
    const p = await b.newPage(ANDROID);
    await open(p, base + 'index.html?season=advent');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(4));
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(600);
    await p.eval(`window.__wc.clue()`);
    await sleep(1600);
    await p.shot(join(outDir, 'clue-android.png'));
    return p;
  },
  // "Let the flock find it": the ending it leads to.
  async 'flock-found'(b, base) {
    const p = await b.newPage(IPHONE);
    await open(p, base + 'index.html?season=everyday');
    await sleep(800);
    await p.eval(`document.getElementById('start-btn').click()`);
    await sleep(400);
    await p.eval(PLAY_LOOKS(2));
    await p.eval(`window.__wc.fillFlock()`);
    await sleep(600);
    await p.eval(`window.__wc.clue()`);
    await sleep(1600);
    await p.eval(`window.__wc.flockFind()`);
    await sleep(1500);
    await p.shot(join(outDir, 'flock-found-1.png'));
    await sleep(2500);
    await p.shot(join(outDir, 'flock-found-2.png'));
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
