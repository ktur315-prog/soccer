import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { getSkinById } from './rules';
import {
  BallSkinId,
  BallSkinSpec,
  CameraPreset,
  ContactZone,
  ContactZoneId,
  PlayerCustomization,
} from './types';

export interface LimbWorldState {
  zone: ContactZoneId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  active: boolean;
}

export interface KickAnimState {
  side: 'left' | 'right' | 'head';
  elapsed: number;
  duration: number;
  power: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _dummy = new THREE.Object3D();

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createTurfTextures(maxAnisotropy: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 2048;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d')!;

  const stripeCount = 14;
  const stripeW = size / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#1d6c33' : '#247e3e';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, size);
  }

  // Fine high-res grass grain
  for (let i = 0; i < 42000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const bright = Math.random() > 0.5;
    ctx.fillStyle = bright ? 'rgba(135, 215, 115, 0.11)' : 'rgba(9, 38, 16, 0.13)';
    ctx.fillRect(x, y, 2, 5);
  }

  // Crisp chalk markings
  ctx.strokeStyle = 'rgba(248, 250, 248, 0.94)';
  ctx.lineWidth = 12;
  const pad = 80;
  ctx.strokeRect(pad, pad, size - pad * 2, size - pad * 2);

  ctx.beginPath();
  ctx.moveTo(pad, size / 2);
  ctx.lineTo(size - pad, size / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 236, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(248, 250, 248, 0.96)';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeRect(size / 2 - 440, pad, 880, 290);
  ctx.strokeRect(size / 2 - 440, size - pad - 290, 880, 290);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 512;
  bumpCanvas.height = 512;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16000; i++) {
    const v = 95 + Math.floor(Math.random() * 65);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 3);
  }
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(20, 20);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

/**
 * Generates distortion-free 3D geodesic Voronoi soccer ball panels (12 pentagons + 20 hexagons)
 * directly in spherical coordinates so poles never pinch or warp.
 */
function createBallTextures(
  spec: BallSkinSpec,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 512;
  const h = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d')!;
  const cImg = cCtx.createImageData(w, h);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d')!;
  const bImg = bCtx.createImageData(w, h);

  // 12 unit icosahedron vertices (pentagon centers on the truncated icosahedron!)
  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts: Array<[number, number, number]> = [
    [0, 1, phi], [0, -1, phi], [0, 1, -phi], [0, -1, -phi],
    [1, phi, 0], [-1, phi, 0], [1, -phi, 0], [-1, -phi, 0],
    [phi, 0, 1], [-phi, 0, 1], [phi, 0, -1], [-phi, 0, -1],
  ];
  const pentCenters = rawVerts.map(([x, y, z]) => {
    const l = Math.hypot(x, y, z);
    return [x / l, y / l, z / l] as [number, number, number];
  });

  // 20 dodecahedron / icosahedron face centers (hexagon centers!)
  const invSqrt3 = 1 / Math.sqrt(3);
  const a = 1 / (phi * Math.sqrt(3));
  const b = phi / Math.sqrt(3);
  const hexCenters: Array<[number, number, number]> = [
    [invSqrt3, invSqrt3, invSqrt3], [-invSqrt3, invSqrt3, invSqrt3],
    [invSqrt3, -invSqrt3, invSqrt3], [-invSqrt3, -invSqrt3, invSqrt3],
    [invSqrt3, invSqrt3, -invSqrt3], [-invSqrt3, invSqrt3, -invSqrt3],
    [invSqrt3, -invSqrt3, -invSqrt3], [-invSqrt3, -invSqrt3, -invSqrt3],
    [0, a, b], [0, -a, b], [0, a, -b], [0, -a, -b],
    [b, 0, a], [-b, 0, a], [b, 0, -a], [-b, 0, -a],
    [a, b, 0], [-a, b, 0], [a, -b, 0], [-a, -b, 0],
  ];

  const allSeeds = [
    ...pentCenters.map((v) => ({ v, isPent: true })),
    ...hexCenters.map((v) => ({ v, isPent: false })),
  ];

  const cPrim = new THREE.Color(spec.primaryColor);
  const cSec = new THREE.Color(spec.secondaryColor);
  const cAcc = new THREE.Color(spec.accentColor);

  const pR = Math.round(cPrim.r * 255);
  const pG = Math.round(cPrim.g * 255);
  const pB = Math.round(cPrim.b * 255);

  const sR = Math.round(cSec.r * 255);
  const sG = Math.round(cSec.g * 255);
  const sB = Math.round(cSec.b * 255);

  const aR = Math.round(cAcc.r * 255);
  const aG = Math.round(cAcc.g * 255);
  const aB = Math.round(cAcc.b * 255);

  for (let py = 0; py < h; py++) {
    const theta = ((py + 0.5) / h) * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let px = 0; px < w; px++) {
      const phiAng = ((px + 0.5) / w) * Math.PI * 2;
      const sx = sinT * Math.cos(phiAng);
      const sy = cosT;
      const sz = sinT * Math.sin(phiAng);

      // Find nearest & second-nearest geodesic seed via dot product
      let bestDot = -2;
      let secondDot = -2;
      let bestIsPent = false;

      for (let k = 0; k < allSeeds.length; k++) {
        const seed = allSeeds[k];
        const d = sx * seed.v[0] + sy * seed.v[1] + sz * seed.v[2];
        if (d > bestDot) {
          secondDot = bestDot;
          bestDot = d;
          bestIsPent = seed.isPent;
        } else if (d > secondDot) {
          secondDot = d;
        }
      }

      const seamGap = bestDot - secondDot;
      const isSeam = seamGap < 0.013;
      const isTrim = !isSeam && seamGap < 0.025 && spec.id !== 'classic';

      const idx = (py * w + px) * 4;
      let r = pR;
      let g = pG;
      let bl = pB;
      let bump = 212;

      if (isSeam) {
        r = Math.round(sR * 0.45 + 15);
        g = Math.round(sG * 0.45 + 15);
        bl = Math.round(sB * 0.45 + 15);
        bump = 64;
      } else if (isTrim) {
        r = aR;
        g = aG;
        bl = aB;
        bump = 175;
      } else if (bestIsPent) {
        r = sR;
        g = sG;
        bl = sB;
      } else if (spec.id === 'pro_match' && bestDot > 0.985) {
        r = aR;
        g = aG;
        bl = aB;
      }

      // Micro leather pebble grain
      const grain = ((px * 73856093) ^ (py * 19349663)) & 15;
      bump = Math.max(0, Math.min(255, bump + grain - 7));

      cImg.data[idx] = r;
      cImg.data[idx + 1] = g;
      cImg.data[idx + 2] = bl;
      cImg.data[idx + 3] = 255;

      bImg.data[idx] = bump;
      bImg.data[idx + 1] = bump;
      bImg.data[idx + 2] = bump;
      bImg.data[idx + 3] = 255;
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = maxAnisotropy;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = maxAnisotropy;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createJerseyBackTexture(jerseyColor: string, number: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = jerseyColor;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  for (let x = 0; x < 256; x += 24) {
    ctx.fillRect(x, 0, 12, 256);
  }

  const col = new THREE.Color(jerseyColor);
  const lum = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b;
  ctx.fillStyle = lum > 0.55 ? '#111827' : '#f8fafc';
  ctx.font = 'bold 116px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 128, 134);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

class FootballerRig {
  public readonly root = new THREE.Group();

  private pelvis = new THREE.Group();
  private torso = new THREE.Group();
  private headGroup = new THREE.Group();
  private leftShoulder = new THREE.Group();
  private rightShoulder = new THREE.Group();
  private leftElbow = new THREE.Group();
  private rightElbow = new THREE.Group();

  private leftHip = new THREE.Group();
  private leftKnee = new THREE.Group();
  private leftAnkle = new THREE.Group();

  private rightHip = new THREE.Group();
  private rightKnee = new THREE.Group();
  private rightAnkle = new THREE.Group();

  private leftFootTarget = new THREE.Object3D();
  private rightFootTarget = new THREE.Object3D();
  private leftKneeTarget = new THREE.Object3D();
  private rightKneeTarget = new THREE.Object3D();
  private chestTarget = new THREE.Object3D();
  private headTarget = new THREE.Object3D();

  private jerseyMat: THREE.MeshStandardMaterial;
  private jerseyBackMat: THREE.MeshStandardMaterial;
  private shortsMat: THREE.MeshStandardMaterial;
  private socksMat: THREE.MeshStandardMaterial;
  private skinMat: THREE.MeshStandardMaterial;
  private hairMat: THREE.MeshStandardMaterial;
  private bootMat: THREE.MeshStandardMaterial;
  private soleMat: THREE.MeshStandardMaterial;

  private prevLimbPos = new Map<ContactZoneId, THREE.Vector3>();
  private limbStates: LimbWorldState[] = [];

  constructor(custom: PlayerCustomization) {
    this.jerseyMat = new THREE.MeshStandardMaterial({
      color: custom.jerseyColor,
      roughness: 0.7,
      metalness: 0.04,
    });
    this.jerseyBackMat = new THREE.MeshStandardMaterial({
      map: createJerseyBackTexture(custom.jerseyColor, custom.jerseyNumber),
      roughness: 0.7,
      metalness: 0.04,
    });
    this.shortsMat = new THREE.MeshStandardMaterial({
      color: custom.shortsColor,
      roughness: 0.76,
      metalness: 0.02,
    });
    this.socksMat = new THREE.MeshStandardMaterial({
      color: custom.socksColor,
      roughness: 0.8,
      metalness: 0.02,
    });
    this.skinMat = new THREE.MeshStandardMaterial({
      color: custom.skinTone,
      roughness: 0.6,
      metalness: 0.02,
    });
    this.hairMat = new THREE.MeshStandardMaterial({
      color: custom.hairColor,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.bootMat = new THREE.MeshStandardMaterial({
      color: custom.bootColor,
      roughness: 0.34,
      metalness: 0.18,
    });
    this.soleMat = new THREE.MeshStandardMaterial({
      color: '#111518',
      roughness: 0.55,
      metalness: 0.25,
    });

    this.buildAnatomy();
    this.applyCustomization(custom);

    const zones: ContactZoneId[] = [
      ContactZone.LEFT_FOOT,
      ContactZone.RIGHT_FOOT,
      ContactZone.LEFT_KNEE,
      ContactZone.RIGHT_KNEE,
      ContactZone.CHEST,
      ContactZone.HEAD,
    ];
    for (const z of zones) {
      this.prevLimbPos.set(z, new THREE.Vector3());
      this.limbStates.push({
        zone: z,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: z <= 2 ? 0.145 : z <= 4 ? 0.115 : 0.16,
        active: true,
      });
    }
  }

  private enableShadow(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }

  private buildAnatomy(): void {
    this.pelvis.position.set(0, 0.92, 0);
    this.root.add(this.pelvis);

    const pelvisMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.155, 0.15, 0.19, 18),
      this.shortsMat,
    );
    pelvisMesh.scale.set(1.06, 1, 0.82);
    this.pelvis.add(pelvisMesh);

    // Athletic tapered torso
    this.torso.position.set(0, 0.08, 0);
    this.pelvis.add(this.torso);

    const chestMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.146, 0.45, 20),
      this.jerseyMat,
    );
    chestMesh.position.set(0, 0.225, 0);
    chestMesh.scale.set(1.14, 1, 0.78);
    this.torso.add(chestMesh);

    // Shoulder bridge bar so deltoids integrate seamlessly
    const shoulderBridge = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.068, 0.28, 8, 14),
      this.jerseyMat,
    );
    shoulderBridge.rotation.z = Math.PI / 2;
    shoulderBridge.position.set(0, 0.39, 0);
    this.torso.add(shoulderBridge);

    // Jersey back number plate
    const numberPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.24),
      this.jerseyBackMat,
    );
    numberPlate.position.set(0, 0.24, -0.146);
    numberPlate.rotation.y = Math.PI;
    this.torso.add(numberPlate);

    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.078, 0.016, 10, 20),
      this.shortsMat,
    );
    collar.position.set(0, 0.45, 0);
    collar.rotation.x = Math.PI / 2;
    this.torso.add(collar);

    this.chestTarget.position.set(0, 0.25, 0.16);
    this.torso.add(this.chestTarget);

    // Neck & Head with subtle facial features
    this.headGroup.position.set(0, 0.46, 0);
    this.torso.add(this.headGroup);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.1, 14), this.skinMat);
    neck.position.set(0, 0.04, 0);
    this.headGroup.add(neck);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.11, 22, 20), this.skinMat);
    skull.position.set(0, 0.165, 0.01);
    skull.scale.set(0.92, 1.08, 0.98);
    this.headGroup.add(skull);

    // Eyes & eyebrows for readable human expression
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#1a1d20', roughness: 0.3 });
    for (const sx of [-0.036, 0.036]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), eyeMat);
      eye.position.set(sx, 0.175, 0.106);
      this.headGroup.add(eye);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.008, 0.012), this.hairMat);
      brow.position.set(sx, 0.198, 0.108);
      this.headGroup.add(brow);
    }

    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56),
      this.hairMat,
    );
    hair.position.set(0, 0.176, -0.006);
    hair.rotation.x = -0.24;
    hair.scale.set(0.95, 1.06, 1.02);
    this.headGroup.add(hair);

    this.headTarget.position.set(0, 0.24, 0.06);
    this.headGroup.add(this.headTarget);

    // Arms (Left & Right)
    const buildArm = (shoulder: THREE.Group, elbow: THREE.Group, sideSign: number) => {
      shoulder.position.set(sideSign * 0.215, 0.39, 0);
      this.torso.add(shoulder);

      const sleeve = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.05, 0.11, 8, 14),
        this.jerseyMat,
      );
      sleeve.position.set(0, -0.06, 0);
      shoulder.add(sleeve);

      const upperArm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.041, 0.18, 8, 12),
        this.skinMat,
      );
      upperArm.position.set(0, -0.17, 0);
      shoulder.add(upperArm);

      elbow.position.set(0, -0.28, 0);
      shoulder.add(elbow);

      const forearm = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.034, 0.19, 8, 12),
        this.skinMat,
      );
      forearm.position.set(0, -0.12, 0);
      elbow.add(forearm);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), this.skinMat);
      hand.position.set(0, -0.24, 0.01);
      hand.scale.set(0.85, 1.15, 0.65);
      elbow.add(hand);
    };
    buildArm(this.leftShoulder, this.leftElbow, -1);
    buildArm(this.rightShoulder, this.rightElbow, 1);

    // Legs (Left & Right)
    const buildLeg = (
      hip: THREE.Group,
      knee: THREE.Group,
      ankle: THREE.Group,
      footTarget: THREE.Object3D,
      kneeTarget: THREE.Object3D,
      sideSign: number,
    ) => {
      hip.position.set(sideSign * 0.102, -0.02, 0);
      this.pelvis.add(hip);

      // Rounded hip socket bridges shorts cleanly
      const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.084, 14, 12), this.shortsMat);
      hip.add(hipBall);

      const shortLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.084, 0.075, 0.21, 16),
        this.shortsMat,
      );
      shortLeg.position.set(0, -0.1, 0);
      hip.add(shortLeg);

      const thigh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.066, 0.26, 8, 14),
        this.skinMat,
      );
      thigh.position.set(0, -0.22, 0);
      hip.add(thigh);

      knee.position.set(0, -0.41, 0);
      hip.add(knee);

      kneeTarget.position.set(0, 0.03, 0.06);
      knee.add(kneeTarget);

      const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.054, 14, 12), this.skinMat);
      knee.add(kneeCap);

      const sock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.044, 0.34, 16),
        this.socksMat,
      );
      sock.position.set(0, -0.22, 0);
      knee.add(sock);

      const calfSkin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.053, 0.051, 0.08, 14),
        this.skinMat,
      );
      calfSkin.position.set(0, -0.04, 0);
      knee.add(calfSkin);

      ankle.position.set(0, -0.41, 0);
      knee.add(ankle);

      const bootGroup = new THREE.Group();
      ankle.add(bootGroup);

      const heel = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.046, 0.12, 8, 14),
        this.bootMat,
      );
      heel.rotation.x = Math.PI / 2;
      heel.position.set(0, -0.02, 0.055);
      bootGroup.add(heel);

      const toeBox = new THREE.Mesh(
        new THREE.SphereGeometry(0.048, 14, 12),
        this.bootMat,
      );
      toeBox.scale.set(0.95, 0.65, 1.35);
      toeBox.position.set(0, -0.032, 0.13);
      bootGroup.add(toeBox);

      const sole = new THREE.Mesh(
        new THREE.BoxGeometry(0.086, 0.018, 0.23),
        this.soleMat,
      );
      sole.position.set(0, -0.058, 0.065);
      bootGroup.add(sole);

      footTarget.position.set(0, 0.02, 0.085);
      ankle.add(footTarget);
    };

    buildLeg(this.leftHip, this.leftKnee, this.leftAnkle, this.leftFootTarget, this.leftKneeTarget, -1);
    buildLeg(this.rightHip, this.rightKnee, this.rightAnkle, this.rightFootTarget, this.rightKneeTarget, 1);

    this.enableShadow(this.root);
  }

  public applyCustomization(custom: PlayerCustomization): void {
    this.jerseyMat.color.set(custom.jerseyColor);
    const prevMap = this.jerseyBackMat.map;
    this.jerseyBackMat.map = createJerseyBackTexture(custom.jerseyColor, custom.jerseyNumber);
    this.jerseyBackMat.needsUpdate = true;
    prevMap?.dispose();

    this.shortsMat.color.set(custom.shortsColor);
    this.socksMat.color.set(custom.socksColor);
    this.skinMat.color.set(custom.skinTone);
    this.hairMat.color.set(custom.hairColor);
    this.bootMat.color.set(custom.bootColor);
  }

  public updatePose(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    moveVelX: number,
    moveVelZ: number,
    ballPos: THREE.Vector3,
    kickAnim: KickAnimState | null,
    isPlaying: boolean,
  ): void {
    this.root.position.set(playerX, 0, playerZ);
    this.root.rotation.y = playerYaw;

    const speed = Math.hypot(moveVelX, moveVelZ);
    const walkPhase = elapsed * 8.5;
    const moveRatio = Math.min(1, speed / 3.4);

    const idleBounce = Math.sin(elapsed * 2.4) * 0.014;
    this.pelvis.position.y = 0.91 + idleBounce - moveRatio * 0.02;

    const dx = ballPos.x - playerX;
    const dz = ballPos.z - playerZ;
    const pitchLean = THREE.MathUtils.clamp((ballPos.y - 1.1) * 0.14, -0.15, 0.22);
    this.headGroup.rotation.x = THREE.MathUtils.damp(this.headGroup.rotation.x, -pitchLean * 1.4, 10, dt);
    this.headGroup.rotation.y = THREE.MathUtils.damp(
      this.headGroup.rotation.y,
      THREE.MathUtils.clamp(dx * 0.35, -0.45, 0.45),
      10,
      dt,
    );

    let lHipX = -0.06 + Math.sin(walkPhase) * 0.34 * moveRatio;
    let lKneeX = 0.12 + Math.max(0, -Math.sin(walkPhase)) * 0.42 * moveRatio;
    let lAnkleX = -0.04;
    let lHipZ = -0.04;

    let rHipX = -0.06 - Math.sin(walkPhase) * 0.34 * moveRatio;
    let rKneeX = 0.12 + Math.max(0, Math.sin(walkPhase)) * 0.42 * moveRatio;
    let rAnkleX = -0.04;
    let rHipZ = 0.04;

    let torsoX = 0.06 + moveRatio * 0.08 + THREE.MathUtils.clamp(dz * 0.04, -0.08, 0.1);
    let torsoZ = THREE.MathUtils.clamp(-moveVelX * 0.035, -0.14, 0.14);

    let lArmX = 0.12 - Math.sin(walkPhase) * 0.26 * moveRatio;
    let rArmX = 0.12 + Math.sin(walkPhase) * 0.26 * moveRatio;
    let lArmZ = -0.18 - moveRatio * 0.08;
    let rArmZ = 0.18 + moveRatio * 0.08;

    if (kickAnim && isPlaying) {
      const t = THREE.MathUtils.clamp(kickAnim.elapsed / kickAnim.duration, 0, 1);
      const strike = Math.sin(Math.pow(t, 0.72) * Math.PI);

      if (kickAnim.side === 'left') {
        lHipX = -0.12 - strike * 1.18 * kickAnim.power;
        lKneeX = 0.15 + strike * 0.62;
        lAnkleX = 0.28 * strike;
        lHipZ = -0.08 - strike * 0.1;
        rHipX = -0.14;
        rKneeX = 0.28;
        torsoZ += 0.11 * strike;
        lArmX += 0.32 * strike;
        rArmZ += 0.22 * strike;
      } else if (kickAnim.side === 'right') {
        rHipX = -0.12 - strike * 1.18 * kickAnim.power;
        rKneeX = 0.15 + strike * 0.62;
        rAnkleX = 0.28 * strike;
        rHipZ = 0.08 + strike * 0.1;
        lHipX = -0.14;
        lKneeX = 0.28;
        torsoZ -= 0.11 * strike;
        rArmX += 0.32 * strike;
        lArmZ -= 0.22 * strike;
      } else if (kickAnim.side === 'head') {
        const jumpArc = Math.sin(t * Math.PI);
        this.pelvis.position.y += jumpArc * 0.24;
        torsoX = -0.18 * jumpArc;
        this.headGroup.rotation.x = -0.35 * jumpArc;
        lKneeX = 0.35 * jumpArc;
        rKneeX = 0.35 * jumpArc;
        lArmZ -= 0.35 * jumpArc;
        rArmZ += 0.35 * jumpArc;
      }
    }

    const damp = 18;
    this.leftHip.rotation.x = THREE.MathUtils.damp(this.leftHip.rotation.x, lHipX, damp, dt);
    this.leftHip.rotation.z = THREE.MathUtils.damp(this.leftHip.rotation.z, lHipZ, damp, dt);
    this.leftKnee.rotation.x = THREE.MathUtils.damp(this.leftKnee.rotation.x, lKneeX, damp, dt);
    this.leftAnkle.rotation.x = THREE.MathUtils.damp(this.leftAnkle.rotation.x, lAnkleX, damp, dt);

    this.rightHip.rotation.x = THREE.MathUtils.damp(this.rightHip.rotation.x, rHipX, damp, dt);
    this.rightHip.rotation.z = THREE.MathUtils.damp(this.rightHip.rotation.z, rHipZ, damp, dt);
    this.rightKnee.rotation.x = THREE.MathUtils.damp(this.rightKnee.rotation.x, rKneeX, damp, dt);
    this.rightAnkle.rotation.x = THREE.MathUtils.damp(this.rightAnkle.rotation.x, rAnkleX, damp, dt);

    this.torso.rotation.x = THREE.MathUtils.damp(this.torso.rotation.x, torsoX, damp, dt);
    this.torso.rotation.z = THREE.MathUtils.damp(this.torso.rotation.z, torsoZ, damp, dt);

    this.leftShoulder.rotation.x = THREE.MathUtils.damp(this.leftShoulder.rotation.x, lArmX, 12, dt);
    this.leftShoulder.rotation.z = THREE.MathUtils.damp(this.leftShoulder.rotation.z, lArmZ, 12, dt);
    this.leftElbow.rotation.x = -0.45;

    this.rightShoulder.rotation.x = THREE.MathUtils.damp(this.rightShoulder.rotation.x, rArmX, 12, dt);
    this.rightShoulder.rotation.z = THREE.MathUtils.damp(this.rightShoulder.rotation.z, rArmZ, 12, dt);
    this.rightElbow.rotation.x = -0.45;

    this.root.updateMatrixWorld(true);
    this.computeLimbVelocities(dt);
  }

  private computeLimbVelocities(dt: number): void {
    const invDt = dt > 1e-4 ? 1 / dt : 0;
    const targetMap: Array<[ContactZoneId, THREE.Object3D]> = [
      [ContactZone.LEFT_FOOT, this.leftFootTarget],
      [ContactZone.RIGHT_FOOT, this.rightFootTarget],
      [ContactZone.LEFT_KNEE, this.leftKneeTarget],
      [ContactZone.RIGHT_KNEE, this.rightKneeTarget],
      [ContactZone.CHEST, this.chestTarget],
      [ContactZone.HEAD, this.headTarget],
    ];

    for (let i = 0; i < targetMap.length; i++) {
      const [zone, obj] = targetMap[i];
      obj.getWorldPosition(_v1);
      const prev = this.prevLimbPos.get(zone)!;
      const st = this.limbStates[i];
      if (invDt > 0) {
        st.vx = THREE.MathUtils.clamp((_v1.x - prev.x) * invDt, -14, 14);
        st.vy = THREE.MathUtils.clamp((_v1.y - prev.y) * invDt, -14, 14);
        st.vz = THREE.MathUtils.clamp((_v1.z - prev.z) * invDt, -14, 14);
      } else {
        st.vx = st.vy = st.vz = 0;
      }
      st.x = _v1.x;
      st.y = _v1.y;
      st.z = _v1.z;
      prev.copy(_v1);
    }
  }

  public getLimbStates(): LimbWorldState[] {
    return this.limbStates;
  }
}

export class JuggleScene3D {
  public readonly isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;

  private ballMesh!: THREE.Mesh;
  private ballMat!: THREE.MeshPhysicalMaterial;
  private ballShadow!: THREE.Mesh;
  private playerShadow!: THREE.Mesh;
  private targetRing!: THREE.Mesh;
  private footballer: FootballerRig;

  private particleMesh!: THREE.InstancedMesh;
  private readonly maxParticles = 72;
  private pPos = new Float32Array(72 * 3);
  private pVel = new Float32Array(72 * 3);
  private pLife = new Float32Array(72);
  private pHead = 0;

  private currentSkinId: BallSkinId = 'classic';
  private maxAnisotropy = 1;
  private resizeObserver: ResizeObserver | null = null;
  private container: HTMLElement;

  private camPosCurrent = new THREE.Vector3(0, 2.2, 5.2);
  private camLookCurrent = new THREE.Vector3(0, 1.0, 0);
  private trauma = 0;
  private skyMesh: Sky | null = null;

  constructor(
    container: HTMLElement,
    initialSkin: BallSkinId,
    initialPlayer: PlayerCustomization,
  ) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    container.appendChild(this.renderer.domElement);

    this.maxAnisotropy = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#c8dce8');
    this.scene.fog = new THREE.FogExp2('#c8dce8', 0.0075);

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 280);
    this.camera.position.copy(this.camPosCurrent);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.setupSky();

    const hemi = new THREE.HemisphereLight('#b6dbff', '#1b4723', 0.85);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight('#fff1d6', 2.3);
    this.sunLight.position.set(14, 22, 12);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 60;
    const d = 11;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight('#93c5fd', 0.6);
    rimLight.position.set(-10, 8, -14);
    this.scene.add(rimLight);

    this.buildStadium();
    this.buildBall(initialSkin);

    this.footballer = new FootballerRig(initialPlayer);
    this.scene.add(this.footballer.root);

    this.buildShadowsAndIndicators();
    this.buildParticles();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    window.addEventListener('resize', this.handleResize);
  }

  private setupSky(): void {
    const sky = new Sky();
    sky.scale.setScalar(260);
    this.scene.add(sky);
    this.skyMesh = sky;

    const uniforms = sky.material.uniforms;
    uniforms['turbidity'].value = 4.2;
    uniforms['rayleigh'].value = 1.65;
    uniforms['mieCoefficient'].value = 0.0045;
    uniforms['mieDirectionalG'].value = 0.82;

    const sunVec = new THREE.Vector3();
    const phi = THREE.MathUtils.degToRad(90 - 26);
    const theta = THREE.MathUtils.degToRad(140);
    sunVec.setFromSphericalCoords(1, phi, theta);
    uniforms['sunPosition'].value.copy(sunVec);
  }

  private buildStadium(): void {
    const { map, bumpMap } = createTurfTextures(this.maxAnisotropy);

    const outerTurf = new THREE.Mesh(
      new THREE.CircleGeometry(140, 48),
      new THREE.MeshStandardMaterial({ color: '#1b5127', roughness: 0.94, metalness: 0 }),
    );
    outerTurf.rotation.x = -Math.PI / 2;
    outerTurf.position.y = -0.03;
    outerTurf.receiveShadow = true;
    this.scene.add(outerTurf);

    const track = new THREE.Mesh(
      new THREE.RingGeometry(24, 30, 56),
      new THREE.MeshStandardMaterial({ color: '#8c372b', roughness: 0.88, metalness: 0.02 }),
    );
    track.rotation.x = -Math.PI / 2;
    track.position.y = -0.012;
    track.receiveShadow = true;
    this.scene.add(track);

    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 42),
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map,
        bumpMap,
        bumpScale: 0.018,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.position.y = 0;
    pitch.receiveShadow = true;
    this.scene.add(pitch);

    // Perimeter stadium board — negative X repeat fixes BackSide UV horizontal flip!
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = 512;
    boardCanvas.height = 64;
    const bctx = boardCanvas.getContext('2d')!;
    bctx.fillStyle = '#0d1a13';
    bctx.fillRect(0, 0, 512, 64);
    bctx.fillStyle = '#d9f94e';
    bctx.fillRect(0, 0, 512, 6);
    bctx.fillStyle = '#f4f7f5';
    bctx.font = 'bold 20px "Barlow Condensed", sans-serif';
    bctx.textAlign = 'center';
    bctx.textBaseline = 'middle';
    bctx.fillText('THE REAL JUGGLE 3D  ·  ARENA STADIUM', 256, 36);
    const boardTex = new THREE.CanvasTexture(boardCanvas);
    boardTex.colorSpace = THREE.SRGBColorSpace;
    boardTex.wrapS = THREE.RepeatWrapping;
    boardTex.repeat.set(-14, 1);
    boardTex.anisotropy = this.maxAnisotropy;

    const perimeterRing = new THREE.Mesh(
      new THREE.CylinderGeometry(23.2, 23.2, 1.05, 56, 1, true),
      new THREE.MeshStandardMaterial({
        map: boardTex,
        roughness: 0.45,
        metalness: 0.15,
        side: THREE.BackSide,
      }),
    );
    perimeterRing.position.y = 0.52;
    this.scene.add(perimeterRing);

    // Multi-tier Stadium Bowl Stands + Roof Canopy Rim
    const tierColors = ['#2b383f', '#212b31', '#182025'];
    for (let t = 0; t < 3; t++) {
      const rIn = 30.8 + t * 4.8;
      const rOut = rIn + 4.5;
      const h = 2.0 + t * 2.8;
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(rOut, rIn, 3.0, 56, 1, true),
        new THREE.MeshStandardMaterial({
          color: tierColors[t],
          roughness: 0.85,
          metalness: 0.08,
          side: THREE.DoubleSide,
        }),
      );
      bowl.position.y = h;
      this.scene.add(bowl);
    }

    // Stadium Canopy Roof Ring
    const canopy = new THREE.Mesh(
      new THREE.RingGeometry(36, 46, 56),
      new THREE.MeshStandardMaterial({
        color: '#dce4e8',
        roughness: 0.55,
        metalness: 0.25,
        side: THREE.DoubleSide,
      }),
    );
    canopy.rotation.x = Math.PI / 2;
    canopy.position.y = 10.6;
    this.scene.add(canopy);

    // Dense continuous curved seat rows using InstancedMesh
    const seatGeo = new THREE.BoxGeometry(0.95, 0.42, 0.55);
    const seatMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.06 });
    const rowsPerTier = 6;
    const seatsPerRow = 140;
    const seatCount = rowsPerTier * seatsPerRow;
    const seats = new THREE.InstancedMesh(seatGeo, seatMat, seatCount);
    const palette = [
      new THREE.Color('#166534'),
      new THREE.Color('#1d4ed8'),
      new THREE.Color('#1e293b'),
      new THREE.Color('#b91c1c'),
      new THREE.Color('#d9f94e'),
    ];
    let sIdx = 0;
    for (let r = 0; r < rowsPerTier; r++) {
      const radius = 31.6 + r * 2.2;
      const y = 1.45 + r * 1.25;
      for (let i = 0; i < seatsPerRow; i++) {
        const angle = (i / seatsPerRow) * Math.PI * 2;
        _dummy.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        _dummy.rotation.set(0, -angle + Math.PI / 2, 0);
        _dummy.scale.set(1, 1, 1);
        _dummy.updateMatrix();
        seats.setMatrixAt(sIdx, _dummy.matrix);
        // Cluster seats by section for authentic stadium block colors
        const sectionIdx = Math.floor(i / 14) + r;
        const col = (i % 7 === 0) ? palette[4] : palette[sectionIdx % 4];
        seats.setColorAt(sIdx, col);
        sIdx++;
      }
    }
    seats.instanceMatrix.needsUpdate = true;
    if (seats.instanceColor) seats.instanceColor.needsUpdate = true;
    seats.computeBoundingSphere();
    this.scene.add(seats);

    // 4 Tall Floodlight Towers framing the skyline
    const mastMat = new THREE.MeshStandardMaterial({ color: '#4b5563', metalness: 0.72, roughness: 0.35 });
    const housingMat = new THREE.MeshStandardMaterial({ color: '#1f2937', metalness: 0.5, roughness: 0.4 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fffbeb',
      emissive: '#fef3c7',
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });

    const corners = [
      [34, 34],
      [-34, 34],
      [34, -34],
      [-34, -34],
    ];
    for (const [cx, cz] of corners) {
      const tower = new THREE.Group();
      tower.position.set(cx, 0, cz);
      tower.lookAt(0, 0, 0);

      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 2.2, 10), housingMat);
      base.position.y = 1.1;
      tower.add(base);

      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.75, 22, 10), mastMat);
      mast.position.y = 12;
      tower.add(mast);

      const head = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.6, 0.6), housingMat);
      head.position.set(0, 23, 0.3);
      head.rotation.x = 0.32;
      tower.add(head);

      const lamps = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 2.1), lampMat);
      lamps.position.set(0, 23, 0.64);
      lamps.rotation.x = 0.32;
      tower.add(lamps);

      this.scene.add(tower);
    }

    // Two distant goals
    const postMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.28, metalness: 0.35 });
    const netMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      wireframe: true,
      transparent: true,
      opacity: 0.42,
    });
    for (const gz of [-19.4, 19.4]) {
      const goal = new THREE.Group();
      goal.position.set(0, 0, gz);
      if (gz > 0) goal.rotation.y = Math.PI;

      const leftPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.44, 12), postMat);
      leftPost.position.set(-3.66, 1.22, 0);
      const rightPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.44, 12), postMat);
      rightPost.position.set(3.66, 1.22, 0);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 7.44, 12), postMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, 2.44, 0);
      const net = new THREE.Mesh(new THREE.BoxGeometry(7.3, 2.4, 1.8), netMat);
      net.position.set(0, 1.2, -0.95);
      goal.add(leftPost, rightPost, crossbar, net);
      this.scene.add(goal);
    }
  }

  private buildBall(skinId: BallSkinId): void {
    const spec = getSkinById(skinId);
    const { map, bumpMap } = createBallTextures(spec, this.maxAnisotropy);

    this.ballMat = new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map,
      bumpMap,
      bumpScale: 0.008,
      roughness: spec.roughness,
      metalness: spec.metalness,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
    });

    const geo = new THREE.SphereGeometry(0.115, 36, 28);
    this.ballMesh = new THREE.Mesh(geo, this.ballMat);
    this.ballMesh.castShadow = true;
    this.ballMesh.receiveShadow = true;
    this.ballMesh.position.set(0, 1.35, 0.42);
    this.scene.add(this.ballMesh);
    this.currentSkinId = skinId;
  }

  private buildShadowsAndIndicators(): void {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(c);

    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.6,
    });

    this.ballShadow = new THREE.Mesh(new THREE.CircleGeometry(0.28, 24), shadowMat.clone());
    this.ballShadow.rotation.x = -Math.PI / 2;
    this.ballShadow.position.y = 0.016;
    this.scene.add(this.ballShadow);

    this.playerShadow = new THREE.Mesh(new THREE.CircleGeometry(0.52, 24), shadowMat);
    this.playerShadow.rotation.x = -Math.PI / 2;
    this.playerShadow.position.y = 0.014;
    this.scene.add(this.playerShadow);

    const ringGeo = new THREE.RingGeometry(0.18, 0.23, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#d9f94e',
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.targetRing = new THREE.Mesh(ringGeo, ringMat);
    this.targetRing.rotation.x = -Math.PI / 2;
    this.targetRing.position.y = 0.022;
    this.scene.add(this.targetRing);
  }

  private buildParticles(): void {
    const geo = new THREE.BoxGeometry(0.032, 0.032, 0.032);
    const mat = new THREE.MeshBasicMaterial({ color: '#d9f94e' });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, this.maxParticles);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < this.maxParticles; i++) {
      _dummy.position.set(0, -10, 0);
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.particleMesh);
  }

  public spawnImpactBurst(x: number, y: number, z: number, colorHex: string, count = 10): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = this.pHead;
      this.pHead = (this.pHead + 1) % this.maxParticles;
      this.pPos[idx * 3] = x + (Math.random() - 0.5) * 0.1;
      this.pPos[idx * 3 + 1] = Math.max(0.04, y);
      this.pPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.1;

      const angle = Math.random() * Math.PI * 2;
      const spd = 1.1 + Math.random() * 2.2;
      this.pVel[idx * 3] = Math.cos(angle) * spd;
      this.pVel[idx * 3 + 1] = 1.4 + Math.random() * 2.1;
      this.pVel[idx * 3 + 2] = Math.sin(angle) * spd;
      this.pLife[idx] = 0.42 + Math.random() * 0.24;
      this.particleMesh.setColorAt(idx, col);
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  public addCameraTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public setBallSkin(skinId: BallSkinId): void {
    if (skinId === this.currentSkinId) return;
    const spec = getSkinById(skinId);
    const { map, bumpMap } = createBallTextures(spec, this.maxAnisotropy);
    this.ballMat.map?.dispose();
    this.ballMat.bumpMap?.dispose();
    this.ballMat.map = map;
    this.ballMat.bumpMap = bumpMap;
    this.ballMat.roughness = spec.roughness;
    this.ballMat.metalness = spec.metalness;
    this.ballMat.needsUpdate = true;
    this.currentSkinId = skinId;
  }

  public setPlayerCustomization(custom: PlayerCustomization): void {
    this.footballer.applyCustomization(custom);
  }

  public getFootballer(): FootballerRig {
    return this.footballer;
  }

  public updateVisuals(
    dt: number,
    elapsed: number,
    ballX: number,
    ballY: number,
    ballZ: number,
    quatX: number,
    quatY: number,
    quatZ: number,
    quatW: number,
    playerX: number,
    playerZ: number,
    playerYaw: number,
    moveVelX: number,
    moveVelZ: number,
    kickAnim: KickAnimState | null,
    cameraPreset: CameraPreset,
    showTrajectory: boolean,
    isTitle: boolean,
  ): void {
    this.ballMesh.position.set(ballX, ballY, ballZ);
    this.ballMesh.quaternion.set(quatX, quatY, quatZ, quatW);

    const heightNorm = THREE.MathUtils.clamp((ballY - 0.115) / 2.6, 0, 1);
    const shadowScale = THREE.MathUtils.lerp(1.0, 0.42, heightNorm);
    this.ballShadow.position.set(ballX, 0.016, ballZ);
    this.ballShadow.scale.setScalar(shadowScale);
    (this.ballShadow.material as THREE.MeshBasicMaterial).opacity = THREE.MathUtils.lerp(
      0.58,
      0.16,
      heightNorm,
    );

    this.playerShadow.position.set(playerX, 0.014, playerZ);

    this.targetRing.visible = showTrajectory && !isTitle;
    if (this.targetRing.visible) {
      this.targetRing.position.set(ballX, 0.022, ballZ);
      const pulse = 0.85 + Math.sin(elapsed * 8) * 0.12;
      this.targetRing.scale.setScalar(pulse);
    }

    _v3.set(ballX, ballY, ballZ);
    this.footballer.updatePose(
      dt,
      elapsed,
      playerX,
      playerZ,
      playerYaw,
      moveVelX,
      moveVelZ,
      _v3,
      kickAnim,
      !isTitle,
    );

    for (let i = 0; i < this.maxParticles; i++) {
      if (this.pLife[i] > 0) {
        this.pLife[i] -= dt;
        this.pVel[i * 3 + 1] -= 9.8 * dt;
        this.pPos[i * 3] += this.pVel[i * 3] * dt;
        this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt;
        this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt;
        if (this.pPos[i * 3 + 1] < 0.02) {
          this.pPos[i * 3 + 1] = 0.02;
          this.pVel[i * 3 + 1] *= -0.3;
        }
        const s = Math.max(0, this.pLife[i] / 0.5);
        _dummy.position.set(this.pPos[i * 3], this.pPos[i * 3 + 1], this.pPos[i * 3 + 2]);
        _dummy.rotation.set(i + elapsed * 4, elapsed * 3, 0);
        _dummy.scale.setScalar(s);
      } else {
        _dummy.position.set(0, -10, 0);
        _dummy.scale.setScalar(0);
      }
      _dummy.updateMatrix();
      this.particleMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;

    if (isTitle) {
      const orbitA = elapsed * 0.22;
      _v1.set(
        Math.sin(orbitA) * 3.8 + 0.75,
        1.75 + Math.sin(elapsed * 0.4) * 0.14,
        Math.cos(orbitA) * 3.8,
      );
      _v2.set(-0.55, 1.05, 0.15);
    } else {
      const midX = THREE.MathUtils.lerp(playerX, ballX, 0.45);
      const midY = THREE.MathUtils.clamp(THREE.MathUtils.lerp(0.95, ballY, 0.52), 0.85, 2.2);
      const midZ = THREE.MathUtils.lerp(playerZ, ballZ, 0.45);

      if (cameraPreset === 'low_action') {
        _v1.set(midX + 1.65, 1.05 + ballY * 0.22, midZ + 3.15);
      } else if (cameraPreset === 'dynamic') {
        _v1.set(midX + Math.sin(elapsed * 0.35) * 0.45, 1.85 + ballY * 0.28, midZ + 3.85);
      } else {
        _v1.set(midX + 1.25, 1.92 + ballY * 0.2, midZ + 4.1);
      }
      _v2.set(midX, midY, midZ);
    }

    const camLambda = isTitle ? 4.5 : 7.5;
    this.camPosCurrent.x = THREE.MathUtils.damp(this.camPosCurrent.x, _v1.x, camLambda, dt);
    this.camPosCurrent.y = THREE.MathUtils.damp(this.camPosCurrent.y, _v1.y, camLambda, dt);
    this.camPosCurrent.z = THREE.MathUtils.damp(this.camPosCurrent.z, _v1.z, camLambda, dt);

    this.camLookCurrent.x = THREE.MathUtils.damp(this.camLookCurrent.x, _v2.x, camLambda, dt);
    this.camLookCurrent.y = THREE.MathUtils.damp(this.camLookCurrent.y, _v2.y, camLambda, dt);
    this.camLookCurrent.z = THREE.MathUtils.damp(this.camLookCurrent.z, _v2.z, camLambda, dt);

    this.camera.position.copy(this.camPosCurrent);
    if (this.trauma > 0.001) {
      const shake = this.trauma * this.trauma * 0.07;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
      this.trauma = Math.max(0, this.trauma - dt * 2.8);
    }
    this.camera.lookAt(this.camLookCurrent);

    this.sunLight.position.set(playerX + 14, 22, playerZ + 12);
    this.sunLight.target.position.set(playerX, 0, playerZ);
    this.sunLight.target.updateMatrixWorld();
  }

  public renderFrame(): void {
    this.renderer.render(this.scene, this.camera);
  }

  public getGlContext(): WebGL2RenderingContext | null {
    return this.renderer.getContext() as WebGL2RenderingContext;
  }

  public handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  public dispose(): void {
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) {
          mat?.dispose();
        }
      }
    });
    this.skyMesh?.geometry.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
