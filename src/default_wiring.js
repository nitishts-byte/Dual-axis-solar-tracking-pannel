// Complete default Dual-Axis Solar Tracker jumper wiring
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});

  function createDefaultWires() {
    const list = [
      // Solar Panel -> INA219 Shunt -> TP4056 Input
      ['solar.POS', 'ina219.VINP_TERM', '#ef4444'],
      ['ina219.VINN_TERM', 'tp4056.INP', '#f59e0b'],
      ['solar.NEG', 'tp4056.INN', '#1e293b'],

      // TP4056 <-> 18650 Battery
      ['tp4056.BP', 'batt.POS', '#ef4444'],
      ['tp4056.BN', 'batt.NEG', '#1e293b'],

      // TP4056 Load Output -> SPDT Switch -> 5V Boost
      ['tp4056.OUTP', 'spdt.COM', '#ef4444'],
      ['spdt.NO', 'boost.INP', '#ef4444'],
      ['tp4056.OUTN', 'boost.INN', '#1e293b'],

      // 5V Boost Output -> Breadboard Power Rails
      ['boost.OUTP', 'bb.tp_25', '#ef4444'],
      ['boost.OUTN', 'bb.tn_25', '#1e293b'],
      ['bb.tp_1', 'bb.bp_1', '#ef4444'],
      ['bb.tn_1', 'bb.bn_1', '#1e293b'],

      // Breadboard Rails -> Arduino Uno
      ['bb.bp_2', 'uno.5V', '#ef4444'],
      ['bb.bn_2', 'uno.GND1', '#1e293b'],

      // Breadboard Rails + PWM -> Pan & Tilt SG90 Servos
      ['bb.tp_2', 'servoPan.VCC', '#ef4444'],
      ['bb.tn_2', 'servoPan.GND', '#1e293b'],
      ['uno.D9', 'servoPan.SIG', '#f59e0b'],

      ['bb.tp_5', 'servoTilt.VCC', '#ef4444'],
      ['bb.tn_5', 'servoTilt.GND', '#1e293b'],
      ['uno.D10', 'servoTilt.SIG', '#eab308'],

      // 4x LDR + 10kOhm Voltage Dividers on Breadboard -> Arduino A0..A3
      ['bb.tp_4', 'bb.a3', '#ef4444'],
      ['bb.j6', 'bb.bn_5', '#1e293b'],
      ['bb.d6', 'uno.A0', '#22c55e'],

      ['bb.tp_9', 'bb.a9', '#ef4444'],
      ['bb.j12', 'bb.bn_10', '#1e293b'],
      ['bb.d12', 'uno.A1', '#22c55e'],

      ['bb.tp_14', 'bb.a15', '#ef4444'],
      ['bb.j18', 'bb.bn_15', '#1e293b'],
      ['bb.d18', 'uno.A2', '#22c55e'],

      ['bb.tp_19', 'bb.a21', '#ef4444'],
      ['bb.j24', 'bb.bn_20', '#1e293b'],
      ['bb.d24', 'uno.A3', '#22c55e'],

      // INA219 & OLED Power
      ['bb.tp_21', 'ina219.VCC', '#ef4444'],
      ['bb.tn_21', 'ina219.GND', '#1e293b'],
      ['bb.tp_23', 'oled.VCC', '#ef4444'],
      ['bb.tn_23', 'oled.GND', '#1e293b'],

      // Shared I2C Bus on Breadboard Col 27 (SDA) & Col 29 (SCL)
      ['uno.A4', 'bb.j27', '#3b82f6'],
      ['ina219.SDA', 'bb.g27', '#3b82f6'],
      ['bb.f27', 'bb.e27', '#3b82f6'],
      ['bb.a27', 'oled.SDA', '#3b82f6'],

      ['uno.A5', 'bb.j29', '#a855f7'],
      ['ina219.SCL', 'bb.g29', '#a855f7'],
      ['bb.f29', 'bb.e29', '#a855f7'],
      ['bb.a29', 'oled.SCL', '#a855f7'],
    ];

    return list.map(([from, to, color], idx) => ({
      id: `w_${idx + 1}`,
      from,
      to,
      color,
    }));
  }

  SL.createDefaultWires = createDefaultWires;
})();
