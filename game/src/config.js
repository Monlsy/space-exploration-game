// STARFALL SURVEY — tuning constants. One place for every number the game balances on.
export const CONFIG = {
  viewW: 1280,
  viewH: 800,
  worldW: 4200,
  worldH: 3200,
  star: { x: 2100, y: 1600, radius: 150 },

  // Ship flight
  thrustAccel: 150,
  maxSpeed: 330,
  drag: 0.22,
  turnRate: 5.2,

  // Resources
  maxFuel: 100,
  maxHull: 100,
  thrustFuelPerSec: 1.15,
  autopilotFuelPerSec: 1.15,
  scanSeconds: 2.4,
  mineRatePerSec: 7,
  dockRefuelPerSec: 45,
  dockRepairPerSec: 9,
  repairMetalPerHull: 12, // 12 hull repaired costs 1 metal

  // Time
  solSeconds: 45,
  stormWarnSeconds: 12,
  stormDurationSeconds: 22,
  stormHullPerSec: 2.2,
  firstStormSol: 2,

  // Interaction
  interactRange: 110,
  carrierDockRange: 130,
  cargoPickupRange: 64,
  anomalyRange: 120,

  // Camera
  zoomMin: 0.5,
  zoomMax: 1.35,
  zoomDefault: 1.0,
};

// Planet archetypes: name pools, look and yields. Yields are what a scan reveals and
// mining extracts (fuel / metal / data). Original names, written for this game.
export const PLANET_TYPES = {
  rocky: { color: '#b08954', dark: '#6e4f2a', label: 'ROCKY WORLD' },
  desert: { color: '#d9a441', dark: '#8a6420', label: 'DESERT WORLD' },
  ocean: { color: '#3f8fd2', dark: '#1d4f80', label: 'OCEAN WORLD' },
  ice: { color: '#bcd8e8', dark: '#5f8296', label: 'ICE WORLD' },
  gas: { color: '#d8b48a', dark: '#8a6a44', label: 'GAS GIANT' },
  volcanic: { color: '#c65a35', dark: '#5e2413', label: 'VOLCANIC WORLD' },
  jungle: { color: '#5da864', dark: '#2c5a31', label: 'JUNGLE WORLD' },
  barren: { color: '#9a938a', dark: '#55504a', label: 'BARREN WORLD' },
};

export const PLANET_NAMES = [
  'Vespera', 'Kestrel', 'Tarn', 'Ilyria', 'Bastion', 'Merrow', 'Caldera', 'Halcyon',
];

export const STATION_NAMES = ['Waystation K-7', 'Derelict Ark “Sable”'];
export const MOON_NAMES = ['Pip', 'Mote', 'Sable Minor'];
