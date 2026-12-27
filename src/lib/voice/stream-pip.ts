export interface PictureInPictureVideo {
  readonly readyState?: number;
  readonly paused?: boolean;
  readonly disablePictureInPicture?: boolean;
  readonly videoWidth?: number;
  readonly videoHeight?: number;
  srcObject?: MediaProvider | null;
  play?: () => Promise<void> | void;
  requestPictureInPicture?: () => Promise<unknown>;
  addEventListener?: (type: string, listener: () => void, options?: { once?: boolean }) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
  dispatchEvent?: (event: Event) => boolean;
}

export interface DocumentPictureInPictureApi {
  requestWindow: (options?: {
    width?: number;
    height?: number;
    disallowReturnToOpener?: boolean;
  }) => Promise<PictureInPictureHostWindow>;
}

export interface PictureInPictureHostWindow {
  readonly closed?: boolean;
  readonly document?: Document;
  readonly innerWidth?: number;
  readonly innerHeight?: number;
  readonly outerWidth?: number;
  readonly outerHeight?: number;
  readonly screen?: { availWidth?: number; availHeight?: number };
  readonly TronoDesktop?: object;
  readonly documentPictureInPicture?: DocumentPictureInPictureApi;
  open?: (url?: string, target?: string, features?: string) => PictureInPictureHostWindow | null;
  focus?: () => void;
  close?: () => void;
  resizeTo?: (width: number, height: number) => void;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export interface PictureInPictureDocument {
  readonly pictureInPictureEnabled?: boolean;
  readonly pictureInPictureElement?: unknown;
  readonly defaultView?: PictureInPictureHostWindow | null;
  exitPictureInPicture?: () => Promise<void>;
}

export interface TogglePictureInPictureOptions {
  readonly title?: string;
}

interface FloatingPipSession {
  readonly sourceVideo: PictureInPictureVideo;
  readonly pipWindow: PictureInPictureHostWindow;
  readonly pipVideo: HTMLVideoElement | null;
  readonly mode: 'electron' | 'document-pip';
  closed: boolean;
  close: () => void;
}

const MIN_ASPECT = 4 / 3;
const MAX_ASPECT = 21 / 9;
const DEFAULT_ASPECT = 16 / 9;
const MIN_WIDTH = 320;
const MIN_HEIGHT = 180;
const DEFAULT_WIDTH = 640;

const activeSessions = new WeakMap<PictureInPictureVideo, FloatingPipSession>();
let currentFloatingSession: FloatingPipSession | null = null;

function resolveHostWindow(
  doc: PictureInPictureDocument | null | undefined,
): PictureInPictureHostWindow | null {
  if (doc?.defaultView) return doc.defaultView;
  if (typeof window !== 'undefined') return window as unknown as PictureInPictureHostWindow;
  return null;
}

function hasElectronPip(win: PictureInPictureHostWindow | null): boolean {
  return Boolean(win && win.TronoDesktop && typeof win.open === 'function');
}

function hasDocumentPip(win: PictureInPictureHostWindow | null): boolean {
  return Boolean(
    win &&
    win.documentPictureInPicture &&
    typeof win.documentPictureInPicture.requestWindow === 'function',
  );
}

function readStreamDimensions(video: PictureInPictureVideo): { width: number; height: number } {
  const vw = Number(video.videoWidth || 0);
  const vh = Number(video.videoHeight || 0);
  if (vw > 0 && vh > 0) return { width: vw, height: vh };

  const src = video.srcObject as { getVideoTracks?: () => MediaStreamTrack[] } | null | undefined;
  if (src && typeof src.getVideoTracks === 'function') {
    const track = src.getVideoTracks()[0];
    const settings = track?.getSettings?.();
    const tw = Number(settings?.width || 0);
    const th = Number(settings?.height || 0);
    if (tw > 0 && th > 0) return { width: tw, height: th };
  }
  return { width: 16, height: 9 };
}

export function computePipDimensions(
  video: PictureInPictureVideo,
  availWidth = 1920,
  availHeight = 1080,
): { width: number; height: number; aspect: number } {
  const { width: rawW, height: rawH } = readStreamDimensions(video);
  const rawAspect = rawW > 0 && rawH > 0 ? rawW / rawH : DEFAULT_ASPECT;
  const aspect = Math.max(MIN_ASPECT, Math.min(MAX_ASPECT, rawAspect));

  const maxW = Math.max(MIN_WIDTH, Math.floor((availWidth > 0 ? availWidth : 1920) * 0.65));
  const maxH = Math.max(MIN_HEIGHT, Math.floor((availHeight > 0 ? availHeight : 1080) * 0.65));

  let width = Math.min(DEFAULT_WIDTH, maxW);
  let height = Math.round(width / aspect);
  if (height > maxH) {
    height = maxH;
    width = Math.round(height * aspect);
  }
  width = Math.max(MIN_WIDTH, width);
  height = Math.max(MIN_HEIGHT, Math.round(width / aspect));
  return { width, height, aspect };
}

export function computePresetSize(
  desiredWidth: number,
  aspect: number,
  availWidth = 1920,
  availHeight = 1080,
): { width: number; height: number } {
  const safeAspect = Math.max(
    MIN_ASPECT,
    Math.min(MAX_ASPECT, Number.isFinite(aspect) && aspect > 0 ? aspect : DEFAULT_ASPECT),
  );
  const maxW = Math.max(MIN_WIDTH, Math.floor((availWidth > 0 ? availWidth : 1920) * 0.92));
  const maxH = Math.max(MIN_HEIGHT, Math.floor((availHeight > 0 ? availHeight : 1080) * 0.9));

  let width = Math.max(MIN_WIDTH, Math.min(Math.round(desiredWidth), maxW));
  let height = Math.round(width / safeAspect);
  if (height > maxH) {
    height = maxH;
    width = Math.max(MIN_WIDTH, Math.round(height * safeAspect));
  }
  return { width, height };
}

export function resizeWindowToContent(
  win: PictureInPictureHostWindow,
  contentWidth: number,
  contentHeight: number,
): void {
  if (typeof win.resizeTo !== 'function') return;
  const chromeW =
    typeof win.outerWidth === 'number' && typeof win.innerWidth === 'number' && win.innerWidth > 0
      ? Math.max(0, win.outerWidth - win.innerWidth)
      : 0;
  const chromeH =
    typeof win.outerHeight === 'number' &&
    typeof win.innerHeight === 'number' &&
    win.innerHeight > 0
      ? Math.max(0, win.outerHeight - win.innerHeight)
      : 0;
  try {
    win.resizeTo(Math.round(contentWidth + chromeW), Math.round(contentHeight + chromeH));
  } catch {
    // Ignore OS window resize restrictions.
  }
}

function dispatchSyntheticPipEvent(
  video: PictureInPictureVideo,
  type: 'enterpictureinpicture' | 'leavepictureinpicture',
) {
  if (typeof video.dispatchEvent !== 'function' || typeof Event !== 'function') return;
  try {
    video.dispatchEvent(new Event(type));
  } catch {
    // Ignore synthetic event errors in non-DOM test environments.
  }
}

function teardownFloatingSession(session: FloatingPipSession, closeWindow: boolean) {
  if (session.closed) return;
  session.closed = true;
  if (activeSessions.get(session.sourceVideo) === session) {
    activeSessions.delete(session.sourceVideo);
  }
  if (currentFloatingSession === session) {
    currentFloatingSession = null;
  }
  if (session.pipVideo) {
    try {
      session.pipVideo.pause();
    } catch {}
    // Never stop borrowed tracks: only detach srcObject from the floating preview element.
    try {
      session.pipVideo.srcObject = null;
    } catch {}
  }
  if (closeWindow && !session.pipWindow.closed) {
    try {
      session.pipWindow.close?.();
    } catch {}
  }
  dispatchSyntheticPipEvent(session.sourceVideo, 'leavepictureinpicture');
}

function mountFloatingPipUi(
  hostWin: PictureInPictureHostWindow,
  pipWin: PictureInPictureHostWindow,
  sourceVideo: PictureInPictureVideo,
  mode: 'electron' | 'document-pip',
  title: string,
): FloatingPipSession {
  const pipDoc = pipWin.document;
  let pipVideo: HTMLVideoElement | null = null;

  const currentAspect = () => {
    const dims = readStreamDimensions(pipVideo || sourceVideo);
    const ratio = dims.width > 0 && dims.height > 0 ? dims.width / dims.height : DEFAULT_ASPECT;
    return Math.max(MIN_ASPECT, Math.min(MAX_ASPECT, ratio));
  };

  const session: FloatingPipSession = {
    sourceVideo,
    pipWindow: pipWin,
    pipVideo: null,
    mode,
    closed: false,
    close: () => teardownFloatingSession(session, true),
  };

  if (pipDoc) {
    pipDoc.title = title;
    if (pipDoc.head) {
      const style = pipDoc.createElement('style');
      style.textContent = `
        * { box-sizing: border-box; }
        html, body {
          margin: 0;
          padding: 0;
          width: 100%;
          height: 100%;
          overflow: hidden;
          background: #090b12;
          color: #f3f5fc;
          font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
          user-select: none;
        }
        .mn-pip-stage {
          position: relative;
          width: 100%;
          height: 100%;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #090b12;
        }
        .mn-pip-video {
          width: 100%;
          height: 100%;
          object-fit: contain;
          display: block;
          background: #090b12;
        }
        .mn-pip-bar {
          position: fixed;
          top: 8px;
          right: 8px;
          left: 8px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding: 6px 8px;
          border-radius: 10px;
          background: rgba(9, 11, 18, 0.78);
          border: 1px solid rgba(255, 255, 255, 0.14);
          backdrop-filter: blur(8px);
          opacity: 0;
          transition: opacity 0.16s ease;
          pointer-events: none;
        }
        .mn-pip-stage:hover .mn-pip-bar,
        .mn-pip-stage:focus-within .mn-pip-bar {
          opacity: 1;
          pointer-events: auto;
        }
        .mn-pip-group {
          display: flex;
          align-items: center;
          gap: 4px;
          flex-wrap: wrap;
        }
        .mn-pip-btn {
          appearance: none;
          border: 1px solid rgba(255, 255, 255, 0.18);
          background: rgba(255, 255, 255, 0.08);
          color: #f3f5fc;
          font-size: 11px;
          font-weight: 600;
          line-height: 1;
          padding: 5px 8px;
          border-radius: 6px;
          cursor: pointer;
        }
        .mn-pip-btn:hover {
          background: rgba(169, 156, 255, 0.28);
          border-color: rgba(169, 156, 255, 0.65);
        }
        .mn-pip-btn:focus-visible {
          outline: 2px solid #a99cff;
          outline-offset: 1px;
        }
      `;
      pipDoc.head.appendChild(style);
    }

    if (pipDoc.body) {
      pipDoc.body.innerHTML = '';
      const stage = pipDoc.createElement('div');
      stage.className = 'mn-pip-stage';

      pipVideo = pipDoc.createElement('video');
      pipVideo.className = 'mn-pip-video';
      pipVideo.autoplay = true;
      pipVideo.muted = true;
      pipVideo.playsInline = true;
      if (sourceVideo.srcObject !== undefined) {
        pipVideo.srcObject = sourceVideo.srcObject;
      }
      void pipVideo.play?.()?.catch?.(() => {});
      pipVideo.addEventListener('dblclick', () => {
        if (pipDoc.fullscreenElement) {
          void pipDoc.exitFullscreen?.().catch?.(() => {});
        } else {
          void stage.requestFullscreen?.().catch?.(() => {});
        }
      });

      const bar = pipDoc.createElement('div');
      bar.className = 'mn-pip-bar';
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', 'Controles do mini-player');

      const sizeGroup = pipDoc.createElement('div');
      sizeGroup.className = 'mn-pip-group';
      const actionGroup = pipDoc.createElement('div');
      actionGroup.className = 'mn-pip-group';

      const makeBtn = (label: string, titleText: string, onClick: () => void) => {
        const btn = pipDoc.createElement('button');
        btn.type = 'button';
        btn.className = 'mn-pip-btn';
        btn.textContent = label;
        btn.title = titleText;
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          onClick();
        });
        return btn;
      };

      const applyPreset = (targetW: number) => {
        const screen = hostWin.screen || pipWin.screen;
        const size = computePresetSize(
          targetW,
          currentAspect(),
          screen?.availWidth,
          screen?.availHeight,
        );
        resizeWindowToContent(pipWin, size.width, size.height);
      };

      sizeGroup.appendChild(makeBtn('P', 'Tamanho pequeno (480p)', () => applyPreset(480)));
      sizeGroup.appendChild(makeBtn('M', 'Tamanho médio (640p)', () => applyPreset(640)));
      sizeGroup.appendChild(makeBtn('G', 'Tamanho grande (960p)', () => applyPreset(960)));
      sizeGroup.appendChild(
        makeBtn('Ajustar', 'Ajustar altura à proporção da transmissão', () => {
          const width = Math.max(MIN_WIDTH, pipWin.innerWidth || DEFAULT_WIDTH);
          const screen = hostWin.screen || pipWin.screen;
          const size = computePresetSize(
            width,
            currentAspect(),
            screen?.availWidth,
            screen?.availHeight,
          );
          resizeWindowToContent(pipWin, size.width, size.height);
        }),
      );

      actionGroup.appendChild(
        makeBtn('Tela cheia', 'Alternar tela cheia', () => {
          if (pipDoc.fullscreenElement) {
            void pipDoc.exitFullscreen?.().catch?.(() => {});
          } else {
            void stage.requestFullscreen?.().catch?.(() => {});
          }
        }),
      );
      actionGroup.appendChild(
        makeBtn('Voltar', 'Voltar ao aplicativo', () => {
          try {
            hostWin.focus?.();
          } catch {}
          teardownFloatingSession(session, true);
        }),
      );

      bar.appendChild(sizeGroup);
      bar.appendChild(actionGroup);
      stage.appendChild(pipVideo);
      stage.appendChild(bar);
      pipDoc.body.appendChild(stage);
    }
  }

  const mutableSession = session as { pipVideo: HTMLVideoElement | null };
  mutableSession.pipVideo = pipVideo;

  const onPipUnload = () => teardownFloatingSession(session, false);
  const onHostUnload = () => teardownFloatingSession(session, true);
  pipWin.addEventListener?.('pagehide', onPipUnload);
  pipWin.addEventListener?.('beforeunload', onPipUnload);
  hostWin.addEventListener?.('beforeunload', onHostUnload);

  const originalClose = session.close;
  (session as { close: () => void }).close = () => {
    pipWin.removeEventListener?.('pagehide', onPipUnload);
    pipWin.removeEventListener?.('beforeunload', onPipUnload);
    hostWin.removeEventListener?.('beforeunload', onHostUnload);
    originalClose();
  };

  activeSessions.set(sourceVideo, session);
  currentFloatingSession = session;
  dispatchSyntheticPipEvent(sourceVideo, 'enterpictureinpicture');
  return session;
}

async function waitForVideoDimensions(
  video: PictureInPictureVideo,
  timeoutMs = 400,
): Promise<void> {
  if ((video.videoWidth || 0) > 0 && (video.videoHeight || 0) > 0) return;
  if (typeof video.addEventListener !== 'function') return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener?.('loadedmetadata', onReady);
      video.removeEventListener?.('resize', onReady);
      resolve();
    };
    const onReady = () => {
      if ((video.videoWidth || 0) > 0 && (video.videoHeight || 0) > 0) finish();
    };
    const timer = setTimeout(finish, timeoutMs);
    video.addEventListener?.('loadedmetadata', onReady);
    video.addEventListener?.('resize', onReady);
  });
}

export function syncPictureInPictureStream(
  video: PictureInPictureVideo | null | undefined,
  stream: MediaProvider | null,
): void {
  if (!video) return;
  const session = activeSessions.get(video);
  if (!session || session.closed || !session.pipVideo) return;
  if (session.pipVideo.srcObject !== stream) {
    session.pipVideo.srcObject = stream;
    if (stream) void session.pipVideo.play?.()?.catch?.(() => {});
  }
}

export function isPictureInPictureSupported(
  doc: PictureInPictureDocument | null | undefined,
  video?: PictureInPictureVideo | null,
): boolean {
  if (!doc) return false;
  const hostWin = resolveHostWindow(doc);
  const supportsFloating = hasElectronPip(hostWin) || hasDocumentPip(hostWin);
  const supportsLegacy = doc.pictureInPictureEnabled === true;

  if (!supportsFloating && !supportsLegacy) return false;
  if (video !== undefined) {
    if (!video || video.disablePictureInPicture) return false;
    return supportsFloating || typeof video.requestPictureInPicture === 'function';
  }
  return (
    supportsFloating ||
    (typeof HTMLVideoElement !== 'undefined' &&
      typeof HTMLVideoElement.prototype?.requestPictureInPicture === 'function')
  );
}

export function isVideoInPictureInPicture(
  doc: PictureInPictureDocument | null | undefined,
  video: PictureInPictureVideo | null | undefined,
): boolean {
  if (!doc || !video) return false;
  const floating = activeSessions.get(video);
  if (floating && !floating.closed && !floating.pipWindow.closed) return true;
  return doc.pictureInPictureElement === video;
}

export async function togglePictureInPicture(
  doc: PictureInPictureDocument | null | undefined,
  video: PictureInPictureVideo | null | undefined,
  options?: TogglePictureInPictureOptions,
): Promise<boolean> {
  if (!doc || !video) return false;

  const existing = activeSessions.get(video);
  if (existing && !existing.closed && !existing.pipWindow.closed) {
    existing.close();
    return false;
  }

  if (doc.pictureInPictureElement === video) {
    if (typeof doc.exitPictureInPicture === 'function') {
      try {
        await doc.exitPictureInPicture();
      } catch {
        // Ignore PiP exit errors so callers never face unhandled rejections.
      }
    }
    return false;
  }

  if (!isPictureInPictureSupported(doc, video)) return false;

  if ((video.readyState ?? 0) < 1 || video.paused) {
    try {
      await video.play?.();
    } catch {
      // Proceed only if metadata or floating window can still open cleanly.
    }
  }

  // Close any previous floating PiP window owned by another video tile.
  if (currentFloatingSession && !currentFloatingSession.closed) {
    currentFloatingSession.close();
  }

  const hostWin = resolveHostWindow(doc);
  const dims = computePipDimensions(
    video,
    hostWin?.screen?.availWidth,
    hostWin?.screen?.availHeight,
  );
  const title = options?.title ? `${options.title} · Mesa Negra` : 'Mini-player · Mesa Negra';

  // Tier 1: Electron native resizable always-on-top BrowserWindow.
  if (hostWin && hasElectronPip(hostWin)) {
    try {
      const features = `width=${dims.width},height=${dims.height},resizable=yes`;
      const popup = hostWin.open?.('about:blank', 'mn-stream-pip', features) ?? null;
      if (popup) {
        mountFloatingPipUi(hostWin, popup, video, 'electron', title);
        resizeWindowToContent(popup, dims.width, dims.height);
        return true;
      }
    } catch {
      // Fall through to Document PiP or legacy Video PiP.
    }
  }

  // Tier 2: Chrome/Edge Document Picture-in-Picture (freely resizable always-on-top window).
  if (hostWin && hasDocumentPip(hostWin)) {
    try {
      const pipWin = await hostWin.documentPictureInPicture!.requestWindow({
        width: dims.width,
        height: dims.height,
        disallowReturnToOpener: false,
      });
      if (pipWin) {
        mountFloatingPipUi(hostWin, pipWin, video, 'document-pip', title);
        return true;
      }
    } catch {
      // Fall through to legacy Video PiP.
    }
  }

  // Tier 3: Legacy HTMLVideoElement Picture-in-Picture (wait briefly for real dimensions).
  if (doc.pictureInPictureEnabled !== true || typeof video.requestPictureInPicture !== 'function') {
    return false;
  }
  await waitForVideoDimensions(video, 400);
  try {
    await video.requestPictureInPicture();
    return true;
  } catch {
    return false;
  }
}

export async function exitPictureInPictureIfActive(
  doc: PictureInPictureDocument | null | undefined,
  video: PictureInPictureVideo | null | undefined,
): Promise<boolean> {
  if (!doc || !video) return false;
  const floating = activeSessions.get(video);
  if (floating && !floating.closed && !floating.pipWindow.closed) {
    floating.close();
    return true;
  }
  if (!isVideoInPictureInPicture(doc, video)) return false;
  if (typeof doc.exitPictureInPicture !== 'function') return false;
  try {
    await doc.exitPictureInPicture();
    return true;
  } catch {
    return false;
  }
}
