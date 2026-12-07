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
    new THREE.Vector2(0.0, -0.44),
    new THREE.Vector2(RAFT.radius * 0.58, -0.4),
    new THREE.Vector2(RAFT.radius * 0.86, -0.22),
    new THREE.Vector2(RAFT.radius * 0.98, 0.12),
    new THREE.Vector2(RAFT.radius, 0.42),
    new THREE.Vector2(RAFT.radius - 0.18, 0.42),
    new THREE.Vector2(RAFT.radius - 0.26, 0.1),
    new THREE.Vector2(0.0, 0.06)
  ];
  const hullGeo = new THREE.LatheGeometry(hullProfile, 36);
  const hullMesh = new THREE.Mesh(hullGeo, woodDarkMat);
  hullGroup.add(hullMesh);

  // 2. Raised curved wooden gunwale rim & decorative rope band
  const gunwaleGeo = new THREE.TorusGeometry(RAFT.radius - 0.1, 0.15, 8, 40);
  gunwaleGeo.rotateX(Math.PI / 2);
  const gunwaleMesh = new THREE.Mesh(gunwaleGeo, woodTrimMat);
  gunwaleMesh.position.y = 0.42;
  hullGroup.add(gunwaleMesh);

  const ropeGeo = new THREE.TorusGeometry(RAFT.radius + 0.02, 0.055, 6, 40);
  ropeGeo.rotateX(Math.PI / 2);
  const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
  ropeMesh.position.y = 0.22;
  hullGroup.add(ropeMesh);

  // 3. Wooden plank floor inset beneath the colored zone deck
  const floorGeo = new THREE.CylinderGeometry(RAFT.radius - 0.26, RAFT.radius - 0.26, 0.07, 32);
  const floorMesh = new THREE.Mesh(floorGeo, woodPlankMat);
  floorMesh.position.y = 0.08;
  hullGroup.add(floorMesh);

  // Decorative wooden plank seam lines across the floor
  const seamGeo = new THREE.BoxGeometry((RAFT.radius - 0.4) * 1.85, 0.02, 0.04);
  for (let offset = -2.0; offset <= 2.0; offset += 0.55) {
    const halfChord = Math.sqrt(Math.max(0, (RAFT.radius - 0.34) ** 2 - offset * offset));
    if (halfChord < 0.7) continue;
    const seam = new THREE.Mesh(seamGeo, woodMidMat);
    seam.scale.x = halfChord / (RAFT.radius - 0.4);
    seam.position.set(0, 0.12, offset);
    hullGroup.add(seam);
  }

  // 4. Perimeter wooden rib posts & 4 warm deck lanterns
  const postCount = 8;
  const postGeo = new THREE.CylinderGeometry(0.08, 0.095, 0.44, 7);
  const capGeo = new THREE.SphereGeometry(0.09, 7, 7);
  const lanternGlassMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });

  for (let i = 0; i < postCount; i++) {
    const theta = (i / postCount) * Math.PI * 2;
    const px = Math.cos(theta) * (RAFT.radius - 0.12);
    const pz = Math.sin(theta) * (RAFT.radius - 0.12);

    const post = new THREE.Mesh(postGeo, woodMidMat);
    post.position.set(px, 0.44, pz);
    hullGroup.add(post);

    const isLantern = i % 2 === 0;
    const cap = new THREE.Mesh(capGeo, isLantern ? lanternGlassMat : brassMat);
    cap.position.set(px, 0.68, pz);
    hullGroup.add(cap);
  }

  // 5. Center wooden capstan / mast hub
  const hubGeo = new THREE.CylinderGeometry(0.28, 0.36, 0.26, 12);
  const hubMesh = new THREE.Mesh(hubGeo, woodMidMat);
  hubMesh.position.y = 0.2;
  hullGroup.add(hubMesh);

  const hubRingGeo = new THREE.TorusGeometry(0.28, 0.04, 6, 16);
  hubRingGeo.rotateX(Math.PI / 2);
  const hubRing = new THREE.Mesh(hubRingGeo, brassMat);
  hubRing.position.y = 0.33;
  hullGroup.add(hubRing);

  const rebuildSectors = (sectorCount: number, localSectorIndex: number): void => {
    while (sectorGroup.children.length > 0) {
      const child = sectorGroup.children[0] as THREE.Mesh;
      sectorGroup.remove(child);
      child.geometry.dispose();
    }

    const deckRadius = RAFT.radius - 0.27;
    const dividerGeo = new THREE.BoxGeometry(deckRadius - 0.04, 0.11, 0.08);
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
