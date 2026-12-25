export const APP_RELEASE_VERSION = '3.0.9';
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
    'Mini-player flutuante de transmissões, teste de microfone ao vivo, RNNoise mais natural e atalhos de áudio corrigidos em jogos.',
  items: Object.freeze([
    Object.freeze({
      id: 'stream-pip',
      tag: 'Novo',
      title: 'Mini-player flutuante da transmissão (Picture-in-Picture)',
      description:
        'Destaque qualquer transmissão de tela em uma janela flutuante sempre no topo, redimensionável e arrastável livremente entre monitores — continua rodando mesmo com o app minimizado.',
    }),
    Object.freeze({
      id: 'mic-live-test',
      tag: 'Novo · Voz',
      title: 'Teste de microfone ao vivo (mutado para a call)',
      description:
        'Em Configurações → Áudio, clique em "Testar microfone" para ouvir sua própria voz já processada pelo RNNoise e calibrar ganho e sensibilidade em tempo real, ficando automaticamente mutado para a chamada.',
    }),
    Object.freeze({
      id: 'rnnoise-voice-focus',
      tag: 'Qualidade de voz',
      title: 'RNNoise sem robotização + sensibilidade automática ou manual',
      description:
        'Novo foco de voz com preservação de timbre natural e redução de interferência quando outras pessoas falam ao fundo, com controle de sensibilidade Automático ou Manual (0%–100%).',
    }),
    Object.freeze({
      id: 'soundboard-shortcuts',
      tag: 'Correção',
      title: 'Atalhos de Efeitos Sonoros funcionando por cima de jogos e em dois monitores',
      description:
        'Captura nativa no Windows (compatível com jogos em tela cheia, anti-cheat e teclado ABNT2) e correção do áudio quando você abre canais de texto durante a chamada.',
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
