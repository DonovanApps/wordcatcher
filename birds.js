// The flock: who is in it, and how each bird is drawn.
//
// Every drawing is plain SVG text with no screen code, so the same drawings
// serve the game, the app icon (tools/make-icons.mjs) and the bird gallery
// (tools/birds.html). Birds face right. A sitting bird is drawn in a 100 x 120
// box with its feet at (50, 96); a flying bird in a 140 x 140 box.

const OUT = '#2d211b';
const SW = 2.2;
const f = (n) => Math.round(n * 100) / 100;
const ol = (k = 1) => `stroke="${OUT}" stroke-width="${f(SW * k)}" stroke-linejoin="round" stroke-linecap="round"`;

export const PERCH_BOX = { x: 0, y: 0, w: 100, h: 120, footX: 50, footY: 96 };
export const FLY_BOX = { x: -20, y: -14, w: 140, h: 140 };

export function shade(hex, amt) {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((x) => x + x).join('');
  const v = parseInt(h, 16);
  const t = amt < 0 ? 0 : 255;
  const p = Math.abs(amt);
  const ch = (x) => Math.round(x + (t - x) * p);
  const r = ch((v >> 16) & 255);
  const g = ch((v >> 8) & 255);
  const b = ch(v & 255);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function rot(p, c, deg) {
  const a = (deg * Math.PI) / 180;
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * Math.cos(a) - dy * Math.sin(a), y: c.y + dx * Math.sin(a) + dy * Math.cos(a) };
}

const E = (cx, cy, rx, ry, fill, extra = '') =>
  `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
const C = (cx, cy, r, fill, extra = '') => `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}"${extra ? ' ' + extra : ''}/>`;
const S = (d, color, w, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round"${extra ? ' ' + extra : ''}/>`;
// A stroke with an outline around it: legs, necks.
const OS = (d, color, w, k = 1) => S(d, OUT, w + SW * 1.6 * k) + S(d, color, w);

// A filled shape with an outline, and markings clipped inside it.
function blob(id, tag, geom, fill, inner = '', k = 1) {
  return (
    `<clipPath id="${id}"><${tag} ${geom}/></clipPath><${tag} ${geom} fill="${fill}"/>` +
    (inner ? `<g clip-path="url(#${id})">${inner}</g>` : '') +
    `<${tag} ${geom} fill="none" ${ol(k)}/>`
  );
}

// ------------------------------------------------------------------ heads
// Heads are drawn around (0, 0) with radius 14.5, then placed and scaled.

const R = 14.5;

function eye(x, y, r, c, k) {
  let s = '';
  if (c.eyeRing) s += C(x, y, r * 1.6, c.eyeRing);
  if (c.iris) s += C(x, y, r * 1.32, c.iris, ol(k * 0.6));
  return s + C(x, y, r, '#1b1410') + C(x + r * 0.34, y - r * 0.36, r * 0.38, '#ffffff');
}

function hatShape(k) {
  return (
    P('M -11 1 C -9 -9 -4 -17 -15 -23 C -3 -25 9 -14 11 0 Z', '#d8232f', ol(k)) +
    `<rect x="-13.5" y="-2.5" width="27" height="7" rx="3.5" fill="#ffffff" ${ol(k)}/>` +
    C(-15, -23, 4.2, '#ffffff', ol(k))
  );
}

// Binoculars held in the wing: { x, y } is where their middle sits, in the
// bird's own box.
function binoculars({ x, y, angle, scale }) {
  const k = 1 / scale;
  return (
    `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale}) translate(-9 1.25)">` +
    `<rect x="-1" y="-10" width="23" height="9" rx="3" fill="#3a4352" ${ol(k)}/>` +
    E(21.5, -5.5, 2.2, 4.4, '#8fcfff', ol(k * 0.7)) +
    `<rect x="-4" y="-2.5" width="24" height="10" rx="3.2" fill="#262c37" ${ol(k)}/>` +
    E(20, 2.5, 2.5, 5, '#b5e3ff', ol(k * 0.7)) +
    E(19.4, 0.9, 0.9, 1.7, '#ffffff') +
    `<rect x="3" y="-7" width="6" height="13" rx="1.6" fill="#161a22"/>` +
    `</g>`
  );
}

function crest(sp, k) {
  const c = sp.c;
  const col = c.crest || c.head;
  switch (sp.crest) {
    case 'point':
      return P('M -9 -9 L -13 -30 L 5 -13 Z', col, ol(k));
    case 'tuft':
      return P('M -10 -8 L -17 -26 L -7 -24 L 4 -13 Z', col, ol(k));
    case 'shaggy':
      return P('M -11 -7 L -21 -22 L -11 -17 L -12 -29 L -4 -17 L 1 -26 L 3 -13 Z', col, ol(k));
    case 'peacock': {
      let s = '';
      for (const [x, y] of [[-9, -31], [-3.5, -34], [2, -34], [7.5, -31]]) {
        s += S(`M 0 -12 L ${x} ${y}`, OUT, 1.4 * k) + C(x, y, 2.6, c.crestTip, ol(k * 0.5));
      }
      return s;
    }
    default:
      return '';
  }
}

function beak(sp, o, k) {
  const c = sp.c;
  const col = c.beak;
  switch (sp.beak || 'thin') {
    case 'thin':
      return P('M 12.5 -2.8 L 25 0.6 L 12.5 3.6 Z', col, ol(k));
    case 'tiny':
      return P('M 13 -2 L 20.5 0.5 L 13 2.8 Z', col, ol(k));
    case 'cone':
      return P('M 11.5 -5 L 24.5 0.8 L 11.5 6.5 Z', col, ol(k));
    case 'needle':
      return P('M 12.5 -1.3 L 42 -0.6 L 12.5 2.4 Z', col, ol(k));
    case 'dagger':
      return P('M 12 -2.6 L 35 1 L 12 3.8 Z', col, ol(k));
    case 'small':
      return P('M 12.5 -1.6 L 21 0.6 L 12.5 2.6 Z', col, ol(k)) + E(14.2, -1.4, 2.3, 1.5, c.cere || '#f2f2ee', ol(k * 0.5));
    case 'hook': {
      const d = 'M 11 -6 C 20 -7.5 25.5 -2.5 24.5 5 C 24 9 21.5 10.5 19.5 10 C 20 6.5 17.5 4.5 12 5.5 Z';
      return blob(o.id('bk'), 'path', `d="${d}"`, col, c.cere ? E(11.5, -1.5, 5, 5.5, c.cere) : '', k);
    }
    case 'parrot': {
      const up = 'M 10 -8 C 21 -10 28 -3 27 6 C 26.5 11 23.5 13 21 12.5 C 21.5 7.5 19 5 12 6 Z';
      const low = 'M 12 6 C 17 5.5 21 8 20.5 12.5 C 17 13.5 13.5 11.5 12 6 Z';
      return P(low, c.beakLow, ol(k)) + P(up, col, ol(k));
    }
    case 'puffin': {
      const d = 'M 11 -9 C 18 -9 25 -3 28 5 C 23 9.5 17 11.5 11 11 Z';
      const inner = P('M 17.5 -8 C 22 -6 26 -1 28 5 C 25 8 21 10 17.5 10.5 Z', c.beakTip) + S('M 16 -7.5 L 16 10.5', c.beakRidge, 2.2);
      return blob(o.id('bk'), 'path', `d="${d}"`, col, inner, k);
    }
    case 'flat': {
      const d = 'M 11 -4 C 19 -5.5 27 -3.5 27.5 0.5 C 28 4 20 5 11 4 Z';
      return blob(o.id('bk'), 'path', `d="${d}"`, col, E(26.5, 0.3, 2.2, 2.6, c.nail || '#3a3a2a'), k);
    }
    case 'flamingo': {
      const d = 'M 10 -5 C 20 -7 27 -3 28.5 4 L 26 15 C 23.5 9.5 19 6 10 5 Z';
      return blob(o.id('bk'), 'path', `d="${d}"`, col, E(27.5, 11, 5, 6.5, '#1c1c1c'), k);
    }
    default:
      return '';
  }
}

// A small smile where the beak meets the cheek, curling up at its back end.
const SMILES = {
  cone: 'M 11.7 3 C 10.8 5.4 8.2 5.6 6.6 3.1',
  thin: 'M 12.6 2.4 C 11.7 4.9 9.1 5.3 7.4 2.9',
};

function head(sp, o, k = 1) {
  const c = sp.c;
  let s = '';
  if (sp.crest) s += crest(sp, k);
  let inner = '';
  if (c.nape) inner += E(-13, -1, 7.5, 15, c.nape);
  if (c.cap) inner += E(-1, -12.5, 16, 8.5, c.cap);
  if (c.forecap) inner += E(5.5, -13.4, 9, 4.8, c.forecap, 'transform="rotate(-12 5.5 -13.4)"');
  if (c.face) inner += E(6, 2, 10, 10.5, c.face);
  if (c.cheek) inner += E(1, 4, 9.5, 6.5, c.cheek);
  if (c.throat) inner += E(8, 13, 11, 7.5, c.throat);
  if (c.mask) inner += P('M -17 -7.5 L 17 -4.5 L 17 2.5 L -17 1.5 Z', c.mask);
  if (c.eyeStripe) inner += P('M -17 -6.8 L 1.6 -5.4 L 1.6 0.6 L -17 1.4 Z', c.eyeStripe);
  if (c.faceMask) inner += E(14, 2, 7.5, 7.5, c.faceMask);
  s += blob(o.id('h'), 'circle', `cx="0" cy="0" r="${R}"`, c.head, inner, k);
  s += beak(sp, o, k);
  if (sp.blush !== false) s += E(1.5, 5.8, 3.2, 2, '#ff8fa3', 'opacity="0.5"');
  if (sp.smile) s += S(SMILES[sp.beak] || SMILES.thin, OUT, 1.3 * k);
  if (c.eyePatch) s += E(-1.5, -2, 3.6, 2.6, c.eyePatch[0]) + E(-5.5, -1.2, 2.3, 1.9, c.eyePatch[1]);
  if (sp.facePlates) s += S('M -7 -6.5 L 9 -7.5', '#ffffff', 1.8) + S('M -5 2.5 L 9 1.5', '#ffffff', 1.8);
  s += eye(5, -3, 3.1, c, k);
  if (sp.brow) s += S('M -1 -9 L 10.5 -6.5', shade(c.head, -0.5), 2.2);
  if (o.hat) s += `<g transform="translate(-1 -10.5) rotate(-14)">${hatShape(k)}</g>`;
  return s;
}

// ------------------------------------------------------------------ bodies

const TAILS = {
  short: { d: 'M 41 80 L 27 103 L 36 105 L 47 85 Z', tip: [31, 104] },
  medium: { d: 'M 41 79 L 22 108 L 33 110 L 47 85 Z', tip: [27, 109] },
  long: { d: 'M 41 77 L 13 113 L 25 115 L 48 85 Z', tip: [19, 114] },
  fork: { d: 'M 41 79 L 21 108 L 27.5 104 L 30 111.5 L 47 85 Z', tip: [25, 108] },
};

const FOLD = 'M 58 49 C 47 45 34 55 31 69 C 29 79 30 88 32 94 C 41 85 52 75 58 63 C 61 57 61 52 58 49 Z';

// Body plans for birds drawn side on.
const PLANS = {
  song: {
    body: { cx: 50, cy: 66, rx: 19, ry: 24, rot: 25 },
    belly: { cx: 57, cy: 72, rx: 12.5, ry: 19, rot: 25 },
    head: { x: 63, y: 38, s: 1 },
    fold: FOLD,
    shoulder: { x: 55, y: 53 },
    tails: TAILS,
    legs: [[47, 86, 45.5, 96], [54, 87, 54, 96]],
    legW: 2.6,
    tilt: 40,
  },
  round: {
    body: { cx: 50, cy: 68, rx: 20.5, ry: 22, rot: 22 },
    belly: { cx: 56, cy: 73, rx: 14, ry: 17, rot: 22 },
    head: { x: 62, y: 41, s: 1.02 },
    fold: 'M 57 52 C 46 48 34 57 32 70 C 30 79 31 87 33 92 C 42 85 52 76 57 65 C 60 59 60 54 57 52 Z',
    shoulder: { x: 54, y: 56 },
    tails: TAILS,
    legs: [[47, 87, 46, 96], [54, 88, 54, 96]],
    legW: 2.4,
    tilt: 36,
  },
  hummer: {
    body: { cx: 48, cy: 72, rx: 10.5, ry: 16, rot: 32 },
    belly: { cx: 52, cy: 76, rx: 7, ry: 12, rot: 32 },
    head: { x: 56, y: 53, s: 0.68 },
    fold: 'M 52 64 C 44 64 36 76 30 92 C 39 86 47 79 53 71 Z',
    shoulder: { x: 52, y: 64 },
    tails: { short: { d: 'M 42 82 L 34 99 L 38.5 97 L 40 101 L 46 87 Z', tip: [38, 99] } },
    legs: [[47, 87, 46.5, 96], [51, 88, 51, 96]],
    legW: 1.8,
    tilt: 12,
    hummer: true,
  },
  pigeon: {
    body: { cx: 50, cy: 68, rx: 21, ry: 22.5, rot: 28 },
    belly: { cx: 57, cy: 74, rx: 13, ry: 16, rot: 28 },
    head: { x: 65, y: 44, s: 0.74 },
    fold: 'M 58 52 C 47 48 33 57 30 71 C 28 80 30 88 32 94 C 42 86 53 77 59 65 C 62 59 62 54 58 52 Z',
    shoulder: { x: 56, y: 56 },
    tails: {
      short: { d: 'M 40 83 L 27 104 L 37 107 L 47 88 Z', tip: [32, 105] },
      long: { d: 'M 40 81 L 14 114 L 25 116 L 48 87 Z', tip: [19, 115] },
    },
    legs: [[47, 88, 46, 96], [54, 89, 54, 96]],
    legW: 3,
    tilt: 45,
  },
  raptor: {
    body: { cx: 47, cy: 64, rx: 20.5, ry: 27, rot: 14 },
    belly: { cx: 52, cy: 70, rx: 13, ry: 20, rot: 14 },
    head: { x: 61, y: 33, s: 1 },
    fold: 'M 57 45 C 45 41 31 53 28 73 C 27 85 29 96 32 104 C 44 94 56 80 60 64 C 62 54 61 48 57 45 Z',
    shoulder: { x: 55, y: 50 },
    tails: { fan: { d: 'M 38 82 L 27 111 L 37 115 L 47 114 L 51 86 Z', tip: [37, 113] } },
    legs: [[44, 86, 43, 96], [53, 87, 53, 96]],
    legW: 4.6,
    tilt: 50,
    span: 1.3,
  },
  parrot: {
    body: { cx: 49, cy: 60, rx: 17, ry: 25, rot: 10 },
    belly: { cx: 54, cy: 66, rx: 11, ry: 19, rot: 10 },
    head: { x: 59, y: 30, s: 0.98 },
    fold: 'M 56 46 C 44 44 34 58 34 76 C 34 86 38 94 42 100 C 50 90 58 76 60 62 C 61 54 60 48 56 46 Z',
    shoulder: { x: 54, y: 50 },
    tails: { long: { d: 'M 41 80 L 32 119 L 41 119 L 49 84 Z', tip: [36, 118] } },
    legs: [[46, 83, 45, 96], [53, 83, 53, 96]],
    legW: 3.6,
    tilt: 50,
    span: 1.15,
  },
  puffin: {
    body: { cx: 48, cy: 66, rx: 19, ry: 25, rot: 10 },
    belly: { cx: 55, cy: 71, rx: 13, ry: 20, rot: 10 },
    head: { x: 58, y: 37, s: 0.98 },
    fold: 'M 55 50 C 45 47 35 58 34 72 C 33 82 35 89 37 95 C 45 87 53 77 57 64 C 59 57 58 52 55 50 Z',
    shoulder: { x: 53, y: 54 },
    tails: { short: { d: 'M 40 84 L 30 100 L 38 102 L 47 88 Z', tip: [34, 101] } },
    legs: [[44, 88, 43, 96], [52, 88, 52, 96]],
    legW: 4,
    tilt: 45,
  },
  roadrunner: {
    body: { cx: 46, cy: 62, rx: 21, ry: 12, rot: -14 },
    belly: { cx: 53, cy: 69, rx: 14, ry: 7, rot: -14 },
    head: { x: 68, y: 44, s: 0.7 },
    fold: 'M 60 56 C 50 52 36 55 28 62 C 38 68 52 68 61 62 Z',
    shoulder: { x: 54, y: 56 },
    tails: { up: { d: 'M 31 57 L 3 35 L 9 29 L 36 51 Z', tip: [6, 32] } },
    legs: [[44, 70, 41, 96], [51, 71, 53, 96]],
    legW: 2.6,
    tilt: 10,
  },
  duck: {
    bodyPath: 'M 16 74 C 18 60 34 56 50 58 C 64 58 75 63 75 74 C 75 85 61 90 45 90 C 29 90 17 86 16 74 Z',
    center: { x: 46, y: 74 },
    head: { x: 71, y: 40, s: 0.78 },
    neck: { x: 66, y: 64, w: 11 },
    fold: 'M 60 66 C 48 61 31 63 22 72 C 34 79 50 79 61 72 Z',
    shoulder: { x: 54, y: 64 },
    tails: {},
    legs: [[42, 88, 41, 96], [51, 88, 51, 96]],
    legW: 3.2,
    tilt: 12,
    span: 1.15,
  },
  peacock: {
    body: { cx: 50, cy: 64, rx: 15, ry: 14, rot: 20 },
    head: { x: 65, y: 26, s: 0.55 },
    neck: { x: 56, y: 58, w: 8.5 },
    fold: 'M 58 56 C 50 53 41 60 38 71 C 46 73 54 69 59 62 Z',
    shoulder: { x: 54, y: 58 },
    tails: { train: { d: 'M 37 60 C 22 76 15 98 16 119 L 41 119 C 40 100 42 82 48 70 Z', tip: [28, 115] } },
    legs: [[45, 74, 44, 96], [52, 74, 53, 96]],
    legW: 3,
    tilt: 55,
    span: 1.2,
  },
};

function legsSVG(c, legs, w) {
  let s = '';
  for (const [x1, y1, x2, y2] of legs) {
    s += OS(`M ${x1} ${y1} L ${x2} ${y2}`, c.legs, w);
    s += OS(`M ${x2 - 3} ${y2} L ${x2 + 5} ${y2}`, c.legs, w * 0.8);
  }
  return s;
}

function tailSVG(sp, G, o) {
  const c = sp.c;
  const t = G.tails[sp.tail] || Object.values(G.tails)[0];
  if (!t) return '';
  const [tx, ty] = t.tip;
  let inner = '';
  if (c.tailEdge) inner += `<path d="${t.d}" fill="none" stroke="${c.tailEdge}" stroke-width="4"/>`;
  if (c.tailBars) inner += S(`M ${tx - 8} ${ty - 14} L ${tx + 12} ${ty - 10} M ${tx - 10} ${ty - 6} L ${tx + 10} ${ty - 2}`, c.tailBars, 2.4);
  if (c.tailBand) inner += E(tx, ty, 11, 6, c.tailBand);
  if (c.tailTip) inner += E(tx, ty + 1, 10, 6, c.tailTip);
  if (c.eyespots) {
    for (const [x, y] of [[24, 108], [33, 111], [28, 95], [37, 97], [33, 82]]) {
      inner += E(x, y, 4.2, 5.2, '#d9b04f') + E(x, y, 2.9, 3.8, '#2fa39a') + E(x, y, 1.6, 2.1, '#1f3f8f');
    }
  }
  return blob(o.id('t'), 'path', `d="${t.d}"`, c.tail, inner);
}

function bodySVG(sp, G, o) {
  const c = sp.c;
  let inner = '';
  if (G.belly && c.belly) {
    const b = G.belly;
    inner += E(b.cx, b.cy, b.rx, b.ry, c.belly, `transform="rotate(${b.rot} ${b.cx} ${b.cy})"`);
  }
  if (c.sides) inner += E(40, 72, 9, 16, c.sides, 'transform="rotate(22 40 72)"');
  if (c.breast) inner += E(70, 73, 12, 14, c.breast);
  if (c.rear) inner += E(17, 73, 8, 14, c.rear);
  if (c.shawl) inner += E(60, 45, 14, 10, c.shawl);
  if (c.neckSheen) {
    inner += `<linearGradient id="${o.id('ng')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c.neckSheen[0]}"/><stop offset="1" stop-color="${c.neckSheen[1]}"/></linearGradient>`;
    inner += E(61, 52, 11, 9, `url(#${o.id('ng')})`);
  }
  if (c.collar) inner += S('M 56 47 C 62 55 70 57 75 50', c.collar, 3.4);
  if (c.streaks) {
    for (const [x, y] of [[36, 58], [44, 55], [52, 53], [40, 64], [48, 61], [56, 59]]) inner += S(`M ${x} ${y} L ${x + 5} ${y - 1.5}`, c.streaks, 1.6);
  }
  if (G.bodyPath) return blob(o.id('b'), 'path', `d="${G.bodyPath}"`, c.body, inner);
  const b = G.body;
  return blob(o.id('b'), 'ellipse', `cx="${b.cx}" cy="${b.cy}" rx="${b.rx}" ry="${b.ry}" transform="rotate(${b.rot} ${b.cx} ${b.cy})"`, c.body, inner);
}

function foldSVG(sp, G, o) {
  const c = sp.c;
  let inner = '';
  if (c.bands) inner += E(56, 52, 15, 10, c.bands[0]) + E(46, 68, 15, 12, c.bands[1]) + E(38, 88, 13, 16, c.bands[2]);
  if (c.wingTip) inner += E(33, 91, 9, 11, c.wingTip);
  if (c.bars) inner += S('M 40 62 L 56 66 M 37 71 L 53 75', c.bars, 2.6);
  if (c.edge) inner += S('M 36 80 L 47 73 M 34 86 L 44 80', c.edge, 1.6);
  if (c.spots) for (const [x, y] of [[44, 63], [50, 69], [40, 73], [46, 79]]) inner += C(x, y, 1.9, c.spots);
  if (c.speculum) inner += E(30, 72, 6, 3.2, c.speculum);
  if (c.streaks && !c.bands) for (const [x, y] of [[36, 62], [44, 60], [50, 62]]) inner += S(`M ${x} ${y} L ${x + 5} ${y - 1}`, c.streaks, 1.4);
  return blob(o.id('w'), 'path', `d="${o.arm || G.fold}"`, c.bands ? c.bands[1] : c.wing, inner);
}

function neckSVG(sp, base, H, w) {
  const d = `M ${f(base.x)} ${f(base.y)} C ${f(base.x + (H.x - base.x) * 0.15)} ${f(base.y + (H.y - base.y) * 0.55)} ${f(H.x - (H.x - base.x) * 0.25)} ${f(H.y - (H.y - base.y) * 0.25)} ${f(H.x)} ${f(H.y)}`;
  let s = OS(d, sp.c.neck || sp.c.head, w);
  if (sp.c.ring) s += S(`M ${f(base.x - 4)} ${f(base.y - 7)} L ${f(base.x + 7)} ${f(base.y - 5)}`, sp.c.ring, 3.2);
  return s;
}

// ------------------------------------------------------------------ flight

const WING_UP = 'M 4 3 C 3 -12 -5 -28 -19 -41 C -21 -37 -24 -35 -27 -34 C -27 -29 -29 -26 -33 -25 C -32 -20 -31 -16 -34 -13 C -24 -8 -10 -1 4 3 Z';
const WING_DOWN = 'M 4 -3 C 3 9 -3 21 -13 31 C -17 28 -20 28 -23 28 C -24 24 -26 23 -30 23 C -29 18 -29 15 -32 12 C -22 6 -10 0 4 -3 Z';

function flyWing(sp, root, layer, frame, o, span = 1) {
  const c = sp.c;
  const up = frame === 'up';
  if (sp.plan === 'hummer') {
    const col = shade(c.wing, 0.45);
    const a = up ? -32 : 24;
    return (
      `<g transform="translate(${f(root.x)} ${f(root.y)})" opacity="0.62">` +
      E(-3, -19, 6, 21, col, `transform="rotate(${a})" ${ol(0.6)}`) +
      E(3, -17, 5, 18, col, `transform="rotate(${a + 20})" ${ol(0.6)}`) +
      `</g>`
    );
  }
  const d = up ? WING_UP : WING_DOWN;
  const base = c.bands ? c.bands[2] : c.flight || c.wing;
  const fill = layer === 'far' ? shade(base, -0.28) : base;
  const tip = c.wingTip || shade(base, -0.32);
  let inner = up ? E(-27, -33, 13, 10, tip) : E(-24, 25, 13, 9, tip);
  if (c.bands) inner += up ? E(1, -5, 13, 9, c.bands[0]) + E(-9, -17, 13, 8, c.bands[1]) : E(1, 4, 13, 8, c.bands[0]) + E(-8, 12, 13, 7, c.bands[1]);
  if (c.bars && layer === 'near') inner += up ? S('M -3 -9 L -16 -5 M -8 -19 L -22 -14', c.bars, 2.4) : S('M -3 7 L -16 5 M -8 15 L -21 13', c.bars, 2.4);
  if (c.spots && layer === 'near') inner += up ? C(-8, -10, 1.9, c.spots) + C(-14, -16, 1.9, c.spots) : C(-8, 8, 1.9, c.spots) + C(-14, 14, 1.9, c.spots);
  const dx = layer === 'far' ? 5 : 0;
  const dy = layer === 'far' ? -2 : 0;
  return `<g transform="translate(${f(root.x + dx)} ${f(root.y + dy)}) scale(${span})">${blob(o.id('fw' + layer), 'path', `d="${d}"`, fill, inner, 1 / span)}</g>`;
}

// ------------------------------------------------------------------ plans

function profile(sp, pose, o) {
  const G = PLANS[sp.plan];
  const fly = pose !== 'perch';
  const tilt = fly ? (sp.tilt ?? G.tilt) : 0;
  const B = G.body ? { x: G.body.cx, y: G.body.cy } : G.center;
  const H0 = { x: G.head.x, y: G.head.y };
  const H = fly ? rot(H0, B, tilt) : H0;
  const SH = fly ? rot(G.shoulder, B, tilt) : G.shoulder;
  const span = sp.span || G.span || 1;
  let s = '';
  if (fly && o.frame === 'up') s += flyWing(sp, SH, 'far', 'up', o, span);
  let body = tailSVG(sp, G, o);
  if (!fly && G.legs) body += legsSVG(sp.c, G.legs, G.legW);
  body += bodySVG(sp, G, o);
  if (!fly && !G.neck) body += foldSVG(sp, G, o);
  if (sp.c.curl) body += S('M 19 63 C 14 58 19 53 23 58', sp.c.curl, 2.8);
  s += tilt ? `<g transform="rotate(${tilt} ${B.x} ${B.y})">${body}</g>` : body;
  if (G.neck) {
    const N = fly ? rot(G.neck, B, tilt) : G.neck;
    s += neckSVG(sp, N, H, G.neck.w);
    if (!fly) s += foldSVG(sp, G, o);
  }
  const turn = fly ? tilt * 0.12 : o.headTurn || 0;
  const hs = G.head.s;
  if (o.swivel) {
    // The start screen turns this head: it flips to look behind (mascot-turn)
    // and tilts up and down (mascot-tilt), each about the middle of the head.
    // The attribute is the still pose; the screen's own transforms replace it.
    s +=
      `<g class="mascot-head" transform="translate(${f(H.x)} ${f(H.y)}) scale(${hs})">` +
      `<g class="mascot-turn"><g class="mascot-tilt" transform="rotate(${f(turn)})">${head(sp, o, 1 / hs)}</g></g></g>`;
  } else {
    s += `<g transform="translate(${f(H.x)} ${f(H.y)}) rotate(${f(turn)}) scale(${hs})">${head(sp, o, 1 / hs)}</g>`;
  }
  if (o.binoculars) s += binoculars(o.binoculars);
  if (fly) s += flyWing(sp, SH, 'near', o.frame, o, span);
  return s;
}

function owl(sp, pose, o) {
  const c = sp.c;
  const fly = pose !== 'perch';
  let s = '';
  if (fly) {
    const up = o.frame === 'up';
    const d = up
      ? 'M 31 54 C 20 42 11 28 2 15 C 5 23 4 27 6 31 C 1 33 0 37 0 41 C 6 43 9 47 11 51 C 17 55 25 59 32 61 Z'
      : 'M 31 56 C 21 64 12 76 4 89 C 10 87 13 87 16 89 C 16 83 19 81 23 81 C 24 75 28 71 34 69 Z';
    const tip = up ? E(4, 24, 9, 12, c.wingTip) : E(10, 84, 10, 8, c.wingTip);
    s += blob(o.id('wl'), 'path', `d="${d}"`, c.wing, tip);
    s += `<g transform="translate(100 0) scale(-1 1)">${blob(o.id('wr'), 'path', `d="${d}"`, c.wing, tip)}</g>`;
  }
  s += blob(o.id('t'), 'path', 'd="M 42 86 L 39 102 L 61 102 L 58 86 Z"', c.tail);
  if (!fly) s += E(43, 95.5, 5.5, 3.2, c.feet, ol()) + E(57, 95.5, 5.5, 3.2, c.feet, ol());
  s += P('M 34 27 L 28 8 L 43 20 Z', c.tufts, ol()) + P('M 66 27 L 72 8 L 57 20 Z', c.tufts, ol());
  let inner = E(50, 73, 15, 19, c.belly);
  for (let row = 0; row < 5; row++) {
    for (let i = -1; i <= 1; i++) {
      const x = 50 + i * 8 + (row % 2 ? 4 : 0);
      inner += S(`M ${x - 2.6} ${61 + row * 6} L ${x + 2.6} ${61 + row * 6}`, c.bars, 1.8);
    }
  }
  s += blob(o.id('b'), 'ellipse', 'cx="50" cy="66" rx="23" ry="28"', c.body, inner);
  if (!fly) {
    const d = 'M 30 50 C 23 62 24 80 33 92 C 37 78 36 62 30 50 Z';
    s += blob(o.id('fl'), 'path', `d="${d}"`, c.wing);
    s += `<g transform="translate(100 0) scale(-1 1)">${blob(o.id('fr'), 'path', `d="${d}"`, c.wing)}</g>`;
  }
  const disc = E(42, 38, 10.5, 10, c.disc) + E(58, 38, 10.5, 10, c.disc);
  s += blob(o.id('h'), 'ellipse', 'cx="50" cy="37" rx="21" ry="17.5"', c.head, disc);
  s += E(50, 51.5, 7, 2.8, c.throat);
  s += E(36.5, 45.5, 3.4, 2, '#ff8fa3', 'opacity="0.5"') + E(63.5, 45.5, 3.4, 2, '#ff8fa3', 'opacity="0.5"');
  for (const x of [42, 58]) s += C(x, 37, 6.4, c.iris, ol(0.6)) + C(x, 37, 3.5, '#1b1410') + C(x + 1.3, 35.6, 1.3, '#ffffff');
  s += P('M 47 42 L 53 42 L 50 49.5 Z', c.beak, ol());
  if (o.hat) s += `<g transform="translate(51 22) rotate(-8) scale(1.05)">${hatShape(1 / 1.05)}</g>`;
  return s;
}

function wader(sp, pose, o) {
  const c = sp.c;
  const fly = pose !== 'perch';
  const flamingo = sp.plan === 'flamingo';
  let s = '';
  if (fly) {
    const root = { x: 47, y: 45 };
    const span = sp.span || 1.2;
    if (o.frame === 'up') s += flyWing(sp, root, 'far', 'up', o, span);
    s += OS('M 30 52 L 0 56', c.legs, 2) + OS('M 31 54 L 2 60', c.legs, 2);
    s += blob(o.id('b'), 'ellipse', 'cx="46" cy="50" rx="21" ry="9.5" transform="rotate(-4 46 50)"', c.body);
    s += OS(flamingo ? 'M 62 48 C 72 52 79 50 86 46' : 'M 62 47 C 70 45 77 44 85 43', c.neck, 6);
    s += `<g transform="translate(${flamingo ? 87 : 86} ${flamingo ? 45 : 42.5}) scale(0.45)">${head(sp, o, 1 / 0.45)}</g>`;
    s += flyWing(sp, root, 'near', o.frame, o, span);
    return s;
  }
  if (flamingo) {
    s += OS('M 42 58 L 42 96', c.legs, 2.4) + OS('M 39 96 L 47 96', c.legs, 2);
    s += OS('M 47 58 L 49 75 L 38 71', c.legs, 2.4);
  } else {
    s += OS('M 38 58 L 37 96', c.legs, 2.4) + OS('M 45 58 L 47 96', c.legs, 2.4);
    s += OS('M 34 96 L 41 96', c.legs, 2) + OS('M 44 96 L 51 96', c.legs, 2);
    s += blob(o.id('t'), 'path', 'd="M 24 45 C 11 49 8 61 13 70 C 17 62 23 58 30 57 Z"', c.bustle, c.wingTip ? E(12, 66, 5, 7, c.wingTip) : '');
  }
  s += blob(o.id('b'), 'ellipse', 'cx="40" cy="50" rx="21" ry="12" transform="rotate(-12 40 50)"', c.body);
  s += blob(o.id('w'), 'path', 'd="M 56 44 C 46 39 30 41 22 49 C 30 57 46 58 56 51 Z"', c.wing, flamingo && c.wingTip ? E(22, 50, 6, 6, c.wingTip) : '');
  s += OS(flamingo ? 'M 53 46 C 66 40 46 31 56 22 C 59 17 63 15 66 16' : 'M 54 46 C 60 36 58 26 63 17', c.neck, 6);
  s += `<g transform="translate(${flamingo ? 67 : 64.5} ${flamingo ? 15 : 14}) scale(0.45)">${head(sp, o, 1 / 0.45)}</g>`;
  return s;
}

// ------------------------------------------------------------------ the flock

export const SPECIES = [
  {
    id: 'vermilion-flycatcher', name: 'Vermilion Flycatcher', plan: 'song', size: 0.84, tail: 'medium', beak: 'thin',
    c: { body: '#ee3124', belly: '#ff4b2e', head: '#ee3124', nape: '#3f2a20', mask: '#3f2a20', wing: '#4b3326', wingTip: '#2e1f17', tail: '#3f2a20', beak: '#2a201c', legs: '#3f2a20' },
  },
  {
    id: 'western-kingbird', name: 'Western Kingbird', plan: 'song', size: 0.9, tail: 'medium', beak: 'thin',
    c: { body: '#a2aaa6', belly: '#f8d63c', head: '#c9ced1', throat: '#eef0f0', mask: '#8d9398', wing: '#6f6a63', wingTip: '#4f4a44', tail: '#2b2a2a', tailEdge: '#f4f4f0', beak: '#2b2726', legs: '#2b2726' },
  },
  {
    id: 'ruby-throated-hummingbird', name: 'Ruby-throated Hummingbird', plan: 'hummer', size: 0.9, tail: 'short', beak: 'needle',
    c: { body: '#2f9257', belly: '#f0f2e6', head: '#2f9257', throat: '#d3123f', wing: '#48544d', tail: '#33403a', beak: '#1f1f1f', legs: '#333333' },
  },
  {
    id: 'annas-hummingbird', name: "Anna's Hummingbird", plan: 'hummer', size: 0.92, tail: 'short', beak: 'needle',
    c: { body: '#3a9b5d', belly: '#c8d6c0', head: '#3a9b5d', cap: '#e02a7c', throat: '#e02a7c', wing: '#4a5650', tail: '#3b4a40', beak: '#1f1f1f', legs: '#333333' },
  },
  {
    id: 'rufous-hummingbird', name: 'Rufous Hummingbird', plan: 'hummer', size: 0.9, tail: 'short', beak: 'needle',
    c: { body: '#e27a2c', belly: '#f7efe3', head: '#d47328', throat: '#ff4f1f', wing: '#5b4a3d', tail: '#e07a2a', beak: '#1f1f1f', legs: '#333333' },
  },
  {
    id: 'sandhill-crane', name: 'Sandhill Crane', plan: 'wader', size: 1.22, beak: 'dagger', blush: false,
    c: { body: '#aaa69d', wing: '#9d8f7c', bustle: '#8f8a82', neck: '#aaa69d', head: '#aaa69d', cap: '#d42f2c', cheek: '#f2f2f0', beak: '#3a3a3a', legs: '#3a3a3a' },
  },
  {
    id: 'whooping-crane', name: 'Whooping Crane', plan: 'wader', size: 1.26, beak: 'dagger', blush: false,
    c: { body: '#f7f7f4', wing: '#efefea', wingTip: '#1f1f1f', bustle: '#f0f0ec', neck: '#f7f7f4', head: '#f7f7f4', cap: '#d22f2f', cheek: '#262626', beak: '#6d6a52', legs: '#2b2b2b' },
  },
  {
    id: 'bald-eagle', name: 'Bald Eagle', plan: 'raptor', size: 1.2, tail: 'fan', beak: 'hook', brow: true, blush: false,
    c: { body: '#4b3224', belly: '#553a2a', shawl: '#fbfbf8', head: '#fbfbf8', wing: '#3f2a1e', wingTip: '#2c1d14', tail: '#fbfbf8', beak: '#f4b92e', legs: '#f4b92e', iris: '#fff3b0' },
  },
  {
    id: 'golden-eagle', name: 'Golden Eagle', plan: 'raptor', size: 1.18, tail: 'fan', beak: 'hook', brow: true, blush: false,
    c: { body: '#5b3a22', belly: '#64412a', head: '#6b4528', nape: '#d09a35', wing: '#4e321e', wingTip: '#352214', tail: '#5b3a22', tailBars: '#3a2414', beak: '#3a3530', cere: '#f0c040', legs: '#f2c040', iris: '#d39433' },
  },
  {
    id: 'rock-pigeon', name: 'Rock Pigeon', plan: 'pigeon', size: 0.9, tail: 'short', beak: 'small', blush: false,
    c: { body: '#8f99ab', belly: '#9aa3b5', head: '#6d7890', neckSheen: ['#4fae7a', '#9a5bb8'], wing: '#a7b0c0', bars: '#2a2d36', tail: '#8f99ab', tailBand: '#2f333b', beak: '#2b2b2b', legs: '#e0646a', iris: '#f08a24' },
  },
  {
    id: 'mourning-dove', name: 'Mourning Dove', plan: 'pigeon', size: 0.86, tail: 'long', beak: 'small',
    c: { body: '#c8ad8b', belly: '#e0c2a6', head: '#c4a685', wing: '#bda07c', spots: '#2b211a', tail: '#a88f72', tailEdge: '#f4efe6', beak: '#2b2b2b', cere: '#e9d9c6', legs: '#e07a7a', eyeRing: '#a8d0f0' },
  },
  {
    id: 'northern-cardinal', name: 'Northern Cardinal', plan: 'song', size: 0.88, tail: 'medium', beak: 'cone', crest: 'point',
    c: { body: '#d7202a', belly: '#e5313a', head: '#d7202a', faceMask: '#1c1714', wing: '#b5141e', wingTip: '#8f0f17', tail: '#b5141e', beak: '#f46a35', legs: '#9a6b5c' },
  },
  {
    id: 'blue-jay', name: 'Blue Jay', plan: 'song', size: 1, tail: 'long', beak: 'thin', crest: 'tuft',
    c: { body: '#4078c9', belly: '#eef1f6', head: '#4078c9', cheek: '#f2f5f9', collar: '#1c1c1c', wing: '#3b6fc2', bars: '#1c1c1c', edge: '#ffffff', tail: '#3b6fc2', tailBars: '#1c1c1c', beak: '#1c1c1c', legs: '#2a2a2a' },
  },
  {
    id: 'american-robin', name: 'American Robin', plan: 'song', size: 0.95, tail: 'medium', beak: 'thin',
    c: { body: '#5f5852', belly: '#e5662c', head: '#2e2a28', eyeRing: '#ffffff', wing: '#57504b', wingTip: '#403a36', tail: '#2e2a28', beak: '#f2c230', legs: '#8a7867' },
  },
  {
    id: 'american-goldfinch', name: 'American Goldfinch', plan: 'song', size: 0.76, tail: 'fork', beak: 'cone', smile: true,
    c: { body: '#ffd21f', belly: '#ffe24d', head: '#ffd21f', forecap: '#1b1b1b', wing: '#1b1b1b', bars: '#ffffff', tail: '#1b1b1b', beak: '#f4a35a', legs: '#c19a7c' },
  },
  {
    id: 'black-capped-chickadee', name: 'Black-capped Chickadee', plan: 'round', size: 0.74, tail: 'medium', beak: 'tiny',
    c: { body: '#9ba1a7', belly: '#f7f1e8', sides: '#e8c79c', head: '#f6f6f3', cap: '#1c1c1c', throat: '#1c1c1c', wing: '#8a9097', edge: '#eef0f2', tail: '#7e848b', beak: '#1c1c1c', legs: '#3b3f44' },
  },
  {
    id: 'great-horned-owl', name: 'Great Horned Owl', plan: 'owl', size: 1.1,
    c: { body: '#8b6a4a', belly: '#dcc7a3', bars: '#6b4e34', head: '#8b6a4a', disc: '#cf9250', tufts: '#6e5238', wing: '#7a5a3e', wingTip: '#5a412b', tail: '#7a5a3e', iris: '#f5c518', beak: '#2b211a', throat: '#f4efe4', feet: '#dcc7a3' },
  },
  {
    id: 'mallard', name: 'Mallard', plan: 'duck', size: 1.02, beak: 'flat',
    c: { body: '#b9bab6', breast: '#7b3f2b', rear: '#1c1c1c', curl: '#1c1c1c', head: '#1d7a4c', neck: '#1d7a4c', ring: '#ffffff', wing: '#8d8577', speculum: '#3a5cc4', beak: '#f2c94c', nail: '#3a3a2a', legs: '#f28c28' },
  },
  {
    id: 'american-flamingo', name: 'American Flamingo', plan: 'flamingo', size: 1.26, beak: 'flamingo', blush: false,
    c: { body: '#f68aa8', wing: '#ef6a8e', wingTip: '#1c1c1c', neck: '#f68aa8', head: '#f68aa8', beak: '#f6c2cf', legs: '#ef7c9c', iris: '#fff2a8' },
  },
  {
    id: 'indian-peafowl', name: 'Indian Peafowl', plan: 'peacock', size: 1.2, tail: 'train', beak: 'small', crest: 'peacock', facePlates: true, blush: false,
    c: { body: '#1f63c9', head: '#1f63c9', neck: '#1f63c9', crestTip: '#2b8fd9', wing: '#c9a46a', bars: '#6b4e2a', flight: '#8a6a3e', tail: '#2f8a4f', eyespots: true, beak: '#8a8f98', cere: '#b5bac2', legs: '#8a8f98' },
  },
  {
    id: 'painted-bunting', name: 'Painted Bunting', plan: 'song', size: 0.76, tail: 'medium', beak: 'cone',
    c: { body: '#82c341', belly: '#e2322f', head: '#3f5fd8', throat: '#e2322f', eyeRing: '#e2322f', wing: '#5aa63a', wingTip: '#3d7d2a', tail: '#6c6f8f', beak: '#8f949c', legs: '#7a6e66' },
  },
  {
    id: 'greater-roadrunner', name: 'Greater Roadrunner', plan: 'roadrunner', size: 1.08, tail: 'up', beak: 'dagger', crest: 'shaggy',
    c: { body: '#8a6b4a', belly: '#efe3cc', streaks: '#f7f0e0', head: '#7a5d40', crest: '#3d2e20', eyePatch: ['#4fa3e0', '#f28a3a'], wing: '#6e5236', edge: '#f2e8d4', tail: '#4b3a2a', tailTip: '#f4efe4', beak: '#2b2520', legs: '#7d8aa6' },
  },
  {
    id: 'scarlet-macaw', name: 'Scarlet Macaw', plan: 'parrot', size: 1.1, tail: 'long', beak: 'parrot', blush: false,
    c: { body: '#e3262c', belly: '#e3262c', head: '#e3262c', face: '#f7f3ee', bands: ['#f8c62e', '#4c9a3a', '#2a63c9'], wing: '#2a63c9', tail: '#e3262c', tailTip: '#2a63c9', beak: '#efe6d4', beakLow: '#1c1c1c', legs: '#8a8f98', iris: '#f2e6b8' },
  },
  {
    id: 'atlantic-puffin', name: 'Atlantic Puffin', plan: 'puffin', size: 0.92, tail: 'short', beak: 'puffin',
    c: { body: '#1f1f24', belly: '#fafaf7', head: '#1f1f24', face: '#eeeeea', wing: '#26262c', tail: '#1f1f24', beak: '#6c7f9b', beakTip: '#f05a28', beakRidge: '#f4c542', legs: '#f28a2a', eyeRing: '#e84a2a' },
  },
];

// The clue bird keeps its own perch during a hunt; the others arrive as the flock.
export const CLUE_BIRD = SPECIES.find((s) => s.id === 'american-goldfinch');
export const FLOCK = SPECIES.filter((s) => s !== CLUE_BIRD);

const DRAW = {
  song: profile,
  round: profile,
  hummer: profile,
  pigeon: profile,
  raptor: profile,
  parrot: profile,
  puffin: profile,
  roadrunner: profile,
  duck: profile,
  peacock: profile,
  owl,
  wader,
  flamingo: wader,
};

// pose: 'perch', or 'up' / 'down' for the two wing beats in flight.
export function birdSVG(sp, pose = 'perch', { hat = false, px = 100, id = 'b' } = {}) {
  const fly = pose !== 'perch';
  const box = fly ? FLY_BOX : PERCH_BOX;
  const o = { id: (n) => `${id}-${n}`, hat, frame: pose };
  const inner = DRAW[sp.plan](sp, fly ? 'fly' : 'perch', o);
  const w = Math.round(px);
  const h = Math.round((px * box.h) / box.w);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${inner}</svg>`;
}

// ------------------------------------------------------------------ the mascot

// The wing reaches forward to hold the binoculars just lowered in front of
// his chest, so his whole face shows.
const ARM = 'M 49 72 C 51 62 60 57 72 54 C 77 53 81 55 80 59 C 74 64 65 66 60 73 C 57 78 51 79 49 72 Z';
const HELD = { x: 83, y: 55, angle: -28, scale: 0.65 };
// Where the bird stands in the mascot's 200 x 200 drawing.
const MASCOT_AT = { x: 6, y: 30, s: 1.48 };

// The middle of the mascot's head, as a share of the drawing's width and
// height: the start screen turns his head about this point.
export const MASCOT_HEAD = {
  x: (MASCOT_AT.x + PLANS[SPECIES[0].plan].head.x * MASCOT_AT.s) / 200,
  y: (MASCOT_AT.y + PLANS[SPECIES[0].plan].head.y * MASCOT_AT.s) / 200,
};

function mascotInner(hat, id, colors, { turn = -18, swivel = false } = {}) {
  const base = SPECIES[0];
  // His dark eye-stripe stops behind the eye, so the eye sits on red.
  const sp = { ...base, smile: true, c: { ...base.c, nape: null, mask: null, eyeStripe: base.c.mask } };
  const o = { id: (n) => `${id}-${n}`, hat, frame: 'up', headTurn: turn, arm: ARM, binoculars: HELD, swivel };
  const bird = profile(sp, 'perch', o);
  const branch = colors?.branch || '#7a5230';
  const leaf = colors?.leaf || '#5aa84a';
  return (
    S('M -6 176 C 40 170 96 173 206 160', OUT, 12) +
    S('M -6 176 C 40 170 96 173 206 160', branch, 9) +
    S('M 150 166 C 160 156 172 152 182 152', branch, 5) +
    P('M 182 152 C 190 142 202 142 204 150 C 196 158 188 158 182 152 Z', leaf, ol()) +
    P('M 28 172 C 22 160 26 150 36 150 C 38 160 36 168 28 172 Z', leaf, ol()) +
    `<g transform="translate(${MASCOT_AT.x} ${MASCOT_AT.y}) scale(${MASCOT_AT.s})">${bird}</g>`
  );
}

export function mascotSVG({ hat = false, id = 'm', colors } = {}) {
  return `<svg viewBox="0 0 200 200" role="img" aria-label="A vermilion flycatcher holding binoculars, looking for words">${mascotInner(hat, id, colors, { swivel: true })}</svg>`;
}

export function iconSVG({ px = 512 } = {}) {
  const tiles = [
    [128, 34, 'w', -8],
    [158, 58, 'o', 6],
    [141, 86, 'r', -4],
  ]
    .map(
      ([x, y, ch, a]) =>
        `<g transform="translate(${x} ${y}) rotate(${a})"><rect x="-12" y="-12" width="24" height="24" rx="6" fill="#ffffff" ${ol(0.8)}/>` +
        `<text x="0" y="6.5" text-anchor="middle" font-family="Arial Rounded MT Bold, Arial, sans-serif" font-weight="700" font-size="18" fill="#17324d">${ch}</text></g>`,
    )
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 200 200">` +
    `<defs><linearGradient id="i-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2f7fcf"/><stop offset="1" stop-color="#a6dcf8"/></linearGradient></defs>` +
    `<rect width="200" height="200" fill="url(#i-sky)"/>` +
    C(170, 28, 30, '#ffe58f') +
    tiles +
    `<g transform="translate(-14 6) scale(1.02)">${mascotInner(false, 'i', null, { turn: -30 })}</g>` +
    `</svg>`
  );
}
