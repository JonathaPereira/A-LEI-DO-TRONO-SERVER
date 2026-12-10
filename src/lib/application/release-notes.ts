export const APP_RELEASE_VERSION = '3.0.1';
export const RELEASE_NOTES_STORAGE_KEY = 'trono:release-notes:seen';
export const RELEASE_NOTES_OPEN_EVENT = 'trono:open-release-notes';

export interface ReleaseNoteItem {
  readonly id: string;
  readonly tag: string;
  readonly title: string;
  readonly description: string;
}

export interface ReleaseNotesEntry {
  readonly version: string;
  readonly heading: string;
  readonly subtitle: string;
  readonly items: readonly ReleaseNoteItem[];
}

export const CURRENT_RELEASE_NOTES: ReleaseNotesEntry = Object.freeze({
  version: APP_RELEASE_VERSION,
  heading: `Novidades da versão ${APP_RELEASE_VERSION}`,
  subtitle:
    'Rework visual dos temas em estética Stealth Dark com combos de duas cores vibrantes e o novo construtor "Monte seu tema" em Aparência.',
  items: Object.freeze([
    Object.freeze({
      id: 'stealth-dark-themes-301',
      tag: 'Aparência',
      title: 'Temas Stealth Dark com combos de duas cores e identidade própria',
      description:
        'Todos os temas foram elevados para superfícies em preto fosco profundo temperado por tema com degradês duplos, linha laser sutil, bordas de alto contraste e anel de voz (incluindo Roxo padrão · Royal Phantom, Razer Venom, Solar Forge, ROG Crimson, Hyper Cyan, Obsidian Gold, Corte Esmeralda, Miami Synth, Unit-01 Toxic e Arctic Titanium), preservando o tema de Natal e todo o posicionamento atual dos botões.',
    }),
    Object.freeze({
      id: 'custom-theme-builder-301',
      tag: 'Personalização',
      title: 'Novo modo "Monte seu tema" com contraste automático',
      description:
        'Escolha sua Cor Primária, Cor Secundária e o tom da Base Escura (Obsidiana Pura, Carbono Quente, Abismo Frio ou Tintado pela Cor 1) com prévia instantânea, salvamento individual por conta e ajuste automático de contraste WCAG nos botões.',
    }),
    Object.freeze({
      id: 'reduced-motion-stealth-301',
      tag: 'Conforto',
      title: 'Compatível com Redução de Animações e todas as plataformas',
      description:
        'Os novos temas e o modo personalizado funcionam imediatamente na Web, no aplicativo Windows e no Android, respeitando a opção de reduzir animações decorativas.',
    }),
  ]),
});

export function readSeenReleaseVersion(
  storage: Pick<Storage, 'getItem'> | null | undefined,
): string {
  if (!storage) return '';
  try {
    return storage.getItem(RELEASE_NOTES_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function shouldShowReleaseNotes(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  version = APP_RELEASE_VERSION,
): boolean {
  if (!storage) return false;
  return readSeenReleaseVersion(storage) !== version;
}

export function markReleaseNotesSeen(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  version = APP_RELEASE_VERSION,
): void {
  if (!storage) return;
  try {
    storage.setItem(RELEASE_NOTES_STORAGE_KEY, version);
  } catch {}
}

export function openReleaseNotesPanel(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(RELEASE_NOTES_OPEN_EVENT));
}
