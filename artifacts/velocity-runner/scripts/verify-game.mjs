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
const step = new Function(
  'game', 'now', 'inputRef', 'finishRef', 'LEVELS',
  'PLAYER_HEIGHT', 'PLAYER_WIDTH', 'ROLL_HEIGHT', 'WIDTH', 'HEIGHT',
  'terrainHeight', 'terrainSlope', 'supportingPlatform', app.slice(start, end),
);
const tick = (game, frame, inputs, levels = d.LEVELS, finish = () => {}) =>
  step(game, frame * 16.67, { current: { left: false, right: false, jump: false, roll: false, ...inputs } },
    { current: finish }, levels, d.PLAYER_HEIGHT, d.PLAYER_WIDTH, d.ROLL_HEIGHT, 1000, 560,
    d.terrainHeight, d.terrainSlope, d.supportingPlatform);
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

for (let stage = 0; stage < 6; stage++) {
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
  assert.equal(uppers.length, 4);
  assert.equal(lowers.length, 2);
  for (let section = 0; section < 2; section++) {
    const entry = level.platforms[section === 0 ? 0 : 3];
    const upper = uppers[section * 2];
    const lower = lowers[section];
    assert.ok(entry.top - upper.top >= 200, `Stage ${stage + 1}: upper route must be widely spaced above main.`);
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
      game = d.createGame(stage);
      game.x = x; game.y = d.terrainHeight(entry, x) - 56; game.vx = level.speedLimit + 1.5; game.jumpQueued = true;
      for (let frame = 1; frame < 95; frame++) {
        tick(game, frame, { right: true, jump: frame === 1 }, clean);
        if (game.onGround && game.route === 'upper') { reached = true; break; }
      }
    }
    assert.ok(reached, `Stage ${stage + 1}, section ${section + 1}: upper route must be reachable via slope jump.`);
    reached = false;
    for (const speed of [3, 6, 8]) {
      game = d.createGame(stage);
      game.x = entry.end - 35; game.y = d.terrainHeight(entry, game.x) - 56; game.vx = speed;
      for (let frame = 1; frame < 120; frame++) {
        tick(game, frame, { right: true }, clean);
        if (game.onGround && game.route === 'lower') { reached = true; break; }
      }
      if (reached) break;
    }
    assert.ok(reached, `Stage ${stage + 1}, section ${section + 1}: lower route must catch a missed jump.`);
    game = d.createGame(stage);
    game.x = lower.end - 65; game.y = d.terrainHeight(lower, game.x) - 56;
    game.route = 'lower'; game.vx = 5; game.jumpQueued = true;
    let rejoined = false;
    for (let frame = 1; frame < 90; frame++) {
      tick(game, frame, { right: true, jump: frame === 1 }, clean);
      if (game.onGround && game.route === 'main') { rejoined = true; break; }
    }
    assert.ok(rejoined, `Stage ${stage + 1}, section ${section + 1}: low route must reconnect.`);
    const lastUpper = uppers[section * 2 + 1];
    game = d.createGame(stage);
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

for (let stage = 0; stage < 6; stage++) {
  let passed = false;
  strategies: for (const edgeAt of [10, 30, 60, 90]) for (const hazardAt of [30, 70, 110, 160]) {
    game = d.createGame(stage);
    let done = false;
    for (let frame = 1; frame < 3600 && !done; frame++) {
      const level = d.LEVELS[stage];
      const platform = d.supportingPlatform(level, game.x, game.y + (game.rolling ? 30 : 56));
      const jump = game.onGround && (level.hazards.some(h => h.x > game.x - 10 && h.x - game.x < hazardAt) ||
        (platform && platform.end < level.finishX && platform.end - game.x < edgeAt));
      game.jumpQueued = Boolean(jump);
      tick(game, frame, { right: true, jump }, d.LEVELS, () => { done = true; });
    }
    if (done) { passed = true; break strategies; }
  }
  assert.ok(passed, `Stage ${stage + 1} finish must be reachable with live hazards and springs.`);
  console.log(`PASS stage ${stage + 1}: finish reached with live hazards and springs`);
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
for (let stage = 0; stage < 6; stage++) {
  for (const progress of [0, .5, 1]) {
    for (const pose of [
      { vx: 0, onGround: true, rolling: false },
      { vx: 7, onGround: true, rolling: false },
      { vx: 7, onGround: true, rolling: true },
      { vx: -5, onGround: false, rolling: false },
    ]) {
      const sample = { ...d.createGame(stage), ...pose };
      sample.x = 92 + progress * (d.LEVELS[stage].finishX - 92);
      sample.camera = Math.max(0, sample.x - 250);
      sample.cameraY = pose.rolling ? 100 : 0;
      drawGameScene(context, sample, 1200, 'playing');
    }
  }
}
assert.ok(drawingCalls > 1000, 'Renderer should actually draw the scene.');
console.log('PASS all six art themes and skating/crouching/jumping poses at three camera positions');
