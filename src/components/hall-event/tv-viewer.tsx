'use client';

import { useEffect, useRef, useState } from 'react';
import type { ParticipantView } from '../../lib/voice/stage';
import type { ViewerFpsSnapshot } from '../../lib/voice/viewer-fps-meter';
import { isPictureInPictureSupported, togglePictureInPicture } from '../../lib/voice/stream-pip';
import { BorrowedVideo } from '../voice/borrowed-video';
import type { ApplicationServices } from '../application/services';
import styles from './hall-event.module.css';

export interface TvBoxGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
}

const TV_SAFE_TOP = 42;
const TV_SAFE_BOTTOM = 78;
const TV_SAFE_SIDE = 12;

export function clampTvBoxGeometry(
  box: TvBoxGeometry,
  viewportW: number,
  viewportH: number,
): TvBoxGeometry {
  const vw = Math.max(360, viewportW);
  const vh = Math.max(320, viewportH);
  const maxW = Math.max(320, vw - TV_SAFE_SIDE * 2);
  const maxH = Math.max(200, vh - TV_SAFE_TOP - TV_SAFE_BOTTOM);
  const width = Math.max(320, Math.min(maxW, Math.round(box.width)));
  const height = Math.max(200, Math.min(maxH, Math.round(box.height)));
  const left = Math.max(TV_SAFE_SIDE, Math.min(vw - width - TV_SAFE_SIDE, Math.round(box.left)));
  const top = Math.max(TV_SAFE_TOP, Math.min(vh - height - TV_SAFE_BOTTOM, Math.round(box.top)));
  return { left, top, width, height };
}

export function HallTvViewer({
  runtime,
  screens,
  activeSlotIndex,
  onSelectSlot,
  onClose,
}: {
  runtime: ApplicationServices;
  screens: readonly ParticipantView[];
  activeSlotIndex: number;
  onSelectSlot(slotIndex: number): void;
  onClose(): void;
}) {
  const person = screens[activeSlotIndex] ?? null;
  const [mode, setMode] = useState<'table' | 'fullscreen'>('table');
  const [stats, setStats] = useState<ViewerFpsSnapshot | null>(null);
  const [box, setBox] = useState<TvBoxGeometry>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1260;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
    const w = Math.min(620, Math.max(360, Math.round(vw * 0.48)));
    const h = Math.round((w * 9) / 16) + 74;
    const left = Math.round((vw - w) / 2);
    return clampTvBoxGeometry({ left, top: 56, width: w, height: h }, vw, vh);
  });
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const dragRef = useRef<
    | { kind: 'drag'; startX: number; startY: number; origL: number; origT: number }
    | { kind: 'resize'; startX: number; startY: number; origW: number; origH: number }
    | null
  >(null);

  useEffect(() => {
    const onMove = (event: MouseEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      if (drag.kind === 'drag') {
        const nextL = drag.origL + (event.clientX - drag.startX);
        const nextT = drag.origT + (event.clientY - drag.startY);
        setBox((prev) =>
          clampTvBoxGeometry(
            { ...prev, left: nextL, top: nextT },
            window.innerWidth,
            window.innerHeight,
          ),
        );
      } else {
        const nextW = drag.origW + (event.clientX - drag.startX);
        const nextH = drag.origH + (event.clientY - drag.startY);
        setBox((prev) =>
          clampTvBoxGeometry(
            { ...prev, width: nextW, height: nextH },
            window.innerWidth,
            window.innerHeight,
          ),
        );
      }
    };
    const onUp = () => {
      dragRef.current = null;
    };
    const onWindowResize = () => {
      setBox((prev) => clampTvBoxGeometry(prev, window.innerWidth, window.innerHeight));
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('resize', onWindowResize);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      window.removeEventListener('resize', onWindowResize);
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (mode === 'fullscreen') {
        event.preventDefault();
        setMode('table');
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  if (!person) return null;

  const canPip =
    typeof document !== 'undefined' &&
    isPictureInPictureSupported(document, videoRef.current) &&
    Boolean(person.watching && person.screenLive && person.screenStream);

  const containerStyle =
    mode === 'table'
      ? {
          left: `${box.left}px`,
          top: `${box.top}px`,
          width: `${box.width}px`,
          height: `${box.height}px`,
        }
      : {
          left: `${TV_SAFE_SIDE}px`,
          top: `${TV_SAFE_TOP}px`,
          right: `${TV_SAFE_SIDE}px`,
          bottom: `${TV_SAFE_BOTTOM}px`,
        };

  return (
    <section
      className={styles.tvViewer}
      style={containerStyle}
      data-hall-tv-viewer={mode}
      aria-label={`TV ${activeSlotIndex + 1} · Tela de ${person.name}`}
    >
      <header
        className={styles.tvDragBar}
        data-hall-tv-drag
        onMouseDown={(event) => {
          if (mode !== 'table' || (event.target as HTMLElement).closest('button')) return;
          dragRef.current = {
            kind: 'drag',
            startX: event.clientX,
            startY: event.clientY,
            origL: box.left,
            origT: box.top,
          };
          event.preventDefault();
        }}
      >
        <div className={styles.tvTitleGroup}>
          <span className={styles.liveBadge}>AO VIVO</span>
          <span>
            TV {activeSlotIndex + 1} · Tela de {person.name}
          </span>
          <span className={styles.tvSizeTag}>
            {stats?.width && stats?.height
              ? `${stats.width}×${stats.height} · ${Math.round(stats.fps)} FPS`
              : mode === 'table'
                ? `${Math.round(box.width)}×${Math.round(box.height)}`
                : 'Tela Cheia'}
          </span>
        </div>
        <div className={styles.tvActions}>
          {canPip && (
            <button
              type="button"
              className={styles.tvBtn}
              onClick={() => {
                if (videoRef.current)
                  void togglePictureInPicture(document, videoRef.current, {
                    title: `TV ${activeSlotIndex + 1} · ${person.name}`,
                  });
              }}
            >
              PiP
            </button>
          )}
          <button
            type="button"
            className={styles.tvBtn}
            data-hall-tv-mode-toggle
            onClick={() => setMode((prev) => (prev === 'table' ? 'fullscreen' : 'table'))}
          >
            {mode === 'table' ? 'Tela Cheia' : 'Modo na Mesa'}
          </button>
          <button type="button" className={styles.tvBtn} onClick={onClose} aria-label="Fechar TV">
            ✕
          </button>
        </div>
      </header>

      <div className={styles.tvVideoWrap}>
        {person.watching && person.screenLive && person.screenStream ? (
          <BorrowedVideo
            stream={person.screenStream}
            active
            onStats={setStats}
            onVideoElement={(node) => {
              videoRef.current = node;
            }}
            onDoubleClick={() => setMode((prev) => (prev === 'table' ? 'fullscreen' : 'table'))}
            className={styles.tvVideo}
          />
        ) : (
          <div className={styles.tvWaiting}>
            <p>
              {person.watching
                ? `Conectando à transmissão de ${person.name}…`
                : `Tela de ${person.name} disponível na TV ${activeSlotIndex + 1}.`}
            </p>
            {!person.watching && (
              <button
                type="button"
                className={styles.tvBtn}
                onClick={() => void runtime.TronoCallStage.toggleScreen(person.id)}
              >
                Assistir transmissão
              </button>
            )}
          </div>
        )}
      </div>

      <footer className={styles.tvFooter}>
        <div className={styles.tvSwitcher}>
          {[0, 1, 2].map((slot) => {
            const target = screens[slot];
            return (
              <button
                key={slot}
                type="button"
                disabled={!target}
                className={`${styles.tvTabBtn} ${target ? styles.tvTabBtnLive : ''} ${
                  slot === activeSlotIndex ? styles.tvTabBtnActive : ''
                }`}
                onClick={() => {
                  if (!target) return;
                  if (!target.watching) void runtime.TronoCallStage.toggleScreen(target.id);
                  onSelectSlot(slot);
                }}
              >
                TV {slot + 1}
                {target ? ` · ${target.name.slice(0, 8)}` : ''}
              </button>
            );
          })}
        </div>

        {!person.self && person.hasScreenAudio && (
          <label className={styles.tvVolume}>
            <span>Vol</span>
            <input
              type="range"
              min={0}
              max={200}
              value={Math.round(person.screenVolume ?? 30)}
              onChange={(event) =>
                runtime.TronoCallStage.setScreenVolume(person.id, Number(event.target.value))
              }
            />
          </label>
        )}

        {mode === 'table' && (
          <div
            className={styles.resizeHandle}
            data-hall-tv-resize
            title="Arraste na diagonal para redimensionar horizontal e vertical"
            onMouseDown={(event) => {
              dragRef.current = {
                kind: 'resize',
                startX: event.clientX,
                startY: event.clientY,
                origW: box.width,
                origH: box.height,
              };
              event.preventDefault();
              event.stopPropagation();
            }}
          />
        )}
      </footer>
    </section>
  );
}
