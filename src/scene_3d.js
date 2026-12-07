// Full 3D WebGL Hardware & Circuit Workbench (Three.js)
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { PINS, BB_GROUPS, LAYOUT_3D, BB_ROW_Z, colX3d, LDR_BREADBOARD_LAYOUT, state } = SL;

  let scene, camera, renderer, controls;
  let containerEl;
  let raycaster, pointerNdc;

  // Dynamic 3D references
  let panGroup, tiltGroup, tiltHornMesh;
  let solarGlareMat;
  let panelLdrMeshes = {};
  let bbLdrMeshes = {};
  let spdtKnobMesh, unoResetBtnMesh;
  let sunGroup, sunCoreMesh, sunBeamMesh, sunSpotLight, sunTargetObj;
  let ledInaMat, ledTpChrgMat, ledTpDoneMat, ledBoostMat;
  let ledUnoOnMat, ledUnoLMat, ledUnoTxMat, ledUnoRxMat;
  let oledScreenTex, battLabelTex, battCtx, boostLabelTex, boostCtx;
  let lastBattSignature = '';
  let lastBoostSignature = '';

  let wiresGroup, draftWireGroup, probesGroup;
  let pinHitMeshes = [];
  let wireHitMeshes = [];
  let interactiveHitMeshes = [];
  let hoverRingMesh, startRingMesh, bbHighlightGroup;

  function makeCanvasTex(w, h, drawFn) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return { tex, ctx, canvas: c };
  }

  function init3DScene(container) {
    containerEl = container;
    scene = new THREE.Scene();
    scene.background = new THREE.Color('#090e18');
    scene.fog = new THREE.Fog('#090e18', 42, 80);

    const w = container.clientWidth || 960;
    const h = container.clientHeight || 640;

    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 140);
    camera.position.set(-0.2, 23.0, 27.0);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(-0.2, 0.7, -0.4);
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 6;
    controls.maxDistance = 46;

    raycaster = new THREE.Raycaster();
    pointerNdc = new THREE.Vector2();

    buildLighting();
    buildWorkbenchMat();
    buildPanTiltRig3D();
    buildINA219_3D();
    buildTP4056_3D();
    buildBattery18650_3D();
    buildSPDTSwitch_3D();
    buildBoost5V_3D();
    buildArduinoUno_3D();
    buildBreadboardAndParts_3D();
    buildOLED_3D();
    buildPinTargets_3D();
    buildSunFlashlight_3D();

    wiresGroup = new THREE.Group();
    draftWireGroup = new THREE.Group();
    probesGroup = new THREE.Group();
    bbHighlightGroup = new THREE.Group();
    scene.add(wiresGroup, draftWireGroup, probesGroup, bbHighlightGroup);

    // Selection/Hover 3D rings
    const ringGeo = new THREE.RingGeometry(0.16, 0.24, 24);
    ringGeo.rotateX(-Math.PI / 2);
    hoverRingMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
    hoverRingMesh.visible = false;
    scene.add(hoverRingMesh);

    startRingMesh = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.95 })
    );
    startRingMesh.visible = false;
    scene.add(startRingMesh);

    window.addEventListener('resize', onResize);
  }

  function onResize() {
    if (!containerEl || !renderer || !camera) return;
    const w = containerEl.clientWidth;
    const h = containerEl.clientHeight;
    if (w <= 0 || h <= 0) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }

  function buildLighting() {
    scene.add(new THREE.AmbientLight('#94a3b8', 0.65));
    const hemi = new THREE.HemisphereLight('#e2e8f0', '#0f172a', 0.65);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#f8fafc', 0.9);
    key.position.set(12, 24, 16);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 65;
    key.shadow.camera.left = -22;
    key.shadow.camera.right = 22;
    key.shadow.camera.top = 16;
    key.shadow.camera.bottom = -16;
    key.shadow.bias = -0.0008;
    scene.add(key);

    const rim = new THREE.DirectionalLight('#38bdf8', 0.35);
    rim.position.set(-18, 12, -14);
    scene.add(rim);
  }

  function buildWorkbenchMat() {
    const { tex } = makeCanvasTex(2048, 1365, (ctx, w, h) => {
      ctx.fillStyle = '#0f1724';
      ctx.fillRect(0, 0, w, h);

      // 1cm grid (38x24 cm)
      const pxPerCmX = w / 38;
      const pxPerCmZ = h / 24;
      ctx.strokeStyle = '#1b2638';
      ctx.lineWidth = 1;
      for (let x = 0; x <= 38; x++) {
        ctx.beginPath();
        ctx.moveTo(x * pxPerCmX, 0);
        ctx.lineTo(x * pxPerCmX, h);
        ctx.stroke();
      }
      for (let z = 0; z <= 24; z++) {
        ctx.beginPath();
        ctx.moveTo(0, z * pxPerCmZ);
        ctx.lineTo(w, z * pxPerCmZ);
        ctx.stroke();
      }

      // Major 5cm grid
      ctx.strokeStyle = '#243248';
      ctx.lineWidth = 2;
      for (let x = 3; x <= 38; x += 5) {
        ctx.beginPath();
        ctx.moveTo(x * pxPerCmX, 0);
        ctx.lineTo(x * pxPerCmX, h);
        ctx.stroke();
      }
      for (let z = 2; z <= 24; z += 5) {
        ctx.beginPath();
        ctx.moveTo(0, z * pxPerCmZ);
        ctx.lineTo(w, z * pxPerCmZ);
        ctx.stroke();
      }

      // Silkscreen zone headers (world X in [-19,19], Z in [-12,12])
      const toPx = (wx, wz) => [(wx + 19) * pxPerCmX, (wz + 12) * pxPerCmZ];
      const drawZone = (wx, wz, ww, wd, label) => {
        const [px, pz] = toPx(wx, wz);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.strokeRect(px, pz, ww * pxPerCmX, wd * pxPerCmZ);
        ctx.setLineDash([]);
        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 20px Consolas, monospace';
        ctx.fillText(label, px + 10, pz + 24);
      };

      drawZone(-15.5, -8.8, 10.0, 7.6, 'PAN-TILT RIG & 6V SOLAR ARRAY');
      drawZone(-5.4, -8.8, 22.8, 8.2, 'POWER MANAGEMENT & SENSING CHAIN');
      drawZone(-15.5, 0.4, 9.8, 8.0, 'ARDUINO UNO R3 (ATmega328P)');
      drawZone(-5.2, 0.4, 13.4, 8.0, 'BREADBOARD & 4x LDR VOLTAGE DIVIDERS');
      drawZone(9.2, 0.4, 7.2, 8.0, '0.96" I2C OLED');
    });

    const matMesh = new THREE.Mesh(
      new THREE.BoxGeometry(38, 0.35, 24),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.08 })
    );
    matMesh.position.set(0, -0.175, 0);
    matMesh.receiveShadow = true;
    scene.add(matMesh);

    // Outer wooden/dark desk border
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(40.5, 0.6, 26.5),
      new THREE.MeshStandardMaterial({ color: '#171b24', roughness: 0.65, metalness: 0.15 })
    );
    desk.position.set(0, -0.5, 0);
    desk.receiveShadow = true;
    scene.add(desk);
  }

  function addBox(parent, w, h, d, color, x, y, z, opts = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.45,
      metalness: opts.metalness ?? 0.15,
      map: opts.map || null,
      emissive: opts.emissive || '#000000',
      emissiveIntensity: opts.emissiveIntensity ?? 0,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = opts.castShadow ?? true;
    m.receiveShadow = opts.receiveShadow ?? true;
    parent.add(m);
    return m;
  }

  function addPinHeaders(parent, pinIds, color = '#fbbf24') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 });
    const pinMat = new THREE.MeshStandardMaterial({ color, metalness: 0.85, roughness: 0.25 });
    for (const id of pinIds) {
      const p = PINS.get(id);
      if (!p) continue;
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.22), bodyMat);
      base.position.set(p.x, p.y - 0.12, p.z);
      parent.add(base);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10), pinMat);
      post.position.set(p.x, p.y - 0.02, p.z);
      parent.add(post);
    }
  }

  function buildPanTiltRig3D() {
    const rig = LAYOUT_3D.rig;
    const g = new THREE.Group();
    scene.add(g);

    // Base platform & breakout header block
    addBox(g, 6.8, 0.24, 6.2, '#1e293b', rig.x, 0.12, rig.z + 0.4);
    addBox(g, 6.0, 0.22, 0.65, '#090f1a', -10.3, 0.28, -1.78);

    const { tex: barTex } = makeCanvasTex(512, 64, (ctx, w, h) => {
      ctx.fillStyle = '#090f1a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px Consolas, monospace';
      ctx.fillText('SOLAR +/-', 16, 40);
      ctx.fillText('PAN SG90', 180, 40);
      ctx.fillText('TILT SG90', 360, 40);
    });
    const barLbl = new THREE.Mesh(
      new THREE.PlaneGeometry(5.8, 0.55),
      new THREE.MeshBasicMaterial({ map: barTex })
    );
    barLbl.rotation.x = -Math.PI / 2;
    barLbl.position.set(-10.3, 0.40, -1.30);
    g.add(barLbl);

    addPinHeaders(g, [
      'solar.POS', 'solar.NEG',
      'servoPan.GND', 'servoPan.VCC', 'servoPan.SIG',
      'servoTilt.GND', 'servoTilt.VCC', 'servoTilt.SIG',
    ]);

    // Pedestal cylinder + Pan SG90 Servo
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.75, 1.95, 0.25, 32),
      new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5, metalness: 0.3 })
    );
    ped.position.set(rig.x, 0.35, rig.z);
    ped.castShadow = true;
    ped.receiveShadow = true;
    g.add(ped);

    // Blue SG90 Pan Servo body
    addBox(g, 1.4, 1.4, 2.4, '#0284c7', rig.x, 1.05, rig.z);
    addBox(g, 1.46, 0.2, 3.1, '#0369a1', rig.x, 1.45, rig.z);

    // Rotating Yaw Group (around Y at rig.x, rig.z)
    panGroup = new THREE.Group();
    panGroup.position.set(rig.x, 0, rig.z);
    g.add(panGroup);

    // White Pan servo horn disc
    const horn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 0.18, 20),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 })
    );
    horn.position.set(0, 1.85, 0);
    panGroup.add(horn);

    // U-Bracket (aluminum/slate) wide enough for 6.8-wide solar panel to tilt freely
    addBox(panGroup, 7.9, 0.22, 1.3, '#64748b', 0, 2.02, 0, { metalness: 0.65, roughness: 0.3 });
    addBox(panGroup, 0.22, 2.5, 1.1, '#94a3b8', -3.85, 3.25, 0, { metalness: 0.65, roughness: 0.3 });
    addBox(panGroup, 0.22, 2.5, 1.1, '#94a3b8', 3.85, 3.25, 0, { metalness: 0.65, roughness: 0.3 });

    // Blue SG90 Tilt Servo mounted outside right U-bracket arm
    addBox(panGroup, 0.9, 1.4, 1.9, '#0284c7', 4.22, rig.pivotY - 0.3, 0);
    tiltHornMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.9, 0.26),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3 })
    );
    tiltHornMesh.position.set(3.72, rig.pivotY, 0);
    panGroup.add(tiltHornMesh);

    // Pivot shaft
    const axle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 8.0, 16),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 })
    );
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, rig.pivotY, 0);
    panGroup.add(axle);

    // Tilting Solar Panel Assembly (around X at y = rig.pivotY)
    tiltGroup = new THREE.Group();
    tiltGroup.position.set(0, rig.pivotY, 0);
    panGroup.add(tiltGroup);

    const pw = 6.8;
    const ph = 4.6;
    // Aluminum frame
    addBox(tiltGroup, pw, ph, 0.24, '#cbd5e1', 0, 0, -0.04, { metalness: 0.72, roughness: 0.28 });
    // Back junction box
    addBox(tiltGroup, 1.5, 1.1, 0.32, '#0f172a', 0, -0.4, -0.22);

    // Solar Cell front texture (6x4 monocrystalline cells)
    const { tex: solarTex } = makeCanvasTex(768, 512, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0f1e4a');
      grad.addColorStop(0.5, '#172e6e');
      grad.addColorStop(1, '#0b1536');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Cell grid
      const cols = 6;
      const rows = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          ctx.strokeStyle = '#93c5fd';
          ctx.lineWidth = 3;
          ctx.strokeRect(c * cw + 3, r * ch + 3, cw - 6, ch - 6);
          // Fine finger busbars
          ctx.strokeStyle = 'rgba(191, 219, 254, 0.28)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(c * cw + cw * 0.33, r * ch + 4);
          ctx.lineTo(c * cw + cw * 0.33, (r + 1) * ch - 4);
          ctx.moveTo(c * cw + cw * 0.66, r * ch + 4);
          ctx.lineTo(c * cw + cw * 0.66, (r + 1) * ch - 4);
          ctx.stroke();
        }
      }
    });

    const cellFace = new THREE.Mesh(
      new THREE.PlaneGeometry(pw - 0.38, ph - 0.38),
      new THREE.MeshStandardMaterial({
        map: solarTex,
        roughness: 0.16,
        metalness: 0.35,
      })
    );
    cellFace.position.set(0, 0, 0.09);
    tiltGroup.add(cellFace);

    // Specular sunlight sheen layer
    solarGlareMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const glarePlane = new THREE.Mesh(new THREE.PlaneGeometry(pw - 0.4, ph - 0.4), solarGlareMat);
    glarePlane.position.set(0, 0, 0.095);
    tiltGroup.add(glarePlane);

    // Subtle cross-baffle shadow dividers in center + 4 corner LDR domes (TL, TR, BL, BR)
    addBox(tiltGroup, 0.08, 1.35, 0.55, '#1e293b', 0, 0, 0.32);
    addBox(tiltGroup, 1.35, 0.08, 0.55, '#1e293b', 0, 0, 0.32);

    const hw = pw * 0.5 - 0.52;
    const hh = ph * 0.5 - 0.52;
    const ldrSpecs = [
      ['tl', -hw, hh, 'TL'],
      ['tr', hw, hh, 'TR'],
      ['bl', -hw, -hh, 'BL'],
      ['br', hw, -hh, 'BR'],
    ];
    ldrSpecs.forEach(([key, lx, ly, lbl]) => {
      const mount = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.36, 0.22, 16),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 })
      );
      mount.rotation.x = Math.PI / 2;
      mount.position.set(lx, ly, 0.18);
      tiltGroup.add(mount);

      const domeMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 0.35,
        roughness: 0.35,
      });
      const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 18), domeMat);
      dome.rotation.x = Math.PI / 2;
      dome.position.set(lx, ly, 0.30);
      dome.userData.ldrKey = key;
      tiltGroup.add(dome);
      interactiveHitMeshes.push(dome);
      panelLdrMeshes[key] = dome;

      const { tex: tagTex } = makeCanvasTex(64, 32, (ctx) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, 64, 32);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 22px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(lbl, 32, 24);
      });
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.22), new THREE.MeshBasicMaterial({ map: tagTex }));
      tag.position.set(lx, ly - 0.42, 0.14);
      tiltGroup.add(tag);
    });
  }

  function buildINA219_3D() {
    const c = LAYOUT_3D.ina;
    const g = new THREE.Group();
    scene.add(g);

    const { tex } = makeCanvasTex(512, 400, (ctx, w, h) => {
      ctx.fillStyle = '#4c1d95';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#7c3aed';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#f5f3ff';
      ctx.font = 'bold 34px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('INA219 I2C 0x40', w / 2, 285);
      ctx.font = 'bold 22px Consolas, monospace';
      ctx.fillStyle = '#ddd6fe';
      const labels = ['VCC', 'GND', 'SCL', 'SDA', 'V-', 'V+'];
      labels.forEach((s, i) => ctx.fillText(s, 96 + i * 64, 355));
    });

    addBox(g, c.w, 0.16, c.d, '#4c1d95', c.x, c.y, c.z, { map: tex });
    // Screw terminal block
    addBox(g, 2.2, 0.65, 0.9, '#15803d', c.x, c.y + 0.36, -6.78);
    [-4.0, -2.8].forEach((sx) => {
      const screw = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.12, 14),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 })
      );
      screw.position.set(sx, c.y + 0.72, -6.78);
      g.add(screw);
    });

    // R100 shunt + IC + LED
    addBox(g, 1.3, 0.22, 0.55, '#1e293b', c.x, c.y + 0.16, c.z - 0.1);
    addBox(g, 0.55, 0.18, 0.45, '#0f172a', c.x, c.y + 0.15, c.z + 0.45);
    ledInaMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.5 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 12), ledInaMat);
    led.position.set(c.x - 1.4, c.y + 0.14, c.z - 0.9);
    g.add(led);

    addPinHeaders(g, [
      'ina219.VCC', 'ina219.GND', 'ina219.SCL', 'ina219.SDA', 'ina219.VINN', 'ina219.VINP',
    ]);
  }

  function buildTP4056_3D() {
    const c = LAYOUT_3D.tp;
    const g = new THREE.Group();
    scene.add(g);

    const { tex } = makeCanvasTex(512, 384, (ctx, w, h) => {
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#eff6ff';
      ctx.font = 'bold 34px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TP4056 CHARGER', w / 2, 65);
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('IN+', 34, 105);
      ctx.fillText('IN-', 34, 295);
      ctx.textAlign = 'right';
      ctx.fillText('B+', w - 34, 85);
      ctx.fillText('OUT+', w - 34, 155);
      ctx.fillText('B-', w - 34, 230);
      ctx.fillText('OUT-', w - 34, 305);
    });

    addBox(g, c.w, 0.16, c.d, '#1d4ed8', c.x, c.y, c.z, { map: tex });
    // USB-C port
    addBox(g, 0.9, 0.34, 1.0, '#cbd5e1', c.x - c.w * 0.45, c.y + 0.24, c.z, { metalness: 0.85, roughness: 0.25 });
    // ICs
    addBox(g, 0.8, 0.18, 0.6, '#0f172a', c.x - 0.1, c.y + 0.15, c.z);
    addBox(g, 0.5, 0.16, 0.45, '#0f172a', c.x + 0.85, c.y + 0.15, c.z - 0.45);
    addBox(g, 0.5, 0.16, 0.45, '#0f172a', c.x + 0.85, c.y + 0.15, c.z + 0.45);

    ledTpChrgMat = new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0 });
    ledTpDoneMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#38bdf8', emissiveIntensity: 0 });
    const l1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), ledTpChrgMat);
    l1.position.set(c.x - 0.7, c.y + 0.15, c.z - 0.65);
    const l2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), ledTpDoneMat);
    l2.position.set(c.x - 0.7, c.y + 0.15, c.z + 0.65);
    g.add(l1, l2);

    addPinHeaders(g, ['tp4056.INP', 'tp4056.INN', 'tp4056.BP', 'tp4056.OUTP', 'tp4056.BN', 'tp4056.OUTN']);
  }

  function buildBattery18650_3D() {
    const c = LAYOUT_3D.batt;
    const g = new THREE.Group();
    scene.add(g);

    // Black holder cradle
    addBox(g, c.w, 0.45, c.d, '#18181b', c.x, 0.22, c.z);
    addBox(g, 0.2, 1.4, c.d - 0.3, '#18181b', c.x - c.w * 0.46, 0.75, c.z);
    addBox(g, 0.2, 1.4, c.d - 0.3, '#18181b', c.x + c.w * 0.46, 0.75, c.z);
    // Metal terminals
    addBox(g, 0.14, 1.1, 1.1, '#cbd5e1', c.x - c.w * 0.42, 0.85, c.z, { metalness: 0.85, roughness: 0.25 });
    addBox(g, 0.14, 1.1, 1.1, '#cbd5e1', c.x + c.w * 0.42, 0.85, c.z, { metalness: 0.85, roughness: 0.25 });

    // Cylindrical 18650 Li-Ion Cell
    const cell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.86, 0.86, 5.1, 28),
      new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.32, metalness: 0.25 })
    );
    cell.rotation.z = Math.PI / 2;
    cell.position.set(c.x, 1.05, c.z);
    cell.castShadow = true;
    g.add(cell);

    // Positive metallic cap
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 0.18, 20),
      new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.85, roughness: 0.2 })
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.set(c.x - 2.6, 1.05, c.z);
    g.add(cap);

    // Live SoC label strip on top of cell
    const { tex, ctx } = makeCanvasTex(512, 128, () => {});
    battLabelTex = tex;
    battCtx = ctx;
    const lblPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.0),
      new THREE.MeshBasicMaterial({ map: battLabelTex })
    );
    lblPlane.rotation.x = -Math.PI / 2;
    lblPlane.position.set(c.x, 1.93, c.z);
    g.add(lblPlane);

    addPinHeaders(g, ['batt.POS', 'batt.NEG']);
  }

  function buildSPDTSwitch_3D() {
    const c = LAYOUT_3D.spdt;
    const g = new THREE.Group();
    scene.add(g);

    const { tex } = makeCanvasTex(384, 256, (ctx, w, h) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 26px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('SPDT POWER', w / 2, 42);
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillStyle = '#fca5a5';
      ctx.fillText('NC', 75, 226);
      ctx.fillStyle = '#94a3b8';
      ctx.fillText('COM', w / 2, 226);
      ctx.fillStyle = '#86efac';
      ctx.fillText('NO', w - 75, 226);
    });

    const board = addBox(g, c.w, 0.16, c.d, '#1e293b', c.x, c.y, c.z, { map: tex });
    board.userData.spdtSwitch = true;
    interactiveHitMeshes.push(board);

    // Switch housing slot
    const housing = addBox(g, 2.2, 0.34, 0.8, '#090d16', c.x, c.y + 0.25, c.z - 0.15);
    housing.userData.spdtSwitch = true;
    interactiveHitMeshes.push(housing);

    // Movable 3D Slide Knob
    spdtKnobMesh = addBox(g, 0.82, 0.42, 0.62, '#22c55e', c.x + 0.55, c.y + 0.54, c.z - 0.15, {
      emissive: '#22c55e',
      emissiveIntensity: 0.35,
    });
    spdtKnobMesh.userData.spdtSwitch = true;
    interactiveHitMeshes.push(spdtKnobMesh);

    addPinHeaders(g, ['spdt.NC', 'spdt.COM', 'spdt.NO']);
  }

  function buildBoost5V_3D() {
    const c = LAYOUT_3D.boost;
    const g = new THREE.Group();
    scene.add(g);

    const { tex } = makeCanvasTex(512, 384, (ctx, w, h) => {
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#f0f9ff';
      ctx.font = 'bold 34px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('MT3608 5V BOOST', w / 2, 58);
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.textAlign = 'left';
      ctx.fillText('IN+', 28, 108);
      ctx.fillText('IN-', 28, 295);
      ctx.textAlign = 'right';
      ctx.fillText('OUT+', w - 28, 108);
      ctx.fillText('OUT-', w - 28, 295);
    });

    addBox(g, c.w, 0.16, c.d, '#0369a1', c.x, c.y, c.z, { map: tex });
    // Shielded Inductor "220"
    const { tex: indTex } = makeCanvasTex(128, 128, (ctx) => {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 0, 128, 128);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 48px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('220', 64, 80);
    });
    addBox(g, 1.05, 0.55, 1.05, '#1e293b', c.x - 0.65, c.y + 0.35, c.z - 0.1, { map: indTex });

    // Blue Trimpot + brass screw
    addBox(g, 0.65, 0.42, 0.65, '#2563eb', c.x + 0.65, c.y + 0.28, c.z - 0.15);
    const screw = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12),
      new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.8, roughness: 0.25 })
    );
    screw.position.set(c.x + 0.65, c.y + 0.52, c.z - 0.15);
    g.add(screw);

    // LED + live output readout
    ledBoostMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.5 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), ledBoostMat);
    led.position.set(c.x, c.y + 0.15, c.z + 0.68);
    g.add(led);

    const { tex: bTex, ctx: bCtx } = makeCanvasTex(256, 64, () => {});
    boostLabelTex = bTex;
    boostCtx = bCtx;
    const bLbl = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.55), new THREE.MeshBasicMaterial({ map: boostLabelTex }));
    bLbl.rotation.x = -Math.PI / 2;
    bLbl.position.set(c.x, c.y + 0.09, c.z + 1.05);
    g.add(bLbl);

    addPinHeaders(g, ['boost.INP', 'boost.INN', 'boost.OUTP', 'boost.OUTN']);
  }

  function buildArduinoUno_3D() {
    const c = LAYOUT_3D.uno;
    const g = new THREE.Group();
    scene.add(g);

    const { tex } = makeCanvasTex(1024, 768, (ctx, w, h) => {
      ctx.fillStyle = '#006d77';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#2ec4b6';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 54px Segoe UI, sans-serif';
      ctx.fillText('ARDUINO UNO', 370, 290);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText('SOLAR TRACKER MCU (R3)', 375, 330);

      // LED Labels
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px Consolas, monospace';
      ctx.fillText('L', 258, 225);
      ctx.fillText('TX', 258, 265);
      ctx.fillText('RX', 258, 305);
      ctx.fillText('ON', 815, 250);

      // Top & bottom pin silkscreens
      ctx.font = 'bold 16px Consolas, monospace';
      ctx.textAlign = 'center';
      const topLabels = ['SCL', 'SDA', 'ARF', 'GND', '13', '12', '~11', '~10', '~9', '8', null, '7', '~6', '~5', '4', '~3', '2', 'TX', 'RX'];
      let lx = 204;
      topLabels.forEach((s) => {
        if (!s) { lx += 24; return; }
        ctx.fillText(s, lx, 95);
        lx += 40.7;
      });
      const botLabels = ['IO', 'RST', '3V3', '5V', 'GND', 'GND', 'VIN', null, 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'];
      let blx = 374;
      botLabels.forEach((s) => {
        if (!s) { blx += 31.5; return; }
        ctx.fillText(s, blx, 675);
        blx += 42.0;
      });
    });

    addBox(g, c.w, 0.18, c.d, '#006d77', c.x, c.y, c.z, { map: tex });
    // USB-B connector & DC barrel jack
    addBox(g, 1.5, 0.9, 1.3, '#cbd5e1', c.x - c.w * 0.45, c.y + 0.52, c.z - 1.35, { metalness: 0.85, roughness: 0.25 });
    addBox(g, 1.5, 0.85, 1.0, '#18181b', c.x - c.w * 0.45, c.y + 0.50, c.z + 1.65);

    // Clickable Reset button
    addBox(g, 0.55, 0.22, 0.55, '#cbd5e1', c.x - 3.15, c.y + 0.20, c.z - 2.3);
    unoResetBtnMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 })
    );
    unoResetBtnMesh.position.set(c.x - 3.15, c.y + 0.35, c.z - 2.3);
    unoResetBtnMesh.userData.unoReset = true;
    g.add(unoResetBtnMesh);
    interactiveHitMeshes.push(unoResetBtnMesh);

    // ATmega328P DIP-28 chip
    addBox(g, 3.6, 0.35, 0.95, '#111827', c.x + 0.8, c.y + 0.26, c.z + 0.95);
    // 16MHz crystal
    addBox(g, 0.8, 0.25, 0.36, '#e2e8f0', c.x - 1.7, c.y + 0.22, c.z + 0.4, { metalness: 0.85, roughness: 0.2 });

    // Female Header Strips
    addBox(g, 5.95, 0.42, 0.36, '#0f172a', -9.98, c.y + 0.28, 1.82);
    addBox(g, 4.55, 0.42, 0.36, '#0f172a', -9.35, c.y + 0.28, 6.98);

    // Status LEDs
    ledUnoOnMat = new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#22c55e', emissiveIntensity: 1.5 });
    ledUnoLMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', emissive: '#f59e0b', emissiveIntensity: 0 });
    ledUnoTxMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#fbbf24', emissiveIntensity: 0 });
    ledUnoRxMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', emissive: '#fbbf24', emissiveIntensity: 0 });

    const addLed = (mat, lx, lz) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.10, 12, 12), mat);
      m.position.set(lx, c.y + 0.14, lz);
      g.add(m);
    };
    addLed(ledUnoOnMat, c.x + 2.1, c.z - 0.95);
    addLed(ledUnoLMat, c.x - 2.35, c.z - 1.25);
    addLed(ledUnoTxMat, c.x - 2.35, c.z - 0.95);
    addLed(ledUnoRxMat, c.x - 2.35, c.z - 0.65);
  }

  function buildBreadboardAndParts_3D() {
    const c = LAYOUT_3D.bb;
    const g = new THREE.Group();
    scene.add(g);

    const { tex } = makeCanvasTex(1260, 640, (ctx, w, h) => {
      ctx.fillStyle = '#edeae0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);

      // Power rail red & blue lines
      const toPxX = (wx) => ((wx - (c.x - c.w / 2)) / c.w) * w;
      const toPxZ = (wz) => ((wz - (c.z - c.d / 2)) / c.d) * h;

      const line = (z1, col) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(45, toPxZ(z1));
        ctx.lineTo(w - 45, toPxZ(z1));
        ctx.stroke();
      };
      line(1.42, '#ef4444');
      line(2.24, '#2563eb');
      line(6.56, '#ef4444');
      line(7.38, '#2563eb');

      // Ravine band
      ctx.fillStyle = '#d6d2c4';
      ctx.fillRect(28, toPxZ(4.26), w - 56, toPxZ(4.54) - toPxZ(4.26));

      // Column numbers
      ctx.fillStyle = '#475569';
      ctx.font = 'bold 18px Consolas, monospace';
      ctx.textAlign = 'center';
      for (let col = 1; col <= 30; col++) {
        if (col === 1 || col % 5 === 0) {
          ctx.fillText(String(col), toPxX(colX3d(col)), toPxZ(2.44));
        }
      }
      // Row letters
      ctx.font = 'bold 18px Consolas, monospace';
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].forEach((r) => {
        ctx.fillText(r, 24, toPxZ(BB_ROW_Z[r]) + 6);
      });
    });

    // Breadboard ABS body (height 0.84, top at y = 0.84)
    addBox(g, c.w, 0.84, c.d, '#edeae0', c.x, 0.42, c.z, { map: tex, roughness: 0.5 });

    // Instanced 3D socket holes (400 holes)
    const bbList = [];
    for (const p of PINS.values()) {
      if (p.role === 'bb') bbList.push(p);
    }
    const holeGeo = new THREE.BoxGeometry(0.16, 0.04, 0.16);
    const holeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.8 });
    const inst = new THREE.InstancedMesh(holeGeo, holeMat, bbList.length);
    const dummy = new THREE.Object3D();
    bbList.forEach((p, idx) => {
      dummy.position.set(p.x, p.y - 0.01, p.z);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    g.add(inst);

    // 4x Mounted LDRs & 4x 10kOhm Resistors
    const leadMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.25 });
    const bandColors = ['#78350f', '#111827', '#ea580c', '#eab308'];

    LDR_BREADBOARD_LAYOUT.forEach(({ key, label, pwrCol, senseCol }) => {
      const x1 = colX3d(pwrCol);
      const x2 = colX3d(senseCol);
      const mx = (x1 + x2) * 0.5;
      const cz = BB_ROW_Z.c;

      // LDR vertical & horizontal leads
      const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), leadMat);
      l1.position.set(x1, 1.05, cz);
      const l2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 8), leadMat);
      l2.position.set(x2, 1.05, cz);
      const lSpan = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, Math.abs(x2 - x1), 8), leadMat);
      lSpan.rotation.z = Math.PI / 2;
      lSpan.position.set(mx, 1.24, cz);
      g.add(l1, l2, lSpan);

      // LDR Ceramic Head
      const ldrMat = new THREE.MeshStandardMaterial({
        color: '#d97706',
        emissive: '#f59e0b',
        emissiveIntensity: 0.3,
        roughness: 0.4,
      });
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.18, 18), ldrMat);
      head.position.set(mx, 1.32, cz);
      head.castShadow = true;
      head.userData.ldrKey = key;
      g.add(head);
      interactiveHitMeshes.push(head);
      bbLdrMeshes[key] = head;

      // 10kOhm Resistor bridging e(senseCol) to f(senseCol) across the ravine
      const ze = BB_ROW_Z.e;
      const zf = BB_ROW_Z.f;
      const zMid = (ze + zf) * 0.5;
      const rLead = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, Math.abs(zf - ze), 8), leadMat);
      rLead.rotation.x = Math.PI / 2;
      rLead.position.set(x2, 1.02, zMid);
      const rLeg1 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8), leadMat);
      rLeg1.position.set(x2, 0.93, ze);
      const rLeg2 = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 8), leadMat);
      rLeg2.position.set(x2, 0.93, zf);
      g.add(rLead, rLeg1, rLeg2);

      // Resistor body + 4 color bands
      const rBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.46, 14),
        new THREE.MeshStandardMaterial({ color: '#d6b48c', roughness: 0.5 })
      );
      rBody.rotation.x = Math.PI / 2;
      rBody.position.set(x2, 1.04, zMid);
      rBody.castShadow = true;
      g.add(rBody);

      bandColors.forEach((bCol, bi) => {
        const band = new THREE.Mesh(
          new THREE.CylinderGeometry(0.114, 0.114, 0.045, 14),
          new THREE.MeshStandardMaterial({ color: bCol, roughness: 0.4 })
        );
        band.rotation.x = Math.PI / 2;
        band.position.set(x2, 1.04, zMid - 0.15 + bi * 0.10);
        g.add(band);
      });
    });
  }

  function buildOLED_3D() {
    const c = LAYOUT_3D.oled;
    const g = new THREE.Group();
    scene.add(g);

    const { tex } = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#0f294a';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, w - 8, h - 8);
      ctx.fillStyle = '#bae6fd';
      ctx.font = 'bold 26px Consolas, monospace';
      ctx.textAlign = 'center';
      ['GND', 'VCC', 'SCL', 'SDA'].forEach((s, i) => ctx.fillText(s, 154 + i * 66, 75));
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 24px Consolas, monospace';
      ctx.fillText('0.96" SSD1306 0x3C', w / 2, 472);
    });

    addBox(g, c.w, 0.18, c.d, '#0f294a', c.x, c.y, c.z, { map: tex });
    // Dark bezel
    addBox(g, 4.5, 0.16, 3.1, '#020617', c.x, c.y + 0.14, c.z + 0.2);

    // Live 128x64 CanvasTexture linked to #oled-workbench-canvas
    const oledCanvas = document.getElementById('oled-workbench-canvas');
    if (oledCanvas) {
      oledScreenTex = new THREE.CanvasTexture(oledCanvas);
      oledScreenTex.magFilter = THREE.NearestFilter;
      oledScreenTex.minFilter = THREE.NearestFilter;
      oledScreenTex.encoding = THREE.sRGBEncoding;
      const screenMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(4.15, 2.08),
        new THREE.MeshBasicMaterial({ map: oledScreenTex })
      );
      screenMesh.rotation.x = -Math.PI / 2;
      screenMesh.position.set(c.x, c.y + 0.23, c.z + 0.15);
      g.add(screenMesh);
    }

    addPinHeaders(g, ['oled.GND', 'oled.VCC', 'oled.SCL', 'oled.SDA']);
  }

  function buildPinTargets_3D() {
    pinHitMeshes = [];
    const hitGeo = new THREE.SphereGeometry(0.18, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const bbHitGeo = new THREE.BoxGeometry(0.32, 0.16, 0.32);

    for (const pin of PINS.values()) {
      const m = new THREE.Mesh(pin.role === 'bb' ? bbHitGeo : hitGeo, hitMat);
      m.position.set(pin.x, pin.y + 0.04, pin.z);
      m.userData.pinId = pin.id;
      scene.add(m);
      pinHitMeshes.push(m);
    }
  }

  function buildSunFlashlight_3D() {
    sunGroup = new THREE.Group();
    scene.add(sunGroup);

    sunCoreMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#fef08a' })
    );
    sunCoreMesh.userData.sunHandle = true;
    sunGroup.add(sunCoreMesh);
    interactiveHitMeshes.push(sunCoreMesh);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(1.12, 24, 24),
      new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.28, depthWrite: false })
    );
    halo.userData.sunHandle = true;
    sunGroup.add(halo);
    interactiveHitMeshes.push(halo);

    // Translucent volumetric beam cone pointing from sun (+Z) toward target
    const coneGeo = new THREE.ConeGeometry(3.2, 1, 28, 1, true);
    coneGeo.translate(0, -0.5, 0);
    coneGeo.rotateX(-Math.PI / 2);
    sunBeamMesh = new THREE.Mesh(
      coneGeo,
      new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.10,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    scene.add(sunBeamMesh);

    // Real-time 3D SpotLight from the Sun onto the circuit
    sunTargetObj = new THREE.Object3D();
    sunTargetObj.position.set(LAYOUT_3D.rig.x, LAYOUT_3D.rig.pivotY, LAYOUT_3D.rig.z);
    scene.add(sunTargetObj);

    sunSpotLight = new THREE.SpotLight('#fef08a', 2.2, 40, Math.PI / 4, 0.55, 1.0);
    sunSpotLight.target = sunTargetObj;
    sunSpotLight.castShadow = true;
    sunSpotLight.shadow.mapSize.set(1024, 1024);
    scene.add(sunSpotLight);
  }

  function computeWireCurve(p1, p2) {
    const dist = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const arch = Math.min(3.8, Math.max(0.85, dist * 0.20));
    const start = new THREE.Vector3(p1.x, p1.y + 0.12, p1.z);
    const end = new THREE.Vector3(p2.x, p2.y + 0.12, p2.z);
    const mid1 = new THREE.Vector3(
      p1.x + (p2.x - p1.x) * 0.22,
      Math.max(p1.y, p2.y) + arch,
      p1.z + (p2.z - p1.z) * 0.22
    );
    const mid2 = new THREE.Vector3(
      p1.x + (p2.x - p1.x) * 0.78,
      Math.max(p1.y, p2.y) + arch,
      p1.z + (p2.z - p1.z) * 0.78
    );
    return new THREE.CatmullRomCurve3([start, mid1, mid2, end]);
  }

  function rebuild3DWires() {
    if (!wiresGroup) return;
    while (wiresGroup.children.length > 0) {
      const ch = wiresGroup.children.pop();
      if (ch.geometry) ch.geometry.dispose();
    }
    wireHitMeshes = [];

    const bootGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.24, 8);
    const bootMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6 });

    for (const w of state.wires) {
      const p1 = PINS.get(w.from);
      const p2 = PINS.get(w.to);
      if (!p1 || !p2) continue;

      const isSel = state.selectedWireId === w.id;
      const curve = computeWireCurve(p1, p2);
      const radius = isSel ? 0.068 : 0.048;
      const tubeGeo = new THREE.TubeGeometry(curve, 22, radius, 8, false);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: w.color,
        roughness: 0.4,
        metalness: 0.1,
        emissive: isSel ? '#38bdf8' : '#000000',
        emissiveIntensity: isSel ? 0.65 : 0,
      });
      const mesh = new THREE.Mesh(tubeGeo, tubeMat);
      mesh.castShadow = true;
      mesh.userData.wireId = w.id;
      wiresGroup.add(mesh);
      wireHitMeshes.push(mesh);

      if (isSel) {
        const haloGeo = new THREE.TubeGeometry(curve, 22, 0.095, 8, false);
        const haloMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.42 });
        wiresGroup.add(new THREE.Mesh(haloGeo, haloMat));
      }

      const b1 = new THREE.Mesh(bootGeo, bootMat);
      b1.position.set(p1.x, p1.y + 0.08, p1.z);
      const b2 = new THREE.Mesh(bootGeo, bootMat);
      b2.position.set(p2.x, p2.y + 0.08, p2.z);
      wiresGroup.add(b1, b2);
    }
  }

  function updateDraftWire3D(startPinId, endVec3) {
    if (!draftWireGroup) return;
    while (draftWireGroup.children.length > 0) {
      const ch = draftWireGroup.children.pop();
      if (ch.geometry) ch.geometry.dispose();
    }
    if (!startPinId || !endVec3) {
      startRingMesh.visible = false;
      return;
    }
    const p1 = PINS.get(startPinId);
    if (!p1) return;

    startRingMesh.position.set(p1.x, p1.y + 0.05, p1.z);
    startRingMesh.visible = true;

    const curve = computeWireCurve(p1, endVec3);
    const geo = new THREE.TubeGeometry(curve, 20, 0.05, 8, false);
    const mat = new THREE.MeshBasicMaterial({
      color: state.activeWireColor,
      transparent: true,
      opacity: 0.85,
    });
    draftWireGroup.add(new THREE.Mesh(geo, mat));
  }

  function rebuild3DProbes() {
    if (!probesGroup) return;
    while (probesGroup.children.length > 0) {
      probesGroup.children.pop();
    }
    if (state.mode !== 'probe') return;

    const addProbe = (pinId, color) => {
      const p = PINS.get(pinId);
      if (!p) return;
      const pg = new THREE.Group();
      pg.position.set(p.x, p.y + 0.02, p.z);
      pg.rotation.z = -0.32;
      pg.rotation.x = 0.22;

      const tip = new THREE.Mesh(
        new THREE.CylinderGeometry(0.015, 0.045, 0.9, 10),
        new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.9, roughness: 0.15 })
      );
      tip.position.y = 0.45;
      pg.add(tip);

      const handle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.13, 0.10, 1.9, 14),
        new THREE.MeshStandardMaterial({ color, roughness: 0.35 })
      );
      handle.position.y = 1.85;
      handle.castShadow = true;
      pg.add(handle);

      probesGroup.add(pg);
    };

    addProbe(state.dmm.blackPin, '#1e293b');
    addProbe(state.dmm.redPin, '#ef4444');
  }

  function highlightBreadboardGroup3D(groupKey) {
    if (!bbHighlightGroup) return;
    while (bbHighlightGroup.children.length > 0) {
      bbHighlightGroup.children.pop();
    }
    if (!groupKey || !BB_GROUPS.has(groupKey)) return;

    const geo = new THREE.RingGeometry(0.11, 0.16, 16);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: '#38bdf8', side: THREE.DoubleSide });
    for (const id of BB_GROUPS.get(groupKey)) {
      const p = PINS.get(id);
      if (!p) continue;
      const m = new THREE.Mesh(geo, mat);
      m.position.set(p.x, p.y + 0.02, p.z);
      bbHighlightGroup.add(m);
    }
  }

  function updateDynamicTextures() {
    // 1. 18650 Battery SoC canvas texture
    const pct = Math.round(state.battery.soc * 100);
    const bSig = `${state.battery.voltage.toFixed(2)}|${pct}|${state.battery.charging}`;
    if (battCtx && bSig !== lastBattSignature) {
      lastBattSignature = bSig;
      battCtx.fillStyle = '#075985';
      battCtx.fillRect(0, 0, 512, 128);
      battCtx.fillStyle = '#f8fafc';
      battCtx.font = 'bold 26px Consolas, monospace';
      battCtx.textAlign = 'center';
      battCtx.fillText('18650 Li-Ion 2600mAh', 256, 36);

      battCtx.fillStyle = '#0f172a';
      battCtx.fillRect(56, 48, 400, 28);
      battCtx.fillStyle = pct > 40 ? '#22c55e' : pct > 20 ? '#f59e0b' : '#ef4444';
      battCtx.fillRect(60, 52, Math.max(8, Math.round(3.92 * pct)), 20);

      battCtx.fillStyle = '#e0f2fe';
      battCtx.font = 'bold 26px Consolas, monospace';
      battCtx.fillText(`${state.battery.voltage.toFixed(2)}V  •  ${pct}%${state.battery.charging ? ' ⚡' : ''}`, 256, 108);
      battLabelTex.needsUpdate = true;
    }

    // 2. Boost 5V output readout texture
    const boostSig = `${state.boost.outputV.toFixed(2)}|${state.boost.active}`;
    if (boostCtx && boostSig !== lastBoostSignature) {
      lastBoostSignature = boostSig;
      boostCtx.fillStyle = '#0369a1';
      boostCtx.fillRect(0, 0, 256, 64);
      boostCtx.fillStyle = state.boost.active ? '#fde047' : '#fca5a5';
      boostCtx.font = 'bold 30px Consolas, monospace';
      boostCtx.textAlign = 'center';
      boostCtx.fillText(`OUT: ${state.boost.outputV.toFixed(2)}V`, 128, 44);
      boostLabelTex.needsUpdate = true;
    }

    // 3. OLED live pixels texture
    if (oledScreenTex) {
      oledScreenTex.needsUpdate = true;
    }
  }

  function update3DScene() {
    if (!renderer || !scene || !camera) return;

    // 1. Pan-Tilt Servo Gimbal Angles (True 3D right-handed coordinates!)
    if (panGroup && tiltGroup) {
      const yawRad = ((state.servos.pan - 90) * Math.PI) / 180;
      const pitchRad = ((state.servos.tilt - 90) * Math.PI) / 180;
      panGroup.rotation.y = yawRad;
      tiltGroup.rotation.x = pitchRad;
      if (tiltHornMesh) tiltHornMesh.rotation.x = pitchRad;
    }

    // 2. Solar Panel glare & 4x LDR brightness (panel + breadboard)
    if (solarGlareMat) {
      solarGlareMat.opacity = Math.min(0.45, state.solar.incidentFactor * 0.40);
    }
    ['tl', 'tr', 'bl', 'br'].forEach((k) => {
      const lux = state.ldrs[k].lux;
      const b = Math.min(1, Math.log10(Math.max(10, lux)) / 4.7);
      const col = b > 0.65 ? '#fde047' : b > 0.35 ? '#f59e0b' : '#92400e';
      if (panelLdrMeshes[k]) {
        panelLdrMeshes[k].material.color.set(col);
        panelLdrMeshes[k].material.emissive.set(col);
        panelLdrMeshes[k].material.emissiveIntensity = 0.15 + b * 0.85;
      }
      if (bbLdrMeshes[k]) {
        bbLdrMeshes[k].material.color.set(col);
        bbLdrMeshes[k].material.emissive.set(col);
        bbLdrMeshes[k].material.emissiveIntensity = 0.1 + b * 0.7;
      }
    });

    // 3. SPDT Switch physical actuator slide
    if (spdtKnobMesh) {
      const targetX = LAYOUT_3D.spdt.x + (state.spdtOn ? 0.55 : -0.55);
      spdtKnobMesh.position.x += (targetX - spdtKnobMesh.position.x) * 0.35;
      const c = state.spdtOn ? '#22c55e' : '#ef4444';
      spdtKnobMesh.material.color.set(c);
      spdtKnobMesh.material.emissive.set(c);
    }

    // 4. Status LEDs across all modules
    if (ledInaMat) ledInaMat.emissiveIntensity = state.ina219.powered ? 1.8 : 0;
    if (ledTpChrgMat) ledTpChrgMat.emissiveIntensity = state.battery.charging ? 2.0 : 0;
    if (ledTpDoneMat) ledTpDoneMat.emissiveIntensity = state.battery.full ? 2.0 : 0;
    if (ledBoostMat) ledBoostMat.emissiveIntensity = state.boost.active ? 1.8 : 0;

    if (ledUnoOnMat) ledUnoOnMat.emissiveIntensity = state.mcu.powered ? 1.8 : 0;
    if (ledUnoLMat) ledUnoLMat.emissiveIntensity = state.mcu.powered && state.mcu.ledL ? 2.0 : 0;
    if (ledUnoTxMat) ledUnoTxMat.emissiveIntensity = state.mcu.powered && state.mcu.txFlash > 0 ? 2.0 : 0;
    if (ledUnoRxMat) ledUnoRxMat.emissiveIntensity = state.mcu.powered && state.mcu.rxFlash > 0 ? 2.0 : 0;

    // 5. 3D Sun / Flashlight orb & beam
    const fl = state.flashlight;
    if (sunGroup && sunSpotLight && sunBeamMesh && sunTargetObj) {
      sunGroup.visible = fl.enabled;
      sunBeamMesh.visible = fl.enabled;
      sunSpotLight.visible = fl.enabled;

      sunGroup.position.set(fl.wx, fl.wy, fl.wz);
      sunSpotLight.position.set(fl.wx, fl.wy, fl.wz);

      const nearBb = fl.wx > -4.8 && fl.wz > 0.4 && fl.wy < 7.8;
      if (nearBb) {
        sunTargetObj.position.set(fl.wx, 0.9, fl.wz);
      } else {
        sunTargetObj.position.set(LAYOUT_3D.rig.x, LAYOUT_3D.rig.pivotY, LAYOUT_3D.rig.z);
      }

      const intensity = (fl.lux / 28000) * 2.4;
      sunSpotLight.intensity = Math.max(0.4, intensity);

      const sunPos = sunGroup.position;
      const tgtPos = sunTargetObj.position;
      const beamLen = sunPos.distanceTo(tgtPos);
      sunBeamMesh.position.copy(sunPos);
      sunBeamMesh.lookAt(tgtPos);
      sunBeamMesh.scale.set(1, 1, Math.max(1, beamLen));
      sunBeamMesh.material.opacity = 0.05 + Math.min(0.14, (fl.lux / 50000) * 0.14);
    }

    // 6. Update badge readouts
    const angEl = document.getElementById('rig-angle-readout');
    if (angEl) angEl.textContent = `PAN: ${Math.round(state.servos.pan)}° • TILT: ${Math.round(state.servos.tilt)}°`;
    const solEl = document.getElementById('rig-solar-readout');
    if (solEl) solEl.textContent = `${state.solar.voltage.toFixed(2)}V • ${Math.round(state.solar.currentMa)}mA`;

    updateDynamicTextures();
    controls.update();
    renderer.render(scene, camera);
  }

  function setCameraPreset(preset) {
    if (!camera || !controls) return;
    if (preset === 'iso') {
      camera.position.set(-0.2, 23.0, 27.0);
      controls.target.set(-0.2, 0.7, -0.4);
    } else if (preset === 'top') {
      camera.position.set(0.5, 29.0, 2.2);
      controls.target.set(0.5, 0.5, -0.2);
    } else if (preset === 'tracker') {
      camera.position.set(-7.5, 11.5, 8.5);
      controls.target.set(-10.5, 3.6, -4.4);
    } else if (preset === 'breadboard') {
      camera.position.set(1.5, 11.5, 13.0);
      controls.target.set(1.5, 0.8, 4.4);
    }
    controls.update();
  }

  function raycastFromEvent(clientX, clientY, targets) {
    if (!renderer || !camera) return [];
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.intersectObjects(targets, false);
  }

  function projectPointerToSunPlane(clientX, clientY) {
    if (!renderer || !camera) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);

    const camDir = new THREE.Vector3();
    camera.getWorldDirection(camDir);
    const fl = state.flashlight;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      camDir.negate(),
      new THREE.Vector3(fl.wx, fl.wy, fl.wz)
    );
    const out = new THREE.Vector3();
    if (raycaster.ray.intersectPlane(plane, out)) {
      out.x = Math.max(-17.5, Math.min(17.5, out.x));
      out.y = Math.max(2.6, Math.min(16.5, out.y));
      out.z = Math.max(-8.0, Math.min(9.5, out.z));
      // When over the solar tracker zone, keep the sun on the front/illuminated hemisphere
      if (out.x < -4.8 && out.z < LAYOUT_3D.rig.z + 1.5) {
        out.z = LAYOUT_3D.rig.z + 1.5;
      }
      return out;
    }
    return null;
  }

  function projectPointerToBench(clientX, clientY) {
    if (!renderer || !camera) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.65);
    const out = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, out) ? out : null;
  }

  SL.Scene3D = {
    init3DScene,
    update3DScene,
    rebuild3DWires,
    updateDraftWire3D,
    rebuild3DProbes,
    highlightBreadboardGroup3D,
    setCameraPreset,
    raycastFromEvent,
    projectPointerToSunPlane,
    projectPointerToBench,
    getRendererDom: () => renderer?.domElement,
    getControls: () => controls,
    getPinHitMeshes: () => pinHitMeshes,
    getWireHitMeshes: () => wireHitMeshes,
    getInteractiveHitMeshes: () => interactiveHitMeshes,
    setHoverPin: (pinId) => {
      if (!hoverRingMesh) return;
      const p = pinId ? PINS.get(pinId) : null;
      if (p) {
        hoverRingMesh.position.set(p.x, p.y + 0.04, p.z);
        hoverRingMesh.visible = true;
      } else {
        hoverRingMesh.visible = false;
      }
    },
    pulseResetButton: () => {
      if (!unoResetBtnMesh) return;
      unoResetBtnMesh.position.y = LAYOUT_3D.uno.y + 0.25;
      setTimeout(() => {
        if (unoResetBtnMesh) unoResetBtnMesh.position.y = LAYOUT_3D.uno.y + 0.35;
      }, 140);
    },
  };
})();
