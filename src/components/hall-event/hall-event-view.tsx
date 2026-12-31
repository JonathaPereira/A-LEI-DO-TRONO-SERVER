'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HALL_INTERACTABLES,
  hallDaylight,
  hallTables,
  HALL_TV_SLOTS,
  MAIN_TABLE_DEFAULTS,
  TABLE_TIER_SPEC,
  WALL_Y,
  WORLD_H,
  clampHallPosition,
  defaultAvatarForId,
  getMainSeatGeometry,
  isInsideMainTableZone,
  loadSavedHallAvatar,
  neededTableTier,
  remapSeatsForTier,
  sanitizeHallAvatar,
  saveHallAvatar,
  type HallAvatarConfig,
  type HallInteractable,
  type HallPresenceMember,
  type TableTier,
} from '../../lib/hall-event/model';
import {
  buildHallStaticCache,
  computeHallTransform,
  drawHallScene,
  type HallParticle,
  type RenderableCharacter,
  type RenderableTvSlot,
} from '../../lib/hall-event/renderer';
import { createHybridHallEngine, type HybridHallEngine } from '../../lib/hall-event/hybrid-scene';
import { Conversation } from '../application/conversation';
import { AppIcon as Icon } from '../application/icons';
import { useModel, type ApplicationServices } from '../application/services';
import { BorrowedVideo } from '../voice/borrowed-video';
import { triggerHallCinematicReplay } from '../../lib/hall-event/intro-cinematic';
import { readHallTourSeen } from '../../lib/hall-event/tour';
import { HallAvatarCustomizer } from './avatar-customizer';
import { HallGuidedTour } from './hall-tour';
import { courtEnabled } from '../../lib/hall-event/model';
import { CourtView } from './court-view';
import { HallTvViewer } from './tv-viewer';
import styles from './hall-event.module.css';

interface LocalPlayerSim {
  x: number;
  y: number;
  facingX: number;
  facingY: number;
  state: 'free' | 'approaching-chair' | 'pulling-chair' | 'sitting-in' | 'seated' | 'standing-up';
  seatIdx: number | null;
  stateTimer: number;
  chairPull: number;
  walkPhase: number;
  leaveCooldown: number;
  targetPoint: { x: number; y: number } | null;
  blinkTimer: number;
}

interface RemoteHallSim {
  clientId: string;
  accountId: string;
  name: string;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  facingX: number;
  facingY: number;
  seated: boolean;
  seatIdx: number | null;
  chairPull: number;
  walkPhase: number;
  avatar: HallAvatarConfig;
}

interface CameraBubbleOverlay {
  readonly id: string;
  readonly left: number;
  readonly top: number;
  readonly speaking: boolean;
  readonly stream: MediaStream;
}

type HallProps = {
  runtime: ApplicationServices;
  catalog: React.ReactNode;
  onSelectHall(): void;
  onSwitchClassic(): void;
};

export function HallEventView(props: HallProps) {
  const auth = useModel(props.runtime.TronoAuth);
  const account = auth.user || auth.guest;
  if (!account) return null;
  return <HallChoice key={account.id} {...props} accountId={account.id} name={account.nickname} />;
}

function HallChoice({
  accountId,
  name,
  ...props
}: HallProps & { accountId: string; name: string }) {
  const key = 'mn.court.330.enabled.' + accountId;
  const [enabled, setEnabled] = useState(() => courtEnabled(accountId));
  function choose(value: boolean) {
    setEnabled(value);
    try {
      localStorage.setItem(key, value ? '1' : '0');
    } catch {}
  }
  if (enabled)
    return <CourtView {...props} accountId={accountId} name={name} back={() => choose(false)} />;
  return <OriginalHall {...props} openCourt={() => choose(true)} />;
}

function OriginalHall({
  runtime,
  catalog,
  onSwitchClassic,
  openCourt,
}: HallProps & { openCourt(): void }) {
  const auth = useModel(runtime.TronoAuth);
  const channels = useModel(runtime.TronoChannels);
  const callStage = useModel(runtime.TronoCallStage);
  const toolbar = useModel(runtime.TronoCallToolbar);
  const community = useModel(runtime.TronoCommunity);
  const network = useModel(runtime.TronoNetwork);

  const account = auth.user || auth.guest;
  const selfAccountId = account?.id ?? 'guest-local';
  const selfName = account?.nickname ?? 'Membro';

  const defaultVoiceChannelId = useMemo(() => {
    const list = channels.channels ?? [];
    const geral = list.find((c) => c.id === 'chat-livre');
    if (geral) return geral.id;
    const voiceCapable = list.find((c) => c.type === 'voice' || c.type === 'mixed');
    return voiceCapable?.id ?? 'chat-livre';
  }, [channels.channels]);

  const [avatar, setAvatar] = useState<HallAvatarConfig>(() => loadSavedHallAvatar(selfAccountId));
  const gamesDialog = useRef<HTMLDialogElement>(null);
  const [gamesOpen, setGamesOpen] = useState(false);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [freeCamera, setFreeCamera] = useState(false);
  const [engineMode, setEngineMode] = useState<'hybrid-3d' | 'canvas-2d'>('hybrid-3d');
  const [drawer, setDrawer] = useState<'chat' | 'members' | null>(null);
  const [activeTvSlot, setActiveTvSlot] = useState<number | null>(null);
  const [nearby, setNearby] = useState<HallInteractable | null>(null);
  const [poseRevision, setPoseRevision] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [hudTableTier, setHudTableTier] = useState<TableTier>(4);
  const [hudOccupants, setHudOccupants] = useState(0);
  const [selfSeatedUi, setSelfSeatedUi] = useState(false);
  const [cameraBubbles, setCameraBubbles] = useState<readonly CameraBubbleOverlay[]>([]);

  useEffect(() => {
    setAvatar(loadSavedHallAvatar(selfAccountId));
  }, [selfAccountId]);

  // Auto-start guided spotlight tour once after updating (waiting for welcome intro & dimensional cinematic)
  useEffect(() => {
    if (readHallTourSeen()) return;
    let cancelled = false;
    let timer = 0;
    const check = () => {
      if (cancelled || readHallTourSeen()) return;
      const welcomeActive = document.querySelector('[data-welcome-intro]');
      const cinematicActive = document.querySelector('[data-hall-cinematic="true"]');
      if (welcomeActive || cinematicActive) {
        timer = window.setTimeout(check, 400);
        return;
      }
      setTourOpen(true);
    };
    timer = window.setTimeout(check, 650);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const roomCacheRef = useRef<HTMLCanvasElement | null>(null);
  const hybridEngineRef = useRef<HybridHallEngine | null>(null);
  const freeCameraRef = useRef(false);
  freeCameraRef.current = freeCamera;
  const orbitDragRef = useRef<{ dragging: boolean; x: number; y: number }>({
    dragging: false,
    x: 0,
    y: 0,
  });
  const keysRef = useRef<Record<string, boolean>>({});
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverTvRef = useRef<number | null>(null);
  const cameraXRef = useRef(0);
  const timeRef = useRef(0);
  const clickRippleRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const lastHallSentAtRef = useRef(0);
  const voiceActionPendingRef = useRef(false);
  const walkingInCallRef = useRef(false);

  const tableRef = useRef<{
    tier: TableTier;
    currentW: number;
    targetW: number;
    expandFlash: number;
    seats: Record<number, string>;
  }>({
    tier: 4,
    currentW: TABLE_TIER_SPEC[4].w,
    targetW: TABLE_TIER_SPEC[4].w,
    expandFlash: 0,
    seats: {},
  });

  const playerRef = useRef<LocalPlayerSim>({
    x: 650,
    y: 668,
    facingX: 0,
    facingY: -1,
    state: 'free',
    seatIdx: null,
    stateTimer: 0,
    chairPull: 0,
    walkPhase: 0,
    leaveCooldown: 0,
    targetPoint: null,
    blinkTimer: 2.2,
  });

  const remotesRef = useRef<Map<string, RemoteHallSim>>(new Map());
  const embersRef = useRef<HallParticle[]>(
    Array.from({ length: 16 }, () => ({
      x: 650 + (Math.random() * 74 - 37),
      y: WALL_Y - 8 - Math.random() * 40,
      vx: (Math.random() - 0.5) * 12,
      vy: 16 + Math.random() * 22,
      life: Math.random(),
    })),
  );
  const fireworksRef = useRef<HallParticle[]>([]);
  const fireworkCooldownRef = useRef(1.8);

  const voicePresenceRoster = useMemo(() => {
    const out: { id: string; name: string; presenceStatus?: 'online' | 'away' | 'dnd' }[] = [];
    for (const m of community.presence?.members ?? []) {
      if (m.inVoice) {
        out.push({ id: m.id, name: m.name, presenceStatus: m.presenceStatus });
      }
    }
    return out;
  }, [community.presence]);

  // Latest React snapshots kept in refs for the 30fps Canvas loop
  const latestRef = useRef({
    callStage,
    avatar,
    selfAccountId,
    selfName,
    clientId: network.clientId,
    defaultVoiceChannelId,
    communityMembers: community.presence?.members ?? [],
    voicePresenceRoster,
  });
  latestRef.current = {
    callStage,
    avatar,
    selfAccountId,
    selfName,
    clientId: network.clientId,
    defaultVoiceChannelId,
    communityMembers: community.presence?.members ?? [],
    voicePresenceRoster,
  };

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const wasMoving = useRef(false);
  const broadcastHallState = useCallback(
    (force = false) => {
      const now = performance.now();
      if (!force && now - lastHallSentAtRef.current < 85) return;
      lastHallSentAtRef.current = now;
      const p = playerRef.current;
      runtime.TronoNetwork.sendHallState({
        x: Math.round(p.x),
        y: Math.round(p.y),
        facingX: p.facingX,
        facingY: p.facingY,
        seated: p.state === 'seated' || p.state === 'sitting-in',
        seatIdx: p.seatIdx,
        avatar: latestRef.current.avatar,
      });
    },
    [runtime],
  );

  // Connect / disconnect real voice room when entering/leaving the wooden table zone
  const connectTableVoice = useCallback(async () => {
    if (
      voiceActionPendingRef.current ||
      runtime.TronoSocial.voiceJoined ||
      runtime.TronoSocial.voiceJoining
    ) {
      return;
    }
    voiceActionPendingRef.current = true;
    try {
      runtime.TronoSocial.primeVoiceGesture();
      const channelId = latestRef.current.defaultVoiceChannelId;
      const currentScreen = runtime.TronoPortal.getSnapshot().screen;
      if (currentScreen !== 'chatOnlyScreen') {
        const entered = await runtime.TronoCommunityNavigation.enter({
          channelId,
          textOnly: false,
        });
        if (entered && !runtime.TronoSocial.voiceJoined) {
          await runtime.TronoChatHub.switchChannel(channelId, { connectVoice: true });
        }
      } else {
        await runtime.TronoChatHub.switchChannel(channelId, { connectVoice: true });
      }
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Não foi possível conectar na sala de voz.',
      );
    } finally {
      voiceActionPendingRef.current = false;
    }
  }, [runtime, showToast]);

  const disconnectTableVoice = useCallback(async () => {
    if (voiceActionPendingRef.current) return;
    if (!runtime.TronoSocial.voiceJoined && !runtime.TronoSocial.voiceJoining) return;
    voiceActionPendingRef.current = true;
    try {
      await runtime.TronoCallToolbar.activate('joinVoiceBtn');
    } catch {
      // Ignore transient disconnect errors
    } finally {
      voiceActionPendingRef.current = false;
    }
  }, [runtime]);

  const assignEntitySeat = useCallback((entityKey: string, x: number, y: number): number | null => {
    const tbl = tableRef.current;
    // Already seated?
    for (const [k, v] of Object.entries(tbl.seats)) {
      if (v === entityKey) return Number(k);
    }
    const currentCount = Object.keys(tbl.seats).length;
    const targetTier = neededTableTier(currentCount + 1);
    if (targetTier > tbl.tier) {
      tbl.seats = remapSeatsForTier(tbl.seats, tbl.tier, targetTier);
      tbl.tier = targetTier;
      tbl.targetW = TABLE_TIER_SPEC[targetTier].w;
      tbl.expandFlash = 1.0;
    }
    let bestSeat: number | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < tbl.tier; i++) {
      if (tbl.seats[i]) continue;
      const g = getMainSeatGeometry(i, tbl.tier);
      const d = Math.hypot(x - g.x, y - g.approachY);
      if (d < bestDist) {
        bestDist = d;
        bestSeat = i;
      }
    }
    if (bestSeat === null) return null;
    tbl.seats[bestSeat] = entityKey;
    return bestSeat;
  }, []);

  const releaseEntitySeat = useCallback((entityKey: string) => {
    const tbl = tableRef.current;
    let removed = false;
    for (const [k, v] of Object.entries(tbl.seats)) {
      if (v === entityKey) {
        delete tbl.seats[Number(k)];
        removed = true;
      }
    }
    if (!removed) return;
    const remaining = Object.keys(tbl.seats).length;
    const smaller = neededTableTier(remaining);
    if (smaller < tbl.tier) {
      tbl.seats = remapSeatsForTier(tbl.seats, tbl.tier, smaller);
      tbl.tier = smaller;
      tbl.targetW = TABLE_TIER_SPEC[smaller].w;
    }
  }, []);

  const standUpSelf = useCallback(
    (disconnectVoice = true) => {
      const p = playerRef.current;
      if (disconnectVoice) {
        walkingInCallRef.current = false;
        void disconnectTableVoice();
      } else {
        walkingInCallRef.current = true;
      }
      if (p.state !== 'seated' && p.state !== 'sitting-in') {
        if (disconnectVoice) {
          releaseEntitySeat(latestRef.current.selfAccountId);
          p.seatIdx = null;
          p.leaveCooldown = 1.1;
          setSelfSeatedUi(false);
          setHudTableTier(tableRef.current.tier);
          setHudOccupants(Object.keys(tableRef.current.seats).length);
          broadcastHallState(true);
        }
        return;
      }
      p.state = 'standing-up';
      p.stateTimer = 0;
    },
    [disconnectTableVoice, releaseEntitySeat, broadcastHallState],
  );

  // Sync incoming multiplayer Hall WebSocket messages
  useEffect(() => {
    const applyMember = (raw: unknown) => {
      if (!raw || typeof raw !== 'object') return;
      const m = raw as Partial<HallPresenceMember>;
      if (typeof m.clientId !== 'string' || m.clientId === latestRef.current.clientId) return;
      if (typeof m.accountId !== 'string' || m.accountId === latestRef.current.selfAccountId)
        return;
      const existing = remotesRef.current.get(m.clientId);
      if (!existing || existing.seated !== (m.seated === true)) setPoseRevision((n) => n + 1);
      const avatarClean = sanitizeHallAvatar(m.avatar);
      if (existing) {
        existing.name = typeof m.name === 'string' ? m.name : existing.name;
        existing.targetX = typeof m.x === 'number' ? m.x : existing.targetX;
        existing.targetY = typeof m.y === 'number' ? m.y : existing.targetY;
        existing.facingX = typeof m.facingX === 'number' ? m.facingX : existing.facingX;
        existing.facingY = typeof m.facingY === 'number' ? m.facingY : existing.facingY;
        existing.seated = m.seated === true;
        existing.avatar = avatarClean;
      } else {
        const startX = typeof m.x === 'number' ? m.x : 650;
        const startY = typeof m.y === 'number' ? m.y : 660;
        remotesRef.current.set(m.clientId, {
          clientId: m.clientId,
          accountId: m.accountId,
          name: typeof m.name === 'string' ? m.name : 'Membro',
          x: startX,
          y: startY,
          targetX: startX,
          targetY: startY,
          facingX: typeof m.facingX === 'number' ? m.facingX : 0,
          facingY: typeof m.facingY === 'number' ? m.facingY : -1,
          seated: m.seated === true,
          seatIdx: null,
          chairPull: 0,
          walkPhase: 0,
          avatar: avatarClean,
        });
      }
    };

    const unsubscribe = runtime.TronoNetwork.onMessage((message) => {
      if (message.type === 'hall-snapshot' && Array.isArray(message.members)) {
        const live = new Set(message.members.map((m) => m?.clientId));
        for (const id of remotesRef.current.keys())
          if (!live.has(id)) remotesRef.current.delete(id);
        setPoseRevision((n) => n + 1);
        for (const m of message.members) applyMember(m);
      } else if (message.type === 'hall-update') {
        applyMember(message.member);
      } else if (message.type === 'hall-leave' && typeof message.clientId === 'string') {
        const removed = remotesRef.current.get(message.clientId);
        if (removed) {
          releaseEntitySeat(removed.accountId);
          remotesRef.current.delete(message.clientId);
          setPoseRevision((n) => n + 1);
        }
      }
    });

    if (runtime.TronoNetwork.connected) {
      runtime.TronoNetwork.requestHallSnapshot();
      broadcastHallState(true);
    }
    return () => {
      unsubscribe();
      if (runtime.TronoNetwork.connected) runtime.TronoNetwork.sendHallState({ leaveHall: true });
    };
  }, [runtime, network.connected, broadcastHallState, releaseEntitySeat]);

  // If user is already in voice call on mount (e.g., returning from a game or classic mode), auto-seat them
  // unless they intentionally stood up to walk around the hall while staying in call.
  useEffect(() => {
    const p = playerRef.current;
    if (
      callStage.joined &&
      p.state === 'free' &&
      p.leaveCooldown <= 0 &&
      !walkingInCallRef.current
    ) {
      const seat = assignEntitySeat(selfAccountId, p.x, p.y);
      if (seat !== null) {
        const geom = getMainSeatGeometry(seat, tableRef.current.tier);
        p.seatIdx = seat;
        p.state = 'seated';
        p.x = geom.x;
        p.y = geom.seatedY;
        p.facingX = geom.facingX;
        p.facingY = geom.facingY;
        setSelfSeatedUi(true);
        broadcastHallState(true);
      }
    } else if (
      !callStage.joined &&
      !runtime.TronoSocial.voiceJoining &&
      !voiceActionPendingRef.current
    ) {
      walkingInCallRef.current = false;
      if (p.state === 'seated') {
        standUpSelf(false);
        walkingInCallRef.current = false;
      }
    }
  }, [callStage.joined, runtime, selfAccountId, assignEntitySeat, broadcastHallState, standUpSelf]);

  // Reconcile seats for remote voice participants (both live callStage AND community voice presence before joining!)
  useEffect(() => {
    const peers = new Map(
      Array.from(remotesRef.current.values(), (peer) => [peer.accountId, peer]),
    );
    const activeVoiceKeys = new Set<string>();
    const p = playerRef.current;
    if (p.seatIdx !== null || (callStage.joined && !walkingInCallRef.current)) {
      activeVoiceKeys.add(selfAccountId);
    }

    for (const participant of callStage.participants) {
      if (participant.self) continue;
      const key = participant.accountId || participant.id;
      if (peers.get(key)?.seated === false) continue;
      activeVoiceKeys.add(key);
      const remote = peers.get(key);
      assignEntitySeat(
        key,
        remote?.targetX ?? MAIN_TABLE_DEFAULTS.cx,
        remote?.targetY ?? MAIN_TABLE_DEFAULTS.cy + 110,
      );
    }

    // Show who is already seated at the table even before the local user enters the voice room!
    for (const member of voicePresenceRoster) {
      if (member.id === selfAccountId) continue;
      if (peers.get(member.id)?.seated === false) continue;
      activeVoiceKeys.add(member.id);
      const remote = peers.get(member.id);
      assignEntitySeat(
        member.id,
        remote?.targetX ?? MAIN_TABLE_DEFAULTS.cx,
        remote?.targetY ?? MAIN_TABLE_DEFAULTS.cy + 110,
      );
    }

    // Release seats of anyone no longer in voice (and not self currently walking to sit)
    const tbl = tableRef.current;
    for (const entityKey of Object.values(tbl.seats)) {
      if (entityKey === selfAccountId && p.state !== 'free') continue;
      if (!activeVoiceKeys.has(entityKey)) {
        releaseEntitySeat(entityKey);
      }
    }

    // Keep player seatIdx synced if remap moved their slot
    if (p.seatIdx !== null) {
      const found = Object.entries(tbl.seats).find(([, v]) => v === selfAccountId);
      if (found) p.seatIdx = Number(found[0]);
    }

    setHudTableTier(tbl.tier);
    setHudOccupants(Object.keys(tbl.seats).length);
  }, [
    poseRevision,
    callStage.participants,
    callStage.joined,
    voicePresenceRoster,
    selfAccountId,
    assignEntitySeat,
    releaseEntitySeat,
  ]);

  // Close TV viewer if active stream ends
  useEffect(() => {
    if (activeTvSlot !== null && !callStage.screens[activeTvSlot]) {
      setActiveTvSlot(null);
    }
  }, [activeTvSlot, callStage.screens]);

  const activateInteractable = useCallback(
    (obj: HallInteractable) => {
      if (obj.kind === 'avatar') {
        setAvatarModalOpen(true);
      } else if (obj.kind === 'settings') {
        runtime.TronoCallSettings.open('audio');
      } else if (obj.kind === 'chat') {
        setDrawer('chat');
      }
    },
    [runtime],
  );

  const openTvSlot = useCallback(
    (slotId: number) => {
      const person = latestRef.current.callStage.screens[slotId];
      if (!person) {
        showToast(
          `TV ${slotId + 1} livre — sente-se à mesa e clique em "Transmitir TV" para compartilhar sua tela.`,
        );
        return;
      }
      if (!person.watching) {
        void runtime.TronoCallStage.toggleScreen(person.id);
      }
      setActiveTvSlot(slotId);
    },
    [runtime, showToast],
  );

  // Keyboard navigation (WASD / Arrows / E to interact / Escape — NO Push-to-Talk override!)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const isInput =
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.getAttribute('contenteditable') === 'true');
      if (isInput || avatarModalOpen || gamesDialog.current?.open || tourOpen) return;

      keysRef.current[event.code] = true;
      if (event.code === 'KeyE' && nearby) {
        event.preventDefault();
        activateInteractable(nearby);
      }
      if (event.code === 'Escape' && drawer) {
        setDrawer(null);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      keysRef.current[event.code] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [avatarModalOpen, tourOpen, nearby, drawer, activateInteractable]);

  // Main lightweight adaptive loop (0 FPS hidden/background, ~6 FPS idle, 30 FPS active!)
  // Three.js room and articulated characters, with a compatibility path for software WebGL.
  useEffect(() => {
    const mountCanvas = canvasRef.current;
    if (mountCanvas && !hybridEngineRef.current) {
      const hybrid = createHybridHallEngine(mountCanvas);
      if (hybrid) {
        hybridEngineRef.current = hybrid;
        setEngineMode('hybrid-3d');
      } else {
        if (!roomCacheRef.current) roomCacheRef.current = buildHallStaticCache();
        setEngineMode('canvas-2d');
      }
    }
    let raf = 0;
    let lastTs = performance.now();
    let lastDrawTs = 0;
    let lastUiSyncTs = 0;

    const tick = (ts: number) => {
      const isBackground =
        document.hidden || document.documentElement.dataset.appBackground === 'true';
      if (isBackground) {
        lastTs = ts;
        raf = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const p = playerRef.current;
      const tbl = tableRef.current;
      const snap = latestRef.current;
      const keys = keysRef.current;
      timeRef.current += dt;

      // Smooth table width interpolation
      const widthDelta = Math.abs(tbl.targetW - tbl.currentW);
      tbl.currentW += (tbl.targetW - tbl.currentW) * Math.min(1, dt * 6.5);
      if (tbl.expandFlash > 0) tbl.expandFlash = Math.max(0, tbl.expandFlash - dt * 1.1);

      // Embers & New Year fireworks
      for (const e of embersRef.current) {
        e.y -= e.vy * dt;
        e.x += (e.vx + Math.sin(timeRef.current * 5 + e.y) * 7) * dt;
        e.life -= dt * 0.72;
        if (e.life <= 0) {
          e.x = 650 + (Math.random() * 70 - 35);
          e.y = WALL_Y - 8;
          e.life = 0.75 + Math.random() * 0.45;
        }
      }
      fireworkCooldownRef.current -= dt;
      if (fireworkCooldownRef.current <= 0 && !hallDaylight(new Date().getHours())) {
        fireworkCooldownRef.current = 4.6 + Math.random() * 3.5;
        const wx = Math.random() > 0.5 ? 360 : 940;
        const color = Math.random() > 0.45 ? '#fde047' : '#4ade80';
        for (let k = 0; k < 10; k++) {
          const ang = (Math.PI * 2 * k) / 10;
          fireworksRef.current.push({
            x: wx,
            y: 92,
            vx: Math.cos(ang) * 20,
            vy: Math.sin(ang) * 20,
            life: 0.95,
            color,
          });
        }
      }
      for (let i = fireworksRef.current.length - 1; i >= 0; i--) {
        const fw = fireworksRef.current[i]!;
        fw.x += fw.vx * dt;
        fw.y += fw.vy * dt;
        fw.life -= dt * 1.1;
        if (fw.life <= 0) fireworksRef.current.splice(i, 1);
      }

      if (clickRippleRef.current) {
        clickRippleRef.current.t += dt;
        if (clickRippleRef.current.t > 0.7) clickRippleRef.current = null;
      }

      // Player movement & state machine
      if (p.leaveCooldown > 0) p.leaveCooldown -= dt;
      p.blinkTimer -= dt;
      if (p.blinkTimer < -0.14) p.blinkTimer = 2.4 + Math.random() * 3.2;

      let selfMoved = false;
      const speed = 245;

      if (p.state === 'free') {
        let dx = 0;
        let dy = 0;
        if (keys.KeyW || keys.ArrowUp) dy -= 1;
        if (keys.KeyS || keys.ArrowDown) dy += 1;
        if (keys.KeyA || keys.ArrowLeft) dx -= 1;
        if (keys.KeyD || keys.ArrowRight) dx += 1;

        if (dx !== 0 || dy !== 0) {
          p.targetPoint = null;
          const len = Math.hypot(dx, dy);
          dx /= len;
          dy /= len;
          const next = clampHallPosition(
            p.x,
            p.y,
            p.x + dx * speed * dt,
            p.y + dy * speed * dt,
            tbl.currentW,
          );
          p.x = next.x;
          p.y = next.y;
          p.facingX = dx;
          p.facingY = dy;
          p.walkPhase += dt * 11;
          selfMoved = true;
        } else if (p.targetPoint) {
          const { x: destX, y: destY } = p.targetPoint;
          const tdx = destX - p.x;
          const tdy = destY - p.y;
          const dist = Math.hypot(tdx, tdy);
          if (dist < 10) {
            p.targetPoint = null;
          } else if (dist > 0.5) {
            const step = Math.min(dist, speed * dt);
            const vx = (tdx / dist) * step;
            const vy = (tdy / dist) * step;
            let next = clampHallPosition(p.x, p.y, p.x + vx, p.y + vy, tbl.currentW);
            if (Math.hypot(next.x - p.x, next.y - p.y) < step * 0.25) {
              const tryX = clampHallPosition(
                p.x,
                p.y,
                p.x + Math.sign(vx) * step,
                p.y,
                tbl.currentW,
              );
              const tryY = clampHallPosition(
                p.x,
                p.y,
                p.x,
                p.y + Math.sign(vy) * step,
                tbl.currentW,
              );
              next =
                Math.hypot(tryX.x - p.x, tryX.y - p.y) >= Math.hypot(tryY.x - p.x, tryY.y - p.y)
                  ? tryX
                  : tryY;
            }
            p.x = next.x;
            p.y = next.y;
            p.facingX = tdx / dist;
            p.facingY = tdy / dist;
            p.walkPhase += dt * 11;
            selfMoved = true;
          }
        }

        // Entering main wooden table proximity zone -> connect real voice call & pull chair!
        // Skip auto-seating if user explicitly clicked a destination outside the table zone.
        const walkingOutOfTable =
          (walkingInCallRef.current && !p.targetPoint) ||
          (p.targetPoint !== null &&
            !isInsideMainTableZone(p.targetPoint.x, p.targetPoint.y, tbl.currentW));
        if (
          !walkingOutOfTable &&
          p.leaveCooldown <= 0 &&
          isInsideMainTableZone(p.x, p.y, tbl.currentW)
        ) {
          const seat = assignEntitySeat(
            snap.selfAccountId,
            p.targetPoint?.x ?? p.x,
            p.targetPoint?.y ?? p.y,
          );
          if (seat !== null) {
            walkingInCallRef.current = false;
            p.seatIdx = seat;
            p.state = 'approaching-chair';
            p.stateTimer = 0;
            p.chairPull = 0;
            p.targetPoint = null;
            if (!snap.callStage.joined) {
              void connectTableVoice();
              showToast('Entrou na mesa — puxando uma cadeira e conectando voz...');
            }
            setHudTableTier(tbl.tier);
            setHudOccupants(Object.keys(tbl.seats).length);
          }
        }
      } else if (p.state === 'seated') {
        if (
          keys.KeyW ||
          keys.ArrowUp ||
          keys.KeyS ||
          keys.ArrowDown ||
          keys.KeyA ||
          keys.ArrowLeft ||
          keys.KeyD ||
          keys.ArrowRight
        ) {
          // Walking away from the chair keeps the voice call connected — only "Levantar" leaves the call.
          standUpSelf(false);
        } else if (p.seatIdx !== null) {
          const g = getMainSeatGeometry(p.seatIdx, tbl.tier);
          p.x += (g.x - p.x) * Math.min(1, dt * 8);
          p.y += (g.seatedY - p.y) * Math.min(1, dt * 8);
          p.facingX = g.facingX;
          p.facingY = g.facingY;
        }
      } else if (p.state === 'approaching-chair' && p.seatIdx !== null) {
        const g = getMainSeatGeometry(p.seatIdx, tbl.tier);
        let destX = g.x;
        let destY = g.approachY;
        if (g.isBack && p.y > MAIN_TABLE_DEFAULTS.cy + 10) {
          const table =
            hallTables(tbl.currentW).find((t) => Math.abs(g.x - t.x) < t.width / 2) ??
            hallTables(tbl.currentW)[0];
          destX = table.x + (p.x >= table.x ? 1 : -1) * (table.width / 2 + 40);
          destY = MAIN_TABLE_DEFAULTS.cy - 28;
        }
        const dx = destX - p.x;
        const dy = destY - p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 7) {
          if (destX === g.x && destY === g.approachY) {
            p.x = g.x;
            p.y = g.approachY;
            p.facingX = g.facingX;
            p.facingY = g.facingY;
            p.state = 'pulling-chair';
            p.stateTimer = 0;
          }
        } else {
          const step = Math.min(dist, speed * dt);
          p.x += (dx / dist) * step;
          p.y += (dy / dist) * step;
          p.facingX = dx / dist;
          p.facingY = dy / dist;
          p.walkPhase += dt * 11;
          selfMoved = true;
        }
      } else if (p.state === 'pulling-chair') {
        p.stateTimer += dt;
        p.chairPull = Math.min(1, p.stateTimer / 0.34);
        selfMoved = true;
        if (p.stateTimer >= 0.38) {
          p.state = 'sitting-in';
          p.stateTimer = 0;
        }
      } else if (p.state === 'sitting-in' && p.seatIdx !== null) {
        const g = getMainSeatGeometry(p.seatIdx, tbl.tier);
        p.stateTimer += dt;
        const t = Math.min(1, p.stateTimer / 0.38);
        const ease = 1 - Math.pow(1 - t, 3);
        p.x = g.x;
        p.y = g.approachY + (g.seatedY - g.approachY) * ease;
        p.chairPull = 1 - ease;
        p.facingX = g.facingX;
        p.facingY = g.facingY;
        selfMoved = true;
        if (t >= 1) {
          p.state = 'seated';
          p.chairPull = 0;
          p.x = g.x;
          p.y = g.seatedY;
          setSelfSeatedUi(true);
          broadcastHallState(true);
        }
      } else if (p.state === 'standing-up' && p.seatIdx !== null) {
        const g = getMainSeatGeometry(p.seatIdx, tbl.tier);
        p.stateTimer += dt;
        const t = Math.min(1, p.stateTimer / 0.34);
        p.chairPull = Math.sin(t * Math.PI);
        p.y = g.seatedY + ((g.isBack ? g.approachY - 36 : g.approachY + 36) - g.seatedY) * t;
        selfMoved = true;
        if (t >= 1) {
          releaseEntitySeat(snap.selfAccountId);
          p.seatIdx = null;
          p.chairPull = 0;
          p.leaveCooldown = 1.1;
          p.state = 'free';
          setSelfSeatedUi(false);
          setHudTableTier(tbl.tier);
          setHudOccupants(Object.keys(tbl.seats).length);
          broadcastHallState(true);
        }
      }

      if (selfMoved || wasMoving.current) broadcastHallState(!selfMoved);
      wasMoving.current = selfMoved;

      // Interpolate remote hall peers
      let anyRemoteMoving = false;
      for (const rem of remotesRef.current.values()) {
        const dist = Math.hypot(rem.targetX - rem.x, rem.targetY - rem.y);
        if (dist <= 1.5) {
          rem.x = rem.targetX;
          rem.y = rem.targetY;
        } else {
          rem.x += (rem.targetX - rem.x) * Math.min(1, dt * 10);
          rem.y += (rem.targetY - rem.y) * Math.min(1, dt * 10);
          rem.walkPhase += dt * 11;
          anyRemoteMoving = true;
        }
      }

      // Build RenderableCharacters merging Self + Real Voice Participants + Remote Hall Peers + Pre-join Table Presence
      const selfVoice = snap.callStage.participants.find((part) => part.self);
      const voiceByAccount = new Map(
        snap.callStage.participants
          .filter((part) => !part.self)
          .map((part) => [part.accountId || part.id, part]),
      );
      const presenceByAccount = new Map(snap.communityMembers.map((m) => [m.id, m]));
      const selfPresence = presenceByAccount.get(snap.selfAccountId);

      const renderChars: RenderableCharacter[] = [
        {
          id: snap.selfAccountId,
          name: snap.selfName,
          isSelf: true,
          x: p.x,
          y: p.y,
          facingX: p.facingX,
          facingY: p.facingY,
          seated: p.state === 'seated' || p.state === 'sitting-in',
          seatIdx: p.seatIdx,
          chairPull: p.chairPull,
          speaking: Boolean(selfVoice?.speaking),
          muted: Boolean(selfVoice?.muted),
          deafened: Boolean(selfVoice?.deafened),
          afk: selfPresence?.presenceStatus === 'away',
          walking: selfMoved && (p.state === 'free' || p.state === 'approaching-chair'),
          walkPhase: p.walkPhase,
          blinkClosed: p.blinkTimer < 0,
          avatar: snap.avatar,
          bubble: null,
        },
      ];

      const renderedAccounts = new Set<string>([snap.selfAccountId]);

      // Remote peers who sent hall-state
      for (const rem of remotesRef.current.values()) {
        if (renderedAccounts.has(rem.accountId)) continue;
        renderedAccounts.add(rem.accountId);
        const voicePeer = voiceByAccount.get(rem.accountId);
        const presencePeer = presenceByAccount.get(rem.accountId);
        const seatEntry = Object.entries(tbl.seats).find(([, v]) => v === rem.accountId);
        const seatIdx = rem.seated && seatEntry ? Number(seatEntry[0]) : null;
        let rx = rem.x;
        let ry = rem.y;
        let fx = rem.facingX;
        let fy = rem.facingY;
        if (seatIdx !== null) {
          const g = getMainSeatGeometry(seatIdx, tbl.tier);
          rx = g.x;
          ry = g.seatedY;
          fx = g.facingX;
          fy = g.facingY;
        }
        renderChars.push({
          id: rem.accountId,
          name: voicePeer?.name || rem.name,
          isSelf: false,
          x: rx,
          y: ry,
          facingX: fx,
          facingY: fy,
          seated: seatIdx !== null,
          seatIdx,
          chairPull: rem.chairPull,
          speaking: Boolean(voicePeer?.speaking),
          muted: Boolean(voicePeer?.muted),
          deafened: Boolean(voicePeer?.deafened),
          afk: presencePeer?.presenceStatus === 'away',
          walking: seatIdx === null && Math.hypot(rem.targetX - rem.x, rem.targetY - rem.y) > 2,
          walkPhase: rem.walkPhase,
          blinkClosed: false,
          avatar: rem.avatar,
          bubble: null,
        });
      }

      // Voice-only peers (e.g. Android users, Classic-mode users, or Bots!) automatically seated at the table
      for (const [accKey, voicePeer] of voiceByAccount.entries()) {
        if (renderedAccounts.has(accKey)) continue;
        renderedAccounts.add(accKey);
        const seatEntry = Object.entries(tbl.seats).find(([, v]) => v === accKey);
        const seatIdx = seatEntry ? Number(seatEntry[0]) : null;
        if (seatIdx === null) continue;
        const presencePeer = presenceByAccount.get(accKey);
        const g = getMainSeatGeometry(seatIdx, tbl.tier);
        renderChars.push({
          id: accKey,
          name: voicePeer.name,
          isSelf: false,
          x: g.x,
          y: g.seatedY,
          facingX: g.facingX,
          facingY: g.facingY,
          seated: true,
          seatIdx,
          chairPull: 0,
          speaking: Boolean(voicePeer.speaking),
          muted: Boolean(voicePeer.muted),
          deafened: Boolean(voicePeer.deafened),
          afk: presencePeer?.presenceStatus === 'away',
          walking: false,
          walkPhase: 0,
          blinkClosed: false,
          avatar: defaultAvatarForId(accKey),
          bubble: null,
        });
      }

      // Pre-join table occupants (visible seated at the table even before local user joins voice!)
      for (const member of snap.voicePresenceRoster) {
        if (renderedAccounts.has(member.id)) continue;
        renderedAccounts.add(member.id);
        const seatEntry = Object.entries(tbl.seats).find(([, v]) => v === member.id);
        const seatIdx = seatEntry ? Number(seatEntry[0]) : null;
        if (seatIdx === null) continue;
        const g = getMainSeatGeometry(seatIdx, tbl.tier);
        renderChars.push({
          id: member.id,
          name: member.name,
          isSelf: false,
          x: g.x,
          y: g.seatedY,
          facingX: g.facingX,
          facingY: g.facingY,
          seated: true,
          seatIdx,
          chairPull: 0,
          speaking: false,
          muted: false,
          deafened: false,
          afk: member.presenceStatus === 'away',
          walking: false,
          walkPhase: 0,
          blinkClosed: false,
          avatar: defaultAvatarForId(member.id),
          bubble: null,
        });
      }

      const anySpeaking = renderChars.some((c) => c.speaking && !c.muted && !c.deafened);
      const anySleeping = renderChars.some((c) => c.deafened || c.afk);
      const activeMotion =
        selfMoved ||
        anyRemoteMoving ||
        anySpeaking ||
        anySleeping ||
        widthDelta > 0.5 ||
        Boolean(clickRippleRef.current) ||
        fireworksRef.current.length > 0;

      // Adaptive FPS: 30 FPS when active, ~6 FPS when idle (CPU/GPU conservation!)
      const frameBudgetMs = activeMotion || freeCameraRef.current ? 33 : 160;
      if (ts - lastDrawTs >= frameBudgetMs) {
        lastDrawTs = ts;
        const canvas = canvasRef.current;
        if (canvas) {
          const w = canvas.clientWidth;
          const h = canvas.clientHeight;
          if (w > 0 && h > 0) {
            const tvs: RenderableTvSlot[] = HALL_TV_SLOTS.map((slot) => {
              const screenOwner = snap.callStage.screens[slot.id];
              return {
                ...slot,
                participantId: screenOwner?.id ?? null,
                ownerName: screenOwner?.name ?? null,
                watching: Boolean(screenOwner?.watching),
              };
            });

            const sceneFrame = {
              roomCache: roomCacheRef.current as HTMLCanvasElement,
              cameraX: cameraXRef.current,
              time: timeRef.current,
              tableTier: tbl.tier,
              tableWidth: tbl.currentW,
              tableExpandFlash: tbl.expandFlash,
              tableOccupants: Object.keys(tbl.seats).length,
              selfSeated: p.seatIdx !== null,
              seats: tbl.seats,
              characters: renderChars,
              tvs,
              hoverTvId: hoverTvRef.current,
              embers: embersRef.current,
              fireworks: fireworksRef.current,
              clickRipple: clickRippleRef.current,
              walkTarget: p.targetPoint,
            };

            let project2DTransform: ReturnType<typeof computeHallTransform> | null = null;
            const hybrid = hybridEngineRef.current;
            if (hybrid) {
              hybrid.render(sceneFrame, w, h, freeCameraRef.current);
            } else if (roomCacheRef.current) {
              const dpr = Math.min(2, window.devicePixelRatio || 1);
              if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
                canvas.width = Math.floor(w * dpr);
                canvas.height = Math.floor(h * dpr);
              }
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.save();
                ctx.scale(dpr, dpr);
                project2DTransform = drawHallScene(ctx, w, h, sceneFrame);
                ctx.restore();
              }
            }

            // Sync lightweight React UI states every ~150ms
            if (ts - lastUiSyncTs > 150) {
              lastUiSyncTs = ts;
              canvas.dataset.walkingPeers = String(
                renderChars.filter((c) => !c.isSelf && c.walking).length,
              );
              let foundNearby: HallInteractable | null = null;
              if (p.state === 'free') {
                for (const obj of HALL_INTERACTABLES) {
                  if (Math.hypot(p.x - obj.x, p.y - obj.y) < obj.radius) {
                    foundNearby = obj;
                    break;
                  }
                }
              }
              setNearby((prev) => (prev?.id === foundNearby?.id ? prev : foundNearby));

              // Project real live camera bubbles over characters
              const nextBubbles: CameraBubbleOverlay[] = [];
              for (const part of snap.callStage.participants) {
                if (!part.camera || part.hiddenCamera || !part.cameraLive || !part.cameraStream) {
                  continue;
                }
                const key = part.self ? snap.selfAccountId : part.accountId || part.id;
                const ch = renderChars.find((c) => c.id === key);
                if (!ch) continue;
                let sx = 0;
                let sy = 0;
                if (hybrid) {
                  const pt = hybrid.projectWorldToScreen(ch.x, ch.y, 2.55, w, h);
                  if (!pt) continue;
                  sx = pt.x;
                  sy = pt.y;
                } else if (project2DTransform) {
                  const headWorldY = ch.y - (82 * ch.avatar.height + 34);
                  sx =
                    (ch.x - cameraXRef.current) * project2DTransform.viewScale +
                    project2DTransform.viewOffsetX;
                  sy = headWorldY * project2DTransform.viewScale + project2DTransform.viewOffsetY;
                } else {
                  continue;
                }
                nextBubbles.push({
                  id: part.id,
                  left: sx,
                  top: sy,
                  speaking: part.speaking,
                  stream: part.cameraStream,
                });
              }
              setCameraBubbles(nextBubbles);
            }
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      hybridEngineRef.current?.dispose();
      hybridEngineRef.current = null;
    };
  }, [
    assignEntitySeat,
    releaseEntitySeat,
    broadcastHallState,
    connectTableVoice,
    standUpSelf,
    showToast,
  ]);

  // Canvas pointer helpers
  const screenToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const transform = computeHallTransform(rect.width, rect.height);
    return {
      x: (clientX - rect.left - transform.viewOffsetX) / transform.viewScale + cameraXRef.current,
      y: (clientY - rect.top - transform.viewOffsetY) / transform.viewScale,
    };
  };

  const handleCanvasPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!freeCameraRef.current || !hybridEngineRef.current) return;
    orbitDragRef.current = { dragging: true, x: event.clientX, y: event.clientY };
  };

  const handleCanvasPointerUp = () => {
    orbitDragRef.current.dragging = false;
  };

  const handleCanvasWheel = (event: React.WheelEvent<HTMLCanvasElement>) => {
    if (!freeCameraRef.current || !hybridEngineRef.current) return;
    hybridEngineRef.current.setOrbitZoom(event.deltaY);
  };

  const handleCanvasMouseMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (freeCameraRef.current && orbitDragRef.current.dragging && hybridEngineRef.current) {
      hybridEngineRef.current.setOrbitDelta(
        event.clientX - orbitDragRef.current.x,
        event.clientY - orbitDragRef.current.y,
      );
      orbitDragRef.current.x = event.clientX;
      orbitDragRef.current.y = event.clientY;
      return;
    }
    if (hybridEngineRef.current) {
      const hit = hybridEngineRef.current.pick(event.clientX, event.clientY);
      hoverTvRef.current = hit?.tvId ?? null;
      return;
    }
    const pt = screenToWorld(event.clientX, event.clientY);
    if (!pt) return;
    let found: number | null = null;
    for (const tv of HALL_TV_SLOTS) {
      if (Math.abs(pt.x - tv.x) <= tv.w / 2 + 4 && Math.abs(pt.y - tv.y) <= tv.h / 2 + 4) {
        found = tv.id;
        break;
      }
    }
    hoverTvRef.current = found;
  };

  const handleCanvasClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (freeCameraRef.current) return;

    let pt: { x: number; y: number } | null = null;
    if (hybridEngineRef.current) {
      const hit = hybridEngineRef.current.pick(event.clientX, event.clientY);
      if (!hit) return;
      if (hit.tvId !== undefined) {
        openTvSlot(hit.tvId);
        return;
      }
      if (hit.interactableId) {
        const obj = HALL_INTERACTABLES.find((o) => o.id === hit.interactableId);
        if (obj) {
          activateInteractable(obj);
          return;
        }
      }
      pt = { x: hit.worldX, y: hit.worldY };
    } else {
      pt = screenToWorld(event.clientX, event.clientY);
      if (!pt) return;

      // 1. Clicked on one of the 3 TVs?
      for (const tv of HALL_TV_SLOTS) {
        if (Math.abs(pt.x - tv.x) <= tv.w / 2 + 6 && Math.abs(pt.y - tv.y) <= tv.h / 2 + 6) {
          openTvSlot(tv.id);
          return;
        }
      }

      // 2. Clicked directly on an interactive station?
      for (const obj of HALL_INTERACTABLES) {
        if (Math.hypot(pt.x - obj.x, pt.y - obj.y) < 64) {
          activateInteractable(obj);
          return;
        }
      }
    }

    if (pt.y < WALL_Y + 12 || pt.y > WORLD_H - 18) return;

    const p = playerRef.current;
    if (p.state === 'seated') {
      const otherTable = hallTables(tableRef.current.currentW).some(
        (table) =>
          Math.abs(pt.x - table.x) < table.width / 2 + 40 &&
          Math.abs(p.x - table.x) > table.width / 2 + 40,
      );
      if (otherTable || !isInsideMainTableZone(pt.x, pt.y, tableRef.current.currentW)) {
        // Walking away from the table keeps the user in the call; only the "Levantar" button disconnects.
        standUpSelf(false);
        p.targetPoint = { x: pt.x, y: pt.y };
        clickRippleRef.current = { x: pt.x, y: pt.y, t: 0 };
      }
      return;
    }

    if (p.state === 'free') {
      p.targetPoint = { x: pt.x, y: pt.y };
      clickRippleRef.current = { x: pt.x, y: pt.y, t: 0 };
    }
  };

  const handleAvatarChange = (next: HallAvatarConfig) => {
    setAvatar(next);
    saveHallAvatar(selfAccountId, next);
    latestRef.current.avatar = next;
    broadcastHallState(true);
  };

  const walkToTable = () => {
    const p = playerRef.current;
    walkingInCallRef.current = false;
    p.targetPoint = { x: MAIN_TABLE_DEFAULTS.cx, y: MAIN_TABLE_DEFAULTS.cy + 115 };
  };

  const speakingCount = callStage.participants.filter(
    (p) => p.speaking && !p.muted && !p.deafened,
  ).length;
  const onlineMembers = (community.presence?.members ?? []).filter((m) => m.online);
  const tablePreviewNames = voicePresenceRoster
    .filter((m) => m.id !== selfAccountId)
    .map((m) => m.name);

  return (
    <section
      className={styles.root}
      aria-label="Salão Medieval 2027"
      data-hall-event-root="true"
      data-hall-engine={engineMode}
      data-hall-room="main"
      data-hall-seated={String(selfSeatedUi)}
      data-hall-in-call={String(callStage.joined)}
      data-hall-table-tier={String(hudTableTier)}
      data-hall-table-occupants={String(hudOccupants)}
      data-hall-speaking-count={String(speakingCount)}
      data-hall-live-screens={String(callStage.screens.length)}
    >
      <canvas
        key={engineMode}
        ref={canvasRef}
        className={styles.canvas}
        data-hall-canvas
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
        onPointerLeave={handleCanvasPointerUp}
        onWheel={handleCanvasWheel}
        onMouseMove={handleCanvasMouseMove}
        onClick={handleCanvasClick}
      />

      <dialog
        aria-label="Biblioteca de jogos"
        className={styles.gamesDialog}
        ref={gamesDialog}
        onClose={() => setGamesOpen(false)}
      >
        <button
          className={styles.roomSwitchBtn}
          type="button"
          onClick={() => gamesDialog.current?.close()}
        >
          Voltar ao Salão
        </button>
        {gamesOpen && catalog}
      </dialog>
      {/* Real Gather-style live camera bubbles over seated participants */}
      <div className={styles.cameraBubblesLayer}>
        {cameraBubbles.map((bubble) => (
          <div
            key={bubble.id}
            className={`${styles.cameraBubble} ${bubble.speaking ? styles.cameraBubbleSpeaking : ''}`}
            style={{ left: `${bubble.left}px`, top: `${bubble.top}px` }}
            data-hall-camera-bubble={bubble.id}
          >
            <BorrowedVideo
              stream={bubble.stream}
              active
              onDoubleClick={() => {}}
              className={styles.cameraBubbleVideo}
            />
          </div>
        ))}
      </div>

      {/* TOP-LEFT STATUS */}
      <div className={styles.topLeft}>
        <div className={styles.brandPill}>
          <div className={styles.brandCrest}>M&amp;N</div>
          <div className={styles.brandText}>
            <div className={styles.brandRow}>
              <span className={styles.brandTitle}>Salão da Corte · Feliz Ano Novo</span>
              <span className={styles.eventTag}>Feliz 2027</span>
            </div>
            <div className={styles.statusSubline}>
              {callStage.joined
                ? `Em call na Mesa Geral (${hudOccupants}/${hudTableTier} lugares) · Use "Levantar" p/ sair`
                : tablePreviewNames.length > 0
                  ? `Na mesa agora: ${tablePreviewNames.slice(0, 3).join(', ')}${tablePreviewNames.length > 3 ? ` +${tablePreviewNames.length - 3}` : ''}`
                  : 'Sente-se em uma das mesas para entrar na voz'}
            </div>
          </div>
        </div>

        <div className={styles.statusRow}>
          {callStage.joined ? (
            <div className={styles.zonePill} data-hall-voice-pill>
              <span className={styles.zoneDot} />
              <span>
                Em Call · {callStage.roomName || 'Geral'} ({hudOccupants}/{hudTableTier})
              </span>
            </div>
          ) : (
            tablePreviewNames.length > 0 && (
              <button
                type="button"
                className={styles.zonePill}
                data-hall-table-preview
                onClick={walkToTable}
                title="Clique para caminhar até a mesa e entrar na call"
              >
                <span className={styles.zoneDot} />
                <span>
                  Na Mesa ({tablePreviewNames.length}): {tablePreviewNames.slice(0, 2).join(', ')}
                  {tablePreviewNames.length > 2 ? ` +${tablePreviewNames.length - 2}` : ''}
                </span>
              </button>
            )
          )}
          <button
            type="button"
            className={styles.roomSwitchBtn}
            data-hall-games
            onClick={() => {
              keysRef.current = {};
              setGamesOpen(true);
              gamesDialog.current?.showModal();
            }}
          >
            Jogos
          </button>
          <button
            type="button"
            className={styles.roomSwitchBtn}
            data-open-court
            onClick={openCourt}
          >
            Salão ilustrado
          </button>
          {engineMode === 'hybrid-3d' && (
            <button
              type="button"
              className={styles.roomSwitchBtn}
              data-hall-camera-toggle
              onClick={() => setFreeCamera((prev) => !prev)}
              title="Alternar entre câmera fixa 3D e câmera livre 360°"
            >
              {freeCamera ? 'Câmera: 360° Livre' : 'Câmera: 3D'}
            </button>
          )}
        </div>
      </div>

      {/* TOP-RIGHT MINIMAL CONTROLS */}
      <div className={styles.topRight}>
        <button
          type="button"
          className={`${styles.topBtn} ${styles.topBtnGold}`}
          data-hall-open-avatar
          onClick={() => setAvatarModalOpen(true)}
        >
          Meu Avatar
        </button>
        <button
          type="button"
          className={styles.topBtn}
          data-hall-open-settings
          onClick={() => runtime.TronoCallSettings.open('audio')}
        >
          <Icon name="settings" size={15} /> Config
        </button>
        <button
          type="button"
          className={`${styles.topBtn} ${drawer === 'chat' ? styles.topBtnActive : ''}`}
          data-hall-open-chat
          onClick={() => setDrawer((prev) => (prev === 'chat' ? null : 'chat'))}
        >
          <Icon name="chat" size={15} /> #Geral
        </button>
        <button
          type="button"
          className={`${styles.topBtn} ${drawer === 'members' ? styles.topBtnActive : ''}`}
          data-hall-open-members
          onClick={() => setDrawer((prev) => (prev === 'members' ? null : 'members'))}
        >
          <Icon name="members" size={15} /> {onlineMembers.length}
        </button>
        <button
          type="button"
          className={styles.topBtn}
          data-hall-open-tour
          title="Ver tour guiado das novidades"
          onClick={() => {
            setFreeCamera(false);
            setTourOpen(true);
          }}
        >
          ? Tour
        </button>
        <button
          type="button"
          className={styles.topBtn}
          data-hall-replay-cinematic
          title="Rever animação do portal dimensional"
          onClick={() => triggerHallCinematicReplay()}
        >
          ✦ Portal
        </button>
        <button
          type="button"
          className={styles.topBtn}
          data-hall-switch-classic
          title="Voltar temporariamente ao layout clássico"
          onClick={onSwitchClassic}
        >
          Clássico
        </button>
      </div>

      {toast && (
        <div className={styles.toast} role="status">
          ✦ {toast}
        </div>
      )}

      {/* PROXIMITY [E] PROMPT */}
      {nearby && (
        <div className={styles.interactPrompt}>
          <button
            type="button"
            className={styles.interactBtn}
            data-hall-interact-prompt={nearby.id}
            onClick={() => activateInteractable(nearby)}
          >
            <span className={styles.kbdBadge}>E</span>
            <span>{nearby.actionText}</span>
          </button>
        </div>
      )}

      {/* BOTTOM-LEFT HINT */}
      <div className={styles.bottomHint}>
        WASD / Clique p/ andar · TVs clicáveis · Voz aberta na mesa
      </div>

      {/* BOTTOM-CENTER REAL CALL CONTROL DOCK (No Push-to-Talk override!) */}
      <div className={styles.bottomDock} aria-label="Controles da chamada no salão">
        <button
          type="button"
          className={`${styles.dockBtn} ${toolbar.buttons.muteMicBtn.active ? styles.dockBtnDanger : ''}`}
          aria-pressed={toolbar.buttons.muteMicBtn.active}
          disabled={toolbar.buttons.muteMicBtn.disabled}
          data-hall-control="muteMicBtn"
          onClick={() => void runtime.TronoCallToolbar.activate('muteMicBtn')}
        >
          <Icon
            name={toolbar.buttons.muteMicBtn.active ? 'microphoneSlash' : 'microphone'}
            size={16}
          />
          <span>{toolbar.buttons.muteMicBtn.active ? 'Mudo' : 'Mic'}</span>
        </button>

        <button
          type="button"
          className={`${styles.dockBtn} ${toolbar.buttons.deafenVoiceBtn.active ? styles.dockBtnDanger : ''}`}
          aria-pressed={toolbar.buttons.deafenVoiceBtn.active}
          disabled={toolbar.buttons.deafenVoiceBtn.disabled}
          data-hall-control="deafenVoiceBtn"
          onClick={() => void runtime.TronoCallToolbar.activate('deafenVoiceBtn')}
        >
          <Icon name="headphones" size={16} />
          <span>Áudio</span>
        </button>

        <button
          type="button"
          className={`${styles.dockBtn} ${toolbar.buttons.cameraBtn.active ? styles.dockBtnActive : ''}`}
          aria-pressed={toolbar.buttons.cameraBtn.active}
          disabled={toolbar.buttons.cameraBtn.disabled}
          data-hall-control="cameraBtn"
          onClick={() => void runtime.TronoCallToolbar.activate('cameraBtn')}
        >
          <Icon name={toolbar.buttons.cameraBtn.active ? 'camera' : 'cameraOff'} size={16} />
          <span>Câmera</span>
        </button>

        <button
          type="button"
          className={`${styles.dockBtn} ${toolbar.buttons.screenShareBtn.active ? styles.dockBtnActive : ''}`}
          aria-pressed={toolbar.buttons.screenShareBtn.active}
          disabled={toolbar.buttons.screenShareBtn.disabled}
          data-hall-control="screenShareBtn"
          onClick={() => void runtime.TronoCallToolbar.activate('screenShareBtn')}
        >
          <Icon name="screen" size={16} />
          <span>Transmitir TV</span>
        </button>

        <button
          id="hallSoundboardToggle"
          data-soundboard-open
          type="button"
          className={styles.dockBtn}
          aria-label="Efeitos sonoros"
          aria-controls="soundboardDialog"
        >
          <Icon name="music" size={16} />
        </button>

        {callStage.joined && (
          <button
            type="button"
            className={`${styles.dockBtn} ${styles.dockBtnStand}`}
            data-hall-stand-up
            onClick={() => standUpSelf(true)}
          >
            Levantar
          </button>
        )}
      </div>

      {/* FLOATING DRAWER: REAL #GERAL CONVERSATION OR MEMBERS */}
      {drawer && (
        <aside className={styles.drawer} data-hall-drawer={drawer}>
          <header className={styles.drawerHeader}>
            <span>{drawer === 'chat' ? 'Chat #Geral' : 'Membros da Corte'}</span>
            <button
              type="button"
              className={styles.drawerClose}
              onClick={() => setDrawer(null)}
              aria-label="Fechar painel"
            >
              ✕
            </button>
          </header>
          <div className={styles.drawerBody}>
            {drawer === 'chat' ? (
              <Conversation runtime={runtime} />
            ) : (
              <div className={styles.membersList}>
                {onlineMembers.map((member) => {
                  const inVoice =
                    member.inVoice ||
                    callStage.participants.some(
                      (part) => (part.accountId || part.id) === member.id,
                    );
                  return (
                    <div key={member.id} className={styles.memberCard}>
                      <div>
                        <strong>{member.name}</strong>
                        <div
                          className={`${styles.memberSub} ${inVoice ? styles.memberSubActive : ''}`}
                        >
                          {inVoice ? 'Na Mesa (Em call)' : member.roomName || 'Online no Salão'}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!onlineMembers.length && (
                  <p className={styles.memberSub}>Nenhum outro membro online no momento.</p>
                )}
              </div>
            )}
          </div>
        </aside>
      )}

      {/* DRAGGABLE & DIAGONALLY RESIZABLE TV VIEWER */}
      {activeTvSlot !== null && (
        <HallTvViewer
          runtime={runtime}
          screens={callStage.screens}
          activeSlotIndex={activeTvSlot}
          onSelectSlot={(slot) => setActiveTvSlot(slot)}
          onClose={() => setActiveTvSlot(null)}
        />
      )}

      {/* HUMANIZED AVATAR CUSTOMIZER */}
      <HallAvatarCustomizer
        open={avatarModalOpen}
        useThree={engineMode === 'hybrid-3d'}
        value={avatar}
        userName={selfName}
        onChange={handleAvatarChange}
        onClose={() => setAvatarModalOpen(false)}
      />

      {/* POST-UPDATE SPOTLIGHT GUIDED TOUR */}
      <HallGuidedTour
        open={tourOpen}
        canvasRef={canvasRef}
        cameraXRef={cameraXRef}
        engineRef={hybridEngineRef}
        onClose={() => setTourOpen(false)}
      />
    </section>
  );
}
