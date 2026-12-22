import type { ArenaObstacleSpec, TargetRigSpec } from './types';

export const ARENA_RADIUS = 88;
export const INNER_DECK_RADIUS = 58;
export const CENTER_PAD_RADIUS = 11.5;
export const CENTER_PAD_HEIGHT = 0.24;

export const PLAYER_SPAWN = {
  x: 0,
  z: 18,
  /** Facing north (-Z) toward the central proving pad and tall gantry arch landmark. */
  yaw: 0,
} as const;

export function groundHeightAt(x: number, z: number): number {
  const distSq = x * x + z * z;
  if (distSq <= CENTER_PAD_RADIUS * CENTER_PAD_RADIUS) {
    return CENTER_PAD_HEIGHT;
  }
  const dist = Math.sqrt(distSq);
  // Smooth beveled apron transitioning down from center drop pad
  if (dist < CENTER_PAD_RADIUS + 2.0) {
    const t = (dist - CENTER_PAD_RADIUS) / 2.0;
    const smooth = t * t * (3 - 2 * t);
    return CENTER_PAD_HEIGHT * (1 - smooth);
  }
  // Subtle outer terrain rise beyond playable deck perimeter
  if (dist > INNER_DECK_RADIUS + 6) {
    const edge = Math.min(1, (dist - (INNER_DECK_RADIUS + 6)) / 50);
    const wave = Math.sin(x * 0.045) * Math.cos(z * 0.04) * 1.4;
    return edge * edge * 14 + edge * Math.max(0, wave);
  }
  return 0;
}

export function clampToArena(
  x: number,
  z: number,
  margin = 2.6,
): { x: number; z: number; clamped: boolean } {
  const maxR = ARENA_RADIUS - margin;
  const distSq = x * x + z * z;
  if (distSq <= maxR * maxR) {
    return { x, z, clamped: false };
  }
  const dist = Math.sqrt(distSq);
  const scale = maxR / dist;
  return { x: x * scale, z: z * scale, clamped: true };
}

/**
 * Deterministic arena tactical cover blocks placed around the proving ground
 * with wide sightlines (>= 12m lanes) around spawn and the central pad.
 */
export function buildArenaObstacles(): ArenaObstacleSpec[] {
  return [
    // Low angled blast shields flanking the north approach
    { id: 'shield-nw', kind: 'bunker', x: -16, z: -10, width: 7.5, height: 2.8, depth: 2.2, rotationY: 0.45 },
    { id: 'shield-ne', kind: 'bunker', x: 16, z: -10, width: 7.5, height: 2.8, depth: 2.2, rotationY: -0.45 },
    // East/West cargo test containers
    { id: 'cargo-w1', kind: 'container', x: -29, z: 6, width: 8.6, height: 3.4, depth: 3.4, rotationY: 0.12 },
    { id: 'cargo-w2', kind: 'container', x: -31, z: -18, width: 3.6, height: 4.8, depth: 7.6, rotationY: -0.2 },
    { id: 'cargo-e1', kind: 'container', x: 29, z: 6, width: 8.6, height: 3.4, depth: 3.4, rotationY: -0.15 },
    { id: 'cargo-e2', kind: 'container', x: 31, z: -18, width: 3.6, height: 4.8, depth: 7.6, rotationY: 0.18 },
    // Tall structural columns for verticality & line-of-sight breaks
    { id: 'col-nw', kind: 'pillar', x: -22, z: -36, width: 4.4, height: 11.5, depth: 4.4, rotationY: 0 },
    { id: 'col-ne', kind: 'pillar', x: 22, z: -36, width: 4.4, height: 11.5, depth: 4.4, rotationY: 0 },
    { id: 'col-sw', kind: 'pillar', x: -24, z: 32, width: 3.8, height: 8.5, depth: 3.8, rotationY: 0 },
    { id: 'col-se', kind: 'pillar', x: 24, z: 32, width: 3.8, height: 8.5, depth: 3.8, rotationY: 0 },
    // South low barricade behind spawn
    { id: 'shield-s', kind: 'bunker', x: 0, z: 38, width: 10.5, height: 2.6, depth: 2.4, rotationY: 0 },
  ];
}

/**
 * Three distinct practice target rig behaviors:
 * - pylon: stationary armored calibration target
 * - hover_drone: smooth circular aerial patrol unit
 * - rail_turret: side-to-side sweeping elevated test turret
 */
export function buildTargetRigs(): TargetRigSpec[] {
  return [
    { id: 'pylon-c1', kind: 'pylon', x: 0, y: 0, z: -22, patrolRadius: 0, patrolSpeed: 0, maxHp: 90, height: 4.8, radius: 1.4 },
    { id: 'pylon-l1', kind: 'pylon', x: -12, y: 0, z: -28, patrolRadius: 0, patrolSpeed: 0, maxHp: 90, height: 4.8, radius: 1.4 },
    { id: 'pylon-r1', kind: 'pylon', x: 12, y: 0, z: -28, patrolRadius: 0, patrolSpeed: 0, maxHp: 90, height: 4.8, radius: 1.4 },
    { id: 'drone-e', kind: 'hover_drone', x: 24, y: 4.2, z: -4, patrolRadius: 8, patrolSpeed: 0.72, maxHp: 75, height: 2.2, radius: 1.6 },
    { id: 'drone-w', kind: 'hover_drone', x: -24, y: 4.6, z: -4, patrolRadius: 8.5, patrolSpeed: -0.65, maxHp: 75, height: 2.2, radius: 1.6 },
    { id: 'turret-n', kind: 'rail_turret', x: 0, y: 2.6, z: -42, patrolRadius: 14, patrolSpeed: 0.55, maxHp: 120, height: 3.4, radius: 1.7 },
  ];
}

export function isPositionClearOfObstacles(
  x: number,
  z: number,
  actorRadius: number,
  obstacles: readonly ArenaObstacleSpec[],
): boolean {
  for (const obs of obstacles) {
    const dx = x - obs.x;
    const dz = z - obs.z;
    const cos = Math.cos(-obs.rotationY);
    const sin = Math.sin(-obs.rotationY);
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;
    const halfW = obs.width * 0.5 + actorRadius;
    const halfD = obs.depth * 0.5 + actorRadius;
    if (Math.abs(localX) < halfW && Math.abs(localZ) < halfD) {
      return false;
    }
  }
  return true;
}
