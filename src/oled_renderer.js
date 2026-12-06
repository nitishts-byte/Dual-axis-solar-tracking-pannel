// True 128x64 SSD1306 Dual-Color (Yellow/Cyan) OLED Pixel Renderer
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { state } = SL;

  function renderOLEDDisplays() {
  const canvases = [
    document.getElementById('oled-workbench-canvas'),
    document.getElementById('oled-mirror-canvas'),
  ].filter(Boolean);

  for (const canvas of canvases) {
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    // Clear OLED glass
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, 128, 64);

    if (!state.oled.powered) {
      continue;
    }

    if (!state.oled.i2cOk) {
      ctx.fillStyle = '#facc15';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('SSD1306 0x3C', 14, 12);
      ctx.fillStyle = '#38bdf8';
      ctx.font = '8px monospace';
      ctx.fillText('NO I2C SIGNAL!', 14, 34);
      ctx.fillText('CHECK SDA/SCL', 14, 48);
      continue;
    }

    // Yellow Top Zone (y = 0..15)
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('SOLAR TRK', 2, 11);

    // Battery icon at top-right
    const socPct = Math.round(state.battery.soc * 100);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1;
    ctx.strokeRect(102, 3, 21, 9);
    ctx.fillRect(123, 5, 2, 5);
    const fillW = Math.max(1, Math.round((17 * socPct) / 100));
    ctx.fillRect(104, 5, fillW, 5);
    ctx.font = '8px monospace';
    ctx.fillText(`${socPct}%`, 75, 11);

    // Divider line at y=15
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 15, 128, 1);

    // Cyan Telemetry Zone (y = 16..63)
    const v = state.ina219.busV.toFixed(2);
    const ma = state.ina219.currentMa.toFixed(1);
    const mw = Math.round(state.ina219.powerMw);

    ctx.font = 'bold 9px monospace';
    ctx.fillText(`V:${v}V`, 2, 27);
    ctx.fillText(`I:${ma}mA`, 2, 38);
    ctx.fillText(`P:${mw}mW`, 2, 49);

    ctx.font = '8px monospace';
    const panStr = String(Math.round(state.servos.pan)).padStart(3, '0');
    const tiltStr = String(Math.round(state.servos.tilt)).padStart(3, '0');
    ctx.fillText(`P:${panStr} T:${tiltStr}`, 2, 61);

    // Mini Target Crosshair on right (cx=106, cy=38, r=15)
    const cx = 106;
    const cy = 37;
    const r = 15;
    ctx.strokeStyle = '#0ea5e9';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillRect(cx - r, cy, r * 2, 1);
    ctx.fillRect(cx, cy - r, 1, r * 2);

    // Dot representing current Pan/Tilt pointing offset
    const dx = ((state.servos.pan - 90) / 90) * (r - 3);
    const dy = ((state.servos.tilt - 90) / 75) * (r - 3);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(Math.round(cx + dx - 2), Math.round(cy + dy - 2), 4, 4);

    if (state.battery.charging) {
      ctx.font = '7px monospace';
      ctx.fillText('CHG', 98, 61);
    }
  }
}

  SL.renderOLEDDisplays = renderOLEDDisplays;
})();
