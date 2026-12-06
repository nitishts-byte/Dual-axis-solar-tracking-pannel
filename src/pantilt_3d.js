// 3D-projected Pan-Tilt Gimbal, 2x SG90 Servos, 6V 1W Solar Panel & Physical Light Coupling
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { el, colX, LDR_BREADBOARD_LAYOUT, state } = SL;

  function norm3(v) {
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / m, v[1] / m, v[2] / m];
  }

  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  // Compute panel basis vectors from pan (0..180) and tilt (15..165)
  function getPanelBasis(panDeg, tiltDeg) {
    const a = ((panDeg - 90) * Math.PI) / 180; // yaw: + right
    const b = ((90 - tiltDeg) * Math.PI) / 180; // pitch: + up

    // Right vector U, Up vector V, Normal N
    const U = [Math.cos(a), 0, -Math.sin(a)];
    const V = [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)];
    const N = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
    return { U, V, N };
  }

  function updateOpticalPhysics() {
  const fl = state.flashlight;
  const rigCx = 230;
  const rigCy = 190;

  const { U, V, N } = getPanelBasis(state.servos.pan, state.servos.tilt);

  // Light direction vector L from Pan-Tilt center toward flashlight
  const dx = (fl.x - rigCx) / 170;
  const dy = (fl.y - rigCy) / 170;
  const L = norm3([dx, -dy, 0.92]);

  // Solar panel incidence cosine
  const cosPanel = Math.max(0.05, dot3(N, L));
  const distRig = Math.hypot(fl.x - rigCx, fl.y - rigCy);
  const rigBeam = fl.enabled ? Math.exp(-(distRig * distRig) / (2 * 260 * 260)) : 0.04;
  state.solar.incidentFactor = fl.enabled ? Math.max(0.08, cosPanel * (0.35 + 0.65 * rigBeam)) : 0.04;

  // Canted quadrant normals (cross-baffle geometry)
  const k = 0.42;
  const quadNormals = {
    tl: norm3([N[0] - k * U[0] + k * V[0], N[1] - k * U[1] + k * V[1], N[2] - k * U[2] + k * V[2]]),
    tr: norm3([N[0] + k * U[0] + k * V[0], N[1] + k * U[1] + k * V[1], N[2] + k * U[2] + k * V[2]]),
    bl: norm3([N[0] - k * U[0] - k * V[0], N[1] - k * U[1] - k * V[1], N[2] - k * U[2] - k * V[2]]),
    br: norm3([N[0] + k * U[0] - k * V[0], N[1] + k * U[1] - k * V[1], N[2] + k * U[2] - k * V[2]]),
  };

  // Also check proximity if user drags flashlight directly over the breadboard LDRs
  const nearBreadboard = fl.x > 430 && fl.y > 350;

  LDR_BREADBOARD_LAYOUT.forEach(({ key, pwrCol, senseCol }) => {
    const ldr = state.ldrs[key];
    if (ldr.manualOverride) {
      ldr.lux = ldr.manualLux;
      return;
    }
    if (!fl.enabled) {
      ldr.lux = 120;
      return;
    }

    let effLux = 160;
    if (nearBreadboard) {
      const bbX = (colX(pwrCol) + colX(senseCol)) / 2;
      const bbY = 482;
      const d = Math.hypot(fl.x - bbX, fl.y - bbY);
      const falloff = Math.exp(-(d * d) / (2 * 95 * 95));
      effLux += fl.lux * falloff;
    } else {
      const nDotL = Math.max(0, dot3(quadNormals[key], L));
      effLux += fl.lux * (0.25 + 0.75 * rigBeam) * Math.pow(nDotL, 1.55);
    }
    ldr.lux = Math.round(Math.max(10, Math.min(50000, effLux)));
  });
}

// Project 3D point (in local rig space) to 2D SVG coords around (cx, cy)
function proj(p, cx = 230, cy = 195) {
  const fov = 420;
  const z = p[2] + fov;
  const s = fov / Math.max(120, z);
  return [cx + p[0] * s, cy - p[1] * s];
}

function renderPanTilt3D() {
  const stage = document.getElementById('pantilt-3d-stage');
  if (!stage) return;
  stage.innerHTML = '';

  const pan = state.servos.pan;
  const tilt = state.servos.tilt;
  const { U, V, N } = getPanelBasis(pan, tilt);

  // 1. Base Pedestal + Pan SG90 Servo (fixed on workbench base, horn rotates)
  el('ellipse', { cx: 230, cy: 292, rx: 56, ry: 18, fill: '#0b111d', stroke: '#334155', 'stroke-width': 1.5 }, stage);
  // Blue SG90 Pan Servo body
  el('rect', { x: 204, y: 256, width: 52, height: 34, rx: 4, fill: '#0284c7', stroke: '#38bdf8', 'stroke-width': 1.2 }, stage);
  el('rect', { x: 196, y: 263, width: 68, height: 7, rx: 2, fill: '#0369a1' }, stage);
  const panLbl = el('text', { x: 230, y: 279, 'text-anchor': 'middle', fill: '#e0f2fe', 'font-size': 7.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, stage);
  panLbl.textContent = 'SG90 PAN';

  // Rotating Pan U-Bracket base
  const panRad = ((pan - 90) * Math.PI) / 180;
  const hornDx = Math.sin(panRad) * 26;
  el('line', { x1: 230 - Math.cos(panRad) * 28, y1: 252, x2: 230 + Math.cos(panRad) * 28, y2: 252, stroke: '#cbd5e1', 'stroke-width': 5, 'stroke-linecap': 'round' }, stage);
  // Bracket arms rising to pivot
  const armLeft = proj([-44 * Math.cos(panRad), -15, 44 * Math.sin(panRad)], 230, 215);
  const armRight = proj([44 * Math.cos(panRad), -15, -44 * Math.sin(panRad)], 230, 215);
  el('path', {
    d: `M ${armLeft[0]} ${armLeft[1]} L ${230 - Math.cos(panRad) * 26} 252 L ${230 + Math.cos(panRad) * 26} 252 L ${armRight[0]} ${armRight[1]}`,
    fill: 'none', stroke: '#94a3b8', 'stroke-width': 4.5, 'stroke-linejoin': 'round',
  }, stage);

  // Tilt SG90 Servo mounted on bracket side
  const tiltServoPos = [armRight[0] - 8, armRight[1] - 12];
  el('rect', {
    x: tiltServoPos[0] - 11, y: tiltServoPos[1] - 15, width: 22, height: 30, rx: 3,
    fill: '#0284c7', stroke: '#38bdf8', 'stroke-width': 1.1,
  }, stage);
  // Rotating white servo horn on Tilt Servo
  const tiltRad = ((tilt - 90) * Math.PI) / 180;
  el('circle', { cx: tiltServoPos[0], cy: tiltServoPos[1], r: 5.5, fill: '#f8fafc', stroke: '#475569' }, stage);
  el('line', {
    x1: tiltServoPos[0], y1: tiltServoPos[1],
    x2: tiltServoPos[0] + Math.cos(tiltRad) * 14,
    y2: tiltServoPos[1] + Math.sin(tiltRad) * 14,
    stroke: '#f8fafc', 'stroke-width': 3.5, 'stroke-linecap': 'round',
  }, stage);

  // 2. 6V 1W Solar Panel Plate in 3D
  const hw = 78; // half-width
  const hh = 56; // half-height
  const cy = 195;
  const cx = 230 + hornDx * 0.15;

  const pt = (u, v, n = 0) => [
    U[0] * u + V[0] * v + N[0] * n,
    U[1] * u + V[1] * v + N[1] * n,
    U[2] * u + V[2] * v + N[2] * n,
  ];

  // Back aluminum frame extrusion
  const backCorners = [
    proj(pt(-hw, hh, -8), cx, cy),
    proj(pt(hw, hh, -8), cx, cy),
    proj(pt(hw, -hh, -8), cx, cy),
    proj(pt(-hw, -hh, -8), cx, cy),
  ];
  el('polygon', {
    points: backCorners.map((p) => p.join(',')).join(' '),
    fill: '#334155', stroke: '#64748b', 'stroke-width': 1.2,
  }, stage);

  // Front Solar Panel Frame
  const frontCorners = [
    proj(pt(-hw, hh, 0), cx, cy),
    proj(pt(hw, hh, 0), cx, cy),
    proj(pt(hw, -hh, 0), cx, cy),
    proj(pt(-hw, -hh, 0), cx, cy),
  ];
  const facingFront = N[2] >= 0;

  // Dynamic brightness from solar incident factor
  const glare = Math.min(0.45, state.solar.incidentFactor * 0.42);
  el('polygon', {
    points: frontCorners.map((p) => p.join(',')).join(' '),
    fill: facingFront ? 'url(#solar-cell-grad)' : '#1e293b',
    stroke: '#cbd5e1',
    'stroke-width': 3.5,
    'stroke-linejoin': 'round',
  }, stage);

  if (facingFront) {
    // Solar cell grid lines (6 cols x 4 rows)
    for (let i = 1; i < 6; i++) {
      const u = -hw + (2 * hw * i) / 6;
      const p1 = proj(pt(u, hh - 3, 0.5), cx, cy);
      const p2 = proj(pt(u, -hh + 3, 0.5), cx, cy);
      el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#93c5fd', 'stroke-width': 0.9, opacity: 0.45 }, stage);
    }
    for (let j = 1; j < 4; j++) {
      const v = -hh + (2 * hh * j) / 4;
      const p1 = proj(pt(-hw + 3, v, 0.5), cx, cy);
      const p2 = proj(pt(hw - 3, v, 0.5), cx, cy);
      el('line', { x1: p1[0], y1: p1[1], x2: p2[0], y2: p2[1], stroke: '#93c5fd', 'stroke-width': 0.9, opacity: 0.45 }, stage);
    }
    // Specular sunlight sheen
    el('polygon', {
      points: frontCorners.map((p) => p.join(',')).join(' '),
      fill: '#fde047',
      opacity: glare.toFixed(2),
      'pointer-events': 'none',
    }, stage);
  }

  // 3. 4 Quadrant LDR Domes mounted at corners of solar panel
  const ldrMounts = [
    ['tl', -hw + 12, hh - 10],
    ['tr', hw - 12, hh - 10],
    ['bl', -hw + 12, -hh + 10],
    ['br', hw - 12, -hh + 10],
  ];
  ldrMounts.forEach(([key, u, v]) => {
    const p = proj(pt(u, v, 4), cx, cy);
    const lux = state.ldrs[key].lux;
    const bright = Math.min(1, Math.log10(Math.max(10, lux)) / 4.7);
    const col = bright > 0.65 ? '#fde047' : bright > 0.35 ? '#f59e0b' : '#92400e';
    const grp = el('g', { class: 'interactive-comp ldr-clickable', 'data-ldr': key }, stage);
    el('circle', { cx: p[0], cy: p[1], r: 7.5, fill: col, stroke: '#0f172a', 'stroke-width': 1.5, class: 'comp-outline' }, grp);
    const txt = el('text', {
      x: p[0], y: p[1] + 2.5, 'text-anchor': 'middle', fill: '#0f172a',
      'font-size': 6.5, 'font-family': 'var(--mono)', 'font-weight': 900,
    }, grp);
    txt.textContent = key.toUpperCase();
  });

  // Update rig telemetry readouts
  const angEl = document.getElementById('rig-angle-readout');
  if (angEl) angEl.textContent = `PAN: ${Math.round(pan)}°  TILT: ${Math.round(tilt)}°`;
  const solEl = document.getElementById('rig-solar-readout');
  if (solEl) solEl.textContent = `${state.solar.voltage.toFixed(2)}V  ${Math.round(state.solar.currentMa)}mA`;
}

  SL.updateOpticalPhysics = updateOpticalPhysics;
  SL.renderPanTilt3D = renderPanTilt3D;
})();
