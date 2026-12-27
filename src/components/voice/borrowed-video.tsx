'use client';
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createViewerFpsMeter, type ViewerFpsSnapshot } from '../../lib/voice/viewer-fps-meter';
import {
  exitPictureInPictureIfActive,
  isVideoInPictureInPicture,
  syncPictureInPictureStream,
} from '../../lib/voice/stream-pip';

/** A preview borrows the original stream. Detaching never stops its owner's tracks. */
export function BorrowedVideo({
  stream,
  active,
  pauseWhenUnfocused = false,
  onStats,
  onVideoElement,
  onDoubleClick,
  className,
}: {
  stream: MediaStream | null;
  active: boolean;
  pauseWhenUnfocused?: boolean;
  onStats?: (stats: ViewerFpsSnapshot | null) => void;
  onVideoElement?: (video: HTMLVideoElement | null) => void;
  onDoubleClick(): void;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const onVideoElementRef = useRef(onVideoElement);
  onVideoElementRef.current = onVideoElement;
  const setVideoRef = useCallback((node: HTMLVideoElement | null) => {
    ref.current = node;
    onVideoElementRef.current?.(node);
  }, []);
  useLayoutEffect(() => {
    const video = ref.current;
    if (!video) return;
    const doc = typeof document !== 'undefined' ? document : null;
    const inPip = isVideoInPictureInPicture(doc, video);
    if (!active) {
      if (inPip) void exitPictureInPictureIfActive(doc, video);
      video.pause();
    }
    const nextStream = active ? stream : null;
    if (video.srcObject !== nextStream) video.srcObject = nextStream;
    syncPictureInPictureStream(video, nextStream);
    if (active && stream && (inPip || !(pauseWhenUnfocused && doc && !doc.hasFocus())))
      void video.play().catch(() => {});
  }, [stream, active, pauseWhenUnfocused]);
  useEffect(() => {
    if (!onStats) return;
    if (!active || !stream || !ref.current) {
      onStats(null);
      return;
    }
    const meter = createViewerFpsMeter({
      video: ref.current,
      onUpdate: onStats,
    });
    return () => {
      meter.dispose();
      onStats(null);
    };
  }, [active, stream, onStats]);
  useEffect(() => {
    if (!active || !stream) return;
    const video = ref.current;
    if (!video) return;
    const inPip = () =>
      typeof document !== 'undefined' && isVideoInPictureInPicture(document, video);
    const canResume = () =>
      inPip() ||
      (!(pauseWhenUnfocused && typeof document !== 'undefined' && !document.hasFocus()) &&
        !(typeof document !== 'undefined' && document.hidden));
    const resume = () => {
      if (canResume() && video.paused) void video.play().catch(() => {});
    };
    const tracked = new Set<MediaStreamTrack>();
    const bindTrack = (track: MediaStreamTrack) => {
      if (track.kind !== 'video' || tracked.has(track)) return;
      tracked.add(track);
      track.addEventListener('unmute', resume);
    };
    const onAddTrack = (event: MediaStreamTrackEvent) => {
      if (event.track) bindTrack(event.track);
      resume();
    };
    const onVisibility = () => {
      if (!document.hidden || inPip()) resume();
    };
    for (const track of stream.getVideoTracks()) bindTrack(track);
    stream.addEventListener?.('addtrack', onAddTrack);
    video.addEventListener('canplay', resume);
    video.addEventListener('enterpictureinpicture', resume);
    document.addEventListener('visibilitychange', onVisibility);

    const pauseIfReady = () => {
      if (
        pauseWhenUnfocused &&
        !inPip() &&
        video.readyState >= 2 &&
        typeof document !== 'undefined' &&
        !document.hasFocus()
      ) {
        video.pause();
      }
    };
    if (pauseWhenUnfocused) {
      pauseIfReady();
      video.addEventListener('loadeddata', pauseIfReady);
      video.addEventListener('leavepictureinpicture', pauseIfReady);
      window.addEventListener('blur', pauseIfReady);
      window.addEventListener('focus', resume);
      video.addEventListener('pointerenter', resume);
    } else {
      resume();
    }
    return () => {
      for (const track of tracked) track.removeEventListener('unmute', resume);
      tracked.clear();
      stream.removeEventListener?.('addtrack', onAddTrack);
      video.removeEventListener('canplay', resume);
      video.removeEventListener('enterpictureinpicture', resume);
      document.removeEventListener('visibilitychange', onVisibility);
      if (pauseWhenUnfocused) {
        video.removeEventListener('loadeddata', pauseIfReady);
        video.removeEventListener('leavepictureinpicture', pauseIfReady);
        window.removeEventListener('blur', pauseIfReady);
        window.removeEventListener('focus', resume);
        video.removeEventListener('pointerenter', resume);
      }
    };
  }, [pauseWhenUnfocused, active, stream]);
  useLayoutEffect(() => {
    const video = ref.current;
    return () => {
      if (!video) return;
      if (typeof document !== 'undefined') void exitPictureInPictureIfActive(document, video);
      video.pause();
      video.srcObject = null;
    };
  }, []);
  return (
    <video
      ref={setVideoRef}
      className={className}
      autoPlay
      playsInline
      muted
      onDoubleClick={onDoubleClick}
    />
  );
}
