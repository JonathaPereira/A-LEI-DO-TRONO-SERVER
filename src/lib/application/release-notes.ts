export const APP_RELEASE_VERSION = '3.0.4';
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
  subtitle: 'Correção de bugs e melhorias de estabilidade e qualidade de chamada.',
  items: Object.freeze([
    Object.freeze({
      id: 'sfu-voice-stability',
      tag: 'Qualidade de chamada',
      title: 'Estabilidade e clareza da voz no SFU',
      description:
        'Ativação de correção de erros em banda (Opus FEC), prioridade alta de rede para voz e perfil padrão em 64 kbps mono para reduzir cortes e voz robotizada em rotas instáveis, preservando o áudio da transmissão em estéreo.',
    }),
    Object.freeze({
      id: 'desktop-window-controls',
      tag: 'Correção de bugs',
      title: 'Controles de janela integrados ao tema',
      description:
        'Botões de minimizar, maximizar/restaurar e fechar integrados à borda superior do tema no aplicativo desktop, permanecendo acessíveis mesmo em tela cheia.',
    }),
    Object.freeze({
      id: 'diagnostics-clipboard-fix',
      tag: 'Correção de bugs',
      title: 'Cópia de diagnóstico da chamada',
      description:
        'Corrigido o erro que impedia copiar relatórios completos de diagnóstico para a área de transferência no desktop e no navegador.',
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
