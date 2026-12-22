import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MECH_CONSTANTS,
  computeMechGaitPose,
  createInitialMotionState,
  stepMechMotion,
  yawToCompassHeadingDeg,
} from './mechKinematics';
import {
  selectWheelSlotFromOffset,
  stepWeaponHeat,
  tryConsumeShot,
  WEAPON_LOADOUT,
} from './weaponWheelMath';
import { peakNormalizeBuffer, speedToThrusterGain } from './audioMath';

test('mech accelerates forward and drains boost energy when boosting', () => {
  const state = createInitialMotionState(0);
  const startBoost = state.boost;
  for (let i = 0; i < 30; i++) {
    stepMechMotion(state, {
      forward: 1,
      right: 0,
      cameraYaw: 0,
      jumpJustPressed: false,
      jumpHeld: false,
      boostHeld: true,
      grounded: true,
      dt: 1 / 60,
    });
  }
  assert.ok(state.vz < -15, `expected strong forward -Z velocity, got ${state.vz}`);
  assert.ok(state.boost < startBoost, 'boost meter should drain while boosting');
});

test('jump buffering and coyote time allow crisp takeoff just after leaving ground', () => {
  const state = createInitialMotionState(0);
  state.grounded = false;
  state.coyoteTimer = 0.08;
  const result = stepMechMotion(state, {
    forward: 0,
    right: 0,
    cameraYaw: 0,
    jumpJustPressed: true,
    jumpHeld: true,
    boostHeld: false,
    grounded: false,
    dt: 1 / 60,
  });
  assert.equal(result.jumped, true);
  assert.equal(state.vy, MECH_CONSTANTS.jumpVelocity);
});

test('stride-synced gait stays stationary at zero speed and swings while walking', () => {
  const idle = computeMechGaitPose(1.2, 0, true, false);
  assert.equal(idle.leftLegSwing, 0);
  assert.equal(idle.pelvisBob, 0);

  const walking = computeMechGaitPose(Math.PI * 0.5, MECH_CONSTANTS.walkSpeed, true, false);
  assert.ok(Math.abs(walking.leftLegSwing) > 0.35);
  assert.equal(walking.leftLegSwing, -walking.rightLegSwing);
});

test('compass heading maps camera yaw cleanly to 0..359 degrees', () => {
  assert.equal(yawToCompassHeadingDeg(0), 0);
  assert.equal(Math.round(yawToCompassHeadingDeg(-Math.PI / 2)), 90);
  assert.equal(Math.round(yawToCompassHeadingDeg(Math.PI)), 180);
  assert.equal(Math.round(yawToCompassHeadingDeg(Math.PI / 2)), 270);
});

test('radial weapon wheel maps polar cursor offsets to 4 cardinal slots', () => {
  assert.equal(selectWheelSlotFromOffset(0, -80), 0); // Top
  assert.equal(selectWheelSlotFromOffset(-80, 0), 1); // Left
  assert.equal(selectWheelSlotFromOffset(0, 80), 2); // Bottom
  assert.equal(selectWheelSlotFromOffset(80, 0), 3); // Right
  assert.equal(selectWheelSlotFromOffset(5, 5, 18, 1), 1); // Inside deadzone keeps current
});

test('weapon heat triggers overheat lock and refuses empty slots', () => {
  const heat = { heat: 0, overheated: false, cooldownTimer: 0 };
  const rail = WEAPON_LOADOUT[1];
  const emptySlot = WEAPON_LOADOUT[2];
  assert.equal(tryConsumeShot(heat, emptySlot), false);
  for (let i = 0; i < 5; i++) {
    heat.cooldownTimer = 0;
    tryConsumeShot(heat, rail);
  }
  assert.equal(heat.overheated, true);
  assert.equal(tryConsumeShot(heat, rail), false);
  stepWeaponHeat(heat, 4);
  assert.equal(heat.overheated, false);
});

test('audio peak normalization scales max amplitude to target peak', () => {
  const buf = new Float32Array([0.1, -0.5, 0.25]);
  peakNormalizeBuffer(buf, 0.8);
  assert.ok(Math.abs(Math.abs(buf[1]) - 0.8) < 1e-5);
  assert.ok(speedToThrusterGain(0, true) > speedToThrusterGain(10, false));
});
