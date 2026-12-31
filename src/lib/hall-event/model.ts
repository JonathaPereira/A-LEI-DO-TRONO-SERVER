/**
 * Pure domain model, geometry, adaptive table math, avatar catalog and gating rules
 * for the temporary New Year 2027 Medieval Hall event ("Salão da Corte · Feliz 2027").
 *
 * Turning NEW_YEAR_2027_HALL_ENABLED = false cleanly restores the classic layout
 * with zero destructive changes to the existing application.
 */

export const NEW_YEAR_2027_HALL_ENABLED = true;
export const HALL_EVENT_STORAGE_KEY = 'mnHallEvent2027Mode';
export const HALL_AVATAR_STORAGE_PREFIX = 'mnHallAvatar2027:';

export const VIEW_W = 1260;
export const VIEW_H = 720;
export const WORLD_W = 2300;
export const WORLD_H = 720;
export const WALL_Y = 188;
export const DIVIDER_X = 1250;
export const DOOR_TOP = 365;
export const DOOR_BOT = 510;

export const MAIN_TABLE_DEFAULTS = Object.freeze({
  cx: 650,
  cy: 465,
  topDepth: 92,
  frontEdge: 16,
  legHeight: 36,
});

export type TableTier = 4 | 6 | 8 | 10;

export const TABLE_TIER_SPEC: Readonly<
  Record<TableTier, { w: number; perSide: number; gap: number }>
> = Object.freeze({
  4: { w: 286, perSide: 2, gap: 128 },
  6: { w: 416, perSide: 3, gap: 130 },
  8: { w: 546, perSide: 4, gap: 130 },
  10: { w: 676, perSide: 5, gap: 130 },
});

export const HALL_TV_SLOTS = Object.freeze([
  { id: 0, label: 'TV 1', x: 475, y: 256, w: 114, h: 68 },
  { id: 1, label: 'TV 2', x: 650, y: 256, w: 114, h: 68 },
  { id: 2, label: 'TV 3', x: 825, y: 256, w: 114, h: 68 },
] as const);

export interface HallInteractable {
  readonly id: string;
  readonly kind: 'chat' | 'settings' | 'avatar' | 'game';
  readonly gameDestination?:
    'throne' | 'love-letter' | 'similo' | 'azul' | 'splendor' | 'ticket-to-ride';
  readonly title: string;
  readonly subtitle: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly actionText: string;
}

/** Room 1 stations + Room 2 multiplayer-only games (press E near table, no sitting required). */
export const HALL_INTERACTABLES: readonly HallInteractable[] = Object.freeze([
  {
    id: 'chat',
    kind: 'chat',
    title: 'Mural #Geral',
    subtitle: 'Conversa da Corte',
    x: 185,
    y: 215,
    radius: 82,
    actionText: 'Abrir Mural de Chat (#Geral)',
  },
  {
    id: 'settings',
    kind: 'settings',
    title: 'Bancada de Configurações',
    subtitle: 'Áudio · Vídeo · Transmissão',
    x: 145,
    y: 415,
    radius: 96,
    actionText: 'Abrir Configurações (Áudio / Vídeo / Câmera / Tela)',
  },
  {
    id: 'avatar',
    kind: 'avatar',
    title: 'Espelho · Meu Avatar',
    subtitle: 'Customização',
    x: 1085,
    y: 255,
    radius: 88,
    actionText: 'Customizar Meu Personagem',
  },
  {
    id: 'game-throne',
    kind: 'game',
    gameDestination: 'throne',
    title: 'A Lei do Trono',
    subtitle: 'CARTAS · MULTIPLAYER',
    x: 1475,
    y: 340,
    radius: 98,
    actionText: 'Abrir A Lei do Trono',
  },
  {
    id: 'game-love-letter',
    kind: 'game',
    gameDestination: 'love-letter',
    title: 'Love Letter',
    subtitle: '2–6 JOGADORES',
    x: 1765,
    y: 340,
    radius: 98,
    actionText: 'Abrir Love Letter',
  },
  {
    id: 'game-similo',
    kind: 'game',
    gameDestination: 'similo',
    title: 'Similo',
    subtitle: 'CO-OP · 2–8 JOG.',
    x: 2055,
    y: 340,
    radius: 98,
    actionText: 'Abrir Similo',
  },
  {
    id: 'game-azul',
    kind: 'game',
    gameDestination: 'azul',
    title: 'Azul',
    subtitle: '2–4 JOGADORES',
    x: 1475,
    y: 545,
    radius: 98,
    actionText: 'Abrir Azul',
  },
  {
    id: 'game-splendor',
    kind: 'game',
    gameDestination: 'splendor',
    title: 'Splendor',
    subtitle: '2–4 JOGADORES',
    x: 1765,
    y: 545,
    radius: 98,
    actionText: 'Abrir Splendor',
  },
  {
    id: 'game-ticket-to-ride',
    kind: 'game',
    gameDestination: 'ticket-to-ride',
    title: 'Ticket to Ride',
    subtitle: '2–5 JOGADORES',
    x: 2055,
    y: 545,
    radius: 98,
    actionText: 'Abrir Ticket to Ride',
  },
]);

export const FACE_SHAPES = Object.freeze([
  { id: 'oval', label: 'Oval' },
  { id: 'square', label: 'Quadrado' },
  { id: 'round', label: 'Redondo' },
  { id: 'long', label: 'Alongado' },
] as const);

export const BROW_STYLES = Object.freeze([
  { id: 'thin', label: 'Finas' },
  { id: 'medium', label: 'Médias' },
  { id: 'thick', label: 'Grossas' },
  { id: 'arched', label: 'Arqueadas' },
] as const);

export const HAIR_STYLES = Object.freeze([
  { id: 'fade-low', label: 'Degradê Baixo' },
  { id: 'fade-quiff', label: 'Degradê + Topete' },
  { id: 'undercut', label: 'Undercut Lateral' },
  { id: 'side-part', label: 'Social Repartido' },
  { id: 'buzz', label: 'Buzz / Militar' },
  { id: 'messy-med', label: 'Médio Bagunçado' },
  { id: 'curly-fade', label: 'Cacheado Fade' },
  { id: 'curly-long', label: 'Cacheado Longo' },
  { id: 'afro', label: 'Afro Volumoso' },
  { id: 'black-power', label: 'Black Power Alto' },
  { id: 'twists', label: 'Twists / Nagô' },
  { id: 'dreads', label: 'Dreads' },
  { id: 'box-braids', label: 'Box Braids' },
  { id: 'mohawk', label: 'Moicano Fade' },
  { id: 'bob-cut', label: 'Chanel / Bob' },
  { id: 'ponytail', label: 'Rabo de Cavalo' },
  { id: 'long-straight', label: 'Longo Liso' },
  { id: 'long-wavy', label: 'Longo Ondulado' },
  { id: 'manbun', label: 'Coque / Samurai' },
  { id: 'bald', label: 'Careca' },
] as const);

export const BEARD_STYLES = Object.freeze([
  { id: 'none', label: 'Limpo' },
  { id: 'stubble', label: 'Por fazer' },
  { id: 'goatee', label: 'Cavanhaque' },
  { id: 'mustache', label: 'Bigode' },
  { id: 'trimmed', label: 'Alinhada' },
  { id: 'full', label: 'Cheia' },
] as const);

export const GLASSES_STYLES = Object.freeze([
  { id: 'none', label: 'Sem' },
  { id: 'rect', label: 'Retang.' },
  { id: 'round', label: 'Redondo' },
  { id: 'shades', label: 'Escuros' },
  { id: 'visor', label: 'Visor Cyber' },
  { id: 'monocle', label: 'Monóculo' },
] as const);

export const OUTFIT_STYLES = Object.freeze([
  { id: 'tunic', label: 'Túnica' },
  { id: 'armor', label: 'Armadura' },
  { id: 'jacket', label: 'Jaqueta' },
  { id: 'hoodie', label: 'Moletom' },
  { id: 'street', label: 'Varsity' },
  { id: 'royal', label: 'Traje Real' },
  { id: 'mage', label: 'Manto' },
  { id: 'ranger', label: 'Patrulheiro' },
  { id: 'noble', label: 'Gibão' },
] as const);

export const BACK_ITEM_STYLES = Object.freeze([
  { id: 'none', label: 'Nenhum' },
  { id: 'sword', label: 'Espada' },
  { id: 'shield', label: 'Escudo' },
  { id: 'quiver', label: 'Aljava' },
  { id: 'cape', label: 'Capa' },
  { id: 'lute', label: 'Alaúde' },
  { id: 'backpack', label: 'Mochila' },
  { id: 'wings', label: 'Asas' },
] as const);

export const HEADGEAR_STYLES = Object.freeze([
  { id: 'none', label: 'Sem chapéu' },
  { id: 'party27', label: '🎉 2027' },
  { id: 'crown', label: 'Coroa' },
  { id: 'headset', label: 'Headset' },
  { id: 'cap', label: 'Boné' },
  { id: 'beanie', label: 'Gorro' },
  { id: 'wizard', label: 'Mago' },
  { id: 'halo', label: 'Auréola' },
  { id: 'hood', label: 'Capuz' },
  { id: 'bandana', label: 'Bandana' },
] as const);

export const EYE_COLOR_PALETTE = Object.freeze([
  '#2a1d15',
  '#5c3c24',
  '#2e6f9e',
  '#2d7a4f',
  '#9c6e29',
  '#4a5568',
] as const);

export const CLOAK_PALETTE = Object.freeze([
  '#1c6338',
  '#852a2a',
  '#1f4480',
  '#632f78',
  '#99601e',
  '#24646b',
  '#2b3033',
  '#7a2852',
  '#b89235',
  '#d8e0dc',
] as const);

export const PANTS_PALETTE = Object.freeze([
  '#222529',
  '#3d2c20',
  '#1e2f40',
  '#38273e',
  '#4d3c26',
  '#203629',
] as const);

export const SKIN_PALETTE = Object.freeze([
  '#fce3cf',
  '#f3cda9',
  '#e3b28a',
  '#cf966b',
  '#b1774e',
  '#8e5a37',
  '#6c4127',
  '#4d2d1b',
] as const);

export const HAIR_COLOR_PALETTE = Object.freeze([
  '#171412',
  '#472d1b',
  '#8f5222',
  '#b8451e',
  '#8f2929',
  '#d4b159',
  '#d8dce3',
  '#1d7a8a',
  '#233b54',
  '#572f66',
] as const);

export type FaceShapeId = (typeof FACE_SHAPES)[number]['id'];
export type BrowStyleId = (typeof BROW_STYLES)[number]['id'];
export type HairStyleId = (typeof HAIR_STYLES)[number]['id'];
export type BeardStyleId = (typeof BEARD_STYLES)[number]['id'];
export type GlassesStyleId = (typeof GLASSES_STYLES)[number]['id'];
export type OutfitStyleId = (typeof OUTFIT_STYLES)[number]['id'];
export type BackItemStyleId = (typeof BACK_ITEM_STYLES)[number]['id'];
export type HeadgearStyleId = (typeof HEADGEAR_STYLES)[number]['id'];

export interface HallAvatarConfig {
  readonly height: number;
  readonly build: number;
  readonly faceShape: FaceShapeId;
  readonly brows: BrowStyleId;
  readonly eyeColor: string;
  readonly hairStyle: HairStyleId;
  readonly beard: BeardStyleId;
  readonly glasses: GlassesStyleId;
  readonly outfit: OutfitStyleId;
  readonly backItem: BackItemStyleId;
  readonly headgear: HeadgearStyleId;
  readonly cloak: string;
  readonly pants: string;
  readonly skin: string;
  readonly hairColor: string;
}

export const DEFAULT_HALL_AVATAR: HallAvatarConfig = Object.freeze({
  height: 1.0,
  build: 1.02,
  faceShape: 'square',
  brows: 'medium',
  eyeColor: '#5c3c24',
  hairStyle: 'fade-quiff',
  beard: 'trimmed',
  glasses: 'none',
  outfit: 'jacket',
  backItem: 'sword',
  headgear: 'none',
  cloak: '#1c6338',
  pants: '#222529',
  skin: '#e3b28a',
  hairColor: '#171412',
});

export interface HallPresenceMember {
  readonly clientId: string;
  readonly accountId: string;
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly seated: boolean;
  readonly seatIdx: number | null;
  readonly avatar: HallAvatarConfig;
  readonly updatedAt: number;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function clampNum(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value * 100) / 100));
}

function pickId<T extends string>(
  value: unknown,
  list: readonly { readonly id: T }[],
  fallback: T,
): T {
  if (typeof value === 'string' && list.some((item) => item.id === value)) {
    return value as T;
  }
  return fallback;
}

function pickHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_COLOR.test(value) ? value : fallback;
}

export function sanitizeHallAvatar(raw: unknown): HallAvatarConfig {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return Object.freeze({
    height: clampNum(input.height, 0.86, 1.14, DEFAULT_HALL_AVATAR.height),
    build: clampNum(input.build, 0.78, 1.36, DEFAULT_HALL_AVATAR.build),
    faceShape: pickId(input.faceShape, FACE_SHAPES, DEFAULT_HALL_AVATAR.faceShape),
    brows: pickId(input.brows, BROW_STYLES, DEFAULT_HALL_AVATAR.brows),
    eyeColor: pickHex(input.eyeColor, DEFAULT_HALL_AVATAR.eyeColor),
    hairStyle: pickId(input.hairStyle, HAIR_STYLES, DEFAULT_HALL_AVATAR.hairStyle),
    beard: pickId(input.beard, BEARD_STYLES, DEFAULT_HALL_AVATAR.beard),
    glasses: pickId(input.glasses, GLASSES_STYLES, DEFAULT_HALL_AVATAR.glasses),
    outfit: pickId(input.outfit, OUTFIT_STYLES, DEFAULT_HALL_AVATAR.outfit),
    backItem: pickId(input.backItem, BACK_ITEM_STYLES, DEFAULT_HALL_AVATAR.backItem),
    headgear: pickId(input.headgear, HEADGEAR_STYLES, DEFAULT_HALL_AVATAR.headgear),
    cloak: pickHex(input.cloak, DEFAULT_HALL_AVATAR.cloak),
    pants: pickHex(input.pants, DEFAULT_HALL_AVATAR.pants),
    skin: pickHex(input.skin, DEFAULT_HALL_AVATAR.skin),
    hairColor: pickHex(input.hairColor, DEFAULT_HALL_AVATAR.hairColor),
  });
}

export function defaultAvatarForId(seedId: string): HallAvatarConfig {
  let hash = 2166136261;
  for (let i = 0; i < seedId.length; i++) {
    hash ^= seedId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const next = () => {
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    return (hash >>> 0) / 4294967296;
  };
  const pick = <T>(arr: readonly T[]): T => arr[Math.floor(next() * arr.length)]!;
  return Object.freeze({
    height: Math.round((0.92 + next() * 0.18) * 100) / 100,
    build: Math.round((0.84 + next() * 0.42) * 100) / 100,
    faceShape: pick(FACE_SHAPES).id,
    brows: pick(BROW_STYLES).id,
    eyeColor: pick(EYE_COLOR_PALETTE),
    hairStyle: pick(HAIR_STYLES).id,
    beard: pick(BEARD_STYLES).id,
    glasses: next() > 0.72 ? pick(GLASSES_STYLES).id : 'none',
    outfit: pick(OUTFIT_STYLES).id,
    backItem: pick(BACK_ITEM_STYLES).id,
    headgear: 'none',
    cloak: pick(CLOAK_PALETTE),
    pants: pick(PANTS_PALETTE),
    skin: pick(SKIN_PALETTE),
    hairColor: pick(HAIR_COLOR_PALETTE),
  });
}

export function loadSavedHallAvatar(accountId: string | null | undefined): HallAvatarConfig {
  const fallback = accountId ? defaultAvatarForId(accountId) : DEFAULT_HALL_AVATAR;
  if (!accountId || typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(HALL_AVATAR_STORAGE_PREFIX + accountId);
    if (!raw) return fallback;
    return sanitizeHallAvatar(JSON.parse(raw));
  } catch {
    return fallback;
  }
}

export function saveHallAvatar(
  accountId: string | null | undefined,
  avatar: HallAvatarConfig,
): void {
  if (!accountId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(HALL_AVATAR_STORAGE_PREFIX + accountId, JSON.stringify(avatar));
  } catch {}
}

export function neededTableTier(occupantCount: number): TableTier {
  if (occupantCount <= 4) return 4;
  if (occupantCount <= 6) return 6;
  if (occupantCount <= 8) return 8;
  return 10;
}

export interface SeatGeometry {
  readonly isBack: boolean;
  readonly x: number;
  readonly chairTuckedY: number;
  readonly chairPulledY: number;
  readonly approachY: number;
  readonly seatedY: number;
  readonly facingX: number;
  readonly facingY: number;
}

export function getMainSeatGeometry(seatIdx: number, tier: TableTier): SeatGeometry {
  const spec = TABLE_TIER_SPEC[tier];
  const perSide = spec.perSide;
  const isBack = seatIdx < perSide;
  const col = isBack ? seatIdx : seatIdx - perSide;
  const x = MAIN_TABLE_DEFAULTS.cx - ((perSide - 1) * spec.gap) / 2 + col * spec.gap;
  const halfD = MAIN_TABLE_DEFAULTS.topDepth / 2;
  if (isBack) {
    return {
      isBack: true,
      x,
      chairTuckedY: MAIN_TABLE_DEFAULTS.cy - halfD - 6,
      chairPulledY: MAIN_TABLE_DEFAULTS.cy - halfD - 34,
      approachY: MAIN_TABLE_DEFAULTS.cy - halfD - 52,
      seatedY: MAIN_TABLE_DEFAULTS.cy - halfD - 2,
      facingX: 0,
      facingY: 1,
    };
  }
  return {
    isBack: false,
    x,
    chairTuckedY: MAIN_TABLE_DEFAULTS.cy + halfD + 36,
    chairPulledY: MAIN_TABLE_DEFAULTS.cy + halfD + 64,
    approachY: MAIN_TABLE_DEFAULTS.cy + halfD + 84,
    seatedY: MAIN_TABLE_DEFAULTS.cy + halfD + 32,
    facingX: 0,
    facingY: -1,
  };
}

export function getMainZoneBounds(tableWidth: number) {
  const w = tableWidth + 148;
  const h = MAIN_TABLE_DEFAULTS.topDepth + 186;
  return {
    left: MAIN_TABLE_DEFAULTS.cx - w / 2,
    right: MAIN_TABLE_DEFAULTS.cx + w / 2,
    top: MAIN_TABLE_DEFAULTS.cy - h / 2,
    bottom: MAIN_TABLE_DEFAULTS.cy + h / 2 + 16,
    w,
    h: h + 16,
  };
}

export function isInsideMainTableZone(x: number, y: number, tableWidth: number): boolean {
  const z = getMainZoneBounds(tableWidth);
  return x > z.left && x < z.right && y > z.top && y < z.bottom;
}

export function remapSeatsForTier(
  seats: Record<number, string>,
  oldTier: TableTier,
  newTier: TableTier,
): Record<number, string> {
  if (oldTier === newTier) return { ...seats };
  const oldPer = TABLE_TIER_SPEC[oldTier].perSide;
  const newPer = TABLE_TIER_SPEC[newTier].perSide;
  const backs: string[] = [];
  const fronts: string[] = [];
  Object.keys(seats)
    .map(Number)
    .sort((a, b) => a - b)
    .forEach((idx) => {
      const id = seats[idx];
      if (!id) return;
      if (idx < oldPer) backs.push(id);
      else fronts.push(id);
    });
  const next: Record<number, string> = {};
  backs.forEach((id, i) => {
    if (i < newPer) next[i] = id;
  });
  fronts.forEach((id, i) => {
    if (i < newPer) next[newPer + i] = id;
  });
  return next;
}

export function clampHallPosition(
  prevX: number,
  prevY: number,
  nextX: number,
  nextY: number,
  tableWidth: number,
): { x: number; y: number } {
  let x = Math.max(60, Math.min(WORLD_W - 60, nextX));
  let y = Math.max(WALL_Y + 34, Math.min(WORLD_H - 36, nextY));

  const hitsDivider =
    (prevX < DIVIDER_X - 18 && x >= DIVIDER_X - 18) ||
    (prevX > DIVIDER_X + 18 && x <= DIVIDER_X + 18);
  if (hitsDivider && (y < DOOR_TOP + 16 || y > DOOR_BOT - 16)) {
    x = prevX;
  }

  const halfTableW = tableWidth / 2 + 20;
  if (
    x > MAIN_TABLE_DEFAULTS.cx - halfTableW &&
    x < MAIN_TABLE_DEFAULTS.cx + halfTableW &&
    y > MAIN_TABLE_DEFAULTS.cy - 48 &&
    y < MAIN_TABLE_DEFAULTS.cy + 78
  ) {
    if (
      Math.abs(prevX - MAIN_TABLE_DEFAULTS.cx) / halfTableW >
      Math.abs(prevY - MAIN_TABLE_DEFAULTS.cy) / 60
    ) {
      x = prevX;
    } else {
      y = prevY;
    }
  }

  return { x, y };
}

export function sanitizeHallStatePayload(raw: unknown) {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const seatRaw = input.seatIdx;
  const seatIdx =
    typeof seatRaw === 'number' && Number.isInteger(seatRaw) && seatRaw >= 0 && seatRaw < 10
      ? seatRaw
      : null;
  return {
    x: clampNum(input.x, 60, WORLD_W - 60, 650),
    y: clampNum(input.y, WALL_Y + 34, WORLD_H - 36, 650),
    facingX: clampNum(input.facingX, -1, 1, 0),
    facingY: clampNum(input.facingY, -1, 1, -1),
    seated: input.seated === true,
    seatIdx: input.seated === true ? seatIdx : null,
    avatar: sanitizeHallAvatar(input.avatar),
  };
}

export function shouldShowHallEvent(opts: {
  enabled: boolean;
  authenticated: boolean;
  inGameScreen: boolean;
  isAndroid: boolean;
  viewportWidth: number;
  userModeOverride: 'hall' | 'classic' | null;
}): boolean {
  if (!opts.enabled) return false;
  if (!opts.authenticated) return false;
  if (opts.inGameScreen) return false;
  if (opts.isAndroid || opts.viewportWidth <= 760) return false;
  if (opts.userModeOverride === 'classic') return false;
  return true;
}
