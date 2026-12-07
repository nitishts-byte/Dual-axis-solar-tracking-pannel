// Hardware component definitions, 3D pin coordinates, and breadboard buses
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});

  const PINS = new Map();       // pinId -> { id, comp, label, x, y, z, role, bbGroup? }
  const BB_HOLES = [];          // ordered list of breadboard holes
  const BB_GROUPS = new Map();  // groupKey -> [pinId, ...]

  const LAYOUT_3D = {
    rig: { x: -10.5, z: -4.6, pivotY: 4.15 },
    ina: { x: -3.4, y: 0.28, z: -5.8, w: 3.8, d: 3.0 },
    tp: { x: 2.0, y: 0.28, z: -5.8, w: 4.2, d: 3.0 },
    batt: { x: 8.2, y: 0.15, z: -6.5, w: 6.4, d: 2.6 },
    spdt: { x: 8.2, y: 0.24, z: -2.4, w: 3.4, d: 2.2 },
    boost: { x: 14.0, y: 0.28, z: -5.8, w: 4.4, d: 3.0 },
    uno: { x: -10.5, y: 0.24, z: 4.4, w: 7.8, d: 5.8 },
    bb: { x: 1.5, y: 0.42, z: 4.4, w: 12.6, d: 6.4 },
    oled: { x: 12.8, y: 0.28, z: 4.4, w: 5.4, d: 5.2 },
  };

  function regPin(id, comp, label, x, y, z, role = 'io', bbGroup = null) {
    const pin = { id, comp, label, x, y, z, role, bbGroup };
    PINS.set(id, pin);
    if (bbGroup) {
      if (!BB_GROUPS.has(bbGroup)) BB_GROUPS.set(bbGroup, []);
      BB_GROUPS.get(bbGroup).push(id);
    }
    return pin;
  }

  function colX3d(col) {
    return LAYOUT_3D.bb.x + (col - 15.5) * 0.36;
  }

  function railX3d(idx) {
    // 25 holes in 5 blocks of 5 across the breadboard
    return LAYOUT_3D.bb.x - 5.18 + idx * 0.41 + Math.floor(idx / 5) * 0.14;
  }

  const BB_ROW_Z = {
    tp: 1.65,
    tn: 2.01,
    a: 2.65,
    b: 3.01,
    c: 3.37,
    d: 3.73,
    e: 4.09,
    f: 4.71,
    g: 5.07,
    h: 5.43,
    i: 5.79,
    j: 6.15,
    bp: 6.79,
    bn: 7.15,
  };

  function registerAllPins() {
    PINS.clear();
    BB_HOLES.length = 0;
    BB_GROUPS.clear();

    // 1. Pan-Tilt Rig, Solar Panel & 2x SG90 Servos (breakout bar along front of rig base)
    const rigPinY = 0.46;
    const rigPinZ = -1.78;
    regPin('solar.POS', 'Solar Panel', 'SOLAR + (6V)', -12.7, rigPinY, rigPinZ, 'pwr_out');
    regPin('solar.NEG', 'Solar Panel', 'SOLAR - (GND)', -12.2, rigPinY, rigPinZ, 'gnd');

    regPin('servoPan.GND', 'Pan Servo (SG90)', 'GND (Brown)', -11.0, rigPinY, rigPinZ, 'gnd');
    regPin('servoPan.VCC', 'Pan Servo (SG90)', 'VCC +5V (Red)', -10.5, rigPinY, rigPinZ, 'pwr_in');
    regPin('servoPan.SIG', 'Pan Servo (SG90)', 'PWM SIG (Orange)', -10.0, rigPinY, rigPinZ, 'pwm');

    regPin('servoTilt.GND', 'Tilt Servo (SG90)', 'GND (Brown)', -8.8, rigPinY, rigPinZ, 'gnd');
    regPin('servoTilt.VCC', 'Tilt Servo (SG90)', 'VCC +5V (Red)', -8.3, rigPinY, rigPinZ, 'pwr_in');
    regPin('servoTilt.SIG', 'Tilt Servo (SG90)', 'PWM SIG (Orange)', -7.8, rigPinY, rigPinZ, 'pwm');

    // 2. INA219 Current/Power Sensor (center: -3.4, 0.28, -5.8)
    regPin('ina219.VINP_TERM', 'INA219', 'VIN+ (Screw Term)', -4.0, 0.92, -6.78, 'shunt_p');
    regPin('ina219.VINN_TERM', 'INA219', 'VIN- (Screw Term)', -2.8, 0.92, -6.78, 'shunt_n');
    const inaPins = [
      ['VCC', 'VCC (5V)', 'pwr_in'],
      ['GND', 'GND', 'gnd'],
      ['SCL', 'SCL (I2C)', 'i2c'],
      ['SDA', 'SDA (I2C)', 'i2c'],
      ['VINN', 'VIN-', 'shunt_n'],
      ['VINP', 'VIN+', 'shunt_p'],
    ];
    inaPins.forEach(([key, lbl, role], i) => {
      regPin(`ina219.${key}`, 'INA219', lbl, -4.6 + i * 0.48, 0.62, -4.55, role);
    });

    // 3. TP4056 Charging Module (center: 2.0, 0.28, -5.8)
    regPin('tp4056.INP', 'TP4056', 'IN+ (Solar+)', 0.25, 0.56, -6.55, 'pwr_in');
    regPin('tp4056.INN', 'TP4056', 'IN- (Solar-)', 0.25, 0.56, -5.05, 'gnd');
    regPin('tp4056.BP', 'TP4056', 'B+ (Batt+)', 3.75, 0.56, -6.70, 'batt_p');
    regPin('tp4056.OUTP', 'TP4056', 'OUT+ (Load+)', 3.75, 0.56, -6.10, 'pwr_out');
    regPin('tp4056.BN', 'TP4056', 'B- (Batt-)', 3.75, 0.56, -5.50, 'gnd');
    regPin('tp4056.OUTN', 'TP4056', 'OUT- (Load-)', 3.75, 0.56, -4.90, 'gnd');

    // 4. 18650 Battery Holder (center: 8.2, 0.15, -6.5)
    regPin('batt.POS', '18650 Battery', 'BATT + (3.7V)', 5.25, 0.54, -7.0, 'batt_p');
    regPin('batt.NEG', '18650 Battery', 'BATT - (GND)', 5.25, 0.54, -6.0, 'gnd');

    // 5. SPDT Slide Switch (center: 8.2, 0.24, -2.4)
    regPin('spdt.NC', 'SPDT Switch', 'NC (OFF)', 7.2, 0.56, -1.55, 'sw');
    regPin('spdt.COM', 'SPDT Switch', 'COM (Input)', 8.2, 0.56, -1.55, 'sw');
    regPin('spdt.NO', 'SPDT Switch', 'NO (ON)', 9.2, 0.56, -1.55, 'sw');

    // 6. 5V Boost Converter MT3608 (center: 14.0, 0.28, -5.8)
    regPin('boost.INP', '5V Boost', 'IN+ (3.0-4.2V)', 12.1, 0.56, -6.55, 'pwr_in');
    regPin('boost.INN', '5V Boost', 'IN- (GND)', 12.1, 0.56, -5.05, 'gnd');
    regPin('boost.OUTP', '5V Boost', 'OUT+ (5.0V)', 15.9, 0.56, -6.55, 'pwr_out');
    regPin('boost.OUTN', '5V Boost', 'OUT- (GND)', 15.9, 0.56, -5.05, 'gnd');

    // 7. Arduino Uno R3 (center: -10.5, 0.24, 4.4)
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
    let ux = -12.85;
    topUno.forEach((item) => {
      if (!item) {
        ux += 0.18;
        return;
      }
      const [key, lbl, role] = item;
      regPin(`uno.${key}`, 'Arduino Uno', lbl, ux, 0.68, 1.82, role);
      ux += 0.31;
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
    let bx = -11.55;
    botUno.forEach((item) => {
      if (!item) {
        bx += 0.24;
        return;
      }
      const [key, lbl, role] = item;
      regPin(`uno.${key}`, 'Arduino Uno', lbl, bx, 0.68, 6.98, role);
      bx += 0.32;
    });

    // 8. Half-Size Breadboard (center: 1.5, 0.42, 4.4, top surface y = 0.85)
    const bbY = 0.86;
    for (let i = 0; i < 25; i++) {
      const x = railX3d(i);
      const tp = regPin(`bb.tp_${i + 1}`, 'Breadboard', `Top + Rail (${i + 1})`, x, bbY, BB_ROW_Z.tp, 'bb', 'bb_top_plus');
      const tn = regPin(`bb.tn_${i + 1}`, 'Breadboard', `Top - Rail (${i + 1})`, x, bbY, BB_ROW_Z.tn, 'bb', 'bb_top_minus');
      const bp = regPin(`bb.bp_${i + 1}`, 'Breadboard', `Bottom + Rail (${i + 1})`, x, bbY, BB_ROW_Z.bp, 'bb', 'bb_bot_plus');
      const bn = regPin(`bb.bn_${i + 1}`, 'Breadboard', `Bottom - Rail (${i + 1})`, x, bbY, BB_ROW_Z.bn, 'bb', 'bb_bot_minus');
      BB_HOLES.push(tp, tn, bp, bn);
    }

    const topRows = ['a', 'b', 'c', 'd', 'e'];
    const botRows = ['f', 'g', 'h', 'i', 'j'];
    for (let col = 1; col <= 30; col++) {
      const x = colX3d(col);
      topRows.forEach((r) => {
        BB_HOLES.push(regPin(`bb.${r}${col}`, 'Breadboard', `Row ${r}${col}`, x, bbY, BB_ROW_Z[r], 'bb', `bb_t_${col}`));
      });
      botRows.forEach((r) => {
        BB_HOLES.push(regPin(`bb.${r}${col}`, 'Breadboard', `Row ${r}${col}`, x, bbY, BB_ROW_Z[r], 'bb', `bb_b_${col}`));
      });
    }

    // 9. 0.96" I2C OLED Display (center: 12.8, 0.28, 4.4)
    const oledPins = [
      ['GND', 'GND', 'gnd'],
      ['VCC', 'VCC (5V)', 'pwr_in'],
      ['SCL', 'SCL (I2C)', 'i2c'],
      ['SDA', 'SDA (I2C)', 'i2c'],
    ];
    oledPins.forEach(([key, lbl, role], i) => {
      regPin(`oled.${key}`, '0.96" OLED', lbl, 11.75 + i * 0.70, 0.62, 2.15, role);
    });
  }

  const LDR_BREADBOARD_LAYOUT = [
    { key: 'tl', label: 'TL', pwrCol: 3, senseCol: 6, unoPin: 'A0' },
    { key: 'tr', label: 'TR', pwrCol: 9, senseCol: 12, unoPin: 'A1' },
    { key: 'bl', label: 'BL', pwrCol: 15, senseCol: 18, unoPin: 'A2' },
    { key: 'br', label: 'BR', pwrCol: 21, senseCol: 24, unoPin: 'A3' },
  ];

  SL.PINS = PINS;
  SL.BB_HOLES = BB_HOLES;
  SL.BB_GROUPS = BB_GROUPS;
  SL.LAYOUT_3D = LAYOUT_3D;
  SL.BB_ROW_Z = BB_ROW_Z;
  SL.colX = colX3d;
  SL.colX3d = colX3d;
  SL.railX3d = railX3d;
  SL.registerAllPins = registerAllPins;
  SL.LDR_BREADBOARD_LAYOUT = LDR_BREADBOARD_LAYOUT;
})();
