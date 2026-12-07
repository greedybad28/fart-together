import * as THREE from 'three';
import { PLAYER_THEMES, RAFT } from '../shared/constants.js';
import { getSectorBounds } from '../shared/simulation.js';

export interface BoatMeshHandle {
  hullGroup: THREE.Group;
  sectorGroup: THREE.Group;
  rebuildSectors: (sectorCount: number, localSectorIndex: number) => void;
}

function buildSectorWedgeGeometry(
  radius: number,
  startAngle: number,
  endAngle: number,
  thickness: number
): THREE.BufferGeometry {
  const segments = Math.max(8, Math.ceil(((endAngle - startAngle) / (Math.PI * 2)) * 56));
  const positions: number[] = [];
  const yTop = thickness * 0.5;
  const yBot = -thickness * 0.5;

  for (let i = 0; i < segments; i++) {
    const a0 = startAngle + ((endAngle - startAngle) * i) / segments;
    const a1 = startAngle + ((endAngle - startAngle) * (i + 1)) / segments;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;

    positions.push(0, yTop, 0, x1, yTop, z1, x0, yTop, z0);
    positions.push(x0, yBot, z0, x0, yTop, z0, x1, yTop, z1);
    positions.push(x0, yBot, z0, x1, yTop, z1, x1, yBot, z1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a stylized circular wooden boat matching RAFT.radius collider bounds,
 * featuring a curved lathe hull, raised gunwale rim, plank floor, ribs, lanterns, and dynamic zones.
 */
export function createCircularBoatMesh(): BoatMeshHandle {
  const hullGroup = new THREE.Group();
  const sectorGroup = new THREE.Group();
  hullGroup.add(sectorGroup);

  const woodDarkMat = new THREE.MeshLambertMaterial({ color: '#5c2d16' });
  const woodMidMat = new THREE.MeshLambertMaterial({ color: '#854d0e' });
  const woodPlankMat = new THREE.MeshLambertMaterial({ color: '#a16207' });
  const woodTrimMat = new THREE.MeshLambertMaterial({ color: '#b45309' });
  const brassMat = new THREE.MeshLambertMaterial({ color: '#facc15' });
  const ropeMat = new THREE.MeshLambertMaterial({ color: '#e7d3a1' });

  // 1. Curved circular boat hull via LatheGeometry (outer edge at RAFT.radius)
  const hullProfile = [
    new THREE.Vector2(0.0, -0.52),
    new THREE.Vector2(RAFT.radius * 0.58, -0.48),
    new THREE.Vector2(RAFT.radius * 0.86, -0.26),
    new THREE.Vector2(RAFT.radius * 0.98, 0.14),
    new THREE.Vector2(RAFT.radius, 0.52),
    new THREE.Vector2(RAFT.radius - 0.24, 0.52),
    new THREE.Vector2(RAFT.radius - 0.34, 0.12),
    new THREE.Vector2(0.0, 0.08)
  ];
  const hullGeo = new THREE.LatheGeometry(hullProfile, 40);
  const hullMesh = new THREE.Mesh(hullGeo, woodDarkMat);
  hullGroup.add(hullMesh);

  // 2. Raised curved wooden gunwale rim & decorative rope band
  const gunwaleGeo = new THREE.TorusGeometry(RAFT.radius - 0.12, 0.2, 10, 48);
  gunwaleGeo.rotateX(Math.PI / 2);
  const gunwaleMesh = new THREE.Mesh(gunwaleGeo, woodTrimMat);
  gunwaleMesh.position.y = 0.52;
  hullGroup.add(gunwaleMesh);

  const ropeGeo = new THREE.TorusGeometry(RAFT.radius + 0.02, 0.075, 8, 48);
  ropeGeo.rotateX(Math.PI / 2);
  const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
  ropeMesh.position.y = 0.26;
  hullGroup.add(ropeMesh);

  // 3. Wooden plank floor inset beneath the colored zone deck
  const floorGeo = new THREE.CylinderGeometry(RAFT.radius - 0.34, RAFT.radius - 0.34, 0.08, 36);
  const floorMesh = new THREE.Mesh(floorGeo, woodPlankMat);
  floorMesh.position.y = 0.09;
  hullGroup.add(floorMesh);

  // Decorative wooden plank seam lines across the floor
  const seamGeo = new THREE.BoxGeometry((RAFT.radius - 0.55) * 1.85, 0.02, 0.05);
  for (let offset = -3.2; offset <= 3.2; offset += 0.8) {
    const halfChord = Math.sqrt(Math.max(0, (RAFT.radius - 0.45) ** 2 - offset * offset));
    if (halfChord < 1) continue;
    const seam = new THREE.Mesh(seamGeo, woodMidMat);
    seam.scale.x = halfChord / (RAFT.radius - 0.55);
    seam.position.set(0, 0.135, offset);
    hullGroup.add(seam);
  }

  // 4. Perimeter wooden rib posts & 4 warm deck lanterns
  const postCount = 12;
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.58, 8);
  const capGeo = new THREE.SphereGeometry(0.12, 8, 8);
  const lanternGlassMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  for (let i = 0; i < postCount; i++) {
    const theta = (i / postCount) * Math.PI * 2;
    const px = Math.cos(theta) * (RAFT.radius - 0.16);
    const pz = Math.sin(theta) * (RAFT.radius - 0.16);

    const post = new THREE.Mesh(postGeo, woodMidMat);
    post.position.set(px, 0.54, pz);
    hullGroup.add(post);

    const isLantern = i % 3 === 0;
    const cap = new THREE.Mesh(capGeo, isLantern ? lanternGlassMat : brassMat);
    cap.position.set(px, 0.86, pz);
    hullGroup.add(cap);
  }

  // 5. Center wooden capstan / mast hub
  const hubGeo = new THREE.CylinderGeometry(0.42, 0.52, 0.34, 14);
  const hubMesh = new THREE.Mesh(hubGeo, woodMidMat);
  hubMesh.position.y = 0.25;
  hullGroup.add(hubMesh);

  const hubRingGeo = new THREE.TorusGeometry(0.42, 0.05, 8, 18);
  hubRingGeo.rotateX(Math.PI / 2);
  const hubRing = new THREE.Mesh(hubRingGeo, brassMat);
  hubRing.position.y = 0.41;
  hullGroup.add(hubRing);

  const rebuildSectors = (sectorCount: number, localSectorIndex: number): void => {
    while (sectorGroup.children.length > 0) {
      const child = sectorGroup.children[0] as THREE.Mesh;
      sectorGroup.remove(child);
      child.geometry.dispose();
    }

    const deckRadius = RAFT.radius - 0.36;
    const dividerGeo = new THREE.BoxGeometry(deckRadius - 0.05, 0.14, 0.11);
    const dividerMat = new THREE.MeshLambertMaterial({ color: '#29150a' });

    for (let i = 0; i < sectorCount; i++) {
      const bounds = getSectorBounds(i, sectorCount);
      const theme = PLAYER_THEMES[i % PLAYER_THEMES.length];
      const isOwn = i === localSectorIndex;

      const wedgeGeo = buildSectorWedgeGeometry(
        deckRadius,
        bounds.startAngle,
        bounds.endAngle,
        0.07
      );

      const zoneColor = new THREE.Color(theme.color);
      if (!isOwn) {
        zoneColor.lerp(new THREE.Color('#334155'), 0.22);
      }

      const wedgeMat = new THREE.MeshLambertMaterial({
        color: zoneColor,
        transparent: true,
        opacity: isOwn ? 0.84 : 0.68,
        side: THREE.DoubleSide
      });

      const wedge = new THREE.Mesh(wedgeGeo, wedgeMat);
      wedge.position.y = 0.145;
      sectorGroup.add(wedge);

      if (sectorCount > 1) {
        const divider = new THREE.Mesh(dividerGeo.clone(), dividerMat);
        const midR = (deckRadius - 0.05) * 0.5;
        divider.position.set(
          Math.cos(bounds.startAngle) * midR,
          0.21,
          Math.sin(bounds.startAngle) * midR
        );
        divider.rotation.y = -bounds.startAngle;
        sectorGroup.add(divider);
      }
    }
  };

  return { hullGroup, sectorGroup, rebuildSectors };
}
