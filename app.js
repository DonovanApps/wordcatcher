// The screens of Wordcatcher, and the glue between the rules (game.js), the
// words (words.js), the seasons (seasons.js), the wording (copy.js) and the
// moving sky (flock.js).

import * as WORDS from './words.js';
import { buildLexicon, newHunt, tryGuess, bounds, boardRows, lowerBound, LOOKS_PER_HUNT, shuffle } from './game.js';
import { SEASONS, seasonFor, adventCandles } from './seasons.js';
import * as COPY from './copy.js';
import { mascotSVG } from './birds.js';
import { createSky } from './flock.js';

const $ = (id) => document.getElementById(id);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const params = new URLSearchParams(location.search);
const today = new Date();
const seasonId = SEASONS[params.get('season')] ? params.get('season') : seasonFor(today);
const season = SEASONS[seasonId];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const lex = buildLexicon(WORDS);
const app = $('app');
let sky = null;

// ------------------------------------------------------------------ kept on this phone

const STORE = 'wordcatcher.v1';

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) || {};
  } catch {
    return {};
  }
}

const saved = load();
const met = new Set(Array.isArray(saved.met) ? saved.met : []);
const played = new Set(Array.isArray(saved.played) ? saved.played : []);
let hunt = validHunt(saved.current) ? saved.current : null;

function validHunt(h) {
  return (
    !!h && h.status === 'hunting' && typeof h.answer === 'string' && lex.guideIndex.has(h.answer) &&
    Array.isArray(h.looks) && h.top < h.answer && h.answer < h.bottom
  );
}

function persist() {
  try {
    localStorage.setItem(
      STORE,
      JSON.stringify({ hunts: saved.hunts || 0, caught: saved.caught || 0, met: [...met], played: [...played], current: hunt }),
    );
  } catch {
    // Private browsing or full storage: the game still plays, it just forgets.
  }
}

// ------------------------------------------------------------------ look and layout

function applyTheme() {
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(season.colors)) {
    if (v) root.setProperty('--' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()), v);
  }
  document.querySelector('meta[name="theme-color"]').setAttribute('content', season.colors.skyTop);
  document.body.dataset.season = season.id;
}

// Keep the game inside the part of the screen the keyboard leaves visible.
function fit() {
  const vv = window.visualViewport;
  const h = Math.round(vv ? vv.height : window.innerHeight);
  app.style.height = h + 'px';
  app.style.transform = vv && vv.offsetTop > 0 ? `translateY(${vv.offsetTop}px)` : '';
  drawBranches();
  if (sky) sky.relayout();
}

function leafSVG(x, y, flip, c) {
  return `<path d="M ${x} ${y} c ${4 * flip} 2 ${7 * flip} 6 ${6 * flip} 11 c ${-5 * flip} -1 ${-8 * flip} -5 ${-6 * flip} -11 z" fill="${c.leaf}" stroke="${c.leafDark}" stroke-width="1.2"/>`;
}

function branchSVG(width, seed) {
  const c = season.colors;
  const w = Math.max(40, Math.round(width));
  const y = 10;
  const seg = 70;
  let d = `M -12 ${y}`;
  for (let x = -12, i = 0; x < w + 12; x += seg, i++) d += ` Q ${x + seg / 2} ${y + (i % 2 ? 2.2 : -2.2)} ${x + seg} ${y}`;
  let deco = '';
  let n = 0;
  for (let x = 28 + seed * 19; x < w - 8; x += 64 + ((n * 37) % 29), n++) {
    deco += leafSVG(x, y + 1, n % 2 ? 1 : -1, c);
    if (c.berry && n % 2 === 0) {
      deco += `<circle cx="${x + 10}" cy="${y + 7}" r="2.6" fill="${c.berry}" stroke="${c.branchDark}" stroke-width="0.8"/>`;
      deco += `<circle cx="${x + 14.5}" cy="${y + 5}" r="2.4" fill="${c.berry}" stroke="${c.branchDark}" stroke-width="0.8"/>`;
    }
  }
  return (
    `<svg width="${w}" height="24" viewBox="0 0 ${w} 24">${deco}` +
    `<path d="${d}" fill="none" stroke="${c.branchDark}" stroke-width="7.5" stroke-linecap="round"/>` +
    `<path d="${d}" fill="none" stroke="${c.branch}" stroke-width="5" stroke-linecap="round"/></svg>`
  );
}

function drawBranches() {
  document.querySelectorAll('.branch').forEach((el, i) => {
    const w = Math.round(el.clientWidth);
    if (el.dataset.w === String(w)) return;
    el.dataset.w = String(w);
    el.innerHTML = branchSVG(w, i);
  });
}

// Where the birds sit: along both branches, filled from the middle outwards.
function slotsNow() {
  const a = app.getBoundingClientRect();
  const lines = [];
  for (const [id, reserveRight] of [['bar-top', 60], ['bar-bottom', 0]]) {
    const br = document.querySelector(`#${id} .branch`).getBoundingClientRect();
    if (br.width < 40) continue;
    const y = br.top - a.top + 8;
    const x0 = br.left - a.left + 24;
    const x1 = br.right - a.left - 24 - reserveRight;
    const n = Math.max(1, Math.floor((x1 - x0) / 46) + 1);
    const step = n > 1 ? (x1 - x0) / (n - 1) : 0;
    const mid = x0 + ((n - 1) * step) / 2;
    const row = Array.from({ length: n }, (_, i) => ({ x: x0 + i * step, y }));
    row.sort((p, q) => Math.abs(p.x - mid) - Math.abs(q.x - mid));
    lines.push(row);
  }
  const out = [];
  const longest = Math.max(0, ...lines.map((l) => l.length));
  for (let i = 0; i < longest; i++) for (const l of lines) if (l[i]) out.push(l[i]);
  return out;
}

// ------------------------------------------------------------------ start screen

function wreathSVG() {
  const christmas = season.id === 'christmas';
  const lit = christmas ? 4 : adventCandles(today);
  const colors = ['#7a3db3', '#7a3db3', '#e98fb4', '#7a3db3'];
  let candles = '';
  [24, 42, 60, 78].forEach((x, i) => {
    const on = i < lit;
    const top = 30 + (i === 2 ? 2 : 0);
    candles += `<rect x="${x - 5}" y="${top}" width="10" height="${66 - top}" rx="2.5" fill="${colors[i]}" stroke="#2d211b" stroke-width="1.4"/>`;
    candles += `<path d="M ${x} ${top} l 0 -4" stroke="#2d211b" stroke-width="1.2"/>`;
    if (on) candles += `<path class="flame" style="animation-delay:${(-i * 0.37).toFixed(2)}s" d="M ${x} ${top - 15} C ${x + 5} ${top - 9} ${x + 4} ${top - 4} ${x} ${top - 3} C ${x - 4} ${top - 4} ${x - 5} ${top - 9} ${x} ${top - 15} Z" fill="#ffc94a" stroke="#e8892a" stroke-width="1"/>`;
  });
  if (christmas) {
    candles += `<rect x="46" y="18" width="10" height="48" rx="2.5" fill="#fffdf6" stroke="#2d211b" stroke-width="1.4"/>`;
    candles += `<path class="flame" d="M 51 3 C 56 9 55 14 51 15 C 47 14 46 9 51 3 Z" fill="#ffc94a" stroke="#e8892a" stroke-width="1"/>`;
  }
  let greens = '';
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const x = 51 + Math.cos(a) * 42;
    const y = 70 + Math.sin(a) * 11;
    greens += `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9" ry="5" transform="rotate(${((a * 180) / Math.PI + 90).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${i % 2 ? '#2f7d4f' : '#3e9460'}" stroke="#1f5f3a" stroke-width="1"/>`;
  }
  let berries = '';
  for (const [x, y] of [[18, 74], [36, 80], [66, 80], [86, 73], [51, 60], [12, 66], [90, 64]]) {
    berries += `<circle cx="${x}" cy="${y}" r="3" fill="${christmas ? '#d8232f' : '#e98fb4'}" stroke="#2d211b" stroke-width="1"/>`;
  }
  return `<svg viewBox="0 0 102 92" width="100%">${greens}${candles}${berries}</svg>`;
}

let cloudTimer = 0;

function startCloud() {
  const box = $('cloud-words');
  const spots = [[52, 6], [80, 12], [30, 16], [64, 24], [86, 32], [44, 32], [72, 44], [22, 4], [58, 50], [88, 54]];
  const words = shuffle(lex.answers).slice(0, spots.length);
  box.replaceChildren(
    ...spots.map(([x, y], i) => {
      const s = document.createElement('span');
      s.textContent = words[i];
      s.style.left = x + '%';
      s.style.top = y + '%';
      s.style.setProperty('--r', (Math.random() * 14 - 7).toFixed(1) + 'deg');
      s.style.setProperty('--delay', (Math.random() * -6).toFixed(2) + 's');
      s.style.fontSize = (15 + Math.random() * 9).toFixed(0) + 'px';
      return s;
    }),
  );
  clearInterval(cloudTimer);
  cloudTimer = setInterval(() => {
    if (document.body.dataset.screen !== 'start' || document.hidden) return;
    const spans = [...box.children];
    for (const s of spans) s.classList.remove('spotted');
    const s = pick(spans);
    s.classList.add('spotted');
    const other = pick(spans);
    if (other !== s) {
      other.classList.add('fade');
      setTimeout(() => {
        other.textContent = pick(lex.answers);
        other.classList.remove('fade');
      }, 600);
    }
  }, 1800);
}

function renderStart() {
  $('subtitle').textContent = COPY.subtitle(season.id, today);
  $('mascot').innerHTML = mascotSVG({ hat: season.hats, id: 'mascot', colors: season.colors });
  $('wreath').innerHTML = season.id === 'advent' || season.id === 'christmas' ? wreathSVG() : '';
  $('start-btn').textContent = hunt ? COPY.RESUME : COPY.START;
  $('stats').textContent = (saved.hunts || 0) > 0 || met.size > 0 ? COPY.statsLine(saved, met.size) : '';
  startCloud();
}

// ------------------------------------------------------------------ the hunt

function say(text) {
  $('say').textContent = text;
}

function beginHunt() {
  const seasonWords = season.words ? lex.seasonal[season.words] : null;
  const h = newHunt(lex, { seasonWords, played });
  if (h.startOver) for (const w of h.pool === 'seasonal' ? seasonWords : lex.answers) played.delete(w);
  delete h.startOver;
  hunt = h;
  persist();
}

function rowEl(r, side, isBranch, isNew) {
  const li = document.createElement('li');
  li.className = `row ${side}${isBranch ? ' branch-row' : ''}${r.start ? ' start-row' : ''}${isNew ? ' new' : ''}`;
  const w = document.createElement('span');
  w.className = 'w';
  w.textContent = r.word;
  const d = document.createElement('span');
  d.className = 'd';
  d.textContent = `${side === 'above' ? '↓' : '↑'} ${r.dist}`;
  d.setAttribute('aria-label', `the catch is ${r.dist} words ${side === 'above' ? 'after' : 'before'} this word`);
  li.append(w, d);
  return li;
}

function renderHunt(newWord = null) {
  const rows = boardRows(lex, hunt);
  const { lo, hi } = bounds(hunt);
  const above = rows.filter((r) => r.word < hunt.answer);
  const below = rows.filter((r) => r.word > hunt.answer);
  $('rows-above').replaceChildren(...above.map((r) => rowEl(r, 'above', r.word === lo, r.word === newWord)));
  $('rows-below').replaceChildren(...below.map((r) => rowEl(r, 'below', r.word === hi, r.word === newWord)));
  $('count').textContent = COPY.looksLabel(hunt.looks.length, LOOKS_PER_HUNT);
}

function showHunt() {
  document.body.dataset.screen = 'hunt';
  const form = $('guess-form');
  const input = $('guess');
  form.classList.remove('done');
  input.disabled = false;
  input.value = '';
  renderHunt();
  say(hunt.looks.length ? COPY.lookMessage(hunt.looks[hunt.looks.length - 1]) : COPY.OPENING);
  input.focus({ preventScroll: true });
  requestAnimationFrame(() => sky && sky.relayout());
}

function wiggle() {
  const form = $('guess-form');
  form.classList.remove('wiggle');
  void form.offsetWidth;
  form.classList.add('wiggle');
}

function onGuess(e) {
  e.preventDefault();
  if (!hunt) return;
  const input = $('guess');
  const result = tryGuess(lex, hunt, input.value);
  if (result.kind === 'look' || result.kind === 'caught' || result.kind === 'revealed') {
    hunt = result.hunt;
    persist();
    input.value = '';
    renderHunt(result.look.word);
    if (result.kind === 'look') {
      say(COPY.lookMessage(result.look));
      input.focus({ preventScroll: true });
    } else {
      finish(result.hunt);
    }
    return;
  }
  say(COPY.nudge(result));
  wiggle();
  input.focus({ preventScroll: true });
  if (result.kind !== 'empty') input.select();
}

function finish(done) {
  const caught = done.status === 'caught';
  saved.hunts = (saved.hunts || 0) + 1;
  if (caught) saved.caught = (saved.caught || 0) + 1;
  played.add(done.answer);
  hunt = null;
  persist();
  const input = $('guess');
  input.value = done.answer;
  input.disabled = true;
  input.blur();
  $('guess-form').classList.add('done');
  say(COPY.endLine(done));
  setTimeout(() => {
    document.body.classList.add('party');
    sky.celebrate();
  }, 220);
  setTimeout(() => showEnd(done, caught), 1050);
}

function showEnd(done, caught) {
  $('end-title').textContent = pick(caught ? COPY.CAUGHT_TITLES : COPY.REVEALED_TITLES);
  $('end-word').textContent = done.answer;
  $('end-line').textContent = COPY.endLine(done);
  const badge = $('end-badge');
  const badgeText = done.seasonal ? COPY.SEASON_BADGE[season.id] : null;
  badge.hidden = !badgeText;
  badge.textContent = badgeText || '';
  $('wish-lead').textContent = COPY.WISH_LEAD;
  const wishes = season.words && Math.random() < 0.7 ? COPY.WISHES[season.words] : COPY.WISHES.everyday;
  $('wish-text').textContent = pick(wishes);
  $('end-stats').textContent = COPY.statsLine(saved, met.size);
  $('end').hidden = false;
  $('again-btn').focus({ preventScroll: true });
}

function anotherHunt() {
  $('end').hidden = true;
  document.body.classList.remove('party');
  sky.newHunt();
  beginHunt();
  showHunt();
}

// ------------------------------------------------------------------ help

function openHelp() {
  const paras = [...COPY.HELP, COPY.HELP_COUNTING].map((t) => {
    const p = document.createElement('p');
    p.textContent = t;
    return p;
  });
  $('help-body').replaceChildren(...paras);
  $('credits').textContent = COPY.CREDITS;
  $('help').hidden = false;
  $('help-close').focus({ preventScroll: true });
}

function closeHelp() {
  $('help').hidden = true;
  if (document.body.dataset.screen === 'hunt' && hunt) $('guess').focus({ preventScroll: true });
}

// ------------------------------------------------------------------ start up

applyTheme();
fit();
renderStart();

$('title').textContent = COPY.TITLE;
$('guess').setAttribute('placeholder', COPY.INPUT_HINT);
$('guess-label').textContent = COPY.INPUT_LABEL;
$('go-btn').textContent = COPY.GO;
$('again-btn').textContent = COPY.AGAIN;
$('help-close').textContent = COPY.CLOSE;
$('help-title').textContent = COPY.HOW_TO;

$('start-btn').addEventListener('click', () => {
  if (!hunt) beginHunt();
  showHunt();
});
$('guess-form').addEventListener('submit', onGuess);
$('go-btn').addEventListener('mousedown', (e) => e.preventDefault());
$('again-btn').addEventListener('click', anotherHunt);
$('help-btn').addEventListener('click', openHelp);
$('help-close').addEventListener('click', closeHelp);
$('help').addEventListener('click', (e) => {
  if (e.target === $('help')) closeHelp();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('help').hidden) closeHelp();
});

sky = createSky($('sky'), {
  getSlots: slotsNow,
  onArrive: (sp) => {
    if (!met.has(sp.id)) {
      met.add(sp.id);
      persist();
    }
  },
  happyWords: season.words ? [...COPY.HAPPY_WORDS, ...COPY.HAPPY_WORDS_WINTER] : COPY.HAPPY_WORDS,
  reducedMotion,
});
sky.start();
sky.setSeason(season).then(() => sky.beginArrivals());

if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', fit);
  window.visualViewport.addEventListener('scroll', fit);
}
window.addEventListener('resize', fit);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) sky.stop();
  else sky.start();
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// A handle for the screenshot tool (tools/shots.mjs). Harmless to players.
window.__wc = {
  get hunt() {
    return hunt;
  },
  typeAndGo(word) {
    $('guess').value = word;
    $('guess-form').requestSubmit();
  },
  safeLook() {
    if (!hunt) return null;
    const { lo, hi } = bounds(hunt);
    const g = lex.guide;
    const a = lowerBound(g, lo) + 1;
    const b = lowerBound(g, hi) - 1;
    if (b < a) return null;
    const used = new Set(hunt.looks.map((l) => l.word));
    for (let tries = 0; tries < 60; tries++) {
      const i = Math.round((a + b) / 2 + (Math.random() - 0.5) * (b - a) * 0.6);
      const w = g[Math.max(a, Math.min(b, i))];
      if (w !== hunt.answer && !used.has(w) && w > lo && w < hi) return w;
    }
    return null;
  },
  fillFlock() {
    sky.fillNow();
  },
  get sky() {
    return sky.state;
  },
};
