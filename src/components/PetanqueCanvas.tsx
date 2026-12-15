import { useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { COURT, mulberry32, radiusOf, type Boule, type Vec } from "../game/physics";

export interface AimPreview {
  direction: Vec;
  power: number;
}

interface Props {
  boules: Boule[];
  aim: AimPreview | null;
  disabled: boolean;
  onAimStart: (point: Vec) => void;
  onAimMove: (point: Vec) => void;
  onAimEnd: (point: Vec) => void;
  onAimCancel: () => void;
  onQuickThrow: () => void;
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

function drawBoule(ctx: CanvasRenderingContext2D, boule: Boule) {
  const r = radiusOf(boule.kind);
  ctx.save();
  ctx.translate(boule.x, boule.y);
  // ombre portee
  ctx.beginPath();
  ctx.ellipse(2, 4, r * 1.02, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(40, 22, 8, 0.34)";
  ctx.fill();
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
    ctx.beginPath();
    ctx.arc(-r * 0.34, -r * 0.36, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fill();
    // gravure discrete
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0.3, Math.PI * 1.25);
    ctx.strokeStyle = "rgba(0,0,0,0.28)";
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCourt(ctx: CanvasRenderingContext2D, boules: Boule[], aim: AimPreview | null) {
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

  // visee en cours
  if (aim) {
    const len = 70 + aim.power * 250;
    const endX = COURT.launch.x + aim.direction.x * len;
    const endY = COURT.launch.y + aim.direction.y * len;
    ctx.save();
    ctx.strokeStyle = "rgba(255, 250, 232, 0.85)";
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 9]);
    ctx.beginPath();
    ctx.moveTo(COURT.launch.x, COURT.launch.y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(endX, endY, 16 + aim.power * 8, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(255, 244, 214, ${0.55 + aim.power * 0.4})`;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  for (const b of boules) drawBoule(ctx, b);
}

export function PetanqueCanvas({ boules, aim, disabled, onAimStart, onAimMove, onAimEnd, onAimCancel, onQuickThrow }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pointerRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawCourt(ctx, boules, aim);
  }, [boules, aim]);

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
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      onQuickThrow();
    }
  };

  return (
    <div
      className={`petanque-canvas-wrap ${disabled ? "is-disabled" : ""}`}
      tabIndex={0}
      onKeyDown={handleKey}
      role="application"
      aria-label="Terrain de petanque. Glissez vers le haut pour viser et lancer, ou appuyez sur Espace pour un tir assiste."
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
