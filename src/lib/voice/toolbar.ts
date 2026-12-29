import type { SettingsController } from '../settings/controller';
import type { ActiveScreenCodecInfo } from './active-screen-codec.ts';

export const CALL_CONTROL_IDS = [
  'joinVoiceBtn',
  'muteMicBtn',
  'deafenVoiceBtn',
  'cameraBtn',
  'screenShareBtn',
  'voiceSettingsBtn',
] as const;
export type CallControlId = (typeof CALL_CONTROL_IDS)[number];
export interface ToolbarSource {
  joined: boolean;
  joining: boolean;
  eligible: boolean;
  textOnly: boolean;
  communityVoice: boolean;
  discord: boolean;
  desktop: boolean;
  micMuted: boolean;
  serverMuted?: boolean;
  mediaBlocked?: boolean;
  deafened: boolean;
  camera: boolean;
  cameraPending: boolean;
  cameraLoading: boolean;
  screen: boolean;
  screenCodec?: Readonly<ActiveScreenCodecInfo> | null;
  blocked: boolean;
  pttMode?: boolean;
  pttActive?: boolean;
  pttKeyLabel?: string;
}
interface ToolbarOptions {
  read(): ToolbarSource;
  workspace(id: CallControlId): boolean;
  settings(): Pick<SettingsController, 'getSnapshot' | 'subscribe' | 'toggle'> | undefined;
  actions: Record<Exclude<CallControlId, 'voiceSettingsBtn'>, () => unknown>;
  resume(): unknown;
  warn?(error: unknown): void;
}

/** UI projection only; participation, controls, capture and audio remain borrowed. */
export function createCallToolbar(options: ToolbarOptions) {
  const listeners = new Set<() => void>();
  const warn = options.warn ?? ((error: unknown) => console.warn('[CallToolbar]', error));
  let status: Readonly<{ text: string; kind: string }> = Object.freeze({
    text: 'Fora do chat de voz.',
    kind: '',
  });
  let unsubscribe: (() => void) | undefined,
    disposed = false;
  function read() {
    const s = options.read(),
      joining = s.joining && !s.joined;
    const pttKeyLabel = s.pttKeyLabel || 'V';
    const button = (
      id: CallControlId,
      label: string,
      glyph: string,
      short: string,
      disabled: boolean,
      active: boolean,
      activeClass: string,
      title = label,
    ) =>
      Object.freeze({
        id,
        label,
        glyph,
        short,
        disabled,
        active,
        activeClass,
        title,
        workspace: options.workspace(id),
      });
    return Object.freeze({
      status,
      screenCodec: s.screen ? (s.screenCodec ?? null) : null,
      blocked: s.blocked,
      ptt: Object.freeze({
        enabled: !!s.pttMode,
        active: !!s.pttActive,
        keyLabel: pttKeyLabel,
      }),
      buttons: Object.freeze({
        joinVoiceBtn: button(
          'joinVoiceBtn',
          joining ? 'Conectando…' : s.joined ? 'Sair da voz' : 'Entrar na voz',
          '☎',
          s.joined ? 'Sair' : 'Conectar',
          !s.eligible || joining,
          s.joined,
          'call-active' + (joining ? ' call-joining' : ''),
        ),
        muteMicBtn: button(
          'muteMicBtn',
          s.micMuted ? 'Ativar microfone' : 'Mutar microfone',
          s.micMuted ? '🔇' : '🎙',
          'Microfone',
          !s.joined || s.deafened || !!s.serverMuted,
          s.micMuted,
          'danger-active',
          s.serverMuted
            ? 'Microfone silenciado pela moderação.'
            : s.deafened
              ? 'Ative o áudio da chamada para liberar o microfone.'
              : s.micMuted
                ? 'Ativar microfone'
                : s.pttMode && s.joined
                  ? s.pttActive
                    ? `Falando (Push-to-Talk: ${pttKeyLabel}). Clique para silenciar.`
                    : `Push-to-Talk ativo: segure ${pttKeyLabel} para falar. Clique para silenciar.`
                  : 'Mutar microfone',
        ),
        deafenVoiceBtn: button(
          'deafenVoiceBtn',
          s.deafened ? 'Ouvir voz' : 'Silenciar voz',
          s.deafened ? '🔈' : '🔊',
          'Áudio',
          !s.joined,
          s.deafened,
          'danger-active',
        ),
        cameraBtn: button(
          'cameraBtn',
          s.camera ? 'Desligar câmera' : 'Ligar câmera',
          s.camera ? '▧' : '▣',
          s.camera ? 'Desligar' : 'Câmera',
          s.textOnly ||
            joining ||
            !!s.mediaBlocked ||
            (!s.camera && (s.cameraPending || s.cameraLoading)) ||
            (s.discord && !s.joined),
          s.camera,
          'camera-active',
          s.mediaBlocked
            ? 'Câmera bloqueada pela moderação.'
            : s.camera
              ? 'Desligar câmera'
              : 'Ligar câmera',
        ),
        screenShareBtn: button(
          'screenShareBtn',
          s.screen ? (s.desktop ? 'Parar tela' : 'Parar compartilhamento') : 'Compartilhar tela',
          s.screen ? '■' : '▤',
          s.screen ? 'Parar tela' : 'Tela',
          !s.joined || !s.communityVoice || !!s.mediaBlocked,
          s.screen,
          'screen-active',
          s.mediaBlocked
            ? 'Compartilhamento bloqueado pela moderação.'
            : s.screen
              ? 'Parar compartilhamento'
              : 'Compartilhar tela',
        ),
        voiceSettingsBtn: button(
          'voiceSettingsBtn',
          'Configurações',
          '⚙',
          'Ajustes',
          false,
          options.settings()?.getSnapshot().open ?? false,
          'settings-active',
        ),
      }),
      joining,
    });
  }
  let snapshot: ReturnType<typeof read> | undefined;
  const getSnapshot = () => (snapshot ??= read());
  function refresh() {
    if (disposed) return;
    snapshot = read();
    for (const listener of listeners) listener();
  }
  async function run(action: () => unknown) {
    if (disposed) return;
    try {
      const pending = action(); // Native pickers and audio activation begin in the original event.
      refresh();
      await pending;
    } catch (error) {
      warn(error);
    } finally {
      refresh();
    }
  }
  return {
    getSnapshot,
    refresh,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start() {
      if (!disposed && !unsubscribe) unsubscribe = options.settings()?.subscribe(refresh);
      refresh();
    },
    setStatus(text: string, kind = '') {
      if (disposed || (status.text === text && status.kind === kind)) return;
      status = Object.freeze({ text, kind });
      refresh();
    },
    activate(id: CallControlId) {
      return run(() => {
        if (read().buttons[id].disabled) return;
        return id === 'voiceSettingsBtn' ? options.settings()?.toggle() : options.actions[id]();
      });
    },
    resume: () => run(options.resume),
    dispose() {
      disposed = true;
      unsubscribe?.();
      unsubscribe = undefined;
      listeners.clear();
    },
  };
}
export type CallToolbar = ReturnType<typeof createCallToolbar>;
