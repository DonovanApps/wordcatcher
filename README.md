# Wordcatcher

A word game for two phones. Two words sit on the branches and a hidden word,
the catch, sits between them in alphabetical order. Each look says whether the
catch comes before or after the word, and how many words away it is. Ten looks
per hunt, as many hunts as you like, a flock of birds that gathers while you
play, and a celebration at the end of every hunt. The goldfinch on the top
branch tweets a free clue whenever it is tapped, and can let the flock find the
catch.

It is a web page that installs to a phone's home screen and works without
signal: open https://donovanapps.github.io/wordcatcher/ and choose
"Add to Home Screen" (iPhone: Share button in Safari; Android: Chrome's menu).

## Files

| File | What it is |
| --- | --- |
| `index.html`, `styles.css` | The page and its look |
| `app.js` | The screens and how they connect |
| `game.js` | The rules: start words, distances, looks |
| `seasons.js` | Which season a date is in, and each season's colours |
| `copy.js` | Everything the game says; always positive |
| `birds.js` | The flock and the mascot, drawn as SVG |
| `flock.js` | The moving sky: arrivals, celebration, confetti, snow |
| `words.js` | Generated word lists; do not edit by hand |
| `clues.js` | Every clue the goldfinch tweets: one line per hidden word |
| `sw.js` | The offline copy kept on the phone |
| `tools/` | Builders and checks (below) |

## Changing things

- Words: edit `tools/answer-exclude.txt`, `tools/answer-keep.txt` or
  `tools/seasonal-*.txt`, then run
  `node tools/build-words.mjs <extracted 12dicts 6.0.2 folder>`.
- Clues: edit `clues.js`, one `word|clue` line per hidden word with `...`
  where the word goes. A new hidden word, or a new season's words (under
  `SEASONAL_CLUES`), needs its clue too: the rules check lists any word
  without one.
- Icons: `node tools/make-icons.mjs` (uses this computer's Chrome or Edge).
- Before each upload: `node tools/stamp-sw.mjs`, so phones pick up the change.
- Checks: `node tools/check-rules.mjs` (rules, words, seasons, wording) and
  `node tools/shots.mjs <folder> [scene ...]` (screenshots).
- Previews: add `?season=advent`, `?season=christmas` or `?season=everyday`
  to the address.

Word lists: see `CREDITS.txt`.
