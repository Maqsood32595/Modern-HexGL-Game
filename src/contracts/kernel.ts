import type { GameCommands, GameEvents } from './eventsAndPortal';
import type {
  AudioSettings,
  CollisionResult,
  MotionProposal,
  PauseReason,
  RaceSnapshot,
  SaveData,
  TrackId,
  TrackSample,
} from './simulation';

export type LifecyclePhase = 'created' | 'initialized' | 'started' | 'paused' | 'disposed';

export type FractalCellLevel = 'parent' | 'child' | 'grandchild';

export interface CellChildRef {
  readonly id: string;
  readonly manifest: string;
  readonly enabled: boolean;
}

export interface CellManifest {
  readonly id: string;
  readonly version: string;
  readonly level?: string;
  readonly parentCell?: string;
  readonly entry: string;
  readonly scope: string;
  readonly activation?: string;
  readonly owns: readonly string[];
  readonly requires: readonly string[];
  readonly stages: readonly string[];
  readonly provides: readonly string[];
  readonly publishes: readonly string[];
  readonly subscribes: readonly string[];
  readonly children?: readonly CellChildRef[];
}

export interface TypedEventBus {
  on<K extends keyof GameEvents>(event: K, handler: (payload: GameEvents[K]) => void): () => void;
  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void;
  listenerCount(): number;
}

export interface TypedCommandBus {
  handle<K extends keyof GameCommands>(cmd: K, handler: (payload: GameCommands[K]) => void | Promise<void>): () => void;
  dispatch<K extends keyof GameCommands>(cmd: K, payload: GameCommands[K]): void;
}

export interface SnapshotService {
  // Immutable track frames can be sampled without selecting a different circuit.
  course?: (id:TrackId) => {length:number; sample:(distance:number,out?:TrackSample)=>TrackSample};
  resetRaceState(): void;
  readonly current: RaceSnapshot;
  getReadOnly(): Readonly<RaceSnapshot>;
  getTrackSampler(): ((distance: number, out?: TrackSample) => TrackSample) | null;
  setTrackSampler(fn: (distance: number, out?: TrackSample) => TrackSample): void;
  setMotionResolver(fn: (proposal: MotionProposal) => CollisionResult): void;
  resolveMotion(proposal: MotionProposal): CollisionResult;
}

export interface SessionService {
  getSaveData(): Readonly<SaveData>;
  updateSaveData(mutator: (draft: SaveData) => void): SaveData;
  updateSettings(patch: Partial<AudioSettings>): AudioSettings;
}

export interface PauseService {
  isPaused(): boolean;
  getReasons(): readonly PauseReason[];
  setReason(reason: PauseReason, active: boolean): boolean;
  clearReason(reason: PauseReason): boolean;
}

export interface ResourceRegistry {
  addDisposable(scope: 'application' | 'race', fn: () => void): () => void;
  clearRaceScope(): void;
  clearAll(): void;
  activeCount(scope?: 'application' | 'race'): number;
}

export interface DiagnosticsService {
  readonly memoryTracker: {
    geometries: number;
    textures: number;
    programs: number;
    drawCalls: number;
    fps: number;
    activeVoices: number;
    transports: number;
    timers: number;
    rafCount: number;
  };
  updateRendererStats(geometries: number, textures: number, programs: number, drawCalls: number): void;
  updateFrameStats(fps: number): void;
  updateAudioStats(activeVoices: number, transports: number): void;
  incrementTimers(delta: number): void;
  incrementRaf(delta: number): void;
}

export interface CellContext {
  readonly featureScene?: { scene?: import('three').Scene };
  readonly events: TypedEventBus;
  readonly commands: TypedCommandBus;
  readonly snapshots: SnapshotService;
  readonly session: SessionService;
  readonly pause: PauseService;
  readonly resources: ResourceRegistry;
  readonly diagnostics: DiagnosticsService;
  readonly fixedStepHz: number;
  readonly rootElement: HTMLElement;
  readonly canvasElement: HTMLCanvasElement;
}

export interface CellHierarchyNode {
  readonly id: string;
  readonly level: FractalCellLevel;
  readonly parentCell?: string;
  readonly owns: readonly string[];
  readonly children: readonly CellHierarchyNode[];
}

export interface SubCell<TScopedCtx = CellContext> {
  readonly manifest: CellManifest;
  create?(): void;
  init?(context: TScopedCtx): Promise<void> | void;
  start?(): Promise<void> | void;
  pause?(): void;
  resume?(): void;
  resetRun?(): void;
  dispose?(): void;
  getSubTree?(): CellHierarchyNode;
}

export interface Cell {
  readonly manifest: CellManifest;
  create(): void;
  init(context: CellContext): Promise<void> | void;
  start?(): Promise<void> | void;
  runStage?(stage: string, dt: number, alpha?: number): void;
  pause?(): void;
  resume?(): void;
  resetRun?(): void;
  dispose(): void;
  getHierarchy?(): CellHierarchyNode;
}
