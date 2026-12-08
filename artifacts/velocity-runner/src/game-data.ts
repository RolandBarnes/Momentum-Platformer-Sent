export type LevelTheme =
  | "city-night"
  | "star-bedroom"
  | "forest-dawn"
  | "snow-twinkle"
  | "desert-oasis"
  | "levitated-ruin"
  | "airship-fortress"
  | "neon-circuit"
  | "night-palace";

export type HazardKind =
  | "street"
  | "toy"
  | "thorn"
  | "icicle"
  | "scarab"
  | "rune"
  | "cannon"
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

export function boostHoldDurationMs(level: LevelDefinition, parcels: number): number {
  const parcelCount = Math.min(100, Math.max(0, parcels));
  return Math.max(450, 1800 - parcelCount * 12);
}

export type ActRank = "S" | "A" | "B" | "C" | "D" | "E";
export type ActScoreBreakdown = {
  rank: ActRank;
  total: number;
  timePoints: number;
  parcelPoints: number;
  trickPoints: number;
  boostPoints: number;
};

export function calculateActScore(
  timeSeconds: number,
  parcelsAtFinish: number,
  railTricks: number,
  boostSeconds: number,
): ActScoreBreakdown {
  const timePoints = Math.max(0, 5000 - Math.floor(Math.max(0, timeSeconds) * 20));
  const parcelPoints = Math.max(0, Math.floor(parcelsAtFinish)) * 40;
  const trickPoints = Math.max(0, Math.floor(railTricks)) * 300;
  const boostPoints = Math.max(0, Math.floor(boostSeconds * 100));
  const total = timePoints + parcelPoints + trickPoints + boostPoints;
  const rank: ActRank = total >= 9500 ? "S"
    : total >= 8000 ? "A"
      : total >= 6500 ? "B"
        : total >= 5000 ? "C"
          : total >= 3500 ? "D"
            : "E";
  return { rank, total, timePoints, parcelPoints, trickPoints, boostPoints };
}

export type Coin = { x: number; y: number; taken: boolean };
export type DroppedParcel = { x: number; y: number; vx: number; vy: number; life: number; pickupDelay: number };
export type Hazard = { x: number; kind: HazardKind };
export type EnemyDef = { id: number; kind: "gargoyle"; baseX: number; baseY: number; rangeX: number; ampY: number; speed: number; phase: number };
export type EnemyState = EnemyDef & { x: number; y: number; vx: number; defeated: boolean };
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
  enemies: EnemyDef[];
  coins: [number, number][];
  hazards: Hazard[];
  springPads: number[];
  ramps: number[];
  checkpoints: number[];
  actSplitX: number;
  finishX: number;
};

export type GameState = {
  levelIndex: number;
  actIndex: 0 | 1;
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
  boostChargeMs: number;
  boostDurationMs: number;
  railTricks: number;
  elapsed: number;
  actElapsed: number;
  score: number;
  parcels: number;
  lifeProgress: number;
  lives: number;
  coins: Coin[];
  enemies: EnemyState[];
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
    title: "Starlight Cityscape",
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
    title: "Ribbon Rush",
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
    title: "Outcast Forest",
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
    title: "Shimmering Frost",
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
    title: "Dastardly Dunes",
    setting: "THE SUNLIT DUNES",
    theme: "desert-oasis",
    difficulty: 5,
    speedLimit: 9.4,
    acceleration: 0.51,
    jumpPower: 13.2,
    gravity: 0.59,
    hazardKind: "scarab",
    lengths: [545, 430, 415, 405, 390, 400, 565],
    gaps: [116, 138, 156, 174, 186, 198],
    heights: [438, 416, 438, 404, 434, 412, 438],
    hazardDensity: 1.5,
  },
  {
    title: "Soaring Skyway",
    setting: "THE GARGOYLE SKIES",
    theme: "levitated-ruin",
    difficulty: 6,
    speedLimit: 9.6,
    acceleration: 0.52,
    jumpPower: 13.3,
    gravity: 0.6,
    hazardKind: "rune",
    lengths: [540, 420, 410, 395, 385, 390, 405, 540],
    gaps: [120, 142, 160, 178, 190, 200, 210],
    heights: [438, 412, 436, 402, 430, 406, 436, 420],
    hazardDensity: 1.55,
  },
  {
    title: "Airborne Armada",
    setting: "THE SKY ARMADA",
    theme: "airship-fortress",
    difficulty: 7,
    speedLimit: 9.8,
    acceleration: 0.53,
    jumpPower: 13.4,
    gravity: 0.6,
    hazardKind: "cannon",
    lengths: [535, 415, 400, 390, 380, 375, 395, 530],
    gaps: [122, 146, 164, 182, 194, 204, 214],
    heights: [438, 410, 438, 400, 428, 406, 438, 418],
    hazardDensity: 1.65,
  },
  {
    title: "Cybernetic Circuit",
    setting: "THE NEON NETWORK",
    theme: "neon-circuit",
    difficulty: 8,
    speedLimit: 10,
    acceleration: 0.54,
    jumpPower: 13.5,
    gravity: 0.61,
    hazardKind: "laser",
    lengths: [535, 405, 395, 380, 375, 365, 390, 510],
    gaps: [124, 148, 166, 184, 196, 206, 218],
    heights: [438, 410, 438, 400, 430, 405, 438, 420],
    hazardDensity: 1.75,
  },
  {
    title: "Prismatic Palace",
    setting: "THE MOONLIT PALACE",
    theme: "night-palace",
    difficulty: 9,
    speedLimit: 10.2,
    acceleration: 0.55,
    jumpPower: 13.6,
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
    const amplitude = (isBranchEntry ? 40 : 32) + Math.min(26, seed.difficulty * 3);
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
  // Two route-choice sections per stage:
  // upper gold shortcuts require a steeper uphill launch and bypass extra main-route platforms;
  // lower mint paths sit deep below and reconnect to the main route.
  for (const index of [0, 3]) {
    const entry = main[index];
    const upperExit = main[Math.min(index + 3, main.length - 1)];
    const lowerExit = main[Math.min(index + 2, main.length - 1)];
    if (!entry || !upperExit || !lowerExit || entry === upperExit || entry === lowerExit) continue;
    const start = entry.start + (entry.end - entry.start) * .72;
    // Land near the start of a farther main platform so the high path has plenty
    // of runway to drop onto solid track after skipping two intervening platforms.
    const end = upperExit.start + (upperExit.end - upperExit.start) * .03;
    const middle = (start + end) / 2;
    const upperY = Math.min(entry.top, upperExit.top) - (230 + difficulty * 2);
    const gap = 58 + difficulty * 11;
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
    const lowerEnd = lowerExit.start + 150;
    const lowerSpan = lowerEnd - lowerStart;
    branches.push({
      start: lowerStart, end: lowerEnd, top: 690, route: "lower",
      profile: [
        { x: lowerStart, y: entry.top + 190 },
        { x: lowerStart + lowerSpan * .22, y: 700 },
        { x: lowerStart + lowerSpan * .7, y: 700 },
        { x: lowerEnd - 95, y: lowerExit.top + 96 },
        { x: lowerEnd, y: lowerExit.top + 96 },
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

function buildEnemies(platforms: Platform[], theme: LevelTheme): EnemyDef[] {
  if (theme !== "levitated-ruin") return [];
  const enemies: EnemyDef[] = [];
  let id = 1;
  // Patrolling stone gargoyles swooping over Levitated Ruin platforms.
  for (let i = 1; i < platforms.length - 1; i += 1) {
    const p = platforms[i];
    const midX = Math.round(p.start + (p.end - p.start) * 0.24);
    const groundY = terrainHeight(p, midX);
    enemies.push({
      id: id++,
      kind: "gargoyle",
      baseX: midX,
      baseY: groundY - 76 - (i % 2) * 26,
      rangeX: 78,
      ampY: 22,
      speed: 0.0022 + (i % 3) * 0.00035,
      phase: i * 1.4,
    });
  }
  return enemies;
}

function buildLevel(seed: LevelSeed, number: number): LevelDefinition {
  const platforms = buildPlatforms(seed);
  const branches = buildBranchRoutes(platforms, seed.difficulty);
  const rails = buildRails(platforms, branches);
  const enemies = buildEnemies(platforms, seed.theme);
  const finishX = platforms[platforms.length - 1].end - 110;
  const splitPlatform = platforms[Math.floor(platforms.length / 2)];
  const actSplitX = Math.round(splitPlatform.start + (splitPlatform.end - splitPlatform.start) * 0.51);
  const actOneCheckpointPlatform = platforms[Math.max(1, Math.floor(platforms.length * 0.25))];
  const actTwoCheckpointPlatform = platforms[Math.min(platforms.length - 2, Math.floor(platforms.length * 0.75))];
  // One checkpoint inside each act; the act handoff remains a separate marker.
  const checkpoints = [
    Math.round(actOneCheckpointPlatform.start + (actOneCheckpointPlatform.end - actOneCheckpointPlatform.start) * 0.51),
    Math.round(actTwoCheckpointPlatform.start + (actTwoCheckpointPlatform.end - actTwoCheckpointPlatform.start) * 0.51),
  ];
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
    enemies,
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
    actSplitX,
    finishX,
  };
}

export const LEVELS = levelSeeds.map((seed, index) => buildLevel(seed, index + 1));
export function actStartX(level: LevelDefinition, actIndex: 0 | 1): number {
  return actIndex === 0 ? level.platforms[0].start + 92 : level.actSplitX;
}
export function actFinishX(level: LevelDefinition, actIndex: 0 | 1): number {
  return actIndex === 0 ? level.actSplitX : level.finishX;
}
export function nextActPosition(
  levelIndex: number,
  actIndex: 0 | 1,
  levelCount = LEVELS.length,
): { levelIndex: number; actIndex: 0 | 1 } | null {
  if (actIndex === 0) return { levelIndex, actIndex: 1 };
  return levelIndex < levelCount - 1 ? { levelIndex: levelIndex + 1, actIndex: 0 } : null;
}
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
  actIndex: 0 | 1 = 0,
): GameState {
  const level = LEVELS[levelIndex];
  lifeProgress = parcels;
  const spawnX = actStartX(level, actIndex);
  const spawnPlatform = level.platforms.find(platform =>
    !platform.route && spawnX >= platform.start && spawnX <= platform.end,
  ) ?? level.platforms[0];
  return {
    levelIndex,
    actIndex,
    route: "main",
    x: spawnX,
    y: terrainHeight(spawnPlatform, spawnX) - PLAYER_HEIGHT,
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
    boostChargeMs: 0,
    boostDurationMs: 0,
    railTricks: 0,
    elapsed,
    actElapsed: 0,
    score,
    parcels,
    lifeProgress,
    lives,
    coins: level.coins
      .filter(([x]) => actIndex === 0 ? x < level.actSplitX : x >= level.actSplitX)
      .map(([x, y]) => ({ x, y, taken: false })),
    enemies: level.enemies
      .filter(e => actIndex === 0 ? e.baseX < level.actSplitX : e.baseX >= level.actSplitX)
      .map(e => ({ ...e, x: e.baseX, y: e.baseY, vx: 0, defeated: false })),
    droppedParcels: [],
    afterimages: [],
    callouts: [],
    camera: Math.max(0, spawnX - 250),
    cameraY: 0,
    checkpoint: actIndex === 0 ? spawnX : level.actSplitX,
    invulnerable: 0,
    particles: [],
    lastFrame: 0,
  };
}
