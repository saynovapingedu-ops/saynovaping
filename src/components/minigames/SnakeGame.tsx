import { useEffect, useRef, useState, useCallback } from 'react';
import { sfx, vibrate } from '../../lib/sound';
import { DPad } from './GamePad';

// ============================================================================
//  SnakeGame — "งูกินของดี" บังคับงูกิน 💧🍎 เลี่ยง 🚬 (คลาสสิก)
// ============================================================================

interface Props {
  goalScore?: number;
  onComplete?: (success: boolean, score: number) => void;
}

const CELL = 20;
const COLS = 16;
const ROWS = 15;
const W = COLS * CELL;
const H = ROWS * CELL;

type Pt = { x: number; y: number };

export default function SnakeGame({ goalScore, onComplete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');
  const [score, setScore] = useState(0);

  const snake = useRef<Pt[]>([{ x: 8, y: 7 }]);
  const dir = useRef<Pt>({ x: 1, y: 0 });
  const nextDir = useRef<Pt>({ x: 1, y: 0 });
  const food = useRef<Pt>({ x: 12, y: 7 });
  const bad = useRef<Pt>({ x: 4, y: 4 });
  const scoreRef = useRef(0);
  const stepRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const seed = useRef(1);
  const phaseRef = useRef<'ready' | 'playing' | 'over'>('ready');

  const setPhaseBoth = (p: 'ready' | 'playing' | 'over') => { phaseRef.current = p; setPhase(p); };

  const rnd = () => { seed.current = (seed.current * 9301 + 49297) % 233280; return seed.current / 233280; };
  const randCell = (exclude: Pt[] = []): Pt => {
    for (let i = 0; i < 60; i++) {
      const p = { x: Math.floor(rnd() * COLS), y: Math.floor(rnd() * ROWS) };
      if (!exclude.some(e => e.x === p.x && e.y === p.y)) return p;
    }
    return { x: Math.floor(rnd() * COLS), y: Math.floor(rnd() * ROWS) };
  };

  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext('2d'); if (!ctx) return;
    // Modern dark slate arcade arena
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, W, H);
    // Subtle neon grid
    ctx.strokeStyle = 'rgba(148,163,184,0.08)'; ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H); ctx.stroke(); }
    for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL); ctx.stroke(); }
    // Glowing halos for food & bad item
    ctx.fillStyle = 'rgba(56,189,248,0.22)';
    ctx.beginPath(); ctx.arc(food.current.x * CELL + CELL / 2, food.current.y * CELL + CELL / 2, CELL * 0.48, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(239,68,68,0.22)';
    ctx.beginPath(); ctx.arc(bad.current.x * CELL + CELL / 2, bad.current.y * CELL + CELL / 2, CELL * 0.48, 0, Math.PI * 2); ctx.fill();
    // อาหาร 💧 / อันตราย 🚬
    ctx.fillStyle = '#0F172A';
    ctx.font = '15px serif'; ctx.textBaseline = 'top';
    ctx.fillText('💧', food.current.x * CELL + 2, food.current.y * CELL + 2);
    ctx.fillText('🚬', bad.current.x * CELL + 2, bad.current.y * CELL + 2);
    // งู — บล็อกโค้งมนสีเขียวมรกตสดใส
    snake.current.forEach((s, i) => {
      ctx.fillStyle = i === 0 ? '#34D399' : '#10B981';
      ctx.beginPath();
      ctx.roundRect(s.x * CELL + 1.5, s.y * CELL + 1.5, CELL - 3, CELL - 3, i === 0 ? 6 : 4);
      ctx.fill();
    });
    // ตาบนหัวงู
    const head = snake.current[0];
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(head.x * CELL + CELL - 6, head.y * CELL + 6, 2, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const over = () => {
    if (stepRef.current) clearInterval(stepRef.current);
    setPhaseBoth('over');
    const won = goalScore ? scoreRef.current >= goalScore : true;
    if (won && goalScore) sfx.victory(); else { sfx.wrong(); vibrate(60); }
    if (!goalScore || won) onComplete?.(won, scoreRef.current);
  };

  const step = () => {
    dir.current = nextDir.current;
    const head = snake.current[0];
    const nx = head.x + dir.current.x;
    const ny = head.y + dir.current.y;
    if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) return over();
    if (snake.current.some(s => s.x === nx && s.y === ny)) return over();
    if (nx === bad.current.x && ny === bad.current.y) return over();

    const newSnake = [{ x: nx, y: ny }, ...snake.current];
    if (nx === food.current.x && ny === food.current.y) {
      scoreRef.current += 1; setScore(scoreRef.current); sfx.correct(); vibrate(10);
      food.current = randCell(newSnake);
      bad.current = randCell([...newSnake, food.current]);
      if (goalScore && scoreRef.current >= goalScore) { snake.current = newSnake; draw(); return over(); }
    } else {
      newSnake.pop();
    }
    snake.current = newSnake;
    draw();
  };

  const start = () => {
    snake.current = [{ x: 8, y: 7 }]; dir.current = { x: 1, y: 0 }; nextDir.current = { x: 1, y: 0 };
    seed.current = (Date.now() % 233279) + 1;
    food.current = { x: 12, y: 7 }; bad.current = { x: 4, y: 4 }; scoreRef.current = 0; setScore(0);
    setPhaseBoth('playing');
    if (stepRef.current) clearInterval(stepRef.current);
    stepRef.current = setInterval(step, 150);
    draw();
  };

  const turn = useCallback((d: Pt) => {
    if (phaseRef.current !== 'playing') return;
    if (d.x === -dir.current.x && d.y === -dir.current.y) return; // กันถอยหลัง
    nextDir.current = d;
  }, []);

  useEffect(() => { draw(); return () => { if (stepRef.current) clearInterval(stepRef.current); }; }, [draw]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing') return;
      if (e.code === 'ArrowUp') { e.preventDefault(); turn({ x: 0, y: -1 }); }
      else if (e.code === 'ArrowDown') { e.preventDefault(); turn({ x: 0, y: 1 }); }
      else if (e.code === 'ArrowLeft') { e.preventDefault(); turn({ x: -1, y: 0 }); }
      else if (e.code === 'ArrowRight') { e.preventDefault(); turn({ x: 1, y: 0 }); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [turn]);

  return (
    <div className="select-none">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-bold text-detective-700">🐍 งูกินของดี {goalScore ? `(เป้า ${goalScore})` : ''}</p>
        <p className="text-sm font-bold text-warning-600 tabular-nums">กิน 💧 {score}</p>
      </div>
      <div
        className="relative w-full max-w-[360px] mx-auto rounded-[24px] overflow-hidden shadow-clay bg-[#0F172A]"
        style={{ aspectRatio: `${W} / ${H}` }}
      >
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block" style={{ touchAction: 'none' }} />
        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 backdrop-blur-[1px] text-center px-4">
            <p className="text-2xl mb-1">{phase === 'over' ? (goalScore && scoreRef.current >= goalScore ? '🏆 ผ่าน!' : '💥 จบเกม!') : '🐍'}</p>
            <p className="font-display font-bold text-detective-800">{phase === 'over' ? `กินของดี ${score} ชิ้น` : 'กดปุ่มทิศทางให้งูกิน 💧 เลี่ยง 🚬'}</p>
            <button onClick={(e) => { e.stopPropagation(); start(); }} className="btn-primary mt-3 px-6">{phase === 'over' ? 'เล่นอีกครั้ง 🔄' : 'เริ่ม! ▶'}</button>
            {phase === 'over' && goalScore && scoreRef.current < goalScore && (
              <button onClick={(e) => { e.stopPropagation(); onComplete?.(false, scoreRef.current); }} className="text-xs text-slate-500 underline mt-2">
                ข้ามด่านมินิเกมนี้ →
              </button>
            )}
          </div>
        )}
      </div>
      <DPad
        onUp={() => turn({ x: 0, y: -1 })}
        onDown={() => turn({ x: 0, y: 1 })}
        onLeft={() => turn({ x: -1, y: 0 })}
        onRight={() => turn({ x: 1, y: 0 })}
        disabled={phase !== 'playing'}
      />
    </div>
  );
}
