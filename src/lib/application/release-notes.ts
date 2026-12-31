export const APP_RELEASE_VERSION = '3.3.1';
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
  subtitle: 'Uma mesa para toda a turma no Salão ilustrado.',
  items: Object.freeze([
    Object.freeze({
      id: 'court-331-table',
      tag: 'Chamada',
      title: 'Até dez lugares',
      description:
        'A mesa cresce com a turma. Clique em Levantar para sair da chamada. O botão Clássico continua disponível.',
    }),
    Object.freeze({
      id: 'court-331-face',
      tag: 'Avatar',
      title: 'Novos rostos',
      description:
        'Escolha traços masculinos ou femininos e combine formatos de rosto, olhos e sobrancelhas. Aproxime-se do espelho para ver seu reflexo.',
    }),
    Object.freeze({
      id: 'court-331-celebration',
      tag: 'Salão',
      title: 'Feliz Ano Novo',
      description: 'Veja os fogos nas janelas da meia-noite às duas da manhã pelo horário local.',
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
