import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

// Exercise the actual animation-loop physics, rather than a second implementation.
const dataSource = readFileSync(new URL('../src/game-data.ts', import.meta.url), 'utf8');
const dataJs = ts.transpile(dataSource, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 });
const d = await import(`data:text/javascript;base64,${Buffer.from(dataJs).toString('base64')}`);
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('        const level = LEVELS[game.levelIndex];', app.indexOf('const render ='));
const end = app.indexOf('        if (now - lastHudAt', start);
assert.ok(start > 0 && end > start, 'Game loop moved; update the verification harness.');
const loopBody = ts.transpile(app.slice(start, end), { target: ts.ScriptTarget.ES2022 });
const step = new Function(
  'game', 'now', 'inputRef', 'finishRef', 'gameOverRef', 'LEVELS',
  'PLAYER_HEIGHT', 'PLAYER_WIDTH', 'ROLL_HEIGHT', 'PARCELS_PER_LIFE', 'WIDTH', 'HEIGHT',
  'terrainHeight', 'terrainSlope', 'supportingPlatform', 'railHeight', 'railSlope',
  'boostThreshold', 'boostHoldDurationMs', 'actFinishX',
  loopBody,
);
const tick = (game, frame, inputs, levels = d.LEVELS, finish = () => {}, gameOver = () => {}) =>
  step(game, frame * 16.67, { current: { left: false, right: false, jump: false, roll: false, trick: false, ...inputs } },
    { current: finish }, { current: gameOver }, levels,
    d.PLAYER_HEIGHT, d.PLAYER_WIDTH, d.ROLL_HEIGHT, d.PARCELS_PER_LIFE, 1000, 560,
     d.terrainHeight, d.terrainSlope, d.supportingPlatform, d.railHeight, d.railSlope,
     d.boostThreshold, d.boostHoldDurationMs, d.actFinishX);
const clean = structuredClone(d.LEVELS);
for (const level of clean) { level.hazards = []; level.springPads = []; }

let game = d.createGame();
tick(game, 1, { right: true, roll: true }, clean);
assert.equal(game.vx, 0, 'Holding Down must not create speed on flat ground.');
assert.equal(game.rolling, true);
assert.equal(game.y + d.ROLL_HEIGHT, 438, 'Crouching preserves skate contact.');
tick(game, 2, {}, clean);
assert.equal(game.rolling, false);
assert.equal(game.y + d.PLAYER_HEIGHT, 438, 'Releasing Down stands up without sinking.');
game = d.createGame();
game.vx = 6;
tick(game, 1, { roll: true, right: true }, clean);
assert.ok(game.vx < 6 && game.vx > 5.9, 'Crouching conserves speed without an impulse.');
const speedOnSlope = (fraction) => {
  const g = d.createGame();
  const platform = clean[0].platforms[0];
  g.x = platform.end * fraction;
  g.y = d.terrainHeight(platform, g.x) - d.PLAYER_HEIGHT;
  g.vx = 5;
  tick(g, 1, { roll: true }, clean);
  return g.vx;
};
assert.ok(speedOnSlope(.32) > 5 && speedOnSlope(.55) < 5, 'Slopes drive tuck momentum.');
assert.equal(d.supportingPlatform(clean[1], 608, 438), undefined,
  'An overhead track cannot become support merely by being closest.');
console.log('PASS held crouch, release, slope momentum, and no overhead snapping');

// Verify Stage 4 is snowy Twinkle Frost.
assert.equal(d.LEVELS[3].theme, 'snow-twinkle');
assert.equal(d.LEVELS[3].hazardKind, 'icicle');
assert.deepEqual(d.LEVELS.map(level => level.title), [
  'Starlight Cityscape', 'Ribbon Rush', 'Outcast Forest', 'Shimmering Frost',
  'Dastardly Dunes', 'Soaring Skyway', 'Airborne Armada', 'Cybernetic Circuit', 'Prismatic Palace',
]);
assert.equal(d.LEVELS[4].theme, 'desert-oasis');
assert.equal(d.LEVELS[5].theme, 'levitated-ruin');
assert.equal(d.LEVELS[6].theme, 'airship-fortress');
assert.ok(d.LEVELS[5].enemies.length >= 5, 'Levitated Ruin must have multiple gargoyles.');
assert.equal(d.LEVELS.slice(0, 4).some(level => level.enemies.length > 0), false);
for (const level of d.LEVELS) {
  assert.equal(level.checkpoints.length, 2, `${level.title} must have one checkpoint per act.`);
  assert.ok(level.actSplitX > level.platforms[0].start && level.actSplitX < level.finishX);
  assert.ok(level.checkpoints[0] < level.actSplitX, `${level.title} Act 1 checkpoint must be before the act split.`);
  assert.ok(level.checkpoints[1] > level.actSplitX && level.checkpoints[1] < level.finishX,
    `${level.title} Act 2 checkpoint must be after the act split.`);
  assert.equal(d.actFinishX(level, 0), level.actSplitX, `${level.title} Act 1 must end at the act split.`);
  assert.equal(d.actFinishX(level, 1), level.finishX, `${level.title} Act 2 must reach the level finish.`);
}
assert.deepEqual(d.nextActPosition(0, 0), { levelIndex: 0, actIndex: 1 });
assert.deepEqual(d.nextActPosition(0, 1), { levelIndex: 1, actIndex: 0 });
assert.equal(d.nextActPosition(d.LEVELS.length - 1, 1), null);
assert.match(app, /if \(statusRef\.current === 'gameover'\) \{\s*startRun\(0\)/,
  'Retrying after Game Over must restart Level 1.');
for (let stage = 0; stage < d.LEVELS.length; stage++) {
  const level = d.LEVELS[stage];
  const actTwo = d.createGame(stage, 0, 0, 3, 0, 0, 1);
  assert.equal(actTwo.actIndex, 1);
  assert.equal(actTwo.x, level.actSplitX, `${level.title} Act 2 must begin at its checkpoint.`);
  assert.equal(actTwo.checkpoint, level.actSplitX, 'Act 2 begins with its own start as the fallback respawn point.');
  assert.ok(actTwo.coins.every(coin => coin.x >= level.actSplitX), 'Act 2 must not respawn Act 1 parcels.');
}
const checkpointLevels = structuredClone(d.LEVELS);
for (const level of checkpointLevels) { level.hazards = []; level.springPads = []; }
for (const actIndex of [0, 1]) {
  const level = checkpointLevels[0];
  game = d.createGame(0, 0, 0, 3, 0, 0, actIndex);
  const checkpointX = level.checkpoints[actIndex];
  const platform = level.platforms.find(p => !p.route && checkpointX >= p.start && checkpointX <= p.end);
  assert.ok(platform, 'Each checkpoint must sit on a main-route platform.');
  game.x = checkpointX - 15;
  game.y = d.terrainHeight(platform, game.x) - d.PLAYER_HEIGHT;
  game.vx = 5;
  game.onGround = true;
  tick(game, 1, { right: true }, checkpointLevels);
  assert.equal(game.checkpoint, checkpointX, `Act ${actIndex + 1} must activate its own checkpoint.`);
}
const timedNextAct = d.createGame(0, 500, 45, 3, 20, 20, 1);
assert.equal(timedNextAct.elapsed, 45, 'Campaign time should remain cumulative for the overall record.');
assert.equal(timedNextAct.actElapsed, 0, 'The act timer must start from zero in every act.');
assert.match(app, /time: g\.actElapsed/, 'The visible timer must use the per-act timer.');
const gradeResults = [
  d.calculateActScore(0, 100, 2, 0).rank,
  d.calculateActScore(60, 100, 1, 0).rank,
  d.calculateActScore(90, 100, 0, 0).rank,
  d.calculateActScore(120, 60, 0, 0).rank,
  d.calculateActScore(180, 55, 0, 0).rank,
  d.calculateActScore(300, 0, 0, 0).rank,
];
assert.deepEqual(gradeResults, ['S', 'A', 'B', 'C', 'D', 'E']);
const scoreBreakdown = d.calculateActScore(45, 25, 3, 8);
assert.equal(scoreBreakdown.timePoints, 4100);
assert.equal(scoreBreakdown.parcelPoints, 1000);
assert.equal(scoreBreakdown.trickPoints, 900);
assert.equal(scoreBreakdown.boostPoints, 800);
assert.equal(scoreBreakdown.total, 6800, 'Act rank total must include all four requested inputs.');
console.log('PASS 9 levels with 2 acts, one checkpoint and timer per act, and all six ranks');

// Verify 3 starting lives, 100 Star Parcels = 1UP, and 5-parcel drop on hazard hit.
game = d.createGame(0);
assert.equal(game.lives, 3, 'Must start with 3 lives.');
game.parcels = 99;
game.lifeProgress = 99;
const firstCoin = game.coins[0];
game.x = firstCoin.x;
game.y = firstCoin.y - 19;
tick(game, 1, {}, clean);
assert.equal(game.lives, 4, 'Collecting the 100th Star Parcel must award a 1UP.');
assert.equal(game.lifeProgress, 0);
assert.equal(game.parcels, 0, 'The 1UP threshold must use and spend currently held Star Parcels.');

// Hit by spike with >= 5 Star Parcels loses all Star Parcels and drops 5 bouncing parcels.
game = d.createGame(0);
game.parcels = 18;
game.lifeProgress = 99;
const firstHazard = d.LEVELS[0].hazards[0];
const hazPlatform = d.LEVELS[0].platforms.find(p => !p.route && firstHazard.x >= p.start && firstHazard.x <= p.end);
game.x = firstHazard.x;
game.y = d.terrainHeight(hazPlatform, firstHazard.x) - d.PLAYER_HEIGHT;
tick(game, 1, {}, d.LEVELS);
assert.equal(game.parcels, 0, 'Hitting a hazard must lose all Star Parcels.');
assert.equal(game.lifeProgress, 0, 'Losing held Star Parcels must also reset extra-life progress.');
assert.equal(game.droppedParcels.length, 5, 'Hitting a hazard with >=5 parcels must drop 5 Star Parcels.');
assert.equal(game.lives, 3, 'Surviving a hit with Star Parcels must not cost a life.');
game.x = firstCoin.x;
game.y = firstCoin.y - 19;
game.vx = 0;
game.invulnerable = 90;
tick(game, 2, {}, d.LEVELS);
assert.equal(game.lives, 3, 'Lifetime parcels must not award an extra life after the held parcels were lost.');
assert.equal(game.parcels, 1);
assert.equal(game.lifeProgress, 1);

// Hit by spike with 0 Star Parcels costs 1 life and triggers Game Over at 0 lives.
game = d.createGame(0);
game.parcels = 0;
game.lives = 1;
game.x = firstHazard.x;
game.y = d.terrainHeight(hazPlatform, firstHazard.x) - d.PLAYER_HEIGHT;
let isGameOver = false;
tick(game, 1, {}, d.LEVELS, () => {}, () => { isGameOver = true; });
assert.equal(game.lives, 0);
assert.equal(isGameOver, true, 'Losing the last life must trigger Game Over.');

// Verify Boost Mode threshold and sustained-speed charge both scale with parcels.
const t0 = d.boostThreshold(d.LEVELS[0], 0);
const t50 = d.boostThreshold(d.LEVELS[0], 50);
const t100 = d.boostThreshold(d.LEVELS[0], 100);
assert.ok(t50 < t0 && t100 < t50, 'Boost threshold must lower as Star Parcels increase.');
const hold0 = d.boostHoldDurationMs(d.LEVELS[0], 0);
const hold50 = d.boostHoldDurationMs(d.LEVELS[0], 50);
const hold100 = d.boostHoldDurationMs(d.LEVELS[0], 100);
assert.ok(hold50 < hold0 && hold100 < hold50, 'More Star Parcels must shorten the sustained-speed charge.');
game = d.createGame(0);
game.parcels = 60;
const holdThreshold = d.boostThreshold(d.LEVELS[0], game.parcels) + 0.5;
const safeX = game.x;
const safePlatform = d.supportingPlatform(d.LEVELS[0], safeX, game.y + d.PLAYER_HEIGHT);
for (let frame = 1; frame <= 18; frame++) {
  game.x = safeX;
  game.y = d.terrainHeight(safePlatform, safeX) - d.PLAYER_HEIGHT;
  game.onGround = true;
  game.vx = holdThreshold;
  tick(game, frame, { right: true }, clean);
}
assert.equal(game.boostActive, false, 'A short burst over the speed threshold must not trigger Boost.');
assert.ok(game.boostChargeMs > 0, 'Sustained speed should build visible charge.');
game.vx = 0;
game.x = safeX;
game.y = d.terrainHeight(safePlatform, safeX) - d.PLAYER_HEIGHT;
game.onGround = true;
tick(game, 19, {}, clean);
assert.equal(game.boostChargeMs, 0, 'Dropping below threshold must reset the charge.');
for (let frame = 20; frame <= 95 && !game.boostActive; frame++) {
  game.x = safeX;
  game.y = d.terrainHeight(safePlatform, safeX) - d.PLAYER_HEIGHT;
  game.onGround = true;
  game.vx = holdThreshold;
  tick(game, frame, { right: true }, clean);
}
assert.equal(game.boostActive, true, 'Maintaining the parcel-scaled threshold must eventually activate Boost.');
assert.ok(game.boostDurationMs > 0, 'Time spent in Boost must be tracked for act scoring.');

// Verify Sonic Advance 3–style grind rails and Sonic Rush–style rail tricks.
const rail = d.LEVELS[0].rails[0];
assert.ok(rail, 'Stage 1 must have grind rails.');
game = d.createGame(0);
game.x = rail.start + 30;
game.y = d.railHeight(rail, game.x) - d.PLAYER_HEIGHT - 4;
game.onGround = false;
game.vy = 6;
tick(game, 1, { right: true }, clean);
assert.equal(game.railId, rail.id, 'Landing on a rail must attach to it.');
const preTrickSpeed = game.vx;
const preTrickParcels = game.parcels;
game.trickQueued = true;
tick(game, 2, { right: true, trick: true }, clean);
assert.equal(game.trickCombo, 1, 'Pressing Trick on a rail must execute a rail trick.');
assert.equal(game.railTricks, 1, 'Each successful rail trick must count toward the act rank.');
assert.ok(game.trickTimer > 0 && game.vx > preTrickSpeed && game.parcels >= preTrickParcels + 2,
  'Rail trick must animate, boost speed, and award Star Parcels.');
console.log('PASS snowy stage 4, 3 lives, 100-parcel 1UP, 5-parcel drop, rails + tricks, and parcel-scaled Boost Mode');

// Gargoyle enemies can be stomped or boost-defeated, and hurt the player on a side collision.
const ruin = d.LEVELS[5];
game = d.createGame(5);
let gargoyle = game.enemies[0];
let enemyPhase = 16.67 * gargoyle.speed + gargoyle.phase;
let enemyX = gargoyle.baseX + Math.sin(enemyPhase) * gargoyle.rangeX;
let enemyY = gargoyle.baseY + Math.sin(enemyPhase * 1.35) * gargoyle.ampY;
game.x = enemyX;
game.y = enemyY - d.PLAYER_HEIGHT - 3;
game.vy = 4;
game.onGround = false;
tick(game, 1, {}, d.LEVELS);
assert.equal(game.enemies[0].defeated, true, 'Landing on a gargoyle must defeat it.');
assert.ok(game.score >= 500, 'Defeating a gargoyle must award score.');

game = d.createGame(5);
gargoyle = game.enemies[0];
enemyPhase = 16.67 * gargoyle.speed + gargoyle.phase;
enemyX = gargoyle.baseX + Math.sin(enemyPhase) * gargoyle.rangeX;
enemyY = gargoyle.baseY + Math.sin(enemyPhase * 1.35) * gargoyle.ampY;
game.x = enemyX;
game.y = enemyY - 5;
game.onGround = false;
game.lives = 2;
tick(game, 1, {}, d.LEVELS);
assert.equal(game.enemies[0].defeated, false);
assert.equal(game.lives, 1, 'Side contact with a gargoyle must cause damage.');
console.log('PASS Levitated Ruin gargoyles patrol, can be stomped, and damage on contact');

for (let stage = 0; stage < d.LEVELS.length; stage++) {
  const fullLevel = d.LEVELS[stage];
  for (const hazard of fullLevel.hazards) {
    const platform = fullLevel.platforms.find(p => !p.route && hazard.x >= p.start && hazard.x <= p.end);
    assert.ok(platform && d.isFlatGround(platform, hazard.x, 22),
      `Stage ${stage + 1}: hazard at x=${hazard.x} must sit on flat ground.`);
  }
  for (const springX of fullLevel.springPads) {
    const platform = fullLevel.platforms.find(p => !p.route && springX >= p.start && springX <= p.end);
    assert.ok(platform && d.isFlatGround(platform, springX, 22),
      `Stage ${stage + 1}: spring at x=${springX} must sit on flat ground.`);
  }
  const level = clean[stage];
  const uppers = level.platforms.filter(p => p.route === 'upper');
  const lowers = level.platforms.filter(p => p.route === 'lower');
  const main = level.platforms.filter(p => !p.route);
  assert.equal(uppers.length, 4);
  assert.equal(lowers.length, 2);
  for (let section = 0; section < 2; section++) {
    const entryIndex = section === 0 ? 0 : 3;
    const entry = main[entryIndex];
    const upper = uppers[section * 2];
    const lower = lowers[section];
    assert.ok(entry.top - upper.top >= 230, `Stage ${stage + 1}: upper route must be harder to reach.`);
    const shortcutExit = main[Math.min(entryIndex + 3, main.length - 1)];
    assert.ok(uppers[section * 2 + 1].end >= shortcutExit.start &&
      uppers[section * 2 + 1].end < shortcutExit.end,
      `Stage ${stage + 1}: high route must skip extra main-route sections.`);
    assert.ok(lower.top - entry.top >= 240, `Stage ${stage + 1}: lower route must be widely spaced below main.`);
    // Flat-ground jump must NOT reach the upper route.
    const flatPeakRise = (level.jumpPower * level.jumpPower) / (2 * level.gravity);
    assert.ok(flatPeakRise < entry.top - upper.top - 30,
      `Stage ${stage + 1}: flat-ground jump (${flatPeakRise.toFixed(1)}) must not reach upper route (${entry.top - upper.top}).`);
    // Fast uphill slope jump MUST reach the upper route.
    let reached = false;
    const entryLen = entry.end - entry.start;
    for (let frac = .50; frac <= .76 && !reached; frac += .03) {
      const x = entry.start + entryLen * frac;
      if (d.terrainSlope(entry, x) >= -0.1) continue;
      game = d.createGame(stage, 0, 0, d.STARTING_LIVES, 0, 0, section === 0 ? 0 : 1);
      game.x = x; game.y = d.terrainHeight(entry, x) - 56; game.vx = level.speedLimit + 1.5; game.jumpQueued = true;
      for (let frame = 1; frame < 95; frame++) {
        tick(game, frame, { right: true, jump: frame === 1 }, clean);
        if (game.onGround && game.route === 'upper') { reached = true; break; }
      }
    }
    assert.ok(reached, `Stage ${stage + 1}, section ${section + 1}: upper route must be reachable via slope jump.`);
    reached = false;
    for (const speed of [3, 6, 8]) {
      game = d.createGame(stage, 0, 0, d.STARTING_LIVES, 0, 0, section === 0 ? 0 : 1);
      game.x = entry.end - 35; game.y = d.terrainHeight(entry, game.x) - 56; game.vx = speed;
      for (let frame = 1; frame < 120; frame++) {
        tick(game, frame, { right: true }, clean);
        if (game.onGround && game.route === 'lower') { reached = true; break; }
      }
      if (reached) break;
    }
    assert.ok(reached, `Stage ${stage + 1}, section ${section + 1}: lower route must catch a missed jump.`);
    game = d.createGame(stage, 0, 0, d.STARTING_LIVES, 0, 0, section === 0 ? 0 : 1);
    game.x = lower.end - 65; game.y = d.terrainHeight(lower, game.x) - 56;
    game.route = 'lower'; game.vx = 5; game.jumpQueued = true;
    let rejoined = false;
    for (let frame = 1; frame < 90; frame++) {
      tick(game, frame, { right: true, jump: frame === 1 }, clean);
      if (game.onGround && game.route === 'main') { rejoined = true; break; }
    }
    assert.ok(rejoined, `Stage ${stage + 1}, section ${section + 1}: low route must reconnect.`);
    const lastUpper = uppers[section * 2 + 1];
    game = d.createGame(stage, 0, 0, d.STARTING_LIVES, 0, 0, section === 0 ? 0 : 1);
    game.x = lastUpper.end - 25;
    game.y = d.terrainHeight(lastUpper, game.x) - 56;
    game.route = 'upper'; game.vx = 6;
    rejoined = false;
    for (let frame = 1; frame < 100; frame++) {
      tick(game, frame, { right: true }, clean);
      if (game.onGround && game.route === 'main') { rejoined = true; break; }
    }
    assert.ok(rejoined, `Stage ${stage + 1}, section ${section + 1}: high route must reconnect.`);
  }
  console.log(`PASS stage ${stage + 1}: flat-land hazards/springs, slope-jump high route, deep low route`);
}

for (let stage = 0; stage < d.LEVELS.length; stage++) {
  const level = d.LEVELS[stage];
  for (const actIndex of [0, 1]) {
    const targetFinish = d.actFinishX(level, actIndex);
    let passed = false;
    strategies: for (const edgeAt of [10, 30, 60, 90]) for (const hazardAt of [30, 70, 110, 160]) {
      game = d.createGame(stage, 0, 0, 3, 0, 0, actIndex);
      let done = false;
      for (let frame = 1; frame < 3600 && !done; frame++) {
        const platform = d.supportingPlatform(level, game.x, game.y + (game.rolling ? 30 : 56));
        const jump = game.onGround && (level.hazards.some(h => h.x > game.x - 10 && h.x - game.x < hazardAt && h.x < targetFinish) ||
          (platform && platform.end < targetFinish && platform.end - game.x < edgeAt));
        game.jumpQueued = Boolean(jump);
        tick(game, frame, { right: true, jump }, d.LEVELS, () => { done = true; });
      }
      if (done) { passed = true; break strategies; }
    }
    assert.ok(passed, `Level ${stage + 1} Act ${actIndex + 1} must finish with live hazards and springs.`);
    console.log(`PASS level ${stage + 1} act ${actIndex + 1}: finish reached with live hazards and springs`);
  }
}

// Smoke-test every theme and sprite pose without requiring a browser or GPU.
const artSource = readFileSync(new URL('../src/game-art.ts', import.meta.url), 'utf8');
const dataUrl = `data:text/javascript;base64,${Buffer.from(dataJs).toString('base64')}`;
const artJs = ts.transpile(artSource, { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 })
  .replace(/from ['"]\.\/game-data['"]/, `from ${JSON.stringify(dataUrl)}`);
const { drawGameScene } = await import(`data:text/javascript;base64,${Buffer.from(artJs).toString('base64')}`);
let drawingCalls = 0;
const context = new Proxy({}, {
  get(target, property) {
    if (property in target) return target[property];
    if (property === 'measureText') return text => ({ width: text.length * 8 });
    return (...args) => {
      drawingCalls++;
      for (const value of args) {
        if (typeof value === 'number') assert.ok(Number.isFinite(value), `Invalid ${String(property)} coordinate`);
      }
    };
  },
  set(target, property, value) { target[property] = value; return true; },
});
for (let stage = 0; stage < d.LEVELS.length; stage++) {
  for (const actIndex of [0, 1]) {
    for (const progress of [0, .5, 1]) {
      for (const pose of [
        { vx: 0, onGround: true, rolling: false },
        { vx: 7, onGround: true, rolling: false },
        { vx: 7, onGround: true, rolling: true },
        { vx: -5, onGround: false, rolling: false },
      ]) {
        const sample = { ...d.createGame(stage, 0, 0, 3, 0, 0, actIndex), ...pose };
        const level = d.LEVELS[stage];
        const startX = d.actStartX(level, actIndex);
        sample.x = startX + progress * (d.actFinishX(level, actIndex) - startX);
        sample.camera = Math.max(0, sample.x - 250);
        sample.cameraY = pose.rolling ? 100 : 0;
        drawGameScene(context, sample, 1200, 'playing');
      }
    }
  }
}
assert.ok(drawingCalls > 1000, 'Renderer should actually draw the scene.');
console.log('PASS all nine art themes, both acts, and skating/crouching/jumping poses at three camera positions');
