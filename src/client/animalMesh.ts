import * as THREE from 'three';
import { RAFT } from '../shared/constants.js';

export interface AnimalRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelCtx: CanvasRenderingContext2D;
  labelTexture: THREE.CanvasTexture;
  lastLabelKey: string;
}

const SHARED_GEO = {
  body: new THREE.SphereGeometry(0.38, 14, 12),
  head: new THREE.SphereGeometry(0.3, 14, 12),
  eyeWhite: new THREE.SphereGeometry(0.068, 8, 8),
  eyePupil: new THREE.SphereGeometry(0.036, 8, 8),
  snout: new THREE.SphereGeometry(0.12, 10, 8),
  beak: new THREE.ConeGeometry(0.11, 0.22, 8),
  earRound: new THREE.SphereGeometry(0.1, 8, 8),
  earLong: new THREE.CapsuleGeometry(0.06, 0.22, 4, 8),
  earPointy: new THREE.ConeGeometry(0.09, 0.22, 6),
  foot: new THREE.SphereGeometry(0.11, 8, 8),
  tail: new THREE.SphereGeometry(0.09, 8, 8)
};

const EYE_WHITE_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
const EYE_PUPIL_MAT = new THREE.MeshBasicMaterial({ color: 0x0f172a });

export function createAnimalRig(
  species: string,
  colorHex: string,
  name: string,
  isLocal: boolean
): AnimalRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(RAFT.characterScale);
  root.add(bodyPivot);

  const mainMat = new THREE.MeshLambertMaterial({ color: colorHex });
  const bellyMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(colorHex).lerp(new THREE.Color('#ffffff'), 0.45)
  });
  const accentMat = new THREE.MeshLambertMaterial({
    color: species === 'duck' ? '#facc15' : species === 'panda' ? '#1e293b' : '#fecdd3'
  });

  // Chubby cartoon body (facing +X)
  const body = new THREE.Mesh(SHARED_GEO.body, mainMat);
  body.scale.set(1.0, 1.05, 0.95);
  body.position.set(0, 0.46, 0);
  bodyPivot.add(body);

  // Head slightly forward toward +X
  const head = new THREE.Mesh(SHARED_GEO.head, mainMat);
  head.position.set(0.1, 0.88, 0);
  bodyPivot.add(head);

  // Expressive eyes on +X face
  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(SHARED_GEO.eyeWhite, EYE_WHITE_MAT);
    ew.position.set(0.33, 0.94, side * 0.12);
    bodyPivot.add(ew);

    const ep = new THREE.Mesh(SHARED_GEO.eyePupil, EYE_PUPIL_MAT);
    ep.position.set(0.38, 0.94, side * 0.12);
    bodyPivot.add(ep);
  }

  // Species-distinct ears & snout
  if (species === 'duck') {
    const beak = new THREE.Mesh(SHARED_GEO.beak, accentMat);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.42, 0.84, 0);
    bodyPivot.add(beak);
  } else {
    const snout = new THREE.Mesh(SHARED_GEO.snout, species === 'pig' ? accentMat : bellyMat);
    snout.scale.set(0.85, 0.72, 1.05);
    snout.position.set(0.36, 0.83, 0);
    bodyPivot.add(snout);
  }

  for (const side of [-1, 1]) {
    if (species === 'bunny') {
      const ear = new THREE.Mesh(SHARED_GEO.earLong, mainMat);
      ear.position.set(0.05, 1.24, side * 0.12);
      ear.rotation.z = -0.15;
      bodyPivot.add(ear);
    } else if (species === 'fox' || species === 'cat') {
      const ear = new THREE.Mesh(SHARED_GEO.earPointy, species === 'fox' ? mainMat : bellyMat);
      ear.position.set(0.06, 1.18, side * 0.16);
      bodyPivot.add(ear);
    } else if (species !== 'duck') {
      const ear = new THREE.Mesh(
        SHARED_GEO.earRound,
        species === 'panda' ? accentMat : mainMat
      );
      ear.position.set(0.06, 1.13, side * 0.19);
      if (species === 'frog') {
        ear.position.set(0.18, 1.12, side * 0.15);
      }
      bodyPivot.add(ear);
    }
  }

  // Cute tail on -X back (where green fart cloud emits)
  const tail = new THREE.Mesh(SHARED_GEO.tail, bellyMat);
  tail.position.set(-0.36, 0.42, 0);
  bodyPivot.add(tail);

  // Feet
  const footMat = species === 'duck' ? accentMat : bellyMat;
  const leftFoot = new THREE.Mesh(SHARED_GEO.foot, footMat);
  leftFoot.scale.set(1.2, 0.65, 0.9);
  leftFoot.position.set(0.04, 0.08, -0.17);
  bodyPivot.add(leftFoot);

  const rightFoot = new THREE.Mesh(SHARED_GEO.foot, footMat);
  rightFoot.scale.set(1.2, 0.65, 0.9);
  rightFoot.position.set(0.04, 0.08, 0.17);
  bodyPivot.add(rightFoot);

  // Crisp billboarded name + gas bar sprite
  const labelCanvas = document.createElement('canvas');
  labelCanvas.width = 256;
  labelCanvas.height = 80;
  const labelCtx = labelCanvas.getContext('2d')!;
  const labelTexture = new THREE.CanvasTexture(labelCanvas);
  labelTexture.minFilter = THREE.LinearFilter;
  const spriteMat = new THREE.SpriteMaterial({
    map: labelTexture,
    transparent: true,
    depthTest: false
  });
  const labelSprite = new THREE.Sprite(spriteMat);
  labelSprite.position.set(0, 1.22, 0);
  labelSprite.scale.set(1.55, 0.48, 1);
  root.add(labelSprite);

  const rig: AnimalRig = {
    root,
    bodyPivot,
    leftFoot,
    rightFoot,
    labelSprite,
    labelCanvas,
    labelCtx,
    labelTexture,
    lastLabelKey: ''
  };

  updateAnimalLabel(rig, name, 100, isLocal, true);
  return rig;
}

export function updateAnimalLabel(
  rig: AnimalRig,
  name: string,
  gas: number,
  isLocal: boolean,
  connected: boolean
): void {
  const quantGas = Math.round(gas / 4) * 4;
  const key = `${name}|${quantGas}|${isLocal ? 1 : 0}|${connected ? 1 : 0}`;
  if (key === rig.lastLabelKey) return;
  rig.lastLabelKey = key;

  const ctx = rig.labelCtx;
  const w = rig.labelCanvas.width;
  const h = rig.labelCanvas.height;
  ctx.clearRect(0, 0, w, h);

  const display = connected ? (isLocal ? `${name} (You)` : name) : `${name} (Away)`;
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  const textW = Math.min(220, ctx.measureText(display).width + 26);
  const pillX = (w - textW) * 0.5;

  ctx.fillStyle = isLocal ? 'rgba(15, 23, 42, 0.88)' : 'rgba(15, 23, 42, 0.72)';
  ctx.beginPath();
  ctx.roundRect(pillX, 6, textW, 38, 12);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = !connected ? '#94a3b8' : isLocal ? '#fde047' : '#f8fafc';
  ctx.fillText(display, w * 0.5, 25, 206);

  // Individual gas bar below name
  const barW = 112;
  const barH = 12;
  const barX = (w - barW) * 0.5;
  const barY = 52;
  const ratio = Math.max(0, Math.min(1, gas / 100));

  ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
  ctx.beginPath();
  ctx.roundRect(barX - 2, barY - 2, barW + 4, barH + 4, 6);
  ctx.fill();

  if (ratio > 0) {
    ctx.fillStyle = ratio > 0.35 ? '#84cc16' : ratio > 0.15 ? '#fbbf24' : '#fb7185';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * ratio, barH, 4);
    ctx.fill();
  }

  rig.labelTexture.needsUpdate = true;
}

export function animateAnimalRig(
  rig: AnimalRig,
  timeSec: number,
  moveSpeedNorm: number,
  isFarting: boolean,
  connected: boolean
): void {
  rig.bodyPivot.visible = connected || Math.floor(timeSec * 4) % 2 === 0;

  if (moveSpeedNorm > 0.08) {
    const stride = Math.sin(timeSec * 15) * 0.16 * moveSpeedNorm;
    rig.leftFoot.position.x = 0.04 + stride;
    rig.rightFoot.position.x = 0.04 - stride;
    rig.bodyPivot.position.y = Math.abs(Math.sin(timeSec * 15)) * 0.07 * moveSpeedNorm;
    rig.bodyPivot.rotation.x = Math.cos(timeSec * 15) * 0.08 * moveSpeedNorm;
  } else {
    rig.leftFoot.position.x = 0.04;
    rig.rightFoot.position.x = 0.04;
    rig.bodyPivot.position.y = Math.sin(timeSec * 3) * 0.02;
    rig.bodyPivot.rotation.x = 0;
  }

  // Lean forward slightly when jet-farting
  rig.bodyPivot.rotation.z = isFarting ? -0.18 + Math.sin(timeSec * 36) * 0.05 : 0;
}
