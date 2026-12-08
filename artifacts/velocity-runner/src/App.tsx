import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import {
  actFinishX,
  actStartX,
  boostHoldDurationMs,
  boostThreshold,
  calculateActScore,
  createGame as createLevelGame,
  LEVELS,
  nextActPosition,
  PARCELS_PER_LIFE,
  PLAYER_HEIGHT,
  PLAYER_WIDTH,
  railHeight,
  railSlope,
  ROLL_HEIGHT,
  STARTING_LIVES,
  terrainHeight,
  terrainSlope,
  supportingPlatform,
  type GameState,
  type Platform,
} from './game-data';
import { drawGameScene } from './game-art';

type RunStatus = 'ready' | 'playing' | 'paused' | 'stage-clear' | 'gameover' | 'won';
type Inputs = { left: boolean; right: boolean; jump: boolean; roll: boolean; trick: boolean };
type RecordData = { bestTime: number | null; bestScore: number };
type ActResult = ReturnType<typeof calculateActScore> & {
  timeSeconds: number;
  parcelsAtFinish: number;
  railTricks: number;
  boostSeconds: number;
};

const WIDTH = 1000;
const HEIGHT = 560;
const FINISH_X = 4830;
const STORAGE_KEY = 'starletter-six-stage-record-v1';
const platforms: Platform[] = [
  { start: 0, end: 760, top: 438 },
  { start: 850, end: 1480, top: 438 },
  { start: 1570, end: 2190, top: 438 },
  { start: 2290, end: 3010, top: 420 },
  { start: 3110, end: 3880, top: 438 },
  { start: 3980, end: 5050, top: 438 },
];
const coinLocations: [number, number][] = [
  [260, 382], [320, 365], [380, 382], [568, 360], [628, 342], [688, 360],
  [935, 380], [995, 350], [1055, 324], [1115, 350], [1175, 380],
  [1338, 355], [1398, 337], [1458, 355], [1648, 380], [1708, 347],
  [1768, 325], [1828, 347], [1888, 380], [2055, 365], [2115, 347],
  [2360, 362], [2420, 338], [2480, 315], [2540, 338], [2600, 362],
  [2790, 352], [2850, 328], [2910, 352], [3190, 380], [3250, 348],
  [3310, 326], [3370, 348], [3430, 380], [3600, 356], [3660, 338],
  [3720, 356], [4070, 380], [4130, 354], [4190, 332], [4250, 354],
  [4310, 380], [4490, 358], [4550, 338], [4610, 358],
];
const spikes = [625, 1360, 2040, 2860, 3470, 4260];
const springPads = [1120, 3230];
const rampZones = [1835, 3740];

function readRecord(): RecordData {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return { bestTime: null, bestScore: 0 };
    const parsed = JSON.parse(saved) as Partial<RecordData>;
    return {
      bestTime: typeof parsed.bestTime === 'number' ? parsed.bestTime : null,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
    };
  } catch {
    return { bestTime: null, bestScore: 0 };
  }
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}.${tenths}`;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number, alpha: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#fff8fb';
  ctx.beginPath();
  ctx.ellipse(x, y, 38 * scale, 12 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 22 * scale, y - 8 * scale, 23 * scale, 16 * scale, 0, 0, Math.PI * 2);
  ctx.ellipse(x + 48 * scale, y, 34 * scale, 11 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(194, 116, 166, .48)';
  ctx.lineWidth = 1.5 * scale;
  ctx.stroke();
  ctx.restore();
}

function drawWorld(ctx: CanvasRenderingContext2D, game: GameState, now: number, status: RunStatus) {
  const camera = game.camera;
  const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  sky.addColorStop(0, '#8ec9df');
  sky.addColorStop(.48, '#d9b9e2');
  sky.addColorStop(1, '#ffc6cf');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = 'rgba(255, 248, 206, .9)';
  ctx.beginPath();
  ctx.arc(794 - camera * .06, 108, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 249, 221, .7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(794 - camera * .06, 108, 54 + Math.sin(now * .0015) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 248, 215, .24)';
  ctx.beginPath();
  ctx.arc(794 - camera * .06, 108, 60, 0, Math.PI * 2);
  ctx.fill();

  // Tiny four-point shoujo glints drift through the high air.
  for (let i = 0; i < 17; i += 1) {
    const sx = ((i * 149 - camera * .11) % 1180 + 1180) % 1180 - 90;
    const sy = 35 + ((i * 61) % 210);
    const size = 2 + (i % 3) + Math.sin(now * .003 + i) * .7;
    ctx.globalAlpha = .4 + (Math.sin(now * .002 + i * 2) + 1) * .2;
    ctx.fillStyle = i % 3 === 0 ? '#fff5c9' : '#fff9ff';
    ctx.beginPath();
    ctx.moveTo(sx, sy - size * 2);
    ctx.lineTo(sx + size * .48, sy - size * .48);
    ctx.lineTo(sx + size * 2, sy);
    ctx.lineTo(sx + size * .48, sy + size * .48);
    ctx.lineTo(sx, sy + size * 2);
    ctx.lineTo(sx - size * .48, sy + size * .48);
    ctx.lineTo(sx - size * 2, sy);
    ctx.lineTo(sx - size * .48, sy - size * .48);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  for (let i = 0; i < 7; i += 1) {
    const x = ((i * 217 - camera * .18) % 1420 + 1420) % 1420 - 160;
    drawCloud(ctx, x, 105 + (i % 3) * 47, .72 + (i % 2) * .27, .66);
  }

  ctx.fillStyle = '#b78bc1';
  ctx.beginPath();
  ctx.moveTo(0, 393);
  for (let x = -30; x <= WIDTH + 50; x += 110) {
    const world = x + camera * .32;
    ctx.lineTo(x, 354 + Math.sin(world * .006) * 28 + Math.sin(world * .012) * 12);
  }
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d69bb8';
  ctx.beginPath();
  ctx.moveTo(0, 408);
  for (let x = -20; x <= WIDTH + 40; x += 95) {
    const world = x + camera * .48;
    ctx.lineTo(x, 392 + Math.sin(world * .009) * 16);
  }
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(0, HEIGHT);
  ctx.closePath();
  ctx.fill();

  // Floating garden-islands and tiny rooftop silhouettes drift behind the route.
  for (let i = 0; i < 5; i += 1) {
    const base = i * 285 + 115;
    const sx = ((base - camera * .25) % 1530 + 1530) % 1530 - 250;
    const sy = 290 + (i % 3) * 35;
    ctx.fillStyle = '#765f91';
    ctx.beginPath();
    ctx.moveTo(sx - 65, sy);
    ctx.quadraticCurveTo(sx, sy - 35, sx + 70, sy);
    ctx.lineTo(sx + 44, sy + 26);
    ctx.lineTo(sx + 24, sy + 63);
    ctx.lineTo(sx - 8, sy + 47);
    ctx.lineTo(sx - 37, sy + 59);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f6d8ef';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffdbeb';
    ctx.fillRect(sx - 19, sy + 18, 6, 13);
    ctx.fillRect(sx + 23, sy + 11, 5, 16);
    ctx.fillStyle = '#f9a6c8';
    ctx.beginPath();
    ctx.arc(sx - 27, sy - 8, 5, 0, Math.PI * 2);
    ctx.arc(sx + 34, sy - 13, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const platform of platforms) {
    const x = platform.start - camera;
    const width = platform.end - platform.start;
    if (x > WIDTH + 40 || x + width < -40) continue;
    ctx.fillStyle = '#67517f';
    ctx.beginPath();
    ctx.moveTo(x, platform.top);
    ctx.lineTo(x + width, platform.top);
    ctx.lineTo(x + width - 22, platform.top + 47);
    ctx.lineTo(x + width - 66, platform.top + 63);
    ctx.lineTo(x + 58, platform.top + 50);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#392f59';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#9b70a2';
    ctx.fillRect(x, platform.top + 8, width, 18);
    ctx.fillStyle = '#f5b4d0';
    ctx.fillRect(x, platform.top, width, 10);
    ctx.fillStyle = '#fff1f7';
    ctx.fillRect(x, platform.top, width, 2);
    for (let tile = 0; tile < Math.ceil(width / 76); tile += 1) {
      const tx = x + tile * 76 + 17;
      ctx.fillStyle = 'rgba(55, 38, 81, .3)';
      ctx.fillRect(tx, platform.top + 29 + (tile % 2) * 8, 13, 3);
    }
    // Jewel flowers and wind-swept leaves make every platform feel enchanted.
    for (let tuft = 0; tuft < Math.ceil(width / 210); tuft += 1) {
      const tx = x + tuft * 210 + 64;
      ctx.strokeStyle = '#5d9d87';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx, platform.top + 1);
      ctx.quadraticCurveTo(tx - 5, platform.top - 10, tx - 9, platform.top - 12);
      ctx.moveTo(tx + 2, platform.top + 1);
      ctx.quadraticCurveTo(tx + 8, platform.top - 8, tx + 10, platform.top - 10);
      ctx.stroke();
      ctx.fillStyle = '#ffeff7';
      ctx.beginPath();
      ctx.arc(tx + 1, platform.top - 13, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const xWorld of rampZones) {
    const x = xWorld - camera;
    if (x < -130 || x > WIDTH + 30) continue;
    const platform = platforms.find((item) => xWorld >= item.start && xWorld < item.end);
    if (!platform) continue;
    const ground = platform.top;
    ctx.fillStyle = '#e55d92';
    ctx.beginPath();
    ctx.moveTo(x, ground);
    ctx.lineTo(x + 125, ground - 53);
    ctx.lineTo(x + 125, ground);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffcf69';
    ctx.beginPath();
    ctx.moveTo(x + 12, ground - 5);
    ctx.lineTo(x + 111, ground - 46);
    ctx.lineTo(x + 111, ground - 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff4fb';
    ctx.font = 'bold 10px "DM Mono", monospace';
    ctx.fillText('UP!', x + 48, ground - 19);
  }

  for (const xWorld of springPads) {
    const x = xWorld - camera;
    if (x < -40 || x > WIDTH + 40) continue;
    const platform = platforms.find((item) => xWorld >= item.start && xWorld < item.end);
    const ground = platform?.top ?? 438;
    ctx.fillStyle = '#e64f91';
    roundedRect(ctx, x - 20, ground - 12, 42, 11, 5);
    ctx.fill();
    ctx.fillStyle = '#fff0a5';
    ctx.fillRect(x - 15, ground - 9, 31, 3);
    ctx.strokeStyle = '#fff4fc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 9, ground - 17);
    ctx.lineTo(x - 5, ground - 21);
    ctx.lineTo(x, ground - 17);
    ctx.lineTo(x + 5, ground - 21);
    ctx.lineTo(x + 9, ground - 17);
    ctx.stroke();
  }

  for (const xWorld of spikes) {
    const x = xWorld - camera;
    if (x < -30 || x > WIDTH + 30) continue;
    const platform = platforms.find((item) => xWorld >= item.start && xWorld < item.end);
    const ground = platform?.top ?? 438;
    ctx.fillStyle = '#bf477f';
    ctx.beginPath();
    ctx.moveTo(x - 17, ground);
    ctx.lineTo(x - 7, ground - 24);
    ctx.lineTo(x + 1, ground);
    ctx.lineTo(x + 10, ground - 20);
    ctx.lineTo(x + 20, ground);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3a0ca';
    ctx.beginPath();
    ctx.moveTo(x - 7, ground - 24);
    ctx.lineTo(x - 1, ground - 7);
    ctx.lineTo(x - 5, ground - 7);
    ctx.closePath();
    ctx.fill();
  }

  for (let i = 0; i < game.coins.length; i += 1) {
    const coin = game.coins[i];
    if (coin.taken) continue;
    const x = coin.x - camera;
    if (x < -20 || x > WIDTH + 20) continue;
    const pulse = Math.sin(now * .005 + i * .7) * 2;
    ctx.fillStyle = 'rgba(255, 240, 162, .3)';
    ctx.beginPath();
    ctx.arc(x, coin.y + pulse, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff0a5';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, coin.y - 11 + pulse);
    ctx.lineTo(x + 9, coin.y + pulse);
    ctx.lineTo(x, coin.y + 11 + pulse);
    ctx.lineTo(x - 9, coin.y + pulse);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#fff9d7';
    ctx.beginPath();
    ctx.arc(x, coin.y + pulse, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Small route signposts, one at each landing after a gap.
  for (const xWorld of [850, 1570, 2290, 3110, 3980]) {
    const x = xWorld - camera;
    if (x < -25 || x > WIDTH + 25) continue;
    const platform = platforms.find((item) => item.start === xWorld);
    const ground = platform?.top ?? 438;
    ctx.fillStyle = '#51416f';
    ctx.fillRect(x, ground - 53, 4, 53);
    ctx.fillStyle = '#fff0a5';
    ctx.beginPath();
    ctx.moveTo(x + 4, ground - 51);
    ctx.lineTo(x + 29, ground - 44);
    ctx.lineTo(x + 4, ground - 36);
    ctx.closePath();
    ctx.fill();
  }

  const finishScreenX = FINISH_X - camera;
  if (finishScreenX > -45 && finishScreenX < WIDTH + 45) {
    const finishPlatform = platforms[platforms.length - 1];
    const ground = finishPlatform.top;
    ctx.fillStyle = '#51416f';
    ctx.fillRect(finishScreenX, ground - 137, 7, 137);
    ctx.fillRect(finishScreenX + 31, ground - 137, 7, 137);
    ctx.fillStyle = '#fff0a5';
    ctx.fillRect(finishScreenX + 6, ground - 132, 25, 7);
    ctx.fillStyle = '#e65393';
    ctx.fillRect(finishScreenX + 6, ground - 125, 25, 27);
    ctx.fillStyle = '#fff4fb';
    ctx.font = 'bold 10px "DM Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ARRIVAL', finishScreenX + 18, ground - 108);
    ctx.textAlign = 'left';
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 3; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#fff4fb' : '#51416f';
        ctx.fillRect(finishScreenX + 7 + col * 8, ground - 88 + row * 8, 8, 8);
      }
    }
  }

  for (const particle of game.particles) {
    const x = particle.x - camera;
    ctx.globalAlpha = Math.max(0, particle.life);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.save();
    ctx.translate(x, particle.y);
    ctx.rotate(particle.life * 8);
    ctx.moveTo(0, -4 - particle.life * 2);
    ctx.lineTo(2, -1);
    ctx.lineTo(5 + particle.life * 2, 0);
    ctx.lineTo(2, 1);
    ctx.lineTo(0, 4 + particle.life * 2);
    ctx.lineTo(-2, 1);
    ctx.lineTo(-5 - particle.life * 2, 0);
    ctx.lineTo(-2, -1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  const playerX = game.x - camera;
  const playerY = game.y;
  drawCourier(ctx, playerX, playerY, game, now, status);
}

function drawCourier(ctx: CanvasRenderingContext2D, x: number, y: number, game: GameState, now: number, status: RunStatus) {
  const running = Math.abs(game.vx) > .35;
  const rolling = game.rolling;
  const bob = game.onGround && running && !rolling ? Math.sin(now * .025) * 2 : 0;
  ctx.save();
  ctx.translate(x, y + bob);
  if (game.vx < -.1) ctx.scale(-1, 1);
  if (rolling) {
    ctx.rotate(Math.sin(now * .03) * .32);
    ctx.fillStyle = '#ee5e9c';
    ctx.beginPath();
    ctx.ellipse(0, 22, 19, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3c315d';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fff0a5';
    ctx.beginPath();
    ctx.arc(8, 18, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#43345f';
    roundedRect(ctx, -17, 27, 15, 5, 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  const limb = running && game.onGround ? Math.sin(now * .032) * 7 : 0;
  // Long twin ribbons trail behind the original sky courier.
  ctx.fillStyle = '#f5a2ca';
  ctx.beginPath();
  ctx.moveTo(-7, 0);
  ctx.quadraticCurveTo(-18 - Math.min(12, Math.abs(game.vx)), -5, -33 - Math.sin(now * .017) * 5, 0);
  ctx.lineTo(-18, 7);
  ctx.lineTo(-10, 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#6c3c70';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#a9e5e5';
  ctx.beginPath();
  ctx.moveTo(-7, 4);
  ctx.quadraticCurveTo(-20, 13, -31 - Math.sin(now * .014) * 4, 19);
  ctx.lineTo(-17, 12);
  ctx.closePath();
  ctx.fill();
  // backpack
  ctx.fillStyle = '#8b5a9d';
  roundedRect(ctx, -14, 6, 12, 17, 4);
  ctx.fill();
  ctx.strokeStyle = '#392d58';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffdf79';
  roundedRect(ctx, -12, 9, 7, 5, 2);
  ctx.fill();
  // shoes
  ctx.fillStyle = '#43345f';
  roundedRect(ctx, -9 + limb * .5, 34, 13, 7, 3);
  ctx.fill();
  roundedRect(ctx, 3 - limb * .5, 34, 13, 7, 3);
  ctx.fill();
  ctx.fillStyle = '#ffdf79';
  ctx.fillRect(-7 + limb * .5, 38, 9, 2);
  ctx.fillRect(5 - limb * .5, 38, 9, 2);
  // legs
  ctx.strokeStyle = '#43345f';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, 26);
  ctx.lineTo(-5 + limb, 35);
  ctx.moveTo(6, 26);
  ctx.lineTo(7 - limb, 35);
  ctx.stroke();
  // Cropped sailor-collar jacket, pleated skirt, and crisp inked silhouette.
  ctx.fillStyle = '#fff2f8';
  ctx.beginPath();
  ctx.moveTo(-10, 11);
  ctx.lineTo(10, 11);
  ctx.lineTo(9, 24);
  ctx.lineTo(0, 30);
  ctx.lineTo(-9, 24);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#43345f';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#e64f91';
  ctx.beginPath();
  ctx.moveTo(-8, 12);
  ctx.lineTo(0, 18);
  ctx.lineTo(8, 12);
  ctx.lineTo(8, 21);
  ctx.lineTo(0, 25);
  ctx.lineTo(-8, 21);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff0a5';
  ctx.beginPath();
  ctx.arc(0, 20, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f16a9f';
  ctx.beginPath();
  ctx.moveTo(-8, 25);
  ctx.lineTo(8, 25);
  ctx.lineTo(12, 31);
  ctx.lineTo(-11, 31);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#43345f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.strokeStyle = '#fff1f7';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-4, 27);
  ctx.lineTo(-5, 30);
  ctx.moveTo(1, 27);
  ctx.lineTo(1, 30);
  ctx.moveTo(6, 27);
  ctx.lineTo(7, 30);
  ctx.stroke();
  // arms and hands
  ctx.strokeStyle = '#fff2f8';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-8, 14);
  ctx.lineTo(-12 - limb * .45, 22);
  ctx.moveTo(8, 14);
  ctx.lineTo(12 + limb * .45, 21);
  ctx.stroke();
  ctx.fillStyle = '#ffd6c4';
  ctx.beginPath();
  ctx.arc(-12 - limb * .45, 23, 3, 0, Math.PI * 2);
  ctx.arc(12 + limb * .45, 22, 3, 0, Math.PI * 2);
  ctx.fill();
  // head and swept cap
  ctx.fillStyle = '#ffd6c4';
  ctx.beginPath();
  ctx.arc(0, 4, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#43345f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Short, dark plum bob with two graphic side locks.
  ctx.fillStyle = '#493452';
  ctx.beginPath();
  ctx.ellipse(0, -1, 13, 8, -.12, Math.PI, Math.PI * 2);
  ctx.lineTo(13, 10);
  ctx.lineTo(8, 7);
  ctx.lineTo(4, 11);
  ctx.lineTo(1, 7);
  ctx.lineTo(-4, 11);
  ctx.lineTo(-8, 7);
  ctx.lineTo(-12, 10);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#302944';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#f59bc7';
  ctx.beginPath();
  ctx.moveTo(-11, -3);
  ctx.lineTo(-17, -9);
  ctx.lineTo(-9, -8);
  ctx.lineTo(-5, -12);
  ctx.lineTo(-2, -5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#493452';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#fff0a5';
  ctx.beginPath();
  ctx.arc(-8, -5, 2, 0, Math.PI * 2);
  ctx.fill();
  // Wide manga eye and tiny cheek hatch.
  ctx.fillStyle = '#302944';
  ctx.beginPath();
  ctx.ellipse(5, 5, 2, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff9fc';
  ctx.beginPath();
  ctx.arc(5.5, 4, .8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e878a2';
  ctx.fillRect(7, 9, 3, 1);
  // motion streaks
  if (Math.abs(game.vx) > 5.2 && status === 'playing') {
    ctx.globalAlpha = .42;
     ctx.strokeStyle = '#fff6fb';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-17 - i * 7, 12 + i * 8);
      ctx.lineTo(-28 - i * 10, 12 + i * 8);
      ctx.stroke();
    }
  }
  if (game.invulnerable > 0 && Math.floor(now / 90) % 2 === 0) ctx.globalAlpha = .4;
  ctx.restore();
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameState>(createLevelGame());
  const inputRef = useRef<Inputs>({ left: false, right: false, jump: false, roll: false, trick: false });
  const statusRef = useRef<RunStatus>('ready');
  const [status, setStatus] = useState<RunStatus>('ready');
  const [hud, setHud] = useState({
    time: 0,
    score: 0,
    parcels: 0,
    lifeProgress: 0,
    lives: STARTING_LIVES,
    speed: 0,
    boostPct: 0,
    boostChargePct: 0,
    boostHoldSeconds: 1.8,
    thresholdPct: 75,
    boostActive: false,
    onRail: false,
    trickCombo: 0,
    progress: 0,
  });
  const [record, setRecord] = useState<RecordData>(readRecord);
  const [actResult, setActResult] = useState<ActResult | null>(null);
  const stageEntry = useRef({ score: 0, elapsed: 0, lives: STARTING_LIVES, parcels: 0, lifeProgress: 0 });

  const changeStatus = useCallback((next: RunStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const syncHudFromGame = useCallback((g: GameState, progressOverride?: number) => {
    const level = LEVELS[g.levelIndex];
    const maxDisplaySpeed = level.speedLimit + 4.5;
    const threshold = boostThreshold(level, g.parcels);
    const boostHoldMs = boostHoldDurationMs(level, g.parcels);
    setHud({
      time: g.actElapsed,
      score: g.score,
      parcels: g.parcels,
      lifeProgress: g.lifeProgress,
      lives: g.lives,
      speed: Math.round(Math.abs(g.vx) * 10),
      boostPct: Math.min(100, Math.round((Math.abs(g.vx) / maxDisplaySpeed) * 100)),
      boostChargePct: g.boostActive ? 100 : Math.min(100, Math.round((g.boostChargeMs / boostHoldMs) * 100)),
      boostHoldSeconds: boostHoldMs / 1000,
      thresholdPct: Math.min(96, Math.max(20, Math.round((threshold / maxDisplaySpeed) * 100))),
      boostActive: g.boostActive,
      onRail: g.railId !== null,
      trickCombo: g.trickCombo,
      progress: progressOverride ?? Math.min(
        100,
        ((g.x - actStartX(level, g.actIndex)) /
          Math.max(1, actFinishX(level, g.actIndex) - actStartX(level, g.actIndex))) * 100,
      ),
    });
  }, []);

  const startRun = useCallback((levelIndex = 0) => {
    stageEntry.current = { score: 0, elapsed: 0, lives: STARTING_LIVES, parcels: 0, lifeProgress: 0 };
    setActResult(null);
    const nextGame = createLevelGame(levelIndex, 0, 0, STARTING_LIVES, 0, 0);
    gameRef.current = nextGame;
    inputRef.current = { left: false, right: false, jump: false, roll: false, trick: false };
    syncHudFromGame(nextGame, 0);
    changeStatus('playing');
  }, [changeStatus, syncHudFromGame]);

  const advanceStage = useCallback(() => {
    const completedStage = gameRef.current;
    const nextAct = nextActPosition(completedStage.levelIndex, completedStage.actIndex);
    if (!nextAct) return;
    setActResult(null);
    stageEntry.current = {
      score: completedStage.score,
      elapsed: completedStage.elapsed,
      lives: completedStage.lives,
      parcels: completedStage.parcels,
      lifeProgress: completedStage.lifeProgress,
    };
    const nextGame = createLevelGame(
      nextAct.levelIndex,
      completedStage.score,
      completedStage.elapsed,
      completedStage.lives,
      completedStage.parcels,
      completedStage.lifeProgress,
      nextAct.actIndex,
    );
    gameRef.current = nextGame;
    inputRef.current = { left: false, right: false, jump: false, roll: false, trick: false };
    syncHudFromGame(nextGame, 0);
    changeStatus('playing');
  }, [changeStatus, syncHudFromGame]);

  const retryStage = useCallback(() => {
    if (statusRef.current === 'gameover') {
      startRun(0);
      return;
    }
    const entry = stageEntry.current;
    setActResult(null);
    const nextGame = createLevelGame(
      gameRef.current.levelIndex,
      entry.score,
      entry.elapsed,
      Math.max(1, entry.lives),
      entry.parcels,
      entry.lifeProgress,
    );
    gameRef.current = nextGame;
    inputRef.current = { left: false, right: false, jump: false, roll: false, trick: false };
    syncHudFromGame(nextGame, 0);
    changeStatus('playing');
  }, [changeStatus, startRun, syncHudFromGame]);

  const togglePause = useCallback(() => {
    if (statusRef.current === 'playing') changeStatus('paused');
    else if (statusRef.current === 'paused') changeStatus('playing');
  }, [changeStatus]);

  const setInput = useCallback((key: keyof Inputs, pressed: boolean) => {
    const input = inputRef.current;
    if (key === 'jump' && pressed && !input.jump) gameRef.current.jumpQueued = true;
    if (key === 'trick' && pressed && !input.trick) gameRef.current.trickQueued = true;
    input[key] = pressed;
  }, []);

  const triggerGameOver = useCallback((finalGame: GameState) => {
    syncHudFromGame(finalGame);
    changeStatus('gameover');
  }, [changeStatus, syncHudFromGame]);
  const gameOverRef = useRef(triggerGameOver);
  gameOverRef.current = triggerGameOver;

  const finishRun = useCallback((finalGame: GameState) => {
    const score = calculateActScore(
      finalGame.actElapsed,
      finalGame.parcels,
      finalGame.railTricks,
      finalGame.boostDurationMs / 1000,
    );
    setActResult({
      ...score,
      timeSeconds: finalGame.actElapsed,
      parcelsAtFinish: finalGame.parcels,
      railTricks: finalGame.railTricks,
      boostSeconds: finalGame.boostDurationMs / 1000,
    });
    syncHudFromGame(finalGame, 100);
    if (finalGame.actIndex === 0 || finalGame.levelIndex < LEVELS.length - 1) {
      changeStatus('stage-clear');
      return;
    }
    const nextRecord: RecordData = {
      bestTime: record.bestTime === null ? finalGame.elapsed : Math.min(record.bestTime, finalGame.elapsed),
      bestScore: Math.max(record.bestScore, finalGame.score),
    };
    setRecord(nextRecord);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextRecord));
    } catch {
      // The campaign still completes when storage is unavailable.
    }
    changeStatus('won');
  }, [changeStatus, record.bestScore, record.bestTime, syncHudFromGame]);
  const finishRef = useRef(finishRun);
  finishRef.current = finishRun;

  useEffect(() => {
    const keyMap: Record<string, keyof Inputs> = {
      ArrowLeft: 'left', a: 'left', A: 'left',
      ArrowRight: 'right', d: 'right', D: 'right',
      ArrowUp: 'jump', w: 'jump', W: 'jump', ' ': 'jump',
      ArrowDown: 'roll', s: 'roll', S: 'roll',
      x: 'trick', X: 'trick', Shift: 'trick', e: 'trick', E: 'trick', k: 'trick', K: 'trick',
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && statusRef.current === 'stage-clear') {
        event.preventDefault();
        advanceStage();
        return;
      }
      if (event.key === 'Enter' && statusRef.current === 'gameover') {
        event.preventDefault();
        retryStage();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        togglePause();
        return;
      }
      const mapped = keyMap[event.key];
      if (!mapped) return;
      event.preventDefault();
      if (statusRef.current === 'ready' || statusRef.current === 'won') {
        if (event.repeat) return;
        startRun();
      }
      if (statusRef.current === 'playing') setInput(mapped, true);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const mapped = keyMap[event.key];
      if (mapped) {
        event.preventDefault();
        setInput(mapped, false);
      }
    };
    const onBlur = () => { inputRef.current = { left: false, right: false, jump: false, roll: false, trick: false }; };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [advanceStage, retryStage, setInput, startRun, togglePause]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    let frameId = 0;
    let lastHudAt = 0;
    const render = (now: number) => {
      // A denser pixel canvas supports finer 32-bit-era sprite and tile detail
      // without changing the logical world size or movement/collision physics.
      if (canvas.width !== 640 || canvas.height !== 360) {
        canvas.width = 640;
        canvas.height = 360;
      }
      context.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
      context.imageSmoothingEnabled = false;
      const game = gameRef.current;
      const statusNow = statusRef.current;

      if (statusNow === 'playing') {
        const level = LEVELS[game.levelIndex];
        const currentActFinish = actFinishX(level, game.actIndex);
        const dt = game.lastFrame === 0 ? 1 : Math.min(2.5, (now - game.lastFrame) / 16.67);
        game.lastFrame = now;
        game.elapsed += dt / 60;
        game.actElapsed += dt / 60;
        game.invulnerable = Math.max(0, game.invulnerable - dt);
        game.trickTimer = Math.max(0, game.trickTimer - dt);
        game.trickCooldown = Math.max(0, game.trickCooldown - dt);
        const inputs = inputRef.current;

        const awardParcels = (amount: number) => {
          game.parcels += amount;
          game.lifeProgress = game.parcels;
          while (game.parcels >= PARCELS_PER_LIFE) {
            game.parcels -= PARCELS_PER_LIFE;
            game.lifeProgress = game.parcels;
            game.lives += 1;
            game.callouts.push({ text: '1UP!', x: game.x, y: game.y - 18, life: 1.4, color: '#ffe45e' });
            for (let i = 0; i < 10; i += 1) {
              game.particles.push({ x: game.x + (i - 5) * 6, y: game.y + 10, life: 1.2, color: i % 2 ? '#ffe45e' : '#42e8ff' });
            }
          }
        };

        // Boost requires holding the parcel-scaled speed threshold for a timed charge.
        const currentBoostThreshold = boostThreshold(level, game.parcels);
        const currentBoostHoldMs = boostHoldDurationMs(level, game.parcels);
        const speedHeld = Math.abs(game.vx) >= currentBoostThreshold && Math.abs(game.vx) > 1;
        if (!game.boostActive) {
          if (speedHeld) {
            game.boostChargeMs = Math.min(currentBoostHoldMs, game.boostChargeMs + dt * 16.67);
            if (game.boostChargeMs >= currentBoostHoldMs) {
              game.boostActive = true;
              game.boostChargeMs = 0;
              game.callouts.push({ text: 'BOOST!', x: game.x, y: game.y - 14, life: 1.1, color: '#42e8ff' });
              for (let i = 0; i < 8; i += 1) {
                game.particles.push({ x: game.x - i * 4, y: game.y + 24, life: 1, color: i % 2 ? '#42e8ff' : '#ffe45e' });
              }
            }
          } else {
            game.boostChargeMs = 0;
          }
        }
        if (game.boostActive) {
          game.boostDurationMs += dt * 16.67;
          if (Math.abs(game.vx) < currentBoostThreshold * .78) game.boostActive = false;
        }

        const activeRail = game.railId !== null ? level.rails.find(r => r.id === game.railId) : undefined;
        let playerHeight = game.rolling ? ROLL_HEIGHT : PLAYER_HEIGHT;
        const playerWidth = game.rolling ? PLAYER_WIDTH + 8 : PLAYER_WIDTH;
        const previousX = game.x;
        const previousY = game.y;

        if (activeRail) {
          // Sonic Advance 3–style rail grinding + Sonic Rush–style rail tricks.
          game.rolling = false;
          playerHeight = PLAYER_HEIGHT;
          const rSlope = railSlope(activeRail, game.x);
          const dir = Math.sign(game.vx || 1);
          const minGrindSpeed = level.speedLimit * .74;
          if (Math.abs(game.vx) < minGrindSpeed) game.vx = dir * minGrindSpeed;
          game.vx += rSlope * .75 * dt;
          if (inputs.right && game.vx < level.speedLimit + 4.5) game.vx += level.acceleration * .55 * dt;
          if (inputs.left && game.vx > -(level.speedLimit + 4.5)) game.vx -= level.acceleration * .4 * dt;
          const topSpeed = level.speedLimit + 6.5;
          game.vx = Math.max(-topSpeed, Math.min(topSpeed, game.vx));

          if (game.trickQueued && game.trickCooldown <= 0) {
            game.trickQueued = false;
            game.trickCooldown = 16;
            game.trickTimer = 22;
            game.trickCombo += 1;
            game.railTricks += 1;
            const trickNames = ['STAR SPIN!', 'MOON FLIP!', 'GALAXY GRAB!', 'RIBBON TWIST!'];
            game.trickName = trickNames[(game.trickCombo - 1) % trickNames.length];
            game.vx += Math.sign(game.vx || 1) * 1.35;
            game.score += 200 * game.trickCombo;
            awardParcels(2);
            game.callouts.push({
              text: `${game.trickName}${game.trickCombo > 1 ? ` x${game.trickCombo}` : ''}`,
              x: game.x,
              y: game.y - 16,
              life: 1.25,
              color: '#ff85cf',
            });
            for (let i = 0; i < 8; i += 1) {
              game.particles.push({ x: game.x + (i - 4) * 5, y: game.y + 18, life: 1, color: i % 2 ? '#ff85cf' : '#ffe45e' });
            }
          } else if (!inputs.trick) {
            game.trickQueued = false;
          }

          if (game.jumpQueued) {
            game.railId = null;
            game.vy = -(level.jumpPower + .8);
            game.onGround = false;
            game.jumpQueued = false;
            game.trickCombo = 0;
          } else {
            game.x += game.vx * dt;
            if (game.x > activeRail.end || game.x < activeRail.start) {
              game.railId = null;
              game.onGround = false;
              game.vy = Math.min(2, rSlope * game.vx * .55);
              game.trickCombo = 0;
            } else {
              game.y = railHeight(activeRail, game.x) - PLAYER_HEIGHT;
              game.vy = 0;
              game.onGround = true;
              game.route = activeRail.route ?? 'main';
              if (Math.floor(now / 45) % 2 === 0) {
                game.particles.push({ x: game.x - Math.sign(game.vx || 1) * 10, y: game.y + PLAYER_HEIGHT - 2, life: .65, color: '#ffe45e' });
              }
            }
          }
        } else {
          if (!inputs.trick) game.trickQueued = false;
          const wasHeight = game.rolling ? ROLL_HEIGHT : PLAYER_HEIGHT;
          // Down is a held low skating stance, not a periodically recharged boost.
          game.rolling = inputs.roll && game.onGround;
          const newHeight = game.rolling ? ROLL_HEIGHT : PLAYER_HEIGHT;
          if (wasHeight !== newHeight) game.y += wasHeight - newHeight;
          const groundPlatform = game.onGround
            ? supportingPlatform(level, game.x, game.y + newHeight)
            : undefined;
          const slope = groundPlatform ? terrainSlope(groundPlatform, game.x) : 0;
          const direction = Number(inputs.right) - Number(inputs.left);
          const boostMult = game.boostActive ? 1.35 : 1;
          const effectiveLimit = game.boostActive ? level.speedLimit + 3.2 : level.speedLimit;
          const acceleration = (game.onGround ? level.acceleration : level.acceleration * .62) * boostMult;
          if (game.rolling && groundPlatform) {
            game.vx *= Math.pow(.994, dt);
            if (game.vx * direction < 0) {
              game.vx = Math.sign(game.vx) * Math.max(0, Math.abs(game.vx) - .16 * dt);
            }
          } else if (direction !== 0) {
            if (Math.abs(game.vx) < effectiveLimit || Math.sign(game.vx) !== direction) {
              game.vx += direction * acceleration * dt;
            }
            if (Math.sign(game.vx) !== direction && Math.abs(game.vx) > .5) game.vx += direction * acceleration * dt * .65;
          } else if (game.onGround) {
            game.vx *= Math.pow(.96, dt);
          } else {
            game.vx *= Math.pow(.995, dt);
          }
          if (groundPlatform) game.vx += slope * (game.rolling ? .95 : .52) * dt;
          const topSpeed = level.speedLimit + 6.5;
          game.vx = Math.max(-topSpeed, Math.min(topSpeed, game.vx));
          if (Math.abs(game.vx) < .02) game.vx = 0;

          playerHeight = game.rolling ? ROLL_HEIGHT : PLAYER_HEIGHT;
          const previousBottom = game.y + playerHeight;
          if (game.jumpQueued && game.onGround) {
            // Fast uphill slope jumps give a strong vertical launch needed to reach the high gold routes.
            const slopeLaunch = Math.max(-6.2, Math.min(2.5, slope * game.vx * 1.15));
            game.vy = -level.jumpPower + slopeLaunch;
            game.onGround = false;
            if (game.rolling) {
              game.y -= PLAYER_HEIGHT - ROLL_HEIGHT;
              playerHeight = PLAYER_HEIGHT;
            }
            game.rolling = false;
            game.jumpQueued = false;
          } else if (!inputs.jump) {
            game.jumpQueued = false;
          }
          const followingGround = game.onGround;
          game.vy += level.gravity * dt;
          game.vy = Math.min(14, game.vy);
          game.x += game.vx * dt;
          game.y += game.vy * dt;
          game.x = Math.max(22, game.x);
          game.onGround = false;

          // Check rail attachment when falling onto a grind rail.
          if (game.vy >= 0 && !followingGround) {
            for (const rail of level.rails) {
              if (game.x >= rail.start && game.x <= rail.end) {
                const prevY = railHeight(rail, previousX);
                const currY = railHeight(rail, game.x);
                if (previousBottom <= prevY + 12 && game.y + playerHeight >= currY - 4 && game.y + playerHeight <= currY + 24) {
                  game.railId = rail.id;
                  game.y = currY - PLAYER_HEIGHT;
                  game.vy = 0;
                  game.onGround = true;
                  game.rolling = false;
                  game.trickCombo = 0;
                  game.route = rail.route ?? 'main';
                  game.vx = Math.sign(game.vx || 1) * Math.max(Math.abs(game.vx), level.speedLimit * .75);
                  break;
                }
              }
            }
          }

          if (game.railId === null) {
            for (const platform of level.platforms) {
              const overlapsX = game.x + playerWidth * .48 > platform.start && game.x - playerWidth * .48 < platform.end;
              const surface = terrainHeight(platform, game.x);
              const previousSurface = terrainHeight(platform, previousX);
              const riding = followingGround && platform === groundPlatform;
              const landing = previousBottom <= previousSurface + 3 && game.y + playerHeight >= surface && game.vy >= 0;
              if (overlapsX && (riding || landing)) {
                game.y = surface - playerHeight;
                game.vy = 0;
                game.onGround = true;
                game.route = platform.route ?? 'main';
              }
            }
          }
          for (const springX of level.springPads) {
            const springPlatform = level.platforms.find(platform => !platform.route && springX >= platform.start && springX <= platform.end);
            const springY = springPlatform ? terrainHeight(springPlatform, springX) : -1000;
            if (Math.abs(game.x - springX) < 27 && Math.abs(game.y + playerHeight - springY) < 18 && game.onGround && Math.abs(game.vx) > .5) {
              game.vy = -(level.jumpPower + 3);
              game.onGround = false;
            }
          }
        }

        // Record Boost Mode afterimages.
        if (game.boostActive && Math.floor(now / 32) % 2 === 0) {
          const ghostPose = game.trickTimer > 0 ? 'trick' : game.rolling ? 'roll' : !game.onGround ? 'jump' : 'runA';
          game.afterimages.push({ x: game.x, y: game.y, vx: game.vx, pose: ghostPose, life: 1 });
          if (game.afterimages.length > 6) game.afterimages.shift();
        }
        game.afterimages = game.afterimages
          .map(img => ({ ...img, life: img.life - .14 * dt }))
          .filter(img => img.life > 0);

        // Gargoyles patrol Levitated Ruin and can be defeated by landing on them
        // or hitting them while Boost Mode is active.
        let enemyContact = false;
        for (const enemy of game.enemies) {
          if (enemy.defeated) continue;
          const phase = now * enemy.speed + enemy.phase;
          enemy.x = enemy.baseX + Math.sin(phase) * enemy.rangeX;
          enemy.y = enemy.baseY + Math.sin(phase * 1.35) * enemy.ampY;
          enemy.vx = Math.cos(phase) * enemy.rangeX * enemy.speed;
          const horizontalHit = Math.abs(game.x - enemy.x) < playerWidth * 0.5 + 17;
          const verticalHit = game.y < enemy.y + 17 && game.y + playerHeight > enemy.y - 20;
          if (!horizontalHit || !verticalHit) continue;
          const stomped = game.vy > 0 && previousY + playerHeight <= enemy.y + 9;
          if (stomped || game.boostActive) {
            enemy.defeated = true;
            game.vy = stomped ? -level.jumpPower * 0.62 : game.vy;
            game.onGround = false;
            game.score += 500;
            awardParcels(1);
            game.callouts.push({ text: 'GARGOYLE DOWN!', x: enemy.x, y: enemy.y - 28, life: 1, color: '#5ef0d4' });
            for (let i = 0; i < 10; i += 1) {
              game.particles.push({ x: enemy.x + (i - 5) * 4, y: enemy.y, life: 1, color: i % 2 ? '#b78cff' : '#5ef0d4' });
            }
          } else {
            enemyContact = true;
          }
        }

        // Hazard/enemy collision: drop Star Parcels if carrying any, otherwise lose a life.
        if (game.invulnerable <= 0 && (enemyContact || level.hazards.some((hazard) => {
          const platform = level.platforms.find(item => !item.route && hazard.x >= item.start && hazard.x < item.end);
          const ground = platform ? terrainHeight(platform, hazard.x) : 438;
          return Math.abs(game.x - hazard.x) < playerWidth * .75 &&
            game.y + playerHeight > ground - 22 && game.y < ground + 5;
        }))) {
          game.boostActive = false;
          game.boostChargeMs = 0;
          game.railId = null;
          game.trickCombo = 0;
          if (game.parcels > 0) {
            const dropCount = Math.min(5, game.parcels);
            game.parcels = 0;
            game.lifeProgress = 0;
            const spread = [-4.8, -2.5, 0, 2.5, 4.8];
            for (let i = 0; i < dropCount; i += 1) {
              game.droppedParcels.push({
                x: game.x,
                y: game.y + 16,
                vx: spread[i % spread.length],
                vy: -8.8 - (i % 2) * 1.8,
                life: 240,
                pickupDelay: 28,
              });
            }
            game.vx = -2.8;
            game.vy = -7.5;
            game.invulnerable = 90;
            game.onGround = false;
            if (game.rolling) game.y -= PLAYER_HEIGHT - ROLL_HEIGHT;
            game.rolling = false;
            game.route = 'main';
            for (let i = 0; i < 9; i += 1) game.particles.push({ x: game.x, y: game.y + 18, life: .9, color: '#ff52a8' });
          } else {
            game.lives = Math.max(0, game.lives - 1);
            if (game.lives <= 0) {
              gameOverRef.current(game);
            } else {
              game.x = game.checkpoint;
              const respawnPlatform = level.platforms.find(platform => !platform.route && game.checkpoint >= platform.start && game.checkpoint < platform.end);
              game.y = (respawnPlatform ? terrainHeight(respawnPlatform, game.checkpoint) : 438) - PLAYER_HEIGHT - 3;
              game.vx = 2.2;
              game.vy = 0;
              game.invulnerable = 85;
              game.onGround = false;
              game.rolling = false;
              game.route = 'main';
            }
          }
        }

        // Update Sonic-style bouncing dropped Star Parcels.
        const nextDropped = [];
        for (const dp of game.droppedParcels) {
          dp.vy += .42 * dt;
          dp.x += dp.vx * dt;
          dp.y += dp.vy * dt;
          dp.vx *= Math.pow(.992, dt);
          dp.life -= dt;
          dp.pickupDelay = Math.max(0, dp.pickupDelay - dt);
          for (const platform of level.platforms) {
            if (dp.x >= platform.start && dp.x <= platform.end) {
              const surf = terrainHeight(platform, dp.x);
              if (dp.y + 9 >= surf && dp.y - 9 <= surf + 18 && dp.vy > 0) {
                dp.y = surf - 9;
                dp.vy = -Math.abs(dp.vy) * .72;
              }
            }
          }
          if (dp.pickupDelay <= 0 && Math.abs(game.x - dp.x) < 24 && Math.abs(game.y + 24 - dp.y) < 30) {
            awardParcels(1);
            game.score += 50;
            for (let i = 0; i < 4; i += 1) game.particles.push({ x: dp.x, y: dp.y, life: .8, color: '#ffe55c' });
            continue;
          }
          if (dp.life > 0) nextDropped.push(dp);
        }
        game.droppedParcels = nextDropped;

        for (const coin of game.coins) {
          if (!coin.taken && Math.abs(game.x - coin.x) < 24 && Math.abs(game.y + 19 - coin.y) < 28) {
            coin.taken = true;
            game.score += 100;
            awardParcels(1);
            for (let i = 0; i < 6; i += 1) game.particles.push({ x: coin.x, y: coin.y, life: 1, color: i % 2 ? '#ffe38a' : '#fff5fb' });
          }
        }
        const actCheckpoint = level.checkpoints[game.actIndex];
        if (game.x >= actCheckpoint - 10) game.checkpoint = actCheckpoint;
        game.particles = game.particles
          .map((particle) => ({ ...particle, x: particle.x - (particle.x > game.x ? 1 : -1) * .2, y: particle.y - 1.1, life: particle.life - .025 * dt }))
          .filter((particle) => particle.life > 0);
        game.callouts = game.callouts
          .map((c) => ({ ...c, y: c.y - .65 * dt, life: c.life - .022 * dt }))
          .filter((c) => c.life > 0);
        game.camera = Math.max(0, Math.min(currentActFinish - WIDTH + 260, game.x - 250));
        if (game.y > HEIGHT + 340) {
          game.lives = Math.max(0, game.lives - 1);
          game.parcels = 0;
          game.boostActive = false;
          game.boostChargeMs = 0;
          game.railId = null;
          game.trickCombo = 0;
          if (game.lives <= 0) {
            gameOverRef.current(game);
          } else {
            game.x = game.checkpoint;
            const respawnPlatform = level.platforms.find(platform => !platform.route && game.checkpoint >= platform.start && game.checkpoint < platform.end);
            game.y = (respawnPlatform ? terrainHeight(respawnPlatform, game.checkpoint) : 438) - PLAYER_HEIGHT - 3;
            game.rolling = false;
            game.route = 'main';
            game.vx = 2.2;
            game.vy = 0;
            game.invulnerable = 75;
          }
        }
        if (game.x >= currentActFinish) {
          game.x = currentActFinish;
          finishRef.current(game);
        }
        if (now - lastHudAt > 80) {
          lastHudAt = now;
          syncHudFromGame(game);
        }
      } else {
        game.lastFrame = 0;
        const level = LEVELS[game.levelIndex];
        game.camera = Math.max(0, Math.min(actFinishX(level, game.actIndex) - WIDTH + 260, game.x - 250));
      }
      const targetCameraY = game.y < 290
        ? Math.max(-210, game.y - 290)
        : game.y > 410
          ? Math.min(310, game.y - 410)
          : 0;
      game.cameraY += (targetCameraY - game.cameraY) * .14;
      drawGameScene(context, game, now, statusRef.current);
      frameId = window.requestAnimationFrame(render);
    };
    frameId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  const setTouch = (input: keyof Inputs, pressed: boolean) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (pressed) {
      event.currentTarget.setPointerCapture(event.pointerId);
      if (statusRef.current === 'ready' || statusRef.current === 'won') startRun();
    }
    setInput(input, pressed);
  };

  const bestTimeLabel = record.bestTime === null ? '—' : formatTime(record.bestTime);
  const currentLevel = LEVELS[gameRef.current.levelIndex];
  const currentGame = gameRef.current;
  const nextActLabel = currentGame.actIndex === 0
    ? 'ACT 2'
    : currentGame.levelIndex < LEVELS.length - 1
      ? `STAGE ${currentGame.levelIndex + 2} · ACT 1`
      : 'CAMPAIGN COMPLETE';
  const stateCopy = status === 'ready'
    ? 'Skate 9 stages with 2 acts each and one checkpoint in every act. Hold your speed to charge Boost; Star Parcels shorten the charge and add to your act rank!'
    : status === 'paused'
      ? 'HOLD IT! YOUR RUN IS PAUSED RIGHT WHERE YOU LEFT OFF.'
      : status === 'gameover'
        ? 'OUT OF LIVES! RETRY TO RESTART THE CAMPAIGN AT STAGE 01 WITH 3 LIVES.'
        : status === 'stage-clear'
          ? `ACT ${currentGame.actIndex + 1} CLEAR! NEXT: ${nextActLabel === 'ACT 2' ? `${currentLevel.title.toUpperCase()} · ACT 2` : nextActLabel}. YOUR LIVES AND STAR PARCELS CARRY OVER.`
          : 'ALL 18 ACTS COMPLETE! ALL NINE STAGES AND BOTH ACTS CLEARED!';

  return (
    <main className="runner-shell" data-testid="game-screen">
      <div className="game-frame">
        <header className="topbar">
          <div className="brand-lockup" aria-label="Starletter Express">
            <div className="brand-mark" aria-hidden="true">★</div>
            <div>
              <div className="brand-name">STARLETTER EXPRESS</div>
              <div className="brand-kicker" data-testid="status-level">STAGE {String(currentLevel.number).padStart(2, '0')} · ACT {currentGame.actIndex + 1}/2 · {currentLevel.title.toUpperCase()}</div>
            </div>
          </div>
          <div className="top-note"><span className="live-dot" /> 32-BIT SKYWAY BATTLE EDITION</div>
        </header>

        <section className="game-shell" aria-label="Playable skyway course">
          <canvas
            ref={canvasRef}
            className="game-canvas"
            data-testid="game-canvas"
            aria-label="Side-scrolling skating game. Use Left and Right or A and D to skate, Space or Up to jump, Down or S to crouch, and X or Shift for rail tricks."
          />
          <div className="hud" data-testid="game-hud">
            <div className="hud-left">
              <div className="hud-chip hud-lives" data-testid="status-lives">
                <span className="hud-label">LIVES</span>
                <span className="hud-value"><span className="hud-heart">♥</span>×{hud.lives}</span>
              </div>
              <div className="hud-chip hud-parcels" data-testid="status-score">
                <span className="hud-label">STAR PARCELS</span>
                <span className="hud-value">{String(hud.parcels).padStart(3, '0')} <small>{hud.lifeProgress}/100</small></span>
                <div className="mini-meter" aria-hidden="true">
                  <div className="mini-meter-fill" style={{ width: `${hud.lifeProgress}%` }} />
                </div>
              </div>
              <div className={`hud-chip hud-boost ${hud.boostActive ? 'is-boosting' : ''}`} data-testid="status-speed">
                <span className="hud-label">{hud.boostActive ? 'BOOST ON!' : hud.onRail ? 'RAIL GRIND' : `${gameRef.current.route.toUpperCase()} ROUTE`}</span>
                <span className="hud-value">{hud.speed}<small> KM/H</small></span>
                <div className="boost-bar" aria-label="Boost speed meter">
                  <div className="boost-bar-fill" style={{ width: `${hud.boostPct}%` }} />
                  <div className="boost-threshold-mark" style={{ left: `${hud.thresholdPct}%` }} title="Boost threshold (lowers with Star Parcels)" />
                </div>
                <div className="boost-hold-line">
                  <span>{hud.boostActive ? 'BOOST ACTIVE' : `HOLD ${hud.boostHoldSeconds.toFixed(1)}S`}</span>
                  <div className="boost-hold-bar" role="progressbar" aria-label="Sustained speed charge" aria-valuemin={0} aria-valuemax={100} aria-valuenow={hud.boostChargePct}>
                    <div className="boost-hold-fill" style={{ width: `${hud.boostChargePct}%` }} />
                  </div>
                </div>
              </div>
              <div className="hud-chip hud-timer" data-testid="status-timer">
                <span className="hud-label">TIME</span>
                <span className="hud-value">{formatTime(hud.time)}</span>
              </div>
            </div>
            <div className="hud-right">
              {(status === 'playing' || status === 'paused') && (
                <button
                  type="button"
                  className="pause-button"
                  data-testid="button-pause"
                  aria-label={status === 'paused' ? 'Resume run' : 'Pause run'}
                  onClick={togglePause}
                >
                  <span className="pause-glyph">{status === 'paused' ? '▶' : 'Ⅱ'}</span>
                </button>
              )}
            </div>
          </div>
          <div className="run-progress" aria-label={`Route progress ${Math.round(hud.progress)} percent`}>
            <div className="run-progress-fill" data-testid="progress-route" style={{ width: `${hud.progress}%` }} />
          </div>

          {(status === 'ready' || status === 'paused' || status === 'won' || status === 'stage-clear' || status === 'gameover') && (
            <div className="state-screen" data-testid={`overlay-${status}`}>
              <div className="state-card">
                <div className="sb-ribbon">
                  <span>{status === 'gameover' ? 'KO · RETURN TO STAGE 01' : status === 'won' ? 'ALL CLEAR' : status === 'stage-clear' ? `STAGE ${String(currentLevel.number).padStart(2, '0')} · ACT ${currentGame.actIndex + 1} CLEAR` : status === 'paused' ? 'PAUSED' : 'STAGE 01 · ACT 1/2 READY'}</span>
                  <span>♥×{hud.lives}</span>
                </div>
                {(status === 'won' || status === 'stage-clear') ? (
                  <>
                    <h1 className="state-title">{status === 'won' ? <>STAR<br />CHAMPION!</> : <>ACT<br />CLEAR!</>}</h1>
                    <p className="state-copy">{stateCopy}</p>
                    <div className="record-strip">
                      <span>TIME <strong>{formatTime(hud.time)}</strong></span>
                      <span className="record-divider" />
                      <span>PARCELS <strong>{hud.parcels}</strong></span>
                      <span className="record-divider" />
                      <span>BEST <strong>{bestTimeLabel}</strong></span>
                    </div>
                    {actResult && (
                      <div className="rank-result" data-testid="act-rank-result">
                        <div className={`rank-badge rank-${actResult.rank.toLowerCase()}`}>
                          <span>RANK</span><strong data-testid="act-rank">{actResult.rank}</strong>
                        </div>
                        <div className="rank-stats">
                          <div><span>ACT SCORE</span><strong data-testid="act-score">{actResult.total.toLocaleString()}</strong></div>
                          <div><span>TIME · {formatTime(actResult.timeSeconds)}</span><strong>+{actResult.timePoints.toLocaleString()}</strong></div>
                          <div><span>PARCELS · {actResult.parcelsAtFinish}</span><strong>+{actResult.parcelPoints.toLocaleString()}</strong></div>
                          <div><span>RAIL TRICKS · {actResult.railTricks}</span><strong>+{actResult.trickPoints.toLocaleString()}</strong></div>
                          <div><span>BOOST · {actResult.boostSeconds.toFixed(1)}S</span><strong>+{actResult.boostPoints.toLocaleString()}</strong></div>
                        </div>
                        <div className="rank-scale">S 9500+ · A 8000+ · B 6500+ · C 5000+ · D 3500+ · E</div>
                      </div>
                    )}
                    <div style={{ height: 16 }} />
                    <button type="button" className="primary-action" data-testid={status === 'won' ? 'button-retry' : 'button-next-stage'} onClick={status === 'won' ? () => startRun() : advanceStage}>
                      <span>{status === 'won' ? 'PLAY AGAIN' : `NEXT: ${nextActLabel}`}</span><span className="action-arrow" aria-hidden="true">▶</span>
                    </button>
                  </>
                ) : status === 'gameover' ? (
                  <>
                    <h1 className="state-title">GAME<br />OVER</h1>
                    <p className="state-copy">{stateCopy}</p>
                    <div className="record-strip">
                      <span>SCORE <strong>{hud.score}</strong></span>
                      <span className="record-divider" />
                      <span>STAGE <strong>{String(currentLevel.number).padStart(2, '0')}/{String(LEVELS.length).padStart(2, '0')} · ACT {currentGame.actIndex + 1}/2</strong></span>
                    </div>
                    <div style={{ height: 16 }} />
                    <button type="button" className="primary-action" data-testid="button-gameover-retry" onClick={retryStage}>
                      <span>RESTART AT STAGE 01</span><span className="action-arrow" aria-hidden="true">▶</span>
                    </button>
                  </>
                ) : (
                  <>
                    <h1 className="state-title">{status === 'paused' ? <>PAUSED</> : <>CATCH THE<br />STARLIGHT</>}</h1>
                    <p className="state-copy">{stateCopy}</p>
                    {status === 'ready' && (
                      <div className="key-legend" aria-label="Keyboard controls">
                        <span className="keycap">←/→ SKATE</span>
                        <span className="keycap">SPACE JUMP</span>
                        <span className="keycap">↓/S TUCK</span>
                        <span className="keycap">X/SHIFT TRICK</span>
                      </div>
                    )}
                    <button
                      type="button"
                      className="primary-action"
                      data-testid={status === 'ready' ? 'button-start' : 'button-resume'}
                      onClick={status === 'ready' ? () => startRun() : togglePause}
                    >
                      <span>{status === 'ready' ? 'START RUN' : 'RESUME'}</span>
                      <span className="action-arrow" aria-hidden="true">▶</span>
                    </button>
                    {status === 'paused' && (
                      <div className="secondary-row">
                        <button type="button" className="quiet-action" data-testid="button-restart-paused" onClick={retryStage}>RETRY STAGE</button>
                      </div>
                    )}
                    {status === 'ready' && (
                      <div className="record-strip" data-testid="status-best-record">
                        <span>BEST <strong>{bestTimeLabel}</strong></span>
                        <span className="record-divider" />
                        <span>TOP SCORE <strong>{record.bestScore}</strong></span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </section>
        <ol className="stage-map" aria-label="Nine stages, each with two acts">
          {LEVELS.map((level, index) => (
            <li key={level.number} className={index === gameRef.current.levelIndex ? 'stage-current' : index < gameRef.current.levelIndex || status === 'won' ? 'stage-complete' : ''} data-testid={`stage-${level.number}`}>
              <button
                type="button"
                className="stage-select"
                onClick={() => startRun(index)}
                disabled={status !== 'ready' && status !== 'won'}
                aria-label={`Start at Stage ${String(level.number).padStart(2, '0')}: ${level.title}`}
              >
                <b>STAGE {String(level.number).padStart(2, '0')}</b><span>{level.title} · 2 ACTS</span>
              </button>
            </li>
          ))}
        </ol>

        <div className="control-dock" aria-label="Touch game controls">
          <div className="touch-cluster">
            <button
              type="button"
              className={`touch-button ${inputRef.current.left ? 'is-held' : ''}`}
              data-testid="touch-left"
              aria-label="Move left"
              onPointerDown={setTouch('left', true)}
              onPointerUp={setTouch('left', false)}
              onPointerCancel={setTouch('left', false)}
              onLostPointerCapture={() => setInput('left', false)}
            >←</button>
            <button
              type="button"
              className={`touch-button ${inputRef.current.right ? 'is-held' : ''}`}
              data-testid="touch-right"
              aria-label="Move right"
              onPointerDown={setTouch('right', true)}
              onPointerUp={setTouch('right', false)}
              onPointerCancel={setTouch('right', false)}
              onLostPointerCapture={() => setInput('right', false)}
            >→</button>
          </div>
          <div className="touch-cluster">
            <button
              type="button"
              className="touch-button wide"
              data-testid="touch-roll"
              aria-label="Hold Down to crouch and conserve momentum"
              onPointerDown={setTouch('roll', true)}
              onPointerUp={setTouch('roll', false)}
              onPointerCancel={setTouch('roll', false)}
              onLostPointerCapture={() => setInput('roll', false)}
            >↓ TUCK</button>
            <button
              type="button"
              className="touch-button wide trick-btn"
              data-testid="touch-trick"
              aria-label="Rail trick"
              onPointerDown={setTouch('trick', true)}
              onPointerUp={setTouch('trick', false)}
              onPointerCancel={setTouch('trick', false)}
              onLostPointerCapture={() => setInput('trick', false)}
            >★ TRICK</button>
            <button
              type="button"
              className="touch-button wide"
              data-testid="touch-jump"
              aria-label="Jump"
              onPointerDown={setTouch('jump', true)}
              onPointerUp={setTouch('jump', false)}
              onPointerCancel={setTouch('jump', false)}
              onLostPointerCapture={() => setInput('jump', false)}
            >JUMP</button>
          </div>
        </div>

        <footer className="below-game">
          <div className="below-left"><span className="route-mark">★</span><span>100 STAR PARCELS = 1UP · MORE PARCELS = FASTER BOOST!</span></div>
          <div className="below-right">X/SHIFT: RAIL TRICK · ↓ TUCK · SLOPE JUMP: HIGH ROAD</div>
        </footer>
      </div>
    </main>
  );
}

export default App;

