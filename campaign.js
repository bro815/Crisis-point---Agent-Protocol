// js/campaign.js
// Story data: dialogue, encounters, bosses, branch routes, special mission.
(function (global) {

  // ================= Boss Configs =================
  const BOSS_DRAVEN = {
    id: 'draven', name: 'COMMANDER DRAVEN', maxHp: 50,
    dmgTable: { handgun: 1, shotgun: 5 },
    rangedAttack: { type: 'pistol', shots: 2, rate: 0.3, telegraph: null },
    meleeAttack: null,
    onDeath: (player) => { grantWeapon(player, 'shotgun', 15); },
  };

  const BOSS_KORVEN = {
    id: 'korven', name: 'ACE KORVEN', maxHp: 100,
    dmgTable: { handgun: 1.5, shotgun: 5, heavyMG: 0.5, dualIngrams: 0.5 },
    rangedAttack: { type: 'pistol', shots: 3, rate: 0.2, telegraph: null },
    meleeAttack: { type: 'weaponThrow', telegraph: 'lethal', windup: 1.6 },
    onEnter: {},
    onDeath: (player) => {
      stripWeapon(player, 'heavyMG');
      grantWeapon(player, 'dualIngrams', 120);
    },
    specialAt50: { type: 'weaponThrow', lethal: true },
    grantsOnStart: (player) => { grantWeapon(player, 'heavyMG', 500); },
  };

  const BOSS_ARISTOV = {
    id: 'aristov', name: 'DR. ARISTOV "THE CHEMIST"', maxHp: 80, aimArm: 'left',
    dmgTable: { handgun: 2, shotgun: 6, dualIngrams: 0.6 },
    rangedAttack: { type: 'potshot', shots: 1, rate: 0.1, telegraph: null, dmg: 10 },
    meleeAttack: { type: 'acidVial', telegraph: 'lethal', windup: 1.2, dmg: 16, visual: 'acid' },
  };

  const BOSS_KADE_150 = {
    id: 'kade150', name: 'VIKTOR KADE', maxHp: 150,
    dmgTable: { handgun: 1, shotgun: 5, dualIngrams: 0.5 },
    rangedAttack: { type: 'pistol', shots: 3, rate: 0.2, telegraph: null },
    meleeAttack: { type: 'knifeLunge', telegraph: 'lethal', windup: 0.6 },
    segments: 5,
  };
  const BOSS_KADE_75 = {
    id: 'kade75', name: 'VIKTOR KADE', maxHp: 75, accuracyMod: 1.3,
    dmgTable: { handgun: 1, shotgun: 5, dualIngrams: 0.5 },
    rangedAttack: { type: 'pistol', shots: 4, rate: 0.15, telegraph: null },
    meleeAttack: { type: 'knifeLunge', telegraph: 'lethal', windup: 0.5 },
    segments: 3,
  };
  const BOSS_KADE_325 = {
    id: 'kade325', name: 'VIKTOR KADE', maxHp: 325, accuracyMod: 1.1,
    dmgTable: { handgun: 1, shotgun: 5, dualIngrams: 0.5 },
    rangedAttack: { type: 'pistol', shots: 3, rate: 0.2, telegraph: null },
    meleeAttack: { type: 'knifeLunge', telegraph: 'lethal', windup: 0.55 },
    segments: 7,
  };

  // Route C — unified two-phase exosuit final boss.
  const BOSS_KADE_EXOSUIT_FINAL = {
    id: 'kadeExosuitFinal', name: 'VIKTOR KADE — MOZ MK-II EXOSUIT', maxHp: 140,
    phase2At: 70, usesCover: false, movement: 'leap', leapSpots: 4,
    leapCooldown: [1.8, 3.0], vulnerabilityWindowAfterLanding: 0.8,
    palette: ENEMY_PALETTES.moz, segments: 6,
    phase1: {
      dmgTable: { handgun: 1.2, shotgun: 5, dualIngrams: 0.5 },
      rangedAttack: { type: 'handgunBurst', shots: 3, rate: 0.18, telegraph: null },
      meleeAttack: { type: 'knifeLunge', telegraph: 'lethal', windup: 0.5 },
    },
    phase2: {
      dmgTable: { handgun: 1.2, shotgun: 5, dualIngrams: 0.5 },
      rangedAttack: { type: 'ingramBurst', shots: 7, rate: 0.08, telegraph: null },
      meleeAttack: { type: 'knifeLunge', telegraph: 'lethal', windup: 0.45 },
      onEnter: { dialogue: true, spawnMooks: { type: 'exosuitMook', count: 4, hp: 40, staggered: true } },
    },
  };

  const BOSS_JOHN = {
    id: 'john', name: 'JOHN', maxHp: 200, phase2At: 100,
    dmgTable: { silenced: 3, shotgun: 6, heavyMG: 0.5 },
    rangedAttack: null,
    meleeAttack: { type: 'swordSwipe', telegraph: 'lethal', windup: 0.6, dmg: 30 },
    phase2Attacks: [
      { type: 'thrownSword', telegraph: 'lethal', dmg: 25 },
      { type: 'gunBash', telegraph: 'lethal', dmg: 20 },
      { type: 'crossover', telegraph: 'dodge', dmg: 28, dodgeKey: ' ' },
    ],
  };

  global.BOSS_DRAVEN = BOSS_DRAVEN;
  global.BOSS_KORVEN = BOSS_KORVEN;
  global.BOSS_ARISTOV = BOSS_ARISTOV;
  global.BOSS_KADE_150 = BOSS_KADE_150;
  global.BOSS_KADE_75 = BOSS_KADE_75;
  global.BOSS_KADE_325 = BOSS_KADE_325;
  global.BOSS_KADE_EXOSUIT_FINAL = BOSS_KADE_EXOSUIT_FINAL;
  global.BOSS_JOHN = BOSS_JOHN;

  // ================= Stage 1 Encounters (wave-driven, counts preserved) =================
  function wave(enemies, afterKills) { return { enemies, afterKills }; }

  const STAGE1_ENCOUNTERS = [
    { id: 'coverA', bg: 'Dockside Containers', waves: [wave(fixedEnemies('soldier', 'soldier', 'soldier', 'sharpshooter'))] },
    { id: 'coverB', bg: 'Loading Crane', waves: [
        wave(fixedEnemies('soldier', 'soldier', 'soldier', 'sharpshooter')),
        wave([{ type: 'meleeman', entrance: 'dropFromAbove' }, ...randomEnemies(5)], 3),
    ]},
    { id: 'coverC', bg: 'Warehouse Row', waves: [
        wave(randomEnemies(8)),
        wave(randomEnemies(12), 6),
    ]},
    { id: 'stairsTurn1', bg: 'Stairwell — Lower', waves: [wave(randomEnemies(6))] },
    { id: 'stairsAbove1', bg: 'Stairwell — Upper', waves: [wave(randomEnemies(7))] },
    { id: 'stairsTurn2', bg: 'Stairwell — Lower', waves: [wave(randomEnemies(6))] },
    { id: 'stairsAbove2', bg: 'Stairwell — Upper', waves: [wave(randomEnemies(7))] },
    { id: 'stairsTurn3', bg: 'Stairwell — Lower', waves: [wave(randomEnemies(6))] },
    { id: 'stairsAbove3', bg: 'Stairwell — Upper', waves: [wave(randomEnemies(7))] },
    { id: 'hangarPillar', bg: 'Hangar Pillars', waves: [
        wave(randomEnemies(10)),
        wave([
          { type: 'meleeman', entrance: 'dropFromAbove' }, { type: 'meleeman', entrance: 'dropFromAbove' },
          { type: 'meleeman', entrance: 'dropFromAbove' }, { type: 'meleeman', entrance: 'dropFromAbove' },
          { type: 'meleeman', entrance: 'dropFromAbove' },
          { type: 'commander', entrance: 'runIn', runFrom: 'left' },
          { type: 'sharpshooter', entrance: 'popup' }, { type: 'sharpshooter', entrance: 'popup' },
        ], 10),
    ]},
    { id: 'barrels', bg: 'Fuel Barrel Yard', waves: [
        wave(randomEnemies(14)),
        wave(randomEnemies(16), 14),
        wave(randomEnemies(10), 30),
    ]},
  ];
  global.STAGE1_ENCOUNTERS = STAGE1_ENCOUNTERS;

  // ================= Dialogue shorthand =================
  const D = (speaker, text, expr) => [speaker, text, expr || 'neutral'];

  // ================= Sequence Node builders =================
  function dlg(lines, bg) { return { type: 'dialogue', lines, bg }; }
  function title(sub, main) { return { type: 'stageTitle', sub, main }; }
  function encounter(cfg) { return { type: 'encounter', ...cfg }; }
  function boss(cfg, bg) { return { type: 'boss', cfg, bg }; }
  function qte(cfg) { return { type: 'qte', ...cfg }; }
  function defense(cfg) { return { type: 'defense', ...cfg }; }

  // ================= Campaign Sequence (Stage 1 -> Draven -> Korven -> Branch Select) =================
  const CAMPAIGN_SEQUENCE = [
    title('MISSION 01', 'DOCKSIDE INFILTRATION'),
    dlg([
      D('OVERWATCH', "Ghost, you're a go. Hostiles report says this whole dockyard is Draven's staging ground.", 'neutral'),
      D('GHOST', "Copy, Overwatch. Moving in. Let's make some noise.", 'smug'),
    ]),
    encounter(STAGE1_ENCOUNTERS[0]),
    encounter(STAGE1_ENCOUNTERS[1]),
    dlg([ D('OVERWATCH', "That crane crew won't be reporting in. Keep pushing toward the warehouse.", 'neutral') ]),
    encounter(STAGE1_ENCOUNTERS[2]),
    title('', 'STAIRWELL ASCENT'),
    encounter(STAGE1_ENCOUNTERS[3]),
    encounter(STAGE1_ENCOUNTERS[4]),
    encounter(STAGE1_ENCOUNTERS[5]),
    encounter(STAGE1_ENCOUNTERS[6]),
    encounter(STAGE1_ENCOUNTERS[7]),
    encounter(STAGE1_ENCOUNTERS[8]),
    dlg([ D('OVERWATCH', "You're closing in on the hangar. Draven knows you're coming — expect everything he's got.", 'angry') ]),
    encounter(STAGE1_ENCOUNTERS[9]),
    dlg([ D('GHOST', "That's the last of the welcoming committee. On to the fuel yard.", 'neutral') ]),
    encounter(STAGE1_ENCOUNTERS[10]),
    title('BOSS', 'COMMANDER DRAVEN'),
    dlg([
      D('DRAVEN', "You've cost me a lot of good men tonight, Agent.", 'angry'),
      D('GHOST', "Good is a strong word for what I just walked through.", 'smug'),
    ], 'Hangar Bay'),
    boss(BOSS_DRAVEN, 'Hangar Bay'),
    dlg([
      D('DRAVEN', "...You'll regret this. Korven's not going to be as polite as me.", 'hurt'),
      D('GHOST', "Picked up a shotgun off him. Guess he won't need it anymore.", 'smug'),
      D('OVERWATCH', "Nice work. Draven's dead. But that was just the gate guard — Korven's waiting at the inner compound.", 'neutral'),
    ]),
    title('MISSION 02', 'INNER COMPOUND'),
    dlg([
      D('KORVEN', "So you're the one making all this racket. Ace Korven. Try to keep up.", 'smug'),
    ], 'Inner Compound'),
    boss(BOSS_KORVEN, 'Inner Compound'),
    dlg([
      D('KORVEN', "Heavy gear's no good to me now... take it. Won't do you much good either, agent.", 'hurt'),
      D('OVERWATCH', "Korven's down. We stripped his heli gunship inventory — you've got dual Ingrams now, but that MG is toast.", 'neutral'),
      D('GHOST', "Noted. What's next?", 'neutral'),
      D('OVERWATCH', "Three ways into the main facility. Your call, Ghost.", 'neutral'),
    ]),
    { type: 'branchChoice' },
  ];
  global.CAMPAIGN_SEQUENCE = CAMPAIGN_SEQUENCE;

  // ================= Heli QTE + Defense configs =================
  const HELI_QTE_CFG = { markers: 9, duration: 6.0, keys: ['w', 'a', 's', 'd'], perMarker: 0.65 };
  const PLANE_DEFENSE_CFG = { duration: 30, leftEngine: 90, rightEngine: 85, scriptedEnd: true };
  const TURRET_DEFENSE_CFG = { duration: 25, scriptedEnd: false };
  global.HELI_QTE_CFG = HELI_QTE_CFG;
  global.PLANE_DEFENSE_CFG = PLANE_DEFENSE_CFG;
  global.TURRET_DEFENSE_CFG = TURRET_DEFENSE_CFG;

  // ================= Branch Routes =================
  const BRANCH_ROUTES = {
    A: [
      title('ROUTE A', 'FRONTAL ASSAULT'),
      dlg([
        D('OVERWATCH', "Route A is a straight line through Aristov's chemical wing. No finesse option here, Ghost.", 'neutral'),
        D('GHOST', "Finesse was never really my thing.", 'smug'),
      ]),
      dlg([
        D('ARISTOV', "Ah, a volunteer! Do you know how long I've waited for someone to test the FULL dose of Pale Horse?", 'smug'),
        D('GHOST', "Pale what now?", 'surprised'),
        D('ARISTOV', "Pale Horse! My compliance compound. One whiff and you'll be helping me carry boxes and thanking me for the privilege. Mostly it's for... difficult clients. And difficult agents.", 'smug'),
        D('GHOST', "I'll pass, thanks.", 'angry'),
      ], 'Chemical Wing'),
      boss(BOSS_ARISTOV, 'Chemical Wing'),
      dlg([ D('ARISTOV', "Ugh — fine! FINE! Tell Kade I said he owes me a new coat!", 'hurt') ]),
      title('', 'HELICOPTER PURSUIT'),
      qte(HELI_QTE_CFG),
      title('BOSS', 'VIKTOR KADE'),
      dlg([
        D('KADE', "Draven, Korven, now Aristov. You're an expensive problem, Agent.", 'angry'),
      ]),
      boss(BOSS_KADE_150, 'Rooftop'),
      dlg([ D('KADE', "You're not done with me yet.", 'hurt') ]),
      title('', 'MECH BAY'),
      qte({ markers: 6, duration: 5.0, keys: ['w', 'a', 's', 'd'], perMarker: 0.7, context: 'mechEscape' }),
      dlg([ D('KADE', "Let's finish this, Agent.", 'angry') ]),
      boss(BOSS_KADE_75, 'Mech Bay'),
      { type: 'end', title: 'ROUTE A COMPLETE' },
    ],
    B: [
      title('ROUTE B', 'EXTENDED SIEGE'),
      dlg([
        D('OVERWATCH', "Route B takes you through the whole east wing. It's longer, Ghost, but Kade won't have backup waiting.", 'neutral'),
      ]),
      title('BOSS', 'VIKTOR KADE'),
      dlg([ D('KADE', "You picked the long way. Smart. Won't save you.", 'smug') ]),
      boss(BOSS_KADE_325, 'East Wing Atrium'),
      { type: 'end', title: 'ROUTE B COMPLETE' },
    ],
    C: [
      title('ROUTE C', 'SIDE ENTRANCE'),
      dlg([
        D('OVERWATCH', "Route C is the quiet way in. Should be lighter resistance, Ghost — but Kade's final line of defense is still waiting.", 'neutral'),
      ]),
      title('BOSS', 'VIKTOR KADE'),
      dlg([
        D('KADE', "You picked the side door. Cute. Doesn't matter — say hello to the MOZ MK-II.", 'smug'),
        D('GHOST', "That a new cologne?", 'smug'),
        D('KADE', "It's an exosuit, you idiot.", 'angry'),
      ], 'Side Loading Bay'),
      boss(BOSS_KADE_EXOSUIT_FINAL, 'Side Loading Bay'),
      { type: 'end', title: 'ROUTE C COMPLETE' },
    ],
  };
  global.BRANCH_ROUTES = BRANCH_ROUTES;

  // ================= Special Mission: John's Illegals =================
  const SPECIAL_MISSION_SEQUENCE = [
    dlg([
      D('OVERWATCH', "This one's off the books, Ghost. 'John's Illegals' — black-market arms storefront. No backup, no noise.", 'neutral'),
      D('GHOST', "Define 'no noise.'", 'neutral'),
      D('OVERWATCH', "Silenced only. Anything louder and the whole building knows you're there.", 'angry'),
    ]),
    { type: 'weaponSelect' },
    title('STEALTH MISSION', 'ENTRANCE HALL'),
    encounter({ id: 'entranceHall', bg: 'Entrance Hall', waves: [wave(fixedEnemies('soldier', 'soldier'))] }),
    title('', 'GUARD ROOM'),
    encounter({ id: 'guardRoom', bg: 'Guard Room', waves: [wave(fixedEnemies('soldier', 'sharpshooter', 'soldier'))] }),
    title('', 'ARMORY CORRIDOR'),
    encounter({ id: 'armoryCorridor', bg: 'Armory Corridor', waves: [wave(fixedEnemies('soldier', 'soldier', 'machinegunner'))] }),
    title('', 'UPPER LANDING'),
    encounter({ id: 'upperLanding', bg: 'Upper Landing', waves: [wave(fixedEnemies('soldier', 'sharpshooter'))] }),
    dlg([
      D('JOHN', "Well now. Didn't think anyone would make it this far without tripping an alarm.", 'surprised'),
      D('GHOST', "Your inventory's looking a little light. I helped myself on the way up.", 'smug'),
      D('JOHN', "Funny. Won't matter in a minute.", 'angry'),
    ], 'Penthouse Office'),
    boss(BOSS_JOHN, 'Penthouse Office'),
    dlg([
      D('JOHN', "...This wasn't supposed to go like this.", 'sad'),
      D('OVERWATCH', "John's Illegals is finished, Ghost. Good work.", 'neutral'),
    ]),
    { type: 'end', title: "ILLEGALS DISMANTLED" },
  ];
  global.SPECIAL_MISSION_SEQUENCE = SPECIAL_MISSION_SEQUENCE;

})(window);
