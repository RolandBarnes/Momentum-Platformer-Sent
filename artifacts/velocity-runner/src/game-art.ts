import { LEVELS, PLAYER_HEIGHT, terrainHeight, railHeight, type Platform, type Rail, type GameState, type LevelDefinition } from './game-data';

const W = 1000;
const H = 560;
const P = 3.125;
type Palette = {
  sky: string; far: string; mid: string; near: string; top: string; side: string;
  trim: string; accent: string; hazard: string; coin: string;
};

const palettes: Record<LevelDefinition['theme'], Palette> = {
  'city-night': { sky: '#111b3a', far: '#23365a', mid: '#31476b', near: '#27334f', top: '#7586a5', side: '#455473', trim: '#a8c5d8', accent: '#f2a8c4', hazard: '#ec7191', coin: '#ffd878' },
  'star-bedroom': { sky: '#51466f', far: '#79658e', mid: '#a27e9d', near: '#735a82', top: '#efb6c4', side: '#a76588', trim: '#ffe2cd', accent: '#f080ad', hazard: '#b75b8b', coin: '#ffe08a' },
  'forest-dawn': { sky: '#f5b5a4', far: '#ad796f', mid: '#587d68', near: '#345e55', top: '#a9a96e', side: '#65744b', trim: '#f6d38d', accent: '#f19c79', hazard: '#d66e54', coin: '#ffdf75' },
  'snow-twinkle': { sky: '#1b2b5c', far: '#4b6ca8', mid: '#78a5db', near: '#5a82bd', top: '#eef8ff', side: '#699ad3', trim: '#7ef5ff', accent: '#ff82c4', hazard: '#74e8ff', coin: '#ffe57a' },
  'desert-oasis': { sky: '#3fa7d6', far: '#d69754', mid: '#c97e3f', near: '#9d5d33', top: '#f4c77b', side: '#ba7741', trim: '#46e2d4', accent: '#ff964f', hazard: '#e05848', coin: '#ffe56b' },
  'levitated-ruin': { sky: '#241d4a', far: '#3e336b', mid: '#51497d', near: '#3a345c', top: '#9ea8bd', side: '#5b617d', trim: '#5ef0d4', accent: '#c98aff', hazard: '#a864ff', coin: '#ffe57f' },
  'airship-fortress': { sky: '#5c2338', far: '#8c3b36', mid: '#633834', near: '#4a2826', top: '#b87744', side: '#6e3f27', trim: '#ffd15c', accent: '#e84545', hazard: '#404558', coin: '#ffe266' },
  'neon-circuit': { sky: '#111a35', far: '#1d2a4a', mid: '#243655', near: '#172b43', top: '#536b86', side: '#2b405f', trim: '#54e5dc', accent: '#f46dbb', hazard: '#ff53a8', coin: '#ffe278' },
  'night-palace': { sky: '#111631', far: '#202849', mid: '#29385a', near: '#202947', top: '#8994ae', side: '#4d587d', trim: '#f0d78d', accent: '#d7b8e8', hazard: '#a782c6', coin: '#ffdf83' },
};

function snap(n: number): number { return Math.floor(n / P) * P; }
function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(snap(x), snap(y), Math.ceil(w / P) * P, Math.ceil(h / P) * P);
}
const F = P / 2;
function fsnap(n: number): number { return Math.floor(n / F) * F; }
function fb(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(fsnap(x), fsnap(y), Math.max(F, Math.round(w / F) * F), Math.max(F, Math.round(h / F) * F));
}
// Checker dither band: fine pixels alternating, used instead of smooth gradients.
function dither(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, step = 2) {
  ctx.fillStyle = color;
  const x0 = fsnap(x), y0 = fsnap(y);
  for (let r = 0; r * F < h; r += 1) for (let c = (r % 2); c * F < w; c += step) {
    const px = x0 + c * F;
    if (px < -F || px > W) continue;
    ctx.fillRect(px, y0 + r * F, F, F);
  }
}
function skyBands(ctx: CanvasRenderingContext2D, top: number, bands: string[], bandH: number) {
  for (let i = 0; i < bands.length; i += 1) {
    block(ctx, 0, top + i * bandH, W, bandH + P, bands[i]);
    if (i > 0) dither(ctx, 0, top + i * bandH - 3 * F, W, 3 * F, bands[i - 1], 2);
  }
}
function poly(ctx: CanvasRenderingContext2D, points: number[][], color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(snap(points[0][0]), snap(points[0][1]));
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(snap(points[i][0]), snap(points[i][1]));
  ctx.closePath();
  ctx.fill();
}
function screenX(worldX: number, camera: number, parallax = 1): number {
  return worldX - camera * parallax;
}
function repeatX(world: number, camera: number, parallax: number, span: number): number {
  const shifted = world - camera * parallax;
  return ((shifted % span) + span) % span;
}

function drawMoon(ctx: CanvasRenderingContext2D, x: number, y: number, crescent: boolean, phase: number) {
  const r = 43;
  block(ctx, x - 34, y - 38, 68, 75, '#fff0bd');
  block(ctx, x - 27, y - 44, 53, 86, '#fff0bd');
  block(ctx, x - 41, y - 27, 82, 53, '#fff0bd');
  block(ctx, x - 26, y - 31, 46, 56, '#fff7d9');
  if (crescent) {
    block(ctx, x + 8, y - 42, 35, 78, palettes['city-night'].sky);
    block(ctx, x + 2, y - 30, 31, 54, palettes['city-night'].sky);
  }
  fb(ctx, x - 22, y - 34, 10, F, '#fffef4');
  fb(ctx, x - 28, y - 22, F, 12, '#fffbe8');
  dither(ctx, x + 18, y - 30, 20, 50, '#f3dca0', 3);
  fb(ctx, x + 24, y + 16, 6, 4, '#ecd39a');
  fb(ctx, x - 30, y - 10, 4, 4, '#f0dba6');
  const eyeY = y - 1;
  fb(ctx, x - 14, eyeY + F, F, F, '#fff7d9');
  fb(ctx, x + 9, eyeY + F, F, F, '#fff7d9');
  block(ctx, x - 15, eyeY, 5, 8, '#524866');
  block(ctx, x + 8, eyeY, 5, 8, '#524866');
  block(ctx, x - 21, y + 9, 7, 3, '#ee9c9d');
  block(ctx, x + 13, y + 9, 7, 3, '#ee9c9d');
  block(ctx, x - 4, y + 11, 8, 3, '#bd7480');
  block(ctx, x - 7, y + 8, 3, 3, '#bd7480');
  if (phase % 2 === 0) {
    block(ctx, x - r - 13, y - 27, 6, 6, '#fff0bd');
    block(ctx, x + r + 5, y + 18, 6, 6, '#fff0bd');
  }
}

function drawCity(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  const sky = palettes['city-night'].sky;
  skyBands(ctx, 0, ['#0d1530', sky, '#1a2549', '#272f5a', '#3a3463'], 80);
  for (let i = 0; i < 24; i += 1) {
    const x = repeatX(i * 79 + 19, camera, .08, 1250) - 100;
    const y = 28 + ((i * 47) % 205);
    block(ctx, x, y, i % 4 === 0 ? 6 : 3, 3, i % 3 ? '#cbd5ef' : '#f9dc9d');
  }
  drawMoon(ctx, 790 - camera * .045, 116, false, Math.floor(now / 500));
  for (let i = 0; i < 13; i += 1) {
    const x = repeatX(i * 126 - 8, camera, .16, 1560) - 120;
    const width = 66 + (i % 3) * 18;
    const height = 105 + (i * 37 % 90);
    block(ctx, x, 344 - height, width, height + 90, i % 2 ? '#293b61' : '#263552');
    block(ctx, x + 8, 350 - height, width - 16, 5, '#4b6382');
    fb(ctx, x, 344 - height, F, height + 28, '#3b5180');
    dither(ctx, x + width - 8, 344 - height, 8, height + 28, '#18223c', 2);
    if (i % 3 === 0) block(ctx, x + width / 2 - 3, 326 - height, 6, 24, '#425c80');
    for (let row = 0; row < 5; row += 1) for (let col = 0; col < 3; col += 1) {
      if ((row + col + i) % 4 !== 1) block(ctx, x + 12 + col * 17, 360 - height + row * 20, 6, 9, (i + row + col) % 3 ? '#8baec5' : '#edc178');
    }
  }
  // Nearer street layer with lit window grids and rooftop signage.
  for (let i = 0; i < 9; i += 1) {
    const x = repeatX(i * 171 + 40, camera, .3, 1539) - 140;
    const w = 90 + (i % 3) * 22, h = 80 + (i * 53 % 70);
    block(ctx, x, 372 - h, w, h, '#1b2744');
    fb(ctx, x, 372 - h, F, h, '#3a5079');
    fb(ctx, x + w - F, 372 - h, F, h, '#121a31');
    fb(ctx, x, 372 - h, w, F, '#58719a');
    for (let r = 0; r < 6; r += 1) for (let c = 0; c * 12 + 14 < w; c += 1) {
      const lit = (r * 7 + c * 3 + i) % 5;
      if (lit > 1) fb(ctx, x + 8 + c * 12, 382 - h + r * 13, 6, 7, lit === 4 ? '#ffd48a' : lit === 3 ? '#f2a8c4' : '#2e4268');
      if (lit === 4) fb(ctx, x + 8 + c * 12, 382 - h + r * 13, F, F, '#fff3cf');
    }
    if (i % 2 === 0) {
      block(ctx, x + 12, 350 - h, 50, 16, '#2a2140');
      fb(ctx, x + 15, 353 - h, 44, 3, Math.floor(now / 400 + i) % 3 ? '#f58fbe' : '#8ff0dc');
      fb(ctx, x + 15, 359 - h, 28, 3, '#ffd48a');
    }
  }
  block(ctx, 0, 372, W, 188, '#1d2945');
  block(ctx, 0, 373, W, 4, '#647b9a');
  fb(ctx, 0, 372, W, F, '#9db2cc');
  dither(ctx, 0, 378, W, 6, '#2b3a5c', 2);
}

function drawBedroom(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  block(ctx, 0, 0, W, H, '#64577e');
  block(ctx, 0, 0, W, 12, '#84708e');
  for (let i = 0; i < 26; i += 1) {
    const x = repeatX(i * 59, camera, .12, 1534) - 60;
    fb(ctx, x + 12, 0, F * 2, 300, i % 2 ? '#6c5e87' : '#5d5079');
    if (i % 2) dither(ctx, x + 2, 20 + (i % 5) * 50, 10, 6, '#8a79a6', 2);
  }
  block(ctx, 0, 297, W, 12, '#d6a5b5');
  fb(ctx, 0, 297, W, F, '#ffe2cd');
  fb(ctx, 0, 308, W, F, '#8a5a7c');
  block(ctx, 0, 309, W, 251, '#4b3d67');
  for (let i = 0; i < 30; i += 1) {
    const x = repeatX(i * 41, camera, .3, 1230) - 40;
    fb(ctx, x, 309, F, 251, '#5a4b78');
  }
  // Wallpaper paneling and tiny star motifs.
  for (let i = 0; i < 12; i += 1) {
    const x = repeatX(i * 118, camera, .12, 1416) - 100;
    block(ctx, x, 42, 3, 255, '#8d7695');
    block(ctx, x + 28, 85 + (i % 3) * 37, 6, 6, '#f6d1ce');
    block(ctx, x + 34, 82 + (i % 3) * 37, 3, 3, '#f6d1ce');
    block(ctx, x + 25, 91 + (i % 3) * 37, 3, 3, '#f6d1ce');
  }
  // Picture frames and an oversized canopy bed.
  for (let i = 0; i < 4; i += 1) {
    const x = repeatX(138 + i * 275, camera, .2, 1100) - 150;
    block(ctx, x, 110 + (i % 2) * 23, 68, 73, '#d8a5a4');
    block(ctx, x + 6, 116 + (i % 2) * 23, 56, 61, '#f7d9c6');
    block(ctx, x + 18, 135 + (i % 2) * 23, 30, 6, '#bb8aaa');
    block(ctx, x + 29, 124 + (i % 2) * 23, 7, 32, '#bb8aaa');
  }
  block(ctx, 622 - camera * .12, 250, 365, 120, '#604c72');
  block(ctx, 610 - camera * .12, 239, 375, 22, '#d29aad');
  block(ctx, 645 - camera * .12, 263, 323, 104, '#b783a0');
  block(ctx, 650 - camera * .12, 266, 112, 31, '#ffe1cf');
  block(ctx, 776 - camera * .12, 266, 175, 31, '#f0bdc7');
  block(ctx, 625 - camera * .12, 222, 17, 150, '#e6b1bc');
  block(ctx, 963 - camera * .12, 218, 16, 154, '#e6b1bc');
  block(ctx, 634 - camera * .12, 209, 334, 11, '#f3cad0');
  { const bx = 645 - camera * .12;
    for (let q = 0; q < 12; q += 1) { fb(ctx, bx + q * 27, 300, F, 66, '#9c6b8c'); dither(ctx, bx + q * 27 + 4, 330, 18, 30, '#a2708f', 3); }
    fb(ctx, bx, 263, 323, F, '#f6cbd6');
    fb(ctx, bx + 5, 268, 100, F, '#fff4ea');
    fb(ctx, bx + 131, 268, 160, F, '#ffd9e0');
    for (let q = 0; q < 6; q += 1) fb(ctx, bx + 5 + q * 55, 212, 20, 3, '#ffe9c4'); }
  // Wide satin ribbon loops frame the room; the bow drifts gently.
  const sway = Math.sin(now * .001) * 5;
  poly(ctx, [[90, 48], [150, 102], [112 + sway, 170], [88, 142], [124, 105]], '#e98fae');
  poly(ctx, [[150, 102], [229, 43], [208, 128], [170, 152]], '#f6bfd0');
  block(ctx, 141 + sway, 96, 19, 18, '#f8d596');
  for (let i = 0; i < 8; i += 1) block(ctx, 320 + i * 94 - camera * .14, 48 + (i % 3) * 14, 7, 7, '#ffe9c4');
}

function drawForest(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  block(ctx, 0, 0, W, H, '#f2b49b');
  skyBands(ctx, 0, ['#b98aa8', '#d793a0', '#e99c91', '#f1ad96', '#f1bd9b', '#f7cfa2'], 50);
  // Dawn sun in a square pixel halo.
  block(ctx, 733 - camera * .04, 101, 104, 104, '#f9d189');
  block(ctx, 750 - camera * .04, 84, 70, 138, '#f9d189');
  block(ctx, 716 - camera * .04, 118, 137, 70, '#f9d189');
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < 11; i += 1) {
      const x = repeatX(i * 121 + layer * 37, camera, .1 + layer * .11, 1450) - 130;
      const y = 296 + layer * 39 + (i % 3) * 12;
      const crown = 68 + (i % 3) * 17;
      block(ctx, x + crown * .4, y + 42, 18, 115, layer === 0 ? '#785e55' : '#4e5848');
      block(ctx, x, y, crown, 69, layer === 0 ? '#ba786c' : layer === 1 ? '#688265' : '#3e705b');
      block(ctx, x + 13, y - 15, crown - 27, 30, layer === 0 ? '#cb8370' : layer === 1 ? '#82936c' : '#548065');
      block(ctx, x + 20, y + 17, 8, 8, '#e6a47e');
      const lit = layer === 0 ? '#e0a184' : layer === 1 ? '#a3ad7d' : '#79a274';
      const dark = layer === 0 ? '#9a6260' : layer === 1 ? '#4f6a55' : '#2c5849';
      fb(ctx, x + 13, y - 15, crown - 27, F, lit);
      dither(ctx, x + 4, y + 2, crown * .45, 14, lit, 3);
      dither(ctx, x + crown * .5, y + 44, crown * .5, 24, dark, 2);
      fb(ctx, x + crown * .4, y + 70, F, 80, dark);
      for (let k = 0; k < 4; k += 1) fb(ctx, x + 8 + k * crown / 4, y + 30 + (k % 2) * 12, F * 2, F, lit);
    }
  }
  for (let i = 0; i < 12; i += 1) {
    const x = repeatX(i * 93 + 40, camera, .25, 1200) - 80;
    const y = 152 + (i * 29 % 170);
    block(ctx, x, y, 5, 5, i % 2 ? '#ffe7ad' : '#fff0cf');
    block(ctx, x - 3, y + 3, 11, 3, '#f2c7a4');
  }
  for (let i = 0; i < 6; i += 1) {
    const x = repeatX(i * 211, camera, .05, 1266) - 100;
    fb(ctx, x, 60 + i * 23, 120, 4, '#fbd6c0');
    fb(ctx, x + 20, 56 + i * 23, 60, F, '#fff0e2');
    dither(ctx, x - 10, 64 + i * 23, 140, 3, '#e8a3a4', 2);
  }
  const t = Math.floor(now / 300);
  for (let i = 0; i < 7; i += 1) {
    const x = repeatX(i * 157 + t * 3, camera, .35, 1100) - 50;
    fb(ctx, x, 230 + ((i * 41 + t) % 90), F, F, (i + t) % 2 ? '#fff6b8' : '#ffe0a0');
  }
}

function drawSnow(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  // Twinkle Snow (Sonic Advance 3) + Ice Paradise (Sonic Advance 2) 32-bit pixel winter sky.
  skyBands(ctx, 0, ['#131e46', '#1e3066', '#2e4c8e', '#4973b8', '#75a6df', '#a6d2f5'], 66);
  // Shimmering pixel aurora ribbons in cyan, mint, and starlight pink.
  const wave = Math.floor(now / 180);
  for (let i = 0; i < 18; i += 1) {
    const x = repeatX(i * 68, camera, .06, 1224) - 80;
    const ay = 48 + Math.round(Math.sin(i * .55 + wave * .25) * 20);
    block(ctx, x, ay, 48, 8, '#74f2e8');
    dither(ctx, x, ay + 8, 48, 12, '#9ce0ff', 2);
    if (i % 3 === 0) fb(ctx, x + 8, ay - 4, 28, 4, '#f7a8dc');
  }
  // Twinkling winter stars.
  for (let i = 0; i < 24; i += 1) {
    const x = repeatX(i * 73 + 17, camera, .07, 1300) - 90;
    const y = 20 + ((i * 39) % 150);
    const bright = (i + Math.floor(now / 360)) % 3 === 0;
    block(ctx, x, y, bright ? 6 : 3, 3, bright ? '#fff8d4' : '#cdeeff');
    if (bright) block(ctx, x + 1.5, y - 3, 3, 9, '#fff8d4');
  }
  // Distant Ice Paradise crystal palace spires & glacial peaks.
  for (let i = 0; i < 8; i += 1) {
    const x = repeatX(i * 192 - 20, camera, .12, 1536) - 160;
    const peakY = 175 + (i % 3) * 26;
    poly(ctx, [[x, 385], [x + 56, peakY], [x + 114, 385]], '#5882be');
    poly(ctx, [[x + 56, peakY], [x + 114, 385], [x + 76, 385]], '#3f639e');
    poly(ctx, [[x + 38, peakY + 46], [x + 56, peakY], [x + 74, peakY + 46]], '#e6f7ff');
    fb(ctx, x + 54, peakY + 6, F, 44, '#ffffff');
    if (i % 2 === 0) {
      // Crystal dome turret.
      block(ctx, x + 42, peakY - 22, 28, 26, '#84d8f7');
      block(ctx, x + 48, peakY - 34, 16, 14, '#c8f5ff');
      block(ctx, x + 54, peakY - 46, 4, 14, '#ffe996');
      fb(ctx, x + 46, peakY - 16, 6, 10, '#fff4b8');
    }
  }
  // Midground snow-draped pines and Twinkle Snow glowing frost lanterns.
  for (let i = 0; i < 12; i += 1) {
    const x = repeatX(i * 116 + 24, camera, .24, 1392) - 100;
    const baseY = 368 + (i % 2) * 14;
    block(ctx, x + 19, baseY - 14, 10, 32, '#4d5d86');
    poly(ctx, [[x, baseY - 10], [x + 24, baseY - 64], [x + 48, baseY - 10]], '#3b6a8c');
    poly(ctx, [[x + 5, baseY - 38], [x + 24, baseY - 82], [x + 43, baseY - 38]], '#5289ab');
    poly(ctx, [[x + 12, baseY - 56], [x + 24, baseY - 82], [x + 36, baseY - 56]], '#eef9ff');
    if (i % 2 === 0) {
      // Glowing winter festival lantern post.
      const lx = x + 64;
      block(ctx, lx, baseY - 52, 4, 62, '#7d98c4');
      block(ctx, lx - 6, baseY - 62, 16, 14, '#ff88c8');
      block(ctx, lx - 3, baseY - 59, 10, 8, Math.floor(now / 320 + i) % 2 ? '#fff4b5' : '#8ef5ff');
      fb(ctx, lx - 8, baseY - 65, 20, 3, '#eef8ff');
    }
  }
  // Snowdrift horizon bank.
  block(ctx, 0, 372, W, 188, '#c2e2f7');
  block(ctx, 0, 372, W, 8, '#f4fbff');
  dither(ctx, 0, 382, W, 16, '#8cbde6', 2);
  // Falling 32-bit pixel snowflakes.
  const drift = Math.floor(now / 45);
  for (let i = 0; i < 28; i += 1) {
    const sx = repeatX(i * 59 - drift * (1 + (i % 2)), camera, .35, 1180) - 60;
    const sy = ((i * 43 + drift * (2 + (i % 2))) % 460);
    const sz = i % 4 === 0 ? 6 : 3;
    block(ctx, sx, sy, sz, sz, i % 3 === 0 ? '#ffffff' : '#c6f2ff');
  }
}

function drawDesertOasis(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  // 32-bit Sand Oasis (Sonic & the Secret Rings) + Sandopolis Act 1 (Sonic & Knuckles).
  skyBands(ctx, 0, ['#2c84c7', '#43a5db', '#6cc6df', '#b4dfc7', '#f6d897', '#f5b871'], 64);
  // Blazing pixel sun with stepped golden halo.
  const sunX = 760 - camera * .04;
  block(ctx, sunX - 38, 62, 76, 76, '#ffe585');
  block(ctx, sunX - 28, 52, 56, 96, '#ffe585');
  block(ctx, sunX - 48, 72, 96, 56, '#ffe585');
  block(ctx, sunX - 24, 72, 48, 48, '#fff8cf');
  // Distant Sandopolis Act 1 stepped sandstone pyramids.
  for (let i = 0; i < 6; i += 1) {
    const x = repeatX(i * 250 - 30, camera, .1, 1500) - 180;
    const h = 118 + (i % 2) * 34;
    const baseY = 344;
    poly(ctx, [[x, baseY], [x + h, baseY - h], [x + h * 2, baseY]], '#e0a55a');
    poly(ctx, [[x + h, baseY - h], [x + h * 2, baseY], [x + h + 24, baseY]], '#b26d39');
    poly(ctx, [[x + h - 18, baseY - h + 18], [x + h, baseY - h], [x + h + 18, baseY - h + 18]], '#ffe587');
    for (let s = 1; s < 5; s += 1) {
      fb(ctx, x + s * 22, baseY - s * 22, h * 2 - s * 44, F, '#c78342');
    }
  }
  // Golden rolling dunes.
  for (let i = 0; i < 10; i += 1) {
    const x = repeatX(i * 155, camera, .18, 1550) - 140;
    const y = 312 + (i % 2) * 18;
    poly(ctx, [[x - 30, 390], [x + 65, y], [x + 170, 390]], '#e8af62');
    poly(ctx, [[x + 65, y], [x + 170, 390], [x + 95, 390]], '#c68142');
    fb(ctx, x + 40, y + 6, 48, F, '#ffd996');
  }
  // Sand Oasis turquoise lagoon with shimmering pixel ripples & carved ruin arches.
  block(ctx, 0, 356, W, 204, '#24a8b8');
  block(ctx, 0, 356, W, 10, '#6ff2e8');
  const glint = Math.floor(now / 180);
  for (let i = 0; i < 16; i += 1) {
    const wx = repeatX(i * 78 + (glint % 4) * 8, camera, .28, 1248) - 60;
    const wy = 374 + (i % 5) * 26;
    fb(ctx, wx, wy, 28 + (i % 3) * 10, 3, i % 2 ? '#aefcf5' : '#40d2db');
  }
  // Midground Sand Oasis sandstone ruin arches & palm trees.
  for (let i = 0; i < 8; i += 1) {
    const x = repeatX(i * 186 + 32, camera, .26, 1488) - 140;
    if (i % 2 === 0) {
      // Carved sandstone ruin archway with turquoise mosaic band.
      block(ctx, x, 266, 18, 96, '#d99a54');
      block(ctx, x + 58, 266, 18, 96, '#d99a54');
      block(ctx, x - 6, 254, 88, 16, '#f0be74');
      block(ctx, x + 4, 258, 68, 6, '#39cfc8');
      fb(ctx, x, 266, F, 96, '#ffe0a3');
      fb(ctx, x + 14, 266, F, 96, '#9e6232');
      fb(ctx, x + 72, 266, F, 96, '#9e6232');
    } else {
      // Oasis date palm with swaying pixel fronds.
      const sway = Math.round(Math.sin(now * .002 + i) * 3);
      block(ctx, x + 22, 268, 12, 92, '#8c5532');
      for (let r = 0; r < 7; r += 1) fb(ctx, x + 22, 274 + r * 12, 12, F, '#c78550');
      block(ctx, x - 6 + sway, 254, 34, 12, '#3d8f58');
      block(ctx, x + 26 + sway, 252, 36, 12, '#3d8f58');
      block(ctx, x + 4 + sway, 242, 42, 12, '#58b368');
      block(ctx, x - 12 + sway, 264, 18, 10, '#2e7348');
      block(ctx, x + 52 + sway, 262, 18, 10, '#2e7348');
      fb(ctx, x + 10 + sway, 242, 24, F, '#8fe084');
    }
  }
}

function drawLevitatedRuin(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  // 32-bit Levitated Ruin (Sonic & the Secret Rings) floating temple skies.
  skyBands(ctx, 0, ['#151233', '#231e4d', '#372a66', '#543b78', '#7d4d7c', '#b3717e'], 66);
  // Distant drifting storm clouds and stars.
  for (let i = 0; i < 20; i += 1) {
    const x = repeatX(i * 83 + 11, camera, .06, 1360) - 80;
    const y = 20 + ((i * 37) % 140);
    block(ctx, x, y, i % 3 === 0 ? 5 : 3, 3, i % 4 === 0 ? '#7ef5e2' : '#f2d9ff');
  }
  for (let i = 0; i < 8; i += 1) {
    const x = repeatX(i * 190 + Math.floor(now / 120), camera, .09, 1520) - 180;
    const y = 115 + (i % 3) * 58;
    block(ctx, x, y, 120, 18, '#46376e');
    block(ctx, x + 18, y - 10, 76, 12, '#5d4785');
    fb(ctx, x + 22, y - 10, 56, F, '#8e6ca8');
  }
  // Floating ancient sky islands with broken temple columns & glowing cyan runes.
  for (let i = 0; i < 7; i += 1) {
    const x = repeatX(i * 214 - 20, camera, .16, 1498) - 160;
    const bob = Math.round(Math.sin(now * .0016 + i * 1.1) * 7);
    const y = 175 + (i % 3) * 44 + bob;
    // Floating stone island base.
    block(ctx, x, y, 108, 20, '#6a7291');
    fb(ctx, x, y, 108, F, '#b2bed9');
    poly(ctx, [[x + 8, y + 20], [x + 100, y + 20], [x + 76, y + 54], [x + 48, y + 70], [x + 24, y + 48]], '#454a6b');
    // Broken marble columns & glowing rune tablet.
    block(ctx, x + 14, y - 54, 14, 54, '#8d98b8');
    block(ctx, x + 78, y - 38, 14, 38, '#8d98b8');
    block(ctx, x + 10, y - 58, 22, 6, '#c2cde6');
    fb(ctx, x + 14, y - 54, F, 54, '#d8e2f5');
    // Levitation crystal rune glowing beneath the island.
    const pulse = Math.floor(now / 260 + i) % 2 ? '#5ef5dc' : '#b78cff';
    block(ctx, x + 46, y + 26, 12, 16, pulse);
    fb(ctx, x + 49, y + 29, 6, 8, '#ffffff');
  }
  // Midground shattered viaduct arches hovering over abyssal mist.
  for (let i = 0; i < 9; i += 1) {
    const x = repeatX(i * 158 + 20, camera, .28, 1422) - 140;
    const y = 326 + (i % 2) * 20;
    block(ctx, x, y, 20, 140, '#3e4263');
    block(ctx, x + 74, y, 20, 140, '#3e4263');
    block(ctx, x - 4, y - 14, 102, 18, '#5b6187');
    fb(ctx, x - 4, y - 14, 102, F, '#96a0c4');
    fb(ctx, x + 36, y - 8, 22, 4, '#5ef5dc');
  }
  // Swirling lower cloud abyss.
  block(ctx, 0, 412, W, 148, '#281f47');
  dither(ctx, 0, 396, W, 24, '#4c3870', 2);
}

function drawAirshipFortress(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  // 32-bit Bowser's Airship Fortress (Paper Mario: Sticker Star) sky armada.
  skyBands(ctx, 0, ['#2e132b', '#521d36', '#7d2d3b', '#ad453c', '#db6e44', '#f5a559'], 64);
  // Billowing storybook sunset storm clouds.
  for (let i = 0; i < 10; i += 1) {
    const x = repeatX(i * 145 + Math.floor(now / 95), camera, .12, 1450) - 160;
    const y = 278 + (i % 3) * 32;
    block(ctx, x, y, 130, 44, '#52283c');
    block(ctx, x + 22, y - 14, 84, 24, '#7a3b47');
    fb(ctx, x + 26, y - 14, 72, F, '#f5a864');
  }
  // Distant Paper Mario–style wooden flying galleons with stitched sails & propellers.
  for (let i = 0; i < 5; i += 1) {
    const x = repeatX(i * 310 + 40, camera, .16, 1550) - 220;
    const bob = Math.round(Math.sin(now * .002 + i * 1.5) * 6);
    const y = 138 + (i % 3) * 38 + bob;
    // Wooden galleon hull with bold dark craft outline.
    block(ctx, x - 2, y - 2, 114, 34, '#24121c');
    block(ctx, x, y, 110, 30, '#8c4c2b');
    block(ctx, x, y, 110, 8, '#c97a40');
    block(ctx, x + 94, y - 12, 22, 18, '#545b70'); // iron prow ram
    fb(ctx, x + 18, y + 12, 10, 10, '#ffd45e'); // brass portholes
    fb(ctx, x + 46, y + 12, 10, 10, '#ffd45e');
    fb(ctx, x + 74, y + 12, 10, 10, '#ffd45e');
    // Mast & stitched cream sail + crimson pennant.
    block(ctx, x + 48, y - 58, 8, 58, '#542c1a');
    block(ctx, x + 22, y - 48, 56, 36, '#f7ecd4');
    fb(ctx, x + 22, y - 48, 56, F, '#ffffff');
    fb(ctx, x + 24, y - 30, 52, F, '#d9c5a3');
    block(ctx, x + 40, y - 40, 18, 16, '#d93838'); // royal crest
    const flap = Math.floor(now / 150 + i) % 2 ? 4 : 0;
    block(ctx, x + 56, y - 58, 24, 10, '#e03a3a');
    block(ctx, x + 78, y - 56 + flap, 12, 6, '#ffd15c');
    // Spinning wooden propeller at stern.
    const spin = Math.floor(now / 70 + i) % 2;
    block(ctx, x - 14, y + (spin ? 2 : 10), 12, spin ? 26 : 10, '#d9a45b');
  }
  // Midground towering airship fortress masts, iron chains, and riveted deck hull.
  for (let i = 0; i < 8; i += 1) {
    const x = repeatX(i * 195, camera, .28, 1560) - 120;
    block(ctx, x, 240, 16, 170, '#4f2a1c');
    fb(ctx, x, 240, F, 170, '#8f5232');
    block(ctx, x - 18, 272, 52, 8, '#3d4257');
    fb(ctx, x - 14, 274, 4, 4, '#ffd15c');
    fb(ctx, x + 26, 274, 4, 4, '#ffd15c');
    // Royal crimson banner hanging from crossbar.
    block(ctx, x - 6, 280, 28, 42, '#c93038');
    block(ctx, x - 2, 286, 20, 4, '#ffd15c');
    block(ctx, x + 4, 296, 8, 14, '#ffd15c');
  }
  block(ctx, 0, 384, W, 176, '#381e24');
  block(ctx, 0, 384, W, 8, '#7a4228');
  fb(ctx, 0, 384, W, F, '#c97a40');
}

function drawCircuit(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  block(ctx, 0, 0, W, H, '#111a34');
  for (let i = 0; i < 16; i += 1) block(ctx, repeatX(i * 82, camera, .13, 1312) - 50, 0, 2, 337, '#1c2a49');
  for (let i = 0; i < 9; i += 1) block(ctx, 0, 31 + i * 42, W, 2, '#1c2a49');
  for (let i = 0; i < 12; i += 1) {
    const x = repeatX(i * 113 + 23, camera, .2, 1356) - 100;
    const y = 50 + (i * 37 % 210);
    const color = i % 2 ? '#3ac9cd' : '#c35a9c';
    block(ctx, x, y, 64, 3, color);
    block(ctx, x + 60, y, 3, 34 + (i % 3) * 11, color);
    block(ctx, x + 53, y + 29 + (i % 3) * 11, 10, 10, color);
    block(ctx, x + 4, y - 5, 9, 9, '#e5e9db');
    fb(ctx, x + 6, y - 3, 5, 5, '#1d2a49');
    fb(ctx, x, y + 3, 64, F, '#0d1428');
    const p = Math.floor(now / 90 + i * 5) % 20;
    fb(ctx, x + p * 3, y, 4, 3, '#f9f4d8');
  }
  for (let i = 0; i < 9; i += 1) {
    const x = repeatX(i * 147 + 40, camera, .28, 1323) - 130;
    block(ctx, x, 293, 96, 63, '#202c4b');
    block(ctx, x + 11, 306, 72, 4, i % 2 ? '#52d6d0' : '#dc62aa');
    block(ctx, x + 11, 324, 35, 4, '#62728b');
    block(ctx, x + 11, 339, 53, 4, '#465b76');
    fb(ctx, x, 293, 96, F, '#40567e');
    fb(ctx, x, 293, F, 63, '#33476b');
    dither(ctx, x + 70, 315, 22, 38, '#15203a', 2);
    for (let k = 0; k < 6; k += 1) fb(ctx, x + 6 + k * 15, 356, 4, 6, '#8e9aae');
  }
  const pulse = Math.floor(now / 260) % 2 ? '#55f1dd' : '#e869bb';
  block(ctx, 750 - camera * .1, 95, 24, 24, pulse);
  block(ctx, 757 - camera * .1, 102, 10, 10, '#f9e7ae');
}

function drawPalace(ctx: CanvasRenderingContext2D, camera: number, now: number) {
  skyBands(ctx, 0, ['#0b0f26', '#111631', '#18204a', '#232b5c', '#2e2f63'], 76);
  for (let i = 0; i < 24; i += 1) {
    const x = repeatX(i * 71 + 13, camera, .1, 1278) - 100;
    const y = 32 + (i * 43 % 214);
    block(ctx, x, y, 5, 5, i % 4 === 0 ? '#f0d78d' : '#d9d9ee');
    if (i % 3 === 0) block(ctx, x - 3, y + 6, 11, 3, '#66769b');
  }
  drawMoon(ctx, 770 - camera * .045, 118, false, Math.floor(now / 700));
  for (let i = 0; i < 9; i += 1) {
    const x = repeatX(i * 157 - 10, camera, .16, 1413) - 130;
    const width = 72 + (i % 2) * 22;
    const base = 362;
    const height = 94 + (i % 4) * 31;
    block(ctx, x, base - height, width, height + 105, i % 2 ? '#28345b' : '#222c50');
    block(ctx, x + width / 2 - 4, base - height - 36, 8, 36, '#d5bb79');
    block(ctx, x + width / 2 - 15, base - height - 8, 30, 8, '#a08e80');
    block(ctx, x + 9, base - height + 15, 7, 17, '#efcf83');
    block(ctx, x + width - 17, base - height + 15, 7, 17, '#efcf83');
    block(ctx, x + width / 2 - 3, base - height + 45, 6, 13, '#bfafd1');
    block(ctx, x + 4, base - 3, width - 8, 4, '#59688e');
    fb(ctx, x, base - height, F, height, '#3d4c7c');
    dither(ctx, x + width - 10, base - height, 10, height, '#171e3e', 2);
    for (let r = 0; r * 14 < height - 10; r += 1) fb(ctx, x + 2, base - height + 8 + r * 14, width - 4, F, '#2f3d68');
    fb(ctx, x + width / 2 - 2, base - height - 40, 4, 4, '#fff3c4');
    fb(ctx, x + 10, base - height + 15, F, 17, '#fff0c0');
    fb(ctx, x + width - 16, base - height + 15, F, 17, '#fff0c0');
  }
  block(ctx, 0, 370, W, 190, '#1a2342');
  fb(ctx, 0, 370, W, F, '#8994ae');
  for (let i = 0; i < 14; i += 1) {
    const x = repeatX(i * 90, camera, .3, 1260) - 60;
    block(ctx, x, 380, 14, 180, '#222d52');
    fb(ctx, x, 380, F, 180, '#4d5a85');
    fb(ctx, x - 4, 376, 22, 4, '#a08e80');
    dither(ctx, x + 10, 384, 4, 176, '#141a36', 2);
  }
}

function drawBackdrop(ctx: CanvasRenderingContext2D, level: LevelDefinition, game: GameState, now: number) {
  switch (level.theme) {
    case 'city-night': drawCity(ctx, game.camera, now); break;
    case 'star-bedroom': drawBedroom(ctx, game.camera, now); break;
    case 'forest-dawn': drawForest(ctx, game.camera, now); break;
    case 'snow-twinkle': drawSnow(ctx, game.camera, now); break;
    case 'desert-oasis': drawDesertOasis(ctx, game.camera, now); break;
    case 'levitated-ruin': drawLevitatedRuin(ctx, game.camera, now); break;
    case 'airship-fortress': drawAirshipFortress(ctx, game.camera, now); break;
    case 'neon-circuit': drawCircuit(ctx, game.camera, now); break;
    case 'night-palace': drawPalace(ctx, game.camera, now); break;
  }
}

function findPlatform(level: LevelDefinition, x: number) {
  return level.platforms.find((platform) => x >= platform.start - 4 && x <= platform.end + 4);
}

function mix(hex: string, t: string, k: number): string {
  const a = parseInt(hex.slice(1), 16), b = parseInt(t.slice(1), 16);
  const ch = (sh: number) => Math.round(((a >> sh) & 255) * (1 - k) + ((b >> sh) & 255) * k);
  return '#' + ((1 << 24) + (ch(16) << 16) + (ch(8) << 8) + ch(0)).toString(16).slice(1);
}
const rampCache = new Map<string, string>();
function shadeOf(c: string) { const k = 's' + c; let v = rampCache.get(k); if (!v) { v = mix(c, '#1a1536', .38); rampCache.set(k, v); } return v; }
function lightOf(c: string) { const k = 'l' + c; let v = rampCache.get(k); if (!v) { v = mix(c, '#fff2d6', .4); rampCache.set(k, v); } return v; }

function drawPlatform(ctx: CanvasRenderingContext2D, platform: Platform, camera: number, pal: Palette, theme: LevelDefinition['theme']) {
  if (platform.route === 'upper') pal = { ...pal, trim: '#ffe298' };
  if (platform.route === 'lower') pal = { ...pal, trim: '#84e6d5' };
  const { start, end } = platform;
  const shade = shadeOf(pal.side);
  const light = lightOf(pal.top);
  const x = screenX(start, camera);
  const width = end - start;
  if (x > W + 20 || x + width < -20) return;
  for (let column = Math.max(0, Math.floor(-x / P)); column * P < width && x + column * P < W; column += 1) {
    const worldX = start + column * P;
    const top = terrainHeight(platform, worldX + P / 2);
    const columnWidth = Math.min(P, end - worldX);
    block(ctx, x + column * P, top, columnWidth, 11, pal.top);
    block(ctx, x + column * P, top + 11, columnWidth, 49, pal.side);
    block(ctx, x + column * P, top, columnWidth, P, pal.trim);
    block(ctx, x + column * P, top + 60, columnWidth, P, '#252d43');
    const cx = x + column * P;
    fb(ctx, cx, top + P, F, F, column % 2 ? light : pal.top);
    fb(ctx, cx, top + 11, columnWidth, F, shade);
    fb(ctx, cx, top + 56, columnWidth, F * 2, shade);
    for (let r = 0; r < 4; r += 1) {
      const ry = top + 16 + r * 10;
      const off = (r % 2) * 4;
      if (theme === 'city-night' || theme === 'night-palace') {
        fb(ctx, cx, ry, F, F, shade);
        if ((column + off) % 8 === 0) fb(ctx, cx, ry, F, 10, shade);
        if ((column + off) % 8 === 1) fb(ctx, cx, ry + F, F, 8, light);
      } else if (theme === 'star-bedroom') {
        if ((column + r) % 6 === 0) fb(ctx, cx, ry + 2, F, F, '#ffe2cd');
        if (r === 1) fb(ctx, cx, ry, F, F, column % 2 ? '#f080ad' : pal.side);
      } else if (theme === 'forest-dawn') {
        if ((column * 7 + r * 3) % 5 === 0) fb(ctx, cx, ry + (column % 3) * 2, F, F, r < 2 ? '#8e7a4f' : shade);
        if (r === 0 && column % 3 === 0) fb(ctx, cx, top + 11, F, 4 + (column % 2) * 3, '#6d8a4f');
      } else if (theme === 'snow-twinkle') {
        if ((column + r * 3) % 6 === 0) fb(ctx, cx, ry + (column % 3), F * 2, F, '#d4f6ff');
        if ((column * 2 + r) % 7 === 0) fb(ctx, cx, ry + 4, F, F, '#4a7bb8');
        if (r === 3 && column % 5 === 0) fb(ctx, cx, top + 62, F, 4 + (column % 3) * 3, '#9beeff');
      } else if (theme === 'desert-oasis') {
        if (r % 2 === 0 && (column + off) % 8 === 0) fb(ctx, cx, ry, F, 10, '#8c4e24');
        if ((column + r * 2) % 9 === 0) fb(ctx, cx, ry + 2, F * 2, F, '#ffe099');
        if (r === 1 && column % 6 === 0) fb(ctx, cx, ry, F, F, '#46e2d4');
      } else if (theme === 'levitated-ruin') {
        fb(ctx, cx, ry, F, F, shade);
        if ((column + off) % 7 === 0) fb(ctx, cx, ry, F, 10, '#363b59');
        if (r === 1 && column % 10 === 0) fb(ctx, cx, ry + 2, F * 2, F, '#5ef0d4');
      } else if (theme === 'airship-fortress') {
        if (r === 0 || r === 2) fb(ctx, cx, ry, columnWidth, F, '#422215');
        if (column % 10 === 0 && (r === 1 || r === 3)) fb(ctx, cx, ry + 2, F * 2, F * 2, '#ffd15c');
      } else if (theme === 'neon-circuit') {
        if (r === 2) fb(ctx, cx, ry, F, F, column % 4 === 0 ? pal.trim : shade);
        if (column % 16 === r * 3) fb(ctx, cx, ry - 8, F, 16, '#1d2c4a');
      }
    }
  }
  const firstTile = Math.max(0, Math.floor((-x) / 62));
  for (let i = firstTile; x + i * 62 < W; i += 1) {
    const tx = x + i * 62 + 12;
    if (tx + 25 > x + width) break;
    const top = terrainHeight(platform, tx + camera);
    if (theme === 'city-night') {
      block(ctx, tx, top + 19, 17, 12, '#29324b');
      block(ctx, tx + 4, top + 22, 4, 5, '#ffd78a');
    } else if (theme === 'star-bedroom') {
      block(ctx, tx, top + 18, 25, 4, '#f4c1c8');
      block(ctx, tx + 8, top + 28, 5, 5, '#ffe9c7');
    } else if (theme === 'forest-dawn') {
      block(ctx, tx, top + 18, 15, 5, '#81935e');
      block(ctx, tx + 10, top + 26, 5, 4, '#c8ad73');
    } else if (theme === 'snow-twinkle') {
      block(ctx, tx, top + 17, 22, 5, '#b6ecff');
      block(ctx, tx + 14, top + 27, 9, 6, '#eefaff');
    } else if (theme === 'desert-oasis') {
      block(ctx, tx, top + 18, 24, 5, '#46e2d4');
      block(ctx, tx + 6, top + 28, 12, 6, '#ffd980');
    } else if (theme === 'levitated-ruin') {
      block(ctx, tx, top + 18, 18, 4, '#5ef0d4');
      block(ctx, tx + 8, top + 26, 6, 8, '#c98aff');
    } else if (theme === 'airship-fortress') {
      block(ctx, tx, top + 17, 26, 14, '#474c63');
      block(ctx, tx + 4, top + 21, 5, 5, '#ffd15c');
      block(ctx, tx + 17, top + 21, 5, 5, '#ffd15c');
    } else if (theme === 'neon-circuit') {
      block(ctx, tx, top + 20, 25, 3, pal.trim);
      block(ctx, tx + 19, top + 23, 3, 9, pal.accent);
      block(ctx, tx + 5, top + 31, 6, 4, '#b6e5db');
    } else {
      block(ctx, tx, top + 17, 22, 4, '#6b789a');
      block(ctx, tx + 8, top + 28, 5, 5, '#edcf83');
    }
  }
}

function drawRouteSigns(ctx: CanvasRenderingContext2D, level: LevelDefinition, camera: number) {
  for (const index of [0, 3]) {
    const platform = level.platforms[index];
    const xWorld = platform.start + (platform.end - platform.start) * .58;
    const x = screenX(xWorld, camera);
    if (x < -60 || x > W + 60) continue;
    const y = terrainHeight(platform, xWorld);
    block(ctx, x, y - 62, 5, 62, '#5d5876');
    block(ctx, x - 14, y - 69, 39, 28, '#343352');
    poly(ctx, [[x - 7, y - 52], [x + 6, y - 65], [x + 19, y - 52]], '#ffe298');
    block(ctx, x + 2, y - 54, 8, 10, '#ffe298');
    const edge = screenX(platform.end - 48, camera);
    const edgeY = terrainHeight(platform, platform.end - 48);
    block(ctx, edge - 8, edgeY - 27, 25, 21, '#343352');
    block(ctx, edge + 1, edgeY - 25, 6, 9, '#84e6d5');
    poly(ctx, [[edge - 4, edgeY - 17], [edge + 4, edgeY - 9], [edge + 12, edgeY - 17]], '#84e6d5');
  }
}

function drawHazard(ctx: CanvasRenderingContext2D, xWorld: number, kind: LevelDefinition['hazardKind'], top: number, camera: number, pal: Palette, now: number) {
  const x = screenX(xWorld, camera);
  if (x < -50 || x > W + 50) return;
  if (kind === 'street') {
    for (let i = 0; i < 3; i += 1) {
      const sx = x - 20 + i * 15;
      poly(ctx, [[sx, top], [sx + 8, top - 25], [sx + 16, top]], pal.hazard);
      block(ctx, sx + 6, top - 19, 4, 7, '#ffd3cc');
    }
    block(ctx, x - 22, top - 3, 48, 4, '#6d4467');
  } else if (kind === 'toy') {
    block(ctx, x - 17, top - 21, 34, 18, '#cb668b');
    block(ctx, x - 11, top - 28, 22, 8, '#f5c1a9');
    block(ctx, x - 13, top - 17, 7, 6, '#ffe1a2');
    block(ctx, x + 6, top - 17, 7, 6, '#ffe1a2');
    block(ctx, x - 21, top - 4, 8, 5, '#734a67');
    block(ctx, x + 13, top - 4, 8, 5, '#734a67');
  } else if (kind === 'thorn') {
    for (let i = 0; i < 4; i += 1) {
      poly(ctx, [[x - 27 + i * 14, top], [x - 20 + i * 14, top - 23 - (i % 2) * 6], [x - 13 + i * 14, top]], i % 2 ? '#43805d' : '#d47d67');
      block(ctx, x - 19 + i * 14, top - 18 - (i % 2) * 6, 3, 7, '#f4c992');
    }
  } else if (kind === 'icicle') {
    for (let i = 0; i < 3; i += 1) {
      const sx = x - 21 + i * 15;
      const peak = 24 + (i === 1 ? 8 : 0);
      poly(ctx, [[sx, top], [sx + 8, top - peak], [sx + 16, top]], '#74e8ff');
      poly(ctx, [[sx + 8, top - peak], [sx + 16, top], [sx + 10, top]], '#3f7ac2');
      block(ctx, sx + 5, top - peak + 6, 3, 9, '#ffffff');
    }
    block(ctx, x - 23, top - 4, 48, 5, '#d6f5ff');
  } else if (kind === 'scarab') {
    // Sand Oasis / Sandopolis golden sandstone spike trap.
    for (let i = 0; i < 3; i += 1) {
      const sx = x - 21 + i * 15;
      poly(ctx, [[sx, top], [sx + 8, top - 24 - (i === 1 ? 6 : 0)], [sx + 16, top]], '#e69b3e');
      block(ctx, sx + 6, top - 16, 4, 6, '#46e2d4');
    }
    block(ctx, x - 22, top - 5, 48, 6, '#8c4b23');
    block(ctx, x - 18, top - 4, 40, 3, '#ffd978');
  } else if (kind === 'rune') {
    // Levitated Ruin cursed crystal spire.
    poly(ctx, [[x - 16, top], [x, top - 32], [x + 16, top]], '#7e4ce0');
    poly(ctx, [[x - 8, top], [x, top - 24], [x + 8, top]], '#5ef0d4');
    block(ctx, x - 20, top - 5, 40, 6, '#4c5273');
  } else if (kind === 'cannon') {
    // Paper Mario: Sticker Star–style iron cannon turret with spiked rim.
    block(ctx, x - 20, top - 10, 40, 10, '#303447');
    block(ctx, x - 14, top - 26, 28, 18, '#4a506b');
    block(ctx, x - 10, top - 22, 20, 6, '#1f2230');
    block(ctx, x - 18, top - 16, 6, 6, '#ffd15c');
    block(ctx, x + 12, top - 16, 6, 6, '#ffd15c');
    const spark = Math.floor(now / 180) % 2 ? '#ffe052' : '#ff5733';
    block(ctx, x - 3, top - 32, 6, 6, spark);
  } else if (kind === 'laser') {
    const active = Math.floor(now / 500) % 3 !== 0;
    block(ctx, x - 20, top - 7, 40, 7, '#364965');
    block(ctx, x - 16, top - 34, 8, 30, '#657895');
    block(ctx, x + 8, top - 34, 8, 30, '#657895');
    block(ctx, x - 10, top - 29, 20, 4, '#e661a9');
    if (active) block(ctx, x - 5, top - 27, 10, 28, '#ff63b4');
  } else {
    block(ctx, x - 19, top - 11, 38, 11, '#4c4167');
    block(ctx, x - 14, top - 24, 28, 17, '#76628d');
    block(ctx, x - 7, top - 29, 14, 8, '#b9a0ca');
    block(ctx, x - 10, top - 19, 5, 4, '#f0d78d');
    block(ctx, x + 5, top - 19, 5, 4, '#f0d78d');
  }
}

function drawSpring(ctx: CanvasRenderingContext2D, xWorld: number, top: number, camera: number, pal: Palette) {
  const x = screenX(xWorld, camera);
  if (x < -40 || x > W + 40) return;
  block(ctx, x - 21, top - 12, 42, 11, pal.accent);
  block(ctx, x - 16, top - 15, 32, 4, pal.trim);
  block(ctx, x - 12, top - 21, 5, 6, pal.trim);
  block(ctx, x - 3, top - 24, 5, 9, pal.trim);
  block(ctx, x + 6, top - 21, 5, 6, pal.trim);
  block(ctx, x - 17, top - 2, 34, 3, '#394056');
}

function drawRamp(ctx: CanvasRenderingContext2D, xWorld: number, top: number, camera: number, pal: Palette) {
  const x = screenX(xWorld, camera);
  if (x < -150 || x > W + 50) return;
  poly(ctx, [[x - 8, top], [x + 94, top - 51], [x + 94, top], [x - 8, top]], pal.accent);
  poly(ctx, [[x + 9, top - 4], [x + 82, top - 42], [x + 82, top - 4]], pal.trim);
  block(ctx, x + 34, top - 27, 27, 4, '#fff1ce');
}

function drawCheckpoint(ctx: CanvasRenderingContext2D, xWorld: number, top: number, camera: number, pal: Palette, active: boolean) {
  const x = screenX(xWorld, camera);
  if (x < -30 || x > W + 30) return;
  block(ctx, x - 2, top - 53, 5, 53, '#35445e');
  block(ctx, x + 3, top - 51, 26, 17, active ? pal.accent : '#8796a7');
  block(ctx, x + 7, top - 47, 5, 5, pal.trim);
  block(ctx, x + 16, top - 47, 5, 5, pal.trim);
  block(ctx, x + 25, top - 47, 2, 5, pal.trim);
  block(ctx, x - 7, top - 3, 15, 3, '#263148');
}

function drawFinish(ctx: CanvasRenderingContext2D, level: LevelDefinition, camera: number, pal: Palette, finishX = level.finishX) {
  const x = screenX(finishX, camera);
  if (x < -60 || x > W + 60) return;
  const finishPlatform = level.platforms.find(platform => !platform.route && finishX >= platform.start && finishX <= platform.end);
  const ground = finishPlatform ? terrainHeight(finishPlatform, finishX) : 438;
  block(ctx, x - 4, ground - 124, 8, 124, pal.trim);
  block(ctx, x + 44, ground - 124, 8, 124, pal.trim);
  block(ctx, x + 3, ground - 124, 42, 8, pal.accent);
  block(ctx, x + 3, ground - 116, 42, 25, '#34415c');
  block(ctx, x + 9, ground - 109, 30, 4, pal.trim);
  for (let row = 0; row < 4; row += 1) for (let col = 0; col < 5; col += 1) {
    block(ctx, x + 5 + col * 9, ground - 78 + row * 9, 9, 9, (row + col) % 2 === 0 ? '#f6e6c8' : '#51536c');
  }
  block(ctx, x + 8, ground - 35, 29, 4, pal.accent);
}

function drawRail(ctx: CanvasRenderingContext2D, rail: Rail, camera: number, pal: Palette, now: number) {
  const x0 = screenX(rail.start, camera);
  const width = rail.end - rail.start;
  if (x0 > W + 40 || x0 + width < -40) return;
  const pulse = Math.floor(now / 140) % 2 === 0;
  // Support pylons at start and end.
  for (const endX of [rail.start + 6, rail.end - 10]) {
    const sx = screenX(endX, camera);
    const sy = railHeight(rail, endX);
    block(ctx, sx, sy + 6, 6, 36, '#26294a');
    fb(ctx, sx, sy + 6, F, 36, '#6476a8');
  }
  const railCore = rail.route === 'upper' ? '#ffe052' : '#40e6ff';
  const railHi = '#ffffff';
  for (let col = Math.max(0, Math.floor(-x0 / P)); col * P < width && x0 + col * P < W; col += 1) {
    const wx = rail.start + col * P;
    const sy = railHeight(rail, wx);
    const sx = x0 + col * P;
    block(ctx, sx, sy - 2, P, 8, '#1b1433');
    block(ctx, sx, sy, P, 5, railCore);
    fb(ctx, sx, sy, P, F, railHi);
    if ((col + (pulse ? 0 : 4)) % 8 === 0) fb(ctx, sx, sy + F, P, F, pal.accent);
  }
}

function drawStarParcel(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  block(ctx, x - 8, y - 9, 16, 18, '#26173e');
  block(ctx, x - 6, y - 7, 12, 14, color);
  block(ctx, x - 6, y - 7, 12, 4, '#ff7ec4');
  // 4-point star emblem in center.
  fb(ctx, x - 1, y - 3, 3, 9, '#ffffff');
  fb(ctx, x - 4, y, 9, 3, '#ffffff');
}

function drawCoins(ctx: CanvasRenderingContext2D, game: GameState, pal: Palette, now: number) {
  for (let i = 0; i < game.coins.length; i += 1) {
    const coin = game.coins[i];
    if (coin.taken) continue;
    const x = screenX(coin.x, game.camera);
    if (x < -20 || x > W + 20) continue;
    const y = coin.y + Math.sin(now * .005 + i * .85) * 3;
    drawStarParcel(ctx, x, y, pal.coin);
  }
  // Sonic-style dropped Star Parcels bouncing on terrain.
  for (const dp of game.droppedParcels) {
    if (dp.life < 60 && Math.floor(dp.life / 4) % 2 === 0) continue;
    const x = screenX(dp.x, game.camera);
    if (x < -24 || x > W + 24) continue;
    drawStarParcel(ctx, x, dp.y, '#ffe55c');
  }
}

function drawGargoyles(ctx: CanvasRenderingContext2D, game: GameState, now: number) {
  for (const enemy of game.enemies) {
    if (enemy.defeated) continue;
    const x = screenX(enemy.x, game.camera);
    if (x < -60 || x > W + 60) continue;
    const y = enemy.y;
    const flap = Math.floor(now / 140 + enemy.id) % 2 === 0;
    const wingY = flap ? -14 : 2;
    // Bat-like stone wings with dark 32-bit pixel rim.
    poly(ctx, [[x - 8, y - 2], [x - 32, y + wingY - 8], [x - 26, y + wingY + 12], [x - 8, y + 8]], '#4f5578');
    poly(ctx, [[x + 8, y - 2], [x + 32, y + wingY - 8], [x + 26, y + wingY + 12], [x + 8, y + 8]], '#4f5578');
    fb(ctx, x - 28, y + wingY - 4, 16, F, '#96a0c4');
    fb(ctx, x + 12, y + wingY - 4, 16, F, '#96a0c4');
    // Gargoyle stone torso & legs.
    block(ctx, x - 12, y - 10, 24, 24, '#24223b');
    block(ctx, x - 10, y - 8, 20, 20, '#6a7094');
    fb(ctx, x - 8, y - 6, 16, 4, '#9ba4c7');
    // Horned head.
    block(ctx, x - 12, y - 20, 6, 10, '#4f5578');
    block(ctx, x + 6, y - 20, 6, 10, '#4f5578');
    block(ctx, x - 9, y - 14, 18, 12, '#7d85ab');
    // Glowing crimson/gold gargoyle eyes.
    const eyeCol = Math.floor(now / 250 + enemy.id) % 2 ? '#ff4d79' : '#ffe052';
    block(ctx, x - 6, y - 10, 4, 4, eyeCol);
    block(ctx, x + 2, y - 10, 4, 4, eyeCol);
    // Claws.
    block(ctx, x - 9, y + 12, 6, 6, '#3a3f5c');
    block(ctx, x + 3, y + 12, 6, 6, '#3a3f5c');
  }
}

function drawCallouts(ctx: CanvasRenderingContext2D, game: GameState) {
  ctx.save();
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  for (const c of game.callouts) {
    const x = snap(screenX(c.x, game.camera));
    const y = snap(c.y);
    ctx.globalAlpha = Math.max(0, Math.min(1, c.life));
    ctx.fillStyle = '#140e29';
    ctx.fillText(c.text, x + 2, y + 2);
    ctx.fillText(c.text, x - 2, y + 2);
    ctx.fillText(c.text, x, y - 2);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, x, y);
  }
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, game: GameState) {
  for (const particle of game.particles) {
    const x = screenX(particle.x, game.camera);
    const life = Math.max(0, Math.min(1, particle.life));
    ctx.globalAlpha = life;
    block(ctx, x - 3, particle.y - 3, 6, 6, particle.color);
    block(ctx, x - 1, particle.y - 7, 3, 3, particle.color);
  }
  ctx.globalAlpha = 1;
}

type Pose = 'stand' | 'runA' | 'runB' | 'jump' | 'roll' | 'trick';
// 16-col sprite grid with a balanced head-to-leg ratio, fuller pink top,
// scrunched leg warmers, roller skates, and expressive eyes.
// Original Y2K pop-skater: blonde/red-accented hair, bow, crop top, wrap mini, and bold accessories.
// Keep feet aligned to the standing/crouching hitbox baseline while the face and body use distinct vertical scales.
const HEAD = [
  '...bbHh...hHHd..',
  '.bbbHHd..dHHhHd.',
  '..dbbdHHHHdbbd..',
  '.hHdHhHHHHhHdHh.',
  '.HhdHHSSSSSHhdH.',
  'hH.HhSEEeSSEEeHH',
  'Hh.HHSEeWSEeWHh.',
  'H..dHhSSSmSSmSHH',
  'h..HhH.SSSSS.HhH',
  'd..hH........Hh.',
];
// Original genie-skater look: gold shell top and headpiece, bare midriff,
// blue draped hip panels, gold jewelry, blonde hair, and knee-high socks.
const spriteRows: Record<Pose, string[]> = {
  stand: [
    ...HEAD,
    '.JJCCCCCCCCJJ...',
    '.J.CCCSCCCC.J...',
    '..AJ.CCCcCCJA...',
    '...J.CCCC.J.....',
    '...JSSSSSSJ.....',
    '...JSSmSSSJ.....',
    '...UUUUUUUU.....',
    '...uUUbBUUu.....',
    '....JJ...JJ.....',
    '...bbPP.PPbb....',
    '....PP...PP.....',
    '...OGOG.OGOG....',
  ],
  runA: [
    ...HEAD,
    'hHh.JCCCCCC.JJh.',
    'J..SCCCSCCCC..J.',
    'SA..JCCCcCCJAS..',
    '....J.CCCc..J...',
    '...JSSSSSSJ.....',
    '...JSSmSSSJ.....',
    '...UUUUUUUU.....',
    '...uUUbBUUu.....',
    '..JJ......JJ....',
    'bbPP.......PPbb.',
    '..PP........PP..',
    'OGOG.......OGOG.',
  ],
  runB: [
    ...HEAD,
    '.Hh.JCCCCCC.JHh.',
    '..JCCCSCCCJ.....',
    '..AJ.CCCcCCJA...',
    '..L.cCCc..LL....',
    '...JSSSSSSJ.....',
    '...JSSmSSSJ.....',
    '...UUUUUUUU.....',
    '...uUUbBUUu.....',
    '.....JJ.JJ......',
    '..bbPP...PPbb...',
    '...PP.....PP....',
    '..OGOG...OGOG...',
  ],
  jump: [
    '..dHHh....hHHd..',
    '.dHhHHd..dHHhHd.',
    '.SdbbdHHHHdbbdS.',
    '.ShHdHhHHHHhHdS.',
    '.SHhdHHSSSSSHhS.',
    'hH.HhSEEeSSEEeHH',
    'Hh.HHSEeWSEeWHh.',
    'H..dHhSSSmSSmSHH',
    'h..HhHSSSSSLSSHH',
    'h..HhH.SSSSS.HhH',
    '...Hh.JCCCJ.JHh.',
    '...H.JCCSCCJJ.h.',
    '.....CCSCC......',
    '......LcCCc.....',
    '.....JSSSSSSJ...',
    '.....JSSmSSSJ...',
    '.....UUUUUU.....',
    '.....UUbBUU.....',
    '....JJ.....JJ...',
    '...bPP...PPb....',
    '.....PP..PP.....',
    '.....OGOG..OGOG.',
  ],
  roll: [
    '....dHHh..hHHd..',
    '...dHhHHddHHhHd.',
    '.hd.dbbdHHdbbd..',
    'hHHHdhHSSSSSHHd.',
    'Hh.HHHSEeSEeSH..',
    'H..HhHHSSmSLmSS.',
    '....JJCCCCJJSS..',
    '...AJCCbCJAAS...',
    '..UUUbbUUUUUUU..',
    '.PPPP......PPPP.',
    '.OGOG.......OGOG',
    '................',
  ],
  trick: [
    'h.dHHh....hHHd.h',
    'HdHhHHd..dHHhHdH',
    'S.dbbdHHHHdbbd.S',
    'SShHdHhHHHHhHdSS',
    '.SHhdHHSSSSSHhS.',
    '..HHhSSEeSSEeHH.',
    '..dHHSSmSSSmSHh.',
    '..hHhSSSSSLSSHH.',
    '...H.JCCCCCCJ.h.',
    '.....JCCSCCJ....',
    '.....AJCCcCJA...',
    '....J.cCCc.J....',
    '....JSSSSSSJ....',
    '....JSSmSSSJ....',
    '....UUUUUUUU....',
    '...uUUbBUUu.....',
    '...JJJ.......JJJ',
    '..bbPP....PPbb..',
    '...PP....PP.....',
    '....OGOG.OGOG...',
    '................',
    '................',
  ],
};

const spriteColors: Record<string, string> = {
  H: '#f5c762', h: '#fff4b5', d: '#d45b3f', S: '#f2b394', E: '#2a1d3d', e: '#7fe3ef',
  m: '#f47a9a', L: '#d9466e', T: '#ed398d', t: '#bd2868', W: '#fff9fc',
  J: '#e7a084', A: '#ffc6e7', B: '#242128', b: '#ffe15c',
  C: '#f6b52e', c: '#d17a18', U: '#2b76c8', u: '#17447e',
  X: '#f34f98', P: '#274b86', O: '#592c54', G: '#7ceef5',
};

const rimColors: Record<string, string> = {
  H: '#9c5d38', h: '#c98e3a', d: '#78372d', S: '#bd7560', T: '#a82268', t: '#75184a',
  J: '#bd7560', A: '#bd6999', B: '#111015', b: '#b98628',
  C: '#a95a16', c: '#713914', U: '#17447e', u: '#0d2b59',
  X: '#9f235d', P: '#102b55', O: '#261229', G: '#2a8fa8', W: '#d4b8cc',
  m: '#c4546e', L: '#9a2e4e',
};

let bustSpringOffset = 0;
let bustSpringVelocity = 0;
let bustSpringTime = 0;

function stepBustSpring(now: number, game: GameState, running: boolean, pose: Pose): number {
  const speed = Math.min(1, Math.abs(game.vx) / 5);
  const stride = running
    ? Math.sin((now / 110) * Math.PI)
    : !game.onGround
      ? Math.sin(now / 90) * .8
      : pose === 'trick' ? Math.sin(now / 100) * .6 : 0;
  const target = pose === 'roll' ? 0 : P * 1.15 * speed * stride;
  const dt = bustSpringTime === 0 ? 0 : Math.min(.05, Math.max(0, (now - bustSpringTime) / 1000));
  bustSpringTime = now;
  const stiffness = 190;
  const damping = 16;
  bustSpringVelocity += ((target - bustSpringOffset) * stiffness - bustSpringVelocity * damping) * dt;
  bustSpringOffset += bustSpringVelocity * dt;
  return bustSpringOffset;
}

function drawHero(ctx: CanvasRenderingContext2D, game: GameState, now: number, status: string) {
  // Sonic Advance 2–style Boost Mode cyan/magenta pixel afterimages.
  for (let i = 0; i < game.afterimages.length; i += 1) {
    const ghost = game.afterimages[i];
    const gx = screenX(ghost.x, game.camera) - 25;
    const gy = ghost.y - 2 * P;
    const gRows = spriteRows[(ghost.pose as Pose) || 'runA'] ?? spriteRows.runA;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(0.45, ghost.life * 0.45));
    const tint = i % 2 === 0 ? '#42e8ff' : '#ff6ec7';
    for (let row = 0; row < gRows.length; row += 2) {
      const line = gRows[row];
      for (let col = 0; col < line.length; col += 2) {
        if (spriteColors[line[col]]) block(ctx, gx + col * P, gy + row * P, P * 2, P * 2, tint);
      }
    }
    ctx.restore();
  }
  const running = game.onGround && Math.abs(game.vx) > .38;
  const pose: Pose = game.trickTimer > 0
    ? 'trick'
    : game.rolling
      ? 'roll'
      : !game.onGround
        ? 'jump'
        : running
          ? (Math.floor(now / 110) % 2 ? 'runA' : 'runB')
          : 'stand';
  const bustBounce = stepBustSpring(now, game, running, pose);
  const centerX = screenX(game.x, game.camera);
  const left = centerX - 25;
  const bob = running && Math.floor(now / 110) % 2 ? P : 0;
  const rows = spriteRows[pose];
  let visibleRows = rows.length;
  while (visibleRows > 0 && ![...rows[visibleRows - 1]].some(ch => spriteColors[ch])) visibleRows -= 1;
  const headRows = pose === 'roll' ? 0 : pose === 'trick' ? 8 : 10;
  const hairRows = pose === 'roll' ? 0 : pose === 'trick' ? 3 : 4;
  const upperBodyRows = pose === 'roll' ? 0 : 8;
  const hairScaleY = pose === 'roll' ? 1 : .95;
  const faceScaleY = pose === 'roll' ? 1 : 1.08;
  const upperBodyScaleY = pose === 'roll' ? 1 : 1.2;
  const legScaleY = pose === 'roll' ? 1 : pose === 'trick' ? 2.7 : 1.9;
  const skateScaleY = pose === 'roll' ? 1 : 2;
  const faceRows = headRows - hairRows;
  const legRows = Math.max(0, visibleRows - headRows - upperBodyRows);
  const longLegRows = pose === 'roll' ? legRows : Math.max(0, legRows - 1);
  const skateRow = visibleRows - 1;
  const visualHeight = hairRows * P * hairScaleY
    + faceRows * P * faceScaleY
    + upperBodyRows * P * upperBodyScaleY
    + (pose === 'roll'
      ? legRows * P * legScaleY
      : longLegRows * P * legScaleY + P * skateScaleY);
  const top = pose === 'roll'
    ? game.y - 2 * P + P
    : game.y + PLAYER_HEIGHT - visualHeight + bob;
  const rowGeometry = (row: number) => {
    const head = row < headRows;
    const scaleX = pose === 'roll' ? 1 : head ? .86 : .82;
    const upperBody = row >= headRows && row < headRows + upperBodyRows;
    const isSkate = pose !== 'roll' && row === skateRow;
    const scaleY = row < hairRows ? hairScaleY
      : head ? faceScaleY
        : upperBody ? upperBodyScaleY : isSkate ? skateScaleY : legScaleY;
    const faceTop = top + hairRows * P * hairScaleY;
    const bodyTop = faceTop + faceRows * P * faceScaleY;
    const legTop = bodyTop + upperBodyRows * P * upperBodyScaleY;
    const rowTop = row < hairRows
      ? top + row * P * hairScaleY
      : head
        ? faceTop + (row - hairRows) * P * faceScaleY
        : upperBody
          ? bodyTop + (row - headRows) * P * upperBodyScaleY
          : isSkate
            ? legTop + longLegRows * P * legScaleY
            : legTop + (row - headRows - upperBodyRows) * P * legScaleY;
    return {
      left: centerX - (16 * P * scaleX) / 2,
      top: rowTop,
      width: P * scaleX,
      height: P * scaleY,
    };
  };
  ctx.save();
  if (game.vx < -.1) {
    ctx.translate(centerX * 2, 0);
    ctx.scale(-1, 1);
  }
  // 64-bit-era sprite pass: finer pixel clusters, layered palette ramps,
  // quarter-pixel highlights, and material-specific detail on each costume layer.
  const at = (r: number, c: number) => (rows[r] && spriteColors[rows[r][c]] ? rows[r][c] : '.');
  for (let row = 0; row < rows.length; row += 1) {
    const line = rows[row];
    const geometry = rowGeometry(row);
    const halfWidth = geometry.width / 2;
    const halfHeight = geometry.height / 2;
    const quarterWidth = geometry.width / 4;
    const quarterHeight = geometry.height / 4;
    for (let col = 0; col < line.length; col += 1) {
      const ch = line[col];
      const color = spriteColors[ch];
      if (!color) continue;
      const px = geometry.left + col * geometry.width, py = geometry.top;
      block(ctx, px, py, geometry.width, geometry.height, color);
      const firstBustRow = pose === 'trick' ? 9 : 11;
      const lastBustRow = pose === 'trick' ? 10 : 12;
      if (row >= firstBustRow && row <= lastBustRow && col >= 4 && col <= 11
        && (ch === 'C' || ch === 'c' || ch === 'S') && Math.abs(bustBounce) > F) {
        // Spring-driven gold fabric and neckline pixels move without affecting the hitbox.
        fb(ctx, px, py + bustBounce, geometry.width, geometry.height, color);
      }
      const up = at(row - 1, col), dn = at(row + 1, col), lf = at(row, col - 1), rt = at(row, col + 1);
      const rim = rimColors[ch] ?? '#3a2547';
      if (dn === '.') fb(ctx, px, py + halfHeight, geometry.width, halfHeight, rim);
      if (rt === '.') fb(ctx, px + halfWidth, py, halfWidth, geometry.height, shadeOf(color));
      if (up === '.' && ch !== 'E') fb(ctx, px, py, halfWidth, halfHeight, lightOf(color));
      if (ch === 'H') {
        fb(ctx, px + ((row + col) % 2) * halfWidth, py + halfHeight, halfWidth, halfHeight, (row + col) % 3 ? '#d89a3e' : '#ffe08a');
        if ((row + col) % 4 === 0) fb(ctx, px + halfWidth, py, halfWidth, halfHeight, '#fff0ad');
        if ((row * 3 + col) % 5 === 0) fb(ctx, px + quarterWidth, py + quarterHeight, quarterWidth * 2, quarterHeight, '#fff7ce');
      } else if (ch === 'd') {
        fb(ctx, px + quarterWidth, py + quarterHeight, quarterWidth * 2, quarterHeight, '#ff9b74');
        if ((row + col) % 2 === 0) fb(ctx, px + quarterWidth, py + halfHeight, quarterWidth, quarterHeight, '#b64236');
      } else if (ch === 'h') fb(ctx, px, py, halfWidth, halfHeight, '#fffbe0');
      else if (ch === 'T') {
        if ((row + col) % 3 === 0) fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#ff94cc');
        if (row % 2 === 0 && col % 3 === 0) fb(ctx, px, py, halfWidth, halfHeight, '#ffb2da');
        if ((row + col) % 4 === 0) fb(ctx, px + quarterWidth, py + quarterHeight, quarterWidth * 2, quarterHeight, '#fff0f7');
      } else if (ch === 'J') {
        fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#d98874');
        if (row % 2 === 0) fb(ctx, px, py, halfWidth, halfHeight, '#ffd0ad');
        if (row % 3 === 0 && col % 2 === 0) fb(ctx, px + halfWidth, py, halfWidth, halfHeight, '#efa58b');
      } else if (ch === 'A') {
        fb(ctx, px, py, geometry.width, halfHeight, '#fff4fc');
        fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#ff52a8');
      } else if (ch === 'B') {
        fb(ctx, px, py + halfHeight, geometry.width, halfHeight, '#17151b');
        if (col % 2 === 0) fb(ctx, px, py, halfWidth, halfHeight, '#554c56');
        if ((row === 14 || (pose === 'roll' && row === 8)) && (col === 5 || col === 10)) {
          fb(ctx, px + halfWidth, py, halfWidth, halfHeight, '#f7cf65');
        }
      } else if (ch === 'b') {
        fb(ctx, px, py, geometry.width, geometry.height, '#fff1a1');
        fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#e1a942');
      } else if (ch === 'C') {
        fb(ctx, px, py, halfWidth, halfHeight, '#fff1a1');
        if ((row + col) % 2 === 0) fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#ffe16b');
      } else if (ch === 'c') {
        fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#a95a16');
      } else if (ch === 'U') {
        fb(ctx, px, py, halfWidth, halfHeight, '#78baff');
        if ((row + col) % 2 === 0) fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#1c579e');
      } else if (ch === 'u') {
        fb(ctx, px, py + halfHeight, geometry.width, halfHeight, '#0d2b59');
      } else if (ch === 'X') {
        fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#ff9ac8');
        if ((row + col) % 2 === 0) fb(ctx, px, py, halfWidth, halfHeight, '#ffd3e8');
      }
      else if (ch === 'P') {
        fb(ctx, px, py + halfHeight, geometry.width, halfHeight, '#e7cfe1');
        if (col % 2) fb(ctx, px + halfWidth, py, halfWidth, halfHeight, '#ffb8df');
        if (col % 3 === 0) fb(ctx, px, py, halfWidth, halfHeight, '#fffafd');
        if ((row + col) % 3 === 0) fb(ctx, px + quarterWidth, py + halfHeight, quarterWidth * 2, quarterHeight, '#fff5fc');
      }
      else if (ch === 'E') fb(ctx, px, py, halfWidth, halfHeight, '#fffbf2');
      else if (ch === 'e') fb(ctx, px, py + halfHeight, geometry.width, halfHeight, '#3a9fc0');
      else if (ch === 'S' && lf === 'E') fb(ctx, px, py + halfHeight, halfWidth, halfHeight, '#f2a0a6');
      else if (ch === 'O') {
        fb(ctx, px + halfWidth, py, halfWidth, halfHeight, '#9a3c73');
        if ((row + col) % 2 === 0) fb(ctx, px + quarterWidth, py + quarterHeight, quarterWidth * 2, quarterHeight, '#f58ab8');
      }
      else if (ch === 'G') { fb(ctx, px, py, halfWidth, halfHeight, '#c8ffec'); fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#2f9e80'); }
      else if (ch === 'Y') fb(ctx, px + halfWidth, py + halfHeight, halfWidth, halfHeight, '#fff6c0');
    }
  }
  if (pose !== 'roll') {
    const bustRow = pose === 'trick' ? 9 : 11;
    const bustTop = rowGeometry(bustRow).top + P * .4 + bustBounce;
    const cupOffset = P * 1.55;
    ctx.save();
    ctx.globalAlpha = .9;
    fb(ctx, centerX - cupOffset - F, bustTop, 2 * F, F, '#fff1a1');
    fb(ctx, centerX + cupOffset - F, bustTop, 2 * F, F, '#fff1a1');
    ctx.restore();
  }
  const spin = Math.floor(now / 80) % 2 === 0;
  if ((running || pose === 'roll') && spin) {
    // Wheel hubs flicker to sell the rolling skates.
    for (let row = 0; row < rows.length; row += 1) {
      const line = rows[row];
      const geometry = rowGeometry(row);
      for (let col = 0; col < line.length; col += 1) {
        if (line[col] === 'G') block(ctx, geometry.left + col * geometry.width, geometry.top, geometry.width, geometry.height, '#fff4ea');
      }
    }
  }
  if ((game.boostActive || Math.abs(game.vx) > 5.2) && status === 'playing') {
    ctx.globalAlpha = game.boostActive ? .85 : .6;
    const fy = top + (rows.length - 3) * P;
    block(ctx, left - 6 * P, fy, 4 * P, P, game.boostActive ? '#42e8ff' : '#ff9cc8');
    block(ctx, left - 9 * P, fy + 2 * P, 5 * P, P, game.boostActive ? '#ffe45e' : '#8ff0dc');
    if (game.boostActive) {
      block(ctx, left - 12 * P, top + 4 * P, 7 * P, P, '#42e8ff');
      block(ctx, left - 8 * P, top + 9 * P, 5 * P, P, '#ff6ec7');
    }
    ctx.globalAlpha = 1;
  }
  if (game.trickTimer > 0) {
    ctx.globalAlpha = .85;
    block(ctx, left - 2 * P, top + 2 * P, 2 * P, 2 * P, '#ffe45e');
    block(ctx, left + 16 * P, top + 4 * P, 2 * P, 2 * P, '#42e8ff');
    block(ctx, left + 7 * P, top - 3 * P, 2 * P, 2 * P, '#ff7ec4');
    ctx.globalAlpha = 1;
  }
  if (game.invulnerable > 0 && Math.floor(now / 90) % 2 === 0) {
    ctx.globalAlpha = .45;
    block(ctx, left - P, top - P, 18 * P, (rows.length + 2) * P, '#fff4dd');
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

export function drawGameScene(ctx: CanvasRenderingContext2D, game: GameState, now: number, status: string): void {
  const level = LEVELS[game.levelIndex];
  if (!level) {
    block(ctx, 0, 0, W, H, '#17203c');
    return;
  }
  const pal = palettes[level.theme];
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  drawBackdrop(ctx, level, game, now);
  ctx.translate(0, -game.cameraY);
  for (const platform of level.platforms) drawPlatform(ctx, platform, game.camera, pal, level.theme);
  for (const rail of level.rails) drawRail(ctx, rail, game.camera, pal, now);
  drawRouteSigns(ctx, level, game.camera);

  for (const rampX of level.ramps) {
    const platform = findPlatform(level, rampX);
    if (platform) drawRamp(ctx, rampX, platform.top, game.camera, pal);
  }
  for (const springX of level.springPads) {
    const platform = findPlatform(level, springX);
    if (platform) drawSpring(ctx, springX, terrainHeight(platform, springX), game.camera, pal);
  }
  for (const hazard of level.hazards) {
    const platform = findPlatform(level, hazard.x);
    if (platform) drawHazard(ctx, hazard.x, hazard.kind, terrainHeight(platform, hazard.x), game.camera, pal, now);
  }
  const checkpointPlatform = findPlatform(level, level.checkpointX);
  if (checkpointPlatform) {
    drawCheckpoint(ctx, level.checkpointX, terrainHeight(checkpointPlatform, level.checkpointX), game.camera, pal,
      game.checkpoint >= level.checkpointX);
  }
  drawFinish(ctx, level, game.camera, pal, level.finishX);
  drawGargoyles(ctx, game, now);
  drawCoins(ctx, game, pal, now);
  drawParticles(ctx, game);
  drawHero(ctx, game, now, status);
  drawCallouts(ctx, game);
  ctx.restore();
}
