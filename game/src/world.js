// Star system generation: one seeded system — a star, eight planets on orbits, moons,
// two derelict stations, five anomalies, drifting cargo and the home carrier.
// Positions of orbiters are computed from their angle each frame (see bodyPos).
import { CONFIG, PLANET_NAMES, PLANET_TYPES, STATION_NAMES, MOON_NAMES } from './config.js';
import { mulberry32, range, rangeInt, pick, shuffle } from './random.js';

const TYPE_KEYS = ['rocky', 'desert', 'ocean', 'ice', 'gas', 'volcanic', 'jungle', 'barren'];

function planetYield(rng, type) {
  // Every planet holds all three resources in different mixes; gas giants are fuel-rich,
  // rocky worlds metal-rich, ocean/ice worlds hide data caches.
  const base = { fuel: 0, metal: 0, data: 0 };
  if (type === 'gas') { base.fuel = rangeInt(rng, 55, 80); base.metal = rangeInt(rng, 5, 15); base.data = rangeInt(rng, 4, 10); }
  else if (type === 'rocky' || type === 'barren') { base.metal = rangeInt(rng, 45, 70); base.fuel = rangeInt(rng, 10, 25); base.data = rangeInt(rng, 4, 12); }
  else if (type === 'volcanic') { base.metal = rangeInt(rng, 35, 55); base.fuel = rangeInt(rng, 25, 40); base.data = rangeInt(rng, 6, 14); }
  else if (type === 'ocean' || type === 'ice') { base.data = rangeInt(rng, 22, 34); base.fuel = rangeInt(rng, 20, 35); base.metal = rangeInt(rng, 10, 22); }
  else { base.data = rangeInt(rng, 16, 28); base.metal = rangeInt(rng, 20, 35); base.fuel = rangeInt(rng, 15, 30); }
  return base;
}

function planetBlurb(type, name) {
  const lines = {
    rocky: `${name} is a scarred rockball: crater fields, iron ridges, and a thin, cold sky.`,
    desert: `${name} wears dune seas that shift under a pale sun. Old riverbeds, no rivers.`,
    ocean: `${name} is one unbroken ocean under storm cloud. Something glints below the waves.`,
    ice: `${name} is locked in white: pressure ridges, blue crevasses, a frozen sea that sings.`,
    gas: `${name} is a banded giant. Its storms could swallow a carrier whole.`,
    volcanic: `${name} burns at the seams: lava rivers, ash plumes, and hot metal near the surface.`,
    jungle: `${name} is green to the horizon — a living world, loud with unknown biology.`,
    barren: `${name} is dust and silence. The survey drones came back with questions, not answers.`,
  };
  return lines[type];
}

export function generateSystem(seed) {
  const rng = mulberry32(seed);
  const { star } = CONFIG;
  const planets = [];
  const types = shuffle(rng, TYPE_KEYS);
  const orbitRadii = [330, 520, 730, 950, 1180, 1420, 1660, 1900];
  for (let i = 0; i < 8; i++) {
    const type = types[i];
    const radius = type === 'gas' ? rangeInt(rng, 74, 92) : rangeInt(rng, 34, 58);
    const angle = range(rng, 0, Math.PI * 2);
    const speed = (rng() < 0.5 ? 1 : -1) * range(rng, 0.008, 0.02) * (900 / orbitRadii[i]);
    const planet = {
      id: `planet-${i}`,
      kind: 'planet',
      name: PLANET_NAMES[i],
      type,
      orbitR: orbitRadii[i],
      angle,
      angularSpeed: speed,
      radius,
      yields: planetYield(rng, type),
      mined: { fuel: 0, metal: 0, data: 0 },
      scanned: false,
      moons: [],
      blurb: planetBlurb(type, PLANET_NAMES[i]),
      ringed: type === 'gas' && rng() < 0.6,
      seed: rangeInt(rng, 1, 1e9),
    };
    planets.push(planet);
  }

  // Three moons on the first, third and sixth planets.
  const moonHosts = [planets[0], planets[2], planets[5]];
  moonHosts.forEach((host, mi) => {
    const moon = {
      id: `moon-${mi}`,
      kind: 'moon',
      name: MOON_NAMES[mi],
      parent: host,
      orbitR: host.radius + rangeInt(rng, 55, 85),
      angle: range(rng, 0, Math.PI * 2),
      angularSpeed: range(rng, 0.05, 0.11) * (rng() < 0.5 ? 1 : -1),
      radius: rangeInt(rng, 12, 17),
      yields: { fuel: rangeInt(rng, 4, 10), metal: rangeInt(rng, 8, 18), data: rangeInt(rng, 6, 14) },
      mined: { fuel: 0, metal: 0, data: 0 },
      scanned: false,
      blurb: `${MOON_NAMES[mi]} is a quiet moon of ${host.name} — cratered, airless, and full of old impacts worth reading.`,
      seed: rangeInt(rng, 1, 1e9),
    };
    host.moons.push(moon);
  });

  // Two derelict stations parked near the 2nd and 7th planets.
  const stations = [1, 6].map((pi, si) => {
    const host = planets[pi];
    return {
      id: `station-${si}`,
      kind: 'station',
      name: STATION_NAMES[si],
      orbitR: host.orbitR + 130,
      angle: host.angle + 0.9,
      angularSpeed: host.angularSpeed * 0.9,
      radius: 26,
      yields: { fuel: rangeInt(rng, 10, 20), metal: rangeInt(rng, 25, 40), data: rangeInt(rng, 18, 30) },
      mined: { fuel: 0, metal: 0, data: 0 },
      scanned: false,
      blurb: si === 0
        ? 'Waystation K-7 went dark eleven years ago. Its docks are open, its logs are not.'
        : 'The ark “Sable” drifted here with its crew manifest still on the wall — and no crew.',
      seed: rangeInt(rng, 1, 1e9),
    };
  });

  // Five anomalies: signal sources in deep space, marked "?" until scanned.
  const anomalies = [];
  for (let i = 0; i < 5; i++) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, 420, 1950);
    anomalies.push({
      id: `anomaly-${i}`,
      kind: 'anomaly',
      name: `Anomaly ${String.fromCharCode(65 + i)}`,
      x: star.x + Math.cos(a) * r,
      y: star.y + Math.sin(a) * r * 0.8,
      radius: 20,
      scanned: false,
      investigated: false,
      outcome: pick(rng, ['cache', 'signal', 'derelict', 'flare', 'empty']),
      blurb: '',
      seed: rangeInt(rng, 1, 1e9),
    });
  }

  // Four drifting cargo pods, free pickups on contact.
  const cargo = [];
  for (let i = 0; i < 4; i++) {
    const a = range(rng, 0, Math.PI * 2);
    const r = range(rng, 500, 1800);
    cargo.push({
      id: `cargo-${i}`,
      kind: 'cargo',
      name: 'Drifting cargo pod',
      x: star.x + Math.cos(a) * r,
      y: star.y + Math.sin(a) * r * 0.8,
      vx: range(rng, -6, 6),
      vy: range(rng, -6, 6),
      radius: 14,
      contents: { fuel: rangeInt(rng, 6, 14), metal: rangeInt(rng, 6, 14), data: rangeInt(rng, 4, 10) },
      taken: false,
      seed: rangeInt(rng, 1, 1e9),
    });
  }

  // The home carrier, a slow orbit where the ship refuels and repairs.
  const carrier = {
    id: 'carrier',
    kind: 'carrier',
    name: 'MSV Wayfinder',
    orbitR: 640,
    angle: range(rng, 0, Math.PI * 2),
    angularSpeed: 0.011,
    radius: 30,
    scanned: true,
    seed: rangeInt(rng, 1, 1e9),
  };

  // Background starfield (world space) and nebula blobs.
  const starfield = [];
  for (let i = 0; i < 420; i++) {
    starfield.push({
      x: range(rng, 0, CONFIG.worldW), y: range(rng, 0, CONFIG.worldH),
      r: range(rng, 0.6, 2.1), tw: range(rng, 0, Math.PI * 2),
      layer: rangeInt(rng, 0, 2),
    });
  }
  const nebulae = [];
  const nebColors = ['88, 60, 160', '30, 110, 130', '170, 80, 40', '40, 90, 170'];
  for (let i = 0; i < 7; i++) {
    nebulae.push({
      x: range(rng, 200, CONFIG.worldW - 200), y: range(rng, 200, CONFIG.worldH - 200),
      r: range(rng, 320, 640), color: pick(rng, nebColors),
    });
  }

  return { seed, star, planets, stations, anomalies, cargo, carrier, starfield, nebulae };
}

// Current world position of a body (orbiters move; fixed bodies stay put).
export function bodyPos(body, time) {
  if (body.kind === 'moon') {
    const p = bodyPos(body.parent, time);
    const a = body.angle + body.angularSpeed * time;
    return { x: p.x + Math.cos(a) * body.orbitR, y: p.y + Math.sin(a) * body.orbitR };
  }
  if (body.kind === 'planet' || body.kind === 'station' || body.kind === 'carrier') {
    const a = body.angle + body.angularSpeed * time;
    return {
      x: CONFIG.star.x + Math.cos(a) * body.orbitR,
      y: CONFIG.star.y + Math.sin(a) * body.orbitR,
    };
  }
  return { x: body.x, y: body.y };
}

export function allBodies(world) {
  const moons = world.planets.flatMap((p) => p.moons);
  return [...world.planets, ...moons, ...world.stations, ...world.anomalies, world.carrier];
}

export function remainingYield(body) {
  return (body.yields.fuel - body.mined.fuel)
    + (body.yields.metal - body.mined.metal)
    + (body.yields.data - body.mined.data);
}

export function planetTypeInfo(type) {
  return PLANET_TYPES[type];
}
