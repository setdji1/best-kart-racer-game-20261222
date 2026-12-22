// The eight racers of Lagoon Lantern GP: you plus seven rivals with
// distinct colours, temperaments and racing lines.
export const RACER_DEFS = [
  { name: 'YOU', body: '#ffcf3f', trim: '#e2492f', helmet: '#fff3d6', skill: 1 },
  { name: 'Pippa', body: '#ff5d8f', trim: '#7a1f4d', helmet: '#ffe3ee', skill: 0.985 },
  { name: 'Marlo', body: '#2ec4b6', trim: '#0b5e57', helmet: '#d8fff8', skill: 0.975 },
  { name: 'Ziggy', body: '#7b61ff', trim: '#33206e', helmet: '#e6e0ff', skill: 0.99 },
  { name: 'Coco', body: '#ff8c42', trim: '#7c3a10', helmet: '#fff0dd', skill: 0.965 },
  { name: 'Nixie', body: '#4cc9f0', trim: '#144a63', helmet: '#e2f6ff', skill: 0.98 },
  { name: 'Bruno', body: '#90be6d', trim: '#37511f', helmet: '#eef7df', skill: 0.955 },
  { name: 'Vera', body: '#f94144', trim: '#5e1113', helmet: '#ffe1e1', skill: 0.995 },
];

export function makeRacers() {
  return RACER_DEFS.map((def, i) => ({
    ...def,
    isPlayer: i === 0,
    progress: 0,          // total distance raced (world units)
    lane: 0,              // lateral offset, -1..1 across the road
    speed: 0,
    spin: 0,              // seconds of spin-out left
    boost: 0,             // seconds of boost left
    shield: 0,            // seconds of bubble shield left
    item: null,
    finished: 0,          // finish time, 0 while racing
    wobble: Math.random() * Math.PI * 2,
    linePhase: Math.random() * Math.PI * 2,
    itemTimer: 4 + Math.random() * 7,
  }));
}

// Grid slots: two columns, player starts 6th so the first lap is a fight.
export function placeOnGrid(racers) {
  const order = [7, 3, 1, 5, 2, 0, 4, 6];
  order.forEach((racerIdx, slot) => {
    const r = racers[racerIdx];
    r.progress = -slot * 900 - (slot % 2) * 250;
    r.lane = slot % 2 === 0 ? -0.42 : 0.42;
    r.speed = 0;
  });
}

export function rankRacers(racers) {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finished - b.finished;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

export const positionOf = (racers, racer) => rankRacers(racers).indexOf(racer) + 1;

// Rival driving: follow a wandering racing line, brake for hard curves,
// rubber-band gently so the pack stays a race, never a parade.
export function driveRival(r, seg, playerProgress, dt, maxSpeed) {
  if (r.spin > 0) {
    r.spin -= dt;
    r.speed = Math.max(0, r.speed - maxSpeed * 1.6 * dt);
    return;
  }
  const gap = r.progress - playerProgress;
  const band = gap > 9000 ? 0.94 : gap < -9000 ? 1.05 : 1;
  const curveBrake = 1 - Math.min(0.34, Math.abs(seg.curve) * 0.055);
  const target = maxSpeed * r.skill * band * curveBrake * (r.boost > 0 ? 1.35 : 1);
  r.speed += Math.sign(target - r.speed) * Math.min(Math.abs(target - r.speed), maxSpeed * 0.55 * dt);
  r.linePhase += dt * 0.55;
  const wanted = Math.sin(r.linePhase) * 0.55 - seg.curve * 0.09;
  r.lane += Math.max(-dt * 1.1, Math.min(dt * 1.1, wanted - r.lane));
  r.lane = Math.max(-0.92, Math.min(0.92, r.lane));
  if (r.boost > 0) r.boost -= dt;
  if (r.shield > 0) r.shield -= dt;
}
