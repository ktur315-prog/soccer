export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export const GameMode = {
  FREE_JUGGLE: 0,
  TIME_CHALLENGE: 1,
  HIGH_SCORE: 2,
  TRAINING: 3,
} as const;
export type GameModeId = (typeof GameMode)[keyof typeof GameMode];

export const ContactZone = {
  NONE: 0,
  LEFT_FOOT: 1,
  RIGHT_FOOT: 2,
  LEFT_KNEE: 3,
  RIGHT_KNEE: 4,
  CHEST: 5,
  HEAD: 6,
  GROUND: 7,
} as const;
export type ContactZoneId = (typeof ContactZone)[keyof typeof ContactZone];

export type BallSkinId = 'classic' | 'pro_match' | 'gold_trophy' | 'carbon_street' | 'neon_night';

export type CameraPreset = 'broadcast' | 'dynamic' | 'low_action';

export type LanguageCode = 'az' | 'en';

export interface BallSkinSpec {
  id: BallSkinId;
  nameAz: string;
  nameEn: string;
  subtitleAz: string;
  subtitleEn: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  metalness: number;
  roughness: number;
}

export interface PlayerCustomization {
  jerseyColor: string;
  shortsColor: string;
  socksColor: string;
  skinTone: string;
  hairColor: string;
  bootColor: string;
  jerseyNumber: number;
}

export interface GameSettings {
  soundEnabled: boolean;
  volume: number;
  cameraPreset: CameraPreset;
  sensitivity: number;
  showTrajectory: boolean;
  showMobilePad: 'auto' | 'always' | 'off';
  language: LanguageCode;
}

export interface GameStats {
  totalTouches: number;
  totalSessions: number;
  bestFreeJuggle: number;
  bestTimeChallenge: number;
  bestHighScore: number;
  maxHeightMeters: number;
  longestAirSeconds: number;
  lastUpdated: number;
}

export interface PhysicsStateSnapshot {
  ballX: number;
  ballY: number;
  ballZ: number;
  velX: number;
  velY: number;
  velZ: number;
  angVelX: number;
  angVelY: number;
  angVelZ: number;
  quatX: number;
  quatY: number;
  quatZ: number;
  quatW: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  lastImpactSpeed: number;
  airTime: number;
  maxHeightReached: number;
  timeRemaining: number;
  touches: number;
  groundBounces: number;
  lastContactZone: ContactZoneId;
  gameOverFlag: boolean;
  activeMode: GameModeId;
  comboMultiplier: number;
}

export interface RunSummary {
  mode: GameModeId;
  touches: number;
  score: number;
  bestForMode: number;
  isNewRecord: boolean;
  airTime: number;
  maxHeight: number;
  comboMultiplier: number;
}

export type ActiveMenuPanel =
  | 'none'
  | 'modes'
  | 'skins'
  | 'player'
  | 'settings'
  | 'stats';
