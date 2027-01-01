export const APP_RELEASE_VERSION = '3.4.0';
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
  subtitle: 'Caminhe até a mesa para conversar.',
  items: Object.freeze([
    Object.freeze({
      id: 'court-340-movement',
      tag: 'Salão',
      title: 'WASD e mouse',
      description:
        'Use WASD para andar ou clique no chão. Você pode mudar de direção durante o caminho.',
    }),
    Object.freeze({
      id: 'court-340-seat',
      tag: 'Voz aberta',
      title: 'Entrada automática',
      description:
        'Ao cruzar a linha dourada, você entra na chamada e ocupa um banco livre. Também pode clicar no banco ou em Sentar.',
    }),
    Object.freeze({
      id: 'court-340-emotes',
      tag: 'Avatar',
      title: 'Emotes para toda a mesa',
      description:
        'Relâmpago ganhou uma nova animação. Experimente também Fênix, Cristais de gelo, Chuva de estrelas e Cura em Meu Avatar.',
    }),
    Object.freeze({
      id: 'court-340-leave',
      tag: 'Chamada',
      title: 'Levantar encerra a voz',
      description:
        'Use Meu avatar para se personalizar sem sair da mesa. Levantar desconecta a voz e leva você para fora da área.',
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
