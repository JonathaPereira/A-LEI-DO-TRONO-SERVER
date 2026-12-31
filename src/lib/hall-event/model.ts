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

export function courtEnabled(accountId: string) {
  try {
    return localStorage.getItem('mn.court.330.enabled.' + accountId) !== '0';
  } catch {
    return true;
  }
}

export function needsCourtUpgrade(accountId: string) {
  try {
    return courtEnabled(accountId) && !localStorage.getItem('mn.court.330.' + accountId + '.mode');
  } catch {
    return false;
  }
}

export const VIEW_W = 1260;
export const VIEW_H = 720;
export const WORLD_W = VIEW_W;
export const WORLD_H = 720;
export const WALL_Y = 188;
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
  readonly kind: 'chat' | 'settings' | 'avatar';
  readonly title: string;
  readonly subtitle: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly actionText: string;
}

/** Shared stations in the communication hall. */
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
  readonly court?: NonNullable<ReturnType<typeof sanitizeCourtAvatar>>;
  readonly height: number;
  readonly build: number;
  readonly faceShape: FaceShapeId;
  readonly brows: BrowStyleId;
  readonly glassesColor: string;
  readonly headgearColor: string;
  readonly backColor: string;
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
  glassesColor: '#e5c158',
  headgearColor: '#439678',
  backColor: '#92542e',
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

export type CourtTable = 'large' | 'small';

// Stable indices let the room add chairs without moving existing occupants.
export const COURT_SEATS = [
  { table: 'large', x: 248, y: 528 },
  { table: 'large', x: 532, y: 528 },
  { table: 'large', x: 390, y: 528 },
  { table: 'large', x: 248, y: 665 },
  { table: 'large', x: 532, y: 665 },
  { table: 'large', x: 390, y: 665 },
  { table: 'small', x: 865, y: 528 },
  { table: 'small', x: 1030, y: 528 },
  { table: 'small', x: 865, y: 665 },
  { table: 'small', x: 1030, y: 665 },
] as const;

export interface HallPresenceMember {
  readonly courtTable: CourtTable | null;
  readonly courtSeat: number | null;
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

// The v1 sprite indices are stable. Only send the two equipped adjustments.
function sanitizeCourtAvatar(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
  const data = raw as Record<string, unknown>;
  if (data.v !== 1) return;
  function within(value: unknown, min: number, max: number, fallback = 0) {
    return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
      ? value
      : fallback;
  }
  function adjustment(pair: unknown) {
    const values = Array.isArray(pair) ? pair : [];
    return Object.freeze([within(values[0], 80, 120, 100), within(values[1], -7, 7)] as const);
  }
  return Object.freeze({
    v: 1,
    model: within(data.model, 0, 11),
    face: within(data.face, 0, 11),
    skin: within(data.skin, 0, 5),
    mark: within(data.mark, 0, 4),
    iris: within(data.iris, 0, 4),
    beard: within(data.beard, 0, 9),
    brow: within(data.brow, 0, 3),
    fuzz: within(data.fuzz, 0, 5),
    tone: within(data.tone, 0, 5),
    dye: within(data.dye, 0, 5),
    job: within(data.job, 0, 4),
    weapon: within(data.weapon, 0, 8),
    jewel: within(data.jewel, 0, 19),
    frame: within(data.frame, 0, 3),
    hairTint: pickHex(data.hairTint, '') || null,
    hatColor: pickHex(data.hatColor, '#3458c7'),
    rim: pickHex(data.rim, '#47c2ad'),
    cloth: pickHex(data.cloth, '#3458c7'),
    trim: pickHex(data.trim, '#f3b653'),
    edge: pickHex(data.edge, '#55d6ff'),
    jewelFit: adjustment(data.jewelFit),
    frameFit: adjustment(data.frameFit),
  });
}

export function sanitizeHallAvatar(raw: unknown): HallAvatarConfig {
  const input =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const court = sanitizeCourtAvatar(input.court);
  return Object.freeze({
    ...(court ? { court } : {}),
    height: clampNum(input.height, 0.86, 1.14, DEFAULT_HALL_AVATAR.height),
    build: clampNum(input.build, 0.78, 1.36, DEFAULT_HALL_AVATAR.build),
    faceShape: pickId(input.faceShape, FACE_SHAPES, DEFAULT_HALL_AVATAR.faceShape),
    brows: pickId(input.brows, BROW_STYLES, DEFAULT_HALL_AVATAR.brows),
    glassesColor: pickHex(input.glassesColor, DEFAULT_HALL_AVATAR.glassesColor),
    headgearColor: pickHex(input.headgearColor, DEFAULT_HALL_AVATAR.headgearColor),
    backColor: pickHex(input.backColor, DEFAULT_HALL_AVATAR.backColor),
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
    ...DEFAULT_HALL_AVATAR,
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

export function hallDaylight(hour: number) {
  return hour >= 6 && hour < 17;
}

// Both tables belong to one voice channel. Width interpolates between capacity tiers.
export function hallTables(width: number) {
  const growth = Math.max(0, Math.min(3, (width - 286) / 130));
  return [
    { x: 540, width: 212 + 92 * Math.min(1, growth) + 92 * Math.max(0, growth - 2) },
    { x: 955, width: 152 + 94 * Math.max(0, Math.min(1, growth - 1)) },
  ] as const;
}

export function getMainSeatGeometry(seatIdx: number, tier: TableTier): SeatGeometry {
  const spec = TABLE_TIER_SPEC[tier];
  const perSide = spec.perSide;
  const isBack = seatIdx < perSide;
  const col = isBack ? seatIdx : seatIdx - perSide;
  const [large, small] = hallTables(spec.w);
  const firstCount = Math.ceil(perSide / 2);
  const left = col < firstCount;
  const count = left ? firstCount : perSide - firstCount;
  const x =
    (left ? large : small).x +
    ((left ? col : col - firstCount) - (count - 1) / 2) * (left ? 124 : 112);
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
  return (
    y > MAIN_TABLE_DEFAULTS.cy - 139 &&
    y < MAIN_TABLE_DEFAULTS.cy + 155 &&
    hallTables(tableWidth).some((t) => Math.abs(x - t.x) < t.width / 2 + 40)
  );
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
  for (const id of Object.values(seats)) {
    if (Object.values(next).includes(id)) continue;
    for (let i = 0; i < newTier; i++)
      if (!next[i]) {
        next[i] = id;
        break;
      }
  }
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

  for (const table of hallTables(tableWidth)) {
    const halfTableW = table.width / 2 + 20;
    if (
      x > table.x - halfTableW &&
      x < table.x + halfTableW &&
      y > MAIN_TABLE_DEFAULTS.cy - 48 &&
      y < MAIN_TABLE_DEFAULTS.cy + 78
    ) {
      if (Math.abs(prevX - table.x) / halfTableW > Math.abs(prevY - MAIN_TABLE_DEFAULTS.cy) / 60) {
        x = prevX;
      } else {
        y = prevY;
      }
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
    courtTable:
      input.courtTable === 'small' || input.courtTable === 'large'
        ? (input.courtTable as CourtTable)
        : null,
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
