export const APP_RELEASE_VERSION = '3.1.0';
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
    'Grande atualização nos 8 jogos do catálogo: Atalaia v2.0, Nexus v2.0 dublado em PT-BR, novos temas no Similo e melhorias visuais e sonoras em toda a biblioteca.',
  items: Object.freeze([
    Object.freeze({
      id: 'nexus-v2',
      tag: 'Rework · RPG',
      title: 'Nexus v2.0 com animações 2.5D e dublagem neural PT-BR',
      description:
        'Combate animado com 8 poses para todos os 24 heróis, 72 falas neurais corrigidas por gênero, Campanha de 3 capítulos em Visual Novel, Ressonância do Trio e Oficina de Gemas direto no app.',
    }),
    Object.freeze({
      id: 'atalaia-v2',
      tag: 'Rework · Tower Defense',
      title: 'Atalaia v2.0 — novo motor, cartas mágicas e 16 evoluções',
      description:
        'Motor Web Canvas 2D embutido com 8 torres pintadas, 16 evoluções ramificadas (Tier 4), 4 combos elementais, mão ativa de cartas com Mana, draft de Relíquias, 5 territórios e Árvore de Talentos.',
    }),
    Object.freeze({
      id: 'similo-and-cinzas',
      tag: 'Conteúdo & Combate',
      title: 'Similo (+72 cartas e nova capa) e Cinzas do Abismo turbinado',
      description:
        'Similo ganha capa ilustrada, guia de papéis/baralhos e 3 novos temas (Brasil & Folclore, Fantasia & RPG, Ciência & Espaço). Cinzas do Abismo traz Esquiva Perfeita, 4 reações elementais, Chama Desperta, Chefes Fase II e Horda em 5 biomas.',
    }),
    Object.freeze({
      id: 'tabletop-overhaul',
      tag: 'Mesa & Áudio',
      title: 'A Lei do Trono, Ticket to Ride, Splendor e Azul repaginados',
      description:
        'Novo HUD responsivo na Lei do Trono; objetivos laterais com guia no mapa, 309 vagões alinhados e SFX no Ticket to Ride; Tesouro 3D e placar ledger no Splendor; centro estável para 34+ peças e sons cerâmicos modernos no Azul.',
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
