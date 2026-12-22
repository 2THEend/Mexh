import type { WeaponSlotIndex, WeaponSpec } from './types';

export const WEAPON_LOADOUT: readonly WeaponSpec[] = [
  {
    id: 'pulse-rifle',
    slot: 0,
    name: 'Pulse Rifle',
    role: 'Rapid kinetic rounds',
    damage: 24,
    cooldownSec: 0.16,
    heatPerShot: 7,
    projectileSpeed: 95,
    range: 120,
    colorHex: 0x38e8ff,
    recoil: 0.14,
    empty: false,
  },
  {
    id: 'rail-lance',
    slot: 1,
    name: 'Rail Lance',
    role: 'High-impact precision shot',
    damage: 68,
    cooldownSec: 0.62,
    heatPerShot: 24,
    projectileSpeed: 155,
    range: 150,
    colorHex: 0xffa64d,
    recoil: 0.42,
    empty: false,
  },
  {
    id: 'empty-2',
    slot: 2,
    name: 'EMPTY',
    role: 'Future weapon slot',
    damage: 0,
    cooldownSec: 0,
    heatPerShot: 0,
    projectileSpeed: 0,
    range: 0,
    colorHex: 0x64748b,
    recoil: 0,
    empty: true,
  },
  {
    id: 'empty-3',
    slot: 3,
    name: 'EMPTY',
    role: 'Future weapon slot',
    damage: 0,
    cooldownSec: 0,
    heatPerShot: 0,
    projectileSpeed: 0,
    range: 0,
    colorHex: 0x64748b,
    recoil: 0,
    empty: true,
  },
] as const;

export function getWeaponBySlot(slot: WeaponSlotIndex): WeaponSpec {
  return WEAPON_LOADOUT[slot] ?? WEAPON_LOADOUT[0];
}

/**
 * Maps a cursor offset (dx, dy in screen pixels where +Y is down) from the
 * center of the radial weapon wheel to one of the 4 cardinal wedges:
 * 0 = Top (North), 1 = Left (West), 2 = Bottom (South), 3 = Right (East)
 * matching the layout in our reference wheel HUD.
 */
export function selectWheelSlotFromOffset(
  dx: number,
  dy: number,
  deadzonePx = 18,
  currentSlot: WeaponSlotIndex = 0,
): WeaponSlotIndex {
  const dist = Math.hypot(dx, dy);
  if (dist < deadzonePx) {
    return currentSlot;
  }
  const angle = Math.atan2(dy, dx); // -PI..PI (0 = right, -PI/2 = top)
  if (angle >= -Math.PI * 0.75 && angle < -Math.PI * 0.25) {
    return 0; // Top
  }
  if (angle >= -Math.PI * 0.25 && angle < Math.PI * 0.25) {
    return 3; // Right
  }
  if (angle >= Math.PI * 0.25 && angle < Math.PI * 0.75) {
    return 2; // Bottom
  }
  return 1; // Left
}

export interface HeatState {
  heat: number;
  overheated: boolean;
  cooldownTimer: number;
}

export function stepWeaponHeat(state: HeatState, dt: number): void {
  const coolRate = state.overheated ? 26 : 30;
  state.heat = Math.max(0, state.heat - coolRate * dt);
  state.cooldownTimer = Math.max(0, state.cooldownTimer - dt);
  if (state.overheated && state.heat <= 18) {
    state.overheated = false;
  }
}

export function tryConsumeShot(state: HeatState, weapon: WeaponSpec): boolean {
  if (weapon.empty || state.overheated || state.cooldownTimer > 0) {
    return false;
  }
  state.heat = Math.min(100, state.heat + weapon.heatPerShot);
  state.cooldownTimer = weapon.cooldownSec;
  if (state.heat >= 100) {
    state.overheated = true;
  }
  return true;
}
