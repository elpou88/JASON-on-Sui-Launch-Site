import { Crosshair, Gamepad2, RotateCcw, Target, Zap } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import jasonCabinetReference from '@assets/image_1788209983808.png';

type Phase = 'ready' | 'aiming' | 'playing' | 'over';
type Point = { x: number; y: number };
type Segment = { a: Point; b: Point; bounce?: number };
type Bumper = { x: number; y: number; radius: number; value: number; pulse: number };
type Target = { x: number; y: number; w: number; h: number; label: string; value: number; lit: boolean };
type Ball = Point & { vx: number; vy: number; r: number; trail: Point[] };

const WORLD_W = 420;
const WORLD_H = 760;
const BALL_RADIUS = 7;
const MAX_BALLS = 3;
const BEST_SCORE_KEY = 'jason-duval-pinball-best';

const baseTargets: Target[] = [
  { x: 78, y: 238, w: 68, h: 24, label: 'DUBAI', value: 1500, lit: false },
  { x: 176, y: 116, w: 78, h: 24, label: 'THE YACHT', value: 2000, lit: false },
  { x: 253, y: 298, w: 76, h: 24, label: 'AIRPORT', value: 1750, lit: false },
  { x: 116, y: 407, w: 72, h: 24, label: 'HIDDEN', value: 1250, lit: false },
];

const baseBumpers: Bumper[] = [
  { x:  ninety(), y: 172, radius: 22, value: 500, pulse: 0 },
  { x: 207, y: 184, radius: 26, value: 750, pulse: 0 },
  { x: 304, y: 178, radius: 22, value: 500, pulse: 0 },
  { x: 149, y: 303, radius: 21, value: 500, pulse: 0 },
  { x: 255, y: 379, radius: 25, value: 750, pulse: 0 },
];

// Named rather than magic-number-only geometry keeps the collision map easy to tune.
function ninety() {
  return 92;
}

const walls: Segment[] = [
  { a: { x: 35, y: 35 }, b: { x: 385, y: 35 }, bounce: 0.96 },
  { a: { x: 35, y: 35 }, b: { x: 35, y: 603 }, bounce: 0.93 },
  { a: { x: 385, y: 35 }, b: { x: 385, y: 708 }, bounce: 0.93 },
  { a: { x: 35, y: 603 }, b: { x: 81, y: 669 }, bounce: 0.9 },
  { a: { x: 385, y: 603 }, b: { x: 339, y: 669 }, bounce: 0.9 },
  { a: { x: 348, y: 103 }, b: { x: 348, y: 522 }, bounce: 0.91 },
  { a: { x: 348, y: 522 }, b: { x: 315, y: 565 }, bounce: 0.91 },
  { a: { x: 72, y: 559 }, b: { x: 108, y: 512 }, bounce: 0.96 },
  { a: { x: 108, y: 512 }, b: { x: 131, y: 523 }, bounce: 0.98 },
  { a: { x: 315, y: 565 }, b: { x: 292, y: 523 }, bounce: 0.98 },
  { a: { x: 292, y: 523 }, b: { x: 315, y: 512 }, bounce: 0.96 },
  { a: { x: 52, y: 459 }, b: { x: 102, y: 496 }, bounce: 1.04 },
  { a: { x: 368, y: 459 }, b: { x: 318, y: 496 }, bounce: 1.04 },
  { a: { x: 52, y: 459 }, b: { x: 46, y: 520 }, bounce: 0.94 },
  { a: { x: 368, y: 459 }, b: { x: 374, y: 520 }, bounce: 0.94 },
];

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function makeBall(): Ball {
  return { x: 371, y: 676, vx: 0, vy: 0, r: BALL_RADIUS, trail: [], };
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSegment(ctx: CanvasRenderingContext2D, segment: Segment, color: string, width = 2) {
  ctx.beginPath();
  ctx.moveTo(segment.a.x, segment.a.y);
  ctx.lineTo(segment.b.x, segment.b.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

export default function JasonDuvalGame() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const animationRef = useRef<number | null>(null);
  const frameCounterRef = useRef(0);
  const lastFrameRef = useRef(0);
  const phaseRef = useRef<Phase>('ready');
  const ballRef = useRef<Ball>(makeBall());
  const scoreRef = useRef(0);
  const ballsRef = useRef(MAX_BALLS);
  const aimRef = useRef(0.5);
  const powerRef = useRef(0.42);
  const targetsRef = useRef<Target[]>(baseTargets.map((target) => ({ ...target })));
  const bumpersRef = useRef<Bumper[]>(baseBumpers.map((bumper) => ({ ...bumper })));
  const flippersRef = useRef({ left: false, right: false });
  const aimOriginRef = useRef({ x: 0, y: 0 });
  const [phase, setPhase] = useState<Phase>('ready');
  const [score, setScore] = useState(0);
  const [balls, setBalls] = useState(MAX_BALLS);
  const [aim, setAim] = useState(0.5);
  const [power, setPower] = useState(0.42);
  const [best, setBest] = useState(() => {
    const stored = Number(window.localStorage.getItem(BEST_SCORE_KEY));
    return Number.isFinite(stored) ? stored : 0;
  });
  const bestRef = useRef(best);
  const [status, setStatus] = useState('PULL BACK THE STICK TO ARM THE CABINET');
  const [frameTick, setFrameTick] = useState(0);

  const updateScore = useCallback((points: number, message?: string) => {
    scoreRef.current += points;
    setScore(scoreRef.current);
    if (scoreRef.current > bestRef.current) {
      bestRef.current = scoreRef.current;
      setBest(scoreRef.current);
      window.localStorage.setItem(BEST_SCORE_KEY, String(scoreRef.current));
    }
    if (message) setStatus(message);
  }, []);

  const resetGame = useCallback(() => {
    phaseRef.current = 'ready';
    setPhase('ready');
    scoreRef.current = 0;
    ballsRef.current = MAX_BALLS;
    aimRef.current = 0.5;
    powerRef.current = 0.42;
    ballRef.current = makeBall();
    targetsRef.current = baseTargets.map((target) => ({ ...target }));
    bumpersRef.current = baseBumpers.map((bumper) => ({ ...bumper }));
    setScore(0);
    setBalls(MAX_BALLS);
    setAim(0.5);
    setPower(0.42);
    setStatus('PULL BACK THE STICK TO ARM THE CABINET');
  }, []);

  const launch = useCallback(() => {
    if (phaseRef.current === 'playing' || phaseRef.current === 'over') return;
    const chosenPower = clamp(powerRef.current, 0.2, 1);
    const chosenAim = clamp(aimRef.current, 0.06, 0.94);
    const ball = ballRef.current;
    ball.x = 371;
    ball.y = 676;
    ball.vx = (chosenAim - 0.5) * 320;
    ball.vy = -(560 + chosenPower * 560);
    ball.trail = [];
    phaseRef.current = 'playing';
    setPhase('playing');
    setStatus('BALL LIVE — KEEP THE CITY LIT');
  }, []);

  const setAimValue = useCallback((value: number) => {
    const next = clamp(value, 0.06, 0.94);
    aimRef.current = next;
    setAim(next);
  }, []);

  const setPowerValue = useCallback((value: number) => {
    const next = clamp(value, 0.2, 1);
    powerRef.current = next;
    setPower(next);
  }, []);

  const pointerPosition = useCallback((event: PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
      y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
    };
  }, []);

  const beginAim = useCallback((event: PointerEvent<HTMLElement>) => {
    if (phaseRef.current !== 'ready') return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const point = pointerPosition(event);
    aimOriginRef.current = { x: point.x, y: point.y };
    setAimValue(point.x);
    setPowerValue(0.28);
    phaseRef.current = 'aiming';
    setPhase('aiming');
    setStatus('AIM LOCKED — PULL DOWN, THEN RELEASE');
  }, [pointerPosition, setAimValue, setPowerValue]);

  const moveAim = useCallback((event: PointerEvent<HTMLElement>) => {
    if (phaseRef.current !== 'aiming') return;
    const point = pointerPosition(event);
    setAimValue(point.x);
    const pull = clamp((point.y - aimOriginRef.current.y) * 1.35 + 0.28, 0.2, 1);
    setPowerValue(pull);
  }, [pointerPosition, setAimValue, setPowerValue]);

  const endAim = useCallback((event: PointerEvent<HTMLElement>) => {
    if (phaseRef.current !== 'aiming') return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    launch();
  }, [launch]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.code === 'Space') {
      event.preventDefault();
      launch();
    }
    if (event.code === 'ArrowLeft') {
      event.preventDefault();
      if (phaseRef.current === 'playing') flippersRef.current.left = true;
      else setAimValue(aimRef.current - 0.07);
    }
    if (event.code === 'ArrowRight') {
      event.preventDefault();
      if (phaseRef.current === 'playing') flippersRef.current.right = true;
      else setAimValue(aimRef.current + 0.07);
    }
  }, [launch, setAimValue]);

  const handleKeyUp = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    if (event.code === 'ArrowLeft') flippersRef.current.left = false;
    if (event.code === 'ArrowRight') flippersRef.current.right = false;
  }, []);

  useEffect(() => {
    const image = new Image();
    image.src = jasonCabinetReference;
    image.onload = () => { imageRef.current = image; };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    const collideWithSegment = (ball: Ball, segment: Segment) => {
      const dx = segment.b.x - segment.a.x;
      const dy = segment.b.y - segment.a.y;
      const lengthSq = dx * dx + dy * dy;
      const t = clamp(((ball.x - segment.a.x) * dx + (ball.y - segment.a.y) * dy) / lengthSq, 0, 1);
      const closest = { x: segment.a.x + dx * t, y: segment.a.y + dy * t };
      const nx = ball.x - closest.x;
      const ny = ball.y - closest.y;
      const dist = Math.hypot(nx, ny);
      const minDistance = ball.r + 2.5;
      if (dist >= minDistance || dist === 0) return false;
      const normal = { x: nx / dist, y: ny / dist };
      const velocityAlongNormal = ball.vx * normal.x + ball.vy * normal.y;
      ball.x = closest.x + normal.x * minDistance;
      ball.y = closest.y + normal.y * minDistance;
      if (velocityAlongNormal < 0) {
        const bounce = segment.bounce ?? 0.94;
        ball.vx -= (1 + bounce) * velocityAlongNormal * normal.x;
        ball.vy -= (1 + bounce) * velocityAlongNormal * normal.y;
        ball.vx *= 0.995;
        ball.vy *= 0.995;
      }
      return true;
    };

    const collideWithCircle = (ball: Ball, bumper: Bumper) => {
      const dx = ball.x - bumper.x;
      const dy = ball.y - bumper.y;
      const dist = Math.hypot(dx, dy);
      const minDistance = bumper.radius + ball.r;
      if (dist >= minDistance || dist === 0) return;
      const nx = dx / dist;
      const ny = dy / dist;
      const velocityAlongNormal = ball.vx * nx + ball.vy * ny;
      ball.x = bumper.x + nx * minDistance;
      ball.y = bumper.y + ny * minDistance;
      if (velocityAlongNormal < 0) {
        ball.vx -= 1.92 * velocityAlongNormal * nx;
        ball.vy -= 1.92 * velocityAlongNormal * ny;
        ball.vx += nx * 75;
        ball.vy += ny * 75;
        bumper.pulse = 1;
        updateScore(bumper.value, `BUMPER HIT +${bumper.value.toLocaleString()}`);
      }
    };

    const collideWithTarget = (ball: Ball, target: Target) => {
      const closestX = clamp(ball.x, target.x, target.x + target.w);
      const closestY = clamp(ball.y, target.y, target.y + target.h);
      const dx = ball.x - closestX;
      const dy = ball.y - closestY;
      if (dx * dx + dy * dy > ball.r * ball.r) return;
      if (!target.lit) {
        target.lit = true;
        updateScore(target.value, `${target.label} TARGET +${target.value.toLocaleString()}`);
      }
      if (Math.abs(dx) > Math.abs(dy)) ball.vx *= -0.95;
      else ball.vy *= -0.95;
      ball.x += dx === 0 ? 0 : Math.sign(dx) * 4;
      ball.y += dy === 0 ? 0 : Math.sign(dy) * 4;
    };

    const flipperSegment = (side: 'left' | 'right', active: boolean): Segment => {
      const pivot = side === 'left' ? { x: 143, y: 656 } : { x: 277, y: 656 };
      const end = side === 'left'
        ? (active ? { x: 94, y: 606 } : { x: 102, y: 635 })
        : (active ? { x: 326, y: 606 } : { x: 318, y: 635 });
      return { a: pivot, b: end, bounce: active ? 1.3 : 1.02 };
    };

    const drain = () => {
      ballsRef.current -= 1;
      setBalls(ballsRef.current);
      if (ballsRef.current <= 0) {
        phaseRef.current = 'over';
        setPhase('over');
        setStatus('CABINET CLOSED — RUN IT BACK');
      } else {
        phaseRef.current = 'ready';
        setPhase('ready');
        setStatus(`BALL ${MAX_BALLS - ballsRef.current + 1} READY — PULL BACK TO RELAUNCH`);
        ballRef.current = makeBall();
      }
    };

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / WORLD_W, rect.height / WORLD_H);
      const offsetX = (rect.width - WORLD_W * scale) / 2;
      const offsetY = (rect.height - WORLD_H * scale) / 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      context.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);
      context.clearRect(0, 0, WORLD_W, WORLD_H);

      const bg = context.createLinearGradient(0, 0, WORLD_W, WORLD_H);
      bg.addColorStop(0, '#170d2e');
      bg.addColorStop(0.5, '#091b35');
      bg.addColorStop(1, '#190b27');
      context.fillStyle = bg;
      context.fillRect(0, 0, WORLD_W, WORLD_H);

      context.save();
      context.globalAlpha = 0.13;
      context.globalCompositeOperation = 'screen';
      if (imageRef.current) context.drawImage(imageRef.current, 43, 54, 292, 182);
      context.restore();

      context.strokeStyle = 'rgba(103,199,255,.09)';
      context.lineWidth = 1;
      for (let x = 46; x < 380; x += 28) {
        context.beginPath();
        context.moveTo(x, 42);
        context.lineTo(x, 708);
        context.stroke();
      }
      for (let y = 48; y < 710; y += 28) {
        context.beginPath();
        context.moveTo(38, y);
        context.lineTo(382, y);
        context.stroke();
      }

      context.fillStyle = 'rgba(5,8,23,.74)';
      roundedRect(context, 48, 52, 292, 82, 10);
      context.fill();
      context.strokeStyle = 'rgba(255,45,189,.6)';
      context.lineWidth = 1.5;
      context.stroke();
      context.fillStyle = '#ff2dbd';
      context.font = '700 11px "Space Grotesk", sans-serif';
      context.letterSpacing = '2px';
      context.fillText('JASON DUVAL // CASE 001', 64, 77);
      context.fillStyle = '#f7f8ff';
      context.font = '700 31px "Bebas Neue", sans-serif';
      context.fillText('PULL BACK. LET IT FLY.', 63, 113);
      context.fillStyle = '#74d5e8';
      context.font = '600 8px "Space Grotesk", sans-serif';
      context.fillText('FORENSIC ARCADE / PHYSICS CHANNEL ONLINE', 64, 126);

      context.save();
      context.shadowColor = 'rgba(255,45,189,.72)';
      context.shadowBlur = 13;
      walls.forEach((wall) => drawSegment(context, wall, '#8a3ca8', 6));
      context.shadowBlur = 0;
      walls.forEach((wall) => drawSegment(context, wall, '#ff4cae', 1.35));
      context.restore();

      // Launch lane and its mechanical return gate.
      context.fillStyle = 'rgba(6,9,24,.8)';
      context.fillRect(354, 548, 28, 142);
      context.strokeStyle = '#67c7ff';
      context.lineWidth = 1;
      context.strokeRect(354, 548, 28, 142);
      context.fillStyle = 'rgba(103,199,255,.14)';
      context.fillRect(359, 563, 18, 4);
      context.fillRect(359, 581, 18, 4);
      context.fillRect(359, 599, 18, 4);
      context.fillStyle = '#74d5e8';
      context.font = '700 7px "Space Grotesk", sans-serif';
      context.save();
      context.translate(370, 645);
      context.rotate(-Math.PI / 2);
      context.fillText('LAUNCH LANE', 0, 0);
      context.restore();

      targetsRef.current.forEach((target) => {
        context.fillStyle = target.lit ? 'rgba(221,255,63,.2)' : 'rgba(255,45,189,.14)';
        context.strokeStyle = target.lit ? '#ddff3f' : '#ff2dbd';
        context.lineWidth = 1.5;
        roundedRect(context, target.x, target.y, target.w, target.h, 4);
        context.fill();
        context.stroke();
        context.fillStyle = target.lit ? '#ddff3f' : '#f7f8ff';
        context.font = '700 8px "Space Grotesk", sans-serif';
        context.fillText(target.label, target.x + 8, target.y + 15);
      });

      bumpersRef.current.forEach((bumper) => {
        const pulse = bumper.pulse;
        const gradient = context.createRadialGradient(bumper.x - 5, bumper.y - 6, 2, bumper.x, bumper.y, bumper.radius + 5);
        gradient.addColorStop(0, pulse > 0 ? '#f7f8ff' : '#ffc3ef');
        gradient.addColorStop(0.32, '#ff2dbd');
        gradient.addColorStop(1, '#3b174e');
        context.save();
        context.shadowColor = '#ff2dbd';
        context.shadowBlur = 12 + pulse * 15;
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(bumper.x, bumper.y, bumper.radius, 0, Math.PI * 2);
        context.fill();
        context.restore();
        context.strokeStyle = '#74d5e8';
        context.lineWidth = 1;
        context.beginPath();
        context.arc(bumper.x, bumper.y, bumper.radius - 6, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = '#f7f8ff';
        context.font = '700 9px "Space Grotesk", sans-serif';
        context.textAlign = 'center';
        context.fillText('J', bumper.x, bumper.y + 3);
        context.textAlign = 'left';
      });

      const leftFlipper = flipperSegment('left', flippersRef.current.left);
      const rightFlipper = flipperSegment('right', flippersRef.current.right);
      [leftFlipper, rightFlipper].forEach((flipper) => {
        context.save();
        context.shadowColor = '#ddff3f';
        context.shadowBlur = 12;
        drawSegment(context, flipper, '#ddff3f', 10);
        context.shadowBlur = 0;
        drawSegment(context, flipper, '#fff4ad', 4);
        context.restore();
      });
      [leftFlipper.a, rightFlipper.a].forEach((pivot) => {
        context.fillStyle = '#ff2dbd';
        context.beginPath();
        context.arc(pivot.x, pivot.y, 8, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = '#f7f8ff';
        context.lineWidth = 1;
        context.stroke();
      });

      const ball = ballRef.current;
      if (phaseRef.current !== 'ready' && phaseRef.current !== 'aiming' || ball.x !== 371 || ball.y !== 676) {
        context.save();
        ball.trail.forEach((point, index) => {
          context.globalAlpha = ((index + 1) / ball.trail.length) * 0.18;
          context.fillStyle = '#74d5e8';
          context.beginPath();
          context.arc(point.x, point.y, 3, 0, Math.PI * 2);
          context.fill();
        });
        context.shadowColor = '#f7f8ff';
        context.shadowBlur = 15;
        context.fillStyle = '#f7f8ff';
        context.beginPath();
        context.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
        context.fill();
        context.restore();
      } else {
        context.fillStyle = '#f7f8ff';
        context.beginPath();
        context.arc(371, 676, BALL_RADIUS, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = 'rgba(5,8,23,.82)';
      context.fillRect(54, 694, 289, 23);
      context.fillStyle = '#74d5e8';
      context.font = '700 8px "Space Grotesk", sans-serif';
      context.fillText('DRAIN // FLIPPERS ARMED BY ARROW KEYS', 68, 709);

      // Aim reticle is deliberately visible before launch, making the control legible.
      if (phaseRef.current === 'ready' || phaseRef.current === 'aiming') {
        const reticleX = 116 + aimRef.current * 190;
        context.strokeStyle = '#ddff3f';
        context.lineWidth = 1.5;
        context.beginPath();
        context.moveTo(reticleX - 10, 90);
        context.lineTo(reticleX + 10, 90);
        context.moveTo(reticleX, 80);
        context.lineTo(reticleX, 100);
        context.stroke();
        context.fillStyle = '#ddff3f';
        context.font = '700 7px "Space Grotesk", sans-serif';
        context.fillText('AIM', reticleX - 9, 72);
      }
    };

    const step = (dt: number) => {
      if (phaseRef.current !== 'playing') return;
      const ball = ballRef.current;
      ball.vy += 620 * dt;
      ball.vx *= Math.pow(0.999, dt * 60);
      ball.vy *= Math.pow(0.9996, dt * 60);
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      ball.trail.push({ x: ball.x, y: ball.y });
      if (ball.trail.length > 9) ball.trail.shift();
      walls.forEach((wall) => collideWithSegment(ball, wall));
      targetsRef.current.forEach((target) => collideWithTarget(ball, target));
      bumpersRef.current.forEach((bumper) => collideWithCircle(ball, bumper));
      collideWithSegment(ball, flipperSegment('left', flippersRef.current.left));
      collideWithSegment(ball, flipperSegment('right', flippersRef.current.right));
      bumpersRef.current.forEach((bumper) => { bumper.pulse = Math.max(0, bumper.pulse - dt * 4); });
      if (ball.y > 734 || (ball.y > 680 && ball.x > 112 && ball.x < 308)) drain();
    };

    const loop = (timestamp: number) => {
      if (!lastFrameRef.current) lastFrameRef.current = timestamp;
      const frameDt = Math.min(0.05, Math.max(0, (timestamp - lastFrameRef.current) / 1000));
      lastFrameRef.current = timestamp;
      const substeps = Math.min(8, Math.max(1, Math.ceil(frameDt / 0.012)));
      for (let index = 0; index < substeps; index += 1) step(frameDt / substeps);
      draw();
      frameCounterRef.current += 1;
      if (frameCounterRef.current % 30 === 0) setFrameTick((tick) => tick + 1);
      animationRef.current = requestAnimationFrame(loop);
    };
    animationRef.current = requestAnimationFrame(loop);
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [updateScore]);

  return (
    <section
      ref={rootRef}
      tabIndex={0}
      className="jason-duval-game"
      data-testid="game-root"
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      aria-label="JASON Duval pinball cabinet"
    >
      <div className="jdg-heading">
        <div>
          <div className="jdg-kicker"><Gamepad2 size={15} aria-hidden="true" /> JASON'S LABS / HIDDEN ARCADE</div>
          <h2>JASON DUVAL <span>PINBALL</span></h2>
          <p>A forensic cabinet with a live physics channel. Every bounce writes its own case file.</p>
        </div>
        <div className="jdg-case-stamp">CASE 001<br /><strong>PUBLIC ENEMY</strong></div>
      </div>

      <div className="jdg-stats" aria-live="polite">
        <div className="jdg-stat"><span>SCORE</span><strong data-testid="score">{score.toLocaleString()}</strong></div>
        <div className="jdg-stat"><span>BEST SCORE</span><strong>{best.toLocaleString()}</strong></div>
        <div className="jdg-stat">
          <span>BALLS</span>
          <strong data-testid="ball-count" aria-label={`${balls} of ${MAX_BALLS} balls remaining`}>
            {Array.from({ length: MAX_BALLS }, (_, index) => <i key={index} className={`jdg-ball-indicator ${index < balls ? 'jdg-ball-indicator-live' : ''}`} aria-hidden="true" />)}
          </strong>
        </div>
      </div>

      <div className="jdg-playfield-wrap">
        <div className="jdg-canvas-frame">
          <canvas
            ref={canvasRef}
            className="jdg-canvas"
            data-testid="game-canvas"
            aria-label="Playable JASON Duval pinball board"
            onPointerDown={beginAim}
            onPointerMove={moveAim}
            onPointerUp={endAim}
            onPointerCancel={endAim}
          />
          <div className="jdg-live-tag"><span /> LIVE PHYSICS</div>
        </div>

        <aside className="jdg-controls" aria-label="Pinball launch controls">
          <div className="jdg-instruction">
            <span className="jdg-control-index">01</span>
            <div><strong>PULL TO POWER</strong><small>Drag down. Release to launch.</small></div>
          </div>
          <div
            className="jdg-power-meter"
            data-testid="power-meter"
            role="slider"
            aria-label="Launch power"
            aria-valuemin={20}
            aria-valuemax={100}
            aria-valuenow={Math.round(power * 100)}
            tabIndex={0}
            onPointerDown={beginAim}
            onPointerMove={moveAim}
            onPointerUp={endAim}
            onPointerCancel={endAim}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
              event.preventDefault();
              event.stopPropagation();
              setPowerValue(powerRef.current + (event.key === 'ArrowUp' ? 0.06 : -0.06));
            }}
          >
            <div className="jdg-power-fill" style={{ height: `${power * 100}%` }} />
            <div className="jdg-power-notch" style={{ bottom: `${power * 100}%` }}><Zap size={13} aria-hidden="true" /></div>
            <span className="jdg-meter-low">LOW</span><span className="jdg-meter-max">MAX</span>
          </div>

          <div className="jdg-instruction jdg-aim-instruction">
            <span className="jdg-control-index">02</span>
            <div><strong>DRAG TO AIM</strong><small>Left / right sets the launch line.</small></div>
          </div>
          <label className="jdg-aim-control" data-testid="aim-control">
            <span><Crosshair size={14} aria-hidden="true" /> LAUNCH VECTOR</span>
            <input
              type="range"
              min="6"
              max="94"
              value={Math.round(aim * 100)}
              aria-label="Launch aim"
              onChange={(event) => setAimValue(Number(event.target.value) / 100)}
            />
            <div className="jdg-aim-labels"><span>LEFT</span><b>{Math.round(aim * 100)}%</b><span>RIGHT</span></div>
          </label>

          <button type="button" className="jdg-launch-button" data-testid="button-launch" onClick={launch} disabled={phase === 'playing' || phase === 'over'}>
            <Target size={17} aria-hidden="true" /> {phase === 'aiming' ? 'RELEASE TO LAUNCH' : 'LAUNCH BALL'}
          </button>
          <button type="button" className="jdg-reset-button" data-testid="button-reset" onClick={resetGame}>
            <RotateCcw size={14} aria-hidden="true" /> NEW CASE FILE
          </button>
          <div className="jdg-key-hint">SPACE LAUNCHES <span>/</span> ARROWS AIM / FLIP</div>
        </aside>
      </div>

      <div className={`jdg-status jdg-status-${phase}`} data-testid="game-status">
        <span className="jdg-status-light" /> {status}
        <em>{frameTick % 2 === 0 ? 'SYNC' : 'SYNC.'}</em>
      </div>
      <p className="jdg-accessibility-note">Keyboard ready: focus the cabinet, use ArrowLeft / ArrowRight to aim, and Space to launch. During play, the arrows fire the flippers.</p>
    </section>
  );
}