import type { ModelEntry } from './types';

/**
 * MODEL REGISTRY
 * ------------------------------------------------------------------
 * When you upload .glb / .gltf 3D models to your connected GitHub repo,
 * place them in:
 *   /public/models/mechs/     <- playable mech chassis models
 *   /public/models/weapons/   <- weapon pods / rifles
 *   /public/models/props/     <- arena structures, crates, scenery
 *
 * Then add an entry below (or replace `url: null`) and it becomes
 * selectable immediately inside the game's Model Hangar drawer.
 */
export const MODEL_REGISTRY: ModelEntry[] = [
  {
    id: 'builtin-vanguard',
    name: 'Vanguard Mk-I (Built-in)',
    category: 'mech',
    url: null,
    targetHeightMeters: 5.2,
    rotationOffsetY: 0,
    notes: 'Default articulated multi-part procedural mech with stride-synced legs and thruster cores.',
  },
  // Example entry you can uncomment once you upload your first .glb file:
  // {
  //   id: 'repo-mech-1',
  //   name: 'Custom Mech 01',
  //   category: 'mech',
  //   url: '/models/mechs/custom-mech-01.glb',
  //   targetHeightMeters: 5.2,
  //   rotationOffsetY: 0,
  //   notes: 'Uploaded from repo folder /public/models/mechs/.',
  // },
];

export const REPO_MODEL_FOLDERS = {
  mechs: 'public/models/mechs/',
  weapons: 'public/models/weapons/',
  props: 'public/models/props/',
} as const;
