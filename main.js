import { ProceduralAudioEngine } from './src/game/audio';
import { JuggleScene3D } from './src/game/scene3d';
import { ContactZone, GameMode } from './src/game/types';
import { WasmPhysicsEngine } from './src/game/wasmPhysics';

export class RealJuggleEngine {
  constructor(
    container,
    initialSkin,
    initialPlayer,
    initialSettings,
    initialMode,
    callbacks,
  ) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.mode = initialMode;
    this.callbacks = callbacks;

    this.audio = new ProceduralAudioEngine();
    this.audio.configure(this.settings.soundEnabled, this.settings.volume);
    this.scene3d = new JuggleScene3D(container, initialSkin, initialPlayer);
    this.wasm = null;

    this.phase = 'title';
    this.playerX = 0;
    this.playerZ = 0;
    this.playerYaw = 0;
    this.moveVelX = 0;
    this.moveVelZ = 0;

    this.kickAnim = null;
    this.kickHitConsumed = false;
    this.kickCooldown = 0;
    this.hitstopTimer = 0;
    this.gameOverDelay = 0;
    this.pendingGameOver = false;

    this.keysHeld = new Set();
    this.touchMove = { x: 0, z: 0 };
    this.frameId = 0;
    this.disposed = false;
    this.lastTimestamp = 0;
    this.elapsed = 0;
    this.lastTouchesSeen = 0;
    this.lastGroundBouncesSeen = 0;

    this.lastHudEmit = {
      touches: -1,
      timeSec: -1,
      zone: -1,
      phase: '',
      combo: -1,
    };

    this.onContextMenu = (e) => {
      if (this.phase === 'playing') {
        e.preventDefault();
      }
    };

    this.onCanvasPointerDown = (e) => {
      if (this.phase !== 'playing') return;
      if (e.button === 2) {
        this.triggerKick('right');
        return;
      }
      const rect = this.container.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      this.triggerKick(relX < rect.width * 0.5 ? 'left' : 'right');
    };

    this.onKeyDown = (e) => {
      const code = e.code;

      if (this.phase === 'playing') {
        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault();
          this.pauseRun();
          return;
        }
        if (!e.repeat) {
          if (code === 'KeyJ' || code === 'KeyZ' || code === 'KeyQ') {
            this.triggerKick('left');
          } else if (code === 'KeyK' || code === 'KeyX' || code === 'KeyE') {
            this.triggerKick('right');
          } else if (code === 'Space' || code === 'KeyH') {
            e.preventDefault();
            const ballY = this.wasm ? this.wasm.state.ballY : 1.0;
            if (ballY > 1.48) {
              this.triggerKick('head');
            } else {
              const nextSide =
                this.wasm && this.wasm.state.ballX < this.playerX ? 'left' : 'right';
              this.triggerKick(nextSide);
            }
          }
        }
      } else if (this.phase === 'paused') {
        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault();
          this.resumeRun();
          return;
        }
      }

      this.keysHeld.add(code);
    };

    this.onKeyUp = (e) => {
      this.keysHeld.delete(e.code);
    };

    this.onWindowBlur = () => {
      this.keysHeld.clear();
      this.touchMove.x = 0;
      this.touchMove.z = 0;
    };

    this.onVisibilityChange = () => {
      if (document.hidden) {
        this.keysHeld.clear();
        this.touchMove.x = 0;
        this.touchMove.z = 0;
      }
    };

    this.tick = () => {
      if (this.disposed) return;

      const now = performance.now();
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.elapsed += dt;

      this.stepGame(dt);
      this.scene3d.renderFrame();
      this.scheduleNextTick();
    };

    this.bindInputEvents();
    this.scene3d.updateVisuals(
      0.016,
      0,
      0.18,
      1.12,
      0.38,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      0,
      null,
      this.settings.cameraPreset,
      false,
      true,
    );
    this.scene3d.renderFrame();
    this.bootWasm();
  }

  async bootWasm() {
    try {
      this.wasm = await WasmPhysicsEngine.loadFromUrl('/assets/physics.wasm');
      if (this.disposed) return;
      this.wasm.init(this.mode);
      this.emitHud(true);
      this.lastTimestamp = performance.now();
      this.scheduleNextTick();
    } catch (err) {
      console.error('Failed to initialize physics.wasm:', err);
    }
  }

  startRun(mode) {
    this.mode = mode;
    this.playerX = 0;
    this.playerZ = 0;
    this.playerYaw = 0;
    this.moveVelX = 0;
    this.moveVelZ = 0;
    this.kickAnim = null;
    this.kickCooldown = 0;
    this.hitstopTimer = 0;
    this.pendingGameOver = false;
    this.gameOverDelay = 0;
    this.lastTouchesSeen = 0;
    this.lastGroundBouncesSeen = 0;
    this.keysHeld.clear();
    this.touchMove.x = 0;
    this.touchMove.z = 0;

    if (this.wasm) {
      this.wasm.init(mode);
      this.wasm.resetBall(0.14, 1.38, 0.34);
    }

    this.setPhase('playing');
    this.audio.playWhistle('start');
    this.emitHud(true);
  }

  pauseRun() {
    if (this.phase !== 'playing') return;
    this.keysHeld.clear();
    this.touchMove.x = 0;
    this.touchMove.z = 0;
    this.setPhase('paused');
  }

  resumeRun() {
    if (this.phase !== 'paused') return;
    this.lastTimestamp = performance.now();
    this.setPhase('playing');
  }

  returnToTitle() {
    this.keysHeld.clear();
    this.touchMove.x = 0;
    this.touchMove.z = 0;
    this.pendingGameOver = false;
    this.playerX = 0;
    this.playerZ = 0;
    this.playerYaw = 0;
    if (this.wasm) {
      this.wasm.init(this.mode);
      this.wasm.resetBall(0.16, 1.15, 0.36);
    }
    this.setPhase('title');
  }

  setPhase(phase) {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.callbacks.onPhaseChange(phase);
    this.emitHud(true);
  }

  setBallSkin(skinId) {
    this.scene3d.setBallSkin(skinId);
  }

  setPlayerCustomization(player) {
    this.scene3d.setPlayerCustomization(player);
  }

  updateSettings(settings) {
    this.settings = { ...settings };
    this.audio.configure(settings.soundEnabled, settings.volume);
  }

  setTouchMove(x, z) {
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.z = Math.max(-1, Math.min(1, z));
  }

  triggerKick(side) {
    if (this.phase !== 'playing' || !this.wasm || this.pendingGameOver) return;
    if (this.kickCooldown > 0) return;

    this.kickAnim = {
      side,
      elapsed: 0,
      duration: side === 'head' ? 0.32 : 0.27,
      power: 1.0,
    };
    this.kickHitConsumed = false;
    this.kickCooldown = 0.14;

    this.tryApplyFootStrike(side);
  }

  tryApplyFootStrike(side) {
    if (!this.wasm || this.kickHitConsumed) return;
    const s = this.wasm.state;

    const footOffsetX = side === 'left' ? -0.16 : side === 'right' ? 0.16 : 0;
    const targetX = this.playerX + footOffsetX;
    const targetZ = this.playerZ + 0.36;

    const dx = s.ballX - targetX;
    const dz = s.ballZ - targetZ;
    const horizDist = Math.hypot(dx, dz);

    const inHeightRange =
      side === 'head'
        ? s.ballY >= 1.25 && s.ballY <= 2.45
        : s.ballY >= 0.14 && s.ballY <= 1.52;

    if (horizDist <= 0.78 && inHeightRange) {
      this.kickHitConsumed = true;

      const pullToCenterX = (this.playerX - s.ballX) * 0.85;
      const pullToFrontZ = (this.playerZ + 0.34 - s.ballZ) * 0.85;
      const lateralSpinBias = side === 'left' ? 1.8 : side === 'right' ? -1.8 : 0;

      const upVel =
        side === 'head'
          ? 4.9 + Math.random() * 0.45
          : s.ballY < 0.45
          ? 5.3 + Math.random() * 0.4
          : 4.5 + Math.random() * 0.45;

      const vx = Math.max(-1.6, Math.min(1.6, pullToCenterX + this.moveVelX * 0.25));
      const vz = Math.max(-1.6, Math.min(1.6, pullToFrontZ + this.moveVelZ * 0.25));

      const zone =
        side === 'head'
          ? ContactZone.HEAD
          : side === 'left'
          ? s.ballY > 0.76
            ? ContactZone.LEFT_KNEE
            : ContactZone.LEFT_FOOT
          : s.ballY > 0.76
          ? ContactZone.RIGHT_KNEE
          : ContactZone.RIGHT_FOOT;

      const spinX = -vz * 5.2 + (Math.random() - 0.5) * 3.0;
      const spinY = lateralSpinBias * 3.2;
      const spinZ = vx * 5.2 + lateralSpinBias * 2.1;

      this.wasm.applyKickImpulse(zone, vx, upVel, vz, spinX, spinY, spinZ);

      this.hitstopTimer = 0.022;
      this.scene3d.addCameraTrauma(0.18);
      this.scene3d.spawnImpactBurst(s.ballX, s.ballY - 0.06, s.ballZ, '#d9f94e', 10);
      this.audio.playKick(zone, upVel);

      if (this.wasm.state.touches > 0 && this.wasm.state.touches % 10 === 0) {
        this.audio.playMilestone(this.wasm.state.touches);
      }
      this.lastTouchesSeen = this.wasm.state.touches;
    }
  }

  bindInputEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    this.container.addEventListener('pointerdown', this.onCanvasPointerDown);
    this.container.addEventListener('contextmenu', this.onContextMenu);
  }

  scheduleNextTick() {
    if (this.disposed) return;
    if (this.scene3d.isSoftwareGl) {
      const gl = this.scene3d.getGlContext();
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(this.tick, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
      this.frameId = window.setTimeout(this.tick, 80);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  stepGame(dt) {
    if (!this.wasm) return;

    if (this.phase === 'title') {
      const hoverY = 1.12 + Math.sin(this.elapsed * 2.2) * 0.08;
      this.scene3d.updateVisuals(
        dt,
        this.elapsed,
        0.18,
        hoverY,
        0.38,
        Math.sin(this.elapsed * 0.9) * 0.25,
        Math.sin(this.elapsed * 1.1) * 0.45,
        0,
        Math.cos(this.elapsed * 1.1) * 0.85,
        0,
        0,
        0,
        0,
        0,
        null,
        this.settings.cameraPreset,
        false,
        true,
      );
      return;
    }

    if (this.phase === 'paused') {
      const s = this.wasm.state;
      this.scene3d.updateVisuals(
        dt,
        this.elapsed,
        s.ballX,
        s.ballY,
        s.ballZ,
        s.quatX,
        s.quatY,
        s.quatZ,
        s.quatW,
        this.playerX,
        this.playerZ,
        this.playerYaw,
        0,
        0,
        this.kickAnim,
        this.settings.cameraPreset,
        this.settings.showTrajectory,
        false,
      );
      return;
    }

    if (this.phase === 'playing') {
      let ix = this.touchMove.x;
      let iz = this.touchMove.z;
      if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) ix -= 1;
      if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) ix += 1;
      if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) iz -= 1;
      if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) iz += 1;

      const mag = Math.hypot(ix, iz);
      if (mag > 1) {
        ix /= mag;
        iz /= mag;
      }

      const maxSpeed = 4.2 * this.settings.sensitivity;
      const targetVx = ix * maxSpeed;
      const targetVz = iz * maxSpeed;

      const accelLerp = 1 - Math.exp(-14 * dt);
      this.moveVelX += (targetVx - this.moveVelX) * accelLerp;
      this.moveVelZ += (targetVz - this.moveVelZ) * accelLerp;

      this.playerX += this.moveVelX * dt;
      this.playerZ += this.moveVelZ * dt;

      const r = Math.hypot(this.playerX, this.playerZ);
      if (r > 8.6) {
        this.playerX = (this.playerX / r) * 8.6;
        this.playerZ = (this.playerZ / r) * 8.6;
      }

      const bdx = this.wasm.state.ballX - this.playerX;
      const bdz = Math.max(0.25, this.wasm.state.ballZ - this.playerZ);
      const targetYaw = Math.atan2(bdx, bdz) * 0.45;
      this.playerYaw += (targetYaw - this.playerYaw) * (1 - Math.exp(-10 * dt));

      if (this.kickCooldown > 0) this.kickCooldown = Math.max(0, this.kickCooldown - dt);
      if (this.kickAnim) {
        this.kickAnim.elapsed += dt;
        if (!this.kickHitConsumed && this.kickAnim.elapsed >= 0.03 && this.kickAnim.elapsed <= 0.19) {
          this.tryApplyFootStrike(this.kickAnim.side);
        }
        if (this.kickAnim.elapsed >= this.kickAnim.duration) {
          this.kickAnim = null;
        }
      }

      this.wasm.setPlayerPose(this.playerX, this.playerZ, this.playerYaw);
      const limbs = this.scene3d.getFootballer().getLimbStates();
      for (let i = 0; i < limbs.length; i++) {
        const l = limbs[i];
        this.wasm.setLimbCollider(l.zone, l.x, l.y, l.z, l.vx, l.vy, l.vz, l.radius, l.active);
      }

      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else if (!this.pendingGameOver) {
        this.wasm.step(dt);
      }

      const s = this.wasm.state;

      if (s.touches > this.lastTouchesSeen) {
        this.lastTouchesSeen = s.touches;
        this.audio.playKick(s.lastContactZone, s.lastImpactSpeed);
        this.scene3d.spawnImpactBurst(s.ballX, s.ballY - 0.06, s.ballZ, '#d9f94e', 8);
        if (s.touches % 10 === 0) {
          this.audio.playMilestone(s.touches);
        }
      }

      if (s.groundBounces > this.lastGroundBouncesSeen) {
        this.lastGroundBouncesSeen = s.groundBounces;
        this.audio.playGroundBounce(s.lastImpactSpeed);
        this.scene3d.spawnImpactBurst(s.ballX, 0.04, s.ballZ, '#4ade80', 9);
      }

      if (s.gameOverFlag && !this.pendingGameOver) {
        this.pendingGameOver = true;
        this.gameOverDelay = 0.48;
        this.audio.playWhistle('gameover');
        this.scene3d.addCameraTrauma(0.32);
      }

      if (this.pendingGameOver) {
        this.gameOverDelay -= dt;
        if (this.gameOverDelay <= 0) {
          this.pendingGameOver = false;
          this.setPhase('gameover');
          this.callbacks.onGameOver({
            mode: this.mode,
            touches: s.touches,
            airTime: s.airTime,
            maxHeight: s.maxHeightReached,
            comboMultiplier: s.comboMultiplier,
          });
          return;
        }
      }

      this.scene3d.updateVisuals(
        dt,
        this.elapsed,
        s.ballX,
        s.ballY,
        s.ballZ,
        s.quatX,
        s.quatY,
        s.quatZ,
        s.quatW,
        this.playerX,
        this.playerZ,
        this.playerYaw,
        this.moveVelX,
        this.moveVelZ,
        this.kickAnim,
        this.settings.cameraPreset,
        this.settings.showTrajectory,
        false,
      );
      this.emitHud(false);
    } else if (this.phase === 'gameover') {
      const s = this.wasm.state;
      this.scene3d.updateVisuals(
        dt,
        this.elapsed,
        s.ballX,
        s.ballY,
        s.ballZ,
        s.quatX,
        s.quatY,
        s.quatZ,
        s.quatW,
        this.playerX,
        this.playerZ,
        this.playerYaw,
        0,
        0,
        null,
        this.settings.cameraPreset,
        false,
        false,
      );
    }
  }

  emitHud(force) {
    const s = this.wasm ? this.wasm.state : null;
    const touches = s ? s.touches : 0;
    const timeSec = Math.ceil(s ? s.timeRemaining : 0);
    const zone = s ? s.lastContactZone : ContactZone.NONE;
    const combo = s ? s.comboMultiplier : 1;

    if (
      !force &&
      this.lastHudEmit.touches === touches &&
      this.lastHudEmit.timeSec === timeSec &&
      this.lastHudEmit.zone === zone &&
      this.lastHudEmit.phase === this.phase &&
      this.lastHudEmit.combo === combo
    ) {
      return;
    }

    this.lastHudEmit.touches = touches;
    this.lastHudEmit.timeSec = timeSec;
    this.lastHudEmit.zone = zone;
    this.lastHudEmit.phase = this.phase;
    this.lastHudEmit.combo = combo;

    this.callbacks.onHudUpdate({
      phase: this.phase,
      mode: this.mode,
      touches,
      timeRemainingSec: timeSec,
      lastContactZone: zone,
      comboMultiplier: combo,
      airTime: s ? s.airTime : 0,
      maxHeight: s ? s.maxHeightReached : 0,
      wasmReady: this.wasm !== null,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.container.removeEventListener('pointerdown', this.onCanvasPointerDown);
    this.container.removeEventListener('contextmenu', this.onContextMenu);
    this.scene3d.dispose();
  }
}

export function cycleCameraPreset(current) {
  if (current === 'broadcast') return 'dynamic';
  if (current === 'dynamic') return 'low_action';
  return 'broadcast';
}
