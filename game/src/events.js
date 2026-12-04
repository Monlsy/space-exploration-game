// Events: solar storms that punish being far from the carrier, anomaly investigations
// with real outcomes, and drifting cargo pickups.
import { CONFIG } from './config.js';
import { addLog, anomalyCodexId, discover } from './codex.js';

export function createStormState() {
  return { active: false, warning: false, timer: 0, nextSol: CONFIG.firstStormSol, warned: false };
}

// Called every frame while playing: schedules and runs solar storms by sol count.
export function updateStorm(storm, state, dt) {
  const { sol } = state;
  if (!storm.active && !storm.warning && sol >= storm.nextSol) {
    storm.warning = true;
    storm.timer = CONFIG.stormWarnSeconds;
    addLog(state.log, sol, '⚠ Solar storm inbound — radiation rising. Dock at the Wayfinder or ride it out.');
    state.toasts.push({ text: 'SOLAR STORM INBOUND', t: 4 });
  }
  if (storm.warning) {
    storm.timer -= dt;
    if (storm.timer <= 0) {
      storm.warning = false;
      storm.active = true;
      storm.timer = CONFIG.stormDurationSeconds;
      addLog(state.log, sol, '☀ Solar storm is here. Hull taking radiation damage — shelter advised.');
    }
  } else if (storm.active) {
    storm.timer -= dt;
    if (!state.ship.docked) {
      state.ship.hull = Math.max(0, state.ship.hull - CONFIG.stormHullPerSec * dt);
    }
    if (storm.timer <= 0) {
      storm.active = false;
      storm.nextSol = sol + 2 + Math.floor(Math.random() * 2);
      addLog(state.log, sol, 'Solar storm passed. Radiation levels normal.');
    }
  }
}

// Investigate an anomaly: one hidden outcome, applied once, logged and (sometimes) filed.
export function investigateAnomaly(state, anomaly) {
  const ship = state.ship;
  anomaly.investigated = true;
  anomaly.scanned = true;
  const outcome = anomaly.outcome;
  let text = '';
  if (outcome === 'cache') {
    ship.metal += 25;
    text = `${anomaly.name}: a sealed supply cache — +25 METAL recovered.`;
  } else if (outcome === 'signal') {
    ship.data += 20;
    text = `${anomaly.name}: a repeating signal, recorded whole — +20 DATA. It is counting something.`;
  } else if (outcome === 'derelict') {
    ship.metal += 15; ship.data += 10;
    text = `${anomaly.name}: a drifting ark, crew gone, cargo intact — +15 METAL, +10 DATA.`;
  } else if (outcome === 'flare') {
    ship.hull = Math.max(0, ship.hull - 12);
    text = `${anomaly.name}: a flare burst as the scan locked on — hull −12. Nothing else here.`;
  } else {
    text = `${anomaly.name}: static, dust, and a cold star. Nothing but the void answering.`;
  }
  addLog(state.log, state.sol, text);
  const codexId = anomalyCodexId(outcome);
  if (codexId) {
    const entry = discover(state.codex, codexId);
    if (entry) {
      addLog(state.log, state.sol, `📖 Codex updated: ${entry.title}.`);
      state.toasts.push({ text: `CODEX: ${entry.title.toUpperCase()}`, t: 4 });
    }
  }
  state.stats.discoveries += 1;
  return text;
}

// Pick up a drifting cargo pod on contact.
export function collectCargo(state, pod) {
  pod.taken = true;
  state.ship.fuel = Math.min(CONFIG.maxFuel, state.ship.fuel + pod.contents.fuel);
  state.ship.metal += pod.contents.metal;
  state.ship.data += pod.contents.data;
  addLog(state.log, state.sol,
    `Cargo pod recovered: +${pod.contents.fuel} FUEL, +${pod.contents.metal} METAL, +${pod.contents.data} DATA.`);
  state.toasts.push({ text: 'CARGO RECOVERED', t: 3 });
}
