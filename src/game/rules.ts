import {
  BallSkinId,
  BallSkinSpec,
  ContactZone,
  ContactZoneId,
  GameMode,
  GameModeId,
  GameSettings,
  GameStats,
  LanguageCode,
  PlayerCustomization,
  RunSummary,
} from './types';

export const BALL_SKINS: BallSkinSpec[] = [
  {
    id: 'classic',
    nameAz: 'Klassik Telstar',
    nameEn: 'Classic Telstar',
    subtitleAz: 'Qara-ağ beşbucaqlı dəri panellər',
    subtitleEn: 'Traditional pentagon leather panels',
    primaryColor: '#f5f6f2',
    secondaryColor: '#161a1d',
    accentColor: '#d9f94e',
    metalness: 0.08,
    roughness: 0.42,
  },
  {
    id: 'pro_match',
    nameAz: 'Pro Match 26',
    nameEn: 'Pro Match 26',
    subtitleAz: 'Aerodinamik turnir topu',
    subtitleEn: 'Aerodynamic championship panel ball',
    primaryColor: '#ffffff',
    secondaryColor: '#0e4da4',
    accentColor: '#ff4d2e',
    metalness: 0.14,
    roughness: 0.32,
  },
  {
    id: 'gold_trophy',
    nameAz: 'Qızıl Kubok',
    nameEn: 'Golden Trophy',
    subtitleAz: 'Çempionlar üçün metalik parıltı',
    subtitleEn: 'Metallic brushed gold edition',
    primaryColor: '#f5c542',
    secondaryColor: '#1f1912',
    accentColor: '#fff2b2',
    metalness: 0.72,
    roughness: 0.24,
  },
  {
    id: 'carbon_street',
    nameAz: 'Karbon Küçə',
    nameEn: 'Carbon Street',
    subtitleAz: 'Yüksək tutumlu mat tekstura',
    subtitleEn: 'High-grip matte street weave',
    primaryColor: '#25292e',
    secondaryColor: '#101214',
    accentColor: '#29d391',
    metalness: 0.26,
    roughness: 0.56,
  },
  {
    id: 'neon_night',
    nameAz: 'Stadion Gecə',
    nameEn: 'Stadium Night',
    subtitleAz: 'Yüksək görünüşlü elektrik sarı',
    subtitleEn: 'High-visibility electric match ball',
    primaryColor: '#d9f94e',
    secondaryColor: '#10241a',
    accentColor: '#ffffff',
    metalness: 0.15,
    roughness: 0.34,
  },
];

export const JERSEY_PRESETS = [
  { nameAz: 'Qarabağ Göy', nameEn: 'Cobalt Blue', jersey: '#1148a8', shorts: '#0d1b38', socks: '#1148a8' },
  { nameAz: 'Alov Qırmızı', nameEn: 'Crimson Red', jersey: '#c82333', shorts: '#18181b', socks: '#c82333' },
  { nameAz: 'Zümrüd Yaşıl', nameEn: 'Emerald Pitch', jersey: '#107c41', shorts: '#ffffff', socks: '#107c41' },
  { nameAz: 'Qızılı Qara', nameEn: 'Gold & Onyx', jersey: '#17191c', shorts: '#17191c', socks: '#e5b82e' },
  { nameAz: 'Bəyaz Kral', nameEn: 'Royal White', jersey: '#f3f4f6', shorts: '#1f2937', socks: '#f3f4f6' },
];

export const SKIN_TONES = ['#f2c2a2', '#dfa67b', '#c68652', '#8d5524', '#5c3818'];
export const HAIR_COLORS = ['#181615', '#3b2618', '#754c24', '#c9973b', '#c8c8c8'];
export const BOOT_COLORS = ['#d9f94e', '#ef4444', '#ffffff', '#111827', '#38bdf8'];

export const DEFAULT_CUSTOMIZATION: PlayerCustomization = {
  jerseyColor: '#1148a8',
  shortsColor: '#0d1b38',
  socksColor: '#1148a8',
  skinTone: '#dfa67b',
  hairColor: '#181615',
  bootColor: '#d9f94e',
  jerseyNumber: 10,
};

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  volume: 0.75,
  cameraPreset: 'broadcast',
  sensitivity: 1.0,
  showTrajectory: true,
  showMobilePad: 'auto',
  language: 'az',
};

export const DEFAULT_STATS: GameStats = {
  totalTouches: 0,
  totalSessions: 0,
  bestFreeJuggle: 0,
  bestTimeChallenge: 0,
  bestHighScore: 0,
  maxHeightMeters: 0,
  longestAirSeconds: 0,
  lastUpdated: 0,
};

export interface ModeMeta {
  id: GameModeId;
  titleAz: string;
  titleEn: string;
  descAz: string;
  descEn: string;
  ruleAz: string;
  ruleEn: string;
}

export const GAME_MODES: ModeMeta[] = [
  {
    id: GameMode.FREE_JUGGLE,
    titleAz: 'Sərbəst Jonglyor',
    titleEn: 'Free Juggle',
    descAz: 'Vaxt məhdudiyyəti olmadan ritmini tap və topu havada saxla.',
    descEn: 'Pure rhythm juggling with no timer. Keep the ball off the grass.',
    ruleAz: 'Top yerə düşərsə oyun bitir',
    ruleEn: 'Ball touches grass = Game Over',
  },
  {
    id: GameMode.TIME_CHALLENGE,
    titleAz: '60 Saniyə Yarışı',
    titleEn: 'Time Challenge',
    descAz: '60 saniyə ərzində maksimum toxunuş və xal topla.',
    descEn: 'Score maximum touches and combos within 60 seconds.',
    ruleAz: '60 san · Yerə düşmə bitirir',
    ruleEn: '60s timer · Drop ends run',
  },
  {
    id: GameMode.HIGH_SCORE,
    titleAz: 'Rekord Ovçusu',
    titleEn: 'High Score',
    descAz: 'Ardıcıl kombo çarpanı və yüksək toxunuş bonusları ilə rekord qır.',
    descEn: 'Climb multipliers every 10 touches for peak high scores.',
    ruleAz: 'Kombo çarpanı + bonus xallar',
    ruleEn: 'Combo multiplier + height bonus',
  },
  {
    id: GameMode.TRAINING,
    titleAz: 'Məşq Rejimi',
    titleEn: 'Training Mode',
    descAz: 'Top yerə düşsə belə oyun bitmir — texnikanı sərbəst təkmilləşdir.',
    descEn: 'Practice touches freely. Ground bounces reset streak without game over.',
    ruleAz: 'Sonsuz məşq · Bitmə yoxdur',
    ruleEn: 'Endless practice · No game over',
  },
];

export function calculateScore(touches: number, mode: GameModeId, maxHeight: number): number {
  if (touches <= 0) return 0;
  if (mode === GameMode.HIGH_SCORE) {
    let total = 0;
    for (let t = 1; t <= touches; t++) {
      const mult = 1 + Math.floor((t - 1) / 10);
      total += 10 * mult;
    }
    const heightBonus = Math.round(Math.max(0, maxHeight - 1.0) * 15);
    return total + heightBonus;
  }
  if (mode === GameMode.TIME_CHALLENGE) {
    return touches * 15;
  }
  return touches;
}

export function getBestForMode(stats: GameStats, mode: GameModeId): number {
  switch (mode) {
    case GameMode.FREE_JUGGLE:
      return stats.bestFreeJuggle;
    case GameMode.TIME_CHALLENGE:
      return stats.bestTimeChallenge;
    case GameMode.HIGH_SCORE:
      return stats.bestHighScore;
    case GameMode.TRAINING:
      return stats.bestFreeJuggle;
    default:
      return 0;
  }
}

export function evaluateRunSummary(
  stats: GameStats,
  mode: GameModeId,
  touches: number,
  airTime: number,
  maxHeight: number,
  comboMultiplier: number,
): { summary: RunSummary; updatedStats: GameStats } {
  const score = calculateScore(touches, mode, maxHeight);
  const prevBest = getBestForMode(stats, mode);
  const metricForRecord = mode === GameMode.HIGH_SCORE ? score : touches;
  const isNewRecord = mode !== GameMode.TRAINING && metricForRecord > prevBest && metricForRecord > 0;

  const updatedStats: GameStats = {
    totalTouches: stats.totalTouches + touches,
    totalSessions: stats.totalSessions + 1,
    bestFreeJuggle:
      mode === GameMode.FREE_JUGGLE ? Math.max(stats.bestFreeJuggle, touches) : stats.bestFreeJuggle,
    bestTimeChallenge:
      mode === GameMode.TIME_CHALLENGE ? Math.max(stats.bestTimeChallenge, touches) : stats.bestTimeChallenge,
    bestHighScore:
      mode === GameMode.HIGH_SCORE ? Math.max(stats.bestHighScore, score) : stats.bestHighScore,
    maxHeightMeters: Math.max(stats.maxHeightMeters, Number(maxHeight.toFixed(2))),
    longestAirSeconds: Math.max(stats.longestAirSeconds, Number(airTime.toFixed(1))),
    lastUpdated: Date.now(),
  };

  return {
    summary: {
      mode,
      touches,
      score,
      bestForMode: isNewRecord ? metricForRecord : prevBest,
      isNewRecord,
      airTime,
      maxHeight,
      comboMultiplier,
    },
    updatedStats,
  };
}

export function formatContactZone(zone: ContactZoneId, lang: LanguageCode): string {
  const az: Record<ContactZoneId, string> = {
    [ContactZone.NONE]: 'Hazır',
    [ContactZone.LEFT_FOOT]: 'Sol Ayaq',
    [ContactZone.RIGHT_FOOT]: 'Sağ Ayaq',
    [ContactZone.LEFT_KNEE]: 'Sol Diz',
    [ContactZone.RIGHT_KNEE]: 'Sağ Diz',
    [ContactZone.CHEST]: 'Sinə',
    [ContactZone.HEAD]: 'Baş',
    [ContactZone.GROUND]: 'Yer',
  };
  const en: Record<ContactZoneId, string> = {
    [ContactZone.NONE]: 'Ready',
    [ContactZone.LEFT_FOOT]: 'Left Foot',
    [ContactZone.RIGHT_FOOT]: 'Right Foot',
    [ContactZone.LEFT_KNEE]: 'Left Knee',
    [ContactZone.RIGHT_KNEE]: 'Right Knee',
    [ContactZone.CHEST]: 'Chest',
    [ContactZone.HEAD]: 'Header',
    [ContactZone.GROUND]: 'Ground',
  };
  return (lang === 'az' ? az : en)[zone] ?? '';
}

export function getSkinById(id: BallSkinId): BallSkinSpec {
  return BALL_SKINS.find((s) => s.id === id) ?? BALL_SKINS[0];
}
