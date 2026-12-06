// Interactive wiring, multimeter probes, draggable flashlight, LDR popover, and SPDT toggle
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { PINS, el, state, solveCircuit, resetMcuBoot } = SL;

  let onCircuitChanged = () => {};

  function initWorkbenchInteractions(callback) {
  onCircuitChanged = callback;

  const svg = document.getElementById('workbench-svg');
  const tooltip = document.getElementById('hover-tooltip');
  const draftLayer = document.getElementById('draft-wire-layer');

  let draggingFlashlight = false;
  let panning = false;
  let panStart = { x: 0, y: 0, vx: 0, vy: 0 };

  // Convert client mouse event to SVG logical coords (accounting for viewBox + zoom/pan)
  function clientToSvg(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX;
    pt.y = evt.clientY;
    const vp = document.getElementById('viewport-group');
    const ctm = vp.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const res = pt.matrixTransform(ctm.inverse());
    return { x: res.x, y: res.y };
  }

  // Pin & Breadboard Hole hover + click handling
  svg.addEventListener('pointerdown', (evt) => {
    const target = evt.target;

    // 1. Flashlight handle drag
    if (target.closest('#flashlight-handle')) {
      draggingFlashlight = true;
      state.flashlight.autoSun = false;
      const autoBtn = document.getElementById('btn-auto-sun');
      if (autoBtn) autoBtn.classList.remove('active');
      svg.setPointerCapture(evt.pointerId);
      evt.stopPropagation();
      return;
    }

    // 2. SPDT Switch click
    if (target.closest('#comp-spdt') && state.mode !== 'wire') {
      state.spdtOn = !state.spdtOn;
      solveCircuit(0);
      onCircuitChanged();
      evt.stopPropagation();
      return;
    }

    // 3. Arduino Reset Button
    if (target.closest('#btn-uno-reset')) {
      resetMcuBoot();
      onCircuitChanged();
      evt.stopPropagation();
      return;
    }

    // 4. LDR click (opens Lux Popover in Interact mode)
    const ldrEl = target.closest('.ldr-clickable');
    if (ldrEl && state.mode === 'interact') {
      openLdrPopover(ldrEl.getAttribute('data-ldr'), evt.clientX, evt.clientY);
      evt.stopPropagation();
      return;
    }

    // 5. Pin / Breadboard hole click
    const pinId = target.getAttribute('data-pin-id');
    if (pinId) {
      handlePinClick(pinId);
      evt.stopPropagation();
      return;
    }

    // 6. Wire click
    const wireId = target.getAttribute('data-wire-id');
    if (wireId) {
      state.selectedWireId = state.selectedWireId === wireId ? null : wireId;
      renderWires();
      updateSelectedWireInspector();
      evt.stopPropagation();
      return;
    }

    // 7. Background Pan
    if (state.wireStartPinId) {
      state.wireStartPinId = null;
      draftLayer.innerHTML = '';
      renderPinHighlights();
    }
    state.selectedWireId = null;
    renderWires();
    updateSelectedWireInspector();

    panning = true;
    panStart = {
      x: evt.clientX,
      y: evt.clientY,
      vx: state.viewport.panX,
      vy: state.viewport.panY,
    };
    svg.classList.add('panning');
  });

  svg.addEventListener('pointermove', (evt) => {
    const pos = clientToSvg(evt);

    if (draggingFlashlight) {
      state.flashlight.x = Math.max(30, Math.min(1380, pos.x));
      state.flashlight.y = Math.max(30, Math.min(790, pos.y));
      renderFlashlight();
      return;
    }

    if (panning) {
      const dx = (evt.clientX - panStart.x) / state.viewport.zoom;
      const dy = (evt.clientY - panStart.y) / state.viewport.zoom;
      state.viewport.panX = panStart.vx + dx;
      state.viewport.panY = panStart.vy + dy;
      applyViewportTransform();
      return;
    }

    // Draft wire rubber-band preview
    if (state.mode === 'wire' && state.wireStartPinId) {
      const p1 = PINS.get(state.wireStartPinId);
      if (p1) {
        draftLayer.innerHTML = '';
        el('path', {
          d: computeWirePath(p1.x, p1.y, pos.x, pos.y),
          stroke: state.activeWireColor,
          'stroke-width': 3.2,
          'stroke-dasharray': '6 4',
          fill: 'none',
          opacity: 0.9,
        }, draftLayer);
      }
    }

    // Hover Tooltip & Breadboard strip highlight
    const target = evt.target;
    const pinId = target.getAttribute('data-pin-id');
    if (pinId && PINS.has(pinId)) {
      const pin = PINS.get(pinId);
      const v = state.solved.pinVoltage.get(pinId);
      const vStr = typeof v === 'number' ? `${v.toFixed(2)}V` : '—';
      tooltip.textContent = `${pin.comp} • ${pin.label} | ${vStr}`;
      tooltip.style.left = `${evt.clientX + 14}px`;
      tooltip.style.top = `${evt.clientY - 28}px`;
      tooltip.classList.remove('hidden');

      highlightBreadboardGroup(pin.bbGroup);
    } else {
      tooltip.classList.add('hidden');
      highlightBreadboardGroup(null);
    }
  });

  window.addEventListener('pointerup', () => {
    draggingFlashlight = false;
    panning = false;
    svg.classList.remove('panning');
  });

  // Mouse wheel zoom
  svg.addEventListener('wheel', (evt) => {
    evt.preventDefault();
    const factor = evt.deltaY < 0 ? 1.1 : 0.9;
    state.viewport.zoom = Math.max(0.55, Math.min(2.4, state.viewport.zoom * factor));
    applyViewportTransform();
  }, { passive: false });

  // Keyboard shortcuts (Escape cancel wire, Delete remove selected wire)
  window.addEventListener('keydown', (evt) => {
    if (evt.key === 'Escape' && state.wireStartPinId) {
      state.wireStartPinId = null;
      draftLayer.innerHTML = '';
      renderPinHighlights();
    }
    if ((evt.key === 'Delete' || evt.key === 'Backspace') && state.selectedWireId) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      deleteWire(state.selectedWireId);
    }
  });

  // LDR Popover controls
  initLdrPopoverEvents();
}

function handlePinClick(pinId) {
  if (state.mode === 'wire') {
    const draftLayer = document.getElementById('draft-wire-layer');
    if (!state.wireStartPinId) {
      state.wireStartPinId = pinId;
      renderPinHighlights();
      return;
    }
    if (state.wireStartPinId === pinId) {
      state.wireStartPinId = null;
      draftLayer.innerHTML = '';
      renderPinHighlights();
      return;
    }
    // Create new jumper wire
    const newId = `w_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    state.wires.push({
      id: newId,
      from: state.wireStartPinId,
      to: pinId,
      color: state.activeWireColor,
    });
    state.wireStartPinId = null;
    draftLayer.innerHTML = '';
    renderPinHighlights();
    solveCircuit(0);
    renderWires();
    onCircuitChanged();
  } else if (state.mode === 'probe') {
    if (state.dmm.activeProbe === 'red') {
      state.dmm.redPin = pinId;
    } else {
      state.dmm.blackPin = pinId;
    }
    renderMultimeterProbes();
    updateMultimeterReadout();
  } else {
    // In Interact mode, clicking a pin in Wire-inspect style highlights its net
    state.selectedWireId = null;
  }
}

function deleteWire(wireId) {
  state.wires = state.wires.filter((w) => w.id !== wireId);
  if (state.selectedWireId === wireId) state.selectedWireId = null;
  solveCircuit(0);
  renderWires();
  updateSelectedWireInspector();
  onCircuitChanged();
}

function highlightBreadboardGroup(groupKey) {
  document.querySelectorAll('.bb-hole-hit.net-highlight').forEach((n) => n.classList.remove('net-highlight'));
  if (!groupKey) return;
  document.querySelectorAll(`.bb-hole-hit[data-bb-group="${groupKey}"]`).forEach((n) => {
    n.classList.add('net-highlight');
  });
}

function renderPinHighlights() {
  document.querySelectorAll('.pin-hit.wire-start').forEach((n) => n.classList.remove('wire-start'));
  if (state.wireStartPinId) {
    const elPin = document.querySelector(`[data-pin-id="${state.wireStartPinId}"]`);
    if (elPin) elPin.classList.add('wire-start');
  }
}

function applyViewportTransform() {
  const vp = document.getElementById('viewport-group');
  if (!vp) return;
  const { zoom, panX, panY } = state.viewport;
  const cx = 720;
  const cy = 420;
  vp.setAttribute(
    'transform',
    `translate(${cx}, ${cy}) scale(${zoom}) translate(${-cx + panX}, ${-cy + panY})`
  );
}

function computeWirePath(x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  const arch = Math.min(70, Math.max(18, dist * 0.22));
  // Smooth arch upward/outward so wires stay readable
  const c1x = x1 + dx * 0.25;
  const c1y = y1 + dy * 0.25 - arch * 0.55;
  const c2x = x1 + dx * 0.75;
  const c2y = y1 + dy * 0.75 - arch * 0.55;
  return `M ${x1} ${y1} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x2} ${y2}`;
}

function renderWires() {
  const layer = document.getElementById('wires-layer');
  if (!layer) return;
  layer.innerHTML = '';

  for (const w of state.wires) {
    const p1 = PINS.get(w.from);
    const p2 = PINS.get(w.to);
    if (!p1 || !p2) continue;
    const d = computeWirePath(p1.x, p1.y, p2.x, p2.y);
    const isSel = state.selectedWireId === w.id;

    // Outer contrast casing for dark/black wires
    el('path', {
      d,
      stroke: isSel ? '#38bdf8' : 'rgba(255,255,255,0.18)',
      'stroke-width': isSel ? 6.2 : 4.2,
      fill: 'none',
      'stroke-linecap': 'round',
      'pointer-events': 'none',
    }, layer);

    el('path', {
      d,
      stroke: w.color,
      'stroke-width': isSel ? 3.8 : 2.8,
      class: `jumper-wire${isSel ? ' selected' : ''}`,
      'data-wire-id': w.id,
      filter: 'url(#wire-shadow)',
    }, layer);

    // Pin boot endpoints
    el('circle', { cx: p1.x, cy: p1.y, r: 3.1, fill: w.color, stroke: '#0f172a', 'stroke-width': 0.8, 'pointer-events': 'none' }, layer);
    el('circle', { cx: p2.x, cy: p2.y, r: 3.1, fill: w.color, stroke: '#0f172a', 'stroke-width': 0.8, 'pointer-events': 'none' }, layer);
  }
}

function renderFlashlight() {
  const layer = document.getElementById('flashlight-layer');
  if (!layer) return;
  layer.innerHTML = '';

  const fl = state.flashlight;
  if (!fl.enabled) return;

  const r = 135 + (fl.lux / 50000) * 95;
  el('circle', {
    cx: fl.x, cy: fl.y, r,
    fill: 'url(#flashlight-beam)',
    'pointer-events': 'none',
  }, layer);

  // Draggable Sun / Flashlight Handle
  const grp = el('g', { id: 'flashlight-handle', style: 'cursor: grab;' }, layer);
  el('circle', { cx: fl.x, cy: fl.y, r: 20, fill: '#fef08a', stroke: '#f59e0b', 'stroke-width': 2.5, filter: 'url(#glow-led)' }, grp);
  el('circle', { cx: fl.x, cy: fl.y, r: 10, fill: '#ffffff', opacity: 0.75, 'pointer-events': 'none' }, grp);
  const txt = el('text', {
    x: fl.x, y: fl.y + 32, 'text-anchor': 'middle', fill: '#fde047',
    'font-size': 9.5, 'font-family': 'var(--mono)', 'font-weight': 700, 'pointer-events': 'none',
  }, grp);
  txt.textContent = `☀ ${(fl.lux / 1000).toFixed(1)}k lx`;
}

function renderMultimeterProbes() {
  const layer = document.getElementById('probes-layer');
  if (!layer) return;
  layer.innerHTML = '';
  if (state.mode !== 'probe') return;

  const drawProbe = (pinId, color, label) => {
    const p = PINS.get(pinId);
    if (!p) return;
    const grp = el('g', { 'pointer-events': 'none' }, layer);
    el('circle', { cx: p.x, cy: p.y, r: 7, fill: 'none', stroke: color, 'stroke-width': 2.5 }, grp);
    el('line', { x1: p.x, y1: p.y, x2: p.x + 14, y2: p.y - 26, stroke: '#cbd5e1', 'stroke-width': 2.5 }, grp);
    el('line', { x1: p.x + 14, y1: p.y - 26, x2: p.x + 26, y2: p.y - 46, stroke: color, 'stroke-width': 6, 'stroke-linecap': 'round' }, grp);
    const t = el('text', { x: p.x + 30, y: p.y - 44, fill: color, 'font-size': 10, 'font-family': 'var(--mono)', 'font-weight': 900 }, grp);
    t.textContent = label;
  };

  drawProbe(state.dmm.blackPin, '#94a3b8', 'COM');
  drawProbe(state.dmm.redPin, '#ef4444', 'V+');
}

function updateMultimeterReadout() {
  const readoutEl = document.getElementById('dmm-readout');
  const nodesEl = document.getElementById('dmm-nodes-info');
  const modeLbl = document.getElementById('dmm-mode-label');
  if (!readoutEl) return;

  const rPin = state.dmm.redPin;
  const bPin = state.dmm.blackPin;
  const rInfo = PINS.get(rPin);
  const bInfo = PINS.get(bPin);
  nodesEl.textContent = `R: ${rInfo ? rInfo.label : '—'} | B: ${bInfo ? bInfo.label : '—'}`;

  if (!rPin || !bPin) {
    readoutEl.textContent = '— —';
    return;
  }

  const vR = state.solved.pinVoltage.get(rPin) ?? 0;
  const vB = state.solved.pinVoltage.get(bPin) ?? 0;
  const nR = state.solved.pinNet.get(rPin);
  const nB = state.solved.pinNet.get(bPin);

  if (state.dmm.mode === 'V') {
    modeLbl.textContent = 'DC VOLTAGE (V)';
    readoutEl.textContent = `${(vR - vB).toFixed(2)} V`;
  } else if (state.dmm.mode === 'C') {
    modeLbl.textContent = 'CONTINUITY';
    readoutEl.textContent = nR === nB ? '0.0 Ω ♪' : 'OL (OPEN)';
  } else if (state.dmm.mode === 'R') {
    modeLbl.textContent = 'RESISTANCE (Ω)';
    if (nR === nB) {
      readoutEl.textContent = '0.0 Ω';
    } else if (rPin.startsWith('ina219.VIN') && bPin.startsWith('ina219.VIN')) {
      readoutEl.textContent = '0.10 Ω';
    } else {
      // Check if probing across an LDR or 10k resistor on breadboard
      readoutEl.textContent = inferResistanceReading(nR, nB);
    }
  } else if (state.dmm.mode === 'I') {
    modeLbl.textContent = 'BRANCH CURRENT (mA)';
    const pair = [rPin, bPin].join('|');
    if (pair.includes('ina219.VIN') || pair.includes('solar.POS') || pair.includes('tp4056.INP')) {
      readoutEl.textContent = `${state.solar.currentMa.toFixed(1)} mA`;
    } else if (pair.includes('batt') || pair.includes('tp4056.B')) {
      const ma = state.battery.charging ? state.battery.chargeCurrentMa : -state.battery.dischargeCurrentMa;
      readoutEl.textContent = `${ma.toFixed(1)} mA`;
    } else if (pair.includes('boost.OUT') || pair.includes('uno.5V') || pair.includes('bb.tp')) {
      readoutEl.textContent = `${state.boost.loadMa.toFixed(1)} mA`;
    } else {
      readoutEl.textContent = `${((Math.abs(vR - vB) / 10000) * 1000).toFixed(2)} mA`;
    }
  }
}

function inferResistanceReading(netA, netB) {
  const pins = ['tl', 'tr', 'bl', 'br'];
  const cols = [[3, 6], [9, 12], [15, 18], [21, 24]];
  for (let i = 0; i < 4; i++) {
    const nTop = state.solved.pinNet.get(`bb.c${cols[i][0]}`);
    const nSense = state.solved.pinNet.get(`bb.c${cols[i][1]}`);
    const nBot = state.solved.pinNet.get(`bb.j${cols[i][1]}`);
    if ((netA === nTop && netB === nSense) || (netB === nTop && netA === nSense)) {
      const r = state.ldrs[pins[i]].resistance;
      return r >= 1000 ? `${(r / 1000).toFixed(2)} kΩ` : `${Math.round(r)} Ω`;
    }
    if ((netA === nSense && netB === nBot) || (netB === nSense && netA === nBot)) {
      return '10.00 kΩ';
    }
  }
  return 'OL';
}

function updateSelectedWireInspector() {
  const box = document.getElementById('selected-wire-box');
  if (!box) return;
  if (!state.selectedWireId) {
    box.innerHTML = 'Click any wire on the workbench to inspect or remove it.';
    return;
  }
  const w = state.wires.find((x) => x.id === state.selectedWireId);
  if (!w) return;
  const p1 = PINS.get(w.from);
  const p2 = PINS.get(w.to);
  const v = state.solved.pinVoltage.get(w.from) ?? 0;
  box.innerHTML = `
    <div style="margin-bottom:6px;"><strong>From:</strong> ${p1?.comp} (${p1?.label})</div>
    <div style="margin-bottom:6px;"><strong>To:</strong> ${p2?.comp} (${p2?.label})</div>
    <div style="margin-bottom:8px;"><strong>Node Voltage:</strong> <span style="color:#38bdf8;font-family:var(--mono)">${v.toFixed(2)} V</span></div>
    <button id="btn-delete-selected-wire" class="mini-btn" style="background:#7f1d1d;color:#fecaca;border-color:#ef4444;padding:5px 10px;">🗑 Delete Wire (Del)</button>
  `;
  const delBtn = document.getElementById('btn-delete-selected-wire');
  if (delBtn) delBtn.onclick = () => deleteWire(w.id);
}

// LDR Lux Popover Logic
let activePopoverLdr = null;

function openLdrPopover(ldrKey, clientX, clientY) {
  activePopoverLdr = ldrKey;
  const pop = document.getElementById('ldr-popover');
  const ldr = state.ldrs[ldrKey];
  document.getElementById('ldr-pop-title').textContent = ldr.name;
  document.getElementById('ldr-lux-slider').value = Math.round(ldr.lux);
  document.getElementById('ldr-lock-override').checked = ldr.manualOverride;

  pop.style.left = `${Math.min(window.innerWidth - 290, Math.max(12, clientX + 12))}px`;
  pop.style.top = `${Math.min(window.innerHeight - 280, Math.max(60, clientY - 40))}px`;
  pop.classList.remove('hidden');
  refreshLdrPopoverStats();
}

function refreshLdrPopoverStats() {
  if (!activePopoverLdr) return;
  const pop = document.getElementById('ldr-popover');
  if (pop.classList.contains('hidden')) return;
  const ldr = state.ldrs[activePopoverLdr];
  document.getElementById('ldr-lux-readout').textContent = `${Math.round(ldr.lux).toLocaleString()} lx`;
  const rStr = ldr.resistance >= 1000 ? `${(ldr.resistance / 1000).toFixed(2)} kΩ` : `${Math.round(ldr.resistance)} Ω`;
  document.getElementById('ldr-res-val').textContent = rStr;
  document.getElementById('ldr-volt-val').textContent = `${ldr.voltage.toFixed(2)} V`;
  document.getElementById('ldr-adc-val').textContent = `${ldr.adc}`;
  if (!ldr.manualOverride) {
    document.getElementById('ldr-lux-slider').value = Math.round(ldr.lux);
  }
}

function initLdrPopoverEvents() {
  const pop = document.getElementById('ldr-popover');
  const slider = document.getElementById('ldr-lux-slider');
  const lock = document.getElementById('ldr-lock-override');

  document.getElementById('ldr-pop-close').onclick = () => {
    pop.classList.add('hidden');
    activePopoverLdr = null;
  };

  slider.oninput = () => {
    if (!activePopoverLdr) return;
    const ldr = state.ldrs[activePopoverLdr];
    ldr.manualOverride = true;
    ldr.manualLux = Number(slider.value);
    ldr.lux = ldr.manualLux;
    lock.checked = true;
    solveCircuit(0);
    refreshLdrPopoverStats();
  };

  lock.onchange = () => {
    if (!activePopoverLdr) return;
    const ldr = state.ldrs[activePopoverLdr];
    ldr.manualOverride = lock.checked;
    if (lock.checked) ldr.manualLux = Number(slider.value);
  };

  pop.querySelectorAll('.preset-row .mini-btn').forEach((btn) => {
    btn.onclick = () => {
      if (!activePopoverLdr) return;
      const val = Number(btn.getAttribute('data-lux'));
      const ldr = state.ldrs[activePopoverLdr];
      ldr.manualOverride = true;
      ldr.manualLux = val;
      ldr.lux = val;
      slider.value = val;
      lock.checked = true;
      solveCircuit(0);
      refreshLdrPopoverStats();
    };
  });
}

  SL.initWorkbenchInteractions = initWorkbenchInteractions;
  SL.deleteWire = deleteWire;
  SL.applyViewportTransform = applyViewportTransform;
  SL.renderWires = renderWires;
  SL.renderFlashlight = renderFlashlight;
  SL.renderMultimeterProbes = renderMultimeterProbes;
  SL.updateMultimeterReadout = updateMultimeterReadout;
  SL.updateSelectedWireInspector = updateSelectedWireInspector;
  SL.refreshLdrPopoverStats = refreshLdrPopoverStats;
})();
