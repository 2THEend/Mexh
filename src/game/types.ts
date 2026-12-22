export type GamePhase = 'title' | 'playing' | 'paused';

export type WeaponSlotIndex = 0 | 1 | 2 | 3;

export interface WeaponSpec {
  id: string;
  slot: WeaponSlotIndex;
  name: string;
  role: string;
  damage: number;
  cooldownSec: number;
  heatPerShot: number;
  projectileSpeed: number;
  range: number;
  colorHex: number;
  recoil: number;
  empty: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  hull: number;
  maxHull: number;
  boost: number;
  maxBoost: number;
  heat: number;
  overheated: boolean;
  speedMs: number;
  headingDeg: number;
  grounded: boolean;
  boosting: boolean;
  activeSlot: WeaponSlotIndex;
  wheelOpen: boolean;
  hoveredWheelSlot: WeaponSlotIndex;
  fireCooldownRatio: number;
  targetsActive: number;
  targetsHit: number;
  muted: boolean;
  activeModelName: string;
  modelSource: 'procedural' | 'repo' | 'local' | 'drive';
  modelError: string | null;
  lastHitLabel: string | null;
}

export interface ModelEntry {
  id: string;
  name: string;
  category: 'mech' | 'weapon' | 'prop';
  /** Relative path inside /public, e.g. '/models/mechs/atlas.glb'. Leave null for built-in procedural mesh. */
  url: string | null;
  /** Target height in meters once auto-scaled by GLTFLoader normalizer. */
  targetHeightMeters: number;
  /** Y rotation offset in radians if an uploaded model faces +X or -Z instead of +Z. */
  rotationOffsetY: number;
  notes: string;
}

export interface ArenaObstacleSpec {
  id: string;
  kind: 'bunker' | 'pillar' | 'ramp_block' | 'container';
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  rotationY: number;
}

export interface TargetRigSpec {
  id: string;
  kind: 'pylon' | 'hover_drone' | 'rail_turret';
  x: number;
  y: number;
  z: number;
  patrolRadius: number;
  patrolSpeed: number;
  maxHp: number;
  height: number;
  radius: number;
}

export interface ControlInputState {
  forward: number; // -1..1
  right: number; // -1..1
  turnDeltaX: number; // mouse/touch look delta
  turnDeltaY: number;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  boostHeld: boolean;
  fireHeld: boolean;
  fireJustPressed: boolean;
}
