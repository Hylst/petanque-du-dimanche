import { describe, expect, it } from "vitest";
import { SAVE_KEY, defaultSave, loadSave, normalizeSave, persistSave, recordOutcome, recordRound } from "./save";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

const ZERO_RECORDS = {
  easy: { wins: 0, losses: 0 },
  normal: { wins: 0, losses: 0 },
  hard: { wins: 0, losses: 0 },
};

describe("sauvegarde de La Petanque du Dimanche", () => {
  it("retombe sur les valeurs par defaut sans sauvegarde", () => {
    expect(loadSave(memoryStorage())).toEqual(defaultSave());
  });

  it("ignore une sauvegarde corrompue ou d un autre type", () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: "{broken" }))).toEqual(defaultSave());
    expect(normalizeSave(null)).toEqual(defaultSave());
    expect(normalizeSave("oups")).toEqual(defaultSave());
    expect(normalizeSave({ soundEnabled: "non", stats: { wins: -4, rounds: "x" } })).toEqual({
      version: 2,
      soundEnabled: true,
      skill: "normal",
      stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
      records: ZERO_RECORDS,
      match: null,
    });
  });

  it("normalise les compteurs et conserve le son coupe", () => {
    const save = normalizeSave({ version: 9, soundEnabled: false, stats: { wins: 2.9, losses: 1, rounds: 5, bestRound: 99 } });
    expect(save).toEqual({ version: 2, soundEnabled: false, skill: "normal", stats: { wins: 2, losses: 1, rounds: 5, bestRound: 13 }, records: ZERO_RECORDS, match: null });
  });

  it("normalise le bilan par niveau de Marcel et garde les issues solo separees", () => {
    const save = normalizeSave({
      version: 2,
      skill: "hard",
      stats: { wins: 2, losses: 1, rounds: 3, bestRound: 5 },
      records: { easy: { wins: 1, losses: 2 }, normal: { wins: "x" }, hard: { wins: 99.7, losses: -1 } },
      match: null,
    });
    expect(save.records).toEqual({ easy: { wins: 1, losses: 2 }, normal: { wins: 0, losses: 0 }, hard: { wins: 99, losses: 0 } });
    let next = defaultSave();
    next = recordOutcome(next, "win", "easy");
    next = recordOutcome(next, "loss", "easy");
    next = recordOutcome(next, "loss", "hard");
    next = recordOutcome(next, "local");
    expect(next.stats).toEqual({ wins: 1, losses: 2, rounds: 0, bestRound: 0 });
    expect(next.records).toEqual({ easy: { wins: 1, losses: 1 }, normal: { wins: 0, losses: 0 }, hard: { wins: 0, losses: 1 } });
  });

  it("enregistre les manches et les issues sans depasser la cible", () => {
    let save = defaultSave();
    save = recordRound(save, 3);
    save = recordRound(save, 15);
    save = recordOutcome(save, "win");
    save = recordOutcome(save, "loss");
    save = recordOutcome(save, "local");
    expect(save.stats).toEqual({ wins: 1, losses: 1, rounds: 2, bestRound: 13 });
  });

  it("garde une partie en cours et refuse une partie abimee", () => {
    const boules = [
      { id: "cochonnet", kind: "cochonnet", x: 500, y: 300, vx: 0, vy: 0, moving: false },
      { id: "blue-1-1", kind: "blue", x: 480, y: 320, vx: 0, vy: 0, moving: false },
      { id: "red-1-1", kind: "red", x: 520, y: 340, vx: 0, vy: 0, moving: false },
    ];
    const match = {
      mode: "solo",
      round: 2,
      scores: { blue: 4, red: 3 },
      turn: "blue",
      boulesLeft: { blue: 2, red: 1 },
      boules,
      seed: 20261215,
    };
    expect(normalizeSave({ version: 1, match }).match).toEqual(match);
    expect(normalizeSave({ version: 2, skill: "hard", match }).skill).toBe("hard");
    expect(normalizeSave({ version: 2, skill: "triche" }).skill).toBe("normal");
    expect(normalizeSave({ version: 1, match: { mode: "x", boules } }).match).toBeNull();
    expect(normalizeSave({ version: 1, match: { mode: "solo", boules: [] } }).match).toBeNull();
    expect(normalizeSave({ version: 1 }).match).toBeNull();
    expect(normalizeSave({ version: 2, match: { ...match, boulesLeft: { blue: 0, red: 0 } } }).match).toBeNull();
  });

  it("retire l etat aerien des boules d une sauvegarde reprise", () => {
    const boules = [
      { id: "cochonnet", kind: "cochonnet", x: 500, y: 300, vx: 0, vy: 0, moving: false },
      { id: "blue-1-1", kind: "blue", x: 500, y: 400, vx: 0, vy: -300, moving: true, airLeft: 120, airTotal: 200, airFactor: 0.28, airWind: 2.2, airHeight: 46 },
    ];
    const match = { mode: "solo", round: 1, scores: { blue: 0, red: 0 }, turn: "blue", boulesLeft: { blue: 2, red: 3 }, boules, seed: 20261215 };
    const saved = normalizeSave({ version: 2, match }).match!;
    expect(saved.boules[1]).toEqual({ id: "blue-1-1", kind: "blue", x: 500, y: 400, vx: 0, vy: 0, moving: false });
  });

  it("persiste et survit a un stockage qui leve", () => {
    const storage = memoryStorage();
    persistSave({ version: 2, soundEnabled: false, skill: "easy", stats: { wins: 1, losses: 0, rounds: 2, bestRound: 4 }, records: ZERO_RECORDS, match: null }, storage);
    expect(loadSave(storage)).toEqual({ version: 2, soundEnabled: false, skill: "easy", stats: { wins: 1, losses: 0, rounds: 2, bestRound: 4 }, records: ZERO_RECORDS, match: null });
    const broken = {
      getItem: () => {
        throw new Error("non");
      },
      setItem: () => {
        throw new Error("non");
      },
    };
    expect(loadSave(broken)).toEqual(defaultSave());
    expect(() => persistSave(defaultSave(), broken)).not.toThrow();
  });
});
