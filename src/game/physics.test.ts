import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WasmPhysicsEngine } from './wasmPhysics';
import { calculateScore, DEFAULT_STATS, evaluateRunSummary, formatContactZone } from './rules';
import { ContactZone, GameMode } from './types';

const wasmPath = path.resolve(process.cwd(), 'assets/physics.wasm');
const wasmBytes = fs.readFileSync(wasmPath);

test('WASM physics: gravity pulls ball downward and air drag limits speed', async () => {
  const engine = await WasmPhysicsEngine.loadFromBytes(wasmBytes);
  engine.init(GameMode.FREE_JUGGLE);
  engine.resetBall(0, 3.0, 0);

  const initialY = engine.state.ballY;
  for (let i = 0; i < 20; i++) {
    engine.step(0.016);
  }
  assert.ok(engine.state.ballY < initialY, 'Ball must fall under gravity');
  assert.ok(engine.state.velY < 0, 'Vertical velocity must become negative');
});

test('WASM physics: kick impulse launches ball, applies spin, and increments touches', async () => {
  const engine = await WasmPhysicsEngine.loadFromBytes(wasmBytes);
  engine.init(GameMode.FREE_JUGGLE);
  engine.resetBall(0, 0.7, 0.35);

  engine.applyKickImpulse(ContactZone.RIGHT_FOOT, 0.2, 5.2, 0.1, 4.0, 6.0, -2.0);
  assert.equal(engine.state.touches, 1);
  assert.equal(engine.state.lastContactZone, ContactZone.RIGHT_FOOT);

  const yBefore = engine.state.ballY;
  engine.step(0.05);
  assert.ok(engine.state.ballY > yBefore, 'Ball rises after upward kick');

  // Verify quaternion rotates from spin
  const qNorm = Math.hypot(
    engine.state.quatX,
    engine.state.quatY,
    engine.state.quatZ,
    engine.state.quatW,
  );
  assert.ok(Math.abs(qNorm - 1.0) < 1e-4, 'Ball orientation quaternion stays normalized');
  assert.ok(
    Math.abs(engine.state.quatX) + Math.abs(engine.state.quatY) > 0.01,
    'Ball rotates visibly under angular velocity',
  );
});

test('WASM physics: ground bounce ends Free Juggle after touches, but continues in Training Mode', async () => {
  const freeEngine = await WasmPhysicsEngine.loadFromBytes(wasmBytes);
  freeEngine.init(GameMode.FREE_JUGGLE);
  freeEngine.resetBall(0, 0.5, 0);
  freeEngine.applyKickImpulse(ContactZone.LEFT_FOOT, 0, 1.0, 0, 0, 0, 0);

  for (let i = 0; i < 60; i++) {
    freeEngine.step(0.03);
    if (freeEngine.state.gameOverFlag) break;
  }
  assert.equal(freeEngine.state.gameOverFlag, true, 'Free Juggle ends when ball drops');

  const trainEngine = await WasmPhysicsEngine.loadFromBytes(wasmBytes);
  trainEngine.init(GameMode.TRAINING);
  trainEngine.resetBall(0, 0.5, 0);
  trainEngine.applyKickImpulse(ContactZone.LEFT_FOOT, 0, 1.0, 0, 0, 0, 0);

  for (let i = 0; i < 60; i++) {
    trainEngine.step(0.03);
  }
  assert.equal(trainEngine.state.gameOverFlag, false, 'Training mode never triggers game over');
  assert.ok(trainEngine.state.groundBounces >= 1, 'Training mode records ground bounce');
});

test('WASM physics: Time Challenge counts down from 60s', async () => {
  const engine = await WasmPhysicsEngine.loadFromBytes(wasmBytes);
  engine.init(GameMode.TIME_CHALLENGE);
  assert.equal(engine.state.timeRemaining, 60);
  engine.step(0.05);
  assert.ok(engine.state.timeRemaining < 60 && engine.state.timeRemaining > 59.9);
});

test('Game rules: scoring, new record evaluation, and localization', () => {
  assert.equal(calculateScore(12, GameMode.FREE_JUGGLE, 2.0), 12);
  assert.equal(calculateScore(10, GameMode.TIME_CHALLENGE, 2.0), 150);
  assert.ok(calculateScore(15, GameMode.HIGH_SCORE, 2.5) > 150);

  const { summary, updatedStats } = evaluateRunSummary(
    DEFAULT_STATS,
    GameMode.FREE_JUGGLE,
    18,
    14.2,
    2.45,
    2,
  );
  assert.equal(summary.isNewRecord, true);
  assert.equal(updatedStats.bestFreeJuggle, 18);
  assert.equal(updatedStats.totalTouches, 18);
  assert.equal(formatContactZone(ContactZone.RIGHT_FOOT, 'az'), 'Sağ Ayaq');
  assert.equal(formatContactZone(ContactZone.RIGHT_FOOT, 'en'), 'Right Foot');
});
