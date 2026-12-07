import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { HudSnapshot } from '../../main.js';
import {
  calculateScore,
  formatContactZone,
  GAME_MODES,
  getBestForMode,
} from '../game/rules';
import {
  GameMode,
  GamePhase,
  GameSettings,
  GameStats,
  RunSummary,
} from '../game/types';
import { FootIcon } from './TitleEmblem';

interface GameHudProps {
  phase: GamePhase;
  hud: HudSnapshot;
  settings: GameSettings;
  stats: GameStats;
  runSummary: RunSummary | null;
  onPause: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onToggleMute: () => void;
  onCycleCamera: () => void;
  onKick: (side: 'left' | 'right' | 'head') => void;
  onTouchMove: (x: number, z: number) => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  phase,
  hud,
  settings,
  stats,
  runSummary,
  onPause,
  onResume,
  onRestart,
  onReturnTitle,
  onToggleMute,
  onCycleCamera,
  onKick,
  onTouchMove,
}) => {
  const [isTouchViewport, setIsTouchViewport] = useState(false);

  useEffect(() => {
    const update = () => {
      const hasTouch =
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 900;
      setIsTouchViewport(hasTouch);
    };
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const showPad =
    settings.showMobilePad === 'always' ||
    (settings.showMobilePad === 'auto' && isTouchViewport);

  const isAz = settings.language === 'az';
  const modeMeta = GAME_MODES.find((m) => m.id === hud.mode) ?? GAME_MODES[0];
  const bestForMode = getBestForMode(stats, hud.mode);
  const liveScore = calculateScore(hud.touches, hud.mode, hud.maxHeight);

  return (
    <div className="rj-hud-layer">
      {/* Active Playing HUD */}
      {phase === 'playing' && (
        <>
          {/* Responsive Top Bar: Score Cluster (Left) + Utility Icons (Right) */}
          <div className="fixed inset-x-0 top-0 p-3 sm:p-6 flex items-start justify-between gap-2 pointer-events-none">
            <div className="rj-hud-chip rounded-xl px-3 py-2 sm:px-4 sm:py-2.5 flex items-center gap-2.5 sm:gap-4 min-w-0">
              <div className="shrink-0">
                <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-widest text-slate-300">
                  {isAz ? 'Toxunuş' : 'Touches'}
                </div>
                <div
                  data-testid="hud-touches"
                  className="rj-font-display text-3xl sm:text-5xl font-extrabold leading-none text-[#d9f94e] rj-tabular"
                >
                  {hud.touches}
                </div>
              </div>

              <div className="h-8 sm:h-10 w-px bg-white/15 shrink-0" aria-hidden="true" />

              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] sm:text-xs font-semibold text-white truncate max-w-[115px] sm:max-w-none">
                  {isAz ? modeMeta.titleAz : modeMeta.titleEn}
                </div>
                <div className="text-[11px] sm:text-xs text-slate-300 rj-tabular flex items-center gap-1.5 whitespace-nowrap">
                  <span>
                    {isAz ? 'Rek' : 'Best'}: {bestForMode}
                  </span>
                  {hud.mode === GameMode.HIGH_SCORE && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#d9f94e] font-bold">
                        {liveScore} ({hud.comboMultiplier}x)
                      </span>
                    </>
                  )}
                  {hud.mode === GameMode.TIME_CHALLENGE && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-300 font-bold rj-font-mono">
                        {hud.timeRemainingSec}s
                      </span>
                    </>
                  )}
                </div>
                <div className="text-[10px] sm:text-[11px] text-emerald-300 font-medium truncate">
                  {formatContactZone(hud.lastContactZone, settings.language)}
                </div>
              </div>
            </div>

            <div className="rj-hud-interactive flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                tabIndex={-1}
                aria-label={isAz ? 'Kamera [C]' : 'Camera [C]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleCamera();
                }}
                className="rj-hud-chip w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-slate-100 hover:border-[#d9f94e]/60 cursor-pointer"
              >
                <Camera className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={isAz ? 'Səs [M]' : 'Mute [M]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleMute();
                }}
                className="rj-hud-chip w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-slate-100 hover:border-[#d9f94e]/60 cursor-pointer"
              >
                {settings.soundEnabled ? (
                  <Volume2 className="w-4 h-4 sm:w-5 sm:h-5" />
                ) : (
                  <VolumeX className="w-4 h-4 sm:w-5 sm:h-5" />
                )}
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={isAz ? 'Yenidən [R]' : 'Restart [R]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                className="rj-hud-chip w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-slate-100 hover:border-[#d9f94e]/60 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
              <button
                type="button"
                tabIndex={-1}
                aria-label={isAz ? 'Pauza [P]' : 'Pause [P]'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onPause();
                }}
                className="rj-hud-chip w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center text-slate-100 hover:border-[#d9f94e]/60 cursor-pointer"
              >
                <Pause className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </div>
          </div>

          {/* Subtle Desktop Control Hint Strip */}
          {!showPad && (
            <div className="fixed bottom-4 left-1/2 -translate-x-1/2 text-xs text-white/80 rj-text-stroke whitespace-nowrap">
              {isAz
                ? 'WASD / Oxlar: Hərəkət · J / Sol Klik: Sol Ayaq · K / Sağ Klik: Sağ Ayaq · Space: Baş / At · Esc: Pauza'
                : 'WASD / Arrows: Move · J / Left Click: Left Foot · K / Right Click: Right Foot · Space: Header / Toss · Esc: Pause'}
            </div>
          )}

          {/* Responsive Mobile & Touch Ergonomic Controls */}
          {showPad && (
            <div className="rj-hud-interactive fixed inset-x-0 bottom-3.5 px-3.5 flex items-end justify-between pointer-events-none">
              {/* Left Thumb: Movement Pad */}
              <div className="pointer-events-auto grid grid-cols-3 gap-1.5 w-32 h-32">
                <div />
                <button
                  type="button"
                  aria-label={isAz ? 'İrəli' : 'Forward'}
                  onPointerDown={() => onTouchMove(0, -1)}
                  onPointerUp={() => onTouchMove(0, 0)}
                  onPointerLeave={() => onTouchMove(0, 0)}
                  onPointerCancel={() => onTouchMove(0, 0)}
                  className="rj-touch-pad-btn rounded-xl flex items-center justify-center"
                >
                  <ArrowUp className="w-5 h-5" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label={isAz ? 'Sola' : 'Move Left'}
                  onPointerDown={() => onTouchMove(-1, 0)}
                  onPointerUp={() => onTouchMove(0, 0)}
                  onPointerLeave={() => onTouchMove(0, 0)}
                  onPointerCancel={() => onTouchMove(0, 0)}
                  className="rj-touch-pad-btn rounded-xl flex items-center justify-center"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label={isAz ? 'Sağa' : 'Move Right'}
                  onPointerDown={() => onTouchMove(1, 0)}
                  onPointerUp={() => onTouchMove(0, 0)}
                  onPointerLeave={() => onTouchMove(0, 0)}
                  onPointerCancel={() => onTouchMove(0, 0)}
                  className="rj-touch-pad-btn rounded-xl flex items-center justify-center"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label={isAz ? 'Geri' : 'Backward'}
                  onPointerDown={() => onTouchMove(0, 1)}
                  onPointerUp={() => onTouchMove(0, 0)}
                  onPointerLeave={() => onTouchMove(0, 0)}
                  onPointerCancel={() => onTouchMove(0, 0)}
                  className="rj-touch-pad-btn rounded-xl flex items-center justify-center"
                >
                  <ArrowDown className="w-5 h-5" />
                </button>
                <div />
              </div>

              {/* Right Thumb: Left Foot, Right Foot, Header/Toss */}
              <div className="pointer-events-auto flex flex-col items-end gap-2">
                <button
                  type="button"
                  aria-label={isAz ? 'Baş zərbəsi' : 'Header / Toss'}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onKick('head');
                  }}
                  className="rj-touch-pad-btn px-4 h-10 rounded-xl text-xs font-bold tracking-wide uppercase"
                >
                  {isAz ? 'Baş / At' : 'Header'}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={isAz ? 'Sol Ayaq' : 'Left Foot'}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onKick('left');
                    }}
                    className="rj-touch-pad-btn w-[72px] h-[72px] rounded-2xl flex flex-col items-center justify-center gap-1"
                  >
                    <FootIcon side="left" className="w-6 h-6" />
                    <span className="text-[11px] font-bold uppercase">
                      {isAz ? 'Sol' : 'Left'}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={isAz ? 'Sağ Ayaq' : 'Right Foot'}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      onKick('right');
                    }}
                    className="rj-touch-pad-btn w-[72px] h-[72px] rounded-2xl flex flex-col items-center justify-center gap-1"
                  >
                    <FootIcon side="right" className="w-6 h-6" />
                    <span className="text-[11px] font-bold uppercase">
                      {isAz ? 'Sağ' : 'Right'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <div
          className="rj-hud-interactive fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/55"
          role="dialog"
          aria-modal="true"
          aria-label={isAz ? 'Oyun Pauzada' : 'Game Paused'}
        >
          <div className="rj-panel w-full max-w-sm rounded-2xl p-6 text-center space-y-5">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                {isAz ? modeMeta.titleAz : modeMeta.titleEn}
              </div>
              <h2 className="rj-font-display text-4xl font-extrabold uppercase mt-1">
                {isAz ? 'Pauza' : 'Paused'}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-3 text-left">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-xs text-slate-400">{isAz ? 'Toxunuş' : 'Touches'}</div>
                <div className="rj-font-display text-3xl font-bold text-[#d9f94e] rj-tabular">
                  {hud.touches}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-xs text-slate-400">{isAz ? 'Rekord' : 'Best'}</div>
                <div className="rj-font-display text-3xl font-bold text-white rj-tabular">
                  {bestForMode}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onResume}
                className="rj-btn-primary w-full py-3 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                {isAz ? 'Davam Et' : 'Resume'}
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="rj-btn-secondary w-full py-3 rounded-xl font-semibold text-sm cursor-pointer"
              >
                {isAz ? 'Yenidən Başla' : 'Restart'}
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="rj-btn-secondary w-full py-3 rounded-xl font-semibold text-sm cursor-pointer"
              >
                {isAz ? 'Əsas Menyu' : 'Main Menu'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {phase === 'gameover' && runSummary && (
        <div
          className="rj-hud-interactive fixed inset-0 z-30 flex items-center justify-center p-4 bg-black/60"
          role="dialog"
          aria-modal="true"
          aria-label={isAz ? 'Nəticə' : 'Run Summary'}
        >
          <div className="rj-panel w-full max-w-md rounded-2xl p-6 text-center space-y-5">
            <div>
              {runSummary.isNewRecord ? (
                <div className="text-xs font-bold uppercase tracking-widest text-[#d9f94e]">
                  {isAz ? 'Yeni Rekord!' : 'New Personal Record!'}
                </div>
              ) : (
                <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                  {isAz ? modeMeta.titleAz : modeMeta.titleEn}
                </div>
              )}
              <h2 className="rj-font-display text-4xl font-extrabold uppercase mt-1">
                {runSummary.mode === GameMode.TIME_CHALLENGE && hud.timeRemainingSec === 0
                  ? isAz
                    ? 'Vaxt Bitdi'
                    : 'Time Up'
                  : isAz
                  ? 'Top Yerə Düşdü'
                  : 'Ball Dropped'}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-left">
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[11px] text-slate-400">{isAz ? 'Toxunuş' : 'Touches'}</div>
                <div className="rj-font-display text-3xl font-bold text-[#d9f94e] rj-tabular">
                  {runSummary.touches}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[11px] text-slate-400">{isAz ? 'Rekord' : 'Best'}</div>
                <div className="rj-font-display text-3xl font-bold text-white rj-tabular">
                  {runSummary.bestForMode}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                <div className="text-[11px] text-slate-400">{isAz ? 'Hündürlük' : 'Max Height'}</div>
                <div className="rj-font-mono text-lg font-bold text-white mt-1">
                  {runSummary.maxHeight.toFixed(2)}m
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="rj-btn-primary w-full py-3.5 rounded-xl font-bold text-sm uppercase tracking-wider cursor-pointer"
              >
                {isAz ? 'Yenidən Oyna' : 'Play Again'}
              </button>
              <button
                type="button"
                onClick={onReturnTitle}
                className="rj-btn-secondary w-full py-3 rounded-xl font-semibold text-sm cursor-pointer"
              >
                {isAz ? 'Əsas Menyu' : 'Main Menu'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
