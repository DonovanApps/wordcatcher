// Checks Wordcatcher's rules, words, clues, seasons and wording, and that the
// phone's offline copy is complete. Runs in a few seconds, reads only the game's own
// folder and changes nothing.
//
// Usage: node tools/check-rules.mjs

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as WORDS from '../words.js';
import * as CLUE_DATA from '../clues.js';
import {
  LOOKS_PER_HUNT,
  SEASONAL_SHARE,
  boardRows,
  bounds,
  buildClues,
  buildLexicon,
  clueEntries,
  clueFor,
  distanceBetween,
  flockFinds,
  newHunt,
  seededRandom,
  tryGuess,
} from '../game.js';
import { adventCandles, dayOfChristmas, daysToChristmas, seasonFor } from '../seasons.js';
import * as COPY from '../copy.js';
import { CLUE_BIRD, FLOCK, SPECIES, birdSVG, iconSVG, mascotSVG } from '../birds.js';
import { contentHash, swFiles } from './stamp-sw.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
let passed = 0;

function check(name, ok, detail = '') {
  if (ok) passed++;
  else failures.push(detail ? `${name}: ${detail}` : name);
}

const started = Date.now();
const lex = buildLexicon(WORDS);
const g = lex.guide;
const rng = seededRandom(20261221);

// ------------------------------------------------------------------ words

check('the field guide is in order with no repeats', g.every((w, i) => i === 0 || g[i - 1] < w));
check('the field guide holds over 15,000 words', g.length > 15000, String(g.length));
check('at least 2,000 everyday hidden words', lex.answers.length >= 2000, String(lex.answers.length));
check('no everyday hidden word appears twice', new Set(lex.answers).size === lex.answers.length);

const never = new Set(
  readFileSync(join(root, 'tools/answer-exclude.txt'), 'utf8')
    .replace(/#.*$/gm, '')
    .split(/\s+/)
    .filter(Boolean),
);
const banned = lex.answers.filter((w) => never.has(w));
check('no hidden word is on the never-hide list', banned.length === 0, banned.slice(0, 12).join(' '));

const uncounted = lex.answers.filter((w) => !lex.guideIndex.has(w));
check('every hidden word is in the field guide', uncounted.length === 0, uncounted.slice(0, 12).join(' '));
const unaccepted = lex.answers.filter((w) => !lex.valid.has(w));
check('every hidden word is accepted as a guess', unaccepted.length === 0, unaccepted.slice(0, 12).join(' '));

for (const [name, list] of Object.entries(lex.seasonal)) {
  check(`at least 80 ${name} hidden words`, list.length >= 80, String(list.length));
  const odd = list.filter((w) => !lex.guideIndex.has(w) || !lex.valid.has(w));
  check(`every ${name} word is counted and accepted`, odd.length === 0, odd.join(' '));
}

const forms = ['birds', 'running', 'catches', 'flew', 'colour', 'color'];
check('plurals, verb forms and both spellings are accepted', forms.every((w) => lex.valid.has(w)), forms.filter((w) => !lex.valid.has(w)).join(' '));
check('the outer start words are in the field guide', WORDS.SENTINELS.every((w) => lex.guideIndex.has(w)));
check(
  'every hidden word sits between the outer start words',
  [...lex.answers, ...Object.values(lex.seasonal).flat()].every((w) => w > WORDS.SENTINELS[0] && w < WORDS.SENTINELS[1]),
);

// ------------------------------------------------------------------ distances

function countByHand(guess, answer) {
  if (guess === answer) return 0;
  let n = 0;
  for (const w of g) {
    if (guess < answer ? w > guess && w <= answer : w >= answer && w < guess) n++;
  }
  return n;
}

const accepted = [...lex.valid];
let mismatch = '';
for (let i = 0; i < 200 && !mismatch; i++) {
  const answer = lex.answers[Math.floor(rng() * lex.answers.length)];
  const guess = accepted[Math.floor(rng() * accepted.length)];
  const fast = distanceBetween(lex, guess, answer);
  const slow = countByHand(guess, answer);
  if (fast !== slow) mismatch = `${guess} to ${answer}: ${fast}, counted by hand ${slow}`;
}
check('"words away" matches a word-by-word count', !mismatch, mismatch);

const gi = lex.guideIndex.get('garden');
check('the field-guide word just before the catch is 1 word away', distanceBetween(lex, g[gi - 1], 'garden') === 1);
check('the field-guide word just after the catch is 1 word away', distanceBetween(lex, g[gi + 1], 'garden') === 1);
check('the catch itself is 0 words away', distanceBetween(lex, 'garden', 'garden') === 0);

// ------------------------------------------------------------------ new hunts

const startPool = new Set([...lex.answers, ...WORDS.SENTINELS]);
let outOfOrder = '';
let oddStart = '';
let spanMin = Infinity;
let spanMax = 0;
for (let i = 0; i < 5000; i++) {
  const h = newHunt(lex, { rng });
  if (!(h.top < h.answer && h.answer < h.bottom)) outOfOrder = `${h.top} / ${h.answer} / ${h.bottom}`;
  if (!startPool.has(h.top) || !startPool.has(h.bottom)) oddStart = `${h.top} / ${h.bottom}`;
  const span = lex.guideIndex.get(h.bottom) - lex.guideIndex.get(h.top);
  spanMin = Math.min(spanMin, span);
  spanMax = Math.max(spanMax, span);
}
check('the catch always sits between the two start words', !outOfOrder, outOfOrder);
check('start words are everyday words', !oddStart, oddStart);
check('the gap between start words stays playable', spanMin >= 15 && spanMax <= 1400, `${spanMin} to ${spanMax}`);

let seasonalCount = 0;
const N = 6000;
for (let i = 0; i < N; i++) if (newHunt(lex, { rng, seasonWords: lex.seasonal.winter }).seasonal) seasonalCount++;
const share = seasonalCount / N;
check('in season, about one hunt in three hides a seasonal word', Math.abs(share - SEASONAL_SHARE) < 0.03, share.toFixed(3));
let offSeason = 0;
for (let i = 0; i < 2000; i++) if (newHunt(lex, { rng }).seasonal) offSeason++;
check('out of season, no hunt hides a seasonal word', offSeason === 0, String(offSeason));

const seen = new Set();
let repeated = '';
for (let i = 0; i < lex.answers.length && !repeated; i++) {
  const h = newHunt(lex, { rng, played: seen });
  if (seen.has(h.answer)) repeated = h.answer;
  seen.add(h.answer);
}
check('no hidden word repeats until every word has had a turn', !repeated && seen.size === lex.answers.length, repeated || String(seen.size));
check('after every word has had a turn, the list starts over', newHunt(lex, { rng, played: seen }).startOver === true);

// ------------------------------------------------------------------ looks

const h0 = { answer: 'garden', seasonal: false, top: 'flower', bottom: 'house', looks: [], status: 'hunting' };
let r = tryGuess(lex, h0, '');
check('an empty guess uses no look', r.kind === 'empty' && r.hunt.looks.length === 0);
r = tryGuess(lex, h0, 'b1rd');
check('a guess with other characters uses no look', r.kind === 'letters' && r.hunt.looks.length === 0);
r = tryGuess(lex, h0, 'gxqzt');
check('a word the game does not know uses no look', r.kind === 'unknown' && r.hunt.looks.length === 0);
r = tryGuess(lex, h0, 'apple');
check('a word outside the branches uses no look', r.kind === 'outside' && r.hunt.looks.length === 0);
r = tryGuess(lex, h0, 'flower');
check('a branch word uses no look', r.kind === 'branch' && r.hunt.looks.length === 0);
r = tryGuess(lex, h0, '  Gate ');
check(
  'a good look counts, whatever the capitals and spaces',
  r.kind === 'look' && r.hunt.looks.length === 1 && r.look.word === 'gate' && r.look.after === false && r.look.dist > 0,
);
const h1 = r.hunt;
check('the original hunt is left unchanged by a look', h0.looks.length === 0);
r = tryGuess(lex, h1, 'gate');
check('a word already looked at uses no look', r.kind === 'repeat' && r.hunt.looks.length === 1);
check('the branches close in after a look', bounds(h1).lo === 'flower' && bounds(h1).hi === 'gate');
const rows = boardRows(lex, h1);
check(
  'the board lists start words and looks in alphabetical order',
  rows.map((x) => x.word).join(' ') === 'flower gate house',
  rows.map((x) => x.word).join(' '),
);
r = tryGuess(lex, h1, 'GARDEN');
check('typing the catch ends the hunt as caught', r.kind === 'caught' && r.hunt.status === 'caught' && r.hunt.looks.length === 2);
check('nothing more happens once a hunt has ended', tryGuess(lex, r.hunt, 'game').kind === 'over');

let h = h0;
for (const w of ['fog', 'fork', 'friend', 'fruit', 'fun', 'gallon', 'game', 'gang', 'garage', 'gas']) {
  r = tryGuess(lex, h, w);
  h = r.hunt;
}
check(
  'the tenth look ends the hunt and shows the catch',
  r.kind === 'revealed' && h.status === 'revealed' && h.looks.length === LOOKS_PER_HUNT,
  `${r.kind}, ${h.looks.length} looks`,
);

const found = flockFinds(h1);
check(
  'the flock can find the catch at any time, and no look is used',
  found.status === 'revealed' && found.looks.length === h1.looks.length && h1.status === 'hunting' && flockFinds(h0).looks.length === 0,
);
check('nothing more happens once the flock has found it', tryGuess(lex, found, 'game').kind === 'over' && flockFinds(found) === found);
check(
  'the ending says the flock found it, and ten looks keep their own ending',
  COPY.endLine(found).includes('flock') && COPY.endLine({ status: 'revealed', looks: Array(LOOKS_PER_HUNT).fill({}) }) !== COPY.endLine(found),
);

// ------------------------------------------------------------------ clues

function commonPrefix(a, b) {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

// True when a word in a clue is the hidden word or one of its relatives. It errs
// toward flagging (star / start): a flagged clue is reworded.
function sameFamily(token, word) {
  if (token === word) return true;
  if (word.length === 3) return token.startsWith(word) || token.endsWith(word);
  if (token.includes(word)) return true;
  if (token.length >= 4 && word.startsWith(token)) return true;
  return commonPrefix(token, word) >= Math.max(4, Math.min(token.length, word.length) - 2);
}

const clues = buildClues(CLUE_DATA);
const clueLists = [
  ['everyday', CLUE_DATA.CLUES, lex.answers],
  ...Object.entries(CLUE_DATA.SEASONAL_CLUES).map(([name, text]) => [name, text, lex.seasonal[name]]),
];

const noClue = lex.answers.filter((w) => !clues.everyday.has(w));
check('every everyday hidden word has a clue', noClue.length === 0, `${noClue.length} without: ${noClue.slice(0, 12).join(' ')}`);
for (const [name, list] of Object.entries(lex.seasonal)) {
  const none = list.filter((w) => !clues.seasonal[name]?.has(w));
  check(`every ${name} hidden word has a ${name} clue`, none.length === 0, `${none.length} without: ${none.slice(0, 12).join(' ')}`);
}

const strays = [];
const doubles = [];
const plain = [];
const joined = [];
const long = [];
const kin = [];
const allClues = [];
for (const [name, text, words] of clueLists) {
  const pool = new Set(words || []);
  const seenWords = new Set();
  for (const raw of text.split('\n')) if (raw.trim() && raw.indexOf('|') <= 0) plain.push(`${name}: ${raw.trim()}`);
  for (const [word, c] of clueEntries(text)) {
    if (!pool.has(word)) strays.push(`${name}: ${word}`);
    if (seenWords.has(word)) doubles.push(`${name}: ${word}`);
    seenWords.add(word);
    if (!c.includes('...') || /[^\x20-\x7e]/.test(c) || /[`\\|$]/.test(c)) plain.push(`${word}|${c}`);
    if (/[A-Za-z]\.\.\.|\.\.\.[A-Za-z]|\.\.\.\.\s*$/.test(c)) joined.push(`${word}|${c}`);
    if (c.length > 64) long.push(`${word} (${c.length})`);
    if ((c.toLowerCase().match(/[a-z]+/g) || []).some((t) => sameFamily(t, word))) kin.push(`${word}|${c}`);
    allClues.push([name, word, c]);
  }
}
check('every clue belongs to a hidden word', strays.length === 0, strays.slice(0, 12).join(', '));
check('no word has two clues in one list', doubles.length === 0, doubles.join(', '));
check('every clue shows where the word goes, in plain characters', plain.length === 0, plain.slice(0, 8).join(' / '));
check('every gap takes the word just as it is (no letters joined on, no period after a last gap)', joined.length === 0, joined.slice(0, 8).join(' / '));
check('every clue fits the bubble (64 characters at most)', long.length === 0, long.slice(0, 12).join(', '));
check('no clue holds its own word or a relative of it', kin.length === 0, `${kin.length}: ${kin.slice(0, 8).join(' / ')}`);

const byText = new Map();
for (const [, word, c] of allClues) {
  const k = c.toLowerCase();
  if (!byText.has(k)) byText.set(k, new Set());
  byText.get(k).add(word);
}
const shared = [...byText.entries()].filter(([, ws]) => ws.size > 1).map(([c, ws]) => `${[...ws].join(' + ')}: ${c}`);
const sameTwice = Object.values(clues.seasonal).flatMap((m) => [...m.keys()].filter((w) => clues.everyday.get(w) === m.get(w)));
check(
  'no two words share a clue, and a word hidden both ways has two different clues',
  shared.length === 0 && sameTwice.length === 0,
  [...shared, ...sameTwice].slice(0, 8).join(' / '),
);

const kinYes = [['gardener', 'garden'], ['joyful', 'joy'], ['enjoy', 'joy'], ['happiness', 'happy'], ['snowball', 'snow'], ['decision', 'decide']];
const kinNo = [['garlic', 'garden'], ['jolly', 'joy'], ['snap', 'snow'], ['to', 'toy']];
check(
  "the family test knows a word's relatives",
  kinYes.every(([t, w]) => sameFamily(t, w)) && kinNo.every(([t, w]) => !sameFamily(t, w)),
);

const joyClue = (seasonal, set) => clueFor(clues, { answer: 'joy', seasonal }, set);
check(
  'a seasonal catch gets its seasonal clue, an everyday catch its everyday one',
  joyClue(true, 'winter') === clues.seasonal.winter?.get('joy') &&
    joyClue(true, null) === clues.seasonal.winter?.get('joy') &&
    joyClue(false, 'winter') === clues.everyday.get('joy') &&
    joyClue(true, 'winter') !== joyClue(false, 'winter'),
);

const spills = lex.answers.filter((w) => (COPY.spareClue(w).toLowerCase().match(/[a-z]+/g) || []).includes(w));
check(
  'the spare clue never spells the word, only its first letter and length',
  spills.length === 0 && COPY.spareClue('joy').includes('“j”') && COPY.spareClue('joy').includes('3'),
  spills.join(' '),
);

// ------------------------------------------------------------------ seasons

const day = (y, m, d) => new Date(y, m - 1, d);
const dates = [
  [day(2026, 11, 28), 'everyday'],
  [day(2026, 11, 29), 'advent'],
  [day(2026, 12, 21), 'advent'],
  [day(2026, 12, 24), 'advent'],
  [day(2026, 12, 25), 'christmas'],
  [day(2027, 1, 1), 'christmas'],
  [day(2027, 1, 5), 'christmas'],
  [day(2027, 1, 6), 'everyday'],
  [day(2027, 7, 4), 'everyday'],
  [day(2027, 11, 27), 'everyday'],
  [day(2027, 11, 28), 'advent'],
  [day(2022, 11, 26), 'everyday'],
  [day(2022, 11, 27), 'advent'],
];
const wrongDates = dates.filter(([d, s]) => seasonFor(d) !== s).map(([d, s]) => `${d.toDateString()} gave ${seasonFor(d)}, not ${s}`);
check('each date falls in the right season', wrongDates.length === 0, wrongDates.join('; '));
check(
  'Advent candles: one more each Sunday',
  [[day(2026, 11, 29), 1], [day(2026, 12, 6), 2], [day(2026, 12, 13), 3], [day(2026, 12, 20), 4], [day(2026, 12, 21), 4]].every(([d, n]) => adventCandles(d) === n),
);
check('Christmas runs from day 1 to day 12', dayOfChristmas(day(2026, 12, 25)) === 1 && dayOfChristmas(day(2027, 1, 5)) === 12);
check('the countdown to Christmas counts days', daysToChristmas(day(2026, 12, 21)) === 4);

// ------------------------------------------------------------------ always positive

const UNHAPPY = /\b(wrong|fail(s|ed|ure)?|lose|loses|losing|lost|loser|miss|missed|misses|missing|incorrect|sorry|oops|game over|bad|unfortunately|invalid|error|no luck|try again|give up|dead|die)\b/i;
function texts(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) texts(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) texts(v, out);
  return out;
}
const said = texts(Object.values(COPY).filter((v) => typeof v !== 'function'));
for (const look of [
  { word: 'gate', dist: 1, after: false },
  { word: 'fog', dist: 3, after: true },
  { word: 'fun', dist: 20, after: true },
  { word: 'apple', dist: 90, after: true },
  { word: 'zebra', dist: 400, after: false },
]) {
  for (let i = 0; i < 12; i++) said.push(COPY.lookMessage(look, seededRandom(i + 1)));
}
for (const kind of ['empty', 'letters', 'repeat', 'branch', 'outside', 'unknown']) said.push(COPY.nudge({ kind, word: 'gate', lo: 'flower', hi: 'house' }));
for (const n of [1, 3, 6]) said.push(COPY.endLine({ status: 'caught', looks: Array(n).fill({}) }));
said.push(COPY.endLine({ status: 'revealed', looks: Array(10).fill({}) }));
said.push(COPY.statsLine({ hunts: 1, caught: 0 }, 1), COPY.statsLine({ hunts: 5, caught: 3 }, 12), COPY.looksLabel(0, 10), COPY.looksLabel(4, 10));
for (const [s, d] of [
  ['advent', day(2026, 12, 21)],
  ['advent', day(2026, 12, 24)],
  ['christmas', day(2026, 12, 25)],
  ['christmas', day(2026, 12, 31)],
  ['christmas', day(2027, 1, 1)],
  ['christmas', day(2027, 1, 3)],
  ['everyday', day(2027, 3, 1)],
]) {
  said.push(COPY.subtitle(s, d));
}
said.push(...SPECIES.map((s) => s.name));
for (const [, , c] of allClues) said.push(COPY.clueTweet(c), COPY.clueLine(c));
said.push(COPY.spareClue('joy'), COPY.clueTweet(COPY.spareClue('garden')));
said.push(COPY.endLine({ status: 'revealed', looks: [] }), COPY.endLine({ status: 'revealed', looks: Array(3).fill({}) }));
const unhappy = said.filter((t) => UNHAPPY.test(t));
check(`every one of the game's ${said.length} lines is happy`, unhappy.length === 0, unhappy.slice(0, 12).join(' | '));
check('looking, nudging and ending lines are never empty', said.every((t) => t.trim().length > 0));

// ------------------------------------------------------------------ birds

check('at least 20 species, each listed once', SPECIES.length >= 20 && new Set(SPECIES.map((s) => s.id)).size === SPECIES.length, String(SPECIES.length));
let badDrawing = '';
for (const sp of SPECIES) {
  for (const pose of ['perch', 'up', 'down']) {
    for (const hat of [false, true]) {
      const svg = birdSVG(sp, pose, { hat });
      if (!svg.startsWith('<svg') || /undefined|NaN|null/.test(svg)) badDrawing = `${sp.name}, ${pose}${hat ? ', with hat' : ''}`;
    }
  }
}
check('every bird draws in every pose, with and without a Santa hat', !badDrawing, badDrawing);
check('the mascot and the icon draw', !/undefined|NaN|null/.test(mascotSVG() + mascotSVG({ hat: true }) + iconSVG()));
const flockCode = readFileSync(join(root, 'flock.js'), 'utf8');
check(
  'the goldfinch is the clue bird, and the arriving flock leaves it out',
  CLUE_BIRD?.id === 'american-goldfinch' &&
    !FLOCK.includes(CLUE_BIRD) &&
    FLOCK.length === SPECIES.length - 1 &&
    !/(shuffle|pickOne)\(SPECIES\)/.test(flockCode),
);

// ------------------------------------------------------------------ the phone's copy

const swText = readFileSync(join(root, 'sw.js'), 'utf8');
const kept = swFiles(swText);
const absent = kept.filter((f) => f !== './' && !existsSync(join(root, f)));
check('every file the phone keeps exists', absent.length === 0, absent.join(' '));

const modules = new Set();
const pending = ['app.js'];
while (pending.length) {
  const file = pending.pop();
  if (modules.has(file)) continue;
  modules.add(file);
  for (const m of readFileSync(join(root, file), 'utf8').matchAll(/from '\.\/([^']+)'/g)) pending.push(m[1]);
}
const notKept = [...modules, 'index.html', 'styles.css', 'manifest.webmanifest'].filter((f) => !kept.includes(f));
check('the phone keeps every file the game loads', notKept.length === 0, notKept.join(' '));

const crlf = kept.filter((f) => f !== './' && !f.endsWith('.png') && readFileSync(join(root, f), 'utf8').includes('\r\n'));
check('no game file is saved with Windows line ends', crlf.length === 0, crlf.join(' '));

const stamp = 'wordcatcher-' + contentHash(root, kept);
const version = swText.match(/const VERSION = '([^']+)'/)?.[1];
check('the offline copy is stamped for these exact files', version === stamp, `${version}, expected ${stamp} (run node tools/stamp-sw.mjs)`);

const manifest = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
check('the home-screen manifest names the game and opens full screen', manifest.name === 'Wordcatcher' && manifest.display === 'standalone');
const noIcon = [...manifest.icons.map((i) => i.src), 'icons/apple-touch-icon.png'].filter((f) => !existsSync(join(root, f)));
check('every home-screen icon exists', noIcon.length === 0, noIcon.join(' '));

// ------------------------------------------------------------------ result

const secs = ((Date.now() - started) / 1000).toFixed(1);
if (failures.length) {
  console.log(`${passed} checks passed, ${failures.length} did not (${secs} s):`);
  for (const f of failures) console.log(' - ' + f);
  process.exitCode = 1;
} else {
  console.log(`All ${passed} checks passed (${secs} s).`);
  console.log(`Gap between start words in this sample: ${spanMin} to ${spanMax} field-guide words.`);
  console.log(`Clues: ${clues.everyday.size} everyday, ${Object.entries(clues.seasonal).map(([k, m]) => `${m.size} ${k}`).join(', ')}.`);
}
