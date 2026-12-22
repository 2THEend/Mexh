import * as THREE from 'three';

export interface ArenaTextures {
  deckColor: THREE.CanvasTexture;
  deckBump: THREE.CanvasTexture;
  deckRoughness: THREE.CanvasTexture;
  padDecal: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  terrainColor: THREE.CanvasTexture;
  dispose: () => void;
}

function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function configureTexture(
  tex: THREE.CanvasTexture,
  maxAnisotropy: number,
  options: { repeatX?: number; repeatY?: number; srgb?: boolean; wrap?: boolean } = {},
) {
  if (options.srgb) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  if (options.wrap !== false) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  if (options.repeatX || options.repeatY) {
    tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  }
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

export function createArenaTextures(maxAnisotropy: number): ArenaTextures {
  const rng = makeRng(42077);

  // 1. Concrete proving-ground slab deck (albedo + bump + roughness)
  const deckSize = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = deckSize;
  colorCanvas.height = deckSize;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = deckSize;
  bumpCanvas.height = deckSize;
  const bCtx = bumpCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = deckSize;
  roughCanvas.height = deckSize;
  const rCtx = roughCanvas.getContext('2d')!;

  cCtx.fillStyle = '#58646e';
  cCtx.fillRect(0, 0, deckSize, deckSize);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, deckSize, deckSize);
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, deckSize, deckSize);

  // Subtle slab-by-slab tone variation (4x4 slabs per tile)
  const cells = 4;
  const cellPx = deckSize / cells;
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const shade = Math.round((rng() - 0.5) * 14);
      const r = 84 + shade;
      const g = 95 + shade;
      const b = 104 + shade;
      cCtx.fillStyle = `rgb(${r},${g},${b})`;
      cCtx.fillRect(cx * cellPx + 2, cy * cellPx + 2, cellPx - 4, cellPx - 4);

      const roughVal = 186 + Math.round((rng() - 0.5) * 32);
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fillRect(cx * cellPx + 2, cy * cellPx + 2, cellPx - 4, cellPx - 4);
    }
  }

  // Fine mineral grain & weathering speckles
  for (let i = 0; i < 6500; i++) {
    const x = rng() * deckSize;
    const y = rng() * deckSize;
    const sz = 1 + rng() * 2.5;
    const bright = rng() > 0.5 ? 160 : 88;
    const alpha = 0.04 + rng() * 0.08;
    cCtx.fillStyle = `rgba(${bright},${bright + 4},${bright + 8},${alpha})`;
    cCtx.fillRect(x, y, sz, sz);

    const bVal = bright > 120 ? 150 : 102;
    bCtx.fillStyle = `rgba(${bVal},${bVal},${bVal},0.18)`;
    bCtx.fillRect(x, y, sz, sz);
  }

  // Crisp concrete expansion joints
  cCtx.strokeStyle = 'rgba(42, 50, 58, 0.55)';
  cCtx.lineWidth = 3;
  bCtx.strokeStyle = 'rgba(30, 30, 30, 0.85)';
  bCtx.lineWidth = 4;
  rCtx.strokeStyle = '#f0f0f0';
  rCtx.lineWidth = 4;
  for (let i = 0; i <= cells; i++) {
    const p = i * cellPx;
    cCtx.beginPath();
    cCtx.moveTo(p, 0);
    cCtx.lineTo(p, deckSize);
    cCtx.moveTo(0, p);
    cCtx.lineTo(deckSize, p);
    cCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, deckSize);
    bCtx.moveTo(0, p);
    bCtx.lineTo(deckSize, p);
    bCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(p, 0);
    rCtx.lineTo(p, deckSize);
    rCtx.moveTo(0, p);
    rCtx.lineTo(deckSize, p);
    rCtx.stroke();
  }

  // Subtle corner bolt plates inside each slab
  cCtx.fillStyle = 'rgba(54, 63, 72, 0.35)';
  for (let cy = 0; cy < cells; cy++) {
    for (let cx = 0; cx < cells; cx++) {
      const x0 = cx * cellPx;
      const y0 = cy * cellPx;
      cCtx.fillRect(x0 + 9, y0 + 9, 4, 4);
      cCtx.fillRect(x0 + cellPx - 13, y0 + 9, 4, 4);
      cCtx.fillRect(x0 + 9, y0 + cellPx - 13, 4, 4);
      cCtx.fillRect(x0 + cellPx - 13, y0 + cellPx - 13, 4, 4);
    }
  }

  // 2. Central Drop Pad graphic decal
  const padCanvas = document.createElement('canvas');
  padCanvas.width = 512;
  padCanvas.height = 512;
  const pCtx = padCanvas.getContext('2d')!;
  const half = 256;

  pCtx.fillStyle = '#404a54';
  pCtx.fillRect(0, 0, 512, 512);

  // Inner concentric pad circles
  pCtx.strokeStyle = '#d49a45';
  pCtx.lineWidth = 10;
  pCtx.beginPath();
  pCtx.arc(half, half, 224, 0, Math.PI * 2);
  pCtx.stroke();

  pCtx.strokeStyle = 'rgba(220, 232, 240, 0.65)';
  pCtx.lineWidth = 4;
  pCtx.setLineDash([28, 18]);
  pCtx.beginPath();
  pCtx.arc(half, half, 178, 0, Math.PI * 2);
  pCtx.stroke();
  pCtx.setLineDash([]);

  pCtx.strokeStyle = 'rgba(28, 36, 44, 0.55)';
  pCtx.lineWidth = 6;
  pCtx.beginPath();
  pCtx.arc(half, half, 118, 0, Math.PI * 2);
  pCtx.stroke();

  // Crosshair alignment ticks
  pCtx.strokeStyle = '#e6edf2';
  pCtx.lineWidth = 5;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    pCtx.beginPath();
    pCtx.moveTo(half + Math.cos(a) * 58, half + Math.sin(a) * 58);
    pCtx.lineTo(half + Math.cos(a) * 148, half + Math.sin(a) * 148);
    pCtx.stroke();
  }

  // Painted center chevron pointing North
  pCtx.fillStyle = '#d49a45';
  pCtx.beginPath();
  pCtx.moveTo(half, half - 84);
  pCtx.lineTo(half + 24, half - 46);
  pCtx.lineTo(half + 8, half - 46);
  pCtx.lineTo(half + 8, half - 22);
  pCtx.lineTo(half - 8, half - 22);
  pCtx.lineTo(half - 8, half - 46);
  pCtx.lineTo(half - 24, half - 46);
  pCtx.closePath();
  pCtx.fill();

  // 3. Subtle brushed metal bump map for mech armor
  const armorCanvas = document.createElement('canvas');
  armorCanvas.width = 256;
  armorCanvas.height = 256;
  const aCtx = armorCanvas.getContext('2d')!;
  aCtx.fillStyle = '#808080';
  aCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const y = rng() * 256;
    const v = 112 + Math.round(rng() * 34);
    aCtx.fillStyle = `rgba(${v},${v},${v},0.25)`;
    aCtx.fillRect(0, y, 256, 1);
  }
  // Panel seam lines
  aCtx.strokeStyle = 'rgba(40,40,40,0.45)';
  aCtx.lineWidth = 2;
  aCtx.strokeRect(18, 18, 220, 220);

  // 4. Outer terrain desaturated cool slate-grass ground texture
  const terCanvas = document.createElement('canvas');
  terCanvas.width = 256;
  terCanvas.height = 256;
  const tCtx = terCanvas.getContext('2d')!;
  tCtx.fillStyle = '#49565c';
  tCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = rng() * 256;
    const y = rng() * 256;
    const sz = 2 + rng() * 5;
    const pick = rng();
    tCtx.fillStyle =
      pick > 0.65
        ? 'rgba(116, 128, 122, 0.22)'
        : pick > 0.3
          ? 'rgba(84, 96, 98, 0.24)'
          : 'rgba(130, 140, 142, 0.16)';
    tCtx.fillRect(x, y, sz, sz);
  }

  // 5. Soft radial contact shadow disc
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const sCtx = shCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(14, 20, 28, 0.68)');
  grad.addColorStop(0.55, 'rgba(14, 20, 28, 0.28)');
  grad.addColorStop(1, 'rgba(14, 20, 28, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);

  const deckColor = configureTexture(new THREE.CanvasTexture(colorCanvas), maxAnisotropy, {
    repeatX: 14,
    repeatY: 14,
    srgb: true,
  });
  const deckBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), maxAnisotropy, {
    repeatX: 14,
    repeatY: 14,
  });
  const deckRoughness = configureTexture(new THREE.CanvasTexture(roughCanvas), maxAnisotropy, {
    repeatX: 14,
    repeatY: 14,
  });
  const padDecal = configureTexture(new THREE.CanvasTexture(padCanvas), maxAnisotropy, {
    srgb: true,
    wrap: false,
  });
  const armorBump = configureTexture(new THREE.CanvasTexture(armorCanvas), maxAnisotropy, {
    repeatX: 1,
    repeatY: 1,
  });
  const terrainColor = configureTexture(new THREE.CanvasTexture(terCanvas), maxAnisotropy, {
    repeatX: 24,
    repeatY: 24,
    srgb: true,
  });
  const contactShadow = configureTexture(new THREE.CanvasTexture(shCanvas), maxAnisotropy, {
    wrap: false,
  });

  return {
    deckColor,
    deckBump,
    deckRoughness,
    padDecal,
    armorBump,
    contactShadow,
    terrainColor,
    dispose: () => {
      deckColor.dispose();
      deckBump.dispose();
      deckRoughness.dispose();
      padDecal.dispose();
      armorBump.dispose();
      terrainColor.dispose();
      contactShadow.dispose();
    },
  };
}
