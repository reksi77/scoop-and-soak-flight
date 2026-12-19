// Scene renderer: a projected heightfield canyon drawn far-to-near on canvas.
// Camera sits behind and above the bomber, looking along its heading, so the
// valley, lakes, runway, fires and target ring all read in one chase view.

import {
  terrainHeightAt, surfaceColourAt, pineTreesNear, villageHouses,
  LAKES, RUNWAY, VILLAGE, LOOKOUT, riverCentreX,
} from './world-terrain.js';

export function makeCamera(state, width, height) {
  const back = 58, up = 21;
  const camX = state.x - Math.sin(state.headingRad) * back;
  const camZ = state.z - Math.cos(state.headingRad) * back;
  const camY = state.altitudeM + up - state.pitchRad * 26;
  const focal = height * 0.86;
  const horizonY = height * 0.46 + state.pitchRad * height * 0.55;
  const sinH = Math.sin(state.headingRad), cosH = Math.cos(state.headingRad);
  return {
    width, height, focal, horizonY, camX, camY, camZ,
    // World point -> screen point, or null when behind the camera.
    project(x, y, z) {
      const dx = x - camX, dz = z - camZ;
      const forward = dx * sinH + dz * cosH;
      if (forward < 8) return null;
      const right = dx * cosH - dz * sinH;
      return {
        sx: width / 2 + (right / forward) * focal,
        sy: horizonY - ((y - camY) / forward) * focal,
        forward,
        scale: focal / forward,
      };
    },
  };
}

export function drawSky(ctx, camera, night, timeSec) {
  const { width, height, horizonY } = camera;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
  if (night > 0.6) {
    sky.addColorStop(0, '#070d24'); sky.addColorStop(0.7, '#16264d'); sky.addColorStop(1, '#3a2b3d');
  } else if (night > 0.1) {
    sky.addColorStop(0, '#2c4a7c'); sky.addColorStop(0.65, '#c97e4e'); sky.addColorStop(1, '#f2b06e');
  } else {
    sky.addColorStop(0, '#2e7fc4'); sky.addColorStop(0.55, '#79b8dd'); sky.addColorStop(1, '#f6d9a8');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  // Sun (or moon) with a warm halo, fixed to the north-west sky.
  const sunX = width * 0.78, sunY = height * (night > 0.6 ? 0.13 : 0.16);
  const halo = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 190);
  halo.addColorStop(0, night > 0.6 ? 'rgba(220,230,255,0.85)' : 'rgba(255,244,200,0.95)');
  halo.addColorStop(0.25, night > 0.6 ? 'rgba(160,180,240,0.25)' : 'rgba(255,205,120,0.4)');
  halo.addColorStop(1, 'rgba(255,205,120,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = night > 0.6 ? '#e8eeff' : '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, night > 0.6 ? 21 : 30, 0, Math.PI * 2); ctx.fill();
  if (night > 0.6) drawStars(ctx, width, horizonY);
  drawCloudBands(ctx, width, horizonY, night, timeSec);
}

function drawStars(ctx, width, horizonY) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 130; i++) {
    const x = ((i * 7919) % 1000) / 1000 * width;
    const y = ((i * 104729) % 1000) / 1000 * horizonY * 0.85;
    ctx.fillRect(x, y, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
  }
}

function drawCloudBands(ctx, width, horizonY, night, timeSec) {
  ctx.fillStyle = night > 0.6 ? 'rgba(30,42,78,0.5)' : 'rgba(255,252,246,0.5)';
  for (let i = 0; i < 7; i++) {
    const drift = ((timeSec * (3 + i) + i * 263) % (width + 420)) - 210;
    const y = horizonY * (0.1 + i * 0.09);
    const w = 110 + (i % 3) * 55;
    for (const [ox, oy, r] of [[0, 0, 0.32], [-0.34, 0.1, 0.22], [0.36, 0.08, 0.24]]) {
      ctx.beginPath();
      ctx.ellipse(drift + ox * w, y + oy * 26, w * r, 15 + (i % 3) * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Terrain: grid sampled in camera space, rows exponential in distance, each
// quad coloured by surface and shaded by slope so ridges catch the light.
export function drawTerrain(ctx, camera, state, mission) {
  const rows = [];
  for (let i = 0; i <= 30; i++) rows.push(26 * Math.pow(1.19, i)); // 26 m .. ~4.6 km
  const cols = 34;
  const sinH = Math.sin(state.headingRad), cosH = Math.cos(state.headingRad);
  const grid = rows.map((forward) => {
    const halfSpan = forward * 1.35 + 60;
    const row = [];
    for (let c = 0; c <= cols; c++) {
      const right = -halfSpan + (2 * halfSpan * c) / cols;
      const x = camera.camX + sinH * forward + cosH * right;
      const z = camera.camZ + cosH * forward - sinH * right;
      const y = terrainHeightAt(x, z);
      row.push({ x, y, z, screen: camera.project(x, y, z) });
    }
    return row;
  });
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], b = grid[r][c + 1], d = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.screen || !b.screen || !d.screen || !e.screen) continue;
      const midX = (a.x + d.x) / 2, midZ = (a.z + d.z) / 2, midY = (a.y + d.y) / 2;
      let scorch = 0;
      for (const fire of mission.fires) {
        const dist = Math.hypot(midX - fire.x, midZ - fire.z);
        if (dist < 260) scorch = Math.max(scorch, (1 - dist / 260) * Math.min(1, fire.maxIntensity));
      }
      const [red, green, blue] = surfaceColourAt(midX, midZ, midY, mission.night, scorch);
      const slopeShade = 0.82 + Math.min(0.36, Math.max(-0.2, (e.y - a.y) * 0.004));
      const haze = Math.min(0.62, rows[r] / 5200);
      const hazeColour = mission.night > 0.6 ? [22, 32, 62] : [196, 216, 228];
      const mix = (v, h) => Math.round(v * slopeShade * (1 - haze) + h * haze);
      ctx.fillStyle = `rgb(${mix(red, hazeColour[0])},${mix(green, hazeColour[1])},${mix(blue, hazeColour[2])})`;
      ctx.beginPath();
      ctx.moveTo(a.screen.sx, a.screen.sy);
      ctx.lineTo(b.screen.sx, b.screen.sy);
      ctx.lineTo(d.screen.sx, d.screen.sy);
      ctx.lineTo(e.screen.sx, e.screen.sy);
      ctx.closePath();
      ctx.fill();
    }
  }
  drawRunwayMarkings(ctx, camera, mission.night);
  drawLakeGlitter(ctx, camera, mission.night);
}

function drawRunwayMarkings(ctx, camera, night) {
  const corners = [
    [RUNWAY.x - RUNWAY.halfWidth, RUNWAY.z - RUNWAY.halfLength],
    [RUNWAY.x + RUNWAY.halfWidth, RUNWAY.z - RUNWAY.halfLength],
    [RUNWAY.x + RUNWAY.halfWidth, RUNWAY.z + RUNWAY.halfLength],
    [RUNWAY.x - RUNWAY.halfWidth, RUNWAY.z + RUNWAY.halfLength],
  ].map(([x, z]) => camera.project(x, terrainHeightAt(x, z) + 1.2, z));
  if (corners.some((p) => !p)) return;
  ctx.fillStyle = night > 0.6 ? '#23262e' : '#3c4048';
  ctx.beginPath();
  corners.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
  ctx.closePath(); ctx.fill();
  // Threshold bars, centreline dashes and edge lights down both sides.
  ctx.fillStyle = '#f4f6f8';
  for (let i = 0; i < 9; i++) {
    const z = RUNWAY.z - RUNWAY.halfLength + 40 + i * 72;
    const p = camera.project(RUNWAY.x, terrainHeightAt(RUNWAY.x, z) + 1.6, z);
    if (p) ctx.fillRect(p.sx - 2.2 * p.scale * 10, p.sy - 1.5, 4.4 * p.scale * 10, 3);
  }
  for (let i = 0; i <= 12; i++) {
    const z = RUNWAY.z - RUNWAY.halfLength + i * (RUNWAY.halfLength * 2 / 12);
    for (const side of [-1, 1]) {
      const p = camera.project(RUNWAY.x + side * RUNWAY.halfWidth, terrainHeightAt(RUNWAY.x, z) + 2.5, z);
      if (!p) continue;
      ctx.fillStyle = night > 0.3 ? '#ffd76a' : '#fff2b0';
      ctx.beginPath(); ctx.arc(p.sx, p.sy, Math.max(1.6, p.scale * 9), 0, Math.PI * 2); ctx.fill();
    }
  }
  const label = camera.project(RUNWAY.x, terrainHeightAt(RUNWAY.x, RUNWAY.z) + 26, RUNWAY.z);
  if (label && label.forward < 2600) drawWorldLabel(ctx, label, 'CANYON STRIP — LAND TO REFUEL', '#ffe9a8');
}

function drawLakeGlitter(ctx, camera, night) {
  for (const lake of LAKES) {
    const centre = camera.project(lake.x, 0, lake.z);
    if (!centre || centre.forward > 3200) continue;
    ctx.strokeStyle = night > 0.6 ? 'rgba(150,190,255,0.5)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = Math.max(1, centre.scale * 6);
    for (let i = 0; i < 5; i++) {
      const z = lake.z - lake.rz * 0.6 + i * lake.rz * 0.3;
      const a = camera.project(lake.x - lake.rx * 0.55, 0.6, z);
      const b = camera.project(lake.x + lake.rx * 0.4, 0.6, z + 26);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke(); }
    }
    if (centre.forward < 2400) drawWorldLabel(ctx, { ...centre, sy: centre.sy - 8 }, `${lake.name.toUpperCase()} — SKIM TO SCOOP`, '#bfeaff');
  }
}

export function drawWorldLabel(ctx, point, text, colour) {
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const w = ctx.measureText(text).width + 16;
  ctx.fillStyle = 'rgba(10,16,24,0.62)';
  ctx.beginPath(); ctx.roundRect(point.sx - w / 2, point.sy - 12, w, 22, 6); ctx.fill();
  ctx.fillStyle = colour;
  ctx.fillText(text, point.sx, point.sy + 3);
  ctx.textAlign = 'left';
}

// Trees, houses, tower: billboards sorted far-to-near with the fires.
export function drawGroundObjects(ctx, camera, state, mission, timeSec) {
  const items = [];
  for (const tree of pineTreesNear(state.x, state.z, 1500)) {
    const p = camera.project(tree.x, tree.groundY, tree.z);
    if (p && p.forward > 30) items.push({ depth: p.forward, draw: () => drawPine(ctx, p, tree, mission.night) });
  }
  for (const house of villageHouses()) {
    const p = camera.project(house.x, house.groundY, house.z);
    if (p) items.push({ depth: p.forward, draw: () => drawHouse(ctx, p, house, mission.night) });
  }
  const tower = camera.project(LOOKOUT.x, terrainHeightAt(LOOKOUT.x, LOOKOUT.z), LOOKOUT.z);
  if (tower) items.push({ depth: tower.forward, draw: () => drawLookoutTower(ctx, tower, mission.night) });
  for (const fire of mission.fires) {
    const p = camera.project(fire.x, fire.groundY, fire.z);
    if (p) items.push({ depth: p.forward - 4, draw: () => drawWildfire(ctx, camera, fire, timeSec, mission.night) });
  }
  items.sort((a, b) => b.depth - a.depth);
  for (const item of items) item.draw();
  drawTargetRings(ctx, camera, mission, timeSec);
  drawFallingWater(ctx, camera, mission);
  if (state.scooping) drawScoopSpray(ctx, camera, state, timeSec);
}

function drawPine(ctx, p, tree, night) {
  const h = tree.size * p.scale * 2.6;
  if (h < 3) return;
  const w = h * 0.34;
  ctx.fillStyle = night > 0.6 ? '#0d2b1a' : '#1d5c33';
  for (let tier = 0; tier < 3; tier++) {
    const baseY = p.sy - h * tier * 0.27;
    const tierW = w * (1 - tier * 0.26);
    ctx.beginPath();
    ctx.moveTo(p.sx - tierW, baseY);
    ctx.lineTo(p.sx, baseY - h * 0.52);
    ctx.lineTo(p.sx + tierW, baseY);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(p.sx - w * 0.07, p.sy - h * 0.08, w * 0.14, h * 0.1);
}

function drawHouse(ctx, p, house, night) {
  const w = 26 * p.scale * 2.2, h = 15 * p.scale * 2.2;
  if (w < 3) return;
  ctx.fillStyle = night > 0.6 ? '#4a4238' : '#e8dcc4';
  ctx.fillRect(p.sx - w / 2, p.sy - h, w, h);
  ctx.fillStyle = ['#b0402e', '#8a5a34', '#5d6e7a'][house.roof];
  ctx.beginPath();
  ctx.moveTo(p.sx - w * 0.62, p.sy - h);
  ctx.lineTo(p.sx, p.sy - h * 1.75);
  ctx.lineTo(p.sx + w * 0.62, p.sy - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = night > 0.3 ? '#ffd76a' : '#7a94a8';
  ctx.fillRect(p.sx - w * 0.3, p.sy - h * 0.68, w * 0.2, h * 0.3);
  ctx.fillRect(p.sx + w * 0.12, p.sy - h * 0.68, w * 0.2, h * 0.3);
}

function drawLookoutTower(ctx, p, night) {
  const h = 64 * p.scale * 2.4, w = 20 * p.scale * 2.4;
  if (h < 6) return;
  ctx.strokeStyle = night > 0.6 ? '#3a3230' : '#6b4a2c';
  ctx.lineWidth = Math.max(1.4, p.scale * 7);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(p.sx + side * w * 0.7, p.sy);
    ctx.lineTo(p.sx + side * w * 0.3, p.sy - h * 0.78);
    ctx.stroke();
  }
  ctx.fillStyle = night > 0.6 ? '#5a4a3a' : '#c8a06a';
  ctx.fillRect(p.sx - w * 0.62, p.sy - h, w * 1.24, h * 0.24);
  ctx.fillStyle = '#8a3b2a';
  ctx.beginPath();
  ctx.moveTo(p.sx - w * 0.78, p.sy - h);
  ctx.lineTo(p.sx, p.sy - h * 1.22);
  ctx.lineTo(p.sx + w * 0.78, p.sy - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillRect(p.sx - w * 0.4, p.sy - h * 0.94, w * 0.8, h * 0.12);
}

function drawWildfire(ctx, camera, fire, timeSec, night) {
  const base = camera.project(fire.x, fire.groundY, fire.z);
  if (!base) return;
  if (fire.intensity <= 0.04) {
    // Doused: wet black scar with a wisp of steam — the win reads clearly.
    ctx.fillStyle = 'rgba(18,16,14,0.75)';
    ctx.beginPath();
    ctx.ellipse(base.sx, base.sy, 90 * base.scale * 2, 20 * base.scale * 2, 0, 0, Math.PI * 2);
    ctx.fill();
    drawWorldLabel(ctx, { sx: base.sx, sy: base.sy - 46 * base.scale * 2 }, '✓ FIRE OUT', '#9fe8b0');
    return;
  }
  const spread = (64 + fire.intensity * 72) * base.scale * 2;
  const flameH = (58 + fire.intensity * 96) * base.scale * 2;
  // Smoke column leaning with the wind, drawn first so flames sit in front.
  for (let i = 0; i < 9; i++) {
    const t = i / 9;
    const wobble = Math.sin(timeSec * 1.3 + i * 1.7 + fire.x) * 14 * t;
    const sx = base.sx + wobble + t * t * 120 * base.scale * 2;
    const sy = base.sy - flameH * 0.55 - t * flameH * 2.1;
    const r = spread * (0.2 + t * 0.5);
    ctx.fillStyle = night > 0.6 ? `rgba(52,52,66,${0.5 - t * 0.3})` : `rgba(74,66,60,${0.52 - t * 0.3})`;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill();
  }
  // Layered flame tongues, outer red to white-hot core, flickering by time.
  const tongues = 11;
  for (let i = 0; i < tongues; i++) {
    const offset = (i / (tongues - 1) - 0.5) * spread * 1.7;
    const flicker = 0.78 + 0.34 * Math.sin(timeSec * 9 + i * 2.39 + fire.z);
    const h = flameH * flicker * (1 - Math.abs(i / (tongues - 1) - 0.5) * 0.85);
    const w = spread * 0.24;
    const layers = [['#c22e12', 1], ['#f06414', 0.72], ['#ffb02e', 0.46], ['#fff3b0', 0.24]];
    for (const [colour, k] of layers) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(base.sx + offset - w * k, base.sy);
      ctx.quadraticCurveTo(base.sx + offset - w * k * 0.4, base.sy - h * k * 0.62, base.sx + offset + Math.sin(timeSec * 7 + i) * w * 0.3, base.sy - h * k);
      ctx.quadraticCurveTo(base.sx + offset + w * k * 0.4, base.sy - h * k * 0.62, base.sx + offset + w * k, base.sy);
      ctx.closePath(); ctx.fill();
    }
  }
  // Rising embers.
  ctx.fillStyle = '#ffd76a';
  for (let i = 0; i < 16; i++) {
    const phase = (timeSec * 0.55 + i * 0.173) % 1;
    const ex = base.sx + Math.sin(i * 12.9 + phase * 6) * spread * (0.5 + phase);
    const ey = base.sy - phase * flameH * 2.1;
    ctx.globalAlpha = 1 - phase;
    ctx.fillRect(ex, ey, 2.6, 2.6);
  }
  ctx.globalAlpha = 1;
  if (base.forward < 1500) {
    drawWorldLabel(ctx, { sx: base.sx, sy: base.sy - flameH * 1.28 },
      `🔥 ${fire.label.toUpperCase()} ${Math.round(fire.intensity * 100)}%`, '#ffc9a3');
  }
}

// The glowing drop ring hovering over each live fire: lead it for wind+speed.
function drawTargetRings(ctx, camera, mission, timeSec) {
  let nearest = null;
  for (const fire of mission.fires) {
    const p = camera.project(fire.x, fire.groundY, fire.z);
    if (p && fire.intensity > 0.04 && (!nearest || p.forward < nearest.forward)) nearest = { fire, forward: p.forward };
  }
  for (const fire of mission.fires) {
    if (fire.intensity <= 0.04) continue;
    const centre = camera.project(fire.x, fire.groundY + 95, fire.z);
    if (!centre) continue;
    const radiusX = 165 * centre.scale * 2;
    const radiusY = radiusX * 0.34;
    const pulse = 0.75 + 0.25 * Math.sin(timeSec * 4.2);
    ctx.strokeStyle = `rgba(64,255,190,${pulse})`;
    ctx.lineWidth = Math.max(2.4, centre.scale * 14);
    ctx.setLineDash([16, 10]);
    ctx.lineDashOffset = -timeSec * 46;
    ctx.beginPath(); ctx.ellipse(centre.sx, centre.sy, radiusX, radiusY, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(64,255,190,0.9)';
    ctx.lineWidth = 2;
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      ctx.beginPath();
      ctx.moveTo(centre.sx + dx * radiusX * 1.08, centre.sy + dy * radiusY * 1.35);
      ctx.lineTo(centre.sx + dx * radiusX * 1.3, centre.sy + dy * radiusY * 1.9);
      ctx.stroke();
    }
    if (nearest && nearest.fire === fire) drawWorldLabel(ctx, { sx: centre.sx, sy: centre.sy - radiusY - 46 }, 'DROP RING — LEAD THE WIND', '#8affd8');
  }
}

function drawFallingWater(ctx, camera, mission) {
  for (const drop of mission.drops) {
    const head = camera.project(drop.x, drop.altitudeM, drop.z);
    if (!head) continue;
    const tail = camera.project(drop.x - drop.vx * 0.55, drop.altitudeM + 46, drop.z - drop.vz * 0.55);
    const width = Math.max(7, head.scale * 190);
    const gradient = ctx.createLinearGradient(0, tail ? tail.sy : head.sy - 90, 0, head.sy);
    gradient.addColorStop(0, 'rgba(190,235,255,0.12)');
    gradient.addColorStop(1, 'rgba(120,205,255,0.88)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(head.sx - width * 0.72, head.sy);
    ctx.lineTo((tail ? tail.sx : head.sx) - width * 0.2, tail ? tail.sy : head.sy - 90);
    ctx.lineTo((tail ? tail.sx : head.sx) + width * 0.2, tail ? tail.sy : head.sy - 90);
    ctx.lineTo(head.sx + width * 0.72, head.sy);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(230,250,255,0.9)';
    for (let i = 0; i < 22; i++) {
      const t = (i * 0.618) % 1;
      const px = head.sx + Math.sin(i * 39.7) * width * (0.25 + t * 0.55);
      const py = head.sy - t * (tail ? head.sy - tail.sy : 90);
      ctx.fillRect(px, py, 3, 5);
    }
  }
}

function drawScoopSpray(ctx, camera, state, timeSec) {
  const origin = camera.project(state.x, 1, state.z);
  if (!origin) return;
  ctx.fillStyle = 'rgba(235,250,255,0.92)';
  for (let i = 0; i < 46; i++) {
    const phase = (timeSec * 2.6 + i * 0.211) % 1;
    const side = i % 2 === 0 ? -1 : 1;
    const px = origin.sx + side * (26 + phase * 150) + Math.sin(i * 17.3) * 18;
    const py = origin.sy - Math.sin(phase * Math.PI) * 86 - phase * 22;
    ctx.globalAlpha = 1 - phase * 0.75;
    ctx.beginPath(); ctx.arc(px, py, 3.4 + phase * 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Wake V trailing behind the floats.
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 4;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(origin.sx + side * 30, origin.sy + 6);
    ctx.lineTo(origin.sx + side * 190, origin.sy + 120);
    ctx.stroke();
  }
}

export { riverCentreX, VILLAGE };
