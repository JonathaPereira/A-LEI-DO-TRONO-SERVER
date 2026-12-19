export const APP_RELEASE_VERSION = '3.0.6';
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
  subtitle: 'Recuperação de voz e diagnóstico de rede.',
  items: Object.freeze([
    Object.freeze({
      id: 'voice-repair',
      tag: 'Chamada',
      title: 'Recuperação individual de áudio',
      description:
        'Se uma voz parar de chegar pelo SFU, o app tenta reconectar apenas esse áudio. A sala e a transmissão continuam ativas.',
    }),
    Object.freeze({
      id: 'voice-priority',
      tag: 'Transmissão',
      title: 'Prioridade para a conversa',
      description:
        'Com a qualidade adaptativa ligada, o vídeo reduz a carga mais cedo quando a voz sofre perda de pacotes ou variação de atraso.',
    }),
    Object.freeze({
      id: 'voice-history',
      tag: 'Diagnóstico',
      title: 'Histórico técnico local',
      description:
        'Copiar diagnóstico inclui até 120 registros técnicos recentes da conta neste dispositivo. O histórico guarda métricas e horários, sem gravar conversas.',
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
