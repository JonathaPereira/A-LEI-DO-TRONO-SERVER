export interface PictureInPictureVideo {
  readonly readyState?: number;
  readonly paused?: boolean;
  readonly disablePictureInPicture?: boolean;
  play?: () => Promise<void> | void;
  requestPictureInPicture?: () => Promise<unknown>;
}

export interface PictureInPictureDocument {
  readonly pictureInPictureEnabled?: boolean;
  readonly pictureInPictureElement?: unknown;
  exitPictureInPicture?: () => Promise<void>;
}

export function isPictureInPictureSupported(
  doc: PictureInPictureDocument | null | undefined,
  video?: PictureInPictureVideo | null,
): boolean {
  if (!doc || doc.pictureInPictureEnabled !== true) return false;
  if (video !== undefined) {
    return Boolean(
      video &&
      typeof video.requestPictureInPicture === 'function' &&
      !video.disablePictureInPicture,
    );
  }
  return (
    typeof HTMLVideoElement !== 'undefined' &&
    typeof HTMLVideoElement.prototype?.requestPictureInPicture === 'function'
  );
}

export function isVideoInPictureInPicture(
  doc: PictureInPictureDocument | null | undefined,
  video: PictureInPictureVideo | null | undefined,
): boolean {
  return Boolean(doc && video && doc.pictureInPictureElement === video);
}

export async function togglePictureInPicture(
  doc: PictureInPictureDocument | null | undefined,
  video: PictureInPictureVideo | null | undefined,
): Promise<boolean> {
  if (!doc || !video) return false;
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
      // Proceed to PiP attempt only if metadata is already ready; otherwise requestPictureInPicture will reject cleanly.
    }
  }
  try {
    await video.requestPictureInPicture!();
    return true;
  } catch {
    return false;
  }
}

export async function exitPictureInPictureIfActive(
  doc: PictureInPictureDocument | null | undefined,
  video: PictureInPictureVideo | null | undefined,
): Promise<boolean> {
  if (!isVideoInPictureInPicture(doc, video)) return false;
  if (typeof doc?.exitPictureInPicture !== 'function') return false;
  try {
    await doc.exitPictureInPicture();
    return true;
  } catch {
    return false;
  }
}
