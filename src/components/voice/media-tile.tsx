'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CallStage, ParticipantView, StageSnapshot } from '../../lib/voice/stage';
import presentation from '../application/call.module.css';
import { AppIcon as Icon } from '../application/icons';
import { BorrowedVideo } from './borrowed-video';
import { formatViewerFpsBadge, type ViewerFpsSnapshot } from '../../lib/voice/viewer-fps-meter';
import { bindMediaResize } from '../../lib/voice/media-resize';
import { bindStreamControls, type StreamControls } from '../../lib/voice/stream-controls';
import {
  exitPictureInPictureIfActive,
  isPictureInPictureSupported,
  isVideoInPictureInPicture,
  togglePictureInPicture,
} from '../../lib/voice/stream-pip';

export interface StageRuntime {
  TronoCallStage: CallStage;
  TronoStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  TronoDesktop?: object;
  TronoProfile: {
    openMini(id: string): Promise<unknown>;
  };
}
/** The portal target stays stable when docking. Reparenting never recreates the video. */
export function MediaTile({
  person: p,
  kind,
  snapshot,
  runtime,
  external = false,
}: {
  person: ParticipantView;
  kind: 'camera' | 'screen';
  snapshot: StageSnapshot;
  runtime: StageRuntime;
  external?: boolean;
}) {
  const client = runtime.TronoCallStage;
  const [tile] = useState(() => document.createElement('div'));
  const [viewerStats, setViewerStats] = useState<ViewerFpsSnapshot | null>(null);
  const [videoEl, setVideoEl] = useState<HTMLVideoElement | null>(null);
  const [inPip, setInPip] = useState(false);
  const [hidden, setHidden] = useState(() => typeof document !== 'undefined' && document.hidden);
  useEffect(() => {
    const sync = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);
  const screen = kind === 'screen',
    watching = !screen || p.watching;
  const paused = screen && p.self && snapshot.previewPaused,
    live = screen ? watching && p.screenLive : p.cameraLive;
  const docked = screen ? p.screenDock && watching : p.cameraDock;
  const host = screen ? 'screenShareGrid' : 'cameraGrid';
  const orderIndex = snapshot.participants.findIndex((person) => person.id === p.id);
  const idle = useRef<StreamControls | null>(null);
  useEffect(() => {
    if (!videoEl) {
      setInPip(false);
      return;
    }
    const syncPip = () =>
      setInPip(typeof document !== 'undefined' && isVideoInPictureInPicture(document, videoEl));
    syncPip();
    videoEl.addEventListener('enterpictureinpicture', syncPip);
    videoEl.addEventListener('leavepictureinpicture', syncPip);
    return () => {
      videoEl.removeEventListener('enterpictureinpicture', syncPip);
      videoEl.removeEventListener('leavepictureinpicture', syncPip);
    };
  }, [videoEl]);
  useEffect(() => {
    if (!inPip || !videoEl) return;
    if (!screen || !watching || !live || paused) {
      void exitPictureInPictureIfActive(typeof document !== 'undefined' ? document : null, videoEl);
    }
  }, [inPip, videoEl, screen, watching, live, paused]);
  useLayoutEffect(() => {
    idle.current?.dispose();
    idle.current = screen ? bindStreamControls(tile) : null;
    return () => {
      idle.current?.dispose();
      idle.current = null;
    };
  }, [tile, screen]);
  useLayoutEffect(() => {
    const place = () => {
      tile.dataset.peer = p.id;
      tile.style.order = String(orderIndex * 2 + (screen ? 0 : 1));
      tile.classList.add(screen ? 'screen-share-tile' : 'camera-tile');
      if (!screen) tile.classList.add('camera-live');
      for (const [name, on] of Object.entries({
        'has-video': live || paused,
        speaking: !screen && p.speaking,
        'stream-invitation': screen && !watching,
        'local-preview-paused': paused,
        'share-collapsed': screen && p.collapsed,
        'media-pip-active': inPip,
      }))
        tile.classList.toggle(name, on);
      if (screen) tile.setAttribute('aria-label', 'Transmissão de ' + p.name);
      const card = [...document.querySelectorAll<HTMLElement>('#voiceRoster .voice-person')].find(
        (card) => card.dataset.peer === p.id,
      );
      const slot = [
        ...document.querySelectorAll<HTMLElement>(
          screen ? '[data-call-screen]' : '[data-call-person]',
        ),
      ]
        .find(
          (card) => card.getAttribute(screen ? 'data-call-screen' : 'data-call-person') === p.id,
        )
        ?.querySelector('[data-call-video]');
      const target = external
        ? slot
        : docked && card
          ? card.querySelector(screen ? '.participant-screen-slot' : '.participant-camera-slot')
          : document.getElementById(host);
      if (
        target &&
        tile.parentElement !== target &&
        document.fullscreenElement !== tile &&
        !tile.classList.contains('media-maximized')
      )
        target.append(tile);
    };
    place();
    window.addEventListener('trono:call-hosts', place);
    idle.current?.update(live && (!p.collapsed || external) && !paused);
    return () => window.removeEventListener('trono:call-hosts', place);
  }, [
    tile,
    p.id,
    p.name,
    p.speaking,
    p.collapsed,
    screen,
    live,
    paused,
    watching,
    external,
    docked,
    host,
    orderIndex,
    inPip,
  ]);
  useLayoutEffect(
    () =>
      external
        ? undefined
        : bindMediaResize(tile, kind, {
            storage: runtime.TronoStorage,
            inChatHub: () => snapshot.hub,
          }),
    [tile, kind, snapshot.hub, runtime, external],
  );
  useLayoutEffect(
    () => () => {
      void client.releaseFocus(tile);
      tile.remove();
    },
    [tile, runtime, client],
  );
  const fullscreen = () => void client.fullscreen(tile);
  const volume = (value: string) => void client.setScreenVolume(p.id, value);
  const streamVolume = (className: string, label: string) => (
    <label className={className} hidden={p.self || !watching}>
      <span>{label}</span>
      <input
        type="range"
        aria-label={label}
        min="0"
        max="300"
        step="5"
        value={p.screenVolume}
        disabled={!p.hasScreenAudio}
        onInput={(event) => volume(event.currentTarget.value)}
      />
      <output>{p.screenVolume}%</output>
    </label>
  );
  const collapseTitle = p.collapsed ? 'Restaurar compartilhamento' : 'Minimizar compartilhamento';
  const measureViewerFps = screen && !p.self && watching && live;
  const fpsBadgeText = measureViewerFps ? formatViewerFpsBadge(viewerStats) : '';
  const activeCodec = screen && p.self ? (snapshot.activeScreenCodec ?? null) : null;
  const pipSupported =
    screen &&
    isPictureInPictureSupported(typeof document !== 'undefined' ? document : null, videoEl);
  const canPip = pipSupported && watching && live && !paused;
  const pipLabel = inPip
    ? 'Sair do mini-player flutuante'
    : 'Abrir mini-player flutuante (Picture-in-Picture)';
  const togglePip = () => {
    if (!videoEl || typeof document === 'undefined') return;
    void togglePictureInPicture(document, videoEl, { title: 'Transmissão de ' + p.name });
  };
  return createPortal(
    <>
      <BorrowedVideo
        stream={screen ? p.screenStream : p.cameraStream}
        active={
          (!hidden || inPip) &&
          (screen ? watching && !paused && (!p.collapsed || external || inPip) && live : live)
        }
        pauseWhenUnfocused={screen && p.self}
        onStats={measureViewerFps ? setViewerStats : undefined}
        onVideoElement={setVideoEl}
        onDoubleClick={fullscreen}
      />
      {screen && inPip && (
        <div className={presentation.pipNotice + ' media-pip-notice'} role="status">
          <Icon name="pip" size={18} />
          <span>Reproduzindo no mini-player flutuante</span>
        </div>
      )}
      {fpsBadgeText && (
        <span
          className={presentation.viewerFps}
          data-viewer-fps={viewerStats?.fps}
          title="Resolução e FPS reais recebidos na sua tela"
          aria-label={`Assistindo em ${fpsBadgeText}`}
        >
          {fpsBadgeText}
        </span>
      )}
      {activeCodec && (
        <span
          className={presentation.screenCodecBadge}
          data-screen-codec-tone={activeCodec.tone}
          data-screen-codec={activeCodec.codec || 'pending'}
          title={activeCodec.detail || activeCodec.label}
          aria-label={`Codec ativo da transmissão: ${activeCodec.label}`}
        >
          <span className={presentation.screenCodecDot} aria-hidden="true" />
          <span>{activeCodec.label}</span>
        </span>
      )}
      {external && screen && (canPip || inPip) && (
        <button
          type="button"
          className={presentation.pipButton + ' media-pip-btn' + (inPip ? ' is-active' : '')}
          title={pipLabel}
          aria-label={pipLabel}
          aria-pressed={inPip}
          onClick={(event) => {
            event.stopPropagation();
            togglePip();
          }}
        >
          <Icon name="pip" size={16} />
        </button>
      )}
      {external && (
        <button
          type="button"
          className={presentation.playerClose}
          aria-label="Sair da tela cheia"
          onClick={() => void client.releaseFocus(tile)}
        >
          <Icon name="close" />
        </button>
      )}
      {screen &&
        !p.self &&
        watching &&
        live &&
        streamVolume(presentation.playerVolume, 'Volume da transmissão')}
      {!external &&
        (screen ? (
          <>
            <div className="screen-share-placeholder">
              {paused ? (
                <>
                  <strong>⚡ Economia local ativa</strong>
                  <small>Sua tela continua sendo transmitida.</small>
                </>
              ) : (
                'Conectando compartilhamento…'
              )}
            </div>
            <div className="mn-stream-invite">
              <strong>{p.name} está transmitindo</strong>
              <small>Escolha quando abrir a transmissão.</small>
            </div>
            <button
              className="mn-watch-stream"
              type="button"
              hidden={p.self}
              onClick={() => void client.toggleScreen(p.id)}
            >
              {watching ? 'Parar de assistir' : 'Assistir stream'}
            </button>
            <button
              className="media-fullscreen-btn"
              type="button"
              title="Maximizar compartilhamento"
              aria-label="Maximizar compartilhamento"
              hidden={!watching}
              onClick={fullscreen}
            >
              ⛶
            </button>
            <button
              className="screen-collapse-btn"
              type="button"
              title={collapseTitle}
              aria-label={p.collapsed ? 'Restaurar prévia' : 'Minimizar prévia'}
              hidden={!watching}
              onClick={() => void client.collapse(p.id, tile)}
            >
              {p.collapsed ? '▣' : '—'}
            </button>
            {pipSupported && (
              <button
                className={'media-pip-btn' + (inPip ? ' is-active' : '')}
                type="button"
                title={pipLabel}
                aria-label={pipLabel}
                aria-pressed={inPip}
                hidden={!canPip && !inPip}
                onClick={togglePip}
              >
                <Icon name="pip" size={16} />
              </button>
            )}
            <button
              className={'screen-resource-btn' + (p.self ? '' : ' hidden')}
              type="button"
              title="Ocultar apenas a prévia local sem interromper a transmissão"
              onClick={() => void client.togglePreview()}
            >
              {paused ? '👁 Mostrar prévia' : '⚡ Economizar recursos'}
            </button>
            <button
              className="screen-switch-btn"
              type="button"
              hidden={!p.self}
              disabled={snapshot.switching}
              title="Escolher outra tela ou janela sem encerrar o compartilhamento"
              onClick={() => void client.switchSource()}
            >
              ⇄ Trocar tela
            </button>
            {streamVolume('mn-stream-volume', 'Áudio da stream')}
            <small className="mn-stream-audio-state" hidden={!watching}>
              {p.hasScreenAudio
                ? 'Áudio da stream disponível'
                : 'Transmissão sem áudio compartilhado'}
            </small>
            <span className="mn-stream-name">
              🖥 {p.name}
              {p.self ? ' • você • transmitindo' : ''}
            </span>
          </>
        ) : (
          <>
            <div className="camera-placeholder">Conectando vídeo…</div>
            <button
              type="button"
              className="media-dock-btn"
              title={p.cameraDock ? 'Ampliar câmera' : 'Minimizar câmera no perfil'}
              aria-label={p.cameraDock ? 'Ampliar câmera' : 'Minimizar câmera no perfil'}
              onClick={() => client.dockCamera(p.id)}
            >
              {p.cameraDock ? '↗' : '↙'}
            </button>
            <button
              type="button"
              className="media-fullscreen-btn"
              title="Maximizar câmera"
              aria-label="Maximizar câmera"
              onClick={fullscreen}
            >
              ⛶
            </button>
            <span>
              {p.name}
              {p.self ? ' • você' : ''}
            </span>
          </>
        ))}
      <button
        type="button"
        className="media-resize-grip"
        hidden={snapshot.hub || external}
        title="Redimensionar"
        aria-label="Redimensionar janela"
      >
        ↘
      </button>
    </>,
    tile,
  );
}
