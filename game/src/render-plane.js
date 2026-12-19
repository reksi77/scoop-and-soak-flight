// The water bomber herself, drawn large in chase view: red-and-white
// high-wing airtanker on floats, prop blur, belly tank doors, tail number.
// She banks, pitches and shudders with the flight model so handling is visible.

export function drawWaterBomber(ctx, width, height, state, timeSec) {
  const cx = width / 2;
  const cy = height * 0.635 - state.pitchRad * height * 0.16;
  const bank = state.bankRad * 0.92;
  const shudder = state.warning.startsWith('STALL') ? Math.sin(timeSec * 42) * 3.2
    : state.scooping ? Math.sin(timeSec * 30) * 1.6 : 0;
  ctx.save();
  ctx.translate(cx, cy + shudder);
  ctx.rotate(bank);
  const S = Math.min(width, height) / 720; // scale unit: design at 720p
  ctx.scale(S, S);

  // Soft shadow blob under the aircraft sells height above the valley.
  ctx.fillStyle = 'rgba(10,14,10,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 118, 215, 30, 0, 0, Math.PI * 2); ctx.fill();

  drawWing(ctx);
  drawFloatsAndStruts(ctx);
  drawFuselage(ctx, state);
  drawTail(ctx);
  drawPropeller(ctx, state, timeSec);
  if (state.scooping) drawScoopPlumes(ctx, timeSec);
  ctx.restore();
}

function drawWing(ctx) {
  // High wing with red tips, slight dihedral, aileron hinge lines.
  const wingGrad = ctx.createLinearGradient(-265, 0, 265, 0);
  wingGrad.addColorStop(0, '#c1271b'); wingGrad.addColorStop(0.16, '#f4f1ea');
  wingGrad.addColorStop(0.5, '#ffffff'); wingGrad.addColorStop(0.84, '#f4f1ea');
  wingGrad.addColorStop(1, '#c1271b');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-268, -58); ctx.lineTo(-58, -84); ctx.lineTo(58, -84); ctx.lineTo(268, -58);
  ctx.lineTo(252, -32); ctx.lineTo(58, -50); ctx.lineTo(-58, -50); ctx.lineTo(-252, -32);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,30,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(90,70,60,0.5)';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 150, -68); ctx.lineTo(side * 148, -44);
    ctx.moveTo(side * 215, -62); ctx.lineTo(side * 210, -38);
    ctx.stroke();
    // Navigation lights: red left, green right.
    ctx.fillStyle = side < 0 ? '#ff3b30' : '#2ee66b';
    ctx.beginPath(); ctx.arc(side * 262, -46, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawFloatsAndStruts(ctx) {
  ctx.strokeStyle = '#8d9299'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * 34, 38); ctx.lineTo(side * 86, 84); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 58, 20); ctx.lineTo(side * 86, 84); ctx.stroke();
  }
  for (const side of [-1, 1]) {
    const floatGrad = ctx.createLinearGradient(0, 78, 0, 112);
    floatGrad.addColorStop(0, '#f7f4ec'); floatGrad.addColorStop(0.55, '#d8442c'); floatGrad.addColorStop(1, '#9c2415');
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.moveTo(side * 86 - 17, 88);
    ctx.quadraticCurveTo(side * 86 - 20, 108, side * 86, 112);
    ctx.quadraticCurveTo(side * 86 + 20, 108, side * 86 + 17, 88);
    ctx.quadraticCurveTo(side * 86, 78, side * 86 - 17, 88);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(70,30,20,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function drawFuselage(ctx, state) {
  const bodyGrad = ctx.createLinearGradient(-62, 0, 62, 0);
  bodyGrad.addColorStop(0, '#b9bec6'); bodyGrad.addColorStop(0.28, '#ffffff');
  bodyGrad.addColorStop(0.55, '#f2efe8'); bodyGrad.addColorStop(1, '#a8adb6');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-46, -52);
  ctx.quadraticCurveTo(-64, -6, -52, 44);
  ctx.quadraticCurveTo(-34, 72, 0, 74);
  ctx.quadraticCurveTo(34, 72, 52, 44);
  ctx.quadraticCurveTo(64, -6, 46, -52);
  ctx.quadraticCurveTo(0, -68, -46, -52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,60,55,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  // Red cheatline sweeping to the tail.
  ctx.fillStyle = '#c1271b';
  ctx.beginPath();
  ctx.moveTo(-58, 6); ctx.quadraticCurveTo(0, 22, 58, 6);
  ctx.lineTo(54, 30); ctx.quadraticCurveTo(0, 44, -54, 30);
  ctx.closePath(); ctx.fill();
  // Cockpit glass with sky reflection and two pilot silhouettes.
  const glass = ctx.createLinearGradient(0, -44, 0, -4);
  glass.addColorStop(0, '#bfe6ff'); glass.addColorStop(0.5, '#3d6e96'); glass.addColorStop(1, '#1d3d57');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-38, -10);
  ctx.quadraticCurveTo(-40, -40, 0, -44);
  ctx.quadraticCurveTo(40, -40, 38, -10);
  ctx.quadraticCurveTo(0, 0, -38, -10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(18,26,34,0.85)';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.arc(side * 17, -20, 8.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(side * 17 - 9, -13, 18, 9);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.moveTo(-30, -38); ctx.lineTo(-8, -40); ctx.lineTo(-22, -12); ctx.lineTo(-34, -14);
  ctx.closePath(); ctx.fill();
  // Side windows, door outline, rescue arrow, tail number on the rear fuselage.
  ctx.fillStyle = '#2c4a63';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.roundRect(side * (40 + i * 2) - 6, -8 + i * 13, 12, 9, 3);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#24303c';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TANKER 7', 0, 62);
  ctx.font = '700 10.5px system-ui, sans-serif';
  ctx.fillStyle = '#6a737d';
  ctx.fillText('CANYON FIRELINE', 0, -92);
  // Belly tank doors: shut lines that glow cyan as the tank fills.
  const fill = state.tankLitres / state.tankCapacity;
  ctx.strokeStyle = fill > 0.03 ? '#35c8e8' : 'rgba(80,90,100,0.65)';
  ctx.lineWidth = fill > 0.03 ? 3.4 : 2;
  ctx.beginPath();
  ctx.moveTo(-30, 70); ctx.lineTo(0, 76); ctx.lineTo(30, 70);
  ctx.stroke();
  if (fill > 0.03) {
    ctx.fillStyle = 'rgba(80,210,245,0.85)';
    ctx.beginPath(); ctx.ellipse(0, 71, 30 * fill, 4.5, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Exhaust stacks and cooling gills.
  ctx.fillStyle = '#4c5158';
  for (const side of [-1, 1]) ctx.fillRect(side * 52 - 4, 34, 8, 16);
}

function drawTail(ctx) {
  // Vertical fin rising behind the wing, red with white water-drop roundel.
  ctx.fillStyle = '#c1271b';
  ctx.beginPath();
  ctx.moveTo(-13, -70); ctx.lineTo(-8, -138); ctx.quadraticCurveTo(0, -150, 9, -138);
  ctx.lineTo(14, -70); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,20,12,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(0, -114, 11, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#1d7fb8';
  ctx.beginPath();
  ctx.moveTo(0, -123);
  ctx.quadraticCurveTo(6.5, -114, 6.5, -109);
  ctx.quadraticCurveTo(6.5, -103, 0, -103);
  ctx.quadraticCurveTo(-6.5, -103, -6.5, -109);
  ctx.quadraticCurveTo(-6.5, -114, 0, -123);
  ctx.fill();
  // Horizontal stabiliser.
  ctx.fillStyle = '#e9e5db';
  ctx.beginPath();
  ctx.moveTo(-96, -66); ctx.lineTo(-16, -76); ctx.lineTo(16, -76); ctx.lineTo(96, -66);
  ctx.lineTo(88, -52); ctx.lineTo(-88, -52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,70,60,0.45)'; ctx.stroke();
}

function drawPropeller(ctx, state, timeSec) {
  // Twin engine nacelles on the wing, translucent prop discs + blade flicker.
  for (const side of [-1, 1]) {
    const nx = side * 118, ny = -62;
    ctx.fillStyle = '#d8442c';
    ctx.beginPath(); ctx.ellipse(nx, ny + 4, 21, 17, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f4f1ea';
    ctx.beginPath(); ctx.ellipse(nx, ny - 2, 15, 11, 0, 0, Math.PI * 2); ctx.fill();
    const discAlpha = 0.1 + state.throttle * 0.16;
    ctx.fillStyle = `rgba(30,34,40,${discAlpha})`;
    ctx.beginPath(); ctx.ellipse(nx, ny, 13, 52, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(240,244,248,${0.25 + state.throttle * 0.4})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.ellipse(nx, ny, 13, 52, 0, 0, Math.PI * 2); ctx.stroke();
    const bladeAngle = timeSec * (14 + state.throttle * 40) + side;
    ctx.strokeStyle = 'rgba(24,28,34,0.8)';
    ctx.lineWidth = 5;
    for (let b = 0; b < 3; b++) {
      const a = bladeAngle + (b * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(nx, ny);
      ctx.lineTo(nx + Math.sin(a) * 11, ny + Math.cos(a) * 50);
      ctx.stroke();
    }
    ctx.fillStyle = '#2c3138';
    ctx.beginPath(); ctx.arc(nx, ny, 6, 0, Math.PI * 2); ctx.fill();
  }
}

function drawScoopPlumes(ctx, timeSec) {
  ctx.fillStyle = 'rgba(235,250,255,0.9)';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const phase = (timeSec * 3 + i * 0.31) % 1;
      const px = side * (86 + phase * 74);
      const py = 104 - Math.sin(phase * Math.PI) * 58;
      ctx.globalAlpha = 1 - phase * 0.8;
      ctx.beginPath(); ctx.arc(px, py, 3 + phase * 7, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
