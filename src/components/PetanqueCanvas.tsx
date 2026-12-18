import { useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  COURT,
  SHOT_STYLES,
  bouleHeight,
  leadingBouleId,
  mulberry32,
  predictThrow,
  radiusOf,
  type Boule,
  type ShotStyle,
  type Vec,
  type Weather,
} from "../game/physics";

export interface AimPreview {
  direction: Vec;
  power: number;
}

interface Props {
  boules: Boule[];
  aim: AimPreview | null;
  wind: Vec;
  weather: Weather;
  style: ShotStyle;
  disabled: boolean;
  onAimStart: (point: Vec) => void;
  onAimMove: (point: Vec) => void;
  onAimEnd: (point: Vec) => void;
  onAimCancel: () => void;
  onKeyAim: (command: "left" | "right" | "up" | "down" | "throw" | "cancel") => void;
}

const pebbles = (() => {
  const rng = mulberry32(20261215);
  return Array.from({ length: 170 }, () => {
    const tone = rng();
    return {
      x: 55 + rng() * 890,
      y: 45 + rng() * 530,
      r: 0.7 + rng() * 2.2,
      rot: rng() * Math.PI,
      stretch: 0.7 + rng() * 0.8,
      a: 0.08 + rng() * 0.16,
      light: tone > 0.62,
      dark: tone < 0.22,
    };
  });
})();

const sandSpecks = (() => {
  const rng = mulberry32(5150);
  return Array.from({ length: 230 }, () => ({
    x: 42 + rng() * 916,
    y: 34 + rng() * 552,
    r: 0.4 + rng() * 0.8,
    a: 0.04 + rng() * 0.07,
    light: rng() > 0.45,
  }));
})();

const rakeMarks = (() => {
  const rng = mulberry32(1288);
  return Array.from({ length: 34 }, (_, index) => ({
    x: 60 + rng() * 860,
    y: 50 + rng() * 500,
    len: 44 + rng() * 92,
    slope: -0.18 + rng() * 0.36,
    curve: -6 + rng() * 12,
    a: 0.035 + rng() * 0.045,
    light: index % 2 === 0,
  }));
})();

const earthPatches = (() => {
  const rng = mulberry32(777);
  return Array.from({ length: 24 }, () => ({
    x: 60 + rng() * 880,
    y: 50 + rng() * 510,
    rx: 24 + rng() * 70,
    ry: 10 + rng() * 30,
    rot: rng() * Math.PI,
    light: rng() > 0.5,
    a: 0.025 + rng() * 0.04,
  }));
})();

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  tone: number;
}

function drawGrassTuft(ctx: CanvasRenderingContext2D, x: number, y: number, rng: () => number) {
  ctx.strokeStyle = `rgba(88, 116, 52, ${0.3 + rng() * 0.2})`;
  ctx.lineWidth = 1.2;
  for (let blade = 0; blade < 5; blade += 1) {
    const lean = (rng() - 0.5) * 6;
    const height = 3 + rng() * 5;
    ctx.beginPath();
    ctx.moveTo(x + blade * 1.4, y);
    ctx.quadraticCurveTo(x + blade * 1.4 + lean * 0.4, y - height * 0.6, x + blade * 1.4 + lean, y - height);
    ctx.stroke();
  }
}

function drawLavenderSprig(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  seed: number,
) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  for (const [offset, len, bend] of [
    [0, 42, 5],
    [-3, 34, -4],
    [4, 30, 7],
  ] as const) {
    ctx.strokeStyle = "rgba(84, 108, 52, 0.82)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(offset * 0.4, 0);
    ctx.quadraticCurveTo(offset + bend * 0.5, -len * 0.55, offset + bend, -len);
    ctx.stroke();
    // feuilles fines en bas de la tige
    ctx.strokeStyle = "rgba(104, 128, 66, 0.72)";
    ctx.lineWidth = 1.1;
    for (let leaf = 0; leaf < 3; leaf += 1) {
      const ly = -6 - leaf * 5;
      const side = leaf % 2 === 0 ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(offset + bend * 0.15, ly);
      ctx.quadraticCurveTo(offset + side * 5, ly - 3, offset + side * 8, ly - 8);
      ctx.stroke();
    }
    // epis de lavande
    for (let bud = 0; bud < 7; bud += 1) {
      const t = 0.48 + (bud / 7) * 0.52;
      const bx = offset + bend * t + (rng() - 0.5) * 2.4;
      const by = -len * t;
      ctx.beginPath();
      ctx.ellipse(bx, by, 2.1, 1.25, 0.5 + (rng() - 0.5), 0, Math.PI * 2);
      ctx.fillStyle = bud % 2 === 0 ? "rgba(124, 106, 168, 0.86)" : "rgba(94, 74, 146, 0.8)";
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawOliveBranch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  scale: number,
  seed: number,
) {
  const rng = mulberry32(seed);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.strokeStyle = "rgba(104, 86, 48, 0.85)";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(4, -20, 2, -44);
  ctx.stroke();
  for (let i = 0; i < 6; i += 1) {
    const t = 0.22 + (i / 6) * 0.72;
    const side = i % 2 === 0 ? -1 : 1;
    const lx = 2 + side * (4 + i * 0.5);
    const ly = -44 * t;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(side * (0.65 + rng() * 0.25));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(side * 4, -4, 0, -14);
    ctx.quadraticCurveTo(-side * 3, -6, 0, 0);
    ctx.fillStyle = i % 3 === 0 ? "rgba(96, 118, 72, 0.78)" : "rgba(118, 136, 86, 0.72)";
    ctx.fill();
    ctx.restore();
  }
  // deux olives
  for (const [ox, oy] of [
    [-3, -26],
    [5, -34],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(ox, oy, 2.2, 3.2, 0.4, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(52, 40, 24, 0.82)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ox - 0.7, oy - 1, 0.7, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 244, 208, 0.4)";
    ctx.fill();
  }
  ctx.restore();
}

function drawEdgeStones(ctx: CanvasRenderingContext2D) {
  const rng = mulberry32(31337);
  for (const [cx, cy, count] of [
    [150, 32, 4],
    [872, 30, 3],
    [36, 300, 4],
    [964, 420, 3],
    [268, 583, 4],
    [742, 584, 3],
  ] as const) {
    for (let i = 0; i < count; i += 1) {
      const x = cx + (rng() - 0.5) * 34;
      const y = cy + (rng() - 0.5) * 8;
      const rx = 2.4 + rng() * 3.4;
      const ry = rx * (0.62 + rng() * 0.2);
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, rng() * 0.6, 0, Math.PI * 2);
      ctx.fillStyle = rng() > 0.5 ? "rgba(232, 208, 168, 0.62)" : "rgba(122, 86, 50, 0.5)";
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - rx * 0.25, y - ry * 0.3, rx * 0.45, ry * 0.35, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 246, 224, 0.32)";
      ctx.fill();
    }
  }
}

function drawTreeShadow(ctx: CanvasRenderingContext2D) {
  const blobs = [
    [96, 108, 150, 82, -0.3],
    [42, 24, 132, 66, -0.25],
    [918, 512, 172, 90, -0.28],
    [844, 558, 112, 54, -0.2],
  ] as const;
  for (const [x, y, rx, ry, rot] of blobs) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
    g.addColorStop(0, "rgba(54, 86, 40, 0.13)");
    g.addColorStop(0.6, "rgba(54, 86, 40, 0.07)");
    g.addColorStop(1, "rgba(54, 86, 40, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // taches de lumiere tamisee dans l'ombre du feuillage
  const rng = mulberry32(919);
  for (let i = 0; i < 16; i += 1) {
    const x = 60 + rng() * 300;
    const y = 50 + rng() * 150;
    const r = 5 + rng() * 12;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.6, -0.3, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 232, 178, 0.10)";
    ctx.fill();
  }
}

function drawChalkCircle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.save();
  ctx.lineCap = "round";
  for (const [radius, width, alpha, seed] of [
    [r, 3.2, 0.55, 11],
    [r + 3.6, 1.9, 0.34, 29],
  ] as const) {
    const rng = mulberry32(seed);
    ctx.strokeStyle = `rgba(255, 248, 228, ${alpha})`;
    ctx.lineWidth = width;
    const segments = 10;
    for (let i = 0; i < segments; i += 1) {
      if (rng() < 0.18) continue;
      const a0 = (i / segments) * Math.PI * 2 + rng() * 0.08;
      const a1 = a0 + ((Math.PI * 2) / segments) * (0.72 + rng() * 0.22);
      ctx.beginPath();
      ctx.arc(cx, cy, radius + (rng() - 0.5) * 1.2, a0, a1);
      ctx.stroke();
    }
  }
  // eclats de craie autour du cercle
  const dust = mulberry32(57);
  ctx.fillStyle = "rgba(255, 248, 228, 0.3)";
  for (let i = 0; i < 16; i += 1) {
    const ang = dust() * Math.PI * 2;
    const rad = r + 5 + dust() * 9;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad, 0.6 + dust() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: DustParticle[]) {
  for (const p of particles) {
    const t = p.life / p.maxLife;
    const radius = p.r * (1.3 - t * 0.5);
    const alpha = Math.max(0, t) * 0.34;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fillStyle =
      p.tone > 0.5 ? `rgba(255, 236, 196, ${alpha})` : `rgba(196, 144, 86, ${alpha * 0.9})`;
    ctx.fill();
  }
}

function spawnDust(target: DustParticle[], x: number, y: number, count: number, scale: number) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = (8 + Math.random() * 26) * scale;
    const maxLife = 0.34 + Math.random() * 0.26;
    target.push({
      x: x + Math.cos(angle) * 4,
      y: y + Math.sin(angle) * 2,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.55 - (8 + Math.random() * 12) * scale,
      life: maxLife,
      maxLife,
      r: (2.2 + Math.random() * 3.2) * scale,
      tone: Math.random(),
    });
  }
}

function drawBoule(ctx: CanvasRenderingContext2D, boule: Boule) {
  const r = radiusOf(boule.kind);
  const h = bouleHeight(boule);
  if (h > 0) {
    // ombre au sol, decalee et adoucie par la hauteur
    ctx.save();
    ctx.translate(boule.x + 2 + h * 0.34, boule.y + 4 + h * 0.46);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * (1.02 - h * 0.004), r * (0.92 - h * 0.003), 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(40, 22, 8, ${Math.max(0.12, 0.34 - h * 0.0042)})`;
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(boule.x - h * 0.08, boule.y - h * 0.22);
  if (h > 0) ctx.scale(1 + h * 0.004, 1 + h * 0.004);
  // trainee de mouvement
  if (boule.moving) {
    const speed = Math.hypot(boule.vx, boule.vy);
    if (speed > 20) {
      const nx = boule.vx / speed;
      const ny = boule.vy / speed;
      const trail = ctx.createLinearGradient(0, 0, -nx * r * 3.4, -ny * r * 3.4);
      trail.addColorStop(0, h > 0 ? "rgba(255, 246, 220, 0.22)" : "rgba(255, 246, 220, 0.38)");
      trail.addColorStop(1, "rgba(255, 246, 220, 0)");
      ctx.strokeStyle = trail;
      ctx.lineWidth = r * 0.9;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-nx * r * 3.4, -ny * r * 3.4);
      ctx.stroke();
    }
  }
  // ombre portee au sol
  if (h <= 0) {
    ctx.beginPath();
    ctx.ellipse(2, 4, r * 1.02, r * 0.92, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(40, 22, 8, 0.34)";
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  if (boule.kind === "cochonnet") {
    const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    grad.addColorStop(0, "#fff4cf");
    grad.addColorStop(0.42, "#e3b56a");
    grad.addColorStop(1, "#86541f");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.7;
    ctx.strokeStyle = "#5e3914";
    ctx.stroke();
    // veines du bois
    ctx.strokeStyle = "rgba(94, 57, 20, 0.35)";
    ctx.lineWidth = 0.9;
    for (const offset of [-0.34, -0.04, 0.28]) {
      ctx.beginPath();
      ctx.arc(0, offset * r, r * 0.82, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    // noeud du bois
    ctx.strokeStyle = "rgba(86, 48, 16, 0.42)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(r * 0.2, r * 0.08, r * 0.16, r * 0.22, 0.4, 0, Math.PI * 2);
    ctx.stroke();
    // lumiere refletee par la terre en bas
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, Math.PI * 0.2, Math.PI * 0.8);
    ctx.strokeStyle = "rgba(255, 226, 172, 0.32)";
    ctx.lineWidth = r * 0.14;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.32, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.58)";
    ctx.fill();
  } else {
    const hi = boule.kind === "blue" ? "#b9e2ff" : "#ffd0bd";
    const mid = boule.kind === "blue" ? "#2f80c9" : "#c94b3c";
    const low = boule.kind === "blue" ? "#103d70" : "#6d1d19";
    const grad = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.08, 0, 0, r * 1.08);
    grad.addColorStop(0, hi);
    grad.addColorStop(0.36, mid);
    grad.addColorStop(1, low);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = boule.kind === "blue" ? "#0b2a4f" : "#4a100d";
    ctx.stroke();
    // lumiere chaude de la terre renvoyee sur le bas de la boule
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, Math.PI * 0.18, Math.PI * 0.82);
    ctx.strokeStyle = "rgba(255, 219, 164, 0.3)";
    ctx.lineWidth = r * 0.15;
    ctx.stroke();
    // gravures concentriques
    ctx.strokeStyle = "rgba(0, 0, 0, 0.17)";
    ctx.lineWidth = 1;
    for (const ring of [0.42, 0.66]) {
      ctx.beginPath();
      ctx.arc(0, 0, r * ring, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0.3, Math.PI * 1.25);
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // marque du fabriquant
    ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
    ctx.font = `${Math.round(r * 0.5)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("H", r * 0.18, r * 0.22);
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.36, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.52)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-r * 0.08, -r * 0.52, r * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.62)";
    ctx.fill();
  }
  ctx.restore();
}

function drawAim(ctx: CanvasRenderingContext2D, aim: AimPreview, style: ShotStyle, wind: Vec) {
  const def = SHOT_STYLES[style] ?? SHOT_STYLES.roule;
  const pred = predictThrow(COURT.launch, aim.direction, aim.power, def.id, wind);
  const start = COURT.launch;
  const stop = pred.stop;
  const landing = def.airRatio > 0 ? (pred.landing ?? stop) : null;
  ctx.save();
  // ligne de visee en pointilles jusqu au point d arret prevu
  const steps = 18;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    ctx.beginPath();
    ctx.arc(start.x + (stop.x - start.x) * t, start.y + (stop.y - start.y) * t, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 250, 232, ${0.18 + 0.5 * t})`;
    ctx.fill();
  }
  if (landing) {
    // arc de lob et reticule d atterrissage
    const dx = landing.x - start.x;
    const dy = landing.y - start.y;
    const len = Math.hypot(dx, dy) || 1;
    // perpendiculaire orientee vers le haut de l ecran pour garder l arc lisible
    let nx = -dy / len;
    let ny = dx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const bow = def.arcHeight * 0.7;
    const ctrlX = start.x + dx * 0.5 + nx * bow;
    const ctrlY = start.y + dy * 0.5 + ny * bow;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.quadraticCurveTo(ctrlX, ctrlY, landing.x, landing.y);
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = "rgba(48, 27, 10, 0.45)";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 250, 232, 0.82)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    // reticule d atterrissage (double anneau + reperes)
    ctx.strokeStyle = "rgba(48, 27, 10, 0.5)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(landing.x, landing.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(landing.x, landing.y, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 250, 232, 0.94)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(landing.x, landing.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(landing.x, landing.y, 6, 0, Math.PI * 2);
    ctx.stroke();
    for (const angle of [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2]) {
      ctx.beginPath();
      ctx.moveTo(landing.x + Math.cos(angle) * 21, landing.y + Math.sin(angle) * 21);
      ctx.lineTo(landing.x + Math.cos(angle) * 28, landing.y + Math.sin(angle) * 28);
      ctx.stroke();
    }
    // roulage restant apres l atterrissage
    if (Math.hypot(stop.x - landing.x, stop.y - landing.y) > 10) {
      ctx.setLineDash([2, 5]);
      ctx.strokeStyle = "rgba(255, 250, 232, 0.6)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(landing.x, landing.y);
      ctx.lineTo(stop.x, stop.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(stop.x, stop.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 250, 232, 0.85)";
      ctx.fill();
    }
  } else {
    // cible fantome pour le roule
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(stop.x, stop.y, COURT.bouleRadius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 244, 214, ${0.5 + aim.power * 0.45})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // jauge autour du cercle de lancer
  const hue = 120 - aim.power * 100;
  ctx.beginPath();
  ctx.arc(COURT.launch.x, COURT.launch.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * aim.power);
  ctx.strokeStyle = `hsla(${hue}, 78%, 52%, 0.92)`;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

function drawWind(ctx: CanvasRenderingContext2D, wind: Vec) {
  const strength = Math.hypot(wind.x, wind.y);
  if (strength < 0.5) return;
  const angle = Math.atan2(wind.y, wind.x);
  const power = Math.min(1, strength / 30);
  ctx.save();
  ctx.translate(COURT.width / 2, COURT.height / 2);
  ctx.rotate(angle);
  ctx.strokeStyle = `rgba(255, 250, 232, ${0.16 + power * 0.2})`;
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  const len = 34 + power * 44;
  for (const [offsetY, offsetX, curve] of [
    [-26, -30, 5],
    [4, -8, -6],
    [28, 22, 4],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(offsetX, offsetY);
    ctx.quadraticCurveTo(offsetX + len * 0.5, offsetY + curve, offsetX + len, offsetY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(offsetX + len - 7, offsetY - 4);
    ctx.lineTo(offsetX + len, offsetY);
    ctx.lineTo(offsetX + len - 7, offsetY + 4);
    ctx.stroke();
  }
  ctx.restore();
  // quelques feuilles poussees par le vent
  const leafCount = 3 + Math.round(power * 3);
  ctx.fillStyle = `rgba(196, 148, 66, ${0.28 + power * 0.22})`;
  for (let i = 0; i < leafCount; i += 1) {
    const t = (i + 0.5) / leafCount;
    const x = ((t * 860 + 70 + Math.cos(angle) * 90) % 880) + 60;
    const y = ((t * 430 + 90 - Math.sin(angle) * 90) % 440) + 70;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + (i % 2 === 0 ? 0.5 : -0.4));
    ctx.beginPath();
    ctx.ellipse(0, 0, 5, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawWeather(ctx: CanvasRenderingContext2D, weather: Weather) {
  const W = COURT.width;
  const H = COURT.height;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(24, 20, W - 48, H - 40, 14);
  ctx.clip();
  if (weather === "soleil") {
    // lumiere chaude, reflets dores et rayonnement plus marque
    const glow = ctx.createRadialGradient(W * 0.22, H * 0.14, 30, W * 0.22, H * 0.14, W * 0.74);
    glow.addColorStop(0, "rgba(255, 230, 152, 0.26)");
    glow.addColorStop(0.5, "rgba(255, 212, 122, 0.08)");
    glow.addColorStop(1, "rgba(255, 210, 120, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    const corner = ctx.createRadialGradient(W * 0.86, H * 0.82, 20, W * 0.86, H * 0.82, W * 0.46);
    corner.addColorStop(0, "rgba(255, 196, 110, 0.14)");
    corner.addColorStop(1, "rgba(255, 196, 110, 0)");
    ctx.fillStyle = corner;
    ctx.fillRect(0, 0, W, H);
    for (const [x, tilt, width, alpha] of [
      [150, -84, 18, 0.10],
      [330, -84, 12, 0.12],
      [520, -84, 20, 0.09],
      [700, -84, 11, 0.12],
      [850, -84, 16, 0.10],
    ] as const) {
      ctx.strokeStyle = `rgba(255, 240, 190, ${alpha})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(x, -20);
      ctx.lineTo(x + tilt, H * 0.58);
      ctx.stroke();
    }
  } else if (weather === "voile") {
    // passages nuageux : grandes ombres douces, voile gris-bleu et reflets froids
    ctx.fillStyle = "rgba(120, 142, 168, 0.11)";
    ctx.fillRect(0, 0, W, H);
    for (const [x, y, rx, ry] of [
      [230, 170, 220, 94],
      [650, 400, 270, 114],
      [780, 140, 170, 72],
      [80, 470, 180, 76],
      [420, 80, 200, 60],
    ] as const) {
      const cloud = ctx.createRadialGradient(x, y, 10, x, y, rx);
      cloud.addColorStop(0, "rgba(62, 82, 110, 0.19)");
      cloud.addColorStop(0.65, "rgba(62, 82, 110, 0.09)");
      cloud.addColorStop(1, "rgba(62, 82, 110, 0)");
      ctx.fillStyle = cloud;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    const cool = ctx.createLinearGradient(0, 0, W, H);
    cool.addColorStop(0, "rgba(198, 216, 236, 0.07)");
    cool.addColorStop(1, "rgba(58, 76, 102, 0.05)");
    ctx.fillStyle = cool;
    ctx.fillRect(0, 0, W, H);
  } else {
    // mistral : rafales plus marquees, poussiere soulevee et feuilles
    const haze = ctx.createLinearGradient(0, 0, W, H);
    haze.addColorStop(0, "rgba(214, 176, 115, 0.12)");
    haze.addColorStop(0.5, "rgba(214, 176, 115, 0.04)");
    haze.addColorStop(1, "rgba(120, 82, 42, 0.11)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, W, H);
    const rng = mulberry32(991);
    for (let i = 0; i < 34; i += 1) {
      const x = 50 + rng() * 900;
      const y = 55 + rng() * 510;
      const len = 24 + rng() * 62;
      ctx.fillStyle = `rgba(255, 236, 198, ${0.10 + rng() * 0.12})`;
      ctx.beginPath();
      ctx.ellipse(x, y, len, 1.4 + rng() * 0.9, -0.18 + rng() * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    const leaves = mulberry32(2024);
    for (let i = 0; i < 9; i += 1) {
      ctx.save();
      ctx.translate(80 + leaves() * 840, 70 + leaves() * 480);
      ctx.rotate(-0.3 + leaves() * 0.6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 4 + leaves() * 2, 1.8, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(150, 110, 56, 0.5)";
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawCourt(
  ctx: CanvasRenderingContext2D,
  boules: Boule[],
  aim: AimPreview | null,
  wind: Vec,
  weather: Weather,
  style: ShotStyle,
  particles: DustParticle[] = [],
) {
  const W = COURT.width;
  const H = COURT.height;
  ctx.clearRect(0, 0, W, H);

  // cadre boise et terre battue
  const wood = ctx.createLinearGradient(0, 0, 0, H);
  wood.addColorStop(0, "#96623a");
  wood.addColorStop(0.5, "#7d4e2a");
  wood.addColorStop(1, "#593318");
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, W, H);
  // veines du cadre et chanfrein
  const frameRng = mulberry32(606);
  ctx.save();
  ctx.lineWidth = 1;
  for (let i = 0; i < 22; i += 1) {
    ctx.strokeStyle = `rgba(48, 26, 10, ${0.08 + frameRng() * 0.09})`;
    if (i % 2 === 0) {
      const y = 3 + frameRng() * 12;
      ctx.beginPath();
      ctx.moveTo(30 + frameRng() * 120, y);
      ctx.lineTo(220 + frameRng() * 700, y + (frameRng() - 0.5) * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(30 + frameRng() * 120, H - y);
      ctx.lineTo(220 + frameRng() * 700, H - y + (frameRng() - 0.5) * 2);
      ctx.stroke();
    } else {
      const x = 3 + frameRng() * 12;
      ctx.beginPath();
      ctx.moveTo(x, 26 + frameRng() * 110);
      ctx.lineTo(x + (frameRng() - 0.5) * 2, 220 + frameRng() * 340);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(W - x, 26 + frameRng() * 110);
      ctx.lineTo(W - x + (frameRng() - 0.5) * 2, 220 + frameRng() * 340);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = "rgba(38, 20, 8, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
  ctx.restore();

  const courtGrad = ctx.createRadialGradient(500, 320, 70, 500, 330, 620);
  courtGrad.addColorStop(0, "#edca94");
  courtGrad.addColorStop(0.52, "#dba96a");
  courtGrad.addColorStop(1, "#b3773f");
  ctx.fillStyle = courtGrad;
  ctx.beginPath();
  ctx.roundRect(22, 18, W - 44, H - 36, 16);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(85, 47, 18, 0.55)";
  ctx.stroke();

  // marbrures de la terre battue
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(24, 20, W - 48, H - 40, 14);
  ctx.clip();
  for (const patch of earthPatches) {
    ctx.beginPath();
    ctx.ellipse(patch.x, patch.y, patch.rx, patch.ry, patch.rot, 0, Math.PI * 2);
    ctx.fillStyle = patch.light ? `rgba(255, 238, 196, ${patch.a})` : `rgba(120, 74, 32, ${patch.a})`;
    ctx.fill();
  }

  // traces de ratissage dans la terre
  ctx.lineCap = "round";
  for (const mark of rakeMarks) {
    const x2 = mark.x + mark.len;
    const y2 = mark.y + mark.len * mark.slope;
    ctx.beginPath();
    ctx.moveTo(mark.x, mark.y);
    ctx.quadraticCurveTo((mark.x + x2) / 2, (mark.y + y2) / 2 + mark.curve, x2, y2);
    ctx.strokeStyle = mark.light ? `rgba(255, 240, 202, ${mark.a})` : `rgba(106, 66, 30, ${mark.a})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // ombre d'un platane, adoucie et mouchetee de lumiere
  drawTreeShadow(ctx);

  // poussiere fine et graviers deterministes
  for (const s of sandSpecks) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fillStyle = s.light ? `rgba(255, 240, 204, ${s.a})` : `rgba(96, 60, 28, ${s.a})`;
    ctx.fill();
  }
  for (const p of pebbles) {
    const tone = p.light ? 255 : p.dark ? 84 : 138;
    const base = p.light ? "232, 206, 164" : p.dark ? "84, 50, 22" : "138, 92, 48";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.r * p.stretch, p.r * (1.1 - p.stretch * 0.4), p.rot, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${base}, ${p.a})`;
    ctx.fill();
    if (p.r > 2.1) {
      ctx.beginPath();
      ctx.arc(p.x - p.r * 0.25, p.y - p.r * 0.25, p.r * 0.34, 0, Math.PI * 2);
      ctx.fillStyle = tone === 255 ? "rgba(255,255,255,0.22)" : "rgba(255, 240, 204, 0.2)";
      ctx.fill();
    }
  }

  // touffes d'herbe sechee aux coins
  const tuftRng = mulberry32(4242);
  for (const [x, y] of [
    [48, 52],
    [930, 56],
    [60, 548],
    [918, 540],
    [488, 34],
    [500, 570],
  ] as const) {
    drawGrassTuft(ctx, x, y, tuftRng);
  }

  // decor provencal dans les coins (lavande, olivier, galets)
  drawLavenderSprig(ctx, 46, 112, 0.26, 0.9, 71);
  drawOliveBranch(ctx, 954, 106, -0.3, 0.95, 93);
  drawOliveBranch(ctx, 58, 534, 0.42, 0.9, 121);
  drawLavenderSprig(ctx, 950, 528, Math.PI - 0.36, 0.86, 149);
  drawEdgeStones(ctx);

  // ligne de lancer usee et cercle de lancer a la craie
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = "rgba(255, 246, 224, 0.32)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(90, 575);
  ctx.lineTo(910, 575);
  ctx.stroke();
  ctx.setLineDash([]);
  drawChalkCircle(ctx, COURT.launch.x, COURT.launch.y, 24);
  ctx.beginPath();
  ctx.arc(COURT.launch.x, COURT.launch.y, 24, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 246, 220, 0.16)";
  ctx.fill();

  // vignettage doux sur les bords de la terre
  const vignette = ctx.createRadialGradient(W / 2, H / 2, 140, W / 2, H / 2, 620);
  vignette.addColorStop(0, "rgba(60, 32, 10, 0)");
  vignette.addColorStop(1, "rgba(60, 32, 10, 0.18)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  // la meteo et le vent sont bornes a la terre
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(24, 20, W - 48, H - 40, 14);
  ctx.clip();
  drawWeather(ctx, weather);
  drawWind(ctx, wind);
  ctx.restore();

  // visee en cours
  if (aim) drawAim(ctx, aim, style, wind);

  for (const b of boules) drawBoule(ctx, b);

  // poussiere soulevee a l'atterrissage et a l'arret
  if (particles.length > 0) drawParticles(ctx, particles);

  // anneau discrete autour de la boule en tete quand tout est immobile
  if (!boules.some((b) => b.moving)) {
    const leaderId = leadingBouleId(boules);
    const leader = leaderId ? boules.find((b) => b.id === leaderId) : null;
    if (leader) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(leader.x, leader.y, radiusOf(leader.kind) + 4.5, 0, Math.PI * 2);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = "rgba(255, 250, 232, 0.9)";
      ctx.shadowColor = "rgba(255, 236, 176, 0.75)";
      ctx.shadowBlur = 7;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function PetanqueCanvas({
  boules,
  aim,
  wind,
  weather,
  style,
  disabled,
  onAimStart,
  onAimMove,
  onAimEnd,
  onAimCancel,
  onKeyAim,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<number | null>(null);
  const particlesRef = useRef<DustParticle[]>([]);
  const prevBoulesRef = useRef<Boule[]>([]);
  const latestRef = useRef({ boules, aim, wind, weather, style });
  const particleRafRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (particleRafRef.current !== null) {
        cancelAnimationFrame(particleRafRef.current);
        particleRafRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    latestRef.current = { boules, aim, wind, weather, style };
    const prev = prevBoulesRef.current;
    let spawned = false;
    const reduced =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reduced && prev.length > 0) {
      for (const cur of boules) {
        const before = prev.find((b) => b.id === cur.id);
        if (!before) continue;
        const wasAir = (before.airLeft ?? 0) > 0;
        const isAir = (cur.airLeft ?? 0) > 0;
        if (wasAir && !isAir) {
          // atterrissage d'un lob : belle bouffee de poussiere
          spawnDust(
            particlesRef.current,
            cur.x,
            cur.y,
            cur.kind === "cochonnet" ? 5 : 11,
            cur.kind === "cochonnet" ? 0.65 : 1,
          );
          spawned = true;
        } else if (!wasAir && before.moving && !cur.moving) {
          // arret au sol : petite bouffee discrete
          spawnDust(
            particlesRef.current,
            cur.x,
            cur.y,
            cur.kind === "cochonnet" ? 3 : 5,
            cur.kind === "cochonnet" ? 0.55 : 0.7,
          );
          spawned = true;
        }
      }
    }
    prevBoulesRef.current = boules;
    drawCourt(ctx, boules, aim, wind, weather, style, particlesRef.current);
    if (spawned && particleRafRef.current === null) {
      let last = performance.now();
      const step = (now: number) => {
        const c = canvasRef.current;
        const c2d = c?.getContext("2d");
        if (!c || !c2d) {
          particleRafRef.current = null;
          return;
        }
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
        last = now;
        const updated: DustParticle[] = [];
        for (const p of particlesRef.current) {
          const life = p.life - dt;
          if (life <= 0) continue;
          updated.push({
            ...p,
            x: p.x + p.vx * dt,
            y: p.y + p.vy * dt,
            vx: p.vx * 0.94,
            vy: p.vy * 0.94 - 5 * dt,
            life,
          });
        }
        particlesRef.current = updated;
        const lp = latestRef.current;
        drawCourt(c2d, lp.boules, lp.aim, lp.wind, lp.weather, lp.style, updated);
        if (updated.length > 0) {
          particleRafRef.current = requestAnimationFrame(step);
        } else {
          particleRafRef.current = null;
          drawCourt(c2d, lp.boules, lp.aim, lp.wind, lp.weather, lp.style, []);
        }
      };
      particleRafRef.current = requestAnimationFrame(step);
    }
  }, [boules, aim, wind, weather, style]);

  const toWorld = (event: ReactPointerEvent<HTMLCanvasElement>): Vec => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * COURT.width,
      y: ((event.clientY - rect.top) / rect.height) * COURT.height,
    };
  };

  const handleDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (disabled || pointerRef.current !== null) return;
    event.preventDefault();
    pointerRef.current = event.pointerId;
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      /* pointeur sans capture */
    }
    onAimStart(toWorld(event));
  };

  const handleMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointerRef.current !== event.pointerId) return;
    event.preventDefault();
    onAimMove(toWorld(event));
  };

  const handleUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointerRef.current !== event.pointerId) return;
    event.preventDefault();
    pointerRef.current = null;
    onAimEnd(toWorld(event));
  };

  const handleCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (pointerRef.current !== event.pointerId) return;
    pointerRef.current = null;
    onAimCancel();
  };

  const handleKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      onKeyAim(event.key === "ArrowLeft" ? "left" : event.key === "ArrowRight" ? "right" : event.key === "ArrowUp" ? "up" : "down");
      return;
    }
    if (event.key === " " || event.key === "Enter" || event.code === "Space") {
      event.preventDefault();
      onKeyAim("throw");
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onKeyAim("cancel");
    }
  };

  return (
    <div
      className={`petanque-canvas-wrap ${disabled ? "is-disabled" : ""}`}
      tabIndex={0}
      onKeyDown={handleKey}
      role="application"
      aria-label="Terrain de petanque. Glissez vers le haut pour viser et lancer. Au clavier, fleches pour viser, Espace pour lancer."
    >
      <canvas
        ref={canvasRef}
        width={COURT.width}
        height={COURT.height}
        className="petanque-canvas"
        onPointerDown={handleDown}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleCancel}
        onContextMenu={(event) => event.preventDefault()}
      />
    </div>
  );
}
