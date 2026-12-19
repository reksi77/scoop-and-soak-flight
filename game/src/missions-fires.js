// Missions and fires: three sorties, six fires, three different jobs —
// save the lookout, protect the village, then a night ember storm. Water
// drops are physical: the curtain falls with the plane's speed and the wind,
// so the pilot must lead the glowing target ring.

import { terrainHeightAt } from './world-terrain.js';

export const SORTIES = [
  {
    title: 'SORTIE 1 — SAVE THE LOOKOUT',
    brief: 'Two fires are climbing toward the lookout tower. Scoop Mirror Lake, soak both.',
    night: 0, wind: { x: 3.5, z: -1.5 },
    fires: [
      { x: -520, z: 1150, intensity: 0.85, label: 'Tower Ridge fire' },
      { x: -180, z: 1420, intensity: 0.7, label: 'Pine Shelf fire' },
    ],
  },
  {
    title: 'SORTIE 2 — PROTECT THE VILLAGE',
    brief: 'Wind is pushing two fires at the village roofs. Heron Lake is your water.',
    night: 0.25, wind: { x: -6.5, z: 2.5 },
    fires: [
      { x: 360, z: 2080, intensity: 0.95, label: 'Village West fire' },
      { x: 700, z: 2520, intensity: 0.8, label: 'Orchard fire' },
    ],
  },
  {
    title: 'SORTIE 3 — NIGHT EMBER STORM',
    brief: 'Dark, gusting, two ember fires north. Fly the instruments, trust the ring.',
    night: 1, wind: { x: 8.5, z: -4 },
    fires: [
      { x: -80, z: 3320, intensity: 1, label: 'Ember North fire' },
      { x: 430, z: 3620, intensity: 0.9, label: 'Canyon Mouth fire' },
    ],
  },
];

export function startSortie(index) {
  const sortie = SORTIES[index];
  return {
    index,
    title: sortie.title,
    brief: sortie.brief,
    night: sortie.night,
    wind: { ...sortie.wind },
    fires: sortie.fires.map((f) => ({ ...f, groundY: terrainHeightAt(f.x, f.z), maxIntensity: f.intensity, doused: 0 })),
    drops: [],
    pointsEarned: 0,
  };
}

export function firesRemaining(mission) {
  return mission.fires.filter((f) => f.intensity > 0.04).length;
}

// Release the tank: a curtain of droplets carrying the plane's velocity.
// Returns litres released (0 when the tank is dry — a decision, not a bug).
export function releaseWaterDrop(state, mission) {
  if (state.tankLitres < 120) return 0;
  const litres = state.tankLitres;
  state.tankLitres = 0;
  const speedMs = state.speedKnots * 0.514444;
  mission.drops.push({
    x: state.x, z: state.z, altitudeM: state.altitudeM - 3,
    vx: Math.sin(state.headingRad) * speedMs, vz: Math.cos(state.headingRad) * speedMs,
    vy: -2, litres, age: 0,
  });
  return litres;
}

// Gravity + wind on every falling curtain; when it lands, fires inside the
// splash radius shrink in proportion to litres and closeness. Returns events
// like {type:'hit', fire, points} / {type:'miss'} for HUD and audio.
export function stepWaterDrops(mission, dt) {
  const events = [];
  for (const drop of mission.drops) {
    drop.age += dt;
    drop.vy -= 9.81 * dt;
    drop.vx += (mission.wind.x - drop.vx) * dt * 0.35;
    drop.vz += (mission.wind.z - drop.vz) * dt * 0.35;
    drop.x += drop.vx * dt;
    drop.z += drop.vz * dt;
    drop.altitudeM += drop.vy * dt;
    const groundY = terrainHeightAt(drop.x, drop.z);
    if (drop.altitudeM <= groundY + 2) {
      drop.landed = true;
      let bestHit = null;
      for (const fire of mission.fires) {
        if (fire.intensity <= 0.04) continue;
        const dist = Math.hypot(drop.x - fire.x, drop.z - fire.z);
        const splashRadius = 150 + drop.litres / 28;
        if (dist < splashRadius) {
          const soak = (1 - dist / splashRadius) * (drop.litres / 2400);
          fire.intensity = Math.max(0, fire.intensity - soak);
          fire.doused += soak;
          const points = Math.round(soak * 900) + (fire.intensity <= 0.04 ? 500 : 0);
          mission.pointsEarned += points;
          bestHit = { type: fire.intensity <= 0.04 ? 'out' : 'hit', fire, points, dist: Math.round(dist) };
        }
      }
      events.push(bestHit || { type: 'miss', dist: Math.round(nearestFireDistance(mission, drop)) });
    }
  }
  mission.drops = mission.drops.filter((d) => !d.landed);
  return events;
}

function nearestFireDistance(mission, drop) {
  let best = 9999;
  for (const fire of mission.fires) best = Math.min(best, Math.hypot(drop.x - fire.x, drop.z - fire.z));
  return best;
}

// Fires creep back slowly if ignored — pressure to keep the loop tight.
export function stepFireGrowth(mission, dt) {
  for (const fire of mission.fires) {
    if (fire.intensity > 0.04 && fire.intensity < fire.maxIntensity) {
      fire.intensity = Math.min(fire.maxIntensity, fire.intensity + dt * 0.004);
    }
  }
}

export const UPGRADES = [
  { key: '1', name: 'BIGGER TANK', detail: '+1500 L per scoop', cost: 600 },
  { key: '2', name: 'HEAT SHIELD', detail: 'half heat damage', cost: 500 },
  { key: '3', name: 'STRONG ENGINE', detail: '+22% climb power', cost: 700 },
];

export function applyUpgrade(state, upgradeIndex) {
  if (upgradeIndex === 0) state.tankCapacity += 1500;
  if (upgradeIndex === 1) state.heatShield *= 2;
  if (upgradeIndex === 2) state.enginePower *= 1.22;
}
