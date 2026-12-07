// 3D Solar Panel Basis & Physical Light Coupling (True 3D World Space)
(() => {
  const SL = (window.SolarLab = window.SolarLab || {});
  const { LAYOUT_3D, colX3d, BB_ROW_Z, LDR_BREADBOARD_LAYOUT, state } = SL;

  function norm3(v) {
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / m, v[1] / m, v[2] / m];
  }

  function dot3(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  /**
   * Compute orthonormal panel basis vectors in Three.js world space (+X right, +Y up, +Z front).
   * Matches: panGroup.rotation.y = (panDeg - 90) * PI/180, tiltGroup.rotation.x = (tiltDeg - 90) * PI/180
   */
  function getPanelBasis(panDeg, tiltDeg) {
    const a = ((panDeg - 90) * Math.PI) / 180; // +yaw turns +Z toward +X (right)
    const b = ((90 - tiltDeg) * Math.PI) / 180; // +pitch tilts +Z upward toward +Y

    const U = [Math.cos(a), 0, -Math.sin(a)];
    const V = [-Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)];
    const N = [Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)];
    return { U, V, N };
  }

  function updateOpticalPhysics() {
    const fl = state.flashlight;
    const rig = LAYOUT_3D.rig;

    const { U, V, N } = getPanelBasis(state.servos.pan, state.servos.tilt);

    // True 3D unit vector L from Pan-Tilt solar panel pivot toward the 3D Sun / Flashlight
    const dx = fl.wx - rig.x;
    const dy = fl.wy - rig.pivotY;
    const dz = fl.wz - rig.z;
    const distRig = Math.hypot(dx, dy, dz) || 1;
    const L = [dx / distRig, dy / distRig, dz / distRig];

    // Solar panel incidence cosine & beam distance falloff
    const cosPanel = Math.max(0.05, dot3(N, L));
    const rigBeam = fl.enabled ? Math.exp(-(distRig * distRig) / (2 * 16.5 * 16.5)) : 0.04;
    state.solar.incidentFactor = fl.enabled ? Math.max(0.08, cosPanel * (0.35 + 0.65 * rigBeam)) : 0.04;

    // Canted quadrant LDR normals (45-degree cross-baffle orientation)
    const k = 0.55;
    const quadNormals = {
      tl: norm3([N[0] - k * U[0] + k * V[0], N[1] - k * U[1] + k * V[1], N[2] - k * U[2] + k * V[2]]),
      tr: norm3([N[0] + k * U[0] + k * V[0], N[1] + k * U[1] + k * V[1], N[2] + k * U[2] + k * V[2]]),
      bl: norm3([N[0] - k * U[0] - k * V[0], N[1] - k * U[1] - k * V[1], N[2] - k * U[2] - k * V[2]]),
      br: norm3([N[0] + k * U[0] - k * V[0], N[1] + k * U[1] - k * V[1], N[2] + k * U[2] - k * V[2]]),
    };

    // Check if user lowered/dragged the flashlight directly over the breadboard LDRs
    const nearBreadboard = fl.wx > -4.8 && fl.wz > 0.4 && fl.wy < 7.8;

    LDR_BREADBOARD_LAYOUT.forEach(({ key, pwrCol, senseCol }) => {
      const ldr = state.ldrs[key];
      if (ldr.manualOverride) {
        ldr.lux = ldr.manualLux;
        return;
      }
      if (!fl.enabled) {
        ldr.lux = 120;
        return;
      }

      let effLux = 160;
      if (nearBreadboard) {
        const bbX = (colX3d(pwrCol) + colX3d(senseCol)) * 0.5;
        const bbY = 1.15;
        const bbZ = BB_ROW_Z.c;
        const d = Math.hypot(fl.wx - bbX, fl.wy - bbY, fl.wz - bbZ);
        const falloff = Math.exp(-(d * d) / (2 * 2.8 * 2.8));
        effLux += fl.lux * falloff;
      } else {
        const nDotL = Math.max(0, dot3(quadNormals[key], L));
        effLux += fl.lux * (0.25 + 0.75 * rigBeam) * Math.pow(nDotL, 1.45);
      }
      ldr.lux = Math.round(Math.max(10, Math.min(50000, effLux)));
    });
  }

  SL.getPanelBasis = getPanelBasis;
  SL.updateOpticalPhysics = updateOpticalPhysics;
})();
