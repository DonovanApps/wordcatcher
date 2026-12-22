// Which season a date falls in, and how each season looks.
// No screen code here, so tools/check-rules.mjs can check the dates.

const DAY = 86400000;

function dayNumber(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

// First Sunday of Advent: the fourth Sunday before Christmas Day.
export function adventStart(year) {
  const christmas = Date.UTC(year, 11, 25);
  const weekday = new Date(christmas).getUTCDay(); // 0 = Sunday
  const fourthSunday = christmas - (weekday === 0 ? 7 : weekday) * DAY;
  return fourthSunday - 21 * DAY;
}

export function seasonFor(date = new Date()) {
  const m = date.getMonth();
  const d = date.getDate();
  if ((m === 11 && d >= 25) || (m === 0 && d <= 5)) return 'christmas';
  const y = date.getFullYear();
  const today = dayNumber(date);
  if (today >= adventStart(y) && today < Date.UTC(y, 11, 25)) return 'advent';
  return 'everyday';
}

export function daysToChristmas(date) {
  return Math.round((Date.UTC(date.getFullYear(), 11, 25) - dayNumber(date)) / DAY);
}

// How many Advent candles are lit: one more each Sunday, four at most.
export function adventCandles(date) {
  const lit = 1 + Math.floor((dayNumber(date) - adventStart(date.getFullYear())) / (7 * DAY));
  return Math.max(1, Math.min(4, lit));
}

// The twelve days of Christmas: 25 December is day 1, 5 January is day 12.
export function dayOfChristmas(date) {
  const y = date.getMonth() === 0 ? date.getFullYear() - 1 : date.getFullYear();
  return 1 + Math.round((dayNumber(date) - Date.UTC(y, 11, 25)) / DAY);
}

export const SEASONS = {
  everyday: {
    id: 'everyday',
    words: null,
    hats: false,
    snow: false,
    colors: {
      skyTop: '#2f7fcf',
      skyMid: '#86c5f0',
      skyLow: '#eef8ff',
      ink: '#17324d',
      inkSoft: '#47637e',
      accent: '#e2412a',
      accentDeep: '#b8301c',
      gold: '#f2b33d',
      branch: '#7a5230',
      branchDark: '#5b3b20',
      leaf: '#5aa84a',
      leafDark: '#3f8a35',
      berry: null,
      card: '#ffffff',
    },
    confetti: ['#e2412a', '#f2b33d', '#2f7fcf', '#5aa84a', '#ee6fae', '#8a5cd6', '#ffd84d', '#35c3c3'],
    shapes: ['rect', 'rect', 'circle', 'feather', 'rect', 'heart'],
  },
  advent: {
    id: 'advent',
    words: 'winter',
    hats: false,
    snow: true,
    colors: {
      skyTop: '#26215a',
      skyMid: '#6a58b0',
      skyLow: '#f5f0ff',
      ink: '#2a2150',
      inkSoft: '#5b5180',
      accent: '#7a3db3',
      accentDeep: '#5c2690',
      gold: '#ffc94a',
      branch: '#6b4a32',
      branchDark: '#4e321f',
      leaf: '#3e8060',
      leafDark: '#2b6247',
      berry: '#e98fb4',
      card: '#ffffff',
    },
    confetti: ['#7a3db3', '#e98fb4', '#ffc94a', '#ffffff', '#3e8060', '#b18ae0', '#ffe08a'],
    shapes: ['rect', 'circle', 'feather', 'snowflake', 'star', 'rect'],
  },
  christmas: {
    id: 'christmas',
    words: 'winter',
    hats: true,
    snow: true,
    colors: {
      skyTop: '#0d5a39',
      skyMid: '#6fae8c',
      skyLow: '#f4faf6',
      ink: '#173a2a',
      inkSoft: '#46614f',
      accent: '#cf1f2e',
      accentDeep: '#a3121f',
      gold: '#e8b13a',
      branch: '#6b4a32',
      branchDark: '#4e321f',
      leaf: '#2f7d4f',
      leafDark: '#1f5f3a',
      berry: '#d8232f',
      card: '#ffffff',
    },
    confetti: ['#cf1f2e', '#1f8a4c', '#e8b13a', '#ffffff', '#f06b6b', '#7fd39b', '#ffd86a'],
    shapes: ['rect', 'star', 'snowflake', 'circle', 'feather', 'rect'],
  },
};
