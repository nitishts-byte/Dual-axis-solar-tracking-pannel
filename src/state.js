// Central simulation and UI state store
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});

  const state = {
    running: true,
    mode: 'interact', // 'interact' | 'wire' | 'probe'
    activeWireColor: '#ef4444',
    wireStartPinId: null,
    selectedWireId: null,
    hoveredPinId: null,

    viewport: {
      zoom: 1,
      panX: 0,
      panY: 0,
    },

    flashlight: {
      enabled: true,
      wx: -10.5,
      wy: 10.5,
      wz: 3.5,
      lux: 28000,
      autoSun: false,
      sunAngle: 0.35,
    },

    // 4 Quadrant LDR sensors
    ldrs: {
      tl: { id: 'tl', name: 'LDR Top-Left (A0)', lux: 1200, manualOverride: false, manualLux: 1200, resistance: 3200, voltage: 3.78, adc: 774 },
      tr: { id: 'tr', name: 'LDR Top-Right (A1)', lux: 1200, manualOverride: false, manualLux: 1200, resistance: 3200, voltage: 3.78, adc: 774 },
      bl: { id: 'bl', name: 'LDR Bottom-Left (A2)', lux: 1200, manualOverride: false, manualLux: 1200, resistance: 3200, voltage: 3.78, adc: 774 },
      br: { id: 'br', name: 'LDR Bottom-Right (A3)', lux: 1200, manualOverride: false, manualLux: 1200, resistance: 3200, voltage: 3.78, adc: 774 },
    },

    // SPDT Slide Switch: true => COM<->NO (ON), false => COM<->NC (OFF)
    spdtOn: true,

    // 18650 Li-Ion Cell
    battery: {
      soc: 0.78,
      capacityMah: 2600,
      voltage: 3.96,
      charging: false,
      full: false,
      chargeCurrentMa: 0,
      dischargeCurrentMa: 0,
    },

    // 6V 1W Solar Panel electrical state
    solar: {
      irradianceNorm: 0.85,
      incidentFactor: 0.9,
      voc: 6.45,
      voltage: 5.42,
      currentMa: 152,
      powerMw: 824,
    },

    // 2x SG90 Servos (Pan = Azimuth D9, Tilt = Elevation D10)
    servos: {
      pan: 90,
      tilt: 72,
      targetPan: 90,
      targetTilt: 72,
      panPowered: true,
      tiltPowered: true,
    },

    // INA219 sensor measured values
    ina219: {
      i2cOk: true,
      powered: true,
      shuntConnected: true,
      busV: 5.42,
      currentMa: 152.0,
      powerMw: 824.0,
    },

    // Boost converter 5V output
    boost: {
      inputV: 3.96,
      outputV: 5.00,
      active: true,
      loadMa: 95,
    },

    // Arduino Uno MCU virtual state
    mcu: {
      powered: true,
      rail5V: 5.00,
      txFlash: 0,
      rxFlash: 0,
      ledL: false,
      uptimeMs: 0,
      serialLogs: [],
    },

    // OLED state
    oled: {
      powered: true,
      i2cOk: true,
    },

    // Editable sketch tuning constants
    sketchConfig: {
      tolerance: 25,
      stepDeg: 2,
      loopDelayMs: 60,
    },

    // Jumper wires: { id, from, to, color }
    wires: [],

    // Digital Multimeter
    dmm: {
      mode: 'V', // 'V' | 'I' | 'R' | 'C'
      activeProbe: 'red', // 'red' | 'black'
      redPin: 'uno.5V',
      blackPin: 'uno.GND1',
    },

    // Solved circuit graph & diagnostics
    solved: {
      pinNet: new Map(),
      netInfo: new Map(),
      pinVoltage: new Map(),
      pinCurrent: new Map(),
      diagnostics: [],
      rail5V: 0,
      gndNet: null,
    },
  };

  function addSerialLog(text, kind = 'info') {
    const now = state.mcu.uptimeMs;
    const sec = (now / 1000).toFixed(2).padStart(6, ' ');
    state.mcu.serialLogs.push({ ts: sec, text, kind });
    if (state.mcu.serialLogs.length > 180) {
      state.mcu.serialLogs.shift();
    }
  }

  SL.state = state;
  SL.addSerialLog = addSerialLog;
})();
