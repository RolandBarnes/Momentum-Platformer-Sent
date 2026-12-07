export type LevelTheme =
  | "city-night"
  | "star-bedroom"
  | "forest-dawn"
  | "snow-twinkle"
  | "neon-circuit"
  | "night-palace";

export type HazardKind =
  | "street"
  | "toy"
  | "thorn"
  | "icicle"
  | "laser"
  | "shadow";

export type Route = "main" | "upper" | "lower";
export type Platform = { start: number; end: number; top: number; profile?: { x: number; y: number }[]; route?: Route };
export type Rail = { id: number; start: number; end: number; points: { x: number; y: number }[]; route?: Route };

// Shared by collision, scenery, and objects so the visible track is always solid.
export function terrainHeight(platform: Platform, x: number): number {
  const points = platform.profile;
  if (!points?.length) return platform.top;
  const localX = Math.max(platform.start, Math.min(platform.end, x));
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (localX <= b.x) {
      const t = (localX - a.x) / (b.x - a.x);
      const eased = (1 - Math.cos(t * Math.PI)) / 2;
      return a.y + (b.y - a.y) * eased;
    }
  }
  return points[points.length - 1].y;
}

export function terrainSlope(platform: Platform, x: number): number {
  const left = Math.max(platform.start, x - 2);
  const right = Math.min(platform.end, x + 2);
  return right > left ? (terrainHeight(platform, right) - terrainHeight(platform, left)) / (right - left) : 0;
}

export function railHeight(rail: Rail, x: number): number {
  const points = rail.points;
  if (!points.length) return 380;
  const localX = Math.max(rail.start, Math.min(rail.end, x));
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (localX <= b.x) {
      const t = (localX - a.x) / Math.max(1, b.x - a.x);
      const eased = (1 - Math.cos(t * Math.PI)) / 2;
      return a.y + (b.y - a.y) * eased;
    }
  }
  return points[points.length - 1].y;
}

export function railSlope(rail: Rail, x: number): number {
  const left = Math.max(rail.start, x - 2);
  const right = Math.min(rail.end, x + 2);
  return right > left ? (railHeight(rail, right) - railHeight(rail, left)) / (right - left) : 0;
}

export function supportingPlatform(level: LevelDefinition, x: number, feet: number): Platform | undefined {
  const closest = level.platforms
    .filter(platform => x >= platform.start && x <= platform.end)
    .reduce<Platform | undefined>((closest, platform) =>
      !closest || Math.abs(terrainHeight(platform, x) - feet) < Math.abs(terrainHeight(closest, x) - feet)
        ? platform : closest, undefined);
  // An overlapping route is not support unless it actually touches the skates.
  return closest && Math.abs(terrainHeight(closest, x) - feet) <= 8 ? closest : undefined;
}

// Sonic Advance 2–style boost threshold: lowers as you hold more Star Parcels.
export function boostThreshold(level: LevelDefinition, parcels: number): number {
  const base = level.speedLimit * 0.92;
  const floor = level.speedLimit * 0.46;
  return Math.max(floor, base - Math.min(100, Math.max(0, parcels)) * 0.042);
}

export type Coin = { x: number; y: number; taken: boolean };
export type DroppedParcel = { x: number; y: number; vx: number; vy: number; life: number; pickupDelay: number };
export type Hazard = { x: number; kind: HazardKind };
export type Particle = { x: number; y: number; life: number; color: string };
export type Afterimage = { x: number; y: number; vx: number; pose: string; life: number };
export type Callout = { text: string; x: number; y: number; life: number; color: string };

export type LevelDefinition = {
  number: number;
  title: string;
  setting: string;
  theme: LevelTheme;
  difficulty: number;
  speedLimit: number;
  acceleration: number;
  jumpPower: number;
  gravity: number;
  hazardKind: HazardKind;
  platforms: Platform[];
  rails: Rail[];
  coins: [number, number][];
  hazards: Hazard[];
  springPads: number[];
  ramps: number[];
  checkpoints: number[];
  finishX: number;
};

export type GameState = {
  levelIndex: number;
  route: Route;
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  rolling: boolean;
  jumpQueued: boolean;
  trickQueued: boolean;
  railId: number | null;
  trickTimer: number;
  trickCooldown: number;
  trickCombo: number;
  trickName: string;
  boostActive: boolean;
  elapsed: number;
  score: number;
  parcels: number;
  lifeProgress: number;
  lives: number;
  coins: Coin[];
  droppedParcels: DroppedParcel[];
  afterimages: Afterimage[];
  callouts: Callout[];
  camera: number;
  cameraY: number;
  checkpoint: number;
  invulnerable: number;
  particles: Particle[];
  lastFrame: number;
};

type LevelSeed = {
  title: string;
  setting: string;
  theme: LevelTheme;
  difficulty: number;
  speedLimit: number;
  acceleration: number;
  jumpPower: number;
  gravity: number;
  hazardKind: HazardKind;
  lengths: number[];
  gaps: number[];
  heights: number[];
  hazardDensity: number;
};

const levelSeeds: LevelSeed[] = [
  {
    title: "Neon Afterglow",
    setting: "CITY AFTER DARK",
    theme: "city-night",
    difficulty: 1,
    speedLimit: 8.2,
    acceleration: 0.46,
    jumpPower: 12.5,
    gravity: 0.56,
    hazardKind: "street",
    lengths: [590, 540, 520, 500, 520, 680],
    gaps: [82, 96, 112, 120, 132],
    heights: [438, 438, 422, 438, 410, 438],
    hazardDensity: 1,
  },
  {
    title: "Ribbon Bedroom",
    setting: "THE DREAM ROOM",
    theme: "star-bedroom",
    difficulty: 2,
    speedLimit: 8.6,
    acceleration: 0.47,
    jumpPower: 12.7,
    gravity: 0.57,
    hazardKind: "toy",
    lengths: [560, 500, 490, 460, 450, 470, 600],
    gaps: [96, 112, 126, 140, 152, 160],
    heights: [438, 420, 438, 405, 438, 414, 438],
    hazardDensity: 1,
  },
  {
    title: "Firstlight Forest",
    setting: "THE DAWNWOOD",
    theme: "forest-dawn",
    difficulty: 3,
    speedLimit: 8.9,
    acceleration: 0.49,
    jumpPower: 13,
    gravity: 0.58,
    hazardKind: "thorn",
    lengths: [540, 470, 455, 430, 420, 435, 560],
    gaps: [105, 122, 142, 154, 168, 178],
    heights: [438, 415, 438, 402, 430, 410, 438],
    hazardDensity: 1.2,
  },
  {
    title: "Twinkle Frost",
    setting: "THE CRYSTAL SNOWWAY",
    theme: "snow-twinkle",
    difficulty: 4,
    speedLimit: 9.2,
    acceleration: 0.5,
    jumpPower: 13.1,
    gravity: 0.59,
    hazardKind: "icicle",
    lengths: [550, 440, 420, 410, 395, 405, 570],
    gaps: [112, 135, 150, 170, 182, 192],
    heights: [438, 420, 438, 408, 438, 414, 438],
    hazardDensity: 1.45,
  },
  {
    title: "Prism Circuit",
    setting: "THE NEON NETWORK",
    theme: "neon-circuit",
    difficulty: 5,
    speedLimit: 9.6,
    acceleration: 0.52,
    jumpPower: 13.3,
    gravity: 0.6,
    hazardKind: "laser",
    lengths: [535, 405, 395, 380, 375, 365, 390, 510],
    gaps: [120, 145, 164, 180, 194, 205, 216],
    heights: [438, 410, 438, 400, 430, 405, 438, 420],
    hazardDensity: 1.65,
  },
  {
    title: "Night Palace",
    setting: "THE MOONLIT PALACE",
    theme: "night-palace",
    difficulty: 6,
    speedLimit: 10,
    acceleration: 0.54,
    jumpPower: 13.5,
    gravity: 0.61,
    hazardKind: "shadow",
    lengths: [530, 390, 380, 370, 360, 355, 360, 390, 560],
    gaps: [126, 154, 174, 190, 205, 218, 228, 238],
    heights: [438, 412, 438, 398, 426, 404, 438, 408, 438],
    hazardDensity: 1.9,
  },
];

export function isFlatGround(platform: Platform, x: number, halfWidth = 24): boolean {
  if (x - halfWidth < platform.start || x + halfWidth > platform.end) return false;
  const base = terrainHeight(platform, x);
  for (let offset = -halfWidth; offset <= halfWidth; offset += 6) {
    if (Math.abs(terrainHeight(platform, x + offset) - base) > 0.01) return false;
  }
  return true;
}

function buildPlatforms(seed: LevelSeed): Platform[] {
  let cursor = 0;
  return seed.lengths.map((length, index) => {
    const platform: Platform = {
      start: cursor,
      end: cursor + length,
      top: seed.heights[index] ?? 438,
    };
    const isBranchEntry = index === 0 || index === 3;
    const amplitude = (isBranchEntry ? 40 : 32) + seed.difficulty * 4;
    if (isBranchEntry) {
      // Branch entries have a downhill-into-uphill launch valley for slope jumps to the high route.
      platform.profile = [
        { x: cursor, y: platform.top },
        { x: cursor + length * .18, y: platform.top },
        { x: cursor + length * .44, y: platform.top + amplitude },
        { x: cursor + length * .78, y: platform.top - amplitude * .65 },
        { x: cursor + length * .9, y: platform.top },
        { x: cursor + length, y: platform.top },
      ];
    } else {
      // Other platforms include a flat mid-plateau and flat exit so spikes and springs always sit on flat land.
      const direction = index % 2 === 0 ? 1 : -1;
      const plateauY = platform.top + Math.round(amplitude * .55 * direction);
      platform.profile = [
        { x: cursor, y: platform.top },
        { x: cursor + length * .14, y: platform.top },
        { x: cursor + length * .36, y: plateauY },
        { x: cursor + length * .66, y: plateauY },
        { x: cursor + length * .82, y: platform.top },
        { x: cursor + length, y: platform.top },
      ];
    }
    cursor = platform.end + (seed.gaps[index] ?? 0);
    return platform;
  });
}

function buildCoins(platforms: Platform[], difficulty: number): [number, number][] {
  return platforms.flatMap((platform, platformIndex) => {
    const step = 104 - Math.min(20, difficulty * 3);
    const count = Math.max(2, Math.floor((platform.end - platform.start - 110) / step));
    return Array.from({ length: count }, (_, index) => {
      const x = platform.start + 68 + index * step;
      const arc = [0, 18, 34, 18][(index + platformIndex) % 4];
      return [x, terrainHeight(platform, x) - 53 - arc] as [number, number];
    });
  });
}

function buildBranchRoutes(main: Platform[], difficulty: number): Platform[] {
  const branches: Platform[] = [];
  // Two route-choice sections per stage, widely spaced vertically:
  // upper gold path requires a fast uphill slope jump; lower mint path sits deep below and ramps back up.
  for (const index of [0, 3]) {
    const entry = main[index];
    const exit = main[Math.min(index + 2, main.length - 1)];
    if (!entry || entry === exit) continue;
    const start = entry.start + (entry.end - entry.start) * .72;
    const end = exit.start + (exit.end - exit.start) * .45;
    const middle = (start + end) / 2;
    const upperY = Math.min(entry.top, exit.top) - 210;
    const gap = 46 + difficulty * 10;
    for (const [a, b, sign] of [[start, middle - gap / 2, 1], [middle + gap / 2, end, -1]]) {
      const length = b - a;
      branches.push({
        start: a, end: b, top: upperY, route: "upper",
        profile: [
          { x: a, y: upperY },
          { x: a + length * .24, y: upperY - 15 * sign },
          { x: a + length * .66, y: upperY + 21 * sign },
          { x: b, y: upperY },
        ],
      });
    }
    const lowerStart = entry.end - 85;
    const lowerEnd = exit.start + 150;
    const lowerSpan = lowerEnd - lowerStart;
    branches.push({
      start: lowerStart, end: lowerEnd, top: 690, route: "lower",
      profile: [
        { x: lowerStart, y: entry.top + 190 },
        { x: lowerStart + lowerSpan * .22, y: 700 },
        { x: lowerStart + lowerSpan * .7, y: 700 },
        { x: lowerEnd - 95, y: exit.top + 96 },
        { x: lowerEnd, y: exit.top + 96 },
      ],
    });
  }
  return branches;
}

function buildRails(main: Platform[], branches: Platform[]): Rail[] {
  const rails: Rail[] = [];
  let nextId = 1;
  // Sonic Advance 3–style curved grind rails bridging gaps and crowning high routes.
  const gapPairs: [number, number][] = [[1, 2], [4, 5]];
  for (const [aIdx, bIdx] of gapPairs) {
    const a = main[aIdx];
    const b = main[bIdx];
    if (!a || !b) continue;
    const start = a.end - 55;
    const end = b.start + 155;
    const mid = (start + end) / 2;
    const yStart = a.top - 52;
    const yMid = Math.min(a.top, b.top) - 82;
    const yEnd = b.top - 36;
    rails.push({
      id: nextId++,
      start,
      end,
      route: "main",
      points: [
        { x: start, y: yStart },
        { x: mid, y: yMid },
        { x: end, y: yEnd },
      ],
    });
  }
  // Sky rails connecting the upper gold path gaps.
  const uppers = branches.filter(p => p.route === "upper");
  for (let i = 0; i < uppers.length; i += 2) {
    const first = uppers[i];
    const second = uppers[i + 1];
    if (!first || !second) continue;
    const start = first.end - 44;
    const end = second.start + 115;
    const mid = (start + end) / 2;
    const y = Math.min(first.top, second.top) - 44;
    rails.push({
      id: nextId++,
      start,
      end,
      route: "upper",
      points: [
        { x: start, y: y + 8 },
        { x: mid, y: y - 16 },
        { x: end, y: y + 6 },
      ],
    });
  }
  // Finale grind rail onto the last platform.
  const penult = main[main.length - 2];
  const last = main[main.length - 1];
  if (penult && last && main.length > 6) {
    const start = penult.end - 45;
    const end = last.start + 170;
    const mid = (start + end) / 2;
    rails.push({
      id: nextId++,
      start,
      end,
      route: "main",
      points: [
        { x: start, y: penult.top - 50 },
        { x: mid, y: Math.min(penult.top, last.top) - 76 },
        { x: end, y: last.top - 34 },
      ],
    });
  }
  return rails;
}

function buildHazards(
  platforms: Platform[],
  density: number,
  kind: HazardKind,
): Hazard[] {
  // Place hazards strictly on the flat mid-plateau [0.36..0.66] of non-branch-entry platforms.
  return platforms.flatMap((platform, index) => {
    if (index === 0 || index === 3 || index === platforms.length - 1) return [];
    const length = platform.end - platform.start;
    const flatStart = platform.start + length * .36 + 26;
    const flatEnd = platform.start + length * .66 - 26;
    if (flatEnd < flatStart) return [];
    const count = Math.min(2, Math.max(1, Math.floor(density + ((index + 1) % 3 === 0 ? 1 : 0))));
    if (count === 1 || flatEnd - flatStart < 56) {
      return [{ x: Math.round((flatStart + flatEnd) / 2), kind }];
    }
    return [
      { x: Math.round(flatStart + (flatEnd - flatStart) * .18), kind },
      { x: Math.round(flatStart + (flatEnd - flatStart) * .82), kind },
    ];
  });
}

function buildLevel(seed: LevelSeed, number: number): LevelDefinition {
  const platforms = buildPlatforms(seed);
  const branches = buildBranchRoutes(platforms, seed.difficulty);
  const rails = buildRails(platforms, branches);
  const finishX = platforms[platforms.length - 1].end - 110;
  const checkpoints = platforms
    .filter((_, index) => index > 1 && index < platforms.length - 2 && index % 3 === 0)
    .map((platform) => platform.start + 72);
  // Place springs strictly on the flat exit [0.82..1.0] of platforms with index % 3 === 1.
  const springPads = platforms
    .filter((_, index) => index > 0 && index < platforms.length - 1 && index % 3 === 1)
    .map((platform) => Math.round(platform.start + (platform.end - platform.start) * 0.9));
  const ramps: number[] = []; // The track itself now supplies rideable inclines.

  return {
    number,
    title: seed.title,
    setting: seed.setting,
    theme: seed.theme,
    difficulty: seed.difficulty,
    speedLimit: seed.speedLimit,
    acceleration: seed.acceleration,
    jumpPower: seed.jumpPower,
    gravity: seed.gravity,
    hazardKind: seed.hazardKind,
    platforms: [...platforms, ...branches],
    rails,
    coins: [
      ...buildCoins(platforms, seed.difficulty),
      ...branches.flatMap(platform => {
        const count = Math.floor((platform.end - platform.start - 80) / 72);
        return Array.from({ length: count }, (_, i) => {
          const x = platform.start + 40 + i * 72;
          return [x, terrainHeight(platform, x) - 30] as [number, number];
        });
      }),
      ...rails.flatMap(rail => {
        const count = Math.max(3, Math.floor((rail.end - rail.start - 40) / 52));
        return Array.from({ length: count }, (_, i) => {
          const x = rail.start + 24 + i * 52;
          return [x, railHeight(rail, x) - 34] as [number, number];
        });
      }),
    ],
    hazards: buildHazards(platforms, seed.hazardDensity, seed.hazardKind),
    springPads,
    ramps,
    checkpoints,
    finishX,
  };
}

export const LEVELS = levelSeeds.map((seed, index) => buildLevel(seed, index + 1));
export const PLAYER_WIDTH = 34;
export const PLAYER_HEIGHT = 56;
export const ROLL_HEIGHT = 30;
export const STARTING_LIVES = 3;
export const PARCELS_PER_LIFE = 100;

export function createGame(
  levelIndex = 0,
  score = 0,
  elapsed = 0,
  lives = STARTING_LIVES,
  parcels = 0,
  lifeProgress = 0,
): GameState {
  const level = LEVELS[levelIndex];
  const spawnX = level.platforms[0].start + 92;
  return {
    levelIndex,
    route: "main",
    x: spawnX,
    y: terrainHeight(level.platforms[0], spawnX) - PLAYER_HEIGHT,
    vx: 0,
    vy: 0,
    onGround: true,
    rolling: false,
    jumpQueued: false,
    trickQueued: false,
    railId: null,
    trickTimer: 0,
    trickCooldown: 0,
    trickCombo: 0,
    trickName: "",
    boostActive: false,
    elapsed,
    score,
    parcels,
    lifeProgress,
    lives,
    coins: level.coins.map(([x, y]) => ({ x, y, taken: false })),
    droppedParcels: [],
    afterimages: [],
    callouts: [],
    camera: 0,
    cameraY: 0,
    checkpoint: spawnX,
    invulnerable: 0,
    particles: [],
    lastFrame: 0,
  };
}
