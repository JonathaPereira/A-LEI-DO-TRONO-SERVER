import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  Scene,
  SphereGeometry,
  TorusGeometry,
  WebGLRenderer,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HallAvatarConfig } from './model';

const gold = '#efba56',
  ink = '#171522',
  leather = '#482a21';
const sides = [-1, 1];

// Bake each rigid part into one vertex-colored mesh. Walking only moves joints.
function part(parent: Group) {
  const shapes: BufferGeometry[] = [];
  function put(g: BufferGeometry, color: string, x: number, y: number, z: number, roll = 0) {
    const tint = new Color(color),
      n = g.getAttribute('position').count;
    const data = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) tint.toArray(data, i * 3);
    g.setAttribute('color', new Float32BufferAttribute(data, 3));
    shapes.push(g.rotateZ(roll).translate(x, y, z));
  }
  return {
    oval: (
      color: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      roll = 0,
    ) => put(new SphereGeometry(1, 14, 10).scale(w, h, d), color, x, y, z, roll),
    box: (
      color: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      roll = 0,
    ) => put(new BoxGeometry(w, h, d), color, x, y, z, roll),
    ring: (color: string, x: number, y: number, z: number, r: number, tube: number, flat = false) =>
      put(new TorusGeometry(r, tube, 6, 24).rotateX(flat ? Math.PI / 2 : 0), color, x, y, z),
    cone: (color: string, x: number, y: number, z: number, r: number, h: number, roll = 0) =>
      put(new ConeGeometry(r, h, 16), color, x, y, z, roll),
    finish(material: MeshStandardMaterial) {
      const mesh = new Mesh(mergeGeometries(shapes), material);
      for (const g of shapes) g.dispose();
      mesh.layers.enable(1);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    },
  };
}

function sculptHead(p: ReturnType<typeof part>, a: HallAvatarConfig) {
  const hair = a.hairColor,
    hat = a.headgearColor,
    style = a.hairStyle;
  const w = a.faceShape === 'round' ? 0.354 : a.faceShape === 'long' ? 0.296 : 0.325;
  p.oval(a.skin, 0, 0, 0, w, 0.352, 0.322);
  if (a.faceShape === 'square') p.oval(a.skin, 0, -0.148, 0.018, 0.309, 0.2, 0.28);
  for (const side of sides) {
    p.oval(a.skin, side * w, -0.035, 0, 0.066, 0.088, 0.064);
    p.oval(
      hair,
      side * 0.13,
      0.077,
      0.297,
      0.076,
      a.brows === 'thin' ? 0.012 : a.brows === 'thick' ? 0.029 : 0.02,
      0.019,
      side * (a.brows === 'arched' ? -0.32 : 0.12),
    );
  }
  p.oval(a.skin, 0, -0.083, 0.313, 0.042, 0.037, 0.043);
  if (a.beard !== 'none') {
    if (a.beard !== 'mustache') {
      p.oval(
        hair,
        0,
        -0.267,
        0.157,
        a.beard === 'goatee' ? 0.108 : 0.242,
        a.beard === 'full' ? 0.165 : 0.096,
        0.146,
      );
      if (a.beard !== 'goatee')
        for (const side of sides)
          p.oval(hair, side * 0.207, -0.189, 0.16, 0.074, 0.151, 0.065, -side * 0.57);
    }
    if (a.beard !== 'stubble')
      for (const side of sides)
        p.oval(hair, side * 0.066, -0.132, 0.3, 0.082, 0.028, 0.026, -side * 0.21);
  }
  if (style !== 'bald') {
    const cropped = ['buzz', 'fade-low', 'mohawk'].includes(style);
    p.oval(hair, 0, 0.218, -0.044, w + 0.027, cropped ? 0.159 : 0.211, 0.33);
    p.oval(hair, 0, 0.075, -0.175, w + 0.012, 0.303, 0.191);
    if (style === 'afro' || style === 'black-power' || style.startsWith('curly')) {
      const large = style === 'afro' || style === 'black-power',
        r = large ? 0.411 : 0.319;
      const y = style === 'black-power' ? 0.35 : 0.255;
      p.oval(hair, 0, y, -0.084, r + 0.074, large ? 0.319 : 0.205, r);
      for (let i = 0; i < 22; i++) {
        const q = i * 2.4;
        p.oval(
          hair,
          Math.sin(q) * r,
          y + Math.cos(i * 4) * 0.073,
          Math.cos(q) * r - 0.082,
          0.122,
          0.135,
          0.128,
        );
      }
    }
    if (
      [
        'long-straight',
        'long-wavy',
        'dreads',
        'box-braids',
        'curly-long',
        'bob-cut',
        'twists',
      ].includes(style)
    ) {
      const length = style === 'bob-cut' ? 0.245 : style === 'twists' ? 0.195 : 0.408;
      for (let i = 0; i <= 12; i++) {
        const q = (i * Math.PI) / 12;
        const x = 0.326 * Math.cos(q),
          z = 0.047 - 0.325 * Math.sin(q);
        p.oval(
          hair,
          x,
          0.29 - length,
          z,
          0.085,
          length + 0.089,
          0.092,
          style === 'long-wavy' ? 0.15 * Math.cos(i) : 0,
        );
        if (style === 'box-braids' || style === 'twists')
          p.oval(gold, x, 0.275 - 2 * length, z, 0.047, 0.043, 0.048);
      }
    }
    if (style === 'ponytail' || style === 'manbun')
      p.oval(
        hair,
        0,
        style === 'manbun' ? 0.34 : 0.044,
        -0.359,
        0.177,
        style === 'manbun' ? 0.158 : 0.355,
        0.16,
      );
    if (style === 'mohawk') p.oval(hair, 0, 0.342, 0, 0.09, 0.182, 0.308);
    if (
      style === 'messy-med' ||
      style === 'fade-quiff' ||
      style === 'side-part' ||
      style === 'undercut'
    ) {
      for (let i = 0; i < 5; i++)
        p.oval(
          hair,
          (i - 2) * 0.105,
          0.29 + Math.cos(i) * 0.031,
          0.175,
          0.119,
          style === 'fade-quiff' ? 0.201 : 0.143,
          0.144,
          style === 'messy-med' ? Math.sin(i) * 0.64 : style === 'undercut' ? -0.96 : 0.74,
        );
    }
  }
  const frame = a.glassesColor;
  if (a.glasses !== 'none') {
    if (a.glasses !== 'monocle') p.box(frame, 0, 0.0, 0.359, 0.078, 0.022, 0.02);
    for (const side of sides) {
      if (side < 0 && a.glasses === 'monocle') continue;
      const x = side * 0.132;
      if (a.glasses === 'rect') {
        for (const s of sides) {
          p.box(frame, x, s * 0.078, 0.351, 0.216, 0.021, 0.021);
          p.box(frame, x + s * 0.103, 0, 0.351, 0.021, 0.16, 0.021);
        }
      } else if (a.glasses === 'visor') {
        p.box(frame, x, 0, 0.348, 0.27, 0.154, 0.045);
        p.box('#bbf6ff', x, 0.036, 0.376, 0.174, 0.014, 0.01);
      } else {
        p.ring(frame, x, 0, 0.349, 0.099, 0.016);
        if (a.glasses === 'shades') p.oval(ink, x, 0, 0.35, 0.096, 0.093, 0.015);
      }
      p.box(frame, side * 0.237, 0.015, 0.19, 0.022, 0.025, 0.326);
    }
  }
  switch (a.headgear) {
    case 'crown':
      p.ring(hat, 0, 0.359, 0, 0.327, 0.05, true);
      for (let i = 0; i < 8; i++)
        p.cone(
          hat,
          0.32 * Math.cos((i * Math.PI) / 4),
          0.443,
          0.32 * Math.sin((i * Math.PI) / 4),
          0.076,
          0.193,
        );
      p.oval('#c83450', 0, 0.405, 0.369, 0.039, 0.061, 0.034);
      break;
    case 'party27':
    case 'wizard':
      p.cone(hat, 0, 0.543, 0, a.headgear === 'wizard' ? 0.498 : 0.302, 0.62, 0.12);
      p.ring(gold, 0, 0.326, 0, 0.304, 0.028, true);
      p.oval(gold, -0.041, 0.86, 0, 0.05, 0.05, 0.05);
      break;
    case 'cap':
    case 'beanie':
      p.oval(hat, 0, 0.302, 0, 0.392, 0.251, 0.394);
      if (a.headgear === 'cap') p.oval(hat, 0, 0.24, 0.316, 0.354, 0.043, 0.248);
      else p.oval(hat, 0, 0.568, 0, 0.1, 0.107, 0.1);
      break;
    case 'halo':
      p.ring(hat, 0, 0.719, 0, 0.345, 0.024, true);
      break;
    case 'bandana':
      p.ring(hat, 0, 0.16, 0, 0.354, 0.056, true);
      break;
    case 'hood':
      p.oval(hat, 0, 0.097, -0.133, 0.428, 0.435, 0.386);
      break;
    case 'headset':
      p.ring(ink, 0, 0.065, -0.095, 0.409, 0.037);
      for (const s of sides) {
        p.oval(ink, s * 0.375, 0, 0, 0.091, 0.148, 0.129);
        p.oval(hat, s * 0.427, 0, 0, 0.066, 0.113, 0.109);
      }
      break;
  }
}

function dress(p: ReturnType<typeof part>, a: HallAvatarConfig) {
  const coat = a.cloak,
    gear = a.backColor;
  p.oval(coat, 0, 0.325, 0, 0.3, 0.415, 0.205);
  p.oval(a.skin, 0, 0.685, 0, 0.128, 0.151, 0.13);
  p.oval(leather, 0, 0.143, 0, 0.299, 0.061, 0.214);
  p.box(gold, 0, 0.143, 0.218, 0.098, 0.081, 0.022);
  switch (a.outfit) {
    case 'armor':
      p.oval('#8494a7', 0, 0.414, 0, 0.318, 0.274, 0.229);
      p.box(gold, 0, 0.436, 0.226, 0.061, 0.228, 0.02);
      break;
    case 'mage':
    case 'royal':
      p.cone(coat, 0, 0.062, 0, 0.394, 0.778);
      p.ring(gold, 0, 0.598, 0, 0.235, 0.032, true);
      break;
    case 'hoodie':
      p.oval(coat, 0, 0.602, -0.129, 0.339, 0.192, 0.214);
      p.oval(coat, 0, 0.255, 0.154, 0.175, 0.099, 0.071);
      break;
    case 'ranger':
      p.box(leather, 0, 0.393, 0.212, 0.065, 0.59, 0.025, 0.827);
      break;
    case 'jacket':
    case 'street':
      p.box(a.outfit === 'street' ? '#eee6cf' : ink, 0, 0.415, 0.19, 0.063, 0.451, 0.04);
      break;
    case 'noble':
      for (const s of sides) p.box(gold, s * 0.101, 0.41, 0.2, 0.022, 0.436, 0.026);
      break;
  }
  for (let i = 0; i < 3; i++) p.oval(gold, 0, 0.307 + i * 0.116, 0.218, 0.022, 0.022, 0.023);
  switch (a.backItem) {
    case 'shield':
      p.oval(gear, 0, 0.346, -0.232, 0.318, 0.35, 0.079);
      p.ring(gold, 0, 0.346, -0.266, 0.273, 0.024);
      p.oval(gold, 0, 0.346, -0.31, 0.078, 0.078, 0.032);
      break;
    case 'sword':
      p.box(gear, 0, 0.31, -0.254, 0.101, 1.02, 0.057, 0.66);
      p.box(gold, -0.209, 0.583, -0.264, 0.374, 0.06, 0.092, 0.66);
      p.box(leather, -0.281, 0.675, -0.261, 0.07, 0.21, 0.074, 0.66);
      break;
    case 'quiver':
      p.box(gear, 0, 0.341, -0.27, 0.222, 0.66, 0.155, 0.392);
      for (const i of [-1, 0, 1])
        p.box(gold, -0.14 + 0.062 * i, 0.714, -0.245, 0.021, 0.292, 0.024, 0.392);
      break;
    case 'lute':
      p.oval(gear, 0.077, 0.239, -0.24, 0.187, 0.224, 0.096);
      p.box(gear, -0.122, 0.567, -0.267, 0.077, 0.595, 0.064, 0.55);
      break;
    case 'cape':
      p.oval(gear, 0, 0.125, -0.242, 0.365, 0.582, 0.089);
      break;
    case 'backpack':
      p.box(gear, 0, 0.351, -0.285, 0.441, 0.474, 0.212);
      p.box(leather, 0, 0.355, -0.401, 0.447, 0.041, 0.022);
      break;
    case 'wings':
      for (const s of sides)
        for (let i = 0; i < 5; i++)
          p.oval(
            gear,
            s * (0.302 + i * 0.079),
            0.334 + i * 0.064,
            -0.245,
            0.064,
            0.18 + i * 0.03,
            0.055,
            -s * (0.08 + i * 0.066),
          );
      break;
  }
}

export function createCourtier(a: HallAvatarConfig) {
  const root = new Group(),
    hips = new Group(),
    head = new Group();
  root.add(hips);
  hips.add(head);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.69 });
  const face = part(head);
  sculptHead(face, a);
  face.finish(material);
  const eyes = part(head);
  for (const s of sides) {
    eyes.oval('#fff4e0', s * 0.125, 0, 0.298, 0.062, 0.069, 0.026);
    eyes.oval(a.eyeColor, s * 0.125, 0, 0.319, 0.044, 0.057, 0.022);
    eyes.oval(ink, s * 0.125, 0, 0.336, 0.028, 0.042, 0.014);
    eyes.oval('#ffffff', s * 0.125 - 0.011, 0.019, 0.349, 0.012, 0.014, 0.008);
  }
  const lids = eyes.finish(material);
  const mouth = part(head);
  mouth.oval('#56282a', 0, 0, 0.287, 0.057, 0.017, 0.02);
  const lips = mouth.finish(material);
  lips.position.y = -0.173;
  const coat = part(hips);
  dress(coat, a);
  coat.finish(material).scale.x = a.build;
  const limbs = sides.map((side) => {
    const arm = new Group(),
      leg = new Group(),
      knee = new Group();
    hips.add(arm, leg);
    leg.add(knee);
    arm.position.set(side * 0.288 * a.build, 0.516, 0);
    arm.rotation.z = side * 0.105;
    leg.position.x = side * 0.134 * a.build;
    knee.position.y = -0.291;
    const sleeve = part(arm);
    sleeve.oval(
      a.outfit === 'armor' ? '#a3a9b6' : a.outfit === 'street' ? '#f4e8cf' : a.cloak,
      0,
      -0.16,
      0,
      0.105,
      0.255,
      0.121,
    );
    sleeve.oval(a.skin, 0, -0.405, 0, 0.088, 0.108, 0.098);
    sleeve.oval(gold, 0, -0.343, 0, 0.094, 0.038, 0.106);
    sleeve.finish(material);
    const thigh = part(leg);
    thigh.oval(a.pants, 0, -0.121, 0, 0.127, 0.226, 0.131);
    thigh.finish(material);
    const boot = part(knee);
    boot.oval(a.pants, 0, -0.105, 0, 0.106, 0.211, 0.117);
    boot.oval(leather, 0, -0.282, 0.056, 0.121, 0.107, 0.187);
    boot.finish(material);
    return { side, arm, leg, knee };
  });
  head.position.y = 0.981;
  hips.scale.y = a.height;
  function pose(
    seated: boolean,
    phase: number | null,
    speaking: boolean,
    blink: boolean,
    afk: boolean,
    time: number,
  ) {
    const stride = phase === null || seated ? 0 : Math.sin(phase);
    hips.position.y = seated ? 0.714 : 0.678 * a.height + 0.032 * stride * stride;
    head.rotation.x = afk ? 0.32 : -0.12 + Math.cos(phase ?? 0) * 0.028;
    head.rotation.z = stride * 0.043;
    lids.scale.y = blink || afk ? 0.09 : 1;
    lips.scale.y = speaking ? 1.8 + Math.sin(time * 25) : 1;
    for (const { side, arm, leg, knee } of limbs) {
      leg.rotation.x = seated ? -Math.PI / 2 : stride * 0.57 * side;
      knee.rotation.x = seated ? Math.PI / 2 : Math.max(0, -side * stride) * 0.42;
      arm.rotation.x = seated ? -0.81 : -side * stride * 0.59;
    }
  }
  return {
    root,
    pose,
    dispose() {
      root.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose();
      });
      material.dispose();
    },
  };
}

export function previewCourtier(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  const scene = new Scene(),
    camera = new OrthographicCamera(-1, 1, 1.6, -1.6, 0.1, 10);
  camera.position.set(0, 1.88, 5);
  camera.lookAt(0, 1.17, 0);
  const key = new DirectionalLight(0xffeace, 2.2);
  key.position.set(-3, 4, 4);
  scene.add(key, new HemisphereLight(0xfff8ef, 0x9ab7dd, 1.75));
  let actor: ReturnType<typeof createCourtier> | undefined;
  return {
    update(a: HallAvatarConfig) {
      if (actor) {
        scene.remove(actor.root);
        actor.dispose();
      }
      actor = createCourtier(a);
      scene.add(actor.root);
    },
    render(time: number, walking: boolean, back: boolean) {
      if (!actor) return;
      actor.root.rotation.y = back ? Math.PI + 0.24 : -0.24;
      actor.pose(false, walking ? time * 9 : null, false, time % 4 < 0.11, false, time);
      renderer.render(scene, camera);
    },
    dispose() {
      actor?.dispose();
      renderer.dispose();
    },
  };
}
