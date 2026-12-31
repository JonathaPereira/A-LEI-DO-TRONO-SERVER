/**
 * Hybrid HD-2D Engine for the Medieval Hall:
 * - Three.js PBR 3D environment using real CC0 Poly Haven GLTF models & PBR textures
 *   (wood floor, stone wall, banquet table, carved chairs, lanterns, kite shields)
 *   + animated fireplace light, steampunk workbench gears, 3 live clickable TVs and Games Room.
 * - 2.5D HD humanized avatars rendered onto crisp billboard CanvasTextures (100% consistent
 *   front & back across all 20 hairstyles, 9 outfits, 10 headgear, 8 back items, voice/AFK ZZZ).
 * - Zero-FPS pause when the app is hidden or in background (playing games).
 * - Clean dispose() releasing GPU/WebGL resources on unmount or mode switch.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  DIVIDER_X,
  HALL_INTERACTABLES,
  MAIN_TABLE_DEFAULTS,
  getMainSeatGeometry,
  type TableTier,
} from './model';
import {
  drawHumanizedCharacter,
  roundRectPath,
  type HallSceneFrame,
  type RenderableCharacter,
  type RenderableTvSlot,
} from './renderer';

const SCALE_X = 0.016;
const SCALE_Z = 0.022;

export function world2DTo3D(wx: number, wy: number): { x: number; z: number } {
  return {
    x: (wx - MAIN_TABLE_DEFAULTS.cx) * SCALE_X,
    z: (wy - MAIN_TABLE_DEFAULTS.cy) * SCALE_Z,
  };
}

export function world3DTo2D(x: number, z: number): { x: number; y: number } {
  return {
    x: x / SCALE_X + MAIN_TABLE_DEFAULTS.cx,
    y: z / SCALE_Z + MAIN_TABLE_DEFAULTS.cy,
  };
}

interface AvatarSpriteEntry {
  readonly group: THREE.Group;
  readonly plane: THREE.Mesh;
  readonly ring: THREE.Mesh;
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;
  lastKey: string;
  lastRedrawTime: number;
}

export interface HybridHallHit {
  readonly tvId?: number;
  readonly interactableId?: string;
  readonly worldX: number;
  readonly worldY: number;
}

export interface HybridHallEngine {
  render(frame: HallSceneFrame, width: number, height: number, freeCamera: boolean): void;
  setOrbitDelta(dx: number, dy: number): void;
  setOrbitZoom(deltaY: number): void;
  pick(clientX: number, clientY: number): HybridHallHit | null;
  projectWorldToScreen(
    wx: number,
    wy: number,
    height3d: number,
    viewW: number,
    viewH: number,
  ): { x: number; y: number } | null;
  dispose(): void;
}

function makeRugTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const g = c.getContext('2d');
  if (g) {
    // Deep royal purple base with subtle woven fabric gradient
    const bg = g.createLinearGradient(0, 0, 512, 320);
    bg.addColorStop(0, '#231338');
    bg.addColorStop(0.5, '#2f194b');
    bg.addColorStop(1, '#1e1030');
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 320);

    // Subtle woven fabric fibers
    g.strokeStyle = 'rgba(255, 255, 255, 0.035)';
    g.lineWidth = 1;
    for (let y = 0; y < 320; y += 4) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(512, y);
      g.stroke();
    }

    // Outer emerald trim + ornate double gold border
    g.strokeStyle = '#16422c';
    g.lineWidth = 18;
    g.strokeRect(12, 12, 488, 296);

    g.strokeStyle = '#d4af37';
    g.lineWidth = 4;
    g.strokeRect(24, 24, 464, 272);

    g.strokeStyle = 'rgba(212, 175, 55, 0.5)';
    g.lineWidth = 2;
    g.strokeRect(34, 34, 444, 252);

    // Corner filigree medallions
    g.fillStyle = 'rgba(212, 175, 55, 0.35)';
    for (const [cx, cy] of [
      [48, 48],
      [464, 48],
      [48, 272],
      [464, 272],
    ] as const) {
      g.beginPath();
      g.arc(cx, cy, 8, 0, Math.PI * 2);
      g.fill();
    }

    // Soft central oval emblem
    g.strokeStyle = 'rgba(212, 175, 55, 0.25)';
    g.lineWidth = 3;
    g.beginPath();
    g.ellipse(256, 160, 126, 72, 0, 0, Math.PI * 2);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBannerTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = '#15472a';
    g.fillRect(0, 0, 128, 256);
    g.strokeStyle = '#e5c158';
    g.lineWidth = 8;
    g.strokeRect(8, 8, 112, 232);
    g.fillStyle = '#f5dc8b';
    g.font = '800 32px Georgia, serif';
    g.textAlign = 'center';
    g.fillText('M&N', 64, 118);
    g.font = '700 13px Inter, sans-serif';
    g.fillStyle = '#a7f3d0';
    g.fillText('CORTE 2027', 64, 152);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGameLabelTexture(title: string, sub: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d');
  if (g) {
    g.fillStyle = 'rgba(10, 18, 13, 0.92)';
    roundRectPath(g, 4, 4, 248, 88, 16);
    g.fill();
    g.strokeStyle = '#d4af37';
    g.lineWidth = 3;
    g.stroke();
    g.fillStyle = '#faf0d4';
    g.font = '700 22px Inter, system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(title, 128, 42);
    g.fillStyle = '#86efac';
    g.font = '600 14px Inter, system-ui, sans-serif';
    g.fillText(sub, 128, 70);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function drawTvCanvas(ctx: CanvasRenderingContext2D, tv: RenderableTvSlot, hovered: boolean): void {
  const live = Boolean(tv.ownerName);
  ctx.fillStyle = live ? '#0b1e16' : '#0b1318';
  ctx.fillRect(0, 0, 256, 144);
  ctx.fillStyle = live ? '#123324' : '#13222d';
  ctx.fillRect(10, 10, 236, 124);
  ctx.strokeStyle = hovered ? '#fde047' : live ? '#4ade80' : '#334d3e';
  ctx.lineWidth = hovered ? 5 : 3;
  ctx.strokeRect(10, 10, 236, 124);

  ctx.fillStyle = live ? '#dc2626' : '#1e3529';
  ctx.fillRect(20, 20, live ? 64 : 56, 20);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 11px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(live ? 'AO VIVO' : tv.label, 26, 34);

  ctx.fillStyle = live ? '#ecfdf5' : '#94b2a0';
  ctx.font = '700 16px Inter, system-ui, sans-serif';
  ctx.fillText(live ? `Tela de ${tv.ownerName}` : `${tv.label} · Livre`, 20, 74);

  ctx.fillStyle = live ? '#86efac' : '#6f8b7a';
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  ctx.fillText(live ? 'Clique para assistir' : 'Transmita sua tela na mesa', 20, 104);
}

function drawHybridAvatarCanvas(
  ctx: CanvasRenderingContext2D,
  ch: RenderableCharacter,
  perSide: number,
  time: number,
): void {
  ctx.clearRect(0, 0, 256, 360);
  const isDeafened = Boolean(ch.deafened);
  const isAfk = Boolean(ch.afk);
  const isSleeping = isDeafened || isAfk;
  const isSpeaking = ch.speaking && !ch.muted && !isDeafened;
  const isBackSeat = ch.seatIdx !== null && ch.seatIdx < perSide;
  const facingBack = ch.seated ? !isBackSeat : ch.facingY < -0.45;
  const dropY = isSleeping && !ch.walking ? 8 : 0;

  drawHumanizedCharacter(ctx, 128, 324 + dropY, ch.avatar, 2.25, {
    facingX: ch.facingX,
    speaking: isSpeaking,
    walking: ch.walking,
    walkPhase: ch.walkPhase,
    seated: ch.seated,
    facingBack,
    blinkClosed: ch.blinkClosed || isSleeping,
    time,
  });

  // Floating ZZZ when deafened or AFK
  if (isSleeping) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const phase = (time * 0.6 + i * 0.33) % 1;
      const zx = 166 + i * 12 + Math.sin(time * 2.2 + i) * 5;
      const zy = 104 - phase * 42 - i * 8;
      const alpha = Math.sin(phase * Math.PI) * 0.95;
      ctx.font = `800 ${18 + i * 5}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = `rgba(196, 181, 253, ${alpha.toFixed(2)})`;
      ctx.strokeStyle = `rgba(15, 23, 42, ${(alpha * 0.9).toFixed(2)})`;
      ctx.lineWidth = 4;
      const glyph = i === 0 ? 'z' : 'Z';
      ctx.strokeText(glyph, zx, zy);
      ctx.fillText(glyph, zx, zy);
    }
    ctx.restore();
  }

  // Name pill + clear mute/deafen icons above head
  const headTopY = 58 + dropY;
  const label = ch.isSelf ? `${ch.name} (Você)` : ch.name;
  ctx.font = '700 17px Inter, system-ui, sans-serif';
  const textW = ctx.measureText(label).width;
  const badgeExtra = (ch.muted ? 26 : 0) + (isDeafened ? 26 : 0);
  const pillW = Math.min(244, textW + 28 + badgeExtra);
  ctx.fillStyle = isSpeaking
    ? 'rgba(13, 42, 25, 0.95)'
    : isSleeping
      ? 'rgba(22, 18, 38, 0.94)'
      : 'rgba(8, 13, 10, 0.92)';
  ctx.strokeStyle = isSpeaking
    ? '#4ade80'
    : isDeafened
      ? '#f59e0b'
      : isAfk
        ? '#a78bfa'
        : ch.isSelf
          ? '#e5c465'
          : '#3a5443';
  ctx.lineWidth = 2.6;
  roundRectPath(ctx, 128 - pillW / 2, headTopY - 18, pillW, 34, 17);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isSpeaking ? '#ecfdf5' : isSleeping ? '#ddd6fe' : '#edf4ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128 - badgeExtra / 2, headTopY - 1);

  let bx = 128 + pillW / 2 - 16 - (isDeafened && ch.muted ? 26 : 0);
  if (ch.muted) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(bx, headTopY - 1, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, bx - 3, headTopY - 7, 6, 8, 3);
    ctx.fill();
    ctx.strokeStyle = '#fee2e2';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bx - 6.5, headTopY - 7.5);
    ctx.lineTo(bx + 6.5, headTopY + 5.5);
    ctx.stroke();
    bx += 26;
  }
  if (isDeafened) {
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.arc(bx, headTopY - 1, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, headTopY, 5.5, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bx - 6.5, headTopY - 7.5);
    ctx.lineTo(bx + 6.5, headTopY + 5.5);
    ctx.stroke();
  }
}

function normalizeGltfModel(src: THREE.Object3D, targetHeight: number): THREE.Group {
  const clone = src.clone(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  box.getSize(size);
  const s = targetHeight / Math.max(0.001, size.y);
  clone.scale.setScalar(s);
  const box2 = new THREE.Box3().setFromObject(clone);
  const center = new THREE.Vector3();
  box2.getCenter(center);
  clone.position.x -= center.x;
  clone.position.z -= center.z;
  clone.position.y -= box2.min.y;
  const wrap = new THREE.Group();
  wrap.add(clone);
  return wrap;
}

function isSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem('mnHallForce3D') === '1') {
      return false;
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = ext
      ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    return /swiftshader|llvmpipe|software|basic render driver|mesa offscreen/i.test(rendererStr);
  } catch {
    return false;
  }
}

export function createHybridHallEngine(canvas: HTMLCanvasElement): HybridHallEngine | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (isSoftwareWebGL(renderer.getContext())) {
      renderer.dispose();
      return null;
    }
  } catch {
    return null;
  }

  let disposed = false;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b100d);
  scene.fog = new THREE.FogExp2(0x0b100d, 0.014);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 120);
  camera.position.set(0, 10.6, 15.8);

  const orbit = { theta: 0, phi: 0.92, radius: 18.5, targetX: 0 };

  // Lighting
  scene.add(new THREE.AmbientLight(0xffe7c2, 0.5));
  scene.add(new THREE.HemisphereLight(0xffe7c2, 0x2a1f16, 0.85));
  const keyLight = new THREE.DirectionalLight(0xffe2b3, 1.75);
  keyLight.position.set(-7, 16, 11);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 28;
  keyLight.shadow.camera.top = 12;
  keyLight.shadow.camera.bottom = -12;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fireLight = new THREE.PointLight(0xff7b29, 8.2, 18, 1.4);
  fireLight.position.set(0, 1.5, -4.5);
  scene.add(fireLight);

  const gamesLight = new THREE.PointLight(0x4ade80, 3.4, 18, 1.4);
  gamesLight.position.set(17.5, 5.2, 0);
  scene.add(gamesLight);

  // PBR Textures from public/hall-3d/tex/
  const texLoader = new THREE.TextureLoader();
  const loadPbr = (url: string, repX: number, repY: number, srgb: boolean) => {
    const tex = texLoader.load(url);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const floorMat = new THREE.MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/floor_Diffuse.jpg', 7, 3.2, true),
    normalMap: loadPbr('./hall-3d/tex/floor_nor_gl.jpg', 7, 3.2, false),
    roughnessMap: loadPbr('./hall-3d/tex/floor_Rough.jpg', 7, 3.2, false),
    roughness: 0.82,
    metalness: 0.05,
  });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(38, 0.4, 14), floorMat);
  floor.position.set(8.8, -0.2, 0);
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = new THREE.MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/wall_Diffuse.jpg', 7, 1.6, true),
    normalMap: loadPbr('./hall-3d/tex/wall_nor_gl.jpg', 7, 1.6, false),
    roughnessMap: loadPbr('./hall-3d/tex/wall_Rough.jpg', 7, 1.6, false),
    roughness: 0.9,
  });
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(38, 6.4, 0.6), wallMat);
  backWall.position.set(8.8, 3.2, -6.5);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.4, 14), wallMat);
  leftWall.position.set(-9.7, 3.2, 0);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  const divX3d = world2DTo3D(DIVIDER_X, 465).x;
  // Reinforced stone divider wall with proper non-stretched PBR brick tiling, heavy pillars & oak archway
  const divWallMat = new THREE.MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/wall_Diffuse.jpg', 1.6, 1.8, true),
    normalMap: loadPbr('./hall-3d/tex/wall_nor_gl.jpg', 1.6, 1.8, false),
    roughnessMap: loadPbr('./hall-3d/tex/wall_Rough.jpg', 1.6, 1.8, false),
    roughness: 0.9,
  });
  const trimStoneMat = new THREE.MeshStandardMaterial({
    color: 0x3b3530,
    roughness: 0.88,
    metalness: 0.06,
  });
  const divBack = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 5.1), divWallMat);
  divBack.position.set(divX3d, 3.2, -4.05);
  divBack.castShadow = true;
  divBack.receiveShadow = true;
  scene.add(divBack);
  const divFront = new THREE.Mesh(new THREE.BoxGeometry(0.9, 6.4, 4.7), divWallMat);
  divFront.position.set(divX3d, 3.2, 4.45);
  divFront.castShadow = true;
  divFront.receiveShadow = true;
  scene.add(divFront);
  const divTop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 4.1), divWallMat);
  divTop.position.set(divX3d, 5.25, 0.3);
  divTop.castShadow = true;
  scene.add(divTop);

  // Heavy stone doorway pillars & oak header beam framing the passage to the Games Room
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2415,
    roughness: 0.62,
    metalness: 0.08,
  });
  const oakPbrMat = new THREE.MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/floor_Diffuse.jpg', 1.2, 1.2, true),
    normalMap: loadPbr('./hall-3d/tex/floor_nor_gl.jpg', 1.2, 1.2, false),
    color: 0x7c5436,
    roughness: 0.62,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9b24c,
    roughness: 0.28,
    metalness: 0.85,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1c2023,
    roughness: 0.45,
    metalness: 0.82,
  });

  for (const pz of [-1.55, 2.15]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.25, 0.65), trimStoneMat);
    pillar.position.set(divX3d, 2.12, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    scene.add(pillar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.24, 0.78), darkWoodMat);
    cap.position.set(divX3d, 4.12, pz);
    scene.add(cap);
  }
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.34, 4.45), darkWoodMat);
  archBeam.position.set(divX3d, 4.22, 0.3);
  archBeam.castShadow = true;
  scene.add(archBeam);

  // Rug under main table (Royal Purple & Gold tapestry)
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(11.2, 6.6),
    new THREE.MeshStandardMaterial({ map: makeRugTexture(), roughness: 0.94 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.015, 0.15);
  rug.receiveShadow = true;
  scene.add(rug);

  // Sculpted Medieval Stone Fireplace (PBR masonry, hearth slab, side pillars, chimney, logs, iron grate & layered flames!)
  const fpStoneMat = new THREE.MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/wall_Diffuse.jpg', 1.3, 1.1, true),
    normalMap: loadPbr('./hall-3d/tex/wall_nor_gl.jpg', 1.3, 1.1, false),
    roughnessMap: loadPbr('./hall-3d/tex/wall_Rough.jpg', 1.3, 1.1, false),
    color: 0xa69c92,
    roughness: 0.92,
  });
  // Hearth floor slab
  const fpHearth = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.22, 1.9), trimStoneMat);
  fpHearth.position.set(0, 0.11, -5.65);
  fpHearth.receiveShadow = true;
  scene.add(fpHearth);
  // Left & Right heavy masonry piers
  for (const px of [-1.42, 1.42]) {
    const pier = new THREE.Mesh(new THREE.BoxGeometry(0.96, 2.35, 1.35), fpStoneMat);
    pier.position.set(px, 1.3, -5.8);
    pier.castShadow = true;
    pier.receiveShadow = true;
    scene.add(pier);
  }
  // Upper stone lintel + chimney breast rising to ceiling
  const fpLintel = new THREE.Mesh(new THREE.BoxGeometry(3.82, 0.72, 1.4), fpStoneMat);
  fpLintel.position.set(0, 2.2, -5.78);
  fpLintel.castShadow = true;
  scene.add(fpLintel);
  const fpChimney = new THREE.Mesh(new THREE.BoxGeometry(2.5, 3.8, 1.05), fpStoneMat);
  fpChimney.position.set(0, 4.5, -5.92);
  fpChimney.castShadow = true;
  scene.add(fpChimney);
  // Thick carved oak mantel shelf
  const fpMantel = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.24, 1.58), oakPbrMat);
  fpMantel.position.set(0, 2.62, -5.72);
  fpMantel.castShadow = true;
  scene.add(fpMantel);
  // Deep soot-dark firebox + glowing ember bed
  const fireBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 1.68, 0.45),
    new THREE.MeshStandardMaterial({ color: 0x0e0907, roughness: 0.96 }),
  );
  fireBack.position.set(0, 1.02, -6.15);
  scene.add(fireBack);
  const emberBed = new THREE.Mesh(
    new THREE.BoxGeometry(1.65, 0.16, 0.72),
    new THREE.MeshStandardMaterial({
      color: 0x260b04,
      emissive: 0xd9480f,
      emissiveIntensity: 1.55,
      roughness: 0.85,
    }),
  );
  emberBed.position.set(0, 0.26, -5.68);
  scene.add(emberBed);
  // Crossed 3D firewood logs
  const logMat = new THREE.MeshStandardMaterial({ color: 0x361e10, roughness: 0.92 });
  for (const [lx, ry, rz] of [
    [-0.18, 0.45, 0.18],
    [0.2, -0.5, -0.15],
    [0, 0.08, 0.05],
  ] as const) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 1.25, 8), logMat);
    log.rotation.set(Math.PI / 2, ry, Math.PI / 2 + rz);
    log.position.set(lx, 0.44, -5.62);
    scene.add(log);
  }
  // Wrought-iron fire grate bars
  for (let gx = -0.68; gx <= 0.69; gx += 0.34) {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 6), ironMat);
    bar.position.set(gx, 0.5, -5.24);
    scene.add(bar);
  }
  const grateRail = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.05, 0.05), ironMat);
  grateRail.position.set(0, 0.72, -5.24);
  scene.add(grateRail);

  // Layered flickering flames (outer orange + inner golden core)
  const flames: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const isCore = i >= 3;
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(isCore ? 0.14 : 0.24, isCore ? 0.62 : 0.98, 7),
      new THREE.MeshBasicMaterial({ color: isCore ? 0xfef08a : i % 2 ? 0xf97316 : 0xf59e0b }),
    );
    f.position.set(((i % 3) - 1) * 0.32, isCore ? 0.68 : 0.78, isCore ? -5.54 : -5.62);
    scene.add(f);
    flames.push(f);
  }

  // Banners M&N
  const bannerMat = new THREE.MeshStandardMaterial({ map: makeBannerTexture(), roughness: 0.78 });
  for (const bx of [-5.2, 5.2]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 8), goldMat);
    pole.rotation.z = Math.PI / 2;
    pole.position.set(bx, 5.05, -6.12);
    scene.add(pole);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.35, 0.06), bannerMat);
    cloth.position.set(bx, 3.85, -6.12);
    cloth.castShadow = true;
    scene.add(cloth);
  }

  // 3 Clickable Wall TVs
  const tvHitMeshes: THREE.Mesh[] = [];
  const tvScreens: {
    readonly id: number;
    readonly canvas: HTMLCanvasElement;
    readonly ctx: CanvasRenderingContext2D;
    readonly tex: THREE.CanvasTexture;
    lastKey: string;
  }[] = [];

  const tvCoords = [
    { id: 0, x: -3.2, y: 3.75, z: -6.08 },
    { id: 1, x: 0.0, y: 4.15, z: -5.34 },
    { id: 2, x: 3.2, y: 3.75, z: -6.08 },
  ];
  for (const spec of tvCoords) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(2.38, 1.42, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x161d19, roughness: 0.3, metalness: 0.7 }),
    );
    frame.position.set(spec.x, spec.y, spec.z);
    frame.castShadow = true;
    scene.add(frame);

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 144;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(
      new THREE.PlaneGeometry(2.16, 1.22),
      new THREE.MeshBasicMaterial({ map: tex }),
    );
    scr.position.set(spec.x, spec.y, spec.z + 0.08);
    scr.userData = { tvId: spec.id };
    scene.add(scr);
    tvHitMeshes.push(scr);
    tvScreens.push({ id: spec.id, canvas: c, ctx, tex, lastKey: '' });
  }

  // Interactive stations hitboxes (Settings Workbench, Chat Mural, Mirror, 6 Games Tables)
  const interactableMeshes: THREE.Mesh[] = [];
  const gears: THREE.Mesh[] = [];

  // Settings Steampunk Workbench (left wall — carved oak desk, tool backboard, brass gears)
  const settingsPos = world2DTo3D(145, 415);
  const wbDesk = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.05, 3.1), oakPbrMat);
  wbDesk.position.set(settingsPos.x, 0.52, settingsPos.z);
  wbDesk.castShadow = true;
  wbDesk.receiveShadow = true;
  wbDesk.userData = { interactableId: 'settings' };
  scene.add(wbDesk);
  interactableMeshes.push(wbDesk);
  const wbTop = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.12, 3.25), darkWoodMat);
  wbTop.position.set(settingsPos.x, 1.08, settingsPos.z);
  scene.add(wbTop);
  const wbBoard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.0, 2.95), darkWoodMat);
  wbBoard.position.set(-9.28, 2.05, settingsPos.z);
  scene.add(wbBoard);
  for (const [gy, gz, gr] of [
    [2.25, -0.55, 0.44],
    [1.75, 0.25, 0.34],
    [2.35, 0.85, 0.26],
  ] as const) {
    const g = new THREE.Mesh(new THREE.TorusGeometry(gr, 0.08, 10, 18), goldMat);
    g.rotation.y = Math.PI / 2;
    g.position.set(-9.12, gy, settingsPos.z + gz);
    scene.add(g);
    gears.push(g);
  }

  // Chat Mural #Geral (upper-left — framed corkboard with pinned notes)
  const chatPos = world2DTo3D(185, 215);
  const muralFrame = new THREE.Mesh(new THREE.BoxGeometry(2.05, 1.48, 0.12), darkWoodMat);
  muralFrame.position.set(chatPos.x, 2.35, -6.12);
  muralFrame.userData = { interactableId: 'chat' };
  scene.add(muralFrame);
  interactableMeshes.push(muralFrame);
  const muralCork = new THREE.Mesh(
    new THREE.BoxGeometry(1.82, 1.24, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x7c5330, roughness: 0.9 }),
  );
  muralCork.position.set(chatPos.x, 2.35, -6.1);
  scene.add(muralCork);
  for (const [nx, ny, col] of [
    [-0.45, 0.22, 0xfef08a],
    [0.12, 0.18, 0xbfdbfe],
    [0.52, -0.15, 0xfecdd3],
    [-0.2, -0.25, 0xd9f99d],
  ] as const) {
    const note = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.42),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }),
    );
    note.position.set(chatPos.x + nx, 2.35 + ny, -6.02);
    scene.add(note);
  }

  // Ornate Standing Mirror (upper-right — gold frame + reflective glass!)
  const mirrorPos = world2DTo3D(1085, 255);
  const mirrorGrp = new THREE.Group();
  mirrorGrp.position.set(mirrorPos.x, 0, -5.55);
  mirrorGrp.rotation.y = -0.35;
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.55, 0.16), goldMat);
  mirrorFrame.position.y = 1.42;
  mirrorFrame.castShadow = true;
  mirrorFrame.userData = { interactableId: 'avatar' };
  mirrorGrp.add(mirrorFrame);
  interactableMeshes.push(mirrorFrame);
  const mirrorGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(1.14, 2.24),
    new THREE.MeshStandardMaterial({ color: 0xcbe8f0, roughness: 0.06, metalness: 0.94 }),
  );
  mirrorGlass.position.set(0, 1.42, 0.09);
  mirrorGrp.add(mirrorGlass);
  const mirrorStand = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.55), darkWoodMat);
  mirrorStand.position.y = 0.08;
  mirrorGrp.add(mirrorStand);
  scene.add(mirrorGrp);

  // Games Room Tables (6 multiplayer games)
  const gameColors = [0x1e5631, 0x7a1f3d, 0x1d4e89, 0x19647e, 0x6b2d75, 0x8c5319];
  const gameInteractables = HALL_INTERACTABLES.filter((o) => o.kind === 'game');
  const gameTableAnchors: THREE.Group[] = [];
  gameInteractables.forEach((obj, idx) => {
    const pos = world2DTo3D(obj.x, obj.y);
    const grp = new THREE.Group();
    grp.position.set(pos.x, 0, pos.z);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.05, 0.98, 16), oakPbrMat);
    base.position.y = 0.49;
    base.castShadow = true;
    base.userData = { interactableId: obj.id };
    grp.add(base);
    interactableMeshes.push(base);

    const felt = new THREE.Mesh(
      new THREE.CylinderGeometry(1.02, 1.02, 0.05, 16),
      new THREE.MeshStandardMaterial({
        color: gameColors[idx % gameColors.length],
        roughness: 0.85,
      }),
    );
    felt.position.y = 1.0;
    felt.userData = { interactableId: obj.id };
    grp.add(felt);
    interactableMeshes.push(felt);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 0.78),
      new THREE.MeshBasicMaterial({
        map: makeGameLabelTexture(obj.title, obj.subtitle),
        transparent: true,
      }),
    );
    sign.position.set(0, 1.75, 0);
    grp.add(sign);
    scene.add(grp);
    gameTableAnchors.push(grp);
  });

  // Main Adaptive Banquet Table + Wide Plush Banquet Chairs
  const tableHolder = new THREE.Group();
  tableHolder.position.set(0, 0, 0);
  const fallbackTable = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.24, 2.0), oakPbrMat);
  fallbackTable.position.y = 1.0;
  fallbackTable.castShadow = true;
  tableHolder.add(fallbackTable);
  scene.add(tableHolder);

  const chairsGroup = new THREE.Group();
  scene.add(chairsGroup);

  const velvetMat = new THREE.MeshStandardMaterial({
    color: 0x3b1f5e,
    roughness: 0.88,
    metalness: 0.05,
  });

  function buildWideBanquetChair(): THREE.Group {
    const ch = new THREE.Group();
    // 4 sturdy oak legs
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.4, 0.4]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.58, 0.11), darkWoodMat);
        leg.position.set(lx, 0.29, lz);
        leg.castShadow = true;
        ch.add(leg);
      }
    }
    // Wide solid oak seat frame + plush royal-purple cushion
    const seatFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.14, 0.96), oakPbrMat);
    seatFrame.position.set(0, 0.6, 0);
    seatFrame.castShadow = true;
    seatFrame.receiveShadow = true;
    ch.add(seatFrame);
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.11, 0.84), velvetMat);
    cushion.position.set(0, 0.7, 0.02);
    ch.add(cushion);

    // Tall wide backrest with oak frame, velvet padding & gold finials
    const backFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.08, 0.14), oakPbrMat);
    backFrame.position.set(0, 1.16, -0.42);
    backFrame.castShadow = true;
    ch.add(backFrame);
    const backPad = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.82, 0.16), velvetMat);
    backPad.position.set(0, 1.16, -0.41);
    ch.add(backPad);
    for (const fx of [-0.52, 0.52]) {
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), goldMat);
      finial.position.set(fx, 1.74, -0.42);
      ch.add(finial);
    }

    // Comfortable side armrests
    for (const ax of [-0.52, 0.52]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.82), darkWoodMat);
      arm.position.set(ax, 0.96, -0.02);
      arm.castShadow = true;
      ch.add(arm);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.34, 0.09), darkWoodMat);
      post.position.set(ax, 0.78, 0.32);
      ch.add(post);
    }
    return ch;
  }

  let loadedTableModel: THREE.Group | null = null;
  let lastRenderedTier: TableTier | null = null;

  const rebuildChairs = (tier: TableTier) => {
    chairsGroup.clear();
    const count = tier;
    for (let i = 0; i < count; i++) {
      const g = getMainSeatGeometry(i, tier);
      const posX = world2DTo3D(g.x, MAIN_TABLE_DEFAULTS.cy).x;
      // Wide chairs tucked closely & symmetrically along the banquet table edges
      const chairZ = g.isBack ? -1.24 : 1.24;
      const ch = buildWideBanquetChair();
      ch.position.set(posX, 0, chairZ);
      ch.rotation.y = g.isBack ? 0 : Math.PI;
      chairsGroup.add(ch);
    }
  };
  rebuildChairs(4);

  // Async load Poly Haven CC0 GLTF models (non-blocking!)
  const gltfLoader = new GLTFLoader();
  const loadGltf = (url: string) =>
    new Promise<THREE.Group>((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((o) => {
            if ((o as THREE.Mesh).isMesh) {
              o.castShadow = true;
              o.receiveShadow = true;
            }
          });
          resolve(gltf.scene);
        },
        undefined,
        reject,
      );
    });

  void Promise.allSettled([
    loadGltf('./hall-3d/wooden-table.gltf'),
    loadGltf('./hall-3d/lantern.gltf'),
    loadGltf('./hall-3d/kite-shield.gltf'),
  ]).then(([tblRes, lanRes, shRes]) => {
    if (disposed) return;
    if (tblRes.status === 'fulfilled') {
      tableHolder.clear();
      loadedTableModel = normalizeGltfModel(tblRes.value, 1.12);
      tableHolder.add(loadedTableModel);
    }
    if (lanRes.status === 'fulfilled') {
      for (const lx of [-1.62, 1.62]) {
        const lan = normalizeGltfModel(lanRes.value, 0.56);
        lan.position.set(lx, 2.74, -5.52);
        scene.add(lan);
      }
      const centerLan = normalizeGltfModel(lanRes.value, 0.44);
      centerLan.position.set(0, 1.12, 0);
      scene.add(centerLan);
    }
    if (shRes.status === 'fulfilled') {
      for (const sx of [-6.9, 6.9]) {
        const sh = normalizeGltfModel(shRes.value, 1.45);
        sh.position.set(sx, 2.9, -6.12);
        scene.add(sh);
      }
    }
  });

  // Dynamic Avatar Billboard Pool
  const avatarMap = new Map<string, AvatarSpriteEntry>();
  const avatarsGroup = new THREE.Group();
  scene.add(avatarsGroup);

  const getOrCreateAvatar = (id: string): AvatarSpriteEntry => {
    const existing = avatarMap.get(id);
    if (existing) return existing;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 360;
    const ctx = c.getContext('2d')!;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.1,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.6), mat);
    plane.position.y = 1.26;
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.48, 0.64, 24),
      new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.032;
    const group = new THREE.Group();
    group.add(shadow, ring, plane);
    avatarsGroup.add(group);
    const entry: AvatarSpriteEntry = {
      group,
      plane,
      ring,
      canvas: c,
      ctx,
      texture: tex,
      lastKey: '',
      lastRedrawTime: -1,
    };
    avatarMap.set(id, entry);
    return entry;
  };

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const projVec = new THREE.Vector3();
  let lastW = 0;
  let lastH = 0;

  return {
    render(frame, width, height, freeCamera) {
      if (disposed || width <= 0 || height <= 0) return;
      if (width !== lastW || height !== lastH) {
        lastW = width;
        lastH = height;
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        renderer.setSize(width, height, false);
      }

      const t = frame.time;
      fireLight.intensity = 7.4 + Math.sin(t * 9) * 1.1 + Math.cos(t * 15) * 0.5;
      flames.forEach((f, i) => {
        f.scale.y = 0.8 + Math.sin(t * 12 + i * 1.7) * 0.35;
      });
      gears.forEach((g, i) => {
        g.rotation.x = t * (i % 2 === 0 ? 0.9 : -1.3);
      });

      // Adaptive table scaling & chairs
      if (lastRenderedTier !== frame.tableTier) {
        lastRenderedTier = frame.tableTier;
        rebuildChairs(frame.tableTier);
      }
      const scaleX =
        frame.tableTier === 4
          ? 3.2
          : frame.tableTier === 6
            ? 4.4
            : frame.tableTier === 8
              ? 5.6
              : 6.8;
      if (loadedTableModel) {
        loadedTableModel.scale.set(scaleX, 0.96, 1.85);
      } else {
        fallbackTable.scale.x = scaleX / 3.2;
      }

      // Update TV screens only when label/hover changes
      for (const tv of tvScreens) {
        const slot = frame.tvs[tv.id];
        if (!slot) continue;
        const hovered = frame.hoverTvId === tv.id;
        const key = `${slot.ownerName ?? ''}|${slot.watching}|${hovered}`;
        if (key !== tv.lastKey) {
          tv.lastKey = key;
          drawTvCanvas(tv.ctx, slot, hovered);
          tv.tex.needsUpdate = true;
        }
      }

      // Smooth camera glide between Room 1 & Room 2
      const camWorldCenterX = frame.cameraX + 630;
      const targetCamX3d = world2DTo3D(camWorldCenterX, 465).x;
      if (!freeCamera) {
        camera.position.set(targetCamX3d, 10.6, 15.8);
        camera.lookAt(targetCamX3d, 1.55, -0.4);
      } else {
        orbit.targetX = targetCamX3d;
        const cx = orbit.targetX + Math.sin(orbit.theta) * Math.sin(orbit.phi) * orbit.radius;
        const cy = 1.2 + Math.cos(orbit.phi) * orbit.radius;
        const cz = 0.4 + Math.cos(orbit.theta) * Math.sin(orbit.phi) * orbit.radius;
        camera.position.set(cx, cy, cz);
        camera.lookAt(orbit.targetX, 1.4, 0.4);
      }

      // Sync avatars
      const perSide = frame.tableTier / 2;
      const activeIds = new Set<string>();
      for (const ch of frame.characters) {
        activeIds.add(ch.id);
        const entry = getOrCreateAvatar(ch.id);
        const p3 = world2DTo3D(ch.x, ch.y);
        const isBackSeat = ch.seatIdx !== null && ch.seatIdx < perSide;
        const seatedZ = ch.seated && ch.seatIdx !== null ? (isBackSeat ? -1.06 : 1.06) : p3.z;
        const seatedY = ch.seated && ch.seatIdx !== null ? 0.28 : 0;
        entry.group.position.set(p3.x, seatedY, seatedZ);
        entry.plane.lookAt(camera.position.x, entry.plane.position.y, camera.position.z);

        const isSpeaking = ch.speaking && !ch.muted && !ch.deafened;
        const isSleeping = Boolean(ch.deafened || ch.afk);
        (entry.ring.material as THREE.MeshBasicMaterial).opacity = isSpeaking
          ? 0.52 + Math.sin(t * 10) * 0.3
          : 0;

        const key = `${ch.name}|${ch.seated}|${ch.seatIdx}|${ch.muted}|${Boolean(ch.deafened)}|${Boolean(ch.afk)}|${isSpeaking}|${ch.walking}|${ch.facingY < -0.45}|${JSON.stringify(ch.avatar)}`;
        const needsAnim = ch.walking || isSpeaking || isSleeping;
        if (key !== entry.lastKey || (needsAnim && t - entry.lastRedrawTime > 0.08)) {
          entry.lastKey = key;
          entry.lastRedrawTime = t;
          drawHybridAvatarCanvas(entry.ctx, ch, perSide, t);
          entry.texture.needsUpdate = true;
        }
      }

      // Remove disconnected avatars
      for (const [id, entry] of avatarMap.entries()) {
        if (!activeIds.has(id)) {
          avatarsGroup.remove(entry.group);
          entry.texture.dispose();
          (entry.plane.material as THREE.Material).dispose();
          entry.plane.geometry.dispose();
          avatarMap.delete(id);
        }
      }

      renderer.render(scene, camera);
    },

    setOrbitDelta(dx, dy) {
      orbit.theta -= dx * 0.008;
      orbit.phi = Math.max(0.32, Math.min(1.36, orbit.phi - dy * 0.006));
    },

    setOrbitZoom(deltaY) {
      orbit.radius = Math.max(6.5, Math.min(26, orbit.radius + deltaY * 0.012));
    },

    pick(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);

      const tvHits = raycaster.intersectObjects(tvHitMeshes, false);
      if (tvHits.length > 0) {
        const tvId = tvHits[0]!.object.userData.tvId as number;
        return { tvId, worldX: 650, worldY: 256 };
      }

      const objHits = raycaster.intersectObjects(interactableMeshes, false);
      if (objHits.length > 0) {
        const interactableId = objHits[0]!.object.userData.interactableId as string;
        const p2 = world3DTo2D(objHits[0]!.point.x, objHits[0]!.point.z);
        return { interactableId, worldX: p2.x, worldY: p2.y };
      }

      const floorHit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(floorPlane, floorHit)) {
        const p2 = world3DTo2D(floorHit.x, floorHit.z);
        return { worldX: p2.x, worldY: p2.y };
      }
      return null;
    },

    projectWorldToScreen(wx, wy, height3d, viewW, viewH) {
      const p3 = world2DTo3D(wx, wy);
      projVec.set(p3.x, height3d, p3.z);
      projVec.project(camera);
      if (projVec.z > 1) return null;
      return {
        x: (projVec.x * 0.5 + 0.5) * viewW,
        y: (-projVec.y * 0.5 + 0.5) * viewH,
      };
    },

    dispose() {
      disposed = true;
      for (const entry of avatarMap.values()) {
        entry.texture.dispose();
        (entry.plane.material as THREE.Material).dispose();
        entry.plane.geometry.dispose();
      }
      avatarMap.clear();
      for (const tv of tvScreens) tv.tex.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
