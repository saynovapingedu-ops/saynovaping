import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import PageHeader from '../components/PageHeader';
import RunnerGame from '../components/minigames/RunnerGame';
import CatchGame from '../components/minigames/CatchGame';
import ShootMythGame from '../components/minigames/ShootMythGame';
import QuickFireGame from '../components/minigames/QuickFireGame';
import FlappyGame from '../components/minigames/FlappyGame';
import LaneRunGame from '../components/minigames/LaneRunGame';
import SnakeGame from '../components/minigames/SnakeGame';
import MazeGame from '../components/minigames/MazeGame';
import JumpUpGame from '../components/minigames/JumpUpGame';
import MemoryMatch from '../components/minigames/MemoryMatch';
import GameErrorBoundary from '../components/minigames/GameErrorBoundary';
import { usePlayerStore } from '../store/playerStore';
import { sfx } from '../lib/sound';
import type { MemoryPair } from '../types';

// ============================================================================
//  Arcade — โซนเกมสนุก (Modern Game Hub) เล่นซ้ำได้ เก็บสถิติ + เหรียญ
// ============================================================================

type GameId =
  | 'shoot-myth' | 'quick-fire' | 'memory-match'
  | 'runner' | 'flappy' | 'lane-run' | 'jump-up'
  | 'snake' | 'catch-lungs' | 'maze';

type CategoryFilter = 'all' | 'edu' | 'action';

interface GameMeta {
  id: GameId;
  emoji: string;
  title: string;
  desc: string;
  category: 'edu' | 'action';
  tag: string;
  gradient: string;
  badgeCls: string;
}

const ARCADE_BEST_KEY = 'hd_arcade_best_v1';

function loadBestScores(): Partial<Record<GameId, number>> {
  try {
    const raw = localStorage.getItem(ARCADE_BEST_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

const ARCADE_MEMORY_PAIRS: MemoryPair[] = [
  { a: '💨 ไอระเหยบุหรี่ไฟฟ้า', b: '🧪 มีสารพิษโลหะหนัก & นิโคติน' },
  { a: '🍓 กลิ่นผลไม้หอมหวาน', b: '🎭 กลลวงการตลาดดึงดูดวัยรุ่น' },
  { a: '🧠 สมองวัยรุ่น', b: '⚠️ นิโคตินทำลายสมาธิและความจำ' },
  { a: '🫁 ปอดอักเสบ (EVALI)', b: '🚨 อันตรายเฉียบพลันถึงชีวิต' },
  { a: '⚖️ กฎหมายไทย', b: '🚫 ห้ามนำเข้าและจำหน่ายเด็ดขาด' },
  { a: '🛡️ ทักษะปฏิเสธ', b: '💬 ปฏิเสธสุภาพ ชัดเจน และเดินเลี่ยง' },
];

const GAMES: GameMeta[] = [
  {
    id: 'shoot-myth',
    emoji: '🎯',
    title: 'ยิงจับเท็จ',
    desc: 'แตะคำโฆษณาหลอกลวงให้ไว เว้นข้อมูลจริง',
    category: 'edu',
    tag: 'ความรู้',
    gradient: 'from-rose-500 to-pink-600',
    badgeCls: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  {
    id: 'quick-fire',
    emoji: '⚡',
    title: 'ตอบเร็วจับเวลา',
    desc: 'ตัดสินข่าวจริง/เท็จรัวๆ แข่งกับเวลา',
    category: 'edu',
    tag: 'ความรู้',
    gradient: 'from-amber-400 to-orange-500',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  {
    id: 'memory-match',
    emoji: '🃏',
    title: 'จับคู่พิชิตบุหรี่',
    desc: 'พลิกการ์ดจับคู่ความจริง ป้องกันภัยใกล้ตัว',
    category: 'edu',
    tag: 'ฝึกสมอง',
    gradient: 'from-violet-500 to-purple-600',
    badgeCls: 'bg-violet-50 text-violet-700 border-violet-200',
  },
  {
    id: 'flappy',
    emoji: '🐦',
    title: 'บินหลบท่อบุหรี่',
    desc: 'แตะจังหวะดีๆ บินฝ่าด่านท่อควันพิษ',
    category: 'action',
    tag: 'แอ็กชัน',
    gradient: 'from-sky-400 to-blue-600',
    badgeCls: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  {
    id: 'runner',
    emoji: '🏃',
    title: 'วิ่งหนีบุหรี่ไฟฟ้า',
    desc: 'กระโดดหลบสิ่งกีดขวาง เก็บเหรียญสปีดรัน',
    category: 'action',
    tag: 'แอ็กชัน',
    gradient: 'from-emerald-500 to-teal-600',
    badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  {
    id: 'lane-run',
    emoji: '🛹',
    title: 'สเก็ต 3 เลน',
    desc: 'ปัดซ้าย-ขวา เก็บน้ำสะอาด หลบบุหรี่',
    category: 'action',
    tag: 'แอ็กชัน',
    gradient: 'from-cyan-500 to-sky-600',
    badgeCls: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  },
  {
    id: 'jump-up',
    emoji: '⬆️',
    title: 'กระโดดสะสมสุขภาพ',
    desc: 'เด้งขึ้นแพลตฟอร์มไต่ความสูงทำลายสถิติ',
    category: 'action',
    tag: 'แอ็กชัน',
    gradient: 'from-indigo-500 to-blue-600',
    badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  {
    id: 'snake',
    emoji: '🐍',
    title: 'งูกินของดี',
    desc: 'บังคับงูกินผลไม้-น้ำดื่ม เลี่ยงสิ่งอันตราย',
    category: 'action',
    tag: 'คลาสสิก',
    gradient: 'from-lime-500 to-emerald-600',
    badgeCls: 'bg-lime-50 text-lime-800 border-lime-200',
  },
  {
    id: 'catch-lungs',
    emoji: '🫁',
    title: 'ปอดสะอาด',
    desc: 'รับอากาศบริสุทธิ์ หลบควันพิษที่ตกลงมา',
    category: 'action',
    tag: 'แอ็กชัน',
    gradient: 'from-teal-400 to-cyan-600',
    badgeCls: 'bg-teal-50 text-teal-700 border-teal-200',
  },
  {
    id: 'maze',
    emoji: '🧩',
    title: 'เขาวงกตหนีควัน',
    desc: 'หาทางออกสู่ประตูปลอดภัย หลายด่านท้าทาย',
    category: 'action',
    tag: 'ฝึกสมอง',
    gradient: 'from-fuchsia-500 to-pink-600',
    badgeCls: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200',
  },
];

export default function Arcade() {
  const [active, setActive] = useState<GameId | null>(null);
  const [filter, setFilter] = useState<CategoryFilter>('all');
  const [bestScores, setBestScores] = useState<Partial<Record<GameId, number>>>(() => loadBestScores());
  const addCoins = usePlayerStore(s => s.addCoins);
  const coins = usePlayerStore(s => s.coins);

  const saveScore = (gameId: GameId, score: number) => {
    setBestScores((prev) => {
      const currentBest = prev[gameId] ?? 0;
      if (score <= currentBest) return prev;
      const next = { ...prev, [gameId]: score };
      try {
        localStorage.setItem(ARCADE_BEST_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  // เล่นจบรอบ → บันทึกสถิติสูงสุด + ให้เหรียญเป็นกำลังใจ
  const handleGameEnd = (gameId: GameId, _success: boolean, score: number) => {
    if (score > 0) saveScore(gameId, score);
    const reward = Math.min(10, Math.max(score > 0 ? 1 : 0, Math.floor(score / 3)));
    if (reward > 0) addCoins(reward);
  };

  const filteredGames = useMemo(() => {
    if (filter === 'all') return GAMES;
    return GAMES.filter((g) => g.category === filter);
  }, [filter]);

  const totalBestSum = useMemo(
    () => Object.values(bestScores).reduce((sum, val) => sum + (val || 0), 0),
    [bestScores]
  );

  const playRandomGame = () => {
    sfx.click();
    const pick = GAMES[Math.floor(Math.random() * GAMES.length)];
    setActive(pick.id);
  };

  if (active) {
    const meta = GAMES.find(g => g.id === active)!;
    return (
      <div className="min-h-screen bg-[#F6F8FC]">
        <PageHeader title={`${meta.emoji} ${meta.title}`} subtitle="โหมดอาร์เคด" onBack={() => { sfx.click(); setActive(null); }} />
        <main className="max-w-md md:max-w-2xl mx-auto p-4">
          <GameErrorBoundary gameName={meta.title} onReset={() => setActive(null)}>
            {active === 'runner' && <RunnerGame onComplete={(ok, sc) => handleGameEnd('runner', ok, sc)} />}
            {active === 'catch-lungs' && <CatchGame onComplete={(ok, sc) => handleGameEnd('catch-lungs', ok, sc)} />}
            {active === 'shoot-myth' && <ShootMythGame onComplete={(ok, sc) => handleGameEnd('shoot-myth', ok, sc)} />}
            {active === 'quick-fire' && <QuickFireGame onComplete={(ok, sc) => handleGameEnd('quick-fire', ok, sc)} />}
            {active === 'flappy' && <FlappyGame onComplete={(ok, sc) => handleGameEnd('flappy', ok, sc)} />}
            {active === 'lane-run' && <LaneRunGame onComplete={(ok, sc) => handleGameEnd('lane-run', ok, sc)} />}
            {active === 'snake' && <SnakeGame onComplete={(ok, sc) => handleGameEnd('snake', ok, sc)} />}
            {active === 'maze' && <MazeGame onComplete={(ok, sc) => handleGameEnd('maze', ok, sc)} />}
            {active === 'jump-up' && <JumpUpGame onComplete={(ok, sc) => handleGameEnd('jump-up', ok, sc)} />}
            {active === 'memory-match' && (
              <MemoryMatch
                title="🃏 จับคู่พิชิตบุหรี่ไฟฟ้า"
                pairs={ARCADE_MEMORY_PAIRS}
                onComplete={(ok) => {
                  handleGameEnd('memory-match', ok, ok ? 10 : 3);
                  setActive(null);
                }}
              />
            )}
          </GameErrorBoundary>
          <p className="text-[11px] text-slate-500 text-center mt-3">
            เล่นได้ไม่จำกัด · ทำคะแนนสูง เพื่อรับเหรียญโบนัส 🪙 (สถิติสูงสุดของคุณ: <b>{bestScores[active] ?? 0}</b>)
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen pb-12 bg-[#F6F8FC]">
      <PageHeader title="🎮 โซนเกมสนุก" subtitle="เล่นพักสมอง สะสมเหรียญ & ทำลายสถิติ" backTo="/" />

      <main className="max-w-md md:max-w-2xl mx-auto px-4 pt-4 space-y-4">
        {/* Hero Game Hub Banner */}
        <div className="bg-gradient-to-br from-violet-600 via-indigo-600 to-sky-500 rounded-3xl p-5 text-white shadow-md border border-white/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[10px] font-extrabold uppercase tracking-wider">
              🕹️ SayNo Game Arcade ({GAMES.length} เกม)
            </span>
            <h2 className="font-display font-black text-lg sm:text-xl leading-snug">
              ท้าทายความไว & พิชิตสถิติใหม่!
            </h2>
            <div className="flex items-center gap-3 text-xs text-white/90 pt-0.5">
              <span>🪙 เหรียญสะสม: <b className="font-mono text-amber-300">{coins.toLocaleString()}</b></span>
              <span>·</span>
              <span>🏆 แต้มสถิติรวม: <b className="font-mono text-white">{totalBestSum.toLocaleString()}</b></span>
            </div>
          </div>

          <button
            type="button"
            onClick={playRandomGame}
            className="px-4 py-2.5 rounded-2xl bg-white text-indigo-700 hover:bg-indigo-50 font-display font-black text-xs shadow-sm active:scale-95 transition-all flex items-center justify-center gap-1.5 flex-shrink-0"
          >
            <span>🎲</span>
            <span>สุ่มเกมเล่นเลย!</span>
          </button>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
          {[
            { id: 'all', label: `🎮 ทั้งหมด (${GAMES.length})` },
            { id: 'edu', label: `🧠 ความรู้ & ไหวพริบ (${GAMES.filter(g => g.category === 'edu').length})` },
            { id: 'action', label: `⚡ แอ็กชัน & ฝึกทักษะ (${GAMES.filter(g => g.category === 'action').length})` },
          ].map((c) => {
            const activeTab = filter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  sfx.click();
                  setFilter(c.id as CategoryFilter);
                }}
                className={`px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap transition-all border ${
                  activeTab
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50'
                }`}
              >
                {c.label}
              </button>
            );
          })}
        </div>

        {/* Game Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filteredGames.map((g, i) => {
            const best = bestScores[g.id] ?? 0;
            return (
              <motion.button
                key={g.id}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.03 }}
                onClick={() => { sfx.click(); setActive(g.id); }}
                className="bg-white rounded-3xl p-4 border border-slate-200/80 shadow-sm hover:border-indigo-300 hover:shadow-md active:scale-[0.98] transition-all text-left flex flex-col justify-between gap-3 group"
              >
                <div className="flex items-start justify-between gap-2.5 w-full">
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${g.gradient} text-white flex items-center justify-center text-2xl shadow-sm flex-shrink-0 group-hover:scale-105 transition-transform`}>
                    {g.emoji}
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${g.badgeCls}`}>
                      {g.tag}
                    </span>
                    {best > 0 && (
                      <span className="text-[10px] font-mono font-bold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/70">
                        🏆 {best}
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="font-display font-extrabold text-slate-900 text-sm sm:text-base leading-tight">
                    {g.title}
                  </p>
                  <p className="text-xs text-slate-500 leading-snug line-clamp-2">
                    {g.desc}
                  </p>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between w-full text-xs">
                  <span className="text-[11px] text-slate-400 font-medium">
                    {best > 0 ? `สถิติสูงสุด ${best} แต้ม` : 'ยังไม่มีสถิติ'}
                  </span>
                  <span className="px-3 py-1 rounded-xl bg-indigo-50 group-hover:bg-indigo-600 text-indigo-700 group-hover:text-white font-bold transition-colors">
                    เล่นเลย →
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </main>
    </div>
  );
}
