export const APP_RELEASE_VERSION = '3.0.5';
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
  subtitle: 'Notificações nativas no Windows, downloads no site e melhorias no Android.',
  items: Object.freeze([
    Object.freeze({
      id: 'windows-background-notifications',
      tag: 'Windows',
      title: 'Notificações balão do Windows em segundo plano',
      description:
        'As notificações nativas do Windows agora aparecem como balão com o ícone do aplicativo mesmo minimizado ou em segundo plano, sem serem bloqueadas pela sobreposição de jogos.',
    }),
    Object.freeze({
      id: 'web-download-buttons',
      tag: 'Site',
      title: 'Botão de download para Windows e Android',
      description:
        'Novo atalho com ícone de download disponível tanto na tela de login quanto dentro do site para baixar os aplicativos Windows e Android.',
    }),
    Object.freeze({
      id: 'android-auto-update-fix',
      tag: 'Android',
      title: 'Correção na verificação de atualizações do Android',
      description:
        'O atualizador do aplicativo Android agora identifica corretamente novas versões publicadas com validação SHA-256.',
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
