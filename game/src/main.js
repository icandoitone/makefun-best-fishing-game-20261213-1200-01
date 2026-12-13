// Emberlight Harbour — Mira's Last Cast
// An original dusk-harbour fishing game. Canvas art, synthesized WebAudio,
// no assets and no network. Cast, wait for the bite, and reel against the
// tension meter before the lanterns burn down for the night.

const W = 1280, H = 720;
const WATER_Y = 468;              // surface line of the harbour
const PIER_X = 268;               // end of the pier where Mira stands
const ROD_TIP = { x: 356, y: 300 };
const DAY_SECONDS = 150;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// ---------- seeded random (shot mode is deterministic) ----------
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
let seed = (parseInt(params.get('seed') || '0', 10) >>> 0) || (Math.random() * 2 ** 31) >>> 0;
function rnd() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (a, b) => a + rnd() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- fish of the harbour ----------
const SPECIES = [
  { id: 'sprat',   name: 'Lantern Sprat',    rarity: 'common',    kg: [0.1, 0.6],  coins: 6,   body: '#c8d6e8', fin: '#7fa6c9', len: 34,  depth: [0, 1],   pull: 0.30 },
  { id: 'mullet',  name: 'Harbour Mullet',   rarity: 'common',    kg: [0.4, 1.8],  coins: 12,  body: '#9fb4a4', fin: '#5d7d68', len: 52,  depth: [0, 1],   pull: 0.42 },
  { id: 'bream',   name: 'Copper Bream',     rarity: 'common',    kg: [0.5, 2.4],  coins: 18,  body: '#d99a5b', fin: '#a8662f', len: 58,  depth: [0.15, 1], pull: 0.50 },
  { id: 'squid',   name: 'Ink Squid',        rarity: 'uncommon',  kg: [0.3, 1.2],  coins: 26,  body: '#b48ec7', fin: '#7d5a96', len: 50,  depth: [0.3, 1], pull: 0.55, squid: true },
  { id: 'mackerel',name: 'Ember Mackerel',   rarity: 'uncommon',  kg: [0.6, 2.2],  coins: 34,  body: '#5f8f9e', fin: '#e07b39', len: 66,  depth: [0.25, 1], pull: 0.66 },
  { id: 'ray',     name: 'Velvet Ray',       rarity: 'rare',      kg: [2.0, 7.5],  coins: 70,  body: '#6b6f9e', fin: '#454a73', len: 92,  depth: [0.55, 1], pull: 0.80, ray: true },
  { id: 'tuna',    name: 'Dusk Tuna',        rarity: 'rare',      kg: [4.0, 14.0], coins: 110, body: '#3f6d8e', fin: '#274b63', len: 104, depth: [0.6, 1], pull: 0.95 },
  { id: 'eel',     name: 'Glass Eel',        rarity: 'rare',      kg: [0.8, 3.0],  coins: 90,  body: '#a8e6d5', fin: '#5fbfa5', len: 96,  depth: [0.45, 1], pull: 0.72, eel: true },
  { id: 'koi',     name: 'Old Ember Koi',    rarity: 'legendary', kg: [6.0, 11.0], coins: 400, body: '#ff9d45', fin: '#ffd9a0', len: 110, depth: [0.7, 1], pull: 1.10, glow: true },
];
const RARITY_W = { common: 100, uncommon: 42, rare: 13, legendary: 2.2 };
const RARITY_COLOR = { common: '#b9c7d9', uncommon: '#7fd6a4', rare: '#6fc3ff', legendary: '#ffb347' };

const BAITS = [
  { id: 'worm',   name: 'Garden Worm',  key: '1', bite: 1.0,  rare: 1.0, blurb: 'steady, honest bites' },
  { id: 'shrimp', name: 'Glow Shrimp',  key: '2', bite: 0.75, rare: 2.6, blurb: 'slow, but the deep things notice' },
  { id: 'corn',   name: 'Golden Corn',  key: '3', bite: 1.7,  rare: 0.45, blurb: 'fast bites, keeps a streak alive' },
];

// ---------- game state ----------
const G = {
  state: 'title',            // title | aim | charging | flying | waiting | reeling | caught | ended
  t: 0, timeLeft: DAY_SECONDS, paused: false, muted: false,
  score: 0, coins: 0, casts: 0, combo: 0, bestCombo: 0,
  bait: 0, angle: -0.72, power: 0, powerDir: 1,
  bobber: { x: 0, y: 0, vx: 0, vy: 0, dip: 0 },
  wait: null,                // { phase, timer, fish, nibbles }
  reel: null,                // { fish, kg, dist, tension, slack, surge, surgeWarn }
  lastCatch: null, catchTimer: 0,
  log: [], speciesSeen: new Set(), bestCatch: null,
  message: '', messageT: 0, shake: 0,
  ripples: [], splashes: [], sparks: [],
  best: Number(localStorage.getItem('emberlight-best') || 0),
};

const shadows = [];          // ambient fish silhouettes under the surface
for (let i = 0; i < 9; i++) {
  shadows.push({ x: rr(320, 1240), y: rr(WATER_Y + 46, H - 60), v: rr(14, 42) * (rnd() < 0.5 ? -1 : 1), len: rr(34, 92), ph: rr(0, 6.28) });
}
const stars = [];
for (let i = 0; i < 130; i++) stars.push({ x: rr(0, W), y: rr(0, 300), r: rr(0.6, 1.9), ph: rr(0, 6.28) });
const windows = [];
for (let i = 0; i < 46; i++) windows.push({ x: rr(700, 1250), y: rr(392, 452), lit: rnd() < 0.72, ph: rr(0, 6.28) });

function say(text, secs = 2.4) { G.message = text; G.messageT = secs; }
function zoneOf(x) { const d = clamp((x - 420) / 780, 0, 1); return d < 0.34 ? 'the shallows' : d < 0.7 ? 'the moorings' : 'the deep channel'; }

function pickFish(depth01) {
  const bait = BAITS[G.bait];
  let total = 0; const pool = [];
  for (const s of SPECIES) {
    if (depth01 < s.depth[0] - 0.12 || depth01 > s.depth[1]) continue;
    let w = RARITY_W[s.rarity];
    if (s.rarity === 'rare' || s.rarity === 'legendary') w *= bait.rare;
    if (depth01 > 0.65 && (s.rarity === 'rare' || s.rarity === 'legendary')) w *= 1.8;
    pool.push([s, w]); total += w;
  }
  let roll = rnd() * total;
  for (const [s, w] of pool) { roll -= w; if (roll <= 0) return s; }
  return pool[0][0];
}

// ---------- synthesized audio ----------
let AC = null, master = null;
function audio() {
  if (AC || SHOT) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = G.muted ? 0 : 0.5; master.connect(AC.destination);
    // harbour wash: looping filtered noise, breathing slowly
    const len = AC.sampleRate * 3, buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2; }
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
    const g = AC.createGain(); g.gain.value = 0.10;
    const lfo = AC.createOscillator(), lg = AC.createGain();
    lfo.frequency.value = 0.09; lg.gain.value = 0.045;
    lfo.connect(lg); lg.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(master); src.start(); lfo.start();
  } catch (e) { AC = null; }
}
function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!AC) return;
  const t0 = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noiseBurst(dur, freq, vol, delay = 0) {
  if (!AC) return;
  const t0 = AC.currentTime + delay;
  const len = Math.max(1, AC.sampleRate * dur), buf = AC.createBuffer(1, len, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
  const g = AC.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start(t0);
}
const sfx = {
  cast()   { noiseBurst(0.35, 1400, 0.16); },
  splash() { noiseBurst(0.28, 700, 0.30); tone(320, 0.18, 'sine', 0.10, 140); },
  nibble() { tone(880, 0.07, 'sine', 0.10); },
  bite()   { tone(1180, 0.12, 'square', 0.10); tone(1180, 0.16, 'square', 0.10, null, 0.14); noiseBurst(0.2, 900, 0.2); },
  hook()   { tone(520, 0.14, 'triangle', 0.22, 980); },
  reel()   { noiseBurst(0.05, 2600, 0.05); },
  creak()  { tone(rr(90, 130), 0.16, 'sawtooth', 0.05, 70); },
  snap()   { noiseBurst(0.12, 3200, 0.35); tone(900, 0.3, 'sawtooth', 0.10, 180); },
  escape() { tone(600, 0.35, 'sine', 0.14, 240); },
  catch(rare) {
    const base = rare ? [523, 659, 784, 1047, 1319] : [523, 659, 784];
    base.forEach((f, i) => tone(f, 0.34, 'triangle', 0.20, null, i * 0.09));
    noiseBurst(0.3, 800, 0.18);
  },
  bell()   { tone(659, 1.1, 'sine', 0.16); tone(988, 0.9, 'sine', 0.07, null, 0.02); },
};

// ---------- input ----------
const keys = new Set();
let holding = false;               // space bar or mouse button held
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code); audio();
  if (e.code === 'KeyM') toggleMute();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyR' && G.state !== 'title') restart();
  if (e.code === 'Digit1') setBait(0);
  if (e.code === 'Digit2') setBait(1);
  if (e.code === 'Digit3') setBait(2);
  if (e.code === 'Enter' && (G.state === 'title' || G.state === 'ended')) startDay();
  if (e.code === 'Space') press();
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') release(); });
canvas.addEventListener('pointerdown', (e) => { audio(); canvas.setPointerCapture(e.pointerId); press(); });
canvas.addEventListener('pointerup', () => release());
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
  if (G.state === 'aim') G.angle = clamp(Math.atan2(my - ROD_TIP.y, mx - ROD_TIP.x), -1.25, -0.18);
});
function toggleMute() { G.muted = !G.muted; if (master) master.gain.value = G.muted ? 0 : 0.5; say(G.muted ? 'Sound off' : 'Sound on', 1.2); }
function togglePause() { if (G.state !== 'title' && G.state !== 'ended') { G.paused = !G.paused; } }
function setBait(i) {
  if (G.state === 'aim' || G.state === 'title') { G.bait = i; say(`Bait: ${BAITS[i].name} — ${BAITS[i].blurb}`, 2.0); }
}

function press() {
  if (holding || G.paused) return;
  holding = true;
  if (G.state === 'title' || G.state === 'ended') { startDay(); holding = false; return; }
  if (G.state === 'aim') { G.state = 'charging'; G.power = 0; G.powerDir = 1; }
  else if (G.state === 'waiting') strike();
  else if (G.state === 'caught') { G.catchTimer = 0; }
}
function release() {
  if (!holding) return;
  holding = false;
  if (G.state === 'charging') castLine();
}

function startDay() {
  G.state = 'aim'; G.timeLeft = DAY_SECONDS; G.score = 0; G.coins = 0;
  G.casts = 0; G.combo = 0; G.bestCombo = 0; G.log = []; G.speciesSeen = new Set();
  G.bestCatch = null; G.paused = false; G.reel = null; G.wait = null;
  say('The lanterns are lit, Mira. Cast into the dusk.', 3);
}
function restart() { startDay(); }

function castLine() {
  const speed = 330 + G.power * 640;
  G.bobber = { x: ROD_TIP.x, y: ROD_TIP.y, vx: Math.cos(G.angle) * speed, vy: Math.sin(G.angle) * speed, dip: 0 };
  G.state = 'flying'; G.casts++;
  sfx.cast();
}

function landBobber() {
  G.bobber.y = WATER_Y; G.bobber.vx = 0; G.bobber.vy = 0;
  const depth01 = clamp((G.bobber.x - 420) / 780, 0, 1);
  const fish = pickFish(depth01);
  G.wait = {
    phase: 'approach', timer: rr(1.6, 4.2) / BAITS[G.bait].bite,
    fish, nibblesLeft: 1 + Math.floor(rnd() * 3), depth01,
    fishX: G.bobber.x + rr(160, 300) * (rnd() < 0.5 ? -1 : 1), fishY: WATER_Y + rr(40, 110),
  };
  G.state = 'waiting';
  splash(G.bobber.x, WATER_Y, 14); sfx.splash();
  say(`Bobber down in ${zoneOf(G.bobber.x)}. Watch it…`, 2.2);
}

function strike() {
  const w = G.wait;
  if (!w) return;
  if (w.phase === 'bite') {
    const kg = rr(w.fish.kg[0], w.fish.kg[1]);
    G.reel = {
      fish: w.fish, kg, dist: clamp((G.bobber.x - PIER_X) / 900, 0.25, 1),
      tension: 34, slack: 0, surge: 0, surgeWarn: 0, surgeIn: rr(2.2, 4.5),
      fishX: G.bobber.x, fishY: WATER_Y + 56, clickT: 0, creakT: 0,
    };
    G.wait = null; G.state = 'reeling';
    sfx.hook(); splash(G.bobber.x, WATER_Y, 22);
    say('Hooked! Hold to reel — ease off when the line screams.', 2.6);
  } else {
    // struck at a nibble: the fish bolts
    G.combo = 0; G.wait = null; G.state = 'aim';
    splash(G.bobber.x, WATER_Y, 10); sfx.escape();
    say('Too soon — it was only tasting. The shadow bolts.', 2.4);
  }
}

function landCatch() {
  const r = G.reel;
  const mult = 1 + Math.min(G.combo, 8) * 0.25;
  const coins = Math.round(r.fish.coins * (0.7 + (r.kg - r.fish.kg[0]) / Math.max(0.01, r.fish.kg[1] - r.fish.kg[0]) * 0.9));
  const points = Math.round(coins * mult);
  G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo);
  G.coins += coins; G.score += points;
  const entry = { fish: r.fish, kg: r.kg, coins, points, combo: G.combo };
  G.log.unshift(entry); G.speciesSeen.add(r.fish.id);
  if (!G.bestCatch || coins > G.bestCatch.coins) G.bestCatch = entry;
  G.lastCatch = entry; G.reel = null; G.state = 'caught'; G.catchTimer = 3.2;
  splash(PIER_X + 70, WATER_Y, 30);
  sfx.catch(r.fish.rarity === 'rare' || r.fish.rarity === 'legendary');
  if (r.fish.glow) for (let i = 0; i < 40; i++) G.sparks.push({ x: PIER_X + 70, y: WATER_Y - 40, vx: rr(-90, 90), vy: rr(-160, -20), life: rr(0.6, 1.4) });
}

function loseFish(reason) {
  G.reel = null; G.combo = 0; G.state = 'aim';
  if (reason === 'snap') { sfx.snap(); G.shake = 0.35; say('SNAP! The line parts and the harbour keeps its secret.', 2.8); }
  else { sfx.escape(); say('Slack line — it shook the hook and slid into the dark.', 2.8); }
}

function endDay() {
  G.state = 'ended'; G.reel = null; G.wait = null;
  if (G.score > G.best) { G.best = G.score; localStorage.setItem('emberlight-best', String(G.best)); }
  sfx.bell();
}

function splash(x, y, n) {
  G.ripples.push({ x, y, r: 4, life: 1 });
  for (let i = 0; i < n; i++) G.splashes.push({ x: x + rr(-6, 6), y, vx: rr(-70, 70), vy: rr(-190, -60), life: rr(0.3, 0.7) });
}

// ---------- update ----------
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  if (G.shake > 0) G.shake -= dt;
  for (const s of shadows) {
    s.x += s.v * dt; s.ph += dt * 3;
    if (s.x > W + 80) s.x = 300; if (s.x < 260) s.x = W + 60;
  }
  G.ripples = G.ripples.filter((r) => (r.r += 46 * dt, r.life -= dt * 0.8) > 0);
  G.splashes = G.splashes.filter((p) => (p.x += p.vx * dt, p.y += p.vy * dt, p.vy += 620 * dt, p.life -= dt) > 0);
  G.sparks = G.sparks.filter((p) => (p.x += p.vx * dt, p.y += p.vy * dt, p.vy += 130 * dt, p.life -= dt) > 0);
  if (SHOT || G.paused) return;

  if (['aim', 'charging', 'flying', 'waiting', 'reeling', 'caught'].includes(G.state)) {
    G.timeLeft -= dt;
    if (G.timeLeft <= 0) {
      G.timeLeft = 0;
      if (G.state !== 'reeling' && G.state !== 'caught') { endDay(); return; }
      say('Last light! Land this one and the day is done.', 2.5);
    }
  }

  if (G.state === 'aim') {
    if (keys.has('ArrowLeft')) G.angle = clamp(G.angle - 0.9 * dt, -1.25, -0.18);
    if (keys.has('ArrowRight')) G.angle = clamp(G.angle + 0.9 * dt, -1.25, -0.18);
  } else if (G.state === 'charging') {
    G.power += G.powerDir * dt * 0.85;
    if (G.power > 1) { G.power = 1; G.powerDir = -1; }
    if (G.power < 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.state === 'flying') {
    const b = G.bobber;
    b.vy += 780 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= WATER_Y && b.vy > 0) { b.x = clamp(b.x, 400, 1246); landBobber(); }
  } else if (G.state === 'waiting') {
    const w = G.wait, b = G.bobber;
    b.dip = Math.max(0, b.dip - dt * 2.2);
    // the interested fish glides toward the bobber
    w.fishX = lerp(w.fishX, b.x + Math.sin(G.t * 1.7) * 26, dt * 0.9);
    w.fishY = lerp(w.fishY, WATER_Y + 44 + Math.sin(G.t * 2.3) * 8, dt * 0.9);
    w.timer -= dt;
    if (w.timer <= 0) {
      if (w.phase === 'approach') {
        if (w.nibblesLeft > 0) {
          w.nibblesLeft--; w.phase = 'nibble'; w.timer = rr(0.5, 1.1);
          b.dip = 0.55; sfx.nibble(); G.ripples.push({ x: b.x, y: WATER_Y, r: 3, life: 0.8 });
        } else {
          w.phase = 'bite'; w.timer = 0.95;
          b.dip = 1; sfx.bite(); splash(b.x, WATER_Y, 8);
        }
      } else if (w.phase === 'nibble') {
        w.phase = 'approach'; w.timer = rr(0.7, 1.8) / BAITS[G.bait].bite;
      } else if (w.phase === 'bite') {
        G.combo = 0; G.wait = null; G.state = 'aim'; sfx.escape();
        say('It took the bait and left. Strike on the big dip!', 2.6);
      }
    }
  } else if (G.state === 'reeling') {
    const r = G.reel;
    r.surgeIn -= dt;
    if (r.surgeIn <= 0 && r.surge <= 0 && r.surgeWarn <= 0) { r.surgeWarn = 0.8; }
    if (r.surgeWarn > 0) { r.surgeWarn -= dt; if (r.surgeWarn <= 0) { r.surge = rr(0.9, 1.5); splash(r.fishX, WATER_Y, 12); } }
    if (r.surge > 0) { r.surge -= dt; if (r.surge <= 0) r.surgeIn = rr(2.4, 4.6); }
    const pull = r.fish.pull * (0.75 + r.kg / Math.max(1, r.fish.kg[1]) * 0.55) * (r.surge > 0 ? 1.85 : 1);
    if (holding) {
      r.dist -= dt * (0.16 - pull * 0.055);
      r.tension += dt * (26 + pull * 30);
      r.clickT -= dt; if (r.clickT <= 0) { r.clickT = 0.09; sfx.reel(); }
    } else {
      r.tension -= dt * 46;
      r.dist += dt * pull * 0.045;
    }
    r.tension = clamp(r.tension, 0, 115);
    if (r.tension > 78) { r.creakT -= dt; if (r.creakT <= 0) { r.creakT = 0.28; sfx.creak(); } }
    if (r.tension < 9) r.slack += dt; else r.slack = Math.max(0, r.slack - dt * 1.6);
    r.fishX = lerp(PIER_X + 66, 1180, clamp(r.dist, 0, 1));
    r.fishY = WATER_Y + 40 + Math.sin(G.t * 5.2) * 14 + (r.surge > 0 ? Math.sin(G.t * 16) * 8 : 0);
    if (rnd() < dt * 6) G.ripples.push({ x: r.fishX, y: WATER_Y, r: 3, life: 0.7 });
    if (r.tension >= 100) loseFish('snap');
    else if (r.slack > 1.6) loseFish('slack');
    else if (r.dist <= 0.02) landCatch();
  } else if (G.state === 'caught') {
    G.catchTimer -= dt;
    if (G.catchTimer <= 0) {
      if (G.timeLeft <= 0) endDay(); else G.state = 'aim';
    }
  }
}

// ---------- drawing helpers ----------
function rr2(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(str, x, y, size, color, align = 'left', font = 'Georgia, serif', weight = '') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px ${font}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function glow(x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
}

function drawSky() {
  const dayFrac = G.state === 'title' ? 0.25 : 1 - G.timeLeft / DAY_SECONDS;
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  g.addColorStop(0, '#141b3d');
  g.addColorStop(0.45, lerpColor('#3b2d5e', '#1c1f42', dayFrac));
  g.addColorStop(0.78, lerpColor('#b3552f', '#59304a', dayFrac));
  g.addColorStop(1, lerpColor('#f2a541', '#8a4a3a', dayFrac));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, WATER_Y + 2);
  for (const s of stars) {
    ctx.globalAlpha = (0.25 + 0.75 * dayFrac) * (0.55 + 0.45 * Math.sin(G.t * 1.6 + s.ph));
    ctx.fillStyle = '#ffe9c4'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // setting sun, sinking as the day burns down
  const sunX = 1010, sunY = lerp(300, WATER_Y + 26, dayFrac);
  glow(sunX, sunY, 190, 'rgba(255,150,60,0.55)', 0.8);
  ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(sunX, sunY, 26, 0, 6.29); ctx.fill();
  // moon rising opposite
  const moonY = lerp(150, 74, dayFrac);
  glow(150, moonY, 70, 'rgba(220,230,255,0.35)', 0.7);
  ctx.fillStyle = '#eef2ff'; ctx.beginPath(); ctx.arc(150, moonY, 21, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(160,175,210,0.5)';
  ctx.beginPath(); ctx.arc(142, moonY - 5, 4, 0, 6.29); ctx.arc(158, moonY + 7, 3, 0, 6.29); ctx.fill();
  // distant headland + lighthouse
  ctx.fillStyle = '#232048';
  ctx.beginPath(); ctx.moveTo(0, WATER_Y); ctx.lineTo(0, 420); ctx.quadraticCurveTo(180, 372, 380, 428);
  ctx.quadraticCurveTo(560, 462, 760, WATER_Y); ctx.closePath(); ctx.fill();
  const beamA = Math.sin(G.t * 0.35) * 0.5 - 0.12;
  ctx.save(); ctx.translate(120, 318); ctx.rotate(beamA);
  const bg = ctx.createLinearGradient(0, 0, 560, 0);
  bg.addColorStop(0, 'rgba(255,226,160,0.30)'); bg.addColorStop(1, 'rgba(255,226,160,0)');
  ctx.fillStyle = bg; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(560, -46); ctx.lineTo(560, 46); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#2c2757'; ctx.fillRect(108, 318, 24, 108);
  ctx.fillStyle = '#e8e2d4'; ctx.fillRect(108, 344, 24, 16); ctx.fillRect(108, 382, 24, 16);
  ctx.fillStyle = '#191433'; ctx.fillRect(103, 304, 34, 16);
  glow(120, 312, 42, 'rgba(255,214,140,0.9)', 0.9);
  ctx.fillStyle = '#ffe2a0'; ctx.beginPath(); ctx.arc(120, 312, 6, 0, 6.29); ctx.fill();
  // harbour rooftops on the far shore
  ctx.fillStyle = '#1d1a3e';
  const roofs = [[660, 430, 90, 38], [745, 418, 70, 50], [812, 434, 110, 34], [918, 412, 64, 56], [978, 428, 96, 40], [1070, 416, 78, 52], [1144, 432, 120, 36]];
  for (const [x, y, w, h] of roofs) {
    ctx.fillRect(x, y, w, h);
    ctx.beginPath(); ctx.moveTo(x - 5, y); ctx.lineTo(x + w / 2, y - 20); ctx.lineTo(x + w + 5, y); ctx.closePath(); ctx.fill();
  }
  for (const wn of windows) {
    if (!wn.lit) continue;
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(G.t * 2 + wn.ph);
    ctx.fillStyle = '#ffcf87'; ctx.fillRect(wn.x, wn.y, 6, 8);
  }
  ctx.globalAlpha = 1;
  // moored boats, bobbing
  drawBoat(560, WATER_Y - 4 + Math.sin(G.t * 1.1) * 2.5, 1);
  drawBoat(880, WATER_Y - 2 + Math.sin(G.t * 0.9 + 2) * 2, -0.8);
}
function lerpColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}
function drawBoat(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, 1);
  ctx.fillStyle = '#241d47';
  ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.lineTo(36, 16); ctx.lineTo(-36, 16); ctx.closePath(); ctx.fill();
  ctx.fillRect(-3, -58, 5, 58);
  ctx.fillStyle = 'rgba(240,230,210,0.85)';
  ctx.beginPath(); ctx.moveTo(4, -56); ctx.lineTo(4, -6); ctx.lineTo(38, -6); ctx.closePath(); ctx.fill();
  glow(-34, -14, 26, 'rgba(255,190,100,0.8)', 0.8);
  ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(-34, -14, 3.4, 0, 6.29); ctx.fill();
  ctx.restore();
}

function drawWater() {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, '#274b6e'); g.addColorStop(0.25, '#1b3a5c'); g.addColorStop(1, '#0a1e38');
  ctx.fillStyle = g; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun glitter path
  for (let i = 0; i < 46; i++) {
    const y = WATER_Y + 6 + i * 5.4;
    const spread = 26 + i * 3.4;
    const x = 1010 + Math.sin(i * 12.9898 + Math.floor(G.t * 2.4) * 0.7) * spread;
    ctx.globalAlpha = 0.34 * (1 - i / 52);
    ctx.fillStyle = '#ffb35c';
    ctx.fillRect(x - (10 + i * 0.5), y, 20 + i, 2.4);
  }
  ctx.globalAlpha = 1;
  // lantern reflections near the pier
  for (const lx of [96, 196, 292]) {
    for (let i = 0; i < 12; i++) {
      const y = WATER_Y + 8 + i * 9;
      const x = lx + Math.sin(G.t * 2.6 + i * 1.7 + lx) * (4 + i * 0.8);
      ctx.globalAlpha = 0.30 * (1 - i / 13);
      ctx.fillStyle = '#ffc978'; ctx.fillRect(x - 9, y, 18, 2.6);
    }
  }
  ctx.globalAlpha = 1;
  // ambient fish shadows
  for (const s of shadows) drawFishShape(s.x, s.y + Math.sin(s.ph) * 4, s.len, s.v > 0 ? 1 : -1, 'rgba(8,24,44,0.55)', null, s.ph);
  // wave strokes
  ctx.strokeStyle = 'rgba(190,220,255,0.20)'; ctx.lineWidth = 2;
  for (let row = 0; row < 5; row++) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 32) {
      const y = WATER_Y + 12 + row * 44 + Math.sin(x * 0.016 + G.t * (1.1 + row * 0.22) + row * 2) * 3;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,220,170,0.5)'; ctx.fillRect(0, WATER_Y - 1, W, 2);
  for (const r of G.ripples) {
    ctx.globalAlpha = clamp(r.life, 0, 1) * 0.7;
    ctx.strokeStyle = '#cfe6ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y + 2, r.r, r.r * 0.28, 0, 0, 6.29); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const p of G.splashes) {
    ctx.fillStyle = 'rgba(220,240,255,0.9)';
    ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, 6.29); ctx.fill();
  }
  for (const p of G.sparks) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = '#ffcf87'; ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFishShape(x, y, len, dir, body, fin, ph = 0, species = null) {
  ctx.save(); ctx.translate(x, y); ctx.scale(dir, 1);
  const wag = Math.sin(ph * 2.2) * 0.16;
  ctx.fillStyle = body;
  if (species && species.ray) {
    ctx.beginPath();
    ctx.moveTo(len * 0.55, 0);
    ctx.quadraticCurveTo(0, -len * 0.42 + Math.sin(ph * 2) * 5, -len * 0.5, 0);
    ctx.quadraticCurveTo(0, len * 0.38, len * 0.55, 0);
    ctx.fill();
    ctx.strokeStyle = body; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-len * 0.5, 0); ctx.quadraticCurveTo(-len * 0.85, 8, -len * 1.15, 16); ctx.stroke();
  } else if (species && species.squid) {
    ctx.beginPath(); ctx.ellipse(0, 0, len * 0.42, len * 0.24, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = fin || body; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(-len * 0.36, i * 4);
      ctx.quadraticCurveTo(-len * 0.62, i * 8 + Math.sin(ph * 3 + i) * 5, -len * 0.8, i * 11);
      ctx.stroke();
    }
  } else if (species && species.eel) {
    ctx.strokeStyle = body; ctx.lineWidth = len * 0.13; ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const px = len * 0.5 - i * len * 0.1, py = Math.sin(ph * 2.4 + i * 0.75) * len * 0.1;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
  } else {
    // body
    ctx.beginPath();
    ctx.moveTo(len * 0.52, 0);
    ctx.quadraticCurveTo(len * 0.1, -len * 0.30, -len * 0.34, -len * 0.10);
    ctx.quadraticCurveTo(-len * 0.42, 0, -len * 0.34, len * 0.10);
    ctx.quadraticCurveTo(len * 0.1, len * 0.30, len * 0.52, 0);
    ctx.fill();
    // tail
    ctx.fillStyle = fin || body;
    ctx.save(); ctx.translate(-len * 0.36, 0); ctx.rotate(wag);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-len * 0.30, -len * 0.24); ctx.lineTo(-len * 0.24, 0);
    ctx.lineTo(-len * 0.30, len * 0.24); ctx.closePath(); ctx.fill(); ctx.restore();
    // dorsal + pectoral fins
    ctx.beginPath(); ctx.moveTo(-len * 0.05, -len * 0.22); ctx.lineTo(len * 0.10, -len * 0.36); ctx.lineTo(len * 0.22, -len * 0.16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(len * 0.08, len * 0.13); ctx.lineTo(-len * 0.04, len * 0.29); ctx.lineTo(len * 0.20, len * 0.18); ctx.closePath(); ctx.fill();
    // gill + eye
    ctx.strokeStyle = 'rgba(20,30,50,0.35)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(len * 0.26, 0, len * 0.17, -1.1, 1.1); ctx.stroke();
    ctx.fillStyle = '#12203a'; ctx.beginPath(); ctx.arc(len * 0.38, -len * 0.06, Math.max(2, len * 0.045), 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(len * 0.395, -len * 0.08, Math.max(0.8, len * 0.016), 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

function drawPierAndMira() {
  // pier deck + posts
  ctx.fillStyle = '#3a2a3f'; ctx.fillRect(0, WATER_Y - 34, PIER_X + 66, 14);
  ctx.fillStyle = '#4a3550';
  for (let x = 4; x < PIER_X + 60; x += 34) ctx.fillRect(x, WATER_Y - 34, 30, 5);
  ctx.fillStyle = '#2c2033';
  for (const px of [30, 130, 230, 316]) ctx.fillRect(px, WATER_Y - 22, 12, 120);
  // lantern posts
  for (const lx of [96, 196, 292]) {
    ctx.fillStyle = '#241a30'; ctx.fillRect(lx - 3, WATER_Y - 128, 6, 96);
    glow(lx, WATER_Y - 140, 54, 'rgba(255,186,92,0.75)', 0.85);
    ctx.fillStyle = '#1d1528'; rr2(lx - 10, WATER_Y - 156, 20, 30, 4); ctx.fill();
    ctx.fillStyle = '#ffd9a0'; rr2(lx - 6, WATER_Y - 151, 12, 20, 3); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(lx, WATER_Y - 141, 4, 0, 6.29); ctx.fill();
  }
  // crates, bucket, coiled rope
  ctx.fillStyle = '#5a4030'; ctx.fillRect(52, WATER_Y - 66, 44, 32);
  ctx.strokeStyle = '#3c2a1e'; ctx.lineWidth = 3; ctx.strokeRect(52, WATER_Y - 66, 44, 32);
  ctx.beginPath(); ctx.moveTo(52, WATER_Y - 66); ctx.lineTo(96, WATER_Y - 34); ctx.moveTo(96, WATER_Y - 66); ctx.lineTo(52, WATER_Y - 34); ctx.stroke();
  ctx.fillStyle = '#7a4a34'; ctx.beginPath();
  ctx.moveTo(206, WATER_Y - 34); ctx.lineTo(212, WATER_Y - 62); ctx.lineTo(240, WATER_Y - 62); ctx.lineTo(246, WATER_Y - 34); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(160, WATER_Y - 38, 24, 7, 0, 0, 6.29); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(160, WATER_Y - 42, 17, 5, 0, 0, 6.29); ctx.stroke();

  // Mira, the lantern-keeper: coat, scarf, hat, rod
  const mx = PIER_X - 6, feet = WATER_Y - 34;
  const lean = G.state === 'reeling' ? -0.10 - G.reel.tension / 900 : G.state === 'charging' ? 0.10 : 0.02;
  ctx.save(); ctx.translate(mx, feet); ctx.rotate(lean);
  ctx.fillStyle = '#26304f';                                    // boots + legs
  ctx.fillRect(-13, -34, 10, 34); ctx.fillRect(4, -34, 10, 34);
  ctx.fillStyle = '#171d33'; ctx.fillRect(-16, -6, 16, 6); ctx.fillRect(3, -6, 16, 6);
  const coat = ctx.createLinearGradient(0, -118, 0, -30);
  coat.addColorStop(0, '#b5533c'); coat.addColorStop(1, '#8a3b2a');
  ctx.fillStyle = coat;                                          // coat
  ctx.beginPath(); ctx.moveTo(-19, -30); ctx.quadraticCurveTo(-23, -92, -13, -114);
  ctx.lineTo(15, -114); ctx.quadraticCurveTo(23, -88, 19, -30); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2c14e'; ctx.fillRect(-19, -52, 38, 6);      // belt
  ctx.strokeStyle = '#8a3b2a'; ctx.lineWidth = 11; ctx.lineCap = 'round';  // arms to rod
  ctx.beginPath(); ctx.moveTo(10, -104); ctx.lineTo(38, -84); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -96); ctx.lineTo(30, -70); ctx.stroke();
  ctx.fillStyle = '#e8b08a';                                     // hands
  ctx.beginPath(); ctx.arc(39, -84, 5.5, 0, 6.29); ctx.arc(31, -69, 5.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e8b08a'; ctx.beginPath(); ctx.arc(2, -128, 14, 0, 6.29); ctx.fill();  // head
  ctx.fillStyle = '#3a2a20';                                     // hair bun
  ctx.beginPath(); ctx.arc(-11, -136, 7, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#f2c14e';                                     // scarf, fluttering
  ctx.beginPath(); ctx.moveTo(-12, -116); ctx.lineTo(16, -116); ctx.lineTo(12, -104);
  ctx.quadraticCurveTo(-16 + Math.sin(G.t * 3.2) * 4, -98, -24, -108); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e4a5e';                                     // hat
  ctx.beginPath(); ctx.ellipse(2, -140, 24, 6, -0.06, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(2, -141, 13, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#12203a'; ctx.beginPath(); ctx.arc(9, -128, 2, 0, 6.29); ctx.fill();   // eye
  ctx.strokeStyle = 'rgba(90,40,30,0.8)'; ctx.lineWidth = 1.8;   // smile
  ctx.beginPath(); ctx.arc(9, -121, 4.5, 0.2, 2.2); ctx.stroke();
  ctx.restore();

  // rod: bends with tension / charge
  const bend = G.state === 'reeling' ? G.reel.tension / 100 * 46
    : G.state === 'charging' ? G.power * 30 : 6 + Math.sin(G.t * 1.4) * 2;
  const base = { x: mx + 30, y: feet - 78 };
  const tip = { x: ROD_TIP.x, y: ROD_TIP.y + bend };
  ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(base.x - 16, base.y + 14);
  ctx.quadraticCurveTo((base.x + tip.x) / 2, (base.y + tip.y) / 2 - 18, tip.x, tip.y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,240,210,0.25)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(base.x - 16, base.y + 12);
  ctx.quadraticCurveTo((base.x + tip.x) / 2, (base.y + tip.y) / 2 - 20, tip.x, tip.y - 2); ctx.stroke();
  return tip;
}

function drawLineAndBobber(tip) {
  const b = G.bobber;
  if (G.state === 'aim' || G.state === 'charging') {
    // aim guide: dotted arc preview
    if (G.state === 'aim' || G.state === 'charging') {
      const speed = 330 + (G.state === 'charging' ? G.power : 0.45) * 640;
      let x = ROD_TIP.x, y = ROD_TIP.y, vx = Math.cos(G.angle) * speed, vy = Math.sin(G.angle) * speed;
      ctx.fillStyle = 'rgba(255,235,200,0.75)';
      for (let i = 0; i < 42; i++) {
        vy += 780 * 0.045; x += vx * 0.045; y += vy * 0.045;
        if (y > WATER_Y) break;
        if (i % 2 === 0) { ctx.globalAlpha = 0.8 - i / 60; ctx.beginPath(); ctx.arc(x, y, 3, 0, 6.29); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
      if (y >= WATER_Y) {
        ctx.strokeStyle = 'rgba(255,220,160,0.8)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(clamp(x, 400, 1246), WATER_Y + 2, 16, 5, 0, 0, 6.29); ctx.stroke();
        text(zoneOf(clamp(x, 400, 1246)), clamp(x, 430, 1180), WATER_Y - 22, 16, '#ffe2b0', 'center', 'Georgia, serif', 'italic');
      }
    }
    // dangling bobber
    const dx = tip.x + Math.sin(G.t * 1.8) * 5, dy = tip.y + 44;
    ctx.strokeStyle = 'rgba(240,245,255,0.65)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(dx, dy); ctx.stroke();
    drawBobber(dx, dy, 0);
    if (G.state === 'charging') {
      const px = 150, py = 596, pw = 300;
      ctx.fillStyle = 'rgba(10,14,34,0.72)'; rr2(px - 14, py - 34, pw + 28, 66, 12); ctx.fill();
      text('CAST POWER', px, py - 16, 15, '#ffd9a0', 'left', 'Georgia, serif', 'bold');
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr2(px, py, pw, 16, 8); ctx.fill();
      const pg = ctx.createLinearGradient(px, 0, px + pw, 0);
      pg.addColorStop(0, '#7fd6a4'); pg.addColorStop(0.65, '#f2c14e'); pg.addColorStop(1, '#e05545');
      ctx.fillStyle = pg; rr2(px, py, pw * G.power, 16, 8); ctx.fill();
    }
    return;
  }
  if (G.state === 'flying' || G.state === 'waiting') {
    ctx.strokeStyle = 'rgba(240,245,255,0.7)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.min(tip.y, b.y) - 30, b.x, b.y - 8); ctx.stroke();
    const bobY = G.state === 'waiting' ? WATER_Y + Math.sin(G.t * 2.4) * 2.5 + b.dip * 13 : b.y;
    if (G.state === 'waiting' && G.wait) {
      const w = G.wait;
      drawFishShape(w.fishX, w.fishY, w.fish.len, w.fishX < b.x ? 1 : -1, 'rgba(10,30,54,0.75)', null, G.t * 2, w.fish);
      if (w.phase === 'bite') {
        const s = 1 + Math.sin(G.t * 14) * 0.12;
        ctx.save(); ctx.translate(b.x, WATER_Y - 52); ctx.scale(s, s);
        ctx.fillStyle = '#e05545'; ctx.beginPath(); ctx.arc(0, 0, 19, 0, 6.29); ctx.fill();
        ctx.strokeStyle = '#ffe2b0'; ctx.lineWidth = 3; ctx.stroke();
        text('!', 0, 1, 30, '#fff6e0', 'center', 'Georgia, serif', 'bold');
        ctx.restore();
        text('STRIKE!', b.x, WATER_Y - 92, 24, '#ffb35c', 'center', 'Georgia, serif', 'bold');
      } else if (w.phase === 'nibble') {
        text('…', b.x, WATER_Y - 40, 26, 'rgba(255,235,200,0.9)', 'center', 'Georgia, serif', 'bold');
      }
    }
    drawBobber(b.x, bobY, b.dip);
    return;
  }
  if (G.state === 'reeling' && G.reel) {
    const r = G.reel;
    const fx = r.fishX, fy = r.fishY;
    ctx.strokeStyle = r.tension > 80 ? 'rgba(255,120,100,0.95)' : 'rgba(240,245,255,0.85)';
    ctx.lineWidth = r.tension > 80 ? 2.2 : 1.5;
    const sag = clamp(60 - r.tension * 0.62, 2, 60);
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
    ctx.quadraticCurveTo((tip.x + fx) / 2, (tip.y + fy) / 2 + sag, fx + r.fish.len * 0.4, fy - 4); ctx.stroke();
    if (r.fish.glow) glow(fx, fy, 90, 'rgba(255,157,69,0.55)', 0.85);
    drawFishShape(fx, fy, r.fish.len, -1, r.fish.body, r.fish.fin, G.t * 3.4, r.fish);
    drawBobber(lerp(tip.x, fx, 0.72), lerp(tip.y, fy, 0.72) + sag * 0.4, 0.4);
    if (r.surgeWarn > 0) text('It gathers itself…', fx, fy - 74, 21, '#ffd9a0', 'center', 'Georgia, serif', 'italic bold');
    if (r.surge > 0) text('IT SURGES — EASE OFF!', fx, fy - 74, 23, '#ff8a70', 'center', 'Georgia, serif', 'bold');
  }
}
function drawBobber(x, y, dip) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(G.t * 2.4) * 0.12);
  ctx.fillStyle = '#e05545'; ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#2e4a5e'; ctx.fillRect(-1.6, -20, 3.2, 13);
  ctx.fillStyle = dip > 0.7 ? '#ff5a45' : '#f2c14e';
  ctx.beginPath(); ctx.arc(0, -21, 4, 0, 6.29); ctx.fill();
  ctx.restore();
}

// ---------- HUD ----------
function panel(x, y, w, h, alpha = 0.66) {
  ctx.fillStyle = `rgba(9,13,32,${alpha})`; rr2(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,120,0.35)'; ctx.lineWidth = 1.5; rr2(x, y, w, h, 14); ctx.stroke();
}
function drawHUD() {
  if (G.state === 'title') return;
  panel(18, 16, 430, 64);
  text(`Score ${G.score}`, 38, 40, 27, '#ffe9c4', 'left', 'Georgia, serif', 'bold');
  text(`🪙 ${G.coins} coins   🎣 ${G.log.length} caught`, 38, 66, 17, '#cfe0f2');
  if (G.combo >= 2) text(`Streak ×${(1 + Math.min(G.combo, 8) * 0.25).toFixed(2)}  (${G.combo} in a row!)`, 250, 40, 18, '#ffb35c', 'left', 'Georgia, serif', 'bold');
  // lantern timer
  panel(468, 16, 344, 64);
  const frac = clamp(G.timeLeft / DAY_SECONDS, 0, 1);
  text(G.timeLeft > 0 ? `🌅 Last light in ${Math.ceil(G.timeLeft)}s` : '🌙 Last light!', 640, 38, 19, '#ffe9c4', 'center', 'Georgia, serif', 'bold');
  ctx.fillStyle = 'rgba(255,255,255,0.14)'; rr2(490, 56, 300, 12, 6); ctx.fill();
  const tg = ctx.createLinearGradient(490, 0, 790, 0);
  tg.addColorStop(0, '#8a4a3a'); tg.addColorStop(1, '#f2a541');
  ctx.fillStyle = tg; if (frac > 0) { rr2(490, 56, 300 * frac, 12, 6); ctx.fill(); }
  text(`Best ${Math.max(G.best, G.score)}`, 640, 38 - 0, 1, 'rgba(0,0,0,0)', 'center'); // spacer no-op
  // bait selector
  panel(18, H - 92, 470, 76);
  text('BAIT  (keys 1 · 2 · 3)', 38, H - 72, 14, '#ffd9a0', 'left', 'Georgia, serif', 'bold');
  BAITS.forEach((b, i) => {
    const x = 38 + i * 152;
    if (i === G.bait) { ctx.fillStyle = 'rgba(242,193,78,0.22)'; rr2(x - 8, H - 58, 144, 36, 9); ctx.fill();
      ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 1.6; rr2(x - 8, H - 58, 144, 36, 9); ctx.stroke(); }
    text(`${b.key} ${b.name}`, x, H - 40, 16.5, i === G.bait ? '#ffe9c4' : '#9fb4cc', 'left', 'Georgia, serif', i === G.bait ? 'bold' : '');
  });
  text(G.muted ? 'M sound: off' : 'M sound · P pause · R restart', W - 24, H - 24, 15, 'rgba(207,224,242,0.75)', 'right');
  drawLogPanel();
  if (G.state === 'reeling' && G.reel) drawTension();
  if (G.messageT > 0 && G.state !== 'caught') {
    ctx.globalAlpha = clamp(G.messageT, 0, 1);
    panel(340, 96, 600, 46, 0.6);
    text(G.message, 640, 119, 20, '#fff3d6', 'center', 'Georgia, serif', 'italic');
    ctx.globalAlpha = 1;
  }
  if (G.paused) {
    ctx.fillStyle = 'rgba(6,8,22,0.55)'; ctx.fillRect(0, 0, W, H);
    text('Paused — the harbour holds its breath', 640, 340, 34, '#ffe9c4', 'center', 'Georgia, serif', 'bold');
    text('Press P to fish on', 640, 384, 20, '#cfe0f2', 'center');
  }
}
function drawLogPanel() {
  const x = W - 252, y = 16, w = 234, h = 330;
  panel(x, y, w, h, 0.62);
  text('📖 Catch log', x + 18, y + 28, 20, '#ffe9c4', 'left', 'Georgia, serif', 'bold');
  text(`${G.speciesSeen.size} / ${SPECIES.length} species`, x + w - 18, y + 28, 15, '#9fd6b4', 'right');
  ctx.strokeStyle = 'rgba(255,201,120,0.3)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x + 16, y + 46); ctx.lineTo(x + w - 16, y + 46); ctx.stroke();
  if (G.log.length === 0) {
    text('Nothing yet —', x + 18, y + 78, 16, '#8fa5bd', 'left', 'Georgia, serif', 'italic');
    text('the deep is patient.', x + 18, y + 102, 16, '#8fa5bd', 'left', 'Georgia, serif', 'italic');
  }
  G.log.slice(0, 7).forEach((e, i) => {
    const ly = y + 74 + i * 36;
    drawFishShape(x + 34, ly, 40, 1, e.fish.body, e.fish.fin, i * 1.3, e.fish);
    text(e.fish.name, x + 66, ly - 8, 15.5, RARITY_COLOR[e.fish.rarity], 'left', 'Georgia, serif', 'bold');
    text(`${e.kg.toFixed(1)} kg · ${e.coins}🪙`, x + 66, ly + 11, 14, '#cfe0f2');
  });
  text(`Day's worth so far: ${G.coins}🪙`, x + 18, y + h - 20, 16, '#ffd9a0', 'left', 'Georgia, serif', 'bold');
}
function drawTension() {
  const r = G.reel, x = 390, y = 216, w = 500;
  panel(x - 18, y - 44, w + 36, 108, 0.72);
  text(`🎣 ${r.fish.name} · ${r.kg.toFixed(1)} kg`, x, y - 22, 20, RARITY_COLOR[r.fish.rarity], 'left', 'Georgia, serif', 'bold');
  text(holding ? 'REELING…' : 'EASING OFF', x + w, y - 22, 16, holding ? '#7fd6a4' : '#ffd9a0', 'right', 'Georgia, serif', 'bold');
  // tension bar with zones
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr2(x, y, w, 22, 11); ctx.fill();
  const zones = [[0, 0.55, '#4f9e6e'], [0.55, 0.8, '#d9a441'], [0.8, 1, '#c94f3d']];
  for (const [a, b, c] of zones) { ctx.fillStyle = c; ctx.globalAlpha = 0.35; ctx.fillRect(x + w * a, y, w * (b - a), 22); }
  ctx.globalAlpha = 1;
  const tf = clamp(r.tension / 100, 0, 1);
  ctx.fillStyle = r.tension > 80 ? '#ff6a55' : r.tension > 55 ? '#f2c14e' : '#7fd6a4';
  if (tf > 0) { rr2(x, y, w * tf, 22, 11); ctx.fill(); }
  text('LINE TENSION — red snaps!', x, y + 38, 14, '#cfe0f2', 'left', 'Georgia, serif', 'bold');
  if (r.slack > 0.25) text(`⚠ slack ${(1.6 - r.slack).toFixed(1)}s — reel!`, x + w, y + 38, 15, '#ff8a70', 'right', 'Georgia, serif', 'bold');
  // distance bar
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr2(x, y + 48, w, 10, 5); ctx.fill();
  ctx.fillStyle = '#6fc3ff'; rr2(x, y + 48, w * (1 - clamp(r.dist, 0, 1)), 10, 5); ctx.fill();
  text('to the pier →', x + w, y + 53, 12.5, '#9fc6e8', 'right');
}

function drawTitle() {
  ctx.fillStyle = 'rgba(8,10,28,0.34)'; ctx.fillRect(0, 0, W, H);
  glow(640, 196, 330, 'rgba(255,170,80,0.35)', 0.8);
  text('🏮 EMBERLIGHT HARBOUR 🏮', 640, 128, 58, '#ffe9c4', 'center', 'Georgia, serif', 'bold');
  text("Mira's Last Cast", 640, 182, 34, '#ffb35c', 'center', 'Georgia, serif', 'italic bold');
  text('One dusk, one pier, one legendary koi. Fish until the last light fades.', 640, 228, 21, '#e8eefc', 'center', 'Georgia, serif', 'italic');
  panel(330, 262, 620, 252, 0.78);
  const lines = [
    ['🎯  Aim', 'mouse or ← →  ·  deeper water, rarer fish'],
    ['🖱  Cast', 'hold SPACE / mouse to charge, release to throw'],
    ['👀  Bite', 'small dips are tastes — strike on the big dip + “!”'],
    ['🎣  Reel', 'hold to reel, release to ease: red tension snaps,'],
    ['', 'slack line lets it shake free. Beware the surge!'],
    ['🪱  Bait', '1 worm · 2 glow shrimp (rare) · 3 golden corn (fast)'],
    ['🏆  Score', 'streaks multiply points. 150 seconds of dusk.'],
  ];
  lines.forEach(([a, b], i) => {
    text(a, 372, 298 + i * 30, 19, '#ffd9a0', 'left', 'Georgia, serif', 'bold');
    text(b, 486, 298 + i * 30, 19, '#e8eefc');
  });
  const pulse = 1 + Math.sin(G.t * 3.4) * 0.03;
  ctx.save(); ctx.translate(640, 566); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#b5533c'; rr2(-190, -30, 380, 60, 30); ctx.fill();
  ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 2.5; rr2(-190, -30, 380, 60, 30); ctx.stroke();
  text('Click or press Enter to fish', 0, 1, 24, '#fff6e0', 'center', 'Georgia, serif', 'bold');
  ctx.restore();
  if (G.best > 0) text(`Best day so far: ${G.best} points`, 640, 624, 18, '#9fd6b4', 'center', 'Georgia, serif', 'italic');
}

function drawCatchCard() {
  const e = G.lastCatch; if (!e) return;
  const pop = clamp(1 - Math.abs(G.catchTimer - 2.9) * 2.2, 0.86, 1);
  ctx.save(); ctx.translate(640, 300); ctx.scale(pop, pop);
  panel(-300, -150, 600, 300, 0.88);
  if (e.fish.glow) glow(0, -34, 190, 'rgba(255,157,69,0.6)', 0.9);
  text(e.fish.rarity === 'legendary' ? '✨ LEGENDARY CATCH! ✨' : 'Caught!', 0, -116, 30, e.fish.rarity === 'legendary' ? '#ffb347' : '#ffe9c4', 'center', 'Georgia, serif', 'bold');
  drawFishShape(0, -34, e.fish.len * 1.7, 1, e.fish.body, e.fish.fin, G.t * 3, e.fish);
  text(e.fish.name, 0, 34, 34, RARITY_COLOR[e.fish.rarity], 'center', 'Georgia, serif', 'bold');
  text(`${e.kg.toFixed(2)} kg · ${e.fish.rarity} · sells for ${e.coins} 🪙`, 0, 70, 20, '#e8eefc', 'center');
  text(`+${e.points} points${e.combo >= 2 ? `  (streak ×${(1 + Math.min(e.combo - 1, 8) * 0.25).toFixed(2)})` : ''}`, 0, 104, 22, '#7fd6a4', 'center', 'Georgia, serif', 'bold');
  ctx.restore();
}

function drawEnd() {
  ctx.fillStyle = 'rgba(6,8,24,0.52)'; ctx.fillRect(0, 0, W, H);
  panel(300, 66, 680, 560, 0.9);
  text('🌙 The lanterns burn low', 640, 112, 38, '#ffe9c4', 'center', 'Georgia, serif', 'bold');
  text("What the day was worth", 640, 150, 21, '#ffb35c', 'center', 'Georgia, serif', 'italic');
  const counts = {};
  for (const e of G.log) { counts[e.fish.id] = counts[e.fish.id] || { fish: e.fish, n: 0, kg: 0, coins: 0 };
    counts[e.fish.id].n++; counts[e.fish.id].kg += e.kg; counts[e.fish.id].coins += e.coins; }
  const rows = Object.values(counts).sort((a, b) => b.coins - a.coins);
  if (rows.length === 0) text('An empty bucket, but a beautiful dusk. The koi keeps its crown.', 640, 230, 20, '#cfe0f2', 'center', 'Georgia, serif', 'italic');
  rows.slice(0, 7).forEach((r, i) => {
    const y = 196 + i * 40;
    drawFishShape(392, y, 46, 1, r.fish.body, r.fish.fin, i, r.fish);
    text(`${r.fish.name} × ${r.n}`, 436, y, 19, RARITY_COLOR[r.fish.rarity], 'left', 'Georgia, serif', 'bold');
    text(`${r.kg.toFixed(1)} kg`, 730, y, 18, '#cfe0f2', 'right');
    text(`${r.coins} 🪙`, 900, y, 19, '#ffd9a0', 'right', 'Georgia, serif', 'bold');
  });
  const ty = 196 + Math.min(rows.length, 7) * 40 + 14;
  ctx.strokeStyle = 'rgba(255,201,120,0.4)'; ctx.beginPath(); ctx.moveTo(360, ty); ctx.lineTo(920, ty); ctx.stroke();
  text(`Total: ${G.log.length} fish · ${G.coins} 🪙 · ${G.score} points`, 640, ty + 30, 24, '#ffe9c4', 'center', 'Georgia, serif', 'bold');
  const notes = [];
  if (G.bestCatch) notes.push(`Best catch: ${G.bestCatch.fish.name}, ${G.bestCatch.kg.toFixed(1)} kg`);
  notes.push(`Species found: ${G.speciesSeen.size} / ${SPECIES.length}`);
  if (G.bestCombo >= 2) notes.push(`Longest streak: ${G.bestCombo}`);
  notes.push(G.score >= G.best && G.score > 0 ? '★ A new best day!' : `Best day: ${G.best} points`);
  text(notes.join('   ·   '), 640, ty + 66, 17.5, '#9fd6b4', 'center');
  const pulse = 1 + Math.sin(G.t * 3.4) * 0.03;
  ctx.save(); ctx.translate(640, 572); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#b5533c'; rr2(-200, -28, 400, 56, 28); ctx.fill();
  ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 2.5; rr2(-200, -28, 400, 56, 28); ctx.stroke();
  text('Fish another dusk (Enter)', 0, 1, 23, '#fff6e0', 'center', 'Georgia, serif', 'bold');
  ctx.restore();
}

function draw() {
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-1, 1) * G.shake * 14, rr(-1, 1) * G.shake * 10);
  drawSky();
  drawWater();
  const tip = drawPierAndMira();
  drawLineAndBobber(tip);
  ctx.restore();
  drawHUD();
  if (G.state === 'title') drawTitle();
  if (G.state === 'caught') drawCatchCard();
  if (G.state === 'ended') drawEnd();
}

// ---------- deterministic shot staging (screenshots) ----------
function stageShot(name) {
  const give = (id, kg, coins, points) => {
    const fish = SPECIES.find((s) => s.id === id);
    const e = { fish, kg, coins, points, combo: 1 };
    G.log.unshift(e); G.speciesSeen.add(id);
    if (!G.bestCatch || coins > G.bestCatch.coins) G.bestCatch = e;
    return e;
  };
  if (name === 'start') { G.state = 'title'; G.best = 0; return; }
  G.timeLeft = 96; G.casts = 6; G.combo = 3; G.bestCombo = 3;
  give('sprat', 0.4, 7, 7); give('bream', 1.9, 24, 30); give('mackerel', 1.6, 42, 63);
  G.coins = 73; G.score = 100;
  if (name === 'play') {
    G.state = 'waiting'; G.bait = 1;
    G.bobber = { x: 906, y: WATER_Y, vx: 0, vy: 0, dip: 1 };
    G.wait = { phase: 'bite', timer: 0.9, fish: SPECIES.find((s) => s.id === 'tuna'), nibblesLeft: 0, depth01: 0.62, fishX: 880, fishY: WATER_Y + 52 };
    say('Bobber down in the moorings. Watch it…', 99);
  } else if (name === 'reel') {
    G.state = 'reeling'; G.bait = 1;
    const fish = SPECIES.find((s) => s.id === 'koi');
    G.reel = { fish, kg: 8.4, dist: 0.46, tension: 71, slack: 0, surge: 0, surgeWarn: 0, surgeIn: 99, fishX: 780, fishY: WATER_Y + 54, clickT: 0, creakT: 0 };
    holding = true;
    say('Hooked! Hold to reel — ease off when the line screams.', 99);
  } else if (name === 'end') {
    give('ray', 5.2, 88, 110); give('koi', 8.4, 452, 678);
    G.coins = 613; G.score = 888; G.best = 640; G.combo = 5; G.bestCombo = 5; G.timeLeft = 0;
    G.state = 'ended';
  }
}
if (SHOT) stageShot(SHOT);

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
window.__emberlight = G; // handy for tinkering in devtools
