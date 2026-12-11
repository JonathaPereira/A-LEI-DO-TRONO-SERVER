export const APP_RELEASE_VERSION = '3.0.3';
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
  subtitle: 'Volume em tela cheia, melhorias nas chamadas e novos indicadores de transmissão.',
  items: Object.freeze([
    Object.freeze({
      id: 'fullscreen-stream-volume',
      tag: 'Transmissão',
      title: 'Controle de volume em tela cheia',
      description:
        'Ajuste o áudio da transmissão sem sair da tela cheia. O controle some após três segundos de inatividade e reaparece com o mouse, o toque ou o teclado.',
    }),
    Object.freeze({
      id: 'windows-startup',
      tag: 'Windows',
      title: 'MN Trono ao iniciar a sessão do Windows',
      description:
        'Depois da primeira abertura dessa versão, o aplicativo inicia com o Windows. A opção pode ser desativada nos Aplicativos de Inicialização do sistema.',
    }),
    Object.freeze({
      id: 'native-gpu-default',
      tag: 'Windows',
      title: 'Nativo GPU como codec inicial',
      description:
        'O transmissor nativo é priorizado quando disponível. Preferências de codec já salvas são respeitadas e o WebRTC atende os demais casos.',
    }),
    Object.freeze({
      id: 'android-background-calls',
      tag: 'Android',
      title: 'Proteção da chamada com a tela apagada',
      description:
        'O serviço em primeiro plano é confirmado antes da entrada na chamada. Conceda as permissões de microfone e notificações e permita bateria sem restrições para chamadas em segundo plano.',
    }),
    Object.freeze({
      id: 'live-badge',
      tag: 'Chamada',
      title: 'Selo Ao Vivo junto ao nome',
      description:
        'Identifique quem está compartilhando tela na sala de voz e na sobreposição do Windows. Na lista de membros, a presença aparece junto ao avatar.',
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
