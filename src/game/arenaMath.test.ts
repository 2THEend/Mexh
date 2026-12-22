import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_RADIUS,
  buildArenaObstacles,
  buildTargetRigs,
  CENTER_PAD_HEIGHT,
  clampToArena,
  groundHeightAt,
  isPositionClearOfObstacles,
  PLAYER_SPAWN,
} from './arenaMath';

test('spawn position sits on open ground clear of all tactical obstacles', () => {
  const obstacles = buildArenaObstacles();
  assert.equal(isPositionClearOfObstacles(PLAYER_SPAWN.x, PLAYER_SPAWN.z, 2.2, obstacles), true);
  assert.equal(groundHeightAt(0, 0), CENTER_PAD_HEIGHT);
  assert.equal(groundHeightAt(0, 22), 0);
  assert.ok(groundHeightAt(95, 0) > 2, 'outer terrain rises naturally past arena edge');
});

test('arena boundary clamp keeps mech inside playable perimeter', () => {
  const inside = clampToArena(12, -8, 2);
  assert.equal(inside.clamped, false);

  const outside = clampToArena(150, 0, 2.5);
  assert.equal(outside.clamped, true);
  assert.ok(Math.hypot(outside.x, outside.z) <= ARENA_RADIUS - 2.49);
});

test('proving ground includes all three distinct target rig archetypes', () => {
  const rigs = buildTargetRigs();
  const kinds = new Set(rigs.map((r) => r.kind));
  assert.ok(kinds.has('pylon'));
  assert.ok(kinds.has('hover_drone'));
  assert.ok(kinds.has('rail_turret'));
});
