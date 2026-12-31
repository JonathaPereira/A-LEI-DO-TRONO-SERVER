import {
  DIVIDER_X,
  DOOR_BOT,
  DOOR_TOP,
  HALL_TV_SLOTS,
  MAIN_TABLE_DEFAULTS,
  TABLE_TIER_SPEC,
  VIEW_H,
  VIEW_W,
  WALL_Y,
  WORLD_H,
  WORLD_W,
  getMainSeatGeometry,
  getMainZoneBounds,
  type HallAvatarConfig,
  type TableTier,
} from './model';

export interface RenderableCharacter {
  readonly id: string;
  readonly name: string;
  readonly isSelf: boolean;
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly seated: boolean;
  readonly seatIdx: number | null;
  readonly chairPull: number;
  readonly speaking: boolean;
  readonly muted: boolean;
  readonly deafened?: boolean;
  readonly afk?: boolean;
  readonly walking: boolean;
  readonly walkPhase: number;
  readonly blinkClosed: boolean;
  readonly avatar: HallAvatarConfig;
  readonly bubble: string | null;
}

export interface RenderableTvSlot {
  readonly id: number;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly participantId: string | null;
  readonly ownerName: string | null;
  readonly watching: boolean;
}

export interface HallParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color?: string;
}

export interface HallSceneFrame {
  readonly roomCache: HTMLCanvasElement;
  readonly cameraX: number;
  readonly time: number;
  readonly tableTier: TableTier;
  readonly tableWidth: number;
  readonly tableExpandFlash: number;
  readonly tableOccupants: number;
  readonly selfSeated: boolean;
  readonly seats: Readonly<Record<number, string>>;
  readonly characters: readonly RenderableCharacter[];
  readonly tvs: readonly RenderableTvSlot[];
  readonly hoverTvId: number | null;
  readonly embers: readonly HallParticle[];
  readonly fireworks: readonly HallParticle[];
  readonly clickRipple: { x: number; y: number; t: number } | null;
  readonly walkTarget: { x: number; y: number } | null;
}

export function roundRectPath(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

export function shadeHex(hex: string, delta: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (n & 255) + delta));
  return `rgb(${r},${g},${b})`;
}

/** Pre-renders the entire static 2-room castle architecture once for <0.2ms blits per frame. */
export function buildTwoRoomStaticCache(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = WORLD_W;
  c.height = WORLD_H;
  const g = c.getContext('2d');
  if (!g) return c;

  g.fillStyle = '#060907';
  g.fillRect(0, 0, WORLD_W, WORLD_H);

  let seed = 9090;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Room 1 Stone Flagstones
  drawStoneFloor(g, 36, WALL_Y, DIVIDER_X - 44, WORLD_H - WALL_Y - 24, rand);
  // Room 2 Warm Oak Floor (Sala de Jogos Multiplayer)
  drawWoodFloor(g, DIVIDER_X + 8, WALL_Y, WORLD_W - DIVIDER_X - 44, WORLD_H - WALL_Y - 24, rand);

  // Back Vertical Stone Walls
  drawStoneWall(g, 36, 18, DIVIDER_X - 44, WALL_Y - 18, rand, '#252e27');
  drawStoneWall(g, DIVIDER_X + 8, 18, WORLD_W - DIVIDER_X - 44, WALL_Y - 18, rand, '#282522');

  // Outer & Dividing Walls + Open Walkable Archway
  g.fillStyle = '#1b221d';
  g.strokeStyle = '#0d110e';
  g.lineWidth = 3;
  g.fillRect(16, 18, 22, WORLD_H - 40);
  g.strokeRect(16, 18, 22, WORLD_H - 40);
  g.fillRect(WORLD_W - 38, 18, 22, WORLD_H - 40);
  g.strokeRect(WORLD_W - 38, 18, 22, WORLD_H - 40);
  g.fillRect(DIVIDER_X - 10, 18, 20, DOOR_TOP - 18);
  g.strokeRect(DIVIDER_X - 10, 18, 20, DOOR_TOP - 18);
  g.fillRect(DIVIDER_X - 10, DOOR_BOT, 20, WORLD_H - 22 - DOOR_BOT);
  g.strokeRect(DIVIDER_X - 10, DOOR_BOT, 20, WORLD_H - 22 - DOOR_BOT);

  // Archway carpet & stone pillars
  g.fillStyle = 'rgba(24, 72, 42, 0.72)';
  g.fillRect(DIVIDER_X - 28, DOOR_TOP + 12, 56, DOOR_BOT - DOOR_TOP - 24);
  g.strokeStyle = '#d4af37';
  g.lineWidth = 2;
  g.strokeRect(DIVIDER_X - 24, DOOR_TOP + 16, 48, DOOR_BOT - DOOR_TOP - 32);
  g.fillStyle = '#38433b';
  g.strokeStyle = '#121714';
  roundRectPath(g, DIVIDER_X - 16, DOOR_TOP - 14, 32, 22, 4);
  g.fill();
  g.stroke();
  roundRectPath(g, DIVIDER_X - 16, DOOR_BOT - 8, 32, 22, 4);
  g.fill();
  g.stroke();

  g.fillStyle = '#142419';
  g.strokeStyle = '#d4af37';
  g.lineWidth = 1.5;
  roundRectPath(g, DIVIDER_X - 144, DOOR_TOP - 44, 132, 24, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#f8e6b3';
  g.font = '700 10.5px Inter, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SALA DE JOGOS →', DIVIDER_X - 78, DOOR_TOP - 32);

  // Room 1 Props (Zero overlaps!)
  drawNoticeboard(g, 185, 118);
  drawMemesNerdsWallBanner(g, 485, 112);
  drawMemesNerdsWallBanner(g, 815, 112);
  drawFireplaceShell(g, 650, WALL_Y);
  drawFeliz2027Banner(g, 650, 62);
  drawWallSwordsShield(g, 1110, 116, '#732528');
  drawWallSwordsShield(g, 86, 116, '#1a4c2d');
  drawGearWorkbenchBase(g, 132, 415);
  drawStandingMirror(g, 1085, 255);
  drawWeaponRack(g, 138, 608);
  drawOakBarrels(g, 1128, 605);

  // Room 2 Props (Multiplayer-only Game Tables + Memes & Nerds Banners)
  drawRoom2HeaderBanner(g, 1765, 76);
  drawMemesNerdsWallBanner(g, 1465, 112);
  drawMemesNerdsWallBanner(g, 2065, 112);
  drawBookshelf(g, 1355, 146);
  drawBookshelf(g, 2175, 146);

  drawMultiplayerGameTable(
    g,
    1475,
    340,
    'A Lei do Trono',
    'CARTAS · MULTIPLAYER',
    '#19472b',
    '#e5c158',
    'cards',
  );
  drawMultiplayerGameTable(
    g,
    1765,
    340,
    'Love Letter',
    '2–6 JOGADORES',
    '#631e24',
    '#f2d683',
    'letters',
  );
  drawMultiplayerGameTable(
    g,
    2055,
    340,
    'Similo',
    'CO-OP · 2–8 JOG.',
    '#1e375e',
    '#93c5fd',
    'grid',
  );
  drawMultiplayerGameTable(g, 1475, 545, 'Azul', '2–4 JOGADORES', '#1a4654', '#67e8f9', 'tiles');
  drawMultiplayerGameTable(g, 1765, 545, 'Splendor', '2–4 JOGADORES', '#3b2459', '#d8b4fe', 'gems');
  drawMultiplayerGameTable(
    g,
    2055,
    545,
    'Ticket to Ride',
    '2–5 JOGADORES',
    '#593718',
    '#fcd34d',
    'map',
  );

  return c;
}

function drawStoneFloor(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number,
): void {
  g.fillStyle = '#121814';
  g.fillRect(x, y, w, h);
  const tw = 56;
  const th = 40;
  for (let r = 0; r * th < h; r++) {
    const off = (r % 2) * (tw / 2);
    for (let col = -1; col * tw < w + tw; col++) {
      const sx = x + col * tw + off;
      const sy = y + r * th;
      if (sx + tw < x || sx > x + w) continue;
      const v = Math.floor(20 + rand() * 11);
      g.fillStyle = `rgb(${v + 1}, ${v + 6}, ${v + 3})`;
      roundRectPath(g, Math.max(x, sx + 2), sy + 2, Math.min(tw - 4, x + w - sx - 2), th - 4, 4);
      g.fill();
    }
  }
}

function drawWoodFloor(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number,
): void {
  g.fillStyle = '#24170e';
  g.fillRect(x, y, w, h);
  for (let r = 0; r * 22 < h; r++) {
    const sy = y + r * 22;
    const v = Math.floor(rand() * 10);
    g.fillStyle = `rgb(${44 + v}, ${29 + Math.floor(v * 0.7)}, ${18 + Math.floor(v * 0.5)})`;
    g.fillRect(x, sy + 1, w, 20);
  }
  g.fillStyle = 'rgba(22, 62, 38, 0.42)';
  roundRectPath(g, x + 60, y + 54, w - 120, h - 102, 18);
  g.fill();
  g.strokeStyle = 'rgba(218, 182, 74, 0.35)';
  g.lineWidth = 2;
  roundRectPath(g, x + 70, y + 64, w - 140, h - 122, 14);
  g.stroke();
}

function drawStoneWall(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rand: () => number,
  tint: string,
): void {
  g.fillStyle = tint;
  g.fillRect(x, y, w, h);
  for (let by = y + 6; by < y + h - 8; by += 24) {
    const stag = (Math.floor(by / 24) % 2) * 26;
    for (let bx = x - stag; bx < x + w; bx += 54) {
      const v = Math.floor(30 + rand() * 13);
      g.fillStyle = `rgb(${v + 2}, ${v + 5}, ${v + 3})`;
      const rx = Math.max(x + 2, bx + 2);
      const rw = Math.min(50, x + w - rx - 2);
      if (rw > 4) g.fillRect(rx, by, rw, 20);
    }
  }
  g.fillStyle = '#3a2313';
  g.fillRect(x, y, w, 14);
  g.fillStyle = '#2d362f';
  g.fillRect(x, y + h - 10, w, 10);
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y + h);
  g.lineTo(x + w, y + h);
  g.stroke();
}

function drawMemesNerdsWallBanner(g: CanvasRenderingContext2D, bx: number, by: number): void {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.42)';
  g.fillRect(bx - 30, by - 48, 64, 108);
  g.fillStyle = '#5a361b';
  g.strokeStyle = '#1f1108';
  g.lineWidth = 1.4;
  roundRectPath(g, bx - 38, by - 54, 76, 6, 3);
  g.fill();
  g.stroke();
  g.fillStyle = '#e5c158';
  g.beginPath();
  g.arc(bx - 38, by - 51, 4, 0, Math.PI * 2);
  g.arc(bx + 38, by - 51, 4, 0, Math.PI * 2);
  g.fill();

  const bg = g.createLinearGradient(bx - 30, by - 48, bx + 30, by + 56);
  bg.addColorStop(0, '#133d24');
  bg.addColorStop(0.5, '#1b5432');
  bg.addColorStop(1, '#0f2e1b');
  g.fillStyle = bg;
  g.beginPath();
  g.moveTo(bx - 30, by - 48);
  g.lineTo(bx + 30, by - 48);
  g.lineTo(bx + 30, by + 40);
  g.lineTo(bx, by + 58);
  g.lineTo(bx - 30, by + 40);
  g.closePath();
  g.fill();
  g.strokeStyle = '#e5c158';
  g.lineWidth = 2;
  g.stroke();

  g.strokeStyle = 'rgba(246, 224, 148, 0.45)';
  g.lineWidth = 1;
  g.strokeRect(bx - 25, by - 43, 50, 78);

  g.fillStyle = '#f8e6a8';
  g.font = '800 13px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('M&N', bx, by - 22);
  g.strokeStyle = 'rgba(229,193,88,0.6)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(bx - 16, by - 10);
  g.lineTo(bx + 16, by - 10);
  g.stroke();
  g.font = '700 8.5px Inter, system-ui, sans-serif';
  g.fillStyle = '#ecfdf5';
  g.fillText('MEMES', bx, by + 4);
  g.fillStyle = '#e5c158';
  g.fillText('&', bx, by + 15);
  g.fillStyle = '#ecfdf5';
  g.fillText('NERDS', bx, by + 26);
  g.restore();
}

function drawFireplaceShell(g: CanvasRenderingContext2D, hx: number, baseY: number): void {
  g.fillStyle = '#2d362f';
  g.strokeStyle = '#121714';
  g.lineWidth = 2.5;
  g.fillRect(hx - 60, 26, 120, baseY - 26);
  g.strokeRect(hx - 60, 26, 120, baseY - 26);
  g.fillStyle = '#404a42';
  roundRectPath(g, hx - 74, 106, 148, 16, 4);
  g.fill();
  g.stroke();
  g.fillStyle = '#353e37';
  g.fillRect(hx - 68, 122, 22, baseY - 122);
  g.strokeRect(hx - 68, 122, 22, baseY - 122);
  g.fillRect(hx + 46, 122, 22, baseY - 122);
  g.strokeRect(hx + 46, 122, 22, baseY - 122);
  g.fillStyle = '#120b07';
  g.beginPath();
  g.moveTo(hx - 46, baseY);
  g.lineTo(hx - 46, 146);
  g.quadraticCurveTo(hx - 46, 124, hx, 124);
  g.quadraticCurveTo(hx + 46, 124, hx + 46, 146);
  g.lineTo(hx + 46, baseY);
  g.closePath();
  g.fill();
  g.strokeStyle = '#533018';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(hx - 24, baseY - 8);
  g.lineTo(hx + 22, baseY - 18);
  g.stroke();
  g.beginPath();
  g.moveTo(hx - 20, baseY - 18);
  g.lineTo(hx + 24, baseY - 8);
  g.stroke();
}

function drawFeliz2027Banner(g: CanvasRenderingContext2D, bx: number, by: number): void {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.45)';
  roundRectPath(g, bx - 114, by - 18, 228, 42, 5);
  g.fill();
  g.fillStyle = '#5b371b';
  g.strokeStyle = '#231308';
  g.lineWidth = 1.5;
  roundRectPath(g, bx - 124, by - 22, 248, 7, 3);
  g.fill();
  g.stroke();
  g.fillStyle = '#ebd07c';
  g.beginPath();
  g.arc(bx - 124, by - 18.5, 5, 0, Math.PI * 2);
  g.arc(bx + 124, by - 18.5, 5, 0, Math.PI * 2);
  g.fill();
  const grad = g.createLinearGradient(bx - 110, by - 16, bx + 110, by + 20);
  grad.addColorStop(0, '#10311d');
  grad.addColorStop(0.5, '#1d5232');
  grad.addColorStop(1, '#10311d');
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(bx - 110, by - 16);
  g.lineTo(bx + 110, by - 16);
  g.lineTo(bx + 110, by + 18);
  g.lineTo(bx + 94, by + 11);
  g.lineTo(bx + 78, by + 22);
  g.lineTo(bx - 78, by + 22);
  g.lineTo(bx - 94, by + 11);
  g.lineTo(bx - 110, by + 18);
  g.closePath();
  g.fill();
  g.strokeStyle = '#e5c158';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#fdf0b5';
  g.font = '800 17px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('✦  FELIZ 2027  ✦', bx, by + 2);
  g.restore();
}

function drawNoticeboard(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.42)';
  roundRectPath(g, x - 52, y - 34, 108, 70, 6);
  g.fill();
  g.fillStyle = '#533219';
  g.strokeStyle = '#9c7836';
  g.lineWidth = 2.5;
  roundRectPath(g, x - 54, y - 38, 108, 70, 6);
  g.fill();
  g.stroke();
  g.fillStyle = '#382110';
  g.fillRect(x - 46, y - 30, 92, 54);
  const scrolls: readonly [number, number, number, number][] = [
    [-30, -20, 24, 28],
    [0, -22, 26, 26],
    [-8, -1, 30, 21],
  ];
  for (const [ox, oy, w, h] of scrolls) {
    g.fillStyle = '#e6d3aa';
    roundRectPath(g, x + ox, y + oy, w, h, 2);
    g.fill();
    g.fillStyle = '#b91c1c';
    g.beginPath();
    g.arc(x + ox + w / 2, y + oy + 4, 2.8, 0, Math.PI * 2);
    g.fill();
  }
  g.font = '600 10.5px Inter, system-ui, sans-serif';
  g.fillStyle = '#ebd083';
  g.textAlign = 'center';
  g.fillText('Mural #Geral [E]', x, y + 46);
  g.restore();
}

function drawWallSwordsShield(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  shieldCol: string,
): void {
  g.save();
  g.translate(x, y);
  for (const ang of [-0.6, 0.6]) {
    g.save();
    g.rotate(ang);
    g.fillStyle = '#d4dee8';
    g.strokeStyle = '#475569';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-2.6, -28);
    g.lineTo(0, -36);
    g.lineTo(2.6, -28);
    g.lineTo(2.6, 15);
    g.lineTo(-2.6, 15);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#e2be58';
    g.fillRect(-9, 13, 18, 3.5);
    g.fillStyle = '#4a2b16';
    g.fillRect(-2, 16.5, 4, 9);
    g.restore();
  }
  g.fillStyle = shieldCol;
  g.strokeStyle = '#e2c26b';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-14, -14);
  g.lineTo(14, -14);
  g.lineTo(14, 3);
  g.quadraticCurveTo(14, 15, 0, 21);
  g.quadraticCurveTo(-14, 15, -14, 3);
  g.closePath();
  g.fill();
  g.stroke();
  g.restore();
}

function drawGearWorkbenchBase(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.52)';
  roundRectPath(g, x - 56, y - 52, 118, 124, 10);
  g.fill();
  g.fillStyle = '#361e0f';
  g.strokeStyle = '#140a04';
  g.lineWidth = 2;
  g.fillRect(x - 52, y + 36, 12, 26);
  g.strokeRect(x - 52, y + 36, 12, 26);
  g.fillRect(x + 40, y + 36, 12, 26);
  g.strokeRect(x + 40, y + 36, 12, 26);
  g.fillStyle = '#452814';
  g.fillRect(x - 42, y + 46, 84, 9);
  g.fillStyle = '#4b2b16';
  roundRectPath(g, x - 56, y + 20, 112, 22, 5);
  g.fill();
  g.stroke();
  const slab = g.createLinearGradient(x - 56, y - 54, x + 56, y + 24);
  slab.addColorStop(0, '#734828');
  slab.addColorStop(1, '#4c2c16');
  g.fillStyle = slab;
  g.strokeStyle = '#b69040';
  g.lineWidth = 2.4;
  roundRectPath(g, x - 56, y - 54, 112, 78, 8);
  g.fill();
  g.stroke();

  // Recessed gear bay
  g.fillStyle = '#161b18';
  g.strokeStyle = '#9c7834';
  g.lineWidth = 1.6;
  roundRectPath(g, x - 46, y - 44, 62, 56, 6);
  g.fill();
  g.stroke();

  // Blueprint parchment & tuning crystal
  g.fillStyle = '#dfd0a8';
  roundRectPath(g, x + 22, y - 40, 26, 36, 3);
  g.fill();
  g.strokeStyle = '#2563eb';
  g.lineWidth = 1;
  g.strokeRect(x + 26, y - 34, 18, 12);
  g.beginPath();
  g.moveTo(x + 26, y - 16);
  g.lineTo(x + 44, y - 16);
  g.moveTo(x + 26, y - 11);
  g.lineTo(x + 39, y - 11);
  g.stroke();

  g.fillStyle = '#143320';
  g.strokeStyle = '#4ade80';
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(x + 35, y + 10, 9, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#86efac';
  g.beginPath();
  g.arc(x + 35, y + 10, 4, 0, Math.PI * 2);
  g.fill();

  g.fillStyle = 'rgba(8, 14, 10, 0.92)';
  g.strokeStyle = '#d4af37';
  g.lineWidth = 1.3;
  roundRectPath(g, x - 64, y + 66, 128, 22, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#f7e5b0';
  g.font = '700 10.5px Inter, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('Configurações [E]', x, y + 77);
  g.restore();
}

function drawSpinningGear(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  teeth: number,
  angle: number,
  fill: string,
  stroke: string,
): void {
  c.save();
  c.translate(cx, cy);
  c.rotate(angle);
  c.fillStyle = fill;
  c.strokeStyle = stroke;
  c.lineWidth = 1.4;
  c.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i * Math.PI) / teeth;
    const rad = i % 2 === 0 ? r : r - 3.8;
    if (i === 0) c.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = '#161b18';
  c.beginPath();
  c.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.restore();
}

function drawStandingMirror(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.beginPath();
  g.ellipse(x, y + 48, 36, 11, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#533219';
  g.strokeStyle = '#d4af37';
  g.lineWidth = 2.4;
  roundRectPath(g, x - 26, y - 48, 52, 92, 24);
  g.fill();
  g.stroke();
  const mg = g.createLinearGradient(x - 18, y - 40, x + 18, y + 38);
  mg.addColorStop(0, '#78b8ad');
  mg.addColorStop(0.5, '#2b4f4a');
  mg.addColorStop(1, '#122422');
  g.fillStyle = mg;
  roundRectPath(g, x - 19, y - 40, 38, 76, 18);
  g.fill();
  g.font = '600 10.5px Inter, system-ui, sans-serif';
  g.fillStyle = '#f2dca0';
  g.textAlign = 'center';
  g.fillText('Espelho · Avatar [E]', x, y + 62);
  g.restore();
}

function drawWeaponRack(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.45)';
  g.beginPath();
  g.ellipse(x, y + 26, 48, 13, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#4e2e16';
  g.strokeStyle = '#1f1108';
  g.lineWidth = 2;
  g.fillRect(x - 38, y - 16, 76, 38);
  g.strokeRect(x - 38, y - 16, 76, 38);
  for (const ox of [-20, 0, 20]) {
    g.fillStyle = '#cbd5e1';
    g.fillRect(x + ox - 2, y - 44, 4, 62);
    g.fillStyle = '#e2be58';
    g.fillRect(x + ox - 8, y - 30, 16, 3.5);
  }
  g.restore();
}

function drawOakBarrels(g: CanvasRenderingContext2D, x: number, y: number): void {
  const coords: readonly [number, number][] = [
    [x - 22, y - 10],
    [x + 20, y - 4],
    [x, y + 20],
  ];
  for (const [bx, by] of coords) {
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.beginPath();
    g.arc(bx + 2, by + 4, 19, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#683f22';
    g.strokeStyle = '#1c0f07';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(bx, by, 18, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.strokeStyle = '#9e7a38';
    g.lineWidth = 2.4;
    g.stroke();
  }
}

function drawRoom2HeaderBanner(g: CanvasRenderingContext2D, bx: number, by: number): void {
  g.save();
  g.fillStyle = '#13281b';
  g.strokeStyle = '#e5c158';
  g.lineWidth = 2.2;
  roundRectPath(g, bx - 190, by - 22, 380, 44, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#fae8b2';
  g.font = '800 15.5px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SALA DE JOGOS MULTIPLAYER · M&N', bx, by);
  g.restore();
}

function drawBookshelf(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.fillStyle = '#533219';
  g.strokeStyle = '#1c0f07';
  g.lineWidth = 2;
  roundRectPath(g, x - 34, y - 48, 68, 86, 4);
  g.fill();
  g.stroke();
  const cols = ['#8c2b2b', '#1e633c', '#234a85', '#b58424', '#692e80'];
  for (let r = 0; r < 2; r++) {
    g.fillStyle = '#24140a';
    g.fillRect(x - 28, y - 38 + r * 34, 56, 24);
    for (let b = 0; b < 6; b++) {
      g.fillStyle = cols[(r * 3 + b) % cols.length]!;
      g.fillRect(x - 26 + b * 9, y - 35 + r * 34, 7, 20);
    }
  }
}

function drawMultiplayerGameTable(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  title: string,
  subtitle: string,
  clothCol: string,
  trimCol: string,
  style: 'cards' | 'letters' | 'grid' | 'tiles' | 'gems' | 'map',
): void {
  g.save();
  g.fillStyle = 'rgba(0,0,0,0.48)';
  roundRectPath(g, x - 76, y - 32, 156, 86, 14);
  g.fill();
  g.fillStyle = '#38200f';
  roundRectPath(g, x - 76, y - 22, 152, 68, 12);
  g.fill();
  g.fillStyle = '#5e381d';
  g.strokeStyle = trimCol;
  g.lineWidth = 2.2;
  roundRectPath(g, x - 76, y - 32, 152, 64, 12);
  g.fill();
  g.stroke();
  g.fillStyle = clothCol;
  roundRectPath(g, x - 66, y - 24, 132, 48, 8);
  g.fill();

  if (style === 'cards' || style === 'letters') {
    for (let i = -2; i <= 2; i++) {
      g.fillStyle = '#f5e8c7';
      g.fillRect(x + i * 17 - 5, y - 8, 10, 15);
    }
  } else if (style === 'grid') {
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        g.fillStyle = '#dbeafe';
        g.fillRect(x - 36 + c * 20, y - 14 + r * 16, 14, 12);
      }
    }
  } else if (style === 'tiles') {
    ['#38bdf8', '#facc15', '#ef4444', '#111827', '#e2e8f0'].forEach((col, i) => {
      g.fillStyle = col;
      g.fillRect(x - 42 + i * 18, y - 8, 13, 13);
    });
  } else if (style === 'gems') {
    ['#ef4444', '#3b82f6', '#22c55e', '#facc15', '#e5e7eb'].forEach((col, i) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x - 34 + i * 17, y, 5.5, 0, Math.PI * 2);
      g.fill();
    });
  } else {
    g.strokeStyle = '#fcd34d';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(x - 44, y + 7);
    g.lineTo(x - 10, y - 11);
    g.lineTo(x + 22, y + 9);
    g.lineTo(x + 46, y - 7);
    g.stroke();
  }

  g.fillStyle = 'rgba(8, 14, 10, 0.94)';
  g.strokeStyle = trimCol;
  g.lineWidth = 1.3;
  roundRectPath(g, x - 78, y + 46, 156, 32, 8);
  g.fill();
  g.stroke();
  g.fillStyle = '#f8efd6';
  g.font = '700 10.5px Inter, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(title, x, y + 57);
  g.fillStyle = '#86efac';
  g.font = '600 8.5px Inter, system-ui, sans-serif';
  g.fillText(`${subtitle} · [E]`, x, y + 70);
  g.restore();
}

/** Draws a humanized face & hair with degradê/fade shading, iris color, eyebrows and beard. */
export function drawHumanizedHead(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  cfg: HallAvatarConfig,
  opts: {
    facingX?: number;
    speaking?: boolean;
    facingBack?: boolean;
    blinkClosed?: boolean;
    time?: number;
  } = {},
): void {
  const { facingX = 0, speaking = false, facingBack = false, blinkClosed = false, time = 0 } = opts;
  const shape = cfg.faceShape;
  const wBase =
    shape === 'round' ? 12.6 : shape === 'square' ? 12.0 : shape === 'long' ? 10.6 : 11.4;
  const hBase = shape === 'long' ? 14.0 : shape === 'round' ? 12.4 : 13.0;
  const hw = wBase * (0.94 + (cfg.build - 0.96) * 0.14);
  const hh = hBase;
  const jawW = shape === 'square' ? hw * 0.88 : shape === 'round' ? hw * 0.86 : hw * 0.72;

  c.save();
  c.translate(cx, cy);

  // Long hair back layer
  if (
    !facingBack &&
    (cfg.hairStyle === 'long-straight' ||
      cfg.hairStyle === 'long-wavy' ||
      cfg.hairStyle === 'dreads')
  ) {
    c.fillStyle = shadeHex(cfg.hairColor, -14);
    c.strokeStyle = '#0e120f';
    c.lineWidth = 1.3;
    if (cfg.hairStyle === 'long-straight') {
      roundRectPath(c, -hw - 4.5, -hh + 5, (hw + 4.5) * 2, hh * 2 + 12, 7);
      c.fill();
      c.stroke();
    } else if (cfg.hairStyle === 'long-wavy') {
      c.beginPath();
      c.moveTo(-hw - 4, -hh + 6);
      c.quadraticCurveTo(-hw - 7, 4, -hw - 3, hh + 14);
      c.quadraticCurveTo(0, hh + 18, hw + 3, hh + 14);
      c.quadraticCurveTo(hw + 7, 4, hw + 4, -hh + 6);
      c.closePath();
      c.fill();
      c.stroke();
    } else {
      for (let dx = -hw - 4; dx <= hw + 4; dx += 4.2) {
        roundRectPath(c, dx - 1.8, -hh + 6, 3.6, hh * 2 + 9, 2);
        c.fill();
        c.stroke();
      }
    }
  }

  // Neck
  c.fillStyle = shadeHex(cfg.skin, -10);
  c.fillRect(-4.2, hh - 3, 8.4, 7);
  c.fillStyle = 'rgba(0,0,0,0.20)';
  c.beginPath();
  c.ellipse(0, hh - 1, 5, 2.2, 0, 0, Math.PI * 2);
  c.fill();

  // Ears
  c.fillStyle = cfg.skin;
  c.strokeStyle = '#241811';
  c.lineWidth = 1.1;
  c.beginPath();
  c.ellipse(-hw - 0.8, 1, 2.4, 3.8, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.beginPath();
  c.ellipse(hw + 0.8, 1, 2.4, 3.8, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();

  // Anatomical face contour
  const skinGrad = c.createRadialGradient(-3, -4, 2, 0, 1, hw + 5);
  skinGrad.addColorStop(0, shadeHex(cfg.skin, 10));
  skinGrad.addColorStop(0.72, cfg.skin);
  skinGrad.addColorStop(1, shadeHex(cfg.skin, -18));
  c.fillStyle = skinGrad;
  c.strokeStyle = '#1d140e';
  c.lineWidth = 1.45;
  c.beginPath();
  c.moveTo(-hw, -2);
  c.bezierCurveTo(-hw, -hh - 1, hw, -hh - 1, hw, -2);
  c.quadraticCurveTo(hw, hh * 0.62, jawW, hh * 0.84);
  c.quadraticCurveTo(0, hh + 1.5, -jawW, hh * 0.84);
  c.quadraticCurveTo(-hw, hh * 0.62, -hw, -2);
  c.closePath();
  c.fill();
  c.stroke();

  if (!facingBack) {
    const lx = facingX * 1.4;
    c.fillStyle = 'rgba(220, 110, 100, 0.10)';
    c.beginPath();
    c.ellipse(-hw * 0.52, 4, 3.2, 1.8, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(hw * 0.52, 4, 3.2, 1.8, 0, 0, Math.PI * 2);
    c.fill();

    // Eyebrows
    const bw = cfg.brows === 'thick' ? 2.1 : cfg.brows === 'thin' ? 1.0 : 1.5;
    const arch = cfg.brows === 'arched' ? -1.4 : -0.4;
    c.strokeStyle = shadeHex(cfg.hairColor, -8);
    c.lineWidth = bw;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-7.2 + lx, -3.2);
    c.quadraticCurveTo(-4.8 + lx, -4.4 + arch, -2.0 + lx, -3.4);
    c.moveTo(2.0 + lx, -3.4);
    c.quadraticCurveTo(4.8 + lx, -4.4 + arch, 7.2 + lx, -3.2);
    c.stroke();

    // Eyes with iris
    if (blinkClosed) {
      c.strokeStyle = '#1e1612';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(-6.6 + lx, -0.4);
      c.lineTo(-2.4 + lx, -0.4);
      c.moveTo(2.4 + lx, -0.4);
      c.lineTo(6.6 + lx, -0.4);
      c.stroke();
    } else {
      for (const ex of [-4.5, 4.5]) {
        c.fillStyle = '#f8fafc';
        c.beginPath();
        c.ellipse(ex + lx, -0.5, 2.6, 1.85, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = cfg.eyeColor;
        c.beginPath();
        c.arc(ex + lx * 1.15, -0.4, 1.45, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#0c0c0c';
        c.beginPath();
        c.arc(ex + lx * 1.15, -0.4, 0.72, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#ffffff';
        c.beginPath();
        c.arc(ex + lx * 1.15 + 0.5, -1.0, 0.42, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = '#1b1410';
        c.lineWidth = 1.05;
        c.beginPath();
        c.arc(ex + lx, -0.2, 2.5, Math.PI * 1.1, Math.PI * 1.9);
        c.stroke();
      }
    }

    // Subtle nose
    c.strokeStyle = 'rgba(92, 52, 32, 0.42)';
    c.lineWidth = 1.05;
    c.beginPath();
    c.moveTo(lx * 0.5, 0.4);
    c.lineTo(lx * 0.5 - 0.8, 3.6);
    c.quadraticCurveTo(lx * 0.5, 4.4, lx * 0.5 + 1.2, 3.7);
    c.stroke();

    // Beards
    if (cfg.beard === 'stubble') {
      c.fillStyle = cfg.hairColor;
      c.globalAlpha = 0.22;
      c.beginPath();
      c.moveTo(-hw * 0.88, 3);
      c.quadraticCurveTo(-hw * 0.85, hh, 0, hh + 1);
      c.quadraticCurveTo(hw * 0.85, hh, hw * 0.88, 3);
      c.quadraticCurveTo(0, 6.5, -hw * 0.88, 3);
      c.fill();
      c.globalAlpha = 1;
    } else if (cfg.beard === 'trimmed') {
      c.fillStyle = cfg.hairColor;
      c.globalAlpha = 0.88;
      c.beginPath();
      c.moveTo(-hw * 0.9, 2);
      c.quadraticCurveTo(-hw * 0.88, hh + 0.5, 0, hh + 1.8);
      c.quadraticCurveTo(hw * 0.88, hh + 0.5, hw * 0.9, 2);
      c.lineTo(hw * 0.72, 2.5);
      c.quadraticCurveTo(hw * 0.62, 8, 0, 8.8);
      c.quadraticCurveTo(-hw * 0.62, 8, -hw * 0.72, 2.5);
      c.closePath();
      c.fill();
      c.fillRect(-4.5, 5.2, 9, 1.8);
      c.globalAlpha = 1;
    } else if (cfg.beard === 'full') {
      c.fillStyle = cfg.hairColor;
      c.strokeStyle = '#0e120f';
      c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(-hw * 0.94, 1.5);
      c.quadraticCurveTo(-hw * 0.95, hh + 4, 0, hh + 6.5);
      c.quadraticCurveTo(hw * 0.95, hh + 4, hw * 0.94, 1.5);
      c.quadraticCurveTo(0, 6, -hw * 0.94, 1.5);
      c.closePath();
      c.fill();
      c.stroke();
    } else if (cfg.beard === 'goatee') {
      c.fillStyle = cfg.hairColor;
      c.beginPath();
      c.ellipse(0, 9.8, 4.4, 3.6, 0, 0, Math.PI * 2);
      c.fill();
      c.fillRect(-4.2, 5.3, 8.4, 1.6);
    } else if (cfg.beard === 'mustache') {
      c.strokeStyle = cfg.hairColor;
      c.lineWidth = 2.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-5.2, 6.2);
      c.quadraticCurveTo(-2, 4.6, 0, 5.8);
      c.quadraticCurveTo(2, 4.6, 5.2, 6.2);
      c.stroke();
    }

    // Mouth (animates when speaking via live open-mic VAD!)
    if (speaking && Math.sin(time * 18) > 0) {
      c.fillStyle = '#5e2323';
      c.beginPath();
      c.ellipse(lx * 0.4, 7.6, 2.6, 1.8, 0, 0, Math.PI * 2);
      c.fill();
    } else {
      c.strokeStyle = '#6b3b2c';
      c.lineWidth = 1.25;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-2.6 + lx * 0.4, 7.5);
      c.quadraticCurveTo(lx * 0.4, 8.7, 2.6 + lx * 0.4, 7.5);
      c.stroke();
    }
  }

  drawDetailedHaircut(c, hw, hh, cfg, facingBack);

  // Glasses
  if (!facingBack && cfg.glasses !== 'none') {
    const lx = facingX * 1.4;
    if (cfg.glasses === 'rect') {
      c.strokeStyle = '#d4af37';
      c.lineWidth = 1.25;
      c.strokeRect(-8 + lx, -2.8, 6.6, 4.6);
      c.strokeRect(1.4 + lx, -2.8, 6.6, 4.6);
      c.beginPath();
      c.moveTo(-1.4 + lx, -0.8);
      c.lineTo(1.4 + lx, -0.8);
      c.stroke();
    } else if (cfg.glasses === 'round') {
      c.strokeStyle = '#e5c158';
      c.lineWidth = 1.25;
      c.beginPath();
      c.arc(-4.6 + lx, -0.5, 3.3, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.arc(4.6 + lx, -0.5, 3.3, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(-1.3 + lx, -0.5);
      c.lineTo(1.3 + lx, -0.5);
      c.stroke();
    } else if (cfg.glasses === 'shades') {
      c.fillStyle = '#111827';
      c.strokeStyle = '#d4af37';
      c.lineWidth = 1.1;
      roundRectPath(c, -8.4 + lx, -3, 7.2, 5.2, 1.5);
      c.fill();
      c.stroke();
      roundRectPath(c, 1.2 + lx, -3, 7.2, 5.2, 1.5);
      c.fill();
      c.stroke();
      c.beginPath();
      c.moveTo(-1.2 + lx, -1);
      c.lineTo(1.2 + lx, -1);
      c.stroke();
    } else if (cfg.glasses === 'visor') {
      c.fillStyle = 'rgba(34, 211, 238, 0.78)';
      c.strokeStyle = '#0891b2';
      c.lineWidth = 1.3;
      roundRectPath(c, -9 + lx, -3.4, 18, 5.4, 2.2);
      c.fill();
      c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.75)';
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-6 + lx, -1.5);
      c.lineTo(4 + lx, -1.5);
      c.stroke();
    } else if (cfg.glasses === 'monocle') {
      c.strokeStyle = '#e5c158';
      c.lineWidth = 1.4;
      c.beginPath();
      c.arc(4.6 + lx, -0.5, 3.6, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = 'rgba(229, 193, 88, 0.75)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(8.1 + lx, 1.2);
      c.quadraticCurveTo(9.5 + lx, 6.5, 7.5 + lx, 10);
      c.stroke();
    }
  }

  // Optional headgear
  if (cfg.headgear === 'party27') {
    c.fillStyle = '#195432';
    c.strokeStyle = '#f3d473';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-8, -hh - 1);
    c.lineTo(0, -hh - 19);
    c.lineTo(8, -hh - 1);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#fde047';
    c.beginPath();
    c.arc(0, -hh - 20, 3, 0, Math.PI * 2);
    c.fill();
  } else if (cfg.headgear === 'crown') {
    c.fillStyle = '#e5b93c';
    c.strokeStyle = '#4a3208';
    c.lineWidth = 1.25;
    c.beginPath();
    c.moveTo(-9.5, -hh - 1);
    c.lineTo(-10.5, -hh - 10);
    c.lineTo(-4.8, -hh - 5.2);
    c.lineTo(0, -hh - 13);
    c.lineTo(4.8, -hh - 5.2);
    c.lineTo(10.5, -hh - 10);
    c.lineTo(9.5, -hh - 1);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#dc2626';
    c.beginPath();
    c.arc(0, -hh - 4.2, 1.8, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#38bdf8';
    c.beginPath();
    c.arc(-5.5, -hh - 3.6, 1.3, 0, Math.PI * 2);
    c.arc(5.5, -hh - 3.6, 1.3, 0, Math.PI * 2);
    c.fill();
  } else if (cfg.headgear === 'headset') {
    c.strokeStyle = '#1f2937';
    c.lineWidth = 2.6;
    c.beginPath();
    c.arc(0, -3.5, hw + 2.8, Math.PI * 1.02, Math.PI * -0.02);
    c.stroke();
    c.strokeStyle = '#4ade80';
    c.lineWidth = 1;
    c.beginPath();
    c.arc(0, -3.5, hw + 2.8, Math.PI * 1.15, Math.PI * -0.15);
    c.stroke();
    // Earcups
    for (const side of [-1, 1]) {
      c.fillStyle = '#111827';
      c.strokeStyle = '#4ade80';
      c.lineWidth = 1.1;
      roundRectPath(c, side < 0 ? -hw - 4.8 : hw + 0.6, -4.5, 4.2, 9.5, 2);
      c.fill();
      c.stroke();
    }
    if (!facingBack) {
      c.strokeStyle = '#374151';
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(-hw - 2.5, 3);
      c.quadraticCurveTo(-hw + 1, 7.5, -3.5, 6.8);
      c.stroke();
    }
  } else if (cfg.headgear === 'cap') {
    c.fillStyle = cfg.cloak;
    c.strokeStyle = '#0e120f';
    c.lineWidth = 1.3;
    c.beginPath();
    c.ellipse(0, -hh + 2.5, hw + 1.5, 7.5, 0, Math.PI, Math.PI * 2);
    c.closePath();
    c.fill();
    c.stroke();
    if (!facingBack) {
      c.fillStyle = shadeHex(cfg.cloak, -22);
      c.beginPath();
      c.ellipse(1.5, -hh + 3.2, hw + 3.5, 3.2, 0, 0, Math.PI);
      c.fill();
      c.stroke();
    } else {
      c.fillStyle = '#111827';
      roundRectPath(c, -4.5, -hh + 0.5, 9, 3, 1.5);
      c.fill();
    }
  } else if (cfg.headgear === 'beanie') {
    c.fillStyle = cfg.cloak;
    c.strokeStyle = '#0e120f';
    c.lineWidth = 1.3;
    c.beginPath();
    c.ellipse(0, -hh + 2, hw + 1.8, 9.5, 0, Math.PI, Math.PI * 2);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = shadeHex(cfg.cloak, 16);
    roundRectPath(c, -hw - 2, -hh + 0.5, (hw + 2) * 2, 4.8, 2.2);
    c.fill();
    c.stroke();
  } else if (cfg.headgear === 'wizard') {
    c.fillStyle = shadeHex(cfg.cloak, -8);
    c.strokeStyle = '#e5c158';
    c.lineWidth = 1.25;
    c.beginPath();
    c.ellipse(0, -hh + 1.5, hw + 7, 3.6, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-hw + 1, -hh + 1);
    c.lineTo(2, -hh - 21);
    c.lineTo(hw - 1, -hh + 1);
    c.closePath();
    c.fill();
    c.stroke();
    c.fillStyle = '#e5c158';
    c.fillRect(-hw + 3, -hh - 2, (hw - 3) * 2, 2.8);
  } else if (cfg.headgear === 'halo') {
    c.strokeStyle = '#fde047';
    c.lineWidth = 2.4;
    c.beginPath();
    c.ellipse(0, -hh - 8.5, 9.5, 3.2, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = 'rgba(254, 240, 138, 0.45)';
    c.lineWidth = 4.5;
    c.beginPath();
    c.ellipse(0, -hh - 8.5, 9.5, 3.2, 0, 0, Math.PI * 2);
    c.stroke();
  } else if (cfg.headgear === 'hood') {
    c.fillStyle = cfg.cloak;
    c.strokeStyle = '#0c100d';
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(0, -2, hw + 3.2, hh + 2.5, 0, Math.PI * 0.8, Math.PI * 0.2);
    c.fill();
    c.stroke();
  } else if (cfg.headgear === 'bandana') {
    c.fillStyle = cfg.cloak;
    c.strokeStyle = '#e2c26b';
    c.lineWidth = 1.1;
    roundRectPath(c, -hw - 0.8, -9.8, (hw + 0.8) * 2, 4.4, 2);
    c.fill();
    c.stroke();
  }

  c.restore();
}

function drawDetailedHaircut(
  c: CanvasRenderingContext2D,
  hw: number,
  hh: number,
  cfg: HallAvatarConfig,
  facingBack: boolean,
): void {
  const style = cfg.hairStyle;
  const col = cfg.hairColor;
  const hi = shadeHex(col, 28);
  const dark = shadeHex(col, -18);

  if (style === 'bald') {
    c.fillStyle = 'rgba(255,255,255,0.18)';
    c.beginPath();
    c.ellipse(-3.5, -hh + 4, 3.8, 1.8, -0.3, 0, Math.PI * 2);
    c.fill();
    return;
  }

  // Consistent back-view hair geometry for EVERY style (so Afro, Black Power, Dreads, Braids, Curls never vanish!)
  if (facingBack) {
    c.save();
    c.fillStyle = col;
    c.strokeStyle = '#0e120f';
    c.lineWidth = 1.35;

    if (style === 'afro' || style === 'black-power') {
      const puffScale = style === 'black-power' ? 1.28 : 1.08;
      const puffR = style === 'black-power' ? 7.2 : 6.0;
      const liftY = style === 'black-power' ? -5.5 : -2.8;
      // Full voluminous crown ring from behind
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(0, liftY, (hw + 3.2) * puffScale, (hh + 2.5) * puffScale, 0, 0, Math.PI * 2);
      c.fill();
      for (let a = 0; a < Math.PI * 2; a += 0.42) {
        c.beginPath();
        c.arc(
          Math.cos(a) * (hw + 2.2) * puffScale,
          Math.sin(a) * (hh + 1.4) * puffScale + liftY,
          puffR,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
      // Subtle highlight curls on back crown
      c.strokeStyle = hi;
      c.lineWidth = 1.1;
      for (const [cx, cy, r] of [
        [-4, liftY - 6, 3.2],
        [4, liftY - 4, 2.8],
        [0, liftY + 2, 3.0],
      ] as const) {
        c.beginPath();
        c.arc(cx, cy, r, 3.4, 5.9);
        c.stroke();
      }
      c.restore();
      return;
    }

    if (
      style === 'fade-low' ||
      style === 'fade-quiff' ||
      style === 'undercut' ||
      style === 'curly-fade' ||
      style === 'mohawk'
    ) {
      const fg = c.createLinearGradient(0, -hh, 0, hh - 1);
      fg.addColorStop(0, col);
      fg.addColorStop(0.52, col);
      fg.addColorStop(0.86, cfg.skin);
      c.fillStyle = fg;
      c.beginPath();
      c.ellipse(0, -1, hw + 0.6, hh, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();

      if (style === 'fade-quiff' || style === 'undercut') {
        c.fillStyle = col;
        c.beginPath();
        c.ellipse(style === 'undercut' ? 2.5 : 0, -hh - 2.5, hw * 0.78, 5.2, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      } else if (style === 'curly-fade') {
        c.fillStyle = col;
        const backCurls: readonly [number, number, number][] = [
          [-7, -10.5, 4.4],
          [-2.5, -13.2, 4.8],
          [2.5, -13.2, 4.8],
          [7, -10.5, 4.4],
          [0, -9.2, 4.5],
        ];
        for (const [bx, by, br] of backCurls) {
          c.beginPath();
          c.arc(bx, by, br, 0, Math.PI * 2);
          c.fill();
        }
      } else if (style === 'mohawk') {
        c.fillStyle = col;
        roundRectPath(c, -4.4, -hh - 8.5, 8.8, hh + 12, 4);
        c.fill();
        c.stroke();
      }
      c.restore();
      return;
    }

    if (style === 'dreads' || style === 'box-braids' || style === 'twists') {
      c.beginPath();
      c.ellipse(0, -2, hw + 1.5, hh + 1.2, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      const dropH = style === 'box-braids' ? hh + 19 : style === 'dreads' ? hh + 13 : hh + 6;
      const count = style === 'box-braids' ? 7 : 6;
      for (let i = 0; i < count; i++) {
        const lx = -hw - 0.5 + (i / (count - 1)) * ((hw + 0.5) * 2) - 2.1;
        c.fillStyle = i % 2 === 0 ? col : dark;
        roundRectPath(c, lx, -hh + 1, 4.2, dropH, 2);
        c.fill();
        c.stroke();
        if (style === 'box-braids') {
          c.fillStyle = '#e5c158';
          c.fillRect(lx + 0.6, -hh + dropH - 3.5, 3, 2);
        }
      }
      c.restore();
      return;
    }

    // Standard full back coverage (long, wavy, bob, ponytail, manbun, messy, side-part, buzz)
    c.beginPath();
    c.ellipse(0, -1, hw + 1.4, hh + 1.1, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();

    if (style === 'long-straight' || style === 'long-wavy' || style === 'curly-long') {
      roundRectPath(c, -hw - 2.2, -2, (hw + 2.2) * 2, hh + 16, 6);
      c.fill();
      c.stroke();
      if (style === 'curly-long') {
        for (const [cx, cy] of [
          [-hw - 1.5, 4],
          [-hw - 2, 12],
          [hw + 1.5, 4],
          [hw + 2, 12],
          [-4, hh + 11],
          [4, hh + 11],
        ] as const) {
          c.beginPath();
          c.arc(cx, cy, 4.4, 0, Math.PI * 2);
          c.fill();
        }
      } else if (style === 'long-wavy') {
        c.strokeStyle = hi;
        c.lineWidth = 1.1;
        for (const sx of [-6, 0, 6]) {
          c.beginPath();
          c.moveTo(sx, 0);
          c.quadraticCurveTo(sx + 2.5, 8, sx - 1, 16);
          c.stroke();
        }
      }
    } else if (style === 'bob-cut') {
      roundRectPath(c, -hw - 2.4, -2, (hw + 2.4) * 2, hh + 6, 7);
      c.fill();
      c.stroke();
    } else if (style === 'ponytail') {
      // Hair tie + flowing ponytail down the back
      c.fillStyle = '#e5c158';
      roundRectPath(c, -3.5, -hh + 3, 7, 3.2, 1.5);
      c.fill();
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(-3.5, -hh + 5.5);
      c.quadraticCurveTo(-7.5, 2, -4.5, hh + 13);
      c.quadraticCurveTo(0, hh + 16, 4.5, hh + 13);
      c.quadraticCurveTo(7.5, 2, 3.5, -hh + 5.5);
      c.closePath();
      c.fill();
      c.stroke();
    } else if (style === 'manbun') {
      c.beginPath();
      c.arc(0, -hh - 2.5, 5.4, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    } else if (style === 'messy-med') {
      c.beginPath();
      c.ellipse(0, -hh + 1, hw + 2.8, 7.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    c.restore();
    return;
  }

  c.save();
  c.strokeStyle = '#0e120f';
  c.lineWidth = 1.25;

  const drawSideFade = (heightRatio: number) => {
    for (const side of [-1, 1]) {
      const sx = side < 0 ? -hw : hw - 3.2;
      const fg = c.createLinearGradient(0, -hh + 3, 0, 3);
      fg.addColorStop(0, col);
      fg.addColorStop(heightRatio, shadeHex(col, 10));
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = fg;
      c.fillRect(sx, -hh + 3, 3.2, hh + 2);
    }
  };

  if (style === 'fade-low') {
    drawSideFade(0.62);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-hw + 1, -6.5);
    c.quadraticCurveTo(-hw + 1, -hh - 2.5, 0, -hh - 3);
    c.quadraticCurveTo(hw - 1, -hh - 2.5, hw - 1, -6.5);
    c.quadraticCurveTo(0, -8.5, -hw + 1, -6.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = hi;
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-5, -hh + 1);
    c.quadraticCurveTo(0, -hh - 1, 5, -hh + 1);
    c.stroke();
  } else if (style === 'fade-quiff' || style === 'undercut') {
    drawSideFade(style === 'undercut' ? 0.2 : 0.35);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-hw + 2.2, -7.2);
    c.quadraticCurveTo(-hw + 1, -hh - 5, style === 'undercut' ? 1 : -2, -hh - 7.5);
    c.quadraticCurveTo(
      style === 'undercut' ? 8 : 5,
      -hh - 9.5,
      hw + (style === 'undercut' ? 1.5 : -0.5),
      -hh - 3,
    );
    c.quadraticCurveTo(hw + 1, -8, hw - 2.2, -7.2);
    c.quadraticCurveTo(2, -10.5, -hw + 2.2, -7.2);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = hi;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-6, -hh - 1);
    c.quadraticCurveTo(1, -hh - 5.5, 7, -hh - 2);
    c.stroke();
  } else if (style === 'side-part') {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-hw - 0.5, -1);
    c.quadraticCurveTo(-hw - 1, -hh - 3, -3, -hh - 3.5);
    c.quadraticCurveTo(hw + 1, -hh - 3, hw + 0.5, -1);
    c.lineTo(hw - 1.5, -5.5);
    c.quadraticCurveTo(2, -7, -6, -9.5);
    c.lineTo(-hw + 1.5, -5.5);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = cfg.skin;
    c.lineWidth = 1.1;
    c.beginPath();
    c.moveTo(-5.5, -hh + 1.5);
    c.lineTo(-4.5, -8.5);
    c.stroke();
  } else if (style === 'buzz') {
    c.fillStyle = col;
    c.globalAlpha = 0.82;
    c.beginPath();
    c.moveTo(-hw + 0.5, -5);
    c.quadraticCurveTo(-hw, -hh - 0.5, 0, -hh - 0.8);
    c.quadraticCurveTo(hw, -hh - 0.5, hw - 0.5, -5);
    c.lineTo(hw - 2, -6.5);
    c.quadraticCurveTo(0, -8.2, -hw + 2, -6.5);
    c.closePath();
    c.fill();
    c.globalAlpha = 1;
  } else if (style === 'messy-med') {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-hw - 2, 1);
    c.quadraticCurveTo(-hw - 3, -hh - 4, 0, -hh - 5.5);
    c.quadraticCurveTo(hw + 3, -hh - 4, hw + 2, 1);
    c.lineTo(hw - 1, -3);
    c.lineTo(7, -6);
    c.lineTo(4, -3.5);
    c.lineTo(0, -7);
    c.lineTo(-4, -3.5);
    c.lineTo(-7, -6.5);
    c.lineTo(-hw + 1, -3);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (style === 'curly-fade') {
    drawSideFade(0.45);
    c.fillStyle = col;
    const curls: readonly [number, number, number][] = [
      [-7.5, -11.5, 4.2],
      [-3.5, -14, 4.8],
      [1.5, -14.5, 4.8],
      [6.2, -12.5, 4.5],
      [-5.5, -9.2, 3.6],
      [0, -10.5, 4],
      [5, -9.5, 3.8],
    ];
    for (const [bx, by, br] of curls) {
      c.beginPath();
      c.arc(bx, by, br, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = hi;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(-2, -13.5, 2.2, 3.3, 5.8);
    c.stroke();
    c.beginPath();
    c.arc(4, -12, 2.0, 3.3, 5.8);
    c.stroke();
  } else if (style === 'curly-long') {
    c.fillStyle = col;
    const curls: readonly [number, number, number][] = [
      [-hw - 1.5, -6, 4.6],
      [-hw - 2, 1, 4.8],
      [-hw - 1.5, 8, 4.6],
      [hw + 1.5, -6, 4.6],
      [hw + 2, 1, 4.8],
      [hw + 1.5, 8, 4.6],
      [-6, -hh - 1.5, 4.8],
      [0, -hh - 3, 5.2],
      [6, -hh - 1.5, 4.8],
    ];
    for (const [bx, by, br] of curls) {
      c.beginPath();
      c.arc(bx, by, br, 0, Math.PI * 2);
      c.fill();
    }
    c.strokeStyle = hi;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(-1, -hh - 2, 2.4, 3.3, 5.8);
    c.stroke();
  } else if (style === 'afro' || style === 'black-power') {
    const scale = style === 'black-power' ? 1.28 : 1.05;
    const r = style === 'black-power' ? 7.2 : 6.2;
    const yOff = style === 'black-power' ? -5.8 : -3;
    c.fillStyle = col;
    for (let a = Math.PI * 0.9; a <= Math.PI * 2.1; a += 0.3) {
      c.beginPath();
      c.arc(
        Math.cos(a) * (hw + 2.5) * scale,
        Math.sin(a) * (hh + 1.8) * scale + yOff,
        r,
        0,
        Math.PI * 2,
      );
      c.fill();
    }
    c.beginPath();
    c.ellipse(
      0,
      -hh + (style === 'black-power' ? -3 : 1),
      (hw + 2.4) * scale,
      8 * scale,
      0,
      0,
      Math.PI * 2,
    );
    c.fill();
    c.strokeStyle = hi;
    c.lineWidth = 1.05;
    c.beginPath();
    c.arc(-4.5, -hh + yOff - 1, 2.6, 3.4, 5.8);
    c.stroke();
    c.beginPath();
    c.arc(4.5, -hh + yOff, 2.4, 3.4, 5.8);
    c.stroke();
  } else if (style === 'twists') {
    drawSideFade(0.42);
    c.fillStyle = col;
    for (let i = -3; i <= 3; i++) {
      c.beginPath();
      c.ellipse(i * 3.1, -hh - 2.5 + Math.abs(i) * 0.8, 2.6, 5.8, i * 0.14, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
  } else if (style === 'mohawk') {
    drawSideFade(0.25);
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-4.5, -7);
    c.lineTo(-5.5, -hh - 8.5);
    c.lineTo(0, -hh - 11);
    c.lineTo(5.5, -hh - 8.5);
    c.lineTo(4.5, -7);
    c.closePath();
    c.fill();
    c.stroke();
    c.strokeStyle = hi;
    c.lineWidth = 1.2;
    c.beginPath();
    c.moveTo(0, -hh - 9);
    c.lineTo(0, -9);
    c.stroke();
  } else if (style === 'bob-cut') {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-hw - 2.5, 5);
    c.quadraticCurveTo(-hw - 3, -hh - 3.5, 0, -hh - 4);
    c.quadraticCurveTo(hw + 3, -hh - 3.5, hw + 2.5, 5);
    c.lineTo(hw - 0.5, 4);
    c.lineTo(hw - 1, -4.5);
    c.quadraticCurveTo(0, -9, -hw + 1, -4.5);
    c.lineTo(-hw + 0.5, 4);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (style === 'ponytail') {
    // High ponytail visible peeking behind head + sleek front crown
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(0, -hh - 4.5, 6.2, 4.5, 0, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.fillStyle = '#e5c158';
    roundRectPath(c, -4, -hh - 2.5, 8, 2.4, 1);
    c.fill();
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-hw + 0.5, -5);
    c.quadraticCurveTo(-hw, -hh - 3, 0, -hh - 3.5);
    c.quadraticCurveTo(hw, -hh - 3, hw - 0.5, -5);
    c.quadraticCurveTo(0, -9.2, -hw + 0.5, -5);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (style === 'long-straight' || style === 'long-wavy') {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(-hw - 2, 2);
    c.quadraticCurveTo(-hw - 2, -hh - 3.5, 0, -hh - 4);
    c.quadraticCurveTo(hw + 2, -hh - 3.5, hw + 2, 2);
    c.lineTo(hw - 1, -4);
    c.quadraticCurveTo(3, -8, 0, -10.5);
    c.quadraticCurveTo(-3, -8, -hw + 1, -4);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (style === 'manbun') {
    drawSideFade(0.5);
    c.fillStyle = col;
    c.beginPath();
    c.arc(0, -hh - 5.5, 5.4, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    c.beginPath();
    c.moveTo(-hw + 1, -6);
    c.quadraticCurveTo(-hw + 1, -hh - 2.5, 0, -hh - 3);
    c.quadraticCurveTo(hw - 1, -hh - 2.5, hw - 1, -6);
    c.quadraticCurveTo(0, -9, -hw + 1, -6);
    c.closePath();
    c.fill();
    c.stroke();
  } else if (style === 'dreads' || style === 'box-braids') {
    const len = style === 'box-braids' ? 14 : 9.5;
    c.fillStyle = col;
    for (let i = -3; i <= 3; i++) {
      roundRectPath(c, i * 3.8 - 2, -hh - 3.5, 4, len, 2);
      c.fill();
      c.stroke();
      if (style === 'box-braids') {
        c.fillStyle = '#e5c158';
        c.fillRect(i * 3.8 - 1.3, -hh - 3.5 + len - 2.6, 2.6, 1.8);
        c.fillStyle = col;
      }
    }
  }
  c.restore();
}

export function drawHumanizedCharacter(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  cfg: HallAvatarConfig,
  scale = 1,
  opts: {
    facingX?: number;
    speaking?: boolean;
    walking?: boolean;
    walkPhase?: number;
    seated?: boolean;
    facingBack?: boolean;
    blinkClosed?: boolean;
    time?: number;
  } = {},
): void {
  const {
    facingX = 0,
    speaking = false,
    walking = false,
    walkPhase = 0,
    seated = false,
    facingBack = false,
    blinkClosed = false,
    time = 0,
  } = opts;
  const hScale = cfg.height;
  const build = cfg.build;
  const walkCycle = walking ? Math.sin(walkPhase) : 0;
  const bounce = walking ? Math.abs(walkCycle) * -3.2 : speaking ? Math.sin(time * 14) * -1.2 : 0;

  const legH = (seated ? 13 : 26) * hScale;
  const torsoH = 26 * hScale;
  const torsoW = 22 * build;
  const waistW = 19.5 * build;
  const bellyOut = build > 1.1 ? (build - 1.1) * 14 : 0;
  const armW = Math.max(4.4, 5.4 * (0.65 + build * 0.35));

  const hipY = -legH + bounce;
  const shoulderY = hipY - torsoH;
  const headY = shoulderY - 15.5;

  c.save();
  c.translate(x, y);
  c.scale(scale, scale);

  const drawBackGear = () => {
    if (cfg.backItem === 'sword') {
      c.save();
      c.translate(0, shoulderY + 12);
      c.rotate(0.54);
      c.fillStyle = '#d4dee8';
      c.strokeStyle = '#121714';
      c.lineWidth = 1.4;
      c.fillRect(-2.2, -26, 4.4, 48);
      c.strokeRect(-2.2, -26, 4.4, 48);
      c.fillStyle = '#e5c158';
      c.fillRect(-7.5, -21, 15, 3.4);
      c.fillStyle = '#4a2b16';
      c.fillRect(-1.8, -29, 3.6, 8);
      c.restore();
    } else if (cfg.backItem === 'shield') {
      c.fillStyle = '#5a361b';
      c.strokeStyle = '#d4af37';
      c.lineWidth = 1.8;
      c.beginPath();
      c.arc(facingBack ? 0 : -torsoW * 0.4, shoulderY + 14, 11.5, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    } else if (cfg.backItem === 'quiver') {
      c.save();
      c.translate(facingBack ? 4 : torsoW * 0.36, shoulderY + 8);
      c.rotate(-0.35);
      c.fillStyle = '#6e4021';
      c.strokeStyle = '#141414';
      c.lineWidth = 1.4;
      roundRectPath(c, -4, -14, 8, 24, 3);
      c.fill();
      c.stroke();
      c.fillStyle = '#fff';
      c.fillRect(-2.8, -20, 2, 6);
      c.fillRect(1, -21, 2, 7);
      c.restore();
    } else if (cfg.backItem === 'lute') {
      c.save();
      c.translate(facingBack ? 0 : -torsoW * 0.36, shoulderY + 14);
      c.rotate(-0.42);
      c.fillStyle = '#9e6232';
      c.strokeStyle = '#141414';
      c.lineWidth = 1.4;
      c.beginPath();
      c.ellipse(0, 6, 8, 10.5, 0, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      c.fillStyle = '#4a2b16';
      c.fillRect(-1.8, -20, 3.6, 18);
      c.restore();
    } else if (cfg.backItem === 'cape') {
      c.fillStyle = shadeHex(cfg.cloak, -18);
      c.strokeStyle = '#101412';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(-torsoW * 0.54, shoulderY + 2);
      c.lineTo(torsoW * 0.54, shoulderY + 2);
      c.lineTo(torsoW * 0.7, hipY + (seated ? 6 : 16));
      c.lineTo(-torsoW * 0.7, hipY + (seated ? 6 : 16));
      c.closePath();
      c.fill();
      c.stroke();
    } else if (cfg.backItem === 'backpack') {
      c.fillStyle = '#5c3a21';
      c.strokeStyle = '#141414';
      c.lineWidth = 1.4;
      const bw = torsoW * 0.78;
      roundRectPath(c, -bw / 2, shoulderY + 4, bw, torsoH * 0.74, 5);
      c.fill();
      c.stroke();
      c.fillStyle = '#7c502e';
      roundRectPath(c, -bw / 2 + 2, shoulderY + 5, bw - 4, torsoH * 0.28, 3);
      c.fill();
      c.fillStyle = '#e5c158';
      c.fillRect(-2.5, shoulderY + torsoH * 0.3, 5, 3);
    } else if (cfg.backItem === 'wings') {
      c.fillStyle = 'rgba(226, 232, 240, 0.9)';
      c.strokeStyle = '#94a3b8';
      c.lineWidth = 1.3;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(side * 4, shoulderY + 8);
        c.quadraticCurveTo(
          side * (torsoW * 0.95 + 10),
          shoulderY - 12,
          side * (torsoW * 0.8 + 14),
          shoulderY + 12,
        );
        c.quadraticCurveTo(side * (torsoW * 0.7 + 6), shoulderY + 24, side * 4, shoulderY + 18);
        c.closePath();
        c.fill();
        c.stroke();
      }
    }
  };
  if (!facingBack) drawBackGear();

  // Legs & Boots
  const legW = Math.max(5.2, 6.2 * (0.65 + build * 0.36));
  const legSep = Math.max(4.6, waistW * 0.25);
  if (!seated) {
    const legPairs: readonly [number, number][] = [
      [-legSep, walkCycle * 6],
      [legSep, -walkCycle * 6],
    ];
    for (const [lx, stride] of legPairs) {
      c.fillStyle = cfg.pants;
      c.strokeStyle = '#0e120f';
      c.lineWidth = 1.5;
      roundRectPath(c, lx - legW / 2, hipY - 2, legW, legH * 0.74 + stride * 0.2, 3);
      c.fill();
      c.stroke();
      c.fillStyle = '#332013';
      roundRectPath(c, lx - legW / 2 - 0.6, -8.5 + Math.min(0, stride * 0.55), legW + 1.4, 8.5, 3);
      c.fill();
      c.stroke();
    }
  } else {
    c.fillStyle = cfg.pants;
    c.strokeStyle = '#0e120f';
    c.lineWidth = 1.5;
    roundRectPath(c, -waistW * 0.48, hipY - 3, waistW * 0.96, 11, 4);
    c.fill();
    c.stroke();
  }

  // Torso
  c.fillStyle = cfg.cloak;
  c.strokeStyle = '#0e120f';
  c.lineWidth = 1.7;
  c.beginPath();
  c.moveTo(-torsoW / 2, shoulderY + 3);
  c.quadraticCurveTo(0, shoulderY - 3, torsoW / 2, shoulderY + 3);
  c.quadraticCurveTo(
    torsoW / 2 + bellyOut * 0.5,
    shoulderY + torsoH * 0.65,
    waistW / 2 + bellyOut * 0.35,
    hipY + 3,
  );
  c.quadraticCurveTo(0, hipY + 6 + bellyOut * 0.25, -waistW / 2 - bellyOut * 0.35, hipY + 3);
  c.quadraticCurveTo(
    -torsoW / 2 - bellyOut * 0.5,
    shoulderY + torsoH * 0.65,
    -torsoW / 2,
    shoulderY + 3,
  );
  c.closePath();
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = 'rgba(0,0,0,0.18)';
  c.fillRect(torsoW * 0.14, shoulderY - 4, torsoW, torsoH + 14);
  c.fillStyle = 'rgba(255,255,255,0.10)';
  c.fillRect(-torsoW * 0.55, shoulderY - 2, torsoW * 0.28, torsoH + 8);
  c.restore();
  c.stroke();

  if (cfg.outfit === 'armor') {
    c.fillStyle = '#9ea9a4';
    c.strokeStyle = '#242e2a';
    c.lineWidth = 1.4;
    roundRectPath(c, -torsoW * 0.42, shoulderY + 3, torsoW * 0.84, torsoH * 0.7, 5);
    c.fill();
    c.stroke();
  } else if (cfg.outfit === 'jacket' && !facingBack) {
    c.fillStyle = '#e6ece8';
    c.beginPath();
    c.moveTo(-4.5, shoulderY + 1);
    c.lineTo(0, shoulderY + 18);
    c.lineTo(4.5, shoulderY + 1);
    c.closePath();
    c.fill();
    c.strokeStyle = shadeHex(cfg.cloak, -30);
    c.lineWidth = 1.3;
    c.beginPath();
    c.moveTo(-5.5, shoulderY + 2);
    c.lineTo(-4, hipY + 2);
    c.moveTo(5.5, shoulderY + 2);
    c.lineTo(4, hipY + 2);
    c.stroke();
  } else if (cfg.outfit === 'noble' && !facingBack) {
    c.strokeStyle = '#e5c158';
    c.lineWidth = 1.8;
    c.beginPath();
    c.moveTo(-torsoW * 0.35, shoulderY + 2);
    c.lineTo(0, shoulderY + 13);
    c.lineTo(torsoW * 0.35, shoulderY + 2);
    c.stroke();
  } else if (cfg.outfit === 'hoodie') {
    if (!facingBack) {
      // Kangaroo pocket + drawstrings
      c.fillStyle = shadeHex(cfg.cloak, -16);
      c.strokeStyle = '#101412';
      c.lineWidth = 1.1;
      roundRectPath(c, -torsoW * 0.32, hipY - 12, torsoW * 0.64, 9, 3);
      c.fill();
      c.stroke();
      c.strokeStyle = '#f1f5f9';
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(-2.8, shoulderY + 2);
      c.lineTo(-2.8, shoulderY + 10);
      c.moveTo(2.8, shoulderY + 2);
      c.lineTo(2.8, shoulderY + 10);
      c.stroke();
    } else {
      // Folded hood resting on upper back
      c.fillStyle = shadeHex(cfg.cloak, -14);
      c.strokeStyle = '#0e120f';
      c.lineWidth = 1.3;
      roundRectPath(c, -torsoW * 0.36, shoulderY + 1, torsoW * 0.72, 10, 5);
      c.fill();
      c.stroke();
    }
  } else if (cfg.outfit === 'street') {
    // Varsity collar stripes + chest badge
    c.strokeStyle = '#f8fafc';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-torsoW * 0.3, shoulderY + 1.5);
    c.lineTo(torsoW * 0.3, shoulderY + 1.5);
    c.stroke();
    if (!facingBack) {
      c.fillStyle = '#fde047';
      roundRectPath(c, torsoW * 0.1, shoulderY + 6, 5.5, 6, 1.5);
      c.fill();
    }
  } else if (cfg.outfit === 'royal') {
    // Gold shoulder pauldrons & royal sash
    c.fillStyle = '#e5c158';
    c.strokeStyle = '#5c410d';
    c.lineWidth = 1.1;
    c.beginPath();
    c.ellipse(-torsoW * 0.44, shoulderY + 4, 5.2, 3.4, -0.2, 0, Math.PI * 2);
    c.ellipse(torsoW * 0.44, shoulderY + 4, 5.2, 3.4, 0.2, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    if (!facingBack) {
      c.strokeStyle = '#facc15';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-torsoW * 0.36, shoulderY + 4);
      c.lineTo(torsoW * 0.34, hipY - 4);
      c.stroke();
    }
  }
  c.fillStyle = '#362010';
  c.fillRect(-waistW * 0.5 - bellyOut * 0.26, hipY - 5, waistW + bellyOut * 0.52, 4.2);
  if (!facingBack) {
    c.fillStyle = '#e5c158';
    c.fillRect(-3, hipY - 5.4, 6, 5);
  }

  // Arms & Hands
  const armLen = 19.5 * hScale;
  const lS = seated ? -5 : walkCycle * 6.5 + (speaking ? Math.sin(time * 10) * 2.8 : 0);
  const rS = seated ? -5 : -walkCycle * 6.5 - (speaking ? Math.sin(time * 10) * 2.8 : 0);
  const armPairs: readonly [number, number][] = [
    [-1, lS],
    [1, rS],
  ];
  for (const [side, sw] of armPairs) {
    const sx = side * (torsoW * 0.52 + bellyOut * 0.16);
    const sy = shoulderY + 5;
    const ex = sx + side * (seated ? -1.5 : 2.2);
    const ey = sy + armLen * 0.52 + sw * 0.35;
    const hx = ex + side * (seated ? -3 : 1);
    const hy = sy + armLen + sw * 0.65;
    c.strokeStyle = '#0e120f';
    c.lineWidth = armW + 2.4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(ex, ey);
    c.lineTo(hx, hy);
    c.stroke();
    c.strokeStyle = cfg.outfit === 'armor' ? '#95a19c' : shadeHex(cfg.cloak, side < 0 ? 8 : -10);
    c.lineWidth = armW;
    c.beginPath();
    c.moveTo(sx, sy);
    c.lineTo(ex, ey);
    c.lineTo(hx, hy);
    c.stroke();
    c.fillStyle = cfg.skin;
    c.strokeStyle = '#1d140e';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(hx, hy + 1.5, Math.max(3, armW * 0.56), 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  drawHumanizedHead(c, 0, headY, cfg, { facingX, speaking, facingBack, blinkClosed, time });
  if (facingBack) drawBackGear();
  c.restore();
}

export interface CanvasTransform {
  readonly viewScale: number;
  readonly viewOffsetX: number;
  readonly viewOffsetY: number;
}

export function computeHallTransform(width: number, height: number): CanvasTransform {
  const viewScale = Math.min(width / VIEW_W, height / VIEW_H) * 0.99;
  const viewOffsetX = (width - VIEW_W * viewScale) / 2;
  const viewOffsetY = (height - VIEW_H * viewScale) / 2;
  return { viewScale, viewOffsetX, viewOffsetY };
}

export function drawHallScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  frame: HallSceneFrame,
): CanvasTransform {
  ctx.fillStyle = '#060907';
  ctx.fillRect(0, 0, width, height);

  const transform = computeHallTransform(width, height);
  ctx.save();
  ctx.translate(transform.viewOffsetX, transform.viewOffsetY);
  ctx.scale(transform.viewScale, transform.viewScale);
  ctx.translate(-frame.cameraX, 0);

  // 1. Pre-rendered 2-room castle bitmap (1 fast blit!)
  ctx.drawImage(frame.roomCache, 0, 0);

  // 2. Spinning brass gears on the Settings Workbench
  drawSpinningGear(ctx, 108, 392, 14, 8, frame.time * 0.8, '#d4af37', '#5a4312');
  drawSpinningGear(ctx, 130, 405, 11, 7, -frame.time * 1.05, '#c27c3e', '#4d2b10');
  drawSpinningGear(ctx, 108, 417, 9, 6, frame.time * 1.3, '#8fb89f', '#21382a');

  // 3. Gothic windows + fireworks + crackling fireplace flames
  drawGothicWindows(ctx, frame.fireworks);
  drawFireplaceFlames(ctx, frame.time, frame.embers);

  // 4. 3 Interactive TVs above main table
  drawThreeTableTVs(ctx, frame.tvs, frame.hoverTvId, frame.time);

  // 5. Proximity carpet & click ripple
  drawTableZoneCarpet(
    ctx,
    frame.tableWidth,
    frame.tableOccupants,
    frame.tableTier,
    frame.selfSeated,
    frame.time,
  );
  drawClickRipple(ctx, frame.clickRipple, frame.walkTarget);

  // 6. Y-sorted 2.5D layer (back chairs -> back chars -> 3D wooden table -> front chars -> front chairs)
  const queue: { y: number; draw(): void }[] = [
    {
      y: MAIN_TABLE_DEFAULTS.cy + 14,
      draw: () => draw3DTable(ctx, frame.tableWidth, frame.tableExpandFlash),
    },
  ];

  for (let i = 0; i < frame.tableTier; i++) {
    const g = getMainSeatGeometry(i, frame.tableTier);
    const occId = frame.seats[i];
    const ch = occId ? frame.characters.find((c) => c.id === occId) : null;
    const cy = g.chairTuckedY + (g.chairPulledY - g.chairTuckedY) * (ch ? ch.chairPull : 0);
    queue.push({
      y: g.isBack ? cy - 8 : cy + 12,
      draw: () => drawChair25D(ctx, g.x, cy, g.isBack, !occId),
    });
  }

  const perSide = TABLE_TIER_SPEC[frame.tableTier].perSide;
  for (const ch of frame.characters) {
    queue.push({
      y: ch.y,
      draw: () => drawCharacterInScene(ctx, ch, perSide, frame.time),
    });
  }

  queue.sort((a, b) => a.y - b.y);
  for (const item of queue) item.draw();

  ctx.restore();
  return transform;
}

function drawGothicWindows(
  ctx: CanvasRenderingContext2D,
  fireworks: readonly HallParticle[],
): void {
  for (const wx of [360, 940]) {
    ctx.save();
    ctx.fillStyle = '#070f22';
    ctx.strokeStyle = '#3c473f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(wx - 34, 152);
    ctx.lineTo(wx - 34, 84);
    ctx.quadraticCurveTo(wx - 34, 46, wx, 38);
    ctx.quadraticCurveTo(wx + 34, 46, wx + 34, 84);
    ctx.lineTo(wx + 34, 152);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(wx - 16, 62, 2, 2);
    ctx.fillRect(wx + 12, 76, 2, 2);
    for (const fw of fireworks) {
      ctx.fillStyle = fw.color || '#fde047';
      ctx.globalAlpha = Math.max(0, fw.life);
      ctx.beginPath();
      ctx.arc(fw.x, fw.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.strokeStyle = '#252e27';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(wx, 40);
    ctx.lineTo(wx, 152);
    ctx.moveTo(wx - 34, 98);
    ctx.lineTo(wx + 34, 98);
    ctx.stroke();
    ctx.restore();
  }
}

function drawFireplaceFlames(
  ctx: CanvasRenderingContext2D,
  time: number,
  embers: readonly HallParticle[],
): void {
  const hx = 650;
  const baseY = WALL_Y;
  const fl = 1 + Math.sin(time * 9) * 0.08;
  ctx.save();
  const glow = ctx.createRadialGradient(hx, baseY - 12, 10, hx, baseY + 18, 175 * fl);
  glow.addColorStop(0, 'rgba(255, 152, 48, 0.30)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(hx, baseY + 12, 180 * fl, 90 * fl, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let f = -1; f <= 1; f++) {
    const fx = hx + f * 15;
    const fh = 18 + Math.sin(time * 12 + f * 2) * 5;
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(fx, baseY - 15, 10, fh * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.ellipse(fx, baseY - 14, 5.5, fh * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of embers) {
    ctx.fillStyle = `rgba(255, 206, 100, ${Math.max(0, e.life)})`;
    ctx.beginPath();
    ctx.arc(e.x, e.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawThreeTableTVs(
  ctx: CanvasRenderingContext2D,
  tvs: readonly RenderableTvSlot[],
  hoverTvId: number | null,
  time: number,
): void {
  const slots = tvs.length
    ? tvs
    : HALL_TV_SLOTS.map((s) => ({ ...s, participantId: null, ownerName: null, watching: false }));
  for (const tv of slots) {
    const isLive = Boolean(tv.participantId);
    const isHover = hoverTvId === tv.id;
    const left = tv.x - tv.w / 2;
    const top = tv.y - tv.h / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(tv.x, top + tv.h + 18, 28, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#382212';
    ctx.strokeStyle = '#180d06';
    ctx.lineWidth = 1.6;
    ctx.fillRect(tv.x - 5, top + tv.h - 2, 10, 18);
    ctx.strokeRect(tv.x - 5, top + tv.h - 2, 10, 18);
    roundRectPath(ctx, tv.x - 22, top + tv.h + 12, 44, 7, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#25170e';
    ctx.strokeStyle = isLive ? (isHover ? '#86efac' : '#4ade80') : isHover ? '#e2c26b' : '#7c5d2c';
    ctx.lineWidth = isLive ? 2.6 : 1.8;
    roundRectPath(ctx, left, top, tv.w, tv.h, 8);
    ctx.fill();
    ctx.stroke();

    if (isLive) {
      const sg = ctx.createLinearGradient(left + 5, top + 5, left + tv.w - 5, top + tv.h - 5);
      sg.addColorStop(0, '#123220');
      sg.addColorStop(0.5, '#1b4730');
      sg.addColorStop(1, '#1f2b16');
      ctx.fillStyle = sg;
      roundRectPath(ctx, left + 5, top + 5, tv.w - 10, tv.h - 10, 5);
      ctx.fill();

      const scanX = left + 8 + ((time * 36 + tv.id * 25) % (tv.w - 28));
      ctx.fillStyle = 'rgba(74, 222, 128, 0.14)';
      ctx.fillRect(scanX, top + 6, 10, tv.h - 12);

      ctx.fillStyle = '#dc2626';
      roundRectPath(ctx, left + 9, top + 9, 36, 12, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 7.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AO VIVO', left + 27, top + 15);

      ctx.fillStyle = '#e7f8ec';
      ctx.font = '700 10px Inter, system-ui, sans-serif';
      const shortName = (tv.ownerName || 'Tela').slice(0, 14);
      ctx.fillText(shortName, tv.x, top + 37);

      ctx.fillStyle = '#86efac';
      ctx.font = '600 8.5px Inter, system-ui, sans-serif';
      ctx.fillText(tv.watching ? 'Assistindo' : 'Clique p/ assistir', tv.x, top + tv.h - 12);
    } else {
      ctx.fillStyle = '#0d1410';
      roundRectPath(ctx, left + 5, top + 5, tv.w - 10, tv.h - 10, 5);
      ctx.fill();
      ctx.fillStyle = '#586e60';
      ctx.font = '600 9.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${tv.label} · Livre`, tv.x, tv.y);
    }
    ctx.restore();
  }
}

function drawTableZoneCarpet(
  ctx: CanvasRenderingContext2D,
  tableWidth: number,
  occupants: number,
  tier: TableTier,
  selfSeated: boolean,
  time: number,
): void {
  const z = getMainZoneBounds(tableWidth);
  ctx.save();
  const grad = ctx.createRadialGradient(
    MAIN_TABLE_DEFAULTS.cx,
    MAIN_TABLE_DEFAULTS.cy + 10,
    36,
    MAIN_TABLE_DEFAULTS.cx,
    MAIN_TABLE_DEFAULTS.cy + 10,
    z.w * 0.56,
  );
  grad.addColorStop(0, selfSeated ? 'rgba(24, 84, 48, 0.58)' : 'rgba(18, 60, 35, 0.44)');
  grad.addColorStop(1, 'rgba(9, 26, 16, 0.30)');
  ctx.fillStyle = grad;
  roundRectPath(ctx, z.left, z.top, z.w, z.h, 22);
  ctx.fill();

  ctx.setLineDash([9, 6]);
  ctx.lineDashOffset = -time * 16;
  ctx.strokeStyle = selfSeated ? 'rgba(74, 222, 128, 0.85)' : 'rgba(226, 194, 107, 0.45)';
  ctx.lineWidth = selfSeated ? 2.4 : 1.6;
  roundRectPath(ctx, z.left, z.top, z.w, z.h, 22);
  ctx.stroke();
  ctx.setLineDash([]);

  const txt = `Mesa Principal · Geral · ${occupants}/${tier} lugares`;
  ctx.font = '600 11px Inter, system-ui, sans-serif';
  const tw = ctx.measureText(txt).width + 22;
  ctx.fillStyle = selfSeated ? '#0e2818' : '#0a140e';
  ctx.strokeStyle = selfSeated ? '#4ade80' : 'rgba(212, 175, 55, 0.5)';
  ctx.lineWidth = 1.2;
  roundRectPath(ctx, MAIN_TABLE_DEFAULTS.cx - tw / 2, z.bottom - 11, tw, 22, 11);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = selfSeated ? '#b3f8ce' : '#f2d98d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, MAIN_TABLE_DEFAULTS.cx, z.bottom);
  ctx.restore();
}

function drawClickRipple(
  ctx: CanvasRenderingContext2D,
  clickRipple: { x: number; y: number; t: number } | null,
  walkTarget: { x: number; y: number } | null,
): void {
  if (clickRipple) {
    const p = clickRipple.t / 0.7;
    ctx.strokeStyle = `rgba(74, 222, 128, ${(1 - p) * 0.85})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(clickRipple.x, clickRipple.y, 12 + p * 20, 6 + p * 10, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (walkTarget) {
    ctx.fillStyle = 'rgba(74, 222, 128, 0.55)';
    ctx.beginPath();
    ctx.ellipse(walkTarget.x, walkTarget.y, 6, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function draw3DTable(ctx: CanvasRenderingContext2D, tw: number, expandFlash: number): void {
  const td = MAIN_TABLE_DEFAULTS.topDepth;
  const fe = MAIN_TABLE_DEFAULTS.frontEdge;
  const lh = MAIN_TABLE_DEFAULTS.legHeight;
  const tx = MAIN_TABLE_DEFAULTS.cx - tw / 2;
  const ty = MAIN_TABLE_DEFAULTS.cy - td / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRectPath(ctx, tx - 6, ty + td + fe + lh - 20, tw + 12, 28, 12);
  ctx.fill();
  for (const lx of [tx + 20, tx + tw - 36]) {
    ctx.fillStyle = '#4a2b15';
    ctx.strokeStyle = '#180c05';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, lx, ty + td + fe - 2, 15, lh, 3);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#38200f';
  ctx.fillRect(tx + 32, ty + td + fe + lh - 16, tw - 64, 7);
  ctx.fillStyle = '#3d2210';
  ctx.strokeStyle = '#1a0e06';
  ctx.lineWidth = 2;
  roundRectPath(ctx, tx, ty + td - 10, tw, fe + 10, 8);
  ctx.fill();
  ctx.stroke();

  const wood = ctx.createLinearGradient(tx, ty, tx, ty + td);
  wood.addColorStop(0, '#784c2b');
  wood.addColorStop(0.5, '#5d381d');
  wood.addColorStop(1, '#472914');
  ctx.fillStyle = wood;
  roundRectPath(ctx, tx, ty, tw, td, 11);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.3;
  for (let py = ty + 18; py < ty + td - 8; py += 18) {
    ctx.beginPath();
    ctx.moveTo(tx + 8, py);
    ctx.lineTo(tx + tw - 8, py);
    ctx.stroke();
  }
  ctx.strokeStyle = expandFlash > 0 ? '#fde047' : '#a98137';
  ctx.lineWidth = 2.6;
  roundRectPath(ctx, tx, ty, tw, td, 11);
  ctx.stroke();
  ctx.fillStyle = 'rgba(20, 62, 36, 0.78)';
  roundRectPath(ctx, tx + 22, MAIN_TABLE_DEFAULTS.cy - 14, tw - 44, 28, 5);
  ctx.fill();
  for (const ox of [-tw * 0.34, tw * 0.34]) {
    const cx = MAIN_TABLE_DEFAULTS.cx + ox;
    const cy = MAIN_TABLE_DEFAULTS.cy;
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 6.5, 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f8f0d8';
    ctx.fillRect(cx - 2.6, cy - 13, 5.2, 15);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.ellipse(cx, cy - 16, 2.8, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawChair25D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  isBack: boolean,
  isEmpty: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  if (isBack) {
    ctx.fillStyle = '#3b2110';
    ctx.fillRect(-15, -2, 5, 16);
    ctx.fillRect(10, -2, 5, 16);
    ctx.fillStyle = '#683d1f';
    ctx.strokeStyle = '#180d06';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -19, -46, 38, 42, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isEmpty ? '#142c1d' : '#1d472d';
    roundRectPath(ctx, -13, -39, 26, 26, 4);
    ctx.fill();
    ctx.fillStyle = '#1d472d';
    roundRectPath(ctx, -17, -6, 34, 11, 4);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#3b2110';
    ctx.fillRect(-15, -2, 5, 20);
    ctx.fillRect(10, -2, 5, 20);
    ctx.fillStyle = '#173823';
    roundRectPath(ctx, -17, -14, 34, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#683d1f';
    ctx.strokeStyle = '#180d06';
    ctx.lineWidth = 1.8;
    roundRectPath(ctx, -19, -30, 38, 34, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#d4af37';
    ctx.beginPath();
    ctx.arc(0, -13, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  if (isEmpty) {
    ctx.font = '600 9px Inter, system-ui, sans-serif';
    ctx.fillStyle = 'rgba(235, 206, 118, 0.85)';
    ctx.textAlign = 'center';
    ctx.fillText('Vaga', 0, isBack ? -52 : 26);
  }
  ctx.restore();
}

function drawMutedMicBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#090f0b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Microphone capsule
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, cx - 2.1, cy - 4.4, 4.2, 5.6, 2);
  ctx.fill();
  // Stand arc
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy - 0.6, 3.6, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy + 3);
  ctx.lineTo(cx, cy + 4.8);
  ctx.stroke();
  // Diagonal slash
  ctx.strokeStyle = '#fee2e2';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy - 4.5);
  ctx.lineTo(cx + 5, cy + 4.5);
  ctx.stroke();
  ctx.restore();
}

function drawDeafenedBadge(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#090f0b';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Headphones arch + earcups
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy + 0.5, 4.2, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  roundRectPath(ctx, cx - 5.2, cy + 0.2, 2.2, 3.8, 1);
  ctx.fill();
  roundRectPath(ctx, cx + 3, cy + 0.2, 2.2, 3.8, 1);
  ctx.fill();
  // Diagonal slash
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(cx - 5, cy - 4.5);
  ctx.lineTo(cx + 5, cy + 4.5);
  ctx.stroke();
  ctx.restore();
}

function drawFloatingZzz(
  ctx: CanvasRenderingContext2D,
  baseX: number,
  baseY: number,
  time: number,
): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const phase = (time * 0.55 + i * 0.33) % 1;
    const zx = baseX + 10 + i * 6 + Math.sin(time * 2.2 + i) * 3;
    const zy = baseY - phase * 24 - i * 4;
    const alpha = Math.sin(phase * Math.PI) * 0.92;
    const size = 9 + i * 2.2;
    ctx.font = `800 ${size.toFixed(0)}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = `rgba(196, 181, 253, ${alpha.toFixed(2)})`;
    ctx.strokeStyle = `rgba(15, 23, 42, ${(alpha * 0.85).toFixed(2)})`;
    ctx.lineWidth = 2.4;
    const glyph = i === 0 ? 'z' : 'Z';
    ctx.strokeText(glyph, zx, zy);
    ctx.fillText(glyph, zx, zy);
  }
  ctx.restore();
}

function drawCharacterInScene(
  ctx: CanvasRenderingContext2D,
  ch: RenderableCharacter,
  perSide: number,
  time: number,
): void {
  const isDeafened = Boolean(ch.deafened);
  const isAfk = Boolean(ch.afk);
  const isSleepingPose = isDeafened || isAfk;
  const isSpeaking = ch.speaking && !ch.muted && !isDeafened;
  const isBackSeat = ch.seatIdx !== null && ch.seatIdx < perSide;
  const facingBack = ch.seated ? !isBackSeat : ch.facingY < -0.55;

  ctx.save();
  ctx.translate(ch.x, ch.y);

  // Live open-mic voice ripples
  if (isSpeaking) {
    for (let r = 0; r < 2; r++) {
      const p = (time * 0.95 + r * 0.5) % 1;
      ctx.strokeStyle =
        r === 0 ? `rgba(74, 222, 128, ${(1 - p) * 0.88})` : `rgba(232, 198, 92, ${(1 - p) * 0.72})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(0, -16, 22 + p * 36, 11 + p * 18, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  if (!ch.seated) {
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 17 * ch.avatar.build, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gentle head-drop droop when deafened or AFK
  const sleepDropY = isSleepingPose && !ch.walking ? 3.5 : 0;
  drawHumanizedCharacter(ctx, 0, (ch.seated ? 5 : 0) + sleepDropY, ch.avatar, 1.0, {
    facingX: ch.facingX,
    speaking: isSpeaking,
    walking: ch.walking,
    walkPhase: ch.walkPhase,
    seated: ch.seated,
    facingBack,
    blinkClosed: ch.blinkClosed || isSleepingPose,
    time,
  });

  const headTopY = -(82 * ch.avatar.height + 16) + sleepDropY;

  if (isSleepingPose) {
    drawFloatingZzz(ctx, 8, headTopY + 12, time);
  }

  const label = ch.isSelf ? `${ch.name} (Você)` : ch.name;
  ctx.font = '600 11px Inter, system-ui, sans-serif';
  const eqExtra = isSpeaking ? 16 : 0;
  const lw = ctx.measureText(label).width + 18 + eqExtra;
  ctx.fillStyle = isSpeaking
    ? 'rgba(13, 39, 24, 0.96)'
    : isSleepingPose
      ? 'rgba(20, 18, 34, 0.92)'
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
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, -lw / 2, headTopY - 10, lw, 20, 10);
  ctx.fill();
  ctx.stroke();

  if (isSpeaking) {
    const bx = -lw / 2 + 9;
    for (let b = 0; b < 3; b++) {
      const bh = 4 + Math.abs(Math.sin(time * 15 + b * 1.4)) * 7;
      ctx.fillStyle = b === 1 ? '#e8ca74' : '#4ade80';
      roundRectPath(ctx, bx + b * 4, headTopY - bh / 2, 2.4, bh, 1.2);
      ctx.fill();
    }
  }
  ctx.fillStyle = isSpeaking ? '#ecfdf5' : isSleepingPose ? '#ddd6fe' : '#edf4ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, eqExtra / 2, headTopY + 0.5);

  // Clear iconography badges for mic muted and/or audio deafened
  let badgeX = lw / 2 + 11;
  if (ch.muted) {
    drawMutedMicBadge(ctx, badgeX, headTopY);
    badgeX += 18;
  }
  if (isDeafened) {
    drawDeafenedBadge(ctx, badgeX, headTopY);
  }

  if (ch.bubble) {
    const bt = ch.bubble.length > 32 ? ch.bubble.slice(0, 32) + '…' : ch.bubble;
    ctx.font = '600 10.5px Inter, system-ui, sans-serif';
    const bw = ctx.measureText(bt).width + 18;
    ctx.fillStyle = '#13261a';
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1.4;
    roundRectPath(ctx, -bw / 2, headTopY - 36, bw, 22, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#faecc0';
    ctx.fillText(bt, 0, headTopY - 24.5);
  }
  ctx.restore();
}
