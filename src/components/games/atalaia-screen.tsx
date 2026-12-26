'use client';
import { useRef, useState } from 'react';
import { useModel, useServices, type ApplicationServices } from '../application/services';
import styles from './atalaia-screen.module.css';

function Player({ runtime }: { runtime: ApplicationServices }) {
  const game = runtime.TronoAtalaia;
  const state = useModel(game);
  const stageRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);

  async function toggleFullscreen() {
    const el = stageRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setFullscreen(false);
      } else {
        await el.requestFullscreen();
        setFullscreen(true);
      }
    } catch {
      setFullscreen(false);
    }
  }

  return (
    <div ref={stageRef} className={styles.shell}>
      <header className={styles.header}>
        <button
          type="button"
          className="secondary-button"
          onClick={() => void runtime.TronoGameLibrary.open('library')}
        >
          ‹ Jogos
        </button>
        <h1>
          Atalaia <small>· Guardiões do Cristal v2.0</small>
        </h1>
        <div className={styles.actions}>
          <button
            type="button"
            className="secondary-button"
            onClick={() => void toggleFullscreen()}
          >
            {fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          </button>
        </div>
      </header>
      <div className={styles.frameWrap}>
        <iframe
          id="atalaiaFrame"
          className={styles.frame}
          src="/atalaia/index.html"
          title="Atalaia · Guardiões do Cristal"
          allow="fullscreen; autoplay"
        />
      </div>
      {state.status && (
        <p className={styles.srOnly} role="status" aria-live="polite">
          {state.status}
        </p>
      )}
    </div>
  );
}
export function AtalaiaScreen() {
  const runtime = useServices();
  return (
    <section
      id="atalaiaScreen"
      className="screen hidden mn-games-screen"
      aria-label="Atalaia · Guardiões do Cristal"
    >
      {runtime && <Player runtime={runtime} />}
    </section>
  );
}
