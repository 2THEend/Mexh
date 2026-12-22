import RAPIER from '@dimforge/rapier3d-compat';
import {
  CENTER_PAD_HEIGHT,
  CENTER_PAD_RADIUS,
  groundHeightAt,
} from '../arenaMath';
import { MECH_CONSTANTS } from '../mechKinematics';
import type { ArenaObstacleSpec } from '../types';

export interface MechPhysicsWorld {
  step: (dt: number) => void;
  movePlayer: (vx: number, vy: number, vz: number, dt: number) => {
    x: number;
    y: number;
    z: number;
    grounded: boolean;
  };
  setPlayerPosition: (x: number, y: number, z: number) => void;
  getPlayerPosition: () => { x: number; y: number; z: number };
  dispose: () => void;
}

/**
 * Rapier 3D WASM physics wrapper running at a fixed 1/60s simulation step.
 * Uses a kinematic capsule character controller over static arena deck + cover colliders.
 */
export async function createMechPhysicsWorld(
  obstacles: ArenaObstacleSpec[],
  spawnX: number,
  spawnZ: number,
): Promise<MechPhysicsWorld> {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: MECH_CONSTANTS.gravity, z: 0 });
  world.timestep = 1 / 60;

  // Flat main concrete ground plane
  const groundBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  world.createCollider(RAPIER.ColliderDesc.cuboid(120, 0.5, 120).setTranslation(0, -0.5, 0), groundBody);

  // Elevated central drop pad cylinder collider
  const padBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, CENTER_PAD_HEIGHT * 0.5, 0));
  world.createCollider(RAPIER.ColliderDesc.cylinder(CENTER_PAD_HEIGHT * 0.5, CENTER_PAD_RADIUS), padBody);

  // Tactical arena cover block colliders matching visual geometry 1:1
  for (const obs of obstacles) {
    const qY = Math.sin(obs.rotationY * 0.5);
    const qW = Math.cos(obs.rotationY * 0.5);
    const bodyDesc = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(obs.x, obs.height * 0.5, obs.z)
      .setRotation({ x: 0, y: qY, z: 0, w: qW });
    const body = world.createRigidBody(bodyDesc);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(obs.width * 0.5, obs.height * 0.5, obs.depth * 0.5),
      body,
    );
  }

  // Player kinematic character body + capsule collider
  const capsuleHalfH = MECH_CONSTANTS.heightMeters * 0.5 - MECH_CONSTANTS.radiusMeters * 0.5;
  const startY = groundHeightAt(spawnX, spawnZ) + capsuleHalfH + MECH_CONSTANTS.radiusMeters * 0.5 + 0.05;
  const playerBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawnX, startY, spawnZ),
  );
  const playerCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(capsuleHalfH, MECH_CONSTANTS.radiusMeters * 0.5),
    playerBody,
  );

  const controller = world.createCharacterController(0.08);
  controller.enableAutostep(0.55, 0.35, true);
  controller.enableSnapToGround(0.35);

  const footOffset = capsuleHalfH + MECH_CONSTANTS.radiusMeters * 0.5;

  return {
    step: (_dt: number) => {
      world.step();
    },
    movePlayer: (vx: number, vy: number, vz: number, dt: number) => {
      const desired = { x: vx * dt, y: vy * dt, z: vz * dt };
      controller.computeColliderMovement(playerCollider, desired);
      const corrected = controller.computedMovement();
      const pos = playerBody.translation();
      const nextX = pos.x + corrected.x;
      const nextY = pos.y + corrected.y;
      const nextZ = pos.z + corrected.z;
      playerBody.setNextKinematicTranslation({ x: nextX, y: nextY, z: nextZ });
      world.step();
      const after = playerBody.translation();
      const grounded = controller.computedGrounded();
      return {
        x: after.x,
        y: Math.max(0, after.y - footOffset),
        z: after.z,
        grounded,
      };
    },
    setPlayerPosition: (x: number, y: number, z: number) => {
      playerBody.setTranslation({ x, y: y + footOffset + 0.05, z }, true);
      world.step();
    },
    getPlayerPosition: () => {
      const t = playerBody.translation();
      return { x: t.x, y: Math.max(0, t.y - footOffset), z: t.z };
    },
    dispose: () => {
      world.free();
    },
  };
}
