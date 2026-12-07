import React from 'react';
import { X, Check, RotateCcw } from 'lucide-react';
import {
  BALL_SKINS,
  BOOT_COLORS,
  GAME_MODES,
  HAIR_COLORS,
  JERSEY_PRESETS,
  SKIN_TONES,
} from '../game/rules';
import {
  ActiveMenuPanel,
  BallSkinId,
  CameraPreset,
  GameModeId,
  GameSettings,
  GameStats,
  PlayerCustomization,
} from '../game/types';

interface MenuPanelsProps {
  activePanel: ActiveMenuPanel;
  onClose: () => void;
  mode: GameModeId;
  onSelectMode: (mode: GameModeId) => void;
  skinId: BallSkinId;
  onSelectSkin: (skinId: BallSkinId) => void;
  player: PlayerCustomization;
  onChangePlayer: (player: PlayerCustomization) => void;
  settings: GameSettings;
  onChangeSettings: (settings: GameSettings) => void;
  stats: GameStats;
  onResetStats: () => void;
}

export const MenuPanels: React.FC<MenuPanelsProps> = ({
  activePanel,
  onClose,
  mode,
  onSelectMode,
  skinId,
  onSelectSkin,
  player,
  onChangePlayer,
  settings,
  onChangeSettings,
  stats,
  onResetStats,
}) => {
  if (activePanel === 'none') return null;

  const isAz = settings.language === 'az';

  const titles: Record<Exclude<ActiveMenuPanel, 'none'>, string> = {
    modes: isAz ? 'Oyun Modları' : 'Game Modes',
    skins: isAz ? 'Top Dizaynları' : 'Football Skins',
    player: isAz ? 'Futbolçu Fərdiləşdirməsi' : 'Player Customization',
    settings: isAz ? 'Tənzimləmələr' : 'Settings',
    stats: isAz ? 'Statistika və Rekordlar' : 'Statistics & Records',
  };

  return (
    <div
      className="rj-hud-interactive fixed inset-0 z-30 flex items-center justify-end sm:p-6 p-3"
      role="dialog"
      aria-modal="true"
      aria-label={titles[activePanel]}
    >
      <div
        className="rj-panel w-full max-w-md max-h-[88vh] flex flex-col rounded-xl overflow-hidden text-slate-100"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h2 className="rj-font-display text-2xl font-bold tracking-wide uppercase">
            {titles[activePanel]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={isAz ? 'Bağla' : 'Close'}
            className="w-10 h-10 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {activePanel === 'modes' && (
            <div className="space-y-3">
              {GAME_MODES.map((m) => {
                const selected = m.id === mode;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#d9f94e]/15 border-[#d9f94e]'
                        : 'bg-white/5 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rj-font-display text-xl font-bold tracking-wide">
                        {isAz ? m.titleAz : m.titleEn}
                      </span>
                      {selected && (
                        <span className="text-xs font-semibold text-[#d9f94e] flex items-center gap-1">
                          <Check className="w-4 h-4" />
                          {isAz ? 'Seçilib' : 'Active'}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-300 mt-1">
                      {isAz ? m.descAz : m.descEn}
                    </p>
                    <p className="text-xs text-slate-400 mt-2">
                      {isAz ? m.ruleAz : m.ruleEn}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {activePanel === 'skins' && (
            <div className="space-y-3">
              {BALL_SKINS.map((s) => {
                const selected = s.id === skinId;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onSelectSkin(s.id)}
                    className={`w-full flex items-center gap-4 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#d9f94e]/15 border-[#d9f94e]'
                        : 'bg-white/5 border-white/10 hover:border-white/30'
                    }`}
                  >
                    <span
                      className="w-11 h-11 rounded-full shrink-0 border-2 border-white/25 relative overflow-hidden"
                      style={{
                        background: `radial-gradient(circle at 32% 30%, ${s.primaryColor} 48%, ${s.secondaryColor} 100%)`,
                      }}
                    >
                      <span
                        className="absolute inset-x-0 bottom-0 h-2"
                        style={{ backgroundColor: s.accentColor }}
                      />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-base text-white">
                        {isAz ? s.nameAz : s.nameEn}
                      </div>
                      <div className="text-xs text-slate-300 truncate">
                        {isAz ? s.subtitleAz : s.subtitleEn}
                      </div>
                    </div>
                    {selected && <Check className="w-5 h-5 text-[#d9f94e] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {activePanel === 'player' && (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  {isAz ? 'Forma Dəsti' : 'Kit Preset'}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {JERSEY_PRESETS.map((kit) => {
                    const active = player.jerseyColor === kit.jersey;
                    return (
                      <button
                        key={kit.nameEn}
                        type="button"
                        onClick={() =>
                          onChangePlayer({
                            ...player,
                            jerseyColor: kit.jersey,
                            shortsColor: kit.shorts,
                            socksColor: kit.socks,
                          })
                        }
                        className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border cursor-pointer ${
                          active
                            ? 'bg-[#d9f94e]/15 border-[#d9f94e]'
                            : 'bg-white/5 border-white/10 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span
                            className="w-5 h-5 rounded-sm border border-white/30"
                            style={{ backgroundColor: kit.jersey }}
                          />
                          <span className="text-sm font-medium">
                            {isAz ? kit.nameAz : kit.nameEn}
                          </span>
                        </div>
                        {active && <Check className="w-4 h-4 text-[#d9f94e]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  {isAz ? 'Dəri Rəngi' : 'Skin Tone'}
                </div>
                <div className="flex items-center gap-2.5">
                  {SKIN_TONES.map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      aria-label={`Skin ${tone}`}
                      onClick={() => onChangePlayer({ ...player, skinTone: tone })}
                      className={`w-10 h-10 rounded-full border-2 cursor-pointer ${
                        player.skinTone === tone ? 'border-[#d9f94e] scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: tone }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  {isAz ? 'Saç Rəngi' : 'Hair Color'}
                </div>
                <div className="flex items-center gap-2.5">
                  {HAIR_COLORS.map((hair) => (
                    <button
                      key={hair}
                      type="button"
                      aria-label={`Hair ${hair}`}
                      onClick={() => onChangePlayer({ ...player, hairColor: hair })}
                      className={`w-10 h-10 rounded-full border-2 cursor-pointer ${
                        player.hairColor === hair ? 'border-[#d9f94e] scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: hair }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  {isAz ? 'Buts Rəngi' : 'Boot Color'}
                </div>
                <div className="flex items-center gap-2.5">
                  {BOOT_COLORS.map((boot) => (
                    <button
                      key={boot}
                      type="button"
                      aria-label={`Boot ${boot}`}
                      onClick={() => onChangePlayer({ ...player, bootColor: boot })}
                      className={`w-10 h-10 rounded-full border-2 cursor-pointer ${
                        player.bootColor === boot ? 'border-[#d9f94e] scale-110' : 'border-white/25'
                      }`}
                      style={{ backgroundColor: boot }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="jersey-num-input"
                  className="text-xs font-semibold uppercase tracking-wider text-slate-400 block mb-2"
                >
                  {isAz ? 'Forma Nömrəsi' : 'Jersey Number'}: #{player.jerseyNumber}
                </label>
                <input
                  id="jersey-num-input"
                  type="range"
                  min={1}
                  max={99}
                  value={player.jerseyNumber}
                  onChange={(e) =>
                    onChangePlayer({ ...player, jerseyNumber: Number(e.target.value) })
                  }
                  className="w-full accent-[#d9f94e]"
                />
              </div>
            </div>
          )}

          {activePanel === 'settings' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {isAz ? 'Dil / Language' : 'Language / Dil'}
                </span>
                <div className="flex gap-1 bg-white/5 p-1 rounded-lg">
                  {(['az', 'en'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, language: lang })}
                      className={`px-3 py-1.5 text-xs font-bold rounded-md uppercase cursor-pointer ${
                        settings.language === lang
                          ? 'bg-[#d9f94e] text-[#08120c]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {isAz ? 'Səs Effektləri' : 'Sound Effects'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({ ...settings, soundEnabled: !settings.soundEnabled })
                  }
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    settings.soundEnabled
                      ? 'bg-[#d9f94e] text-[#08120c]'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {settings.soundEnabled ? (isAz ? 'Açıq' : 'On') : isAz ? 'Səssiz' : 'Muted'}
                </button>
              </div>

              <div>
                <label
                  htmlFor="vol-range"
                  className="text-sm font-medium flex justify-between mb-1.5"
                >
                  <span>{isAz ? 'Səs Səviyyəsi' : 'Volume'}</span>
                  <span className="rj-font-mono">{Math.round(settings.volume * 100)}%</span>
                </label>
                <input
                  id="vol-range"
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.volume}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, volume: Number(e.target.value) })
                  }
                  className="w-full accent-[#d9f94e]"
                />
              </div>

              <div>
                <div className="text-sm font-medium mb-2">
                  {isAz ? 'Kamera Bucağı' : 'Camera Angle'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['broadcast', isAz ? 'Yayım' : 'Broadcast'],
                      ['dynamic', isAz ? 'Dinamik' : 'Dynamic'],
                      ['low_action', isAz ? 'Aşağı' : 'Low Action'],
                    ] as Array<[CameraPreset, string]>
                  ).map(([preset, label]) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, cameraPreset: preset })}
                      className={`py-2 px-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        settings.cameraPreset === preset
                          ? 'bg-[#d9f94e] text-[#08120c] border-[#d9f94e]'
                          : 'bg-white/5 text-slate-200 border-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="sens-range"
                  className="text-sm font-medium flex justify-between mb-1.5"
                >
                  <span>{isAz ? 'Hərəkət Həssaslığı' : 'Move Sensitivity'}</span>
                  <span className="rj-font-mono">{settings.sensitivity.toFixed(1)}x</span>
                </label>
                <input
                  id="sens-range"
                  type="range"
                  min={0.6}
                  max={1.6}
                  step={0.1}
                  value={settings.sensitivity}
                  onChange={(e) =>
                    onChangeSettings({ ...settings, sensitivity: Number(e.target.value) })
                  }
                  className="w-full accent-[#d9f94e]"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">
                  {isAz ? 'Yerə Düşmə Həlqəsi' : 'Landing Ring Guide'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onChangeSettings({ ...settings, showTrajectory: !settings.showTrajectory })
                  }
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    settings.showTrajectory
                      ? 'bg-[#d9f94e] text-[#08120c]'
                      : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {settings.showTrajectory ? (isAz ? 'Göstər' : 'Show') : isAz ? 'Gizlət' : 'Hide'}
                </button>
              </div>

              <div>
                <div className="text-sm font-medium mb-2">
                  {isAz ? 'Ekran Düymələri (Mobil)' : 'On-Screen Touch Pad'}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['auto', isAz ? 'Avto' : 'Auto'],
                      ['always', isAz ? 'Həmişə' : 'Always'],
                      ['off', isAz ? 'Bağlı' : 'Off'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => onChangeSettings({ ...settings, showMobilePad: val })}
                      className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                        settings.showMobilePad === val
                          ? 'bg-[#d9f94e] text-[#08120c] border-[#d9f94e]'
                          : 'bg-white/5 text-slate-200 border-white/15'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activePanel === 'stats' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-xs text-slate-400">
                    {isAz ? 'Sərbəst Rekord' : 'Free Juggle Best'}
                  </div>
                  <div className="rj-font-display text-3xl font-bold text-[#d9f94e] rj-tabular mt-1">
                    {stats.bestFreeJuggle}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-xs text-slate-400">
                    {isAz ? '60s Yarışı Rekordu' : 'Time Challenge Best'}
                  </div>
                  <div className="rj-font-display text-3xl font-bold text-[#d9f94e] rj-tabular mt-1">
                    {stats.bestTimeChallenge}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-xs text-slate-400">
                    {isAz ? 'Maksimum Xal' : 'High Score Peak'}
                  </div>
                  <div className="rj-font-display text-3xl font-bold text-white rj-tabular mt-1">
                    {stats.bestHighScore}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-xs text-slate-400">
                    {isAz ? 'Ümumi Toxunuş' : 'Total Touches'}
                  </div>
                  <div className="rj-font-display text-3xl font-bold text-white rj-tabular mt-1">
                    {stats.totalTouches}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-xs text-slate-400">
                    {isAz ? 'Maks. Hündürlük' : 'Peak Height'}
                  </div>
                  <div className="rj-font-mono text-xl font-bold text-white mt-1">
                    {stats.maxHeightMeters.toFixed(2)} m
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                  <div className="text-xs text-slate-400">
                    {isAz ? 'Ən Uzun Hava Vaxtı' : 'Longest Air Time'}
                  </div>
                  <div className="rj-font-mono text-xl font-bold text-white mt-1">
                    {stats.longestAirSeconds.toFixed(1)} s
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs text-slate-400">
                <span>
                  {isAz ? 'Oynanılan sessiya' : 'Sessions played'}: {stats.totalSessions}
                </span>
                <button
                  type="button"
                  onClick={onResetStats}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-300 hover:text-red-200 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {isAz ? 'Sıfırla' : 'Reset'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
