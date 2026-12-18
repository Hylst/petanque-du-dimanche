import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import { GAME_VERSION } from "./version";

describe("version du jeu", () => {
  it("reste egale a package.json", () => {
    expect(GAME_VERSION).toBe(pkg.version);
  });
});
