// Builds words.js from the public-domain 12dicts word lists by Alan Beale.
//
// Usage: node tools/build-words.mjs <extracted 12dicts folder> [--review <file>]
//
//   hidden words   Special/2of5core.txt, minus tools/answer-exclude.txt and minus
//                  plurals, verb forms, -ly adverbs and British spellings
//                  (unless listed in tools/answer-keep.txt)
//   counted words  American/3esl.txt plus every hidden word: the "field guide"
//                  whose words are counted between a guess and the catch
//   guesses        International/3of6game.txt + American/2of12.txt + the above
//   seasons        tools/seasonal-*.txt
//
// --review writes a plain list of every hidden word, and of every word the
// automatic rules set aside, for a person to read.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const src = args[0];
if (!src || src.startsWith('--')) {
  console.error('Usage: node tools/build-words.mjs <extracted 12dicts folder> [--review <file>]');
  process.exit(1);
}
const reviewAt = args.indexOf('--review');
const reviewPath = reviewAt >= 0 ? args[reviewAt + 1] : null;

const SENTINELS = ['aardvark', 'zucchini'];
const MIN_LEN = 3;
const MAX_LEN = 9;

// ---------------------------------------------------------------- reading

function listWords(rel) {
  const out = [];
  for (const line of readFileSync(join(src, rel), 'latin1').split(/\r?\n/)) {
    if (/^\s/.test(line)) continue;
    const w = line.replace(/[^a-z]+$/, '');
    if (/^[a-z]+$/.test(w)) out.push(w);
  }
  return out;
}

function curatedWords(rel) {
  const out = [];
  for (const line of readFileSync(join(root, rel), 'utf8').split(/\r?\n/)) {
    for (const w of line.replace(/#.*/, '').trim().split(/\s+/)) if (w) out.push(w.toLowerCase());
  }
  return out;
}

const core = listWords('Special/2of5core.txt');
const esl = listWords('American/3esl.txt');
const game = listWords('International/3of6game.txt');
const american = listWords('American/2of12.txt');
const exclude = new Set(curatedWords('tools/answer-exclude.txt'));
let keep = new Set();
try { keep = new Set(curatedWords('tools/answer-keep.txt')); } catch { /* optional */ }

const seasonal = {};
for (const f of readdirSync(join(root, 'tools'))) {
  const m = f.match(/^seasonal-([a-z]+)\.txt$/);
  if (m) seasonal[m[1]] = [...new Set(curatedWords(`tools/${f}`))].sort();
}

// ---------------------------------------------------------------- hidden words

const coreSet = new Set(core);
const sourceValid = new Set([...game, ...american, ...esl, ...core]);
const valid = new Set([...sourceValid, ...SENTINELS]);
for (const words of Object.values(seasonal)) for (const w of words) valid.add(w);

function stems(w) {
  const s = [];
  if (w.endsWith('ily')) s.push(w.slice(0, -3) + 'y');
  if (w.endsWith('ly')) s.push(w.slice(0, -2));
  if (w.endsWith('ies')) s.push(w.slice(0, -3) + 'y');
  if (w.endsWith('es')) s.push(w.slice(0, -2));
  if (w.endsWith('s') && !w.endsWith('ss')) s.push(w.slice(0, -1));
  for (const end of ['ing', 'ed']) {
    if (!w.endsWith(end)) continue;
    const base = w.slice(0, -end.length);
    s.push(base, base + 'e');
    if (base.length > 2 && base.at(-1) === base.at(-2)) s.push(base.slice(0, -1));
    if (end === 'ed' && base.endsWith('i')) s.push(base.slice(0, -1) + 'y');
  }
  return s;
}

function setAsideReason(w) {
  if (w.length >= 6 && w.endsWith('ly') && stems(w).some((s) => s.length >= 4 && coreSet.has(s))) return 'adverb';
  if (/(ing|ed)$/.test(w) && stems(w).some((s) => s.length >= 3 && coreSet.has(s))) return 'verb form';
  if (w.endsWith('s') && stems(w).some((s) => s.length >= 3 && coreSet.has(s))) return 'plural';
  if (/our$/.test(w) && valid.has(w.replace(/our$/, 'or'))) return 'british';
  if (/[^aeiou]re$/.test(w) && valid.has(w.replace(/re$/, 'er'))) return 'british';
  if (/is(e|ed|ing|ation)$/.test(w) && valid.has(w.replace(/is(e|ed|ing|ation)$/, 'iz$1'))) return 'british';
  return null;
}

const answers = [];
const setAside = {};
for (const w of [...new Set(core)].sort()) {
  if (w.length < MIN_LEN || w.length > MAX_LEN) continue;
  if (exclude.has(w)) continue;
  if (w <= SENTINELS[0] || w >= SENTINELS[1]) continue;
  const why = keep.has(w) ? null : setAsideReason(w);
  if (why) { (setAside[why] ||= []).push(w); continue; }
  answers.push(w);
}

// ---------------------------------------------------------------- counted words

// Abbreviations such as "km" have no vowel; they are not counted.
const guide = new Set([...esl.filter((w) => w.length >= 2 && /[aeiouy]/.test(w)), ...answers, ...SENTINELS]);
for (const words of Object.values(seasonal)) for (const w of words) guide.add(w);
const guideList = [...guide].sort();
const extraList = [...valid].filter((w) => !guide.has(w) && w.length >= 2 && w.length <= 20).sort();

const missingSeasonal = {};
for (const [name, words] of Object.entries(seasonal)) {
  const missing = words.filter((w) => !sourceValid.has(w));
  if (missing.length) missingSeasonal[name] = missing;
}

// ---------------------------------------------------------------- writing

// Front coding: each word is one character giving how many leading letters it
// shares with the word before it (0-9, then A-Z for 10-35), then the rest of it.
function frontCode(sorted) {
  let out = '';
  let prev = '';
  for (const w of sorted) {
    let n = 0;
    while (n < w.length && n < prev.length && w[n] === prev[n] && n < 35) n++;
    if (n === w.length) n--; // never leave an empty remainder
    out += (n < 10 ? String(n) : String.fromCharCode(55 + n)) + w.slice(n);
    prev = w;
  }
  return out;
}

const header = `// Generated by tools/build-words.mjs. Do not edit by hand: change the files in
// tools/ and run the build again.
//
// Word lists: 12dicts by Alan Beale (2of5core, 3esl, 2of12, 3of6game), which he
// released into the public domain. With thanks to Alan Beale for 12dicts.
`;

const body = `${header}
// Words counted between a guess and the catch (front coded, sorted).
export const GUIDE = ${JSON.stringify(frontCode(guideList))};

// Other words accepted as guesses (front coded, sorted).
export const EXTRA = ${JSON.stringify(frontCode(extraList))};

// Everyday hidden words.
export const ANSWERS = ${JSON.stringify(answers.join(' '))};

// Seasonal hidden words, by word set.
export const SEASONAL = {
${Object.entries(seasonal).map(([k, v]) => `  ${k}: ${JSON.stringify(v.join(' '))},`).join('\n')}
};

// Outer start words, used when a catch sits near either end of the alphabet.
export const SENTINELS = ${JSON.stringify(SENTINELS)};
`;

writeFileSync(join(root, 'words.js'), body);

console.log(`hidden words (everyday): ${answers.length}`);
for (const [k, v] of Object.entries(seasonal)) console.log(`hidden words (${k}): ${v.length}`);
console.log(`counted words: ${guideList.length}`);
console.log(`accepted guesses: ${guideList.length + extraList.length}`);
for (const [why, list] of Object.entries(setAside)) console.log(`set aside as ${why}: ${list.length}`);
if (Object.keys(missingSeasonal).length) console.log('seasonal words not in any source list:', JSON.stringify(missingSeasonal));
console.log(`words.js: ${(Buffer.byteLength(body) / 1024).toFixed(0)} KB`);

if (reviewPath) {
  const byLetter = (list) => {
    const lines = [];
    for (const c of 'abcdefghijklmnopqrstuvwxyz') {
      const ws = list.filter((w) => w[0] === c);
      if (ws.length) lines.push(`${c.toUpperCase()} (${ws.length}): ${ws.join(' ')}`);
    }
    return lines.join('\n');
  };
  let text = `HIDDEN WORDS (${answers.length})\n${byLetter(answers)}\n`;
  for (const [why, list] of Object.entries(setAside)) text += `\nSET ASIDE AS ${why.toUpperCase()} (${list.length})\n${list.join(' ')}\n`;
  writeFileSync(reviewPath, text);
  console.log(`review list: ${reviewPath}`);
}
