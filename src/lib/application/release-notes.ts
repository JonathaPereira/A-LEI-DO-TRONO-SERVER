export const APP_RELEASE_VERSION = '3.0.8';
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
  subtitle: 'Atalhos de efeitos sonoros em jogos (Ctrl+Alt+1 a 6) e CPU mais leve em chamada.',
  items: Object.freeze([
    Object.freeze({
      id: 'soundboard-shortcuts',
      tag: 'Novo · Passo a passo',
      title: 'Atalhos de áudio durante jogos (Ctrl+Alt+1 a 6)',
      description:
        '1) Abra Efeitos sonoros (ou clique em "Configurar atalhos" abaixo). 2) Escolha até 6 áudios do servidor nos slots Ctrl+Alt+1 a Ctrl+Alt+6 — ou clique na tecla para trocar (aceita Numpad). 3) Mantenha "Ativar atalhos em segundo plano (jogos)" ligado e dispare na call sem sair do jogo.',
    }),
    Object.freeze({
      id: 'voice-cpu-opt',
      tag: 'Desempenho',
      title: 'Menor uso de CPU em chamada sem perder qualidade',
      description:
        'Áudio do microfone sem processamento ocioso, limiter único compartilhado na amplificação, indicador de fala nativo do WebRTC e RNNoise pausado quando mutado (mantendo Push-to-Talk instantâneo).',
    }),
    Object.freeze({
      id: 'background-gifs-sfu',
      tag: 'Segundo plano',
      title: 'GIFs pausados atrás de jogos e diagnóstico detalhado',
      description:
        'Avatares, banners e GIFs do chat congelam no 1º frame enquanto você joga (e no overlay), voltando a animar na hora ao retornar ao app. Diagnóstico agora detalha CPU por processo e bitrate real do transmissor nativo.',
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
