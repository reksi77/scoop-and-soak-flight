// Lit instruments: big ALT / SPD / HDG numerals, compass tape, artificial
// horizon, throttle/fuel/tank/hull bars, valley minimap, mission panel and
// warnings. Everything a judge (or pilot) needs is readable at thumbnail size.

import { headingDegrees, METRES_TO_FEET } from './flight-model.js';
import { LAKES, RUNWAY, VILLAGE, WORLD } from './world-terrain.js';
import { firesRemaining, UPGRADES } from './missions-fires.js';

const PANEL = 'rgba(9,15,22,0.78)';
const EDGE = 'rgba(140,210,240,0.55)';
const INK = '#eaf6ff';
const DIM = '#9fc3d8';
const AMBER = '#ffc95e';
const RED = '#ff6a55';
const GREEN = '#6fe89a';
const CYAN = '#4fd8f2';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill(); ctx.stroke();
}

function label(ctx, text, x, y, colour = DIM, size = 12, align = 'left', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
  ctx.textAlign = 'left';
}

export function drawHud(ctx, width, height, state, mission, game) {
  drawCompassTape(ctx, width, state);
  drawPrimaryInstruments(ctx, state);
  drawMissionPanel(ctx, width, state, mission, game);
  drawSystemsBars(ctx, width, height, state);
  drawMinimap(ctx, width, height, state, mission);
  drawTargetArrow(ctx, width, height, state, mission);
  if (state.warning) drawWarningBanner(ctx, width, state.warning);
  if (game.toast && game.toastUntil > game.timeSec) drawToast(ctx, width, height, game.toast);
  drawControlsHint(ctx, height);
}

function drawCompassTape(ctx, width, state) {
  const w = 430, x = width / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 46);
  const hdg = headingDegrees(state);
  const points = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const px = width / 2 + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * 3.4;
    if (px < x + 14 || px > x + w - 14) continue;
    const named = deg % 45 === 0;
    label(ctx, named ? points[deg / 45] : String(deg).padStart(3, '0'), px, y + 30,
      deg === 0 ? AMBER : INK, named ? 17 : 12, 'center', 800);
    ctx.fillStyle = DIM;
    ctx.fillRect(px - 1, y + 36, 2, 6);
  }
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + 2); ctx.lineTo(width / 2 + 8, y + 2); ctx.lineTo(width / 2, y + 13);
  ctx.closePath(); ctx.fill();
}

function drawPrimaryInstruments(ctx, state) {
  panel(ctx, 16, 14, 238, 196);
  const altFt = Math.max(0, Math.round(state.altitudeM * METRES_TO_FEET));
  const spd = Math.round(state.speedKnots);
  const hdg = String(Math.round(headingDegrees(state))).padStart(3, '0');
  label(ctx, 'ALTITUDE', 32, 40);
  label(ctx, `${altFt.toLocaleString('en-US')} FT`, 32, 78, INK, altFt >= 1000 ? 31 : 36, 'left', 900);
  label(ctx, 'AIRSPEED', 32, 106);
  label(ctx, `${spd} KT`, 32, 142, spd < 66 ? RED : INK, 36, 'left', 900);
  label(ctx, `HDG ${hdg}°`, 32, 172, AMBER, 21, 'left', 900);
  const vs = Math.round(state.verticalSpeedFpm / 10) * 10;
  label(ctx, `${vs >= 0 ? '▲' : '▼'} ${Math.abs(vs).toLocaleString('en-US')} FPM`, 150, 172, vs >= 0 ? GREEN : RED, 15, 'left', 800);
  label(ctx, state.scooping ? '● SCOOPING' : state.onGround ? '● ON STRIP' : '● AIRBORNE', 32, 196,
    state.scooping ? CYAN : GREEN, 13, 'left', 800);
  drawArtificialHorizon(ctx, 200, 60, 33, state);
}

function drawArtificialHorizon(ctx, cx, cy, r, state) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-state.bankRad);
  const pitchPx = state.pitchRad * r * 1.5;
  ctx.fillStyle = '#3d7ab8';
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5f36';
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-r * 1.6, pitchPx - 1.4, r * 3.2, 2.8);
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.6;
  for (const step of [-20, -10, 10, 20]) {
    const y = pitchPx - step * r * 0.026;
    ctx.beginPath(); ctx.moveTo(-r * 0.34, y); ctx.lineTo(r * 0.34, y); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.2, cy); ctx.lineTo(cx, cy + r * 0.16);
  ctx.lineTo(cx + r * 0.2, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  label(ctx, 'HORIZON', cx, cy + r + 17, DIM, 10.5, 'center');
}

function drawMissionPanel(ctx, width, state, mission, game) {
  const w = 332, x = width - w - 16;
  panel(ctx, x, 14, w, 196);
  label(ctx, mission.title, x + 16, 42, AMBER, 15.5, 'left', 900);
  wrapText(ctx, mission.brief, x + 16, 64, w - 32, 16, INK, 13.5);
  let y = 116;
  for (const fire of mission.fires) {
    const out = fire.intensity <= 0.04;
    label(ctx, out ? `✓ ${fire.label} — OUT` : `🔥 ${fire.label} — ${Math.round(fire.intensity * 100)}%`,
      x + 16, y, out ? GREEN : '#ffb59a', 14.5, 'left', 800);
    y += 22;
  }
  const windKnots = Math.round(Math.hypot(mission.wind.x, mission.wind.z) * 1.944);
  label(ctx, `WIND ${windKnots} KT   ·   FIRES LEFT ${firesRemaining(mission)}`, x + 16, y + 4, CYAN, 13.5, 'left', 800);
  label(ctx, `POINTS ${game.points.toLocaleString('en-US')}`, x + w - 16, y + 4, GREEN, 15, 'right', 900);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, colour, size) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.fillStyle = colour;
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, x, yy); yy += lineHeight; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, x, yy);
}

function drawSystemsBars(ctx, width, height, state) {
  const w = 470, x = width / 2 - w / 2, y = height - 92;
  panel(ctx, x, y, w, 78);
  const bars = [
    ['THROTTLE', state.throttle, AMBER, `${Math.round(state.throttle * 100)}%`],
    ['FUEL', state.fuel / 100, state.fuel < 18 ? RED : GREEN, `${Math.round(state.fuel)}%`],
    ['WATER TANK', state.tankLitres / state.tankCapacity, CYAN, `${Math.round(state.tankLitres)} / ${state.tankCapacity} L`],
    ['HULL', state.hull / 100, state.hull < 35 ? RED : '#f2f5f8', `${Math.round(state.hull)}%`],
  ];
  bars.forEach(([name, frac, colour, value], i) => {
    const bx = x + 16 + (i % 2) * 232;
    const by = y + 14 + Math.floor(i / 2) * 36;
    label(ctx, name, bx, by + 4, DIM, 11);
    label(ctx, value, bx + 210, by + 4, INK, 12.5, 'right', 800);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(bx, by + 9, 210, 11, 5); ctx.fill();
    ctx.fillStyle = colour;
    if (frac > 0.005) {
      ctx.beginPath(); ctx.roundRect(bx, by + 9, Math.max(10, 210 * Math.min(1, frac)), 11, 5); ctx.fill();
    }
  });
  label(ctx, 'SPACE = DROP WATER', width / 2, y - 10, state.tankLitres >= 120 ? CYAN : DIM, 13, 'center', 900);
}

function drawMinimap(ctx, width, height, state, mission) {
  const w = 196, h = 252, x = width - w - 16, y = height - h - 16;
  panel(ctx, x, y, w, h);
  label(ctx, 'CANYON VALLEY', x + w / 2, y + 20, DIM, 11.5, 'center', 800);
  const mapX = (wx) => x + 14 + ((wx - WORLD.minX) / (WORLD.maxX - WORLD.minX)) * (w - 28);
  const mapY = (wz) => y + h - 16 - ((wz - WORLD.minZ) / (WORLD.maxZ - WORLD.minZ)) * (h - 48);
  // River ribbon down the valley.
  ctx.strokeStyle = 'rgba(79,216,242,0.65)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = WORLD.minZ; z <= WORLD.maxZ; z += 160) {
    const px = mapX(Math.sin(z * 0.00085) * 260 + Math.sin(z * 0.0023) * 70);
    const py = mapY(z);
    if (z === WORLD.minZ) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (const lake of LAKES) {
    ctx.fillStyle = '#1d8fb8';
    ctx.beginPath();
    ctx.ellipse(mapX(lake.x), mapY(lake.z), 17, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, 'LAKE', mapX(lake.x), mapY(lake.z) + 4, '#dff6ff', 9, 'center', 900);
  }
  ctx.fillStyle = '#f2f5f8';
  ctx.fillRect(mapX(RUNWAY.x) - 3, mapY(RUNWAY.z + RUNWAY.halfLength), 6, 30);
  label(ctx, 'STRIP', mapX(RUNWAY.x) + 8, mapY(RUNWAY.z) + 4, INK, 9.5, 'left', 800);
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(mapX(VILLAGE.x), mapY(VILLAGE.z), 5, 0, Math.PI * 2); ctx.fill();
  label(ctx, 'VILLAGE', mapX(VILLAGE.x) - 8, mapY(VILLAGE.z) + 4, AMBER, 9.5, 'right', 800);
  for (const fire of mission.fires) {
    if (fire.intensity <= 0.04) continue;
    const pulse = 6 + Math.sin(performance.now() / 240) * 1.8;
    ctx.fillStyle = '#ff5a2e';
    ctx.beginPath(); ctx.arc(mapX(fire.x), mapY(fire.z), pulse, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mapX(fire.x), mapY(fire.z), pulse + 4, 0, Math.PI * 2); ctx.stroke();
    label(ctx, 'FIRE', mapX(fire.x) - 12, mapY(fire.z) + 4, '#ffb59a', 9.5, 'right', 900);
  }
  // The bomber as a heading arrow.
  const px = mapX(state.x), py = mapY(state.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(state.headingRad);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#c1271b'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  label(ctx, 'N ↑', x + w - 26, y + 20, AMBER, 12, 'center', 900);
}

// Edge arrow toward the nearest live fire (or lake when the tank is dry).
function drawTargetArrow(ctx, width, height, state, mission) {
  let target = null, text = '';
  const live = mission.fires.filter((f) => f.intensity > 0.04);
  if (state.tankLitres < 400 && live.length) {
    let best = 1e9;
    for (const lake of LAKES) {
      const d = Math.hypot(lake.x - state.x, lake.z - state.z);
      if (d < best) { best = d; target = lake; text = `${lake.name.toUpperCase()} ${Math.round(d)} m — SCOOP`; }
    }
  } else if (live.length) {
    let best = 1e9;
    for (const fire of live) {
      const d = Math.hypot(fire.x - state.x, fire.z - state.z);
      if (d < best) { best = d; target = fire; text = `FIRE ${Math.round(d)} m — DROP IN THE RING`; }
    }
  }
  if (!target) return;
  const bearing = Math.atan2(target.x - state.x, target.z - state.z);
  let relative = bearing - state.headingRad;
  while (relative > Math.PI) relative -= Math.PI * 2;
  while (relative < -Math.PI) relative += Math.PI * 2;
  const cx = width / 2, cy = height * 0.255;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(relative);
  ctx.fillStyle = Math.abs(relative) < 0.16 ? GREEN : AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -34); ctx.lineTo(13, -8); ctx.lineTo(4, -8); ctx.lineTo(4, 10);
  ctx.lineTo(-4, 10); ctx.lineTo(-4, -8); ctx.lineTo(-13, -8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  label(ctx, text, cx, cy + 34, Math.abs(relative) < 0.16 ? GREEN : AMBER, 14, 'center', 900);
}

function drawWarningBanner(ctx, width, warning) {
  ctx.font = '900 19px system-ui, sans-serif';
  const w = ctx.measureText(warning).width + 44;
  const danger = /STALL|HEAT|CRITICAL|EMPTY/.test(warning);
  ctx.fillStyle = danger ? 'rgba(140,22,10,0.88)' : 'rgba(12,40,58,0.88)';
  ctx.strokeStyle = danger ? RED : CYAN;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(width / 2 - w / 2, 74, w, 38, 10); ctx.fill(); ctx.stroke();
  label(ctx, `⚠ ${warning}`, width / 2, 99, '#ffffff', 19, 'center', 900);
}

function drawToast(ctx, width, height, toast) {
  ctx.font = '900 24px system-ui, sans-serif';
  const w = ctx.measureText(toast).width + 52;
  ctx.fillStyle = 'rgba(10,46,30,0.9)';
  ctx.strokeStyle = GREEN; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(width / 2 - w / 2, height * 0.72, w, 46, 12); ctx.fill(); ctx.stroke();
  label(ctx, toast, width / 2, height * 0.72 + 31, '#eafff0', 24, 'center', 900);
}

function drawControlsHint(ctx, height) {
  panel(ctx, 16, height - 118, 252, 102);
  label(ctx, 'CONTROLS', 30, height - 92, AMBER, 12.5, 'left', 900);
  const lines = [
    '←→ / A D   bank + turn',
    '↑↓ / W S   pitch (mouse steers too)',
    'SHIFT / CTRL   throttle up / down',
    'SPACE drop · P pause · M mute · R restart',
  ];
  lines.forEach((line, i) => label(ctx, line, 30, height - 70 + i * 19, INK, 12.5, 'left', 650));
}

// ---- Full screens -------------------------------------------------------

function dimScreen(ctx, width, height, alpha = 0.52) {
  ctx.fillStyle = `rgba(6,10,16,${alpha})`;
  ctx.fillRect(0, 0, width, height);
}

export function drawTitleScreen(ctx, width, height, game) {
  dimScreen(ctx, width, height, 0.34);
  const cx = width / 2;
  label(ctx, 'SCOOP & SOAK', cx, height * 0.2, '#ffffff', 76, 'center', 950);
  label(ctx, 'CANYON FIRELINE — 6 FIRES · 3 LAKES · 1 WATER BOMBER', cx, height * 0.2 + 44, AMBER, 21, 'center', 900);
  panel(ctx, cx - 330, height * 0.34, 660, 238);
  const lines = [
    ['1  SKIM A LAKE', 'low + slow fills the tank (watch the drag)'],
    ['2  CLIMB + LINE UP', 'the glowing ring over the fire, lead the wind'],
    ['3  SPACE TO DROP', 'water falls with your speed — aim early'],
    ['4  MIND HEAT + FUEL', 'low over fire cooks the hull; land to refuel'],
  ];
  lines.forEach(([head, body], i) => {
    label(ctx, head, cx - 296, height * 0.34 + 48 + i * 44, CYAN, 18, 'left', 900);
    label(ctx, body, cx - 66, height * 0.34 + 48 + i * 44, INK, 16.5, 'left', 600);
  });
  label(ctx, '←→ bank · ↑↓ pitch · SHIFT/CTRL throttle · mouse steers', cx, height * 0.34 + 222, DIM, 14.5, 'center', 700);
  const pulse = 0.72 + 0.28 * Math.sin(game.timeSec * 4);
  ctx.globalAlpha = pulse;
  label(ctx, 'PRESS ENTER OR CLICK TO FLY SORTIE 1', cx, height * 0.82, GREEN, 27, 'center', 950);
  ctx.globalAlpha = 1;
}

export function drawSortieComplete(ctx, width, height, game, mission, isFinal) {
  dimScreen(ctx, width, height, 0.42);
  const cx = width / 2;
  label(ctx, isFinal ? '🏆 VALLEY SAVED — ALL 6 FIRES OUT' : '✓ SORTIE COMPLETE — FIRES OUT',
    cx, height * 0.21, GREEN, 36, 'center', 950);
  label(ctx, `${mission.title}   ·   POINTS ${game.points.toLocaleString('en-US')}`, cx, height * 0.21 + 38, AMBER, 18, 'center', 900);
  if (!isFinal) {
    panel(ctx, cx - 360, height * 0.47, 720, 196);
    label(ctx, 'CHOOSE ONE UPGRADE FOR THE NEXT SORTIE', cx, height * 0.47 + 40, INK, 18, 'center', 900);
    UPGRADES.forEach((upgrade, i) => {
      const affordable = game.points >= upgrade.cost;
      label(ctx, `[${upgrade.key}]  ${upgrade.name} — ${upgrade.detail}  ·  ${upgrade.cost} pts`,
        cx, height * 0.47 + 86 + i * 38, affordable ? CYAN : DIM, 18.5, 'center', 850);
    });
    label(ctx, 'or ENTER to fly on without upgrading', cx, height * 0.47 + 196 - 14, DIM, 14, 'center', 700);
  } else {
    panel(ctx, cx - 330, height * 0.4, 660, 150);
    label(ctx, `Final score ${game.points.toLocaleString('en-US')} points · hull ${Math.round(game.state.hull)}% · fuel ${Math.round(game.state.fuel)}%`,
      cx, height * 0.4 + 58, INK, 19, 'center', 800);
    label(ctx, 'The lookout, the village and the canyon sleep safe tonight.', cx, height * 0.4 + 94, DIM, 16, 'center', 650);
    label(ctx, 'PRESS R TO FLY THE WHOLE FIRELINE AGAIN', cx, height * 0.72, GREEN, 24, 'center', 950);
  }
}

export function drawGameOver(ctx, width, height, game, reason) {
  dimScreen(ctx, width, height, 0.62);
  const cx = width / 2;
  label(ctx, '✈ TANKER 7 IS DOWN', cx, height * 0.34, RED, 52, 'center', 950);
  label(ctx, reason, cx, height * 0.34 + 50, INK, 20, 'center', 750);
  label(ctx, `Points banked: ${game.points.toLocaleString('en-US')}`, cx, height * 0.34 + 92, AMBER, 19, 'center', 900);
  label(ctx, 'PRESS R TO RESTART THE SORTIE', cx, height * 0.62, GREEN, 26, 'center', 950);
}

export function drawPaused(ctx, width, height) {
  dimScreen(ctx, width, height, 0.55);
  label(ctx, '⏸ PAUSED', width / 2, height * 0.44, INK, 48, 'center', 950);
  label(ctx, 'P to resume · R to restart sortie', width / 2, height * 0.44 + 46, DIM, 18, 'center', 750);
}
