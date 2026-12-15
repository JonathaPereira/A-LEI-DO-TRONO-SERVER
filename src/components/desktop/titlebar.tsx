'use client';

import { useEffect, useState } from 'react';
import type { DesktopWindow, DesktopWindowPort } from '../../lib/desktop/window';
import styles from './titlebar.module.css';

interface DesktopWindowRuntime extends Window {
  TronoDesktop?: DesktopWindowPort;
  TronoDesktopWindow?: DesktopWindow;
}

export function DesktopTitlebar() {
  const [available, setAvailable] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    const runtime = window as DesktopWindowRuntime;
    const native = runtime.TronoDesktop;
    if (
      !native ||
      typeof native.minimizeWindow !== 'function' ||
      typeof native.toggleMaximizeWindow !== 'function' ||
      typeof native.closeWindow !== 'function'
    ) {
      return;
    }

    setAvailable(true);
    document.documentElement.style.setProperty('--mn-titlebar-height', '30px');

    let unsubscribe: (() => void) | undefined;
    const bind = () => {
      const controller = runtime.TronoDesktopWindow;
      if (!controller) return false;
      const sync = () => {
        const snap = controller.getSnapshot();
        setMaximized(snap.maximized);
        setFullscreen(snap.fullscreen);
      };
      sync();
      unsubscribe = controller.subscribe(sync);
      return true;
    };

    const onReady = () => {
      if (!unsubscribe) bind();
    };
    if (!bind()) window.addEventListener('trono:ready', onReady);

    return () => {
      window.removeEventListener('trono:ready', onReady);
      unsubscribe?.();
      document.documentElement.style.removeProperty('--mn-titlebar-height');
    };
  }, []);

  if (!available) return null;

  const runtime = window as DesktopWindowRuntime;
  const invoke = (action: 'minimize' | 'toggleMaximize' | 'close') => {
    const controller = runtime.TronoDesktopWindow;
    if (controller) {
      void controller[action]();
      return;
    }
    const native = runtime.TronoDesktop;
    if (action === 'minimize') void native?.minimizeWindow?.();
    else if (action === 'toggleMaximize') void native?.toggleMaximizeWindow?.();
    else void native?.closeWindow?.();
  };

  const isExpanded = maximized || fullscreen;

  return (
    <header
      className={styles.bar}
      data-desktop-titlebar="true"
      data-fullscreen={fullscreen ? 'true' : 'false'}
      onDoubleClick={() => invoke('toggleMaximize')}
    >
      <div className={styles.brand}>
        <img src="/assets/throne.png" alt="" className={styles.icon} />
        <span className={styles.title}>M&amp;N · A Lei do Trono</span>
      </div>
      <div className={styles.controls}>
        <button
          type="button"
          className={styles.button}
          aria-label="Minimizar janela"
          title="Minimizar"
          onClick={() => invoke('minimize')}
        >
          <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
            <rect x="1.5" y="5.5" width="9" height="1.2" rx="0.5" fill="currentColor" />
          </svg>
        </button>
        <button
          type="button"
          className={styles.button}
          aria-label={isExpanded ? 'Restaurar janela' : 'Maximizar janela'}
          title={fullscreen ? 'Sair da tela cheia' : maximized ? 'Restaurar' : 'Maximizar'}
          onClick={() => invoke('toggleMaximize')}
        >
          {isExpanded ? (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path
                d="M3.5 3.5V1.8h6.7v6.7H8.5M1.8 3.5h6.7v6.7H1.8V3.5Z"
                stroke="currentColor"
                strokeWidth="1.15"
              />
            </svg>
          ) : (
            <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <rect
                x="1.8"
                y="1.8"
                width="8.4"
                height="8.4"
                rx="0.6"
                stroke="currentColor"
                strokeWidth="1.15"
              />
            </svg>
          )}
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.close}`}
          aria-label="Fechar janela"
          title="Fechar"
          onClick={() => invoke('close')}
        >
          <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
            <path
              d="M2.2 2.2l7.6 7.6M9.8 2.2l-7.6 7.6"
              stroke="currentColor"
              strokeWidth="1.25"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </header>
  );
}
