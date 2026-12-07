import type {
  BallSkinId,
  CameraPreset,
  ContactZoneId,
  GameModeId,
  GamePhase,
  GameSettings,
  PlayerCustomization,
} from './src/game/types';

export interface HudSnapshot {
  phase: GamePhase;
  mode: GameModeId;
  touches: number;
  timeRemainingSec: number;
  lastContactZone: ContactZoneId;
  comboMultiplier: number;
  airTime: number;
  maxHeight: number;
  wasmReady: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onGameOver: (finalStats: {
    mode: GameModeId;
    touches: number;
    airTime: number;
    maxHeight: number;
    comboMultiplier: number;
  }) => void;
  onPhaseChange: (phase: GamePhase) => void;
}

export declare class RealJuggleEngine {
  constructor(
    container: HTMLElement,
    initialSkin: BallSkinId,
    initialPlayer: PlayerCustomization,
    initialSettings: GameSettings,
    initialMode: GameModeId,
    callbacks: EngineCallbacks,
  );
  startRun(mode: GameModeId): void;
  pauseRun(): void;
  resumeRun(): void;
  returnToTitle(): void;
  setPhase(phase: GamePhase): void;
  setBallSkin(skinId: BallSkinId): void;
  setPlayerCustomization(player: PlayerCustomization): void;
  updateSettings(settings: GameSettings): void;
  setTouchMove(x: number, z: number): void;
  triggerKick(side: 'left' | 'right' | 'head'): void;
  dispose(): void;
}

export declare function cycleCameraPreset(current: CameraPreset): CameraPreset;
