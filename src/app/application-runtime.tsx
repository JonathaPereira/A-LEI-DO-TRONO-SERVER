'use client';
import { useEffect, useState } from 'react';
import { initializeAndroid } from '../lib/mobile/android';
import { initializeAndroidPush } from '../lib/mobile/push';
import { initializeAndroidUpdates } from '../components/mobile/android-update-runtime';
import { initializeAndroidBackground } from '../components/mobile/android-background-runtime';
import { initializeDesktopWindow } from '../lib/desktop/window';
import { initializeGifFreezer } from '../lib/desktop/gif-freezer';
import { initializeDesktopUpdates } from '../components/desktop/update-runtime';
import { initializeDesktopOverlay } from '../components/desktop/overlay-runtime';
import { publishServices } from '../components/application/services';
import { throneRules } from '../lib/games/throne-rules';
import { initializeAudio } from '../components/audio/runtime';
import { initializePersonalPreferences } from '../lib/preferences/browser';
import { initializeNetwork } from '../lib/socket/browser';
import { initializeFiles } from '../lib/files/browser';
import { initializeChatComposer, initializeChatMessages } from '../lib/chat/browser';
import { initializeChannels } from '../lib/channels/browser';
import { initializeProfileViewer } from '../components/profiles/viewer-runtime';
import { initializeAuth } from '../components/auth/runtime';
import { initializeCommunity } from '../components/channels/community-runtime';
import { initializePortal } from '../components/navigation/portal-runtime';
import { initializeNoiseProcessors } from '../lib/voice/noise-runtime';
import { initializeVoiceRuntime } from '../lib/voice/runtime';
import { initializeApplicationAudio } from '../lib/voice/application-audio-runtime';
import { initializeDesktopCapture } from '../components/desktop/capture-runtime';
import { initializeCommunityNavigation } from '../components/navigation/community-navigation-runtime';
import { initializeNotifications } from '../lib/notifications/browser';
import { initializeMessenger } from '../components/messenger/runtime';
import { initializeThroneLobby } from '../components/games/throne-lobby-runtime';
import { initializeThroneMatch } from '../components/games/throne-match-runtime';
import { initializeThroneControls } from '../components/games/throne-controls-runtime';
import { initializeThroneSeats } from '../components/games/throne-seats-runtime';
import { initializeThroneTable } from '../components/games/throne-table-runtime';
import { initializeThronePrivate } from '../components/games/throne-private-runtime';
import { initializeThroneHistory } from '../components/games/throne-history-runtime';
import { initializeThroneEffects } from '../components/games/throne-effects-runtime';
import { initializeThroneEvents } from '../components/games/throne-events-runtime';
import { initializeThroneChoices } from '../components/games/throne-choices-runtime';
import { initializeThroneHand } from '../components/games/throne-hand-runtime';
import { initializeThroneLocal } from '../components/games/throne-local-runtime';
import { initializeThroneNavigation } from '../components/games/throne-navigation-runtime';
import { initializeCourtFullscreen } from '../components/games/court-fullscreen-runtime';
import { initializeAzul } from '../components/games/azul-runtime';
import { initializeSplendor } from '../components/games/splendor-runtime';
import { initializeLoveLetter } from '../components/games/love-letter-runtime';
import { initializeSimilo } from '../components/games/similo-runtime';
import { initializeTicketToRide } from '../lib/games/ticket-to-ride';
import { initializeTabletopAudio } from '../components/games/tabletop-audio-runtime';
import { initializeRoguelite } from '../components/games/roguelite-runtime';
import { initializeNexus } from '../lib/games/nexus';
import { initializeAtalaia } from '../lib/games/atalaia';
import { initializeFrontline } from '../lib/games/frontline';
import { initializeLazyGames } from '../components/games/lazy-games';
import { initializeGameLibrary } from '../components/games/library-runtime';
import { initializeDesktopActivity } from '../lib/desktop/activity-runtime';
import { initializeChannelManagement } from '../components/channels/management-runtime';
import { initializeAccountResources } from '../lib/profiles/initialize';
import { prepareCallSettings } from '../lib/settings/initialize';
import { initializeCallToolbar } from '../components/voice/call-toolbar-runtime';
import { initializeCallNavigation } from '../components/navigation/call-navigation-runtime';
import { initializeCallStage } from '../components/voice/call-stage-runtime';
import { initializeMediaDialogs } from '../components/modals/media-dialogs-runtime';
import { initializeHandLayout } from '../lib/games/hand-layout';

let startup: Promise<void> | undefined;
/** Page owners are composed once; React presents them without a second session or socket. */
export function ApplicationRuntime() {
  const [error, setError] = useState<string>();
  useEffect(() => {
    startup ??= Promise.resolve().then(() => {
      initializeAndroid(window);
      initializeAudio(window);
      initializePersonalPreferences(window);
      initializeNetwork(window);
      initializeFiles(window);
      initializeChatComposer(window);
      initializeChatMessages(window);
      initializeChannels(window);
      initializeApplicationAudio(window);
      initializeDesktopCapture(window);
      initializeAuth(window);
      initializeProfileViewer(window, { mount: false });
      initializeCommunity(window);
      initializePortal(window);
      initializeNoiseProcessors(window);
      prepareCallSettings(window);
      initializeAccountResources(window);
      initializeChannelManagement(window, { mount: false });
      initializeDesktopActivity(window);
      initializeDesktopUpdates(window);
      initializeAndroidUpdates(window);
      initializeDesktopWindow(window);
      initializeGifFreezer(window);
      initializeVoiceRuntime(window);
      Object.assign(window, { TronoRules: throneRules });
      initializeThroneLobby(window);
      initializeThroneMatch(window);
      initializeThroneControls(window);
      initializeThroneSeats(window);
      initializeThroneTable(window);
      initializeThronePrivate(window);
      initializeThroneHistory(window);
      initializeThroneEffects(window);
      initializeThroneEvents(window);
      initializeThroneChoices(window);
      initializeThroneHand(window);
      initializeThroneLocal(window);
      initializeThroneNavigation(window);
      initializeCommunityNavigation(window);
      initializeCourtFullscreen(window);
      initializeNotifications(window);
      initializeAndroidPush(window);
      initializeAzul(window);
      initializeSplendor(window);
      initializeLoveLetter(window);
      initializeSimilo(window);
      initializeTicketToRide(window);
      initializeTabletopAudio(window);
      initializeRoguelite(window);
      initializeNexus(window);
      initializeAtalaia(window);
      initializeFrontline(window);
      initializeLazyGames(window);
      initializeGameLibrary(window);
      initializeMessenger(window);
      initializeCallToolbar(window);
      initializeCallNavigation(window);
      (window as unknown as { __tronoReady?: boolean }).__tronoReady = true;
      window.dispatchEvent(new Event('trono:ready'));
      initializeCallStage(window);
      initializeAndroidBackground(window);
      initializeDesktopOverlay(window);
      initializeMediaDialogs(window);
      if ((window as Window & { TronoDesktop?: object }).TronoDesktop) {
        document.body.classList.add('desktop-app');
        initializeHandLayout(window);
      }
      publishServices(window);
    });
    void startup.catch((cause: unknown) => {
      console.error('[Application startup]', cause);
      setError(cause instanceof Error ? cause.message : 'Falha ao iniciar a interface.');
    });
    let windowFocused = document.hasFocus();
    const syncBackground = () => {
      const bg = document.hidden || !windowFocused;
      if (bg) document.documentElement.dataset.appBackground = 'true';
      else delete document.documentElement.dataset.appBackground;
    };
    const onFocus = () => {
      windowFocused = true;
      syncBackground();
    };
    const onBlur = () => {
      windowFocused = false;
      syncBackground();
    };
    const onVisibility = () => {
      windowFocused = document.hasFocus();
      syncBackground();
    };
    syncBackground();
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  return error ? (
    <p className="application-load-error" role="alert">
      {error} Recarregue o aplicativo.
    </p>
  ) : null;
}
