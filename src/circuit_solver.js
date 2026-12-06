// Real netlist builder (Union-Find) and electrical circuit solver
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { PINS, BB_GROUPS, LDR_BREADBOARD_LAYOUT, state } = SL;

  class UnionFind {
    constructor(ids) {
      this.parent = new Map();
      for (const id of ids) this.parent.set(id, id);
    }
    find(x) {
      if (!this.parent.has(x)) return x;
      let p = this.parent.get(x);
      if (p !== x) {
        p = this.find(p);
        this.parent.set(x, p);
      }
      return p;
    }
    union(a, b) {
      if (!this.parent.has(a) || !this.parent.has(b)) return;
      const ra = this.find(a);
      const rb = this.find(b);
      if (ra !== rb) this.parent.set(rb, ra);
    }
  }

  function luxToLdrResistance(lux) {
    const clamped = Math.max(5, Math.min(80000, lux));
    // GL5539-like curve tuned for 10kOhm divider across 10..50000 lux
    const r = 65000 * Math.pow(clamped / 10, -0.65);
    return Math.max(180, Math.min(1000000, r));
  }

  function solveCircuit(dtSec = 0.05) {
  const uf = new UnionFind(PINS.keys());

  // 1. Breadboard internal bus strips
  for (const pins of BB_GROUPS.values()) {
    for (let i = 1; i < pins.length; i++) {
      uf.union(pins[0], pins[i]);
    }
  }

  // 2. Component internal ties
  uf.union('uno.GND0', 'uno.GND1');
  uf.union('uno.GND1', 'uno.GND2');
  uf.union('uno.A4', 'uno.SDA');
  uf.union('uno.A5', 'uno.SCL');

  // INA219 screw terminal <-> header pins
  uf.union('ina219.VINP', 'ina219.VINP_TERM');
  uf.union('ina219.VINN', 'ina219.VINN_TERM');

  // TP4056 & Boost common ground planes
  uf.union('tp4056.INN', 'tp4056.BN');
  uf.union('tp4056.BN', 'tp4056.OUTN');
  uf.union('boost.INN', 'boost.OUTN');

  // 3. SPDT Switch mechanical connection
  if (state.spdtOn) {
    uf.union('spdt.COM', 'spdt.NO');
  } else {
    uf.union('spdt.COM', 'spdt.NC');
  }

  // 4. User / Default jumper wires
  for (const w of state.wires) {
    uf.union(w.from, w.to);
  }

  // Build net map
  const netMembers = new Map();
  const pinNet = new Map();
  for (const id of PINS.keys()) {
    const root = uf.find(id);
    pinNet.set(id, root);
    if (!netMembers.has(root)) netMembers.set(root, []);
    netMembers.get(root).push(id);
  }

  // Reference Ground Net (prefer uno.GND1 or boost.OUTN or tp4056.OUTN)
  const gndNet = pinNet.get('tp4056.OUTN') || pinNet.get('uno.GND1');

  // Determine Solar Panel physical irradiance & incidence factor
  const fl = state.flashlight;
  const effLux = fl.enabled ? fl.lux : 120;
  const irrNorm = Math.min(1.0, Math.log10(Math.max(10, effLux)) / Math.log10(40000));
  const cosInc = state.solar.incidentFactor; // computed by pantilt_3d.js
  const solarVoc = fl.enabled ? (5.2 + 1.45 * irrNorm) * Math.max(0.25, Math.pow(cosInc, 0.35)) : 0.4;
  const solarIscMa = fl.enabled ? 185 * irrNorm * cosInc : 1.5;

  // Check Solar -> INA219 -> TP4056 topology
  const solarPosNet = pinNet.get('solar.POS');
  const solarNegNet = pinNet.get('solar.NEG');
  const inaVinpNet = pinNet.get('ina219.VINP');
  const inaVinnNet = pinNet.get('ina219.VINN');
  const tpInpNet = pinNet.get('tp4056.INP');
  const tpInnNet = pinNet.get('tp4056.INN');

  const solarNegOk = solarNegNet === tpInnNet;
  const solarThroughIna = (solarPosNet === inaVinpNet && inaVinnNet === tpInpNet) ||
                          (solarPosNet === inaVinnNet && inaVinpNet === tpInpNet);
  const solarDirectTp = solarPosNet === tpInpNet;
  const solarShort = solarPosNet === solarNegNet;

  let solarLoadV = solarVoc;
  let solarCurrentMa = 0;
  let inaShuntCurrentMa = 0;

  if (!solarShort && solarNegOk && (solarThroughIna || solarDirectTp)) {
    if (solarVoc > state.battery.voltage + 0.35) {
      // TP4056 draws up to solar MPPT/current-limit (~180mA max for 1W panel)
      solarCurrentMa = solarIscMa * (1 - 0.12 * (state.battery.voltage / 4.2));
      solarLoadV = Math.max(state.battery.voltage + 0.4, solarVoc * 0.84);
    } else {
      solarCurrentMa = 0;
      solarLoadV = solarVoc;
    }
  }
  if (solarThroughIna && !solarShort && solarNegOk) {
    inaShuntCurrentMa = solarCurrentMa;
  }

  state.solar.voc = solarVoc;
  state.solar.voltage = solarShort ? 0 : solarLoadV;
  state.solar.currentMa = solarCurrentMa;
  state.solar.powerMw = state.solar.voltage * solarCurrentMa;

  // Battery & TP4056 State
  const battConnected = pinNet.get('batt.POS') === pinNet.get('tp4056.BP') &&
                        pinNet.get('batt.NEG') === pinNet.get('tp4056.BN');
  const battShort = pinNet.get('batt.POS') === pinNet.get('batt.NEG');

  // TP4056 charging status
  if (battConnected && !battShort && solarCurrentMa > 4 && solarLoadV >= 4.25 && state.battery.soc < 0.995) {
    state.battery.charging = true;
    state.battery.full = false;
    state.battery.chargeCurrentMa = solarCurrentMa * 0.92;
  } else if (battConnected && !battShort && solarLoadV >= 4.25 && state.battery.soc >= 0.995) {
    state.battery.charging = false;
    state.battery.full = true;
    state.battery.chargeCurrentMa = 2;
  } else {
    state.battery.charging = false;
    state.battery.full = false;
    state.battery.chargeCurrentMa = 0;
  }

  // Boost Converter Input Continuity (from TP4056 OUT+ or Battery+ through SPDT switch)
  const boostInpNet = pinNet.get('boost.INP');
  const boostInnNet = pinNet.get('boost.INN');
  const tpOutpNet = pinNet.get('tp4056.OUTP');
  const battPosNet = pinNet.get('batt.POS');

  const boostInputLive =
    boostInpNet !== boostInnNet &&
    (boostInpNet === tpOutpNet || boostInpNet === battPosNet) &&
    (battConnected || solarCurrentMa > 10) &&
    state.battery.voltage >= 2.8;

  const boostOutpNet = pinNet.get('boost.OUTP');
  const boostOutnNet = pinNet.get('boost.OUTN');
  const railShort = boostOutpNet === boostOutnNet;

  let rail5V = 0;
  if (boostInputLive && !railShort && !battShort) {
    // Slight realistic regulation sag under load
    rail5V = 5.00 - (state.boost.loadMa / 1000) * 0.14;
  }

  // Check if Arduino, INA219, OLED, Servos are connected to Boost 5V & GND
  const vccNet = boostOutpNet;
  const is5V = (pinId) => rail5V > 4.2 && pinNet.get(pinId) === vccNet;
  const isGnd = (pinId) => pinNet.get(pinId) === gndNet;

  const unoPowered = is5V('uno.5V') && isGnd('uno.GND1');
  const inaPowered = is5V('ina219.VCC') && isGnd('ina219.GND');
  const oledPowered = is5V('oled.VCC') && isGnd('oled.GND');

  const i2cSdaIna = unoPowered && inaPowered && pinNet.get('uno.A4') === pinNet.get('ina219.SDA');
  const i2cSclIna = unoPowered && inaPowered && pinNet.get('uno.A5') === pinNet.get('ina219.SCL');
  const inaI2cOk = i2cSdaIna && i2cSclIna;

  const i2cSdaOled = unoPowered && oledPowered && pinNet.get('uno.A4') === pinNet.get('oled.SDA');
  const i2cSclOled = unoPowered && oledPowered && pinNet.get('uno.A5') === pinNet.get('oled.SCL');
  const oledI2cOk = i2cSdaOled && i2cSclOled;

  const panPowered = is5V('servoPan.VCC') && isGnd('servoPan.GND') && pinNet.get('servoPan.SIG') === pinNet.get('uno.D9');
  const tiltPowered = is5V('servoTilt.VCC') && isGnd('servoTilt.GND') && pinNet.get('servoTilt.SIG') === pinNet.get('uno.D10');

  // Update system load current & battery SoC integration
  let loadMa5V = 0;
  if (unoPowered) loadMa5V += 42;
  if (inaPowered) loadMa5V += 1.2;
  if (oledPowered) loadMa5V += 18;
  if (panPowered) loadMa5V += 15 + Math.abs(state.servos.targetPan - state.servos.pan) * 6;
  if (tiltPowered) loadMa5V += 15 + Math.abs(state.servos.targetTilt - state.servos.tilt) * 6;

  state.boost.active = boostInputLive && !railShort;
  state.boost.inputV = state.battery.voltage;
  state.boost.outputV = rail5V;
  state.boost.loadMa = loadMa5V;

  // Battery current = Boost input current (5V/Vbatt / 0.88 eff)
  const battDischargeMa = state.boost.active ? (loadMa5V * (rail5V / Math.max(3.0, state.battery.voltage))) / 0.88 : 0;
  state.battery.dischargeCurrentMa = battDischargeMa;

  if (state.running && dtSec > 0) {
    // Accelerate SoC visibility subtly (x60 time scale for battery tank so user can watch charging/discharging)
    const netMa = state.battery.chargeCurrentMa - battDischargeMa;
    const dAh = (netMa / 1000) * (dtSec * 60) / 3600;
    state.battery.soc = Math.max(0.05, Math.min(1.0, state.battery.soc + dAh / (state.battery.capacityMah / 1000)));
    state.battery.voltage = 3.25 + 0.95 * state.battery.soc;
  }

  // Assign solved voltages to every net
  const netVoltage = new Map();
  netVoltage.set(gndNet, 0);
  if (boostInputLive && !railShort) {
    netVoltage.set(vccNet, rail5V);
  } else {
    netVoltage.set(vccNet, 0);
  }
  if (!battShort) {
    netVoltage.set(battPosNet, state.battery.voltage);
    if (pinNet.get('tp4056.OUTP') !== battPosNet) {
      netVoltage.set(pinNet.get('tp4056.OUTP'), battConnected ? state.battery.voltage : 0);
    }
  }
  if (!solarShort && solarNegOk) {
    netVoltage.set(solarPosNet, state.solar.voltage);
    if (solarThroughIna) {
      netVoltage.set(inaVinnNet, Math.max(0, state.solar.voltage - (inaShuntCurrentMa / 1000) * 0.1));
    }
  }
  if (boostInputLive) {
    netVoltage.set(boostInpNet, state.battery.voltage);
  }

  // Solve 4x LDR Voltage Dividers on Breadboard
  for (const item of LDR_BREADBOARD_LAYOUT) {
    const ldr = state.ldrs[item.key];
    ldr.resistance = luxToLdrResistance(ldr.lux);

    const topPin = `bb.c${item.pwrCol}`;
    const sensePin = `bb.c${item.senseCol}`; // shares bb_t_senseCol with e(senseCol)
    const botPin = `bb.f${item.senseCol}`;   // shares bb_b_senseCol with j(senseCol)

    const topNet = pinNet.get(topPin);
    const senseNet = pinNet.get(sensePin);
    const botNet = pinNet.get(botPin);

    const vTop = netVoltage.has(topNet) ? netVoltage.get(topNet) : null;
    const vBot = netVoltage.has(botNet) ? netVoltage.get(botNet) : null;

    let vSense = 0;
    if (vTop !== null && vBot !== null) {
      vSense = vBot + (vTop - vBot) * (10000 / (10000 + ldr.resistance));
    } else if (vTop !== null) {
      vSense = vTop; // pull-down resistor open
    } else if (vBot !== null) {
      vSense = vBot; // LDR leg open
    }

    netVoltage.set(senseNet, vSense);

    // What does Arduino A0..A3 actually read?
    const analogPin = `uno.${item.unoPin}`;
    const analogNet = pinNet.get(analogPin);
    const vRead = netVoltage.has(analogNet) ? netVoltage.get(analogNet) : 0;
    ldr.voltage = unoPowered ? vRead : 0;
    ldr.adc = unoPowered ? Math.round((Math.max(0, Math.min(5, vRead)) / 5.0) * 1023) : 0;
  }

  // PWM Pin voltages (proportional to duty cycle 1ms..2ms / 20ms -> ~0.25V..0.5V avg DC on DMM)
  if (unoPowered) {
    netVoltage.set(pinNet.get('uno.D9'), 0.25 + (state.servos.pan / 180) * 0.25);
    netVoltage.set(pinNet.get('uno.D10'), 0.25 + (state.servos.tilt / 180) * 0.25);
    netVoltage.set(pinNet.get('uno.3V3'), 3.30);
    if (!netVoltage.has(pinNet.get('uno.A4'))) netVoltage.set(pinNet.get('uno.A4'), rail5V);
    if (!netVoltage.has(pinNet.get('uno.A5'))) netVoltage.set(pinNet.get('uno.A5'), rail5V);
  }

  // Store solved maps
  const pinVoltage = new Map();
  for (const id of PINS.keys()) {
    const n = pinNet.get(id);
    pinVoltage.set(id, netVoltage.has(n) ? netVoltage.get(n) : 0);
  }

  state.mcu.powered = unoPowered;
  state.mcu.rail5V = rail5V;
  state.ina219.powered = inaPowered;
  state.ina219.i2cOk = inaI2cOk;
  state.ina219.shuntConnected = solarThroughIna;
  if (inaPowered && inaI2cOk && solarThroughIna && !solarShort) {
    state.ina219.busV = state.solar.voltage;
    state.ina219.currentMa = inaShuntCurrentMa;
    state.ina219.powerMw = state.solar.voltage * inaShuntCurrentMa;
  } else {
    state.ina219.busV = 0;
    state.ina219.currentMa = 0;
    state.ina219.powerMw = 0;
  }

  state.oled.powered = oledPowered;
  state.oled.i2cOk = oledI2cOk;
  state.servos.panPowered = panPowered;
  state.servos.tiltPowered = tiltPowered;

  // Named Nets summary & Diagnostics
  const netInfo = new Map();
  for (const [netId, members] of netMembers.entries()) {
    if (members.length <= 1 && PINS.get(members[0])?.role === 'bb') continue;
    const v = netVoltage.has(netId) ? netVoltage.get(netId) : 0;
    netInfo.set(netId, {
      id: netId,
      label: inferNetLabel(members),
      voltage: v,
      pins: members,
    });
  }

  const diags = [];
  if (railShort || battShort || solarShort) {
    diags.push({ level: 'err', title: 'SHORT CIRCUIT DETECTED', msg: 'Power rail is shorted directly to GND! Remove offending jumper wire.' });
  }
  if (!state.spdtOn) {
    diags.push({ level: 'warn', title: 'SPDT Switch OFF', msg: 'Load power isolated (COM ↔ NC). Solar panel can still charge 18650 via TP4056.' });
  }
  diags.push({
    level: unoPowered ? 'ok' : 'err',
    title: unoPowered ? `Arduino Uno Powered (${rail5V.toFixed(2)}V)` : 'Arduino Uno Unpowered',
    msg: unoPowered ? 'ATmega328P running tracking firmware.' : 'Check 5V Boost -> Breadboard -> Arduino 5V/GND & SPDT switch.',
  });
  diags.push({
    level: (inaPowered && inaI2cOk && solarThroughIna) ? 'ok' : 'warn',
    title: (inaPowered && inaI2cOk && solarThroughIna) ? 'INA219 Shunt & I2C Online (0x40)' : 'INA219 Incomplete Connection',
    msg: !solarThroughIna ? 'Wire Solar+ through INA219 VIN+ / VIN- to measure solar current.' :
         !inaI2cOk ? 'Check INA219 VCC/GND and SDA(A4)/SCL(A5).' :
         `Reading ${state.ina219.busV.toFixed(2)}V, ${state.ina219.currentMa.toFixed(1)}mA`,
  });
  diags.push({
    level: (oledPowered && oledI2cOk) ? 'ok' : 'warn',
    title: (oledPowered && oledI2cOk) ? '0.96" OLED I2C Online (0x3C)' : 'OLED Offline',
    msg: (oledPowered && oledI2cOk) ? 'SSD1306 pixel buffer updating.' : 'Check OLED VCC, GND, SDA(A4), SCL(A5).',
  });
  diags.push({
    level: (panPowered && tiltPowered) ? 'ok' : 'warn',
    title: (panPowered && tiltPowered) ? 'Pan & Tilt SG90 Servos Ready' : 'Servo Channel Disconnected',
    msg: `Pan(D9): ${panPowered ? 'OK' : 'NO SIG/PWR'} • Tilt(D10): ${tiltPowered ? 'OK' : 'NO SIG/PWR'}`,
  });

  state.solved.pinNet = pinNet;
  state.solved.netInfo = netInfo;
  state.solved.pinVoltage = pinVoltage;
  state.solved.diagnostics = diags;
  state.solved.rail5V = rail5V;
  state.solved.gndNet = gndNet;
}

function inferNetLabel(members) {
  const priority = ['uno.5V', 'uno.GND1', 'uno.A4', 'uno.A5', 'uno.D9', 'uno.D10',
                    'uno.A0', 'uno.A1', 'uno.A2', 'uno.A3', 'solar.POS', 'tp4056.INP',
                    'batt.POS', 'spdt.COM', 'boost.INP', 'boost.OUTP'];
  for (const p of priority) {
    if (members.includes(p)) {
      return PINS.get(p)?.label || p;
    }
  }
  const nonBb = members.find((m) => !m.startsWith('bb.'));
  return nonBb ? `${nonBb}` : members[0];
}

  SL.luxToLdrResistance = luxToLdrResistance;
  SL.solveCircuit = solveCircuit;
})();
