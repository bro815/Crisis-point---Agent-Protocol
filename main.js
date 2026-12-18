// main.js
// Bootstrap: canvas/input, screen flow, sequence runner, game loop.
(function () {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  canvas.addEventListener('contextmenu', e => e.preventDefault());

  const camera = { camZ: 260, focal: 240, screenX: 480, screenY: 300, scale: 1 };
  const ENEMY_WORLD_Z = -180;
  const BOSS_WORLD_Z = -160;

  let player = createPlayer();
  let mouse = { x: 480, y: 270 };
  let crosshairEl = document.getElementById('crosshair');

  let currentScene = null; // { type, allowedAngles, update(dt), render(), handleShoot(x,y), handleKey(key) }
  let lastTime = performance.now();
  let activeBg = '';
  let dialogueActive = false;

  // ---- NEW: Cover peek system state ----
  // heldKeys tracks which of w/a/d are currently physically held down.
  const heldKeys = new Set();

  // ---- Fullscreen letterboxed scaling ----
  const gameWrap = document.getElementById('gameWrap');
  function resize() {
    const scale = Math.min(window.innerWidth / 960, window.innerHeight / 540);
    const w = 960 * scale, h = 540 * scale;
    gameWrap.style.transform = `scale(${scale})`;
    gameWrap.style.left = Math.round((window.innerWidth - w) / 2) + 'px';
    gameWrap.style.top = Math.round((window.innerHeight - h) / 2) + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- NEW: recompute whether the player is exposed, based on currentScene's
  // allowed peek angles and which keys are currently held. Also refreshes the
  // keybar colors, the cover status label, and the crosshair dim state. ----
  function recomputeExposure() {
    if (!currentScene || !currentScene.allowedAngles) {
      player.exposed = false;
      crosshairEl.classList.add('blocked');
      HUD.hideCoverStatus();
      return;
    }
    if (currentScene.allowedAngles === 'ALL') {
      player.exposed = true;
      crosshairEl.classList.remove('blocked');
      HUD.hideCoverStatus();
      return;
    }
    const allowed = currentScene.allowedAngles;
    let exposed = false;
    for (const k of allowed) { if (heldKeys.has(k)) { exposed = true; break; } }
    player.exposed = exposed;
    crosshairEl.classList.toggle('blocked', !exposed);
    HUD.updateCoverStatus(exposed, allowed);
    updateCoverKeybar(allowed);
  }

  function updateCoverKeybar(allowed) {
    const keys = ['w', 'a', 'd'];
    HUD.updateKeybar(keys.map(k => ({
      label: k.toUpperCase(),
      danger: allowed.includes(k),
      pressed: heldKeys.has(k) && allowed.includes(k),
    })));
  }

  // Full reset of cover-related UI/state — used whenever we leave gameplay
  // (dialogue, menus, end screen) so nothing gets "stuck" visually or logically.
  function exitCoverMode() {
    heldKeys.clear();
    player.exposed = false;
    crosshairEl.classList.remove('blocked');
    HUD.hideCoverStatus();
    HUD.clearKeybar();
  }

  // ---- Input ----
  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
    crosshairEl.style.left = mouse.x + 'px';
    crosshairEl.style.top = mouse.y + 'px';
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (dialogueActive) return;
    tryFire();
  });

  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'r') tryReload();
    if (k === 'tab' || k === 'q') { e.preventDefault(); cycleWeapon(player); HUD.updateWeaponHud(player); }
    if (k === 'w' || k === 'a' || k === 'd') {
      if (!heldKeys.has(k)) { heldKeys.add(k); recomputeExposure(); }
    }
    if (currentScene && currentScene.handleKey) currentScene.handleKey(k, e);
  });
  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || k === 'a' || k === 'd') {
      if (heldKeys.has(k)) { heldKeys.delete(k); recomputeExposure(); }
    }
  });
  // Safety net: if the browser tab/window loses focus, a keyup can be missed,
  // which would otherwise leave the player permanently "stuck" exposed or in cover.
  window.addEventListener('blur', () => { heldKeys.clear(); recomputeExposure(); });

  let autoFireInterval = null;
  function tryFire() {
    // NEW: can't fire at all while safely in cover — must be peeking out.
    if (!player.exposed) { Audio3.fail(); return; }
    const w = WEAPONS[player.currentWeapon];
    const now = performance.now() / 1000;
    if (player.reloading) return;
    if (now - player.lastShotTime < w.rate) return;
    const ammo = player.ammo[player.currentWeapon];
    if (ammo !== Infinity && ammo <= 0) { Audio3.fail(); return; }
    player.lastShotTime = now;
    if (ammo !== Infinity) player.ammo[player.currentWeapon]--;
    Audio3.shoot(w.silent);
    HUD.updateWeaponHud(player);
    if (currentScene && currentScene.handleShoot) currentScene.handleShoot(mouse.x, mouse.y);
    if (w.auto) {
      clearInterval(autoFireInterval);
      autoFireInterval = setInterval(() => { if (player.exposed) tryFire(); else clearInterval(autoFireInterval); }, w.rate * 1000);
    }
  }
  function tryReload() {
    const w = WEAPONS[player.currentWeapon];
    if (w.maxAmmo === Infinity || !w.reload) return;
    if (player.ammo[player.currentWeapon] >= w.maxAmmo) return;
    player.reloading = true; player.reloadT = 0;
    Audio3.reload();
    setTimeout(() => { player.ammo[player.currentWeapon] = w.maxAmmo; player.reloading = false; HUD.updateWeaponHud(player); }, w.reload * 1000);
  }

  Bus.on('playerLifeLost', () => {
    player.lives--; player.health = player.maxHealth;
    HUD.updateLives(player); HUD.updateHealth(player);
    if (player.lives <= 0) { Bus.emit('gameOver'); }
  });
  Bus.on('hud:flashDamage', () => { HUD.updateHealth(player); });
  Bus.on('commanderAmmoDrop', () => {
    const r = Math.random();
    if (r < 0.25) grantWeapon(player, 'shotgun', 1 + Math.floor(Math.random() * 3));
    else if (r < 0.5) grantWeapon(player, 'dualIngrams', 10 + Math.floor(Math.random() * 21));
  });
  Bus.on('bossTelegraph', (data) => {
    const msgs = { duck: 'TAKE COVER!', lethal: 'INCOMING — FIRE OR DODGE!', dodge: 'PRESS SPACE TO DODGE!', key: 'PRESS KEY!' };
    HUD.showTelegraph(msgs[data.type] || 'WARNING!', 1.2);
  });
  Bus.on('gameOver', () => { showEnd('MISSION FAILED'); });

  // ---- Screens ----
  const overlay = document.getElementById('overlay');
  const branchSelect = document.getElementById('branchSelect');
  const weaponSelect = document.getElementById('weaponSelect');
  const endScreen = document.getElementById('endScreen');
  const dialogueBox = document.getElementById('dialogueBox');

  function hideAllMenus() {
    overlay.style.display = 'none'; branchSelect.style.display = 'none';
    weaponSelect.style.display = 'none'; endScreen.style.display = 'none';
  }

  document.getElementById('btnCampaign').onclick = () => { hideAllMenus(); resetPlayer(); runSequence(CAMPAIGN_SEQUENCE, () => {}); };
  document.getElementById('btnSpecial').onclick = () => { hideAllMenus(); resetPlayer(true); runSequence(SPECIAL_MISSION_SEQUENCE, () => {}); };
  document.getElementById('btnRestart').onclick = () => { hideAllMenus(); overlay.style.display = 'flex'; };

  document.querySelectorAll('.branchBtn').forEach(btn => {
    btn.onclick = () => {
      const branch = btn.getAttribute('data-branch');
      branchSelect.style.display = 'none';
      runSequence(BRANCH_ROUTES[branch], () => {});
    };
  });
  document.querySelectorAll('.wpnBtn').forEach(btn => {
    btn.onclick = () => {
      const wpn = btn.getAttribute('data-wpn');
      player.weapons = [wpn]; player.currentWeapon = wpn;
      player.ammo = { [wpn]: WEAPONS[wpn].maxAmmo };
      weaponSelect.style.display = 'none';
      HUD.updateWeaponHud(player);
      advanceSequence();
    };
  });

  function resetPlayer(stealthMode) {
    player = createPlayer();
    exitCoverMode();
    if (stealthMode) HUD.updateStealth(player); else HUD.hideStealth();
    HUD.updateHealth(player); HUD.updateLives(player); HUD.updateWeaponHud(player);
  }

  function showEnd(titleText) {
    hideAllMenus();
    document.getElementById('endTitle').textContent = titleText;
    endScreen.style.display = 'flex';
    currentScene = null;
    exitCoverMode();
  }

  // ---- Dialogue runner ----
  function runDialogue(lines, bg, onDone) {
    activeBg = bg || activeBg;
    dialogueBox.style.display = 'flex';
    dialogueActive = true;

    const hintEl = document.getElementById('dialogueHint');
    if (hintEl) hintEl.textContent = 'Click, press SPACE, ENTER, or E to continue (auto-advances in 5s)';

    let idx = 0;
    let autoTimer = null;

    function clearAutoTimer() {
      if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    }

    function endDialogue() {
      clearAutoTimer();
      dialogueBox.style.display = 'none';
      dialogueActive = false;
      document.removeEventListener('mousedown', advanceHandler);
      window.removeEventListener('keydown', advanceHandler);
      onDone();
    }

    function showLine() {
      clearAutoTimer();
      if (idx >= lines.length) { endDialogue(); return; }
      const [speaker, text, expr] = lines[idx];
      document.getElementById('dialogueSpeaker').textContent = speaker;
      document.getElementById('dialogueText').textContent = text;
      drawPortrait(speaker, expr);
      if (typeof punchPortraitZoom === 'function') punchPortraitZoom();
      idx++;
      autoTimer = setTimeout(showLine, 5000);
    }

    function advanceHandler(e) {
      if (e) {
        if (e.type === 'keydown') {
          const key = e.key.toLowerCase();
          if (key !== ' ' && key !== 'enter' && key !== 'e') return;
          e.preventDefault();
        } else if (e.type === 'mousedown' && e.button !== 0) {
          return;
        }
      }
      showLine();
    }

    document.addEventListener('mousedown', advanceHandler);
    window.addEventListener('keydown', advanceHandler);
    showLine();
  }

  // ---- Sequence runner ----
  let seqStack = [];
  function runSequence(nodes, onComplete) {
    seqStack.push({ nodes, idx: 0, onComplete });
    advanceSequence();
  }
  function advanceSequence() {
    const frame = seqStack[seqStack.length - 1];
    if (!frame) return;
    if (frame.idx >= frame.nodes.length) {
      seqStack.pop();
      frame.onComplete && frame.onComplete();
      return;
    }
    const node = frame.nodes[frame.idx++];
    runNode(node);
  }

  function runNode(node) {
    switch (node.type) {
      case 'dialogue':
        currentScene = null;
        exitCoverMode();
        runDialogue(node.lines, node.bg, advanceSequence);
        break;
      case 'stageTitle':
        HUD.showStageTitle(node.sub, node.main, 2.4);
        setTimeout(advanceSequence, 1400);
        break;
      case 'encounter':
        activeBg = node.bg || activeBg;
        startEncounterScene(node, advanceSequence);
        break;
      case 'boss':
        activeBg = node.bg || activeBg;
        startBossScene(node.cfg, advanceSequence);
        break;
      case 'qte':
        startQteScene(node, advanceSequence);
        break;
      case 'defense':
        startDefenseScene(node, advanceSequence);
        break;
      case 'branchChoice':
        currentScene = null;
        exitCoverMode();
        hideAllMenus();
        document.getElementById('branchSelect').style.display = 'flex';
        break;
      case 'weaponSelect':
        currentScene = null;
        exitCoverMode();
        hideAllMenus();
        document.getElementById('weaponSelect').style.display = 'flex';
        break;
      case 'end':
        showEnd(node.title);
        break;
      default:
        advanceSequence();
    }
  }

  // ---- Visible, readable bullet tracers ----
  function renderBullets(bulletList) {
    for (const b of bulletList) {
      const f = Math.min(1, b.t / b.duration);
      const x = b.start.x + (b.target.x - b.start.x) * f;
      const y = b.start.y + (b.target.y - b.start.y) * f;
      const dx = b.target.x - b.start.x, dy = b.target.y - b.start.y;
      const len = Math.max(1, Math.hypot(dx, dy));
      const tx = x - (dx / len) * 16, ty = y - (dy / len) * 16;
      ctx.strokeStyle = 'rgba(255,170,50,0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(x, y); ctx.stroke();
      ctx.beginPath();
      ctx.fillStyle = '#ffdd55';
      ctx.shadowColor = '#ff8800';
      ctx.shadowBlur = 8;
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  // ---- Encounter Scene ----
  function startEncounterScene(cfg, onDone) {
    const enc = new Encounter(cfg, player);
    currentScene = {
      type: 'encounter',
      allowedAngles: enc.allowedAngles, // NEW
      update(dt) { enc.update(dt); if (enc.finished) { currentScene = null; exitCoverMode(); setTimeout(onDone, 300); } },
      render() { renderEncounterWorld(enc); },
      handleShoot(x, y) {
        const hit = resolveShot(x, y, enc.getTargets());
        if (hit) enc.registerHit(hit.enemy, hit.zone);
        if (cfg.stealth) {
          const drain = stealthDrainForShot(player.currentWeapon);
          if (drain > 0) { player.stealth -= drain; HUD.updateStealth(player); }
        }
      },
    };
    recomputeExposure(); // NEW: initialize keybar/cover status for this fight
  }

  function renderEncounterWorld(enc) {
    drawBackground();
    for (const e of enc.enemies) {
      if (e.dead) continue;
      const tr = { pos: { x: (e.screenX - 480) * 0.5, y: 0, z: ENEMY_WORLD_Z }, rotY: Math.PI, scale: e.scale };
      P3.renderHumanoid3D(ctx, e.rig, tr, Object.assign({}, camera, { screenX: e.screenX, screenY: e.screenY }));
    }
    renderBullets(enc.bullets);
  }

  // ---- Boss Scene ----
  function startBossScene(cfg, onDone) {
    const bf = new BossFight(cfg, player);
    if (cfg.grantsOnStart) cfg.grantsOnStart(player);
    HUD.showBossBars([{ id: bf.id, name: bf.name, hp: bf.hp, maxHp: bf.maxHp, segments: bf.segments }]);
    currentScene = {
      type: 'boss',
      allowedAngles: bf.allowedAngles, // NEW (all keys for now — Phase 3 will vary this per boss)
      update(dt) {
        bf.update(dt);
        HUD.updateBossBars([bf]);
        if (bf.dead) {
          HUD.clearBossBars();
          currentScene = null;
          exitCoverMode();
          setTimeout(onDone, 300);
        }
      },
      render() { renderBossWorld(bf); },
      handleShoot(x, y) {
        const targets = bf.getAllTargets().map(t => Object.assign(t, { screenX: t.screenX, screenY: t.screenY, scale: bf === t ? bf.scale : t.scale }));
        const hit = resolveShot(x, y, targets);
        if (hit) {
          if (hit.enemy === bf) bf.registerHit(hit.zone, player.currentWeapon);
          else bf.registerHitMinion(hit.enemy, hit.zone);
        }
      },
    };
    recomputeExposure(); // NEW
  }

  function renderBossWorld(bf) {
    drawBackground();
    for (const m of bf.minions) {
      if (m.dead) continue;
      P3.renderHumanoid3D(ctx, m.rig, { pos: { x: (m.screenX - 480) * 0.5, y: 0, z: ENEMY_WORLD_Z }, rotY: Math.PI, scale: m.scale }, Object.assign({}, camera, { screenX: m.screenX, screenY: m.screenY }));
    }
    if (!bf.dead) {
      P3.renderHumanoid3D(ctx, bf.rig, { pos: { x: (bf.screenX - 480) * 0.5, y: 0, z: BOSS_WORLD_Z }, rotY: Math.PI, scale: bf.scale }, Object.assign({}, camera, { screenX: bf.screenX, screenY: bf.screenY }));
    }
    renderBullets(bf.bullets);
  }

  // ---- QTE Scene (helicopter / mech escape) ----
  function startQteScene(cfg, onDone) {
    let markerIdx = 0, timeLeft = cfg.duration, failed = false;
    let currentKey = cfg.keys[Math.floor(Math.random() * cfg.keys.length)];
    let markerTimer = 0;
    HUD.updateKeybar(cfg.keys.map(k => ({ label: k.toUpperCase(), danger: k === currentKey })));
    HUD.showQte(`PRESS ${currentKey.toUpperCase()}`);
    currentScene = {
      type: 'qte',
      allowedAngles: 'ALL', // NEW: cover doesn't apply during QTEs — player is always "exposed"
      update(dt) {
        timeLeft -= dt; markerTimer += dt;
        if (markerTimer > cfg.perMarker) {
          failed = true;
        }
        if (timeLeft <= 0 && markerIdx < cfg.markers) failed = true;
        if (failed) {
          HUD.showQte(''); HUD.clearKeybar();
          currentScene = null;
          exitCoverMode();
          Audio3.fail();
          setTimeout(onDone, 300);
        } else if (markerIdx >= cfg.markers) {
          HUD.showQte(''); HUD.clearKeybar();
          currentScene = null;
          exitCoverMode();
          setTimeout(onDone, 300);
        }
      },
      render() { drawBackground(); },
      handleKey(k) {
        if (failed || markerIdx >= cfg.markers) return;
        if (k === currentKey) {
          Audio3.qte();
          markerIdx++; markerTimer = 0;
          currentKey = cfg.keys[Math.floor(Math.random() * cfg.keys.length)];
          HUD.updateKeybar(cfg.keys.map(kk => ({ label: kk.toUpperCase(), danger: kk === currentKey })));
          HUD.showQte(`PRESS ${currentKey.toUpperCase()}`);
        } else {
          failed = true;
        }
      },
    };
    recomputeExposure(); // NEW: forces player.exposed = true for the QTE
  }

  // ---- Defense Scene (plane / turret) ----
  function startDefenseScene(cfg, onDone) {
    let timeLeft = cfg.duration;
    let leftEngine = cfg.leftEngine || 100, rightEngine = cfg.rightEngine || 100;
    const system = new AerialTargetSystem({ onLeak: () => {
      if (cfg.mode === 'plane') {
        if (Math.random() < 0.5) leftEngine -= 15; else rightEngine -= 15;
      } else {
        player.health -= 10; HUD.updateHealth(player);
      }
    }});
    currentScene = {
      type: 'defense',
      allowedAngles: 'ALL', // NEW: no cover concept during defense sections
      update(dt) {
        timeLeft -= dt;
        system.update(dt);
        if (cfg.mode === 'plane' && (leftEngine <= 0 || rightEngine <= 0)) { Bus.emit('gameOver'); return; }
        if (timeLeft <= 0) { currentScene = null; exitCoverMode(); setTimeout(onDone, 300); }
      },
      render() {
        drawBackground();
        for (const t of system.getTargets()) {
          P3.renderFighterPlane3D(ctx, t.mesh, { pos: { x: (t.screenX - 480) * 0.3, y: (300 - t.screenY) * 0.3, z: 60 }, bank: t.bank, scale: t.scale },
            Object.assign({}, camera, { screenX: t.screenX, screenY: t.screenY }));
        }
      },
      handleShoot(x, y) {
        const hit = resolveShot(x, y, system.getTargets());
        if (hit) system.registerHit(hit.enemy);
      },
    };
    recomputeExposure(); // NEW
  }

  // ---- Background ----
  function drawBackground() {
    ctx.fillStyle = '#0a0d12';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#12161c';
    ctx.fillRect(0, 300, canvas.width, canvas.height - 300);
    ctx.fillStyle = 'rgba(159,220,255,0.08)';
    ctx.font = '13px monospace';
    ctx.fillText(activeBg || '', 16, 530);
  }

  // ---- Main loop ----
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (currentScene) {
      currentScene.update(dt);
      currentScene.render && currentScene.render();
    } else {
      drawBackground();
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  HUD.updateHealth(player); HUD.updateLives(player); HUD.updateWeaponHud(player);
})();
