// The rules of Wordcatcher. No screen code here, so tools/check-rules.mjs can
// check the rules on their own.
//
// A hunt: two start words sit on the branches and a hidden word (the catch)
// sits between them in alphabetical order. Each look at a word says whether the
// catch comes after it or before it, and how many words of the field guide away
// it is. Ten looks per hunt, and as many hunts as you like. A clue for the catch
// is free at any time, and the flock can find the catch for the player.

export const LOOKS_PER_HUNT = 10;
export const SPAN_MIN = 300; // field-guide words between the two start words, at least
export const SPAN_MAX = 800; // and at most
export const MIN_GAP = 12; // a start word is at least this many field-guide words from the catch
export const SEASONAL_SHARE = 1 / 3;

// ------------------------------------------------------------------ word lists

// Front coding, as written by tools/build-words.mjs: each word is one character
// giving how many leading letters it shares with the word before it (0-9, then
// A-Z for 10-35), followed by the rest of the word in lower case.
export function decodeFrontCoded(text) {
  const out = [];
  let prev = '';
  let i = 0;
  while (i < text.length) {
    const c = text.charCodeAt(i);
    const shared = c <= 57 ? c - 48 : c - 55;
    let j = ++i;
    while (j < text.length && text.charCodeAt(j) >= 97) j++;
    prev = prev.slice(0, shared) + text.slice(i, j);
    out.push(prev);
    i = j;
  }
  return out;
}

export function buildLexicon(data) {
  const guide = decodeFrontCoded(data.GUIDE);
  const valid = new Set(guide);
  for (const w of decodeFrontCoded(data.EXTRA)) valid.add(w);
  const answers = data.ANSWERS.split(' ');
  const seasonal = {};
  for (const [name, list] of Object.entries(data.SEASONAL)) seasonal[name] = list.split(' ');
  const guideIndex = new Map(guide.map((w, i) => [w, i]));
  const startIdx = [...new Set([...answers, ...data.SENTINELS])]
    .map((w) => guideIndex.get(w))
    .filter((i) => i !== undefined)
    .sort((a, b) => a - b);
  return { guide, guideIndex, valid, answers, seasonal, startIdx };
}

// ------------------------------------------------------------------ distances

export function lowerBound(arr, x) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (arr[m] < x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

function upperBound(arr, x) {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const m = (lo + hi) >>> 1;
    if (arr[m] <= x) lo = m + 1;
    else hi = m;
  }
  return lo;
}

// How many field-guide words away the catch is: the field-guide words after the
// guess up to and including the catch (or from the catch up to the guess).
// 1 means the catch is the very next field-guide word.
export function distanceBetween(lex, guess, answer) {
  if (guess === answer) return 0;
  const g = lex.guide;
  return guess < answer
    ? upperBound(g, answer) - upperBound(g, guess)
    : lowerBound(g, guess) - lowerBound(g, answer);
}

// ------------------------------------------------------------------ hunts

function pickStart(lex, answerIdx, target, side) {
  const s = lex.startIdx;
  if (side < 0) {
    const m = upperBound(s, answerIdx - MIN_GAP); // candidates s[0..m-1]
    if (m === 0) return s[0];
    let p = Math.min(lowerBound(s, target), m - 1);
    if (p > 0 && Math.abs(s[p - 1] - target) <= Math.abs(s[p] - target)) p--;
    return s[p];
  }
  const q = lowerBound(s, answerIdx + MIN_GAP); // candidates s[q..]
  if (q >= s.length) return s[s.length - 1];
  let p = Math.max(lowerBound(s, target), q);
  if (p >= s.length) p = s.length - 1;
  if (p > q && Math.abs(s[p - 1] - target) <= Math.abs(s[p] - target)) p--;
  return s[p];
}

// played: a Set of words already hidden on this phone, so none repeats until
// every word in its pool has had a turn.
export function newHunt(lex, { rng = Math.random, seasonWords = null, played = new Set() } = {}) {
  let pool = lex.answers;
  let seasonal = false;
  if (seasonWords && seasonWords.length && rng() < SEASONAL_SHARE) {
    pool = seasonWords;
    seasonal = true;
  }
  let fresh = pool.filter((w) => !played.has(w));
  const startOver = fresh.length === 0;
  if (startOver) fresh = pool;
  const answer = fresh[Math.floor(rng() * fresh.length)];

  const ai = lex.guideIndex.get(answer);
  const span = SPAN_MIN + Math.floor(rng() * (SPAN_MAX - SPAN_MIN + 1));
  const before = Math.round(span * (0.2 + 0.6 * rng()));
  const top = lex.guide[pickStart(lex, ai, ai - before, -1)];
  const bottom = lex.guide[pickStart(lex, ai, ai + (span - before), +1)];

  return { answer, seasonal, top, bottom, looks: [], status: 'hunting', startOver, pool: seasonal ? 'seasonal' : 'everyday' };
}

// The two words closest to the catch so far: the branches.
export function bounds(hunt) {
  let lo = hunt.top;
  let hi = hunt.bottom;
  for (const l of hunt.looks) {
    if (l.word < hunt.answer && l.word > lo) lo = l.word;
    if (l.word > hunt.answer && l.word < hi) hi = l.word;
  }
  return { lo, hi };
}

// Every word on the board, in alphabetical order, each with its distance.
export function boardRows(lex, hunt) {
  const rows = [
    { word: hunt.top, start: true, dist: distanceBetween(lex, hunt.top, hunt.answer) },
    { word: hunt.bottom, start: true, dist: distanceBetween(lex, hunt.bottom, hunt.answer) },
    ...hunt.looks.filter((l) => l.dist > 0).map((l) => ({ word: l.word, start: false, dist: l.dist })),
  ];
  rows.sort((a, b) => (a.word < b.word ? -1 : a.word > b.word ? 1 : 0));
  return rows;
}

// Try a look. Returns { kind, hunt, ... }. Only 'look', 'caught' and 'revealed'
// use up one of the ten looks; every other kind leaves the hunt unchanged.
// A hunt ends as 'caught', or as 'revealed' after the tenth look or when the
// flock finds the catch (flockFinds).
//   empty     nothing typed
//   letters   something other than letters
//   repeat    already looked at
//   branch    one of the two current branch words
//   outside   not between the branches
//   unknown   not a word the game knows
//   look      a good look: the hunt goes on
//   caught    the catch!
//   revealed  the tenth look, and the hunt ends with the catch shown
//   over      the hunt had already ended
export function tryGuess(lex, hunt, raw) {
  if (hunt.status !== 'hunting') return { kind: 'over', hunt };
  const word = String(raw ?? '').trim().toLowerCase();
  if (!word) return { kind: 'empty', hunt };
  if (!/^[a-z]+$/.test(word)) return { kind: 'letters', word, hunt };

  if (word === hunt.answer) {
    const look = { word, dist: 0 };
    return { kind: 'caught', look, hunt: { ...hunt, looks: [...hunt.looks, look], status: 'caught' } };
  }
  if (hunt.looks.some((l) => l.word === word)) return { kind: 'repeat', word, hunt };
  const { lo, hi } = bounds(hunt);
  if (word === lo || word === hi) return { kind: 'branch', word, lo, hi, hunt };
  if (word < lo || word > hi) return { kind: 'outside', word, lo, hi, hunt };
  if (!lex.valid.has(word)) return { kind: 'unknown', word, hunt };

  const look = { word, dist: distanceBetween(lex, word, hunt.answer), after: word < hunt.answer };
  const looks = [...hunt.looks, look];
  const status = looks.length >= LOOKS_PER_HUNT ? 'revealed' : 'hunting';
  return { kind: status === 'revealed' ? 'revealed' : 'look', look, hunt: { ...hunt, looks, status } };
}

// The flock finds the catch: the hunt ends with the catch shown, and no look is used.
export function flockFinds(hunt) {
  if (hunt.status !== 'hunting') return hunt;
  return { ...hunt, status: 'revealed' };
}

// ------------------------------------------------------------------ clues

// Clue lists as written in clues.js: one "word|clue" per line, "..." where the
// word goes.
export function clueEntries(text) {
  const out = [];
  for (const line of text.split('\n')) {
    const at = line.indexOf('|');
    if (at > 0) out.push([line.slice(0, at).trim(), line.slice(at + 1).trim()]);
  }
  return out;
}

export function buildClues(data) {
  const seasonal = {};
  for (const [name, text] of Object.entries(data.SEASONAL_CLUES)) seasonal[name] = new Map(clueEntries(text));
  return { everyday: new Map(clueEntries(data.CLUES)), seasonal };
}

// The clue for a hunt: the seasonal one when the catch was hidden as a seasonal
// word, even if the hunt is reopened after its season.
export function clueFor(clues, hunt, wordSet = null) {
  if (hunt.seasonal) {
    for (const set of [clues.seasonal[wordSet], ...Object.values(clues.seasonal)]) {
      if (set?.has(hunt.answer)) return set.get(hunt.answer);
    }
  }
  return clues.everyday.get(hunt.answer) ?? null;
}

// ------------------------------------------------------------------ randomness

// A small seeded random number generator, for the rules check.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(list, rng = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
