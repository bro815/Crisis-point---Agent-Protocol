// poly3d.js
// Minimal low-poly 3D engine: vector math, geometry, humanoid/mech rigs, rendering.
(function (global) {
  const P3 = {};

  // ---------- Vector math ----------
  P3.vec3 = (x = 0, y = 0, z = 0) => ({ x, y, z });
  P3.add = (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
  P3.sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  P3.scaleV = (a, s) => ({ x: a.x * s, y: a.y * s, z: a.z * s });
  P3.cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
  P3.dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  P3.length = (a) => Math.sqrt(P3.dot(a, a));
  P3.normalize = (a) => { const l = P3.length(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };

  P3.rotateX = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c }; };
  P3.rotateY = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c }; };
  P3.rotateZ = (v, a) => { const c = Math.cos(a), s = Math.sin(a); return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z }; };

  // ---------- Primitive geometry ----------
  P3.box = (hx, hy, hz) => {
    const v = [
      { x: -hx, y: -hy, z: -hz }, { x: hx, y: -hy, z: -hz }, { x: hx, y: hy, z: -hz }, { x: -hx, y: hy, z: -hz },
      { x: -hx, y: -hy, z: hz }, { x: hx, y: -hy, z: hz }, { x: hx, y: hy, z: hz }, { x: -hx, y: hy, z: hz },
    ];
    const f = [
      [0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0],
    ];
    return { verts: v, faces: f.map(idx => ({ idx })) };
  };

  P3.taperedBox = (hx, hy, hz, taper) => {
    const m = P3.box(hx, hy, hz);
    m.verts.forEach(v => { if (v.y > 0) { v.x *= taper; v.z *= taper; } });
    return m;
  };

  // ---------- Mesh transform ----------
  P3.transformMesh = (mesh, t = {}) => {
    const { pos = { x: 0, y: 0, z: 0 }, rotX = 0, rotY = 0, rotZ = 0, scale = 1 } = t;
    const verts = mesh.verts.map(v => {
      let p = { x: v.x * scale, y: v.y * scale, z: v.z * scale };
      if (rotZ) p = P3.rotateZ(p, rotZ);
      if (rotX) p = P3.rotateX(p, rotX);
      if (rotY) p = P3.rotateY(p, rotY);
      return P3.add(p, pos);
    });
    return { verts, faces: mesh.faces };
  };

  // ---------- Shading ----------
  P3.shadeColor = (hex, factor) => {
    const c = hex.replace('#', '');
    const r = parseInt(c.substring(0, 2), 16), g = parseInt(c.substring(2, 4), 16), b = parseInt(c.substring(4, 6), 16);
    const clamp = n => Math.max(0, Math.min(255, Math.round(n)));
    return `rgb(${clamp(r * factor)},${clamp(g * factor)},${clamp(b * factor)})`;
  };

  const LIGHT_DIR = P3.normalize({ x: 0.4, y: 0.6, z: -0.2 });
  P3.lightDir = LIGHT_DIR;

  P3.project = (camera, p) => {
    const denom = camera.camZ + p.z;
    const s = camera.focal / Math.max(1, denom);
    return {
      x: camera.screenX + p.x * s * (camera.scale || 1),
      y: camera.screenY - p.y * s * (camera.scale || 1),
      s: s * (camera.scale || 1),
      z: p.z,
    };
  };

  P3.renderMeshes = (ctx, meshes, camera, lightDir = LIGHT_DIR) => {
    const polys = [];
    for (const mesh of meshes) {
      const verts = mesh.verts;
      for (const face of mesh.faces) {
        const idx = face.idx;
        const v0 = verts[idx[0]], v1 = verts[idx[1]], v2 = verts[idx[2]];
        if (!v0 || !v1 || !v2) continue;
        const e1 = P3.sub(v1, v0), e2 = P3.sub(v2, v0);
        const normal = P3.normalize(P3.cross(e1, e2));
        if (normal.z > 0.05) continue; // backface cull
        const shadeF = Math.max(0.25, Math.min(1, P3.dot(normal, lightDir) * 0.5 + 0.6));
        const avgZ = idx.reduce((s, i) => s + verts[i].z, 0) / idx.length;
        const pts = idx.map(i => P3.project(camera, verts[i]));
        polys.push({ pts, color: P3.shadeColor(face.color || '#888888', shadeF), z: avgZ });
      }
    }
    polys.sort((a, b) => b.z - a.z);
    for (const poly of polys) {
      ctx.beginPath();
      ctx.moveTo(poly.pts[0].x, poly.pts[0].y);
      for (let i = 1; i < poly.pts.length; i++) ctx.lineTo(poly.pts[i].x, poly.pts[i].y);
      ctx.closePath();
      ctx.fillStyle = poly.color;
      ctx.fill();
    }
  };

  // ---------- Humanoid rig ----------
  P3.buildHumanoidRig = (palette, opts = {}) => {
    const skin = palette.skin || '#caa06f';
    const body = palette.body || '#3a4a3a';
    const gear = palette.gear || '#2a2a2a';
    const metal = palette.metal || '#888888';
    const pants = palette.pants || '#2a2a2a';
    const parts = {};

    parts.head = { mesh: P3.box(4.2, 4.6, 4.2), offset: { x: 0, y: 30, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: skin };
    parts.torso = { mesh: P3.taperedBox(7, 10, 5, 0.85), offset: { x: 0, y: 16, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: body };
    parts.hipGear = { mesh: P3.box(7.2, 3, 5.2), offset: { x: 0, y: 4, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: gear };

    parts.upperArmL = { mesh: P3.box(2.2, 6, 2.2), offset: { x: -9, y: 20, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: body, pivot: { x: -9, y: 24, z: 0 } };
    parts.lowerArmL = { mesh: P3.box(2, 5.6, 2), offset: { x: -9, y: 10, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: skin, pivot: { x: -9, y: 14, z: 0 } };
    parts.upperArmR = { mesh: P3.box(2.2, 6, 2.2), offset: { x: 9, y: 20, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: body, pivot: { x: 9, y: 24, z: 0 } };
    parts.lowerArmR = { mesh: P3.box(2, 5.6, 2), offset: { x: 9, y: 10, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: skin, pivot: { x: 9, y: 14, z: 0 } };

    parts.upperLegL = { mesh: P3.box(2.6, 7, 2.6), offset: { x: -4, y: -4, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: pants, pivot: { x: -4, y: 2, z: 0 } };
    parts.lowerLegL = { mesh: P3.box(2.3, 7, 2.3), offset: { x: -4, y: -16, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: pants, pivot: { x: -4, y: -9, z: 0 } };
    parts.upperLegR = { mesh: P3.box(2.6, 7, 2.6), offset: { x: 4, y: -4, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: pants, pivot: { x: 4, y: 2, z: 0 } };
    parts.lowerLegR = { mesh: P3.box(2.3, 7, 2.3), offset: { x: 4, y: -16, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: pants, pivot: { x: 4, y: -9, z: 0 } };

    const aimRight = opts.aimArm !== 'left';
    parts.gun = { mesh: P3.box(1.4, 1.4, 6), offset: { x: aimRight ? 9 : -9, y: 10, z: -4 }, rot: { x: 0, y: 0, z: 0 }, color: metal, pivot: { x: aimRight ? 9 : -9, y: 14, z: 0 } };

    const flags = { hasCap: false, hasHelmet: false, aimArm: aimRight ? 'right' : 'left' };

    if (opts.headwear === 'cap') {
      parts.cap = { mesh: P3.box(5.3, 2.1, 5.3), offset: { x: 0, y: 30 + 5.6, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: body };
      flags.hasCap = true;
    } else if (opts.headwear === 'helmet') {
      parts.helmet = { mesh: P3.box(6, 6.3, 6), offset: { x: 0, y: 30 + 0.4, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: gear };
      parts.visor = { mesh: P3.box(5.6, 1.2, 0.6), offset: { x: 0, y: 30 + 0.4, z: -6 }, rot: { x: 0, y: 0, z: 0 }, color: metal };
      flags.hasHelmet = true;
    }

    if (opts.face === 'sunglasses') {
      parts.sunglasses = { mesh: P3.box(5.0, 1.3, 0.5), offset: { x: 0, y: 30 + 1.0, z: -5.6 }, rot: { x: 0, y: 0, z: 0 }, color: '#111111' };
      parts.browRidge = { mesh: P3.box(5.0, 0.8, 0.5), offset: { x: 0, y: 30 + 3.0, z: -5.4 }, rot: { x: 0, y: 0, z: 0 }, color: '#5c4330' };
    }

    return { parts, flags, palette, opts };
  };

  P3.buildMechRig = (palette, opts = {}) => {
    const rig = P3.buildHumanoidRig(palette, opts);
    const armor = palette.armor || '#777777';
    rig.parts.chestPlate = { mesh: P3.taperedBox(8, 8, 3, 0.9), offset: { x: 0, y: 17, z: -5 }, rot: { x: 0, y: 0, z: 0 }, color: armor };
    rig.parts.shoulderL = { mesh: P3.box(3.4, 3.4, 3.4), offset: { x: -10, y: 25, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: armor };
    rig.parts.shoulderR = { mesh: P3.box(3.4, 3.4, 3.4), offset: { x: 10, y: 25, z: 0 }, rot: { x: 0, y: 0, z: 0 }, color: armor };
    rig.flags.isMech = true;
    return rig;
  };

  // ---------- Pose controller ----------
  P3.PoseController = function (rig) { this.rig = rig; this.state = 'idle'; this.t = 0; this._deathLean = undefined; };
  P3.PoseController.prototype.setState = function (state) {
    if (this.state !== state) {
      this.state = state; this.t = 0;
      // NEW: pick a random fall direction (left/right) the moment death starts,
      // so enemies don't all collapse identically — locked in for this instance.
      if (state === 'death') this._deathLean = (Math.random() < 0.5 ? -1 : 1);
    }
  };
  P3.PoseController.prototype.update = function (dt) {
    this.t += dt;
    const r = this.rig.parts, t = this.t;
    const aimRight = this.rig.flags.aimArm !== 'left';
    for (const k in r) r[k].rot = { x: 0, y: 0, z: 0 };
    switch (this.state) {
      case 'idle': {
        r.torso.rot.z = Math.sin(t * 1.6) * 0.04;
        r.upperArmL.rot.x = Math.sin(t * 1.3) * 0.05;
        r.upperArmR.rot.x = Math.sin(t * 1.3 + Math.PI) * 0.05;
        if (r.gun) r.gun.rot.x = aimRight ? r.upperArmR.rot.x : r.upperArmL.rot.x;
        break;
      }
      case 'walk': {
        const w = t * 8;
        r.upperLegL.rot.x = Math.sin(w) * 0.6; r.upperLegR.rot.x = Math.sin(w + Math.PI) * 0.6;
        r.lowerLegL.rot.x = Math.max(0, Math.sin(w + 0.6)) * 0.5; r.lowerLegR.rot.x = Math.max(0, Math.sin(w + 0.6 + Math.PI)) * 0.5;
        r.upperArmL.rot.x = Math.sin(w + Math.PI) * 0.4; r.upperArmR.rot.x = Math.sin(w) * 0.4;
        if (r.gun) r.gun.rot.x = aimRight ? r.upperArmR.rot.x : r.upperArmL.rot.x;
        break;
      }
      case 'aim': {
        if (aimRight) { r.upperArmR.rot.x = -1.1; r.lowerArmR.rot.x = -0.1; }
        else { r.upperArmL.rot.x = -1.1; r.lowerArmL.rot.x = -0.1; }
        r.torso.rot.y = Math.sin(t * 2) * 0.02;
        if (r.gun) r.gun.rot.x = aimRight ? r.lowerArmR.rot.x : r.lowerArmL.rot.x;
        break;
      }
      case 'hit': {
        const f = Math.max(0, 1 - t * 2);
        r.torso.rot.x = -0.25 * f; r.head.rot.x = -0.2 * f;
        break;
      }
      case 'death': {
        // ---- NEW, more dramatic death animation ----
        // Phase 1: quick flinch/snap-back on impact (fast, short).
        // Phase 2: fuller forward collapse with a sideways twist, knees buckling,
        // arms going limp and splaying outward. The gun drops along with the arm
        // instead of staying frozen mid-air.
        const leanDir = this._deathLean || 1;
        const stagger = Math.min(1, t * 7);
        const fall = Math.max(0, Math.min(1, (t - 0.1) * 1.1));

        r.head.rot.x = (-0.4 * stagger * (1 - fall)) + (0.55 * fall);
        r.torso.rot.x = (-0.25 * stagger * (1 - fall)) + (1.35 * fall);
        r.torso.rot.z = 0.3 * leanDir * fall;

        r.upperArmL.rot.x = -0.5 * fall;
        r.upperArmL.rot.z = 0.35 * leanDir * fall;
        r.upperArmR.rot.x = -0.5 * fall;
        r.upperArmR.rot.z = -0.35 * leanDir * fall;
        r.lowerArmL.rot.x = 0.5 * fall;
        r.lowerArmR.rot.x = 0.5 * fall;

        r.upperLegL.rot.x = 0.4 * fall;
        r.upperLegR.rot.x = 0.25 * fall;
        r.lowerLegL.rot.x = 0.6 * fall;
        r.lowerLegR.rot.x = 0.35 * fall;

        if (r.gun) r.gun.rot.x = aimRight ? r.lowerArmR.rot.x : r.lowerArmL.rot.x;
        break;
      }
    }
  };

  // ---------- Render humanoid in world ----------
  P3.renderHumanoid3D = (ctx, rig, worldTransform, camera, lightDir = LIGHT_DIR) => {
    const meshes = [];
    const order = ['upperLegL', 'lowerLegL', 'upperLegR', 'lowerLegR', 'hipGear', 'torso', 'chestPlate',
      'upperArmL', 'lowerArmL', 'upperArmR', 'lowerArmR', 'gun', 'shoulderL', 'shoulderR',
      'head', 'cap', 'helmet', 'visor', 'sunglasses', 'browRidge'];
    for (const name of order) {
      const part = rig.parts[name];
      if (!part) continue;
      const pivot = part.pivot || part.offset;
      const localVerts = part.mesh.verts.map(v => ({ x: v.x + part.offset.x - pivot.x, y: v.y + part.offset.y - pivot.y, z: v.z + part.offset.z - pivot.z }));
      let verts = localVerts.map(v => {
        let p = v;
        if (part.rot.z) p = P3.rotateZ(p, part.rot.z);
        if (part.rot.x) p = P3.rotateX(p, part.rot.x);
        if (part.rot.y) p = P3.rotateY(p, part.rot.y);
        return P3.add(p, pivot);
      });
      verts = verts.map(v => {
        let p = P3.scaleV(v, worldTransform.scale || 1);
        if (worldTransform.rotY) p = P3.rotateY(p, worldTransform.rotY);
        return P3.add(p, worldTransform.pos);
      });
      meshes.push({ verts, faces: part.mesh.faces.map(f => ({ idx: f.idx, color: part.color })) });
    }
    P3.renderMeshes(ctx, meshes, camera, lightDir);
  };

  // ---------- Fighter plane mesh ----------
  P3.buildFighterPlaneMesh = (palette = {}) => {
    const body = palette.body || '#556677', accent = palette.accent || '#223344', glass = palette.glass || '#aad4ff';
    return [
      { mesh: P3.taperedBox(4, 4, 16, 0.3), offset: { x: 0, y: 0, z: 0 }, color: body },
      { mesh: P3.taperedBox(1.6, 6, 10, 0.1), offset: { x: -14, y: 0, z: 2 }, color: accent },
      { mesh: P3.taperedBox(1.6, 6, 10, 0.1), offset: { x: 14, y: 0, z: 2 }, color: accent },
      { mesh: P3.box(2.4, 2.4, 4), offset: { x: 0, y: 3, z: 6 }, color: glass },
      { mesh: P3.taperedBox(1, 4, 6, 0.2), offset: { x: 0, y: 3, z: -14 }, color: accent },
    ];
  };

  P3.renderFighterPlane3D = (ctx, planeParts, worldTransform, camera, lightDir = LIGHT_DIR) => {
    const meshes = [];
    for (const part of planeParts) {
      let verts = part.mesh.verts.map(v => ({ x: v.x + part.offset.x, y: v.y + part.offset.y, z: v.z + part.offset.z }));
      verts = verts.map(v => {
        let p = v;
        if (worldTransform.bank) p = P3.rotateZ(p, worldTransform.bank);
        if (worldTransform.pitch) p = P3.rotateX(p, worldTransform.pitch);
        if (worldTransform.rotY) p = P3.rotateY(p, worldTransform.rotY);
        p = P3.scaleV(p, worldTransform.scale || 1);
        return P3.add(p, worldTransform.pos);
      });
      meshes.push({ verts, faces: part.mesh.faces.map(f => ({ idx: f.idx, color: part.color })) });
    }
    P3.renderMeshes(ctx, meshes, camera, lightDir);
  };

  global.P3 = P3;
})(window);
