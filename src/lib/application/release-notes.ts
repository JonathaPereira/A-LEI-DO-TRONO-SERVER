export const APP_RELEASE_VERSION = '3.2.5';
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
  subtitle: 'Personagens em 3D, duas mesas e uma chamada para todo o Salão.',
  items: Object.freeze([
    Object.freeze({
      id: 'salao-2027-3d',
      tag: 'Salão',
      title: 'Duas mesas na mesma chamada',
      description:
        'As cadeiras ficaram mais baixas e os nomes deixam os personagens à vista. As janelas acompanham o horário local e mostram fogos à noite.',
    }),
    Object.freeze({
      id: 'salao-2027-call-presenca-tv',
      tag: 'Chamada',
      title: 'Veja seus amigos andando pelo Salão',
      description:
        'Caminhe sem sair da chamada e abra a biblioteca pelo botão Jogos. Para sair da voz, clique em Levantar. O tour agora destaca as três TVs.',
    }),
    Object.freeze({
      id: 'salao-2027-customizacao-expandida',
      tag: 'Avatar',
      title: 'Personagens articulados em 3D',
      description:
        'Escolha as cores dos óculos e acessórios, confira o resultado de frente e de costas e veja seu reflexo junto ao dos amigos no espelho.',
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
