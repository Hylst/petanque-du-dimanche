export const SAVE_KEY = "petanque-du-dimanche-v1";

export interface SaveStats {
  wins: number;
  losses: number;
  rounds: number;
  bestRound: number;
}

export interface SaveData {
  version: 1;
  soundEnabled: boolean;
  stats: SaveStats;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

export function defaultSave(): SaveData {
  return {
    version: 1,
    soundEnabled: true,
    stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
  };
}

function count(value: unknown, max = 1_000_000): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(max, Math.floor(value)) : 0;
}

export function normalizeSave(raw: unknown): SaveData {
  const base = defaultSave();
  if (!raw || typeof raw !== "object") return base;
  const data = raw as Record<string, unknown>;
  const stats = data.stats && typeof data.stats === "object" ? (data.stats as Record<string, unknown>) : {};
  return {
    version: 1,
    soundEnabled: typeof data.soundEnabled === "boolean" ? data.soundEnabled : true,
    stats: {
      wins: count(stats.wins),
      losses: count(stats.losses),
      rounds: count(stats.rounds),
      bestRound: count(stats.bestRound, 13),
    },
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

export function recordOutcome(save: SaveData, outcome: "win" | "loss" | "local"): SaveData {
  const next = normalizeSave(save);
  if (outcome === "win") next.stats.wins += 1;
  if (outcome === "loss") next.stats.losses += 1;
  return next;
}
