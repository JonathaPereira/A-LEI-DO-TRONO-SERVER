export const APP_RELEASE_VERSION = '3.2.4';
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
    'Salão Principal Híbrido HD-2D (Three.js PBR + Avatares 2.5D HD), permanência na call ao explorar o mapa, 20 cortes com visão de costas, transmissão sem cortes e Tour Guiado Spotlight.',
  items: Object.freeze([
    Object.freeze({
      id: 'salao-2027-hibrido-hd2d',
      tag: 'Gráficos · HD-2D',
      title: 'Salão Híbrido HD-2D com Three.js PBR, lareira de pedra e câmera livre',
      description:
        'Cenário 3D PBR com texturas reais CC0, cadeiras largas em carvalho e veludo roxo, tapete roxo real e dourado, lareira de pedra com chamas, câmera 2.5D HD ou 360° Livre, congelamento a 0 FPS em segundo plano e áudio cinematográfico no Portal.',
    }),
    Object.freeze({
      id: 'salao-2027-call-presenca-tv',
      tag: 'Chamada · TVs · Tour',
      title: 'Ande sem sair da call, presença pré-entrada, TV sem cortes e Tour Guiado',
      description:
        'Explore o Salão e a Sala de Jogos mantendo a chamada ativa (só o botão Levantar desconecta). Veja quem já está sentado na mesa antes de entrar, novos ícones de mic/fone/AFK com ZZZ, TVs enquadradas sem corte e tour interativo com destaque em spotlight.',
    }),
    Object.freeze({
      id: 'salao-2027-customizacao-expandida',
      tag: 'Avatar · Personalização',
      title: 'Customização expandida com 20 cortes de cabelo e visão de costas',
      description:
        'Todos os 20 cortes (incluindo Afro, Black Power, Undercut, Dreads, Box Braids e Twists) agora têm renderização traseira consistente com botão Ver Costas, além de 9 trajes, 6 óculos/visores, 10 acessórios de cabeça e 8 itens de costas.',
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
