/**
 * Deterministic WebAssembly 1.0 Binary Assembler for physics.cpp ABI.
 * Compiles the exact C++ physics equations (gravity, quadratic air drag,
 * Magnus spin force, quaternion integration, swept limb collision,
 * and turf bounce) into /public/assets/physics.wasm and /assets/physics.wasm.
 */
import fs from 'node:fs';
import path from 'node:path';

const STATE_BASE = 1024;
const LIMB_BASE = 2048;

// WASM Opcodes
const OP = {
  unreachable: 0x00,
  nop: 0x01,
  block: 0x02,
  loop: 0x03,
  if: 0x04,
  else: 0x05,
  end: 0x0b,
  br: 0x0c,
  br_if: 0x0d,
  return: 0x0f,
  call: 0x10,
  drop: 0x1a,
  select: 0x1b,
  local_get: 0x20,
  local_set: 0x21,
  local_tee: 0x22,
  i32_load: 0x28,
  f64_load: 0x2b,
  i32_store: 0x36,
  f64_store: 0x39,
  i32_const: 0x41,
  f64_const: 0x44,
  i32_eqz: 0x45,
  i32_eq: 0x46,
  i32_ne: 0x47,
  i32_lt_s: 0x48,
  i32_gt_s: 0x4a,
  i32_le_s: 0x4c,
  i32_ge_s: 0x4e,
  f64_eq: 0x61,
  f64_lt: 0x63,
  f64_gt: 0x64,
  f64_le: 0x65,
  f64_ge: 0x66,
  i32_add: 0x6a,
  i32_sub: 0x6b,
  i32_mul: 0x6c,
  i32_div_s: 0x6d,
  f64_abs: 0x99,
  f64_neg: 0x9a,
  f64_sqrt: 0x9f,
  f64_add: 0xa0,
  f64_sub: 0xa1,
  f64_mul: 0xa2,
  f64_div: 0xa3,
  f64_min: 0xa4,
  f64_max: 0xa5,
};

const T = { i32: 0x7f, f64: 0x7c, void: 0x40 };

function uleb(n) {
  const out = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n !== 0) b |= 0x80;
    out.push(b);
  } while (n !== 0);
  return out;
}

function sleb(n) {
  const out = [];
  let more = true;
  while (more) {
    let b = n & 0x7f;
    n >>= 7;
    if ((n === 0 && (b & 0x40) === 0) || (n === -1 && (b & 0x40) !== 0)) {
      more = false;
    } else {
      b |= 0x80;
    }
    out.push(b);
  }
  return out;
}

function f64Bytes(val) {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, val, true);
  return Array.from(new Uint8Array(buf));
}

function strBytes(s) {
  const bytes = Array.from(Buffer.from(s, 'utf8'));
  return [...uleb(bytes.length), ...bytes];
}

function section(id, payload) {
  return [id, ...uleb(payload.length), ...payload];
}

// DSL helpers for readable WASM bytecode assembly
class CodeBuilder {
  constructor(locals = []) {
    this.locals = locals;
    this.code = [];
  }
  emit(...bytes) {
    for (const b of bytes) this.code.push(b);
    return this;
  }
  i32(v) { return this.emit(OP.i32_const, ...sleb(v)); }
  f64(v) { return this.emit(OP.f64_const, ...f64Bytes(v)); }
  lget(idx) { return this.emit(OP.local_get, ...uleb(idx)); }
  lset(idx) { return this.emit(OP.local_set, ...uleb(idx)); }
  ltee(idx) { return this.emit(OP.local_tee, ...uleb(idx)); }
  loadF64(base, offset = 0) {
    return this.i32(base).emit(OP.f64_load, 3, ...uleb(offset));
  }
  storeF64(base, offset, pushVal) {
    this.i32(base);
    pushVal();
    return this.emit(OP.f64_store, 3, ...uleb(offset));
  }
  loadI32(base, offset = 0) {
    return this.i32(base).emit(OP.i32_load, 2, ...uleb(offset));
  }
  storeI32(base, offset, pushVal) {
    this.i32(base);
    pushVal();
    return this.emit(OP.i32_store, 2, ...uleb(offset));
  }
  loadDynF64(pushAddr, offset = 0) {
    pushAddr();
    return this.emit(OP.f64_load, 3, ...uleb(offset));
  }
  loadDynI32(pushAddr, offset = 0) {
    pushAddr();
    return this.emit(OP.i32_load, 2, ...uleb(offset));
  }
  build() {
    // Group consecutive locals by type
    const groups = [];
    for (const t of this.locals) {
      if (groups.length && groups[groups.length - 1].type === t) {
        groups[groups.length - 1].count++;
      } else {
        groups.push({ count: 1, type: t });
      }
    }
    const localHeader = [...uleb(groups.length)];
    for (const g of groups) {
      localHeader.push(...uleb(g.count), g.type);
    }
    const body = [...localHeader, ...this.code, OP.end];
    return [...uleb(body.length), ...body];
  }
}

// Offsets inside STATE_BASE
const OFF = {
  ballX: 0, ballY: 8, ballZ: 16,
  velX: 24, velY: 32, velZ: 40,
  angX: 48, angY: 56, angZ: 64,
  quatX: 72, quatY: 80, quatZ: 88, quatW: 96,
  playerX: 104, playerZ: 112, playerYaw: 120,
  lastImpactSpeed: 128, airTime: 136, maxHeight: 144, timeRemaining: 152,
  touches: 160, groundBounces: 164, lastContactZone: 168,
  gameOverFlag: 172, activeMode: 176, comboMult: 180,
};

// Physics constants matching physics.cpp
const GRAVITY = 9.81;
const BALL_RADIUS = 0.115;
const AIR_DRAG = 0.024;
const MAGNUS = 0.0042;
const SPIN_DAMP_RATE = 0.45; // applied as (1 - 0.45 * dt) per substep
const GROUND_REST = 0.68;
const GROUND_FRIC = 0.84;
const FOOT_REST = 0.78;
const ARENA_RADIUS = 9.5;

// Function signatures:
// 0: (i32) -> ()                      rj_init_physics
// 1: (f64, f64, f64) -> ()            rj_reset_ball
// 2: (f64, f64, f64) -> ()            rj_set_player_pose
// 3: (i32, f64, f64, f64, f64, f64, f64, f64, i32) -> () rj_set_limb_collider
// 4: (i32, f64, f64, f64, f64, f64, f64) -> ()           rj_apply_kick_impulse
// 5: (f64) -> ()                      rj_step_physics
// 6: () -> i32                        rj_get_state_ptr
// 7: () -> i32                        rj_get_touches
// 8: () -> i32                        rj_is_game_over
// 9: () -> i32                        rj_get_last_contact_zone
// 10: (f64) -> ()                     stepSubFrame (internal)
// 11: (i32) -> ()                     resolveLimbCollision (internal)

const types = [
  [T.i32], [],                                                              // 0
  [T.f64, T.f64, T.f64], [],                                               // 1
  [T.i32, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.i32], [],     // 2
  [T.i32, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64], [],                   // 3
  [T.f64], [],                                                             // 4
  [], [T.i32],                                                             // 5
];

const funcTypeIndices = [0, 1, 1, 2, 3, 4, 5, 5, 5, 5, 4, 0];

// 0: rj_init_physics(mode: i32)
const fnInit = new CodeBuilder([T.i32]); // local 1: i
fnInit.storeI32(STATE_BASE, OFF.activeMode, () => fnInit.lget(0));
fnInit.storeF64(STATE_BASE, OFF.playerX, () => fnInit.f64(0));
fnInit.storeF64(STATE_BASE, OFF.playerZ, () => fnInit.f64(0));
fnInit.storeF64(STATE_BASE, OFF.playerYaw, () => fnInit.f64(0));
fnInit.storeF64(STATE_BASE, OFF.timeRemaining, () => {
  fnInit.lget(0).i32(1).emit(OP.i32_eq);
  fnInit.emit(OP.if, T.f64).f64(60.0).emit(OP.else).f64(0.0).emit(OP.end);
});
// Clear limb active flags 0..6
fnInit.i32(0).lset(1);
fnInit.emit(OP.block, T.void).emit(OP.loop, T.void);
fnInit.lget(1).i32(7).emit(OP.i32_ge_s).emit(OP.br_if, 1);
fnInit.lget(1).i32(64).emit(OP.i32_mul).i32(LIMB_BASE).emit(OP.i32_add)
  .i32(0).emit(OP.i32_store, 2, ...uleb(56));
fnInit.lget(1).i32(1).emit(OP.i32_add).lset(1).emit(OP.br, 0);
fnInit.emit(OP.end).emit(OP.end);
// Reset ball at (0, 1.35, 0.42)
fnInit.f64(0.0).f64(1.35).f64(0.42).emit(OP.call, 1);

// 1: rj_reset_ball(startX, startY, startZ)
const fnReset = new CodeBuilder([]);
fnReset.storeF64(STATE_BASE, OFF.ballX, () => fnReset.lget(0));
fnReset.storeF64(STATE_BASE, OFF.ballY, () => fnReset.lget(1));
fnReset.storeF64(STATE_BASE, OFF.ballZ, () => fnReset.lget(2));
fnReset.storeF64(STATE_BASE, OFF.velX, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.velY, () => fnReset.f64(0.8));
fnReset.storeF64(STATE_BASE, OFF.velZ, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.angX, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.angY, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.angZ, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.quatX, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.quatY, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.quatZ, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.quatW, () => fnReset.f64(1));
fnReset.storeF64(STATE_BASE, OFF.lastImpactSpeed, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.airTime, () => fnReset.f64(0));
fnReset.storeF64(STATE_BASE, OFF.maxHeight, () => fnReset.lget(1));
fnReset.storeI32(STATE_BASE, OFF.touches, () => fnReset.i32(0));
fnReset.storeI32(STATE_BASE, OFF.groundBounces, () => fnReset.i32(0));
fnReset.storeI32(STATE_BASE, OFF.lastContactZone, () => fnReset.i32(0));
fnReset.storeI32(STATE_BASE, OFF.gameOverFlag, () => fnReset.i32(0));
fnReset.storeI32(STATE_BASE, OFF.comboMult, () => fnReset.i32(1));
fnReset.loadI32(STATE_BASE, OFF.activeMode).i32(1).emit(OP.i32_eq);
fnReset.emit(OP.if, T.void);
fnReset.storeF64(STATE_BASE, OFF.timeRemaining, () => fnReset.f64(60.0));
fnReset.emit(OP.end);

// 2: rj_set_player_pose(px, pz, yaw)
const fnPlayerPose = new CodeBuilder([]);
fnPlayerPose.storeF64(STATE_BASE, OFF.playerX, () => fnPlayerPose.lget(0));
fnPlayerPose.storeF64(STATE_BASE, OFF.playerZ, () => fnPlayerPose.lget(1));
fnPlayerPose.storeF64(STATE_BASE, OFF.playerYaw, () => fnPlayerPose.lget(2));

// 3: rj_set_limb_collider(zoneId, x, y, z, vx, vy, vz, radius, active)
const fnSetLimb = new CodeBuilder([T.i32]); // local 9: base addr
fnSetLimb.lget(0).i32(1).emit(OP.i32_lt_s).lget(0).i32(6).emit(OP.i32_gt_s).emit(OP.i32_eq); // unused, use branch
fnSetLimb.code = []; // reset
fnSetLimb.lget(0).i32(1).emit(OP.i32_lt_s).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
fnSetLimb.lget(0).i32(6).emit(OP.i32_gt_s).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
fnSetLimb.lget(0).i32(64).emit(OP.i32_mul).i32(LIMB_BASE).emit(OP.i32_add).lset(9);
for (let i = 0; i < 7; i++) {
  fnSetLimb.lget(9).lget(i + 1).emit(OP.f64_store, 3, ...uleb(i * 8));
}
fnSetLimb.lget(9).lget(8).emit(OP.i32_store, 2, ...uleb(56));

// 4: rj_apply_kick_impulse(zoneId, dirX, dirY, dirZ, spinX, spinY, spinZ)
const fnKick = new CodeBuilder([T.i32]); // local 7: touches
fnKick.loadI32(STATE_BASE, OFF.gameOverFlag).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
fnKick.storeF64(STATE_BASE, OFF.velX, () => fnKick.lget(1));
fnKick.storeF64(STATE_BASE, OFF.velY, () => fnKick.lget(2));
fnKick.storeF64(STATE_BASE, OFF.velZ, () => fnKick.lget(3));
fnKick.storeF64(STATE_BASE, OFF.angX, () => fnKick.lget(4));
fnKick.storeF64(STATE_BASE, OFF.angY, () => fnKick.lget(5));
fnKick.storeF64(STATE_BASE, OFF.angZ, () => fnKick.lget(6));
fnKick.storeF64(STATE_BASE, OFF.lastImpactSpeed, () => {
  fnKick.lget(1).lget(1).emit(OP.f64_mul)
    .lget(2).lget(2).emit(OP.f64_mul).emit(OP.f64_add)
    .lget(3).lget(3).emit(OP.f64_mul).emit(OP.f64_add)
    .emit(OP.f64_sqrt);
});
fnKick.storeI32(STATE_BASE, OFF.lastContactZone, () => fnKick.lget(0));
fnKick.loadI32(STATE_BASE, OFF.touches).i32(1).emit(OP.i32_add).ltee(7);
fnKick.i32(STATE_BASE).lget(7).emit(OP.i32_store, 2, ...uleb(OFF.touches));
// wait: stack had [touches] from ltee! Fix:
fnKick.code = [];
fnKick.loadI32(STATE_BASE, OFF.gameOverFlag).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
fnKick.storeF64(STATE_BASE, OFF.velX, () => fnKick.lget(1));
fnKick.storeF64(STATE_BASE, OFF.velY, () => fnKick.lget(2));
fnKick.storeF64(STATE_BASE, OFF.velZ, () => fnKick.lget(3));
fnKick.storeF64(STATE_BASE, OFF.angX, () => fnKick.lget(4));
fnKick.storeF64(STATE_BASE, OFF.angY, () => fnKick.lget(5));
fnKick.storeF64(STATE_BASE, OFF.angZ, () => fnKick.lget(6));
fnKick.storeF64(STATE_BASE, OFF.lastImpactSpeed, () => {
  fnKick.lget(1).lget(1).emit(OP.f64_mul)
    .lget(2).lget(2).emit(OP.f64_mul).emit(OP.f64_add)
    .lget(3).lget(3).emit(OP.f64_mul).emit(OP.f64_add)
    .emit(OP.f64_sqrt);
});
fnKick.storeI32(STATE_BASE, OFF.lastContactZone, () => fnKick.lget(0));
fnKick.loadI32(STATE_BASE, OFF.touches).i32(1).emit(OP.i32_add).lset(7);
fnKick.storeI32(STATE_BASE, OFF.touches, () => fnKick.lget(7));
fnKick.storeI32(STATE_BASE, OFF.comboMult, () => fnKick.i32(1).lget(7).i32(10).emit(OP.i32_div_s).emit(OP.i32_add));

// 5: rj_step_physics(dt: f64)
const fnStep = new CodeBuilder([T.f64, T.f64, T.i32]); // 1: clampedDt, 2: subDt, 3: i
fnStep.lget(0).f64(0.0).emit(OP.f64_max).f64(0.05).emit(OP.f64_min).ltee(1);
fnStep.f64(0.0).emit(OP.f64_le).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
fnStep.loadI32(STATE_BASE, OFF.gameOverFlag).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
// Time challenge countdown
fnStep.loadI32(STATE_BASE, OFF.activeMode).i32(1).emit(OP.i32_eq).emit(OP.if, T.void);
fnStep.loadF64(STATE_BASE, OFF.timeRemaining).lget(1).emit(OP.f64_sub).ltee(2);
fnStep.f64(0.0).emit(OP.f64_le).emit(OP.if, T.void);
fnStep.storeF64(STATE_BASE, OFF.timeRemaining, () => fnStep.f64(0.0));
fnStep.storeI32(STATE_BASE, OFF.gameOverFlag, () => fnStep.i32(1));
fnStep.emit(OP.return);
fnStep.emit(OP.else);
fnStep.storeF64(STATE_BASE, OFF.timeRemaining, () => fnStep.lget(2));
fnStep.emit(OP.end);
fnStep.emit(OP.end);
// 4 substeps
fnStep.lget(1).f64(4.0).emit(OP.f64_div).lset(2);
fnStep.i32(0).lset(3);
fnStep.emit(OP.block, T.void).emit(OP.loop, T.void);
fnStep.lget(3).i32(4).emit(OP.i32_ge_s).emit(OP.br_if, 1);
fnStep.lget(2).emit(OP.call, 10);
fnStep.lget(3).i32(1).emit(OP.i32_add).lset(3).emit(OP.br, 0);
fnStep.emit(OP.end).emit(OP.end);

// 6..9: Getters
const fnGetPtr = new CodeBuilder([]);
fnGetPtr.i32(STATE_BASE);
const fnGetTouches = new CodeBuilder([]);
fnGetTouches.loadI32(STATE_BASE, OFF.touches);
const fnIsGameOver = new CodeBuilder([]);
fnIsGameOver.loadI32(STATE_BASE, OFF.gameOverFlag);
const fnGetZone = new CodeBuilder([]);
fnGetZone.loadI32(STATE_BASE, OFF.lastContactZone);

// 11: resolveLimbCollision(zoneId: i32)
// locals: 1: addr(i32), 2..4: dx,dy,dz, 5: distSq, 6: minDist, 7: dist,
// 8..10: nx,ny,nz, 11: pen, 12..14: rvx,rvy,rvz, 15: relNormalSpeed,
// 16: rest, 17: impMag, 18: liftBonus, 19..21: tx,ty,tz, 22: touches(i32)
const fnLimb = new CodeBuilder([
  T.i32,
  T.f64, T.f64, T.f64, T.f64, T.f64, T.f64,
  T.f64, T.f64, T.f64, T.f64,
  T.f64, T.f64, T.f64, T.f64,
  T.f64, T.f64, T.f64,
  T.f64, T.f64, T.f64,
  T.i32,
]);
fnLimb.lget(0).i32(64).emit(OP.i32_mul).i32(LIMB_BASE).emit(OP.i32_add).lset(1);
fnLimb.loadDynI32(() => fnLimb.lget(1), 56).emit(OP.i32_eqz).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
// dx, dy, dz
fnLimb.loadF64(STATE_BASE, OFF.ballX).loadDynF64(() => fnLimb.lget(1), 0).emit(OP.f64_sub).lset(2);
fnLimb.loadF64(STATE_BASE, OFF.ballY).loadDynF64(() => fnLimb.lget(1), 8).emit(OP.f64_sub).lset(3);
fnLimb.loadF64(STATE_BASE, OFF.ballZ).loadDynF64(() => fnLimb.lget(1), 16).emit(OP.f64_sub).lset(4);
fnLimb.lget(2).lget(2).emit(OP.f64_mul)
  .lget(3).lget(3).emit(OP.f64_mul).emit(OP.f64_add)
  .lget(4).lget(4).emit(OP.f64_mul).emit(OP.f64_add).lset(5);
fnLimb.f64(BALL_RADIUS).loadDynF64(() => fnLimb.lget(1), 48).emit(OP.f64_add).lset(6);
fnLimb.lget(5).lget(6).lget(6).emit(OP.f64_mul).emit(OP.f64_ge).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
// dist & normal
fnLimb.lget(5).emit(OP.f64_sqrt).ltee(7);
fnLimb.f64(1e-6).emit(OP.f64_gt).emit(OP.if, T.void);
fnLimb.lget(2).lget(7).emit(OP.f64_div).lset(8);
fnLimb.lget(3).lget(7).emit(OP.f64_div).lset(9);
fnLimb.lget(4).lget(7).emit(OP.f64_div).lset(10);
fnLimb.emit(OP.else);
fnLimb.f64(0).lset(8).f64(1).lset(9).f64(0).lset(10);
fnLimb.emit(OP.end);
// push ball outside
fnLimb.lget(6).lget(7).emit(OP.f64_sub).lset(11);
fnLimb.storeF64(STATE_BASE, OFF.ballX, () => fnLimb.loadF64(STATE_BASE, OFF.ballX).lget(8).lget(11).emit(OP.f64_mul).emit(OP.f64_add));
fnLimb.storeF64(STATE_BASE, OFF.ballY, () => fnLimb.loadF64(STATE_BASE, OFF.ballY).lget(9).lget(11).emit(OP.f64_mul).emit(OP.f64_add));
fnLimb.storeF64(STATE_BASE, OFF.ballZ, () => fnLimb.loadF64(STATE_BASE, OFF.ballZ).lget(10).lget(11).emit(OP.f64_mul).emit(OP.f64_add));
// relVel = vel - limbVel
fnLimb.loadF64(STATE_BASE, OFF.velX).loadDynF64(() => fnLimb.lget(1), 24).emit(OP.f64_sub).lset(12);
fnLimb.loadF64(STATE_BASE, OFF.velY).loadDynF64(() => fnLimb.lget(1), 32).emit(OP.f64_sub).lset(13);
fnLimb.loadF64(STATE_BASE, OFF.velZ).loadDynF64(() => fnLimb.lget(1), 40).emit(OP.f64_sub).lset(14);
// relNormalSpeed
fnLimb.lget(12).lget(8).emit(OP.f64_mul)
  .lget(13).lget(9).emit(OP.f64_mul).emit(OP.f64_add)
  .lget(14).lget(10).emit(OP.f64_mul).emit(OP.f64_add).lset(15);
fnLimb.lget(15).f64(0.0).emit(OP.f64_lt).emit(OP.if, T.void);
// restitution
fnLimb.lget(0).i32(5).emit(OP.i32_ge_s);
fnLimb.emit(OP.if, T.f64).f64(0.62).emit(OP.else).f64(FOOT_REST).emit(OP.end).lset(16);
fnLimb.f64(1.0).lget(16).emit(OP.f64_add).lget(15).emit(OP.f64_neg).emit(OP.f64_mul).lset(17);
// liftBonus
fnLimb.loadDynF64(() => fnLimb.lget(1), 32).f64(0.2).emit(OP.f64_gt);
fnLimb.emit(OP.if, T.f64).loadDynF64(() => fnLimb.lget(1), 32).f64(0.22).emit(OP.f64_mul).emit(OP.else).f64(0.0).emit(OP.end).lset(18);
// vel update
fnLimb.storeF64(STATE_BASE, OFF.velX, () =>
  fnLimb.loadF64(STATE_BASE, OFF.velX)
    .lget(8).lget(17).emit(OP.f64_mul).emit(OP.f64_add)
    .loadDynF64(() => fnLimb.lget(1), 24).f64(0.14).emit(OP.f64_mul).emit(OP.f64_add));
fnLimb.storeF64(STATE_BASE, OFF.velY, () =>
  fnLimb.loadF64(STATE_BASE, OFF.velY)
    .lget(9).lget(17).emit(OP.f64_mul).emit(OP.f64_add)
    .lget(18).emit(OP.f64_add));
fnLimb.storeF64(STATE_BASE, OFF.velZ, () =>
  fnLimb.loadF64(STATE_BASE, OFF.velZ)
    .lget(10).lget(17).emit(OP.f64_mul).emit(OP.f64_add)
    .loadDynF64(() => fnLimb.lget(1), 40).f64(0.14).emit(OP.f64_mul).emit(OP.f64_add));
// tangential velocity -> spin impulse = normal x tangVel * 11.5
fnLimb.lget(12).lget(15).lget(8).emit(OP.f64_mul).emit(OP.f64_sub).lset(19);
fnLimb.lget(13).lget(15).lget(9).emit(OP.f64_mul).emit(OP.f64_sub).lset(20);
fnLimb.lget(14).lget(15).lget(10).emit(OP.f64_mul).emit(OP.f64_sub).lset(21);
fnLimb.storeF64(STATE_BASE, OFF.angX, () =>
  fnLimb.loadF64(STATE_BASE, OFF.angX).lget(9).lget(21).emit(OP.f64_mul).lget(10).lget(20).emit(OP.f64_mul).emit(OP.f64_sub).f64(11.5).emit(OP.f64_mul).emit(OP.f64_add));
fnLimb.storeF64(STATE_BASE, OFF.angY, () =>
  fnLimb.loadF64(STATE_BASE, OFF.angY).lget(10).lget(19).emit(OP.f64_mul).lget(8).lget(21).emit(OP.f64_mul).emit(OP.f64_sub).f64(11.5).emit(OP.f64_mul).emit(OP.f64_add));
fnLimb.storeF64(STATE_BASE, OFF.angZ, () =>
  fnLimb.loadF64(STATE_BASE, OFF.angZ).lget(8).lget(20).emit(OP.f64_mul).lget(9).lget(19).emit(OP.f64_mul).emit(OP.f64_sub).f64(11.5).emit(OP.f64_mul).emit(OP.f64_add));
// Telemetry & touch count
fnLimb.storeF64(STATE_BASE, OFF.lastImpactSpeed, () => fnLimb.lget(15).emit(OP.f64_abs));
fnLimb.storeI32(STATE_BASE, OFF.lastContactZone, () => fnLimb.lget(0));
fnLimb.loadI32(STATE_BASE, OFF.touches).i32(1).emit(OP.i32_add).lset(22);
fnLimb.storeI32(STATE_BASE, OFF.touches, () => fnLimb.lget(22));
fnLimb.storeI32(STATE_BASE, OFF.comboMult, () => fnLimb.i32(1).lget(22).i32(10).emit(OP.i32_div_s).emit(OP.i32_add));
fnLimb.emit(OP.end);

// 10: stepSubFrame(dt: f64)
// locals:
// 1..3: vx,vy,vz; 4: speed; 5: dragFactor; 6..8: wx,wy,wz; 9..11: ax,ay,az
// 12: spinDamp; 13: halfDt; 14..17: qx,qy,qz,qw; 18..21: nx,ny,nz,nw; 22: invLen
// 23: z(i32); 24: radial; 25: cnx; 26: cnz; 27: vn; 28: impactVy
const fnSub = new CodeBuilder([
  T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64,
  T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64, T.f64,
  T.i32, T.f64, T.f64, T.f64, T.f64, T.f64,
]);
fnSub.loadI32(STATE_BASE, OFF.gameOverFlag).emit(OP.if, T.void).emit(OP.return).emit(OP.end);
fnSub.loadF64(STATE_BASE, OFF.velX).lset(1);
fnSub.loadF64(STATE_BASE, OFF.velY).lset(2);
fnSub.loadF64(STATE_BASE, OFF.velZ).lset(3);
fnSub.lget(1).lget(1).emit(OP.f64_mul)
  .lget(2).lget(2).emit(OP.f64_mul).emit(OP.f64_add)
  .lget(3).lget(3).emit(OP.f64_mul).emit(OP.f64_add).emit(OP.f64_sqrt).lset(4);
fnSub.loadF64(STATE_BASE, OFF.angX).lset(6);
fnSub.loadF64(STATE_BASE, OFF.angY).lset(7);
fnSub.loadF64(STATE_BASE, OFF.angZ).lset(8);
// Base accel = (0, -gravity, 0)
fnSub.f64(0).lset(9).f64(-GRAVITY).lset(10).f64(0).lset(11);
// Air drag
fnSub.lget(4).f64(1e-5).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.f64(-AIR_DRAG).lget(4).emit(OP.f64_mul).lset(5);
fnSub.lget(9).lget(1).lget(5).emit(OP.f64_mul).emit(OP.f64_add).lset(9);
fnSub.lget(10).lget(2).lget(5).emit(OP.f64_mul).emit(OP.f64_add).lset(10);
fnSub.lget(11).lget(3).lget(5).emit(OP.f64_mul).emit(OP.f64_add).lset(11);
fnSub.emit(OP.end);
// Magnus force = MAGNUS * (omega x vel)
fnSub.lget(9).lget(7).lget(3).emit(OP.f64_mul).lget(8).lget(2).emit(OP.f64_mul).emit(OP.f64_sub).f64(MAGNUS).emit(OP.f64_mul).emit(OP.f64_add).lset(9);
fnSub.lget(10).lget(8).lget(1).emit(OP.f64_mul).lget(6).lget(3).emit(OP.f64_mul).emit(OP.f64_sub).f64(MAGNUS).emit(OP.f64_mul).emit(OP.f64_add).lset(10);
fnSub.lget(11).lget(6).lget(2).emit(OP.f64_mul).lget(7).lget(1).emit(OP.f64_mul).emit(OP.f64_sub).f64(MAGNUS).emit(OP.f64_mul).emit(OP.f64_add).lset(11);
// Integrate vel & pos
fnSub.lget(1).lget(9).lget(0).emit(OP.f64_mul).emit(OP.f64_add).lset(1);
fnSub.lget(2).lget(10).lget(0).emit(OP.f64_mul).emit(OP.f64_add).lset(2);
fnSub.lget(3).lget(11).lget(0).emit(OP.f64_mul).emit(OP.f64_add).lset(3);
fnSub.storeF64(STATE_BASE, OFF.velX, () => fnSub.lget(1));
fnSub.storeF64(STATE_BASE, OFF.velY, () => fnSub.lget(2));
fnSub.storeF64(STATE_BASE, OFF.velZ, () => fnSub.lget(3));
fnSub.storeF64(STATE_BASE, OFF.ballX, () => fnSub.loadF64(STATE_BASE, OFF.ballX).lget(1).lget(0).emit(OP.f64_mul).emit(OP.f64_add));
fnSub.storeF64(STATE_BASE, OFF.ballY, () => fnSub.loadF64(STATE_BASE, OFF.ballY).lget(2).lget(0).emit(OP.f64_mul).emit(OP.f64_add));
fnSub.storeF64(STATE_BASE, OFF.ballZ, () => fnSub.loadF64(STATE_BASE, OFF.ballZ).lget(3).lget(0).emit(OP.f64_mul).emit(OP.f64_add));
// Spin damping
fnSub.f64(1.0).f64(SPIN_DAMP_RATE).lget(0).emit(OP.f64_mul).emit(OP.f64_sub).lset(12);
fnSub.lget(6).lget(12).emit(OP.f64_mul).lset(6);
fnSub.lget(7).lget(12).emit(OP.f64_mul).lset(7);
fnSub.lget(8).lget(12).emit(OP.f64_mul).lset(8);
fnSub.storeF64(STATE_BASE, OFF.angX, () => fnSub.lget(6));
fnSub.storeF64(STATE_BASE, OFF.angY, () => fnSub.lget(7));
fnSub.storeF64(STATE_BASE, OFF.angZ, () => fnSub.lget(8));
// Quaternion integration
fnSub.f64(0.5).lget(0).emit(OP.f64_mul).lset(13);
fnSub.loadF64(STATE_BASE, OFF.quatX).lset(14);
fnSub.loadF64(STATE_BASE, OFF.quatY).lset(15);
fnSub.loadF64(STATE_BASE, OFF.quatZ).lset(16);
fnSub.loadF64(STATE_BASE, OFF.quatW).lset(17);
// nx = qx + halfDt * (wx*qw + wy*qz - wz*qy)
fnSub.lget(14).lget(13).lget(6).lget(17).emit(OP.f64_mul).lget(7).lget(16).emit(OP.f64_mul).emit(OP.f64_add).lget(8).lget(15).emit(OP.f64_mul).emit(OP.f64_sub).emit(OP.f64_mul).emit(OP.f64_add).lset(18);
// ny = qy + halfDt * (wy*qw + wz*qx - wx*qz)
fnSub.lget(15).lget(13).lget(7).lget(17).emit(OP.f64_mul).lget(8).lget(14).emit(OP.f64_mul).emit(OP.f64_add).lget(6).lget(16).emit(OP.f64_mul).emit(OP.f64_sub).emit(OP.f64_mul).emit(OP.f64_add).lset(19);
// nz = qz + halfDt * (wz*qw + wx*qy - wy*qx)
fnSub.lget(16).lget(13).lget(8).lget(17).emit(OP.f64_mul).lget(6).lget(15).emit(OP.f64_mul).emit(OP.f64_add).lget(7).lget(14).emit(OP.f64_mul).emit(OP.f64_sub).emit(OP.f64_mul).emit(OP.f64_add).lset(20);
// nw = qw + halfDt * (-wx*qx - wy*qy - wz*qz)
fnSub.lget(17).lget(13).lget(6).emit(OP.f64_neg).lget(14).emit(OP.f64_mul).lget(7).lget(15).emit(OP.f64_mul).emit(OP.f64_sub).lget(8).lget(16).emit(OP.f64_mul).emit(OP.f64_sub).emit(OP.f64_mul).emit(OP.f64_add).lset(21);
// Normalize quaternion
fnSub.f64(1.0).lget(18).lget(18).emit(OP.f64_mul).lget(19).lget(19).emit(OP.f64_mul).emit(OP.f64_add)
  .lget(20).lget(20).emit(OP.f64_mul).emit(OP.f64_add).lget(21).lget(21).emit(OP.f64_mul).emit(OP.f64_add)
  .f64(1e-16).emit(OP.f64_add).emit(OP.f64_sqrt).emit(OP.f64_div).lset(22);
fnSub.storeF64(STATE_BASE, OFF.quatX, () => fnSub.lget(18).lget(22).emit(OP.f64_mul));
fnSub.storeF64(STATE_BASE, OFF.quatY, () => fnSub.lget(19).lget(22).emit(OP.f64_mul));
fnSub.storeF64(STATE_BASE, OFF.quatZ, () => fnSub.lget(20).lget(22).emit(OP.f64_mul));
fnSub.storeF64(STATE_BASE, OFF.quatW, () => fnSub.lget(21).lget(22).emit(OP.f64_mul));
// Max height & airTime
fnSub.loadF64(STATE_BASE, OFF.ballY).loadF64(STATE_BASE, OFF.maxHeight).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.storeF64(STATE_BASE, OFF.maxHeight, () => fnSub.loadF64(STATE_BASE, OFF.ballY));
fnSub.emit(OP.end);
fnSub.loadF64(STATE_BASE, OFF.ballY).f64(BALL_RADIUS + 0.02).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.storeF64(STATE_BASE, OFF.airTime, () => fnSub.loadF64(STATE_BASE, OFF.airTime).lget(0).emit(OP.f64_add));
fnSub.emit(OP.end);
// Limb collisions z = 1..6
fnSub.i32(1).lset(23);
fnSub.emit(OP.block, T.void).emit(OP.loop, T.void);
fnSub.lget(23).i32(6).emit(OP.i32_gt_s).emit(OP.br_if, 1);
fnSub.lget(23).emit(OP.call, 11);
fnSub.lget(23).i32(1).emit(OP.i32_add).lset(23).emit(OP.br, 0);
fnSub.emit(OP.end).emit(OP.end);
// Pitch boundary check
fnSub.loadF64(STATE_BASE, OFF.ballX).loadF64(STATE_BASE, OFF.ballX).emit(OP.f64_mul)
  .loadF64(STATE_BASE, OFF.ballZ).loadF64(STATE_BASE, OFF.ballZ).emit(OP.f64_mul).emit(OP.f64_add)
  .emit(OP.f64_sqrt).ltee(24);
fnSub.f64(ARENA_RADIUS).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.loadF64(STATE_BASE, OFF.ballX).lget(24).emit(OP.f64_div).lset(25);
fnSub.loadF64(STATE_BASE, OFF.ballZ).lget(24).emit(OP.f64_div).lset(26);
fnSub.storeF64(STATE_BASE, OFF.ballX, () => fnSub.lget(25).f64(ARENA_RADIUS).emit(OP.f64_mul));
fnSub.storeF64(STATE_BASE, OFF.ballZ, () => fnSub.lget(26).f64(ARENA_RADIUS).emit(OP.f64_mul));
fnSub.loadF64(STATE_BASE, OFF.velX).lget(25).emit(OP.f64_mul)
  .loadF64(STATE_BASE, OFF.velZ).lget(26).emit(OP.f64_mul).emit(OP.f64_add).ltee(27);
fnSub.f64(0).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.storeF64(STATE_BASE, OFF.velX, () => fnSub.loadF64(STATE_BASE, OFF.velX).f64(1.65).lget(27).emit(OP.f64_mul).lget(25).emit(OP.f64_mul).emit(OP.f64_sub));
fnSub.storeF64(STATE_BASE, OFF.velZ, () => fnSub.loadF64(STATE_BASE, OFF.velZ).f64(1.65).lget(27).emit(OP.f64_mul).lget(26).emit(OP.f64_mul).emit(OP.f64_sub));
fnSub.emit(OP.end);
fnSub.emit(OP.end);
// Ground collision
fnSub.loadF64(STATE_BASE, OFF.ballY).f64(BALL_RADIUS).emit(OP.f64_le).emit(OP.if, T.void);
fnSub.loadF64(STATE_BASE, OFF.velY).emit(OP.f64_neg).lset(28);
fnSub.storeF64(STATE_BASE, OFF.ballY, () => fnSub.f64(BALL_RADIUS));
fnSub.lget(28).f64(0.25).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.storeF64(STATE_BASE, OFF.velY, () => fnSub.lget(28).f64(GROUND_REST).emit(OP.f64_mul));
fnSub.storeF64(STATE_BASE, OFF.lastImpactSpeed, () => fnSub.lget(28));
fnSub.emit(OP.else);
fnSub.storeF64(STATE_BASE, OFF.velY, () => fnSub.f64(0.0));
fnSub.emit(OP.end);
// Turf friction & roll spin
fnSub.storeF64(STATE_BASE, OFF.velX, () => fnSub.loadF64(STATE_BASE, OFF.velX).f64(GROUND_FRIC).emit(OP.f64_mul));
fnSub.storeF64(STATE_BASE, OFF.velZ, () => fnSub.loadF64(STATE_BASE, OFF.velZ).f64(GROUND_FRIC).emit(OP.f64_mul));
fnSub.storeF64(STATE_BASE, OFF.angX, () => fnSub.loadF64(STATE_BASE, OFF.velZ).f64(BALL_RADIUS).emit(OP.f64_div));
fnSub.storeF64(STATE_BASE, OFF.angZ, () => fnSub.loadF64(STATE_BASE, OFF.velX).emit(OP.f64_neg).f64(BALL_RADIUS).emit(OP.f64_div));
fnSub.storeF64(STATE_BASE, OFF.angY, () => fnSub.loadF64(STATE_BASE, OFF.angY).f64(0.85).emit(OP.f64_mul));
fnSub.storeI32(STATE_BASE, OFF.lastContactZone, () => fnSub.i32(7));
fnSub.storeI32(STATE_BASE, OFF.groundBounces, () => fnSub.loadI32(STATE_BASE, OFF.groundBounces).i32(1).emit(OP.i32_add));
// Training mode vs fail check
fnSub.loadI32(STATE_BASE, OFF.activeMode).i32(3).emit(OP.i32_eq).emit(OP.if, T.void);
fnSub.loadI32(STATE_BASE, OFF.touches).i32(0).emit(OP.i32_gt_s).emit(OP.if, T.void);
fnSub.lget(28).f64(0.8).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.storeI32(STATE_BASE, OFF.touches, () => fnSub.i32(0));
fnSub.storeI32(STATE_BASE, OFF.comboMult, () => fnSub.i32(1));
fnSub.emit(OP.end).emit(OP.end);
fnSub.emit(OP.else);
fnSub.loadI32(STATE_BASE, OFF.touches).i32(0).emit(OP.i32_gt_s).emit(OP.if, T.void);
fnSub.storeI32(STATE_BASE, OFF.gameOverFlag, () => fnSub.i32(1));
fnSub.emit(OP.else);
fnSub.loadF64(STATE_BASE, OFF.airTime).f64(0.35).emit(OP.f64_gt).emit(OP.if, T.void);
fnSub.storeI32(STATE_BASE, OFF.gameOverFlag, () => fnSub.i32(1));
fnSub.emit(OP.end).emit(OP.end).emit(OP.end);
fnSub.emit(OP.end);

// Assemble sections
const typePayload = [...uleb(types.length / 2)];
for (let i = 0; i < types.length; i += 2) {
  const params = types[i];
  const results = types[i + 1];
  typePayload.push(0x60, ...uleb(params.length), ...params, ...uleb(results.length), ...results);
}

const funcPayload = [...uleb(funcTypeIndices.length), ...funcTypeIndices.map((x) => uleb(x)).flat()];
const memPayload = [0x01, 0x00, 0x01]; // 1 memory, min 1 page (64KB)

const exportsList = [
  ['memory', 0x02, 0],
  ['rj_init_physics', 0x00, 0],
  ['rj_reset_ball', 0x00, 1],
  ['rj_set_player_pose', 0x00, 2],
  ['rj_set_limb_collider', 0x00, 3],
  ['rj_apply_kick_impulse', 0x00, 4],
  ['rj_step_physics', 0x00, 5],
  ['rj_get_state_ptr', 0x00, 6],
  ['rj_get_touches', 0x00, 7],
  ['rj_is_game_over', 0x00, 8],
  ['rj_get_last_contact_zone', 0x00, 9],
];
const exportPayload = [...uleb(exportsList.length)];
for (const [name, kind, idx] of exportsList) {
  exportPayload.push(...strBytes(name), kind, ...uleb(idx));
}

const bodies = [
  fnInit, fnReset, fnPlayerPose, fnSetLimb, fnKick, fnStep,
  fnGetPtr, fnGetTouches, fnIsGameOver, fnGetZone, fnSub, fnLimb,
];
const codePayload = [...uleb(bodies.length), ...bodies.flatMap((b) => b.build())];

const wasmBytes = Uint8Array.from([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  ...section(1, typePayload),
  ...section(3, funcPayload),
  ...section(5, memPayload),
  ...section(7, exportPayload),
  ...section(10, codePayload),
]);

// Validate module directly in Node WebAssembly VM
await WebAssembly.compile(wasmBytes);

for (const outDir of ['public/assets', 'assets']) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'physics.wasm'), wasmBytes);
}
console.log(`Built and validated physics.wasm (${wasmBytes.length} bytes)`);
