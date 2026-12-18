import { COURT, clamp, type AiSkill, type Boule, type BouleKind, type Team } from "./physics";

export const SAVE_KEY = "petanque-du-dimanche-v1";

export interface SaveStats {
  wins: number;
  losses: number;
  rounds: number;
  bestRound: number;
}

export type MatchMode = "solo" | "local";

/** Une manche en cours, gardee pour reprendre apres rechargement. */
export interface SavedMatch {
  mode: MatchMode;
  round: number;
  scores: { blue: number; red: number };
  turn: Team;
  boulesLeft: { blue: number; red: number };
  boules: Boule[];
  seed: number;
}

export interface SkillRecord {
  wins: number;
  losses: number;
}

export type SkillRecords = Record<AiSkill, SkillRecord>;

export interface SaveData {
  version: 2;
  soundEnabled: boolean;
  skill: AiSkill;
  stats: SaveStats;
  records: SkillRecords;
  match: SavedMatch | null;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function defaultSave(): SaveData {
  return {
    version: 2,
    soundEnabled: true,
    skill: "normal",
    stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
    records: {
      easy: { wins: 0, losses: 0 },
      normal: { wins: 0, losses: 0 },
      hard: { wins: 0, losses: 0 },
    },
    match: null,
  };
}

function count(value: unknown, max = 1_000_000): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(max, Math.floor(value)) : 0;
}

function isBouleKind(value: unknown): value is BouleKind {
  return value === "blue" || value === "red" || value === "cochonnet";
}

function normalizeBoules(raw: unknown): Boule[] {
  if (!Array.isArray(raw)) return [];
  const boules: Boule[] = [];
  for (const item of raw.slice(0, 8)) {
    if (!item || typeof item !== "object") continue;
    const data = item as Record<string, unknown>;
    if (!isBouleKind(data.kind)) continue;
    if (typeof data.x !== "number" || !Number.isFinite(data.x)) continue;
    if (typeof data.y !== "number" || !Number.isFinite(data.y)) continue;
    boules.push({
      id: typeof data.id === "string" && data.id ? data.id.slice(0, 24) : `${data.kind}-${boules.length}`,
      kind: data.kind,
      x: clamp(data.x, COURT.minX, COURT.maxX),
      y: clamp(data.y, COURT.minY, COURT.maxY),
      vx: 0,
      vy: 0,
      moving: false,
    });
  }
  return boules;
}

function normalizeMatch(raw: unknown): SavedMatch | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const mode = data.mode === "solo" || data.mode === "local" ? data.mode : null;
  if (!mode) return null;
  const boules = normalizeBoules(data.boules);
  if (!boules.some((boule) => boule.kind === "cochonnet")) return null;
  const scores = data.scores && typeof data.scores === "object" ? (data.scores as Record<string, unknown>) : {};
  const left = data.boulesLeft && typeof data.boulesLeft === "object" ? (data.boulesLeft as Record<string, unknown>) : {};
  const boulesLeft = { blue: Math.min(3, count(left.blue)), red: Math.min(3, count(left.red)) };
  // Une manche sans boule restante est deja terminee : elle ne doit pas bloquer la reprise.
  if (boulesLeft.blue + boulesLeft.red === 0) return null;
  return {
    mode,
    round: Math.max(1, count(data.round)),
    scores: { blue: count(scores.blue, 99), red: count(scores.red, 99) },
    turn: data.turn === "red" ? "red" : "blue",
    boulesLeft,
    boules,
    seed: count(data.seed, 2_000_000_000) || 20261215,
  };
}

export function normalizeSave(raw: unknown): SaveData {
  const base = defaultSave();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Record<string, unknown>;
  const stats = data.stats && typeof data.stats === "object" ? (data.stats as Record<string, unknown>) : {};
  const records = data.records && typeof data.records === "object" ? (data.records as Record<string, unknown>) : {};
  const skill: AiSkill = data.skill === "easy" || data.skill === "hard" ? data.skill : "normal";
  const recordFor = (level: AiSkill): SkillRecord => {
    const raw = records[level] && typeof records[level] === "object" ? (records[level] as Record<string, unknown>) : {};
    return { wins: count(raw.wins), losses: count(raw.losses) };
  };
  return {
    version: 2,
    soundEnabled: typeof data.soundEnabled === "boolean" ? data.soundEnabled : true,
    skill,
    stats: {
      wins: count(stats.wins),
      losses: count(stats.losses),
      rounds: count(stats.rounds),
      bestRound: count(stats.bestRound, 13),
    },
    records: { easy: recordFor("easy"), normal: recordFor("normal"), hard: recordFor("hard") },
    match: normalizeMatch(data.match),
  };
}

function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSave(storage: StorageLike | null = defaultStorage()): SaveData {
  try {
    const raw = storage?.getItem(SAVE_KEY);
    if (!raw) return defaultSave();
    return normalizeSave(JSON.parse(raw));
  } catch {
    return defaultSave();
  }
}

export function persistSave(data: SaveData, storage: StorageLike | null = defaultStorage()): void {
  try {
    storage?.setItem(SAVE_KEY, JSON.stringify(normalizeSave(data)));
  } catch {
    /* stockage indisponible : la partie continue sans memoire */
  }
}

export function recordRound(save: SaveData, points: number): SaveData {
  const next = normalizeSave(save);
  next.stats.rounds += 1;
  next.stats.bestRound = Math.max(next.stats.bestRound, Math.min(13, Math.max(0, Math.floor(points))));
  return next;
}

export function recordOutcome(save: SaveData, outcome: "win" | "loss" | "local", skill?: AiSkill): SaveData {
  const next = normalizeSave(save);
  if (outcome === "win") {
    next.stats.wins += 1;
    if (skill) next.records[skill].wins += 1;
  }
  if (outcome === "loss") {
    next.stats.losses += 1;
    if (skill) next.records[skill].losses += 1;
  }
  return next;
}
