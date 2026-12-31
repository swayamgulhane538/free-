import * as THREE from 'three';

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  renderer: THREE.WebGLRenderer,
  repeatX = 1,
  repeatY = 1,
  isColor = true,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}

export interface ProceduralTexturePack {
  groundDetail: THREE.CanvasTexture;
  concreteWall: THREE.CanvasTexture;
  corrugatedMetal: THREE.CanvasTexture;
  containerRib: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  glooHex: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  // Subtle micro-grain texture multiplied with terrain vertex colors
  const [gCanvas, gCtx] = makeCanvas(256);
  gCtx.fillStyle = '#e5e7eb';
  gCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 200 + Math.floor(Math.random() * 55);
    gCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    gCtx.fillRect(x, y, 2 + Math.random() * 2, 2 + Math.random() * 2);
  }
  const groundDetail = finalizeTexture(gCanvas, renderer, 38, 38, true);

  // Weathered tactical concrete wall
  const [cCanvas, cCtx] = makeCanvas(256);
  cCtx.fillStyle = '#c8c4ba';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4000; i++) {
    const v = 172 + Math.floor(Math.random() * 44);
    cCtx.fillStyle = `rgba(${v},${v - 4},${v - 10},0.35)`;
    cCtx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  cCtx.strokeStyle = 'rgba(70,68,62,0.28)';
  cCtx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    cCtx.beginPath();
    cCtx.moveTo(0, y);
    cCtx.lineTo(256, y);
    cCtx.stroke();
  }
  for (let x = 0; x < 256; x += 128) {
    cCtx.beginPath();
    cCtx.moveTo(x, 0);
    cCtx.lineTo(x, 256);
    cCtx.stroke();
  }
  const concreteWall = finalizeTexture(cCanvas, renderer, 2, 1, true);

  // Corrugated metal roof
  const [mCanvas, mCtx] = makeCanvas(256);
  for (let x = 0; x < 256; x++) {
    const wave = Math.sin((x / 256) * Math.PI * 24) * 0.5 + 0.5;
    const v = Math.floor(110 + wave * 68);
    mCtx.fillStyle = `rgb(${v},${v + 4},${v + 8})`;
    mCtx.fillRect(x, 0, 1, 256);
  }
  mCtx.fillStyle = 'rgba(40,30,24,0.12)';
  for (let i = 0; i < 600; i++) {
    mCtx.fillRect(Math.random() * 256, Math.random() * 256, 6, 2);
  }
  const corrugatedMetal = finalizeTexture(mCanvas, renderer, 2, 1, true);

  // Shipping container ribbed steel (grayscale tinted via material.color)
  const [rCanvas, rCtx] = makeCanvas(256);
  for (let x = 0; x < 256; x++) {
    const stripe = (x % 16) < 8 ? 225 : 155;
    rCtx.fillStyle = `rgb(${stripe},${stripe},${stripe})`;
    rCtx.fillRect(x, 0, 1, 256);
  }
  rCtx.fillStyle = 'rgba(0,0,0,0.16)';
  rCtx.fillRect(0, 0, 256, 14);
  rCtx.fillRect(0, 242, 256, 14);
  const containerRib = finalizeTexture(rCanvas, renderer, 2, 1, true);

  // Timber planks
  const [wCanvas, wCtx] = makeCanvas(256);
  wCtx.fillStyle = '#8d6442';
  wCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    const shift = (Math.random() - 0.5) * 24;
    wCtx.fillStyle = `rgb(${138 + shift},${98 + shift * 0.7},${64 + shift * 0.4})`;
    wCtx.fillRect(0, y, 256, 30);
    wCtx.fillStyle = 'rgba(35,20,10,0.5)';
    wCtx.fillRect(0, y + 30, 256, 2);
  }
  const woodPlank = finalizeTexture(wCanvas, renderer, 2, 2, true);

  // Gloo Wall tactical crystalline hex barrier
  const [hCanvas, hCtx] = makeCanvas(256);
  const grad = hCtx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#bae6fd');
  grad.addColorStop(0.5, '#0ea5e9');
  grad.addColorStop(1, '#0369a1');
  hCtx.fillStyle = grad;
  hCtx.fillRect(0, 0, 256, 256);
  hCtx.strokeStyle = 'rgba(255,255,255,0.45)';
  hCtx.lineWidth = 2;
  const step = 32;
  for (let y = 0; y < 256 + step; y += step * 0.85) {
    const offset = Math.round(y / (step * 0.85)) % 2 === 0 ? 0 : step / 2;
    for (let x = -step; x < 256 + step; x += step) {
      hCtx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + Math.PI / 6;
        const px = x + offset + Math.cos(a) * 14;
        const py = y + Math.sin(a) * 14;
        if (i === 0) hCtx.moveTo(px, py);
        else hCtx.lineTo(px, py);
      }
      hCtx.closePath();
      hCtx.stroke();
    }
  }
  const glooHex = finalizeTexture(hCanvas, renderer, 2, 1, true);

  // Water ripple normal/albedo overlay
  const [waCanvas, waCtx] = makeCanvas(256);
  waCtx.fillStyle = '#0e8599';
  waCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 180; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 10 + Math.random() * 24;
    waCtx.strokeStyle = `rgba(186,242,255,${0.08 + Math.random() * 0.14})`;
    waCtx.lineWidth = 2;
    waCtx.beginPath();
    waCtx.ellipse(x, y, r * 1.4, r * 0.45, 0.2, 0, Math.PI * 2);
    waCtx.stroke();
  }
  const waterRipple = finalizeTexture(waCanvas, renderer, 18, 18, true);

  return {
    groundDetail,
    concreteWall,
    corrugatedMetal,
    containerRib,
    woodPlank,
    glooHex,
    waterRipple,
    dispose: () => {
      groundDetail.dispose();
      concreteWall.dispose();
      corrugatedMetal.dispose();
      containerRib.dispose();
      woodPlank.dispose();
      glooHex.dispose();
      waterRipple.dispose();
    },
  };
}
