import type { ContactZoneId, GameModeId, PhysicsStateSnapshot } from './types';

interface WasmPhysicsExports {
  memory: WebAssembly.Memory;
  rj_init_physics(mode: number): void;
  rj_reset_ball(startX: number, startY: number, startZ: number): void;
  rj_set_player_pose(px: number, pz: number, yaw: number): void;
  rj_set_limb_collider(
    zoneId: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    radius: number,
    active: number,
  ): void;
  rj_apply_kick_impulse(
    zoneId: number,
    dirX: number,
    dirY: number,
    dirZ: number,
    spinX: number,
    spinY: number,
    spinZ: number,
  ): void;
  rj_step_physics(dt: number): void;
  rj_get_state_ptr(): number;
  rj_get_touches(): number;
  rj_is_game_over(): number;
  rj_get_last_contact_zone(): number;
}

export class WasmPhysicsEngine {
  private exports: WasmPhysicsExports;
  private statePtr: number;
  private f64View: Float64Array;
  private i32View: Int32Array;

  public readonly state: PhysicsStateSnapshot = {
    ballX: 0,
    ballY: 1.35,
    ballZ: 0.42,
    velX: 0,
    velY: 0,
    velZ: 0,
    angVelX: 0,
    angVelY: 0,
    angVelZ: 0,
    quatX: 0,
    quatY: 0,
    quatZ: 0,
    quatW: 1,
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    lastImpactSpeed: 0,
    airTime: 0,
    maxHeightReached: 1.35,
    timeRemaining: 0,
    touches: 0,
    groundBounces: 0,
    lastContactZone: 0,
    gameOverFlag: false,
    activeMode: 0,
    comboMultiplier: 1,
  };

  private constructor(instance: WebAssembly.Instance) {
    this.exports = instance.exports as unknown as WasmPhysicsExports;
    this.statePtr = this.exports.rj_get_state_ptr();
    const buf = this.exports.memory.buffer;
    this.f64View = new Float64Array(buf, this.statePtr, 20);
    this.i32View = new Int32Array(buf, this.statePtr + 160, 6);
  }

  public static async loadFromUrl(url = '/assets/physics.wasm'): Promise<WasmPhysicsEngine> {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch WebAssembly physics module (${response.status})`);
    }
    const bytes = await response.arrayBuffer();
    return WasmPhysicsEngine.loadFromBytes(bytes);
  }

  public static async loadFromBytes(bytes: ArrayBuffer | Uint8Array): Promise<WasmPhysicsEngine> {
    const view = bytes instanceof Uint8Array ? new Uint8Array(bytes) : new Uint8Array(bytes);
    const { instance } = await WebAssembly.instantiate(view, {});
    return new WasmPhysicsEngine(instance);
  }

  public init(mode: GameModeId): void {
    this.exports.rj_init_physics(mode);
    this.syncState();
  }

  public resetBall(x: number, y: number, z: number): void {
    this.exports.rj_reset_ball(x, y, z);
    this.syncState();
  }

  public setPlayerPose(px: number, pz: number, yaw: number): void {
    this.exports.rj_set_player_pose(px, pz, yaw);
  }

  public setLimbCollider(
    zoneId: ContactZoneId,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    radius: number,
    active: boolean,
  ): void {
    this.exports.rj_set_limb_collider(zoneId, x, y, z, vx, vy, vz, radius, active ? 1 : 0);
  }

  public applyKickImpulse(
    zoneId: ContactZoneId,
    dirX: number,
    dirY: number,
    dirZ: number,
    spinX: number,
    spinY: number,
    spinZ: number,
  ): void {
    this.exports.rj_apply_kick_impulse(zoneId, dirX, dirY, dirZ, spinX, spinY, spinZ);
    this.syncState();
  }

  public step(dt: number): PhysicsStateSnapshot {
    this.exports.rj_step_physics(dt);
    return this.syncState();
  }

  public syncState(): PhysicsStateSnapshot {
    const f = this.f64View;
    const i = this.i32View;
    const s = this.state;

    s.ballX = f[0];
    s.ballY = f[1];
    s.ballZ = f[2];
    s.velX = f[3];
    s.velY = f[4];
    s.velZ = f[5];
    s.angVelX = f[6];
    s.angVelY = f[7];
    s.angVelZ = f[8];
    s.quatX = f[9];
    s.quatY = f[10];
    s.quatZ = f[11];
    s.quatW = f[12];
    s.playerX = f[13];
    s.playerZ = f[14];
    s.playerYaw = f[15];
    s.lastImpactSpeed = f[16];
    s.airTime = f[17];
    s.maxHeightReached = f[18];
    s.timeRemaining = f[19];

    s.touches = i[0];
    s.groundBounces = i[1];
    s.lastContactZone = i[2] as ContactZoneId;
    s.gameOverFlag = i[3] !== 0;
    s.activeMode = i[4] as GameModeId;
    s.comboMultiplier = i[5];

    return s;
  }
}
