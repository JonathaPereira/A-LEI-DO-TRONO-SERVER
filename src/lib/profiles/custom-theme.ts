export const CUSTOM_THEME_SURFACES = [
  { id: 'pure', label: 'Obsidiana Pura', description: 'Preto absoluto fosco de alto contraste' },
  { id: 'warm', label: 'Carbono Quente', description: 'Preto fosco levemente aquecido' },
  { id: 'cool', label: 'Abismo Frio', description: 'Preto fosco com tom azulado discreto' },
  {
    id: 'tinted',
    label: 'Tintado pela Cor 1',
    description: 'Preto profundo harmonizado com a cor primária',
  },
] as const;

export type CustomThemeSurface = (typeof CUSTOM_THEME_SURFACES)[number]['id'];

export interface CustomThemeConfig {
  readonly primary: string;
  readonly secondary: string;
  readonly surface: CustomThemeSurface;
}

export const DEFAULT_CUSTOM_THEME: CustomThemeConfig = Object.freeze({
  primary: '#44d62c',
  secondary: '#5cff42',
  surface: 'tinted',
});

export const CUSTOM_THEME_CSS_PROPS = Object.freeze([
  '--app-theme-bg',
  '--app-theme-bg-top',
  '--app-theme-side',
  '--app-theme-rail',
  '--app-theme-card',
  '--app-theme-input',
  '--app-theme-border',
  '--app-theme-border-strong',
  '--app-theme-text',
  '--app-theme-muted',
  '--app-theme-accent',
  '--app-theme-accent-2',
  '--app-theme-accent-hover',
  '--app-theme-on-accent',
  '--app-theme-soft',
  '--app-theme-soft-2',
  '--app-theme-ambient',
  '--app-theme-ambient-2',
  '--app-theme-glow',
  '--app-theme-glow-2',
  '--app-theme-dot',
] as const);

type Rgb = readonly [number, number, number];

const SURFACE_BASES: Record<CustomThemeSurface, { bg: Rgb; top: Rgb; text: Rgb; muted: Rgb }> = {
  pure: {
    bg: [5, 6, 7],
    top: [9, 11, 13],
    text: [243, 246, 248],
    muted: [152, 162, 170],
  },
  warm: {
    bg: [8, 5, 4],
    top: [14, 9, 6],
    text: [255, 245, 238],
    muted: [189, 163, 147],
  },
  cool: {
    bg: [4, 7, 11],
    top: [6, 11, 16],
    text: [239, 248, 255],
    muted: [147, 174, 196],
  },
  tinted: {
    bg: [4, 5, 6],
    top: [7, 9, 11],
    text: [244, 247, 249],
    muted: [154, 168, 176],
  },
};

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function toHexByte(n: number): string {
  return clampByte(n).toString(16).padStart(2, '0');
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

function hexToRgb(hex: string): Rgb {
  const clean = hex.slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(a: Rgb, b: Rgb, weightB: number): Rgb {
  const w = Math.max(0, Math.min(1, weightB));
  const inv = 1 - w;
  return [
    clampByte(a[0] * inv + b[0] * w),
    clampByte(a[1] * inv + b[1] * w),
    clampByte(a[2] * inv + b[2] * w),
  ];
}

function rgba(rgb: Rgb, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(trimmed);
  if (short) {
    const [r, g, b] = short[1].toLowerCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  const full = /^#([0-9a-f]{6})$/i.exec(trimmed);
  if (full) return `#${full[1].toLowerCase()}`;
  return fallback;
}

function normalizeSurface(value: unknown, fallback: CustomThemeSurface): CustomThemeSurface {
  return CUSTOM_THEME_SURFACES.find((item) => item.id === value)?.id ?? fallback;
}

export function parseCustomTheme(
  raw: unknown,
  fallback: CustomThemeConfig = DEFAULT_CUSTOM_THEME,
): CustomThemeConfig {
  let source: unknown = raw;
  if (typeof raw === 'string') {
    try {
      source = JSON.parse(raw);
    } catch {
      return Object.freeze({ ...fallback });
    }
  }
  if (!source || typeof source !== 'object') {
    return Object.freeze({ ...fallback });
  }
  const record = source as Record<string, unknown>;
  return Object.freeze({
    primary: normalizeHexColor(record.primary, fallback.primary),
    secondary: normalizeHexColor(record.secondary, fallback.secondary),
    surface: normalizeSurface(record.surface, fallback.surface),
  });
}

export function contrastRatio(hexA: string, hexB: string): number {
  const normA = normalizeHexColor(hexA, '#000000');
  const normB = normalizeHexColor(hexB, '#ffffff');
  const l1 = relativeLuminance(normA);
  const l2 = relativeLuminance(normB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function pickReadableText(backgroundHex: string): '#050806' | '#ffffff' {
  const dark = '#050806';
  const light = '#ffffff';
  return contrastRatio(backgroundHex, dark) >= contrastRatio(backgroundHex, light) ? dark : light;
}

export function buildCustomThemeVariables(
  input: CustomThemeConfig,
): Record<(typeof CUSTOM_THEME_CSS_PROPS)[number], string> {
  const config = parseCustomTheme(input);
  const pRgb = hexToRgb(config.primary);
  const sRgb = hexToRgb(config.secondary);
  const preset = SURFACE_BASES[config.surface];

  // Keep dark surfaces strictly Stealth Dark even if user picks bright/white accents.
  const tintWeight = config.surface === 'tinted' ? 0.055 : 0.02;
  const bgRgb = mixRgb(preset.bg, pRgb, tintWeight);
  const bgTopRgb = mixRgb(preset.top, pRgb, tintWeight + 0.025);
  const sideRgb = mixRgb(bgTopRgb, pRgb, 0.02);
  const railRgb = mixRgb([3, 4, 5], bgRgb, 0.65);
  const cardRgb = mixRgb(bgTopRgb, [255, 255, 255], 0.065);
  const inputRgb = mixRgb(bgRgb, [0, 0, 0], 0.25);
  const borderRgb = mixRgb(cardRgb, pRgb, 0.22);
  const borderStrongRgb = mixRgb(cardRgb, pRgb, 0.46);
  const textRgb = mixRgb(preset.text, pRgb, 0.03);
  const mutedRgb = mixRgb(preset.muted, pRgb, 0.07);
  const softRgb = mixRgb(bgTopRgb, pRgb, 0.18);
  const soft2Rgb = mixRgb(bgTopRgb, sRgb, 0.18);
  const hoverRgb = mixRgb(pRgb, [255, 255, 255], 0.16);

  return {
    '--app-theme-bg': rgbToHex(bgRgb),
    '--app-theme-bg-top': rgbToHex(bgTopRgb),
    '--app-theme-side': rgbToHex(sideRgb),
    '--app-theme-rail': rgbToHex(railRgb),
    '--app-theme-card': rgbToHex(cardRgb),
    '--app-theme-input': rgbToHex(inputRgb),
    '--app-theme-border': rgbToHex(borderRgb),
    '--app-theme-border-strong': rgbToHex(borderStrongRgb),
    '--app-theme-text': rgbToHex(textRgb),
    '--app-theme-muted': rgbToHex(mutedRgb),
    '--app-theme-accent': config.primary,
    '--app-theme-accent-2': config.secondary,
    '--app-theme-accent-hover': rgbToHex(hoverRgb),
    '--app-theme-on-accent': pickReadableText(config.primary),
    '--app-theme-soft': rgbToHex(softRgb),
    '--app-theme-soft-2': rgbToHex(soft2Rgb),
    '--app-theme-ambient': rgba(pRgb, 0.1),
    '--app-theme-ambient-2': rgba(sRgb, 0.07),
    '--app-theme-glow': rgba(pRgb, 0.36),
    '--app-theme-glow-2': rgba(sRgb, 0.22),
    '--app-theme-dot': rgba(pRgb, 0.09),
  };
}

export function applyCustomThemeToStyle(
  style: Pick<CSSStyleDeclaration, 'setProperty' | 'removeProperty'>,
  config: CustomThemeConfig | null,
): void {
  if (!config) {
    for (const prop of CUSTOM_THEME_CSS_PROPS) {
      style.removeProperty(prop);
    }
    return;
  }
  const vars = buildCustomThemeVariables(config);
  for (const prop of CUSTOM_THEME_CSS_PROPS) {
    style.setProperty(prop, vars[prop]);
  }
}
