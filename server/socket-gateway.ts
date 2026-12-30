import { socketFeatures } from './capabilities.ts';
import WebSocket, { type Server as SocketServer } from 'ws';
import { randomUUID } from 'node:crypto';
import {
  readSocketEnvelope,
  readSocketGuest,
  socketFailure as publicFailure,
} from './socket-protocol.ts';
import { withAbort } from './abortable.ts';
import { permissions } from './roles.ts';
import type { BackendAccount } from './auth-contract';
import type { GuestIdentity } from './sessions';
import type { ChannelConnection, ChannelRoom } from './channel-contract';
import type { createAuth } from './auth';
import type { createChannelService } from './channel-service';
import type { createThroneService } from './throne-service';
import type { createAzulService } from './azul-service';
import type { createSplendorService } from './splendor-service';
import type { createSimiloService } from './similo-service';
import type { createLoveLetterService } from './love-letter-service';
import type { createTicketToRideService } from './ticket-to-ride-service';
import type { createCommunity } from './community';
import type { createCommunityManagement } from './community-management';
import type { createChatService } from './chat-service';
import type { createVoiceSoundboard } from './voice-soundboard';
import type { createHallEventService } from './hall-event-service';
import type { PresenceStatus } from '../src/types/domain';
import type { RealtimeSfuManager } from './realtime-sfu';
import type { RemotePc } from './remote-pc';
export class BackendSocket extends WebSocket implements ChannelConnection {
  clientId = randomUUID();
  roomId: string | null = null;
  textRoomId: string | null = null;
  gameRoomId: string | null = null;
  independentGames = false;
  account: BackendAccount | null = null;
  guest: GuestIdentity | null = null;
  isAlive = true;
  resumeToken = randomUUID();
  resumeFromToken: string | null = null;
  voiceTransferred = false;
  activity: { name: string; startedAt: number; seenAt: number } | null = null;
  presenceStatus: PresenceStatus = 'online';
  authAttempts = 0;
  authQueue?: Promise<void>;
  guestRate?: { count: number; until: number };
  msgTokens = 80;
  msgLastRefill = Date.now();
  authTimeout?: ReturnType<typeof setTimeout>;
  readonly identityScope = new AbortController();
}
export function sendSocket(connection: unknown, payload: unknown): void {
  if (connection instanceof WebSocket && connection.readyState === WebSocket.OPEN) {
    const serialized = JSON.stringify(payload);
    if (serialized !== undefined) connection.send(serialized);
  }
}
interface Options {
  wss: SocketServer<typeof BackendSocket>;
  auth: ReturnType<typeof createAuth>;
  rooms: ReadonlyMap<string, ChannelRoom>;
  channels: ReturnType<typeof createChannelService>;
  throne: ReturnType<typeof createThroneService>;
  azul: ReturnType<typeof createAzulService>;
  splendor: ReturnType<typeof createSplendorService>;
  similo: ReturnType<typeof createSimiloService>;
  loveLetter: ReturnType<typeof createLoveLetterService>;
  ticketToRide: ReturnType<typeof createTicketToRideService>;
  remotePc: RemotePc;
  community: ReturnType<typeof createCommunity>;
  communityManagement: ReturnType<typeof createCommunityManagement>;
  chat: ReturnType<typeof createChatService>;
  soundboard: ReturnType<typeof createVoiceSoundboard>;
  hallEvent?: ReturnType<typeof createHallEventService>;
  sfu: RealtimeSfuManager;
  version: string;
  authTimeoutMs?: number;
  rateLimitCapacity?: number;
  rateLimitPerSec?: number;
}
/** Owns one set of socket listeners, identity operations and heartbeat per application. */
export function createSocketGateway({
  wss,
  auth: accountAuth,
  rooms,
  channels,
  throne: throneService,
  azul: azulService,
  splendor: splendorService,
  loveLetter: loveLetterService,
  similo: similoService,
  ticketToRide: ticketToRideService,
  remotePc,
  community,
  communityManagement,
  chat,
  soundboard,
  hallEvent,
  sfu: realtimeSfu,
  version: VERSION,
  authTimeoutMs = 0,
  rateLimitCapacity = 600,
  rateLimitPerSec = 250,
}: Options) {
  let closed = false;
  const suspended = new Map<string, { ws: BackendSocket; timer: ReturnType<typeof setTimeout> }>();
  const allConnections = () =>
    new Set([...wss.clients, ...[...suspended.values()].map((s) => s.ws)]);
  function clearAuthTimer(ws: BackendSocket) {
    if (ws.authTimeout) {
      clearTimeout(ws.authTimeout);
      ws.authTimeout = undefined;
    }
  }
  function forget(ws: BackendSocket) {
    const entry = suspended.get(ws.resumeToken);
    if (entry?.ws === ws) {
      clearTimeout(entry.timer);
      suspended.delete(ws.resumeToken);
    }
  }
  function resume(ws: BackendSocket, token: unknown) {
    if (typeof token !== 'string' || token.length > 80) return false;
    if (ws.resumeFromToken === token && channels.voiceParticipation(ws)) return true;
    const old = [...allConnections()].find(
      (p) => p !== ws && (p.resumeToken === token || p.resumeFromToken === token),
    );
    if (
      !old ||
      old.voiceTransferred ||
      (old.account?.expiresAt ?? old.guest?.expiresAt ?? 0) <= Date.now()
    )
      return false;
    const sameAccount =
      ws.account &&
      old.account &&
      ws.account.id === old.account.id &&
      !!ws.account.sessionId &&
      ws.account.sessionId === old.account.sessionId;
    const sameGuest = ws.guest && old.guest && ws.guest.id === old.guest.id;
    if (!(sameAccount || sameGuest) || !channels.resumeVoice(old, ws)) return false;
    forget(old);
    ws.resumeFromToken = token;
    if (sameAccount && old.presenceStatus) ws.presenceStatus = old.presenceStatus;
    old.voiceTransferred = true;
    azulService.disconnect(old);
    splendorService.disconnect(old);
    loveLetterService.disconnect(old);
    similoService.disconnect(old);
    ticketToRideService.disconnect(old);
    old.identityScope.abort();
    remotePc.disconnect(old);
    if (old.readyState === WebSocket.OPEN) old.close(4002, 'Conexão recuperada');
    return true;
  }
  const send = sendSocket;
  function queueIdentity(ws: BackendSocket, operation: () => void | Promise<void>) {
    const task = (ws.authQueue || Promise.resolve())
      .catch(() => {})
      .then(async () => {
        if (closed || ws.identityScope.signal.aborted || ws.readyState !== WebSocket.OPEN) return;
        await operation();
      });
    ws.authQueue = task;
    void task
      .finally(() => {
        if (ws.authQueue === task) ws.authQueue = undefined;
      })
      .catch(() => {});
  }
  function onConnection(ws: BackendSocket) {
    if (closed) {
      ws.terminate();
      return;
    }
    ws.msgTokens = rateLimitCapacity;
    ws.msgLastRefill = Date.now();
    if (accountAuth.required && authTimeoutMs > 0) {
      ws.authTimeout = setTimeout(() => {
        ws.authTimeout = undefined;
        if (!closed && ws.readyState === WebSocket.OPEN && !ws.account && !ws.guest) {
          send(ws, {
            type: 'error',
            code: 'AUTH_TIMEOUT',
            message: 'Tempo de autenticação esgotado.',
          });
          ws.close(4001, 'Tempo de autenticação esgotado');
        }
      }, authTimeoutMs);
      ws.authTimeout.unref?.();
    }
    ws.on('pong', () => {
      ws.isAlive = true;
    });
    send(ws, {
      type: 'welcome',
      clientId: ws.clientId,
      rooms: channels.safeRooms(),
      chatChannels: channels.safeChatChannels(),
      serverVersion: VERSION,
      features: socketFeatures,
      auth: accountAuth.health(),
      realtime: realtimeSfu.publicHealth(),
    });
    ws.on('message', (raw) => {
      if (closed) return;
      const now = Date.now();
      const elapsedSec = Math.max(0, (now - ws.msgLastRefill) / 1000);
      ws.msgTokens = Math.min(rateLimitCapacity, ws.msgTokens + elapsedSec * rateLimitPerSec);
      ws.msgLastRefill = now;
      if (ws.msgTokens < 1) {
        send(ws, {
          type: 'error',
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Limite de mensagens excedido.',
        });
        ws.close(1008, 'RATE_LIMIT_EXCEEDED');
        return;
      }
      ws.msgTokens -= 1;
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.toString());
      } catch {
        send(ws, { type: 'error', code: 'BAD_JSON', message: 'Mensagem inválida.' });
        return;
      }
      const message = readSocketEnvelope(parsed);
      if (!message) {
        send(ws, { type: 'error', code: 'BAD_JSON', message: 'Mensagem inválida.' });
        return;
      }
      if (message.type === 'guest-authenticate') {
        const now = Date.now();
        if (!ws.guestRate || ws.guestRate.until < now)
          ws.guestRate = { count: 0, until: now + 60000 };
        if (++ws.guestRate.count > 15) {
          send(ws, {
            type: 'guest-result',
            requestId: message.requestId,
            ok: false,
            error: {
              code: 'GUEST_RATE_LIMIT',
              message: 'Aguarde um minuto para tentar novamente.',
            },
          });
          return;
        }
        const guestInput = readSocketGuest(message);
        if (!guestInput) {
          send(ws, {
            type: 'guest-result',
            requestId: message.requestId,
            ok: false,
            error: {
              code: 'INVALID_NICKNAME',
              message: 'Escolha um nome válido para o convidado.',
            },
          });
          return;
        }
        queueIdentity(ws, () => {
          try {
            const identity = community.guest(ws, guestInput);
            if (ws.account) {
              azulService.disconnect(ws);
              splendorService.disconnect(ws);
              loveLetterService.disconnect(ws);
              similoService.disconnect(ws);
              ticketToRideService.disconnect(ws);
            }
            if (ws.guest?.id !== identity.id) channels.leaveRoom(ws, 'guest-change');
            for (const other of allConnections())
              if (
                other !== ws &&
                other.guest?.id === identity.id &&
                other.resumeToken !== message.resumeToken &&
                other.resumeFromToken !== message.resumeToken
              ) {
                forget(other);
                channels.leaveRoom(other, 'session-reconnected');
                other.guest = null;
                other.identityScope.abort();
                other.close(4002, 'Convidado reconectado');
              }
            ws.account = null;
            ws.activity = null;
            ws.presenceStatus = 'online';
            ws.guest = identity;
            clearAuthTimer(ws);
            const resumed = resume(ws, message.resumeToken);
            community.note(ws);
            send(ws, {
              type: 'guest-result',
              requestId: message.requestId,
              ok: true,
              resumed,
              clientId: ws.clientId,
              resumeToken: ws.resumeToken,
              guest: {
                id: identity.id,
                nickname: identity.nickname,
                ticket: identity.ticket,
                expiresAt: identity.expiresAt,
              },
            });
            if (resumed) channels.sendResumedVoice(ws);
            community.broadcast();
          } catch (err) {
            send(ws, {
              type: 'guest-result',
              requestId: message.requestId,
              ok: false,
              error: {
                code: publicFailure(err, 'GUEST_FAILED').code,
                message: publicFailure(err).message,
              },
            });
          }
        });
        return;
      }
      if (message.type === 'authenticate') {
        if (++ws.authAttempts > 20) {
          ws.close(4001, 'Muitas tentativas de autenticação');
          return;
        }
        queueIdentity(ws, async () => {
          const priorAccount = ws.account;
          try {
            const account = await withAbort(
              accountAuth.identity(
                typeof message.access_token === 'string' ? message.access_token : '',
                ws.identityScope.signal,
              ),
              ws.identityScope.signal,
            );
            if (closed || ws.readyState !== WebSocket.OPEN) return;
            if (ws.guest || (priorAccount && priorAccount.id !== account.id)) {
              azulService.disconnect(ws);
              splendorService.disconnect(ws);
              loveLetterService.disconnect(ws);
              similoService.disconnect(ws);
              ticketToRideService.disconnect(ws);
              channels.leaveRoom(ws, 'account-change');
            }
            if (!priorAccount && account.sessionId)
              for (const other of allConnections())
                if (
                  other !== ws &&
                  other.resumeToken !== message.resumeToken &&
                  other.resumeFromToken !== message.resumeToken &&
                  other.account?.id === account.id &&
                  other.account.sessionId === account.sessionId
                ) {
                  forget(other);
                  channels.leaveRoom(other, 'session-reconnected');
                  azulService.disconnect(other);
                  splendorService.disconnect(other);
                  loveLetterService.disconnect(other);
                  similoService.disconnect(other);
                  ticketToRideService.disconnect(other);
                  other.account = null;
                  other.identityScope.abort();
                  other.close(4002, 'Sessão reconectada em outra aba');
                }
            if (priorAccount?.id !== account.id) {
              ws.activity = null;
              ws.presenceStatus = 'online';
            }
            ws.guest = null;
            ws.account = account;
            clearAuthTimer(ws);
            const resumed = resume(ws, message.resumeToken);
            ws.authAttempts = 0;
            send(ws, {
              type: 'auth-result',
              requestId: message.requestId,
              ok: true,
              user: {
                id: account.id,
                nickname: account.nickname,
                role: account.role,
                permissions: permissions(account.role),
              },
              expiresAt: account.expiresAt,
              resumed,
              clientId: ws.clientId,
              resumeToken: ws.resumeToken,
            });
            if (resumed) channels.sendResumedVoice(ws);
            community.note(ws);
            community.broadcast();
            void community.refreshDirectory();
            send(ws, { type: 'chat-channels', channels: channels.safeChatChannels(true) });
            void communityManagement
              .refreshFor(typeof message.access_token === 'string' ? message.access_token : '')
              .catch(() => {});
          } catch (err) {
            if (closed || ws.readyState !== WebSocket.OPEN) return;
            if (
              publicFailure(err).status === 401 ||
              publicFailure(err).code === 'EMAIL_NOT_CONFIRMED'
            ) {
              azulService.disconnect(ws);
              splendorService.disconnect(ws);
              loveLetterService.disconnect(ws);
              similoService.disconnect(ws);
              ticketToRideService.disconnect(ws);
              ws.account = null;
              channels.leaveRoom(ws, 'auth-expired');
            }
            send(ws, {
              type: 'auth-result',
              requestId: message.requestId,
              ok: false,
              error: {
                code: publicFailure(err).code || 'AUTH_UNAVAILABLE',
                message: publicFailure(err).message || 'Não foi possível entrar.',
              },
            });
          }
        });
        return;
      }
      const publicMessages = new Set(['list-rooms', 'list-chat-channels', 'ping']);
      const publicStatus = message.type === 'sfu-request' && message.action === 'status';
      const gameGuest = community.validGuest(ws);
      const guestActions = new Set([
        'check-name',
        'leave-room',
        'leave-game-room',
        'leave-voice-room',
        'ready',
        'start-room',
        'game-action',
        'chat-message',
        'voice-prepare',
        'voice-fallback',
        'voice-state',
        'voice-signal',
        'state-request',
      ]);
      const guestAllowed =
        gameGuest &&
        !ws.account &&
        (message.type === 'presence-request' ||
          message.type === 'check-name' ||
          (['join-room', 'join-game-room'].includes(message.type) &&
            rooms.get(typeof message.roomId === 'string' ? message.roomId : '')?.kind === 'game') ||
          ((channels.gameRoomFor(ws)?.kind === 'game' ||
            rooms.get(ws.roomId || '')?.kind === 'game') &&
            guestActions.has(message.type)));
      const isMember = !!ws.account && ws.account.expiresAt > Date.now();
      if (gameGuest && !guestAllowed && !publicMessages.has(message.type) && !publicStatus) {
        send(ws, {
          type: 'error',
          code: 'LOGIN_REQUIRED_CHAT',
          message: 'Entre em uma conta para acessar o chat M&N.',
        });
        return;
      }
      if (
        accountAuth.required &&
        !guestAllowed &&
        !publicMessages.has(message.type) &&
        !publicStatus &&
        !isMember
      ) {
        send(ws, {
          type: 'error',
          code: 'AUTH_REQUIRED',
          message: 'Entre na sua conta para continuar.',
        });
        return;
      }
      const denyGuestOnly = () => {
        if (ws.guest && !isMember) {
          send(ws, {
            type: 'error',
            code: 'LOGIN_REQUIRED_CHAT',
            message: 'Entre em uma conta para acessar este recurso.',
          });
          return true;
        }
        return false;
      };
      switch (message.type) {
        case 'azul':
          azulService.handle(ws, message);
          break;
        case 'splendor':
          splendorService.handle(ws, message);
          break;
        case 'similo':
          similoService.handle(ws, message);
          break;
        case 'love-letter':
          loveLetterService.handle(ws, message);
          break;
        case 'ticket-to-ride':
          ticketToRideService.handle(ws, message);
          break;
        case 'list-rooms':
          send(ws, { type: 'rooms', rooms: channels.safeRooms() });
          break;
        case 'list-chat-channels':
          send(ws, {
            type: 'chat-channels',
            channels: channels.safeChatChannels(isMember),
          });
          break;
        case 'presence-request':
          send(ws, community.snapshot(ws));
          break;
        case 'activity-state': {
          if (denyGuestOnly()) break;
          const result = community.updateActivity(ws, message.activity);
          if (!result.ok)
            send(ws, {
              type: 'error',
              code: result.code,
              message: 'Não foi possível atualizar a atividade.',
            });
          break;
        }
        case 'set-presence-status': {
          if (denyGuestOnly()) break;
          const result = community.updatePresenceStatus(ws, message.status);
          if (!result.ok)
            send(ws, {
              type: 'error',
              code: result.code,
              message: 'Não foi possível atualizar o status de presença.',
            });
          break;
        }
        case 'check-name': {
          const result = channels.accountNameAvailability(ws, message.name);
          send(ws, {
            type: 'name-check-result',
            requestId: String(message.requestId || ''),
            ...result,
          });
          break;
        }
        case 'join-game-room':
          channels.joinGameRoom(ws, message.roomId, message.name);
          break;
        case 'leave-game-room':
          channels.leaveGameRoom(ws);
          break;
        case 'leave-voice-room':
          channels.leaveVoiceRoom(ws);
          break;
        case 'join-room':
          channels.joinRoom(ws, message.roomId, message.name);
          break;
        case 'join-text-channel':
          if (denyGuestOnly()) break;
          channels.joinTextRoom(ws, message.roomId, message.name);
          break;
        case 'leave-room':
          channels.leaveRoom(ws, 'leave');
          break;
        case 'ready':
          throneService.setReady(ws, message.ready);
          break;
        case 'start-room':
          throneService.start(ws);
          break;
        case 'game-action':
          throneService.handle(ws, message);
          break;
        case 'chat-history-request':
          if (denyGuestOnly()) break;
          chat.requestHistory(ws, message);
          break;
        case 'chat-message-delete':
        case 'chat-history-clear':
          if (denyGuestOnly()) break;
          void chat.moderate(ws, message);
          break;
        case 'chat-message':
          void chat.message(ws, message);
          break;
        case 'voice-prepare':
          channels.prepareVoice(ws, message);
          break;
        case 'voice-fallback':
          channels.fallbackVoice(ws);
          break;
        case 'voice-moderate':
          if (denyGuestOnly()) break;
          channels.moderateVoice(ws, message);
          break;
        case 'voice-state':
          ws.resumeFromToken = null;
          channels.handleVoiceState(ws, message);
          break;
        case 'voice-signal':
          channels.handleVoiceSignal(ws, message);
          break;
        case 'soundboard-play':
          if (denyGuestOnly()) break;
          void soundboard.play(ws, message);
          break;
        case 'remote-pc':
          if (denyGuestOnly()) break;
          void remotePc.handle(ws, message);
          break;
        case 'sfu-request':
          if (!publicStatus && denyGuestOnly()) break;
          void realtimeSfu.handleRequest(ws, message);
          break;
        case 'state-request': {
          const room = channels.gameRoomFor(ws),
            p = room?.players.get(ws.clientId);
          if (room?.game && p)
            send(ws, { type: 'game-state', state: throneService.privateState(room, p.seat) });
          break;
        }
        case 'hall-state':
          hallEvent?.handleState(ws, message);
          break;
        case 'hall-request':
          hallEvent?.sendSnapshot(ws);
          break;
        case 'ping':
          send(ws, { type: 'pong', at: Date.now() });
          break;
        default:
          send(ws, {
            type: 'error',
            code: 'UNKNOWN_TYPE',
            message: 'Tipo de mensagem desconhecido.',
          });
      }
    });
    ws.on('close', (code) => {
      clearAuthTimer(ws);
      if (closed || ws.voiceTransferred) return;
      ws.identityScope.abort();
      azulService.disconnect(ws);
      splendorService.disconnect(ws);
      loveLetterService.disconnect(ws);
      similoService.disconnect(ws);
      ticketToRideService.disconnect(ws);
      hallEvent?.disconnect(ws);
      community.note(ws);
      const identityExpiry = ws.account?.expiresAt ?? ws.guest?.expiresAt ?? 0;
      if (
        ![1000, 1001, 4001, 4002].includes(code) &&
        identityExpiry > Date.now() &&
        channels.suspendVoice(ws)
      ) {
        const timer = setTimeout(
          () => {
            forget(ws);
            channels.leaveRoom(ws, 'disconnect');
            community.broadcast();
          },
          Math.min(45000, identityExpiry - Date.now()),
        );
        timer.unref?.();
        suspended.set(ws.resumeToken, { ws, timer });
      } else channels.leaveRoom(ws, 'disconnect');
      community.broadcast();
    });
    ws.on('error', () => {});
  }
  wss.on('connection', onConnection);

  const heartbeat = setInterval(() => {
    if (closed) return;
    for (const ws of wss.clients) {
      if (accountAuth.required && ws.account && ws.account.expiresAt <= Date.now()) {
        channels.leaveRoom(ws, 'auth-expired');
        ws.close(4001, 'Sessão expirada');
        continue;
      }
      if (ws.isAlive === false) {
        try {
          ws.terminate();
        } catch {}
        continue;
      }
      ws.isAlive = false;
      try {
        ws.ping();
      } catch {}
    }
  }, 30000);

  return {
    revoke(event: { userId: string; sessionId?: string; all: boolean }) {
      if (closed) return;
      for (const ws of allConnections())
        if (
          ws.account?.id === event.userId &&
          (event.all || ws.account.sessionId === event.sessionId)
        ) {
          azulService.disconnect(ws);
          splendorService.disconnect(ws);
          loveLetterService.disconnect(ws);
          similoService.disconnect(ws);
          ticketToRideService.disconnect(ws);
          hallEvent?.disconnect(ws);
          forget(ws);
          ws.account = null;
          ws.identityScope.abort();
          channels.leaveRoom(ws, 'auth-expired');
          send(ws, {
            type: 'error',
            code: 'AUTH_REQUIRED',
            revoked: true,
            message: 'Sua sessão foi encerrada. Entre novamente.',
          });
          ws.close(4001, 'Sessão encerrada');
        }
    },

    profileChanged(account: BackendAccount) {
      if (closed) return;
      azulService.updateAccount(account);
      splendorService.updateAccount(account);
      loveLetterService.updateAccount(account);
      similoService.updateAccount(account);
      ticketToRideService.updateAccount(account);
      hallEvent?.updateAccount(account);
      for (const ws of allConnections())
        if (ws.account?.id === account.id) {
          ws.account = { ...ws.account, ...account };
          channels.updateProfile(ws, account);
        }
      for (const ws of wss.clients)
        if (ws.account && ws.account.expiresAt > Date.now())
          send(ws, { type: 'member-profile-updated', accountId: account.id });
      community.broadcast();
    },

    stop() {
      if (closed) return;
      closed = true;
      clearInterval(heartbeat);
      for (const { timer } of suspended.values()) clearTimeout(timer);
      suspended.clear();
      wss.removeListener('connection', onConnection);
      for (const ws of wss.clients) {
        clearAuthTimer(ws);
        ws.identityScope.abort();
        ws.terminate();
      }
    },
  };
}
