// STARFALL SURVEY — game loop, states and interactions. The ship surveys the Aurelia
// system: fly, scan, mine, log discoveries, manage fuel and hull, complete the codex.
import { CONFIG } from './config.js';
import { generateSystem, bodyPos, allBodies, remainingYield } from './world.js';
import { createShip, applyThrust, integrateShip, collideWithBody } from './ship.js';
import { buildCodex, codexDiscovered, discover, createLog, addLog } from './codex.js';
import { createStormState, updateStorm, investigateAnomaly, collectCargo } from './events.js';
import { createInput, consumePress, endFrame } from './input.js';
import { render, createCamera } from './render.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const shot = Number(params.get('shot') || 0);

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = CONFIG.viewW * dpr;
  canvas.height = CONFIG.viewH * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
fitCanvas();
window.addEventListener('resize', fitCanvas);

const input = createInput(canvas);

function newGame(seedValue) {
  const world = generateSystem(seedValue);
  const carrierPos = bodyPos(world.carrier, 0);
  const ship = createShip(carrierPos.x + 140, carrierPos.y + 60);
  return {
    mode: 'title',
    seed: seedValue,
    world,
    ship,
    codex: buildCodex(world),
    log: createLog(),
    sol: 1,
    solTimer: 0,
    time: 0,
    camera: createCamera(),
    navTarget: null, // {body? , x, y}
    scan: null, // {body, kind: 'scan'|'mine', progress}
    prompt: null,
    storm: createStormState(),
    toasts: [],
    floaters: [],
    codexOpen: false,
    frozen: false,
    victoryShown: false,
    gameoverReason: '',
    stats: { scanned: 0, mined: 0, discoveries: 0 },
    repairAcc: 0,
    mineAcc: 0,
  };
}

let state = newGame(seed);
if (shot >= 1 && shot <= 4) applyShot(state, shot);

// Test hook: the playtest driver reads state and dispatches synthetic input through it.
window.__game = { get state() { return state; }, newGame: (s) => { state = newGame(s); } };

function screenToWorld(sx, sy) {
  const cam = state.camera;
  return {
    x: (sx - CONFIG.viewW / 2) / cam.zoom + cam.x,
    y: (sy - CONFIG.viewH / 2) / cam.zoom + cam.y,
  };
}

function nearestInteractable() {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const b of allBodies(state.world)) {
    if (b.kind === 'anomaly' && b.investigated) continue;
    if (b.kind === 'carrier') continue;
    const pos = bodyPos(b, state.time);
    const d = Math.hypot(ship.x - pos.x, ship.y - pos.y) - b.radius;
    if (d < bestD) { bestD = d; best = { body: b, d }; }
  }
  return bestD < CONFIG.interactRange ? best : null;
}

function nearestCarrier() {
  const pos = bodyPos(state.world.carrier, state.time);
  const d = Math.hypot(state.ship.x - pos.x, state.ship.y - pos.y) - state.world.carrier.radius;
  return d < CONFIG.carrierDockRange ? pos : null;
}

function promptFor() {
  if (state.ship.docked) return null;
  const carrier = nearestCarrier();
  if (carrier) return { label: 'E — DOCK AT MSV WAYFINDER', sub: 'Refuel and repair · costs metal for hull work' };
  const near = nearestInteractable();
  if (!near) return null;
  const b = near.body;
  if (b.kind === 'anomaly') {
    return { label: `E — INVESTIGATE ${b.name.toUpperCase()}`, sub: 'Unknown signal — could be salvage, or trouble' };
  }
  if (!b.scanned) {
    return { label: `E — SCAN ${b.name.toUpperCase()}`, sub: `${b.kind === 'station' ? 'Derelict station' : b.kind === 'moon' ? 'Moon — uncharted' : 'Uncharted world'} · hold position` };
  }
  const left = remainingYield(b);
  if (left > 0) {
    const y = b.yields;
    return {
      label: state.scan && state.scan.kind === 'mine' ? `E — STOP MINING ${b.name.toUpperCase()}` : `E — MINE ${b.name.toUpperCase()}`,
      sub: `Yields left — FUEL ${y.fuel - b.mined.fuel} · METAL ${y.metal - b.mined.metal} · DATA ${y.data - b.mined.data}`,
    };
  }
  return { label: `${b.name.toUpperCase()} — SURVEYED, DEPLETED`, sub: 'Nothing left to take here' };
}

function startScan(body) {
  state.scan = { body, kind: 'scan', progress: 0 };
}

function startMining(body) {
  state.scan = { body, kind: 'mine', progress: 0 };
  state.mineAcc = 0;
}

function finishScan(body) {
  body.scanned = true;
  state.stats.scanned += 1;
  state.ship.data += 4;
  const y = body.yields;
  if (body.kind === 'planet' || body.kind === 'station') {
    const entry = discover(state.codex, body.id);
    if (entry) {
      addLog(state.log, state.sol, `📖 Codex updated: ${entry.title}.`);
      state.toasts.push({ text: `CODEX: ${entry.title.toUpperCase()}`, t: 4 });
    }
  }
  addLog(state.log, state.sol,
    `${body.name} scanned: FUEL ${y.fuel} · METAL ${y.metal} · DATA ${y.data} aboard. +4 DATA.`);
  state.stats.discoveries += 1;
  state.toasts.push({ text: `${body.name.toUpperCase()} SCANNED`, t: 3 });
}

function mineTick(dt) {
  const scan = state.scan;
  if (!scan || scan.kind !== 'mine') return;
  const body = scan.body;
  const totalLeft = remainingYield(body);
  if (totalLeft <= 0) {
    addLog(state.log, state.sol, `${body.name} depleted — vein worked out.`);
    state.scan = null;
    return;
  }
  const rate = CONFIG.mineRatePerSec * dt;
  let take = Math.min(rate, totalLeft);
  // Split the take across the remaining resources in proportion.
  const parts = ['fuel', 'metal', 'data'].filter((k) => body.yields[k] - body.mined[k] > 0);
  const gained = {};
  for (const k of parts) {
    const left = body.yields[k] - body.mined[k];
    const share = Math.min(left, take * (left / totalLeft));
    body.mined[k] += share;
    gained[k] = share;
  }
  const metalGain = gained.metal || 0;
  const fuelGain = gained.fuel || 0;
  const dataGain = gained.data || 0;
  state.ship.metal += metalGain;
  state.ship.data += dataGain;
  state.ship.fuel = Math.min(CONFIG.maxFuel, state.ship.fuel + fuelGain);
  state.stats.mined += metalGain + fuelGain + dataGain;
  state.mineAcc += dt;
  if (state.mineAcc >= 0.8) {
    state.mineAcc = 0;
    const best = metalGain >= fuelGain && metalGain >= dataGain
      ? `+${Math.max(1, Math.round(metalGain * 4))} METAL`
      : fuelGain >= dataGain ? `+${Math.max(1, Math.round(fuelGain * 4))} FUEL` : `+${Math.max(1, Math.round(dataGain * 4))} DATA`;
    state.floaters.push({
      x: state.ship.x + (Math.random() - 0.5) * 30,
      y: state.ship.y - 24,
      text: best, t: 1.4, life: 1.6,
      color: best.includes('METAL') ? '#ffd166' : best.includes('FUEL') ? '#ffb347' : '#8fe3ff',
    });
  }
}

function pressE() {
  const ship = state.ship;
  if (ship.docked) {
    ship.docked = false;
    addLog(state.log, state.sol, 'Undocked from the Wayfinder. Survey continues.');
    return;
  }
  const carrier = nearestCarrier();
  if (carrier) {
    ship.docked = true;
    ship.vx = 0; ship.vy = 0;
    state.navTarget = null;
    state.scan = null;
    addLog(state.log, state.sol, 'Docked at the MSV Wayfinder. Refuelling and repairs under way.');
    return;
  }
  const near = nearestInteractable();
  if (!near) return;
  const b = near.body;
  if (b.kind === 'anomaly') {
    if (!b.investigated) investigateAnomaly(state, b);
    return;
  }
  if (state.scan && state.scan.body === b) {
    state.scan = null; // toggle off
    return;
  }
  if (!b.scanned) startScan(b);
  else if (remainingYield(b) > 0) startMining(b);
  else state.toasts.push({ text: `${b.name.toUpperCase()} IS DEPLETED`, t: 2 });
}

function update(dt) {
  state.time += dt;
  // Sol clock.
  state.solTimer += dt;
  if (state.solTimer >= CONFIG.solSeconds) {
    state.solTimer -= CONFIG.solSeconds;
    state.sol += 1;
  }
  updateStorm(state.storm, state, dt);

  const ship = state.ship;
  const keys = input.keys;
  const thrustDir = { x: 0, y: 0 };
  if (keys.has('w') || keys.has('arrowup')) thrustDir.y -= 1;
  if (keys.has('s') || keys.has('arrowdown')) thrustDir.y += 1;
  if (keys.has('a') || keys.has('arrowleft')) thrustDir.x -= 1;
  if (keys.has('d') || keys.has('arrowright')) thrustDir.x += 1;
  const manual = thrustDir.x !== 0 || thrustDir.y !== 0;

  if (ship.docked) {
    // Refuel continuously; repair in 12-hull chunks paid with 1 metal each.
    ship.fuel = Math.min(CONFIG.maxFuel, ship.fuel + CONFIG.dockRefuelPerSec * dt);
    if (ship.hull < CONFIG.maxHull && ship.metal >= 1) {
      state.repairAcc += dt;
      if (state.repairAcc >= 1) {
        state.repairAcc = 0;
        ship.hull = Math.min(CONFIG.maxHull, ship.hull + CONFIG.repairMetalPerHull);
        ship.metal -= 1;
      }
    }
    if (manual) { ship.docked = false; }
  } else {
    if (manual) {
      state.navTarget = null;
      applyThrust(ship, dt, thrustDir.x, thrustDir.y);
    } else if (state.navTarget) {
      const tgt = state.navTarget.body ? bodyPos(state.navTarget.body, state.time) : state.navTarget;
      const dx = tgt.x - ship.x, dy = tgt.y - ship.y;
      const d = Math.hypot(dx, dy);
      const arrive = state.navTarget.body ? state.navTarget.body.radius + 90 : 30;
      if (d < arrive) {
        state.navTarget = null;
        ship.thrusting = false;
      } else {
        // Ease off as we close in.
        const speed = Math.hypot(ship.vx, ship.vy);
        const want = Math.min(1, d / 220);
        if (speed < CONFIG.maxSpeed * want + 40 || d > 300) {
          applyThrust(ship, dt, dx / d, dy / d);
        } else {
          ship.thrusting = false;
        }
      }
    } else {
      ship.thrusting = false;
    }
    integrateShip(ship, dt);
  }

  // Collisions with solid bodies and the star.
  for (const b of allBodies(state.world)) {
    if (b.kind === 'carrier' || b.kind === 'anomaly') continue;
    const pos = bodyPos(b, state.time);
    if (collideWithBody(ship, pos.x, pos.y, b.radius)) {
      if (Math.hypot(ship.vx, ship.vy) > 130) {
        state.toasts.push({ text: 'HULL IMPACT', t: 1.5 });
      }
    }
  }
  if (collideWithBody(ship, CONFIG.star.x, CONFIG.star.y, CONFIG.star.radius)) {
    ship.hull = Math.max(0, ship.hull - 6 * dt);
  }

  // Cargo pickup on contact.
  for (const pod of state.world.cargo) {
    if (pod.taken) continue;
    pod.x += pod.vx * dt;
    pod.y += pod.vy * dt;
    if (Math.hypot(ship.x - pod.x, ship.y - pod.y) < CONFIG.cargoPickupRange) collectCargo(state, pod);
  }

  // Scan / mining progress: needs the ship to hold position near the body.
  if (state.scan) {
    const body = state.scan.body;
    const pos = bodyPos(body, state.time);
    const d = Math.hypot(ship.x - pos.x, ship.y - pos.y) - body.radius;
    if (d > CONFIG.interactRange + 30) {
      if (state.scan.kind === 'scan') {
        state.scan.progress = Math.max(0, state.scan.progress - dt * 0.5);
        if (state.scan.progress === 0) state.scan = null;
      } else {
        state.scan = null;
      }
    } else if (state.scan.kind === 'scan') {
      state.scan.progress += dt / CONFIG.scanSeconds;
      if (state.scan.progress >= 1) {
        const done = state.scan.body;
        state.scan = null;
        finishScan(done);
      }
    } else {
      mineTick(dt);
    }
  }

  state.prompt = promptFor();

  // Stranded: out of fuel and barely moving.
  if (!ship.docked && ship.fuel <= 0 && Math.hypot(ship.vx, ship.vy) < 6) {
    ship.strandedTimer += dt;
    if (ship.strandedTimer > 8) {
      state.mode = 'gameover';
      state.gameoverReason = 'Out of fuel, adrift between the stars. The Wayfinder never heard the beacon.';
    }
  } else {
    ship.strandedTimer = 0;
  }
  if (ship.hull <= 0) {
    state.mode = 'gameover';
    state.gameoverReason = 'Hull failure. The survey ship came apart over Aurelia.';
  }
  if (codexDiscovered(state.codex) === 12 && !state.victoryShown) {
    state.victoryShown = true;
    state.mode = 'victory';
    addLog(state.log, state.sol, '★ Survey complete — all twelve codex entries filed.');
  }

  // Camera follows the ship.
  const cam = state.camera;
  const tx = ship.x, ty = ship.y;
  cam.x += (tx - cam.x) * Math.min(1, dt * 4);
  cam.y += (ty - cam.y) * Math.min(1, dt * 4);

  // Timers.
  for (const t of state.toasts) t.t -= dt;
  state.toasts = state.toasts.filter((t) => t.t > 0);
  for (const f of state.floaters) f.t -= dt;
  state.floaters = state.floaters.filter((f) => f.t > 0);
}

function handleInput() {
  if (consumePress(input, 'enter') || consumePress(input, 'space') || input.click) {
    if (state.mode === 'title') {
      state.mode = 'playing';
      addLog(state.log, 1, 'Survey launched from the MSV Wayfinder. Aurelia system, eight worlds.');
      input.click = null;
      return;
    }
    if (state.mode === 'victory') {
      state.mode = 'playing';
      input.click = null;
      return;
    }
  }
  if (state.mode === 'gameover' && consumePress(input, 'r')) {
    state = newGame(seed + 1);
    return;
  }
  if (state.mode === 'victory' && consumePress(input, 'r')) {
    state = newGame(seed + 1);
    return;
  }
  if (consumePress(input, 'p') || consumePress(input, 'escape')) {
    if (state.mode === 'playing') state.mode = 'paused';
    else if (state.mode === 'paused') state.mode = 'playing';
  }
  if (state.mode !== 'playing' || state.frozen) return;

  if (consumePress(input, 'tab')) state.codexOpen = !state.codexOpen;
  if (consumePress(input, 'e')) pressE();
  if (consumePress(input, 'rightclick') || consumePress(input, 'x')) state.navTarget = null;
  if (input.wheel !== 0) {
    const cam = state.camera;
    cam.zoom = Math.max(CONFIG.zoomMin, Math.min(CONFIG.zoomMax, cam.zoom * (input.wheel > 0 ? 0.92 : 1.09)));
  }
  if (input.click) {
    const w = screenToWorld(input.mouse.x, input.mouse.y);
    // Clicking a body targets it; empty space sets a point course.
    let target = null;
    for (const b of allBodies(state.world)) {
      const pos = bodyPos(b, state.time);
      if (Math.hypot(w.x - pos.x, w.y - pos.y) < b.radius + 24) { target = b; break; }
    }
    state.navTarget = target ? { body: target, x: 0, y: 0 } : { x: w.x, y: w.y };
    state.ship.docked = false;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleInput();
  if (state.mode === 'playing' && !state.frozen) update(dt);
  else if (state.mode === 'title') state.time += dt;
  render(ctx, state);
  endFrame(input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
