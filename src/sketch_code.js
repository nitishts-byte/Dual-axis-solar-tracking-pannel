// Real Arduino C++ Dual-Axis Solar Tracker sketch + lightweight syntax highlighter
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { state } = SL;

  function generateArduinoSketch() {
  const { tolerance, stepDeg, loopDelayMs } = state.sketchConfig;
  return `// Dual-Axis Solar Tracker — Arduino Uno R3
// Hardware: 4x LDR (A0-A3), 2x SG90 (D9/D10), INA219 (0x40), SSD1306 (0x3C)

#include <Wire.h>
#include <Servo.h>
#include <Adafruit_INA219.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define LDR_TL_PIN    A0
#define LDR_TR_PIN    A1
#define LDR_BL_PIN    A2
#define LDR_BR_PIN    A3
#define SERVO_PAN     9
#define SERVO_TILT    10

const int TOLERANCE     = ${tolerance};   // ADC deadband threshold
const int STEP_DEG      = ${stepDeg};    // Step size (degrees)
const int LOOP_DELAY_MS = ${loopDelayMs};   // Control loop period (ms)

Servo panServo;
Servo tiltServo;
Adafruit_INA219 ina219;
Adafruit_SSD1306 display(128, 64, &Wire, -1);

int panAngle  = 90;
int tiltAngle = 72;

void setup() {
  Serial.begin(115200);
  panServo.attach(SERVO_PAN);
  tiltServo.attach(SERVO_TILT);
  panServo.write(panAngle);
  tiltServo.write(tiltAngle);

  if (!ina219.begin()) {
    Serial.println(F("ERR: INA219 not found @ 0x40"));
  }
  if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println(F("ERR: SSD1306 not found @ 0x3C"));
  }
  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
}

void loop() {
  int tl = analogRead(LDR_TL_PIN);
  int tr = analogRead(LDR_TR_PIN);
  int bl = analogRead(LDR_BL_PIN);
  int br = analogRead(LDR_BR_PIN);

  int avgTop   = (tl + tr) / 2;
  int avgBot   = (bl + br) / 2;
  int avgLeft  = (tl + bl) / 2;
  int avgRight = (tr + br) / 2;

  int dVert  = avgTop - avgBot;
  int dHoriz = avgRight - avgLeft;

  if (dHoriz > TOLERANCE)       panAngle  = constrain(panAngle + STEP_DEG, 5, 175);
  else if (dHoriz < -TOLERANCE) panAngle  = constrain(panAngle - STEP_DEG, 5, 175);

  if (dVert > TOLERANCE)        tiltAngle = constrain(tiltAngle - STEP_DEG, 15, 165);
  else if (dVert < -TOLERANCE)  tiltAngle = constrain(tiltAngle + STEP_DEG, 15, 165);

  panServo.write(panAngle);
  tiltServo.write(tiltAngle);

  float busV    = ina219.getBusVoltage_V();
  float currMa  = ina219.getCurrent_mA();
  float powerMw = ina219.getPower_mW();

  updateOLED(busV, currMa, powerMw);
  printTelemetry(tl, tr, bl, br, busV, currMa, powerMw);
  delay(LOOP_DELAY_MS);
}

void updateOLED(float v, float ma, float mw) {
  display.clearDisplay();
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("SOLAR TRK");
  display.setCursor(0, 18);
  display.print("V:"); display.print(v, 2); display.println("V");
  display.print("I:"); display.print(ma, 1); display.println("mA");
  display.print("P:"); display.print(mw, 0); display.println("mW");
  display.setCursor(0, 54);
  display.print("P:"); display.print(panAngle);
  display.print(" T:"); display.print(tiltAngle);
  display.display();
}

void printTelemetry(int tl, int tr, int bl, int br, float v, float ma, float mw) {
  Serial.print("LDR["); Serial.print(tl); Serial.print(" ");
  Serial.print(tr); Serial.print(" "); Serial.print(bl); Serial.print(" ");
  Serial.print(br); Serial.print("] Pan:"); Serial.print(panAngle);
  Serial.print(" Tilt:"); Serial.print(tiltAngle);
  Serial.print(" | "); Serial.print(v, 2); Serial.print("V ");
  Serial.print(ma, 1); Serial.print("mA "); Serial.print(mw, 0);
  Serial.println("mW");
}`;
}

function highlightCpp(src) {
  const esc = src
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return esc.split('\n').map((line) => {
    // Comments
    const comIdx = line.indexOf('//');
    let codePart = comIdx >= 0 ? line.slice(0, comIdx) : line;
    const comPart = comIdx >= 0 ? `<span class="tok-com">${line.slice(comIdx)}</span>` : '';

    // Preprocessor
    if (/^\s*#/.test(codePart)) {
      return `<span class="tok-prep">${codePart}</span>${comPart}`;
    }

    // Strings
    codePart = codePart.replace(/"([^"]*)"/g, '<span class="tok-str">"$1"</span>');
    // Keywords
    codePart = codePart.replace(
      /\b(if|else|return|for|while|const|void|int|float|bool)\b/g,
      '<span class="tok-kw">$1</span>'
    );
    // Arduino types & constants
    codePart = codePart.replace(
      /\b(Servo|Adafruit_INA219|Adafruit_SSD1306|SSD1306_SWITCHCAPVCC|SSD1306_WHITE|Serial|Wire)\b/g,
      '<span class="tok-type">$1</span>'
    );
    // Numbers
    codePart = codePart.replace(/\b(0x[0-9A-Fa-f]+|\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');

    return codePart + comPart;
  }).join('\n');
}

  SL.generateArduinoSketch = generateArduinoSketch;
  SL.highlightCpp = highlightCpp;
})();
