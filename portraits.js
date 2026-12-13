// js/portraits.js
// Dialogue portrait rendering using Poly3D busts.
(function (global) {

  const DEFAULT_PORTRAIT_PALETTE = { skin: '#caa06f', body: '#3a4a3a', gear: '#2a2a2a', metal: '#888888', pants: '#2a2a2a' };

  const CHARACTER_PORTRAITS = {
    GHOST: { skin: '#caa06f', body: '#2a3a4a', gear: '#1a1a1a', metal: '#999999', pants: '#1a1a1a', headwear: 'none', face: 'none' },
    OVERWATCH: { skin: '#caa06f', body: '#443355', gear: '#2a2a33', metal: '#888888', pants: '#2a2a33', headwear: 'none', face: 'none' },
    DRAVEN: { skin: '#caa06f', body: '#4a3a1a', gear: '#9a7a2a', metal: '#cccccc', pants: '#2a2a1a', headwear: 'helmet', face: 'none' },
    KORVEN: { skin: '#caa06f', body: '#3a3a4a', gear: '#242424', metal: '#999999', pants: '#242424', headwear: 'cap', face: 'sunglasses' },
    ARISTOV: { skin: '#d9c0a0', body: '#2f4a3f', gear: '#1a2a22', metal: '#aabbcc', pants: '#1a2a22', headwear: 'none', face: 'none' },
    KADE: { skin: '#caa06f', body: '#2a2a2a', gear: '#1a1a1a', metal: '#bbbbbb', pants: '#1a1a1a', headwear: 'none', face: 'none' },
    JOHN: { skin: '#caa06f', body: '#333333', gear: '#1a1a1a', metal: '#888888', pants: '#1a1a1a', headwear: 'none', face: 'none' },
  };
  global.CHARACTER_PORTRAITS = CHARACTER_PORTRAITS;
  global.DEFAULT_PORTRAIT_PALETTE = DEFAULT_PORTRAIT_PALETTE;

  const camera = { camZ: 70, focal: 200, screenX: 100, screenY: 130, scale: 1 };
  let zoomPunch = 0;

  function drawPortrait(speakerKey, expression) {
    const canvas = document.getElementById('portraitCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#0d1420'; ctx.fillRect(0, 0, canvas.width, canvas.height);

    const palette = CHARACTER_PORTRAITS[speakerKey] || DEFAULT_PORTRAIT_PALETTE;
    const rig = P3.buildHumanoidRig(palette, { headwear: palette.headwear, face: palette.face });

    // Expression tweaks via simple part offsets/rotations
    applyExpression(rig, expression);

    const camZ = 70 - zoomPunch * 15;
    const cam = Object.assign({}, camera, { camZ: Math.max(30, camZ) });
    P3.renderHumanoid3D(ctx, rig, { pos: { x: 0, y: -14, z: 0 }, rotY: 0.08, scale: 1.6 }, cam);
  }

  function applyExpression(rig, expression) {
    const r = rig.parts;
    switch (expression) {
      case 'angry':
        if (r.browRidge) r.browRidge.offset.y -= 1.2;
        r.head.rot.x = 0.05;
        break;
      case 'smug':
        r.head.rot.z = 0.08; r.head.rot.y = 0.1;
        break;
      case 'hurt':
        r.head.rot.x = -0.15; r.torso.rot.x = -0.08;
        break;
      case 'surprised':
        r.head.offset.y += 0.6;
        break;
      case 'sad':
        r.head.rot.x = 0.12;
        break;
      default: break;
    }
  }

  function punchZoom() {
    zoomPunch = 1;
    const step = () => { zoomPunch *= 0.85; if (zoomPunch > 0.02) requestAnimationFrame(step); else zoomPunch = 0; };
    requestAnimationFrame(step);
  }

  global.drawPortrait = drawPortrait;
  global.punchPortraitZoom = punchZoom;

})(window);