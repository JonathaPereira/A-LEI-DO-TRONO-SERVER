'use client';

import { useEffect, useRef, useState } from 'react';
import {
  BACK_ITEM_STYLES,
  BEARD_STYLES,
  BROW_STYLES,
  CLOAK_PALETTE,
  EYE_COLOR_PALETTE,
  FACE_SHAPES,
  GLASSES_STYLES,
  HAIR_COLOR_PALETTE,
  HAIR_STYLES,
  HEADGEAR_STYLES,
  OUTFIT_STYLES,
  PANTS_PALETTE,
  SKIN_PALETTE,
  sanitizeHallAvatar,
  type HallAvatarConfig,
} from '../../lib/hall-event/model';
import { drawHumanizedCharacter, drawHumanizedHead } from '../../lib/hall-event/renderer';
import { previewCourtier } from '../../lib/hall-event/avatar-3d';
import styles from './hall-event.module.css';

function heightLabel(h: number): string {
  return h < 0.94 ? 'Baixo' : h > 1.07 ? 'Alto' : 'Médio';
}

function buildLabel(b: number): string {
  return b < 0.88 ? 'Magro' : b < 1.05 ? 'Médio' : b < 1.22 ? 'Robusto' : 'Forte / Cheio';
}

export function HallAvatarCustomizer({
  open,
  useThree,
  value,
  userName,
  onChange,
  onClose,
}: {
  open: boolean;
  useThree: boolean;
  value: HallAvatarConfig;
  userName: string;
  onChange(next: HallAvatarConfig): void;
  onClose(): void;
}) {
  const view = useRef<HTMLCanvasElement | null>(null);
  const preview = useRef<ReturnType<typeof previewCourtier> | null>(null);
  useEffect(() => {
    if (!open || !useThree || !view.current) return;
    const stage = previewCourtier(view.current);
    preview.current = stage;
    return () => {
      stage.dispose();
      preview.current = null;
    };
  }, [open, useThree]);
  useEffect(() => {
    preview.current?.update(value);
  }, [open, useThree, value]);
  const faceRef = useRef<HTMLCanvasElement | null>(null);
  const bodyRef = useRef<HTMLCanvasElement | null>(null);
  const bodyScroll = useRef<HTMLDivElement>(null);
  const [category, setCategory] = useState(0);
  const [walking, setWalking] = useState(true);
  const [facingBack, setFacingBack] = useState(false);

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    if (useThree) {
      let lastFrame = -1;
      const draw = (now: number) => {
        if (now - lastFrame > 33 || lastFrame < 0) {
          preview.current?.render(now / 1000, walking, facingBack);
          lastFrame = now;
        }
        if (walking) raf = requestAnimationFrame(draw);
      };
      raf = requestAnimationFrame(draw);
      return () => cancelAnimationFrame(raf);
    }
    let phase = 0;
    let last = performance.now();
    const tick = (ts: number) => {
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      phase += dt * 7;

      const fc = faceRef.current;
      if (fc) {
        const fctx = fc.getContext('2d');
        if (fctx) {
          fctx.clearRect(0, 0, fc.width, fc.height);
          fctx.save();
          fctx.translate(100, 92);
          fctx.scale(3.05, 3.05);
          drawHumanizedHead(fctx, 0, 0, value, { facingX: 0, speaking: false, facingBack });
          fctx.restore();
        }
      }

      const bc = bodyRef.current;
      if (bc) {
        const bctx = bc.getContext('2d');
        if (bctx) {
          bctx.clearRect(0, 0, bc.width, bc.height);
          bctx.fillStyle = 'rgba(0,0,0,0.45)';
          bctx.beginPath();
          bctx.ellipse(100, 158, 30 * value.build, 8.5, 0, 0, Math.PI * 2);
          bctx.fill();
          drawHumanizedCharacter(bctx, 100, 154, value, 1.5, {
            walking,
            walkPhase: phase,
            facingX: 0,
            facingBack,
          });
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [open, useThree, value, walking, facingBack]);

  if (!open) return null;

  const patch = (next: Partial<HallAvatarConfig>) => {
    onChange(sanitizeHallAvatar({ ...value, ...next }));
  };

  const randomize = () => {
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)]!;
    onChange(
      sanitizeHallAvatar({
        height: +(0.88 + Math.random() * 0.24).toFixed(2),
        build: +(0.8 + Math.random() * 0.52).toFixed(2),
        faceShape: pick(FACE_SHAPES).id,
        brows: pick(BROW_STYLES).id,
        eyeColor: pick(EYE_COLOR_PALETTE),
        hairStyle: pick(HAIR_STYLES).id,
        beard: pick(BEARD_STYLES).id,
        glasses: pick(GLASSES_STYLES).id,
        outfit: pick(OUTFIT_STYLES).id,
        backItem: pick(BACK_ITEM_STYLES).id,
        headgear: 'none',
        cloak: pick(CLOAK_PALETTE),
        pants: pick(PANTS_PALETTE),
        skin: pick(SKIN_PALETTE),
        hairColor: pick(HAIR_COLOR_PALETTE),
      }),
    );
  };

  return (
    <div
      className={styles.modalBackdrop}
      role="dialog"
      aria-modal="true"
      aria-label="Customizar Avatar"
    >
      <div className={styles.modalCard} data-hall-avatar-modal>
        <header className={styles.modalHeader}>
          <div>
            <h2 className={styles.modalTitle}>Criador de Personagem · Memes &amp; Nerds</h2>
            <p className={styles.modalSub}>
              Veja de frente e de costas. Seus amigos acompanham as mudanças no Salão.
            </p>
          </div>
          <button
            type="button"
            className={styles.drawerClose}
            onClick={onClose}
            aria-label="Fechar customizador"
          >
            ✕
          </button>
        </header>

        <div ref={bodyScroll} className={styles.modalBody}>
          <div className={styles.previewCol}>
            {useThree ? (
              <canvas
                aria-label="Personagem em 3D"
                ref={view}
                width={400}
                height={640}
                style={{ width: 200, height: 320 }}
                className={styles.previewCanvas}
              />
            ) : (
              <>
                <canvas ref={faceRef} width={200} height={145} className={styles.previewCanvas} />
                <canvas ref={bodyRef} width={200} height={175} className={styles.previewCanvas} />
              </>
            )}
            <strong style={{ fontSize: 13 }}>{userName}</strong>
            <span style={{ fontSize: 11, color: '#86efac' }}>
              {heightLabel(value.height)} · {buildLabel(value.build)} ·{' '}
              {facingBack ? 'Costas' : 'Frente'}
            </span>
            <div style={{ display: 'flex', gap: 6, width: '100%' }}>
              <button
                type="button"
                className={styles.optionBtn}
                style={{ flex: '1 1 30px', textAlign: 'center' }}
                data-avatar-turn-toggle
                onClick={() => setFacingBack((b) => !b)}
              >
                {facingBack ? '↻ Ver Frente' : '↻ Ver Costas'}
              </button>
              <button
                type="button"
                className={styles.optionBtn}
                style={{ flex: 1, textAlign: 'center' }}
                onClick={() => setWalking((w) => !w)}
              >
                {walking ? 'Pausar' : 'Andar'}
              </button>
              <button
                type="button"
                className={styles.optionBtn}
                style={{ flex: 1, textAlign: 'center' }}
                onClick={randomize}
              >
                Sortear
              </button>
            </div>
          </div>

          <div className={styles.avatarOptionsCol}>
            <nav className={styles.categories} aria-label="Personalização">
              {['Corpo e rosto', 'Cabelo e óculos', 'Traje e acessórios'].map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={category === i}
                  className={styles.optionBtn}
                  onClick={() => {
                    setCategory(i);
                    bodyScroll.current?.scrollTo(0, 0);
                  }}
                >
                  {label}
                </button>
              ))}
            </nav>
            <section hidden={category !== 0} className={styles.sectionBox}>
              <div className={styles.sectionTitle}>1. Corpo &amp; Rosto</div>
              <div className={styles.sliderGrid}>
                <label>
                  <div className={styles.sliderLabel}>
                    <span>Altura</span>
                    <strong>{heightLabel(value.height)}</strong>
                  </div>
                  <input
                    type="range"
                    min={0.86}
                    max={1.14}
                    step={0.01}
                    value={value.height}
                    onChange={(e) => patch({ height: Number(e.target.value) })}
                    style={{ width: '100%' }}
                  />
                </label>
                <label>
                  <div className={styles.sliderLabel}>
                    <span>Porte (Magro ↔ Robusto)</span>
                    <strong>{buildLabel(value.build)}</strong>
                  </div>
                  <input
                    type="range"
                    min={0.78}
                    max={1.36}
                    step={0.02}
                    value={value.build}
                    onChange={(e) => patch({ build: Number(e.target.value) })}
                    style={{ width: '100%' }}
                  />
                </label>
              </div>
              <div className={styles.optionGrid}>
                {FACE_SHAPES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`${styles.optionBtn} ${value.faceShape === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ faceShape: it.id })}
                  >
                    {it.label}
                  </button>
                ))}
              </div>
              <div className={styles.optionGrid}>
                {BROW_STYLES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`${styles.optionBtn} ${value.brows === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ brows: it.id })}
                  >
                    Sobr.: {it.label}
                  </button>
                ))}
              </div>
              <div className={styles.sliderGrid}>
                <div>
                  <div className={styles.sliderLabel}>
                    <span>Tom de Pele</span>
                  </div>
                  <div className={styles.swatchRow}>
                    {SKIN_PALETTE.map((col) => (
                      <button
                        key={col}
                        type="button"
                        aria-label={`Pele ${col}`}
                        className={`${styles.swatch} ${value.skin === col ? styles.swatchActive : ''}`}
                        style={{ background: col }}
                        onClick={() => patch({ skin: col })}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className={styles.sliderLabel}>
                    <span>Cor dos Olhos</span>
                  </div>
                  <div className={styles.swatchRow}>
                    {EYE_COLOR_PALETTE.map((col) => (
                      <button
                        key={col}
                        type="button"
                        aria-label={`Olhos ${col}`}
                        className={`${styles.swatch} ${value.eyeColor === col ? styles.swatchActive : ''}`}
                        style={{ background: col }}
                        onClick={() => patch({ eyeColor: col })}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section hidden={category !== 1} className={styles.sectionBox}>
              <div className={styles.sectionTitle}>
                2. Cabelo (Cortes &amp; Degradê) &amp; Barba
              </div>
              <div className={styles.optionGrid}>
                {HAIR_STYLES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    data-hair-style={it.id}
                    className={`${styles.optionBtn} ${value.hairStyle === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ hairStyle: it.id })}
                  >
                    {it.label}
                  </button>
                ))}
              </div>
              <div className={styles.swatchRow}>
                {HAIR_COLOR_PALETTE.map((col) => (
                  <button
                    key={col}
                    type="button"
                    aria-label={`Cor cabelo ${col}`}
                    className={`${styles.swatch} ${value.hairColor === col ? styles.swatchActive : ''}`}
                    style={{ background: col }}
                    onClick={() => patch({ hairColor: col })}
                  />
                ))}
              </div>
              <div className={styles.optionGrid3}>
                {BEARD_STYLES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`${styles.optionBtn} ${value.beard === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ beard: it.id })}
                  >
                    Barba: {it.label}
                  </button>
                ))}
              </div>
              <div className={styles.optionGrid}>
                {GLASSES_STYLES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`${styles.optionBtn} ${value.glasses === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ glasses: it.id })}
                  >
                    Óculos: {it.label}
                  </button>
                ))}
              </div>
              {value.glasses !== 'none' && (
                <label className={styles.tint}>
                  Cor da armação
                  <input
                    type="color"
                    value={value.glassesColor}
                    onChange={(e) => patch({ glassesColor: e.target.value })}
                  />
                </label>
              )}
            </section>

            <section hidden={category !== 2} className={styles.sectionBox}>
              <div className={styles.sectionTitle}>3. Traje &amp; Equipamento</div>
              <div className={styles.optionGrid3}>
                {OUTFIT_STYLES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`${styles.optionBtn} ${value.outfit === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ outfit: it.id })}
                  >
                    {it.label}
                  </button>
                ))}
              </div>
              <div className={styles.optionGrid3}>
                {BACK_ITEM_STYLES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`${styles.optionBtn} ${value.backItem === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ backItem: it.id })}
                  >
                    Costas: {it.label}
                  </button>
                ))}
              </div>
              {value.backItem !== 'none' && (
                <label className={styles.tint}>
                  Cor do acessório nas costas
                  <input
                    type="color"
                    value={value.backColor}
                    onChange={(e) => patch({ backColor: e.target.value })}
                  />
                </label>
              )}
              <div className={styles.optionGrid}>
                {HEADGEAR_STYLES.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    className={`${styles.optionBtn} ${value.headgear === it.id ? styles.optionBtnActive : ''}`}
                    onClick={() => patch({ headgear: it.id })}
                  >
                    {it.label}
                  </button>
                ))}
              </div>
              {value.headgear !== 'none' && (
                <label className={styles.tint}>
                  Cor do equipamento de cabeça
                  <input
                    type="color"
                    value={value.headgearColor}
                    onChange={(e) => patch({ headgearColor: e.target.value })}
                  />
                </label>
              )}
              <div className={styles.sliderGrid}>
                <div>
                  <div className={styles.sliderLabel}>
                    <span>Cor do Traje</span>
                  </div>
                  <div className={styles.swatchRow}>
                    {CLOAK_PALETTE.map((col) => (
                      <button
                        key={col}
                        type="button"
                        aria-label={`Traje ${col}`}
                        className={`${styles.swatch} ${value.cloak === col ? styles.swatchActive : ''}`}
                        style={{ background: col }}
                        onClick={() => patch({ cloak: col })}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className={styles.sliderLabel}>
                    <span>Cor da Calça</span>
                  </div>
                  <div className={styles.swatchRow}>
                    {PANTS_PALETTE.map((col) => (
                      <button
                        key={col}
                        type="button"
                        aria-label={`Calça ${col}`}
                        className={`${styles.swatch} ${value.pants === col ? styles.swatchActive : ''}`}
                        style={{ background: col }}
                        onClick={() => patch({ pants: col })}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>

        <footer className={styles.modalFooter}>
          <button type="button" className={styles.saveBtn} onClick={onClose}>
            Salvar e Voltar ao Salão
          </button>
        </footer>
      </div>
    </div>
  );
}
