import { DEFAULT_CUSTOMIZATION, DEFAULT_SETTINGS, DEFAULT_STATS } from './rules';
import { BallSkinId, GameMode, GameModeId, GameSettings, GameStats, PlayerCustomization } from './types';

const KEYS = {
  STATS: 'rj3d_stats_v1',
  SETTINGS: 'rj3d_settings_v1',
  SKIN: 'rj3d_skin_v1',
  PLAYER: 'rj3d_player_v1',
  MODE: 'rj3d_mode_v1',
};

function safeGet(key: string): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSet(key: string, val: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, val);
    }
  } catch {
    // Ignore storage quota / privacy blocks
  }
}

export function loadStats(): GameStats {
  const raw = safeGet(KEYS.STATS);
  if (!raw) return { ...DEFAULT_STATS };
  try {
    return { ...DEFAULT_STATS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_STATS };
  }
}

export function saveStats(stats: GameStats): void {
  safeSet(KEYS.STATS, JSON.stringify(stats));
}

export function resetStatsStorage(): GameStats {
  const clean = { ...DEFAULT_STATS };
  saveStats(clean);
  return clean;
}

export function loadSettings(): GameSettings {
  const raw = safeGet(KEYS.SETTINGS);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: GameSettings): void {
  safeSet(KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadSkinId(): BallSkinId {
  const raw = safeGet(KEYS.SKIN) as BallSkinId | null;
  return raw || 'classic';
}

export function saveSkinId(id: BallSkinId): void {
  safeSet(KEYS.SKIN, id);
}

export function loadPlayerCustomization(): PlayerCustomization {
  const raw = safeGet(KEYS.PLAYER);
  if (!raw) return { ...DEFAULT_CUSTOMIZATION };
  try {
    return { ...DEFAULT_CUSTOMIZATION, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CUSTOMIZATION };
  }
}

export function savePlayerCustomization(player: PlayerCustomization): void {
  safeSet(KEYS.PLAYER, JSON.stringify(player));
}

export function loadSavedMode(): GameModeId {
  const raw = safeGet(KEYS.MODE);
  if (raw === null) return GameMode.FREE_JUGGLE;
  const n = Number(raw);
  if (n >= 0 && n <= 3) return n as GameModeId;
  return GameMode.FREE_JUGGLE;
}

export function saveMode(mode: GameModeId): void {
  safeSet(KEYS.MODE, String(mode));
}
