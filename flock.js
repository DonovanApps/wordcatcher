// The moving sky, drawn on one canvas: birds arriving one at a time and
// chasing each other to a perch, the celebration flight, confetti and snow.
// The clue bird has its own perch on the page and never arrives with the
// flock; it joins the celebration.

import { SPECIES, FLOCK, CLUE_BIRD, birdSVG } from './birds.js';
import { shuffle } from './game.js';

const BASE = 46; // css px: width of a size-1 bird's sitting box
const ARRIVAL_EVERY = 5; // seconds between new birds
const FIRST_ARRIVAL = 1.2; // seconds before the first bird of a hunt
const CHASE_TIME = 3.2; // seconds a newcomer chases the bird before it
const PARTY_TIME = 9; // seconds of celebration flight before the flock settles
const LABEL_TIME = 3.6; // seconds a newcomer's name shows
const TAU = Math.PI * 2;

const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (list) => list[Math.floor(Math.random() * list.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function svgImage(svg) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

function flapRate(sp) {
  if (sp.plan === 'hummer') return 22;
  if (sp.size < 0.9) return 8.5;
  if (sp.size < 1.12) return 6;
  return 3.6;
}

// Confetti shapes, drawn at unit size.
function unitShapes() {
  const star = new Path2D();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 0.26 : 0.62;
    const a = (i / 10) * TAU - Math.PI / 2;
    star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
  }
  star.closePath();
  const heart = new Path2D('M 0 0.35 C -0.55 -0.05 -0.5 -0.55 -0.2 -0.5 C -0.08 -0.48 0 -0.38 0 -0.3 C 0 -0.38 0.08 -0.48 0.2 -0.5 C 0.5 -0.55 0.55 -0.05 0 0.35 Z');
  const feather = new Path2D('M -0.9 0 C -0.5 -0.34 0.4 -0.36 0.9 0 C 0.4 0.36 -0.5 0.34 -0.9 0 Z');
  const rect = new Path2D();
  rect.rect(-0.5, -0.28, 1, 0.56);
  const circle = new Path2D();
  circle.arc(0, 0, 0.38, 0, TAU);
  const flake = new Path2D();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    flake.moveTo(Math.cos(a) * -0.6, Math.sin(a) * -0.6);
    flake.lineTo(Math.cos(a) * 0.6, Math.sin(a) * 0.6);
  }
  return { star, heart, feather, rect, circle, snowflake: flake };
}

// getLabelGuard: returns the box (left, right, top, bottom) of something on
// the page that bird names must not go behind, or null.
export function createSky(canvas, { getSlots, onArrive = () => {}, happyWords = ['Hooray!'], getLabelGuard = null, reducedMotion = false } = {}) {
  const ctx = canvas.getContext('2d');
  const shapes = unitShapes();
  let W = 0;
  let H = 0;
  let dpr = 1;
  let season = null;
  let sprites = new Map();
  let ready = false;
  let birds = [];
  let queue = [];
  let slots = [];
  let arriving = false;
  let clock = 0;
  let nextArrival = FIRST_ARRIVAL;
  let party = false;
  let partyEnd = 0;
  let nextBubble = 0;
  let rainUntil = 0;
  let nextHop = 2;
  let confetti = [];
  let snow = [];
  let words = happyWords;
  let last = 0;
  let running = false;

  // -------------------------------------------------------------- layout

  function resize() {
    const r = canvas.getBoundingClientRect();
    W = r.width;
    H = r.height;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    slots = getSlots ? getSlots() : [];
    for (const b of birds) {
      if (b.slot >= slots.length && !b.extra && b.mode !== 'leave') leave(b);
    }
    if (season?.snow && snow.length === 0) makeSnow();
  }

  function freeSlot() {
    const taken = new Set(birds.filter((b) => b.slot >= 0 && b.mode !== 'leave').map((b) => b.slot));
    for (let i = 0; i < slots.length; i++) if (!taken.has(i)) return i;
    return -1;
  }

  // -------------------------------------------------------------- sprites

  async function loadSprites() {
    ready = false;
    const hat = !!season?.hats;
    const px = (sp) => Math.ceil(BASE * sp.size * dpr * 1.25);
    const next = new Map();
    await Promise.all(
      SPECIES.map(async (sp) => {
        const w = px(sp);
        const [perch, up, down] = await Promise.all([
          svgImage(birdSVG(sp, 'perch', { hat, px: w, id: 'p' })),
          svgImage(birdSVG(sp, 'up', { hat, px: w * 1.4, id: 'u' })),
          svgImage(birdSVG(sp, 'down', { hat, px: w * 1.4, id: 'd' })),
        ]);
        next.set(sp.id, { perch, up, down });
      }),
    );
    sprites = next;
    ready = true;
  }

  // -------------------------------------------------------------- birds

  function makeBird(sp, x, y) {
    return {
      sp, x, y, vx: 0, vy: 0,
      mode: 'land', face: 1, flap: Math.random(), slot: -1,
      target: null, path: [], chase: null, until: 0,
      label: 0, bubble: null, bubbleUntil: 0,
      hop: 0, extra: false, speed: rand(170, 230),
    };
  }

  // While a hunt is on, birds fly only in the strip just above their own
  // branch, so they never pass over the words.
  function bandY(slot) {
    const s = slots[slot];
    return s ? rand(s.y - 52, s.y - 20) : rand(20, 60);
  }

  function bandPath(slot, fromX) {
    const leftFirst = fromX > W / 2;
    const a = leftFirst ? rand(30, W * 0.38) : rand(W * 0.62, W - 30);
    const b = leftFirst ? rand(W * 0.62, W - 30) : rand(30, W * 0.38);
    return [{ x: a, y: bandY(slot) }, { x: b, y: bandY(slot) }];
  }

  function sameBranch(a, b) {
    return slots[a] && slots[b] && Math.abs(slots[a].y - slots[b].y) < 4;
  }

  function arrive() {
    if (!queue.length) queue = shuffle(FLOCK);
    const slot = freeSlot();
    if (slot < 0) return false;
    const sp = queue.shift();
    const fromLeft = Math.random() < 0.5;
    const b = makeBird(sp, fromLeft ? -50 : W + 50, bandY(slot));
    b.vx = fromLeft ? 220 : -220;
    b.face = fromLeft ? 1 : -1;
    b.slot = slot;
    b.label = clock + LABEL_TIME;
    b.arrived = clock;
    // The newcomer chases whichever bird arrived last on its own branch.
    const prev = birds
      .filter((o) => o.mode === 'perch' && sameBranch(o.slot, slot))
      .sort((p, q) => (q.arrived || 0) - (p.arrived || 0))[0];
    if (prev) {
      prev.mode = 'flee';
      prev.path = bandPath(prev.slot, prev.x);
      prev.vy = -90;
      b.mode = 'chase';
      b.chase = prev;
      b.until = clock + CHASE_TIME;
    } else {
      b.mode = 'loop';
      b.path = bandPath(slot, b.x);
    }
    birds.push(b);
    onArrive(sp);
    return true;
  }

  function leave(b) {
    b.mode = 'leave';
    b.slot = -1;
    const right = b.x > W / 2;
    b.target = { x: right ? W + 120 : -120, y: b.y + rand(-50, 20) };
  }

  function steer(b, tx, ty, maxSpeed, turn, dt, arriveRadius = 0) {
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    let speed = maxSpeed;
    if (arriveRadius && d < arriveRadius) speed = Math.max(24, (maxSpeed * d) / arriveRadius);
    const k = Math.min(1, turn * dt);
    b.vx += ((dx / d) * speed - b.vx) * k;
    b.vy += ((dy / d) * speed - b.vy) * k;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    return d;
  }

  function slotPos(b) {
    const s = slots[b.slot];
    return s ? { x: s.x, y: s.y } : { x: b.x, y: b.y };
  }

  function updateBird(b, dt) {
    b.flap += flapRate(b.sp) * dt;
    switch (b.mode) {
      case 'perch': {
        const s = slotPos(b);
        b.x += (s.x - b.x) * Math.min(1, dt * 10);
        b.y += (s.y - b.y) * Math.min(1, dt * 10);
        b.vx = 0;
        b.vy = 0;
        if (b.hop > 0) b.hop = Math.max(0, b.hop - dt);
        break;
      }
      case 'loop':
      case 'flee': {
        const p = b.path[0];
        if (!p) {
          b.mode = 'land';
          break;
        }
        const d = steer(b, p.x, p.y, b.speed * 1.15, 3.2, dt);
        if (d < 40) b.path.shift();
        break;
      }
      case 'chase': {
        const t = b.chase;
        if (!t || !birds.includes(t) || clock > b.until || t.mode === 'perch' || t.mode === 'land') {
          b.mode = 'land';
          break;
        }
        steer(b, t.x - Math.sign(t.vx || 1) * 26, t.y + 6, b.speed * 1.25, 4, dt);
        break;
      }
      case 'land': {
        const s = slotPos(b);
        const d = steer(b, s.x, s.y - 16, b.speed, 4.2, dt, 110);
        if (d < 6) {
          b.mode = 'perch';
          b.x = s.x;
          b.y = s.y;
          b.face = s.x < W / 2 ? 1 : -1;
          if (Math.random() < 0.35) b.face *= -1;
        }
        break;
      }
      case 'party': {
        if (!b.target || clock > b.until || Math.hypot(b.target.x - b.x, b.target.y - b.y) < 40) {
          b.target = { x: rand(20, W - 20), y: rand(20, H - 20) };
          b.until = clock + rand(0.7, 1.9);
        }
        steer(b, b.target.x, b.target.y, b.speed * 1.2, 2.6, dt);
        break;
      }
      case 'leave': {
        steer(b, b.target.x, b.target.y, b.speed * 1.3, 3, dt);
        break;
      }
      default:
        break;
    }
    if (b.mode !== 'perch' && Math.abs(b.vx) > 25) b.face = b.vx > 0 ? 1 : -1;
  }

  function separate() {
    const fliers = birds.filter((b) => b.mode === 'party');
    for (let i = 0; i < fliers.length; i++) {
      for (let j = i + 1; j < fliers.length; j++) {
        const a = fliers[i];
        const c = fliers[j];
        const dx = c.x - a.x;
        const dy = c.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < 900) {
          const d = Math.sqrt(d2);
          const push = (30 - d) * 0.5;
          a.x -= (dx / d) * push;
          a.y -= (dy / d) * push;
          c.x += (dx / d) * push;
          c.y += (dy / d) * push;
        }
      }
    }
  }

  // -------------------------------------------------------------- confetti and snow

  function piece(x, y, vx, vy) {
    return {
      x, y, vx, vy,
      rot: Math.random() * TAU,
      vr: rand(-9, 9),
      flip: Math.random() * TAU,
      vf: rand(4, 11),
      size: rand(7, 13),
      color: pickOne(season.confetti),
      shape: pickOne(season.shapes),
      fall: rand(110, 190),
    };
  }

  function burst(x, y, angle, spread, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * rand(0.55, 1.15);
      confetti.push(piece(x, y, Math.cos(a) * v, Math.sin(a) * v));
    }
  }

  function rain(n) {
    for (let i = 0; i < n; i++) confetti.push(piece(rand(0, W), rand(-60, -10), rand(-30, 30), rand(40, 120)));
  }

  function updateConfetti(dt) {
    const keep = [];
    for (const p of confetti) {
      p.vy += 700 * dt;
      p.vx *= Math.pow(0.18, dt);
      if (p.vy > p.fall) p.vy += (p.fall - p.vy) * Math.min(1, dt * 4);
      p.x += p.vx * dt + Math.sin(p.flip) * 22 * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.flip += p.vf * dt;
      if (p.y < H + 40) keep.push(p);
    }
    confetti = keep;
  }

  function makeSnow() {
    snow = Array.from({ length: reducedMotion ? 16 : 42 }, () => ({
      x: rand(0, W), y: rand(0, H), r: rand(1.2, 3.2), vy: rand(14, 34), phase: rand(0, TAU),
    }));
  }

  // -------------------------------------------------------------- drawing

  function drawBird(b) {
    const spr = sprites.get(b.sp.id);
    if (!spr) return;
    const s = BASE * b.sp.size;
    const perched = b.mode === 'perch';
    let img;
    let w;
    let h;
    let ax;
    let ay;
    if (perched) {
      img = spr.perch;
      w = s;
      h = s * 1.2;
      ax = w * 0.5;
      ay = h * 0.8;
    } else {
      img = b.flap % 1 < 0.5 ? spr.up : spr.down;
      w = s * 1.4;
      h = w;
      ax = w * 0.5;
      ay = h * 0.57;
    }
    if (!img) return;
    const hop = perched && b.hop > 0 ? Math.sin((b.hop / 0.34) * Math.PI) * 7 : 0;
    const tilt = perched ? 0 : clamp(b.vy / 700, -0.35, 0.35) * b.face;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(b.x, b.y - hop);
    if (tilt) ctx.rotate(tilt);
    ctx.scale(b.face, 1);
    ctx.drawImage(img, -ax, -ay, w, h);
  }

  function bubbleAt(x, y, text, strong, guard = null) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = `${strong ? 700 : 600} ${strong ? 15 : 13}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
    const tw = ctx.measureText(text).width;
    const w = tw + 16;
    const h = strong ? 26 : 22;
    let bx = clamp(x - w / 2, 4, W - w - 4);
    const by = clamp(y - h, 4, H - h - 4);
    // A name that would go behind the guarded box sits just to its right.
    if (guard && by < guard.bottom && by + h > guard.top && bx < guard.right + 4 && bx + w > guard.left) {
      bx = clamp(guard.right + 4, 4, W - w - 4);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    ctx.strokeStyle = 'rgba(45,33,27,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    const r = h / 2;
    ctx.moveTo(bx + r, by);
    ctx.arcTo(bx + w, by, bx + w, by + h, r);
    ctx.arcTo(bx + w, by + h, bx, by + h, r);
    ctx.arcTo(bx, by + h, bx, by, r);
    ctx.arcTo(bx, by, bx + w, by, r);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = season?.ink || '#17324d';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + 8, by + h / 2 + 0.5);
  }

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (season?.snow) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      for (const f of snow) {
        ctx.moveTo(f.x + f.r, f.y);
        ctx.arc(f.x, f.y, f.r, 0, TAU);
      }
      ctx.fill();
    }
    for (const b of birds) if (b.mode === 'perch') drawBird(b);
    for (const b of birds) if (b.mode !== 'perch') drawBird(b);
    for (const p of confetti) {
      const c = Math.cos(p.rot) * p.size * dpr;
      const s = Math.sin(p.rot) * p.size * dpr;
      const fy = Math.cos(p.flip);
      ctx.setTransform(c, s, -s * fy, c * fy, p.x * dpr, p.y * dpr);
      if (p.shape === 'snowflake') {
        ctx.strokeStyle = p.color === '#ffffff' ? '#ffffff' : p.color;
        ctx.lineWidth = 0.16;
        ctx.stroke(shapes.snowflake);
      } else {
        ctx.fillStyle = p.color;
        ctx.fill(shapes[p.shape] || shapes.rect);
      }
    }
    let guard; // asked for once a frame, and only while a name shows
    for (const b of birds) {
      if (b.label > clock && !b.extra) {
        if (guard === undefined) guard = getLabelGuard ? getLabelGuard() : null;
        const top = b.mode === 'perch' ? b.y - BASE * b.sp.size * 1.05 : b.y - BASE * b.sp.size * 0.75;
        bubbleAt(b.x, top, b.sp.name, false, guard);
      } else if (b.bubble && b.bubbleUntil > clock) {
        bubbleAt(b.x, b.y - BASE * b.sp.size * 0.7, b.bubble, true);
      }
    }
  }

  // -------------------------------------------------------------- the loop

  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
    last = t;
    clock += dt;
    if (ready) step(dt);
    draw();
    requestAnimationFrame(frame);
  }

  function step(dt) {
    if (arriving && clock >= nextArrival) {
      if (arrive()) nextArrival = clock + ARRIVAL_EVERY;
      else nextArrival = clock + 1;
    }
    for (const b of birds) updateBird(b, dt);
    if (party) {
      separate();
      if (clock < rainUntil) rain(Math.round((reducedMotion ? 15 : 55) * dt + Math.random() * 0.6));
      if (clock > nextBubble) {
        // Prefer birds above or below the card, where a bubble can be seen.
        const fliers = birds.filter((b) => b.mode === 'party' && !(b.bubbleUntil > clock));
        const seen = fliers.filter((b) => b.y < H * 0.3 || b.y > H * 0.72);
        const from = seen.length ? seen : fliers;
        if (from.length) {
          const b = pickOne(from);
          b.bubble = pickOne(words);
          b.bubbleUntil = clock + 1.6;
        }
        nextBubble = clock + rand(0.18, 0.32);
      }
      if (clock > partyEnd) settle();
    } else if (clock > nextHop) {
      const sitting = birds.filter((b) => b.mode === 'perch');
      if (sitting.length) {
        const b = pickOne(sitting);
        if (Math.random() < 0.6) b.hop = 0.34;
        else b.face *= -1;
      }
      nextHop = clock + rand(0.9, 2.2);
    }
    birds = birds.filter((b) => !(b.mode === 'leave' && (b.x < -100 || b.x > W + 100 || b.y < -100 || b.y > H + 100)));
    if (confetti.length) updateConfetti(dt);
    if (season?.snow) {
      for (const f of snow) {
        f.y += f.vy * dt;
        f.x += Math.sin(clock * 0.8 + f.phase) * 12 * dt;
        if (f.y > H + 6) {
          f.y = -6;
          f.x = rand(0, W);
        }
      }
    }
  }

  function settle() {
    party = false;
    for (const b of birds) {
      if (b.extra) leave(b);
      else if (b.mode === 'party') b.mode = b.slot >= 0 ? 'land' : 'leave';
    }
  }

  // -------------------------------------------------------------- outside

  const ro = new ResizeObserver(() => resize());
  ro.observe(canvas);
  resize();

  return {
    async setSeason(cfg) {
      season = { ...cfg, ink: cfg.colors?.ink };
      snow = [];
      if (season.snow) makeSnow();
      await loadSprites();
    },
    setWords(list) {
      words = list;
    },
    start() {
      if (running) return;
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    },
    stop() {
      running = false;
    },
    // Birds begin arriving, one new species every few seconds.
    beginArrivals() {
      arriving = true;
      nextArrival = clock + FIRST_ARRIVAL;
    },
    // The flock flies off, and arrivals begin again for a new hunt.
    newHunt() {
      party = false;
      for (const b of birds) leave(b);
      queue = shuffle(FLOCK);
      arriving = true;
      nextArrival = clock + 1.6;
    },
    // goldAt: where the clue bird takes off from (its perch, or the middle of
    // the screen if it was out with its clue); without it, it flies in.
    celebrate(goldAt = null) {
      party = true;
      arriving = false;
      partyEnd = clock + PARTY_TIME;
      rainUntil = clock + (reducedMotion ? 1.5 : 4.5);
      nextBubble = clock + 0.3;
      for (const b of birds) {
        if (b.mode !== 'leave') {
          b.mode = 'party';
          b.target = null;
          b.label = 0;
          if (b.slot < 0) b.slot = freeSlot();
        }
      }
      const extra = reducedMotion ? 6 : 24;
      for (let i = 0; i < extra; i++) {
        const fromLeft = Math.random() < 0.5;
        const b = makeBird(pickOne(FLOCK), fromLeft ? -40 : W + 40, rand(0, H * 0.8));
        b.vx = fromLeft ? 260 : -260;
        b.mode = 'party';
        b.extra = true;
        b.speed = rand(190, 270);
        birds.push(b);
      }
      const gold = goldAt ? makeBird(CLUE_BIRD, goldAt.x, goldAt.y) : makeBird(CLUE_BIRD, -40, rand(20, H * 0.25));
      gold.vx = goldAt ? 140 : 260;
      gold.vy = goldAt ? -180 : 0;
      gold.mode = 'party';
      gold.extra = true;
      gold.speed = rand(200, 260);
      birds.push(gold);
      const n = reducedMotion ? 40 : 170;
      burst(0, H, -Math.PI * 0.36, 0.7, n, Math.max(900, H * 1.25));
      burst(W, H, -Math.PI * 0.64, 0.7, n, Math.max(900, H * 1.25));
      burst(W / 2, H * 0.55, -Math.PI / 2, 2.4, reducedMotion ? 20 : 90, 700);
      rain(reducedMotion ? 20 : 90);
    },
    relayout: resize,
    // Every free perch gets a bird at once (for screenshots).
    fillNow() {
      if (!queue.length) queue = shuffle(FLOCK);
      let slot = freeSlot();
      while (slot >= 0 && queue.length) {
        const sp = queue.shift();
        const s = slots[slot];
        const b = makeBird(sp, s.x, s.y);
        b.slot = slot;
        b.mode = 'perch';
        b.face = s.x < W / 2 ? 1 : -1;
        birds.push(b);
        onArrive(sp);
        slot = freeSlot();
      }
      for (const b of birds) {
        if (b.slot >= 0 && b.mode !== 'leave') {
          b.mode = 'perch';
          const s = slots[b.slot];
          b.x = s.x;
          b.y = s.y;
          b.label = 0;
        }
      }
    },
    // A bird hangs still in the air at (x, y) with its name showing (for
    // screenshots).
    labelNow(x, y) {
      const b = makeBird(pickOne(FLOCK), x, y);
      b.mode = 'still';
      b.label = clock + LABEL_TIME;
      birds.push(b);
    },
    get birdCount() {
      return birds.length;
    },
    // For the screenshot tool: what the sky is doing right now.
    get state() {
      return {
        clock: +clock.toFixed(2),
        party,
        birds: birds.length,
        partying: birds.filter((b) => b.mode === 'party').length,
        bubbles: birds.filter((b) => b.bubble && b.bubbleUntil > clock).map((b) => b.bubble),
        confetti: confetti.length,
        ready,
      };
    },
  };
}
