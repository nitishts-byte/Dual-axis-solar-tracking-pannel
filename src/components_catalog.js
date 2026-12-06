// Hardware component definitions, pin coordinates, breadboard buses, and SVG rendering
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});

  const PINS = new Map();       // pinId -> { id, comp, label, x, y, role, bbGroup? }
  const BB_HOLES = [];          // ordered list of breadboard holes
  const BB_GROUPS = new Map();  // groupKey -> [pinId, ...]

  function regPin(id, comp, label, x, y, role = 'io', bbGroup = null) {
    const pin = { id, comp, label, x, y, role, bbGroup };
    PINS.set(id, pin);
    if (bbGroup) {
      if (!BB_GROUPS.has(bbGroup)) BB_GROUPS.set(bbGroup, []);
      BB_GROUPS.get(bbGroup).push(id);
    }
    return pin;
  }

  function colX(col) {
    return 498 + (col - 1) * 18;
  }

  function railX(idx) {
    // 25 holes in 5 blocks of 5
    return 502 + idx * 20 + Math.floor(idx / 5) * 6;
  }

  function registerAllPins() {
  PINS.clear();
  BB_HOLES.length = 0;
  BB_GROUPS.clear();

  // 1. Pan-Tilt Rig, Solar Panel & 2x SG90 Servos
  regPin('solar.POS', 'Solar Panel', 'SOLAR + (6V)', 92, 372, 'pwr_out');
  regPin('solar.NEG', 'Solar Panel', 'SOLAR - (GND)', 114, 372, 'gnd');

  regPin('servoPan.GND', 'Pan Servo (SG90)', 'GND (Brown)', 176, 372, 'gnd');
  regPin('servoPan.VCC', 'Pan Servo (SG90)', 'VCC +5V (Red)', 196, 372, 'pwr_in');
  regPin('servoPan.SIG', 'Pan Servo (SG90)', 'PWM SIG (Orange)', 216, 372, 'pwm');

  regPin('servoTilt.GND', 'Tilt Servo (SG90)', 'GND (Brown)', 282, 372, 'gnd');
  regPin('servoTilt.VCC', 'Tilt Servo (SG90)', 'VCC +5V (Red)', 302, 372, 'pwr_in');
  regPin('servoTilt.SIG', 'Tilt Servo (SG90)', 'PWM SIG (Orange)', 322, 372, 'pwm');

  // 2. INA219 Current/Power Sensor (x:470, y:50, w:170, h:145)
  regPin('ina219.VINP_TERM', 'INA219', 'VIN+ (Screw Term)', 524, 67, 'shunt_p');
  regPin('ina219.VINN_TERM', 'INA219', 'VIN- (Screw Term)', 586, 67, 'shunt_n');
  const inaPins = [
    ['VCC', 'VCC (5V)', 'pwr_in'],
    ['GND', 'GND', 'gnd'],
    ['SCL', 'SCL (I2C)', 'i2c'],
    ['SDA', 'SDA (I2C)', 'i2c'],
    ['VINN', 'VIN-', 'shunt_n'],
    ['VINP', 'VIN+', 'shunt_p'],
  ];
  inaPins.forEach(([key, lbl, role], i) => {
    regPin(`ina219.${key}`, 'INA219', lbl, 495 + i * 22, 182, role);
  });

  // 3. TP4056 Charging Module (x:680, y:50, w:195, h:145)
  regPin('tp4056.INP', 'TP4056', 'IN+ (Solar+)', 694, 82, 'pwr_in');
  regPin('tp4056.INN', 'TP4056', 'IN- (Solar-)', 694, 162, 'gnd');
  regPin('tp4056.BP', 'TP4056', 'B+ (Batt+)', 861, 78, 'batt_p');
  regPin('tp4056.OUTP', 'TP4056', 'OUT+ (Load+)', 861, 106, 'pwr_out');
  regPin('tp4056.BN', 'TP4056', 'B- (Batt-)', 861, 136, 'gnd');
  regPin('tp4056.OUTN', 'TP4056', 'OUT- (Load-)', 861, 164, 'gnd');

  // 4. 18650 Battery Holder (x:925, y:48, w:205, h:112)
  regPin('batt.POS', '18650 Battery', 'BATT + (3.7V)', 938, 82, 'batt_p');
  regPin('batt.NEG', '18650 Battery', 'BATT - (GND)', 938, 126, 'gnd');

  // 5. SPDT Slide Switch (x:945, y:192, w:145, h:95)
  regPin('spdt.NC', 'SPDT Switch', 'NC (OFF)', 977, 272, 'sw');
  regPin('spdt.COM', 'SPDT Switch', 'COM (Input)', 1017, 272, 'sw');
  regPin('spdt.NO', 'SPDT Switch', 'NO (ON)', 1057, 272, 'sw');

  // 6. 5V Boost Converter MT3608 (x:1175, y:50, w:210, h:145)
  regPin('boost.INP', '5V Boost', 'IN+ (3.0-4.2V)', 1189, 86, 'pwr_in');
  regPin('boost.INN', '5V Boost', 'IN- (GND)', 1189, 158, 'gnd');
  regPin('boost.OUTP', '5V Boost', 'OUT+ (5.0V)', 1371, 86, 'pwr_out');
  regPin('boost.OUTN', '5V Boost', 'OUT- (GND)', 1371, 158, 'gnd');

  // 7. Arduino Uno R3 (x:50, y:458, w:375, h:300)
  const topUno = [
    ['SCL', 'SCL (A5)', 'i2c'],
    ['SDA', 'SDA (A4)', 'i2c'],
    ['AREF', 'AREF', 'io'],
    ['GND0', 'GND', 'gnd'],
    ['D13', 'D13 (LED)', 'io'],
    ['D12', 'D12', 'io'],
    ['D11', 'D11~', 'pwm'],
    ['D10', 'D10~ (Tilt)', 'pwm'],
    ['D9', 'D9~ (Pan)', 'pwm'],
    ['D8', 'D8', 'io'],
    null, // gap
    ['D7', 'D7', 'io'],
    ['D6', 'D6~', 'pwm'],
    ['D5', 'D5~', 'pwm'],
    ['D4', 'D4', 'io'],
    ['D3', 'D3~', 'pwm'],
    ['D2', 'D2', 'io'],
    ['D1', 'D1 (TX)', 'io'],
    ['D0', 'D0 (RX)', 'io'],
  ];
  let ux = 132;
  topUno.forEach((item) => {
    if (!item) {
      ux += 9;
      return;
    }
    const [key, lbl, role] = item;
    regPin(`uno.${key}`, 'Arduino Uno', lbl, ux, 472, role);
    ux += 14.5;
  });

  const botUno = [
    ['IOREF', 'IOREF', 'io'],
    ['RESET', 'RESET', 'io'],
    ['3V3', '3.3V', 'pwr_out'],
    ['5V', '5V', 'pwr_in'],
    ['GND1', 'GND', 'gnd'],
    ['GND2', 'GND', 'gnd'],
    ['VIN', 'VIN', 'pwr_in'],
    null,
    ['A0', 'A0 (LDR TL)', 'analog'],
    ['A1', 'A1 (LDR TR)', 'analog'],
    ['A2', 'A2 (LDR BL)', 'analog'],
    ['A3', 'A3 (LDR BR)', 'analog'],
    ['A4', 'A4 (SDA)', 'i2c'],
    ['A5', 'A5 (SCL)', 'i2c'],
  ];
  let bx = 186;
  botUno.forEach((item) => {
    if (!item) {
      bx += 12;
      return;
    }
    const [key, lbl, role] = item;
    regPin(`uno.${key}`, 'Arduino Uno', lbl, bx, 744, role);
    bx += 15;
  });

  // 8. Half-Size Breadboard (x:470, y:385, w:590, h:288)
  for (let i = 0; i < 25; i++) {
    const x = railX(i);
    const tp = regPin(`bb.tp_${i + 1}`, 'Breadboard', `Top + Rail (${i + 1})`, x, 407, 'bb', 'bb_top_plus');
    const tn = regPin(`bb.tn_${i + 1}`, 'Breadboard', `Top - Rail (${i + 1})`, x, 423, 'bb', 'bb_top_minus');
    const bp = regPin(`bb.bp_${i + 1}`, 'Breadboard', `Bottom + Rail (${i + 1})`, x, 639, 'bb', 'bb_bot_plus');
    const bn = regPin(`bb.bn_${i + 1}`, 'Breadboard', `Bottom - Rail (${i + 1})`, x, 655, 'bb', 'bb_bot_minus');
    BB_HOLES.push(tp, tn, bp, bn);
  }

  const topRows = [
    ['a', 450],
    ['b', 466],
    ['c', 482],
    ['d', 498],
    ['e', 514],
  ];
  const botRows = [
    ['f', 548],
    ['g', 564],
    ['h', 580],
    ['i', 596],
    ['j', 612],
  ];
  for (let col = 1; col <= 30; col++) {
    const x = colX(col);
    topRows.forEach(([r, y]) => {
      BB_HOLES.push(regPin(`bb.${r}${col}`, 'Breadboard', `Row ${r}${col}`, x, y, 'bb', `bb_t_${col}`));
    });
    botRows.forEach(([r, y]) => {
      BB_HOLES.push(regPin(`bb.${r}${col}`, 'Breadboard', `Row ${r}${col}`, x, y, 'bb', `bb_b_${col}`));
    });
  }

  // 9. 0.96" I2C OLED Display (x:1125, y:410, w:255, h:255)
  regPin('oled.GND', '0.96" OLED', 'GND', 1213, 428, 'gnd');
  regPin('oled.VCC', '0.96" OLED', 'VCC (5V)', 1239, 428, 'pwr_in');
  regPin('oled.SCL', '0.96" OLED', 'SCL (I2C)', 1265, 428, 'i2c');
  regPin('oled.SDA', '0.96" OLED', 'SDA (I2C)', 1291, 428, 'i2c');
}

const LDR_BREADBOARD_LAYOUT = [
  { key: 'tl', label: 'TL', pwrCol: 3, senseCol: 6, unoPin: 'A0' },
  { key: 'tr', label: 'TR', pwrCol: 9, senseCol: 12, unoPin: 'A1' },
  { key: 'bl', label: 'BL', pwrCol: 15, senseCol: 18, unoPin: 'A2' },
  { key: 'br', label: 'BR', pwrCol: 21, senseCol: 24, unoPin: 'A3' },
];

const SVG_NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, v);
  }
  if (parent) parent.appendChild(node);
  return node;
}

function renderComponents(componentsLayer, pinsLayer) {
  componentsLayer.innerHTML = '';
  pinsLayer.innerHTML = '';

  renderPanTiltRigFrame(componentsLayer);
  renderINA219(componentsLayer);
  renderTP4056(componentsLayer);
  renderBattery18650(componentsLayer);
  renderSPDT(componentsLayer);
  renderBoost5V(componentsLayer);
  renderArduinoUno(componentsLayer);
  renderBreadboardAndLDRs(componentsLayer);
  renderOLED(componentsLayer);

  // Render interactive pin targets on top
  for (const pin of PINS.values()) {
    if (pin.role === 'bb') {
      el('rect', {
        x: pin.x - 4.2,
        y: pin.y - 4.2,
        width: 8.4,
        height: 8.4,
        rx: 1.5,
        fill: '#1e293b',
        stroke: '#475569',
        'stroke-width': 0.8,
        class: 'bb-hole-hit',
        'data-pin-id': pin.id,
        'data-bb-group': pin.bbGroup,
      }, pinsLayer);
    }
  }

  // Render breadboard-mounted LDRs and 10k resistors above holes so they look seated in the breadboard
  renderBreadboardMountedParts(pinsLayer);

  // Render module/Arduino/servo header pins on top
  for (const pin of PINS.values()) {
    if (pin.role !== 'bb') {
      const isPower = pin.role === 'pwr_out' || pin.role === 'pwr_in' || pin.role === 'batt_p';
      const isGnd = pin.role === 'gnd';
      const fill = isPower ? '#fca5a5' : isGnd ? '#64748b' : '#fbbf24';
      el('circle', {
        cx: pin.x,
        cy: pin.y,
        r: 5.2,
        fill: '#0f172a',
        stroke: fill,
        'stroke-width': 2,
        class: 'pin-hit',
        'data-pin-id': pin.id,
      }, pinsLayer);
      el('circle', {
        cx: pin.x,
        cy: pin.y,
        r: 2,
        fill,
        'pointer-events': 'none',
      }, pinsLayer);
    }
  }
}

function renderPanTiltRigFrame(parent) {
  const g = el('g', { id: 'comp-pantilt', filter: 'url(#pcb-shadow)' }, parent);
  el('rect', {
    x: 40, y: 42, width: 380, height: 350, rx: 12,
    fill: '#131c2b', stroke: '#2d3b52', 'stroke-width': 1.5,
  }, g);

  // Dynamic 3D projection container populated by pantilt_3d.js
  el('g', { id: 'pantilt-3d-stage' }, g);

  // Angle telemetry badge inside rig frame
  el('rect', { x: 54, y: 54, width: 158, height: 38, rx: 6, fill: 'rgba(15,23,42,0.85)', stroke: '#334155' }, g);
  const t1 = el('text', { x: 64, y: 70, fill: '#94a3b8', 'font-size': 10, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  t1.textContent = 'PAN / TILT SERVOS';
  const t2 = el('text', { id: 'rig-angle-readout', x: 64, y: 85, fill: '#38bdf8', 'font-size': 11.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  t2.textContent = 'PAN: 90°  TILT: 72°';

  // Solar output badge
  el('rect', { x: 266, y: 54, width: 140, height: 38, rx: 6, fill: 'rgba(15,23,42,0.85)', stroke: '#334155' }, g);
  const s1 = el('text', { x: 276, y: 70, fill: '#94a3b8', 'font-size': 10, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  s1.textContent = '6V 1W SOLAR PANEL';
  const s2 = el('text', { id: 'rig-solar-readout', x: 276, y: 85, fill: '#fde047', 'font-size': 11.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  s2.textContent = '5.42V  152mA';

  // Breakout header bar at bottom of rig
  el('rect', { x: 66, y: 348, width: 292, height: 36, rx: 6, fill: '#0b111d', stroke: '#334155' }, g);
  const labels = [
    [103, 'SOLAR + / -'],
    [196, 'PAN SG90 (G/V/S)'],
    [302, 'TILT SG90 (G/V/S)'],
  ];
  labels.forEach(([x, txt]) => {
    const t = el('text', {
      x, y: 360, 'text-anchor': 'middle', fill: '#94a3b8',
      'font-size': 7.5, 'font-family': 'var(--mono)', 'font-weight': 700,
    }, g);
    t.textContent = txt;
  });
}

function renderINA219(parent) {
  const g = el('g', { id: 'comp-ina219', filter: 'url(#pcb-shadow)' }, parent);
  el('rect', { x: 470, y: 50, width: 170, height: 145, rx: 8, fill: '#4c1d95', stroke: '#7c3aed', 'stroke-width': 1.5 }, g);
  // Screw terminal block
  el('rect', { x: 504, y: 53, width: 102, height: 28, rx: 3, fill: '#15803d', stroke: '#22c55e', 'stroke-width': 1 }, g);
  el('circle', { cx: 524, cy: 67, r: 9, fill: '#cbd5e1', stroke: '#475569' }, g);
  el('circle', { cx: 586, cy: 67, r: 9, fill: '#cbd5e1', stroke: '#475569' }, g);
  // R100 Shunt resistor
  el('rect', { x: 525, y: 94, width: 60, height: 22, rx: 3, fill: '#1e293b', stroke: '#94a3b8' }, g);
  const r100 = el('text', { x: 555, y: 109, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-size': 11, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  r100.textContent = 'R100';
  // IC
  el('rect', { x: 540, y: 124, width: 30, height: 18, rx: 2, fill: '#0f172a', stroke: '#64748b' }, g);
  const lbl = el('text', { x: 555, y: 156, 'text-anchor': 'middle', fill: '#f5f3ff', 'font-size': 11, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  lbl.textContent = 'INA219 I2C 0x40';
  // Power LED
  el('circle', { id: 'led-ina219', cx: 486, cy: 70, r: 3.5, fill: '#22c55e' }, g);
  // Header silkscreen
  ['VCC', 'GND', 'SCL', 'SDA', 'V-', 'V+'].forEach((s, i) => {
    const t = el('text', { x: 495 + i * 22, y: 171, 'text-anchor': 'middle', fill: '#ddd6fe', 'font-size': 8.2, 'font-family': 'var(--mono)' }, g);
    t.textContent = s;
  });
}

function renderTP4056(parent) {
  const g = el('g', { id: 'comp-tp4056', filter: 'url(#pcb-shadow)' }, parent);
  el('rect', { x: 680, y: 50, width: 195, height: 145, rx: 8, fill: '#1d4ed8', stroke: '#60a5fa', 'stroke-width': 1.5 }, g);
  // USB-C port on left middle
  el('rect', { x: 676, y: 102, width: 28, height: 38, rx: 4, fill: 'url(#metal-grad)', stroke: '#64748b' }, g);
  // ICs: TP4056, DW01A, 8205A
  el('rect', { x: 745, y: 92, width: 34, height: 26, rx: 2, fill: '#0f172a', stroke: '#475569' }, g);
  el('rect', { x: 795, y: 80, width: 22, height: 18, rx: 2, fill: '#0f172a', stroke: '#475569' }, g);
  el('rect', { x: 795, y: 132, width: 22, height: 18, rx: 2, fill: '#0f172a', stroke: '#475569' }, g);
  const title = el('text', { x: 775, y: 70, 'text-anchor': 'middle', fill: '#eff6ff', 'font-size': 11.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  title.textContent = 'TP4056 CHARGER';
  // Status LEDs (CHRG Red, STDBY Blue/Green)
  el('circle', { id: 'led-tp-chrg', cx: 730, cy: 78, r: 4.5, fill: '#450a0a' }, g);
  el('circle', { id: 'led-tp-stdby', cx: 730, cy: 162, r: 4.5, fill: '#082f49' }, g);
  const l1 = el('text', { x: 740, y: 81, fill: '#fecaca', 'font-size': 8.5, 'font-family': 'var(--mono)' }, g); l1.textContent = 'CHRG';
  const l2 = el('text', { x: 740, y: 165, fill: '#bae6fd', 'font-size': 8.5, 'font-family': 'var(--mono)' }, g); l2.textContent = 'DONE';
  // Pin labels
  [['IN+', 705, 85], ['IN-', 705, 165]].forEach(([s, x, y]) => {
    const t = el('text', { x, y, fill: '#dbeafe', 'font-size': 9, 'font-family': 'var(--mono)', 'font-weight': 700 }, g); t.textContent = s;
  });
  [['B+', 849, 81], ['OUT+', 849, 109], ['B-', 849, 139], ['OUT-', 849, 167]].forEach(([s, x, y]) => {
    const t = el('text', { x, y, 'text-anchor': 'end', fill: '#dbeafe', 'font-size': 8.8, 'font-family': 'var(--mono)', 'font-weight': 700 }, g); t.textContent = s;
  });
}

function renderBattery18650(parent) {
  const g = el('g', { id: 'comp-batt', filter: 'url(#pcb-shadow)' }, parent);
  // Black holder
  el('rect', { x: 925, y: 48, width: 205, height: 112, rx: 10, fill: '#18181b', stroke: '#3f3f46', 'stroke-width': 1.5 }, g);
  // Metal contacts
  el('rect', { x: 950, y: 74, width: 10, height: 60, rx: 2, fill: '#cbd5e1' }, g);
  el('rect', { x: 1106, y: 74, width: 10, height: 60, rx: 2, fill: '#cbd5e1' }, g);
  // Cylindrical 18650 cell
  el('rect', { x: 960, y: 66, width: 146, height: 76, rx: 12, fill: 'url(#batt-grad)', stroke: '#38bdf8', 'stroke-width': 1 }, g);
  el('rect', { x: 960, y: 66, width: 16, height: 76, rx: 4, fill: '#e2e8f0', opacity: 0.25 }, g);
  const bTitle = el('text', { x: 1034, y: 88, 'text-anchor': 'middle', fill: '#f8fafc', 'font-size': 11, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  bTitle.textContent = '18650 Li-Ion 2600mAh';
  // Live SoC bar
  el('rect', { x: 982, y: 98, width: 104, height: 12, rx: 3, fill: '#0f172a', stroke: '#38bdf8', 'stroke-width': 0.8 }, g);
  el('rect', { id: 'batt-soc-fill', x: 984, y: 100, width: 78, height: 8, rx: 2, fill: '#22c55e' }, g);
  const bStats = el('text', { id: 'batt-readout', x: 1034, y: 128, 'text-anchor': 'middle', fill: '#e0f2fe', 'font-size': 10.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  bStats.textContent = '3.96V • 78% SoC';
}

function renderSPDT(parent) {
  const g = el('g', { id: 'comp-spdt', class: 'interactive-comp', filter: 'url(#pcb-shadow)' }, parent);
  el('rect', { x: 945, y: 192, width: 145, height: 95, rx: 8, fill: '#1e293b', stroke: '#475569', 'stroke-width': 1.5, class: 'comp-outline' }, g);
  const lbl = el('text', { x: 1017, y: 209, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-size': 10, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  lbl.textContent = 'SPDT POWER SWITCH';
  // Switch housing slot
  el('rect', { x: 974, y: 218, width: 86, height: 26, rx: 4, fill: '#090d16', stroke: '#64748b' }, g);
  // Movable red/silver actuator
  el('rect', { id: 'spdt-knob', x: 1020, y: 221, width: 36, height: 20, rx: 3, fill: '#22c55e', stroke: '#f8fafc', 'stroke-width': 1 }, g);
  const st = el('text', { id: 'spdt-state-label', x: 1017, y: 257, 'text-anchor': 'middle', fill: '#86efac', 'font-size': 9.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  st.textContent = 'ON (COM ↔ NO)';
  [['NC', 977], ['COM', 1017], ['NO', 1057]].forEach(([s, x]) => {
    const t = el('text', { x, y: 284, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 8.5, 'font-family': 'var(--mono)' }, g);
    t.textContent = s;
  });
}

function renderBoost5V(parent) {
  const g = el('g', { id: 'comp-boost', filter: 'url(#pcb-shadow)' }, parent);
  el('rect', { x: 1175, y: 50, width: 210, height: 145, rx: 8, fill: '#0369a1', stroke: '#38bdf8', 'stroke-width': 1.5 }, g);
  const title = el('text', { x: 1280, y: 70, 'text-anchor': 'middle', fill: '#f0f9ff', 'font-size': 11, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  title.textContent = 'MT3608 5V BOOST';
  // Inductor "220"
  el('rect', { x: 1226, y: 84, width: 46, height: 42, rx: 5, fill: '#1e293b', stroke: '#94a3b8' }, g);
  const ind = el('text', { x: 1249, y: 110, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-size': 13, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  ind.textContent = '220';
  // Brass trimpot
  el('rect', { x: 1290, y: 92, width: 28, height: 28, rx: 2, fill: '#2563eb', stroke: '#93c5fd' }, g);
  el('circle', { cx: 1304, cy: 106, r: 6, fill: '#facc15' }, g);
  // Status LED + Output badge
  el('circle', { id: 'led-boost', cx: 1280, cy: 142, r: 4, fill: '#22c55e' }, g);
  const outV = el('text', { id: 'boost-readout', x: 1280, y: 168, 'text-anchor': 'middle', fill: '#fde047', 'font-size': 11, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  outV.textContent = 'OUT: 5.00V';

  [['IN+', 1200, 89], ['IN-', 1200, 161]].forEach(([s, x, y]) => {
    const t = el('text', { x, y, fill: '#e0f2fe', 'font-size': 9, 'font-family': 'var(--mono)', 'font-weight': 700 }, g); t.textContent = s;
  });
  [['OUT+', 1360, 89], ['OUT-', 1360, 161]].forEach(([s, x, y]) => {
    const t = el('text', { x, y, 'text-anchor': 'end', fill: '#e0f2fe', 'font-size': 9, 'font-family': 'var(--mono)', 'font-weight': 700 }, g); t.textContent = s;
  });
}

function renderArduinoUno(parent) {
  const g = el('g', { id: 'comp-uno', filter: 'url(#pcb-shadow)' }, parent);
  // PCB silhouette
  el('rect', { x: 50, y: 458, width: 375, height: 300, rx: 10, fill: '#006d77', stroke: '#2ec4b6', 'stroke-width': 1.5 }, g);
  // USB-B connector
  el('rect', { x: 38, y: 500, width: 48, height: 64, rx: 4, fill: 'url(#metal-grad)', stroke: '#64748b' }, g);
  // DC Barrel jack
  el('rect', { x: 38, y: 650, width: 52, height: 48, rx: 3, fill: '#18181b', stroke: '#52525b' }, g);
  // Reset button
  const rst = el('g', { id: 'btn-uno-reset', class: 'interactive-comp' }, g);
  el('rect', { x: 64, y: 472, width: 22, height: 22, rx: 4, fill: '#cbd5e1', stroke: '#475569' }, rst);
  el('circle', { cx: 75, cy: 483, r: 5.5, fill: '#ef4444' }, rst);

  // ATmega328P DIP-28 chip
  el('rect', { x: 165, y: 604, width: 175, height: 46, rx: 3, fill: '#111827', stroke: '#475569' }, g);
  const chipTxt = el('text', { x: 252, y: 632, 'text-anchor': 'middle', fill: '#94a3b8', 'font-size': 11, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  chipTxt.textContent = 'ATmega328P-PU';

  // Crystal 16MHz
  el('rect', { x: 118, y: 575, width: 26, height: 12, rx: 5, fill: 'url(#metal-grad)' }, g);

  // Branding
  const brand = el('text', { x: 215, y: 550, fill: '#ffffff', 'font-size': 21, 'font-weight': 800, 'font-family': 'var(--sans)', 'letter-spacing': '0.04em' }, g);
  brand.textContent = 'ARDUINO UNO';
  const sub = el('text', { x: 215, y: 568, fill: '#a7f3d0', 'font-size': 10, 'font-family': 'var(--mono)' }, g);
  sub.textContent = 'SOLAR TRACKER MCU';

  // Status LEDs: ON (green), L (amber), TX (amber), RX (amber)
  [
    ['led-uno-on', 355, 535, 'ON', '#22c55e'],
    ['led-uno-l', 150, 520, 'L', '#f59e0b'],
    ['led-uno-tx', 150, 538, 'TX', '#f59e0b'],
    ['led-uno-rx', 150, 556, 'RX', '#f59e0b'],
  ].forEach(([id, x, y, label, col]) => {
    el('circle', { id, cx: x, cy: y, r: 4, fill: '#1e293b', stroke: '#475569', 'stroke-width': 0.8 }, g);
    const t = el('text', { x: x + 9, y: y + 3, fill: '#e2e8f0', 'font-size': 8.5, 'font-family': 'var(--mono)' }, g);
    t.textContent = label;
  });

  // Top & Bottom Header bars
  el('rect', { x: 122, y: 463, width: 282, height: 18, rx: 3, fill: '#0f172a' }, g);
  el('rect', { x: 176, y: 735, width: 224, height: 18, rx: 3, fill: '#0f172a' }, g);

  const topLabels = ['SCL', 'SDA', 'ARF', 'GND', '13', '12', '~11', '~10', '~9', '8', null, '7', '~6', '~5', '4', '~3', '2', 'TX', 'RX'];
  let lx = 132;
  topLabels.forEach((s) => {
    if (!s) { lx += 9; return; }
    const t = el('text', { x: lx, y: 493, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-size': 7.5, 'font-family': 'var(--mono)' }, g);
    t.textContent = s;
    lx += 14.5;
  });

  const botLabels = ['IO', 'RST', '3V3', '5V', 'GND', 'GND', 'VIN', null, 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
  let blx = 186;
  botLabels.forEach((s) => {
    if (!s) { blx += 12; return; }
    const t = el('text', { x: blx, y: 729, 'text-anchor': 'middle', fill: '#e2e8f0', 'font-size': 7.5, 'font-family': 'var(--mono)' }, g);
    t.textContent = s;
    blx += 15;
  });
}

function renderBreadboardAndLDRs(parent) {
  const g = el('g', { id: 'comp-breadboard', filter: 'url(#pcb-shadow)' }, parent);
  // Ivory ABS breadboard body
  el('rect', { x: 470, y: 385, width: 590, height: 288, rx: 10, fill: '#edeae0', stroke: '#cbd5e1', 'stroke-width': 1.5 }, g);
  // Power rail colored stripes
  el('line', { x1: 492, y1: 397, x2: 1038, y2: 397, stroke: '#ef4444', 'stroke-width': 2 }, g);
  el('line', { x1: 492, y1: 433, x2: 1038, y2: 433, stroke: '#2563eb', 'stroke-width': 2 }, g);
  el('line', { x1: 492, y1: 629, x2: 1038, y2: 629, stroke: '#ef4444', 'stroke-width': 2 }, g);
  el('line', { x1: 492, y1: 665, x2: 1038, y2: 665, stroke: '#2563eb', 'stroke-width': 2 }, g);

  // Center ravine
  el('rect', { x: 486, y: 525, width: 560, height: 12, rx: 3, fill: '#d6d2c4' }, g);

  // Column numbers every 5 columns
  for (let col = 1; col <= 30; col++) {
    if (col === 1 || col % 5 === 0) {
      const t = el('text', { x: colX(col), y: 443, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 8.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
      t.textContent = col;
    }
  }
  // Row letters
  [['a', 450], ['b', 466], ['c', 482], ['d', 498], ['e', 514], ['f', 548], ['g', 564], ['h', 580], ['i', 596], ['j', 612]].forEach(([r, y]) => {
    const t = el('text', { x: 482, y: y + 3, 'text-anchor': 'middle', fill: '#64748b', 'font-size': 9, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
    t.textContent = r;
  });
}

function renderBreadboardMountedParts(parent) {
  const g = el('g', { id: 'bb-mounted-parts' }, parent);
  // Mount the 4x LDRs and 4x 10kOhm resistors visibly on the breadboard!
  LDR_BREADBOARD_LAYOUT.forEach(({ key, label, pwrCol, senseCol }) => {
    const x1 = colX(pwrCol);
    const x2 = colX(senseCol);
    const cx = (x1 + x2) / 2;
    const cy = 482; // row c

    // LDR Leads
    el('line', { x1, y1: cy, x2: cx - 11, y2: cy, stroke: '#94a3b8', 'stroke-width': 2.2 }, g);
    el('line', { x1: cx + 11, y1: cy, x2, y2: cy, stroke: '#94a3b8', 'stroke-width': 2.2 }, g);

    // Interactive LDR component body
    const ldrGrp = el('g', {
      id: `bb-ldr-${key}`,
      class: 'interactive-comp ldr-clickable',
      'data-ldr': key,
    }, g);
    el('circle', {
      id: `bb-ldr-disc-${key}`,
      cx, cy, r: 14,
      fill: '#b45309', stroke: '#78350f', 'stroke-width': 2, class: 'comp-outline',
    }, ldrGrp);
    // Serpentine cadmium-sulfide track inside LDR
    el('path', {
      d: `M ${cx - 8} ${cy - 5} h 16 M ${cx - 9} ${cy} h 18 M ${cx - 8} ${cy + 5} h 16`,
      stroke: '#fde68a', 'stroke-width': 1.6, 'stroke-linecap': 'round',
    }, ldrGrp);
    el('rect', { x: cx - 22, y: cy - 25, width: 44, height: 11, rx: 3, fill: '#edeae0', opacity: 0.92 }, ldrGrp);
    const tag = el('text', {
      x: cx, y: cy - 17, 'text-anchor': 'middle', fill: '#0f172a',
      'font-size': 8.2, 'font-family': 'var(--mono)', 'font-weight': 800,
    }, ldrGrp);
    tag.textContent = `LDR_${label}`;

    // 10kOhm Resistor bridging e(senseCol) to f(senseCol) across the ravine
    el('line', { x1: x2, y1: 514, x2: x2, y2: 548, stroke: '#94a3b8', 'stroke-width': 2.2 }, g);
    el('rect', { x: x2 - 5, y: 520, width: 10, height: 22, rx: 3, fill: '#d6b48c', stroke: '#92400e', 'stroke-width': 0.9 }, g);
    // 4-band color code: Brown (1), Black (0), Orange (x1k), Gold (5%)
    el('rect', { x: x2 - 4.5, y: 523, width: 9, height: 2.5, fill: '#78350f' }, g);
    el('rect', { x: x2 - 4.5, y: 527.5, width: 9, height: 2.5, fill: '#111827' }, g);
    el('rect', { x: x2 - 4.5, y: 532, width: 9, height: 2.5, fill: '#ea580c' }, g);
    el('rect', { x: x2 - 4.5, y: 537, width: 9, height: 2, fill: '#eab308' }, g);
    const rLbl = el('text', { x: x2 + 12, y: 534, fill: '#475569', 'font-size': 7.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
    rLbl.textContent = '10k';
  });
}

function renderOLED(parent) {
  const g = el('g', { id: 'comp-oled', filter: 'url(#pcb-shadow)' }, parent);
  el('rect', { x: 1125, y: 410, width: 255, height: 255, rx: 10, fill: '#0f294a', stroke: '#38bdf8', 'stroke-width': 1.5 }, g);
  // Mounting holes
  [[1140, 425], [1365, 425], [1140, 650], [1365, 650]].forEach(([cx, cy]) => {
    el('circle', { cx, cy, r: 5.5, fill: '#0b0f17', stroke: '#eab308', 'stroke-width': 1.5 }, g);
  });
  // Header labels
  ['GND', 'VCC', 'SCL', 'SDA'].forEach((s, i) => {
    const t = el('text', { x: 1213 + i * 26, y: 444, 'text-anchor': 'middle', fill: '#bae6fd', 'font-size': 8.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
    t.textContent = s;
  });
  // Glass bezel
  el('rect', { x: 1140, y: 454, width: 225, height: 158, rx: 5, fill: '#020617', stroke: '#334155', 'stroke-width': 1.5 }, g);

  // Embedded crisp 128x64 pixel canvas via foreignObject
  const fo = el('foreignObject', { x: 1148, y: 464, width: 209, height: 105 }, g);
  const canvas = document.createElement('canvas');
  canvas.id = 'oled-workbench-canvas';
  canvas.width = 128;
  canvas.height = 64;
  canvas.style.width = '209px';
  canvas.style.height = '105px';
  canvas.style.imageRendering = 'pixelated';
  canvas.style.display = 'block';
  fo.appendChild(canvas);

  const sub = el('text', { x: 1252, y: 638, 'text-anchor': 'middle', fill: '#7dd3fc', 'font-size': 10.5, 'font-family': 'var(--mono)', 'font-weight': 700 }, g);
  sub.textContent = '0.96" SSD1306 I2C 0x3C';
}

  SL.PINS = PINS;
  SL.BB_HOLES = BB_HOLES;
  SL.BB_GROUPS = BB_GROUPS;
  SL.colX = colX;
  SL.railX = railX;
  SL.registerAllPins = registerAllPins;
  SL.LDR_BREADBOARD_LAYOUT = LDR_BREADBOARD_LAYOUT;
  SL.el = el;
  SL.renderComponents = renderComponents;
})();
