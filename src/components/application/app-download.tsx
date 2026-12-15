'use client';

import { useEffect, useState } from 'react';
import { version } from '../../../electron/package.json';
import { selectAndroidRelease } from '../../lib/mobile/android-updates';
import type { ApplicationServices } from './services';
import styles from './app-download.module.css';

const RELEASES_API =
  'https://api.github.com/repos/JonathaPereira/A-LEI-DO-TRONO-SERVER/releases?per_page=15';
const RELEASES_PAGE = 'https://github.com/JonathaPereira/A-LEI-DO-TRONO-SERVER/releases';

export const WINDOWS_DOWNLOAD_URL =
  'https://github.com/JonathaPereira/A-LEI-DO-TRONO-SERVER/releases/download/v' +
  version +
  '/MN-Trono-' +
  version +
  '-Windows.exe';

let androidUrlCache: string | null = null;
let androidUrlPromise: Promise<string> | null = null;

function resolveAndroidDownloadUrl(): Promise<string> {
  if (androidUrlCache) return Promise.resolve(androidUrlCache);
  if (androidUrlPromise) return androidUrlPromise;
  androidUrlPromise = fetch(RELEASES_API, {
    headers: { Accept: 'application/vnd.github+json' },
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const candidate = selectAndroidRelease(data, '0.0.0');
      const resolved = candidate?.apkUrl || RELEASES_PAGE;
      androidUrlCache = resolved;
      return resolved;
    })
    .catch(() => RELEASES_PAGE)
    .finally(() => {
      androidUrlPromise = null;
    });
  return androidUrlPromise;
}

function isNativeApp(runtime: ApplicationServices): boolean {
  if (runtime.TronoDesktop) return true;
  if (typeof window !== 'undefined' && (window as { TronoAndroid?: unknown }).TronoAndroid) {
    return true;
  }
  return false;
}

function DownloadIcon({ size = 15 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3v12m0 0l-4.5-4.5M12 15l4.5-4.5M4 18.5h16"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function useAndroidDownloadUrl(enabled: boolean): string {
  const [url, setUrl] = useState(androidUrlCache || RELEASES_PAGE);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void resolveAndroidDownloadUrl().then((next) => {
      if (active) setUrl(next);
    });
    return () => {
      active = false;
    };
  }, [enabled]);
  return url;
}

export function AuthAppDownloads({ runtime }: { runtime: ApplicationServices }) {
  const show = !isNativeApp(runtime);
  const androidUrl = useAndroidDownloadUrl(show);
  if (!show) return null;
  return (
    <div className={styles.authLinks} data-app-downloads="auth">
      <a
        className={styles.authLink}
        href={WINDOWS_DOWNLOAD_URL}
        aria-label="Baixar para Windows"
        download
      >
        <DownloadIcon size={14} />
        <span>Windows</span>
      </a>
      <a
        className={styles.authLink}
        href={androidUrl}
        aria-label="Baixar para Android"
        target={androidUrl === RELEASES_PAGE ? '_blank' : undefined}
        rel={androidUrl === RELEASES_PAGE ? 'noopener noreferrer' : undefined}
        download={androidUrl !== RELEASES_PAGE ? true : undefined}
      >
        <DownloadIcon size={14} />
        <span>Android</span>
      </a>
    </div>
  );
}

export function SidebarAppDownload({ runtime }: { runtime: ApplicationServices }) {
  const show = !isNativeApp(runtime);
  const [open, setOpen] = useState(false);
  const androidUrl = useAndroidDownloadUrl(show && open);
  if (!show) return null;

  return (
    <div className={styles.sidebarWrap} data-app-downloads="sidebar">
      <button
        type="button"
        className={styles.sidebarTrigger}
        aria-expanded={open}
        aria-label="Baixar aplicativo para Windows e Android"
        onClick={() => setOpen((prev) => !prev)}
      >
        <DownloadIcon size={15} />
        <span>Baixar aplicativo</span>
        <span className={styles.chevron} aria-hidden="true">
          {open ? '▾' : '▸'}
        </span>
      </button>
      {open && (
        <div className={styles.menu} role="region" aria-label="Opções de download">
          <a className={styles.menuLink} href={WINDOWS_DOWNLOAD_URL} download>
            <DownloadIcon size={14} />
            <span>Windows</span>
            <span className={styles.menuMeta}>.exe</span>
          </a>
          <a
            className={styles.menuLink}
            href={androidUrl}
            target={androidUrl === RELEASES_PAGE ? '_blank' : undefined}
            rel={androidUrl === RELEASES_PAGE ? 'noopener noreferrer' : undefined}
            download={androidUrl !== RELEASES_PAGE ? true : undefined}
          >
            <DownloadIcon size={14} />
            <span>Android</span>
            <span className={styles.menuMeta}>.apk</span>
          </a>
        </div>
      )}
    </div>
  );
}
