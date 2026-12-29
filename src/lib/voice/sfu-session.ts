import { SfuPublicationRecovery, SfuSubscriptionQueue, globalSfuFailure } from './sfu-recovery.ts';
import type {
  SfuLocalPublication,
  SfuPublication,
  SfuRid,
  SfuSettings,
  SfuSubscription,
} from '../../types/sfu';
import type { VoiceMediaKind } from '../../types/voice';
import { abortable, waitForPeer } from './peer-wait.ts';
import {
  advertisedRids,
  cameraEncodings,
  detectHardwareScreenCodec,
  efficientHardwareScreenCodec,
  prioritizeScreenCodec,
  screenEncodings,
  screenStartupOffer,
  voiceAudioSdp,
} from './sfu-encoding.ts';
import {
  createNativeScreenPublisher,
  getDesktopScreenPublisherBridge,
  getLastDesktopCaptureTarget,
  type NativeScreenProbeResult,
  type NativeScreenStats,
} from './native-screen-publisher.ts';
import {
  description,
  errorCode,
  readAccepted,
  readCatalogResponse,
  readLayer,
  readPublications,
  readPublish,
  readReady,
  readSubscribe,
  retrySingleLayer,
  screenKind,
  sessionIdOf,
  sfuCancelled,
  sfuKey,
  stalePublication,
} from './sfu-protocol.ts';

interface SfuOptions {
  getSettings(): SfuSettings;
  refreshIce?(): Promise<void | null>;
  createConnection(config: RTCConfiguration): RTCPeerConnection;
  request(action: string, payload: Record<string, unknown>, timeout?: number): Promise<unknown>;
  wants(publication: SfuPublication): boolean;
  getTrack?(kind: VoiceMediaKind): MediaStreamTrack | null | undefined;
  onPublicationRetry?(kind: VoiceMediaKind, error: unknown, attempt: number, done: boolean): void;
  watchVersion(id: string): number;
  preferredRid(kind: VoiceMediaKind): SfuRid;
  applyQuality(sender: RTCRtpSender, kind: VoiceMediaKind): Promise<void>;
  onTrack(
    publication: SfuPublication,
    track: MediaStreamTrack,
    subscription: SfuSubscription,
    receiver: RTCRtpReceiver,
    isCurrent: () => boolean,
  ): void;
  onSubscriptionClosed(subscription: SfuSubscription): void;
  onReady(kind: VoiceMediaKind, receiving: boolean): void;
  onRetry(info: {
    publication: SfuPublication;
    code: string;
    attempt: number;
    stale: boolean;
  }): void;
  onFallback(reason: 'publisher' | 'subscription'): Promise<void>;
  onNativeFallback?: (reason: string) => void;
  onNativeStatsChange?: (stats: NativeScreenStats | null) => void;
  onChange(): void;
  warn?: (error: unknown) => void;
}
interface Token {
  readonly generation: number;
  cancelled: boolean;
  publisherSessionId?: string;
}
interface Resource {
  readonly pc: RTCPeerConnection;
  readonly controller: AbortController;
  readonly purpose: 'publish' | 'subscribe';
  readonly key: string;
  closed: boolean;
  sessionId: string | null;
  cleanup: Promise<void> | null;
  cleanupTimeout: number;
  subscription: SfuSubscription | null;
  layerQueue: Promise<void>;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}
/** Owns SFU peers, pending requests, catalog, queues and retry timers.
 * Local capture and the single WebSocket remain borrowed dependencies.
 */
export function createSfuSession(options: SfuOptions) {
  const publications = new Map<VoiceMediaKind, SfuLocalPublication>();
  const subscriptions = new Map<string, SfuSubscription>();
  let nativeScreen: ReturnType<typeof createNativeScreenPublisher> | null = null;
  let lastNativeFallbackReason: string | null = null;
  let lastNativeProbe: NativeScreenProbeResult | null = null;
  const ensureNativeScreen = () => {
    if (nativeScreen) return nativeScreen;
    const bridge = getDesktopScreenPublisherBridge();
    if (!bridge) return null;
    nativeScreen = createNativeScreenPublisher({
      bridge,
      requestSfu: async (action, payload) => {
        const res = await options.request(action, payload);
        return (res && typeof res === 'object' ? res : {}) as {
          sessionId?: string;
          sessionDescription?: { type?: string; sdp?: string };
        };
      },
      onStats: (stats) => options.onNativeStatsChange?.(stats),
      onFatalError: (reason) => options.warn?.(new Error(reason)),
    });
    return nativeScreen;
  };
  const publishTokens = new Map<VoiceMediaKind, Token>(),
    subscribeTokens = new Map<string, Token>();
  const resources = new Set<Resource>(),
    resourceOf = new WeakMap<RTCPeerConnection, Resource>();
  const retries = new Map<
    string,
    { timer: ReturnType<typeof setTimeout>; publication: SfuPublication }
  >();
  const retryCounts = new Map<string, number>();
  const warn = options.warn ?? ((error: unknown) => console.warn('[SfuSession]', error));
  const retryVersions = new Map<string, string>();
  const subscriptionQueue = new SfuSubscriptionQueue();
  const publicationRecovery = new SfuPublicationRecovery({
    active: () => options.getSettings().enabled,
    track: (kind) =>
      options.getTrack ? options.getTrack(kind) : publications.get(kind)?.sender.track,
    publish: (kind, track) => publish(kind, track, true),
    report: (kind, error, attempt, done) =>
      options.onPublicationRetry?.(kind, error, attempt, done),
    exhausted: async (kind, error) => {
      if (kind === 'audio' || globalSfuFailure(error)) await options.onFallback('publisher');
    },
  });
  let generation = 0,
    catalogRevision = 0;
  let catalog: readonly SfuPublication[] = Object.freeze([]);
  const enabled = (token: Token) =>
    !token.cancelled && token.generation === generation && options.getSettings().enabled;
  function resource(purpose: Resource['purpose'], key: string): Resource {
    const pc = options.createConnection(options.getSettings().ice);
    const r: Resource = {
      pc,
      purpose,
      key,
      controller: new AbortController(),
      closed: false,
      sessionId: null,
      cleanup: null,
      cleanupTimeout: purpose === 'publish' ? 9000 : 8000,
      subscription: null,
      layerQueue: Promise.resolve(),
      disconnectTimer: null,
    };
    resources.add(r);
    resourceOf.set(pc, r);
    return r;
  }
  function closeRemote(r: Resource): Promise<void> {
    if (!r.sessionId) return Promise.resolve();
    return (r.cleanup ??= options
      .request(
        r.purpose === 'publish' ? 'close-publication' : 'close-subscription',
        { sessionId: r.sessionId },
        r.cleanupTimeout,
      )
      .then(() => {})
      .catch(warn));
  }
  function clearDisconnectTimer(r: Resource) {
    if (r.disconnectTimer) {
      clearTimeout(r.disconnectTimer);
      r.disconnectTimer = null;
    }
  }
  function dispose(r: Resource): Promise<void> {
    if (!r.closed) {
      r.closed = true;
      clearDisconnectTimer(r);
      r.controller.abort();
      resources.delete(r);
      r.pc.ontrack = null;
      r.pc.onconnectionstatechange = null;
      const pub = publications.get(r.key as VoiceMediaKind);
      if (r.purpose === 'publish' && pub?.pc === r.pc) publications.delete(pub.kind);
      if (r.subscription) {
        if (subscriptions.get(r.key) === r.subscription) subscriptions.delete(r.key);
        try {
          options.onSubscriptionClosed(r.subscription);
        } catch (error) {
          warn(error);
        }
      }
      try {
        r.pc.close();
      } catch (error) {
        warn(error);
      }
    }
    return closeRemote(r);
  }
  function request(
    r: Resource,
    action: string,
    payload: Record<string, unknown>,
    timeout?: number,
  ) {
    const result = options.request(action, payload, timeout).then((value) => {
      // Capture the remote id before validation, so malformed/late replies can be cleaned.
      if (action === 'publish-track' || action === 'subscribe-track') {
        r.sessionId = sessionIdOf(value);
        if (r.closed) void closeRemote(r);
      }
      return value;
    });
    return abortable(result, r.controller.signal);
  }
  let reducedScreenTrack: MediaStreamTrack | null = null;
  let reducedScreenSpec: { width: number; height: number; fps: number } | null = null;
  function restoreReducedScreenTrack() {
    const track = reducedScreenTrack;
    const spec = reducedScreenSpec;
    reducedScreenTrack = null;
    reducedScreenSpec = null;
    if (
      track &&
      spec &&
      track.readyState === 'live' &&
      typeof track.applyConstraints === 'function'
    ) {
      void track
        .applyConstraints({
          width: { ideal: spec.width },
          height: { ideal: spec.height },
          frameRate: { ideal: spec.fps },
        })
        .catch(() => {});
    }
  }
  function closePublication(kind: VoiceMediaKind, cancelRecovery = true): Promise<void> {
    if (cancelRecovery) publicationRecovery.cancel(kind);
    const token = publishTokens.get(kind);
    if (token) token.cancelled = true;
    publishTokens.delete(kind);
    const cleanup = [...resources]
      .filter((r) => r.purpose === 'publish' && r.key === kind)
      .map(dispose);
    if (kind === 'screen') {
      lastNativeFallbackReason = null;
      if (nativeScreen) cleanup.push(nativeScreen.stop());
      restoreReducedScreenTrack();
    }
    return Promise.allSettled(cleanup).then(() => {});
  }
  function clearRetry(key: string) {
    clearTimeout(retries.get(key)?.timer);
    retries.delete(key);
    retryCounts.delete(key);
    retryVersions.delete(key);
  }
  function closeSubscription(key: string, clearRetries = true, cancelQueued = true): Promise<void> {
    if (cancelQueued) subscriptionQueue.cancel(key);
    const token = subscribeTokens.get(key);
    if (token) token.cancelled = true;
    subscribeTokens.delete(key);
    if (clearRetries) clearRetry(key);
    const cleanup = [...resources]
      .filter((r) => r.purpose === 'subscribe' && r.key === key)
      .map(dispose);
    return Promise.allSettled(cleanup).then(() => {});
  }
  async function publish(
    kind: VoiceMediaKind,
    track: MediaStreamTrack,
    recovery = false,
  ): Promise<SfuLocalPublication | null> {
    if (!options.getSettings().enabled || !track) return null;
    if (screenKind(kind) && !options.getSettings().screenAllowed)
      throw Object.assign(new Error('Compartilhamento bloqueado pelo freio de consumo.'), {
        code: 'SCREEN_BUDGET_BLOCKED',
      });
    void closePublication(kind, !recovery);
    const token: Token = { generation, cancelled: false };
    publishTokens.set(kind, token);
    const owned = () => enabled(token) && publishTokens.get(kind) === token;
    const current = () =>
      owned() && (publications.get(kind)?.sender.track || track).readyState !== 'ended';
    const ensure = () => {
      if (!current()) throw sfuCancelled();
    };
    if (recovery && options.refreshIce) {
      await options.refreshIce().catch(() => {});
      ensure();
    }
    const initialSettings = options.getSettings();
    const requestedScreenCodec = initialSettings.screenCodec ?? 'auto';
    if (kind === 'screen') lastNativeFallbackReason = null;
    if (kind === 'screen' && requestedScreenCodec === 'native-h264') {
      const nativePub = ensureNativeScreen();
      if (nativePub) {
        const res = await nativePub.publish({
          target: getLastDesktopCaptureTarget(),
          width: initialSettings.screen.width,
          height: initialSettings.screen.height,
          fps: initialSettings.screen.fps,
          bitrateBps: initialSettings.screenBitrate,
          quality: initialSettings.quality,
          iceServers: initialSettings.ice.iceServers,
        });
        ensure();
        if (res.ok) {
          lastNativeFallbackReason = null;
          // Avoid duplicate 1080p60 WGC capture inside Chromium while native NVENC owns the stream.
          if (typeof track.applyConstraints === 'function') {
            reducedScreenTrack = track;
            reducedScreenSpec = {
              width: initialSettings.screen.width,
              height: initialSettings.screen.height,
              fps: initialSettings.screen.fps,
            };
            void track
              .applyConstraints({
                width: { ideal: 320, max: 320 },
                height: { ideal: 180, max: 180 },
                frameRate: { ideal: 2, max: 2 },
              })
              .catch(() => {});
          }
          options.onReady('screen', false);
          options.onChange();
          return null;
        }
        lastNativeFallbackReason = res.reason;
        void nativePub
          .probe()
          .then((result) => {
            lastNativeProbe = result;
          })
          .catch(() => {});
        options.warn?.(
          new Error(`Transmissor nativo indisponível (${res.reason}); usando fallback WebRTC.`),
        );
        options.onNativeFallback?.(res.reason);
      }
    }
    const initialScreenCodec =
      requestedScreenCodec === 'native-h264' ? 'auto' : requestedScreenCodec;
    const hasMediaCapabilities =
      typeof navigator !== 'undefined' &&
      typeof navigator.mediaCapabilities?.encodingInfo === 'function';
    const probeController =
      kind === 'screen' && hasMediaCapabilities ? new AbortController() : null;
    const resolvedAutoCodec =
      kind === 'screen' && initialScreenCodec === 'auto' && probeController
        ? await abortable(detectHardwareScreenCodec(), probeController.signal).catch(() => null)
        : null;
    ensure();
    const hwScreenCodec = efficientHardwareScreenCodec();
    const screenSoftwareOnly =
      kind === 'screen' &&
      hasMediaCapabilities &&
      ((initialScreenCodec === 'auto' && resolvedAutoCodec !== null && !hwScreenCodec) ||
        (initialScreenCodec !== 'auto' && hwScreenCodec !== initialScreenCodec));
    const simulcastAttempts =
      kind === 'camera' || (kind === 'screen' && !screenSoftwareOnly) ? [true, false] : [false];
    for (const simulcast of simulcastAttempts) {
      ensure();
      const r = resource('publish', kind),
        pc = r.pc;
      try {
        const settings = options.getSettings();
        const init: RTCRtpTransceiverInit = { direction: 'sendonly' };
        const screenCodec =
          settings.screenCodec === 'native-h264' ? 'auto' : (settings.screenCodec ?? 'auto');
        if (simulcast && kind === 'camera') init.sendEncodings = cameraEncodings(settings);
        else if (simulcast && kind === 'screen') init.sendEncodings = screenEncodings(settings);
        else if (kind === 'screen')
          init.sendEncodings = [
            {
              maxBitrate: settings.screenBitrate,
              maxFramerate: settings.screen.fps,
              networkPriority: 'high',
            } as RTCRtpEncodingParameters,
          ];
        else if (kind === 'audio')
          init.sendEncodings = [
            {
              networkPriority: 'high',
              priority: 'high',
            } as RTCRtpEncodingParameters,
          ];
        let tr: RTCRtpTransceiver;
        try {
          tr = pc.addTransceiver(track, init);
        } catch (error) {
          if (kind === 'screen' && !simulcast && init.sendEncodings?.[0]) {
            const fallbackEnc = { ...init.sendEncodings[0] } as RTCRtpEncodingParameters & {
              scalabilityMode?: string;
            };
            delete fallbackEnc.scalabilityMode;
            tr = pc.addTransceiver(track, { ...init, sendEncodings: [fallbackEnc] });
          } else if (kind === 'audio' && init.sendEncodings) {
            tr = pc.addTransceiver(track, { direction: 'sendonly' });
          } else {
            throw error;
          }
        }
        if (kind === 'screen') prioritizeScreenCodec(tr, screenCodec, resolvedAutoCodec);
        const offer = await abortable(pc.createOffer(), r.controller.signal);
        ensure();
        await abortable(pc.setLocalDescription(offer), r.controller.signal);
        ensure();
        await waitForPeer(pc, 'gather', 1400, r.controller.signal);
        ensure();
        const rids = simulcast ? advertisedRids(tr, pc) : [];
        const reply = readPublish(
          await request(
            r,
            'publish-track',
            {
              kind,
              screenBitrate: options.getSettings().screenBitrate,
              quality: options.getSettings().quality,
              mid: String(tr.mid),
              rids,
              sessionDescription: description(pc.localDescription, 'offer'),
            },
            recovery ? 9000 : 15000,
          ),
        );
        ensure();
        if (reply.description) {
          const remoteDesc =
            kind === 'screen'
              ? screenStartupOffer(reply.description, settings.screenBitrate)
              : kind === 'audio'
                ? voiceAudioSdp(reply.description)
                : reply.description;
          await abortable(pc.setRemoteDescription(remoteDesc), r.controller.signal);
          ensure();
        }
        const pub: SfuLocalPublication = {
          kind,
          pc,
          sessionId: reply.sessionId,
          mid: String(tr.mid),
          sender: tr.sender,
          trackName: reply.trackName,
          rids: reply.rids ?? rids,
          ready: false,
        };
        publications.set(kind, pub);
        await abortable(options.applyQuality(pub.sender, kind), r.controller.signal);
        ensure();
        await waitForPeer(pc, 'connect', recovery ? 7000 : 14000, r.controller.signal);
        ensure();
        const readyRids = readReady(
          await request(r, 'publication-ready', { sessionId: pub.sessionId }, 9000),
        );
        ensure();
        pub.ready = true;
        if (readyRids) pub.rids = readyRids;
        options.onReady(kind, false);
        pc.onconnectionstatechange = () => {
          if (!owned() || r.closed || publications.get(kind) !== pub) {
            clearDisconnectTimer(r);
            return;
          }
          if (pc.connectionState === 'connected') {
            clearDisconnectTimer(r);
            return;
          }
          if (pc.connectionState === 'failed') {
            clearDisconnectTimer(r);
            void publicationRecovery
              .recover(
                kind,
                Object.assign(new Error('Conexão SFU interrompida.'), {
                  code: 'SFU_CONNECTION_FAILED',
                }),
              )
              .catch(warn);
            return;
          }
          if (pc.connectionState === 'disconnected' && !r.disconnectTimer) {
            r.disconnectTimer = setTimeout(
              () => {
                r.disconnectTimer = null;
                if (
                  owned() &&
                  !r.closed &&
                  publications.get(kind) === pub &&
                  pc.connectionState === 'disconnected'
                )
                  void publicationRecovery
                    .recover(
                      kind,
                      Object.assign(new Error('Conexão SFU estagnada em disconnected.'), {
                        code: 'SFU_CONNECTION_STALLED',
                      }),
                    )
                    .catch(warn);
              },
              kind === 'audio' ? 2000 : 4500,
            );
          }
        };
        if (kind === 'audio') {
          const latest = options.getTrack?.('audio');
          if (latest?.readyState === 'live' && pub.sender.track !== latest) {
            await abortable(pub.sender.replaceTrack(latest), r.controller.signal);
            ensure();
            await abortable(options.applyQuality(pub.sender, kind), r.controller.signal);
            ensure();
          }
        }
        return pub;
      } catch (error) {
        r.cleanupTimeout = 6000;
        void dispose(r);
        if (!current()) throw sfuCancelled();
        if (simulcast && retrySingleLayer(error)) {
          warn(error);
          continue;
        }
        throw error;
      }
    }
    throw sfuCancelled();
  }
  const catalogHas = (pub: SfuPublication) =>
    catalog.some(
      (p) =>
        sfuKey(p.ownerId, p.kind) === sfuKey(pub.ownerId, pub.kind) &&
        p.sessionId === pub.sessionId,
    );
  async function subscribe(
    pub: SfuPublication,
    currentJob: () => boolean,
  ): Promise<SfuSubscription | null> {
    if (!options.getSettings().enabled || !options.wants(pub) || !catalogHas(pub)) return null;
    const key = sfuKey(pub.ownerId, pub.kind),
      existing = subscriptions.get(key);
    if (existing?.publisherSessionId === pub.sessionId) return existing;
    void closeSubscription(key, false, false);
    const token: Token = { generation, cancelled: false, publisherSessionId: pub.sessionId },
      watch = options.watchVersion(pub.ownerId);
    subscribeTokens.set(key, token);
    const r = resource('subscribe', key),
      pc = r.pc;
    const current = () =>
      enabled(token) &&
      !r.closed &&
      subscribeTokens.get(key) === token &&
      (r.subscription?.negotiating === false || currentJob()) &&
      options.wants(pub) &&
      catalogHas(pub) &&
      (!screenKind(pub.kind) || watch === options.watchVersion(pub.ownerId));
    const ensure = () => {
      if (!current()) throw sfuCancelled();
    };
    try {
      pc.ontrack = (event) => {
        const sub = r.subscription;
        if (sub && current() && subscriptions.get(key) === sub) {
          sub.track = event.track;
          options.onTrack(pub, event.track, sub, event.receiver, current);
        }
      };
      const rid =
        ['camera', 'screen'].includes(pub.kind) && pub.rids.length
          ? options.preferredRid(pub.kind)
          : null;
      const reply = readSubscribe(
        await request(r, 'subscribe-track', {
          publisherId: pub.ownerId,
          kind: pub.kind,
          quality: options.getSettings().quality,
          preferredRid: rid,
        }),
      );
      ensure();
      const sub: SfuSubscription = {
        key,
        pc,
        sessionId: reply.sessionId,
        mid: reply.mid,
        publisherSessionId: pub.sessionId,
        publisherId: pub.ownerId,
        kind: pub.kind,
        preferredRid: reply.preferredRid,
        track: null,
        negotiating: true,
        readyAt: 0,
      };
      r.subscription = sub;
      subscriptions.set(key, sub);
      const remoteOffer =
        pub.kind === 'audio' ? voiceAudioSdp(reply.description) : reply.description;
      await abortable(pc.setRemoteDescription(remoteOffer), r.controller.signal);
      ensure();
      const answer = await abortable(pc.createAnswer(), r.controller.signal);
      ensure();
      await abortable(pc.setLocalDescription(answer), r.controller.signal);
      ensure();
      await waitForPeer(pc, 'gather', 1400, r.controller.signal);
      ensure();
      readAccepted(
        await request(r, 'renegotiate', {
          sessionId: sub.sessionId,
          sessionDescription: description(pc.localDescription, 'answer'),
        }),
      );
      ensure();
      await waitForPeer(pc, 'connect', 18000, r.controller.signal);
      ensure();
      sub.negotiating = false;
      sub.readyAt = Date.now();
      options.onReady(pub.kind, true);
      pc.onconnectionstatechange = () => {
        if (!current()) {
          clearDisconnectTimer(r);
          return;
        }
        if (pc.connectionState === 'connected') {
          clearDisconnectTimer(r);
          return;
        }
        if (pc.connectionState === 'failed') {
          clearDisconnectTimer(r);
          void closeSubscription(key, false);
          retry(
            pub,
            Object.assign(new Error('Conexão SFU interrompida.'), {
              code: 'SFU_CONNECTION_FAILED',
            }),
          );
          return;
        }
        if (pc.connectionState === 'disconnected' && !r.disconnectTimer) {
          r.disconnectTimer = setTimeout(
            () => {
              r.disconnectTimer = null;
              if (current() && pc.connectionState === 'disconnected') {
                void closeSubscription(key, false);
                retry(
                  pub,
                  Object.assign(new Error('Assinatura SFU estagnada em disconnected.'), {
                    code: 'SFU_CONNECTION_STALLED',
                  }),
                );
              }
            },
            pub.kind === 'audio' ? 2000 : 4500,
          );
        }
      };
      return sub;
    } catch (error) {
      const valid = current();
      r.cleanupTimeout = 6000;
      void dispose(r);
      throw valid ? error : sfuCancelled();
    }
  }
  function applyCatalog(next: readonly SfuPublication[]) {
    catalog = next;
    catalogRevision++;
    for (const [key, sessionId] of retryVersions)
      if (!next.some((pub) => sfuKey(pub.ownerId, pub.kind) === key && pub.sessionId === sessionId))
        clearRetry(key);
    for (const key of [...subscriptionQueue.keys()])
      if (!next.some((pub) => sfuKey(pub.ownerId, pub.kind) === key && options.wants(pub)))
        subscriptionQueue.cancel(key);
    for (const [key, token] of [...subscribeTokens]) {
      if (
        !next.some(
          (pub) =>
            sfuKey(pub.ownerId, pub.kind) === key && pub.sessionId === token.publisherSessionId,
        )
      )
        void closeSubscription(key);
    }
    for (const [key, retry] of [...retries]) if (!catalogHas(retry.publication)) clearRetry(key);
  }
  function setPublications(value: unknown): boolean {
    try {
      const next = readPublications(value);
      applyCatalog(next);
      return true;
    } catch (error) {
      warn(error);
      return false;
    }
  }
  async function refreshPublications(): Promise<readonly SfuPublication[]> {
    if (!options.getSettings().enabled) return catalog;
    const epoch = generation,
      revision = catalogRevision;
    try {
      const reply = readCatalogResponse(await options.request('list-publications', {}, 8000));
      if (epoch === generation && revision === catalogRevision && options.getSettings().enabled) {
        applyCatalog(reply);
      }
    } catch (error) {
      if (epoch === generation && options.getSettings().enabled) warn(error);
    }
    return catalog;
  }
  function scheduleTimer(key: string, pub: SfuPublication, delay: number, refresh: boolean) {
    const epoch = generation;
    clearTimeout(retries.get(key)?.timer);
    const timer = setTimeout(() => {
      retries.delete(key);
      const current = () =>
        epoch === generation &&
        options.getSettings().enabled &&
        catalogHas(pub) &&
        options.wants(pub);
      if (!current()) return;
      void (async () => {
        if (refresh) await refreshPublications();
        else if (options.refreshIce) await options.refreshIce().catch(() => {});
        if (epoch === generation && options.getSettings().enabled) await syncSubscriptions();
      })().catch(warn);
    }, delay);
    retries.set(key, { timer, publication: pub });
  }
  function retry(pub: SfuPublication, error: unknown) {
    const key = sfuKey(pub.ownerId, pub.kind);
    if (
      retries.has(key) ||
      !options.getSettings().enabled ||
      !catalogHas(pub) ||
      !options.wants(pub)
    )
      return;
    const attempt = (retryCounts.get(key) ?? 0) + 1;
    retryCounts.set(key, attempt);
    const stale = stalePublication(error),
      code = errorCode(error);
    options.onRetry({ publication: pub, code, attempt, stale });
    if (
      pub.kind === 'audio' &&
      !stale &&
      attempt >= 3 &&
      !publications.get('audio')?.ready &&
      [
        'BAD_SFU_ANSWER',
        'BAD_SFU_OFFER',
        'BAD_SFU_RENEGOTIATE',
        'SFU_ANSWER_REJECTED',
        'SFU_CONNECT_TIMEOUT',
      ].includes(code)
    ) {
      void options.onFallback('subscription').catch(warn);
      return;
    }
    retryVersions.set(key, pub.sessionId);
    if (pub.kind !== 'audio' && attempt >= 4) return;
    const delay = stale
      ? Math.min(5000, 500 * 1.7 ** Math.min(attempt - 1, 4))
      : Math.min(12000, 900 * 2 ** Math.min(attempt - 1, 4));
    const fast =
      pub.kind === 'audio' &&
      ['SFU_CONNECTION_STALLED', 'SFU_CONNECTION_FAILED', 'SFU_AUDIO_STALLED'].includes(code);
    scheduleTimer(
      key,
      pub,
      fast && attempt === 1 ? 350 : pub.kind === 'audio' ? Math.min(delay, 6000) : delay,
      stale,
    );
  }
  function syncSubscriptions(): Promise<void> {
    const epoch = generation;
    if (!options.getSettings().enabled) return Promise.resolve();
    const current = () => epoch === generation && options.getSettings().enabled;
    const desired = new Map(
      catalog.filter(options.wants).map((pub) => [sfuKey(pub.ownerId, pub.kind), pub]),
    );
    for (const key of [...subscriptionQueue.keys()])
      if (!desired.has(key)) subscriptionQueue.cancel(key);
    for (const key of [...subscriptions.keys()]) if (!desired.has(key)) void closeSubscription(key);
    const jobs: Promise<unknown>[] = [];
    for (const [key, pub] of desired) {
      if (retryVersions.has(key) && retryVersions.get(key) !== pub.sessionId) clearRetry(key);
      if (retries.has(key) || (pub.kind !== 'audio' && (retryCounts.get(key) ?? 0) >= 4)) continue;
      if (subscriptions.get(key)?.publisherSessionId === pub.sessionId) continue;
      jobs.push(
        subscriptionQueue.schedule(key, pub.kind, pub.sessionId, async (currentJob) => {
          try {
            await subscribe(pub, currentJob);
            if (current() && currentJob()) clearRetry(key);
          } catch (error) {
            if (
              !current() ||
              !currentJob() ||
              ['SFU_CANCELLED', 'VOICE_MODERATED'].includes(errorCode(error))
            )
              return;
            warn(error);
            if (stalePublication(error)) {
              await refreshPublications();
              if (current() && !catalogHas(pub)) {
                void syncSubscriptions();
                return;
              }
            }
            if (current() && currentJob()) retry(pub, error);
          } finally {
            if (current()) options.onChange();
          }
        }),
      );
    }
    return Promise.allSettled(jobs).then(() => {});
  }
  function setLayer(key: string, rid: SfuRid, force = false): Promise<void> {
    const sub = subscriptions.get(key),
      r = sub && resourceOf.get(sub.pc);
    if (!sub || !r || r.closed) return Promise.resolve();
    if (!catalog.find((pub) => sfuKey(pub.ownerId, pub.kind) === key)?.rids.length)
      return Promise.resolve();
    const current = () =>
      !r.closed && options.getSettings().enabled && subscriptions.get(key) === sub;
    const next = r.layerQueue
      .catch(() => {})
      .then(async () => {
        if (!current() || (!force && sub.preferredRid === rid)) return;
        const preferred = readLayer(
          await request(
            r,
            'update-subscription',
            { sessionId: sub.sessionId, preferredRid: rid },
            9000,
          ),
        );
        if (current()) sub.preferredRid = preferred;
      });
    r.layerQueue = next;
    return next;
  }
  // Only real packet progress counts. Silence, user mute and stale reports never trigger room fallback.
  const progress = new WeakMap<
    RTCPeerConnection,
    { packets: number; since: number; last: number; samples: number }
  >();
  const repaired = new Map<string, number>();
  function observeAudio(
    key: string,
    pc: RTCPeerConnection,
    packets: number,
    active: boolean,
    now: number,
  ) {
    const sub = subscriptions.get(key);
    if (
      !sub ||
      sub.pc !== pc ||
      sub.kind !== 'audio' ||
      sub.negotiating ||
      !options.getSettings().enabled
    )
      return;
    if (!active || pc.connectionState !== 'connected' || !Number.isFinite(packets)) {
      progress.delete(pc);
      return;
    }
    const previous = progress.get(pc);
    if (!previous || previous.packets !== packets || now - previous.last > 7500) {
      progress.set(pc, { packets, since: now, last: now, samples: 1 });
      return;
    }
    previous.last = now;
    if (
      ++previous.samples < 3 ||
      now - previous.since < 6000 ||
      now - (repaired.get(key) ?? -Infinity) < 30000
    )
      return;
    const pub = catalog.find(
      (p) =>
        p.kind === 'audio' &&
        p.ownerId === sub.publisherId &&
        p.sessionId === sub.publisherSessionId,
    );
    if (!pub || !options.wants(pub)) return;
    repaired.set(key, now);
    void closeSubscription(key, false);
    retry(pub, { code: 'SFU_AUDIO_STALLED' });
  }
  function reset() {
    repaired.clear();
    generation++;
    catalogRevision++;
    catalog = Object.freeze([]);
    publicationRecovery.clear();
    subscriptionQueue.clear();
    retryVersions.clear();
    for (const token of [...publishTokens.values(), ...subscribeTokens.values()])
      token.cancelled = true;
    publishTokens.clear();
    subscribeTokens.clear();
    for (const key of [...retries.keys()]) clearRetry(key);
    retryCounts.clear();
    for (const r of [...resources]) void dispose(r);
    lastNativeFallbackReason = null;
    void nativeScreen?.stop();
    restoreReducedScreenTrack();
  }
  async function setNativeScreenBitrate(bitrateBps: number): Promise<void> {
    if (!nativeScreen?.getSessionId()) return;
    if (!Number.isFinite(bitrateBps) || bitrateBps <= 0) return;
    await nativeScreen.setBitrate(Math.round(bitrateBps)).catch(warn);
  }
  return {
    publications: publications as ReadonlyMap<VoiceMediaKind, SfuLocalPublication>,
    subscriptions: subscriptions as ReadonlyMap<string, SfuSubscription>,
    observeAudio,
    getGeneration: () => generation,
    getPublications: () => catalog,
    setPublications,
    refreshPublications,
    publish,
    recoverPublication: (kind: VoiceMediaKind, error: unknown) =>
      publicationRecovery.recover(kind, error),
    closePublication,
    closeSubscription: (key: string) => closeSubscription(key),
    syncSubscriptions,
    clearRetry,
    setLayer,
    setNativeScreenBitrate,
    getNativeFallbackReason: () => lastNativeFallbackReason,
    getNativeProbe: () => lastNativeProbe,
    reset,
  };
}
export type SfuSession = ReturnType<typeof createSfuSession>;
