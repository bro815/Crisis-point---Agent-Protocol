// core.js
// Engine core: EventBus, Audio3, weapons/enemy data, player, encounter/boss/defense/stealth engines, HUD.
(function (global) {

  // ================= EventBus =================
  class EventBus {
    constructor() { this.listeners = {}; }
    on(evt, fn) { (this.listeners[evt] = this.listeners[evt] || []).push(fn); return fn; }
    off(evt, fn) { if (this.listeners[evt]) this.listeners[evt] = this.listeners[evt].filter(f => f !== fn); }
    emit(evt, data) { (this.listeners[evt] || []).slice().forEach(fn => fn(data)); }
  }
  const Bus = new EventBus();
  global.Bus = Bus;

  // ================= Audio3 =================
  class Audio3 {
    constructor() { this.ctx = null; this.enabled = true; }
    _ctx() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.enabled = false; } } return this.ctx; }
    _beep(freq, dur, type = 'square', gain = 0.08, delay = 0) {
      if (!this.enabled) return;
      const ctx = this._ctx(); if (!ctx) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t0); osc.stop(t0 + dur + 0.02);
    }
    _noise(dur, gain = 0.15, delay = 0) {
      if (!this.enabled) return;
      const ctx = this._ctx(); if (!ctx) return;
      const bufferSize = ctx.sampleRate * dur;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
      const src = ctx.createBufferSource(); src.buffer = buffer;
      const g = ctx.createGain(); g.gain.setValueAtTime(gain, ctx.currentTime + delay);
      src.connect(g); g.connect(ctx.destination);
      src.start(ctx.currentTime + delay);
    }
    shoot(silent) { if (silent) { this._beep(900, 0.05, 'sine', 0.03); } else { this._noise(0.12, 0.2); this._beep(140, 0.08, 'square', 0.1); } }
    hit() { this._beep(220, 0.06, 'triangle', 0.1); }
    reload() { this._beep(500, 0.05, 'square', 0.05); this._beep(400, 0.05, 'square', 0.05, 0.1); }
    switch() { this._beep(700, 0.04, 'sine', 0.05); }
    fail() { this._beep(160, 0.3, 'sawtooth', 0.12); }
    pickup() { this._beep(880, 0.08, 'sine', 0.06); this._beep(1200, 0.08, 'sine', 0.06, 0.08); }
    reload_ok() { this._beep(600, 0.05, 'sine', 0.05); }
    hurt() { this._beep(100, 0.2, 'sawtooth', 0.15); }
    explosion() { this._noise(0.5, 0.3); this._beep(60, 0.4, 'sawtooth', 0.2); }
    qte() { this._beep(1000, 0.05, 'square', 0.08); }
    bossRoar() { this._beep(80, 0.6, 'sawtooth', 0.2); this._beep(60, 0.6, 'sawtooth', 0.15, 0.1); }
    armorClang() { this._beep(200, 0.08, 'square', 0.12); this._beep(340, 0.06, 'square', 0.1, 0.04); }
    alarm() { this._beep(880, 0.2, 'square', 0.1); this._beep(660, 0.2, 'square', 0.1, 0.25); }
  }
  global.Audio3 = new Audio3();

  // ================= Weapons =================
  const WEAPONS = {
    handgun: { name: 'HANDGUN', rate: 0.1, instaKill: true, maxAmmo: Infinity, silent: false },
    silenced: { name: 'SILENCED PISTOL', rate: 0.15, instaKill: true, maxAmmo: Infinity, silent: true },
    shotgun: { name: 'SHOTGUN', rate: 0.5, instaKill: true, bossDmg: 5, maxAmmo: 20, reload: 1.3, silent: false },
    heavyMG: { name: 'HEAVY MG', rate: 0.1, instaKill: true, bossDmg: 0.5, maxAmmo: 500, auto: true, silent: false },
    dualIngrams: { name: 'DUAL INGRAMS', rate: 0.05, instaKill: true, bossDmg: 0.5, maxAmmo: 345, auto: true, silent: false },
  };
  global.WEAPONS = WEAPONS;

  // ================= Palettes =================
  const ENEMY_PALETTES = {
    soldier: { skin: '#caa06f', body: '#3a4a3a', gear: '#2a2a2a', metal: '#888888', pants: '#2a2a2a' },
    sharpshooter: { skin: '#caa06f', body: '#2f3b2f', gear: '#1f1f1f', metal: '#777777', pants: '#1f1f1f' },
    sniper: { skin: '#caa06f', body: '#273127', gear: '#1a1a1a', metal: '#666666', pants: '#1a1a1a' },
    shotguneer: { skin: '#caa06f', body: '#4a3a2a', gear: '#2a2a2a', metal: '#888888', pants: '#2a2a2a' },
    rocketman: { skin: '#caa06f', body: '#4a2a2a', gear: '#2a1a1a', metal: '#997755', pants: '#2a1a1a' },
    machinegunner: { skin: '#caa06f', body: '#3a3a4a', gear: '#242424', metal: '#999999', pants: '#242424' },
    meleeman: { skin: '#caa06f', body: '#2a2a2a', gear: '#1a1a1a', metal: '#aaaaaa', pants: '#1a1a1a' },
    commander: { skin: '#caa06f', body: '#4a3a1a', gear: '#9a7a2a', metal: '#cccccc', pants: '#2a2a1a' },
    mech: { skin: '#caa06f', body: '#3a3a3a', gear: '#2a2a2a', metal: '#aaaaaa', pants: '#2a2a2a', armor: '#777777' },
    exosuitMinion: { skin: '#caa06f', body: '#2a2a33', gear: '#1a1a1f', metal: '#999999', pants: '#1a1a1f', armor: '#5a5a66' },
    moz: { skin: '#caa06f', body: '#2a2a2a', gear: '#1a1a1a', metal: '#bbbbbb', pants: '#1a1a1a', armor: '#444444' },
  };
  const ENEMY_HEADWEAR = {
    soldier: 'cap', sharpshooter: 'cap', sniper: 'cap', shotguneer: 'cap', rocketman: 'cap',
    machinegunner: 'cap', meleeman: 'cap', commander: 'helmet',
  };
  const ENEMY_FACE = {
    soldier: 'sunglasses', sharpshooter: 'sunglasses', sniper: 'sunglasses', shotguneer: 'sunglasses',
    rocketman: 'sunglasses', machinegunner: 'sunglasses', meleeman: 'sunglasses', commander: 'none',
  };
  global.ENEMY_PALETTES = ENEMY_PALETTES;
  global.ENEMY_HEADWEAR = ENEMY_HEADWEAR;
  global.ENEMY_FACE = ENEMY_FACE;

  // ================= Enemy Types =================
  const ENEMY_TYPES = {
    soldier: { hp: 1, instaKill: true, points: 100, headshotPoints: 150, fireDelayBase: 1.1, exposeDurationBase: 1.6 },
    sharpshooter: { hp: 1, instaKill: true, points: 120, headshotPoints: 170, fireDelayBase: 0.9, exposeDurationBase: 1.4 },
    sniper: { hp: 1, instaKill: true, points: 140, headshotPoints: 190, fireDelayBase: 1.4, exposeDurationBase: 2.0 },
    shotguneer: { hp: 1, instaKill: true, points: 130, headshotPoints: 180, fireDelayBase: 1.0, exposeDurationBase: 1.5 },
    rocketman: { hp: 1, instaKill: true, points: 150, headshotPoints: 200, fireDelayBase: 1.6, exposeDurationBase: 1.8 },
    machinegunner: { hp: 1, instaKill: true, points: 140, headshotPoints: 190, fireDelayBase: 1.2, exposeDurationBase: 2.2 },
    meleeman: { hp: 1, instaKill: true, points: 110, headshotPoints: 160, fireDelayBase: 0, exposeDurationBase: 999, melee: true },
    commander: { hp: 9, instaKill: false, points: 500, headshotPoints: 750, fireDelayBase: 1.0, exposeDurationBase: 2.5, armored: true },
    exosuitMook: { hp: 40, instaKill: false, points: 150, weapon: 'knife', melee: true, dmgTable: { handgun: 1, shotgun: 5, dualIngrams: 0.5 } },
  };
  const RANDOM_ENEMY_POOL = ['soldier', 'sharpshooter', 'shotguneer', 'machinegunner', 'sniper'];
  global.ENEMY_TYPES = ENEMY_TYPES;
  global.RANDOM_ENEMY_POOL = RANDOM_ENEMY_POOL;

  // ================= Close-range presentation constant =================
  const CLOSE_RANGE_SCALE = 1.4;
  global.CLOSE_RANGE_SCALE = CLOSE_RANGE_SCALE;

  // ================= NEW: Player cover-angle system =================
  // Every cover point locks in ONE of these 7 patterns the moment it spawns, and it
  // stays fixed for that whole fight. The player must hold one of the listed keys to
  // peek out of cover and become shootable/shoot-able; letting go returns to safety.
  const COVER_ANGLE_COMBOS = [
    ['w'], ['a'], ['d'], ['w', 'a'], ['w', 'd'], ['a', 'd'], ['w', 'a', 'd'],
  ];
  function randomCoverAngles() {
    return COVER_ANGLE_COMBOS[Math.floor(Math.random() * COVER_ANGLE_COMBOS.length)].slice();
  }
  global.randomCoverAngles = randomCoverAngles;
  global.COVER_ANGLE_COMBOS = COVER_ANGLE_COMBOS;

  // ---- Wave helper generators (used by campaign.js data) ----
  function randomEnemies(n, opts = {}) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(Object.assign({ type: RANDOM_ENEMY_POOL[Math.floor(Math.random() * RANDOM_ENEMY_POOL.length)], entrance: 'popup' }, opts));
    return out;
  }
  function fixedEnemies(...types) { return types.map(t => ({ type: t, entrance: 'popup' })); }
  function slotEnemies(types, slots, opts = {}) { return types.map((t, i) => Object.assign({ type: t, entrance: 'popup', slotIndex: i % slots }, opts)); }
  global.randomEnemies = randomEnemies;
  global.fixedEnemies = fixedEnemies;
  global.slotEnemies = slotEnemies;

  // ================= Player =================
  function createPlayer() {
    return {
      maxHealth: 100, health: 100, lives: 3, stealth: 100,
      weapons: ['handgun'], ammo: { handgun: Infinity },
      currentWeapon: 'handgun', exposed: false, score: 0,
      lastShotTime: 0, reloading: false, reloadT: 0,
    };
  }
  global.createPlayer = createPlayer;

  function cycleWeapon(player) {
    const owned = player.weapons.filter(w => (player.ammo[w] === Infinity || player.ammo[w] > 0));
    if (owned.length <= 1) return;
    let idx = owned.indexOf(player.currentWeapon);
    idx = (idx + 1) % owned.length;
    player.currentWeapon = owned[idx];
    Bus.emit('weaponChanged', player.currentWeapon);
    Bus.emit('hud:flashWeaponName', { text: WEAPONS[player.currentWeapon].name, duration: 1.2 });
    global.Audio3.switch();
  }
  global.cycleWeapon = cycleWeapon;

  function grantWeapon(player, wpn, ammo) {
    if (!player.weapons.includes(wpn)) player.weapons.push(wpn);
    player.ammo[wpn] = (player.ammo[wpn] || 0) + (ammo === Infinity ? Infinity : ammo);
    player.currentWeapon = wpn;
    Bus.emit('weaponChanged', wpn);
    Bus.emit('hud:flashWeaponName', { text: 'ACQUIRED: ' + WEAPONS[wpn].name, duration: 1.4 });
  }
  global.grantWeapon = grantWeapon;

  function stripWeapon(player, wpn) {
    player.weapons = player.weapons.filter(w => w !== wpn);
    delete player.ammo[wpn];
    if (player.currentWeapon === wpn) player.currentWeapon = player.weapons[0] || 'handgun';
  }
  global.stripWeapon = stripWeapon;

  // ================= Hit resolution =================
  const PLAYER_STAND_POINT = { x: 480, y: 430 };
  global.PLAYER_STAND_POINT = PLAYER_STAND_POINT;

  function resolveShot(mx, my, targets) {
    const HEAD_R = 15, BODY_R = 38;
    let best = null, bestD = Infinity;
    for (const t of targets) {
      if (!t.exposed && !t.alwaysTargetable) continue;
      if (t.dead || t.dying) continue;
      const sx = t.screenX, sy = t.screenY, scale = t.scale || 1;
      const headOffset = (t.fullyExposed ? 40 : 34) * scale;
      const headX = sx, headY = sy - headOffset;
      const dHead = Math.hypot(mx - headX, my - headY);
      const dBody = Math.hypot(mx - sx, my - (sy - headOffset * 0.4));
      if (dHead <= HEAD_R * scale && dHead < bestD) { best = { enemy: t, zone: 'head' }; bestD = dHead; }
      else if (dBody <= BODY_R * scale && dBody < bestD) {
        const zone = (t.armored && !t.armorBroken) ? 'armor' : 'body';
        best = { enemy: t, zone }; bestD = dBody;
      }
    }
    return best;
  }
  global.resolveShot = resolveShot;

  // ================= HUD =================
  const HUD = {
    updateHealth(player) {
      const el = document.getElementById('healthFill');
      if (el) el.style.width = Math.max(0, player.health) + '%';
    },
    updateLives(player) {
      const el = document.getElementById('livesIcons');
      if (!el) return;
      el.innerHTML = '';
      for (let i = 0; i < player.lives; i++) { const d = document.createElement('div'); d.className = 'lifeIcon'; el.appendChild(d); }
    },
    updateWeaponHud(player) {
      const w = WEAPONS[player.currentWeapon];
      const nameEl = document.getElementById('weaponName'); if (nameEl) nameEl.textContent = w.name;
      const ammoEl = document.getElementById('ammoCount');
      if (ammoEl) {
        const a = player.ammo[player.currentWeapon];
        ammoEl.textContent = (a === Infinity) ? '∞' : Math.max(0, Math.round(a));
      }
    },
    flashWeaponName(text, duration = 1.2) {
      const el = document.getElementById('weaponFlash');
      if (!el) return;
      el.textContent = text; el.classList.add('show');
      clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), duration * 1000);
    },
    updateStealth(player) {
      const wrap = document.getElementById('stealthWrap'); const fill = document.getElementById('stealthFill');
      if (wrap) wrap.style.display = 'block';
      if (fill) fill.style.width = Math.max(0, player.stealth) + '%';
    },
    hideStealth() { const wrap = document.getElementById('stealthWrap'); if (wrap) wrap.style.display = 'none'; },
    updateWaveInfo(text) { const el = document.getElementById('waveInfo'); if (el) el.textContent = text || ''; },
    showBossBars(bosses) {
      const wrap = document.getElementById('bossBarsWrap'); if (!wrap) return;
      wrap.innerHTML = '';
      for (const b of bosses) {
        const row = document.createElement('div'); row.className = 'bossBarRow';
        const name = document.createElement('div'); name.className = 'bossBarName'; name.textContent = b.name;
        const track = document.createElement('div'); track.className = 'bossBarTrack'; track.id = 'bossTrack_' + b.id;
        const segs = b.segments || 1;
        for (let i = 0; i < segs; i++) { const s = document.createElement('div'); s.className = 'bossBarSeg'; track.appendChild(s); }
        row.appendChild(name); row.appendChild(track); wrap.appendChild(row);
      }
    },
    updateBossBars(bosses) {
      for (const b of bosses) {
        const track = document.getElementById('bossTrack_' + b.id); if (!track) continue;
        const segs = track.children; const segCount = segs.length;
        const pct = Math.max(0, b.hp / b.maxHp);
        const filledSegs = Math.round(pct * segCount);
        for (let i = 0; i < segCount; i++) {
          segs[segCount - 1 - i].classList.toggle('filled', i < filledSegs);
        }
      }
    },
    clearBossBars() { const wrap = document.getElementById('bossBarsWrap'); if (wrap) wrap.innerHTML = ''; },
    showTelegraph(text, duration = 1.0) {
      const el = document.getElementById('telegraphWarning'); if (!el) return;
      el.textContent = text; el.classList.add('show');
      clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), duration * 1000);
    },
    showQte(text) { const el = document.getElementById('qtePrompt'); if (!el) return; if (text) { el.textContent = text; el.classList.add('show'); } else { el.classList.remove('show'); } },
    updateKeybar(keys) {
      const el = document.getElementById('keybar'); if (!el) return;
      el.innerHTML = '';
      for (const k of keys) {
        const d = document.createElement('div');
        d.className = 'keyIcon' + (k.danger ? ' danger' : '') + (k.pressed ? ' pressed' : '');
        d.textContent = k.label; el.appendChild(d);
      }
    },
    clearKeybar() { const el = document.getElementById('keybar'); if (el) el.innerHTML = ''; },
    showStageTitle(sub, main, duration = 2.5) {
      const wrap = document.getElementById('stageTitle'); const subEl = document.getElementById('stageTitleSub'); const mainEl = document.getElementById('stageTitleMain');
      if (!wrap) return;
      subEl.textContent = sub || ''; mainEl.textContent = main || '';
      wrap.classList.add('show');
      clearTimeout(wrap._t); wrap._t = setTimeout(() => wrap.classList.remove('show'), duration * 1000);
    },
    // ---- NEW: cover status label ----
    updateCoverStatus(exposed, allowed) {
      const el = document.getElementById('coverStatus'); if (!el) return;
      if (!allowed) { el.style.display = 'none'; return; }
      el.style.display = 'block';
      el.textContent = exposed
        ? 'EXPOSED — FIRING'
        : 'IN COVER — HOLD ' + allowed.map(k => k.toUpperCase()).join('/') + ' TO PEEK';
      el.classList.toggle('exposed', exposed);
      el.classList.toggle('inCover', !exposed);
    },
    hideCoverStatus() { const el = document.getElementById('coverStatus'); if (el) el.style.display = 'none'; },
  };
  global.HUD = HUD;

  Bus.on('hud:flashWeaponName', (d) => HUD.flashWeaponName(d.text, d.duration));

  // ================= Enemy instance factory =================
  let ENEMY_UID = 0;
  function spawnEnemyInstance(type, spawnSpec) {
    const palette = ENEMY_PALETTES[type] || ENEMY_PALETTES.soldier;
    const headwear = ENEMY_HEADWEAR[type] || 'cap';
    const face = ENEMY_FACE[type] || 'sunglasses';
    const rig = P3.buildHumanoidRig(palette, { headwear, face });
    const pose = new P3.PoseController(rig);
    const def = ENEMY_TYPES[type] || ENEMY_TYPES.soldier;
    return {
      id: ++ENEMY_UID, type, rig, pose,
      hp: def.hp, maxHp: def.hp, def,
      phase: 'entering', timer: 0,
      slot: spawnSpec.slot || { x: 480, y: 420 },
      slotIndex: (spawnSpec.slotIndex !== undefined) ? spawnSpec.slotIndex : -1,
      entrance: spawnSpec.entrance || 'popup',
      runFrom: spawnSpec.runFrom,
      screenX: spawnSpec.slot ? spawnSpec.slot.x : 480,
      screenY: spawnSpec.slot ? spawnSpec.slot.y : 420,
      scale: CLOSE_RANGE_SCALE, exposed: false, fullyExposed: false,
      armored: !!def.armored, armorBroken: false,
      dead: false, dying: false, alwaysTargetable: false,
    };
  }
  global.spawnEnemyInstance = spawnEnemyInstance;

  // ================= Encounter Engine =================
  const ENEMY_BULLET_SPEED = 900;
  global.ENEMY_BULLET_SPEED = ENEMY_BULLET_SPEED;

  class EnemyBullet {
    constructor(start, target, damage, speed = ENEMY_BULLET_SPEED) {
      this.start = start; this.target = target; this.damage = damage;
      this.dist = Math.hypot(target.x - start.x, target.y - start.y);
      this.duration = Math.max(0.08, this.dist / speed);
      this.t = 0; this.done = false;
    }
    update(dt, player) {
      this.t += dt;
      if (this.t >= this.duration && !this.done) {
        this.done = true;
        if (player.exposed) {
          player.health -= this.damage;
          Bus.emit('hud:flashDamage', this.damage);
          global.Audio3.hurt();
          if (player.health <= 0) Bus.emit('playerLifeLost');
        }
      }
    }
  }
  global.EnemyBullet = EnemyBullet;

  class Encounter {
    constructor(cfg, player) {
      this.cfg = cfg; this.player = player;
      this.coverSlots = cfg.coverSlots || defaultCoverSlots();
      this.waves = cfg.waves || [];
      this.waveIdx = 0;
      this.enemies = [];
      this.bullets = [];
      this.kills = 0;
      this.totalToKill = cfg.waves.reduce((s, w) => s + w.enemies.length, 0);
      this.finished = false;
      // NEW: fixed peek pattern for this cover point, locked in once at creation.
      this.allowedAngles = cfg.allowedAngles || randomCoverAngles();
      this._spawnWave(0);
    }
    _pickFreeSlotIndex() {
      const busy = new Set(this.enemies.filter(e => !e.dead).map(e => e.slotIndex));
      for (let i = 0; i < this.coverSlots.length; i++) {
        if (!busy.has(i)) return i;
      }
      return Math.floor(Math.random() * this.coverSlots.length);
    }
    _spawnWave(idx) {
      const wave = this.waves[idx]; if (!wave) return;
      wave.enemies.forEach((spec) => {
        const slotIdx = this._pickFreeSlotIndex();
        const base = this.coverSlots[slotIdx];
        const slot = { x: base.x + (Math.random() * 24 - 12), y: base.y };
        const inst = spawnEnemyInstance(spec.type, { slot, slotIndex: slotIdx, entrance: spec.entrance, runFrom: spec.runFrom });
        inst.entranceStartY = slot.y;
        if (spec.entrance === 'dropFromAbove') inst.screenY = slot.y - 260;
        if (spec.entrance === 'runIn') inst.screenX = spec.runFrom === 'left' ? -340 : 1300;
        this.enemies.push(inst);
      });
      HUD.updateWaveInfo(`ENEMIES: ${this.totalToKill - this.kills} REMAINING`);
    }
    _checkWaveTrigger() {
      for (let i = this.waveIdx + 1; i < this.waves.length; i++) {
        const w = this.waves[i];
        if (w.afterKills !== undefined && this.kills >= w.afterKills && i === this.waveIdx + 1) {
          this.waveIdx = i; this._spawnWave(i);
        }
      }
    }
    update(dt) {
      for (const e of this.enemies) this._updateEnemy(e, dt);
      for (const b of this.bullets) b.update(dt, this.player);
      this.bullets = this.bullets.filter(b => !b.done);
      this.enemies = this.enemies.filter(e => !(e.dead && e.timer > 1.0));
      HUD.updateWaveInfo(`ENEMIES: ${this.totalToKill - this.kills} REMAINING`);
      if (this.kills >= this.totalToKill && this.enemies.every(e => e.dead)) this.finished = true;
    }
    _updateEnemy(e, dt) {
      e.timer += dt;
      switch (e.phase) {
        case 'entering': {
          const dur = e.entrance === 'dropFromAbove' ? 0.5 : e.entrance === 'runIn' ? 0.6 : 0.3;
          const f = Math.min(1, e.timer / dur);
          if (e.entrance === 'dropFromAbove') e.screenY = (e.entranceStartY - 260) + 260 * f;
          else if (e.entrance === 'runIn') { const fromX = e.runFrom === 'left' ? -340 : 1300; e.screenX = fromX + (e.slot.x - fromX) * f; e.screenY = e.slot.y; }
          else { e.screenX = e.slot.x; e.screenY = e.slot.y; }
          e.pose.setState('walk'); e.pose.update(dt);
          if (f >= 1) { e.phase = 'hidden'; e.timer = 0; e.screenX = e.slot.x; e.screenY = e.slot.y; }
          break;
        }
        case 'hidden': {
          e.exposed = false; e.pose.setState('idle'); e.pose.update(dt);
          if (e.def.melee) { e.phase = 'exposed'; e.timer = 0; e.alwaysTargetable = true; break; }
          if (e.timer > (0.5 + Math.random() * 0.8)) { e.phase = 'exposed'; e.timer = 0; e.firedThisExpose = false; }
          break;
        }
        case 'repositioning': {
          e.exposed = false; e.pose.setState('walk'); e.pose.update(dt);
          if (e.timer > 0.7) { e.phase = 'hidden'; e.timer = 0; }
          break;
        }
        case 'exposed':
        case 'fullyExposed': {
          e.exposed = true; e.fullyExposed = (e.phase === 'fullyExposed');
          e.pose.setState('aim'); e.pose.update(dt);
          const fireDelay = e.def.fireDelayBase * (e.fullyExposed ? 0.75 : 1);
          const exposeDuration = e.def.exposeDurationBase * (e.fullyExposed ? 1.4 : 1);
          if (!e.def.melee && !e.firedThisExpose && e.timer > fireDelay) {
            e.firedThisExpose = true;
            const target = { x: PLAYER_STAND_POINT.x + (Math.random() * 40 - 20), y: PLAYER_STAND_POINT.y };
            this.bullets.push(new EnemyBullet({ x: e.screenX, y: e.screenY }, target, 10));
          }
          if (e.def.melee) {
            if (e.timer > 2.2) { this.player.health -= 20; Bus.emit('hud:flashDamage', 20); global.Audio3.hurt(); if (this.player.health <= 0) Bus.emit('playerLifeLost'); e.timer = 0; }
          } else if (e.timer > exposeDuration) {
            const roll = Math.random();
            e.timer = 0;
            if (roll < 0.45) e.phase = 'hidden';
            else if (roll < 0.75) e.phase = 'fullyExposed';
            else e.phase = 'repositioning';
          }
          break;
        }
        case 'dying': {
          e.pose.setState('death'); e.pose.update(dt); e.exposed = false;
          if (e.timer > 0.8) { e.phase = 'dead'; e.dead = true; e.timer = 0; }
          break;
        }
        case 'dead': break;
      }
    }
    registerHit(enemy, zone) {
      if (enemy.phase === 'dying' || enemy.phase === 'dead') return;
      if (zone === 'armor') { enemy.armorBroken = false; global.Audio3.armorClang(); HUD.showTelegraph('ARMORED — AIM LOWER!', 1.0); return; }
      let dmg = zone === 'head' ? enemy.hp : 1;
      if (enemy.def.instaKill) dmg = enemy.hp;
      enemy.hp -= dmg;
      global.Audio3.hit();
      if (enemy.hp <= 0) {
        enemy.phase = 'dying'; enemy.timer = 0; enemy.exposed = false;
        this.kills++;
        this.player.score += zone === 'head' ? enemy.def.headshotPoints : enemy.def.points;
        if (enemy.type === 'commander') Bus.emit('commanderAmmoDrop');
        this._checkWaveTrigger();
      }
    }
    getTargets() { return this.enemies.filter(e => !e.dead); }
  }
  global.Encounter = Encounter;

  function defaultCoverSlots() {
    return [
      { x: 120, y: 430 }, { x: 230, y: 420 }, { x: 340, y: 435 }, { x: 480, y: 410 },
      { x: 620, y: 435 }, { x: 730, y: 420 }, { x: 840, y: 430 },
      { x: 180, y: 385 }, { x: 350, y: 375 }, { x: 610, y: 375 }, { x: 780, y: 385 },
      { x: 480, y: 370 },
    ];
  }
  global.defaultCoverSlots = defaultCoverSlots;

  // ================= Boss Engine =================
  class BossFight {
    constructor(cfg, player, phaseKey = 'phase1') {
      this.cfg = cfg; this.player = player;
      this.hp = cfg.maxHp; this.maxHp = cfg.maxHp;
      this.phaseKey = phaseKey;
      this.phase2Triggered = false;
      this.palette = cfg.palette || ENEMY_PALETTES.commander;
      this.rig = P3.buildHumanoidRig(this.palette, { headwear: 'none', face: 'none', aimArm: cfg.aimArm || 'right' });
      this.pose = new P3.PoseController(this.rig);
      this.screenX = 480; this.screenY = 380;
      this.scale = 1.3 * CLOSE_RANGE_SCALE;
      this.exposed = true; this.alwaysTargetable = true;
      this.timer = 0; this.attackTimer = 0; this.attackCooldown = 1.5;
      this.bullets = []; this.dead = false; this.dying = false;
      this.mode = 'idle';
      this.leapTimer = 0;
      this.id = cfg.id; this.name = cfg.name || cfg.id;
      this.segments = cfg.segments || 1;
      this.weakpoints = cfg.weakpoints || null;
      this.minions = [];
      // NEW: player peek-angle restriction during this boss fight.
      // Default = all keys allowed (boss-specific restrictions arrive in Phase 3).
      this.allowedAngles = cfg.playerAllowedAngles || ['w', 'a', 'd'];
    }
    get activePhase() { return this.cfg[this.phaseKey] || this.cfg; }
    update(dt) {
      this.timer += dt; this.attackTimer += dt;
      if (this.dying) { this.pose.setState('death'); this.pose.update(dt); if (this.timer > 1.2) this.dead = true; return; }
      this.pose.setState(this.mode === 'attacking' ? 'aim' : 'idle'); this.pose.update(dt);

      if (this.cfg.movement === 'leap') {
        this.leapTimer += dt;
        const [a, b] = this.cfg.leapCooldown || [1.8, 3.0];
        if (this.leapTimer > (a + Math.random() * (b - a))) {
          this.leapTimer = 0;
          const spots = [180, 340, 620, 780];
          this.screenX = spots[Math.floor(Math.random() * spots.length)];
          this.vulnerableUntil = this.timer + (this.cfg.vulnerabilityWindowAfterLanding || 0);
        }
      } else {
        this.screenX = 480 + Math.sin(this.timer * 0.8) * 60;
      }

      if (!this.phase2Triggered && this.cfg.phase2At !== undefined && this.hp <= this.cfg.phase2At) {
        this.phase2Triggered = true; this.phaseKey = 'phase2';
        Bus.emit('bossPhase2', this.cfg);
        if (this.activePhase.onEnter && this.activePhase.onEnter.spawnMooks) {
          const spec = this.activePhase.onEnter.spawnMooks;
          this._spawnMooks(spec);
        }
      }

      if (this.attackTimer > this.attackCooldown && !this.dying) {
        this.attackTimer = 0; this.attackCooldown = 1.6 + Math.random() * 1.2;
        this._doAttack();
      }
      for (const b of this.bullets) b.update(dt, this.player);
      this.bullets = this.bullets.filter(b => !b.done);
      for (const m of this.minions) this._updateMinion(m, dt);
      this.minions = this.minions.filter(m => !(m.dead && m.timer > 1));
    }
    _spawnMooks(spec) {
      for (let i = 0; i < spec.count; i++) {
        const inst = spawnEnemyInstance('exosuitMook', { slot: { x: 160 + i * 220, y: 410 } });
        inst.screenY = -100; inst.spawnDelay = spec.staggered ? i * 1.0 : 0;
        inst.phase = 'minionDrop'; inst.timer = -inst.spawnDelay;
        this.minions.push(inst);
      }
    }
    _updateMinion(m, dt) {
      m.timer += dt;
      if (m.timer < 0) return;
      if (m.phase === 'minionDrop') {
        const f = Math.min(1, m.timer / 0.5);
        m.screenY = -100 + (m.slot.y + 100) * f;
        m.exposed = true; m.alwaysTargetable = true;
        m.pose.setState('walk'); m.pose.update(dt);
        if (f >= 1) { m.phase = 'rush'; m.timer = 0; }
      } else if (m.phase === 'rush') {
        m.pose.setState('walk'); m.pose.update(dt);
        if (m.timer > 2.0) {
          this.player.health -= 15; Bus.emit('hud:flashDamage', 15); global.Audio3.hurt();
          if (this.player.health <= 0) Bus.emit('playerLifeLost');
          m.timer = 0;
        }
      } else if (m.phase === 'dying') {
        m.pose.setState('death'); m.pose.update(dt);
        if (m.timer > 0.8) { m.dead = true; m.phase = 'dead'; }
      }
    }
    registerHitMinion(m, zone) {
      if (m.phase === 'dying' || m.phase === 'dead') return;
      m.hp -= zone === 'head' ? m.hp : 8;
      global.Audio3.hit();
      if (m.hp <= 0) { m.phase = 'dying'; m.timer = 0; m.exposed = false; this.player.score += 150; }
    }
    _doAttack() {
      const phase = this.activePhase;
      const atk = phase.meleeAttack || phase.rangedAttack;
      if (!atk) return;
      Bus.emit('bossTelegraph', { type: atk.telegraph || 'lethal', boss: this });
      global.Audio3.bossRoar();
      this.mode = 'attacking';
      setTimeout(() => { this.mode = 'idle'; }, 600);
      if (atk === phase.rangedAttack) {
        const shots = atk.shots || 1;
        for (let i = 0; i < shots; i++) {
          setTimeout(() => {
            if (this.dying) return;
            const target = { x: PLAYER_STAND_POINT.x + (Math.random() * 60 - 30), y: PLAYER_STAND_POINT.y };
            this.bullets.push(new EnemyBullet({ x: this.screenX, y: this.screenY }, target, 8));
          }, i * (atk.rate || 0.15) * 1000);
        }
      } else {
        setTimeout(() => {
          if (this.dying || !this.player.exposed) return;
          this.player.health -= 20; Bus.emit('hud:flashDamage', 20); global.Audio3.hurt();
          if (this.player.health <= 0) Bus.emit('playerLifeLost');
        }, (atk.windup || 0.5) * 1000);
      }
    }
    registerHit(zone, weapon) {
      if (this.dying) return;
      const dmgTable = this.activePhase.dmgTable || this.cfg.dmgTable || {};
      let dmg = dmgTable[weapon] !== undefined ? dmgTable[weapon] : 1;
      if (zone === 'head') dmg *= 1.5;
      if (this.vulnerableUntil && this.timer < this.vulnerableUntil) dmg *= 1.5;
      this.hp -= dmg;
      global.Audio3.hit();
      HUD.updateBossBars([this]);
      if (this.hp <= 0) {
        this.hp = 0; this.dying = true; this.timer = 0;
        Bus.emit('bossDefeated', this.cfg);
        if (this.cfg.onDeath) this.cfg.onDeath(this.player);
      }
    }
    getAllTargets() { const t = [this]; return t.concat(this.minions.filter(m => !m.dead)); }
  }
  global.BossFight = BossFight;

  // ================= Aerial Target System (shared by plane/turret defense) =================
  class AerialTargetSystem {
    constructor(opts = {}) {
      this.spawnRate = opts.spawnRate || 1.4;
      this.spawnTimer = 0;
      this.targets = [];
      this.palette = opts.palette || { body: '#664444', accent: '#332222', glass: '#ffaa77' };
      this.onLeak = opts.onLeak || (() => {});
      this.speed = opts.speed || 160;
    }
    update(dt) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = this.spawnRate * (0.7 + Math.random() * 0.6);
        const fromLeft = Math.random() < 0.5;
        this.targets.push({
          id: Math.random(), x: fromLeft ? -80 : 1040, y: 100 + Math.random() * 200,
          vx: fromLeft ? this.speed : -this.speed, hp: 2, dead: false, exposed: true, alwaysTargetable: true,
          scale: 0.8, screenX: 0, screenY: 0, mesh: P3.buildFighterPlaneMesh(this.palette), bank: 0,
        });
      }
      for (const t of this.targets) {
        t.x += t.vx * dt; t.screenX = t.x; t.screenY = t.y; t.bank = Math.sin(performance.now() / 300) * 0.1;
        if ((t.vx > 0 && t.x > 1040) || (t.vx < 0 && t.x < -80)) { t.dead = true; this.onLeak(); }
      }
      this.targets = this.targets.filter(t => !t.dead);
    }
    registerHit(target) {
      target.hp -= 1;
      global.Audio3.hit();
      if (target.hp <= 0) { target.dead = true; global.Audio3.explosion(); }
    }
    getTargets() { return this.targets; }
  }
  global.AerialTargetSystem = AerialTargetSystem;

  // ================= Stealth helpers =================
  function stealthDrainForShot(weaponKey) {
    const w = WEAPONS[weaponKey];
    if (w.silent) return 0;
    return (w.maxAmmo === Infinity) ? 12 : 8;
  }
  global.stealthDrainForShot = stealthDrainForShot;

})(window);
