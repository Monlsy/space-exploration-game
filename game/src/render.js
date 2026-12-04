// All canvas drawing: the star system, the ship, the HUD, the log, the codex panel and
// every screen of the game. One canvas, one visual language — deep space, amber HUD.
import { CONFIG, PLANET_TYPES } from './config.js';
import { bodyPos, remainingYield } from './world.js';
import { codexDiscovered } from './codex.js';

const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const MONO = '"Cascadia Code", "SF Mono", Consolas, monospace';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(8, 14, 26, ${alpha})`;
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 180, 255, 0.28)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, fill, bg = 'rgba(255,255,255,0.14)') {
  ctx.fillStyle = bg;
  rr(ctx, x, y, w, h, 3);
  ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    rr(ctx, x, y, Math.max(4, w * Math.min(1, frac)), h, 3);
    ctx.fill();
  }
}

function text(ctx, s, x, y, { size = 13, color = '#dfe9f5', font = FONT, align = 'left', weight = '' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

export function createCamera() {
  return { x: CONFIG.star.x, y: CONFIG.star.y, zoom: CONFIG.zoomDefault };
}

function toScreen(cam, wx, wy) {
  return {
    x: (wx - cam.x) * cam.zoom + CONFIG.viewW / 2,
    y: (wy - cam.y) * cam.zoom + CONFIG.viewH / 2,
  };
}

function drawStarfield(ctx, state, cam) {
  // Parallax: far stars move slower than the camera.
  const t = state.time;
  for (const s of state.world.starfield) {
    const px = (((s.x - cam.x * (0.25 + s.layer * 0.2)) % CONFIG.worldW) + CONFIG.worldW) % CONFIG.worldW;
    const py = (((s.y - cam.y * (0.25 + s.layer * 0.2)) % CONFIG.worldH) + CONFIG.worldH) % CONFIG.worldH;
    const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.4 + s.tw)) * (1 - s.layer * 0.22);
    ctx.fillStyle = `rgba(220, 232, 255, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(px, py, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNebulae(ctx, state, cam) {
  for (const n of state.world.nebulae) {
    const p = toScreen(cam, n.x, n.y);
    const r = n.r * cam.zoom;
    if (p.x < -r || p.x > CONFIG.viewW + r || p.y < -r || p.y > CONFIG.viewH + r) continue;
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    g.addColorStop(0, `rgba(${n.color}, 0.16)`);
    g.addColorStop(1, `rgba(${n.color}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStar(ctx, state, cam) {
  const { star } = CONFIG;
  const p = toScreen(cam, star.x, star.y);
  const r = star.radius * cam.zoom;
  const pulse = 1 + 0.02 * Math.sin(state.time * 0.8);
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r * 3.2);
  glow.addColorStop(0, 'rgba(255, 190, 90, 0.5)');
  glow.addColorStop(0.35, 'rgba(255, 140, 50, 0.18)');
  glow.addColorStop(1, 'rgba(255, 140, 50, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.1, p.x, p.y, r * pulse);
  body.addColorStop(0, '#fff3c4');
  body.addColorStop(0.5, '#ffc46b');
  body.addColorStop(1, '#e86a1e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * pulse, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'AURELIA PRIME', p.x, p.y + r + 20, { size: 12, color: '#ffd9a0', align: 'center', weight: '600' });
}

function drawOrbitRings(ctx, cam) {
  ctx.strokeStyle = 'rgba(140, 180, 255, 0.10)';
  ctx.lineWidth = 1;
  for (const r of [330, 520, 730, 950, 1180, 1420, 1660, 1900]) {
    const p = toScreen(cam, CONFIG.star.x, CONFIG.star.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * cam.zoom, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function planetGradient(ctx, x, y, r, type, seed) {
  const info = PLANET_TYPES[type];
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, lighten(info.color));
  g.addColorStop(0.55, info.color);
  g.addColorStop(1, info.dark);
  return g;
}

function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 70);
  const g = Math.min(255, ((n >> 8) & 255) + 70);
  const b = Math.min(255, (n & 255) + 70);
  return `rgb(${r},${g},${b})`;
}

function drawPlanet(ctx, p, x, y, r, state) {
  ctx.fillStyle = planetGradient(ctx, x, y, r, p.type, p.seed);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  // Gas giants get bands; rocky worlds get craters; ocean worlds get cloud swirls.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (p.type === 'gas') {
    for (let i = -2; i <= 2; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(60,30,10,0.20)';
      ctx.fillRect(x - r, y + i * r * 0.42 - r * 0.12, r * 2, r * 0.24);
    }
  } else if (p.type === 'rocky' || p.type === 'barren' || p.type === 'ice') {
    const rng = mulberryLite(p.seed);
    for (let i = 0; i < 7; i++) {
      const cx = x + (rng() - 0.5) * r * 1.4;
      const cy = y + (rng() - 0.5) * r * 1.4;
      const cr = r * (0.08 + rng() * 0.12);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.type === 'ocean') {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = r * 0.1;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(x, y + (i - 1) * r * 0.5, r * 0.75, 0.3 + i, 2.4 + i);
      ctx.stroke();
    }
  }
  // Night side shading.
  const shade = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  shade.addColorStop(0, 'rgba(255,255,255,0.10)');
  shade.addColorStop(0.6, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  if (p.ringed) {
    ctx.strokeStyle = 'rgba(220, 200, 160, 0.55)';
    ctx.lineWidth = Math.max(2, r * 0.08);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.7, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
}

// Tiny deterministic rng for crater placement (no import cycle with random.js needed).
function mulberryLite(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawStation(ctx, s, x, y, r, state) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(state.time * 0.3 + s.seed) * 0.08);
  ctx.fillStyle = '#8b98a8';
  ctx.fillRect(-r, -6, r * 2, 12);
  ctx.fillStyle = '#5a6675';
  ctx.fillRect(-r * 0.5, -r * 0.7, r, r * 1.4);
  ctx.fillStyle = '#c8d2de';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = s.scanned ? '#ffb347' : '#ff5a4e';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(200,210,222,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-r, -6); ctx.lineTo(-r - 10, -14); ctx.moveTo(r, -6); ctx.lineTo(r + 10, -14); ctx.stroke();
  ctx.restore();
}

function drawCarrier(ctx, c, x, y, r, state) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(state.time * 0.2) * 0.05);
  ctx.fillStyle = '#aeb9c9';
  ctx.beginPath();
  ctx.moveTo(-r * 1.4, 0); ctx.lineTo(-r * 0.4, -r * 0.55); ctx.lineTo(r * 1.1, -r * 0.3);
  ctx.lineTo(r * 1.4, 0); ctx.lineTo(r * 1.1, r * 0.3); ctx.lineTo(-r * 0.4, r * 0.55);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3f6fb5';
  ctx.fillRect(-r * 0.5, -r * 0.18, r * 0.9, r * 0.36);
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(r * 0.55, 0, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Docking beacon ring.
  ctx.strokeStyle = `rgba(90, 220, 140, ${0.4 + 0.3 * Math.sin(state.time * 3)})`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath(); ctx.arc(x, y, r + 22, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
}

function drawAnomaly(ctx, a, x, y, r, state) {
  const pulse = 0.5 + 0.5 * Math.sin(state.time * 2.4 + a.seed);
  ctx.strokeStyle = `rgba(190, 120, 255, ${0.5 + 0.4 * pulse})`;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r + 6 + pulse * 5, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#c98bff';
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
  text(ctx, '?', x, y - r - 10, { size: 16, color: '#d9a7ff', align: 'center', weight: '700' });
}

function drawCargo(ctx, pod, x, y, state) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(state.time * 0.5 + pod.seed) * 0.2);
  ctx.fillStyle = '#d8a03c';
  rr(ctx, -11, -8, 22, 16, 3);
  ctx.fill();
  ctx.fillStyle = '#7a5514';
  ctx.fillRect(-11, -2, 22, 3);
  ctx.restore();
  ctx.fillStyle = `rgba(255, 210, 110, ${0.5 + 0.4 * Math.sin(state.time * 3 + pod.seed)})`;
  ctx.beginPath(); ctx.arc(x, y - 16, 2.5, 0, Math.PI * 2); ctx.fill();
}

function drawBodies(ctx, state, cam) {
  const w = state.world;
  const t = state.time;
  // Planets (with moons), stations, carrier, anomalies, cargo.
  for (const p of w.planets) {
    const pos = bodyPos(p, t);
    const s = toScreen(cam, pos.x, pos.y);
    const r = p.radius * cam.zoom;
    if (s.x < -r - 80 || s.x > CONFIG.viewW + r + 80 || s.y < -r - 80 || s.y > CONFIG.viewH + r + 80) {
      // Still draw moons? No — off-screen, skip the whole planet.
      continue;
    }
    drawPlanet(ctx, p, s.x, s.y, r, state);
    // While a scan runs on this body, hide its UNSCANNED tag — the ring says it all.
    labelBody(ctx, s.x, s.y, r, p.name, p.scanned || (state.scan && state.scan.body === p), cam.zoom);
    if (p.scanned && remainingYield(p) > 0) {
      text(ctx, `⛏ ${remainingYield(p)}`, s.x, s.y + r + 32, { size: 11, color: '#9fd6a8', align: 'center', font: MONO });
    }
    for (const m of p.moons) {
      const mp = bodyPos(m, t);
      const ms = toScreen(cam, mp.x, mp.y);
      const mr = m.radius * cam.zoom;
      ctx.fillStyle = '#b9c2cc';
      ctx.beginPath(); ctx.arc(ms.x, ms.y, mr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath(); ctx.arc(ms.x - mr * 0.3, ms.y - mr * 0.3, mr * 0.4, 0, Math.PI * 2); ctx.fill();
      labelBody(ctx, ms.x, ms.y, mr, m.name, m.scanned, cam.zoom, true);
    }
  }
  for (const s of w.stations) {
    const pos = bodyPos(s, t);
    const sp = toScreen(cam, pos.x, pos.y);
    drawStation(ctx, s, sp.x, sp.y, s.radius * cam.zoom, state);
    labelBody(ctx, sp.x, sp.y, s.radius * cam.zoom, s.name, s.scanned, cam.zoom);
  }
  const cp = bodyPos(w.carrier, t);
  const cs = toScreen(cam, cp.x, cp.y);
  drawCarrier(ctx, w.carrier, cs.x, cs.y, w.carrier.radius * cam.zoom, state);
  labelBody(ctx, cs.x, cs.y, w.carrier.radius * cam.zoom, 'MSV WAYFINDER — HOME', true, cam.zoom);
  for (const a of w.anomalies) {
    if (a.investigated) continue;
    const ap = toScreen(cam, a.x, a.y);
    drawAnomaly(ctx, a, ap.x, ap.y, a.radius * cam.zoom, state);
    labelBody(ctx, ap.x, ap.y, a.radius * cam.zoom, a.name, false, cam.zoom);
  }
  for (const pod of w.cargo) {
    if (pod.taken) continue;
    const pp = toScreen(cam, pod.x, pod.y);
    drawCargo(ctx, pod, pp.x, pp.y, state);
  }
}

function labelBody(ctx, x, y, r, name, scanned, zoom, small = false) {
  if (zoom < 0.62 && !small) return;
  const size = small ? 10 : 12;
  text(ctx, name.toUpperCase(), x, y + r + 16, { size, color: scanned ? '#cfe3ff' : '#8fa8c8', align: 'center', weight: '600' });
  if (!scanned) {
    text(ctx, 'UNSCANNED', x, y + r + 30, { size: 9, color: '#7d94b5', align: 'center', font: MONO });
  }
}

function drawShip(ctx, state, cam) {
  const ship = state.ship;
  const p = toScreen(cam, ship.x, ship.y);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  // Engine flame.
  if (ship.thrusting && !ship.docked) {
    const flick = 10 + Math.random() * 8;
    const g = ctx.createLinearGradient(-10, 0, -10 - flick - 12, 0);
    g.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    g.addColorStop(1, 'rgba(255, 90, 30, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-10, -5); ctx.lineTo(-10 - flick - 10, 0); ctx.lineTo(-10, 5);
    ctx.closePath(); ctx.fill();
  }
  // Hull: a sleek survey dart.
  ctx.fillStyle = '#dfe8f2';
  ctx.beginPath();
  ctx.moveTo(16, 0); ctx.lineTo(-10, -9); ctx.lineTo(-5, 0); ctx.lineTo(-10, 9);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3f6fb5';
  ctx.beginPath(); ctx.arc(4, 0, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(6, 0, 2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Nav target line + reticle.
  if (state.navTarget) {
    const tp = toScreen(cam, state.navTarget.x, state.navTarget.y);
    ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 6]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(tp.x, tp.y, 10, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(tp.x - 15, tp.y); ctx.lineTo(tp.x - 6, tp.y);
    ctx.moveTo(tp.x + 6, tp.y); ctx.lineTo(tp.x + 15, tp.y);
    ctx.moveTo(tp.x, tp.y - 15); ctx.lineTo(tp.x, tp.y - 6);
    ctx.moveTo(tp.x, tp.y + 6); ctx.lineTo(tp.x, tp.y + 15);
    ctx.stroke();
  }
}

function drawScanAndMine(ctx, state, cam) {
  const scan = state.scan;
  if (!scan) return;
  const pos = bodyPos(scan.body, state.time);
  const p = toScreen(cam, pos.x, pos.y);
  const r = (scan.body.radius + 26) * cam.zoom;
  if (scan.kind === 'scan') {
    const a0 = -Math.PI / 2;
    ctx.strokeStyle = 'rgba(90, 220, 255, 0.25)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#5adcff';
    ctx.beginPath(); ctx.arc(p.x, p.y, r, a0, a0 + Math.PI * 2 * scan.progress); ctx.stroke();
    text(ctx, `SCANNING ${scan.body.name.toUpperCase()} — ${Math.round(scan.progress * 100)}%`, p.x, p.y - r - 30,
      { size: 12, color: '#8fe3ff', align: 'center', weight: '600', font: MONO });
  } else {
    // Mining beam + sparks.
    const shipP = toScreen(cam, state.ship.x, state.ship.y);
    ctx.strokeStyle = 'rgba(255, 190, 80, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(shipP.x, shipP.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 220, 140, 0.5)';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(shipP.x, shipP.y); ctx.lineTo(p.x, p.y); ctx.stroke();
    const rng = mulberryLite(Math.floor(state.time * 20) + scan.body.seed);
    for (let i = 0; i < 6; i++) {
      const f = rng();
      const sx = shipP.x + (p.x - shipP.x) * f + (rng() - 0.5) * 14;
      const sy = shipP.y + (p.y - shipP.y) * f + (rng() - 0.5) * 14;
      ctx.fillStyle = 'rgba(255, 210, 110, 0.9)';
      ctx.fillRect(sx, sy, 3, 3);
    }
    text(ctx, `MINING ${scan.body.name.toUpperCase()} — ${remainingYield(scan.body)} LEFT`, p.x, p.y - r - 30,
      { size: 12, color: '#ffd166', align: 'center', weight: '600', font: MONO });
  }
}

function drawFloaters(ctx, state, cam) {
  for (const f of state.floaters) {
    const p = toScreen(cam, f.x, f.y - (1 - f.t / f.life) * 30);
    ctx.globalAlpha = Math.max(0, f.t / f.life);
    text(ctx, f.text, p.x, p.y, { size: 13, color: f.color, align: 'center', weight: '700', font: MONO });
    ctx.globalAlpha = 1;
  }
}

function drawHud(ctx, state) {
  const ship = state.ship;
  const W = CONFIG.viewW;
  // Top bar.
  panel(ctx, 12, 10, W - 24, 54, 0.78);
  text(ctx, 'STARFALL SURVEY', 26, 30, { size: 15, color: '#ffd166', weight: '800' });
  // Fuel + hull gauges.
  text(ctx, 'FUEL', 210, 30, { size: 11, color: '#c8d6e8', font: MONO, weight: '700' });
  bar(ctx, 250, 20, 150, 12, ship.fuel / CONFIG.maxFuel, ship.fuel < 25 ? '#ff6a4e' : '#ffb347');
  text(ctx, `${Math.round(ship.fuel)}`, 406, 31, { size: 12, color: '#ffe1b0', font: MONO });
  text(ctx, 'HULL', 450, 30, { size: 11, color: '#c8d6e8', font: MONO, weight: '700' });
  bar(ctx, 490, 20, 150, 12, ship.hull / CONFIG.maxHull, ship.hull < 30 ? '#ff6a4e' : '#7ddc8a');
  text(ctx, `${Math.round(ship.hull)}`, 646, 31, { size: 12, color: '#c9f0d2', font: MONO });
  // Resources.
  text(ctx, `⬡ METAL ${ship.metal}`, 700, 31, { size: 13, color: '#dfe9f5', font: MONO, weight: '700' });
  text(ctx, `◈ DATA ${ship.data}`, 830, 31, { size: 13, color: '#dfe9f5', font: MONO, weight: '700' });
  const found = codexDiscovered(state.codex);
  text(ctx, `CODEX ${found}/12`, 950, 31, { size: 13, color: found === 12 ? '#7ddc8a' : '#8fe3ff', font: MONO, weight: '700' });
  bar(ctx, 950, 40, 130, 6, found / 12, '#8fe3ff');
  // Objective line (carries the sol counter, so the top row stays clean).
  const next = state.codex.find((e) => !e.discovered);
  text(ctx, found === 12 ? `SOL ${state.sol} · ✓ SURVEY COMPLETE — return to the Wayfinder, surveyor.`
    : `SOL ${state.sol} · OBJECTIVE: scan ${next ? next.title : 'the system'} — ${12 - found} codex ${12 - found === 1 ? 'entry' : 'entries'} left`,
    26, 52, { size: 11, color: '#9fb6d4', font: MONO });
  // Zoom + controls hint.
  text(ctx, 'WASD thrust · CLICK navigate · E scan/mine · TAB codex · wheel zoom', W - 26, 52,
    { size: 11, color: '#7d94b5', align: 'right', font: MONO });

  drawMinimap(ctx, state);
  drawLogPanel(ctx, state);
  drawPrompt(ctx, state);
  drawToasts(ctx, state);
  if (state.storm.warning || state.storm.active) drawStormBanner(ctx, state);
  if (state.ship.docked) drawDockPanel(ctx, state);
  if (state.codexOpen) drawCodexPanel(ctx, state);
}

function drawMinimap(ctx, state) {
  const x = CONFIG.viewW - 196, y = 76, w = 184, h = 138;
  panel(ctx, x, y, w, h, 0.72);
  text(ctx, 'STAR CHART', x + 10, y + 16, { size: 10, color: '#9fb6d4', font: MONO, weight: '700' });
  const sx = (wx) => x + 8 + (wx / CONFIG.worldW) * (w - 16);
  const sy = (wy) => y + 24 + (wy / CONFIG.worldH) * (h - 32);
  ctx.fillStyle = '#ffc46b';
  ctx.beginPath(); ctx.arc(sx(CONFIG.star.x), sy(CONFIG.star.y), 5, 0, Math.PI * 2); ctx.fill();
  for (const p of state.world.planets) {
    const pos = bodyPos(p, state.time);
    ctx.fillStyle = p.scanned ? '#8fe3ff' : '#5a7ba6';
    ctx.beginPath(); ctx.arc(sx(pos.x), sy(pos.y), p.scanned ? 3.5 : 3, 0, Math.PI * 2); ctx.fill();
  }
  for (const a of state.world.anomalies) {
    if (a.investigated) continue;
    ctx.fillStyle = '#c98bff';
    ctx.beginPath(); ctx.arc(sx(a.x), sy(a.y), 2.5, 0, Math.PI * 2); ctx.fill();
  }
  const cp = bodyPos(state.world.carrier, state.time);
  ctx.fillStyle = '#7ddc8a';
  ctx.fillRect(sx(cp.x) - 3, sy(cp.y) - 3, 6, 6);
  const ship = state.ship;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(sx(ship.x), sy(ship.y), 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath(); ctx.arc(sx(ship.x), sy(ship.y), 6, 0, Math.PI * 2); ctx.stroke();
}

function drawLogPanel(ctx, state) {
  const x = 12, y = CONFIG.viewH - 178, w = 430, h = 166;
  panel(ctx, x, y, w, h, 0.78);
  text(ctx, '▤ DISCOVERY LOG', x + 12, y + 20, { size: 11, color: '#ffd166', font: MONO, weight: '700' });
  const entries = state.log.slice(0, 5);
  if (entries.length === 0) {
    text(ctx, 'No discoveries yet. Fly to a planet and press E to scan.', x + 12, y + 46,
      { size: 12, color: '#8fa8c8' });
  }
  entries.forEach((e, i) => {
    const yy = y + 44 + i * 24;
    text(ctx, `SOL ${e.sol}`, x + 12, yy, { size: 11, color: '#7d94b5', font: MONO });
    truncateText(ctx, e.text, x + 62, yy, w - 76, 11.5, '#dfe9f5');
  });
}

// One line, cut with an ellipsis when it does not fit — log rows never collide.
function truncateText(ctx, s, x, y, maxW, size, color) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  let out = s;
  while (out.length > 1 && ctx.measureText(out).width > maxW) out = out.slice(0, -1);
  if (out.length < s.length) out = out.slice(0, -1).trimEnd() + '…';
  ctx.fillText(out, x, y);
}

function drawPrompt(ctx, state) {
  const p = state.prompt;
  if (!p || state.ship.docked) return;
  const W = CONFIG.viewW;
  const label = p.label;
  ctx.font = `700 14px ${MONO}`;
  const w = ctx.measureText(label).width + 36;
  const x = (W - w) / 2, y = CONFIG.viewH - 52;
  panel(ctx, x, y, w, 34, 0.85);
  text(ctx, label, W / 2, y + 22, { size: 14, color: '#ffd166', align: 'center', font: MONO, weight: '700' });
  if (p.sub) {
    text(ctx, p.sub, W / 2, y + 48, { size: 11, color: '#9fb6d4', align: 'center', font: MONO });
  }
}

function drawToasts(ctx, state) {
  state.toasts.forEach((t, i) => {
    const a = Math.min(1, t.t);
    ctx.globalAlpha = a;
    text(ctx, t.text, CONFIG.viewW / 2, 92 + i * 26, { size: 14, color: '#ffd166', align: 'center', weight: '800', font: MONO });
    ctx.globalAlpha = 1;
  });
}

function drawStormBanner(ctx, state) {
  const W = CONFIG.viewW;
  if (state.storm.warning) {
    text(ctx, `⚠ SOLAR STORM IN ${Math.ceil(state.storm.timer)}s — DOCK AT THE WAYFINDER`, W / 2, 120,
      { size: 15, color: '#ffb347', align: 'center', weight: '800', font: MONO });
  } else {
    const g = ctx.createRadialGradient(W / 2, CONFIG.viewH / 2, 200, W / 2, CONFIG.viewH / 2, 700);
    g.addColorStop(0, 'rgba(255,80,30,0)');
    g.addColorStop(1, 'rgba(255,80,30,0.16)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, CONFIG.viewH);
    text(ctx, '☀ SOLAR STORM — HULL TAKING DAMAGE', W / 2, 120,
      { size: 15, color: '#ff6a4e', align: 'center', weight: '800', font: MONO });
  }
}

function drawDockPanel(ctx, state) {
  const W = CONFIG.viewW;
  const w = 460, x = (W - w) / 2, y = CONFIG.viewH - 190;
  panel(ctx, x, y, w, 118, 0.88);
  text(ctx, '⬢ DOCKED — MSV WAYFINDER', x + 18, y + 26, { size: 13, color: '#7ddc8a', font: MONO, weight: '800' });
  text(ctx, `Refuelling… FUEL ${Math.round(state.ship.fuel)} / ${CONFIG.maxFuel}`, x + 18, y + 52,
    { size: 12, color: '#dfe9f5', font: MONO });
  bar(ctx, x + 18, y + 62, w - 36, 10, state.ship.fuel / CONFIG.maxFuel, '#ffb347');
  const repairNote = state.ship.hull < CONFIG.maxHull
    ? (state.ship.metal > 0 ? `Repairing hull with metal… HULL ${Math.round(state.ship.hull)} (1 metal = 12 hull)` : `HULL ${Math.round(state.ship.hull)} — no metal aboard to repair with`)
    : `Hull at full strength.`;
  text(ctx, repairNote, x + 18, y + 94, { size: 12, color: '#dfe9f5', font: MONO });
  text(ctx, 'Press E or thrust to undock', x + 18, y + 112, { size: 11, color: '#9fb6d4', font: MONO });
}

function drawCodexPanel(ctx, state) {
  const W = CONFIG.viewW, H = CONFIG.viewH;
  const w = 520, h = 680, x = W - w - 16, y = (H - h) / 2;
  ctx.fillStyle = 'rgba(4, 8, 16, 0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, x, y, w, h, 0.95);
  text(ctx, '✦ SURVEY CODEX', x + 20, y + 32, { size: 16, color: '#ffd166', weight: '800' });
  const found = codexDiscovered(state.codex);
  text(ctx, `${found} / 12 ENTRIES — ${found === 12 ? 'SURVEY COMPLETE' : 'KEEP EXPLORING'}`, x + 20, y + 54,
    { size: 12, color: '#8fe3ff', font: MONO });
  bar(ctx, x + 20, y + 64, w - 40, 8, found / 12, '#8fe3ff');
  let yy = y + 100;
  for (const e of state.codex) {
    const rowH = e.discovered ? 46 : 28;
    if (e.discovered) {
      text(ctx, `✓ ${e.title}`, x + 20, yy, { size: 13, color: '#dfe9f5', weight: '700' });
      text(ctx, e.sub, x + 20, yy + 15, { size: 10, color: '#7d94b5', font: MONO });
      truncateText(ctx, e.blurb, x + 20, yy + 32, w - 40, 12, '#9fb6d4');
    } else {
      text(ctx, `?  ${e.title} — ${e.sub}`, x + 20, yy, { size: 13, color: '#5a6f8c', weight: '600' });
    }
    ctx.strokeStyle = 'rgba(120,180,255,0.12)';
    ctx.beginPath(); ctx.moveTo(x + 20, yy + rowH - 8); ctx.lineTo(x + w - 20, yy + rowH - 8); ctx.stroke();
    yy += rowH;
  }
  text(ctx, 'TAB to close', x + w - 20, y + h - 16, { size: 11, color: '#7d94b5', align: 'right', font: MONO });
}

function drawTitle(ctx, state) {
  const W = CONFIG.viewW, H = CONFIG.viewH;
  // Dim the live starfield behind the title.
  ctx.fillStyle = 'rgba(4, 8, 18, 0.55)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'S T A R F A L L', W / 2, 250, { size: 64, color: '#f4f8ff', align: 'center', weight: '900' });
  text(ctx, 'S U R V E Y', W / 2, 310, { size: 64, color: '#ffd166', align: 'center', weight: '900' });
  text(ctx, 'A deep-space survey expedition · one ship, one star system, twelve discoveries',
    W / 2, 348, { size: 15, color: '#9fb6d4', align: 'center' });
  const w = 560, x = (W - w) / 2, y = 400;
  panel(ctx, x, y, w, 190, 0.85);
  const lines = [
    'WASD / ARROWS — thrust      MOUSE CLICK — set a nav course',
    'E — scan · mine · dock      TAB — survey codex',
    'WHEEL — zoom the star chart      P — pause',
    '',
    'Scan every world, mine fuel, metal and data,',
    'log what you find — and be back at the Wayfinder',
    'before your fuel or your hull gives out.',
  ];
  lines.forEach((ln, i) => {
    text(ctx, ln, W / 2, y + 32 + i * 22, { size: 13, color: i < 3 ? '#dfe9f5' : '#9fb6d4', align: 'center', font: i < 3 ? MONO : FONT });
  });
  const blink = 0.55 + 0.45 * Math.sin(state.time * 3);
  ctx.globalAlpha = blink;
  text(ctx, 'CLICK OR PRESS ENTER TO LAUNCH', W / 2, 650, { size: 18, color: '#ffd166', align: 'center', weight: '800', font: MONO });
  ctx.globalAlpha = 1;
  text(ctx, 'Survey the Aurelia system · complete the 12-entry codex · survive the storms',
    W / 2, 690, { size: 12, color: '#7d94b5', align: 'center', font: MONO });
}

function drawCenterOverlay(ctx, state, title, titleColor, lines, hint) {
  const W = CONFIG.viewW, H = CONFIG.viewH;
  ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, title, W / 2, 250, { size: 52, color: titleColor, align: 'center', weight: '900' });
  lines.forEach((ln, i) => {
    text(ctx, ln, W / 2, 320 + i * 30, { size: 16, color: '#dfe9f5', align: 'center' });
  });
  text(ctx, hint, W / 2, 320 + lines.length * 30 + 40, { size: 14, color: '#ffd166', align: 'center', weight: '700', font: MONO });
}

export function render(ctx, state) {
  const W = CONFIG.viewW, H = CONFIG.viewH;
  // Deep space backdrop.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#050914');
  bg.addColorStop(0.6, '#0a1024');
  bg.addColorStop(1, '#04060d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const cam = state.camera;
  drawStarfield(ctx, state, cam);
  drawNebulae(ctx, state, cam);
  drawOrbitRings(ctx, cam);
  drawStar(ctx, state, cam);
  drawBodies(ctx, state, cam);
  drawScanAndMine(ctx, state, cam);
  if (state.mode !== 'title') drawShip(ctx, state, cam);
  drawFloaters(ctx, state, cam);

  if (state.mode === 'title') {
    drawTitle(ctx, state);
  } else if (state.mode === 'paused') {
    drawHud(ctx, state);
    drawCenterOverlay(ctx, state, 'PAUSED', '#dfe9f5',
      ['The survey waits. The stars are patient.'], 'Press P or ENTER to resume');
  } else if (state.mode === 'gameover') {
    drawHud(ctx, state);
    drawCenterOverlay(ctx, state, 'SIGNAL LOST', '#ff6a4e',
      [state.gameoverReason || 'The survey ship is gone.',
        `Sol ${state.sol} · ${codexDiscovered(state.codex)}/12 codex · ${Math.round(state.ship.distance / 100) / 10}k km flown`],
      'Press R to fly again');
  } else if (state.mode === 'victory') {
    drawHud(ctx, state);
    drawCenterOverlay(ctx, state, 'SURVEY COMPLETE', '#7ddc8a',
      ['All twelve codex entries filed. The Aurelia system is charted.',
        `Sol ${state.sol} · ${shipSummary(state)}`],
      'Press ENTER to keep exploring · R to fly again');
  } else {
    drawHud(ctx, state);
  }
}

function shipSummary(state) {
  const s = state.ship;
  return `${s.metal} metal · ${s.data} data banked · ${Math.round(s.distance / 100) / 10}k km flown`;
}
