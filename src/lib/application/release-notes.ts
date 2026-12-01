export const APP_RELEASE_VERSION = '2.3.6';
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
    'Mais estabilidade de FPS na transmissão de jogos: proteção nativa de prioridade ativa durante toda a chamada, fim do encoder duplicado em CPU e prioridade para taxa de quadros.',
  items: Object.freeze([
    Object.freeze({
      id: 'screen-share-single-sw-encoder-and-fps',
      tag: 'Transmissão',
      title: 'Menos CPU e menos quedas de FPS ao transmitir jogos',
      description:
        'Quando a transmissão usa codificação por software (VP9), o app agora publica em camada única otimizada (L1T2) em vez de rodar dois encoders simultâneos, e o modo de jogos prioriza manter os 60 FPS estáveis.',
    }),
    Object.freeze({
      id: 'voice-native-priority-always-on-in-call',
      tag: 'Desempenho',
      title: 'Proteção contra o Modo Jogo do Windows sempre ativa na call',
      description:
        'A proteção de prioridade dos processos de Áudio, Captura de Vídeo e GPU no Windows agora permanece ativa durante toda a chamada, independente da recepção adaptativa.',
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
