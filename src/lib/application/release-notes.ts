export const APP_RELEASE_VERSION = '3.2.1';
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
    'Transmissão nativa GPU sem quedas de FPS em jogos DX12, atalhos totalmente livres na mesa de sons, Picture-in-Picture redimensionável e correções no Atalaia.',
  items: Object.freeze([
    Object.freeze({
      id: 'native-gpu-60fps-dx12',
      tag: 'Transmissão · GPU Nativa',
      title: 'Transmissor nativo GPU otimizado para jogos pesados em DX12',
      description:
        'Prioridade máxima na GPU (IDXGIDevice), MMCSS Games nas threads reais de captura WGC e encode MFT, fila de 3 buffers sem atraso, envio WebRTC assíncrono em thread dedicada, seleção correta de múltiplos monitores, ajuste dinâmico de bitrate e proteção contra throttling do Electron em segundo plano.',
    }),
    Object.freeze({
      id: 'soundboard-free-shortcuts',
      tag: 'Chamada · Mesa de Sons',
      title: 'Atalhos livres para qualquer tecla nos efeitos sonoros',
      description:
        'Mantidos os atalhos numéricos sugeridos (Ctrl+Alt+1 a 6), mas agora você pode registrar livremente qualquer tecla ou combinação (letras, números, Espaço, F1–F24, Numpad, setas, pontuação e teclas ABNT2) inclusive dentro de jogos no Windows.',
    }),
    Object.freeze({
      id: 'resizable-pip-and-atalaia',
      tag: 'Mini-player & Jogos',
      title: 'Picture-in-Picture redimensionável e correções no Atalaia 2.5D HD',
      description:
        'Novo mini-player flutuante sempre no topo com redimensionamento livre, proporção real da transmissão e presets P/M/G/Ajustar/Tela cheia. No Atalaia, corrigido o spawn das ondas/áudio e clareados os atos Cânion, Pântano e Eclipse.',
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
