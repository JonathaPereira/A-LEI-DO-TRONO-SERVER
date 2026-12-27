export const APP_RELEASE_VERSION = '3.2.0';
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
    'Rework completo em Atalaia 2.5D HD (5 atos), Cinzas do Abismo com cavernas e enigmas, e Nexus com combate tático clássico e 72 dublagens PT-BR refeitas.',
  items: Object.freeze([
    Object.freeze({
      id: 'atalaia-hd-25d',
      tag: 'Rework · Tower Defense',
      title: 'Atalaia 2.5D HD — 5 mapas 2K, torres e inimigos ilustrados',
      description:
        'Novo motor isométrico 2.5D HD com 5 territórios pintados em 2K (Floresta, Cânion, Pântano, Geleira e Eclipse), 8 torres e 8 monstros/chefes em alta definição, clima animado e 16 efeitos sonoros orgânicos.',
    }),
    Object.freeze({
      id: 'nexus-classic-dub',
      tag: 'Rework · RPG Tático',
      title: 'Nexus — combate tático clássico restaurado e 72 vozes PT-BR',
      description:
        'Retorno da Postura Defensiva, Fratura na rodada 12+, prévia ao vivo de dano/cura/escudo e 6 cards laterais com barras dedicadas, além de sprites limpos, 18 SFX novos e dublagem PT-BR regravada com timbres graves para tanques/monstros e vozes femininas distintas.',
    }),
    Object.freeze({
      id: 'cinzas-v6-caverns',
      tag: 'Conteúdo & Áudio',
      title: 'Cinzas do Abismo — cavernas subterrâneas, enigmas e chefes Fase II',
      description:
        'Novas câmaras subterrâneas exploráveis, puzzles interativos na superfície, subsolo e Horda, chefes rebalanceados com Fase II, efeitos elementais renovados e 24 sons estéreo orgânicos substituindo o áudio 8-bit.',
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
