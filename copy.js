// Every word the game says to a player. The game is always positive: no
// message ever reads as a miss, a mistake or a loss. tools/check-rules.mjs
// reads everything here and stops on any unhappy word.

import { daysToChristmas, dayOfChristmas } from './seasons.js';
import { LOOKS_PER_HUNT } from './game.js';

export const TITLE = 'Wordcatcher';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function subtitle(season, date) {
  if (season === 'advent') {
    const d = daysToChristmas(date);
    if (d === 1) return 'Advent · Christmas Eve!';
    if (d < 1 || d > 28) return 'Happy Advent!';
    return `Advent · ${d} days to Christmas`;
  }
  if (season === 'christmas') {
    const m = date.getMonth();
    const day = date.getDate();
    const n = dayOfChristmas(date);
    if (m === 11 && day === 25) return 'Merry Christmas!';
    if (m === 11 && day === 31) return "Happy New Year's Eve!";
    if (m === 0 && day === 1) return 'Happy New Year!';
    if (n < 1 || n > 12) return 'Merry Christmas!';
    return `Christmas · day ${n} of 12`;
  }
  return `Happy ${WEEKDAYS[date.getDay()]}!`;
}

export const START = 'Start the hunt';
export const RESUME = 'Back to the hunt';
export const AGAIN = 'Another hunt';
export const HOW_TO = 'How to play';
export const CLOSE = 'Close';
export const INPUT_LABEL = 'Your guess';
export const INPUT_HINT = 'type a word';
export const GO = 'Go';

export const HELP = [
  'Two words sit on the branches. A hidden word, the catch, sits between them in alphabetical order.',
  'Type any word you think comes between them and tap Go. The birds tell you whether the catch comes before it or after it, and how many words away it is.',
  'Each word you look at becomes a new branch, so the gap closes in. You get ten looks per hunt, and as many hunts as you like.',
  'The goldfinch on the top branch has a clue for every hunt. Tap it any time: the clue is free, and you can hear it as often as you like. If the catch is still hiding, tap “Let the flock find it”.',
  'A new bird joins the flock every few seconds. In Advent and at Christmas, about one hunt in three hides a seasonal word.',
];
export const HELP_COUNTING = '“Words away” counts the everyday words in our field guide of about 19,000 words.';
export const CREDITS = 'Words from 12dicts by Alan Beale, who gave his lists to the public domain. Thank you, Alan!';

export const OPENING = 'Look between the branches!';

export function looksLabel(used, total) {
  if (used === 0) return `${total} looks`;
  return `Look ${used} of ${total}`;
}

const LEADS = [
  [1, ['So close!', 'Right there!', 'A feather away!']],
  [5, ['Nearly there!', 'Very warm!', 'Almost in the nest!']],
  [25, ['Getting warm!', 'Closing in!', 'Lovely look!']],
  [100, ['Nice look!', 'On the trail!', 'Good spotting!']],
  [Infinity, ['Good start!', 'Off we fly!', 'Nice and steady!']],
];

function pick(list, rng = Math.random) {
  return list[Math.floor(rng() * list.length)];
}

export function lookMessage(look, rng = Math.random) {
  const lead = pick(LEADS.find(([max]) => look.dist <= max)[1], rng);
  const side = look.after ? 'after' : 'before';
  if (look.dist === 1) return `${lead} The catch is the very next word ${side} “${look.word}”.`;
  return `${lead} The catch is ${look.dist} words ${side} “${look.word}”.`;
}

// The goldfinch's clue. Clues are written with "..." where the word goes
// (clues.js); the player sees "…".
export const CLUE_ASK = 'Ask the goldfinch for a clue';
export const CLUE_TAG = 'Clue?';
export const TWEET = 'Tweet!';
export const FLOCK_FIND = 'Let the flock find it';

const shown = (clue) => clue.replaceAll('...', '…');

export function clueTweet(clue) {
  return `${shown(clue)} ${TWEET}`;
}

export function clueLine(clue) {
  return `Clue: “${shown(clue)}”`;
}

// For a word with no clue of its own. The rules check keeps this from showing.
export function spareClue(word) {
  return `It starts with “${word[0]}” and has ${word.length} letters.`;
}

export function nudge(result) {
  switch (result.kind) {
    case 'empty':
      return 'Type a word, then tap Go.';
    case 'letters':
      return 'Just letters, please: one word at a time.';
    case 'repeat':
      return `You already looked at “${result.word}”. Try a new one!`;
    case 'branch':
      return `“${result.word}” is a branch. Look between “${result.lo}” and “${result.hi}”!`;
    case 'outside':
      return `The catch is between “${result.lo}” and “${result.hi}”. Look in there!`;
    case 'unknown':
      return `Our birds don't know “${result.word}” yet. Try another word!`;
    default:
      return '';
  }
}

export const CAUGHT_TITLES = ['You caught it!', 'What a catch!', 'Caught it!', 'Brilliant hunting!', 'Bullseye!'];
export const REVEALED_TITLES = ['The birds found it!', 'Here is the catch!', 'The flock found it!'];

export function endLine(hunt) {
  if (hunt.status === 'caught') {
    const n = hunt.looks.length;
    if (n === 1) return 'On the very first look!';
    if (n <= 4) return `In just ${n} looks!`;
    return `In ${n} looks.`;
  }
  if (hunt.looks.length >= LOOKS_PER_HUNT) return 'Ten great looks, and here it is!';
  return 'The flock swooped in, and here it is!';
}

export const SEASON_BADGE = {
  advent: 'An Advent catch!',
  christmas: 'A Christmas catch!',
};

export function statsLine(stats, metCount) {
  const hunts = stats.hunts || 0;
  const caught = stats.caught || 0;
  // Only counts worth celebrating: a zero is left out.
  const parts = [];
  if (hunts) parts.push(`${hunts} ${hunts === 1 ? 'hunt' : 'hunts'} enjoyed`);
  if (caught) parts.push(`${caught} ${caught === 1 ? 'word' : 'words'} caught`);
  if (metCount) parts.push(`${metCount} ${metCount === 1 ? 'bird' : 'birds'} met`);
  return parts.join(' · ');
}

export const WISH_LEAD = 'A wish for your day';

export const WISHES = {
  everyday: [
    'May your coffee be hot and your to-do list short.',
    'Wishing you a day full of small, happy surprises.',
    'May every light turn green just as you reach it.',
    'Here is to a long, slow, lovely lunch.',
    'May someone make you laugh out loud today.',
    'Wishing you the perfect parking spot.',
    'May your day be as bright as a vermilion flycatcher.',
    'May your thoughts take wing today.',
    'Here is to a nest full of good news.',
    'May the birds sing just for you this morning.',
    'Wishing you a song in your head that you actually like.',
    'May your inbox be light and your heart lighter.',
    'Here is to sunshine on your shoulders.',
    'May your favorite song come on the radio.',
    'Wishing you a quiet moment with a good book.',
    'May every door you knock on open wide.',
    'Here is to finding a forgotten treat in your pocket.',
    'May the day hand you exactly what you need.',
    'Wishing you a sky full of soft, fluffy clouds.',
    'May your plans fall into place like feathers.',
    'Here is to an afternoon nap that hits the spot.',
    'May you hear from an old friend today.',
    'Wishing you a dinner that cooks itself.',
    'May your kindness come flying back to you.',
    'Here is to big ideas and small victories.',
    'May your shoes be comfy and your steps light.',
    'Wishing you a hummingbird of a day: quick, bright and sweet.',
    'May today be the start of something wonderful.',
    'Here is to a walk with a beautiful view.',
    'May the wind be at your back all day long.',
    'Wishing you a perfectly ripe avocado.',
    'May your laughter be loud and your worries small.',
    'Here is to the people who make you smile.',
    'May you spot something beautiful when you least expect it.',
    'Wishing you an evening of cozy socks and good company.',
    'May every crossword clue come easily.',
    'Here is to a day that feels like a deep breath.',
    'May your garden grow and your heart glow.',
    'Wishing you a fresh cup of tea right when you want one.',
    'May you feel as free as an eagle on the wind.',
    'Here is to sweet dreams tonight.',
    'May good news find its way to your door.',
    'Wishing you a pocketful of patience and a heart full of joy.',
    'May your day sparkle like sun on the water.',
    'Here is to a playlist that gets everything right.',
    'May the next thing you bake come out perfect.',
    'Wishing you a sunset worth stopping for.',
    'May your thoughts be clear and your path wide open.',
    'Here is to being exactly where you want to be.',
    'May you find a reason to dance today.',
    'Wishing you a cardinal at the window and a smile on your face.',
    'May your favorite people call you today.',
    'Here is to sweet, simple, happy hours.',
    'May the day be kind to you, and you to it.',
  ],
  winter: [
    'May the candles burn bright and the waiting be sweet.',
    'Wishing you cocoa, carols and a cozy evening.',
    'May your stocking be full and your worries few.',
    'Here is to twinkle lights and good company.',
    'May the peace of the season settle on your home.',
    'Wishing you snowflakes on your mittens and warmth in your heart.',
    'May every carol you hum stay with you all day.',
    'Here is to gingerbread, laughter and a crackling fire.',
    'May the star shine bright over your house tonight.',
    'Wishing you hope, peace, joy and love this season.',
    'May your gifts be thoughtful and your table full.',
    'Here is to a warm scarf and a cold, bright morning.',
    'May your tree sparkle and your heart sing.',
    'Wishing you the sweet smell of cinnamon and pine.',
    'May someone you love surprise you this week.',
    'Here is to quiet, holy, happy moments.',
    'May the season wrap you up like a warm blanket.',
    'Wishing you a sky full of stars and a house full of cheer.',
    'May your cookies come out of the oven just right.',
    'Here is to merry hearts and jolly days.',
    'May the bells ring out good tidings for you.',
    'Wishing you a fireside chat with someone dear.',
    'May the wonder of the season fill your days.',
    'Here is to peppermint, presents and peace on earth.',
    'May every light on your street shine just for you.',
  ],
};

export const HAPPY_WORDS = [
  'Hooray!', 'Tweet!', 'Bravo!', 'Woo-hoo!', 'Yay!', 'Hurrah!', 'Wonderful!', 'Cheep!',
  'Splendid!', 'Fly high!', 'Huzzah!', 'Brilliant!', 'Tweet tweet!', 'Whee!', 'Lovely!', 'Hip hip!',
];

export const HAPPY_WORDS_WINTER = ['Merry!', 'Jolly!', 'Ho ho ho!', 'Fa la la!', 'Joy!', 'Cheer!'];

export function arrivalLabel(name) {
  return name;
}
