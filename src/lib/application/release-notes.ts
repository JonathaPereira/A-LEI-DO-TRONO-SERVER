export const APP_RELEASE_VERSION = '3.2.2';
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
    'Transmissor nativo GPU blindado contra fallbacks silenciosos, indicador discreto de codec ativo, 60 FPS estáveis para espectadores e rework do Guerreiro no Cinzas do Abismo.',
  items: Object.freeze([
    Object.freeze({
      id: 'native-gpu-hardening-and-60fps',
      tag: 'Transmissão · GPU Nativa',
      title: 'Correções definitivas no Nativo GPU (NVENC/AMF/QSV) e 60 FPS no espectador',
      description:
        'Eliminado o timeout de 10s no ICE gathering com TURN TCP/TLS, adicionado pareamento automático de GPU/MFT multi-adaptador (NVIDIA/AMD/Intel), fallback progressivo no Media Foundation e proteção contra exceções WinRT. Removido o modo L1T2 no fallback de camada única que reduzia espectadores para 30 FPS.',
    }),
    Object.freeze({
      id: 'active-screen-codec-badge',
      tag: 'Chamada · Transmissão',
      title: 'Indicador discreto e fidedigno do codec ativo',
      description:
        'Nova tag discreta na prévia da sua transmissão e no cabeçalho da chamada exibindo o codificador real em uso (Nativo GPU · H.264, GPU/CPU WebRTC ou alerta âmbar de fallback com o motivo técnico ao passar o mouse).',
    }),
    Object.freeze({
      id: 'cinzas-warrior-aegis-rework',
      tag: 'Jogos · Cinzas do Abismo',
      title: 'Rework do Guerreiro: Escudo Égide regenerativo e 7 novas cartas',
      description:
        'A classe Guerreiro agora conta com escudo regenerativo nativo que absorve dano de proximidade e recarrega após recuar 4s sem sofrer golpes, além de maior alcance corpo a corpo e 7 cartas novas de magia de espada, escudo e tanque.',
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
