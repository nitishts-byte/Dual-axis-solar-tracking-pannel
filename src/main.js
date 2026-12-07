// Main application bootstrap, UI bindings, and real-time 3D simulation loop
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const {
    state,
    addSerialLog,
    registerAllPins,
    createDefaultWires,
    solveCircuit,
    updateOpticalPhysics,
    renderOLEDDisplays,
    stepMcuAndServos,
    resetMcuBoot,
    handleSerialCommand,
    generateArduinoSketch,
    highlightCpp,
    initWorkbenchInteractions,
    renderWires,
    renderFlashlight,
    renderMultimeterProbes,
    updateMultimeterReadout,
    refreshLdrPopoverStats,
    LAYOUT_3D,
  } = SL;

  let lastLogCount = 0;
  let lastUiRefreshMs = 0;

  function bootstrap() {
    registerAllPins();
    const container3d = document.getElementById('workbench-3d-container');
    SL.Scene3D.init3DScene(container3d);

    state.wires = createDefaultWires();

    initWorkbenchInteractions(() => {
      refreshHardwareIndicators();
      renderDiagnosticsAndNets();
      updateMultimeterReadout();
    });

    bindToolbarEvents();
    bindRightPanelEvents();
    refreshCodeViewer();

    // Initial solve & boot
    updateOpticalPhysics();
    solveCircuit(0);
    resetMcuBoot();

    renderWires();
    renderOLEDDisplays();
    SL.Scene3D.update3DScene();
    refreshHardwareIndicators();
    renderDiagnosticsAndNets();

    requestAnimationFrame(tick);
  }

  let prevTime = performance.now();

  function tick(now) {
    const dtMs = Math.min(80, now - prevTime);
    prevTime = now;

    if (state.running) {
      // Auto Sun Sweep mode moves the 3D sun smoothly across a front sky arc
      if (state.flashlight.autoSun) {
        state.flashlight.enabled = true;
        state.flashlight.sunAngle += dtMs * 0.00055;
        const a = state.flashlight.sunAngle;
        const rig = LAYOUT_3D.rig;
        state.flashlight.wx = rig.x + Math.sin(a) * 9.2;
        state.flashlight.wy = 9.5 + Math.cos(a * 1.4) * 4.4;
        state.flashlight.wz = rig.z + 6.4 + Math.cos(a) * 2.2;
      }

      updateOpticalPhysics();
      solveCircuit(dtMs / 1000);
      stepMcuAndServos(dtMs);
    } else {
      solveCircuit(0);
    }

    renderOLEDDisplays();
    SL.Scene3D.update3DScene();
    refreshHardwareIndicators();
    refreshLdrPopoverStats();
    syncSerialLogDom();

    if (now - lastUiRefreshMs > 250) {
      lastUiRefreshMs = now;
      renderDiagnosticsAndNets();
      if (state.mode === 'probe') {
        updateMultimeterReadout();
      }
    }

    requestAnimationFrame(tick);
  }

  function refreshHardwareIndicators() {
    // Topbar HUD pills
    const railEl = document.getElementById('hud-rail');
    const solEl = document.getElementById('hud-solar');
    const battEl = document.getElementById('hud-batt');
    if (railEl) {
      railEl.textContent = `${state.mcu.rail5V.toFixed(2)}V`;
      railEl.style.color = state.mcu.powered ? '#38bdf8' : '#ef4444';
    }
    if (solEl) solEl.textContent = `${(state.solar.powerMw / 1000).toFixed(2)}W`;
    if (battEl) battEl.textContent = `${Math.round(state.battery.soc * 100)}%`;

    // Mini telemetry strip in Serial tab
    const mp = document.getElementById('mini-pan');
    const mt = document.getElementById('mini-tilt');
    const mv = document.getElementById('mini-v');
    const mi = document.getElementById('mini-i');
    const mpow = document.getElementById('mini-p');
    if (mp) mp.textContent = `${Math.round(state.servos.pan)}°`;
    if (mt) mt.textContent = `${Math.round(state.servos.tilt)}°`;
    if (mv) mv.textContent = `${state.ina219.busV.toFixed(2)} V`;
    if (mi) mi.textContent = `${state.ina219.currentMa.toFixed(1)} mA`;
    if (mpow) mpow.textContent = `${Math.round(state.ina219.powerMw)} mW`;
  }

  function syncSerialLogDom() {
    if (state.mcu.serialLogs.length === lastLogCount) return;
    lastLogCount = state.mcu.serialLogs.length;

    const out = document.getElementById('serial-output');
    if (!out) return;
    out.innerHTML = state.mcu.serialLogs
      .map((entry) => `<div class="serial-line ${entry.kind}">[${entry.ts}s] ${escapeHtml(entry.text)}</div>`)
      .join('');

    const auto = document.getElementById('serial-autoscroll');
    if (auto && auto.checked) {
      out.scrollTop = out.scrollHeight;
    }
  }

  function renderDiagnosticsAndNets() {
    const diagEl = document.getElementById('diag-list');
    const netsEl = document.getElementById('nets-list');
    if (!diagEl || !netsEl) return;

    diagEl.innerHTML = state.solved.diagnostics
      .map(
        (d) => `<div class="diag-item ${d.level}">
          <div style="font-weight:700;margin-bottom:2px;">${escapeHtml(d.title)}</div>
          <div style="color:var(--text-dim);font-size:11px;">${escapeHtml(d.msg)}</div>
        </div>`
      )
      .join('');

    const rows = [];
    for (const net of state.solved.netInfo.values()) {
      if (net.pins.length < 2) continue;
      rows.push(`<div class="net-row">
        <span>${escapeHtml(net.label)} <small style="color:var(--text-muted)">(${net.pins.length} pins)</small></span>
        <span class="net-v">${net.voltage.toFixed(2)}V</span>
      </div>`);
    }
    netsEl.innerHTML = rows.slice(0, 18).join('');
  }

  function bindToolbarEvents() {
    const banner = document.getElementById('mode-banner');
    const dmmWidget = document.getElementById('dmm-widget');

    const setMode = (mode) => {
      state.mode = mode;
      state.wireStartPinId = null;
      SL.Scene3D?.updateDraftWire3D(null, null);

      document.querySelectorAll('[data-mode]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-mode') === mode);
      });

      dmmWidget.classList.toggle('hidden', mode !== 'probe');

      if (mode === 'interact') {
        banner.innerHTML = '<strong>3D Interact:</strong> Orbit with mouse drag, scroll to zoom. Drag the <strong>☀ 3D Sun</strong>, click any <strong>LDR</strong> to adjust lux, or click the <strong>SPDT Switch</strong>.';
      } else if (mode === 'wire') {
        banner.innerHTML = '<strong>3D Wire Mode:</strong> Click any 3D pin or breadboard hole to start a jumper wire, then click a target pin. Click a wire &amp; press <strong>Del</strong> to remove.';
      } else if (mode === 'probe') {
        banner.innerHTML = '<strong>3D Multimeter Mode:</strong> Select Red (+) or Black (COM) probe, then click any 3D pin or breadboard hole to measure live voltage, mA, Ω, or continuity.';
      }
      renderMultimeterProbes();
      updateMultimeterReadout();
    };

    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.onclick = () => setMode(btn.getAttribute('data-mode'));
    });

    document.getElementById('dmm-close').onclick = () => setMode('interact');

    // Wire color palette
    document.querySelectorAll('#wire-palette .swatch').forEach((sw) => {
      sw.onclick = () => {
        state.activeWireColor = sw.getAttribute('data-color');
        document.querySelectorAll('#wire-palette .swatch').forEach((s) => s.classList.remove('active'));
        sw.classList.add('active');
        if (state.mode !== 'wire') setMode('wire');
      };
    });

    // Sim Play/Pause
    const simBtn = document.getElementById('btn-sim-toggle');
    simBtn.onclick = () => {
      state.running = !state.running;
      simBtn.classList.toggle('sim-running', state.running);
      simBtn.classList.toggle('sim-paused', !state.running);
      document.getElementById('sim-status-icon').textContent = state.running ? '⏸' : '▶';
      document.getElementById('sim-status-text').textContent = state.running ? 'Running' : 'Paused';
    };

    // Flashlight Toggle & Intensity Slider
    const flBtn = document.getElementById('btn-flashlight');
    flBtn.onclick = () => {
      state.flashlight.enabled = !state.flashlight.enabled;
      flBtn.classList.toggle('active', state.flashlight.enabled);
      renderFlashlight();
    };

    const flSlider = document.getElementById('flashlight-power');
    const flVal = document.getElementById('flashlight-power-val');
    flSlider.oninput = () => {
      state.flashlight.lux = Number(flSlider.value);
      flVal.textContent = `${Math.round(state.flashlight.lux / 1000)}k lx`;
      renderFlashlight();
    };

    // Auto Sun Sweep
    const autoBtn = document.getElementById('btn-auto-sun');
    autoBtn.onclick = () => {
      state.flashlight.autoSun = !state.flashlight.autoSun;
      autoBtn.classList.toggle('active', state.flashlight.autoSun);
      if (state.flashlight.autoSun && !state.flashlight.enabled) {
        state.flashlight.enabled = true;
        flBtn.classList.add('active');
      }
      renderFlashlight();
    };

    // Reset Wiring
    document.getElementById('btn-reset-wires').onclick = () => {
      state.wires = createDefaultWires();
      state.selectedWireId = null;
      state.wireStartPinId = null;
      SL.Scene3D?.updateDraftWire3D(null, null);
      solveCircuit(0);
      renderWires();
      renderDiagnosticsAndNets();
      addSerialLog('SYS: Restored default Dual-Axis Solar Tracker wiring.', 'cmd');
    };

    // 3D Camera View Presets
    document.querySelectorAll('[data-cam]').forEach((btn) => {
      btn.onclick = () => {
        SL.Scene3D?.setCameraPreset(btn.getAttribute('data-cam'));
      };
    });

    // Multimeter Controls
    document.querySelectorAll('.dmm-mode').forEach((b) => {
      b.onclick = () => {
        state.dmm.mode = b.getAttribute('data-dmm');
        document.querySelectorAll('.dmm-mode').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        updateMultimeterReadout();
      };
    });
    document.getElementById('probe-select-red').onclick = () => {
      state.dmm.activeProbe = 'red';
      document.getElementById('probe-select-red').classList.add('active');
      document.getElementById('probe-select-black').classList.remove('active');
    };
    document.getElementById('probe-select-black').onclick = () => {
      state.dmm.activeProbe = 'black';
      document.getElementById('probe-select-black').classList.add('active');
      document.getElementById('probe-select-red').classList.remove('active');
    };
  }

  function bindRightPanelEvents() {
    document.querySelectorAll('.panel-tabs .tab-btn').forEach((tab) => {
      tab.onclick = () => {
        const target = tab.getAttribute('data-tab');
        document.querySelectorAll('.panel-tabs .tab-btn').forEach((t) => t.classList.remove('active'));
        document.querySelectorAll('.right-pane .tab-content').forEach((c) => c.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById(`tab-${target}`).classList.add('active');
      };
    });

    const tolIn = document.getElementById('cfg-tolerance');
    const stepIn = document.getElementById('cfg-step');
    const delIn = document.getElementById('cfg-delay');

    const applyTuning = () => {
      state.sketchConfig.tolerance = Math.max(5, Math.min(150, Number(tolIn.value) || 25));
      state.sketchConfig.stepDeg = Math.max(1, Math.min(15, Number(stepIn.value) || 2));
      state.sketchConfig.loopDelayMs = Math.max(20, Math.min(500, Number(delIn.value) || 60));
      refreshCodeViewer();
    };

    [tolIn, stepIn, delIn].forEach((inp) => inp.addEventListener('input', applyTuning));

    document.getElementById('btn-upload-sketch').onclick = () => {
      applyTuning();
      addSerialLog('Compiling SolarTracker_DualAxis.ino... Done (12,480 bytes flash).', 'cmd');
      addSerialLog('Uploading to ATmega328P via Optiboot...', 'cmd');
      resetMcuBoot();
      state.mcu.rxFlash = 250;
      state.mcu.txFlash = 250;
      document.querySelector('.panel-tabs .tab-btn[data-tab="serial"]').click();
    };

    document.getElementById('btn-serial-clear').onclick = () => {
      state.mcu.serialLogs = [];
      lastLogCount = 0;
      document.getElementById('serial-output').innerHTML = '';
    };

    document.getElementById('serial-form').onsubmit = (evt) => {
      evt.preventDefault();
      const inp = document.getElementById('serial-input');
      handleSerialCommand(inp.value);
      inp.value = '';
      syncSerialLogDom();
    };
  }

  function refreshCodeViewer() {
    const codeEl = document.querySelector('#arduino-code-view code');
    if (codeEl) {
      codeEl.innerHTML = highlightCpp(generateArduinoSketch());
    }
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
