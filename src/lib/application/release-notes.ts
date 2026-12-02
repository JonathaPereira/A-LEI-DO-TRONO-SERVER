export const APP_RELEASE_VERSION = '2.3.8';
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
    'Novo transmissor de tela nativo em GPU (NVENC / AMF / QSV zero-copy) no Windows para 1080p60 estável em jogos pesados.',
  items: Object.freeze([
    Object.freeze({
      id: 'screen-share-native-gpu-publisher',
      tag: 'Transmissão',
      title: 'Transmissor nativo de tela direto na GPU (beta)',
      description:
        'Selecione "Nativo GPU • NVENC / AMF / QSV (zero-copy Windows beta)" em Configurações → Codec da tela para capturar via WGC + Direct3D 11 e codificar H.264 direto na placa de vídeo sem passar pela CPU.',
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
