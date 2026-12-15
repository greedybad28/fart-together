import * as THREE from 'three';
import { AccessoryId, RAFT } from '../shared/constants.js';

export interface AnimalRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  labelAnchor: THREE.Object3D;
  leftFoot: THREE.Mesh;
  rightFoot: THREE.Mesh;
  rippleMesh: THREE.Mesh;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelCtx: CanvasRenderingContext2D;
  labelTexture: THREE.CanvasTexture;
  lastLabelKey: string;
}

const SHARED_GEO = {
  body: new THREE.CapsuleGeometry(0.35, 0.48, 5, 10),
  head: new THREE.SphereGeometry(0.34, 12, 10),
  eyeWhite: new THREE.SphereGeometry(0.08, 7, 7),
  eyePupil: new THREE.SphereGeometry(0.044, 7, 7),
  snout: new THREE.SphereGeometry(0.14, 8, 7),
  beak: new THREE.ConeGeometry(0.13, 0.26, 7),
  earRound: new THREE.SphereGeometry(0.115, 7, 7),
  earLong: new THREE.CapsuleGeometry(0.07, 0.26, 4, 7),
  earPointy: new THREE.ConeGeometry(0.1, 0.25, 6),
  hand: new THREE.SphereGeometry(0.125, 7, 7),
  foot: new THREE.SphereGeometry(0.15, 7, 7),
  tail: new THREE.SphereGeometry(0.105, 7, 7),
  ripple: new THREE.RingGeometry(0.34, 0.56, 16)
};
SHARED_GEO.ripple.rotateX(-Math.PI / 2);

const EYE_WHITE_MAT = new THREE.MeshBasicMaterial({ color: 0xffffff });
const EYE_PUPIL_MAT = new THREE.MeshBasicMaterial({ color: 0x0f172a });
const RIPPLE_MAT = new THREE.MeshBasicMaterial({
  color: '#e0f2fe',
  transparent: true,
  opacity: 0.55,
  side: THREE.DoubleSide
});

export function createAnimalRig(
  species: string,
  colorHex: string,
  accessory: AccessoryId,
  name: string,
  isLocal: boolean
): AnimalRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  bodyPivot.scale.setScalar(RAFT.characterScale);
  root.add(bodyPivot);

  const mainMat = new THREE.MeshLambertMaterial({ color: colorHex, flatShading: true });
  const bellyMat = new THREE.MeshLambertMaterial({
    color: new THREE.Color(colorHex).lerp(new THREE.Color('#ffffff'), 0.45),
    flatShading: true
  });
  const accentMat = new THREE.MeshLambertMaterial({
    color: species === 'duck' ? '#facc15' : species === 'panda' ? '#1e293b' : '#fecdd3',
    flatShading: true
  });

  // Gripping hands reaching inward (+X) onto outer rim of buoy
  for (const side of [-1, 1]) {
    const hand = new THREE.Mesh(SHARED_GEO.hand, bellyMat);
    hand.position.set(0.18, 0.28, side * 0.22);
    bodyPivot.add(hand);
  }

  // Head peeking above water near rim
  const head = new THREE.Mesh(SHARED_GEO.head, mainMat);
  head.position.set(-0.22, 0.34, 0);
  bodyPivot.add(head);

  for (const side of [-1, 1]) {
    const ew = new THREE.Mesh(SHARED_GEO.eyeWhite, EYE_WHITE_MAT);
    ew.position.set(0.0, 0.4, side * 0.11);
    bodyPivot.add(ew);

    const ep = new THREE.Mesh(SHARED_GEO.eyePupil, EYE_PUPIL_MAT);
    ep.position.set(0.05, 0.4, side * 0.11);
    bodyPivot.add(ep);
  }

  if (species === 'duck') {
    const beak = new THREE.Mesh(SHARED_GEO.beak, accentMat);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.08, 0.31, 0);
    bodyPivot.add(beak);
  } else {
    const snout = new THREE.Mesh(SHARED_GEO.snout, species === 'pig' ? accentMat : bellyMat);
    snout.scale.set(0.85, 0.72, 1.05);
    snout.position.set(0.03, 0.3, 0);
    bodyPivot.add(snout);
  }

  for (const side of [-1, 1]) {
    if (species === 'bunny') {
      const ear = new THREE.Mesh(SHARED_GEO.earLong, mainMat);
      ear.position.set(-0.26, 0.68, side * 0.11);
      ear.rotation.z = 0.2;
      bodyPivot.add(ear);
    } else if (species === 'fox' || species === 'cat') {
      const ear = new THREE.Mesh(SHARED_GEO.earPointy, species === 'fox' ? mainMat : bellyMat);
      ear.position.set(-0.24, 0.62, side * 0.14);
      bodyPivot.add(ear);
    } else if (species !== 'duck') {
      const ear = new THREE.Mesh(
        SHARED_GEO.earRound,
        species === 'panda' ? accentMat : mainMat
      );
      ear.position.set(-0.24, 0.56, side * 0.17);
      bodyPivot.add(ear);
    }
  }

  // Optional 3D Cartoon Accessory
  if (accessory === 'sunglasses') {
    const shadesMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.34), shadesMat);
    bar.position.set(0.06, 0.4, 0);
    bodyPivot.add(bar);
  } else if (accessory === 'snorkel') {
    const tubeMat = new THREE.MeshLambertMaterial({ color: '#facc15', flatShading: true });
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.45, 6), tubeMat);
    pipe.position.set(-0.1, 0.55, 0.26);
    bodyPivot.add(pipe);
  } else if (accessory === 'bandana') {
    const bandMat = new THREE.MeshLambertMaterial({ color: '#ef4444', flatShading: true });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 10), bandMat);
    band.position.set(-0.22, 0.46, 0);
    bodyPivot.add(band);
  } else if (accessory === 'propeller') {
    const capMat = new THREE.MeshLambertMaterial({ color: '#3b82f6', flatShading: true });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 9, 6), capMat);
    dome.scale.set(1, 0.6, 1);
    dome.position.set(-0.22, 0.57, 0);
    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.03, 0.07),
      new THREE.MeshBasicMaterial({ color: '#facc15' })
    );
    blade.position.set(-0.22, 0.72, 0);
    bodyPivot.add(dome, blade);
  }

  // Horizontal swimming torso extending outward (-X) into water
  const body = new THREE.Mesh(SHARED_GEO.body, mainMat);
  body.rotation.z = Math.PI / 2 - 0.18;
  body.position.set(-0.68, 0.02, 0);
  bodyPivot.add(body);

  const tail = new THREE.Mesh(SHARED_GEO.tail, bellyMat);
  tail.position.set(-1.02, 0.12, 0);
  bodyPivot.add(tail);

  const footMat = species === 'duck' ? accentMat : bellyMat;
  const leftFoot = new THREE.Mesh(SHARED_GEO.foot, footMat);
  leftFoot.scale.set(1.4, 0.65, 0.9);
  leftFoot.position.set(-1.26, -0.05, -0.15);
  bodyPivot.add(leftFoot);

  const rightFoot = new THREE.Mesh(SHARED_GEO.foot, footMat);
  rightFoot.scale.set(1.4, 0.65, 0.9);
  rightFoot.position.set(-1.26, -0.05, 0.15);
  bodyPivot.add(rightFoot);

  const rippleMesh = new THREE.Mesh(SHARED_GEO.ripple, RIPPLE_MAT);
  rippleMesh.position.set(-0.78, -0.12, 0);
  bodyPivot.add(rippleMesh);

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
  const labelAnchor = new THREE.Object3D();
  labelAnchor.position.set(-0.35, 1.1, 0);
  root.add(labelAnchor);

  const labelSprite = new THREE.Sprite(spriteMat);
  labelSprite.position.set(-0.35, 1.08, 0);
  labelSprite.scale.set(1.55, 0.48, 1);
  // Crisp HTML screen-space labels replace distance-shrinking 3D sprites
  labelSprite.visible = false;
  root.add(labelSprite);

  const rig: AnimalRig = {
    root,
    bodyPivot,
    labelAnchor,
    leftFoot,
    rightFoot,
    rippleMesh,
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
  connected: boolean,
  isShocked = false
): void {
  rig.bodyPivot.visible = connected || Math.floor(timeSec * 4) % 2 === 0;

  const kickSpeed = isShocked ? 32 : isFarting ? 26 : moveSpeedNorm > 0.08 ? 16 : 6.2;
  const kickAmp = isShocked ? 0.24 : isFarting ? 0.2 : moveSpeedNorm > 0.08 ? 0.14 : 0.06;
  const kick = Math.sin(timeSec * kickSpeed) * kickAmp;

  rig.leftFoot.position.y = -0.05 + kick;
  rig.rightFoot.position.y = -0.05 - kick;

  const hop = isShocked
    ? Math.abs(Math.sin(timeSec * 24)) * 0.24
    : isFarting
      ? Math.sin(timeSec * 16) * 0.04
      : Math.sin(timeSec * 3.8) * 0.03;
  rig.bodyPivot.position.y = hop;
  rig.bodyPivot.rotation.x = isShocked
    ? Math.sin(timeSec * 30) * 0.22
    : isFarting
      ? Math.sin(timeSec * 28) * 0.14
      : Math.sin(timeSec * 4.5) * 0.05;
  rig.bodyPivot.rotation.z = isFarting ? -0.14 : isShocked ? Math.cos(timeSec * 24) * 0.18 : 0;

  const rippleScale = 1 + Math.sin(timeSec * (isFarting ? 14 : 4.5)) * 0.18;
  rig.rippleMesh.scale.setScalar(rippleScale);
}
