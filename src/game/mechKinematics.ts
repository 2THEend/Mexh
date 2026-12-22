export const MECH_CONSTANTS = {
  walkSpeed: 10.5,
  boostSpeed: 21.5,
  groundAccel: 14.0,
  airAccel: 5.5,
  jumpVelocity: 11.8,
  boostLiftAccel: 22.0,
  gravity: -28.0,
  maxBoost: 100,
  boostDrainPerSec: 34,
  boostRegenPerSec: 22,
  boostRegenDelaySec: 0.45,
  coyoteTimeSec: 0.11,
  jumpBufferSec: 0.12,
  maxPitchRad: 0.62,
  minPitchRad: -0.45,
  heightMeters: 5.2,
  radiusMeters: 1.45,
} as const;

export interface MechMotionState {
  vx: number;
  vy: number;
  vz: number;
  boost: number;
  boostCooldown: number;
  boosting: boolean;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  stridePhase: number;
  facingYaw: number;
  leanForward: number;
  leanSide: number;
}

export function createInitialMotionState(initialYaw = 0): MechMotionState {
  return {
    vx: 0,
    vy: 0,
    vz: 0,
    boost: MECH_CONSTANTS.maxBoost,
    boostCooldown: 0,
    boosting: false,
    grounded: true,
    coyoteTimer: MECH_CONSTANTS.coyoteTimeSec,
    jumpBufferTimer: 0,
    stridePhase: 0,
    facingYaw: initialYaw,
    leanForward: 0,
    leanSide: 0,
  };
}

export function dampValue(current: number, target: number, lambda: number, dt: number): number {
  const factor = 1 - Math.exp(-lambda * Math.max(0, dt));
  return current + (target - current) * factor;
}

export function normalizeAngle(rad: number): number {
  let a = rad % (Math.PI * 2);
  if (a > Math.PI) a -= Math.PI * 2;
  if (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  const diff = normalizeAngle(target - current);
  return current + diff * (1 - Math.exp(-lambda * Math.max(0, dt)));
}

export function clampPitch(pitchRad: number): number {
  return Math.max(MECH_CONSTANTS.minPitchRad, Math.min(MECH_CONSTANTS.maxPitchRad, pitchRad));
}

export function yawToCompassHeadingDeg(yawRad: number): number {
  // yaw = 0 faces North (-Z -> 0 deg), yaw = -PI/2 faces East (+X -> 90 deg)
  const raw = ((-yawRad * 180) / Math.PI) % 360;
  const deg = raw < 0 ? raw + 360 : raw;
  return deg === 0 ? 0 : deg;
}

export interface StepMotionInput {
  forward: number;
  right: number;
  cameraYaw: number;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
  boostHeld: boolean;
  grounded: boolean;
  dt: number;
}

/**
 * Pure fixed-step locomotion solver used by the physics world and unit tests.
 */
export function stepMechMotion(
  state: MechMotionState,
  input: StepMotionInput,
): { jumped: boolean; landed: boolean; horizontalSpeed: number } {
  const dt = Math.min(Math.max(input.dt, 0), 0.05);
  const wasGrounded = state.grounded;
  state.grounded = input.grounded;

  // Coyote time & jump buffering for crisp heavy-mech responsiveness
  if (input.grounded) {
    state.coyoteTimer = MECH_CONSTANTS.coyoteTimeSec;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  if (input.jumpJustPressed) {
    state.jumpBufferTimer = MECH_CONSTANTS.jumpBufferSec;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  // Compute camera-relative desired movement vector on XZ plane
  // Forward for yaw=0 is (0, -1); Right for yaw=0 is (1, 0)
  const fwdX = -Math.sin(input.cameraYaw);
  const fwdZ = -Math.cos(input.cameraYaw);
  const rightX = Math.cos(input.cameraYaw);
  const rightZ = -Math.sin(input.cameraYaw);

  let wishX = fwdX * input.forward + rightX * input.right;
  let wishZ = fwdZ * input.forward + rightZ * input.right;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 1) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  // Thruster boost state & energy economy
  const wantsBoost = input.boostHeld && state.boost > 2 && (wishLen > 0.05 || !input.grounded);
  state.boosting = wantsBoost;
  if (state.boosting) {
    state.boost = Math.max(0, state.boost - MECH_CONSTANTS.boostDrainPerSec * dt);
    state.boostCooldown = MECH_CONSTANTS.boostRegenDelaySec;
  } else {
    state.boostCooldown = Math.max(0, state.boostCooldown - dt);
    if (state.boostCooldown <= 0) {
      state.boost = Math.min(MECH_CONSTANTS.maxBoost, state.boost + MECH_CONSTANTS.boostRegenPerSec * dt);
    }
  }

  const targetSpeed = state.boosting ? MECH_CONSTANTS.boostSpeed : MECH_CONSTANTS.walkSpeed;
  const targetVx = wishX * targetSpeed;
  const targetVz = wishZ * targetSpeed;
  const accel = input.grounded ? MECH_CONSTANTS.groundAccel : MECH_CONSTANTS.airAccel;

  state.vx = dampValue(state.vx, targetVx, accel, dt);
  state.vz = dampValue(state.vz, targetVz, accel, dt);

  let jumped = false;
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.vy = MECH_CONSTANTS.jumpVelocity;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    state.grounded = false;
    jumped = true;
  } else if (!input.grounded) {
    const hoverLift = state.boosting && input.jumpHeld ? MECH_CONSTANTS.boostLiftAccel : 0;
    state.vy += (MECH_CONSTANTS.gravity + hoverLift) * dt;
    // Clamp upward boost velocity so mech cannot escape skybox
    if (state.vy > 14) state.vy = 14;
    if (state.vy < -42) state.vy = -42;
  } else if (state.vy < 0) {
    state.vy = 0;
  }

  const horizontalSpeed = Math.hypot(state.vx, state.vz);
  // Advance walk cycle proportional to actual distance traveled (no foot skating)
  if (input.grounded && horizontalSpeed > 0.25 && !state.boosting) {
    state.stridePhase = (state.stridePhase + horizontalSpeed * dt * 0.58) % (Math.PI * 2);
  }

  // Smooth mech body facing direction toward travel vector when moving, otherwise camera
  if (wishLen > 0.12) {
    const travelYaw = Math.atan2(-wishX, -wishZ);
    state.facingYaw = dampAngle(state.facingYaw, travelYaw, state.boosting ? 11 : 7.5, dt);
  } else {
    state.facingYaw = dampAngle(state.facingYaw, input.cameraYaw, 3.2, dt);
  }

  // Subtle physical pitch/bank lean when accelerating or boosting
  const targetLeanFwd = (state.boosting ? 0.16 : 0.06) * input.forward;
  const targetLeanSide = -0.09 * input.right;
  state.leanForward = dampValue(state.leanForward, targetLeanFwd, 8, dt);
  state.leanSide = dampValue(state.leanSide, targetLeanSide, 8, dt);

  const landed = !wasGrounded && input.grounded;
  return { jumped, landed, horizontalSpeed };
}

export interface GaitPose {
  leftLegSwing: number;
  rightLegSwing: number;
  leftKneeBend: number;
  rightKneeBend: number;
  pelvisBob: number;
  armCounterSwing: number;
}

export function computeMechGaitPose(
  stridePhase: number,
  horizontalSpeed: number,
  grounded: boolean,
  boosting: boolean,
): GaitPose {
  if (!grounded || boosting) {
    return {
      leftLegSwing: 0.26,
      rightLegSwing: -0.22,
      leftKneeBend: 0.36,
      rightKneeBend: 0.42,
      pelvisBob: 0,
      armCounterSwing: -0.18,
    };
  }
  const amp = Math.min(1, horizontalSpeed / MECH_CONSTANTS.walkSpeed);
  const s = Math.sin(stridePhase);
  const c = Math.cos(stridePhase);
  return {
    leftLegSwing: s * 0.48 * amp,
    rightLegSwing: -s * 0.48 * amp,
    leftKneeBend: Math.max(0, c) * 0.34 * amp,
    rightKneeBend: Math.max(0, -c) * 0.34 * amp,
    pelvisBob: Math.abs(s) * 0.22 * amp,
    armCounterSwing: s * 0.2 * amp,
  };
}
