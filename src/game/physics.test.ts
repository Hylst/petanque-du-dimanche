import { describe, expect, it } from "vitest";
import {
  BOULES_PER_TEAM,
  COURT,
  TARGET_SCORE,
  bouleDistanceCm,
  computeAiShot,
  createBoule,
  createCochonnet,
  distance,
  launch,
  leadingBouleId,
  mulberry32,
  nextTeam,
  placeCochonnet,
  roundDistances,
  scoreRound,
  simulateThrow,
  stepWorld,
  WEATHER_LABELS,
  weatherForRound,
  windForRound,
  type AiSkill,
  type Boule,
} from "./physics";

describe("physique de la petanque", () => {
  it("lance la boule dans la direction demandee et la fait s arreter", () => {
    const boule = createBoule("blue-1", "blue");
    const launched = launch(boule, { x: 0, y: -1 }, 0.6);
    expect(launched.moving).toBe(true);
    expect(launched.vy).toBeLessThan(0);
    expect(launched.vx).toBeCloseTo(0, 5);
    let world = [createCochonnet(500, 200), launched];
    let steps = 0;
    while (steps < 2000) {
      const res = stepWorld(world, 1 / 120);
      world = res.boules;
      if (!res.moving) break;
      steps += 1;
    }
    expect(steps).toBeLessThan(2000);
    expect(world[1].moving).toBe(false);
    expect(world[1].y).toBeGreaterThan(COURT.minY);
    expect(world[1].y).toBeLessThan(launched.y);
  });

  it("un lancer fort depasse un lancer faible", () => {
    const low = simulateThrow([createCochonnet(500, 100)], createBoule("b1", "blue"), { x: 0, y: -1 }, 0.3);
    const high = simulateThrow([createCochonnet(500, 100)], createBoule("b2", "blue"), { x: 0, y: -1 }, 0.9);
    expect(high[1].y).toBeLessThan(low[1].y);
  });

  it("peut pousser le cochonnet et rester dans le terrain", () => {
    const boules: Boule[] = [createCochonnet(500, 300), createBoule("blue-1", "blue", { x: 500, y: 380 })];
    const world = simulateThrow(boules, createBoule("red-1", "red", { x: 500, y: 548 }), { x: 0, y: -1 }, 0.62);
    const cochonnet = world.find((b) => b.kind === "cochonnet")!;
    expect(cochonnet.y).toBeLessThan(300);
    for (const b of world) {
      expect(b.x).toBeGreaterThanOrEqual(COURT.minX);
      expect(b.x).toBeLessThanOrEqual(COURT.maxX);
      expect(b.y).toBeGreaterThanOrEqual(COURT.minY);
      expect(b.y).toBeLessThanOrEqual(COURT.maxY);
    }
  });

  it("compte les points selon la boule la plus proche", () => {
    const co = createCochonnet(500, 300);
    const boules: Boule[] = [
      co,
      createBoule("blue-1", "blue", { x: 500, y: 280 }),
      createBoule("blue-2", "blue", { x: 520, y: 300 }),
      createBoule("red-1", "red", { x: 500, y: 340 }),
      createBoule("red-2", "red", { x: 500, y: 200 }),
    ];
    expect(scoreRound(boules)).toEqual({ blue: 2, red: 0, closest: "blue" });
    const redOnly: Boule[] = [co, createBoule("red-1", "red", { x: 500, y: 320 }), createBoule("red-2", "red", { x: 500, y: 330 })];
    expect(scoreRound(redOnly)).toEqual({ blue: 0, red: 2, closest: "red" });
  });

  it("determine un cochonnet reproductible et un tir d IA stable", () => {
    expect(placeCochonnet(42)).toEqual(placeCochonnet(42));
    const spot = placeCochonnet(42);
    expect(spot.x).toBeGreaterThanOrEqual(240);
    expect(spot.x).toBeLessThanOrEqual(760);
    expect(spot.y).toBeGreaterThanOrEqual(200);
    expect(spot.y).toBeLessThanOrEqual(390);
    const a = computeAiShot(COURT.launch, spot, 7);
    const b = computeAiShot(COURT.launch, spot, 7);
    expect(a).toEqual(b);
    expect(a.power).toBeGreaterThan(0.1);
    expect(a.power).toBeLessThanOrEqual(0.96);
    expect(distance({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
  });

  it("garde les regles de manche et de score cible", () => {
    expect(BOULES_PER_TEAM).toBe(3);
    expect(TARGET_SCORE).toBe(13);
    const rng = mulberry32(1);
    const values = [rng(), rng(), rng()];
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it("donne la main a l equipe la plus eloignee du cochonnet", () => {
    const cochonnet = createCochonnet(500, 300);
    const blueNear = createBoule("b1", "blue", { x: 480, y: 300 });
    const redFar = createBoule("r1", "red", { x: 600, y: 300 });
    const redNear = createBoule("r2", "red", { x: 510, y: 300 });
    expect(nextTeam([cochonnet, blueNear, redFar], { blue: 2, red: 3 }, "blue")).toBe("red");
    expect(nextTeam([cochonnet, blueNear, redNear], { blue: 2, red: 2 }, "red")).toBe("blue");
    expect(nextTeam([cochonnet, blueNear, redFar], { blue: 0, red: 2 }, "blue")).toBe("red");
    expect(nextTeam([cochonnet, blueNear, redFar], { blue: 2, red: 0 }, "red")).toBe("blue");
    expect(nextTeam([cochonnet], { blue: 1, red: 1 }, "red")).toBe("red");
    expect(nextTeam([cochonnet, redFar], { blue: 1, red: 1 }, "blue")).toBe("blue");
  });

  it("derive avec le vent de la manche", () => {
    const wind = windForRound(3, 42);
    expect(wind).toEqual(windForRound(3, 42));
    expect(Math.hypot(wind.x, wind.y)).toBeGreaterThan(0);
    expect(Math.hypot(wind.x, wind.y)).toBeLessThanOrEqual(30);
    const calm = simulateThrow([createCochonnet(500, 100)], createBoule("b1", "blue"), { x: 0, y: -1 }, 0.6);
    const windy = simulateThrow(
      [createCochonnet(500, 100)],
      createBoule("b2", "blue"),
      { x: 0, y: -1 },
      0.6,
      { x: 60, y: 0 },
    );
    const calmBoule = calm.find((b) => b.kind === "blue")!;
    const windyBoule = windy.find((b) => b.kind === "blue")!;
    expect(windyBoule.x).toBeGreaterThan(calmBoule.x + 5);
  });

  it("donne trois niveaux de precision a Marcel", () => {
    const target = { x: 500, y: 260 };
    const idealAngle = Math.atan2(target.y - COURT.launch.y, target.x - COURT.launch.x);
    const idealShot = computeAiShot(COURT.launch, target, 1, "hard");
    const averageError = (skill: AiSkill) => {
      let sum = 0;
      for (let seed = 1; seed <= 24; seed += 1) {
        const shot = computeAiShot(COURT.launch, target, seed, skill);
        const angle = Math.atan2(shot.direction.y, shot.direction.x);
        sum += Math.abs(angle - idealAngle) + Math.abs(shot.power - idealShot.power) * 0.4;
      }
      return sum / 24;
    };
    expect(averageError("hard")).toBeLessThan(averageError("normal"));
    expect(averageError("normal")).toBeLessThan(averageError("easy"));
    expect(computeAiShot(COURT.launch, target, 9, "easy")).toEqual(computeAiShot(COURT.launch, target, 9, "easy"));
  });

  it("mesure les distances au cochonnet en centimetres", () => {
    const co = createCochonnet(500, 300);
    const boules: Boule[] = [
      co,
      createBoule("b1", "blue", { x: 510, y: 300 }),
      createBoule("b2", "blue", { x: 600, y: 300 }),
      createBoule("r1", "red", { x: 500, y: 330 }),
    ];
    expect(roundDistances(boules)).toEqual({ blue: 20, red: 60 });
    expect(roundDistances([co])).toEqual({ blue: null, red: null });
  });

  it("design la boule en tete, la plus proche du cochonnet", () => {
    const co = createCochonnet(500, 300);
    expect(leadingBouleId([co])).toBeNull();
    expect(leadingBouleId([createBoule("b1", "blue", { x: 300, y: 300 })])).toBeNull();
    const boules = [
      co,
      createBoule("b1", "blue", { x: 480, y: 300 }),
      createBoule("b2", "blue", { x: 460, y: 300 }),
      createBoule("r1", "red", { x: 490, y: 300 }),
    ];
    expect(leadingBouleId(boules)).toBe("r1");
    expect(leadingBouleId([...boules].reverse())).toBe("r1");
  });

  it("mesure la distance du dernier lancer au cochonnet", () => {
    const co = createCochonnet(500, 300);
    const boules = [co, createBoule("b1", "blue", { x: 485, y: 300 }), createBoule("r1", "red", { x: 560, y: 320 })];
    expect(bouleDistanceCm(boules, "b1")).toBe(30);
    expect(bouleDistanceCm(boules, "r1")).toBe(126);
    expect(bouleDistanceCm(boules, "absente")).toBeNull();
    expect(bouleDistanceCm([createBoule("b2", "blue", { x: 500, y: 300 })], "b2")).toBeNull();
  });

  it("signale un rebond sur le bord du terrain", () => {
    const nearLeft = { ...createBoule("b1", "blue", { x: COURT.minX + 16, y: 300 }), vx: -300, vy: 0, moving: true };
    const res = stepWorld([createCochonnet(500, 300), nearLeft], 1 / 60);
    expect(res.bounced).toBe(true);
    expect(res.boules[1].vx).toBeGreaterThan(0);
    const slow = { ...createBoule("b2", "blue", { x: COURT.minX + 16, y: 300 }), vx: -40, vy: 0, moving: true };
    const calm = stepWorld([createCochonnet(500, 300), slow], 1 / 60);
    expect(calm.bounced).toBe(false);
  });

  it("signale un choc sur le cochonnet", () => {
    const cochonnet = createCochonnet(500, 300);
    const incoming = { ...createBoule("b1", "blue", { x: 500, y: 320 }), vy: -400, moving: true };
    expect(stepWorld([cochonnet, incoming], 1 / 60).woodHit).toBe(true);
    const resting = { ...createBoule("b2", "blue", { x: 200, y: 200 }) };
    expect(stepWorld([cochonnet, resting], 1 / 60).woodHit).toBe(false);
  });

  it("determine la meteo de la manche : mistral si vent fort, sinon alternance soleil et voile", () => {
    for (let round = 1; round <= 12; round += 1) {
      const wind = windForRound(round, 20261215);
      const strength = Math.hypot(wind.x, wind.y);
      const weather = weatherForRound(round, 20261215);
      expect(weather).toBe(strength >= 22 ? "mistral" : round % 2 === 1 ? "soleil" : "voile");
    }
    expect(weatherForRound(1, 20261215)).toBe("soleil");
    expect(weatherForRound(2, 20261215)).toBe("mistral");
    expect(weatherForRound(4, 20261215)).toBe("voile");
    expect(Object.keys(WEATHER_LABELS)).toEqual(["soleil", "voile", "mistral"]);
    expect(WEATHER_LABELS.soleil).toBe("Soleil");
    expect(WEATHER_LABELS.mistral).toBe("Mistral");
    expect(WEATHER_LABELS.voile).toBe("Ciel voilé");
  });
});
