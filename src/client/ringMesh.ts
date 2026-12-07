import * as THREE from 'three';
import { PLAYER_THEMES, RAFT } from '../shared/constants.js';
import { getSectorBounds } from '../shared/simulation.js';

export interface RingMeshHandle {
  ringGroup: THREE.Group;
  sectorGroup: THREE.Group;
  rebuildSectors: (sectorCount: number, localSectorIndex: number) => void;
}

/**
 * Hollow circular life-buoy ring with an open water-filled center and colored
 * perimeter arc segments (360° / N) with boundary collars.
 */
export function createFloatingRingMesh(): RingMeshHandle {
  const ringGroup = new THREE.Group();
  const sectorGroup = new THREE.Group();
  ringGroup.add(sectorGroup);

  const ringWhiteMat = new THREE.MeshLambertMaterial({ color: '#f8fafc', flatShading: true });
  const ropeMat = new THREE.MeshLambertMaterial({ color: '#fef08a', flatShading: true });

  // Base hollow torus buoy (open center!)
  const baseGeo = new THREE.TorusGeometry(RAFT.ringRadius, RAFT.tubeRadius, 12, 40);
  baseGeo.rotateX(Math.PI / 2);
  const baseMesh = new THREE.Mesh(baseGeo, ringWhiteMat);
  baseMesh.position.y = 0.08;
  ringGroup.add(baseMesh);

  // Decorative outer rope loops around the buoy
  const ropeGeo = new THREE.TorusGeometry(RAFT.ringRadius + RAFT.tubeRadius + 0.04, 0.05, 6, 40);
  ropeGeo.rotateX(Math.PI / 2);
  const ropeMesh = new THREE.Mesh(ropeGeo, ropeMat);
  ropeMesh.position.y = 0.1;
  ringGroup.add(ropeMesh);

  const rebuildSectors = (sectorCount: number, localSectorIndex: number): void => {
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
      const isOwn = i === localSectorIndex;

      // Leave tiny visual gap near sector collar when N > 1
      const arcPad = sectorCount > 1 ? 0.04 : 0;
      const arcSpan = Math.max(0.1, bounds.spanRadians - arcPad * 2);
      const arcSegs = Math.max(8, Math.ceil((arcSpan / (Math.PI * 2)) * 44));

      const arcGeo = new THREE.TorusGeometry(
        RAFT.ringRadius,
        RAFT.tubeRadius + (isOwn ? 0.045 : 0.03),
        10,
        arcSegs,
        arcSpan
      );
      // rotateX(PI/2) aligns Torus XY arc (cos a, sin a) directly onto XZ (cos a, sin a)
      arcGeo.rotateX(Math.PI / 2);

      const zoneColor = new THREE.Color(theme.color);
      if (!isOwn) {
        zoneColor.lerp(new THREE.Color('#334155'), 0.2);
      }

      const arcMat = new THREE.MeshLambertMaterial({
        color: zoneColor,
        flatShading: true
      });
      const arcMesh = new THREE.Mesh(arcGeo, arcMat);
      arcMesh.position.y = 0.09;
      // Offset rotation around Y by -startAngle so Torus arc starts at bounds.startAngle + arcPad
      arcMesh.rotation.y = -(bounds.startAngle + arcPad);
      sectorGroup.add(arcMesh);

      if (sectorCount > 1) {
        const collar = new THREE.Mesh(dividerGeo.clone(), dividerMat);
        const bx = Math.cos(bounds.startAngle) * RAFT.ringRadius;
        const bz = Math.sin(bounds.startAngle) * RAFT.ringRadius;
        collar.position.set(bx, 0.09, bz);
        collar.rotation.y = -bounds.startAngle + Math.PI / 2;
        sectorGroup.add(collar);
      }
    }
  };

  return { ringGroup, sectorGroup, rebuildSectors };
}
