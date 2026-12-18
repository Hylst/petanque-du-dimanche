import { expect, test } from "@playwright/test";

async function trackErrors(page: import("@playwright/test").Page) {
  const errors: string[] = [];
  const external: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (/^https?:/i.test(url) && !url.startsWith("http://127.0.0.1:4174/")) external.push(url);
  });
  return { errors, external };
}

async function dragThrow(page: import("@playwright/test").Page, dx: number, dy: number) {
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("canvas absent");
  const startX = box.x + box.width * 0.5;
  const startY = box.y + box.height * 0.82;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps: 10 });
  await page.mouse.up();
}

test("menu, credits et partie solo au glisser", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./");
  await expect(page.getByRole("heading", { name: "La Pétanque du Dimanche" })).toBeVisible();
  await expect(page.getByText("Geoffroy Streit (Hylst)")).toBeVisible();
  await expect(page.getByText("Graphismes générés par IA")).toBeVisible();
  await expect(page.getByText("Défaites :")).toBeVisible();
  await expect(page.getByText("trois niveaux d'exigence")).toBeVisible();
  await expect(page.getByTestId("game-version")).toHaveText(/^Version \d+\.\d+\.\d+$/);
  const menuArt = page.locator(".pt-menu-art");
  await expect
    .poll(() => menuArt.evaluate((element) => (element as HTMLImageElement).complete && (element as HTMLImageElement).naturalWidth > 0))
    .toBe(true);
  expect(await menuArt.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThanOrEqual(800);
  await expect(menuArt).toHaveAttribute("alt", /cochonnet/i);
  await page.getByRole("button", { name: "Partie solo" }).click();
  await expect(page.getByTestId("turn-status")).toContainText("À vous de lancer");
  await expect(page.getByTestId("wind")).toContainText(/Brise|Petit vent|Vent/);
  await dragThrow(page, 20, -120);
  await expect(page.getByTestId("turn-status")).toContainText("Marcel", { timeout: 10_000 });
  await expect(page.getByTestId("turn-status")).toContainText("À vous de lancer", { timeout: 30_000 });
  await page.getByRole("button", { name: "Couper le son" }).click();
  await expect(page.getByRole("button", { name: "Activer le son" })).toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("button", { name: "Deux joueurs" })).toBeVisible();
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("deux joueurs en local alternent au glisser", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./");
  await page.getByRole("button", { name: "Deux joueurs" }).click();
  await expect(page.getByTestId("turn-status")).toContainText("Joueur 1");
  await dragThrow(page, 0, -130);
  await expect(page.getByTestId("turn-status")).toContainText("Joueur 2", { timeout: 10_000 });
  await dragThrow(page, 25, -110);
  await expect(page.locator(".pt-badge-text")).toContainText("Joueur 1 2/3");
  await expect(page.locator(".pt-badge-text")).toContainText("Joueur 2 2/3");
  await expect(page.getByTestId("turn-status")).toContainText(/Joueur [12]/);
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("jauge de puissance pendant la visee", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Partie solo" }).click();
  const canvas = page.locator("canvas");
  const box = await canvas.boundingBox();
  if (!box) throw new Error("canvas absent");
  const x = box.x + box.width * 0.5;
  const y = box.y + box.height * 0.82;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 30, y - 140, { steps: 10 });
  const power = Number(await page.locator(".pt-power").getAttribute("data-power"));
  expect(power).toBeGreaterThan(0);
  await expect(page.getByTestId("turn-status")).toContainText("Puissance");
  await page.mouse.up();
});

test("clavier : fleches pour viser puis Espace pour lancer", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Partie solo" }).click();
  const terrain = page.locator(".petanque-canvas-wrap");
  await terrain.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByTestId("turn-status")).toContainText("Puissance");
  expect(Number(await page.locator(".pt-power").getAttribute("data-power"))).toBeGreaterThan(0);
  await page.keyboard.press("Space");
  await expect(page.getByTestId("turn-status")).toContainText("Boule lancée");
});

test("reprise : une partie en cours revient apres rechargement", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "Partie solo" }).click();
  await dragThrow(page, 10, -120);
  await expect(page.getByTestId("turn-status")).toContainText("À vous de lancer", { timeout: 30_000 });
  await page.reload();
  const resume = page.getByRole("button", { name: /Reprendre la partie/ });
  await expect(resume).toBeVisible();
  await expect(resume).toContainText("Manche 1");
  await resume.click();
  await expect(page.getByTestId("turn-status")).toContainText("À vous de lancer");
  await expect(page.locator(".pt-round")).toContainText("Manche 1");
});

test("regles du jeu : modale accessible et fermeture par Echap", async ({ page }) => {
  await page.goto("./");
  const rulesBtn = page.getByRole("button", { name: "Règles du jeu" });
  await rulesBtn.click();
  const dialog = page.getByRole("dialog", { name: "Règles du jeu" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("13 points");
  await expect(dialog).toContainText("vent de la manche");
  await expect(dialog).toContainText("Tranquille, Habituel ou Terrible");
  await expect(dialog).toContainText("Portée");
  const okBtn = page.getByRole("button", { name: "J'ai compris" });
  await expect(okBtn).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(okBtn).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(okBtn).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(rulesBtn).toBeFocused();
  await rulesBtn.click();
  await okBtn.click();
  await expect(dialog).toBeHidden();
  await expect(rulesBtn).toBeFocused();
  await rulesBtn.click();
  await dialog.click({ position: { x: 6, y: 6 } });
  await expect(dialog).toBeHidden();
});

test("mesure du dernier lancer : distance au cochonnet affichee", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("petanque-du-dimanche-v1", JSON.stringify({
      version: 2,
      soundEnabled: false,
      skill: "normal",
      stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
      match: {
        mode: "local",
        round: 1,
        scores: { blue: 0, red: 0 },
        turn: "blue",
        boulesLeft: { blue: 3, red: 3 },
        seed: 20261215,
        boules: [{ id: "cochonnet", kind: "cochonnet", x: 500, y: 300, vx: 0, vy: 0, moving: false }],
      },
    }));
  });
  await page.reload();
  await page.getByRole("button", { name: /Reprendre la partie/ }).click();
  await expect(page.getByTestId("last-distance")).toHaveCount(0);
  await dragThrow(page, 0, -110);
  const measure = page.getByTestId("last-distance");
  await expect(measure).toBeVisible({ timeout: 15_000 });
  await expect(measure).toContainText("Dernier lancer : Boule de Joueur 1");
  await expect(measure).toContainText(/\d+ cm du cochonnet/);
});

test("Marcel : le niveau choisi est memorise", async ({ page }) => {
  await page.goto("./");
  const easy = page.getByRole("button", { name: "Tranquille" });
  const hard = page.getByRole("button", { name: "Terrible" });
  await expect(easy).toHaveAttribute("aria-pressed", "false");
  await hard.click();
  await expect(hard).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /Partie solo/ })).toContainText("ne rate presque jamais");
  await page.reload();
  await expect(page.getByRole("button", { name: "Terrible" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: /Partie solo/ })).toContainText("ne rate presque jamais");
  await page.getByRole("button", { name: /Partie solo/ }).click();
  await expect(page.getByTestId("marcel-level")).toContainText("Marcel : Terrible");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Deux joueurs" }).click();
  await expect(page.getByTestId("marcel-level")).toHaveCount(0);
});

test("bilan de manche : distances au cochonnet affichees", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("petanque-du-dimanche-v1", JSON.stringify({
      version: 2,
      soundEnabled: false,
      skill: "normal",
      stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
      match: {
        mode: "local",
        round: 1,
        scores: { blue: 0, red: 0 },
        turn: "blue",
        boulesLeft: { blue: 1, red: 0 },
        seed: 20261215,
        boules: [
          { id: "cochonnet", kind: "cochonnet", x: 500, y: 300, vx: 0, vy: 0, moving: false },
          { id: "blue-1-1", kind: "blue", x: 480, y: 300, vx: 0, vy: 0, moving: false },
          { id: "red-1-1", kind: "red", x: 560, y: 300, vx: 0, vy: 0, moving: false },
        ],
      },
    }));
  });
  await page.reload();
  await page.getByRole("button", { name: /Reprendre la partie/ }).click();
  await dragThrow(page, 0, -110);
  const dialog = page.getByRole("dialog", { name: "Manche terminée" });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  const nextBtn = page.getByRole("button", { name: "Manche suivante" });
  await expect(nextBtn).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(nextBtn).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(nextBtn).toBeFocused();
  const distances = page.getByTestId("round-distances");
  await expect(distances).toContainText("Distance au cochonnet");
  await expect(distances).toContainText("Joueur 1");
  await expect(distances).toContainText("cm");
  await expect(page.getByTestId("next-starter")).toHaveText("Manche suivante : Joueur 2 commence.");
});

test("solo : Marcel enchaîne deux lancers quand sa boule reste la plus éloignée", async ({ page }) => {
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("petanque-du-dimanche-v1", JSON.stringify({
      version: 2,
      soundEnabled: false,
      skill: "easy",
      stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
      match: {
        mode: "solo",
        round: 1,
        scores: { blue: 0, red: 0 },
        turn: "red",
        boulesLeft: { blue: 2, red: 2 },
        seed: 20261367,
        boules: [
          { id: "cochonnet", kind: "cochonnet", x: 500, y: 300, vx: 0, vy: 0, moving: false },
          { id: "blue-1-1", kind: "blue", x: 500, y: 260, vx: 0, vy: 0, moving: false },
        ],
      },
    }));
  });
  await page.reload();
  await page.getByRole("button", { name: /Reprendre la partie/ }).click();
  await expect(page.getByTestId("turn-status")).toContainText("Marcel");
  const badge = page.locator(".pt-badge-text");
  await expect(badge).toContainText("Marcel 1/3", { timeout: 12_000 });
  await expect(badge).toContainText("Marcel 0/3", { timeout: 12_000 });
  await expect(page.getByTestId("turn-status")).toContainText("À vous de lancer", { timeout: 12_000 });
});

test("bilan par niveau de Marcel : une defaite en Tranquille s inscrit au menu", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("petanque-du-dimanche-v1", JSON.stringify({
      version: 2,
      soundEnabled: false,
      skill: "easy",
      stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
      match: {
        mode: "solo",
        round: 1,
        scores: { blue: 0, red: 12 },
        turn: "blue",
        boulesLeft: { blue: 1, red: 0 },
        seed: 20261215,
        boules: [
          { id: "cochonnet", kind: "cochonnet", x: 500, y: 300, vx: 0, vy: 0, moving: false },
          { id: "blue-1-1", kind: "blue", x: 560, y: 300, vx: 0, vy: 0, moving: false },
          { id: "red-1-1", kind: "red", x: 480, y: 300, vx: 0, vy: 0, moving: false },
        ],
      },
    }));
  });
  await page.reload();
  await expect(page.getByTestId("skill-records")).toContainText("Tranquille : 0 victoire, 0 défaite");
  await page.getByRole("button", { name: /Reprendre la partie/ }).click();
  await dragThrow(page, 150, -20);
  const dialog = page.getByRole("dialog", { name: "Fin de partie" });
  await expect(dialog).toContainText("Marcel gagne !", { timeout: 20_000 });
  await dialog.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByTestId("skill-records")).toContainText("Tranquille : 0 victoire, 1 défaite");
  await expect(page.getByTestId("skill-records").locator('[data-skill="normal"]')).toHaveText("Habituel : 0 victoire, 0 défaite");
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("meteo : mistral sur la manche 2, soleil sur la manche 1", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./");
  await page.evaluate(() => {
    localStorage.setItem("petanque-du-dimanche-v1", JSON.stringify({
      version: 2,
      soundEnabled: false,
      skill: "normal",
      stats: { wins: 0, losses: 0, rounds: 0, bestRound: 0 },
      match: {
        mode: "solo",
        round: 2,
        scores: { blue: 0, red: 0 },
        turn: "blue",
        boulesLeft: { blue: 3, red: 3 },
        seed: 20261215,
        boules: [{ id: "cochonnet", kind: "cochonnet", x: 500, y: 300, vx: 0, vy: 0, moving: false }],
      },
    }));
  });
  await page.reload();
  await page.getByRole("button", { name: /Reprendre la partie/ }).click();
  await expect(page.getByTestId("weather")).toHaveText("Mistral");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Partie solo" }).click();
  await expect(page.getByTestId("weather")).toHaveText("Soleil");
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("techniques de lancer : selecteur, clic, clavier et portee", async ({ page }) => {
  const tracker = await trackErrors(page);
  await page.goto("./");
  await page.getByRole("button", { name: "Partie solo" }).click();
  const group = page.getByRole("group", { name: "Technique de lancer" });
  await expect(group).toBeVisible();
  const roule = group.locator('[data-style="roule"]');
  const portee = group.locator('[data-style="portee"]');
  await expect(roule).toHaveAttribute("aria-pressed", "true");
  await portee.click();
  await expect(portee).toHaveAttribute("aria-pressed", "true");
  await expect(roule).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByTestId("style-note")).toContainText("Grand lob");
  await page.keyboard.press("2");
  await expect(group.locator('[data-style="demi"]')).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("3");
  await expect(portee).toHaveAttribute("aria-pressed", "true");
  await dragThrow(page, 10, -140);
  await expect(page.getByTestId("turn-status")).toContainText("Marcel", { timeout: 10_000 });
  await expect(page.getByTestId("turn-status")).toContainText("À vous de lancer", { timeout: 30_000 });
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
});

test("mobile 320 x 568 : pas de debordement horizontal", async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracker = await trackErrors(page);
  await page.goto("./");
  const menu = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(menu.scroll).toBeLessThanOrEqual(menu.inner + 1);
  await page.getByRole("button", { name: "Partie solo" }).tap();
  const game = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, inner: window.innerWidth }));
  expect(game.scroll).toBeLessThanOrEqual(game.inner + 1);
  const box = await page.locator("canvas").boundingBox();
  expect(box).not.toBeNull();
  if (box) {
    const x = box.x + box.width * 0.5;
    const y = box.y + box.height * 0.82;
    const client = await context.newCDPSession(page);
    await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, id: 1, radiusX: 2, radiusY: 2, force: 1 }] });
    for (let i = 1; i <= 6; i += 1) {
      await client.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + 8 * i, y: y - 18 * i, id: 1, radiusX: 2, radiusY: 2, force: 1 }],
      });
    }
    await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.getByTestId("turn-status")).toContainText("Marcel", { timeout: 10_000 });
  }
  expect(tracker.errors).toEqual([]);
  expect(tracker.external).toEqual([]);
  await context.close();
});
