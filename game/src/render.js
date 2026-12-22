// Rendering Lagoon Lantern GP: sunset sky, pseudo-3D road, lantern-lit
// roadside, hand-drawn karts, particles, minimap and a bold race HUD.
import { SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, DRAW_DIST, TOTAL_LAPS, findSegment, wrapDistance, minimapPoints } from './track.js';
import { rankRacers } from './karts.js';
import { ITEMS } from './items.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
let miniCache = null;

function project(p, camX, camY, camZ, w, h) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(w / 2 + p.screen.scale * p.camera.x * w / 2);
  p.screen.y = Math.round(h / 2 - p.screen.scale * p.camera.y * h / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * w / 2);
}

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function drawSky(ctx, w, h, skyOffset, time) {
  const horizon = h * 0.52;
  const grad = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  grad.addColorStop(0, '#2b1055');
  grad.addColorStop(0.38, '#7597de');
  grad.addColorStop(0.62, '#ff9a76');
  grad.addColorStop(0.85, '#ffd194');
  grad.addColorStop(1, '#ffe8b3');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // Sun low over the lagoon.
  const sunX = w * 0.72 - skyOffset * 30, sunY = horizon - h * 0.13;
  const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, h * 0.34);
  glow.addColorStop(0, 'rgba(255,236,170,0.95)');
  glow.addColorStop(0.25, 'rgba(255,183,94,0.55)');
  glow.addColorStop(1, 'rgba(255,140,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, horizon + 4);
  ctx.fillStyle = '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, h * 0.055, 0, Math.PI * 2); ctx.fill();
  // Clouds drifting.
  ctx.fillStyle = 'rgba(255,214,196,0.75)';
  for (let i = 0; i < 7; i++) {
    const cx = ((i * 317 + time * (4 + i)) % (w + 360)) - 180 - skyOffset * (10 + i * 4);
    const cy = h * (0.07 + (i % 3) * 0.075);
    const s = 26 + (i % 4) * 14;
    for (const [dx, dy, r] of [[0, 0, 1], [-0.9, 0.18, 0.7], [0.9, 0.15, 0.75], [0.2, -0.3, 0.65]]) {
      ctx.beginPath();
      ctx.ellipse(cx + dx * s, cy + dy * s * 0.5, s * r, s * r * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Volcano and island silhouettes.
  ctx.fillStyle = '#4a2b63';
  ctx.beginPath();
  ctx.moveTo(-40 - skyOffset * 60, horizon);
  ctx.lineTo(w * 0.16 - skyOffset * 60, horizon - h * 0.24);
  ctx.lineTo(w * 0.21 - skyOffset * 60, horizon - h * 0.27);
  ctx.lineTo(w * 0.38 - skyOffset * 60, horizon);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,120,70,0.9)';
  ctx.beginPath();
  ctx.ellipse(w * 0.185 - skyOffset * 60, horizon - h * 0.262, w * 0.016, h * 0.008, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5d3577';
  ctx.beginPath();
  ctx.moveTo(w * 0.55 - skyOffset * 45, horizon);
  ctx.quadraticCurveTo(w * 0.78 - skyOffset * 45, horizon - h * 0.15, w * 1.05 - skyOffset * 45, horizon);
  ctx.closePath(); ctx.fill();
  // Lagoon shimmer at the horizon.
  ctx.fillStyle = '#3a7ca5';
  ctx.fillRect(0, horizon - 2, w, 5);
  ctx.fillStyle = 'rgba(255,220,150,0.8)';
  for (let i = 0; i < 26; i++) {
    const x = (i * 173 + Math.sin(time * 2 + i) * 12) % w;
    ctx.fillRect(x, horizon - 1, 16 + (i % 4) * 7, 2);
  }
}

function drawRoadside(ctx, kind, x, y, roadW, time, seed) {
  const s = roadW * 0.15;
  if (s < 2) return;
  if (kind === 'lantern') {
    ctx.strokeStyle = '#3a2418';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.15); ctx.stroke();
    const flicker = 0.85 + Math.sin(time * 7 + seed) * 0.15;
    const g = ctx.createRadialGradient(x, y - s * 1.3, 1, x, y - s * 1.3, s * 0.62);
    g.addColorStop(0, `rgba(255,214,120,${0.75 * flicker})`);
    g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y - s * 1.3, s * 0.62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(x, y - s * 1.3, s * 0.17, s * 0.23, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2492f';
    ctx.fillRect(x - s * 0.13, y - s * 1.56, s * 0.26, s * 0.07);
    ctx.fillRect(x - s * 0.13, y - s * 1.1, s * 0.26, s * 0.07);
  } else if (kind === 'palm') {
    const lean = (seed % 2 ? 1 : -1) * s * 0.22;
    ctx.strokeStyle = '#6b4226';
    ctx.lineWidth = Math.max(1, s * 0.09);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + lean * 0.3, y - s * 0.9, x + lean, y - s * 1.7);
    ctx.stroke();
    ctx.strokeStyle = '#1e7a4f';
    ctx.lineWidth = Math.max(1, s * 0.07);
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * (0.08 + i * 0.14);
      ctx.beginPath();
      ctx.moveTo(x + lean, y - s * 1.7);
      ctx.quadraticCurveTo(
        x + lean + Math.cos(a) * s * 0.62, y - s * 1.7 + Math.sin(a) * s * 0.5 - s * 0.18,
        x + lean + Math.cos(a) * s * 1.05, y - s * 1.7 + Math.sin(a) * s * 0.62 + s * 0.28);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath(); ctx.arc(x + lean - s * 0.1, y - s * 1.62, s * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + lean + s * 0.1, y - s * 1.6, s * 0.11, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'rock') {
    ctx.fillStyle = '#6d6875';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.55, y); ctx.lineTo(x - s * 0.3, y - s * 0.55);
    ctx.lineTo(x + s * 0.12, y - s * 0.78); ctx.lineTo(x + s * 0.55, y - s * 0.3);
    ctx.lineTo(x + s * 0.6, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8d99ae';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, y - s * 0.55); ctx.lineTo(x + s * 0.12, y - s * 0.78);
    ctx.lineTo(x + s * 0.2, y - s * 0.3); ctx.lineTo(x - s * 0.05, y - s * 0.28);
    ctx.closePath(); ctx.fill();
  } else if (kind === 'banner') {
    ctx.strokeStyle = '#3a2418';
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 1.5); ctx.stroke();
    const colors = ['#ff5d8f', '#ffd166', '#2ec4b6', '#7b61ff'];
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = colors[(seed + i) % 4];
      const bx = x + (seed % 2 ? 1 : -1) * i * s * 0.2;
      const sway = Math.sin(time * 3 + seed + i) * s * 0.04;
      ctx.beginPath();
      ctx.moveTo(bx, y - s * 1.5 + i * s * 0.05);
      ctx.lineTo(bx + (seed % 2 ? 1 : -1) * s * 0.2, y - s * 1.45 + i * s * 0.05);
      ctx.lineTo(bx + (seed % 2 ? 1 : -1) * s * 0.1 + sway, y - s * 1.18 + i * s * 0.05);
      ctx.closePath(); ctx.fill();
    }
  } else if (kind === 'hut') {
    ctx.fillStyle = '#a9744f';
    ctx.fillRect(x - s * 0.55, y - s * 0.72, s * 1.1, s * 0.72);
    ctx.fillStyle = '#5e4126';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.75, y - s * 0.72); ctx.lineTo(x, y - s * 1.25); ctx.lineTo(x + s * 0.75, y - s * 0.72);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(x - s * 0.16, y - s * 0.52, s * 0.32, s * 0.34);
  }
}

function drawItemBox(ctx, x, y, size, time, seed) {
  const bob = Math.sin(time * 3.4 + seed) * size * 0.09;
  const cy = y - size * 0.55 + bob;
  const g = ctx.createRadialGradient(x, cy, 1, x, cy, size * 1.15);
  g.addColorStop(0, 'rgba(127,231,255,0.65)');
  g.addColorStop(1, 'rgba(127,231,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, cy, size * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, cy);
  ctx.rotate(Math.sin(time * 2.2 + seed) * 0.16);
  const half = size * 0.42;
  const grad = ctx.createLinearGradient(-half, -half, half, half);
  grad.addColorStop(0, '#b8f4ff');
  grad.addColorStop(0.5, '#39c2e8');
  grad.addColorStop(1, '#ff8fd6');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  ctx.beginPath(); ctx.roundRect(-half, -half, half * 2, half * 2, size * 0.12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#123a5e';
  ctx.font = `900 ${size * 0.72}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, size * 0.04);
  ctx.restore();
}

// A kart seen from behind: fat tyres, wing, body, driver, helmet, exhaust.
export function drawKart(ctx, racer, x, y, size, steer, time, opts = {}) {
  const w = size, h = size * 0.78;
  const spinAngle = racer.spin > 0 ? Math.sin((1.35 - racer.spin) * 9) * 0.9 : 0;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spinAngle + steer * 0.05);
  // Shadow
  ctx.fillStyle = 'rgba(20,10,30,0.35)';
  ctx.beginPath(); ctx.ellipse(0, -h * 0.02, w * 0.52, h * 0.1, 0, 0, Math.PI * 2); ctx.fill();
  // Boost flames
  if (racer.boost > 0) {
    for (const side of [-1, 1]) {
      const fl = h * (0.55 + Math.sin(time * 42 + side) * 0.16);
      const grad = ctx.createLinearGradient(0, -h * 0.14, 0, -h * 0.14 + fl);
      grad.addColorStop(0, '#fff6c9');
      grad.addColorStop(0.4, '#ffb703');
      grad.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(side * w * 0.17 - w * 0.055, -h * 0.16);
      ctx.lineTo(side * w * 0.17 + w * 0.055, -h * 0.16);
      ctx.lineTo(side * w * 0.17, -h * 0.16 + fl);
      ctx.closePath(); ctx.fill();
    }
  }
  // Tyres
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#191922';
    ctx.beginPath(); ctx.roundRect(side * w * 0.5 - w * 0.13, -h * 0.42, w * 0.26, h * 0.42, w * 0.07); ctx.fill();
    ctx.fillStyle = '#3d3d4d';
    ctx.beginPath(); ctx.roundRect(side * w * 0.5 - w * 0.09, -h * 0.38, w * 0.18, h * 0.1, w * 0.04); ctx.fill();
    ctx.fillStyle = '#cfd4dc';
    ctx.beginPath(); ctx.arc(side * w * 0.5, -h * 0.16, w * 0.055, 0, Math.PI * 2); ctx.fill();
  }
  // Body and nose
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.72, 0, 0);
  bodyGrad.addColorStop(0, racer.body);
  bodyGrad.addColorStop(1, racer.trim);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.42, -h * 0.06);
  ctx.lineTo(-w * 0.36, -h * 0.42);
  ctx.quadraticCurveTo(0, -h * 0.56, w * 0.36, -h * 0.42);
  ctx.lineTo(w * 0.42, -h * 0.06);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-w * 0.07, -h * 0.5, w * 0.14, h * 0.4);
  // Rear wing
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-w * 0.46, -h * 0.78, w * 0.92, h * 0.13);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillRect(-w * 0.46, -h * 0.78, w * 0.92, h * 0.035);
  ctx.fillStyle = '#22222e';
  ctx.fillRect(-w * 0.3, -h * 0.68, w * 0.07, h * 0.2);
  ctx.fillRect(w * 0.23, -h * 0.68, w * 0.07, h * 0.2);
  // Driver torso, arms, helmet
  ctx.fillStyle = racer.trim;
  ctx.beginPath(); ctx.ellipse(0, -h * 0.58, w * 0.2, h * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = racer.trim;
  ctx.lineWidth = w * 0.09;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * w * 0.16, -h * 0.62);
    ctx.lineTo(side * w * 0.3, -h * 0.44 + steer * side * h * 0.03);
    ctx.stroke();
  }
  const helmetGrad = ctx.createRadialGradient(-w * 0.05, -h * 0.95, w * 0.02, 0, -h * 0.88, w * 0.19);
  helmetGrad.addColorStop(0, '#ffffff');
  helmetGrad.addColorStop(0.45, racer.helmet);
  helmetGrad.addColorStop(1, racer.body);
  ctx.fillStyle = helmetGrad;
  ctx.beginPath(); ctx.arc(0, -h * 0.87, w * 0.165, 0, Math.PI * 2); ctx.fill();
  // Helmet centre stripe and rear strap, clipped to the shell.
  ctx.save();
  ctx.beginPath(); ctx.arc(0, -h * 0.87, w * 0.165, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = racer.trim;
  ctx.fillRect(-w * 0.045, -h * 1.05, w * 0.09, h * 0.36);
  ctx.fillRect(-w * 0.17, -h * 0.82, w * 0.34, h * 0.045);
  ctx.restore();
  // Exhausts
  ctx.fillStyle = '#565664';
  ctx.fillRect(-w * 0.22, -h * 0.2, w * 0.1, h * 0.09);
  ctx.fillRect(w * 0.12, -h * 0.2, w * 0.1, h * 0.09);
  // Bubble shield
  if (racer.shield > 0) {
    ctx.fillStyle = 'rgba(127,231,255,0.22)';
    ctx.strokeStyle = 'rgba(190,245,255,0.9)';
    ctx.lineWidth = Math.max(1.5, w * 0.018);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.48, w * 0.66, h * 0.68, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-w * 0.3, -h * 0.88, w * 0.13, h * 0.07, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  if (opts.label) {
    ctx.font = `800 ${clamp(size * 0.11, 11, 18)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const label = opts.label;
    const tw = ctx.measureText(label).width + 14;
    roundRect(ctx, x - tw / 2, y - h * 1.32 - 12, tw, Math.max(18, size * 0.19), 8, 'rgba(24,12,44,0.72)');
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y - h * 1.32 - 12 + Math.max(18, size * 0.19) / 2);
  }
}

function drawGantry(ctx, x, y, roadW, scale, time) {
  const postH = roadW * 0.62;
  ctx.fillStyle = '#33254d';
  ctx.fillRect(x - roadW * 1.12, y - postH, roadW * 0.07, postH);
  ctx.fillRect(x + roadW * 1.05, y - postH, roadW * 0.07, postH);
  // Checkered banner
  const bw = roadW * 2.24, bh = roadW * 0.3;
  const bx = x - roadW * 1.12, by = y - postH - bh * 0.4;
  const cell = bw / 16;
  for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) {
    ctx.fillStyle = (i + j) % 2 ? '#17131f' : '#ffffff';
    ctx.fillRect(bx + i * cell, by + j * bh / 2, cell + 1, bh / 2 + 1);
  }
  ctx.fillStyle = '#e2492f';
  ctx.fillRect(bx, by + bh, bw, bh * 0.42);
  ctx.fillStyle = '#fff';
  ctx.font = `900 ${bh * 0.34}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('LAGOON LANTERN GP', x, by + bh * 1.21);
  // Lantern string
  for (let i = 0; i < 9; i++) {
    const lx = bx + (i + 0.5) * bw / 9;
    const ly = by + bh * 1.55 + Math.sin(i / 8 * Math.PI) * bh * 0.22 + Math.sin(time * 2.4 + i) * 2;
    ctx.fillStyle = ['#ffb703', '#ff5d8f', '#2ec4b6'][i % 3];
    ctx.beginPath(); ctx.ellipse(lx, ly, bh * 0.11, bh * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  }
}

export function renderRace(ctx, w, h, state) {
  const { track, player, racers, time } = state;
  const playerSeg = findSegment(track, player.progress);
  const playerPct = (wrapDistance(track, player.progress) % SEG_LEN) / SEG_LEN;
  const speedPct = player.speed / state.maxSpeed;
  const camY = CAM_H + lerp(playerSeg.p1.world.y, playerSeg.p2.world.y, playerPct);
  const camZ = wrapDistance(track, player.progress) - CAM_DEPTH * CAM_H + 900;
  const shake = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 14 : 0;

  ctx.save();
  ctx.translate(shake, shake * 0.6);
  drawSky(ctx, w, h, state.skyOffset, time);

  const baseSeg = findSegment(track, camZ);
  const basePct = (wrapDistance(track, camZ) % SEG_LEN) / SEG_LEN;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  let maxY = h;
  const drawn = [];

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.count];
    const looped = seg.index < baseSeg.index;
    const fog = Math.pow(n / DRAW_DIST, 2.2) * 0.72;
    seg.looped = looped;
    seg.fog = fog;
    seg.clip = maxY;
    const camWorldZ = camZ - (looped ? track.length : 0);
    project(seg.p1, player.lane * ROAD_W - x, camY, camWorldZ, w, h);
    project(seg.p2, player.lane * ROAD_W - x - dx, camY, camWorldZ, w, h);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
    drawn.push(seg);

    const alt = seg.color === 0;
    const grass = seg.shortcut ? (alt ? '#2f9e8f' : '#278a7d') : (alt ? '#3f9d63' : '#379257');
    const sand = alt ? '#f2d492' : '#ecc987';
    const rumble = alt ? '#e2492f' : '#ffffff';
    const road = seg.index < 2 ? '#4a4a58' : (alt ? '#565664' : '#50505e');
    const lane = alt ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0)';
    const y1 = seg.p1.screen.y, y2 = seg.p2.screen.y;
    ctx.fillStyle = grass;
    ctx.fillRect(0, y2, w, y1 - y2);
    // Sandy shore band beside the road
    poly(ctx, seg.p1.screen.x - seg.p1.screen.w * 1.32, y1, seg.p1.screen.x + seg.p1.screen.w * 1.32, y1,
      seg.p2.screen.x + seg.p2.screen.w * 1.32, y2, seg.p2.screen.x - seg.p2.screen.w * 1.32, y2, sand);
    poly(ctx, seg.p1.screen.x - seg.p1.screen.w * 1.14, y1, seg.p1.screen.x + seg.p1.screen.w * 1.14, y1,
      seg.p2.screen.x + seg.p2.screen.w * 1.14, y2, seg.p2.screen.x - seg.p2.screen.w * 1.14, y2, rumble);
    poly(ctx, seg.p1.screen.x - seg.p1.screen.w, y1, seg.p1.screen.x + seg.p1.screen.w, y1,
      seg.p2.screen.x + seg.p2.screen.w, y2, seg.p2.screen.x - seg.p2.screen.w, y2, road);
    if (seg.shortcut) {
      // Plank shortcut strip on the far left
      poly(ctx, seg.p1.screen.x - seg.p1.screen.w * 1.28, y1, seg.p1.screen.x - seg.p1.screen.w * 0.98, y1,
        seg.p2.screen.x - seg.p2.screen.w * 0.98, y2, seg.p2.screen.x - seg.p2.screen.w * 1.28, y2,
        alt ? '#b07a45' : '#9c683a');
    }
    // Lane dashes
    for (const laneX of [-0.36, 0.36]) {
      const lw1 = seg.p1.screen.w * 0.018, lw2 = seg.p2.screen.w * 0.018;
      poly(ctx, seg.p1.screen.x + seg.p1.screen.w * laneX - lw1, y1, seg.p1.screen.x + seg.p1.screen.w * laneX + lw1, y1,
        seg.p2.screen.x + seg.p2.screen.w * laneX + lw2, y2, seg.p2.screen.x + seg.p2.screen.w * laneX - lw2, y2, lane);
    }
    // Start / finish checkers
    if (seg.index === 0) {
      const cells = 10;
      for (let i = 0; i < cells; i++) {
        const fx1 = seg.p1.screen.x - seg.p1.screen.w + (2 * seg.p1.screen.w * i) / cells;
        const fx2 = seg.p1.screen.x - seg.p1.screen.w + (2 * seg.p1.screen.w * (i + 1)) / cells;
        const gx1 = seg.p2.screen.x - seg.p2.screen.w + (2 * seg.p2.screen.w * i) / cells;
        const gx2 = seg.p2.screen.x - seg.p2.screen.w + (2 * seg.p2.screen.w * (i + 1)) / cells;
        poly(ctx, fx1, y1, fx2, y1, gx2, y2, gx1, y2, i % 2 ? '#17131f' : '#ffffff');
      }
    }
    // Boost pad chevrons
    if (seg.boostPad) {
      const cx1 = seg.p1.screen.x + seg.p1.screen.w * seg.boostPad;
      const cx2 = seg.p2.screen.x + seg.p2.screen.w * seg.boostPad;
      const pw1 = seg.p1.screen.w * 0.3, pw2 = seg.p2.screen.w * 0.3;
      poly(ctx, cx1 - pw1, y1, cx1 + pw1, y1, cx2 + pw2, y2, cx2 - pw2, y2, '#ffb703');
      poly(ctx, cx1 - pw1 * 0.55, y1, cx1 + pw1 * 0.55, y1, cx2 + pw2 * 0.55, y2, cx2 - pw2 * 0.55, y2, '#ff7b00');
    }
    if (fog > 0.02) {
      ctx.fillStyle = `rgba(255,190,150,${fog * 0.55})`;
      ctx.fillRect(0, y2, w, y1 - y2);
    }
    maxY = y1;
  }

  // Sprites, hazards, boxes and rival karts, far to near.
  const screenPos = (progress, lane) => {
    const seg = findSegment(track, progress);
    const pct = (wrapDistance(track, progress) % SEG_LEN) / SEG_LEN;
    const rel = progress - player.progress;
    const scale = CAM_DEPTH / Math.max(60, rel + CAM_DEPTH * CAM_H - 900);
    const segScreenX = lerp(seg.p1.screen.x, seg.p2.screen.x, pct);
    const segScreenY = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
    const segRoadW = lerp(seg.p1.screen.w, seg.p2.screen.w, pct);
    return { x: segScreenX + lane * segRoadW, y: segScreenY, scale, roadW: segRoadW, seg };
  };

  for (let n = drawn.length - 1; n >= 0; n--) {
    const seg = drawn[n];
    const clipH = seg.clip;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, clipH); ctx.clip();
    for (const sprite of seg.sprites) {
      const sx = seg.p1.screen.x + sprite.offset * seg.p1.screen.w;
      drawRoadside(ctx, sprite.kind, sx, seg.p1.screen.y, seg.p1.screen.w, time, seg.index);
    }
    for (const box of seg.itemBoxes) {
      if (box.taken > 0) continue;
      const bx = seg.p1.screen.x + box.lane * seg.p1.screen.w;
      drawItemBox(ctx, bx, seg.p1.screen.y, clamp(seg.p1.screen.w * 0.17, 6, 88), time, seg.index + box.lane * 10);
    }
    if (seg.index === 1) drawGantry(ctx, seg.p1.screen.x, seg.p1.screen.y, seg.p1.screen.w, seg.p1.screen.scale, time);
    ctx.restore();
  }

  // Coconut slicks and lantern rockets on the road.
  for (const slick of state.slicks) {
    const rel = slick.progress - player.progress;
    if (rel < -600 || rel > DRAW_DIST * SEG_LEN) continue;
    const pos = screenPos(slick.progress, slick.lane);
    const r = Math.max(3, pos.roadW * 0.17);
    ctx.fillStyle = '#4a2f1d';
    ctx.beginPath(); ctx.ellipse(pos.x, pos.y, r, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a4f2a';
    ctx.beginPath(); ctx.ellipse(pos.x - r * 0.25, pos.y - r * 0.12, r * 0.45, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  }
  for (const rocket of state.rockets) {
    const rel = rocket.progress - player.progress;
    if (rel < -600 || rel > DRAW_DIST * SEG_LEN) continue;
    const pos = screenPos(rocket.progress, rocket.lane);
    const r = clamp(pos.roadW * 0.09, 5, 27);
    const ry = pos.y - r * 1.5 + Math.sin(time * 9) * r * 0.15;
    const g = ctx.createRadialGradient(pos.x, ry, 1, pos.x, ry, r * 2.1);
    g.addColorStop(0, 'rgba(255,214,120,0.9)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(pos.x, ry, r * 2.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(pos.x, ry, r * 0.62, r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e2492f';
    ctx.fillRect(pos.x - r * 0.45, ry - r * 0.95, r * 0.9, r * 0.24);
  }

  // Rival karts.
  const rivals = racers.filter((r) => !r.isPlayer)
    .map((r) => ({ r, rel: r.progress - player.progress }))
    .filter(({ rel }) => rel > 250 && rel < DRAW_DIST * SEG_LEN * 0.92)
    .sort((a, b) => b.rel - a.rel);
  for (const { r, rel } of rivals) {
    const pos = screenPos(r.progress, r.lane);
    const size = clamp(pos.roadW * 0.3, 8, w * 0.185);
    const bounce = Math.abs(Math.sin(time * 11 + r.wobble)) * size * 0.02 * (r.speed / state.maxSpeed);
    drawKart(ctx, r, pos.x, pos.y - bounce, size, clamp((r.lane - player.lane) * 0.4, -1, 1), time,
      { label: rel < 15000 && rel > -100 ? `${state.positions.get(r)} ${r.name}` : null });
  }

  // Particles (drift sparks, boost spray, confetti).
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Player kart, big at the bottom.
  const playerSize = w * 0.205;
  const bounce = Math.abs(Math.sin(time * 13)) * 3 * speedPct;
  const playerX = w / 2 + state.steerVisual * w * 0.012;
  const playerY = h * 0.985 - bounce;
  drawKart(ctx, player, playerX, playerY, playerSize, state.steerVisual, time, {});
  if (state.drifting) {
    ctx.fillStyle = state.driftCharge > 1 ? '#ff9f1c' : '#4cc9f0';
    ctx.font = `900 ${Math.round(h * 0.032)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(state.driftCharge > 1 ? 'DRIFT BOOST READY!' : 'DRIFTING…', w / 2, h * 0.9);
  }
  ctx.restore();

  // Speed lines while boosting.
  if (player.boost > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + time * 0.7;
      const r1 = Math.min(w, h) * 0.42, r2 = r1 + 60 + (i % 3) * 30;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a) * r1 * 1.5, h / 2 + Math.sin(a) * r1);
      ctx.lineTo(w / 2 + Math.cos(a) * r2 * 1.5, h / 2 + Math.sin(a) * r2);
      ctx.stroke();
    }
  }
  drawHud(ctx, w, h, state);
}

function panel(ctx, x, y, w, h) {
  roundRect(ctx, x, y, w, h, 14, 'rgba(24,12,44,0.78)', 'rgba(255,209,102,0.85)');
}

function drawHud(ctx, w, h, state) {
  const { player } = state;
  const pos = state.positions.get(player);
  const lap = clamp(Math.floor(player.progress / state.track.length) + 1, 1, TOTAL_LAPS);
  ctx.textBaseline = 'middle';
  // Position + lap, top left, readable at a glance.
  panel(ctx, 16, 14, 252, 96);
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'}`, 30, 52);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 25px system-ui, sans-serif';
  ctx.fillText(`LAP ${lap}/${TOTAL_LAPS}`, 128, 42);
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillStyle = '#b8f4ff';
  ctx.fillText(state.phase === 'countdown' ? 'ON THE GRID' : `TIME ${formatTime(state.raceTime)}`, 128, 74);
  // Item slot, top right.
  panel(ctx, w - 196, 14, 180, 96);
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    ctx.font = '44px system-ui, sans-serif';
    ctx.fillText(item.icon, w - 106, 48);
    ctx.fillStyle = item.color;
    ctx.font = '900 17px system-ui, sans-serif';
    ctx.fillText(item.label, w - 106, 88);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText('? ITEM', w - 106, 52);
    ctx.font = '700 14px system-ui, sans-serif';
    ctx.fillText('drive through a box', w - 106, 84);
  }
  // Speedometer, bottom right.
  const kmh = Math.round((player.speed / state.maxSpeed) * 168);
  panel(ctx, w - 176, h - 104, 160, 88);
  ctx.fillStyle = player.boost > 0 ? '#ffb703' : '#ffffff';
  ctx.font = '900 44px system-ui, sans-serif';
  ctx.fillText(String(kmh), w - 104, h - 66);
  ctx.fillStyle = '#b8f4ff';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillText('km/h', w - 44, h - 52);
  // Standings strip, left.
  panel(ctx, 16, 122, 168, 8 * 25 + 14);
  ctx.textAlign = 'left';
  ctx.font = '800 16px system-ui, sans-serif';
  rankRacers(state.racers).forEach((r, i) => {
    const y = 122 + 22 + i * 25;
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(36, y, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = r.isPlayer ? '#ffd166' : '#ffffff';
    ctx.fillText(`${i + 1}. ${r.name}${r.finished ? ' 🏁' : ''}`, 50, y);
  });
  drawMinimap(ctx, w, h, state);
  // Event ticker.
  if (state.ticker && state.tickerAge < 3.2) {
    ctx.globalAlpha = clamp(3.2 - state.tickerAge, 0, 1);
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(state.ticker).width + 44;
    roundRect(ctx, w / 2 - tw / 2, 18, tw, 44, 12, 'rgba(24,12,44,0.82)', 'rgba(255,255,255,0.5)');
    ctx.fillStyle = '#ffffff';
    ctx.fillText(state.ticker, w / 2, 41);
    ctx.globalAlpha = 1;
  }
  // Controls hint.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('←→ steer · ↑ accelerate · SHIFT drift · E / click item · P pause · M mute', 18, h - 20);
}

function drawMinimap(ctx, w, h, state) {
  if (!miniCache || miniCache.track !== state.track) {
    miniCache = { track: state.track, pts: minimapPoints(state.track) };
  }
  const mw = 150, mh = 150, mx = w - mw - 22, my = 126;
  panel(ctx, mx - 8, my - 8, mw + 16, mh + 16);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  miniCache.pts.forEach((p, i) => {
    const px = mx + p.x * mw, py = my + p.y * mh;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath(); ctx.stroke();
  for (const r of state.racers) {
    const frac = wrapDistance(state.track, r.progress) / state.track.length;
    const p = miniCache.pts[Math.floor(frac * miniCache.pts.length) % miniCache.pts.length];
    ctx.fillStyle = r.body;
    ctx.strokeStyle = r.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = r.isPlayer ? 3 : 1.5;
    ctx.beginPath();
    ctx.arc(mx + p.x * mw, my + p.y * mh, r.isPlayer ? 7 : 5, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LAGOON LOOP', mx + mw / 2, my + mh + 2);
}

export function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function drawTitle(ctx, w, h, state) {
  ctx.fillStyle = 'rgba(20,8,40,0.42)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166';
  ctx.font = `900 ${Math.round(h * 0.105)}px system-ui, sans-serif`;
  ctx.strokeStyle = '#5e1113';
  ctx.lineWidth = 8;
  ctx.strokeText('LAGOON LANTERN GP', w / 2, h * 0.2);
  ctx.fillText('LAGOON LANTERN GP', w / 2, h * 0.2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(h * 0.034)}px system-ui, sans-serif`;
  ctx.fillText('8 karts · 3 laps · drift the bends, grab the boxes, cross first', w / 2, h * 0.295);
  const bw = 340, bh = 64, bx = w / 2 - bw / 2, by = h * 0.36;
  roundRect(ctx, bx, by, bw, bh, 16, '#e2492f', '#ffd166');
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px system-ui, sans-serif';
  ctx.fillText('🏁  START RACE', w / 2, by + bh / 2);
  state.startButton = { x: bx, y: by, w: bw, h: bh };
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffe8b3';
  const lines = [
    '← → / A D steer      ↑ / W accelerate      ↓ / S brake',
    'Hold SHIFT while steering to drift — release for a boost',
    'E or click: use item   🌶 pepper   🫧 bubble   🥥 coconut   🏮 lantern rocket',
    'Hug the left planks on the lagoon bend for the shortcut',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.52 + i * h * 0.045));
}

export function drawCountdown(ctx, w, h, state) {
  const n = Math.ceil(state.countdown);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = state.countdown > 0.15 ? String(clamp(n, 1, 3)) : 'GO!';
  ctx.font = `900 ${Math.round(h * 0.24)}px system-ui, sans-serif`;
  ctx.strokeStyle = '#5e1113';
  ctx.lineWidth = 12;
  ctx.strokeText(label, w / 2, h * 0.34);
  ctx.fillStyle = label === 'GO!' ? '#2ee66b' : '#ffd166';
  ctx.fillText(label, w / 2, h * 0.34);
  // Start lights
  for (let i = 0; i < 3; i++) {
    const lit = label === 'GO!' || i < 4 - n;
    ctx.fillStyle = lit ? (label === 'GO!' ? '#2ee66b' : '#f94144') : 'rgba(40,30,50,0.8)';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2 + (i - 1) * h * 0.09, h * 0.16, h * 0.032, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
}

export function drawFinish(ctx, w, h, state) {
  ctx.fillStyle = 'rgba(20,8,40,0.55)';
  ctx.fillRect(0, 0, w, h);
  const pos = state.positions.get(state.player);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(h * 0.13)}px system-ui, sans-serif`;
  ctx.strokeStyle = '#5e1113';
  ctx.lineWidth = 10;
  const headline = pos === 1 ? '🏆 YOU WIN!' : `FINISH — ${pos}${['st', 'nd', 'rd'][pos - 1] || 'th'}`;
  ctx.strokeText(headline, w / 2, h * 0.16);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(headline, w / 2, h * 0.16);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px system-ui, sans-serif';
  ctx.fillText(`3 laps in ${formatTime(state.player.finished || state.raceTime)} · best lap ${formatTime(state.bestLap || 0)}`, w / 2, h * 0.245);
  // Standings board
  const bw = 430, bh = 8 * 40 + 30, bx = w / 2 - bw / 2, by = h * 0.3;
  panel(ctx, bx, by, bw, bh);
  rankRacers(state.racers).forEach((r, i) => {
    const y = by + 38 + i * 40;
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(bx + 44, y, 12, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = r.isPlayer ? '#ffd166' : '#ffffff';
    ctx.font = '900 24px system-ui, sans-serif';
    ctx.fillText(`${i + 1}.  ${r.name}`, bx + 70, y);
    ctx.textAlign = 'right';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.fillText(r.finished ? formatTime(r.finished) : 'racing…', bx + bw - 26, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ffe8b3';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again', w / 2, by + bh + 36);
}
