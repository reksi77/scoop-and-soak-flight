// Flight model: throttle, pitch, bank and the consequences — stall, scoop
// drag, heat damage, fuel burn, landing versus crashing. Units the pilot
// reads: knots, feet, degrees. World units are metres; conversions live here.

import { terrainHeightAt, isWaterAt, onRunway, lakeAt } from './world-terrain.js';

export const KNOTS_TO_MS = 0.514444;
export const METRES_TO_FEET = 3.28084;
export const STALL_KNOTS = 62;
export const SCOOP_MAX_KNOTS = 118;
export const LANDING_MAX_KNOTS = 102;

export function createBomberState() {
  return {
    x: -680, z: -1250, altitudeM: 190, // lined up south of the airstrip, airborne
    headingRad: 0, pitchRad: 0.02, bankRad: 0,
    speedKnots: 112, throttle: 0.62,
    fuel: 100, tankLitres: 0, tankCapacity: 3000, hull: 100,
    enginePower: 1, heatShield: 1,
    scooping: false, onGround: false, crashed: false, landedClean: false,
    verticalSpeedFpm: 0, warning: '',
  };
}

export function headingDegrees(state) {
  const deg = (state.headingRad * 180) / Math.PI;
  return ((deg % 360) + 360) % 360;
}

// One fixed step. `controls` = {pitchInput, bankInput, throttleInput} each
// -1..1; `wind` = {x, z} m/s pushing dropped water and drifting the plane.
export function stepFlight(state, controls, wind, dt) {
  const warnings = [];
  state.throttle = clamp(state.throttle + controls.throttleInput * dt * 0.55, 0, 1);
  const fuelAvailable = state.fuel > 0;
  const thrust = fuelAvailable ? state.throttle * state.enginePower : 0;
  if (fuelAvailable) state.fuel = Math.max(0, state.fuel - dt * (0.16 + state.throttle * 0.5));
  else warnings.push('FUEL EMPTY — GLIDE TO THE STRIP');

  // Bank answers at every speed; a full tank makes her wallow a little.
  const waterWeight = state.tankLitres / state.tankCapacity;
  const bankAuthority = 1.9 - waterWeight * 0.35;
  const targetBank = controls.bankInput * 0.95;
  state.bankRad += clamp(targetBank - state.bankRad, -bankAuthority * dt, bankAuthority * dt);
  const turnRate = Math.tan(state.bankRad) * 9.81 / Math.max(28, state.speedKnots * KNOTS_TO_MS);
  state.headingRad += turnRate * dt;

  // Pitch, then speed trades against climb: nose up bleeds knots, diving gains.
  const targetPitch = controls.pitchInput * 0.42;
  state.pitchRad += clamp(targetPitch - state.pitchRad, -1.15 * dt, 1.15 * dt);
  const scoopDrag = state.scooping ? 16 : 0;
  const accel = thrust * 26 - 9.5 - state.pitchRad * 34 - waterWeight * 5.5 - scoopDrag * 0.35
    - Math.max(0, state.speedKnots - 128) * 0.22;
  state.speedKnots = clamp(state.speedKnots + accel * dt, 24, 176);

  const stalled = state.speedKnots < STALL_KNOTS && !state.onGround;
  if (stalled) {
    warnings.push('STALL — NOSE DOWN, ADD POWER');
    state.pitchRad = Math.max(state.pitchRad - dt * 0.85, -0.5);
  }

  const groundY = terrainHeightAt(state.x, state.z);
  const climbMs = Math.sin(state.pitchRad) * state.speedKnots * KNOTS_TO_MS
    - (stalled ? 7.5 : 0) - waterWeight * 1.6 + (thrust - 0.45) * 2.2;
  state.verticalSpeedFpm = climbMs * METRES_TO_FEET * 60;
  const forwardMs = Math.cos(state.pitchRad) * state.speedKnots * KNOTS_TO_MS;
  state.x += (Math.sin(state.headingRad) * forwardMs + wind.x * 0.22) * dt;
  state.z += (Math.cos(state.headingRad) * forwardMs + wind.z * 0.22) * dt;
  state.altitudeM += climbMs * dt;
  state.onGround = false;
  state.landedClean = false;

  // Scooping: skim a lake low and slow, tank fills, spray flies, drag rises.
  const overLake = lakeAt(state.x, state.z);
  state.scooping = Boolean(overLake) && state.altitudeM < 13 && state.altitudeM > -2
    && state.speedKnots < SCOOP_MAX_KNOTS && state.tankLitres < state.tankCapacity;
  if (state.scooping) {
    state.tankLitres = Math.min(state.tankCapacity, state.tankLitres + dt * 1500);
    state.altitudeM = Math.max(state.altitudeM, 4.5); // floats kiss the surface
    warnings.push(`SCOOPING ${overLake.name.toUpperCase()} — TANK ${Math.round(state.tankLitres)} L`);
  }

  // Ground contact: runway + slow + level = landing; water skim = scoop;
  // anything else at speed is a crash the pilot reads instantly.
  const clearance = state.altitudeM - groundY;
  if (clearance <= 2.2 && !state.scooping) {
    const aligned = Math.abs(Math.sin(state.headingRad)) < 0.34;
    if (onRunway(state.x, state.z) && state.speedKnots < LANDING_MAX_KNOTS && aligned && Math.abs(state.bankRad) < 0.3) {
      state.altitudeM = groundY + 2.2;
      state.onGround = true;
      state.landedClean = true;
      state.speedKnots = Math.max(0, state.speedKnots - dt * 26);
      state.pitchRad *= 0.8; state.bankRad *= 0.8;
      warnings.push('ON THE STRIP — REFUELLING + REPAIRS');
    } else if (isWaterAt(state.x, state.z) && state.speedKnots < SCOOP_MAX_KNOTS && Math.abs(state.bankRad) < 0.35) {
      state.altitudeM = Math.max(state.altitudeM, 4.5);
    } else if (!state.crashed) {
      state.crashed = true;
      state.altitudeM = groundY + 1;
    }
  }
  if (state.altitudeM > 780) { state.altitudeM = 780; warnings.push('SERVICE CEILING'); }
  if (state.fuel < 18 && fuelAvailable) warnings.push('LOW FUEL — STRIP IS SOUTH');
  if (state.hull < 35) warnings.push('HULL CRITICAL — LAND AND REPAIR');
  state.warning = warnings[0] || '';
  return state;
}

// Heat: flying low through a fire's column cooks the hull; the shield upgrade
// buys time. Returns damage dealt this step so audio/HUD can react.
export function applyFireHeat(state, fires, dt) {
  let worst = 0;
  for (const fire of fires) {
    if (fire.intensity <= 0) continue;
    const dist = Math.hypot(state.x - fire.x, state.z - fire.z);
    const columnTop = fire.groundY + 150 * fire.intensity;
    if (dist < 190 && state.altitudeM < columnTop) {
      const rate = (1 - dist / 190) * 15 * fire.intensity / state.heatShield;
      worst = Math.max(worst, rate);
    }
  }
  if (worst > 0) {
    state.hull = Math.max(0, state.hull - worst * dt);
    if (!state.warning) state.warning = 'HEAT — CLIMB OUT OF THE COLUMN';
  }
  return worst;
}

export function refuelAndRepairOnStrip(state, dt) {
  if (!state.onGround) return false;
  state.fuel = Math.min(100, state.fuel + dt * 14);
  state.hull = Math.min(100, state.hull + dt * 11);
  return state.fuel >= 100 && state.hull >= 100;
}

export function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}
