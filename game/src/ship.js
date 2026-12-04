// The survey ship: thrust physics with drift, fuel burn, hull, and the cargo it carries.
import { CONFIG } from './config.js';

export function createShip(x, y) {
  return {
    x, y,
    vx: 0, vy: 0,
    angle: -Math.PI / 2, // nose up
    fuel: CONFIG.maxFuel,
    hull: CONFIG.maxHull,
    metal: 0,
    data: 0,
    thrusting: false,
    docked: false,
    strandedTimer: 0,
    distance: 0,
  };
}

// Apply thrust in the ship's facing direction (or toward a nav target). Returns fuel used.
export function applyThrust(ship, dt, tx, ty) {
  const mag = Math.hypot(tx, ty);
  if (mag < 0.001 || ship.fuel <= 0) { ship.thrusting = false; return 0; }
  const nx = tx / mag, ny = ty / mag;
  ship.vx += nx * CONFIG.thrustAccel * dt;
  ship.vy += ny * CONFIG.thrustAccel * dt;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > CONFIG.maxSpeed) {
    ship.vx = (ship.vx / speed) * CONFIG.maxSpeed;
    ship.vy = (ship.vy / speed) * CONFIG.maxSpeed;
  }
  ship.angle = Math.atan2(ny, nx);
  ship.thrusting = true;
  const used = CONFIG.thrustFuelPerSec * dt;
  ship.fuel = Math.max(0, ship.fuel - used);
  return used;
}

export function integrateShip(ship, dt) {
  const drag = Math.exp(-CONFIG.drag * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const prevX = ship.x, prevY = ship.y;
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(60, Math.min(CONFIG.worldW - 60, ship.x));
  ship.y = Math.max(60, Math.min(CONFIG.worldH - 60, ship.y));
  ship.distance += Math.hypot(ship.x - prevX, ship.y - prevY);
}

// Soft collision with a solid body: push the ship out, bleed speed, and hurt the hull
// on a hard impact. Returns true when a collision happened.
export function collideWithBody(ship, bx, by, radius) {
  const dx = ship.x - bx, dy = ship.y - by;
  const d = Math.hypot(dx, dy);
  const minD = radius + 10;
  if (d >= minD || d < 0.001) return false;
  const speed = Math.hypot(ship.vx, ship.vy);
  const nx = dx / d, ny = dy / d;
  ship.x = bx + nx * minD;
  ship.y = by + ny * minD;
  // Reflect the inward velocity component, damped.
  const vn = ship.vx * nx + ship.vy * ny;
  if (vn < 0) {
    ship.vx -= 1.6 * vn * nx;
    ship.vy -= 1.6 * vn * ny;
  }
  if (speed > 130) ship.hull = Math.max(0, ship.hull - 4);
  return true;
}
