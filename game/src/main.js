// Lagoon Lantern GP — race loop, input, physics and staged screenshot scenes.
// Drive: arrows/WASD. Drift: hold Shift while steering, release for boost.
// Item: E or click. Pause P, mute M, restart R.
import { buildTrack, findSegment, wrapDistance, SEG_LEN, TOTAL_LAPS } from './track.js';
import { makeRacers, placeOnGrid, driveRival, rankRacers, positionOf } from './karts.js';
import { rollItem, useItem, updateHazards, hitRacer } from './items.js';
import { renderRace, drawTitle, drawCountdown, drawFinish } from './render.js';
import { initAudio, setEngine, sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const MAX_SPEED = SEG_LEN * 62;

const state = {
  track: buildTrack(),
  racers: makeRacers(),
  player: null,
  phase: 'title', // title | countdown | race | finish
  countdown: 3.6,
  raceTime: 0,
  time: 0,
  maxSpeed: MAX_SPEED,
  steerVisual: 0,
  drifting: false,
  driftCharge: 0,
  driftDir: 0,
  slicks: [],
  rockets: [],
  particles: [],
  positions: new Map(),
  ticker: '',
  tickerAge: 99,
  skyOffset: 0,
  shake: 0,
  paused: false,
  lapStart: 0,
  bestLap: 0,
  lastLap: 1,
  startButton: null,
  shotMode: null,
};
state.player = state.racers[0];

const keys = new Set();
let mouseSteer = null;

function resetRace() {
  state.racers = makeRacers();
  state.player = state.racers[0];
  placeOnGrid(state.racers);
  for (const seg of state.track.segments) for (const box of seg.itemBoxes) box.taken = 0;
  state.slicks = [];
  state.rockets = [];
  state.particles = [];
  state.raceTime = 0;
  state.drifting = false;
  state.driftCharge = 0;
  state.ticker = '';
  state.tickerAge = 99;
  state.bestLap = 0;
  state.lapStart = 0;
  state.lastLap = 1;
  updatePositions();
}

function updatePositions() {
  rankRacers(state.racers).forEach((r, i) => state.positions.set(r, i + 1));
}

function announce(ev) {
  if (!ev) return;
  state.ticker = ev.text;
  state.tickerAge = 0;
  if (ev.kind === 'spin') sfx.hit();
  if (ev.kind === 'boost' || ev.kind === 'rocket') sfx.boost();
  statusEl.textContent = ev.text;
}

function spawnParticles(x, y, color, count, spread = 0.05, up = 0.12) {
  for (let i = 0; i < count; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * spread,
      y,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -(Math.random() * up),
      life: 0.6 + Math.random() * 0.7,
      size: 2 + Math.random() * 4,
      color,
    });
  }
}

function startCountdown() {
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.lastCount = 4;
}

function playerUseItem() {
  if (state.phase !== 'race') return;
  const before = state.player.item;
  announce(useItem(state, state.player));
  if (before) sfx.use();
}

function updatePlayer(dt) {
  const p = state.player;
  const seg = findSegment(state.track, p.progress);
  const speedPct = p.speed / MAX_SPEED;
  const steerInput = (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0)
    + (mouseSteer !== null ? mouseSteer : 0);
  const steer = Math.max(-1, Math.min(1, steerInput));
  state.steerVisual += (steer - state.steerVisual) * Math.min(1, dt * 10);

  if (p.spin > 0) {
    p.spin -= dt;
    p.speed = Math.max(0, p.speed - MAX_SPEED * 1.7 * dt);
    state.drifting = false;
    state.driftCharge = 0;
  } else {
    const wantDrift = keys.has('drift') && steer !== 0 && speedPct > 0.42;
    if (wantDrift && !state.drifting) {
      state.drifting = true;
      state.driftDir = steer;
      state.driftCharge = 0;
    }
    if (state.drifting) {
      if (!keys.has('drift') || speedPct < 0.3) {
        if (state.driftCharge > 0.55) {
          p.boost = Math.max(p.boost, state.driftCharge > 1.25 ? 1.5 : 0.85);
          announce({ kind: 'boost', text: state.driftCharge > 1.25 ? 'ORANGE DRIFT BOOST!' : 'DRIFT BOOST!' });
          spawnParticles(0.5, 0.96, '#ffb703', 26);
        }
        state.drifting = false;
        state.driftCharge = 0;
      } else {
        state.driftCharge += dt * (steer === state.driftDir ? 1 : 0.45);
        if (Math.random() < 0.75) {
          spawnParticles(0.5 + state.driftDir * 0.07, 0.97,
            state.driftCharge > 1 ? '#ff9f1c' : '#4cc9f0', 2, 0.03, 0.05);
        }
      }
    }
    const lateral = dt * (1.55 + speedPct * 0.9) * (state.drifting ? 1.5 : 1);
    p.lane += steer * lateral * Math.max(0.25, speedPct);
    // Centrifugal push on bends; drifting holds the line.
    p.lane -= seg.curve * speedPct * dt * (state.drifting ? 0.028 : 0.075);
    p.lane = Math.max(-1.65, Math.min(1.65, p.lane));

    const onShortcut = seg.shortcut && p.lane < -0.95;
    const offRoad = Math.abs(p.lane) > 1 && !onShortcut;
    let top = MAX_SPEED * (p.boost > 0 ? 1.38 : 1);
    if (offRoad) top = MAX_SPEED * 0.42;
    if (state.drifting) top *= 0.94;
    if (keys.has('up') || state.shotMode) {
      p.speed += MAX_SPEED * (p.boost > 0 ? 0.85 : 0.52) * dt;
    } else if (keys.has('down')) {
      p.speed -= MAX_SPEED * 1.15 * dt;
    } else {
      p.speed -= MAX_SPEED * 0.16 * dt;
    }
    if (p.speed > top) p.speed = Math.max(top, p.speed - MAX_SPEED * 0.9 * dt);
    p.speed = Math.max(0, Math.min(MAX_SPEED * 1.42, p.speed));
    if (offRoad && speedPct > 0.3) {
      state.shake = Math.min(1, state.shake + dt * 5);
      if (Math.random() < 0.5) spawnParticles(0.5, 0.98, '#c9a86a', 2, 0.14, 0.08);
    }
    if (onShortcut && speedPct > 0.5 && Math.random() < 0.3) {
      spawnParticles(0.42, 0.97, '#7fe7ff', 2, 0.05, 0.09);
    }
  }
  if (p.boost > 0) {
    p.boost -= dt;
    if (Math.random() < 0.8) spawnParticles(0.5, 0.99, '#ff7b00', 2, 0.09, 0.02);
  }
  if (p.shield > 0) p.shield -= dt;
  p.progress += p.speed * dt;
  state.skyOffset += seg.curve * speedPct * dt * 0.35;

  // Boost pads and item boxes on the player's segment.
  if (seg.boostPad && Math.abs(p.lane - seg.boostPad) < 0.34 && p.speed > MAX_SPEED * 0.25) {
    if (p.boost <= 0) { announce({ kind: 'boost', text: 'BOOST PAD!' }); sfx.boost(); }
    p.boost = Math.max(p.boost, 1.1);
  }
  for (const box of seg.itemBoxes) {
    if (box.taken > 0) continue;
    if (Math.abs(p.lane - box.lane) < 0.36 && !p.item) {
      box.taken = 6;
      p.item = rollItem(positionOf(state.racers, p), state.racers.length);
      sfx.pickup();
      announce({ kind: 'pickup', text: `Got ${p.item.toUpperCase()} — press E!` });
      spawnParticles(0.5, 0.82, '#7fe7ff', 18, 0.12, 0.16);
    }
  }
}

function updateRivals(dt) {
  const p = state.player;
  for (const r of state.racers) {
    if (r.isPlayer || r.finished) continue;
    const seg = findSegment(state.track, r.progress);
    driveRival(r, seg, p.progress, dt, MAX_SPEED);
    r.progress += r.speed * dt;
    // Rivals grab boxes and use what they get.
    for (const box of seg.itemBoxes) {
      if (box.taken <= 0 && Math.abs(r.lane - box.lane) < 0.36 && !r.item) {
        box.taken = 6;
        r.item = rollItem(positionOf(state.racers, r), state.racers.length);
        r.itemTimer = 1.2 + Math.random() * 3.5;
      }
    }
    if (r.item) {
      r.itemTimer -= dt;
      if (r.itemTimer <= 0) announce(useItem(state, r));
    }
    // Kart-to-kart bumps: one shove, a little speed lost, no pinball.
    if (Math.abs(r.progress - p.progress) < 520 && Math.abs(r.lane - p.lane) < 0.34
        && p.spin <= 0 && r.spin <= 0 && state.phase === 'race') {
      const push = p.lane <= r.lane ? -1 : 1;
      p.lane += push * dt * 2.6;
      r.lane -= push * dt * 1.6;
      p.speed *= 1 - dt * 0.55;
      r.speed *= 1 - dt * 0.35;
      state.shake = Math.min(1, state.shake + dt * 6);
      if (Math.random() < dt * 3) sfx.bump();
    }
  }
}

function checkLapsAndFinish() {
  const finishAt = state.track.length * TOTAL_LAPS;
  for (const r of state.racers) {
    if (!r.finished && r.progress >= finishAt) {
      r.finished = state.raceTime;
      if (r.isPlayer) {
        state.phase = 'finish';
        sfx.fanfare();
        for (let i = 0; i < 5; i++) {
          spawnParticles(0.2 + i * 0.15, 0.25, ['#ffd166', '#ff5d8f', '#2ec4b6', '#7b61ff', '#ffffff'][i], 34, 0.2, 0.05);
        }
        statusEl.textContent = 'You finished the race.';
      } else {
        announce({ kind: 'finish', text: `${r.name} finishes!` });
      }
    }
  }
  const lap = Math.floor(state.player.progress / state.track.length) + 1;
  if (lap > state.lastLap && lap <= TOTAL_LAPS && state.phase === 'race') {
    const lapTime = state.raceTime - state.lapStart;
    if (!state.bestLap || lapTime < state.bestLap) state.bestLap = lapTime;
    state.lapStart = state.raceTime;
    state.lastLap = lap;
    sfx.lap();
    announce({ kind: 'lap', text: lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${lap}/${TOTAL_LAPS}` });
  }
}

function update(dt) {
  state.time += dt;
  state.tickerAge += dt;
  state.shake = Math.max(0, state.shake - dt * 3.2);
  for (const seg of state.track.segments) {
    for (const box of seg.itemBoxes) if (box.taken > 0) box.taken -= dt;
  }
  state.particles = state.particles.filter((p) => (p.life -= dt) > 0);
  for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += dt * 0.22; }

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== state.lastCount && n >= 0) { state.lastCount = n; sfx.count(n === 0); }
    if (state.countdown <= 0) {
      state.phase = 'race';
      state.lapStart = 0;
      announce({ kind: 'go', text: 'GO! GO! GO!' });
    }
    updatePositions();
    return;
  }
  if (state.phase !== 'race' && state.phase !== 'finish') return;
  if (state.phase === 'race') state.raceTime += dt;
  updatePlayer(dt);
  updateRivals(dt);
  for (const ev of updateHazards(state, dt)) announce(ev);
  updatePositions();
  checkLapsAndFinish();
  setEngine(state.player.speed / MAX_SPEED, state.player.boost > 0);
}

// ---- Input ---------------------------------------------------------------
const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
  ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'drift',
};
window.addEventListener('keydown', (e) => {
  initAudio();
  if (KEYMAP[e.code]) { keys.add(KEYMAP[e.code]); e.preventDefault(); }
  if (e.code === 'KeyE' || e.code === 'Enter' && state.phase === 'race') playerUseItem();
  if (e.code === 'Enter' && state.phase === 'title') startCountdown();
  if (e.code === 'KeyR' && state.phase !== 'title') startCountdown();
  if (e.code === 'KeyP') state.paused = !state.paused;
  if (e.code === 'KeyM') announce({ kind: 'mute', text: toggleMute() ? 'Sound off' : 'Sound on' });
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  if (state.phase === 'title') { startCountdown(); return; }
  if (state.phase === 'finish') { startCountdown(); return; }
  if (y > 0.72) { keys.add(x < 0.5 ? 'left' : 'right'); keys.add('up'); }
  else playerUseItem();
});
canvas.addEventListener('pointermove', (e) => {
  if (e.buttons && state.phase === 'race') {
    const rect = canvas.getBoundingClientRect();
    mouseSteer = ((e.clientX - rect.left) / rect.width - 0.5) * 2.4;
    keys.add('up');
  }
});
window.addEventListener('pointerup', () => {
  mouseSteer = null;
  keys.delete('left'); keys.delete('right'); keys.delete('up');
});

// ---- Staged scenes for screenshots (real renders of this same code) -----
function stageShot(name) {
  resetRace();
  state.shotMode = name;
  const p = state.player;
  const L = state.track.length;
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 2.4;
    state.lastCount = 3;
    // Pull the whole grid into view ahead of the gantry.
    state.racers.forEach((r, i) => {
      if (!r.isPlayer) { r.progress = p.progress + 1500 + i * 1250; r.lane = i % 2 ? 0.45 : -0.45; }
    });
    p.item = null;
  } else if (name === 'race') {
    state.phase = 'race';
    state.raceTime = 74.2;
    p.progress = L + L * 0.34;
    p.lane = -0.18;
    p.speed = MAX_SPEED * 0.96;
    p.boost = 1.2;
    p.item = 'lantern';
    const lanes = [-0.5, 0.42, -0.1, 0.6, -0.62, 0.15, 0.5];
    state.racers.forEach((r, i) => {
      if (!r.isPlayer) {
        r.progress = p.progress + [5200, 3400, 1500, -2600, -5200, 7600, -8200][i - 1];
        r.lane = lanes[i - 1];
        r.speed = MAX_SPEED * 0.92;
      }
    });
    state.slicks.push({ progress: p.progress + 4200, lane: 0.3, owner: state.racers[2], age: 2 });
    announce({ kind: 'boost', text: 'PEPPER BOOST — LAP 2!' });
  } else if (name === 'drift') {
    state.phase = 'race';
    state.raceTime = 121.6;
    p.progress = L * 2 + L * 0.6;
    p.lane = -0.55;
    p.speed = MAX_SPEED * 0.88;
    p.shield = 6;
    p.item = 'pepper';
    state.drifting = true;
    state.driftDir = -1;
    state.driftCharge = 1.4;
    state.steerVisual = -0.9;
    state.racers.forEach((r, i) => {
      if (!r.isPlayer) {
        r.progress = p.progress + [2600, -1800, 4800, -4600, 7200, -7600, 1100][i - 1];
        r.lane = [0.4, -0.3, 0.1, 0.55, -0.5, 0.2, -0.65][i - 1];
        r.speed = MAX_SPEED * 0.9;
        if (i === 7) r.spin = 0.9;
      }
    });
    state.rockets.push({ progress: p.progress + 3000, lane: -0.2, owner: p, target: state.racers[1], age: 0.4 });
    for (let i = 0; i < 30; i++) spawnParticles(0.44, 0.97, i % 2 ? '#ff9f1c' : '#4cc9f0', 1, 0.06, 0.07);
    announce({ kind: 'drift', text: 'FINAL LAP — DRIFT BOOST READY!' });
  } else if (name === 'finish') {
    state.phase = 'finish';
    state.raceTime = 168.4;
    p.progress = L * TOTAL_LAPS + 1400;
    p.lane = 0.05;
    p.speed = MAX_SPEED * 0.7;
    p.finished = 168.4;
    p.item = null;
    state.bestLap = 52.3;
    state.racers.forEach((r, i) => {
      if (!r.isPlayer) {
        r.progress = p.progress - 1800 - i * 2400;
        r.lane = i % 2 ? 0.45 : -0.45;
        r.speed = MAX_SPEED * 0.85;
        if (i <= 2) r.finished = 170.1 + i * 1.7;
      }
    });
    for (let i = 0; i < 5; i++) {
      spawnParticles(0.15 + i * 0.17, 0.3, ['#ffd166', '#ff5d8f', '#2ec4b6', '#7b61ff', '#ffffff'][i], 26, 0.24, 0.04);
    }
  }
  updatePositions();
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot);
else resetRace();

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.paused && !state.shotMode) update(dt);
  else if (state.shotMode) {
    state.time += dt;
    state.tickerAge += dt * 0.25;
    state.particles = state.particles.filter((p) => (p.life -= dt * 0.4) > 0);
    for (const p of state.particles) { p.x += p.vx * dt; p.y += p.vy * dt; }
  }
  renderRace(ctx, canvas.width, canvas.height, state);
  if (state.phase === 'title') drawTitle(ctx, canvas.width, canvas.height, state);
  if (state.phase === 'countdown') drawCountdown(ctx, canvas.width, canvas.height, state);
  if (state.phase === 'finish') drawFinish(ctx, canvas.width, canvas.height, state);
  if (state.paused) {
    ctx.fillStyle = 'rgba(20,8,40,0.6)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#fff';
    ctx.font = '900 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P', canvas.width / 2, canvas.height / 2);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
