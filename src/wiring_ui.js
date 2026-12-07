// Interactive 3D wiring, multimeter probes, draggable 3D sun/flashlight, LDR popover, and SPDT toggle
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { PINS, state, solveCircuit, resetMcuBoot } = SL;

  let onCircuitChanged = () => {};

  function initWorkbenchInteractions(callback) {
    onCircuitChanged = callback;

    const Scene3D = SL.Scene3D;
    const dom = Scene3D.getRendererDom();
    const tooltip = document.getElementById('hover-tooltip');
    if (!dom) return;

    let draggingSun = false;
    let downPos = { x: 0, y: 0 };
    let movedDist = 0;

    dom.addEventListener('pointerdown', (evt) => {
      downPos = { x: evt.clientX, y: evt.clientY };
      movedDist = 0;

      // Check if clicking directly on the 3D Sun / Flashlight orb
      if (state.flashlight.enabled) {
        const hits = Scene3D.raycastFromEvent(evt.clientX, evt.clientY, Scene3D.getInteractiveHitMeshes());
        if (hits.length > 0 && hits[0].object.userData.sunHandle) {
          draggingSun = true;
          state.flashlight.autoSun = false;
          const autoBtn = document.getElementById('btn-auto-sun');
          if (autoBtn) autoBtn.classList.remove('active');
          const controls = Scene3D.getControls();
          if (controls) controls.enabled = false;
          dom.style.cursor = 'grabbing';
          evt.stopImmediatePropagation();
          return;
        }
      }
    }, true);

    window.addEventListener('pointermove', (evt) => {
      movedDist = Math.max(movedDist, Math.hypot(evt.clientX - downPos.x, evt.clientY - downPos.y));

      if (draggingSun) {
        const pt = Scene3D.projectPointerToSunPlane(evt.clientX, evt.clientY);
        if (pt) {
          state.flashlight.wx = pt.x;
          state.flashlight.wy = pt.y;
          state.flashlight.wz = pt.z;
          Scene3D.update3DScene();
        }
        return;
      }

      // Only hover-raycast if pointer is over the 3D canvas
      const rect = dom.getBoundingClientRect();
      if (
        evt.clientX < rect.left ||
        evt.clientX > rect.right ||
        evt.clientY < rect.top ||
        evt.clientY > rect.bottom
      ) {
        tooltip.classList.add('hidden');
        Scene3D.setHoverPin(null);
        Scene3D.highlightBreadboardGroup3D(null);
        return;
      }

      // 1. Pin hover
      const pinHits = Scene3D.raycastFromEvent(evt.clientX, evt.clientY, Scene3D.getPinHitMeshes());
      let draftEnd = null;

      if (pinHits.length > 0) {
        const pinId = pinHits[0].object.userData.pinId;
        const pin = PINS.get(pinId);
        if (pin) {
          const v = state.solved.pinVoltage.get(pinId);
          const vStr = typeof v === 'number' ? `${v.toFixed(2)}V` : '—';
          tooltip.textContent = `${pin.comp} • ${pin.label} | ${vStr}`;
          tooltip.style.left = `${evt.clientX + 14}px`;
          tooltip.style.top = `${evt.clientY - 28}px`;
          tooltip.classList.remove('hidden');
          Scene3D.setHoverPin(pinId);
          Scene3D.highlightBreadboardGroup3D(pin.bbGroup);
          draftEnd = { x: pin.x, y: pin.y + 0.12, z: pin.z };
          dom.style.cursor = 'pointer';
        }
      } else {
        Scene3D.setHoverPin(null);
        Scene3D.highlightBreadboardGroup3D(null);

        // 2. Interactive component hover
        const interHits = Scene3D.raycastFromEvent(evt.clientX, evt.clientY, Scene3D.getInteractiveHitMeshes());
        if (interHits.length > 0) {
          const ud = interHits[0].object.userData;
          if (ud.sunHandle && state.flashlight.enabled) {
            tooltip.textContent = `☀ Drag 3D Sun / Flashlight (${(state.flashlight.lux / 1000).toFixed(1)}k lx)`;
            dom.style.cursor = 'grab';
          } else if (ud.spdtSwitch) {
            tooltip.textContent = `SPDT Power Switch — Click to toggle (${state.spdtOn ? 'ON' : 'OFF'})`;
            dom.style.cursor = 'pointer';
          } else if (ud.unoReset) {
            tooltip.textContent = 'Arduino Uno Reset Button — Click to reboot MCU';
            dom.style.cursor = 'pointer';
          } else if (ud.ldrKey) {
            const ldr = state.ldrs[ud.ldrKey];
            tooltip.textContent = `${ldr.name} • ${Math.round(ldr.lux).toLocaleString()} lx (Click to adjust)`;
            dom.style.cursor = 'pointer';
          }
          tooltip.style.left = `${evt.clientX + 14}px`;
          tooltip.style.top = `${evt.clientY - 28}px`;
          tooltip.classList.remove('hidden');
        } else {
          // 3. Wire hover
          const wireHits = Scene3D.raycastFromEvent(evt.clientX, evt.clientY, Scene3D.getWireHitMeshes());
          if (wireHits.length > 0) {
            const wid = wireHits[0].object.userData.wireId;
            const w = state.wires.find((x) => x.id === wid);
            if (w) {
              const p1 = PINS.get(w.from);
              const p2 = PINS.get(w.to);
              const v = state.solved.pinVoltage.get(w.from) ?? 0;
              tooltip.textContent = `Wire: ${p1?.comp} (${p1?.label}) ↔ ${p2?.comp} (${p2?.label}) | ${v.toFixed(2)}V`;
              tooltip.style.left = `${evt.clientX + 14}px`;
              tooltip.style.top = `${evt.clientY - 28}px`;
              tooltip.classList.remove('hidden');
              dom.style.cursor = 'pointer';
            }
          } else {
            tooltip.classList.add('hidden');
            dom.style.cursor = state.mode === 'interact' ? 'grab' : 'crosshair';
          }
        }
      }

      if (state.mode === 'wire' && state.wireStartPinId) {
        if (!draftEnd) {
          const benchPt = Scene3D.projectPointerToBench(evt.clientX, evt.clientY);
          if (benchPt) draftEnd = { x: benchPt.x, y: benchPt.y, z: benchPt.z };
        }
        Scene3D.updateDraftWire3D(state.wireStartPinId, draftEnd);
      }
    });

    window.addEventListener('pointerup', (evt) => {
      if (draggingSun) {
        draggingSun = false;
        const controls = Scene3D.getControls();
        if (controls) controls.enabled = true;
        dom.style.cursor = 'grab';
        return;
      }

      // Only trigger click actions on short clicks (not camera orbits)
      if (movedDist > 6) return;
      if (evt.target !== dom) return;

      // 1. Pin click (Wire Mode / Multimeter Mode)
      const pinHits = Scene3D.raycastFromEvent(evt.clientX, evt.clientY, Scene3D.getPinHitMeshes());
      if (pinHits.length > 0 && (state.mode === 'wire' || state.mode === 'probe')) {
        handlePinClick(pinHits[0].object.userData.pinId);
        return;
      }

      // 2. Interactive component click (SPDT, Reset, LDR)
      const interHits = Scene3D.raycastFromEvent(evt.clientX, evt.clientY, Scene3D.getInteractiveHitMeshes());
      if (interHits.length > 0) {
        const ud = interHits[0].object.userData;
        if (ud.spdtSwitch && state.mode !== 'wire') {
          state.spdtOn = !state.spdtOn;
          solveCircuit(0);
          onCircuitChanged();
          return;
        }
        if (ud.unoReset) {
          Scene3D.pulseResetButton();
          resetMcuBoot();
          onCircuitChanged();
          return;
        }
        if (ud.ldrKey && state.mode === 'interact') {
          openLdrPopover(ud.ldrKey, evt.clientX, evt.clientY);
          return;
        }
      }

      // 3. Pin click fallback in Interact mode
      if (pinHits.length > 0) {
        handlePinClick(pinHits[0].object.userData.pinId);
        return;
      }

      // 4. Wire click
      const wireHits = Scene3D.raycastFromEvent(evt.clientX, evt.clientY, Scene3D.getWireHitMeshes());
      if (wireHits.length > 0) {
        const wireId = wireHits[0].object.userData.wireId;
        state.selectedWireId = state.selectedWireId === wireId ? null : wireId;
        renderWires();
        updateSelectedWireInspector();
        return;
      }

      // 5. Empty bench click clears draft / selection
      if (state.wireStartPinId) {
        state.wireStartPinId = null;
        Scene3D.updateDraftWire3D(null, null);
      }
      if (state.selectedWireId) {
        state.selectedWireId = null;
        renderWires();
        updateSelectedWireInspector();
      }
    });

    // Keyboard shortcuts (Escape cancel wire, Delete remove selected wire)
    window.addEventListener('keydown', (evt) => {
      if (evt.key === 'Escape' && state.wireStartPinId) {
        state.wireStartPinId = null;
        Scene3D.updateDraftWire3D(null, null);
      }
      if ((evt.key === 'Delete' || evt.key === 'Backspace') && state.selectedWireId) {
        const tag = document.activeElement?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        deleteWire(state.selectedWireId);
      }
    });

    initLdrPopoverEvents();
  }

  function handlePinClick(pinId) {
    if (state.mode === 'wire') {
      if (!state.wireStartPinId) {
        state.wireStartPinId = pinId;
        const p = PINS.get(pinId);
        if (p) SL.Scene3D.updateDraftWire3D(pinId, { x: p.x, y: p.y + 0.3, z: p.z });
        return;
      }
      if (state.wireStartPinId === pinId) {
        state.wireStartPinId = null;
        SL.Scene3D.updateDraftWire3D(null, null);
        return;
      }
      const newId = `w_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      state.wires.push({
        id: newId,
        from: state.wireStartPinId,
        to: pinId,
        color: state.activeWireColor,
      });
      state.wireStartPinId = null;
      SL.Scene3D.updateDraftWire3D(null, null);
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

  function renderWires() {
    SL.Scene3D?.rebuild3DWires();
  }

  function renderFlashlight() {
    SL.Scene3D?.update3DScene();
  }

  function renderMultimeterProbes() {
    SL.Scene3D?.rebuild3DProbes();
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
      box.innerHTML = 'Click any 3D wire on the workbench to inspect or remove it.';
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
  SL.renderWires = renderWires;
  SL.renderFlashlight = renderFlashlight;
  SL.renderMultimeterProbes = renderMultimeterProbes;
  SL.updateMultimeterReadout = updateMultimeterReadout;
  SL.updateSelectedWireInspector = updateSelectedWireInspector;
  SL.refreshLdrPopoverStats = refreshLdrPopoverStats;
})();
