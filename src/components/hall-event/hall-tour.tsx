'use client';

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import type { HybridHallEngine } from '../../lib/hall-event/hybrid-scene';
import { computeHallTransform } from '../../lib/hall-event/renderer';
import {
  HALL_TOUR_STEPS,
  computeTourCardPlacement,
  markHallTourSeen,
  type SpotlightRect,
} from '../../lib/hall-event/tour';
import styles from './hall-event.module.css';

export function HallGuidedTour({
  open,
  canvasRef,
  cameraXRef,
  engineRef,
  onClose,
}: {
  open: boolean;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  engineRef: React.RefObject<HybridHallEngine | null>;
  cameraXRef: React.RefObject<number>;
  onClose(): void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1260,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const step = HALL_TOUR_STEPS[stepIdx] ?? HALL_TOUR_STEPS[0]!;

  const measureTarget = useCallback(() => {
    if (!open || typeof window === 'undefined') return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });

    if (step.selector) {
      const el = document.querySelector(step.selector);
      if (el instanceof HTMLElement) {
        const b = el.getBoundingClientRect();
        if (b.width > 0 && b.height > 0) {
          setRect({
            left: Math.max(6, b.left - 6),
            top: Math.max(6, b.top - 6),
            width: b.width + 12,
            height: b.height + 12,
          });
          return;
        }
      }
    }

    if (step.worldRect && canvasRef.current) {
      const bounds = canvasRef.current.getBoundingClientRect();
      const projected = engineRef.current?.spotlight(step.id);
      if (projected) {
        setRect(projected);
        return;
      }
      const transform = computeHallTransform(bounds.width, bounds.height);
      const camX = cameraXRef.current ?? 0;
      const sx =
        bounds.left + (step.worldRect.x - camX) * transform.viewScale + transform.viewOffsetX;
      const sy = bounds.top + step.worldRect.y * transform.viewScale + transform.viewOffsetY;
      const sw = step.worldRect.w * transform.viewScale;
      const sh = step.worldRect.h * transform.viewScale;
      setRect({
        left: Math.max(12, Math.round(sx)),
        top: Math.max(12, Math.round(sy)),
        width: Math.max(80, Math.round(sw)),
        height: Math.max(48, Math.round(sh)),
      });
      return;
    }

    setRect({
      left: Math.round(vw / 2 - 120),
      top: Math.round(vh / 2 - 60),
      width: 240,
      height: 120,
    });
  }, [open, step, canvasRef, cameraXRef, engineRef]);

  useLayoutEffect(() => {
    if (!open) {
      setStepIdx(0);
      return;
    }
    measureTarget();
    const timer = window.setInterval(measureTarget, 250);
    window.addEventListener('resize', measureTarget);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measureTarget);
    };
  }, [open, measureTarget]);

  const finishTour = useCallback(() => {
    markHallTourSeen();
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finishTour();
      } else if (event.key === 'ArrowRight' || event.key === 'Enter') {
        event.preventDefault();
        if (stepIdx >= HALL_TOUR_STEPS.length - 1) finishTour();
        else setStepIdx((i) => i + 1);
      } else if (event.key === 'ArrowLeft' && stepIdx > 0) {
        event.preventDefault();
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, stepIdx, finishTour]);

  if (!open || !rect) return null;

  const placement = computeTourCardPlacement(rect, viewport.w, viewport.h, step.preferredSide);
  const isLast = stepIdx >= HALL_TOUR_STEPS.length - 1;

  return (
    <div
      key={step.id}
      className={styles.tourLayer}
      role="dialog"
      aria-modal="true"
      aria-label={`Tour do Salão: ${step.title}`}
      data-hall-tour="true"
      data-hall-tour-step={step.id}
    >
      {/* Dimmed backdrop with crisp illuminated spotlight hole */}
      <div
        className={styles.tourSpotlight}
        data-hall-tour-spotlight
        style={{
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
        }}
      />

      {/* Guided callout card with directional pointer arrow */}
      <div
        className={styles.tourCard}
        style={{ left: `${placement.left}px`, top: `${placement.top}px` }}
      >
        <div
          className={`${styles.tourArrow} ${
            placement.arrowSide === 'top'
              ? styles.tourArrowTop
              : placement.arrowSide === 'bottom'
                ? styles.tourArrowBottom
                : placement.arrowSide === 'left'
                  ? styles.tourArrowLeft
                  : styles.tourArrowRight
          }`}
          style={
            placement.arrowSide === 'top' || placement.arrowSide === 'bottom'
              ? { left: `${placement.arrowOffset}px` }
              : { top: `${placement.arrowOffset}px` }
          }
          aria-hidden="true"
        />

        <div className={styles.tourCardHeader}>
          <span className={styles.tourStepBadge}>
            Novidade {stepIdx + 1} / {HALL_TOUR_STEPS.length}
          </span>
          <button
            type="button"
            className={styles.tourSkipBtn}
            data-hall-tour-skip
            onClick={finishTour}
          >
            Pular tour
          </button>
        </div>

        <h3 className={styles.tourTitle}>{step.title}</h3>
        <p className={styles.tourDesc}>{step.description}</p>

        <div className={styles.tourFooter}>
          <button
            type="button"
            className={styles.tourNavBtn}
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
          >
            ← Anterior
          </button>
          <button
            type="button"
            className={styles.tourNextBtn}
            data-hall-tour-next
            onClick={() => {
              if (isLast) finishTour();
              else setStepIdx((i) => i + 1);
            }}
          >
            {isLast ? 'Começar a explorar ✓' : 'Próximo →'}
          </button>
        </div>
      </div>
    </div>
  );
}
