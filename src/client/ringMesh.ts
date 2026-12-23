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
 * Hollow circular floating buoy with selectable skins and dynamic 360° / N
 * colored perimeter arcs matching each player's chosen colour.
 */
export function createFloatingRingMesh(): RingMeshHandle {
  const ringGroup = new THREE.Group();
  const decorGroup = new THREE.Group();
  const sectorGroup = new THREE.Group();
  ringGroup.add(decorGroup, sectorGroup);

  const baseMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
  const baseGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius * 1.12, 14, 42);
  baseGeo.rotateX(Math.PI / 2);
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.position.y = 0.12;
  ringGroup.add(baseMesh);

  let currentSkin: BuoySkinId | '' = '';

  const setSkin = (skinId: BuoySkinId): void => {
    if (currentSkin === skinId) return;
    currentSkin = skinId;

    const oldMaterials = new Set<THREE.Material>();
    while (decorGroup.children.length > 0) {
      const child = decorGroup.children[0] as THREE.Mesh;
      decorGroup.remove(child);
      child.geometry.dispose();
      for (const mat of Array.isArray(child.material) ? child.material : [child.material]) oldMaterials.add(mat);
    }
    for (const mat of oldMaterials) mat.dispose();

    const skinDef = BUOY_SKINS.find((s) => s.id === skinId) ?? BUOY_SKINS[0];
    baseMat.color.set(skinDef.baseColor);

    if (skinId === 'classic') {
      const redMat = new THREE.MeshLambertMaterial({ color: '#ef4444', flatShading: true });
      const stripeGeo = new THREE.TorusGeometry(RAFT.tubeRadius * 1.16, 0.09, 8, 16);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const stripe = new THREE.Mesh(stripeGeo.clone(), redMat);
        stripe.position.set(Math.cos(a) * RAFT.ringRadius, 0.12, Math.sin(a) * RAFT.ringRadius);
        stripe.rotation.y = -a + Math.PI / 2;
        decorGroup.add(stripe);
      }
      const ropeMat = new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true });
      const ropeGeo = new THREE.TorusGeometry(RAFT.ringRadius + RAFT.tubeRadius * 1.16 + 0.05, 0.055, 6, 40);
      ropeGeo.rotateX(Math.PI / 2);
      const rope = new THREE.Mesh(ropeGeo, ropeMat);
      rope.position.y = 0.13;
      decorGroup.add(rope);
    } else if (skinId === 'flamingo') {
      const pinkMat = new THREE.MeshLambertMaterial({ color: '#fb7185', flatShading: true });
      const beakMat = new THREE.MeshLambertMaterial({ color: '#1e293b', flatShading: true });
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.26, 1.55, 8), pinkMat);
      neck.position.set(0, 0.88, -RAFT.ringRadius);
      neck.rotation.x = 0.25;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 9, 8), pinkMat);
      head.position.set(0, 1.62, -RAFT.ringRadius - 0.2);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.4, 7), beakMat);
      beak.rotation.x = -Math.PI * 0.6;
      beak.position.set(0, 1.52, -RAFT.ringRadius - 0.48);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.78, 7), pinkMat);
      tail.rotation.x = -Math.PI * 0.35;
      tail.position.set(0, 0.52, RAFT.ringRadius + 0.14);
      decorGroup.add(neck, head, beak, tail);
    } else if (skinId === 'donut') {
      const icingMat = new THREE.MeshLambertMaterial({ color: '#f472b6', flatShading: true });
      const icingGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius * 0.96, 10, 38);
      icingGeo.rotateX(Math.PI / 2);
      const icing = new THREE.Mesh(icingGeo, icingMat);
      icing.position.y = 0.24;
      decorGroup.add(icing);

      const sprinkleColors = ['#38bdf8', '#facc15', '#4ade80', '#ffffff', '#f43f5e'];
      const sprGeo = new THREE.BoxGeometry(0.26, 0.08, 0.1);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const sprMat = new THREE.MeshBasicMaterial({ color: sprinkleColors[i % sprinkleColors.length] });
        const spr = new THREE.Mesh(sprGeo.clone(), sprMat);
        spr.position.set(
          Math.cos(a) * (RAFT.ringRadius + (i % 2 === 0 ? 0.12 : -0.12)),
          0.62,
          Math.sin(a) * (RAFT.ringRadius + (i % 2 === 0 ? 0.12 : -0.12))
        );
        spr.rotation.y = a * 2.3;
        decorGroup.add(spr);
      }
    } else if (skinId === 'vada') {
      const crispMat = new THREE.MeshLambertMaterial({ color: '#d97706', flatShading: true });
      const crustGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius * 0.94, 8, 22);
      crustGeo.rotateX(Math.PI / 2);
      const crust = new THREE.Mesh(crustGeo, crispMat);
      crust.position.y = 0.2;
      decorGroup.add(crust);

      const pepperMat = new THREE.MeshBasicMaterial({ color: '#1c1917' });
      const leafMat = new THREE.MeshBasicMaterial({ color: '#15803d' });
      const speckGeo = new THREE.DodecahedronGeometry(0.11, 0);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const isLeaf = i % 4 === 0;
        const fleck = new THREE.Mesh(speckGeo.clone(), isLeaf ? leafMat : pepperMat);
        if (isLeaf) fleck.scale.set(1.6, 0.5, 1.1);
        fleck.position.set(
          Math.cos(a) * (RAFT.ringRadius + ((i % 3) - 1) * 0.12),
          0.56,
          Math.sin(a) * (RAFT.ringRadius + ((i % 3) - 1) * 0.12)
        );
        fleck.rotation.y = a;
        decorGroup.add(fleck);
      }
    } else if (skinId === 'hazard') {
      const darkMat = new THREE.MeshLambertMaterial({ color: '#1e293b', flatShading: true });
      const stripeGeo = new THREE.TorusGeometry(RAFT.tubeRadius * 1.18, 0.1, 7, 14);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const stripe = new THREE.Mesh(stripeGeo.clone(), darkMat);
        stripe.position.set(Math.cos(a) * RAFT.ringRadius, 0.12, Math.sin(a) * RAFT.ringRadius);
        stripe.rotation.y = -a + Math.PI / 2;
        decorGroup.add(stripe);
      }
    } else if (skinId === 'watermelon') {
      const fleshMat = new THREE.MeshLambertMaterial({ color: '#fb7185', flatShading: true });
      const rindMat = new THREE.MeshLambertMaterial({ color: '#d9f99d', flatShading: true });
      const seedMat = new THREE.MeshBasicMaterial({ color: '#1c1917' });
      const fleshGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius * 0.94, 10, 40);
      fleshGeo.rotateX(Math.PI / 2);
      const flesh = new THREE.Mesh(fleshGeo, fleshMat);
      flesh.position.y = 0.25;
      const rindGeo = new THREE.TorusGeometry(RAFT.ringRadius + RAFT.tubeRadius * 0.88, 0.1, 7, 40);
      rindGeo.rotateX(Math.PI / 2);
      const rind = new THREE.Mesh(rindGeo, rindMat);
      rind.position.y = 0.3;
      decorGroup.add(flesh, rind);
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * Math.PI * 2;
        const seed = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), seedMat);
        seed.scale.set(0.65, 0.25, 1.2);
        const r = RAFT.ringRadius + (i % 2 ? 0.11 : -0.14);
        seed.position.set(Math.cos(a) * r, 0.67, Math.sin(a) * r);
        seed.rotation.y = -a;
        decorGroup.add(seed);
      }
    } else if (skinId === 'space_ring') {
      const lightMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
      const shellMat = new THREE.MeshLambertMaterial({ color: '#a5b4fc', flatShading: true });
      const railGeo = new THREE.TorusGeometry(RAFT.ringRadius + RAFT.tubeRadius * 0.75, 0.08, 6, 40);
      railGeo.rotateX(Math.PI / 2);
      const rail = new THREE.Mesh(railGeo, lightMat);
      rail.position.y = 0.32;
      decorGroup.add(rail);
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * Math.PI * 2;
        const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 5), i % 2 ? shellMat : lightMat);
        dome.scale.y = 0.55;
        dome.position.set(Math.cos(a) * RAFT.ringRadius, 0.65, Math.sin(a) * RAFT.ringRadius);
        decorGroup.add(dome);
      }
    } else if (skinId === 'choco_waffle') {
      const chocolateMat = new THREE.MeshLambertMaterial({ color: '#451a03', flatShading: true });
      const goldMat = new THREE.MeshLambertMaterial({ color: '#fbbf24', flatShading: true });
      const chocolateGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius * 0.86, 8, 36);
      chocolateGeo.rotateX(Math.PI / 2);
      const chocolate = new THREE.Mesh(chocolateGeo, chocolateMat);
      chocolate.position.y = 0.28;
      decorGroup.add(chocolate);
      for (let i = 0; i < 20; i++) {
        const a = i / 20 * Math.PI * 2;
        const tile = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.085, 0.28), goldMat);
        tile.position.set(Math.cos(a) * RAFT.ringRadius, 0.65, Math.sin(a) * RAFT.ringRadius);
        tile.rotation.y = -a + Math.PI / 4;
        decorGroup.add(tile);
      }
    } else if (skinId === 'pirate_wheel') {
      const brassMat = new THREE.MeshLambertMaterial({ color: '#f59e0b', flatShading: true });
      const pegGeo = new THREE.CylinderGeometry(0.1, 0.12, 0.65, 7);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const peg = new THREE.Mesh(pegGeo.clone(), brassMat);
        const r = RAFT.ringRadius + RAFT.tubeRadius * 1.12 + 0.22;
        peg.position.set(Math.cos(a) * r, 0.14, Math.sin(a) * r);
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

    const dividerGeo = new THREE.TorusGeometry(RAFT.tubeRadius * 1.2 + 0.06, 0.075, 8, 16);
    const dividerMat = new THREE.MeshLambertMaterial({ color: '#0f172a', flatShading: true });

    for (let i = 0; i < sectorCount; i++) {
      const bounds = getSectorBounds(i, sectorCount);
      const theme = PLAYER_THEMES[i % PLAYER_THEMES.length];
      const chosenColor = sectorColors?.[i] || theme.color;
      const isOwn = i === localSectorIndex;

      const arcPad = sectorCount > 1 ? 0.05 : 0;
      const arcSpan = Math.max(0.1, bounds.spanRadians - arcPad * 2);
      const arcSegs = Math.max(8, Math.ceil((arcSpan / (Math.PI * 2)) * 44));

      // Outer grip rail sector arc so buoy skin pattern stays unmistakably clear on top
      const arcGeo = new THREE.TorusGeometry(
        RAFT.ringRadius + RAFT.tubeRadius * 0.96,
        isOwn ? 0.14 : 0.1,
        8,
        arcSegs,
        arcSpan
      );
      arcGeo.rotateX(Math.PI / 2);

      const zoneColor = new THREE.Color(chosenColor);
      if (!isOwn) {
        zoneColor.lerp(new THREE.Color('#334155'), 0.1);
      }

      const arcMat = new THREE.MeshBasicMaterial({
        color: zoneColor
      });
      const arcMesh = new THREE.Mesh(arcGeo, arcMat);
      arcMesh.position.y = 0.16;
      arcMesh.rotation.y = -(bounds.startAngle + arcPad);
      sectorGroup.add(arcMesh);

      if (sectorCount > 1) {
        const collar = new THREE.Mesh(dividerGeo.clone(), dividerMat);
        const bx = Math.cos(bounds.startAngle) * RAFT.ringRadius;
        const bz = Math.sin(bounds.startAngle) * RAFT.ringRadius;
        collar.position.set(bx, 0.12, bz);
        collar.rotation.y = -bounds.startAngle + Math.PI / 2;
        sectorGroup.add(collar);
      }
    }
  };

  setSkin('classic');
  return { ringGroup, sectorGroup, setSkin, rebuildSectors };
}
