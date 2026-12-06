export const APP_RELEASE_VERSION = '3.0.0';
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
    'Transmissão nativa por GPU em 60 FPS reais sem freezes, Push-to-Talk nas chamadas (inclusive em jogos no Windows) e A Lei do Trono v1.1.0.',
  items: Object.freeze([
    Object.freeze({
      id: 'native-screen-rtp-monotonic-300',
      tag: 'Transmissão',
      title: 'Timestamps RTP monotônicos e RTCP SR alinhados no transmissor nativo',
      description:
        'O MN-Screen-Publisher.exe agora preserva o timestamp RTP inicial e calcula o relógio de 90 kHz de forma estritamente monotônica, mantendo o RTCP SR sincronizado e eliminando freezes no espectador e quedas de 60 para 37 FPS.',
    }),
    Object.freeze({
      id: 'voice-push-to-talk-300',
      tag: 'Voz',
      title: 'Modo Push-to-Talk (Aperte para falar)',
      description:
        'Novo seletor em Configurações → Áudio com tecla personalizável (teclado ou botões laterais do mouse), atraso de soltura ajustável (0–500 ms), proteção ao digitar em campos de texto e suporte global no Windows para funcionar durante jogos em tela cheia.',
    }),
    Object.freeze({
      id: 'throne-v110-rules-manual-300',
      tag: 'A Lei do Trono',
      title: 'A Lei do Trono v1.1.0 — novas regras e Manual da Corte atualizado',
      description:
        '1ª Lei livre na vaza inicial, Estandarte esclarecido, Manobra (+3/−3) sem teto nem piso, Influência até 3 fichas (4 em Favor Real) com Coringa aberto por 3 fichas, Usurpação copiando qualquer outra Lei (exceto a da vaza anterior), Rotação passando toda a mão restante e pontuação por pares ao fim de cada rodada.',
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
