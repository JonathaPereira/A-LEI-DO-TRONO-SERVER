/**
 * Hybrid HD-2D Engine for the Medieval Hall:
 * - Three.js PBR 3D environment using real CC0 Poly Haven GLTF models & PBR textures
 *   (wood floor, stone wall, banquet table, carved chairs, lanterns, kite shields)
 *   + animated fireplace light, steampunk workbench gears, 3 live clickable TVs and two adaptive tables.
 * - Articulated Three.js characters with world-space nametags.
 * - Zero-FPS pause when the app is hidden or in background (playing games).
 * - Clean dispose() releasing GPU/WebGL resources on unmount or mode switch.
 */

import {
  ACESFilmicToneMapping,
  AmbientLight,
  Box3,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  Group,
  HemisphereLight,
  LinearFilter,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PCFSoftShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  OrthographicCamera,
  WebGLRenderTarget,
  Plane,
  PlaneGeometry,
  PointLight,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  TextureLoader,
  Texture,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { createCourtier } from './avatar-3d';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  hallTables,
  hallDaylight,
  MAIN_TABLE_DEFAULTS,
  getMainSeatGeometry,
  type TableTier,
} from './model';
import {
  paintView,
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

interface AvatarEntry {
  readonly group: Group;
  readonly plane: Mesh;
  readonly ring: Mesh;
  actor: ReturnType<typeof createCourtier>;
  appearance: string;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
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
  spotlight(id: string): { left: number; top: number; width: number; height: number } | null;
  dispose(): void;
}

function makeRugTexture(): CanvasTexture {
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
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeBannerTexture(): CanvasTexture {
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
    g.textAlign = 'center';
    g.font = 'bold 25px Georgia';
    g.fillText('FELIZ', 64, 86);
    g.fillText('ANO', 64, 114);
    g.fillText('NOVO', 64, 142);
    g.font = 'bold 36px Georgia';
    g.fillText('2027', 64, 193);
    g.font = '28px serif';
    g.fillText('✦', 64, 50);
    g.fillText('◆', 64, 226);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makePlaque(title: string, sub: string): CanvasTexture {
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
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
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

function drawLabel(ctx: CanvasRenderingContext2D, ch: RenderableCharacter) {
  ctx.clearRect(0, 0, 256, 52);
  const isDeafened = Boolean(ch.deafened),
    isAfk = Boolean(ch.afk),
    isSleeping = isAfk,
    isSpeaking = ch.speaking && !ch.muted && !isDeafened;
  // Name pill + clear mute/deafen icons above head
  const headTopY = 26;
  const label = (ch.isSelf ? ch.name + ' (Você)' : ch.name) + (isAfk ? ' · zZ' : '');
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
  ctx.fillText(label, 128 - badgeExtra / 2, headTopY - 1, pillW - badgeExtra - 16);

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

function normalizeGltfModel(src: Object3D, targetHeight: number): Group {
  const clone = src.clone(true);
  const box = new Box3().setFromObject(clone);
  const size = new Vector3();
  box.getSize(size);
  const s = targetHeight / Math.max(0.001, size.y);
  clone.scale.setScalar(s);
  const box2 = new Box3().setFromObject(clone);
  const center = new Vector3();
  box2.getCenter(center);
  clone.position.x -= center.x;
  clone.position.z -= center.z;
  clone.position.y -= box2.min.y;
  const wrap = new Group();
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
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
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
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new Scene();
  scene.background = new Color(0x0b100d);
  scene.fog = new FogExp2(0x0b100d, 0.014);

  const pmrem = new PMREMGenerator(renderer);
  const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.55;

  const camera = new PerspectiveCamera(36, 16 / 9, 0.1, 120);
  camera.position.set(0, 10.6, 15.8);

  const orbit = { theta: 0, phi: 0.92, radius: 18.5, targetX: 0 };

  // Lighting
  scene.add(new AmbientLight(0xffe7c2, 0.5));
  scene.add(new HemisphereLight(0xffe7c2, 0x2a1f16, 0.85));
  const keyLight = new DirectionalLight(0xffe2b3, 1.75);
  keyLight.position.set(-7, 16, 11);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -16;
  keyLight.shadow.camera.right = 28;
  keyLight.shadow.camera.top = 12;
  keyLight.shadow.camera.bottom = -12;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fireLight = new PointLight(0xff7b29, 8.2, 18, 1.4);
  fireLight.position.set(0, 1.5, -4.5);
  scene.add(fireLight);

  const texLoader = new TextureLoader();
  const loadPbr = (url: string, repX: number, repY: number, srgb: boolean) => {
    const tex = texLoader.load(url);
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set(repX, repY);
    if (srgb) tex.colorSpace = SRGBColorSpace;
    return tex;
  };

  const floorMat = new MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/floor_Diffuse.jpg', 4, 5, true),
    normalMap: loadPbr('./hall-3d/tex/floor_nor_gl.jpg', 4, 5, false),
    roughnessMap: loadPbr('./hall-3d/tex/floor_Rough.jpg', 4, 5, false),
    roughness: 0.82,
    metalness: 0.05,
  });
  const floor = new Mesh(new BoxGeometry(20, 0.4, 22), floorMat);
  floor.position.set(0, -0.2, 4);
  floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = new MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/wall_Diffuse.jpg', 3.8, 2.6, true),
    normalMap: loadPbr('./hall-3d/tex/wall_nor_gl.jpg', 3.8, 2.6, false),
    roughnessMap: loadPbr('./hall-3d/tex/wall_Rough.jpg', 3.8, 2.6, false),
    roughness: 0.9,
  });
  const backWall = new Mesh(new BoxGeometry(20, 10, 0.6), wallMat);
  backWall.position.set(0, 5, -6.5);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const leftWall = new Mesh(new BoxGeometry(0.6, 10, 22), wallMat);
  leftWall.position.set(-9.7, 5, 4);
  leftWall.receiveShadow = true;
  scene.add(leftWall);

  const rightWall = leftWall.clone();
  rightWall.position.x = 9.7;
  scene.add(rightWall);
  const trimStoneMat = new MeshStandardMaterial({
    color: 0x3b3530,
    roughness: 0.88,
    metalness: 0.06,
  });
  const darkWoodMat = new MeshStandardMaterial({
    color: 0x3b2415,
    roughness: 0.62,
    metalness: 0.08,
  });
  const oakPbrMat = new MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/floor_Diffuse.jpg', 1.2, 1.2, true),
    normalMap: loadPbr('./hall-3d/tex/floor_nor_gl.jpg', 1.2, 1.2, false),
    color: 0x7c5436,
    roughness: 0.62,
    metalness: 0.06,
  });
  const goldMat = new MeshStandardMaterial({
    color: 0xd9b24c,
    roughness: 0.28,
    metalness: 0.85,
  });
  const ironMat = new MeshStandardMaterial({
    color: 0x1c2023,
    roughness: 0.45,
    metalness: 0.82,
  });

  // Rug under main table (Royal Purple & Gold tapestry)
  const rug = new Mesh(
    new PlaneGeometry(14.4, 7.5),
    new MeshStandardMaterial({ map: makeRugTexture(), roughness: 0.94 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0.75, 0.015, 0.15);
  rug.receiveShadow = true;
  scene.add(rug);

  // Sculpted Medieval Stone Fireplace (PBR masonry, hearth slab, side pillars, chimney, logs, iron grate & layered flames!)
  const fpStoneMat = new MeshStandardMaterial({
    map: loadPbr('./hall-3d/tex/wall_Diffuse.jpg', 1.3, 1.1, true),
    normalMap: loadPbr('./hall-3d/tex/wall_nor_gl.jpg', 1.3, 1.1, false),
    roughnessMap: loadPbr('./hall-3d/tex/wall_Rough.jpg', 1.3, 1.1, false),
    color: 0xa69c92,
    roughness: 0.92,
  });
  // Hearth floor slab
  const fpHearth = new Mesh(new BoxGeometry(4.2, 0.22, 1.9), trimStoneMat);
  fpHearth.position.set(0, 0.11, -5.65);
  fpHearth.receiveShadow = true;
  scene.add(fpHearth);
  // Left & Right heavy masonry piers
  for (const px of [-1.42, 1.42]) {
    const pier = new Mesh(new BoxGeometry(0.96, 2.35, 1.35), fpStoneMat);
    pier.position.set(px, 1.3, -5.8);
    pier.castShadow = true;
    pier.receiveShadow = true;
    scene.add(pier);
  }
  // Upper stone lintel + chimney breast rising to ceiling
  const fpLintel = new Mesh(new BoxGeometry(3.82, 0.72, 1.4), fpStoneMat);
  fpLintel.position.set(0, 2.2, -5.78);
  fpLintel.castShadow = true;
  scene.add(fpLintel);
  const fpChimney = new Mesh(new BoxGeometry(2.5, 3.8, 1.05), fpStoneMat);
  fpChimney.position.set(0, 4.5, -5.92);
  fpChimney.castShadow = true;
  scene.add(fpChimney);
  // Thick carved oak mantel shelf
  const fpMantel = new Mesh(new BoxGeometry(4.15, 0.24, 1.58), oakPbrMat);
  fpMantel.position.set(0, 2.62, -5.72);
  fpMantel.castShadow = true;
  scene.add(fpMantel);
  // Deep soot-dark firebox + glowing ember bed
  const fireBack = new Mesh(
    new BoxGeometry(1.9, 1.68, 0.45),
    new MeshStandardMaterial({ color: 0x0e0907, roughness: 0.96 }),
  );
  fireBack.position.set(0, 1.02, -6.15);
  scene.add(fireBack);
  const emberBed = new Mesh(
    new BoxGeometry(1.65, 0.16, 0.72),
    new MeshStandardMaterial({
      color: 0x260b04,
      emissive: 0xd9480f,
      emissiveIntensity: 1.55,
      roughness: 0.85,
    }),
  );
  emberBed.position.set(0, 0.26, -5.68);
  scene.add(emberBed);
  // Crossed 3D firewood logs
  const logMat = new MeshStandardMaterial({ color: 0x361e10, roughness: 0.92 });
  for (const [lx, ry, rz] of [
    [-0.18, 0.45, 0.18],
    [0.2, -0.5, -0.15],
    [0, 0.08, 0.05],
  ] as const) {
    const log = new Mesh(new CylinderGeometry(0.11, 0.12, 1.25, 8), logMat);
    log.rotation.set(Math.PI / 2, ry, Math.PI / 2 + rz);
    log.position.set(lx, 0.44, -5.62);
    scene.add(log);
  }
  // Wrought-iron fire grate bars
  for (let gx = -0.68; gx <= 0.69; gx += 0.34) {
    const bar = new Mesh(new CylinderGeometry(0.028, 0.028, 0.56, 6), ironMat);
    bar.position.set(gx, 0.5, -5.24);
    scene.add(bar);
  }
  const grateRail = new Mesh(new BoxGeometry(1.56, 0.05, 0.05), ironMat);
  grateRail.position.set(0, 0.72, -5.24);
  scene.add(grateRail);

  // Layered flickering flames (outer orange + inner golden core)
  const flames: Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const isCore = i >= 3;
    const f = new Mesh(
      new ConeGeometry(isCore ? 0.14 : 0.24, isCore ? 0.62 : 0.98, 7),
      new MeshBasicMaterial({ color: isCore ? 0xfef08a : i % 2 ? 0xf97316 : 0xf59e0b }),
    );
    f.position.set(((i % 3) - 1) * 0.32, isCore ? 0.68 : 0.78, isCore ? -5.54 : -5.62);
    scene.add(f);
    flames.push(f);
  }

  // Banners M&N
  const bannerMat = new MeshStandardMaterial({ map: makeBannerTexture(), roughness: 0.78 });
  for (const bx of [-5.2, 5.2]) {
    const pole = new Mesh(new CylinderGeometry(0.045, 0.045, 1.5, 8), goldMat);
    pole.rotation.z = Math.PI / 2;
    pole.position.set(bx, 5.05, -6.12);
    scene.add(pole);
    const cloth = new Mesh(new BoxGeometry(1.25, 2.35, 0.06), bannerMat);
    cloth.position.set(bx, 3.85, -6.12);
    cloth.castShadow = true;
    scene.add(cloth);
  }

  // 3 Clickable Wall TVs
  const tvHitMeshes: Mesh[] = [];
  const tvScreens: {
    readonly id: number;
    readonly canvas: HTMLCanvasElement;
    readonly ctx: CanvasRenderingContext2D;
    readonly tex: CanvasTexture;
    lastKey: string;
  }[] = [];

  const tvCoords = [
    { id: 0, x: -3.2, y: 3.75, z: -6.08 },
    { id: 1, x: 0.0, y: 4.15, z: -5.34 },
    { id: 2, x: 3.2, y: 3.75, z: -6.08 },
  ];
  for (const spec of tvCoords) {
    const frame = new Mesh(
      new BoxGeometry(2.38, 1.42, 0.14),
      new MeshStandardMaterial({ color: 0x161d19, roughness: 0.3, metalness: 0.7 }),
    );
    frame.position.set(spec.x, spec.y, spec.z);
    frame.castShadow = true;
    scene.add(frame);

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 144;
    const ctx = c.getContext('2d')!;
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    const scr = new Mesh(new PlaneGeometry(2.16, 1.22), new MeshBasicMaterial({ map: tex }));
    scr.position.set(spec.x, spec.y, spec.z + 0.08);
    scr.userData = { tvId: spec.id };
    scene.add(scr);
    tvHitMeshes.push(scr);
    tvScreens.push({ id: spec.id, canvas: c, ctx, tex, lastKey: '' });
  }

  // Interactive workshop, noticeboard and mirror
  const interactableMeshes: Mesh[] = [];

  // Settings Steampunk Workbench (left wall — carved oak desk, tool backboard, brass gears)
  const settingsPos = world2DTo3D(145, 415);
  const wbDesk = new Mesh(new BoxGeometry(1.75, 1.05, 3.1), oakPbrMat);
  wbDesk.position.set(settingsPos.x, 0.52, settingsPos.z);
  wbDesk.castShadow = true;
  wbDesk.receiveShadow = true;
  wbDesk.userData = { interactableId: 'settings' };
  scene.add(wbDesk);
  interactableMeshes.push(wbDesk);
  const wbTop = new Mesh(new BoxGeometry(1.92, 0.12, 3.25), darkWoodMat);
  wbTop.position.set(settingsPos.x, 1.08, settingsPos.z);
  scene.add(wbTop);
  wbTop.userData.interactableId = 'settings';
  interactableMeshes.push(wbTop);
  const wbBoard = new Mesh(new BoxGeometry(2.12, 1.84, 0.15), darkWoodMat);
  const workshop = new Group();
  workshop.position.set(settingsPos.x, 1.14, settingsPos.z - 0.72);
  workshop.rotation.y = 0.42;
  scene.add(workshop);
  wbBoard.position.y = 0.92;
  workshop.add(wbBoard);
  function tool(mesh: Mesh, x: number, y: number, z: number, angle = 0) {
    mesh.position.set(x, y, z);
    mesh.rotation.z = angle;
    mesh.userData.interactableId = 'settings';
    workshop.add(mesh);
    interactableMeshes.push(mesh);
  }
  tool(
    new Mesh(
      new PlaneGeometry(2.06, 0.7),
      new MeshBasicMaterial({
        map: makePlaque('Configurações', 'Áudio e vídeo · E'),
        transparent: true,
      }),
    ),
    0,
    0.39,
    0.1,
  );
  const cog = new Group();
  cog.position.set(-0.44, 1.29, 0.17);
  workshop.add(cog);
  const wheel = new Mesh(new RingGeometry(0.135, 0.343, 32), goldMat);
  cog.add(wheel);
  const tooth = new BoxGeometry(0.123, 0.155, 0.08);
  for (let i = 0; i < 12; i++) {
    const a = (Math.PI * i) / 6,
      m = new Mesh(tooth, goldMat);
    m.rotation.z = a;
    m.position.set(-Math.sin(a) * 0.363, Math.cos(a) * 0.363, 0);
    cog.add(m);
  }
  wbBoard.userData.interactableId = 'settings';
  interactableMeshes.push(wbBoard);
  tool(new Mesh(new BoxGeometry(0.09, 0.84, 0.08), oakPbrMat), 0.47, 1.2, 0.17, -0.63);
  tool(new Mesh(new BoxGeometry(0.46, 0.18, 0.13), goldMat), 0.69, 1.51, 0.17, -0.63);
  tool(new Mesh(new BoxGeometry(0.055, 0.69, 0.07), goldMat), 0.4, 1.34, 0.28, 0.63);
  tool(
    new Mesh(new BoxGeometry(0.13, 0.39, 0.13), new MeshStandardMaterial({ color: 0xcd5130 })),
    0.69,
    0.96,
    0.28,
    0.63,
  );
  // Chat Mural #Geral (upper-left — framed corkboard with pinned notes)
  const chatPos = world2DTo3D(185, 215);
  const muralFrame = new Mesh(new BoxGeometry(2.05, 1.48, 0.12), darkWoodMat);
  muralFrame.position.set(chatPos.x, 2.35, -6.12);
  muralFrame.userData = { interactableId: 'chat' };
  scene.add(muralFrame);
  interactableMeshes.push(muralFrame);
  const muralCork = new Mesh(
    new BoxGeometry(1.82, 1.24, 0.14),
    new MeshStandardMaterial({ color: 0x7c5330, roughness: 0.9 }),
  );
  muralCork.position.set(chatPos.x, 2.35, -6.1);
  scene.add(muralCork);
  for (const [nx, ny, col] of [
    [-0.45, 0.22, 0xfef08a],
    [0.12, 0.18, 0xbfdbfe],
    [0.52, -0.15, 0xfecdd3],
    [-0.2, -0.25, 0xd9f99d],
  ] as const) {
    const note = new Mesh(
      new PlaneGeometry(0.36, 0.42),
      new MeshStandardMaterial({ color: col, roughness: 0.85 }),
    );
    note.position.set(chatPos.x + nx, 2.35 + ny, -6.02);
    scene.add(note);
  }

  // Ornate Standing Mirror (upper-right — gold frame + reflective glass!)
  const mirrorPos = world2DTo3D(1085, 255);
  const mirrorGrp = new Group();
  mirrorGrp.position.set(mirrorPos.x, 0, -5.55);
  mirrorGrp.rotation.y = -0.35;
  const mirrorFrame = new Mesh(new BoxGeometry(1.42, 2.55, 0.16), goldMat);
  mirrorFrame.position.y = 1.42;
  mirrorFrame.castShadow = true;
  mirrorFrame.userData = { interactableId: 'avatar' };
  mirrorGrp.add(mirrorFrame);
  interactableMeshes.push(mirrorFrame);
  function surface() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 360;
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = LinearFilter;
    return {
      ctx: canvas.getContext('2d')!,
      tex,
      material: new MeshBasicMaterial({ map: tex, toneMapped: false }),
    };
  }
  // Only the actual meshes of nearby characters and lights are visible to this camera.
  const reflection = new WebGLRenderTarget(256, 360);
  reflection.texture.repeat.x = -1;
  reflection.texture.offset.x = 1;
  const glass = new MeshBasicMaterial({ map: reflection.texture, toneMapped: false });
  const mirrorCamera = new OrthographicCamera(-1.54, 1.54, 3, -0.9, 0.1, 4.45);
  mirrorCamera.position.set(mirrorPos.x, 0, -6.12);
  mirrorCamera.lookAt(mirrorPos.x, 0, 0);
  mirrorCamera.layers.set(1);
  scene.traverse((o) => {
    if (o instanceof AmbientLight || o instanceof DirectionalLight || o instanceof HemisphereLight)
      o.layers.enable(1);
  });
  const mirrorColor = new Color(0x426474);

  const windows = [-1, 1].map((side) => {
    const view = surface();
    const pane = new Mesh(new PlaneGeometry(1.64, 2.28), view.material);
    pane.position.set(side * 7.21, 4.15, -6.13);
    scene.add(pane);
    return { ...view, wx: side < 0 ? 360 : 940 };
  });
  let lastDay: boolean | undefined,
    lastBurst = false,
    hadReflection = true;
  const mirrorGlass = new Mesh(new PlaneGeometry(1.28, 2.39), glass);
  mirrorGlass.position.set(0, 1.42, 0.09);
  mirrorGrp.add(mirrorGlass);
  const mirrorStand = new Mesh(new BoxGeometry(1.5, 0.16, 0.55), darkWoodMat);
  mirrorStand.position.y = 0.08;
  mirrorGrp.add(mirrorStand);
  mirrorGrp.scale.set(1.58, 1.12, 1);
  scene.add(mirrorGrp);

  const tables = hallTables(286).map((t) => {
    const holder = new Group();
    holder.position.x = world2DTo3D(t.x, 465).x;
    const slab = new Mesh(new BoxGeometry(1, 0.16, 1.9), oakPbrMat);
    slab.position.y = 0.97;
    holder.add(slab);
    for (const x of [-0.42, 0.42])
      for (const z of [-0.76, 0.76]) {
        const leg = new Mesh(new BoxGeometry(0.065, 0.94, 0.18), darkWoodMat);
        leg.position.set(x, 0.47, z);
        holder.add(leg);
      }
    scene.add(holder);
    return holder;
  });
  const chairsGroup = new Group();
  scene.add(chairsGroup);

  const velvetMat = new MeshStandardMaterial({
    color: 0x3b1f5e,
    roughness: 0.88,
    metalness: 0.05,
  });

  function buildWideBanquetChair(): Group {
    const ch = new Group();
    // 4 sturdy oak legs
    for (const lx of [-0.46, 0.46]) {
      for (const lz of [-0.4, 0.4]) {
        const leg = new Mesh(new BoxGeometry(0.11, 0.58, 0.11), darkWoodMat);
        leg.position.set(lx, 0.29, lz);
        leg.castShadow = true;
        ch.add(leg);
      }
    }
    // Wide solid oak seat frame + plush royal-purple cushion
    const seatFrame = new Mesh(new BoxGeometry(1.12, 0.14, 0.96), oakPbrMat);
    seatFrame.position.set(0, 0.6, 0);
    seatFrame.castShadow = true;
    seatFrame.receiveShadow = true;
    ch.add(seatFrame);
    const cushion = new Mesh(new BoxGeometry(0.98, 0.11, 0.84), velvetMat);
    cushion.position.set(0, 0.7, 0.02);
    ch.add(cushion);

    // Low backrest with oak frame, velvet padding & gold finials
    const backFrame = new Mesh(new BoxGeometry(1.12, 0.45, 0.14), oakPbrMat);
    backFrame.position.set(0, 0.88, -0.42);
    backFrame.castShadow = true;
    ch.add(backFrame);
    const backPad = new Mesh(new BoxGeometry(0.88, 0.29, 0.16), velvetMat);
    backPad.position.set(0, 0.88, -0.42);
    ch.add(backPad);
    for (const fx of [-0.52, 0.52]) {
      const finial = new Mesh(new SphereGeometry(0.08, 10, 8), goldMat);
      finial.position.set(fx, 1.14, -0.42);
      ch.add(finial);
    }

    // Comfortable side armrests
    for (const ax of [-0.52, 0.52]) {
      const arm = new Mesh(new BoxGeometry(0.11, 0.1, 0.82), darkWoodMat);
      arm.position.set(ax, 0.96, -0.02);
      arm.castShadow = true;
      ch.add(arm);
      const post = new Mesh(new BoxGeometry(0.09, 0.34, 0.09), darkWoodMat);
      post.position.set(ax, 0.78, 0.32);
      ch.add(post);
    }
    return ch;
  }

  let lastRenderedTier: TableTier | null = null;

  const chairTemplate = buildWideBanquetChair();
  const rebuildChairs = (tier: TableTier) => {
    while (chairsGroup.children.length > tier) chairsGroup.remove(chairsGroup.children.at(-1)!);
    const count = tier;
    for (let i = 0; i < count; i++) {
      const g = getMainSeatGeometry(i, tier);
      const posX = world2DTo3D(g.x, MAIN_TABLE_DEFAULTS.cy).x;
      // Wide chairs tucked closely & symmetrically along the banquet table edges
      const chairZ = g.isBack ? -1.62 : 1.62;
      const ch = chairsGroup.children[i] ?? chairTemplate.clone();
      ch.scale.set(0.78, 0.84, 0.78);
      ch.position.set(posX, 0, chairZ);
      ch.rotation.y = g.isBack ? 0 : Math.PI;
      if (!ch.parent) chairsGroup.add(ch);
    }
  };
  rebuildChairs(4);

  // Async load Poly Haven CC0 GLTF models (non-blocking!)
  const gltfLoader = new GLTFLoader();
  const loadGltf = (url: string) =>
    new Promise<Group>((resolve, reject) => {
      gltfLoader.load(
        url,
        (gltf) => {
          gltf.scene.traverse((o) => {
            if ((o as Mesh).isMesh) {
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
      const model = normalizeGltfModel(tblRes.value, 1.04);
      const size = new Box3().setFromObject(model).getSize(new Vector3());
      model.scale.set(1 / size.x, 1, 1.92 / size.z);
      for (const table of tables) {
        table.traverse((o) => {
          if (o instanceof Mesh) o.geometry.dispose();
        });
        table.clear();
        table.add(model.clone());
      }
    }
    if (lanRes.status === 'fulfilled') {
      for (const lx of [-1.62, 1.62]) {
        const lan = normalizeGltfModel(lanRes.value, 0.56);
        lan.position.set(lx, 2.74, -5.52);
        scene.add(lan);
      }
      const centerLan = normalizeGltfModel(lanRes.value, 0.44);
      centerLan.position.set(tables[0]!.position.x, 1.04, 0);
      scene.add(centerLan);
    }
    if (shRes.status === 'fulfilled') {
      for (const sx of [-8.75, 8.75]) {
        const sh = normalizeGltfModel(shRes.value, 1.45);
        sh.position.set(sx, 3.95, -6.12);
        scene.add(sh);
      }
    }
  });

  // Keep rig geometry stable across socket updates and animation frames.
  const avatarMap = new Map<string, AvatarEntry>();
  const avatarsGroup = new Group();
  scene.add(avatarsGroup);

  const getOrCreateAvatar = (ch: RenderableCharacter): AvatarEntry => {
    const id = ch.id,
      appearance = JSON.stringify(ch.avatar);

    const existing = avatarMap.get(id);
    if (existing) {
      if (existing.appearance !== appearance) {
        existing.group.remove(existing.actor.root);
        existing.actor.dispose();
        existing.actor = createCourtier(ch.avatar);
        existing.appearance = appearance;
        existing.group.add(existing.actor.root);
      }
      return existing;
    }
    const actor = createCourtier(ch.avatar);

    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 52;
    const ctx = c.getContext('2d')!;
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.minFilter = LinearFilter;
    const mat = new MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.1,
      side: DoubleSide,
    });
    const plane = new Mesh(new PlaneGeometry(1.78, 0.362), mat);
    plane.position.y = 0.78;
    const shadow = new Mesh(
      new CircleGeometry(0.45, 20),
      new MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.025;
    const ring = new Mesh(
      new RingGeometry(0.48, 0.64, 24),
      new MeshBasicMaterial({
        color: 0x4ade80,
        side: DoubleSide,
        transparent: true,
        opacity: 0,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.032;
    const group = new Group();
    group.add(shadow, ring, plane, actor.root);
    avatarsGroup.add(group);
    const entry: AvatarEntry = {
      group,
      plane,
      ring,
      actor,
      appearance,
      ctx,
      texture: tex,
      lastKey: '',
      lastRedrawTime: -1,
    };
    avatarMap.set(id, entry);
    return entry;
  };

  const raycaster = new Raycaster();
  const pointerNdc = new Vector2();
  const floorPlane = new Plane(new Vector3(0, 1, 0), 0);
  const projVec = new Vector3();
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
      cog.rotation.z = t * 0.4;
      const day = hallDaylight(new Date().getHours());
      const burst = !day && frame.fireworks.length > 0;
      if (lastDay !== day || burst || lastBurst) {
        for (const pane of windows) {
          paintView(pane.ctx, frame, pane.wx, day);
          pane.tex.needsUpdate = true;
        }
        lastDay = day;
        lastBurst = burst;
      }
      if (lastRenderedTier !== frame.tableTier) {
        lastRenderedTier = frame.tableTier;
        rebuildChairs(frame.tableTier);
      }
      hallTables(frame.tableWidth).forEach((table, index) => {
        tables[index]!.scale.x = table.width * SCALE_X;
      });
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

      // Fit both tables and the wall stations, including on narrower screens.
      const camWorldCenterX = frame.cameraX + 630;
      const targetCamX3d = world2DTo3D(camWorldCenterX, 465).x;
      if (!freeCamera) {
        const fit = Math.max(1, 1.76 / camera.aspect);
        camera.position.set(targetCamX3d, 1.55 + 9.2 * fit, -0.4 + 17.6 * fit);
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
        const entry = getOrCreateAvatar(ch);
        const p3 = world2DTo3D(ch.x, ch.y);
        const rear = ch.seatIdx !== null && ch.seatIdx < perSide;
        const z = ch.seated ? (rear ? -1.57 : 1.57) : p3.z;
        entry.group.position.set(p3.x, 0, z);
        const yaw = ch.seated ? (rear ? 0 : Math.PI) : Math.atan2(ch.facingX, ch.facingY);
        const body = entry.actor.root;
        const delta = yaw - body.rotation.y;
        const elapsed = t - entry.lastRedrawTime;
        body.rotation.y +=
          Math.atan2(Math.sin(delta), Math.cos(delta)) *
          (entry.lastKey ? 1 - Math.exp(-18 * elapsed) : 1);
        entry.lastRedrawTime = t;
        const nearLabel = ch.seated && !rear && !freeCamera;
        const atMirror = !ch.seated && Math.abs(ch.x - 1085) < 135 && ch.y < 390 && !freeCamera;
        entry.plane.quaternion.copy(camera.quaternion);
        entry.plane.position.set(
          0,
          atMirror ? 3.65 : nearLabel ? 0.27 : 1.64 + ch.avatar.height * 1.04,
          nearLabel ? 0.92 : 0,
        );
        const isSpeaking = ch.speaking && !ch.muted && !ch.deafened;
        entry.actor.pose(
          ch.seated,
          ch.walking ? ch.walkPhase : null,
          isSpeaking,
          ch.blinkClosed,
          Boolean(ch.afk),
          t,
        );
        (entry.ring.material as MeshBasicMaterial).opacity = isSpeaking
          ? 0.5 + Math.sin(t * 10) * 0.25
          : 0;
        const key = [ch.name, ch.muted, ch.deafened, ch.afk, isSpeaking].join('|');
        if (key !== entry.lastKey) {
          entry.lastKey = key;
          drawLabel(entry.ctx, ch);
          entry.texture.needsUpdate = true;
        }
      }
      // Remove disconnected avatars
      for (const [id, entry] of avatarMap.entries()) {
        if (!activeIds.has(id)) {
          avatarsGroup.remove(entry.group);
          entry.actor.dispose();
          entry.texture.dispose();
          entry.group.traverse((obj) => {
            if (obj instanceof Mesh) {
              obj.geometry.dispose();
              (obj.material as Material).dispose();
            }
          });
          avatarMap.delete(id);
        }
      }

      const reflects = frame.characters.some((ch) => Math.abs(ch.x - 1085) < 135 && ch.y < 395);
      if (reflects || hadReflection) {
        const background = scene.background;
        scene.background = mirrorColor;
        renderer.setRenderTarget(reflection);
        renderer.shadowMap.autoUpdate = false;
        renderer.render(scene, mirrorCamera);
        renderer.shadowMap.autoUpdate = true;
        renderer.setRenderTarget(null);
        scene.background = background;
      }
      hadReflection = reflects;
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

      const floorHit = new Vector3();
      if (raycaster.ray.intersectPlane(floorPlane, floorHit)) {
        const p2 = world3DTo2D(floorHit.x, floorHit.z);
        return { worldX: p2.x, worldY: p2.y };
      }
      return null;
    },

    spotlight(id) {
      if (id !== 'table' && id !== 'tvs') return null;
      const bounds = canvas.getBoundingClientRect();
      const points: Vector3[] = [];
      for (const obj of id === 'tvs' ? tvHitMeshes : tables) {
        const box = new Box3().setFromObject(obj);
        for (const x of [box.min.x, box.max.x])
          for (const y of [box.min.y, box.max.y])
            for (const z of [box.min.z, box.max.z])
              points.push(new Vector3(x, y, z).project(camera));
      }
      const xs = points.map((p) => ((p.x + 1) * bounds.width) / 2),
        ys = points.map((p) => ((1 - p.y) * bounds.height) / 2);
      const pad = 12;
      return {
        left: bounds.left + Math.min(...xs) - pad,
        top: bounds.top + Math.min(...ys) - pad,
        width: Math.max(...xs) - Math.min(...xs) + pad * 2,
        height: Math.max(...ys) - Math.min(...ys) + pad * 2,
      };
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
      reflection.dispose();
      // Imported assets, cloned chairs and procedural props share textures and materials.
      const resources = new Set<{ dispose(): void }>();
      scene.traverse((obj) => {
        if (!(obj instanceof Mesh)) return;
        resources.add(obj.geometry);
        for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
          resources.add(mat);
          for (const value of Object.values(mat))
            if (value instanceof Texture && value !== reflection.texture) resources.add(value);
        }
      });
      resources.forEach((resource) => resource.dispose());
      avatarMap.clear();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
