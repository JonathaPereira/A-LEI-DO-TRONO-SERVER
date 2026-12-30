'use client';

import { useEffect, useRef, useState } from 'react';
import type { ParticipantView } from '../../lib/voice/stage';
import type { ViewerFpsSnapshot } from '../../lib/voice/viewer-fps-meter';
import { isPictureInPictureSupported, togglePictureInPicture } from '../../lib/voice/stream-pip';
import { BorrowedVideo } from '../voice/borrowed-video';
import type { ApplicationServices } from '../application/services';
import styles from './hall-event.module.css';

interface TvBoxGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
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
    const w = 540;
    const h = 320;
    const left =
      typeof window !== 'undefined' ? Math.max(16, Math.round((window.innerWidth - w) / 2)) : 320;
    return { left, top: 56, width: w, height: h };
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
        setBox((prev) => ({
          ...prev,
          left: Math.max(12, Math.min(window.innerWidth - prev.width - 12, nextL)),
          top: Math.max(12, Math.min(window.innerHeight - prev.height - 76, nextT)),
        }));
      } else {
        const maxW = window.innerWidth - 24;
        const maxH = window.innerHeight - 96;
        const nextW = Math.max(320, Math.min(maxW, drag.origW + (event.clientX - drag.startX)));
        const nextH = Math.max(200, Math.min(maxH, drag.origH + (event.clientY - drag.startY)));
        setBox((prev) => ({
          ...prev,
          width: nextW,
          height: nextH,
          left: Math.max(12, Math.min(window.innerWidth - nextW - 12, prev.left)),
          top: Math.max(12, Math.min(window.innerHeight - nextH - 76, prev.top)),
        }));
      }
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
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
          left: '12px',
          top: '12px',
          right: '12px',
          bottom: '74px',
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
