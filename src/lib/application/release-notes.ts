export const APP_RELEASE_VERSION = '2.3.5';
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
    'Transmissão de tela fixa em 1080p60 sem rebaixamento silencioso do SFU, dimensões 100% pares no Chromium (mesmo ao redimensionar janelas) e fim das expirações esporádicas de sessão.',
  items: Object.freeze([
    Object.freeze({
      id: 'screen-share-sfu-fixed-layer-even-dims',
      tag: 'Transmissão',
      title: '1080p60 sem queda para 720p30 + dimensões sempre pares para GPU',
      description:
        'O SFU agora respeita a camada escolhida sem rebaixar o PC sozinho para a camada mobile, a camada leve usa divisor inteiro 2 (liberando mais banda para 1080p60) e o realinhamento automático garante largura/altura sempre pares no Chromium mesmo quando janelas mudam de tamanho.',
    }),
    Object.freeze({
      id: 'session-resilience-no-random-logout',
      tag: 'Conta & Sessão',
      title: 'Fim das expirações esporádicas de sessão no app',
      description:
        'Renovação antecipada para 5 minutos antes do vencimento, persistência garantida do token rotacionado, retry de reautenticação do WebSocket e recuperação automática antes de deslogar em oscilações de rede ou reconexões.',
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
