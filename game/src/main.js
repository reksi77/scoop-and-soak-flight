// Scoop & Soak — Canyon Fireline. Game shell: owns state, the fixed-step
// loop, sortie flow (title -> fly -> upgrade -> next sortie / game over) and
// the deterministic ?shot= states used for screenshots. Rendering, flight,
// missions, HUD, input and audio each live in their own module.

import { createBomberState, stepFlight, applyFireHeat, refuelAndRepairOnStrip } from './flight-model.js';
import { startSortie, releaseWaterDrop, stepWaterDrops, stepFireGrowth, firesRemaining, UPGRADES, applyUpgrade } from './missions-fires.js';
import { makeCamera, drawSky, drawTerrain, drawGroundObjects } from './render-scene.js';
import { drawWaterBomber } from './render-plane.js';
import { drawHud, drawTitleScreen, drawSortieComplete, drawGameOver, drawPaused } from './hud-instruments.js';
import { createInput } from './input-controls.js';
import { createAudio } from './audio-synth.js';
import { terrainHeightAt } from './world-terrain.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const audio = createAudio();

const game = {
  mode: 'title', // title | flying | paused | complete | over
  state: createBomberState(),
  mission: startSortie(0),
  points: 0,
  timeSec: 0,
  toast: '',
  toastUntil: 0,
  overReason: '',
  wasScooping: false,
  sortiePointsAtStart: 0,
};

function announce(text) {
  statusLine.textContent = text;
  game.toast = text;
  game.toastUntil = game.timeSec + 3.2;
}

function resetBomberForSortie(keepUpgrades) {
  const upgrades = keepUpgrades
    ? { tankCapacity: game.state.tankCapacity, heatShield: game.state.heatShield, enginePower: game.state.enginePower }
    : {};
  game.state = { ...createBomberState(), ...upgrades, x: -680, z: -780, altitudeM: 210, speedKnots: 114 };
  game.wasScooping = false;
}

function beginSortie(index) {
  game.mission = startSortie(index);
  game.sortiePointsAtStart = game.points;
  resetBomberForSortie(index > 0);
  game.mode = 'flying';
  announce(game.mission.title);
}

function restartWholeGame() {
  game.points = 0;
  game.state = createBomberState();
  beginSortie(0);
}

const input = createInput(canvas, {
  onConfirm() {
    audio.start();
    if (game.mode === 'title') beginSortie(0);
    else if (game.mode === 'complete' && game.mission.index < 2) beginSortie(game.mission.index + 1);
  },
  onDrop() {
    audio.start();
    if (game.mode !== 'flying') return;
    const litres = releaseWaterDrop(game.state, game.mission);
    if (litres > 0) { audio.dropWhoosh(); announce(`💧 ${Math.round(litres)} L AWAY — LEAD THE RING`); }
    else announce('TANK DRY — SKIM A LAKE TO SCOOP');
  },
  onPause() {
    if (game.mode === 'flying') game.mode = 'paused';
    else if (game.mode === 'paused') game.mode = 'flying';
  },
  onMute() { announce(audio.toggleMute() ? 'SOUND OFF' : 'SOUND ON'); },
  onRestart() {
    audio.start();
    if (game.mode === 'over' || game.mode === 'complete') {
      if (game.mission.index >= 2 && game.mode === 'complete') restartWholeGame();
      else { game.points = game.sortiePointsAtStart; beginSortie(game.mission.index); }
    } else if (game.mode === 'flying' || game.mode === 'paused') {
      game.points = game.sortiePointsAtStart;
      beginSortie(game.mission.index);
    }
  },
  onUpgrade1: () => chooseUpgrade(0),
  onUpgrade2: () => chooseUpgrade(1),
  onUpgrade3: () => chooseUpgrade(2),
});

function chooseUpgrade(index) {
  if (game.mode !== 'complete' || game.mission.index >= 2) return;
  const upgrade = UPGRADES[index];
  if (game.points < upgrade.cost) { announce(`NEED ${upgrade.cost} PTS FOR ${upgrade.name}`); return; }
  game.points -= upgrade.cost;
  applyUpgrade(game.state, index);
  audio.upgradeChime();
  const next = game.mission.index + 1;
  const kept = { tankCapacity: game.state.tankCapacity, heatShield: game.state.heatShield, enginePower: game.state.enginePower };
  beginSortie(next);
  Object.assign(game.state, kept);
  announce(`${upgrade.name} FITTED — ${game.mission.title}`);
}

function stepSimulation(dt) {
  const state = game.state;
  const mission = game.mission;
  stepFlight(state, input.readAxes(), mission.wind, dt);
  const heatRate = applyFireHeat(state, mission.fires, dt);
  stepFireGrowth(mission, dt);
  for (const event of stepWaterDrops(mission, dt)) {
    if (event.type === 'out') {
      game.points += event.points;
      audio.fireOut();
      announce(`✓ ${event.fire.label.toUpperCase()} OUT +${event.points} PTS`);
    } else if (event.type === 'hit') {
      game.points += event.points;
      audio.fireHit();
      announce(`💧 GOOD DROP — ${event.fire.label} AT ${Math.round(event.fire.intensity * 100)}% +${event.points}`);
    } else {
      audio.miss();
      announce(`DROP MISSED BY ${event.dist} m — LEAD WIND + SPEED`);
    }
  }
  if (state.scooping && !game.wasScooping) audio.scoopSplash();
  game.wasScooping = state.scooping;
  if (refuelAndRepairOnStrip(state, dt) && state.onGround && !game.stripAnnounced) {
    game.stripAnnounced = true;
    announce('✓ FULL FUEL + HULL REPAIRED — THROTTLE UP TO FLY');
  }
  if (!state.onGround) game.stripAnnounced = false;
  audio.update(state, heatRate);

  if (state.crashed) {
    game.mode = 'over';
    game.overReason = 'Terrain impact. Scoop slow and level, land slow on the strip, climb out of heat.';
    audio.crash();
  } else if (state.hull <= 0) {
    game.mode = 'over';
    game.overReason = 'Heat cooked the hull through. Drop from higher and climb out of the column.';
    audio.crash();
  } else if (firesRemaining(mission) === 0) {
    game.mode = 'complete';
    announce(game.mission.index >= 2 ? 'VALLEY SAVED' : 'SORTIE COMPLETE');
  }
}

function renderFrame() {
  const width = canvas.width, height = canvas.height;
  const camera = makeCamera(game.state, width, height);
  drawSky(ctx, camera, game.mission.night, game.timeSec);
  drawTerrain(ctx, camera, game.state, game.mission);
  drawGroundObjects(ctx, camera, game.state, game.mission, game.timeSec);
  drawWaterBomber(ctx, width, height, game.state, game.timeSec);
  drawHud(ctx, width, height, game.state, game.mission, game);
  if (game.mode === 'title') drawTitleScreen(ctx, width, height, game);
  else if (game.mode === 'paused') drawPaused(ctx, width, height);
  else if (game.mode === 'complete') drawSortieComplete(ctx, width, height, game, game.mission, game.mission.index >= 2);
  else if (game.mode === 'over') drawGameOver(ctx, width, height, game, game.overReason);
}

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Deterministic screenshot states: ?shot=cover|scoop|night|landing freezes a
// perfect, honest moment of real gameplay (same renderer, seeded positions).
function applyShotState(name) {
  game.mode = 'flying';
  if (name === 'cover') {
    game.mission = startSortie(0);
    game.points = 1250;
    Object.assign(game.state, {
      x: 40, z: -420, altitudeM: 300, headingRad: -0.62, pitchRad: 0.05, bankRad: -0.2,
      speedKnots: 124, throttle: 0.74, fuel: 82, tankLitres: 3000, hull: 96,
    });
    game.timeSec = 7.3;
  } else if (name === 'scoop') {
    game.mission = startSortie(0);
    game.points = 640;
    Object.assign(game.state, {
      x: -260, z: 150, altitudeM: 6, headingRad: 0.04, pitchRad: 0.01, bankRad: 0.05,
      speedKnots: 97, throttle: 0.66, fuel: 74, tankLitres: 1680, hull: 100, scooping: true,
    });
    game.state.warning = 'SCOOPING MIRROR LAKE — TANK 1680 L';
    game.timeSec = 11.6;
  } else if (name === 'night') {
    game.mission = startSortie(2);
    game.mission.fires[1].intensity = 0; // one already out: progress reads
    game.points = 2680;
    Object.assign(game.state, {
      x: -30, z: 2580, altitudeM: 315, headingRad: -0.34, pitchRad: 0.04, bankRad: 0.18,
      speedKnots: 119, throttle: 0.78, fuel: 57, tankLitres: 2450, hull: 81,
      tankCapacity: 4500, heatShield: 2,
    });
    game.timeSec = 19.4;
  } else if (name === 'landing') {
    game.mission = startSortie(0);
    for (const fire of game.mission.fires) fire.intensity = 0;
    game.points = 1875;
    Object.assign(game.state, {
      x: -680, z: 60, altitudeM: terrainHeightAt(-680, 60) + 3, headingRad: 0.01, pitchRad: 0.02, bankRad: 0,
      speedKnots: 41, throttle: 0.12, fuel: 88, tankLitres: 0, hull: 97, onGround: true,
    });
    game.mode = 'complete';
    game.timeSec = 23.8;
  } else if (name === 'title') {
    game.mission = startSortie(0);
    Object.assign(game.state, {
      x: 40, z: -420, altitudeM: 300, headingRad: -0.62, pitchRad: 0.05, bankRad: -0.16,
      speedKnots: 124, throttle: 0.74, fuel: 82, tankLitres: 3000, hull: 96,
    });
    game.mode = 'title';
    game.timeSec = 7.3;
  }
}

const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) {
  canvas.width = 1280;
  canvas.height = 720;
  applyShotState(shotName);
  renderFrame();
} else {
  let lastTimestamp = performance.now();
  let accumulator = 0;
  const FIXED_STEP = 1 / 60;
  function frameLoop(now) {
    const frameDt = Math.min(0.1, (now - lastTimestamp) / 1000);
    lastTimestamp = now;
    if (game.mode === 'flying') {
      accumulator += frameDt;
      while (accumulator >= FIXED_STEP) {
        game.timeSec += FIXED_STEP;
        stepSimulation(FIXED_STEP);
        accumulator -= FIXED_STEP;
        if (game.mode !== 'flying') { accumulator = 0; break; }
      }
    } else {
      game.timeSec += frameDt;
    }
    renderFrame();
    requestAnimationFrame(frameLoop);
  }
  requestAnimationFrame(frameLoop);
}
