export const APP_RELEASE_VERSION = '3.3.0';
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
  subtitle: 'Conheça o Salão ilustrado e crie seu personagem.',
  items: Object.freeze([
    Object.freeze({
      id: 'court-330-portal',
      tag: 'Salão',
      title: 'Atravesse o portal',
      description:
        'Faça o tour ou entre direto. Use Salão 3D ou Clássico para voltar à interface anterior.',
    }),
    Object.freeze({
      id: 'court-330-avatar',
      tag: 'Avatar',
      title: 'Crie seu personagem',
      description:
        'Combine rostos, cabelos e barbas. Escolha cores para o traje e os acessórios, equipe uma arma e experimente os emotes.',
    }),
    Object.freeze({
      id: 'court-330-tables',
      tag: 'Chamada',
      title: 'Dez lugares em duas mesas',
      description:
        'Explore o salão ou troque de mesa sem sair da chamada. Seu banco fica reservado enquanto você caminha. Use Levantar para sair da voz.',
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
