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

describe("sauvegarde de La Petanque du Dimanche", () => {
  it("retombe sur les valeurs par defaut sans sauvegarde", () => {
    expect(loadSave(memoryStorage())).toEqual(defaultSave());
  });

  it("ignore une sauvegarde corrompue ou d un autre type", () => {
    expect(loadSave(memoryStorage({ [SAVE_KEY]: "{broken" }))).toEqual(defaultSave());
    expect(normalizeSave(null)).toEqual(defaultSave());
    expect(normalizeSave("oups")).toEqual(defaultSave());
    expect(normalizeSave({ soundEnabled: "non", stats: { wins: -4, rounds: "x" } })).toEqual({
      version: 1,
      soundEnabled: true,
      stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
    });
  });

  it("normalise les compteurs et conserve le son coupe", () => {
    const save = normalizeSave({ version: 9, soundEnabled: false, stats: { wins: 2.9, losses: 1, rounds: 5, bestRound: 99 } });
    expect(save).toEqual({ version: 1, soundEnabled: false, stats: { wins: 2, losses: 1, rounds: 5, bestRound: 13 } });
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

  it("persiste et survit a un stockage qui leve", () => {
    const storage = memoryStorage();
    persistSave({ version: 1, soundEnabled: false, stats: { wins: 1, losses: 0, rounds: 2, bestRound: 4 } }, storage);
    expect(loadSave(storage)).toEqual({ version: 1, soundEnabled: false, stats: { wins: 1, losses: 0, rounds: 2, bestRound: 4 } });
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
