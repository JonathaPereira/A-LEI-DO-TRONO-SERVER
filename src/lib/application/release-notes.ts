export const APP_RELEASE_VERSION = '2.3.9';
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
    'Otimizações no transmissor nativo de GPU (NVENC/AMF/QSV): pool NV12 zero-alloc, pacer exato para monitores 144Hz+, perfil H.264 Main 4.2 e eliminação de dupla captura.',
  items: Object.freeze([
    Object.freeze({
      id: 'screen-share-native-gpu-opt-239',
      tag: 'Transmissão',
      title: 'Transmissor nativo de GPU otimizado para 1080p60 sem freezes',
      description:
        'Pool pré-alocado de 8 texturas NV12 na GPU com Flush imediato, pacer com acumulador de deadline (60 FPS exatos em monitores 144/165/240Hz), alinhamento SDP↔NVENC em H.264 Main 4.2, cache de SPS/PPS para espectadores tardios e redução da dupla captura WGC do Chromium.',
    }),
    Object.freeze({
      id: 'screen-share-safe-vp9-fallback',
      tag: 'Estabilidade',
      title: 'Fallback automático seguro para WebRTC',
      description:
        'Se o computador não confirmar codificador H.264 por hardware, o modo Automático continua em VP9 otimizado em camada única (L1T2), sem nunca cair no OpenH264 por software.',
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
