'use client';
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { ParticipantView, StageSnapshot } from '../../lib/voice/stage';
import type { CallControlId } from '../../lib/voice/toolbar';
import {
  audioRouteLabel,
  type AndroidPermissionsSnapshot,
} from '../../lib/mobile/background-permissions';
import { CallMenu } from './call-menu';
import { ParticipantBackground } from '../profiles/decorations';
import { Avatar } from '../profiles/avatar';
import { AppIcon as Icon } from './icons';
import { useModel, type ApplicationServices } from './services';
import styles from './call.module.css';

const noopBg = () => () => {};
const emptyBgState = (): AndroidPermissionsSnapshot | null => null;

type CallHosts = {
  grid: RefObject<HTMLDivElement | null>;
  focus: RefObject<HTMLDivElement | null>;
  strip: RefObject<HTMLDivElement | null>;
};

function CallCard({
  runtime,
  person: p,
  kind,
  visible,
  snapshot: state,
  hosts,
  order,
}: {
  runtime: ApplicationServices;
  person: ParticipantView;
  kind: 'person' | 'screen';
  visible: boolean;
  snapshot: StageSnapshot;
  hosts: CallHosts;
  order: number;
}) {
  const [element] = useState(() => document.createElement('article'));
  const card = useRef<HTMLElement>(element);
  const stage = runtime.TronoCallStage,
    screen = kind === 'screen';
  const focused = state.focused?.id === p.id && state.focused.kind === kind;
  const live = screen ? p.watching && p.screenLive : p.camera && !p.hiddenCamera && p.cameraLive;
  const paused = screen && p.self && state.previewPaused;
  const select = () => {
    if (screen && !p.watching) void stage.toggleScreen(p.id);
    if (focused) stage.grid();
    else stage.focus(p.id, kind);
  };
  useLayoutEffect(() => {
    element.className = styles.card;
    element.setAttribute('aria-label', (screen ? 'Tela de ' : 'Participante ') + p.name);
    element.dataset[screen ? 'callScreen' : 'callPerson'] = p.id;
    element.dataset.focused = String(focused);
    element.dataset.speaking = String(!screen && p.speaking);
    element.style.order = String(order);
    const host = state.focused
      ? focused
        ? hosts.focus.current
        : hosts.strip.current
      : hosts.grid.current;
    if (host && element.parentElement !== host) {
      const active = document.activeElement;
      if (element.isConnected && host.moveBefore) host.moveBefore(element, null);
      else host.append(element);
      if (
        active instanceof HTMLElement &&
        element.contains(active) &&
        document.activeElement !== active
      )
        active.focus({ preventScroll: true });
    }
  });
  useLayoutEffect(() => () => element.remove(), [element]);
  return createPortal(
    <>
      <button
        type="button"
        className={styles.focusTarget}
        title={focused ? 'Voltar à grade' : 'Ampliar ' + p.name}
        aria-label={focused ? 'Voltar à grade' : 'Ampliar ' + p.name}
        aria-pressed={focused}
        onClick={select}
      >
        <span className={styles.focusGlyph}>
          <Icon name={focused ? 'grid' : 'expand'} size={16} />
        </span>
      </button>
      {!screen && <ParticipantBackground accountId={p.accountId} />}
      <div className={styles.video} data-call-video />
      <div className={styles.placeholder} hidden={!!live && !paused}>
        {screen ? (
          <>
            <Icon name="screen" size={30} />
            <strong>Tela de {p.name}</strong>
            {paused ? (
              <small>Sua transmissão continua. A prévia local está pausada.</small>
            ) : p.watching ? (
              <small>Conectando à transmissão…</small>
            ) : (
              <button type="button" className={styles.watch} onClick={select}>
                Assistir transmissão
              </button>
            )}
          </>
        ) : (
          <Avatar person={p} className={styles.avatar} />
        )}
      </div>
      {screen && <span className={styles.live}>AO VIVO</span>}
      {screen && p.self && state.screenWatchers.length > 0 && (
        <div
          className={styles.watchers}
          title={
            'Assistindo agora: ' + state.screenWatchers.map((viewer) => viewer.name).join(', ')
          }
          aria-label={
            state.screenWatchers.length === 1
              ? `${state.screenWatchers[0].name} está assistindo sua transmissão`
              : `${state.screenWatchers.length} pessoas assistindo sua transmissão`
          }
        >
          <Icon name="eye" size={13} />
          <div className={styles.watcherAvatars}>
            {state.screenWatchers.slice(0, 5).map((viewer) => (
              <span key={viewer.id} className={styles.watcherChip} title={viewer.name}>
                <Avatar person={viewer} className={styles.watcherAvatar} />
              </span>
            ))}
            {state.screenWatchers.length > 5 && (
              <span className={styles.watcherMore}>+{state.screenWatchers.length - 5}</span>
            )}
          </div>
        </div>
      )}
      <div className={styles.cardActions}>
        <CallMenu runtime={runtime} person={p} kind={kind} visible={visible} card={card} />
      </div>
      <span className={styles.name}>
        <Icon name={screen ? 'screen' : p.muted ? 'microphoneSlash' : 'microphone'} size={13} />
        {p.name}
        {p.self ? ' (você)' : ''}
      </span>
    </>,
    element,
  );
}
export function CallSurface({
  runtime,
  visible,
  chatOpen,
  toggleChat,
}: {
  runtime: ApplicationServices;
  visible: boolean;
  chatOpen: boolean;
  toggleChat(): void;
}) {
  const stage = runtime.TronoCallStage,
    state = useModel(stage),
    toolbar = useModel(runtime.TronoCallToolbar);
  const bgGuard = runtime.TronoAndroidBackground;
  const bgState = useSyncExternalStore(
    bgGuard?.subscribe ?? noopBg,
    bgGuard?.getSnapshot ?? emptyBgState,
    emptyBgState,
  );
  const [theater, setTheater] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null),
    focus = useRef<HTMLDivElement>(null),
    strip = useRef<HTMLDivElement>(null);
  const hosts = { grid, focus, strip };
  const count = state.participants.length + state.screens.length;
  const slots = state.participants.map((p) => p.id + ':' + !!p.screen).join(',');
  useLayoutEffect(() => {
    window.dispatchEvent(new Event('trono:call-hosts'));
  }, [slots]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!visible || event.defaultPrevented) return;
      const target = event.target;
      const isInput =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.getAttribute('contenteditable') === 'true');

      const ptt = runtime.TronoVoiceSettings?.getSnapshot().pushToTalk;
      if (ptt?.recording || (ptt?.mode === 'ptt' && event.code === ptt.key)) return;

      if (
        event.key === 'Escape' &&
        !document.fullscreenElement &&
        !document.querySelector('dialog[open], [popover]:popover-open, .media-maximized')
      ) {
        if (chatOpen) toggleChat();
        else if (theater) setTheater(false);
        else stage.grid();
      } else if (!isInput && (event.key === 'f' || event.key === 'F')) {
        event.preventDefault();
        setTheater((prev) => !prev);
        if (sectionRef.current) {
          if (!document.fullscreenElement) {
            void sectionRef.current.requestFullscreen?.().catch(() => {});
          } else {
            void document.exitFullscreen?.().catch(() => {});
          }
        }
      } else if (!isInput && (event.key === 'm' || event.key === 'M')) {
        event.preventDefault();
        void runtime.TronoCallToolbar.activate('muteMicBtn');
      } else if (!isInput && (event.key === 'c' || event.key === 'C')) {
        event.preventDefault();
        toggleChat();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [stage, visible, chatOpen, toggleChat, theater, runtime]);

  const dismissGuide = () => {
    setGuideOpen(false);
    try {
      localStorage.setItem('mnGuide:callShortcuts', 'true');
    } catch {}
  };

  const controls: readonly [
    CallControlId,
    (
      | 'microphone'
      | 'microphoneSlash'
      | 'headphones'
      | 'camera'
      | 'cameraOff'
      | 'screen'
      | 'settings'
      | 'more'
      | 'disconnect'
    ),
  ][] = [
    ['muteMicBtn', toolbar.buttons.muteMicBtn.active ? 'microphoneSlash' : 'microphone'],
    ['deafenVoiceBtn', 'headphones'],
    ['cameraBtn', toolbar.buttons.cameraBtn.active ? 'camera' : 'cameraOff'],
    ['screenShareBtn', 'screen'],
    ['joinVoiceBtn', 'disconnect'],
  ];
  const pttMuted = toolbar.buttons.muteMicBtn.active || toolbar.buttons.muteMicBtn.disabled;
  return (
    <section
      ref={sectionRef}
      className={styles.call}
      data-focused={!!state.focused}
      data-theater={String(theater)}
      hidden={!visible}
      aria-label="Chamada da Corte"
    >
      <header className={styles.heading}>
        <button
          type="button"
          className={styles.mobileBackButton}
          aria-label="Minimizar chamada"
          title="Voltar para conversas mantendo a chamada ativa"
          onClick={() => runtime.TronoCallNavigation.showChat()}
        >
          <Icon name="chevron" size={18} />
        </button>
        <div className={styles.headingMeta}>
          <span className={styles.eyebrow}>À MESMA MESA</span>
          <h1>{state.roomName || 'Salão da Corte'}</h1>
          <div className={styles.headingStatus}>
            <p>
              {state.joined
                ? state.participants.length + ' na chamada'
                : 'Entre na voz para participar.'}
            </p>
            {state.joined && (
              <span className={styles.telemetryBadge}>
                <span className={styles.telemetryDot} />
                <span>Cloudflare SFU · TURN ativo</span>
              </span>
            )}
            {state.joined && toolbar.ptt.enabled && (
              <span
                id="callPttBadge"
                className={styles.pttBadge}
                data-active={String(toolbar.ptt.active && !pttMuted)}
                data-muted={String(pttMuted)}
                role="status"
                aria-live="polite"
              >
                <span className={styles.pttDot} />
                <span>
                  {pttMuted
                    ? 'PTT · Microfone silenciado'
                    : toolbar.ptt.active
                      ? `Falando (PTT · ${toolbar.ptt.keyLabel})`
                      : `PTT · Segure ${toolbar.ptt.keyLabel}`}
                </span>
              </span>
            )}
          </div>
        </div>
        <div className={styles.headingActions}>
          {bgGuard && bgState?.supported && (
            <button
              type="button"
              className={styles.audioRouteButton}
              aria-label={`Saída de áudio: ${audioRouteLabel(bgState.audioRoute)}`}
              title="Alternar saída de áudio (Viva-voz / Auricular / Bluetooth)"
              onClick={() => void bgGuard.cycleAudioRoute()}
            >
              <Icon name={bgState.audioRoute === 'bluetooth' ? 'bluetooth' : 'voice'} size={16} />
              <span>{audioRouteLabel(bgState.audioRoute)}</span>
            </button>
          )}
          <button
            type="button"
            className={styles.theaterButton}
            title="Alternar Tela Cheia (F)"
            aria-label="Alternar Tela Cheia"
            onClick={() => {
              setTheater((prev) => !prev);
              if (sectionRef.current) {
                if (!document.fullscreenElement) {
                  void sectionRef.current.requestFullscreen?.().catch(() => {});
                } else {
                  void document.exitFullscreen?.().catch(() => {});
                }
              }
            }}
          >
            <Icon name="screen" size={16} /> {theater ? 'Sair da Tela Cheia' : 'Tela Cheia (F)'}
          </button>
          {state.focused && (
            <button type="button" onClick={stage.grid}>
              <Icon name="grid" size={16} /> Grade
              <span className={styles.desktopOnlyLabel}> (Esc)</span>
            </button>
          )}
          <button
            type="button"
            className={styles.chatToggleButton}
            aria-label={chatOpen ? 'Ocultar conversa da chamada' : 'Mostrar conversa da chamada'}
            aria-expanded={chatOpen}
            onClick={toggleChat}
          >
            <Icon name="chat" size={17} />
            <span className={styles.chatToggleLabel}>
              Conversas<span className={styles.desktopOnlyLabel}> (C)</span>
            </span>
          </button>
          <button
            type="button"
            className={styles.helpButton}
            title="Atalhos e novidades"
            aria-label="Atalhos e novidades"
            onClick={() => setGuideOpen((prev) => !prev)}
          >
            ✦ Atalhos
          </button>
        </div>
      </header>

      {guideOpen && (
        <aside className={styles.guideBalloon} aria-label="Novos atalhos e funções">
          <div className={styles.guideBalloonHeader}>
            <span>Novas Funções &amp; Atalhos</span>
            <button
              type="button"
              className={styles.guideBalloonClose}
              onClick={dismissGuide}
              aria-label="Fechar guia"
            >
              ✕
            </button>
          </div>
          <p>Transmissão sem engasgos em 60 fps e atalhos rápidos de teclado:</p>
          <ul className={styles.guideBalloonList}>
            <li>
              <kbd className={styles.shortcutKbd}>F</kbd> Tela Cheia / Modo Teatro
            </li>
            <li>
              <kbd className={styles.shortcutKbd}>M</kbd> Mutar / Desmutar Microfone
            </li>
            <li>
              <kbd className={styles.shortcutKbd}>C</kbd> Abrir / Fechar Chat
            </li>
            <li>
              <kbd className={styles.shortcutKbd}>Esc</kbd> Voltar à Grade / Sair
            </li>
          </ul>
          <button type="button" className={styles.guideBalloonDismiss} onClick={dismissGuide}>
            Entendi
          </button>
        </aside>
      )}
      <div
        ref={grid}
        className={styles.grid}
        hidden={!!state.focused}
        data-focus="false"
        data-many={count > 4}
        data-crowded={count > 9}
        data-stack={count > 2}
        style={
          {
            '--rows-one': Math.max(1, count),
            '--rows-two': Math.max(1, Math.ceil(count / 2)),
            '--rows-three': Math.max(1, Math.ceil(count / 3)),
            '--rows-four': Math.max(1, Math.ceil(count / 4)),
          } as CSSProperties
        }
      >
        {!state.participants.length && (
          <p className={styles.empty}>A sala está pronta para a próxima conversa.</p>
        )}
      </div>
      <div className={styles.focusLayout} hidden={!state.focused}>
        <div ref={focus} className={styles.focusMain} aria-label="Quadro em foco" />
        <div ref={strip} className={styles.filmstrip} aria-label="Outros quadros da chamada" />
      </div>
      {state.participants.map((p, index) => (
        <CallCard
          key={'person:' + p.id}
          runtime={runtime}
          person={p}
          snapshot={state}
          hosts={hosts}
          order={index}
          kind="person"
          visible={visible}
        />
      ))}
      {state.screens.map((p, index) => (
        <CallCard
          key={'screen:' + p.id}
          runtime={runtime}
          person={p}
          snapshot={state}
          hosts={hosts}
          order={state.participants.length + index}
          kind="screen"
          visible={visible}
        />
      ))}

      <footer className={styles.footer} data-status={toolbar.status.kind}>
        <div className={styles.controls}>
          {controls.map(([id, icon]) => (
            <span className={styles.controlSlot} key={id}>
              <button
                type="button"
                aria-label={toolbar.buttons[id].label}
                title={toolbar.buttons[id].title}
                aria-pressed={toolbar.buttons[id].active}
                disabled={toolbar.buttons[id].disabled}
                data-control={id}
                data-danger={id === 'joinVoiceBtn'}
                data-ptt-active={
                  id === 'muteMicBtn' && toolbar.ptt.enabled && toolbar.ptt.active && !pttMuted
                    ? 'true'
                    : undefined
                }
                onClick={() => void runtime.TronoCallToolbar.activate(id)}
              >
                <Icon name={icon} />
              </button>
              {id === 'deafenVoiceBtn' && (
                <button
                  id="callSoundboardToggle"
                  data-soundboard-open
                  type="button"
                  aria-label="Efeitos sonoros da chamada"
                  title="Efeitos sonoros"
                  aria-controls="soundboardDialog"
                >
                  <Icon name="music" />
                </button>
              )}
            </span>
          ))}
        </div>
        <p role="status">{toolbar.status.text}</p>
      </footer>
    </section>
  );
}
