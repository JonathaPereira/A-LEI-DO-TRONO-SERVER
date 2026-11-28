export const APP_RELEASE_VERSION = '2.3.4';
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
    'Correção crítica de congelamentos na transmissão de tela VP9 (fim do colapso L2T3_KEY) e leitura real de banda (BWE) isolada na telemetria de transmissão.',
  items: Object.freeze([
    Object.freeze({
      id: 'screen-share-vp9-l1t1-simulcast',
      tag: 'Transmissão',
      title: 'Fim dos congelamentos e queda para software no VP9 (L1T1 explícito)',
      description:
        'As camadas de simulcast (f + h) da transmissão de tela agora definem scalabilityMode L1T1 explicitamente, impedindo o Chromium de colapsar o VP9 em K-SVC (L2T3_KEY), restaurando decodificação por hardware no Windows e eliminando travadas receiver-not-decoding.',
    }),
    Object.freeze({
      id: 'screen-share-isolated-bwe',
      tag: 'Diagnóstico',
      title: 'Banda estimada (BWE) isolada para a conexão de transmissão de tela',
      description:
        'A telemetria de Screen Share agora mede availableOutgoingBps diretamente da conexão de vídeo de tela, sem ser distorcida pela estimativa baixa (~250 kbps) da conexão separada de voz.',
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
