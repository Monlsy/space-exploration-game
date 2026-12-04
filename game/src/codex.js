// The survey codex and the discovery log: what the ship has found, and the story it tells.
// Twelve entries complete the survey: eight planets, two stations, two anomaly kinds.
import { allBodies } from './world.js';

export function buildCodex(world) {
  const entries = [];
  for (const p of world.planets) {
    entries.push({ id: p.id, kind: 'planet', title: p.name, sub: p.type.toUpperCase(), blurb: p.blurb, discovered: false });
  }
  for (const s of world.stations) {
    entries.push({ id: s.id, kind: 'station', title: s.name, sub: 'DERELICT STATION', blurb: s.blurb, discovered: false });
  }
  entries.push({
    id: 'anomaly-signal', kind: 'anomaly', title: 'The Signal', sub: 'ANOMALY',
    blurb: 'A repeating signal from deep space — not a beacon, not a voice. Something counting.',
    discovered: false,
  });
  entries.push({
    id: 'anomaly-derelict', kind: 'anomaly', title: 'The Drifting Ark', sub: 'ANOMALY',
    blurb: 'A hull with no drive and no crew, holding cargo nobody came back for.',
    discovered: false,
  });
  return entries;
}

export function codexDiscovered(codex) {
  return codex.filter((e) => e.discovered).length;
}

export function discover(codex, id) {
  const entry = codex.find((e) => e.id === id);
  if (entry && !entry.discovered) {
    entry.discovered = true;
    return entry;
  }
  return null;
}

// Anomaly investigation maps its hidden outcome onto a codex entry.
export function anomalyCodexId(outcome) {
  if (outcome === 'signal') return 'anomaly-signal';
  if (outcome === 'derelict') return 'anomaly-derelict';
  return null;
}

export function createLog() {
  return [];
}

export function addLog(log, sol, text) {
  log.unshift({ sol, text });
  if (log.length > 40) log.length = 40;
}

export function markBodyScanned(world, body) {
  body.scanned = true;
}
