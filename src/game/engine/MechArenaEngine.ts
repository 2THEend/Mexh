import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clampToArena, groundHeightAt, PLAYER_SPAWN } from '../arenaMath';
import {
  clampPitch,
  computeMechGaitPose,
  createInitialMotionState,
  dampAngle,
  dampValue,
  stepMechMotion,
  yawToCompassHeadingDeg,
  type MechMotionState,
} from '../mechKinematics';
import { getWeaponBySlot, stepWeaponHeat, tryConsumeShot, type HeatState } from '../weaponWheelMath';
import type { GamePhase, HudSnapshot, WeaponSlotIndex } from '../types';
import { buildArenaScene, type ArenaSceneBundle } from './arenaBuilder';
import { MechAudioEngine } from './audioEngine';
import { buildProceduralMech, loadExternalMechGlb, type MechRig } from './mechBuilder';
import { ParticlePool } from './particles';
import { createMechPhysicsWorld, type MechPhysicsWorld } from './physicsWorld';
import { createSkyDome, type SkyDomeBundle } from './skyDome';
import { createArenaTextures, type ArenaTextures } from './textures';

interface ProjectileBolt {
  mesh: THREE.Mesh;
  active: boolean;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  damage: number;
  colorHex: number;
  isRail: boolean;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class MechArenaEngine {
  private container: HTMLElement;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ArenaTextures;
  private skyDome: SkyDomeBundle;
  private arena: ArenaSceneBundle;
  private particles: ParticlePool;
  private audio = new MechAudioEngine();
  private physics: MechPhysicsWorld | null = null;
  private mechRig: MechRig;
  private contactShadow: THREE.Mesh;
  private projectiles: ProjectileBolt[] = [];
  private projGeo: THREE.BoxGeometry;
  private envRT: THREE.WebGLRenderTarget;

  private phase: GamePhase = 'title';
  private motion: MechMotionState = createInitialMotionState(PLAYER_SPAWN.yaw);
  private heatState: HeatState = { heat: 0, overheated: false, cooldownTimer: 0 };
  private playerPos = new THREE.Vector3(PLAYER_SPAWN.x, groundHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z), PLAYER_SPAWN.z);

  private activeSlot: WeaponSlotIndex = 0;
  private hoveredWheelSlot: WeaponSlotIndex = 0;
  private wheelOpen = false;
  private cameraYaw = PLAYER_SPAWN.yaw;
  private cameraPitch = 0.14;
  private titleOrbitAngle = 0.58;

  private hull = 100;
  private readonly maxHull = 100;
  private targetsHit = 0;
  private activeModelName = 'Vanguard Mk-I (Built-in)';
  private modelSource: 'procedural' | 'repo' | 'local' | 'drive' = 'procedural';
  private modelError: string | null = null;
  private lastHitLabel: string | null = null;
  private lastHitLabelTimer = 0;

  // Input state
  private keys = new Set<string>();
  private jumpJustPressed = false;
  private fireHeld = false;
  private fireJustPressed = false;
  private touchMoveX = 0;
  private touchMoveY = 0;
  private draggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Timing & feel
  private disposed = false;
  private frameId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private elapsed = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private lastStepPhaseSign = 1;
  private hudEmitTimer = 0;
  private localObjectUrl: string | null = null;

  constructor(container: HTMLElement, onHudUpdate: (snapshot: HudSnapshot) => void, autostart = false) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.isSoftwareGl = detectSoftwareWebGL();

    // Renderer configured per studio PBR & software-WebGL guidelines
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'mech-canvas');

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.renderer.setSize(width, height, false);
    container.appendChild(this.renderer.domElement);

    // Scene with misty horizon-matched atmospheric fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9eacb7');
    this.scene.fog = new THREE.FogExp2('#9eacb7', 0.0092);

    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.2, 500);

    // Studio environment reflections (PMREM + RoomEnvironment) on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    // Balanced warm/cool overcast lighting rig (single shadow caster)
    const hemiLight = new THREE.HemisphereLight(0xc8d9ea, 0x3b444d, 0.96);
    this.scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe9cc, 1.52);
    keyLight.position.set(-44, 68, -52);
    keyLight.castShadow = !this.isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 200;
    const d = 62;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.03;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ec8f2, 0.85);
    rimLight.position.set(42, 34, 48);
    this.scene.add(rimLight);

    // Textures, Sky Dome, Arena, Particles
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createArenaTextures(maxAniso);
    this.skyDome = createSkyDome(360);
    this.scene.add(this.skyDome.mesh);
    this.arena = buildArenaScene(this.scene, this.textures);
    this.particles = new ParticlePool(this.scene);

    // Hero procedural mech + soft contact grounding shadow
    this.mechRig = buildProceduralMech(this.textures.armorBump);
    this.mechRig.root.position.copy(this.playerPos);
    this.scene.add(this.mechRig.root);

    const shGeo = new THREE.CircleGeometry(2.6, 24);
    shGeo.rotateX(-Math.PI * 0.5);
    const shMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(shGeo, shMat);
    this.contactShadow.position.set(this.playerPos.x, this.playerPos.y + 0.04, this.playerPos.z);
    this.scene.add(this.contactShadow);

    // Pre-allocated projectile bolt pool
    this.projGeo = new THREE.BoxGeometry(0.18, 0.18, 1.85);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x38e8ff });
      const mesh = new THREE.Mesh(this.projGeo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        active: false,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        damage: 24,
        colorHex: 0x38e8ff,
        isRail: false,
      });
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    if (autostart) {
      this.setPhase('playing');
      this.updatePlayCamera(0.1);
    } else {
      this.setPhase('title');
      this.updateTitleCamera();
    }

    this.bindEvents();
    this.initPhysics();
    this.emitHudSnapshot();

    this.lastFrameMs = performance.now();
    this.frameId = requestAnimationFrame(this.tick);
  }

  private async initPhysics() {
    try {
      const world = await createMechPhysicsWorld(this.arena.obstacles, PLAYER_SPAWN.x, PLAYER_SPAWN.z);
      if (this.disposed) {
        world.dispose();
        return;
      }
      this.physics = world;
    } catch {
      // Fallback gracefully to pure math ground height if WASM fails in a restricted sandbox
      this.physics = null;
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearHeldInputs);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private handleContextLost = (e: Event) => {
    e.preventDefault();
  };

  private handleVisibilityChange = () => {
    if (document.hidden) {
      this.clearHeldInputs();
    }
  };

  private clearHeldInputs = () => {
    this.keys.clear();
    this.fireHeld = false;
    this.fireJustPressed = false;
    this.jumpJustPressed = false;
    this.draggingLook = false;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;

    if (this.phase === 'title' && (code === 'Enter' || code === 'Space')) {
      e.preventDefault();
      this.startPlaying();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault();
      if (this.wheelOpen) {
        this.setWheelOpen(false);
        return;
      }
      if (this.phase === 'playing') {
        this.setPhase('paused');
      } else if (this.phase === 'paused') {
        this.setPhase('playing');
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase !== 'playing') return;

    if (code === 'KeyQ' || code === 'Tab') {
      e.preventDefault();
      if (!e.repeat) {
        this.setWheelOpen(!this.wheelOpen);
      }
      return;
    }

    if (code === 'Digit1') this.selectWeapon(0);
    if (code === 'Digit2') this.selectWeapon(1);
    if (code === 'Digit3') this.selectWeapon(2);
    if (code === 'Digit4') this.selectWeapon(3);
    if (code === 'KeyR') this.resetPosition();

    if (code === 'Space' && !e.repeat) {
      e.preventDefault();
      this.jumpJustPressed = true;
    }
    if ((code === 'KeyF' || code === 'KeyJ') && !e.repeat) {
      this.fireJustPressed = true;
      this.fireHeld = true;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
    if (e.code === 'KeyF' || e.code === 'KeyJ') {
      this.fireHeld = false;
    }
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.phase !== 'playing' || this.wheelOpen) return;
    if (e.button === 0) {
      this.draggingLook = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 2) {
      this.fireJustPressed = true;
      this.fireHeld = true;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (!this.draggingLook || this.phase !== 'playing' || this.wheelOpen) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.cameraYaw -= dx * 0.0055;
    this.cameraPitch = clampPitch(this.cameraPitch + dy * 0.0042);
  };

  private handlePointerUp = () => {
    this.draggingLook = false;
    this.fireHeld = false;
  };

  // --- Public UI Controls ---
  setPhase(next: GamePhase) {
    this.phase = next;
    document.body.dataset.state = next;
    if (next === 'playing') {
      this.clearHeldInputs();
    } else {
      this.wheelOpen = false;
      this.clearHeldInputs();
      this.audio.updateThruster(0, false);
    }
    this.emitHudSnapshot();
  }

  startPlaying() {
    this.audio.unlock();
    this.setPhase('playing');
  }

  resetPosition() {
    const startY = groundHeightAt(PLAYER_SPAWN.x, PLAYER_SPAWN.z);
    this.playerPos.set(PLAYER_SPAWN.x, startY, PLAYER_SPAWN.z);
    this.motion = createInitialMotionState(PLAYER_SPAWN.yaw);
    this.heatState = { heat: 0, overheated: false, cooldownTimer: 0 };
    this.cameraYaw = PLAYER_SPAWN.yaw;
    this.cameraPitch = 0.14;
    this.physics?.setPlayerPosition(PLAYER_SPAWN.x, startY, PLAYER_SPAWN.z);
    this.emitHudSnapshot();
  }

  setWheelOpen(open: boolean) {
    if (this.phase !== 'playing') return;
    this.wheelOpen = open;
    if (open) {
      this.hoveredWheelSlot = this.activeSlot;
      this.audio.playUiTick();
    }
    this.emitHudSnapshot();
  }

  setHoveredWheelSlot(slot: WeaponSlotIndex) {
    if (this.hoveredWheelSlot !== slot) {
      this.hoveredWheelSlot = slot;
      this.audio.playUiTick();
      this.emitHudSnapshot();
    }
  }

  selectWeapon(slot: WeaponSlotIndex) {
    const spec = getWeaponBySlot(slot);
    if (spec.empty) {
      this.hoveredWheelSlot = slot;
      this.emitHudSnapshot();
      return;
    }
    this.activeSlot = slot;
    this.hoveredWheelSlot = slot;
    this.audio.playUiTick();
    this.emitHudSnapshot();
  }

  setVirtualStick(x: number, y: number) {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  setFirePressed(down: boolean) {
    this.audio.unlock();
    if (down && !this.fireHeld) {
      this.fireJustPressed = true;
    }
    this.fireHeld = down;
  }

  triggerJump() {
    this.audio.unlock();
    this.jumpJustPressed = true;
  }

  toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHudSnapshot();
  }

  async loadModelFromUrl(url: string | null, name: string, targetHeight = 5.2, rotationOffsetY = 0) {
    this.modelError = null;
    try {
      const nextRig =
        url === null
          ? buildProceduralMech(this.textures.armorBump)
          : await loadExternalMechGlb(url, targetHeight, rotationOffsetY);
      this.scene.remove(this.mechRig.root);
      this.mechRig.dispose();
      this.mechRig = nextRig;
      this.mechRig.root.position.copy(this.playerPos);
      this.mechRig.root.rotation.y = this.motion.facingYaw;
      this.scene.add(this.mechRig.root);
      this.activeModelName = name;
      this.modelSource = url === null ? 'procedural' : 'repo';
      this.emitHudSnapshot();
    } catch (err) {
      this.modelError = err instanceof Error ? err.message : 'Could not load 3D model.';
      this.emitHudSnapshot();
    }
  }

  async loadModelFromBlob(blob: Blob, displayName: string, source: 'local' | 'drive' = 'drive'): Promise<boolean> {
    if (this.localObjectUrl) {
      URL.revokeObjectURL(this.localObjectUrl);
    }
    const objUrl = URL.createObjectURL(blob);
    this.localObjectUrl = objUrl;
    this.modelError = null;
    try {
      const nextRig = await loadExternalMechGlb(objUrl, 5.2, 0);
      this.scene.remove(this.mechRig.root);
      this.mechRig.dispose();
      this.mechRig = nextRig;
      this.mechRig.root.position.copy(this.playerPos);
      this.mechRig.root.rotation.y = this.motion.facingYaw;
      this.scene.add(this.mechRig.root);
      this.activeModelName = displayName.replace(/\.(glb|gltf)$/i, '');
      this.modelSource = source;
      this.emitHudSnapshot();
      return true;
    } catch {
      this.modelError = 'Could not read this .glb/.gltf model. Check that it exports cleanly from Blender or Sketchfab.';
      this.emitHudSnapshot();
      return false;
    }
  }

  async loadModelFromFile(file: File) {
    return this.loadModelFromBlob(file, file.name, 'local');
  }

  // --- Game Loop & Software-WebGL Pacing ---
  private scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        let polls = 0;
        const poll = () => {
          if (this.disposed) return;
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED && polls++ < 45) {
            this.frameId = window.setTimeout(poll, 8);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(this.tick, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 8);
        return;
      }
      this.frameId = window.setTimeout(this.tick, 80);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameMs) / 1000);
    this.lastFrameMs = now;
    const dt = Math.min(rawDt, 0.05);

    this.elapsed += dt;
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    if (this.lastHitLabelTimer > 0) {
      this.lastHitLabelTimer -= dt;
      if (this.lastHitLabelTimer <= 0) this.lastHitLabel = null;
    }

    if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.accumulator = Math.min(this.accumulator + dt, 0.1);
        const fixedDt = 1 / 60;
        while (this.accumulator >= fixedDt) {
          this.fixedStep(fixedDt);
          this.accumulator -= fixedDt;
        }
      }
      this.updateTargets(dt);
      this.updateProjectiles(dt);
      this.particles.update(dt);
      this.updatePlayCamera(dt);
    } else if (this.phase === 'title') {
      this.titleOrbitAngle += dt * 0.11;
      this.updateTargets(dt);
      const idlePose = computeMechGaitPose(this.elapsed * 0.6, 0, true, false);
      this.mechRig.applyPose(idlePose, 0, 0, false, getWeaponBySlot(this.activeSlot).colorHex);
      this.mechRig.mixer?.update(dt);
      this.particles.update(dt);
      this.updateTitleCamera();
    }

    // Subtle pulsing beacon lights in the proving ground
    this.arena.beaconMat.emissiveIntensity = 1.2 + Math.sin(this.elapsed * 2.2) * 0.35;

    this.renderer.render(this.scene, this.camera);

    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHudSnapshot();
    }

    this.scheduleNextTick();
  };

  private fixedStep(dt: number) {
    // Combine keyboard WASD/Arrows with virtual thumbstick
    let fwd = 0;
    let right = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) fwd += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) fwd -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) right += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) right -= 1;

    if (Math.abs(this.touchMoveX) > 0.06 || Math.abs(this.touchMoveY) > 0.06) {
      right += this.touchMoveX;
      fwd -= this.touchMoveY;
    }

    const boostHeld = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const jumpHeld = this.keys.has('Space');
    const jumpJust = this.jumpJustPressed;
    this.jumpJustPressed = false;

    const prevGrounded = this.motion.grounded;
    const { horizontalSpeed, jumped, landed } = stepMechMotion(this.motion, {
      forward: this.wheelOpen ? 0 : fwd,
      right: this.wheelOpen ? 0 : right,
      cameraYaw: this.cameraYaw,
      jumpJustPressed: !this.wheelOpen && jumpJust,
      jumpHeld: !this.wheelOpen && jumpHeld,
      boostHeld: !this.wheelOpen && boostHeld,
      grounded: prevGrounded,
      dt,
    });

    if (jumped) {
      this.audio.playFootstep();
      this.particles.burstImpact(this.playerPos.x, this.playerPos.y + 0.3, this.playerPos.z, 0xc3d5e6, 8);
    }
    if (landed) {
      this.audio.playFootstep();
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.25);
    }

    // Move through Rapier 3D world if ready, else direct ground height clamp
    if (this.physics) {
      const moved = this.physics.movePlayer(this.motion.vx, this.motion.vy, this.motion.vz, dt);
      const clamped = clampToArena(moved.x, moved.z, 2.4);
      if (clamped.clamped) {
        this.physics.setPlayerPosition(clamped.x, moved.y, clamped.z);
        this.playerPos.set(clamped.x, moved.y, clamped.z);
      } else {
        this.playerPos.set(moved.x, moved.y, moved.z);
      }
      this.motion.grounded = moved.grounded;
    } else {
      const nextX = this.playerPos.x + this.motion.vx * dt;
      const nextZ = this.playerPos.z + this.motion.vz * dt;
      const clamped = clampToArena(nextX, nextZ, 2.4);
      const floorY = groundHeightAt(clamped.x, clamped.z);
      const nextY = this.playerPos.y + this.motion.vy * dt;
      this.playerPos.set(clamped.x, Math.max(floorY, nextY), clamped.z);
      this.motion.grounded = this.playerPos.y <= floorY + 0.05;
    }

    // Stride-synced heavy footstep SFX
    const stepSign = Math.sin(this.motion.stridePhase) >= 0 ? 1 : -1;
    if (this.motion.grounded && horizontalSpeed > 2.2 && !this.motion.boosting && stepSign !== this.lastStepPhaseSign) {
      this.lastStepPhaseSign = stepSign;
      this.audio.playFootstep();
    }

    this.audio.updateThruster(horizontalSpeed, this.motion.boosting);

    // Weapon heat & firing
    stepWeaponHeat(this.heatState, dt);
    const activeWeapon = getWeaponBySlot(this.activeSlot);
    const wantsFire = !this.wheelOpen && (this.fireHeld || this.fireJustPressed);
    this.fireJustPressed = false;
    if (wantsFire && tryConsumeShot(this.heatState, activeWeapon)) {
      this.fireWeapon(activeWeapon.id === 'rail-lance' ? 'rail-lance' : 'pulse-rifle');
    }

    // Update mech transform, articulated gait, & thruster particle trail
    this.mechRig.root.position.copy(this.playerPos);
    this.mechRig.root.rotation.y = this.motion.facingYaw;
    const pose = computeMechGaitPose(this.motion.stridePhase, horizontalSpeed, this.motion.grounded, this.motion.boosting);
    this.mechRig.applyPose(pose, this.motion.leanForward, this.motion.leanSide, this.motion.boosting, activeWeapon.colorHex);
    this.mechRig.mixer?.update(dt);

    // Keep contact shadow flush beneath player mech
    const shFloorY = groundHeightAt(this.playerPos.x, this.playerPos.z);
    this.contactShadow.position.set(this.playerPos.x, shFloorY + 0.04, this.playerPos.z);
    const lift = Math.max(0, this.playerPos.y - shFloorY);
    const shScale = Math.max(0.45, 1 - lift * 0.06);
    this.contactShadow.scale.setScalar(shScale);

    // Emit cool ice-blue thruster exhaust plumes when boosting or airborne
    if (this.motion.boosting || !this.motion.grounded) {
      for (const anchor of this.mechRig.thrusterAnchors) {
        anchor.getWorldPosition(_vecA);
        this.particles.emit(
          _vecA.x,
          _vecA.y,
          _vecA.z,
          (Math.random() - 0.5) * 1.4,
          -1.8 - Math.random() * 2.2,
          (Math.random() - 0.5) * 1.4,
          0x8ad8ff,
          0.22,
          0.42,
          0.08,
          0,
        );
      }
    }
  }

  private fireWeapon(kind: 'pulse-rifle' | 'rail-lance') {
    const weapon = getWeaponBySlot(this.activeSlot);
    const bolt = this.projectiles.find((p) => !p.active);
    if (!bolt) return;

    this.mechRig.muzzleAnchor.getWorldPosition(_vecA);
    // Aim straight along camera look direction so shots land precisely where reticle points
    _vecB.set(
      -Math.sin(this.cameraYaw) * Math.cos(this.cameraPitch),
      -Math.sin(this.cameraPitch) * 0.65,
      -Math.cos(this.cameraYaw) * Math.cos(this.cameraPitch),
    ).normalize();

    bolt.active = true;
    bolt.px = _vecA.x;
    bolt.py = _vecA.y;
    bolt.pz = _vecA.z;
    bolt.vx = _vecB.x * weapon.projectileSpeed;
    bolt.vy = _vecB.y * weapon.projectileSpeed;
    bolt.vz = _vecB.z * weapon.projectileSpeed;
    bolt.life = weapon.range / weapon.projectileSpeed;
    bolt.damage = weapon.damage;
    bolt.colorHex = weapon.colorHex;
    bolt.isRail = kind === 'rail-lance';

    const mat = bolt.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(weapon.colorHex);
    bolt.mesh.position.set(bolt.px, bolt.py, bolt.pz);
    _vecC.set(bolt.px + _vecB.x * 4, bolt.py + _vecB.y * 4, bolt.pz + _vecB.z * 4);
    bolt.mesh.lookAt(_vecC);
    bolt.mesh.scale.set(kind === 'rail-lance' ? 1.7 : 1, kind === 'rail-lance' ? 1.7 : 1, kind === 'rail-lance' ? 2.8 : 1);
    bolt.mesh.visible = true;

    this.mechRig.setRecoil(weapon.recoil);
    this.shakeTrauma = Math.min(1, this.shakeTrauma + (kind === 'rail-lance' ? 0.34 : 0.1));
    this.audio.playShot(kind);
    this.particles.emit(_vecA.x, _vecA.y, _vecA.z, _vecB.x * 3, _vecB.y * 3, _vecB.z * 3, weapon.colorHex, 0.1, 0.52, 0.05);
  }

  private updateProjectiles(dt: number) {
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.life -= dt;
      p.px += p.vx * dt;
      p.py += p.vy * dt;
      p.pz += p.vz * dt;
      p.mesh.position.set(p.px, p.py, p.pz);

      let hit = false;
      for (const target of this.arena.targets) {
        if (!target.alive) continue;
        const dy = p.py - (target.worldY + target.spec.height * 0.5);
        const dx = p.px - target.worldX;
        const dz = p.pz - target.worldZ;
        const dist = Math.hypot(dx, dy * 0.8, dz);
        if (dist <= target.spec.radius + 0.9) {
          hit = true;
          target.hp -= p.damage;
          target.flashTimer = 0.08;
          this.audio.playHit();
          this.particles.burstImpact(p.px, p.py, p.pz, p.colorHex, p.isRail ? 22 : 12);
          this.targetsHit += 1;
          this.lastHitLabel = target.hp <= 0 ? 'Target down' : `Hit -${p.damage}`;
          this.lastHitLabelTimer = 0.95;
          if (target.hp <= 0) {
            target.alive = false;
            target.respawnTimer = 4.2;
            target.group.visible = false;
            this.hitstopTimer = 0.045;
            this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.42);
            this.particles.burstImpact(target.worldX, target.worldY + 1.8, target.worldZ, 0xffa64d, 26);
          } else if (p.isRail) {
            this.hitstopTimer = 0.03;
          }
          break;
        }
      }

      if (hit || p.life <= 0 || p.py <= groundHeightAt(p.px, p.pz)) {
        if (!hit && p.py <= groundHeightAt(p.px, p.pz)) {
          this.particles.burstImpact(p.px, groundHeightAt(p.px, p.pz) + 0.1, p.pz, 0xc3d0dc, 6);
        }
        p.active = false;
        p.mesh.visible = false;
      }
    }
  }

  private updateTargets(dt: number) {
    for (const t of this.arena.targets) {
      if (!t.alive) {
        t.respawnTimer -= dt;
        if (t.respawnTimer <= 0) {
          t.alive = true;
          t.hp = t.spec.maxHp;
          t.group.visible = true;
        }
        continue;
      }
      t.phase += dt * t.spec.patrolSpeed;
      if (t.spec.kind === 'hover_drone') {
        t.worldX = t.spec.x + Math.cos(t.phase) * t.spec.patrolRadius;
        t.worldZ = t.spec.z + Math.sin(t.phase) * t.spec.patrolRadius;
        t.worldY = t.spec.y + Math.sin(this.elapsed * 2.4 + t.spec.x) * 0.65;
        t.group.rotation.y = -t.phase;
      } else if (t.spec.kind === 'rail_turret') {
        t.worldX = t.spec.x + Math.sin(t.phase) * t.spec.patrolRadius;
        t.worldY = t.spec.y;
        t.worldZ = t.spec.z;
        t.group.lookAt(this.playerPos.x, t.worldY, this.playerPos.z);
      } else {
        t.worldX = t.spec.x;
        t.worldY = t.spec.y;
        t.worldZ = t.spec.z;
      }
      t.group.position.set(t.worldX, t.worldY, t.worldZ);

      if (t.flashTimer > 0) {
        t.flashTimer -= dt;
        t.baseMaterials[0].emissive.setHex(0xffffff);
        t.baseMaterials[0].emissiveIntensity = 0.85;
      } else {
        t.baseMaterials[0].emissive.setHex(0x000000);
        t.baseMaterials[0].emissiveIntensity = 0;
      }
    }
  }

  private updateTitleCamera() {
    // Low heroic 3/4 view inspired by Reference Image 2, placing mech on right-center and clear sky behind title
    const r = 10.6;
    const tx = this.playerPos.x + Math.sin(this.titleOrbitAngle) * r;
    const tz = this.playerPos.z + Math.cos(this.titleOrbitAngle) * r;
    this.camera.position.set(tx, this.playerPos.y + 3.4, tz);
    this.camera.lookAt(this.playerPos.x - 1.2, this.playerPos.y + 3.4, this.playerPos.z - 2.4);
  }

  private updatePlayCamera(dt: number) {
    const dist = this.motion.boosting ? 13.8 : 11.6;
    const height = 4.9 + this.cameraPitch * 4.2;

    // Slight right over-the-shoulder offset so aiming reticle is unobstructed
    const rightX = Math.cos(this.cameraYaw);
    const rightZ = -Math.sin(this.cameraYaw);
    const backX = Math.sin(this.cameraYaw) * dist;
    const backZ = Math.cos(this.cameraYaw) * dist;

    _camDesired.set(
      this.playerPos.x + backX + rightX * 1.15,
      Math.max(1.8, this.playerPos.y + height),
      this.playerPos.z + backZ + rightZ * 1.15,
    );

    const shakeAmt = this.shakeTrauma * this.shakeTrauma * 0.42;
    if (shakeAmt > 0.001) {
      _camDesired.x += (Math.random() - 0.5) * shakeAmt;
      _camDesired.y += (Math.random() - 0.5) * shakeAmt;
    }

    const followAlpha = 1 - Math.exp(-10 * dt);
    this.camera.position.lerp(_camDesired, followAlpha);

    _camTarget.set(
      this.playerPos.x - Math.sin(this.cameraYaw) * 14 + rightX * 0.7,
      this.playerPos.y + 3.2 - Math.sin(this.cameraPitch) * 6,
      this.playerPos.z - Math.cos(this.cameraYaw) * 14 + rightZ * 0.7,
    );
    this.camera.lookAt(_camTarget);

    // Subtle FOV widen during thruster boost
    const targetFov = this.motion.boosting ? 63 : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = dampValue(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }
    this.motion.facingYaw = dampAngle(this.motion.facingYaw, this.motion.facingYaw, 1, dt);
  }

  private emitHudSnapshot() {
    const aliveCount = this.arena.targets.reduce((acc, t) => acc + (t.alive ? 1 : 0), 0);
    const weapon = getWeaponBySlot(this.activeSlot);
    const cooldownRatio = weapon.cooldownSec > 0 ? Math.min(1, this.heatState.cooldownTimer / weapon.cooldownSec) : 0;

    this.onHudUpdate({
      phase: this.phase,
      hull: this.hull,
      maxHull: this.maxHull,
      boost: Math.round(this.motion.boost),
      maxBoost: 100,
      heat: Math.round(this.heatState.heat),
      overheated: this.heatState.overheated,
      speedMs: Math.round(Math.hypot(this.motion.vx, this.motion.vz)),
      headingDeg: Math.round(yawToCompassHeadingDeg(this.cameraYaw)),
      grounded: this.motion.grounded,
      boosting: this.motion.boosting,
      activeSlot: this.activeSlot,
      wheelOpen: this.wheelOpen,
      hoveredWheelSlot: this.hoveredWheelSlot,
      fireCooldownRatio: cooldownRatio,
      targetsActive: aliveCount,
      targetsHit: this.targetsHit,
      muted: this.audio.isMuted(),
      activeModelName: this.activeModelName,
      modelSource: this.modelSource,
      modelError: this.modelError,
      lastHitLabel: this.lastHitLabel,
    });
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearHeldInputs);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);

    if (this.localObjectUrl) {
      URL.revokeObjectURL(this.localObjectUrl);
    }

    this.physics?.dispose();
    this.audio.dispose();
    this.mechRig.dispose();
    this.arena.dispose();
    this.particles.dispose();
    this.skyDome.dispose();
    this.textures.dispose();
    this.projGeo.dispose();
    this.contactShadow.geometry.dispose();
    (this.contactShadow.material as THREE.Material).dispose();
    this.envRT.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
