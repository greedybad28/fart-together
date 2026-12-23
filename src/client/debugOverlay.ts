import * as THREE from 'three';
import { EFFECTIVE_BUOY_RADIUS, PLAYER_HANG_EXTENT, RAFT } from '../shared/constants.js';
import type { GameMapDef } from '../shared/maps.js';
import { MapValidationReport, validateMap } from '../shared/mapValidator.js';
import {
  ObstacleDef,
  evaluateBouncingBumper,
  evaluateDriftingCircle,
  evaluateFallingRock,
  evaluateMine,
  evaluateMovingBox,
  evaluateRotatingBar,
  evaluateSwingingPendulum,
  evaluateTimedGate,
  isDangerousObstacle
} from '../shared/obstacles.js';
import type { RaftState } from '../shared/protocol.js';
import { getOpenRiverDeck, sampleRiverCorridors } from '../shared/river.js';
import { raftLocalToWorld } from '../shared/simulation.js';
import type { RenderablePlayer } from './interpolation.js';

interface DynamicDebugUpdater {
  update: (timeSec: number) => void;
}

export class DebugOverlayController {
  readonly group = new THREE.Group();
  private readonly mapGroup = new THREE.Group();
  private readonly dynamicGroup = new THREE.Group();
  private readonly playerColliders: THREE.Mesh[] = [];
  private readonly raftFootprintRing: THREE.Mesh;
  private readonly raftGripRing: THREE.Mesh;

  private builtMapId = '';
  private validationReport: MapValidationReport | null = null;
  private updaters: DynamicDebugUpdater[] = [];
  private enabled = false;

  private readonly safeMat = new THREE.LineBasicMaterial({ color: '#22d3ee' });
  private readonly bankMat = new THREE.LineBasicMaterial({ color: '#38bdf8' });
  private readonly innerBankMat = new THREE.LineBasicMaterial({ color: '#a855f7' });
  private readonly dangerMat = new THREE.LineBasicMaterial({ color: '#ef4444' });
  private readonly pathMat = new THREE.LineBasicMaterial({ color: '#facc15' });
  private readonly gapMat = new THREE.LineBasicMaterial({ color: '#4ade80' });
  private readonly checkpointMat = new THREE.LineBasicMaterial({ color: '#facc15' });
  private readonly playerMat = new THREE.MeshBasicMaterial({
    color: '#e879f9',
    transparent: true,
    opacity: 0.55,
    side: THREE.DoubleSide
  });

  constructor() {
    this.group.visible = false;
    this.group.add(this.mapGroup, this.dynamicGroup);

    const footprintGeo = new THREE.RingGeometry(
      EFFECTIVE_BUOY_RADIUS - 0.14,
      EFFECTIVE_BUOY_RADIUS,
      40
    );
    footprintGeo.rotateX(-Math.PI / 2);
    this.raftFootprintRing = new THREE.Mesh(
      footprintGeo,
      new THREE.MeshBasicMaterial({ color: '#22d3ee', side: THREE.DoubleSide })
    );

    const gripGeo = new THREE.RingGeometry(RAFT.gripRadius - 0.09, RAFT.gripRadius, 36);
    gripGeo.rotateX(-Math.PI / 2);
    this.raftGripRing = new THREE.Mesh(
      gripGeo,
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide })
    );

    this.dynamicGroup.add(this.raftFootprintRing, this.raftGripRing);

    const playerGeo = new THREE.RingGeometry(PLAYER_HANG_EXTENT - 0.14, PLAYER_HANG_EXTENT, 20);
    playerGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(playerGeo, this.playerMat);
      m.visible = false;
      this.playerColliders.push(m);
      this.dynamicGroup.add(m);
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.group.visible = enabled;
  }

  getValidationReport(): MapValidationReport | null {
    return this.validationReport;
  }

  syncMap(map: GameMapDef): void {
    if (this.builtMapId === map.id && this.validationReport) return;
    this.builtMapId = map.id;
    this.validationReport = validateMap(map);

    while (this.mapGroup.children.length > 0) {
      const child = this.mapGroup.children[0];
      this.mapGroup.remove(child);
    }
    this.updaters = [];

    // 1. River bank bounds + navigable inner center limit
    const buildBankPoly = (
      sideSign: -1 | 1,
      inset: number,
      mat: THREE.LineBasicMaterial
    ): THREE.Line => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < map.waypoints.length; i++) {
        const a = map.waypoints[i];
        const prev = map.waypoints[Math.max(0, i - 1)];
        const next = map.waypoints[Math.min(map.waypoints.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dz = next.z - prev.z;
        const len = Math.max(0.1, Math.hypot(dx, dz));
        const rx = -dz / len;
        const rz = dx / len;
        const w = Math.max(0.5, a.halfWidth - inset);
        pts.push(new THREE.Vector3(a.x + sideSign * rx * w, a.y + 0.35, a.z + sideSign * rz * w));
      }
      return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
    };

    if (map.edgeBehavior === 'fall') {
      const deck = getOpenRiverDeck(map.waypoints);
      for (const side of [deck.left, deck.right]) {
        this.mapGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(
          side.map(p => new THREE.Vector3(p.x, p.y + 0.35, p.z))), this.bankMat));
      }
    } else {
      this.mapGroup.add(buildBankPoly(-1, 0, this.bankMat));
      this.mapGroup.add(buildBankPoly(1, 0, this.bankMat));
      this.mapGroup.add(buildBankPoly(-1, EFFECTIVE_BUOY_RADIUS, this.innerBankMat));
      this.mapGroup.add(buildBankPoly(1, EFFECTIVE_BUOY_RADIUS, this.innerBankMat));
    }

    // 2. Checkpoints activation radius
    for (const cp of map.checkpoints) {
      const loop = this.createCircleLine(cp.radius, this.checkpointMat);
      loop.position.set(cp.x, cp.y + 0.42, cp.z);
      this.mapGroup.add(loop);
    }
    const finishLoop = this.createCircleLine(map.finishRadius, this.gapMat);
    finishLoop.position.set(map.finishX, map.finishY + 0.45, map.finishZ);
    this.mapGroup.add(finishLoop);

    // 3. Obstacle colliders, paths, danger zones, and clear passage bars
    for (const obs of map.obstacles) {
      this.addObstacleDebug(map, obs);
    }
  }

  update(raft: RaftState, players: readonly RenderablePlayer[]): void {
    if (!this.enabled) return;

    const ringY = raft.y + 0.42;
    this.raftFootprintRing.position.set(raft.x, ringY, raft.z);
    this.raftGripRing.position.set(raft.x, ringY + 0.04, raft.z);

    let pIdx = 0;
    for (const p of players) {
      if (p.spectating || pIdx >= this.playerColliders.length) continue;
      const wOffset = raftLocalToWorld(p.localX, p.localZ, raft.angle);
      const marker = this.playerColliders[pIdx++];
      marker.visible = true;
      marker.position.set(raft.x + wOffset.x, ringY + 0.08, raft.z + wOffset.z);
    }
    for (let i = pIdx; i < this.playerColliders.length; i++) {
      this.playerColliders[i].visible = false;
    }

    for (const u of this.updaters) {
      u.update(raft.time);
    }
  }

  private addObstacleDebug(map: GameMapDef, obs: ObstacleDef): void {
    const danger = isDangerousObstacle(obs);
    const mat = danger ? this.dangerMat : this.safeMat;
    const baseY = obs.type === 'swinging_pendulum' ? (obs.pivotY ?? 0) : (obs.y ?? 0);

    if (obs.type === 'static_circle') {
      const c = this.createCircleLine(obs.radius, mat);
      c.position.set(obs.x, baseY + 0.55, obs.z);
      this.mapGroup.add(c);
      this.addClearanceGuide(map, obs.x, baseY + 0.55, obs.z, obs.radius * 2);
      return;
    }

    if (obs.type === 'static_box') {
      const box = this.createBoxLine(obs.width, obs.depth, mat);
      box.position.set(obs.x, baseY + 0.55, obs.z);
      box.rotation.y = obs.angle ?? 0;
      this.mapGroup.add(box);
      return;
    }

    if (obs.type === 'archway') {
      const halfOpen = obs.openingWidth * 0.5;
      const offset = halfOpen + obs.pillarWidth * 0.5;
      const g = new THREE.Group();
      g.position.set(obs.x, baseY + 0.55, obs.z);
      g.rotation.y = obs.angle ?? 0;
      for (const side of [-1, 1]) {
        const pillar = this.createBoxLine(obs.pillarWidth, obs.depth, mat);
        pillar.position.set(side * offset, 0, 0);
        g.add(pillar);
      }
      const gapBar = this.createSegmentLine(-halfOpen, 0, halfOpen, 0, this.gapMat);
      g.add(gapBar);
      this.mapGroup.add(g);
      return;
    }

    if (obs.type === 'rotating_bar') {
      const box = this.createBoxLine(obs.length, obs.thickness, mat);
      box.position.set(obs.x, baseY + 0.65, obs.z);
      const sweep = this.createCircleLine(obs.length * 0.5, this.pathMat);
      sweep.position.set(obs.x, baseY + 0.5, obs.z);
      this.mapGroup.add(box, sweep);
      this.updaters.push({
        update: (t) => {
          box.rotation.y = evaluateRotatingBar(obs, t).angle;
        }
      });
      return;
    }

    if (obs.type === 'moving_box') {
      const box = this.createBoxLine(obs.width, obs.depth, mat);
      box.position.set(obs.x, baseY + 0.65, obs.z);
      const rail = this.createSegmentLine(
        obs.x - obs.ampX,
        obs.z - obs.ampZ,
        obs.x + obs.ampX,
        obs.z + obs.ampZ,
        this.pathMat
      );
      rail.position.y = baseY + 0.45;
      this.mapGroup.add(box, rail);
      this.updaters.push({
        update: (t) => {
          const e = evaluateMovingBox(obs, t);
          box.position.set(e.x, e.y + 0.65, e.z);
        }
      });
      return;
    }

    if (obs.type === 'swinging_pendulum') {
      const ball = this.createCircleLine(obs.radius, mat);
      const pY = obs.pivotY ?? 0;
      ball.position.set(obs.pivotX, pY + 0.65, obs.pivotZ);
      const span = Math.sin(obs.maxAngle) * obs.armLength;
      const rail = this.createSegmentLine(
        obs.pivotX - span,
        obs.pivotZ,
        obs.pivotX + span,
        obs.pivotZ,
        this.pathMat
      );
      rail.position.y = pY + 0.45;
      this.mapGroup.add(ball, rail);
      this.updaters.push({
        update: (t) => {
          const e = evaluateSwingingPendulum(obs, t);
          ball.position.set(e.x, pY + 0.65, e.z);
        }
      });
      return;
    }

    if (obs.type === 'drifting_circle') {
      const c = this.createCircleLine(obs.radius, mat);
      c.position.set(obs.startX, baseY + 0.6, obs.z);
      const rail = this.createSegmentLine(obs.startX, obs.z, obs.endX, obs.z, this.pathMat);
      rail.position.y = baseY + 0.45;
      this.mapGroup.add(c, rail);
      this.updaters.push({
        update: (t) => {
          const e = evaluateDriftingCircle(obs, t);
          c.position.set(e.x, baseY + 0.6, e.z);
        }
      });
      return;
    }

    if (obs.type === 'timed_gate') {
      const left = this.createBoxLine(obs.leafWidth, obs.depth, mat);
      const right = this.createBoxLine(obs.leafWidth, obs.depth, mat);
      left.position.y = baseY + 0.65;
      right.position.y = baseY + 0.65;
      const gapBar = this.createSegmentLine(-obs.maxGap * 0.5, 0, obs.maxGap * 0.5, 0, this.gapMat);
      gapBar.position.set(obs.x, baseY + 0.45, obs.z);
      this.mapGroup.add(left, right, gapBar);
      this.updaters.push({
        update: (t) => {
          const g = evaluateTimedGate(obs, t);
          left.position.x = g.leftBox.x;
          left.position.z = g.leftBox.z;
          right.position.x = g.rightBox.x;
          right.position.z = g.rightBox.z;
        }
      });
      return;
    }

    if (obs.type === 'mine' || obs.type === 'bouncing_bumper') {
      const c = this.createCircleLine(obs.radius, mat);
      c.position.set(obs.x, baseY + 0.65, obs.z);
      const ampX = obs.ampX ?? 0;
      const ampZ = obs.ampZ ?? 0;
      if (ampX > 0 || ampZ > 0) {
        const rail = this.createSegmentLine(
          obs.x - ampX,
          obs.z - ampZ,
          obs.x + ampX,
          obs.z + ampZ,
          this.pathMat
        );
        rail.position.y = baseY + 0.45;
        this.mapGroup.add(rail);
      }
      this.mapGroup.add(c);
      this.updaters.push({
        update: (t) => {
          const e = obs.type === 'mine' ? evaluateMine(obs, t) : evaluateBouncingBumper(obs, t);
          c.position.set(e.x, baseY + 0.65, e.z);
        }
      });
      return;
    }

    if (obs.type === 'falling_rock') {
      const c = this.createCircleLine(obs.radius, mat);
      c.position.set(obs.x, baseY + 0.65, obs.z);
      this.mapGroup.add(c);
      this.updaters.push({
        update: (t) => {
          const r = evaluateFallingRock(obs, t);
          c.visible = r.warningAlpha > 0.05 || r.isDangerous;
        }
      });
    }
  }

  private addClearanceGuide(
    map: GameMapDef,
    obsX: number,
    y: number,
    obsZ: number,
    obsWidth: number
  ): void {
    const river = sampleRiverCorridors(obsX, obsZ, map.waypoints, map.shortcutWaypoints);
    const leftBank = river.centerX - river.halfWidth;
    const rightBank = river.centerX + river.halfWidth;
    const obsLeft = obsX - obsWidth * 0.5;
    const obsRight = obsX + obsWidth * 0.5;
    const leftGap = obsLeft - leftBank;
    const rightGap = rightBank - obsRight;

    const guide =
      rightGap >= leftGap
        ? this.createSegmentLine(obsRight, obsZ, rightBank, obsZ, this.gapMat)
        : this.createSegmentLine(leftBank, obsZ, obsLeft, obsZ, this.gapMat);
    guide.position.y = y;
    this.mapGroup.add(guide);
  }

  private createCircleLine(radius: number, mat: THREE.LineBasicMaterial): THREE.LineLoop {
    const pts: THREE.Vector3[] = [];
    const segs = 28;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }

  private createBoxLine(width: number, depth: number, mat: THREE.LineBasicMaterial): THREE.LineLoop {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    const pts = [
      new THREE.Vector3(-hw, 0, -hd),
      new THREE.Vector3(hw, 0, -hd),
      new THREE.Vector3(hw, 0, hd),
      new THREE.Vector3(-hw, 0, hd)
    ];
    return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), mat);
  }

  private createSegmentLine(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    mat: THREE.LineBasicMaterial
  ): THREE.Line {
    return new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, 0, z1),
        new THREE.Vector3(x2, 0, z2)
      ]),
      mat
    );
  }
}
