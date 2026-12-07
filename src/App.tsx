import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Gamepad2,
  Play,
  Settings as SettingsIcon,
  Shirt,
  Sparkles,
} from 'lucide-react';
import { cycleCameraPreset, HudSnapshot, RealJuggleEngine } from '../main.js';
import { GameHud } from './components/GameHud';
import { MenuPanels } from './components/MenuPanels';
import { TitleEmblem } from './components/TitleEmblem';
import { evaluateRunSummary, GAME_MODES, getBestForMode } from './game/rules';
import {
  loadPlayerCustomization,
  loadSavedMode,
  loadSettings,
  loadSkinId,
  loadStats,
  resetStatsStorage,
  saveMode,
  savePlayerCustomization,
  saveSettings,
  saveSkinId,
  saveStats,
} from './game/storage';
import {
  ActiveMenuPanel,
  BallSkinId,
  ContactZone,
  GameModeId,
  GamePhase,
  GameSettings,
  GameStats,
  PlayerCustomization,
  RunSummary,
} from './game/types';

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RealJuggleEngine | null>(null);

  const [mode, setMode] = useState<GameModeId>(() => loadSavedMode());
  const [skinId, setSkinId] = useState<BallSkinId>(() => loadSkinId());
  const [player, setPlayer] = useState<PlayerCustomization>(() => loadPlayerCustomization());
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [stats, setStats] = useState<GameStats>(() => loadStats());

  const [phase, setPhase] = useState<GamePhase>('title');
  const [activePanel, setActivePanel] = useState<ActiveMenuPanel>('none');
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    phase: 'title',
    mode,
    touches: 0,
    timeRemainingSec: 0,
    lastContactZone: ContactZone.NONE,
    comboMultiplier: 1,
    airTime: 0,
    maxHeight: 1.35,
    wasmReady: false,
  }));

  const statsRef = useRef(stats);
  statsRef.current = stats;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  const handleStartGame = useCallback(
    (targetMode?: GameModeId) => {
      const m = targetMode ?? modeRef.current;
      setActivePanel('none');
      setRunSummary(null);
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      engineRef.current?.startRun(m);
    },
    [],
  );

  // Mount Three.js + WebAssembly engine once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const engine = new RealJuggleEngine(
      host,
      skinId,
      player,
      settings,
      mode,
      {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
        onGameOver: (finalStats) => {
          const { summary, updatedStats } = evaluateRunSummary(
            statsRef.current,
            finalStats.mode,
            finalStats.touches,
            finalStats.airTime,
            finalStats.maxHeight,
            finalStats.comboMultiplier,
          );
          saveStats(updatedStats);
          setStats(updatedStats);
          setRunSummary(summary);
        },
      },
    );

    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      // Wait briefly for WASM module load then start immediately
      const id = window.setInterval(() => {
        if (engineRef.current) {
          engineRef.current.startRun(modeRef.current);
          window.clearInterval(id);
        }
      }, 60);
      window.setTimeout(() => window.clearInterval(id), 2500);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Global keyboard shortcuts for Title start (Enter/Space) & HUD utilities (M, R, C)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'title' && activePanel === 'none') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStartGame();
        }
      } else if (phase === 'playing') {
        if (e.code === 'KeyM') {
          const next = { ...settingsRef.current, soundEnabled: !settingsRef.current.soundEnabled };
          setSettings(next);
          saveSettings(next);
          engineRef.current?.updateSettings(next);
        } else if (e.code === 'KeyR') {
          handleStartGame();
        } else if (e.code === 'KeyC') {
          const next = {
            ...settingsRef.current,
            cameraPreset: cycleCameraPreset(settingsRef.current.cameraPreset),
          };
          setSettings(next);
          saveSettings(next);
          engineRef.current?.updateSettings(next);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, activePanel, handleStartGame]);

  const handleSelectMode = (nextMode: GameModeId) => {
    setMode(nextMode);
    saveMode(nextMode);
  };

  const handleSelectSkin = (nextSkin: BallSkinId) => {
    setSkinId(nextSkin);
    saveSkinId(nextSkin);
    engineRef.current?.setBallSkin(nextSkin);
  };

  const handleChangePlayer = (nextPlayer: PlayerCustomization) => {
    setPlayer(nextPlayer);
    savePlayerCustomization(nextPlayer);
    engineRef.current?.setPlayerCustomization(nextPlayer);
  };

  const handleChangeSettings = (nextSettings: GameSettings) => {
    setSettings(nextSettings);
    saveSettings(nextSettings);
    engineRef.current?.updateSettings(nextSettings);
  };

  const handleResetStats = () => {
    const clean = resetStatsStorage();
    setStats(clean);
  };

  const isAz = settings.language === 'az';
  const currentModeMeta = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0];
  const currentBest = getBestForMode(stats, mode);

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={canvasHostRef}
        data-testid="game-canvas-host"
        className="rj-canvas-host"
      />

      {/* Title Screen Shell */}
      {phase === 'title' && (
        <div className="rj-hud-layer">
          <div className="rj-scrim-left fixed inset-0 pointer-events-none" />

          <main className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-10 max-w-xl">
            {/* Top Brand Crest */}
            <div className="rj-hud-interactive flex items-center gap-3.5">
              <TitleEmblem />
              <div>
                <h1 className="rj-font-display text-4xl sm:text-5xl font-extrabold tracking-tight uppercase leading-none text-white rj-text-stroke">
                  The Real Juggle 3D
                </h1>
                <div className="text-xs sm:text-sm text-slate-300 mt-1 flex items-center gap-2">
                  <span>{isAz ? currentModeMeta.titleAz : currentModeMeta.titleEn}</span>
                  <span aria-hidden="true">·</span>
                  <span className="rj-tabular">
                    {isAz ? 'Rekord' : 'Best'}: {currentBest}
                  </span>
                </div>
              </div>
            </div>

            {/* Primary CTA & Menu Grid */}
            <div className="rj-hud-interactive space-y-4 my-auto py-4">
              <button
                type="button"
                data-start="true"
                onClick={() => handleStartGame()}
                className="rj-btn-primary w-full sm:w-80 py-4 px-6 rounded-xl font-extrabold text-lg uppercase tracking-wider flex items-center justify-center gap-3 cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                {isAz ? 'Oyuna Başla' : 'Play'}
              </button>

              <nav
                aria-label={isAz ? 'Oyun menyusu' : 'Game menu'}
                className="grid grid-cols-2 sm:w-80 gap-2.5"
              >
                <button
                  type="button"
                  onClick={() => setActivePanel(activePanel === 'modes' ? 'none' : 'modes')}
                  className="rj-btn-secondary py-3 px-3.5 rounded-xl text-sm font-semibold flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Gamepad2 className="w-4 h-4 text-[#d9f94e] shrink-0" />
                  <span className="truncate">{isAz ? 'Oyun Modları' : 'Game Modes'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(activePanel === 'skins' ? 'none' : 'skins')}
                  className="rj-btn-secondary py-3 px-3.5 rounded-xl text-sm font-semibold flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4 text-[#d9f94e] shrink-0" />
                  <span className="truncate">{isAz ? 'Top Skins' : 'Football Skins'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(activePanel === 'player' ? 'none' : 'player')}
                  className="rj-btn-secondary py-3 px-3.5 rounded-xl text-sm font-semibold flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <Shirt className="w-4 h-4 text-[#d9f94e] shrink-0" />
                  <span className="truncate">{isAz ? 'Futbolçu' : 'Player'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(activePanel === 'stats' ? 'none' : 'stats')}
                  className="rj-btn-secondary py-3 px-3.5 rounded-xl text-sm font-semibold flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <BarChart3 className="w-4 h-4 text-[#d9f94e] shrink-0" />
                  <span className="truncate">{isAz ? 'Statistika' : 'Statistics'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActivePanel(activePanel === 'settings' ? 'none' : 'settings')}
                  className="rj-btn-secondary col-span-2 py-3 px-3.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
                >
                  <SettingsIcon className="w-4 h-4 text-[#d9f94e] shrink-0" />
                  <span>{isAz ? 'Tənzimləmələr' : 'Settings'}</span>
                </button>
              </nav>
            </div>

            {/* Flat Control Hint Footer */}
            <div className="text-xs text-slate-300/90 rj-text-stroke">
              {isAz
                ? 'WASD / Oxlar Hərəkət · J / K / Klik Zərbə · Space Baş / At · Esc Pauza'
                : 'WASD / Arrows Move · J / K / Click Kick · Space Header · Esc Pause'}
            </div>
          </main>

          <MenuPanels
            activePanel={activePanel}
            onClose={() => setActivePanel('none')}
            mode={mode}
            onSelectMode={handleSelectMode}
            skinId={skinId}
            onSelectSkin={handleSelectSkin}
            player={player}
            onChangePlayer={handleChangePlayer}
            settings={settings}
            onChangeSettings={handleChangeSettings}
            stats={stats}
            onResetStats={handleResetStats}
          />
        </div>
      )}

      {/* Active Gameplay, Pause & Game Over HUD */}
      <GameHud
        phase={phase}
        hud={hud}
        settings={settings}
        stats={stats}
        runSummary={runSummary}
        onPause={() => engineRef.current?.pauseRun()}
        onResume={() => engineRef.current?.resumeRun()}
        onRestart={() => handleStartGame()}
        onReturnTitle={() => {
          setRunSummary(null);
          engineRef.current?.returnToTitle();
        }}
        onToggleMute={() =>
          handleChangeSettings({ ...settings, soundEnabled: !settings.soundEnabled })
        }
        onCycleCamera={() =>
          handleChangeSettings({
            ...settings,
            cameraPreset: cycleCameraPreset(settings.cameraPreset),
          })
        }
        onKick={(side) => engineRef.current?.triggerKick(side)}
        onTouchMove={(x, z) => engineRef.current?.setTouchMove(x, z)}
      />
    </div>
  );
}
