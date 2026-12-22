// Item boxes and the four comeback tools of Lagoon Lantern GP.
// Leaders draw defence; trailers draw rockets and pepper. That is the race.
export const ITEMS = {
  pepper: { label: 'PEPPER BOOST', icon: '🌶', color: '#ff5a3c', blurb: 'a fiery burst of speed' },
  bubble: { label: 'BUBBLE SHIELD', icon: '🫧', color: '#7fe7ff', blurb: 'blocks one hit' },
  coconut: { label: 'COCONUT SLICK', icon: '🥥', color: '#c98d5e', blurb: 'dropped behind you' },
  lantern: { label: 'LANTERN ROCKET', icon: '🏮', color: '#ffb703', blurb: 'hunts the kart ahead' },
};

export function rollItem(position, fieldSize, rand = Math.random) {
  const behind = (position - 1) / Math.max(1, fieldSize - 1); // 0 leader, 1 last
  const table = [
    ['coconut', 0.34 - behind * 0.18],
    ['bubble', 0.30 - behind * 0.14],
    ['pepper', 0.22 + behind * 0.16],
    ['lantern', 0.14 + behind * 0.30],
  ];
  let roll = rand();
  for (const [id, weight] of table) {
    roll -= weight;
    if (roll <= 0) return id;
  }
  return 'pepper';
}

// Apply a used item to the race state. Returns a short event line for the HUD.
export function useItem(state, racer) {
  const item = racer.item;
  if (!item || racer.spin > 0) return null;
  racer.item = null;
  if (item === 'pepper') {
    racer.boost = Math.max(racer.boost, 1.9);
    return { kind: 'boost', text: `${racer.name} fires the PEPPER BOOST!` };
  }
  if (item === 'bubble') {
    racer.shield = 9;
    return { kind: 'shield', text: `${racer.name} raises a BUBBLE SHIELD` };
  }
  if (item === 'coconut') {
    state.slicks.push({ progress: racer.progress - 500, lane: racer.lane, owner: racer, age: 0 });
    return { kind: 'slick', text: `${racer.name} drops a COCONUT SLICK` };
  }
  // Lantern rocket: homes on the nearest racer ahead.
  const ahead = state.racers
    .filter((r) => r !== racer && r.progress > racer.progress && !r.finished)
    .sort((a, b) => a.progress - b.progress)[0];
  state.rockets.push({
    progress: racer.progress + 600, lane: racer.lane, owner: racer,
    target: ahead || null, age: 0,
  });
  return { kind: 'rocket', text: `${racer.name} launches a LANTERN ROCKET!` };
}

// One clean spin, exactly once: a shield eats the hit instead.
export function hitRacer(state, victim, cause) {
  if (victim.spin > 0 || victim.finished) return null;
  if (victim.shield > 0) {
    victim.shield = 0;
    return { kind: 'blocked', text: `${victim.name}'s bubble pops — no spin!` };
  }
  victim.spin = 1.35;
  victim.speed *= 0.25;
  return { kind: 'spin', text: `${victim.name} spins out on ${cause}!` };
}

export function updateHazards(state, dt) {
  const events = [];
  for (const slick of state.slicks) slick.age += dt;
  state.slicks = state.slicks.filter((s) => s.age < 26);
  for (const racer of state.racers) {
    for (const slick of state.slicks) {
      if (slick.owner === racer && slick.age < 1.2) continue;
      if (Math.abs(racer.progress - slick.progress) < 420 && Math.abs(racer.lane - slick.lane) < 0.34) {
        const ev = hitRacer(state, racer, 'a coconut slick');
        if (ev) { events.push(ev); slick.age = 99; }
      }
    }
  }
  for (const rocket of state.rockets) {
    rocket.age += dt;
    rocket.progress += dt * 26000;
    if (rocket.target) rocket.lane += Math.sign(rocket.target.lane - rocket.lane) * dt * 2.4;
    const victim = rocket.target;
    if (victim && rocket.progress >= victim.progress - 300) {
      const ev = hitRacer(state, victim, 'a lantern rocket');
      if (ev) events.push(ev);
      rocket.age = 99;
    }
    if (rocket.age > 6) rocket.age = 99;
  }
  state.rockets = state.rockets.filter((r) => r.age < 90);
  return events;
}
