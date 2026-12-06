// Virtual ATmega328P Dual-Axis Solar Tracker Firmware & Serial Command Handler
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { state, addSerialLog } = SL;

  let loopAccumMs = 0;
  let serialAccumMs = 0;
  let wasPowered = false;

  function resetMcuBoot() {
  state.mcu.uptimeMs = 0;
  loopAccumMs = 0;
  serialAccumMs = 0;
  wasPowered = false;
  if (state.mcu.powered) {
    bootSequence();
  }
}

function bootSequence() {
  wasPowered = true;
  state.mcu.txFlash = 180;
  addSerialLog('--- ARDUINO UNO BOOT (ATmega328P @ 16MHz) ---', 'cmd');
  addSerialLog('Init Servo D9 (Pan) & D10 (Tilt)... OK', 'info');
  addSerialLog(
    state.ina219.i2cOk
      ? 'INA219 @ 0x40 detected! Shunt=0.1 Ohm'
      : 'WARN: INA219 @ 0x40 not responding on I2C (A4/A5)!',
    state.ina219.i2cOk ? 'info' : 'warn'
  );
  addSerialLog(
    state.oled.i2cOk
      ? 'SSD1306 OLED @ 0x3C initialized (128x64)'
      : 'WARN: SSD1306 OLED @ 0x3C not found!',
    state.oled.i2cOk ? 'info' : 'warn'
  );
}

function stepMcuAndServos(dtMs) {
  if (!state.running) return;

  // Decay LED flashes
  state.mcu.txFlash = Math.max(0, state.mcu.txFlash - dtMs);
  state.mcu.rxFlash = Math.max(0, state.mcu.rxFlash - dtMs);

  if (!state.mcu.powered) {
    wasPowered = false;
    state.mcu.ledL = false;
    return;
  }

  if (!wasPowered) {
    bootSequence();
  }

  state.mcu.uptimeMs += dtMs;
  loopAccumMs += dtMs;
  serialAccumMs += dtMs;

  const { tolerance, stepDeg, loopDelayMs } = state.sketchConfig;

  if (loopAccumMs >= loopDelayMs) {
    loopAccumMs -= loopDelayMs;

    const tl = state.ldrs.tl.adc;
    const tr = state.ldrs.tr.adc;
    const bl = state.ldrs.bl.adc;
    const br = state.ldrs.br.adc;

    const avgTop = (tl + tr) * 0.5;
    const avgBot = (bl + br) * 0.5;
    const avgLeft = (tl + bl) * 0.5;
    const avgRight = (tr + br) * 0.5;

    const dVert = avgTop - avgBot;
    const dHoriz = avgRight - avgLeft;

    let moved = false;
    if (dHoriz > tolerance) {
      state.servos.targetPan = Math.min(175, state.servos.targetPan + stepDeg);
      moved = true;
    } else if (dHoriz < -tolerance) {
      state.servos.targetPan = Math.max(5, state.servos.targetPan - stepDeg);
      moved = true;
    }

    if (dVert > tolerance) {
      state.servos.targetTilt = Math.max(15, state.servos.targetTilt - stepDeg);
      moved = true;
    } else if (dVert < -tolerance) {
      state.servos.targetTilt = Math.min(165, state.servos.targetTilt + stepDeg);
      moved = true;
    }

    state.mcu.ledL = moved;
  }

  // Smooth SG90 mechanical servo slew (~260 deg/sec)
  const maxStep = (260 * dtMs) / 1000;
  if (state.servos.panPowered) {
    const diffP = state.servos.targetPan - state.servos.pan;
    if (Math.abs(diffP) <= maxStep) state.servos.pan = state.servos.targetPan;
    else state.servos.pan += Math.sign(diffP) * maxStep;
  }
  if (state.servos.tiltPowered) {
    const diffT = state.servos.targetTilt - state.servos.tilt;
    if (Math.abs(diffT) <= maxStep) state.servos.tilt = state.servos.targetTilt;
    else state.servos.tilt += Math.sign(diffT) * maxStep;
  }

  // Emit Serial Monitor telemetry every 450ms
  if (serialAccumMs >= 450) {
    serialAccumMs = 0;
    state.mcu.txFlash = 90;
    const tl = state.ldrs.tl.adc;
    const tr = state.ldrs.tr.adc;
    const bl = state.ldrs.bl.adc;
    const br = state.ldrs.br.adc;
    const pan = Math.round(state.servos.pan);
    const tilt = Math.round(state.servos.tilt);
    const v = state.ina219.busV.toFixed(2);
    const i = state.ina219.currentMa.toFixed(1);
    const p = Math.round(state.ina219.powerMw);
    const soc = Math.round(state.battery.soc * 100);
    addSerialLog(
      `LDR[TL:${tl} TR:${tr} BL:${bl} BR:${br}] | Pan:${pan}° Tilt:${tilt}° | ${v}V ${i}mA ${p}mW | SoC:${soc}%`
    );
  }
}

function handleSerialCommand(rawCmd) {
  const cmd = rawCmd.trim().toUpperCase();
  if (!cmd) return;
  addSerialLog(`> ${rawCmd.trim()}`, 'cmd');

  if (!state.mcu.powered) {
    addSerialLog('ERR: Arduino Uno is unpowered (check SPDT switch & 5V rail).', 'err');
    return;
  }
  state.mcu.rxFlash = 140;
  state.mcu.txFlash = 140;

  if (cmd === 'HELP') {
    addSerialLog('Commands: STATUS | HOME | PARK | CAL | HELP', 'cmd');
  } else if (cmd === 'STATUS') {
    addSerialLog(
      `STATUS => Rail:${state.mcu.rail5V.toFixed(2)}V | Batt:${state.battery.voltage.toFixed(2)}V (${Math.round(state.battery.soc * 100)}%) | Solar:${state.solar.powerMw.toFixed(0)}mW | Pan:${Math.round(state.servos.pan)}° Tilt:${Math.round(state.servos.tilt)}°`,
      'info'
    );
  } else if (cmd === 'HOME') {
    state.servos.targetPan = 90;
    state.servos.targetTilt = 90;
    addSerialLog('CMD: Centering Pan=90° Tilt=90°', 'cmd');
  } else if (cmd === 'PARK') {
    state.servos.targetPan = 90;
    state.servos.targetTilt = 25;
    addSerialLog('CMD: Night Park position (Pan=90° Tilt=25°)', 'cmd');
  } else if (cmd === 'CAL') {
    addSerialLog(
      `ADC CAL => A0(TL)=${state.ldrs.tl.adc} A1(TR)=${state.ldrs.tr.adc} A2(BL)=${state.ldrs.bl.adc} A3(BR)=${state.ldrs.br.adc}`,
      'info'
    );
  } else {
    addSerialLog(`Unknown command "${rawCmd.trim()}". Type HELP.`, 'warn');
  }
}

  SL.resetMcuBoot = resetMcuBoot;
  SL.stepMcuAndServos = stepMcuAndServos;
  SL.handleSerialCommand = handleSerialCommand;
})();
