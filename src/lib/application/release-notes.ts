export const APP_RELEASE_VERSION = '3.0.7';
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
  subtitle: 'Estabilidade de rotas e menor uso de CPU em segundo plano.',
  items: Object.freeze([
    Object.freeze({
      id: 'turn-persistence',
      tag: 'Conexão',
      title: 'Rotas TURN preservadas em reconexões',
      description:
        'Oscilações rápidas do servidor não perdem mais as credenciais TURN durante a chamada, e o SFU renova as rotas antes de reconectar.',
    }),
    Object.freeze({
      id: 'p2p-resilience',
      tag: 'Chamada',
      title: 'Qualidade reforçada em fallback P2P',
      description:
        'Voz com Opus FEC e prioridade de rede também no P2P, além da restauração automática da resolução da tela ao encerrar o transmissor nativo.',
    }),
    Object.freeze({
      id: 'background-cpu',
      tag: 'Desempenho',
      title: 'Menor uso de CPU em segundo plano e jogos',
      description:
        'Animações e desfoques da janela principal pausam quando o app está em segundo plano, liberando recursos para jogos sem afetar a chamada.',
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
