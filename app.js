// The screens of Wordcatcher, and the glue between the rules (game.js), the
// words (words.js), the clues (clues.js), the seasons (seasons.js), the wording
// (copy.js) and the moving sky (flock.js).

import * as WORDS from './words.js';
import * as CLUE_DATA from './clues.js';
import {
  buildLexicon, newHunt, tryGuess, bounds, boardRows, lowerBound, LOOKS_PER_HUNT, shuffle, buildClues, clueFor, flockFinds,
} from './game.js';
import { SEASONS, seasonFor, adventCandles } from './seasons.js';
import * as COPY from './copy.js';
import { mascotSVG, birdSVG, CLUE_BIRD, MASCOT_HEAD } from './birds.js';
import { createSky } from './flock.js';

const $ = (id) => document.getElementById(id);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const params = new URLSearchParams(location.search);
const today = new Date();
const seasonId = SEASONS[params.get('season')] ? params.get('season') : seasonFor(today);
const season = SEASONS[seasonId];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const lex = buildLexicon(WORDS);
const clues = buildClues(CLUE_DATA);
const app = $('app');
let sky = null;
// The goldfinch: 'home' on its perch, 'going' to the middle, 'out' with its
// clue, or 'returning'.
const clue = { state: 'home', anim: null, fitted: '', helloTimer: 0, typing: false };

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
  placeClue();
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
// The top branch keeps its left end for the goldfinch and its right end for
// the help button.
function slotsNow() {
  const a = app.getBoundingClientRect();
  const lines = [];
  for (const [id, reserveLeft, reserveRight] of [['bar-top', 64, 60], ['bar-bottom', 0, 0]]) {
    const br = document.querySelector(`#${id} .branch`).getBoundingClientRect();
    if (br.width < 40) continue;
    const y = br.top - a.top + 8;
    const x0 = br.left - a.left + 24 + reserveLeft;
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
// Which way the flycatcher's head faces: 1 ahead, -1 looking over his shoulder.
let facing = 1;

// The flycatcher turns his head to the word that just lit up: tilting up and
// across, and right round when it is behind him. Angles are measured on
// screen from the middle of his head.
function lookAt(word) {
  const svg = $('mascot').querySelector('svg');
  const turn = svg && svg.querySelector('.mascot-turn');
  const tilt = svg && svg.querySelector('.mascot-tilt');
  if (reducedMotion || !turn || !tilt) return;
  const m = svg.getBoundingClientRect();
  const w = word.getBoundingClientRect();
  const dx = w.left + w.width / 2 - (m.left + MASCOT_HEAD.x * m.width);
  const dy = w.top + w.height / 2 - (m.top + MASCOT_HEAD.y * m.height);
  // Nearly overhead, he keeps facing the way he was.
  if (dx < -18) facing = -1;
  else if (dx > 60) facing = 1;
  const up = (Math.atan2(-dy, Math.abs(dx)) * 180) / Math.PI;
  const lean = -Math.max(-5, Math.min(70, up));
  turn.style.transform = `scaleX(${facing})`;
  tilt.style.transform = `rotate(${lean.toFixed(1)}deg)`;
}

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
    lookAt(s);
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
  facing = 1;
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
  hideClue(true);
  const form = $('guess-form');
  const input = $('guess');
  form.classList.remove('done');
  input.disabled = false;
  input.value = '';
  renderHunt();
  say(hunt.looks.length ? COPY.lookMessage(hunt.looks[hunt.looks.length - 1]) : COPY.OPENING);
  greetClueBird();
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
  hideClue();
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
  $('clue-bubble').classList.remove('show');
  const input = $('guess');
  input.value = done.answer;
  input.disabled = true;
  input.blur();
  $('guess-form').classList.add('done');
  say(COPY.endLine(done));
  setTimeout(() => {
    // The goldfinch hands over to the sky and joins the celebration from
    // wherever it is: its perch, or the middle of the screen.
    const goldAt = clueFeet();
    document.body.classList.add('party');
    hideClue(true);
    sky.celebrate(goldAt);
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

// ------------------------------------------------------------------ the clue bird

// The goldfinch sits on its own perch at the left end of the top branch. A tap
// brings it to the middle of the screen, growing as it comes, to tweet the
// clue; a tap anywhere, or typing, sends it home. The clue is free and can be
// heard as often as the player likes.

const FLIGHT_MS = 700;

function drawClueBird() {
  const hat = season.hats;
  $('clue-art').innerHTML = birdSVG(CLUE_BIRD, 'perch', { hat, px: 88, id: 'cb' });
  $('clue-big').innerHTML =
    '<div class="clue-big-inner">' +
    `<span class="pose perch">${birdSVG(CLUE_BIRD, 'perch', { hat, px: 380, id: 'cg' })}</span>` +
    `<span class="pose fly up">${birdSVG(CLUE_BIRD, 'up', { hat, px: 532, id: 'cu' })}</span>` +
    `<span class="pose fly down">${birdSVG(CLUE_BIRD, 'down', { hat, px: 532, id: 'cd' })}</span>` +
    '</div>';
}

// At the start of every hunt the goldfinch says hello with its "Clue?" tag,
// and the first time it takes its perch it counts as a bird met.
function greetClueBird() {
  const btn = $('clue-btn');
  btn.classList.add('hello');
  clearTimeout(clue.helloTimer);
  clue.helloTimer = setTimeout(() => btn.classList.remove('hello'), 3500);
  if (!met.has(CLUE_BIRD.id)) {
    met.add(CLUE_BIRD.id);
    persist();
  }
}

// While the "Clue?" tag shows, bird names in the sky keep clear of it: where
// the tag is, in the sky's own measure.
function tagGuard() {
  if (document.body.dataset.screen !== 'hunt' || document.body.classList.contains('party')) return null;
  if (!$('clue-btn').classList.contains('hello')) return null;
  const c = $('sky').getBoundingClientRect();
  const t = $('clue-tag').getBoundingClientRect();
  return { left: t.left - c.left, right: t.right - c.left, top: t.top - c.top, bottom: t.bottom - c.top };
}

function clueText() {
  return clueFor(clues, hunt, season.words) || COPY.spareClue(hunt.answer);
}

function setBubble(text) {
  const full = COPY.clueTweet(text);
  const cut = full.lastIndexOf(COPY.TWEET);
  const chirp = document.createElement('span');
  chirp.className = 'chirp';
  chirp.textContent = full.slice(cut);
  $('clue-text').replaceChildren(full.slice(0, cut).trimEnd(), chirp);
}

// The big goldfinch is as large as the space under the bubble allows.
function sizeClue() {
  const st = $('clue-stage');
  st.classList.toggle('tight', st.clientHeight < 300);
  const cs = getComputedStyle(st);
  const room =
    st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - (parseFloat(cs.rowGap) || 0) - $('clue-bubble').offsetHeight;
  const w = Math.round(Math.max(64, Math.min(app.clientWidth * 0.46, room / 1.2, 190)));
  const big = $('clue-big');
  big.style.width = w + 'px';
  big.style.height = Math.round(w * 1.2) + 'px';
  clue.fitted = `${st.clientWidth}x${st.clientHeight}`;
}

// The perched goldfinch's place and size, measured from the big goldfinch's
// resting place in the middle. Both measures ignore any flight in progress.
function perchOffset() {
  const st = $('clue-stage').getBoundingClientRect();
  const btn = $('clue-btn').getBoundingClientRect();
  const art = $('clue-art');
  const big = $('clue-big');
  return {
    dx: btn.left + art.offsetLeft - st.left - big.offsetLeft,
    dy: btn.top + art.offsetTop - st.top - big.offsetTop,
    s: art.offsetWidth / big.offsetWidth,
  };
}

// From the perch to the middle: a glide along the top, then a swoop down,
// growing as it comes. Played backwards, the flight home.
function flightFrames() {
  const { dx, dy, s } = perchOffset();
  const cx = dx * 0.3;
  const cy = dy * 1.15;
  const frames = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const u = 1 - t;
    const x = u * u * dx + 2 * u * t * cx;
    const y = u * u * dy + 2 * u * t * cy;
    const k = s + (1 - s) * t * t;
    frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${k.toFixed(4)})` });
  }
  return frames;
}

function showClue(text = null) {
  if (!hunt || document.body.classList.contains('party')) return;
  const line = text || clueText();
  setBubble(line);
  say(COPY.clueLine(line));
  const big = $('clue-big');
  const btn = $('clue-btn');
  btn.classList.remove('hello');
  if (clue.state === 'out') {
    sizeClue();
    return;
  }
  if (clue.state === 'going') return;
  if (clue.state === 'returning' && clue.anim) {
    // Turn around mid-flight.
    clue.state = 'going';
    big.classList.remove('homeward');
    clue.anim.reverse();
    return;
  }
  $('clue-stage').hidden = false;
  sizeClue();
  btn.classList.add('out');
  clue.state = 'going';
  if (reducedMotion) {
    arriveOut();
    return;
  }
  big.classList.add('flying');
  clue.anim = big.animate(flightFrames(), { duration: FLIGHT_MS, easing: 'ease-in-out', fill: 'both' });
  clue.anim.onfinish = flightDone;
}

function flightDone() {
  if (clue.state === 'going') arriveOut();
  else if (clue.state === 'returning') arriveHome();
}

function endFlight() {
  if (!clue.anim) return;
  clue.anim.onfinish = null;
  clue.anim.cancel();
  clue.anim = null;
}

function arriveOut() {
  endFlight();
  clue.state = 'out';
  const big = $('clue-big');
  big.classList.remove('flying', 'homeward');
  $('clue-bubble').classList.add('show');
  if (!reducedMotion) {
    big.classList.remove('tweet');
    void big.offsetWidth;
    big.classList.add('tweet');
  }
}

// now: straight home, with no flight (a new hunt, the help card, the end).
function hideClue(now = false) {
  if (clue.state === 'home') return;
  if (now || reducedMotion) {
    arriveHome();
    return;
  }
  if (clue.state === 'returning') return;
  $('clue-bubble').classList.remove('show');
  const big = $('clue-big');
  big.classList.remove('tweet');
  big.classList.add('flying', 'homeward');
  if (clue.state === 'going' && clue.anim) {
    clue.state = 'returning';
    clue.anim.reverse();
    return;
  }
  clue.state = 'returning';
  clue.anim = big.animate(flightFrames(), { duration: FLIGHT_MS * 0.85, easing: 'ease-in-out', fill: 'both' });
  clue.anim.reverse();
  clue.anim.onfinish = flightDone;
}

function arriveHome() {
  endFlight();
  clue.state = 'home';
  $('clue-big').classList.remove('flying', 'homeward', 'tweet');
  $('clue-bubble').classList.remove('show');
  $('clue-stage').hidden = true;
  $('clue-btn').classList.remove('out');
}

// The screen changed size (the keyboard, a turn of the phone) while the
// goldfinch was away from its perch.
function placeClue() {
  if (clue.state === 'home') return;
  const st = $('clue-stage');
  if (`${st.clientWidth}x${st.clientHeight}` === clue.fitted) return;
  if (clue.state === 'returning') {
    arriveHome();
    return;
  }
  sizeClue();
  if (clue.state === 'going') arriveOut();
}

// Where the goldfinch's feet are right now, in the sky's own measure.
function clueFeet() {
  const canvas = $('sky').getBoundingClientRect();
  const r = (clue.state === 'home' ? $('clue-art') : $('clue-big')).getBoundingClientRect();
  return { x: r.left + r.width / 2 - canvas.left, y: r.top + r.height * 0.8 - canvas.top };
}

// ------------------------------------------------------------------ help

function openHelp() {
  hideClue(true);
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
$('clue-btn').setAttribute('aria-label', COPY.CLUE_ASK);
$('clue-tag').textContent = COPY.CLUE_TAG;
$('flock-btn').textContent = COPY.FLOCK_FIND;
drawClueBird();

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
  if (e.key !== 'Escape') return;
  if (!$('help').hidden) closeHelp();
  else hideClue();
});

// The goldfinch. Its buttons keep the typing box focused, so the keyboard
// stays up.
$('clue-btn').addEventListener('pointerdown', () => {
  clue.typing = document.activeElement === $('guess');
});
$('clue-btn').addEventListener('mousedown', (e) => e.preventDefault());
$('clue-btn').addEventListener('click', () => {
  if (clue.state === 'out' || clue.state === 'going') hideClue();
  else showClue();
  if (clue.typing && document.activeElement !== $('guess')) $('guess').focus({ preventScroll: true });
  clue.typing = false;
});
$('flock-btn').addEventListener('mousedown', (e) => e.preventDefault());
$('flock-btn').addEventListener('click', () => {
  if (hunt && clue.state === 'out') finish(flockFinds(hunt));
});
$('guess').addEventListener('input', () => hideClue());
// A tap anywhere else sends the goldfinch home.
document.addEventListener(
  'pointerdown',
  (e) => {
    if (clue.state !== 'out' && clue.state !== 'going') return;
    if (e.target instanceof Element && e.target.closest('#flock-btn, #clue-btn')) return;
    hideClue();
  },
  true,
);

sky = createSky($('sky'), {
  getSlots: slotsNow,
  onArrive: (sp) => {
    if (!met.has(sp.id)) {
      met.add(sp.id);
      persist();
    }
  },
  happyWords: season.words ? [...COPY.HAPPY_WORDS, ...COPY.HAPPY_WORDS_WINTER] : COPY.HAPPY_WORDS,
  getLabelGuard: tagGuard,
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
  // Lights word i of the start screen's cloud and turns the flycatcher's head
  // to it; the cloud then holds still for the picture.
  look(i) {
    clearInterval(cloudTimer);
    const spans = [...$('cloud-words').children];
    for (const s of spans) s.classList.remove('spotted');
    spans[i].classList.add('spotted');
    lookAt(spans[i]);
  },
  // A bird with its name showing, hanging just under the "Clue?" tag.
  nameByTag() {
    const c = $('sky').getBoundingClientRect();
    const t = $('clue-tag').getBoundingClientRect();
    sky.labelNow(t.left + t.width / 2 - c.left, t.bottom + 22 - c.top);
  },
  get sky() {
    return sky.state;
  },
  clue() {
    showClue();
  },
  clueHome() {
    hideClue();
  },
  // Shows the longest clue of all, to check it fits the bubble.
  longestClue() {
    const all = [...clues.everyday.values(), ...Object.values(clues.seasonal).flatMap((m) => [...m.values()])];
    const longest = all.reduce((a, b) => (b.length > a.length ? b : a), '');
    showClue(longest);
    return longest;
  },
  flockFind() {
    $('flock-btn').click();
  },
  // Sets up a hunt around a given catch, e.g. { answer: 'joy', top: 'joust', bottom: 'juice' }.
  stage(h) {
    hunt = { looks: [], status: 'hunting', seasonal: false, pool: 'everyday', ...h };
    persist();
    showHunt();
  },
};
