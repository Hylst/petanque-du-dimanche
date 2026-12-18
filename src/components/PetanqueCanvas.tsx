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
  return Array.from({ length: 140 }, () => ({
    x: 55 + rng() * 890,
    y: 45 + rng() * 530,
    r: 0.8 + rng() * 1.8,
    a: 0.08 + rng() * 0.13,
  }));
})();

const earthPatches = (() => {
  const rng = mulberry32(777);
  return Array.from({ length: 20 }, () => ({
    x: 60 + rng() * 880,
    y: 50 + rng() * 510,
    rx: 24 + rng() * 70,
    ry: 10 + rng() * 30,
    rot: rng() * Math.PI,
    light: rng() > 0.5,
    a: 0.02 + rng() * 0.035,
  }));
})();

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
    grad.addColorStop(0.45, "#e3b56a");
    grad.addColorStop(1, "#8b5a22");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#5e3914";
    ctx.stroke();
    // veines du bois
    ctx.strokeStyle = "rgba(94, 57, 20, 0.35)";
    ctx.lineWidth = 0.9;
    for (const offset of [-0.28, 0.02, 0.3]) {
      ctx.beginPath();
      ctx.arc(0, offset * r, r * 0.82, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(-r * 0.3, -r * 0.32, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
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
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = boule.kind === "blue" ? "#0b2a4f" : "#4a100d";
    ctx.stroke();
    // gravures concentriques
    ctx.strokeStyle = "rgba(0, 0, 0, 0.16)";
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
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    ctx.font = `${Math.round(r * 0.5)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("H", r * 0.18, r * 0.22);
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.36, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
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
    // lumiere chaude et reflets dorees
    const glow = ctx.createRadialGradient(W * 0.24, H * 0.16, 40, W * 0.24, H * 0.16, W * 0.7);
    glow.addColorStop(0, "rgba(255, 228, 150, 0.20)");
    glow.addColorStop(0.55, "rgba(255, 210, 120, 0.06)");
    glow.addColorStop(1, "rgba(255, 210, 120, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(255, 240, 190, 0.12)";
    ctx.lineWidth = 14;
    for (const [x, tilt] of [
      [180, -80],
      [360, -80],
      [560, -80],
      [740, -80],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x, -20);
      ctx.lineTo(x + tilt, H * 0.55);
      ctx.stroke();
    }
  } else if (weather === "voile") {
    // passages nuageux : grandes ombres douces et voile gris-bleu
    ctx.fillStyle = "rgba(120, 142, 168, 0.10)";
    ctx.fillRect(0, 0, W, H);
    for (const [x, y, rx, ry] of [
      [230, 170, 210, 90],
      [650, 400, 260, 110],
      [780, 140, 170, 70],
    ] as const) {
      const cloud = ctx.createRadialGradient(x, y, 10, x, y, rx);
      cloud.addColorStop(0, "rgba(66, 86, 112, 0.18)");
      cloud.addColorStop(0.65, "rgba(66, 86, 112, 0.09)");
      cloud.addColorStop(1, "rgba(66, 86, 112, 0)");
      ctx.fillStyle = cloud;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // mistral : rafales plus marquees et poussiere soulevee
    const haze = ctx.createLinearGradient(0, 0, W, H);
    haze.addColorStop(0, "rgba(214, 176, 115, 0.10)");
    haze.addColorStop(0.5, "rgba(214, 176, 115, 0.03)");
    haze.addColorStop(1, "rgba(120, 82, 42, 0.09)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, W, H);
    const rng = mulberry32(991);
    ctx.fillStyle = "rgba(255, 236, 198, 0.16)";
    for (let i = 0; i < 26; i += 1) {
      const x = 60 + rng() * 880;
      const y = 60 + rng() * 500;
      const len = 26 + rng() * 54;
      ctx.beginPath();
      ctx.ellipse(x, y, len, 1.6, -0.18, 0, Math.PI * 2);
      ctx.fill();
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
) {
  const W = COURT.width;
  const H = COURT.height;
  ctx.clearRect(0, 0, W, H);

  // cadre boise et terre battue
  const wood = ctx.createLinearGradient(0, 0, 0, H);
  wood.addColorStop(0, "#8f5c33");
  wood.addColorStop(1, "#5e371b");
  ctx.fillStyle = wood;
  ctx.fillRect(0, 0, W, H);

  const courtGrad = ctx.createRadialGradient(500, 330, 80, 500, 330, 610);
  courtGrad.addColorStop(0, "#e9c58e");
  courtGrad.addColorStop(0.55, "#d8a869");
  courtGrad.addColorStop(1, "#b77f45");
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
  ctx.restore();

  // ombre d'un platane sur le cote
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = "#3c5a2c";
  for (const [x, y, rx, ry] of [
    [90, 100, 130, 70],
    [40, 20, 120, 60],
    [930, 520, 150, 80],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, -0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // petits graviers deterministes
  for (const p of pebbles) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(92, 58, 28, ${p.a})`;
    ctx.fill();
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

  // ligne de lancer et cercle de depart
  ctx.setLineDash([10, 10]);
  ctx.strokeStyle = "rgba(92, 58, 28, 0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(90, 575);
  ctx.lineTo(910, 575);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(COURT.launch.x, COURT.launch.y, 24, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 246, 220, 0.22)";
  ctx.fill();
  ctx.strokeStyle = "rgba(90, 52, 22, 0.55)";
  ctx.lineWidth = 3;
  ctx.stroke();

  drawWeather(ctx, weather);
  drawWind(ctx, wind);

  // visee en cours
  if (aim) drawAim(ctx, aim, style, wind);

  for (const b of boules) drawBoule(ctx, b);

  // anneau discrete autour de la boule en tete quand tout est immobile
  if (!boules.some((b) => b.moving)) {
    const leaderId = leadingBouleId(boules);
    const leader = leaderId ? boules.find((b) => b.id === leaderId) : null;
    if (leader) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(leader.x, leader.y, radiusOf(leader.kind) + 4.5, 0, Math.PI * 2);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = "rgba(255, 250, 232, 0.85)";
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawCourt(ctx, boules, aim, wind, weather, style);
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
