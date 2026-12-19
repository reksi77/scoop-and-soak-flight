// The canyon valley the bomber flies over: heightfield, river, three scoop
// lakes, pine forest, airstrip, village and lookout tower. Everything is a
// pure function of world coordinates (x east, z north, metres), so the same
// valley renders identically every run and screenshots are deterministic.

export const LAKES = [
  { name: 'Mirror Lake', x: -260, z: 420, rx: 300, rz: 430 },
  { name: 'Heron Lake', x: 330, z: 1750, rx: 260, rz: 380 },
  { name: 'Ember Lake', x: -320, z: 3050, rx: 290, rz: 410 },
];
export const RUNWAY = { x: -680, z: 150, halfWidth: 34, halfLength: 340, headingDeg: 0 };
export const VILLAGE = { x: 520, z: 2250 };
export const LOOKOUT = { x: -620, z: 1280 };
export const WORLD = { minX: -1500, maxX: 1500, minZ: -1600, maxZ: 4200 };

function smoothstep(edge0, edge1, value) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Deterministic value noise from layered sines — no tables, no randomness.
function rollingNoise(x, z) {
  return (
    Math.sin(x * 0.0041 + z * 0.0017) * 26 +
    Math.sin(x * 0.0013 - z * 0.0039) * 34 +
    Math.sin((x + z) * 0.0092) * 9 +
    Math.sin(x * 0.021 - z * 0.013) * 4
  );
}

export function riverCentreX(z) {
  return Math.sin(z * 0.00085) * 260 + Math.sin(z * 0.0023) * 70;
}

export function lakeAt(x, z) {
  for (const lake of LAKES) {
    const dx = (x - lake.x) / lake.rx;
    const dz = (z - lake.z) / lake.rz;
    if (dx * dx + dz * dz < 1) return lake;
  }
  return null;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.halfWidth && Math.abs(z - RUNWAY.z) < RUNWAY.halfLength;
}

// Ground height in metres. Valley floor near 0, canyon walls climbing past
// 420 m at the edges, flattened where lakes and the airstrip sit.
export function terrainHeightAt(x, z) {
  const wall = Math.pow(smoothstep(520, 1450, Math.abs(x - riverCentreX(z) * 0.35)), 1.6) * 460;
  const hills = rollingNoise(x, z) * (0.25 + smoothstep(150, 700, Math.abs(x)) * 0.95);
  let height = wall + hills + smoothstep(3400, 4300, z) * 120;
  const riverDip = Math.exp(-Math.pow((x - riverCentreX(z)) / 95, 2)) * -14;
  height += riverDip;
  for (const lake of LAKES) {
    const dx = (x - lake.x) / (lake.rx * 1.25);
    const dz = (z - lake.z) / (lake.rz * 1.25);
    const d = dx * dx + dz * dz;
    if (d < 1) height = height * smoothstep(0.55, 1, d) + -6 * (1 - smoothstep(0.55, 1, d));
  }
  const runwayBlend = smoothstep(520, 240, Math.max(Math.abs(x - RUNWAY.x), Math.abs(z - RUNWAY.z) * 0.55));
  height = height * (1 - runwayBlend) + 2 * runwayBlend;
  const villageBlend = smoothstep(420, 160, Math.hypot(x - VILLAGE.x, z - VILLAGE.z));
  height = height * (1 - villageBlend * 0.8) + 14 * villageBlend * 0.8;
  return height;
}

export function isWaterAt(x, z) {
  if (lakeAt(x, z)) return true;
  return Math.abs(x - riverCentreX(z)) < 62 && terrainHeightAt(x, z) < 4;
}

// Surface kind + base colour for one terrain quad. `night` 0..1 darkens and
// cools the palette for the ember-storm sortie; `scorch` blackens fire ground.
export function surfaceColourAt(x, z, height, night, scorch) {
  let r, g, b;
  if (onRunway(x, z)) { r = 52; g = 54; b = 60; }
  else if (isWaterAt(x, z)) { r = 24; g = 128; b = 152; }
  else if (height > 300) { r = 146; g = 104; b = 78; }        // high canyon rock
  else if (height > 170) { r = 172; g = 118; b = 76; }        // sandstone benches
  else if (height > 70) { r = 128; g = 104; b = 62; }         // dry scrub slopes
  else {
    const forest = 0.5 + 0.5 * Math.sin(x * 0.017 + Math.sin(z * 0.011) * 3.1);
    if (forest > 0.42) { r = 38; g = 86; b = 44; }            // pine forest floor
    else { r = 116; g = 128; b = 66; }                        // meadow grass
  }
  if (scorch > 0) { const k = 1 - scorch * 0.82; r *= k; g *= k; b *= k; }
  const shade = 1 - night * 0.68;
  return [Math.round(r * shade + night * 8), Math.round(g * shade + night * 10), Math.round(b * shade + night * 34)];
}

// Pine trees: a fixed scatter (seeded hash) so the forest never shimmers.
export function pineTreesNear(planeX, planeZ, radius) {
  const trees = [];
  const cell = 90;
  const x0 = Math.floor((planeX - radius) / cell), x1 = Math.floor((planeX + radius) / cell);
  const z0 = Math.floor((planeZ - radius) / cell), z1 = Math.floor((planeZ + radius) / cell);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cz = z0; cz <= z1; cz++) {
      let seed = (cx * 374761393 + cz * 668265263) >>> 0;
      seed = (seed ^ (seed >> 13)) >>> 0;
      const jitterX = ((seed & 1023) / 1023 - 0.5) * cell * 0.8;
      const jitterZ = (((seed >> 10) & 1023) / 1023 - 0.5) * cell * 0.8;
      const x = cx * cell + jitterX, z = cz * cell + jitterZ;
      const height = terrainHeightAt(x, z);
      if (height < 4 || height > 210 || isWaterAt(x, z) || onRunway(x, z)) continue;
      if (Math.hypot(x - VILLAGE.x, z - VILLAGE.z) < 170) continue;
      trees.push({ x, z, groundY: height, size: 13 + ((seed >> 20) & 15) });
    }
  }
  return trees;
}

export function villageHouses() {
  const houses = [];
  for (let i = 0; i < 14; i++) {
    const angle = i * 2.39996; // golden-angle scatter, stable layout
    const dist = 40 + (i % 5) * 34;
    const x = VILLAGE.x + Math.cos(angle) * dist;
    const z = VILLAGE.z + Math.sin(angle) * dist * 1.25;
    houses.push({ x, z, groundY: terrainHeightAt(x, z), roof: i % 3 });
  }
  return houses;
}
