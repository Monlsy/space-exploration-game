// Screenshot staging (?shot=1..4): puts the live game into a readable, frozen tableau
// for each planned screenshot. The game itself renders everything — this only sets state.
import { CONFIG } from './config.js';
import { bodyPos } from './world.js';
import { addLog, discover } from './codex.js';

function setShipNear(state, body, dist, angle = -0.6) {
  const pos = bodyPos(body, state.time);
  state.ship.x = pos.x + Math.cos(angle) * (body.radius + dist);
  state.ship.y = pos.y + Math.sin(angle) * (body.radius + dist);
  state.ship.vx = 0;
  state.ship.vy = 0;
  state.ship.angle = Math.atan2(pos.y - state.ship.y, pos.x - state.ship.x);
}

function seedLog(state, lines) {
  lines.forEach(([sol, text]) => addLog(state.log, sol, text));
}

function discoverUpTo(state, n) {
  state.codex.slice(0, n).forEach((e) => discover(state.codex, e.id));
}

function aimCamera(state, wx, wy, zoom) {
  state.camera.x = wx;
  state.camera.y = wy;
  state.camera.zoom = zoom;
}

export function applyShot(state, shot) {
  const w = state.world;
  state.mode = 'playing';
  state.frozen = true;
  state.ship.fuel = 78;
  state.ship.hull = 92;

  if (shot === 1) {
    // Cover: star-chart panorama — ship on a course between worlds, HUD + log live.
    state.sol = 3;
    const p0 = w.planets[0];
    const p1 = w.planets[1];
    setShipNear(state, p0, 190, -0.9);
    state.ship.thrusting = true;
    state.ship.vx = 60; state.ship.vy = -40;
    state.ship.metal = 34; state.ship.data = 18;
    state.navTarget = { body: p1, x: 0, y: 0 };
    discoverUpTo(state, 3);
    p0.scanned = true;
    w.planets[2].scanned = true;
    seedLog(state, [
      [3, 'Vespera scanned: rich metal deposits, thin air, old craters. +4 DATA.'],
      [2, 'Cargo pod recovered: +12 FUEL, +8 METAL, +6 DATA.'],
      [2, 'Waystation K-7 located — derelict, but its holds look intact.'],
      [1, 'Survey launched from the MSV Wayfinder. Aurelia system, eight worlds.'],
    ]);
    const sp = bodyPos(p0, state.time);
    aimCamera(state, (sp.x + CONFIG.star.x) / 2, (sp.y + CONFIG.star.y) / 2, 0.6);
  } else if (shot === 2) {
    // Planet scan view: scan ring mid-sweep, results about to land.
    state.sol = 4;
    const p = w.planets[2];
    // Park Tarn's moon low and the ship to the right, clear of the scan label.
    if (p.moons[0]) p.moons[0].angle = 3.9;
    setShipNear(state, p, 60, 0.5);
    state.scan = { body: p, kind: 'scan', progress: 0.62 };
    state.ship.metal = 21; state.ship.data = 26;
    discoverUpTo(state, 5);
    p.scanned = false;
    w.planets[0].scanned = true;
    w.planets[1].scanned = true;
    seedLog(state, [
      [4, 'Ilyria scanned: one unbroken ocean. Something glints below the waves.'],
      [3, 'Vespera scanned: rich metal deposits, thin air, old craters. +4 DATA.'],
      [3, 'Anomaly B: a repeating signal, recorded whole — +20 DATA.'],
      [2, 'Cargo pod recovered: +12 FUEL, +8 METAL, +6 DATA.'],
    ]);
    const pp = bodyPos(p, state.time);
    aimCamera(state, pp.x, pp.y, 1.15);
  } else if (shot === 3) {
    // Mining / derelict station: beam on the station, yields flowing, panel live.
    state.sol = 5;
    const s = w.stations[0];
    setShipNear(state, s, 70, 0.5);
    s.scanned = true;
    discoverUpTo(state, 7);
    state.scan = { body: s, kind: 'mine', progress: 0 };
    state.ship.metal = 48; state.ship.data = 31;
    state.floaters.push({ x: state.ship.x + 30, y: state.ship.y - 20, text: '+7 METAL', t: 1.4, life: 1.6, color: '#ffd166' });
    state.floaters.push({ x: state.ship.x + 10, y: state.ship.y - 44, text: '+4 DATA', t: 1.0, life: 1.6, color: '#8fe3ff' });
    seedLog(state, [
      [5, 'Waystation K-7 scanned: holds intact — 32 METAL, 24 DATA aboard.'],
      [4, 'Mining Vespera: +18 METAL extracted. Vein running thin.'],
      [4, 'Ilyria scanned: one unbroken ocean. Something glints below the waves.'],
      [3, 'Anomaly B: a repeating signal, recorded whole — +20 DATA.'],
    ]);
    const sp = bodyPos(s, state.time);
    aimCamera(state, sp.x, sp.y, 1.0);
  } else if (shot === 4) {
    // Log + codex screen: the survey nearly complete, codex panel open.
    state.sol = 7;
    const c = w.carrier;
    setShipNear(state, c, 120, 2.4);
    state.codexOpen = true;
    discoverUpTo(state, 10);
    state.ship.metal = 62; state.ship.data = 44;
    state.ship.fuel = 64;
    seedLog(state, [
      [7, 'Halcyon scanned: green to the horizon — a living world. +4 DATA.'],
      [6, 'The Drifting Ark: crew gone, cargo intact — +15 METAL, +10 DATA.'],
      [6, 'Solar storm passed. Radiation levels normal.'],
      [5, 'Waystation K-7 scanned: holds intact — 32 METAL, 24 DATA aboard.'],
      [5, 'Caldera scanned: lava rivers, ash plumes, hot metal near the surface.'],
    ]);
    const cp = bodyPos(c, state.time);
    aimCamera(state, cp.x, cp.y, 0.85);
  }
}
