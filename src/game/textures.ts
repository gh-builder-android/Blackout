import * as THREE from 'three';

function applyTextureDefaults(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface NeighborhoodTextures {
  groundColor: THREE.CanvasTexture;
  groundRoughness: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  tinRoof: THREE.CanvasTexture;
  tinRoofBump: THREE.CanvasTexture;
  walls: THREE.CanvasTexture[];
  wallBump: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  rickshawHood: THREE.CanvasTexture;
  matchbox: THREE.CanvasTexture;
  radialGlow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  teaSign: THREE.CanvasTexture;
  torchBeam: THREE.CanvasTexture;
  dispose: () => void;
}

export function createNeighborhoodTextures(maxAnisotropy: number): NeighborhoodTextures {
  // 1. Damp cracked alley brick/asphalt ground
  const gCanvas = document.createElement('canvas');
  gCanvas.width = 512;
  gCanvas.height = 512;
  const gCtx = gCanvas.getContext('2d')!;
  gCtx.fillStyle = '#252830';
  gCtx.fillRect(0, 0, 512, 512);

  // Subtle gritty asphalt speckle
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const s = 1 + Math.random() * 2.5;
    const v = 28 + Math.floor(Math.random() * 34);
    gCtx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 7})`;
    gCtx.fillRect(x, y, s, s);
  }
  // Faint brick herringbone/edging patches
  gCtx.strokeStyle = 'rgba(15, 16, 22, 0.35)';
  gCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 24;
    for (let x = -24; x < 512; x += 48) {
      if (Math.random() < 0.45) {
        gCtx.fillStyle = `rgba(${58 + Math.floor(Math.random() * 22)}, ${42 + Math.floor(Math.random() * 14)}, ${36 + Math.floor(Math.random() * 10)}, 0.14)`;
        gCtx.fillRect(x + offset, y, 46, 30);
      }
      gCtx.strokeRect(x + offset, y, 48, 32);
    }
  }
  // Dark damp puddles
  for (let i = 0; i < 5; i++) {
    const cx = Math.random() * 512;
    const cy = Math.random() * 512;
    const r = 40 + Math.random() * 55;
    const grad = gCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, 'rgba(10, 14, 24, 0.55)');
    grad.addColorStop(1, 'rgba(10, 14, 24, 0)');
    gCtx.fillStyle = grad;
    gCtx.beginPath();
    gCtx.arc(cx, cy, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  const groundColor = applyTextureDefaults(gCanvas, true, maxAnisotropy, 12, 12);

  // Ground roughness (lower = shinier damp puddles)
  const grCanvas = document.createElement('canvas');
  grCanvas.width = 512;
  grCanvas.height = 512;
  const grCtx = grCanvas.getContext('2d')!;
  grCtx.fillStyle = '#cfcfcf';
  grCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2000; i++) {
    const v = 165 + Math.floor(Math.random() * 65);
    grCtx.fillStyle = `rgb(${v},${v},${v})`;
    grCtx.fillRect(Math.random() * 512, Math.random() * 512, 6, 6);
  }
  // Glossy damp streaks
  for (let i = 0; i < 6; i++) {
    const cx = Math.random() * 512;
    const cy = Math.random() * 512;
    const r = 36 + Math.random() * 64;
    const grad = grCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    grad.addColorStop(0, 'rgba(42,42,42,0.85)');
    grad.addColorStop(1, 'rgba(42,42,42,0)');
    grCtx.fillStyle = grad;
    grCtx.beginPath();
    grCtx.arc(cx, cy, r, 0, Math.PI * 2);
    grCtx.fill();
  }
  const groundRoughness = applyTextureDefaults(grCanvas, false, maxAnisotropy, 12, 12);

  // Ground cobble/brick relief bump map
  const gbCanvas = document.createElement('canvas');
  gbCanvas.width = 512;
  gbCanvas.height = 512;
  const gbCtx = gbCanvas.getContext('2d')!;
  gbCtx.fillStyle = '#9a9a9a';
  gbCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 24;
    for (let x = -24; x < 512; x += 48) {
      const shade = 140 + Math.floor(Math.random() * 55);
      gbCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
      gbCtx.fillRect(x + offset + 2, y + 2, 44, 28);
    }
  }
  const groundBump = applyTextureDefaults(gbCanvas, false, maxAnisotropy, 12, 12);

  // 2. Corrugated tin roof (ঢেউটিন)
  const tCanvas = document.createElement('canvas');
  tCanvas.width = 512;
  tCanvas.height = 512;
  const tCtx = tCanvas.getContext('2d')!;
  const tbCanvas = document.createElement('canvas');
  tbCanvas.width = 512;
  tbCanvas.height = 512;
  const tbCtx = tbCanvas.getContext('2d')!;

  const ridges = 22;
  for (let x = 0; x < 512; x++) {
    const wave = 0.5 + 0.5 * Math.sin((x / 512) * Math.PI * 2 * ridges);
    const base = Math.floor(82 + wave * 64);
    tCtx.fillStyle = `rgb(${base - 4}, ${base + 2}, ${base + 12})`;
    tCtx.fillRect(x, 0, 1, 512);
    const bVal = Math.floor(wave * 255);
    tbCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    tbCtx.fillRect(x, 0, 1, 512);
  }
  // Rust & rain weathering streaks
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const h = 30 + Math.random() * 140;
    const w = 3 + Math.random() * 12;
    tCtx.fillStyle = `rgba(${104 + Math.random() * 45}, ${54 + Math.random() * 20}, 28, ${0.12 + Math.random() * 0.25})`;
    tCtx.fillRect(x, y, w, h);
  }
  // Horizontal sheet overlap seam & rivet nail dots
  tCtx.fillStyle = 'rgba(20, 22, 28, 0.56)';
  tCtx.fillRect(0, 250, 512, 7);
  for (let rx = 12; rx < 512; rx += 32) {
    tCtx.fillStyle = 'rgba(220, 225, 232, 0.45)';
    tCtx.beginPath();
    tCtx.arc(rx, 246, 2.2, 0, Math.PI * 2);
    tCtx.fill();
    tCtx.fillStyle = 'rgba(42, 28, 22, 0.65)';
    tCtx.beginPath();
    tCtx.arc(rx, 258, 2.2, 0, Math.PI * 2);
    tCtx.fill();
  }

  const tinRoof = applyTextureDefaults(tCanvas, true, maxAnisotropy, 1.5, 1.5);
  const tinRoofBump = applyTextureDefaults(tbCanvas, false, maxAnisotropy, 1.5, 1.5);

  // Shared weathered brick mortar bump map for realistic grazing torchlight relief
  const wbCanvas = document.createElement('canvas');
  wbCanvas.width = 512;
  wbCanvas.height = 512;
  const wbCtx = wbCanvas.getContext('2d')!;
  wbCtx.fillStyle = '#383838';
  wbCtx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 32) {
    const off = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = -32; x < 512; x += 64) {
      const v = 135 + Math.floor(Math.random() * 68);
      wbCtx.fillStyle = `rgb(${v},${v},${v})`;
      wbCtx.fillRect(x + off + 3, y + 3, 58, 26);
    }
  }
  const wallBump = applyTextureDefaults(wbCanvas, false, maxAnisotropy, 1, 1);

  // 3. Weathered neighborhood house walls (3 color palettes)
  const wallPalettes = [
    { base: '#6f6556', stain: '#463f36', trim: '#8a7c66' }, // Faded cream/mud plaster
    { base: '#4d616b', stain: '#2e3c43', trim: '#6d828d' }, // Muted Dhaka teal-blue
    { base: '#755346', stain: '#4c3228', trim: '#926b5c' }, // Weathered terracotta brick
  ];
  const walls = wallPalettes.map((pal) => {
    const wCanvas = document.createElement('canvas');
    wCanvas.width = 512;
    wCanvas.height = 512;
    const ctx = wCanvas.getContext('2d')!;
    ctx.fillStyle = pal.base;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle plaster variation & dampness at bottom
    const dampGrad = ctx.createLinearGradient(0, 340, 0, 512);
    dampGrad.addColorStop(0, 'rgba(24, 28, 22, 0)');
    dampGrad.addColorStop(1, 'rgba(20, 24, 18, 0.58)');
    ctx.fillStyle = dampGrad;
    ctx.fillRect(0, 340, 512, 172);

    // Faint vertical sheet/bamboo/brick lines
    for (let i = 0; i < 420; i++) {
      ctx.fillStyle = Math.random() < 0.5 ? pal.stain : pal.trim;
      ctx.globalAlpha = 0.08 + Math.random() * 0.12;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 10 + Math.random() * 26, 8 + Math.random() * 44);
    }
    ctx.globalAlpha = 1;
    // Subtle weathered brick courses showing through plaster
    for (let y = 0; y < 512; y += 32) {
      const off = (y / 32) % 2 === 0 ? 0 : 32;
      for (let x = -32; x < 512; x += 64) {
        if (Math.random() < 0.35) {
          ctx.fillStyle = pal.stain;
          ctx.globalAlpha = 0.16;
          ctx.fillRect(x + off + 2, y + 2, 60, 28);
        }
        ctx.globalAlpha = 0.14;
        ctx.strokeStyle = '#1e1915';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + off, y, 64, 32);
      }
    }
    ctx.globalAlpha = 1;
    // Lower damp mossy plinth band
    ctx.fillStyle = 'rgba(28, 36, 26, 0.55)';
    ctx.fillRect(0, 442, 512, 70);
    return applyTextureDefaults(wCanvas, true, maxAnisotropy, 1, 1);
  });

  // 4. Aged wood plank texture
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wdCtx = woodCanvas.getContext('2d')!;
  wdCtx.fillStyle = '#5c3c24';
  wdCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wdCtx.fillStyle = `rgb(${84 + Math.floor(Math.random() * 24)}, ${54 + Math.floor(Math.random() * 14)}, ${32 + Math.floor(Math.random() * 10)})`;
    wdCtx.fillRect(0, y, 256, 30);
    wdCtx.fillStyle = 'rgba(20,12,6,0.45)';
    wdCtx.fillRect(0, y + 30, 256, 2);
  }
  const woodPlank = applyTextureDefaults(woodCanvas, true, maxAnisotropy, 1, 1);

  // 5. Vibrant Bangladeshi Rickshaw Hood Art
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#1b5e55';
  rCtx.fillRect(0, 0, 512, 256);
  // Marigold & crimson border bands
  rCtx.fillStyle = '#d93829';
  rCtx.fillRect(0, 0, 512, 34);
  rCtx.fillRect(0, 222, 512, 34);
  rCtx.fillStyle = '#f2b705';
  rCtx.fillRect(0, 34, 512, 10);
  rCtx.fillRect(0, 212, 512, 10);
  // Floral medallions
  for (let cx = 64; cx < 512; cx += 128) {
    rCtx.fillStyle = '#f2b705';
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      rCtx.beginPath();
      rCtx.ellipse(cx + Math.cos(ang) * 28, 128 + Math.sin(ang) * 28, 16, 10, ang, 0, Math.PI * 2);
      rCtx.fill();
    }
    rCtx.fillStyle = '#e03a3e';
    rCtx.beginPath();
    rCtx.arc(cx, 128, 18, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.fillStyle = '#fff5cc';
    rCtx.beginPath();
    rCtx.arc(cx, 128, 7, 0, Math.PI * 2);
    rCtx.fill();
  }
  const rickshawHood = applyTextureDefaults(rCanvas, true, maxAnisotropy, 1, 1);

  // 6. Matchbox (দিয়াশলাই) texture
  const mCanvas = document.createElement('canvas');
  mCanvas.width = 128;
  mCanvas.height = 128;
  const mCtx = mCanvas.getContext('2d')!;
  mCtx.fillStyle = '#f4b41a';
  mCtx.fillRect(0, 0, 128, 128);
  mCtx.fillStyle = '#c8291f';
  mCtx.fillRect(10, 10, 108, 108);
  mCtx.fillStyle = '#fff4c2';
  mCtx.beginPath();
  mCtx.arc(64, 64, 28, 0, Math.PI * 2);
  mCtx.fill();
  mCtx.fillStyle = '#d94d1a';
  mCtx.beginPath();
  mCtx.moveTo(64, 38);
  mCtx.quadraticCurveTo(80, 62, 64, 86);
  mCtx.quadraticCurveTo(48, 62, 64, 38);
  mCtx.fill();
  const matchbox = applyTextureDefaults(mCanvas, true, maxAnisotropy, 1, 1);

  // 7. High-contrast glowing Tea Stall Banner ("মামার চায়ের দোকান")
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 1024;
  sCanvas.height = 256;
  const sCtx = sCanvas.getContext('2d')!;
  const bgGrad = sCtx.createLinearGradient(0, 0, 0, 256);
  bgGrad.addColorStop(0, '#143c2e');
  bgGrad.addColorStop(0.5, '#1d543f');
  bgGrad.addColorStop(1, '#102e23');
  sCtx.fillStyle = bgGrad;
  sCtx.fillRect(0, 0, 1024, 256);

  // Bold heritage double gold & crimson border frame
  sCtx.strokeStyle = '#ffd15c';
  sCtx.lineWidth = 14;
  sCtx.strokeRect(10, 10, 1004, 236);
  sCtx.strokeStyle = '#e04f3e';
  sCtx.lineWidth = 6;
  sCtx.strokeRect(24, 24, 976, 208);

  // Decorative steaming tea cups on left and right
  const drawTeaCupIcon = (cx: number, cy: number) => {
    sCtx.save();
    sCtx.translate(cx, cy);
    // Steam wisps
    sCtx.strokeStyle = 'rgba(255, 245, 200, 0.85)';
    sCtx.lineWidth = 4;
    sCtx.lineCap = 'round';
    for (const sx of [-12, 0, 12]) {
      sCtx.beginPath();
      sCtx.moveTo(sx, -22);
      sCtx.quadraticCurveTo(sx - 6, -34, sx + 4, -46);
      sCtx.stroke();
    }
    // Cup & saucer
    sCtx.fillStyle = '#ffd87a';
    sCtx.beginPath();
    sCtx.roundRect(-24, -14, 48, 34, [4, 4, 16, 16]);
    sCtx.fill();
    sCtx.fillStyle = '#c84b28';
    sCtx.fillRect(-18, -10, 36, 8);
    sCtx.strokeStyle = '#ffd87a';
    sCtx.lineWidth = 5;
    sCtx.beginPath();
    sCtx.arc(24, 2, 10, -Math.PI / 2, Math.PI / 2);
    sCtx.stroke();
    sCtx.fillStyle = '#fff3cf';
    sCtx.beginPath();
    sCtx.ellipse(0, 24, 34, 7, 0, 0, Math.PI * 2);
    sCtx.fill();
    sCtx.restore();
  };
  drawTeaCupIcon(96, 134);
  drawTeaCupIcon(928, 134);

  // Crisp bright headline with subtle drop shadow for night readability
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  sCtx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  sCtx.shadowBlur = 10;
  sCtx.shadowOffsetY = 4;
  sCtx.fillStyle = '#fff8d6';
  sCtx.font = 'bold 90px "Hind Siliguri", sans-serif';
  sCtx.fillText('মামার চায়ের দোকান', 512, 106);

  sCtx.shadowBlur = 4;
  sCtx.shadowOffsetY = 2;
  sCtx.fillStyle = '#ffd66e';
  sCtx.font = 'bold 40px "Hind Siliguri", sans-serif';
  sCtx.fillText('গরম চা  •  বিস্কুট  •  ফোন চার্জ', 512, 186);

  const teaSign = applyTextureDefaults(sCanvas, true, maxAnisotropy, 1, 1);
  teaSign.wrapS = THREE.ClampToEdgeWrapping;
  teaSign.wrapT = THREE.ClampToEdgeWrapping;

  // 8. Soft radial glow (for fireflies & lantern halo)
  const rgCanvas = document.createElement('canvas');
  rgCanvas.width = 128;
  rgCanvas.height = 128;
  const rgCtx = rgCanvas.getContext('2d')!;
  const rg = rgCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  rg.addColorStop(0, 'rgba(255, 224, 150, 1)');
  rg.addColorStop(0.35, 'rgba(255, 168, 70, 0.5)');
  rg.addColorStop(1, 'rgba(255, 120, 30, 0)');
  rgCtx.fillStyle = rg;
  rgCtx.fillRect(0, 0, 128, 128);
  const radialGlow = new THREE.CanvasTexture(rgCanvas);
  radialGlow.colorSpace = THREE.SRGBColorSpace;

  // 9. Soft contact shadow
  const csCanvas = document.createElement('canvas');
  csCanvas.width = 128;
  csCanvas.height = 128;
  const csCtx = csCanvas.getContext('2d')!;
  const cs = csCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  cs.addColorStop(0, 'rgba(0,0,0,0.65)');
  cs.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  cs.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = cs;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csCanvas);

  // 10. Soft feathered gradient for volumetric torch beam cone
  const tbBeamCanvas = document.createElement('canvas');
  tbBeamCanvas.width = 64;
  tbBeamCanvas.height = 256;
  const tbbCtx = tbBeamCanvas.getContext('2d')!;
  const beamGrad = tbbCtx.createLinearGradient(0, 0, 0, 256);
  beamGrad.addColorStop(0, 'rgba(255, 244, 210, 0.72)');
  beamGrad.addColorStop(0.28, 'rgba(255, 236, 190, 0.28)');
  beamGrad.addColorStop(0.75, 'rgba(255, 224, 165, 0.06)');
  beamGrad.addColorStop(1, 'rgba(255, 224, 165, 0)');
  tbbCtx.fillStyle = beamGrad;
  tbbCtx.fillRect(0, 0, 64, 256);
  const torchBeam = new THREE.CanvasTexture(tbBeamCanvas);
  torchBeam.colorSpace = THREE.SRGBColorSpace;

  return {
    groundColor,
    groundRoughness,
    groundBump,
    tinRoof,
    tinRoofBump,
    walls,
    wallBump,
    woodPlank,
    rickshawHood,
    matchbox,
    radialGlow,
    contactShadow,
    teaSign,
    torchBeam,
    dispose: () => {
      groundColor.dispose();
      groundRoughness.dispose();
      groundBump.dispose();
      tinRoof.dispose();
      tinRoofBump.dispose();
      walls.forEach((w) => w.dispose());
      wallBump.dispose();
      woodPlank.dispose();
      rickshawHood.dispose();
      matchbox.dispose();
      radialGlow.dispose();
      contactShadow.dispose();
      teaSign.dispose();
      torchBeam.dispose();
    },
  };
}
