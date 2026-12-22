// Lagoon Lantern GP circuit: a sunset lagoon loop of lantern-lit bends,
// a plank shortcut over the shallows, boost pads and item-box rows.
export const SEG_LEN = 200;
export const RUMBLE = 3;
export const ROAD_W = 2100;
export const CAM_H = 1150;
export const CAM_DEPTH = 0.84;
export const DRAW_DIST = 110;
export const TOTAL_LAPS = 3;

const lastY = (segs) => (segs.length === 0 ? 0 : segs[segs.length - 1].p2.world.y);
const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

function addSegment(segs, curve, y) {
  const n = segs.length;
  segs.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(segs), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    sprites: [],
    itemBoxes: [],
    boostPad: 0,
    shortcut: false,
    color: Math.floor(n / RUMBLE) % 2,
  });
}

function addRoad(segs, enter, hold, leave, curve, dy) {
  const startY = lastY(segs);
  const endY = startY + dy * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segs, easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segs, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segs, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

export function buildTrack() {
  const segs = [];
  addRoad(segs, 25, 25, 25, 0, 0);          // start straight under the gantry
  addRoad(segs, 30, 30, 30, 2.2, 6);        // lantern sweep right, climbing
  addRoad(segs, 25, 25, 25, -3.4, -4);      // hairpin left down to the shore
  addRoad(segs, 20, 20, 20, 0, 2);          // beach straight, item row
  addRoad(segs, 35, 35, 35, 4.6, 10);       // volcano climb, hard right
  addRoad(segs, 25, 25, 25, -2.0, -12);     // plunge toward the lagoon
  addRoad(segs, 30, 30, 30, -4.2, 0);       // plank shortcut bend (left edge)
  addRoad(segs, 20, 20, 20, 1.6, 4);        // market chicane
  addRoad(segs, 25, 25, 25, -1.8, -2);
  addRoad(segs, 30, 30, 30, 3.0, 8);        // lighthouse rise
  addRoad(segs, 25, 25, 25, 0, -6);         // home straight
  // Flatten the join so the loop closes smoothly.
  const n = segs.length;
  for (let i = 0; i < 12; i++) {
    const s = segs[n - 12 + i];
    s.p2.world.y = easeInOut(s.p2.world.y, 0, (i + 1) / 12);
    if (i + 1 < 12) segs[n - 11 + i].p1.world.y = s.p2.world.y;
  }
  segs[0].p1.world.y = 0;

  // Roadside dressing: palms, lanterns, rocks, banners, lighthouse rocks.
  for (let i = 0; i < n; i++) {
    const seg = segs[i];
    if (i % 6 === 0) seg.sprites.push({ kind: 'lantern', offset: -1.55 });
    if (i % 6 === 3) seg.sprites.push({ kind: 'lantern', offset: 1.55 });
    if (i % 9 === 2) seg.sprites.push({ kind: 'palm', offset: i % 18 === 2 ? -2.6 : 2.6 });
    if (i % 13 === 5) seg.sprites.push({ kind: 'rock', offset: i % 26 === 5 ? -3.4 : 3.4 });
    if (i % 17 === 8) seg.sprites.push({ kind: 'banner', offset: i % 34 === 8 ? -2.1 : 2.1 });
    if (i % 23 === 11) seg.sprites.push({ kind: 'hut', offset: i % 46 === 11 ? -3.8 : 3.8 });
  }
  // Item-box rows across the road, boost pads on the racing line.
  for (const at of [70, 150, 235, 320, 405]) {
    const seg = segs[at % n];
    seg.itemBoxes = [-0.55, 0, 0.55].map((lane) => ({ lane, taken: 0 }));
  }
  for (const at of [118, 268, 372, 452]) segs[at % n].boostPad = 0.35;
  // The plank shortcut: hug the far-left planks through the lagoon bend
  // and the shallows stop dragging you down.
  for (let i = 0; i < n; i++) if (i > n * 0.58 && i < n * 0.66) segs[i].shortcut = true;
  return { segments: segs, length: n * SEG_LEN, count: n };
}

export const findSegment = (track, z) =>
  track.segments[Math.floor(z / SEG_LEN) % track.count];

export const wrapDistance = (track, z) => ((z % track.length) + track.length) % track.length;

// Minimap outline of the loop, integrated from the curve of each segment.
export function minimapPoints(track) {
  const pts = [];
  let x = 0, y = 0, heading = -Math.PI / 2;
  for (const seg of track.segments) {
    heading += seg.curve * 0.0016;
    x += Math.cos(heading) * 2.2;
    y += Math.sin(heading) * 2.2;
    pts.push({ x, y });
  }
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  return pts.map((p) => ({
    x: (p.x - minX) / Math.max(1, maxX - minX),
    y: (p.y - minY) / Math.max(1, maxY - minY),
  }));
}
