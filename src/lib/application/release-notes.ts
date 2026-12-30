export const APP_RELEASE_VERSION = '3.2.3';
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
    'Evento Especial de Ano Novo 2027: Salão Principal medieval 2.5D com mesa adaptativa, TVs ao vivo redimensionáveis, avatares humanizados, Sala de Jogos Multiplayer e cinemática dimensional.',
  items: Object.freeze([
    Object.freeze({
      id: 'salao-2027-evento-dimensional',
      tag: 'Evento · Feliz 2027',
      title: 'Salão Principal 2027 e Cinemática do Portal Dimensional',
      description:
        'Ao atualizar no PC, o layout clássico é sugado para outra dimensão revelando o Salão Principal · Memes & Nerds com mesa de madeira adaptativa (4 → 6 → 8 → 10 lugares), voz aberta ao sentar e alternância reversível Clássico ↔ Salão 2027 a qualquer momento.',
    }),
    Object.freeze({
      id: 'salao-2027-tvs-e-jogos',
      tag: 'Transmissão · Jogos',
      title: '3 TVs ao vivo arrastáveis/redimensionáveis e Sala de Jogos Multiplayer',
      description:
        'Transmissões de tela aparecem nas 3 TVs acima da mesa com janela reduzida arrastável e redimensionável na diagonal ou Tela Cheia. Atravesse o arco para a Sala de Jogos Multiplayer e aperte E próximo à mesa para abrir qualquer jogo sem precisar sentar.',
    }),
    Object.freeze({
      id: 'salao-2027-avatar-humanizado',
      tag: 'Avatar · Personalização',
      title: 'Criador de Personagem humanizado e leve para qualquer PC',
      description:
        'Prévia dupla (rosto 3× e corpo inteiro) com altura, porte físico, 12 cortes com degradê, barbas, óculos, cores e trajes sincronizados ao vivo, renderizado em Canvas 2D otimizado com FPS adaptativo.',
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
