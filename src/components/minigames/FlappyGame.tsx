import { useEffect, useRef, useState, useCallback } from 'react';
import { sfx, vibrate } from '../../lib/sound';

// ============================================================================
//  FlappyGame — "บินหลบท่อบุหรี่" แตะให้บินหลบช่องว่างระหว่างท่อ
// ============================================================================

interface Props {
  goalScore?: number;
  onComplete?: (success: boolean, score: number) => void;
}

const W = 400;
const H = 300;
const GAP = 135;
const PIPE_W = 46;
const BIRD_X = 90;
const BIRD_R = 14;

interface Pipe { x: number; gapY: number; passed?: boolean; }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; }

export default function FlappyGame({ goalScore, onComplete }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<'ready' | 'playing' | 'over'>('ready');
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);

  const birdY = useRef(H / 2);
  const vy = useRef(0);
  const pipes = useRef<Pipe[]>([]);
  const particles = useRef<Particle[]>([]);
  const cloudX = useRef(0);
  const scoreRef = useRef(0);
  const spawnT = useRef(0);
  const rafRef = useRef<number | null>(null);
  const lastTs = useRef(0);
  const phaseRef = useRef<'ready' | 'playing' | 'over'>('ready');

  const setPhaseBoth = (p: 'ready' | 'playing' | 'over') => { phaseRef.current = p; setPhase(p); };

  const flap = useCallback(() => {
    if (phaseRef.current === 'playing') {
      vy.current = -6;
      sfx.click();
      vibrate(8);
      for (let i = 0; i < 4; i++) {
        particles.current.push({
          x: BIRD_X - 10,
          y: birdY.current + 6,
          vx: -1.5 - Math.random() * 1.5,
          vy: (Math.random() - 0.5) * 2,
          life: 18,
          color: '#FFFFFF',
        });
      }
    }
  }, []);

  const reset = () => {
    birdY.current = H / 2;
    vy.current = 0;
    pipes.current = [];
    particles.current = [];
    scoreRef.current = 0;
    spawnT.current = 0;
    lastTs.current = 0;
    setScore(0);
  };
  const start = () => { reset(); setPhaseBoth('playing'); };
  const over = () => {
    setPhaseBoth('over');
    setBest(b => Math.max(b, scoreRef.current));
    const won = goalScore ? scoreRef.current >= goalScore : true;
    if (won && goalScore) sfx.victory(); else { sfx.wrong(); vibrate(60); }
    if (!goalScore || won) onComplete?.(won, scoreRef.current);
  };

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d'); if (!ctx) return;

    const loop = (ts: number) => {
      rafRef.current = requestAnimationFrame(loop);
      if (phaseRef.current === 'playing') {
        const dt = lastTs.current ? Math.min((ts - lastTs.current) / 16.67, 2.5) : 1;
        lastTs.current = ts;
        vy.current += 0.34 * dt;
        if (vy.current > 7) vy.current = 7;
        birdY.current += vy.current * dt;

        spawnT.current -= dt;
        if (spawnT.current <= 0) { pipes.current.push({ x: W + 10, gapY: 50 + (scoreRef.current * 37) % (H - GAP - 90) }); spawnT.current = 110; }

        for (const p of pipes.current) {
          p.x -= 2.1 * dt;
          if (!p.passed && p.x + PIPE_W < BIRD_X) {
            p.passed = true;
            scoreRef.current += 1;
            setScore(scoreRef.current);
            sfx.correct();
            for (let i = 0; i < 8; i++) {
              particles.current.push({
                x: BIRD_X,
                y: birdY.current,
                vx: (Math.random() - 0.5) * 4,
                vy: (Math.random() - 0.5) * 4,
                life: 22,
                color: i % 2 === 0 ? '#FBBF24' : '#34D399',
              });
            }
            if (goalScore && scoreRef.current >= goalScore) { over(); return; }
          }
          // collision
          if (BIRD_X + BIRD_R > p.x && BIRD_X - BIRD_R < p.x + PIPE_W &&
              (birdY.current - BIRD_R < p.gapY || birdY.current + BIRD_R > p.gapY + GAP)) { over(); return; }
        }
        pipes.current = pipes.current.filter(p => p.x > -PIPE_W - 10);
        if (birdY.current > H - 22 || birdY.current < 0) { over(); return; }
        cloudX.current = (cloudX.current - 0.5 * dt) % W;
      }

      // Update particles
      particles.current = particles.current
        .map(pt => ({ ...pt, x: pt.x + pt.vx, y: pt.y + pt.vy, life: pt.life - 1 }))
        .filter(pt => pt.life > 0);

      // Draw Sky Gradient
      ctx.clearRect(0, 0, W, H);
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#38BDF8');
      sky.addColorStop(0.75, '#BAE6FD');
      sky.addColorStop(1, '#E0F2FE');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Drifting Clouds
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      for (let i = 0; i < 3; i++) {
        const cx = ((cloudX.current + i * 160 + W) % (W + 80)) - 40;
        const cy = 40 + (i % 2) * 35;
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, Math.PI * 2);
        ctx.arc(cx + 14, cy - 5, 20, 0, Math.PI * 2);
        ctx.arc(cx + 30, cy, 15, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3D Shaded Pipes with Metallic Caps
      for (const p of pipes.current) {
        const pipeGrad = ctx.createLinearGradient(p.x, 0, p.x + PIPE_W, 0);
        pipeGrad.addColorStop(0, '#6D28D9');
        pipeGrad.addColorStop(0.4, '#8B5CF6');
        pipeGrad.addColorStop(1, '#4C1D95');
        ctx.fillStyle = pipeGrad;

        // Top pipe + cap
        if (p.gapY > 0) {
          ctx.fillRect(p.x, 0, PIPE_W, p.gapY);
          ctx.fillStyle = '#5B21B6';
          ctx.fillRect(p.x - 3, p.gapY - 14, PIPE_W + 6, 14);
        }
        // Bottom pipe + cap
        const botY = p.gapY + GAP;
        ctx.fillStyle = pipeGrad;
        ctx.fillRect(p.x, botY, PIPE_W, H - botY - 18);
        ctx.fillStyle = '#5B21B6';
        ctx.fillRect(p.x - 3, botY, PIPE_W + 6, 14);

        // Warning icon on pipe
        ctx.font = '18px serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🚬', p.x + PIPE_W / 2, botY + 32);
      }

      // Rolling Green Ground Strip
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(0, H - 18, W, 6);
      ctx.fillStyle = '#15803D';
      ctx.fillRect(0, H - 12, W, 12);

      // Sparkle Particles
      for (const pt of particles.current) {
        ctx.globalAlpha = Math.max(0, pt.life / 22);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Tilting Detective Flyer
      ctx.save();
      ctx.translate(BIRD_X, birdY.current);
      ctx.rotate(Math.max(-0.45, Math.min(0.6, vy.current * 0.08)));
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(0, 0, BIRD_R + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = '24px serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🕵️', 0, 1);
      ctx.restore();
      ctx.textAlign = 'left';
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [goalScore]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp') {
        e.preventDefault();
        if (phaseRef.current === 'playing') flap(); else start();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [flap]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="select-none">
      <div className="flex items-center justify-between mb-2">
        <p className="text-sm font-bold text-detective-700">🐦 บินหลบท่อบุหรี่ {goalScore ? `(เป้า ${goalScore})` : ''}</p>
        <p className="text-sm font-bold text-warning-600 tabular-nums">ผ่าน {score}</p>
      </div>
      <div
        className="relative w-full max-w-[440px] mx-auto rounded-[24px] overflow-hidden shadow-clay bg-[#BAE6FD] cursor-pointer"
        style={{ aspectRatio: `${W} / ${H}` }}
        onPointerDown={() => { if (phase === 'playing') flap(); else start(); }}
      >
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block" style={{ touchAction: 'none' }} />
        {phase !== 'playing' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/80 backdrop-blur-[1px] text-center px-4">
            <p className="text-2xl mb-1">{phase === 'over' ? (goalScore && scoreRef.current >= goalScore ? '🏆 ผ่าน!' : '💥 ชน!') : '🐦'}</p>
            <p className="font-display font-bold text-detective-800">{phase === 'over' ? `ผ่าน ${score} ท่อ · สถิติ ${best}` : 'แตะให้บินหลบท่อ 🚬'}</p>
            <button onClick={(e) => { e.stopPropagation(); start(); }} className="btn-primary mt-3 px-6">{phase === 'over' ? 'เล่นอีกครั้ง 🔄' : 'เริ่ม! ▶'}</button>
            {phase === 'over' && goalScore && scoreRef.current < goalScore && (
              <button onClick={(e) => { e.stopPropagation(); onComplete?.(false, scoreRef.current); }} className="text-xs text-slate-500 underline mt-2">
                ข้ามด่านมินิเกมนี้ →
              </button>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        onPointerDown={(e) => { e.preventDefault(); if (phase === 'playing') flap(); else start(); }}
        className="mt-3 w-full max-w-[360px] mx-auto block py-3.5 rounded-[18px] bg-detective-500 text-white font-bold text-lg shadow-clay-blue active:shadow-clay-pressed active:translate-y-px select-none touch-none"
      >
        🐦 ตีปีกบิน
      </button>
    </div>
  );
}
