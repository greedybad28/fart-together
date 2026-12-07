import { AccessoryId, AnimalSpecies, FIXED_DT } from '../shared/constants.js';
import type {
  InputState,
  PlayerNetState,
  PlayerSimState,
  SequencedInput
} from '../shared/protocol.js';
import { stepPlayerInSector } from '../shared/simulation.js';

export class LocalPredictor {
  private nextSeq = 1;
  private pendingInputs: SequencedInput[] = [];
  private state: PlayerSimState;
  private playerId: number;
  private name: string;
  private color: string;
  private species: AnimalSpecies;
  private accessory: AccessoryId;
  private spectating: boolean;
  private sectorIndex: number;
  private sectorCount: number;
  private correctionOffsetX = 0;
  private correctionOffsetZ = 0;

  constructor(initial: PlayerNetState) {
    this.playerId = initial.id;
    this.name = initial.name;
    this.color = initial.color;
    this.species = initial.species;
    this.accessory = initial.accessory;
    this.spectating = initial.spectating;
    this.sectorIndex = initial.sectorIndex;
    this.sectorCount = initial.sectorCount;
    this.state = LocalPredictor.extractSimState(initial);
  }

  private static extractSimState(net: PlayerNetState): PlayerSimState {
    return {
      arcAngle: net.arcAngle,
      aimOffset: net.aimOffset,
      localX: net.localX,
      localZ: net.localZ,
      localFacing: net.localFacing,
      moveSpeedNorm: net.moveSpeedNorm,
      gas: net.gas,
      isFarting: net.isFarting,
      fartLockedOut: net.fartLockedOut
    };
  }

  getPlayerId(): number {
    return this.playerId;
  }

  isSpectating(): boolean {
    return this.spectating;
  }

  getSectorIndex(): number {
    return this.sectorIndex;
  }

  getSectorCount(): number {
    return this.sectorCount;
  }

  getColor(): string {
    return this.color;
  }

  getPendingCount(): number {
    return this.pendingInputs.length;
  }

  applyLocalInput(input: InputState): SequencedInput {
    const seq = this.nextSeq++;
    const sequenced: SequencedInput = { seq, ...input };
    if (!this.spectating) {
      this.state = stepPlayerInSector(
        this.state,
        input,
        this.sectorIndex,
        this.sectorCount,
        FIXED_DT
      );
      this.pendingInputs.push(sequenced);
      if (this.pendingInputs.length > 120) {
        this.pendingInputs.shift();
      }
    }
    return sequenced;
  }

  reconcile(serverPlayer: PlayerNetState): void {
    const prevX = this.state.localX;
    const prevZ = this.state.localZ;

    this.name = serverPlayer.name;
    this.color = serverPlayer.color;
    this.species = serverPlayer.species;
    this.accessory = serverPlayer.accessory;
    this.spectating = serverPlayer.spectating;
    this.sectorIndex = serverPlayer.sectorIndex;
    this.sectorCount = serverPlayer.sectorCount;

    const ackSeq = serverPlayer.lastProcessedInputSeq;
    let dropCount = 0;
    while (dropCount < this.pendingInputs.length && this.pendingInputs[dropCount].seq <= ackSeq) {
      dropCount++;
    }
    if (dropCount > 0) {
      this.pendingInputs.splice(0, dropCount);
    }

    let reconciled = LocalPredictor.extractSimState(serverPlayer);
    if (!this.spectating) {
      for (const pending of this.pendingInputs) {
        reconciled = stepPlayerInSector(
          reconciled,
          pending,
          this.sectorIndex,
          this.sectorCount,
          FIXED_DT
        );
      }
    } else {
      this.pendingInputs.length = 0;
    }

    const dx = prevX - reconciled.localX;
    const dz = prevZ - reconciled.localZ;
    const errSq = dx * dx + dz * dz;

    if (errSq > 0.0004 && errSq < 4.0) {
      this.correctionOffsetX += dx;
      this.correctionOffsetZ += dz;
    } else if (errSq >= 4.0) {
      this.correctionOffsetX = 0;
      this.correctionOffsetZ = 0;
    }

    this.state = reconciled;
  }

  decayCorrection(dt: number): void {
    const factor = Math.exp(-18 * dt);
    this.correctionOffsetX *= factor;
    this.correctionOffsetZ *= factor;
    if (Math.abs(this.correctionOffsetX) < 0.003) this.correctionOffsetX = 0;
    if (Math.abs(this.correctionOffsetZ) < 0.003) this.correctionOffsetZ = 0;
  }

  getRenderState(): {
    id: number;
    name: string;
    color: string;
    species: AnimalSpecies;
    accessory: AccessoryId;
    spectating: boolean;
    sectorIndex: number;
    sectorCount: number;
    connected: boolean;
    arcAngle: number;
    aimOffset: number;
    localX: number;
    localZ: number;
    localFacing: number;
    moveSpeedNorm: number;
    gas: number;
    isFarting: boolean;
  } {
    return {
      id: this.playerId,
      name: this.name,
      color: this.color,
      species: this.species,
      accessory: this.accessory,
      spectating: this.spectating,
      sectorIndex: this.sectorIndex,
      sectorCount: this.sectorCount,
      connected: true,
      arcAngle: this.state.arcAngle,
      aimOffset: this.state.aimOffset,
      localX: this.state.localX + this.correctionOffsetX,
      localZ: this.state.localZ + this.correctionOffsetZ,
      localFacing: this.state.localFacing,
      moveSpeedNorm: this.state.moveSpeedNorm,
      gas: this.state.gas,
      isFarting: this.state.isFarting
    };
  }
}
