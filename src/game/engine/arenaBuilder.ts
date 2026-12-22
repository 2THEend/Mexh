import * as THREE from 'three';
import {
  ARENA_RADIUS,
  buildArenaObstacles,
  buildTargetRigs,
  CENTER_PAD_HEIGHT,
  CENTER_PAD_RADIUS,
  groundHeightAt,
  INNER_DECK_RADIUS,
} from '../arenaMath';
import type { ArenaObstacleSpec, TargetRigSpec } from '../types';
import type { ArenaTextures } from './textures';

export interface ActiveTargetRig {
  spec: TargetRigSpec;
  group: THREE.Group;
  bodyMeshes: THREE.Mesh[];
  baseMaterials: THREE.MeshStandardMaterial[];
  hp: number;
  flashTimer: number;
  respawnTimer: number;
  alive: boolean;
  worldX: number;
  worldY: number;
  worldZ: number;
  phase: number;
}

export interface ArenaSceneBundle {
  obstacles: ArenaObstacleSpec[];
  targets: ActiveTargetRig[];
  beaconMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Builds the atmospheric open Mech Proving Ground:
 * - Extended rolling outer terrain so there is never an artificial floating slab
 * - Concrete testing deck + elevated central drop pad with painted markings
 * - InstancedMesh perimeter blast bollards, lighting pylons, and distant ridge boulders
 * - Monumental north gantry arch & radar tower landmarks visible straight from spawn
 * - Tactical cover blocks matching physics collider specs
 * - Three distinct live target rig archetypes (pylon, hover_drone, rail_turret)
 */
export function buildArenaScene(scene: THREE.Scene, textures: ArenaTextures): ArenaSceneBundle {
  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // --- Extended outer ground terrain fading naturally into horizon fog ---
  const outerGeo = trackGeo(new THREE.PlaneGeometry(540, 540, 48, 48));
  outerGeo.rotateX(-Math.PI * 0.5);
  const posAttr = outerGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const dist = Math.hypot(vx, vz);
    if (dist > INNER_DECK_RADIUS + 4) {
      posAttr.setY(i, groundHeightAt(vx, vz) - 0.12);
    } else {
      posAttr.setY(i, -0.25);
    }
  }
  outerGeo.computeVertexNormals();
  const outerMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.terrainColor,
      roughness: 0.94,
      metalness: 0.04,
    }),
  );
  const outerMesh = new THREE.Mesh(outerGeo, outerMat);
  outerMesh.receiveShadow = true;
  scene.add(outerMesh);

  // --- Playable octagonal concrete proving deck ---
  const deckGeo = trackGeo(new THREE.CylinderGeometry(ARENA_RADIUS + 1.5, ARENA_RADIUS + 5.5, 0.4, 48));
  const deckMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.deckColor,
      bumpMap: textures.deckBump,
      bumpScale: 0.04,
      roughnessMap: textures.deckRoughness,
      roughness: 0.88,
      metalness: 0.08,
    }),
  );
  const deckMesh = new THREE.Mesh(deckGeo, deckMat);
  deckMesh.position.y = -0.2;
  deckMesh.receiveShadow = true;
  scene.add(deckMesh);

  // Painted yellow caution ring marking main inner test zone
  const ringGeo = trackGeo(new THREE.RingGeometry(INNER_DECK_RADIUS - 0.85, INNER_DECK_RADIUS, 64));
  ringGeo.rotateX(-Math.PI * 0.5);
  const ringMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd4a24d,
      roughness: 0.72,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const innerRing = new THREE.Mesh(ringGeo, ringMat);
  innerRing.position.y = 0.03;
  innerRing.receiveShadow = true;
  scene.add(innerRing);

  // --- Elevated Central Drop Pad ---
  const padGeo = trackGeo(new THREE.CylinderGeometry(CENTER_PAD_RADIUS, CENTER_PAD_RADIUS + 2.0, CENTER_PAD_HEIGHT, 32));
  const padMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x626e78,
      roughness: 0.72,
      metalness: 0.2,
    }),
  );
  const padMesh = new THREE.Mesh(padGeo, padMat);
  padMesh.position.y = CENTER_PAD_HEIGHT * 0.5;
  padMesh.receiveShadow = true;
  padMesh.castShadow = true;
  scene.add(padMesh);

  const padTopGeo = trackGeo(new THREE.CircleGeometry(CENTER_PAD_RADIUS - 0.25, 32));
  padTopGeo.rotateX(-Math.PI * 0.5);
  const padTopMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: textures.padDecal,
      roughness: 0.78,
      metalness: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  const padTop = new THREE.Mesh(padTopGeo, padTopMat);
  padTop.position.y = CENTER_PAD_HEIGHT + 0.02;
  padTop.receiveShadow = true;
  scene.add(padTop);

  // --- Shared Structural Materials ---
  const matConcrete = trackMat(new THREE.MeshStandardMaterial({ color: 0x7c8791, roughness: 0.86, metalness: 0.06 }));
  const matSteelDark = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b4650, roughness: 0.42, metalness: 0.78 }));
  const matSteelTrim = trackMat(new THREE.MeshStandardMaterial({ color: 0xb76846, roughness: 0.52, metalness: 0.35 }));
  const matAccentBar = trackMat(new THREE.MeshStandardMaterial({ color: 0xd49a45, roughness: 0.55, metalness: 0.2 }));
  const beaconMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8ad8ff,
      emissive: new THREE.Color(0x45b8ff),
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  // --- InstancedMesh Perimeter Blast Bollards (64 instances around deck edge) ---
  const bollardCount = 64;
  const bollardGeo = trackGeo(new THREE.BoxGeometry(2.8, 1.9, 1.1));
  const bollards = new THREE.InstancedMesh(bollardGeo, matConcrete, bollardCount);
  bollards.castShadow = true;
  bollards.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  for (let i = 0; i < bollardCount; i++) {
    const a = (i / bollardCount) * Math.PI * 2;
    const r = ARENA_RADIUS + 0.2;
    dummy.position.set(Math.cos(a) * r, 0.95, Math.sin(a) * r);
    dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
    const sY = 0.88 + ((i * 7) % 5) * 0.06;
    dummy.scale.set(1, sY, 1);
    dummy.updateMatrix();
    bollards.setMatrixAt(i, dummy.matrix);
    tint.setHex(i % 4 === 0 ? 0xa3adb5 : 0x8f99a1);
    bollards.setColorAt(i, tint);
  }
  bollards.instanceMatrix.needsUpdate = true;
  if (bollards.instanceColor) bollards.instanceColor.needsUpdate = true;
  bollards.computeBoundingSphere();
  scene.add(bollards);

  // --- InstancedMesh Outer Ridge Monoliths / Rocks framing natural skyline ---
  const rockCount = 42;
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(6.8, 1));
  const rockMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x52616d, roughness: 0.96, metalness: 0.04 }));
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rockCount; i++) {
    const a = (i / rockCount) * Math.PI * 2 + Math.sin(i * 2.1) * 0.05;
    const r = 114 + ((i * 19) % 44);
    const sx = 1.6 + ((i * 5) % 9) * 0.28;
    const sy = 1.0 + ((i * 11) % 7) * 0.36;
    const sz = 1.5 + ((i * 3) % 8) * 0.24;
    const groundY = groundHeightAt(Math.cos(a) * r, Math.sin(a) * r);
    dummy.position.set(Math.cos(a) * r, groundY + sy * 1.1, Math.sin(a) * r);
    dummy.rotation.set(i * 0.3, a, i * 0.15);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.57, 0.08, 0.32 + ((i * 13) % 10) * 0.014);
    rocks.setColorAt(i, tint);
  }
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  scene.add(rocks);

  // --- Tall North Gantry Arch Landmark (strong focal silhouette straight ahead from spawn!) ---
  const gantry = new THREE.Group();
  gantry.position.set(0, 0, -68);
  const legGeo = trackGeo(new THREE.BoxGeometry(6.5, 42, 6.5));
  const leftLeg = new THREE.Mesh(legGeo, matSteelDark);
  leftLeg.position.set(-28, 21, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, matSteelDark);
  rightLeg.position.set(28, 21, 0);
  rightLeg.castShadow = true;
  const crossBeam = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(68, 5.2, 7.2)), matSteelDark);
  crossBeam.position.set(0, 39, 0);
  crossBeam.castShadow = true;
  const gantryTrim = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(62, 1.4, 7.6)), matAccentBar);
  gantryTrim.position.set(0, 36.2, 0);
  const beaconL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 1.4, 1.4)), beaconMat);
  beaconL.position.set(-28, 43.2, 0);
  const beaconR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.4, 1.4, 1.4)), beaconMat);
  beaconR.position.set(28, 43.2, 0);
  gantry.add(leftLeg, rightLeg, crossBeam, gantryTrim, beaconL, beaconR);
  scene.add(gantry);

  // Distant side relay towers for strong depth parallax
  for (const side of [-1, 1] as const) {
    const tower = new THREE.Group();
    tower.position.set(side * 78, 0, -34);
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.2, 3.6, 48, 8)), matSteelDark);
    mast.position.y = 24;
    const dish = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 1.6, 1.2, 12)), matConcrete);
    dish.position.set(0, 44, 2.2);
    dish.rotation.x = Math.PI * 0.35;
    const lightTip = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.95, 10, 8)), beaconMat);
    lightTip.position.y = 48.8;
    tower.add(mast, dish, lightTip);
    scene.add(tower);
  }

  // --- Tactical Arena Cover Blocks (matched 1:1 with physics colliders) ---
  const obstacles = buildArenaObstacles();
  for (const obs of obstacles) {
    const group = new THREE.Group();
    group.position.set(obs.x, 0, obs.z);
    group.rotation.y = obs.rotationY;

    const mainMat = obs.kind === 'container' ? matSteelTrim : obs.kind === 'pillar' ? matSteelDark : matConcrete;
    const body = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.width, obs.height, obs.depth)), mainMat);
    body.position.y = obs.height * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Architectural trim & cap detail so nothing looks like an untextured box
    const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.width + 0.25, 0.28, obs.depth + 0.25)), matSteelDark);
    cap.position.y = obs.height + 0.14;
    group.add(cap);

    if (obs.kind === 'bunker' || obs.kind === 'container') {
      const stripe = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(obs.width - 0.6, 0.24, obs.depth + 0.12)), matAccentBar);
      stripe.position.y = obs.height * 0.28;
      group.add(stripe);
    }
    scene.add(group);
  }

  // --- Three Distinct Live Practice Target Rigs ---
  const targetSpecs = buildTargetRigs();
  const targets: ActiveTargetRig[] = [];

  for (const spec of targetSpecs) {
    const group = new THREE.Group();
    group.position.set(spec.x, spec.y, spec.z);

    const primaryMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: spec.kind === 'pylon' ? 0xd9dee3 : spec.kind === 'hover_drone' ? 0x3b4856 : 0xb85848,
        roughness: 0.45,
        metalness: spec.kind === 'hover_drone' ? 0.72 : 0.3,
      }),
    );
    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: new THREE.Color(spec.kind === 'rail_turret' ? 0xff9f45 : 0x38e8ff),
        emissiveIntensity: 1.7,
        roughness: 0.2,
      }),
    );

    const bodyMeshes: THREE.Mesh[] = [];
    if (spec.kind === 'pylon') {
      const base = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.5, 1.8, 0.65, 8)), matSteelDark);
      base.position.y = 0.32;
      base.castShadow = true;
      const column = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.45, 3.6, 0.92)), primaryMat);
      column.position.y = 2.4;
      column.castShadow = true;
      const bullseye = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.56, 0.56, 1.04, 14)), coreMat);
      bullseye.rotation.x = Math.PI * 0.5;
      bullseye.position.y = 2.9;
      group.add(base, column, bullseye);
      bodyMeshes.push(column, bullseye);
    } else if (spec.kind === 'hover_drone') {
      const hull = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.15, 0)), primaryMat);
      hull.scale.set(1.3, 0.65, 1.1);
      hull.castShadow = true;
      const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.45, 0.14, 8, 20)), matSteelDark);
      ring.rotation.x = Math.PI * 0.5;
      const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.42, 12, 10)), coreMat);
      eye.position.set(0, 0, 0.88);
      group.add(hull, ring, eye);
      bodyMeshes.push(hull, eye);
    } else {
      const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 1.4, 2.0)), matSteelDark);
      chassis.castShadow = true;
      const armor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.1, 1.1, 1.4)), primaryMat);
      armor.position.y = 0.95;
      armor.castShadow = true;
      const core = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.95, 0.45, 1.56)), coreMat);
      core.position.y = 0.95;
      group.add(chassis, armor, core);
      bodyMeshes.push(armor, core);
    }

    scene.add(group);
    targets.push({
      spec,
      group,
      bodyMeshes,
      baseMaterials: [primaryMat, coreMat],
      hp: spec.maxHp,
      flashTimer: 0,
      respawnTimer: 0,
      alive: true,
      worldX: spec.x,
      worldY: spec.y,
      worldZ: spec.z,
      phase: spec.x * 0.17,
    });
  }

  return {
    obstacles,
    targets,
    beaconMat,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
