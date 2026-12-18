import { useCallback, useEffect, useRef, useState } from "react";
import { PetanqueCanvas, type AimPreview } from "./components/PetanqueCanvas";
import { PetanqueAudio } from "./game/audio";
import {
  AI_SKILLS,
  BOULES_PER_TEAM,
  COURT,
  SHOT_STYLES,
  SHOT_STYLE_IDS,
  TARGET_SCORE,
  bouleDistanceCm,
  clamp,
  computeAiShot,
  createBoule,
  createCochonnet,
  launch,
  nextTeam,
  placeCochonnet,
  roundDistances,
  scoreRound,
  stepWorld,
  WEATHER_LABELS,
  weatherForRound,
  windForRound,
  type AiSkill,
  type Boule,
  type ShotStyle,
  type Team,
  type Vec,
} from "./game/physics";
import {
  loadSave,
  normalizeSave,
  persistSave,
  recordOutcome,
  recordRound,
  type SaveData,
  type SavedMatch,
} from "./game/save";
import { GAME_VERSION } from "./game/version";
import "./game.css";

type Mode = "solo" | "local";
type Screen = "menu" | "playing" | "roundEnd" | "gameEnd";

interface Scores {
  blue: number;
  red: number;
}

interface GameState {
  mode: Mode;
  round: number;
  scores: Scores;
  turn: Team;
  boulesLeft: Scores;
  boules: Boule[];
  seed: number;
  roundPoints: (Scores & { closest: Team | null }) | null;
  winner: Team | null;
}

const BASE_SEED = 20261215;

function makeRound(mode: Mode, round: number, scores: Scores): GameState {
  const starter: Team = round % 2 === 1 ? "blue" : "red";
  const spot = placeCochonnet(BASE_SEED + round * 131);
  return {
    mode,
    round,
    scores,
    turn: starter,
    boulesLeft: { blue: BOULES_PER_TEAM, red: BOULES_PER_TEAM },
    boules: [createCochonnet(spot.x, spot.y)],
    seed: BASE_SEED,
    roundPoints: null,
    winner: null,
  };
}

const SKILL_LABELS: Record<AiSkill, string> = {
  easy: "Tranquille",
  normal: "Habituel",
  hard: "Terrible",
};

const SKILL_NOTES: Record<AiSkill, string> = {
  easy: "Contre Marcel, qui vise le cochonnet avec indulgence.",
  normal: "Contre Marcel, qui vise le cochonnet sans trembler.",
  hard: "Contre Marcel, qui ne rate presque jamais le cochonnet.",
};

function teamName(team: Team, mode: Mode, short = false): string {
  if (team === "blue") return short ? "Bleu" : mode === "solo" ? "Vous" : "Joueur 1";
  return short ? "Rouge" : mode === "solo" ? "Marcel" : "Joueur 2";
}

function measureLabel(team: Team, mode: Mode): string {
  if (mode === "solo") return team === "blue" ? "Votre boule" : "Boule de Marcel";
  return team === "blue" ? "Boule de Joueur 1" : "Boule de Joueur 2";
}

function matchSnapshot(game: GameState): SavedMatch {
  return {
    mode: game.mode,
    round: game.round,
    scores: { ...game.scores },
    turn: game.turn,
    boulesLeft: { ...game.boulesLeft },
    boules: game.boules.map((boule) => ({ ...boule })),
    seed: game.seed,
  };
}

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const saveRef = useRef(save);
  const [screen, setScreen] = useState<Screen>("menu");
  const screenRef = useRef<Screen>("menu");
  const [shotStyle, setShotStyle] = useState<ShotStyle>("roule");
  const shotStyleRef = useRef<ShotStyle>("roule");
  const [game, setGame] = useState<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const [aim, setAim] = useState<AimPreview | null>(null);
  const aimRef = useRef<AimPreview | null>(null);
  const keyAimRef = useRef<AimPreview | null>(null);
  const dragRef = useRef<{ start: Vec; current: Vec } | null>(null);
  const [animating, setAnimating] = useState(false);
  const busyRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const audioRef = useRef<PetanqueAudio | null>(null);
  const [status, setStatus] = useState("");
  const [showRules, setShowRules] = useState(false);
  const [lastMeasure, setLastMeasure] = useState<{ team: Team; cm: number } | null>(null);
  const rulesDialogRef = useRef<HTMLDivElement | null>(null);
  const rulesBtnRef = useRef<HTMLButtonElement | null>(null);
  const endDialogRef = useRef<HTMLDivElement | null>(null);

  if (!audioRef.current) audioRef.current = new PetanqueAudio();

  const closeRules = useCallback(() => {
    setShowRules(false);
    rulesBtnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!showRules) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRules();
        return;
      }
      if (event.key !== "Tab") return;
      const focusables = Array.from(
        rulesDialogRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!rulesDialogRef.current?.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showRules, closeRules]);

  // Les bilans de manche et de fin de partie gardent le focus au clavier.
  useEffect(() => {
    if (screen !== "roundEnd" && screen !== "gameEnd") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const focusables = Array.from(
        endDialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])') ?? [],
      );
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!endDialogRef.current?.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen]);

  const applySave = useCallback((next: SaveData) => {
    const clean = normalizeSave(next);
    saveRef.current = clean;
    setSave(clean);
    persistSave(clean);
  }, []);

  const persistMatch = useCallback(
    (next: GameState | null) => {
      applySave({ ...saveRef.current, match: next ? matchSnapshot(next) : null });
    },
    [applySave],
  );

  const setScreenBoth = useCallback((next: Screen) => {
    screenRef.current = next;
    setScreen(next);
  }, []);

  const pushGame = useCallback((next: GameState | null) => {
    gameRef.current = next;
    setGame(next);
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    audio?.setEnabled(save.soundEnabled);
  }, [save.soundEnabled]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      audioRef.current?.dispose();
    };
  }, []);

  const chooseSkill = (skill: AiSkill) => {
    audioRef.current?.click();
    applySave({ ...saveRef.current, skill });
  };

  const toggleSound = () => {
    const next = normalizeSave({ ...saveRef.current, soundEnabled: !saveRef.current.soundEnabled });
    audioRef.current?.setEnabled(next.soundEnabled);
    applySave(next);
    audioRef.current?.click();
  };

  const goMenu = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    audioRef.current?.stopRoll();
    busyRef.current = false;
    setAnimating(false);
    dragRef.current = null;
    aimRef.current = null;
    keyAimRef.current = null;
    setAim(null);
    pushGame(null);
    setStatus("");
    setLastMeasure(null);
    setScreenBoth("menu");
    audioRef.current?.click();
  };

  const resumeMatch = () => {
    const saved = saveRef.current.match;
    if (!saved) return;
    audioRef.current?.click();
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    busyRef.current = false;
    setAnimating(false);
    dragRef.current = null;
    aimRef.current = null;
    keyAimRef.current = null;
    setAim(null);
    const resumed: GameState = { ...saved, roundPoints: null, winner: null };
    pushGame(resumed);
    setLastMeasure(null);
    setScreenBoth("playing");
    setStatus(
      resumed.turn === "blue"
        ? resumed.mode === "solo"
          ? "À vous de lancer : glissez vers le haut"
          : "Joueur 1, à vous de lancer"
        : resumed.mode === "solo"
          ? "Marcel prépare son tir..."
          : "Joueur 2, à vous de lancer",
    );
  };

  const startMatch = (mode: Mode) => {
    audioRef.current?.click();
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    busyRef.current = false;
    setAnimating(false);
    dragRef.current = null;
    aimRef.current = null;
    keyAimRef.current = null;
    setAim(null);
    const first = makeRound(mode, 1, { blue: 0, red: 0 });
    pushGame(first);
    persistMatch(first);
    setLastMeasure(null);
    setScreenBoth("playing");
    setStatus(mode === "solo" ? "À vous de lancer : glissez vers le haut" : "Joueur 1, à vous de lancer");
  };

  const nextRound = () => {
    const g = gameRef.current;
    if (!g) return;
    audioRef.current?.click();
    const next = makeRound(g.mode, g.round + 1, g.scores);
    pushGame(next);
    persistMatch(next);
    setLastMeasure(null);
    setScreenBoth("playing");
    setStatus(next.turn === "blue" ? "À vous de lancer : glissez vers le haut" : g.mode === "solo" ? "Marcel prépare son tir..." : "Joueur 2, à vous de lancer");
  };

  const finishThrow = useCallback(
    (team: Team, world: Boule[], thrownId: string) => {
      const g = gameRef.current;
      if (!g) return;
      busyRef.current = false;
      setAnimating(false);
      if (screenRef.current !== "playing") return;
      const measured = bouleDistanceCm(world, thrownId);
      if (measured !== null) setLastMeasure({ team, cm: measured });
      if (g.boulesLeft.blue === 0 && g.boulesLeft.red === 0) {
        const points = scoreRound(world);
        const scores: Scores = { blue: g.scores.blue + points.blue, red: g.scores.red + points.red };
        const winner: Team | null = scores.blue >= TARGET_SCORE ? "blue" : scores.red >= TARGET_SCORE ? "red" : null;
        const finished: GameState = { ...g, boules: world, scores, roundPoints: points, winner };
        pushGame(finished);
        let nextSave = recordRound(saveRef.current, Math.max(points.blue, points.red));
        if (winner) {
          if (g.mode === "solo") nextSave = recordOutcome(nextSave, winner === "blue" ? "win" : "loss", saveRef.current.skill);
          else nextSave = recordOutcome(nextSave, "local");
          applySave({ ...nextSave, match: null });
          setStatus("");
          setScreenBoth("gameEnd");
          if (g.mode === "solo" && winner === "red") audioRef.current?.lose();
          else audioRef.current?.win();
        } else {
          applySave({ ...nextSave, match: null });
          audioRef.current?.score();
          setStatus("Manche terminée");
          setScreenBoth("roundEnd");
        }
        return;
      }
      const nextTurn: Team = nextTeam(world, g.boulesLeft, team === "blue" ? "red" : "blue");
      const next: GameState = { ...g, turn: nextTurn, boules: world };
      pushGame(next);
      persistMatch(next);
      setStatus(
        nextTurn === "blue"
          ? g.mode === "solo"
            ? "À vous de lancer : glissez vers le haut"
            : "Joueur 1, à vous de lancer"
          : g.mode === "solo"
            ? "Marcel prépare son tir..."
            : "Joueur 2, à vous de lancer",
      );
    },
    [applySave, persistMatch, pushGame, setScreenBoth],
  );

  const performThrow = useCallback(
    (team: Team, direction: Vec, power: number, style: ShotStyle = "roule") => {
      const g = gameRef.current;
      if (!g || busyRef.current || screenRef.current !== "playing" || g.turn !== team) return;
      if (g.boulesLeft[team] <= 0) return;
      busyRef.current = true;
      setAnimating(true);
      const existing = g.boules.filter((b) => b.kind === team).length;
      const boule = createBoule(`${team}-${g.round}-${existing + 1}`, team);
      const launched = launch(boule, direction, power, style);
      const nextBoules = [...g.boules.map((b) => ({ ...b })), launched];
      const nextLeft: Scores = { ...g.boulesLeft, [team]: Math.max(0, g.boulesLeft[team] - 1) };
      const updated: GameState = { ...g, boules: nextBoules, boulesLeft: nextLeft, turn: team };
      pushGame(updated);
      dragRef.current = null;
      aimRef.current = null;
      keyAimRef.current = null;
      setAim(null);
      setStatus(team === "blue" ? "Boule lancée..." : `${teamName("red", g.mode)} lance...`);
      audioRef.current?.throwBoule();

      const wind = windForRound(g.round, g.seed);
      let world = nextBoules.map((b) => ({ ...b }));
      let last = performance.now();
      let lastClack = 0;
      let lastBounce = 0;
      const tick = (now: number) => {
        if (screenRef.current !== "playing") return;
        const dt = Math.min(1 / 30, Math.max(0.001, (now - last) / 1000));
        last = now;
        const result = stepWorld(world, dt, wind);
        world = result.boules;
        const topSpeed = world.reduce((max, b) => Math.max(max, Math.hypot(b.vx, b.vy)), 0);
        audioRef.current?.setRoll(topSpeed / 740);
        if (result.collided && now - lastClack > 110) {
          lastClack = now;
          if (result.woodHit) audioRef.current?.clackWood();
          else audioRef.current?.clack(topSpeed / 740);
        }
        if (result.bounced && now - lastBounce > 140) {
          lastBounce = now;
          audioRef.current?.clackWall();
        }
        const current = gameRef.current;
        if (!current) return;
        const frameState: GameState = { ...current, boules: world };
        pushGame(frameState);
        if (result.moving) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          rafRef.current = null;
          audioRef.current?.stopRoll();
          finishThrow(team, world, launched.id);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [finishThrow, pushGame],
  );

  // Marcel joue tout seul en solo.
  useEffect(() => {
    if (screen !== "playing" || animating || !game || game.mode !== "solo" || game.turn !== "red") return;
    const timer = window.setTimeout(() => {
      const current = gameRef.current;
      if (!current || current.turn !== "red" || current.mode !== "solo" || busyRef.current) return;
      const cochonnet = current.boules.find((b) => b.kind === "cochonnet");
      if (!cochonnet) return;
      const shot = computeAiShot(
        COURT.launch,
        cochonnet,
        current.seed + current.round * 31 + current.boules.length,
        saveRef.current.skill,
      );
      performThrow("red", shot.direction, shot.power);
    }, 650);
    return () => clearTimeout(timer);
  }, [screen, animating, game?.mode, game?.turn, game?.round, game?.boules.length, performThrow]);

  const humanCanThrow = screen === "playing" && !animating && !!game && (game.mode === "local" || game.turn === "blue");

  const selectShotStyle = useCallback((style: ShotStyle) => {
    if (!SHOT_STYLES[style]) return;
    shotStyleRef.current = style;
    setShotStyle(style);
    if (screenRef.current === "playing") {
      setStatus(`Technique : ${SHOT_STYLES[style].label}. ${SHOT_STYLES[style].note}`);
    }
  }, []);

  useEffect(() => {
    if (!humanCanThrow) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      const index = ["1", "2", "3"].indexOf(event.key);
      if (index >= 0) {
        event.preventDefault();
        selectShotStyle(SHOT_STYLE_IDS[index]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [humanCanThrow, selectShotStyle]);

  const handleAimStart = (point: Vec) => {
    if (!humanCanThrow) return;
    dragRef.current = { start: point, current: point };
    aimRef.current = null;
    keyAimRef.current = null;
    setAim(null);
  };

  const handleAimMove = (point: Vec) => {
    const drag = dragRef.current;
    if (!drag || !humanCanThrow) return;
    drag.current = point;
    const dx = point.x - drag.start.x;
    const dy = point.y - drag.start.y;
    const len = Math.hypot(dx, dy);
    if (len < 12) {
      aimRef.current = null;
      setAim(null);
      return;
    }
    const preview: AimPreview = {
      direction: { x: dx / len, y: dy / len },
      power: clamp(len / 230, 0.12, 1),
    };
    aimRef.current = preview;
    setAim(preview);
    setStatus(`Puissance ${Math.round(preview.power * 100)} % : relâchez pour lancer`);
  };

  const handleAimEnd = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    const current = aimRef.current;
    aimRef.current = null;
    setAim(null);
    if (!drag || !humanCanThrow || !current || !gameRef.current) return;
    performThrow(gameRef.current.turn, current.direction, current.power, shotStyleRef.current);
  };

  const handleAimCancel = () => {
    dragRef.current = null;
    aimRef.current = null;
    keyAimRef.current = null;
    setAim(null);
    const g = gameRef.current;
    if (g) setStatus(g.mode === "solo" ? "À vous de lancer : glissez vers le haut" : `${teamName(g.turn, g.mode)}, à vous de lancer`);
  };

  const handleKeyAim = (command: "left" | "right" | "up" | "down" | "throw" | "cancel") => {
    const g = gameRef.current;
    if (!g || !humanCanThrow) return;
    if (command === "cancel") {
      keyAimRef.current = null;
      setAim(null);
      setStatus(g.mode === "solo" ? "À vous de lancer : glissez vers le haut" : `${teamName(g.turn, g.mode)}, à vous de lancer`);
      return;
    }
    if (command === "throw") {
      const current = keyAimRef.current;
      if (!current) {
        handleQuickThrow();
        return;
      }
      performThrow(g.turn, current.direction, current.power, shotStyleRef.current);
      return;
    }
    const base = keyAimRef.current ?? { direction: { x: 0, y: -1 }, power: 0.5 };
    let { x, y } = base.direction;
    let power = base.power;
    if (command === "left" || command === "right") {
      const angle = Math.atan2(y, x) + (command === "left" ? -0.08 : 0.08);
      x = Math.cos(angle);
      y = Math.sin(angle);
    } else {
      power = clamp(power + (command === "up" ? 0.06 : -0.06), 0.12, 1);
    }
    const next: AimPreview = { direction: { x, y }, power };
    keyAimRef.current = next;
    setAim(next);
    setStatus(`Puissance ${Math.round(power * 100)} % : Espace pour lancer`);
  };

  const handleQuickThrow = () => {
    const g = gameRef.current;
    if (!g || !humanCanThrow) return;
    const cochonnet = g.boules.find((b) => b.kind === "cochonnet");
    if (!cochonnet) return;
    const shot = computeAiShot(COURT.launch, cochonnet, g.seed + g.round * 17 + g.boules.length);
    performThrow(g.turn, shot.direction, shot.power, "roule");
  };

  const soundLabel = save.soundEnabled ? "Couper le son" : "Activer le son";
  const winRate =
    save.stats.wins + save.stats.losses > 0 ? Math.round((save.stats.wins / (save.stats.wins + save.stats.losses)) * 100) : 0;

  if (screen === "menu") {
    return (
      <main className="pt-app pt-menu">
        <div className="pt-sun" aria-hidden />
        <header className="pt-menu-head">
          <p className="pt-kicker">Pétanque, soleil et mauvaise foi</p>
          <h1>La Pétanque du Dimanche</h1>
          <p className="pt-tagline">Le cochonnet a la flemme, les boules font le reste.</p>
        </header>
        <img
          className="pt-menu-art"
          src={`${import.meta.env.BASE_URL}images/menu-petanque.webp`}
          alt="Cochonnet en bois et boules bleues et rouges sur une terre battue en Provence."
          width={1024}
          height={512}
        />
        <p className="pt-intro">
          Un carré de terre battue, trois boules par équipe et Marcel, à trois niveaux d'exigence.
          Glissez vers le haut pour lancer, choisissez roulé, demi-portée ou portée, marquez un point
          par boule plus proche que la meilleure adverse, et filez jusqu'à 13.
        </p>
        <div className="pt-actions">
          {save.match && (
            <button type="button" className="pt-btn primary pt-resume" onClick={resumeMatch}>
              Reprendre la partie
              <small>
                Manche {save.match.round}, {save.match.scores.blue} à {save.match.scores.red}
              </small>
            </button>
          )}
          <div className="pt-skill" role="group" aria-label="Niveau de Marcel">
            <span className="pt-skill-title">Marcel joue :</span>
            {AI_SKILLS.map((skill) => (
              <button
                key={skill}
                type="button"
                className={`pt-skill-btn ${save.skill === skill ? "on" : ""}`}
                aria-pressed={save.skill === skill}
                data-skill={skill}
                onClick={() => chooseSkill(skill)}
              >
                {SKILL_LABELS[skill]}
              </button>
            ))}
          </div>
          <button type="button" className={`pt-btn pt-mode ${save.match ? "" : "primary"}`} onClick={() => startMatch("solo")}>
            Partie solo
            <small>{SKILL_NOTES[save.skill]}</small>
          </button>
          <button type="button" className="pt-btn pt-mode" onClick={() => startMatch("local")}>
            Deux joueurs
            <small>À tour de rôle sur le même écran, mauvaise foi comprise.</small>
          </button>
        </div>
        <section className="pt-menu-meta" aria-label="Statistiques et options">
          <div className="pt-stats">
            <span>Parties gagnées : {save.stats.wins}</span>
            <span>Défaites : {save.stats.losses}</span>
            <span>Taux de victoire : {winRate} %</span>
            <span>Manches jouées : {save.stats.rounds}</span>
            <span>Record de manche : {save.stats.bestRound}</span>
          </div>
          <div className="pt-records" data-testid="skill-records" role="group" aria-label="Bilan contre Marcel par niveau">
            {AI_SKILLS.map((skill) => {
              const record = save.records[skill];
              return (
                <span key={skill} data-skill={skill} className={save.skill === skill ? "on" : ""}>
                  {SKILL_LABELS[skill]} : {record.wins} victoire{record.wins > 1 ? "s" : ""}, {record.losses} défaite
                  {record.losses > 1 ? "s" : ""}
                </span>
              );
            })}
          </div>
          <div className="pt-menu-tools">
            <button
              type="button"
              className="pt-btn small"
              ref={rulesBtnRef}
              onClick={() => {
                audioRef.current?.click();
                setShowRules(true);
              }}
            >
              Règles du jeu
            </button>
            <button type="button" className="pt-btn small" onClick={toggleSound}>
              {soundLabel}
            </button>
          </div>
        </section>
        {showRules && (
          <div
            className="pt-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Règles du jeu"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeRules();
            }}
          >
            <div className="pt-panel pt-rules" ref={rulesDialogRef}>
              <p className="pt-kicker">Mode d'emploi</p>
              <h2>Règles du jeu</h2>
              <ul>
                <li>Chaque équipe lance trois boules. Le cochonnet est posé au hasard au début de la manche.</li>
                <li>Une boule plus proche que la meilleure adverse rapporte un point. L'équipe la plus éloignée rejoue jusqu'à épuiser ses boules.</li>
                <li>La première équipe à 13 points gagne la partie.</li>
                <li>Le vent de la manche dévie les boules : la flèche du HUD et les rafales sur le terrain indiquent sa direction. La météo change à chaque manche : soleil, ciel voilé ou mistral.</li>
                <li>Glissez sur le terrain vers le haut pour lancer, ou utilisez les flèches du clavier et Espace.</li>
                <li>Trois techniques : Roulé (au sol), Demi-portée (petit lob qui passe au-dessus des boules) et Portée (grand lob qui atterrit presque sur place). Touches 1, 2 et 3 pour changer.</li>
                <li>En solo, choisissez le niveau de Marcel au menu : Tranquille, Habituel ou Terrible.</li>
              </ul>
              <button type="button" className="pt-btn primary" onClick={closeRules} autoFocus>
                J'ai compris
              </button>
            </div>
          </div>
        )}
        <footer className="pt-credit">
          Créé par Geoffroy Streit (Hylst), avec l'aide d'une IA. Graphismes générés par IA.
        </footer>
        <p className="pt-version" data-testid="game-version">
          Version {GAME_VERSION}
        </p>
      </main>
    );
  }

  if (!game) return null;
  const blueName = teamName("blue", game.mode);
  const redName = teamName("red", game.mode);
  const wind = windForRound(game.round, game.seed);
  const windStrength = Math.hypot(wind.x, wind.y);
  const weather = weatherForRound(game.round, game.seed);
  const distances = screen === "roundEnd" ? roundDistances(game.boules) : null;
  const nextStarter: Team = (game.round + 1) % 2 === 1 ? "blue" : "red";

  return (
    <main className="pt-app pt-game">
      <header className="pt-hud">
        <div className={`pt-team blue ${game.turn === "blue" ? "active" : ""}`}>
          <span className="pt-team-name">{blueName}</span>
          <b>{game.scores.blue}</b>
        </div>
        <div className="pt-round">
          <span>Manche {game.round}</span>
          <small>Premier à {TARGET_SCORE}</small>
          {game.mode === "solo" && (
            <small className="pt-marcel-level" data-testid="marcel-level">
              Marcel : {SKILL_LABELS[save.skill]}
            </small>
          )}
          <span className="pt-wind" data-testid="wind">
            <i aria-hidden style={{ transform: `rotate(${Math.atan2(wind.y, wind.x)}rad)` }}>
              →
            </i>
            {windStrength < 14 ? "Brise" : windStrength < 22 ? "Petit vent" : "Vent"}
          </span>
          <span className="pt-weather" data-testid="weather" data-weather={weather}>
            {WEATHER_LABELS[weather]}
          </span>
        </div>
        <div className={`pt-team red ${game.turn === "red" ? "active" : ""}`}>
          <b>{game.scores.red}</b>
          <span className="pt-team-name">
            {redName}
            {game.turn === "red" && game.mode === "solo" && <span className="pt-thinking" aria-hidden />}
          </span>
        </div>
        <div className="pt-hud-tools">
          <button type="button" className="pt-btn small" onClick={toggleSound}>
            {soundLabel}
          </button>
          <button type="button" className="pt-btn small" onClick={goMenu}>
            Menu
          </button>
        </div>
      </header>

      <div className="pt-board">
        <PetanqueCanvas
          boules={game.boules}
          aim={aim}
          wind={wind}
          weather={weather}
          style={shotStyle}
          disabled={!humanCanThrow}
          onAimStart={handleAimStart}
          onAimMove={handleAimMove}
          onAimEnd={handleAimEnd}
          onAimCancel={handleAimCancel}
          onKeyAim={handleKeyAim}
        />
        <div className="pt-power" data-power={aim ? Math.round(aim.power * 100) : 0} aria-hidden>
          <span
            style={{
              width: `${aim ? Math.round(aim.power * 100) : 0}%`,
              background: aim ? `hsl(${120 - aim.power * 100}, 78%, 52%)` : "transparent",
            }}
          />
        </div>
        <div className="pt-board-badges" aria-hidden>
          <span className="pt-dot blue" />
          <span className="pt-boules-dots blue">
            {[0, 1, 2].map((i) => (
              <i key={i} className={i < game.boulesLeft.blue ? "on" : ""} />
            ))}
          </span>
          <span className="pt-badge-text">
            {blueName} {game.boulesLeft.blue}/3 · {redName} {game.boulesLeft.red}/3
          </span>
          <span className="pt-boules-dots red">
            {[0, 1, 2].map((i) => (
              <i key={i} className={i < game.boulesLeft.red ? "on" : ""} />
            ))}
          </span>
          <span className="pt-dot red" />
        </div>
      </div>

      <div className="pt-shot-style" role="group" aria-label="Technique de lancer" data-testid="shot-style">
        {SHOT_STYLE_IDS.map((id, index) => (
          <button
            key={id}
            type="button"
            className={`pt-style-btn ${shotStyle === id ? "on" : ""}`}
            aria-pressed={shotStyle === id}
            data-style={id}
            disabled={!humanCanThrow}
            onClick={() => selectShotStyle(id)}
          >
            <span className="pt-style-key" aria-hidden>
              {index + 1}
            </span>
            {SHOT_STYLES[id].label}
          </button>
        ))}
      </div>
      <p className="pt-style-note" data-testid="style-note">
        {SHOT_STYLES[shotStyle].note}
      </p>
      <p className="pt-status" data-testid="turn-status" role="status" aria-live="polite">
        {status}
      </p>
      {lastMeasure && (
        <p className="pt-measure" data-testid="last-distance">
          Dernier lancer : {measureLabel(lastMeasure.team, game.mode)} à {lastMeasure.cm} cm du cochonnet
        </p>
      )}
      <p className="pt-hint">
        Glissez sur le terrain dans la direction du lancer, puis relâchez. Au clavier, les flèches visent, Espace
        lance ; Espace seul tente un tir assisté vers le cochonnet.
      </p>

      {screen === "roundEnd" && game.roundPoints && (
        <div className="pt-overlay" role="dialog" aria-modal="true" aria-label="Manche terminée">
          <div className="pt-panel" ref={endDialogRef}>
            <p className="pt-kicker">Manche {game.round}</p>
            <h2>Manche terminée</h2>
            <p className="pt-overlay-score">
              {game.roundPoints.blue > 0
                ? `${blueName} marque ${game.roundPoints.blue} point${game.roundPoints.blue > 1 ? "s" : ""}`
                : game.roundPoints.red > 0
                  ? `${redName} marque ${game.roundPoints.red} point${game.roundPoints.red > 1 ? "s" : ""}`
                  : "Aucun point marqué sur cette manche"}
            </p>
            <p className="pt-overlay-total">
              {blueName} {game.scores.blue} - {game.scores.red} {redName}
            </p>
            {game.roundPoints.closest && (
              <p className="pt-overlay-closest">Boule la plus proche : {teamName(game.roundPoints.closest, game.mode)}</p>
            )}
            {distances && (distances.blue !== null || distances.red !== null) && (
              <p className="pt-overlay-distances" data-testid="round-distances">
                Distance au cochonnet : {blueName} {distances.blue !== null ? `${distances.blue} cm` : "aucune boule"} · {redName}{" "}
                {distances.red !== null ? `${distances.red} cm` : "aucune boule"}
              </p>
            )}
            <p className="pt-overlay-closest" data-testid="next-starter">
              Manche suivante : {teamName(nextStarter, game.mode)} commence.
            </p>
            <button type="button" className="pt-btn primary" onClick={nextRound} autoFocus>
              Manche suivante
            </button>
          </div>
        </div>
      )}

      {screen === "gameEnd" && game.winner && (
        <div className="pt-overlay" role="dialog" aria-modal="true" aria-label="Fin de partie">
          <div className="pt-panel" ref={endDialogRef}>
            <p className="pt-kicker">Fin de partie</p>
            <h2>{game.mode === "solo" ? (game.winner === "blue" ? "Vous gagnez !" : "Marcel gagne !") : `${teamName(game.winner, game.mode)} gagne !`}</h2>
            <p className="pt-overlay-total">
              {blueName} {game.scores.blue} - {game.scores.red} {redName}
            </p>
            <div className="pt-actions">
              <button type="button" className="pt-btn primary" onClick={() => startMatch(game.mode)} autoFocus>
                Rejouer
              </button>
              <button type="button" className="pt-btn" onClick={goMenu}>
                Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
