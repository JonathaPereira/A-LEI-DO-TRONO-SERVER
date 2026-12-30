import { sanitizeHallStatePayload, type HallPresenceMember } from '../src/lib/hall-event/model.ts';

interface HallSocketLike {
  readonly clientId: string;
  readonly account: { id: string; nickname: string } | null;
  readonly guest: { id: string; nickname: string } | null;
}

interface HallEventServiceOptions {
  wss: { readonly clients: Iterable<HallSocketLike> };
  send(connection: unknown, payload: unknown): void;
}

/**
 * In-memory multiplayer presence relay for the temporary New Year 2027 Hall event.
 * Validates and clamps coordinates/avatar payloads; performs zero database writes.
 */
export function createHallEventService({ wss, send }: HallEventServiceOptions) {
  const members = new Map<string, HallPresenceMember>();

  function isIdentified(ws: HallSocketLike): boolean {
    return Boolean(ws.account || ws.guest);
  }

  function broadcastToIdentified(payload: unknown): void {
    for (const client of wss.clients) {
      if (isIdentified(client)) send(client, payload);
    }
  }

  function handleState(ws: HallSocketLike, message: unknown): void {
    const identity = ws.account || ws.guest;
    if (!identity) return;
    const clean = sanitizeHallStatePayload(message);
    const member: HallPresenceMember = Object.freeze({
      clientId: ws.clientId,
      accountId: identity.id,
      name: identity.nickname,
      x: clean.x,
      y: clean.y,
      facingX: clean.facingX,
      facingY: clean.facingY,
      seated: clean.seated,
      seatIdx: clean.seatIdx,
      avatar: clean.avatar,
      updatedAt: Date.now(),
    });
    members.set(ws.clientId, member);
    broadcastToIdentified({ type: 'hall-update', member });
  }

  function sendSnapshot(ws: HallSocketLike): void {
    if (!isIdentified(ws)) return;
    send(ws, {
      type: 'hall-snapshot',
      members: [...members.values()],
    });
  }

  function updateAccount(account: { id: string; nickname: string }): void {
    for (const [clientId, entry] of members.entries()) {
      if (entry.accountId !== account.id) continue;
      const updated: HallPresenceMember = Object.freeze({
        ...entry,
        name: account.nickname,
        updatedAt: Date.now(),
      });
      members.set(clientId, updated);
      broadcastToIdentified({ type: 'hall-update', member: updated });
    }
  }

  function disconnect(ws: HallSocketLike): void {
    if (!members.delete(ws.clientId)) return;
    for (const client of wss.clients) {
      if (client !== ws && isIdentified(client)) {
        send(client, { type: 'hall-leave', clientId: ws.clientId });
      }
    }
  }

  return {
    handleState,
    sendSnapshot,
    updateAccount,
    disconnect,
    health: () => ({ activeMembers: members.size }),
  };
}
