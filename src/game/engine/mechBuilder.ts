import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GaitPose } from '../mechKinematics';

export interface MechRig {
  root: THREE.Group;
  isProcedural: boolean;
  muzzleAnchor: THREE.Object3D;
  thrusterAnchors: THREE.Object3D[];
  thrusterGlowMats: THREE.MeshStandardMaterial[];
  mixer: THREE.AnimationMixer | null;
  applyPose: (pose: GaitPose, leanFwd: number, leanSide: number, boosting: boolean, weaponColor: number) => void;
  setRecoil: (amount: number) => void;
  dispose: () => void;
}

/**
 * Builds the default articulated multi-part procedural hero mech ("Vanguard Mk-I")
 * inspired by cool overcast titanium-grey, muted crimson accents, and ice-blue thruster cores.
 * Bottom-center sits strictly at local y = 0.
 */
export function buildProceduralMech(armorBump?: THREE.Texture): MechRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  // Calibrated PBR palette with clear roughness/metalness contrast between adjacent parts
  const matArmorLight = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x9aa5ae,
      roughness: 0.52,
      metalness: 0.36,
      bumpMap: armorBump ?? null,
      bumpScale: 0.02,
    }),
  );
  const matArmorAccent = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xa8524a, // muted tactical coral-crimson
      roughness: 0.42,
      metalness: 0.28,
      bumpMap: armorBump ?? null,
      bumpScale: 0.014,
    }),
  );
  const matFrameDark = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x303942,
      roughness: 0.34,
      metalness: 0.82,
    }),
  );
  const matGunmetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x434f5a,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const matThrusterCore = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6f4ff,
      emissive: new THREE.Color(0x6eb6ff),
      emissiveIntensity: 1.9,
      roughness: 0.15,
      metalness: 0.1,
    }),
  );
  const matWeaponEnergy = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xdffbff,
      emissive: new THREE.Color(0x38e8ff),
      emissiveIntensity: 1.6,
      roughness: 0.2,
      metalness: 0.1,
    }),
  );

  const setShadows = (m: THREE.Mesh) => {
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  };

  // --- Pelvis / Hip Root (sits at ~2.45m height so legs reach cleanly to y=0) ---
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 2.48, 0);
  root.add(pelvisGroup);

  const pelvisCore = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.42, 0.56, 1.05)), matFrameDark));
  pelvisGroup.add(pelvisCore);

  // Front waist skirt plates
  const skirtShape = new THREE.Shape();
  skirtShape.moveTo(-0.36, 0);
  skirtShape.lineTo(0.36, 0);
  skirtShape.lineTo(0.28, -0.62);
  skirtShape.lineTo(-0.28, -0.62);
  skirtShape.closePath();
  const skirtGeo = trackGeo(
    new THREE.ExtrudeGeometry(skirtShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 }),
  );
  skirtGeo.center();
  const frontSkirtL = setShadows(new THREE.Mesh(skirtGeo, matArmorLight));
  frontSkirtL.position.set(-0.46, -0.22, -0.54);
  frontSkirtL.rotation.x = -0.14;
  pelvisGroup.add(frontSkirtL);

  const frontSkirtR = setShadows(new THREE.Mesh(skirtGeo, matArmorAccent));
  frontSkirtR.position.set(0.46, -0.22, -0.54);
  frontSkirtR.rotation.x = -0.14;
  pelvisGroup.add(frontSkirtR);

  // --- Legs (articulated hip + thigh + knee thruster + shin + wide armored foot) ---
  const makeLeg = (side: -1 | 1) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.78, -0.05, 0);
    pelvisGroup.add(hip);

    const hipJoint = setShadows(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 12)), matGunmetal));
    hipJoint.rotation.z = Math.PI * 0.5;
    hip.add(hipJoint);

    // Thigh armor
    const thigh = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 1.12, 0.68)), matArmorLight));
    thigh.position.set(0, -0.56, 0);
    hip.add(thigh);

    const thighPlate = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.48, 0.78, 0.18)), side === 1 ? matArmorAccent : matArmorLight));
    thighPlate.position.set(side * 0.06, -0.45, -0.34);
    thighPlate.rotation.x = -0.08;
    hip.add(thighPlate);

    // Knee pivot
    const knee = new THREE.Group();
    knee.position.set(0, -1.16, 0);
    hip.add(knee);

    const kneeCap = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.54, 0.42, 0.54)), matFrameDark));
    kneeCap.position.set(0, 0, -0.12);
    knee.add(kneeCap);

    // Glowing knee stabiliser ring (iconic mech highlight from reference)
    const kneeGlow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.08, 12)), matThrusterCore);
    kneeGlow.rotation.x = Math.PI * 0.5;
    kneeGlow.position.set(0, -0.08, 0.36);
    knee.add(kneeGlow);

    // Lower shin greave
    const shin = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.6, 1.04, 0.72)), matArmorLight));
    shin.position.set(0, -0.54, 0.04);
    shin.rotation.x = 0.05;
    knee.add(shin);

    const calfFin = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 0.74, 0.44)), matArmorAccent));
    calfFin.position.set(side * 0.12, -0.42, 0.44);
    calfFin.rotation.x = 0.24;
    knee.add(calfFin);

    // Wide grounded armored foot (bottom touches y = 0 in resting pose)
    const footBase = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.74, 0.26, 1.24)), matFrameDark));
    footBase.position.set(0, -1.14, -0.14);
    knee.add(footBase);

    const toeCap = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.64, 0.18, 0.58)), side === -1 ? matArmorAccent : matArmorLight));
    toeCap.position.set(0, -1.04, -0.58);
    toeCap.rotation.x = 0.16;
    knee.add(toeCap);

    return { hip, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // --- Torso / Upper Hull ---
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.36, 0);
  pelvisGroup.add(torsoGroup);

  const waistCol = setShadows(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.52, 0.5, 10)), matGunmetal));
  waistCol.position.set(0, 0.18, 0);
  torsoGroup.add(waistCol);

  // Beveled chest hull via ExtrudeGeometry
  const chestShape = new THREE.Shape();
  chestShape.moveTo(-1.05, 0);
  chestShape.lineTo(1.05, 0);
  chestShape.lineTo(1.24, 0.92);
  chestShape.lineTo(0.84, 1.38);
  chestShape.lineTo(-0.84, 1.38);
  chestShape.lineTo(-1.24, 0.92);
  chestShape.closePath();
  const chestGeo = trackGeo(
    new THREE.ExtrudeGeometry(chestShape, { depth: 1.22, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 }),
  );
  chestGeo.center();
  const chestMesh = setShadows(new THREE.Mesh(chestGeo, matArmorLight));
  chestMesh.position.set(0, 1.02, 0);
  torsoGroup.add(chestMesh);

  // Front angled cockpit hatch
  const cockpitPlate = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.78, 0.34)), matArmorAccent));
  cockpitPlate.position.set(0, 1.04, -0.68);
  cockpitPlate.rotation.x = -0.18;
  torsoGroup.add(cockpitPlate);

  // Dorsal twin thruster pack (visible from 3rd-person chase camera!)
  const packBase = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.52, 1.12, 0.62)), matFrameDark));
  packBase.position.set(0, 1.08, 0.86);
  torsoGroup.add(packBase);

  const centralCoreHousing = setShadows(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.36, 0.42, 0.38, 16)), matGunmetal));
  centralCoreHousing.rotation.x = Math.PI * 0.5;
  centralCoreHousing.position.set(0, 1.08, 1.2);
  torsoGroup.add(centralCoreHousing);

  const centralCoreGlow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 16)), matThrusterCore);
  centralCoreGlow.rotation.x = Math.PI * 0.5;
  centralCoreGlow.position.set(0, 1.08, 1.38);
  torsoGroup.add(centralCoreGlow);

  const thrusterAnchors: THREE.Object3D[] = [];
  for (const side of [-1, 1] as const) {
    const pod = new THREE.Group();
    pod.position.set(side * 0.88, 1.32, 0.94);
    pod.rotation.set(0.18, side * -0.18, side * -0.22);
    torsoGroup.add(pod);

    const nozzle = setShadows(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.3, 0.62, 12)), matGunmetal));
    nozzle.rotation.x = Math.PI * 0.5;
    pod.add(nozzle);

    const glow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.12, 12)), matThrusterCore);
    glow.rotation.x = Math.PI * 0.5;
    glow.position.z = 0.28;
    pod.add(glow);

    const anchor = new THREE.Object3D();
    anchor.position.set(0, 0, 0.48);
    pod.add(anchor);
    thrusterAnchors.push(anchor);
  }

  // Swept dorsal stabilizer fins
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.82, 1.15);
  finShape.lineTo(0.38, 1.28);
  finShape.lineTo(-0.18, 0.12);
  finShape.closePath();
  const finGeo = trackGeo(new THREE.ExtrudeGeometry(finShape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }));
  for (const side of [-1, 1] as const) {
    const fin = setShadows(new THREE.Mesh(finGeo, side === 1 ? matArmorAccent : matArmorLight));
    fin.position.set(side * 0.56, 1.56, 0.72);
    fin.rotation.y = side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    fin.rotation.x = -0.35;
    fin.rotation.z = side * -0.32;
    torsoGroup.add(fin);
  }

  // --- Head & Optical Visor ---
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.82, -0.06);
  torsoGroup.add(headGroup);

  const helm = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.68, 0.52, 0.74)), matArmorLight));
  headGroup.add(helm);

  const visor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.16, 0.16)), matThrusterCore);
  visor.position.set(0, 0.02, -0.36);
  headGroup.add(visor);

  const crest = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.28, 0.86)), matArmorAccent));
  crest.position.set(0, 0.28, 0.06);
  headGroup.add(crest);

  // Twin V-fin sensor antennae
  for (const side of [-1, 1] as const) {
    const ant = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, 0.62, 0.1)), matArmorAccent));
    ant.position.set(side * 0.28, 0.42, -0.18);
    ant.rotation.z = side * -0.62;
    headGroup.add(ant);
  }

  // --- Arms & Modular Weapon Pod ---
  const makeArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    arm.position.set(side * 1.48, 1.38, -0.04);
    torsoGroup.add(arm);

    // Asymmetric layered pauldron (classic mecha silhouette)
    const pauldron = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.92, 0.66, 1.06)), side === 1 ? matArmorAccent : matArmorLight));
    pauldron.position.set(side * 0.14, 0.2, 0);
    pauldron.rotation.z = side * -0.18;
    arm.add(pauldron);

    const upperArm = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46, 0.86, 0.48)), matFrameDark));
    upperArm.position.set(side * 0.12, -0.46, 0);
    arm.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(side * 0.12, -0.96, -0.06);
    arm.add(forearm);

    const gauntlet = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.56, 0.92, 0.58)), matArmorLight));
    gauntlet.position.set(0, -0.36, -0.04);
    forearm.add(gauntlet);

    const forearmGlow = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10)), matThrusterCore);
    forearmGlow.rotation.z = Math.PI * 0.5;
    forearmGlow.position.set(side * 0.28, -0.22, 0);
    forearm.add(forearmGlow);

    return { arm, forearm };
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);

  // Left arm tactical buckler shield
  const shield = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.28, 0.72)), matArmorAccent));
  shield.position.set(-0.34, -0.34, -0.18);
  leftArm.forearm.add(shield);

  // Right arm mounted pulse rifle / rail pod
  const weaponGroup = new THREE.Group();
  weaponGroup.position.set(0.18, -0.42, -0.78);
  rightArm.forearm.add(weaponGroup);

  const receiver = setShadows(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.42, 1.38)), matGunmetal));
  weaponGroup.add(receiver);

  const barrel = setShadows(new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 10)), matFrameDark));
  barrel.rotation.x = Math.PI * 0.5;
  barrel.position.set(0, 0.04, -1.06);
  weaponGroup.add(barrel);

  const energyStrip = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.1, 1.12)), matWeaponEnergy);
  energyStrip.position.set(0, 0.22, -0.28);
  weaponGroup.add(energyStrip);

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(0, 0.04, -1.68);
  weaponGroup.add(muzzleAnchor);

  let recoilOffset = 0;

  return {
    root,
    isProcedural: true,
    muzzleAnchor,
    thrusterAnchors,
    thrusterGlowMats: [matThrusterCore],
    mixer: null,
    applyPose: (pose, leanFwd, leanSide, boosting, weaponColor) => {
      pelvisGroup.position.y = 2.48 + pose.pelvisBob;
      torsoGroup.rotation.x = -leanFwd;
      torsoGroup.rotation.z = leanSide;

      leftLeg.hip.rotation.x = pose.leftLegSwing;
      rightLeg.hip.rotation.x = pose.rightLegSwing;
      leftLeg.knee.rotation.x = pose.leftKneeBend;
      rightLeg.knee.rotation.x = pose.rightKneeBend;

      leftArm.arm.rotation.x = pose.armCounterSwing;
      rightArm.arm.rotation.x = 0.28 - recoilOffset * 0.45;
      weaponGroup.position.z = -0.78 + recoilOffset * 0.55;

      recoilOffset *= 0.8;
      matThrusterCore.emissiveIntensity = boosting ? 3.2 : 1.55;
      matWeaponEnergy.emissive.setHex(weaponColor);
    },
    setRecoil: (amount) => {
      recoilOffset = Math.min(1, Math.max(recoilOffset, amount));
    },
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}

/**
 * Loads ANY user-uploaded or repo-hosted .glb/.gltf model via GLTFLoader,
 * automatically scales it to targetHeightMeters, grounds its bottom-center at y=0,
 * configures shadows/env reflections, and exposes muzzle/thruster anchors.
 */
export async function loadExternalMechGlb(
  url: string,
  targetHeightMeters: number,
  rotationOffsetY = 0,
): Promise<MechRig> {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);

  const root = new THREE.Group();
  const model = gltf.scene;
  model.rotation.y = rotationOffsetY;

  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.envMapIntensity = 1.1;
      }
    }
  });

  // Auto-normalize height and bottom-center pivot
  const rawBox = new THREE.Box3().setFromObject(model);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const scale = rawSize.y > 0.001 ? targetHeightMeters / rawSize.y : 1;
  model.scale.setScalar(scale);

  const scaledBox = new THREE.Box3().setFromObject(model);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);
  model.position.x -= scaledCenter.x;
  model.position.z -= scaledCenter.z;
  model.position.y -= scaledBox.min.y;

  root.add(model);

  const muzzleAnchor = new THREE.Object3D();
  muzzleAnchor.position.set(targetHeightMeters * 0.25, targetHeightMeters * 0.62, -targetHeightMeters * 0.55);
  root.add(muzzleAnchor);

  const leftThruster = new THREE.Object3D();
  leftThruster.position.set(-targetHeightMeters * 0.18, targetHeightMeters * 0.65, targetHeightMeters * 0.35);
  const rightThruster = new THREE.Object3D();
  rightThruster.position.set(targetHeightMeters * 0.18, targetHeightMeters * 0.65, targetHeightMeters * 0.35);
  root.add(leftThruster, rightThruster);

  let mixer: THREE.AnimationMixer | null = null;
  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(model);
    const clip = gltf.animations[0];
    mixer.clipAction(clip).play();
  }

  return {
    root,
    isProcedural: false,
    muzzleAnchor,
    thrusterAnchors: [leftThruster, rightThruster],
    thrusterGlowMats: [],
    mixer,
    applyPose: (_pose, leanFwd, leanSide) => {
      model.rotation.x = -leanFwd * 0.5;
      model.rotation.z = leanSide * 0.5;
    },
    setRecoil: () => {},
    dispose: () => {
      mixer?.stopAllAction();
      model.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
    },
  };
}
