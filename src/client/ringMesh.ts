import * as THREE from 'three';
import { BUOY_SKINS, BuoySkinId, PLAYER_THEMES, RAFT } from '../shared/constants.js';
import { getSectorBounds } from '../shared/simulation.js';

export interface RingMeshHandle {
  ringGroup: THREE.Group;
  sectorGroup: THREE.Group;
  setSkin: (skinId: BuoySkinId) => void;
  rebuildSectors: (
    sectorCount: number,
    localSectorIndex: number,
    sectorColors?: readonly string[]
  ) => void;
}

/**
 * Hollow circular floating buoy with 5 unlockable skins and dynamic 360° / N
 * colored perimeter arcs matching each player's chosen colour.
 */
export function createFloatingRingMesh(): RingMeshHandle {
  const ringGroup = new THREE.Group();
  const decorGroup = new THREE.Group();
  const sectorGroup = new THREE.Group();
  ringGroup.add(decorGroup, sectorGroup);

  const baseMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
  const baseGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius, 12, 40);
  baseGeo.rotateX(Math.PI / 2);
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = 0.08;
  ringGroup.add(baseMesh);

  let currentSkin: BuoySkinId | '' = '';

  const setSkin = (skinId: BuoySkinId): void => {
    if (currentSkin === skinId) return;
    currentSkin = skinId;

    while (decorGroup.children.length > 0) {
      const child = decorGroup.children[0] as THREE.Mesh;
      decorGroup.remove(child);
      child.geometry.dispose();
    }

    const skinDef = BUOY_SKINS.find((s) => s.id === skinId) ?? BUOY_SKINS[0];
    baseMat.color.set(skinDef.baseColor);

    if (skinId === 'classic') {
      const ropeMat = new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true });
      const ropeGeo = new THREE.TorusGeometry(RAFT.ringRadius + RAFT.tubeRadius + 0.04, 0.05, 6, 40);
      ropeGeo.rotateX(Math.PI / 2);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      rope.position.y = 0.1;
      decorGroup.add(rope);
    } else if (skinId === 'flamingo') {
      const pinkMat = new THREE.MeshLambertMaterial({ color: '#fb7185', flatShading: true });
      const beakMat = new THREE.MeshLambertMaterial({ color: '#1e293b', flatShading: true });
      // Graceful curved flamingo neck + head at front (-Z)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.35, 8), pinkMat);
      neck.position.set(0, 0.78, -RAFT.ringRadius);
      neck.rotation.x = 0.25;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 8), pinkMat);
      head.position.set(0, 1.44, -RAFT.ringRadius - 0.18);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 7), beakMat);
      beak.rotation.x = -Math.PI * 0.6;
      beak.position.set(0, 1.36, -RAFT.ringRadius - 0.42);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.65, 7), pinkMat);
      tail.rotation.x = -Math.PI * 0.35;
      tail.position.set(0, 0.45, RAFT.ringRadius + 0.12);
      decorGroup.add(neck, head, beak, tail);
    } else if (skinId === 'donut') {
      const icingMat = new THREE.MeshLambertMaterial({ color: '#fbcfe8', flatShading: true });
      const icingGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius * 0.75, 8, 36);
      icingGeo.rotateX(Math.PI / 2);
      const icing = new THREE.Mesh(icingGeo, icingMat);
      icing.position.y = 0.22;
      decorGroup.add(icing);

      const sprinkleColors = ['#38bdf8', '#facc15', '#4ade80', '#f43f5e'];
      const sprGeo = new THREE.BoxGeometry(0.18, 0.06, 0.07);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const sprMat = new THREE.MeshBasicMaterial({ color: sprinkleColors[i % sprinkleColors.length] });
        const spr = new THREE.Mesh(sprGeo.clone(), sprMat);
        spr.position.set(
          Math.cos(a) * RAFT.ringRadius,
          0.49,
          Math.sin(a) * RAFT.ringRadius
        );
        spr.rotation.y = a * 2;
        decorGroup.add(spr);
      }
    } else if (skinId === 'hazard') {
      const darkMat = new THREE.MeshLambertMaterial({ color: '#1e293b', flatShading: true });
      const stripeGeo = new THREE.TorusGeometry(RAFT.tubeRadius + 0.055, 0.08, 7, 14);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const stripe = new THREE.Mesh(stripeGeo.clone(), darkMat);
        stripe.position.set(Math.cos(a) * RAFT.ringRadius, 0.08, Math.sin(a) * RAFT.ringRadius);
        stripe.rotation.y = -a + Math.PI / 2;
        decorGroup.add(stripe);
      }
    } else if (skinId === 'pirate_wheel') {
      const brassMat = new THREE.MeshLambertMaterial({ color: '#f59e0b', flatShading: true });
      const pegGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.55, 7);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const peg = new THREE.Mesh(pegGeo.clone(), brassMat);
        const r = RAFT.ringRadius + RAFT.tubeRadius + 0.22;
        peg.position.set(Math.cos(a) * r, 0.1, Math.sin(a) * r);
        peg.rotation.z = Math.PI / 2;
        peg.rotation.y = -a;
        decorGroup.add(peg);
      }
    }
  };

  const rebuildSectors = (
    sectorCount: number,
    localSectorIndex: number,
    sectorColors?: readonly string[]
  ): void => {
    while (sectorGroup.children.length > 0) {
      const child = sectorGroup.children[0] as THREE.Mesh;
      sectorGroup.remove(child);
      child.geometry.dispose();
    }

    const dividerGeo = new THREE.TorusGeometry(RAFT.tubeRadius + 0.07, 0.065, 8, 16);
    const dividerMat = new THREE.MeshLambertMaterial({ color: '#0f172a', flatShading: true });

    for (let i = 0; i < sectorCount; i++) {
      const bounds = getSectorBounds(i, sectorCount);
      const theme = PLAYER_THEMES[i % PLAYER_THEMES.length];
      const chosenColor = sectorColors?.[i] || theme.color;
      const isOwn = i === localSectorIndex;

      const arcPad = sectorCount > 1 ? 0.04 : 0;
      const arcSpan = Math.max(0.1, bounds.spanRadians - arcPad * 2);
      const arcSegs = Math.max(8, Math.ceil((arcSpan / (Math.PI * 2)) * 44));

      const arcGeo = new THREE.TorusGeometry(
        RAFT.ringRadius,
        RAFT.tubeRadius + (isOwn ? 0.05 : 0.03),
        10,
        arcSegs,
        arcSpan
      );
      arcGeo.rotateX(Math.PI / 2);

      const zoneColor = new THREE.Color(chosenColor);
      if (!isOwn) {
        zoneColor.lerp(new THREE.Color('#334155'), 0.16);
      }

      const arcMat = new THREE.MeshLambertMaterial({
        color: zoneColor,
        flatShading: true
      });
      const arcMesh = new THREE.Mesh(arcGeo, arcMat);
      arcMesh.position.y = 0.095;
      arcMesh.rotation.y = -(bounds.startAngle + arcPad);
      sectorGroup.add(arcMesh);

      if (sectorCount > 1) {
        const collar = new THREE.Mesh(dividerGeo.clone(), dividerMat);
        const bx = Math.cos(bounds.startAngle) * RAFT.ringRadius;
        const bz = Math.sin(bounds.startAngle) * RAFT.ringRadius;
        collar.position.set(bx, 0.095, bz);
        collar.rotation.y = -bounds.startAngle + Math.PI / 2;
        sectorGroup.add(collar);
      }
    }
  };

  setSkin('classic');
  return { ringGroup, sectorGroup, setSkin, rebuildSectors };
}
