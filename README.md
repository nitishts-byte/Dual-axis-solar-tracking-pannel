# Dual-Axis Solar Tracker — Virtual Hardware & Circuit Lab

An interactive browser-based virtual hardware & circuit simulator (inspired by Tinkercad Circuits / Wokwi) built for the **Dual-Axis Solar Tracker** project. Works directly from `index.html` (no build step or Node.js required) and deploys cleanly to **GitHub Pages**.

## Simulated Hardware
- **Arduino Uno R3 (`ATmega328P`)** — live `ON`, `L`, `TX`, `RX` LEDs, Reset button, `A0–A5`, `D0–D13`
- **Half-Size Solderless Breadboard** — real internal power rails and `a–e` / `f–j` strip connectivity
- **4× LDR Sensors (`TL`, `TR`, `BL`, `BR`) + 4× 10kΩ Pull-Down Resistors**
- **2× SG90 Servos on a 3D-Projected Pan-Tilt Bracket**
- **6V 1W Monocrystalline Solar Panel** with angle-dependent I-V output
- **INA219 I2C Current/Power Sensor (`0x40`)**
- **TP4056 Li-Ion Charger Module** (`CHRG` / `DONE` status LEDs)
- **18650 Li-Ion Battery (2600mAh)** with live State of Charge
- **MT3608 5V Boost Converter**
- **SPDT Power Slide Switch** (`COM` ↔ `NO`/`NC`)
- **0.96" I2C OLED (`SSD1306 0x3C`)** rendering live `128×64` pixels

## Interactive Modes
- **Interact**: Drag the **☀ Flashlight** over the solar tracker or breadboard LDRs (or enable **Auto Sun**), click any LDR for a manual Lux slider, and click the **SPDT Switch** to toggle load power.
- **Wire Mode**: Click any two pins/breadboard holes to add jumper wires; click any wire and press `Del` to remove it.
- **Multimeter**: Probe any two nodes for live DC voltage (`V`), branch current (`mA`), resistance (`Ω`), or continuity (`CONT`).
- **Right Panel**: Inspect/tune `SolarTracker_DualAxis.ino`, send commands (`HELP`, `STATUS`, `HOME`, `PARK`, `CAL`) in the **Serial Monitor**, and view **Circuit & Nets** diagnostics.

## Run Locally
Double-click `index.html` in your browser, or run:
```bash
python -m http.server 8000
```
Then visit `http://127.0.0.1:8000`.
