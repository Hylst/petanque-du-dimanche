export type Team = "blue" | "red";
export type BouleKind = Team | "cochonnet";

export interface Vec {
  x: number;
  y: number;
}

export interface Boule {
  id: string;
  kind: BouleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  moving: boolean;
}

export const COURT = {
  minX: 40,
  maxX: 960,
  minY: 30,
  maxY: 590,
  width: 1000,
  height: 620,
  launch: { x: 500, y: 548 } as Vec,
  bouleRadius: 15,
  cochonnetRadius: 9,
};

export const TARGET_SCORE = 13;
export const BOULES_PER_TEAM = 3;

const FRICTION = 540;
const STOP_SPEED = 9;
const WALL_BOUNCE = 0.52;
const RESTITUTION = 0.86;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function radiusOf(kind: BouleKind): number {
  return kind === "cochonnet" ? COURT.cochonnetRadius : COURT.bouleRadius;
}

export function createCochonnet(x: number, y: number): Boule {
  return { id: "cochonnet", kind: "cochonnet", x, y, vx: 0, vy: 0, moving: false };
}

export function createBoule(id: string, kind: Team, origin: Vec = COURT.launch): Boule {
  return { id, kind, x: origin.x, y: origin.y, vx: 0, vy: 0, moving: false };
}

export function launch(boule: Boule, direction: Vec, power: number): Boule {
  const len = Math.hypot(direction.x, direction.y);
  const p = clamp(power, 0, 1);
  if (!Number.isFinite(len) || len < 1e-6 || p <= 0) return boule;
  const speed = 180 + p * 560;
  return {
    ...boule,
    vx: (direction.x / len) * speed,
    vy: (direction.y / len) * speed,
    moving: true,
  };
}

/** Avance la simulation d'un pas dt. Renvoie true tant qu'une boule roule encore. */
export function stepWorld(
  boules: Boule[],
  dt: number,
  wind: Vec = { x: 0, y: 0 },
): { boules: Boule[]; moving: boolean; collided: boolean; woodHit: boolean; bounced: boolean } {
  const next = boules.map((b) => ({ ...b }));
  let collided = false;
  let woodHit = false;
  let bounced = false;

  for (const b of next) {
    if (!b.moving) continue;
    b.vx += wind.x * dt;
    b.vy += wind.y * dt;
    const speed = Math.hypot(b.vx, b.vy);
    if (speed <= STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
      b.moving = false;
      continue;
    }
    const newSpeed = Math.max(0, speed - FRICTION * dt);
    const ratio = newSpeed / speed;
    b.vx *= ratio;
    b.vy *= ratio;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (newSpeed <= STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
      b.moving = false;
    }
  }

  // collisions entre toutes les boules encore presentes
  for (let i = 0; i < next.length; i += 1) {
    for (let j = i + 1; j < next.length; j += 1) {
      const a = next[i];
      const b = next[j];
      const rSum = radiusOf(a.kind) + radiusOf(b.kind);
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= rSum) continue;
      if (d < 1e-4) {
        dx = 1;
        dy = 0;
        d = 1;
      }
      const nx = dx / d;
      const ny = dy / d;
      const overlap = rSum - d;
      const invMassA = a.kind === "cochonnet" ? 1 / 0.35 : 1;
      const invMassB = b.kind === "cochonnet" ? 1 / 0.35 : 1;
      const totalInv = invMassA + invMassB;
      a.x -= nx * overlap * (invMassA / totalInv);
      a.y -= ny * overlap * (invMassA / totalInv);
      b.x += nx * overlap * (invMassB / totalInv);
      b.y += ny * overlap * (invMassB / totalInv);
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlong = rvx * nx + rvy * ny;
      if (velAlong < 0) {
        const impulse = (-(1 + RESTITUTION) * velAlong) / totalInv;
        a.vx -= impulse * invMassA * nx;
        a.vy -= impulse * invMassA * ny;
        b.vx += impulse * invMassB * nx;
        b.vy += impulse * invMassB * ny;
        if (Math.abs(impulse) > 12) {
          collided = true;
          if (a.kind === "cochonnet" || b.kind === "cochonnet") woodHit = true;
          if (a.kind !== "cochonnet" || Math.hypot(a.vx, a.vy) > STOP_SPEED) a.moving = Math.hypot(a.vx, a.vy) > STOP_SPEED;
          if (b.kind !== "cochonnet" || Math.hypot(b.vx, b.vy) > STOP_SPEED) b.moving = Math.hypot(b.vx, b.vy) > STOP_SPEED;
        }
      }
    }
  }

  // bords du terrain
  for (const b of next) {
    const r = radiusOf(b.kind);
    const impact = Math.hypot(b.vx, b.vy);
    if (b.x - r < COURT.minX) {
      b.x = COURT.minX + r;
      b.vx = Math.abs(b.vx) * WALL_BOUNCE;
      if (impact > 90) bounced = true;
    } else if (b.x + r > COURT.maxX) {
      b.x = COURT.maxX - r;
      b.vx = -Math.abs(b.vx) * WALL_BOUNCE;
      if (impact > 90) bounced = true;
    }
    if (b.y - r < COURT.minY) {
      b.y = COURT.minY + r;
      b.vy = Math.abs(b.vy) * WALL_BOUNCE;
      if (impact > 90) bounced = true;
    } else if (b.y + r > COURT.maxY) {
      b.y = COURT.maxY - r;
      b.vy = -Math.abs(b.vy) * WALL_BOUNCE;
      if (impact > 90) bounced = true;
    }
    if (Math.abs(b.vx) > STOP_SPEED || Math.abs(b.vy) > STOP_SPEED) {
      if (b.moving === false && (b.vx !== 0 || b.vy !== 0)) b.moving = true;
    } else if (b.moving && Math.hypot(b.vx, b.vy) <= STOP_SPEED) {
      b.vx = 0;
      b.vy = 0;
      b.moving = false;
    }
  }

  return { boules: next, moving: next.some((b) => b.moving), collided, woodHit, bounced };
}

/** Simule un lancer complet hors rendu, pratique pour les tests et l'IA. */
export function simulateThrow(
  boules: Boule[],
  boule: Boule,
  direction: Vec,
  power: number,
  wind: Vec = { x: 0, y: 0 },
  dt = 1 / 120,
): Boule[] {
  let world = [...boules.map((b) => ({ ...b })), launch(boule, direction, power)];
  let guard = 0;
  while (guard < 3000) {
    const res = stepWorld(world, dt, wind);
    world = res.boules;
    if (!res.moving) break;
    guard += 1;
  }
  return world.map((b) => ({ ...b, vx: 0, vy: 0, moving: false }));
}

export function placeCochonnet(seed: number): Vec {
  const rng = mulberry32(seed);
  return {
    x: Math.round(240 + rng() * 520),
    y: Math.round(200 + rng() * 190),
  };
}

export function scoreRound(boules: Boule[]): { blue: number; red: number; closest: Team | null } {
  const cochonnet = boules.find((b) => b.kind === "cochonnet");
  if (!cochonnet) return { blue: 0, red: 0, closest: null };
  const blue = boules.filter((b) => b.kind === "blue");
  const red = boules.filter((b) => b.kind === "red");
  if (!blue.length && !red.length) return { blue: 0, red: 0, closest: null };
  const nearest = (list: Boule[]) => Math.min(...list.map((b) => distance(b, cochonnet)));
  const blueBest = blue.length ? nearest(blue) : Infinity;
  const redBest = red.length ? nearest(red) : Infinity;
  if (blueBest === redBest) return { blue: 0, red: 0, closest: null };
  const winner: Team = blueBest < redBest ? "blue" : "red";
  const loserBest = winner === "blue" ? redBest : blueBest;
  const winnerBoules = winner === "blue" ? blue : red;
  const points = winnerBoules.filter((b) => distance(b, cochonnet) < loserBest).length;
  return winner === "blue" ? { blue: points, red: 0, closest: winner } : { blue: 0, red: points, closest: winner };
}

export type AiSkill = "easy" | "normal" | "hard";

export const AI_SKILLS: AiSkill[] = ["easy", "normal", "hard"];

export interface AiShot {
  direction: Vec;
  power: number;
}

// Flottement du tir de Marcel selon son niveau : plus il est habile, plus il vise juste.
const AI_JITTER: Record<AiSkill, { angle: number; power: number }> = {
  easy: { angle: 0.26, power: 0.15 },
  normal: { angle: 0.11, power: 0.07 },
  hard: { angle: 0.035, power: 0.025 },
};

/** Tir de Marcel : vise le cochonnet avec un flottement deterministe selon son niveau. */
export function computeAiShot(origin: Vec, target: Vec, seed: number, skill: AiSkill = "normal"): AiShot {
  const rng = mulberry32(seed);
  const jitter = AI_JITTER[skill] ?? AI_JITTER.normal;
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dist = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) + (rng() - 0.5) * jitter.angle;
  const needed = Math.sqrt(2 * FRICTION * Math.max(20, dist)) * 1.04;
  const power = clamp((needed - 180) / 560 + (rng() - 0.5) * jitter.power, 0.18, 0.96);
  return { direction: { x: Math.cos(angle), y: Math.sin(angle) }, power };
}

/** Unites du terrain vers centimetres reels (terrain d'environ 15 metres). */
export const CENTIMETERS_PER_UNIT = 2;

/** Distance de la boule la plus proche de chaque equipe au cochonnet, en centimetres. */
export function roundDistances(boules: Boule[]): { blue: number | null; red: number | null } {
  const cochonnet = boules.find((b) => b.kind === "cochonnet");
  if (!cochonnet) return { blue: null, red: null };
  const nearest = (team: Team): number | null => {
    const list = boules.filter((b) => b.kind === team);
    if (!list.length) return null;
    return Math.round(Math.min(...list.map((b) => distance(b, cochonnet))) * CENTIMETERS_PER_UNIT);
  };
  return { blue: nearest("blue"), red: nearest("red") };
}

/** Boule de couleur la plus proche du cochonnet (celle qui mene), ou null s'il n'y en a pas. */
export function leadingBouleId(boules: Boule[]): string | null {
  const cochonnet = boules.find((b) => b.kind === "cochonnet");
  if (!cochonnet) return null;
  let best: { id: string; dist: number } | null = null;
  for (const b of boules) {
    if (b.kind !== "blue" && b.kind !== "red") continue;
    const dist = distance(b, cochonnet);
    if (!best || dist < best.dist) best = { id: b.id, dist };
  }
  return best?.id ?? null;
}

/** Distance en centimetres d'une boule identifiee au cochonnet, ou null si l'un manque. */
export function bouleDistanceCm(boules: Boule[], bouleId: string): number | null {
  const cochonnet = boules.find((b) => b.kind === "cochonnet");
  const boule = boules.find((b) => b.id === bouleId);
  if (!cochonnet || !boule) return null;
  return Math.round(distance(boule, cochonnet) * CENTIMETERS_PER_UNIT);
}

/** Ordre de jeu reel : l'equipe la plus eloignee du cochonnet rejoue tant qu'il lui reste des boules. */
export function nextTeam(boules: Boule[], boulesLeft: Record<Team, number>, fallback: Team): Team {
  if (boulesLeft.blue <= 0 && boulesLeft.red <= 0) return fallback;
  if (boulesLeft.blue <= 0) return "red";
  if (boulesLeft.red <= 0) return "blue";
  const cochonnet = boules.find((b) => b.kind === "cochonnet");
  if (!cochonnet) return fallback;
  const best = (team: Team) => {
    const list = boules.filter((b) => b.kind === team);
    return list.length ? Math.min(...list.map((b) => distance(b, cochonnet))) : Infinity;
  };
  const blue = best("blue");
  const red = best("red");
  if (blue === red) return fallback;
  return blue > red ? "blue" : "red";
}

/** Vent de la manche : petit vecteur deterministe, affiche dans le HUD. */
export function windForRound(round: number, seed: number): Vec {
  const rng = mulberry32((seed + round * 911) >>> 0);
  const angle = rng() * Math.PI * 2;
  const strength = 8 + rng() * 22;
  return { x: Math.cos(angle) * strength, y: Math.sin(angle) * strength };
}

export type Weather = "soleil" | "voile" | "mistral";

export const WEATHER_LABELS: Record<Weather, string> = {
  soleil: "Soleil",
  voile: "Ciel voilé",
  mistral: "Mistral",
};

/** Meteo de la manche : mistral si le vent souffle fort, sinon alternance soleil et ciel voile. */
export function weatherForRound(round: number, seed: number): Weather {
  const wind = windForRound(round, seed);
  if (Math.hypot(wind.x, wind.y) >= 22) return "mistral";
  return round % 2 === 1 ? "soleil" : "voile";
}
