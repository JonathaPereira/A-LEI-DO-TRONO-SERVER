import {
  COURT_SEATS,
  EMOTE_MS,
  type CourtTable,
  sanitizeHallStatePayload,
  type HallPresenceMember,
} from '../src/lib/hall-event/model.ts';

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

  // Age on the relay clock so a snapshot cannot replay a completed animation.
  function currentEffect(member: HallPresenceMember) {
    if (!member.effect) return null;
    const age = member.effect.age + Math.max(0, Date.now() - member.updatedAt);
    return age < EMOTE_MS ? { ...member.effect, age } : null;
  }

  const waiting = new Set<string>();
  const owners = COURT_SEATS.map((): string | null => null);

  function reserve(id: string, table: CourtTable | null, preferred: number | null = null) {
    const old = owners.indexOf(id);
    if (!table) {
      waiting.delete(id);
      if (old !== -1) owners[old] = null;
      return null;
    }
    if (old !== -1 && COURT_SEATS[old].table === table) return old;
    let slot =
      old === -1 && preferred !== null && owners[preferred] === null
        ? preferred
        : owners.findIndex((owner, i) => !owner && COURT_SEATS[i].table === table);
    // Never give up an occupied seat for a failed transfer.
    if (slot === -1 && old !== -1) return old;
    if (slot === -1) slot = owners.indexOf(null);
    if (slot === -1) {
      waiting.add(id);
      return null;
    }
    waiting.delete(id);
    if (old !== -1) owners[old] = null;
    owners[slot] = id;
    return slot;
  }

  function fillVacancy() {
    for (const id of waiting) {
      if (!owners.includes(null)) break;
      const member = members.get(id);
      if (!member) {
        waiting.delete(id);
        continue;
      }
      const courtSeat = reserve(id, member.courtTable ?? 'large');
      const updated = Object.freeze({
        ...member,
        effect: currentEffect(member),
        courtSeat,
        updatedAt: Date.now(),
      });
      members.set(id, updated);
      broadcastToIdentified({ type: 'hall-update', member: updated });
    }
  }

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
    if (
      message &&
      typeof message === 'object' &&
      'leaveHall' in message &&
      message.leaveHall === true
    ) {
      disconnect(ws);
      return;
    }
    const clean = sanitizeHallStatePayload(message);
    const prior = members.get(ws.clientId);
    const table = clean.courtTable ?? (clean.seated ? 'large' : null);
    const unchanged =
      prior &&
      prior.courtTable === clean.courtTable &&
      (clean.courtTable || prior.seated === clean.seated);
    const courtSeat = unchanged
      ? prior.courtSeat
      : reserve(ws.clientId, table, clean.preferredSeat);
    const member: HallPresenceMember = Object.freeze({
      clientId: ws.clientId,
      accountId: identity.id,
      name: identity.nickname,
      step: clean.step,
      effect:
        clean.effect && prior?.effect?.id === clean.effect.id ? currentEffect(prior) : clean.effect,
      x: clean.x,
      y: clean.y,
      facingX: clean.facingX,
      facingY: clean.facingY,
      courtSeat,
      courtTable: clean.courtTable,
      seatPose: clean.seatPose,
      seated: clean.seated,
      seatIdx: clean.seatIdx,
      avatar: clean.avatar,
      updatedAt: Date.now(),
    });
    members.set(ws.clientId, member);
    broadcastToIdentified({ type: 'hall-update', member });
    if (!unchanged) fillVacancy();
  }

  function sendSnapshot(ws: HallSocketLike): void {
    if (!isIdentified(ws)) return;
    send(ws, {
      type: 'hall-snapshot',
      members: [...members.values()].map((member) => ({
        ...member,
        effect: currentEffect(member),
      })),
    });
  }

  function updateAccount(account: { id: string; nickname: string }): void {
    for (const [clientId, entry] of members.entries()) {
      if (entry.accountId !== account.id) continue;
      const updated: HallPresenceMember = Object.freeze({
        ...entry,
        effect: currentEffect(entry),
        name: account.nickname,
        updatedAt: Date.now(),
      });
      members.set(clientId, updated);
      broadcastToIdentified({ type: 'hall-update', member: updated });
    }
  }

  function disconnect(ws: HallSocketLike): void {
    if (!members.delete(ws.clientId)) return;
    reserve(ws.clientId, null);
    for (const client of wss.clients) {
      if (client !== ws && isIdentified(client)) {
        send(client, { type: 'hall-leave', clientId: ws.clientId });
      }
    }
    fillVacancy();
  }

  return {
    handleState,
    sendSnapshot,
    updateAccount,
    disconnect,
    health: () => ({ activeMembers: members.size }),
  };
}
