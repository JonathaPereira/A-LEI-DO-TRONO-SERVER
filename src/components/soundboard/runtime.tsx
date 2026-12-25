import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { createSoundboard } from '../../lib/soundboard/controller';
import { decodeSound } from '../../lib/soundboard/decode';
import {
  createSoundboardShortcutsController,
  formatAcceleratorLabel,
  type SoundboardShortcutsDesktopBridge,
} from '../../lib/soundboard/shortcuts';
import type { FilesClient } from '../../lib/files/client';
import type { NetworkClient } from '../../lib/socket/client';
import type { PreferenceStorage } from '../../lib/storage/preferences';
import { SoundboardView } from './view';

interface DesktopSoundboardPort {
  soundboardShortcuts?: SoundboardShortcutsDesktopBridge;
  pushOverlayToast?(toast: {
    key: string;
    title: string;
    body?: string;
    force?: boolean;
  }): Promise<unknown>;
}

interface Runtime extends Window {
  TronoFiles: FilesClient;
  TronoNetwork: NetworkClient;
  TronoStorage: PreferenceStorage;
  TronoAuth: { open(mode: 'login'): void };
  TronoSocial?: { voiceJoined: boolean; deafened: boolean; voiceRoom?: { id: string } | null };
  TronoDesktop?: DesktopSoundboardPort;
  TronoSoundboard?: object;
}
const installed = new WeakMap<Window, () => void>();
export function initializeSoundboard(target: Window, { ready = false } = {}) {
  const previous = installed.get(target);
  if (previous) return previous;
  const runtime = target as Runtime,
    doc = target.document,
    toggle = doc.getElementById('soundboardToggle')!;
  const host = doc.getElementById('soundboardRoot')!;
  const client = createSoundboard({
    files: runtime.TronoFiles,
    storage: runtime.TronoStorage,
    decode: (file, signal) =>
      decodeSound(file, signal, () => new AudioContext({ sampleRate: 48000 })),
    player: (url) => new Audio(url),
    createUrl: (blob) => URL.createObjectURL(blob),
    revokeUrl: (url) => URL.revokeObjectURL(url),
    login: () => runtime.TronoAuth.open('login'),
    send: (id) => runtime.TronoNetwork.playSound(id),
    confirm: (message) => target.confirm(message),
    warn: (error) => console.warn('[Soundboard]', error),
  });
  const focusShortcutsListeners = new Set<() => void>();
  const onFocusShortcuts = (listener: () => void) => {
    focusShortcutsListeners.add(listener);
    return () => {
      focusShortcutsListeners.delete(listener);
    };
  };
  let restoreFocus = true,
    wasOpen = false,
    focus: HTMLElement | null = null,
    disposed = false,
    prefetchingCatalog = false;
  const shortcuts = createSoundboardShortcutsController({
    storage: runtime.TronoStorage,
    accountId: client.getSnapshot().accountId,
    inCall: client.getSnapshot().joined,
    desktopBridge: runtime.TronoDesktop?.soundboardShortcuts ?? null,
    eventTarget: target,
    onTrigger: ({ slot, fileId, accelerator, source }) => {
      const triggerPlay = () => {
        if (disposed) return;
        const snapshot = client.getSnapshot();
        if (!snapshot.joined || !snapshot.accountId) return;
        const soundItem = snapshot.sounds.find((item) => item.id === fileId);
        if (!soundItem) return;
        client.play(fileId);
        const label = soundItem.name.replace(/\.wav$/i, '');
        const shouldToast = source === 'desktop' || doc.hidden || !doc.hasFocus();
        if (shouldToast && runtime.TronoDesktop?.pushOverlayToast) {
          const shortcutLabel = formatAcceleratorLabel(accelerator) || `Slot ${slot}`;
          void runtime.TronoDesktop.pushOverlayToast({
            key: 'soundboard-shortcut-' + slot,
            title: 'Soundboard · ' + shortcutLabel,
            body: label,
          })?.catch(() => {});
        }
      };
      if (client.getSnapshot().catalogLoaded) {
        triggerPlay();
      } else {
        void client
          .refresh()
          .then(() => triggerPlay())
          .catch(() => {});
      }
    },
    onOpenRequest: () => {
      if (disposed) return;
      host.dataset.hover = 'false';
      if (!client.getSnapshot().open) void client.open();
      if (client.getSnapshot().open) {
        focusShortcutsListeners.forEach((listener) => listener());
      }
    },
  });
  const root = createRoot(host);
  const close = ({ restoreFocus: restore = true } = {}) => {
    restoreFocus = restore;
    client.close();
    restoreFocus = true;
  };
  flushSync(() =>
    root.render(
      <SoundboardView
        client={client}
        shortcuts={shortcuts}
        onFocusShortcuts={onFocusShortcuts}
        close={() => close()}
      />,
    ),
  );
  const syncShortcutsFromClient = () => {
    const snapshot = client.getSnapshot();
    shortcuts.setAccount(snapshot.accountId);
    shortcuts.setCallState(snapshot.joined);
    shortcuts.syncCatalog(
      snapshot.sounds.map((item) => item.id),
      snapshot.catalogLoaded,
    );
    if (
      snapshot.joined &&
      snapshot.accountId &&
      !snapshot.catalogLoaded &&
      !prefetchingCatalog &&
      shortcuts.getSnapshot().slots.some((slot) => Boolean(slot.fileId))
    ) {
      prefetchingCatalog = true;
      void client
        .refresh()
        .catch(() => {})
        .finally(() => {
          prefetchingCatalog = false;
        });
    }
  };
  const releaseView = client.subscribe(() => {
    const snapshot = client.getSnapshot();
    const open = snapshot.open;
    if (open && !wasOpen)
      focus = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
    toggle.setAttribute('aria-expanded', String(open));
    doc.querySelector('[data-soundboard-open]')?.setAttribute('aria-expanded', String(open));
    if (!open && wasOpen) {
      shortcuts.cancelCapture();
      if (restoreFocus && focus?.isConnected) focus.focus({ preventScroll: true });
    }
    wasOpen = open;
    syncShortcutsFromClient();
  });
  let hoverTimer: ReturnType<typeof setTimeout> | undefined;
  const open = () => client.open();
  const trigger = (event: Event) =>
    event.target instanceof Element
      ? event.target.closest<HTMLElement>('#soundboardToggle, [data-soundboard-open]')
      : null;
  const clicked = (event: Event) => {
    const button = trigger(event);
    if (!button) return;
    clearTimeout(hoverTimer);
    const pinned = host.dataset.hover === 'true';
    host.dataset.anchor = button.id || 'soundboardToggle';
    host.dataset.hover = 'false';
    if (client.getSnapshot().open && !pinned) close();
    else if (!client.getSnapshot().open) void open();
  };
  const over = (event: PointerEvent) => {
    const button = trigger(event);
    if (event.target instanceof Element && (button || event.target.closest('#soundboardDialog')))
      clearTimeout(hoverTimer);
    if (
      !button ||
      event.pointerType !== 'mouse' ||
      client.getSnapshot().open ||
      doc.querySelector('dialog:modal, [popover]:popover-open')
    )
      return;
    hoverTimer = setTimeout(() => {
      host.dataset.anchor = button.id || 'soundboardToggle';
      host.dataset.hover = 'true';
      void open();
    }, 220);
  };
  const out = (event: PointerEvent) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest('#soundboardDialog, #soundboardToggle, [data-soundboard-open]')
    )
      return;
    if (
      event.relatedTarget instanceof Element &&
      event.relatedTarget.closest('#soundboardDialog, #soundboardToggle, [data-soundboard-open]')
    )
      return;
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
      if (host.dataset.hover === 'true' && !host.contains(doc.activeElement))
        close({ restoreFocus: false });
    }, 280);
  };
  const call = () =>
    client.callChanged({
      joined: runtime.TronoSocial?.voiceJoined === true,
      deafened: runtime.TronoSocial?.deafened === true,
      roomId: runtime.TronoSocial?.voiceRoom?.id || runtime.TronoNetwork.currentRoom,
    });
  const escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && shortcuts.getSnapshot().capturingSlot !== null) {
      event.preventDefault();
      shortcuts.cancelCapture();
      return;
    }
    if (event.key === 'Escape' && client.getSnapshot().open) {
      event.preventDefault();
      close();
    }
  };
  const outside = (event: PointerEvent) => {
    if (
      client.getSnapshot().open &&
      event.target instanceof Element &&
      !event.target.closest('#soundboardDialog,#soundboardToggle,[data-soundboard-open]')
    )
      close({ restoreFocus: false });
  };
  const observer = new MutationObserver(() => {
    if (!doc.body.classList.contains('chat-only-active')) close({ restoreFocus: false });
  });
  const unsubscribeNetwork = runtime.TronoNetwork.onMessage(client.handleMessage);
  const bind = () => {
    if (disposed) return;
    client.start();
    call();
    syncShortcutsFromClient();
    doc.addEventListener('click', clicked);
    doc.addEventListener('pointerover', over);
    doc.addEventListener('pointerout', out);
    doc.addEventListener('keydown', escape);
    doc.addEventListener('pointerdown', outside);
    target.addEventListener('trono-call-change', call);
    observer.observe(doc.body, { attributes: true, attributeFilter: ['class'] });
  };
  const facade = { open, close, stop: client.stop, encodeWav: client.encodeWav };
  runtime.TronoSoundboard = facade;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    target.removeEventListener('trono:ready', bind);
    target.removeEventListener('pagehide', dispose);
    target.removeEventListener('trono-call-change', call);
    clearTimeout(hoverTimer);
    doc.removeEventListener('click', clicked);
    doc.removeEventListener('pointerover', over);
    doc.removeEventListener('pointerout', out);
    doc.removeEventListener('keydown', escape);
    doc.removeEventListener('pointerdown', outside);
    observer.disconnect();
    unsubscribeNetwork();
    releaseView();
    focusShortcutsListeners.clear();
    shortcuts.dispose();
    client.dispose();
    flushSync(() => root.unmount());
    toggle.setAttribute('aria-expanded', 'false');
    if (runtime.TronoSoundboard === facade) delete runtime.TronoSoundboard;
    if (installed.get(target) === dispose) installed.delete(target);
  };
  if (ready) bind();
  else target.addEventListener('trono:ready', bind, { once: true });
  target.addEventListener('pagehide', dispose, { once: true });
  installed.set(target, dispose);
  return dispose;
}
