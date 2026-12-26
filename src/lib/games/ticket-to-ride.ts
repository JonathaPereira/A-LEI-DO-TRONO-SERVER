import type {
  TicketToRideCardColor,
  TicketToRideMove,
  TicketToRideOpenRoom,
  TicketToRidePublicPlayer,
  TicketToRidePublicState,
  TicketToRideRoom,
  TicketToRideTicket,
} from '../../types/ticket-to-ride';
import type { SocketMessage } from '../../types/socket';
import { TicketToRideArt } from './ticket-to-ride-art';
import { TicketToRideData } from './ticket-to-ride-data';
import { TicketToRideRules } from './ticket-to-ride-rules';

export interface TronoTicketToRideController {
  open(): void;
  readonly room: TicketToRideRoom | null;
}

interface TicketToRideWindow extends Window {
  TicketToRideData?: typeof TicketToRideData;
  TicketToRideRules?: typeof TicketToRideRules;
  TicketToRideArt?: typeof TicketToRideArt;
  TronoTicketToRide?: TronoTicketToRideController;
  TronoAudio?: {
    ensureAudio(): Promise<unknown>;
    playSfx(kind: string, key?: string | null): void;
  };
  TronoAuth?: {
    readonly user: { readonly id: string } | null;
  };
  TronoNetwork?: {
    readonly connected: boolean;
    ensureTicketToRide(): Promise<boolean>;
    ticketToRide(action: string, payload?: Record<string, unknown>): boolean;
    onMessage(handler: (msg: SocketMessage) => void): () => void;
  };
  TronoPortal?: {
    showOnly(id: string): void;
  };
  TronoSocial?: {
    showForRoom(show: boolean): void;
  };
  TronoGames?: {
    openLibrary(): void;
  };
}

const installed = new WeakMap<Window, () => void>();
const MAX_TRAINS = 45;

export function initializeTicketToRide(target: Window): () => void {
  const existing = installed.get(target);
  if (existing) return existing;

  const runtime = target as TicketToRideWindow;
  const doc = target.document;
  runtime.TicketToRideData = TicketToRideData;
  runtime.TicketToRideRules = TicketToRideRules;
  runtime.TicketToRideArt = TicketToRideArt;

  const $ = (id: string) => doc.getElementById(id);
  const D = TicketToRideData;
  const R = TicketToRideRules;
  const A = TicketToRideArt;
  const ns = 'http://www.w3.org/2000/svg';

  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    cls?: string,
    text?: string | number,
  ): HTMLElementTagNameMap[K] => {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = String(text);
    return n;
  };

  const button = (text: string, fn: () => void, cls = 'tr-button'): HTMLButtonElement => {
    const n = el('button', cls, text);
    n.type = 'button';
    n.onclick = fn;
    return n;
  };

  const svg = (tag: string, attrs: Record<string, string | number> = {}): SVGElement => {
    const n = doc.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
    return n;
  };

  const uid = () => runtime.TronoAuth?.user?.id;
  const palette = A.playerColors;
  let room: TicketToRideRoom | null = null;
  let rooms: TicketToRideOpenRoom[] = [];
  let resume: string | null = null;
  let notice = '';
  let pending = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let selection: string | null = null;
  let highlight: string | null = null;
  let hoverTicket: string | null = null;
  let pendingPicks = new Set<string>();
  let drawOrigin: { rect: DOMRect | undefined; revision: number | undefined } | null = null;

  const effects = new Set<Animation>();
  const soundTimers = new Set<ReturnType<typeof setTimeout>>();
  const reducedMotion = () => target.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mine = (s: TicketToRidePublicState) => s.players.find((p) => p.id === uid());
  const active = (s: TicketToRidePublicState) =>
    s.phase === 'playing' && s.players[s.turn]?.id === uid();
  const locked = () => pending || !runtime.TronoNetwork?.connected;

  function clearSoundTimers() {
    for (const t of soundTimers) clearTimeout(t);
    soundTimers.clear();
  }

  function unlockAudio() {
    void runtime.TronoAudio?.ensureAudio();
  }

  function playSfx(kind: string, delayMs = 0) {
    const audio = runtime.TronoAudio;
    if (!audio) return;
    if (delayMs <= 0) {
      audio.playSfx(kind, 'ticket-to-ride');
      return;
    }
    const t = setTimeout(() => {
      soundTimers.delete(t);
      const screen = $('ticketToRideScreen');
      if (!screen || screen.classList.contains('hidden')) return;
      runtime.TronoAudio?.playSfx(kind, 'ticket-to-ride');
    }, delayMs);
    soundTimers.add(t);
  }

  function createWagonGlyphSvg(): SVGElement {
    const icon = svg('svg', {
      viewBox: '0 0 36 18',
      class: 'tr-wagon-glyph',
      'aria-hidden': 'true',
    });
    icon.append(
      svg('rect', {
        x: 2,
        y: 3.5,
        width: 32,
        height: 9.5,
        rx: 2.5,
        fill: 'currentColor',
      }),
      svg('rect', {
        x: 4.5,
        y: 1.5,
        width: 27,
        height: 2.6,
        rx: 1.3,
        fill: 'currentColor',
        opacity: 0.72,
      }),
      svg('rect', {
        x: 6,
        y: 5.5,
        width: 4.5,
        height: 3.6,
        rx: 0.8,
        fill: '#0f2328',
        opacity: 0.7,
      }),
      svg('rect', {
        x: 12.2,
        y: 5.5,
        width: 4.5,
        height: 3.6,
        rx: 0.8,
        fill: '#0f2328',
        opacity: 0.7,
      }),
      svg('rect', {
        x: 18.4,
        y: 5.5,
        width: 4.5,
        height: 3.6,
        rx: 0.8,
        fill: '#0f2328',
        opacity: 0.7,
      }),
      svg('rect', {
        x: 24.6,
        y: 5.5,
        width: 4.5,
        height: 3.6,
        rx: 0.8,
        fill: '#0f2328',
        opacity: 0.7,
      }),
      svg('circle', { cx: 9, cy: 14.3, r: 2.1, fill: '#e8d7ae' }),
      svg('circle', { cx: 27, cy: 14.3, r: 2.1, fill: '#e8d7ae' }),
    );
    return icon;
  }

  async function request(action: string, payload: Record<string, unknown> = {}) {
    try {
      if (!(await runtime.TronoNetwork?.ensureTicketToRide())) return false;
      if (!runtime.TronoNetwork?.ticketToRide(action, payload)) {
        throw new Error('Conexão interrompida.');
      }
      return true;
    } catch (error) {
      notice = error instanceof Error ? error.message : String(error);
      render();
      return false;
    }
  }

  function open() {
    runtime.TronoPortal?.showOnly('ticketToRideScreen');
    runtime.TronoSocial?.showForRoom(false);
    doc.body.dataset.gamesView = 'ticket-to-ride';
    render();
    void request('list');
  }

  async function commit(move: TicketToRideMove) {
    if (locked() || !room?.state) return;
    unlockAudio();
    const source =
      move.kind === 'draw'
        ? move.source === 'deck'
          ? $('ticketToRideDeck')
          : doc.querySelector<HTMLElement>(`[data-market-index="${move.index}"]`)
        : move.kind === 'draw-tickets'
          ? $('ticketToRideDrawTickets')
          : null;
    drawOrigin = source
      ? { rect: source.getBoundingClientRect(), revision: room.state.revision }
      : null;
    pending = true;
    notice = '';
    render();
    clearTimeout(timer);
    timer = setTimeout(() => {
      pending = false;
      drawOrigin = null;
      notice = 'Aguardando confirmação. Confira a conexão.';
      void request('state');
      render();
    }, 12000);
    if (
      !(await request('move', {
        revision: room.state.revision,
        move: move as unknown as Record<string, unknown>,
      }))
    ) {
      pending = false;
      drawOrigin = null;
      clearTimeout(timer);
      render();
    }
  }

  function clearEffects() {
    for (const animation of effects) animation.cancel();
    effects.clear();
    clearSoundTimers();
  }

  function animate(
    node: Element,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
    remove = false,
  ) {
    if (typeof node.animate !== 'function') return;
    const animation = node.animate(frames, options);
    effects.add(animation);
    const clean = () => {
      effects.delete(animation);
      if (remove) node.remove();
    };
    animation.onfinish = clean;
    animation.oncancel = clean;
  }

  function cardBack(destination = false) {
    const n = el('div', destination ? 'tr-destination-card' : 'tr-train-card tr-deck');
    const image = el('img', 'tr-back-art');
    image.src = destination ? A.destinations : A.back;
    image.alt = '';
    image.width = 512;
    image.height = 768;
    image.setAttribute('aria-hidden', 'true');
    n.append(image);
    return n;
  }

  function trainCard(
    color: TicketToRideCardColor,
    count?: number,
    onClick?: () => void,
  ): HTMLElement {
    const n = onClick ? button('', onClick, 'tr-train-card') : el('div', 'tr-train-card');
    n.dataset.trainColor = color;
    if (!onClick) n.setAttribute('role', 'img');
    const picture = svg('svg', {
      viewBox: A.cards[color].join(' '),
      class: 'tr-train-art',
      'aria-hidden': 'true',
    });
    picture.append(svg('image', { href: A.fronts, width: 1024, height: 1536 }));
    n.append(picture, el('span', 'tr-card-name', D.names[color]));
    if (count !== undefined) {
      n.append(el('b', '', String(count)));
      n.setAttribute('aria-label', D.names[color] + ': ' + count + ' carta(s)');
    }
    return n;
  }

  function flyCard(
    source: DOMRect | undefined,
    targetElement: Element | null | undefined,
    color: TicketToRideCardColor | null | undefined,
    ticket = false,
    index = 0,
  ) {
    if (!source || !targetElement || !source.width || !source.height) return;
    const end = targetElement.getBoundingClientRect();
    if (!end.width || !end.height) return;
    const card = ticket ? cardBack(true) : color ? trainCard(color) : cardBack();
    card.classList.add('tr-card-flight');
    card.setAttribute('aria-hidden', 'true');
    Object.assign(card.style, {
      left: source.left + 'px',
      top: source.top + 'px',
      width: source.width + 'px',
      height: source.height + 'px',
    });
    $('ticketToRideScreen')?.append(card);
    const x = end.left + end.width / 2 - source.left - source.width / 2;
    const y = end.top + end.height / 2 - source.top - source.height / 2;
    animate(
      card,
      [
        { transform: 'translate(0,0) rotate(-6deg) scale(1.03)', opacity: 1 },
        {
          transform: `translate(${x * 0.52}px,${y * 0.35 - 48}px) rotate(7deg) scale(1.08)`,
          opacity: 1,
          offset: 0.52,
        },
        { transform: `translate(${x}px,${y}px) scale(.62) rotate(0deg)`, opacity: 0 },
      ],
      { duration: 540, delay: index * 85, easing: 'cubic-bezier(.2,.65,.25,1)', fill: 'both' },
      true,
    );
  }

  function ticketCurvePath(t: TicketToRideTicket): string {
    const [x1, y1] = A.cities[t.a];
    const [x2, y2] = A.cities[t.b];
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy) || 1;
    // Bow gently upward/inward for clean visual separation over the map.
    const lift = Math.min(72, Math.max(24, dist * 0.16));
    let nx = -dy / dist;
    let ny = dx / dist;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const cx = Math.max(40, Math.min(984, mx + nx * lift));
    const cy = Math.max(40, Math.min(643, my + ny * lift));
    return `M${x1} ${y1} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`;
  }

  function updateMapTickets() {
    const canvas = doc.querySelector<SVGSVGElement>('.tr-map');
    const overlay = canvas?.querySelector<SVGGElement>('.tr-ticket-overlay');
    if (!canvas || !overlay) return;
    const s = room?.state;
    const p = s ? mine(s) : null;
    const pendingList = p?.pending || [];
    const completedSet = new Set(p?.completed || []);

    const primaryId = hoverTicket || highlight || (pendingList.length ? pendingList[0] : null);
    const secondaryIds = pendingList.filter((id) => pendingPicks.has(id) && id !== primaryId);

    const highlightedCities = new Set<string>();
    const drawIds: { id: string; primary: boolean }[] = [];
    for (const id of secondaryIds) drawIds.push({ id, primary: false });
    if (primaryId) drawIds.push({ id: primaryId, primary: true });

    for (const { id } of drawIds) {
      const t = D.tickets.find((ticket) => ticket.id === id);
      if (t) {
        highlightedCities.add(t.a);
        highlightedCities.add(t.b);
      }
    }

    canvas.querySelectorAll<SVGCircleElement>('.tr-city').forEach((circle) => {
      const name = circle.getAttribute('aria-label') || '';
      const isHit = highlightedCities.has(name);
      circle.classList.toggle('tr-city-highlight', isHit);
      circle.setAttribute('r', isHit ? '11' : '5');
      circle.setAttribute('fill', isHit ? '#f7d47166' : 'transparent');
      circle.setAttribute('stroke', isHit ? '#d69c22' : 'transparent');
    });

    overlay.replaceChildren();
    for (const { id, primary } of drawIds) {
      const t = D.tickets.find((ticket) => ticket.id === id);
      if (!t) continue;
      const done = completedSet.has(id);
      const group = svg('g', {
        class:
          'tr-ticket-route-guide' +
          (primary ? ' tr-guide-primary' : ' tr-guide-selected') +
          (done ? ' tr-guide-complete' : ''),
      });
      const d = ticketCurvePath(t);
      group.append(
        svg('path', { d, class: 'tr-guide-halo' }),
        svg('path', { d, class: 'tr-guide-line' }),
      );

      const endpoints: readonly [string, 'origin' | 'dest'][] = [
        [t.a, 'origin'],
        [t.b, 'dest'],
      ];
      for (const [city, role] of endpoints) {
        const [x, y] = A.cities[city];
        const pin = svg('g', {
          class: `tr-guide-pin tr-guide-pin-${role}`,
          transform: `translate(${x} ${y})`,
        });
        if (primary) {
          pin.append(svg('circle', { r: 16, class: 'tr-guide-pulse' }));
        }
        pin.append(
          svg('circle', { r: primary ? 11.5 : 8.5, class: 'tr-guide-ring' }),
          svg('circle', { r: primary ? 5.2 : 3.8, class: 'tr-guide-dot' }),
        );
        group.append(pin);

        if (primary) {
          const textWidth = Math.max(70, city.length * 6.9 + 24);
          const half = textWidth / 2;
          const lx = Math.max(half + 14, Math.min(1010 - half, x));
          const placeAbove = y > 96;
          const ly = placeAbove ? y - 24 : y + 26;
          const badge = svg('g', {
            class: `tr-guide-label tr-guide-label-${role}`,
            transform: `translate(${lx.toFixed(1)} ${ly.toFixed(1)})`,
          });
          badge.append(
            svg('rect', {
              x: (-half).toFixed(1),
              y: -11.5,
              width: textWidth.toFixed(1),
              height: 21,
              rx: 10.5,
            }),
          );
          const lbl = svg('text', { x: 0, y: 2.5, 'text-anchor': 'middle' });
          lbl.textContent = city;
          badge.append(lbl);
          group.append(badge);
        }
      }
      overlay.append(group);
    }

    doc.querySelectorAll<HTMLElement>('.tr-ticket-option').forEach((opt) => {
      const id = opt.dataset.ticketId;
      opt.classList.toggle('tr-ticket-inspecting', Boolean(id && id === primaryId));
    });
  }

  function animateState(
    previous: TicketToRidePublicState | null | undefined,
    next: TicketToRidePublicState | null | undefined,
    origin: { rect?: DOMRect | undefined } | null,
  ) {
    const screen = $('ticketToRideScreen');
    if (
      !previous ||
      !next ||
      next.revision <= previous.revision ||
      !screen ||
      screen.classList.contains('hidden')
    ) {
      return;
    }

    const noMotion = reducedMotion();
    const fxLayer = doc.querySelector<SVGGElement>('.tr-map .tr-fx-layer');
    let claimedAny = false;

    // State acknowledgement, rather than clicks, is the source of visual & audio feedback.
    for (const id of Object.keys(next.claimed)) {
      if (!previous.claimed[id]) {
        claimedAny = true;
        const routeData = D.routes.find((r) => r.id === id);
        const ownerIdx = next.players.findIndex((pl) => pl.id === next.claimed[id]);
        const ownerColor = palette[ownerIdx] || '#e3ba70';
        const routeNode = doc.querySelector(`.tr-map [data-route="${id}"]`);
        const wagons = routeNode?.querySelectorAll('.tr-wagon-art');
        const count = routeData?.length ?? wagons?.length ?? 1;

        for (let i = 0; i < count; i++) {
          playSfx('ttr-wagon', i * 105);
        }
        playSfx('ttr-route-done', count * 105 + 65);

        if (!noMotion && routeData) {
          const geom = A.geometry(routeData);
          if (fxLayer) {
            const flash = svg('path', {
              d: geom.path,
              fill: 'none',
              stroke: ownerColor,
              'stroke-width': 16,
              'stroke-linecap': 'round',
              'stroke-linejoin': 'round',
              class: 'tr-route-flash',
            });
            fxLayer.append(flash);
            animate(
              flash,
              [
                { opacity: 0.9, strokeWidth: '18px' },
                { opacity: 0.45, strokeWidth: '12px', offset: 0.5 },
                { opacity: 0, strokeWidth: '6px' },
              ],
              { duration: Math.max(650, count * 115 + 320), easing: 'ease-out', fill: 'forwards' },
              true,
            );
          }

          wagons?.forEach((wagon, i) => {
            animate(
              wagon,
              [
                {
                  opacity: 0,
                  transform: 'translateY(-24px) scale(1.42)',
                  filter: 'brightness(1.55) drop-shadow(0 8px 5px rgba(0,0,0,0.45))',
                },
                {
                  opacity: 1,
                  transform: 'translateY(2.5px) scale(0.92)',
                  filter: 'brightness(1.25) drop-shadow(0 1px 1px rgba(0,0,0,0.6))',
                  offset: 0.62,
                },
                {
                  opacity: 1,
                  transform: 'translateY(-1.5px) scale(1.07)',
                  filter: 'brightness(1.1) drop-shadow(0 2px 2px rgba(0,0,0,0.5))',
                  offset: 0.82,
                },
                {
                  opacity: 1,
                  transform: 'translateY(0) scale(1)',
                  filter: 'brightness(1) drop-shadow(0 1.5px 1.5px rgba(0,0,0,0.48))',
                },
              ],
              {
                duration: 460,
                delay: i * 105,
                easing: 'cubic-bezier(.2,.85,.3,1)',
                fill: 'backwards',
              },
            );

            const slotPos = geom.wagons[i];
            if (fxLayer && slotPos) {
              const puff = svg('circle', {
                cx: slotPos.x,
                cy: slotPos.y,
                r: 5,
                fill: 'none',
                stroke: '#fff2cc',
                'stroke-width': 2.5,
                class: 'tr-wagon-puff',
              });
              fxLayer.append(puff);
              animate(
                puff,
                [
                  { opacity: 0, transform: 'scale(0.35)' },
                  { opacity: 0.85, transform: 'scale(1.2)', offset: 0.28 },
                  { opacity: 0, transform: 'scale(2.8)' },
                ],
                {
                  duration: 360,
                  delay: i * 105 + 230,
                  easing: 'ease-out',
                  fill: 'both',
                },
                true,
              );
            }
          });

          if (fxLayer) {
            const pts = D.points[routeData.length] ?? 0;
            const pop = svg('g', {
              class: 'tr-score-pop',
              transform: `translate(${geom.middle.x} ${geom.middle.y})`,
            });
            const badge = svg('g', { class: 'tr-score-pop-inner' });
            badge.append(
              svg('rect', {
                x: -26,
                y: -12,
                width: 52,
                height: 22,
                rx: 11,
                fill: ownerColor,
                stroke: '#fff4d4',
                'stroke-width': 1.8,
              }),
            );
            const label = svg('text', {
              x: 0,
              y: 3,
              'text-anchor': 'middle',
              fill: '#fff',
              'font-size': 11,
              'font-weight': 800,
            });
            label.textContent = `+${pts} pts`;
            badge.append(label);
            pop.append(badge);
            fxLayer.append(pop);
            animate(
              badge,
              [
                { opacity: 0, transform: 'translateY(4px) scale(0.7)' },
                { opacity: 1, transform: 'translateY(-14px) scale(1.08)', offset: 0.25 },
                { opacity: 1, transform: 'translateY(-24px) scale(1)', offset: 0.72 },
                { opacity: 0, transform: 'translateY(-38px) scale(0.95)' },
              ],
              {
                duration: 1050,
                delay: Math.max(120, (count - 1) * 95),
                easing: 'cubic-bezier(.16,.84,.3,1)',
                fill: 'both',
              },
              true,
            );
          }
        }
      }
    }

    const before = mine(previous);
    const after = mine(next);
    if (!before || !after) return;

    const counts = new Map<TicketToRideCardColor, number>();
    for (const color of before.hand || []) counts.set(color, (counts.get(color) || 0) + 1);
    const added: TicketToRideCardColor[] = [];
    for (const color of after.hand || []) {
      const existingCount = counts.get(color);
      if (existingCount) counts.set(color, existingCount - 1);
      else added.push(color);
    }

    const source = origin?.rect || $('ticketToRideDeck')?.getBoundingClientRect();
    let cardSfxIndex = 0;
    if (added.length) {
      added.forEach((color, i) => {
        playSfx('ttr-card', cardSfxIndex++ * 115);
        if (!noMotion) {
          flyCard(
            source,
            doc.querySelector(`.tr-hand [data-train-color="${color}"]`),
            color,
            false,
            i,
          );
        }
      });
    }

    for (const player of next.players) {
      if (
        player.id !== uid() &&
        player.handCount >
          (previous.players.find((p) => p.id === player.id)?.handCount ?? player.handCount)
      ) {
        const event = next.log.at(-1);
        const color = event?.kind === 'draw' && event.playerId === player.id ? event.card : null;
        playSfx('ttr-card', cardSfxIndex++ * 115);
        if (!noMotion) {
          flyCard(
            source,
            [...doc.querySelectorAll<HTMLElement>('.tr-player')].find(
              (n) => n.dataset.playerId === player.id,
            ),
            color,
          );
        }
      }
    }

    if (after.pending.length && !before.pending.length) {
      playSfx('ttr-ticket');
      if (!noMotion) {
        const deck = origin?.rect || $('ticketToRideDrawTickets')?.getBoundingClientRect();
        doc
          .querySelectorAll('.tr-ticket-option .tr-ticket')
          .forEach((ticket, i) => flyCard(deck, ticket, null, true, i));
      }
    } else if (!after.pending.length && before.pending.length) {
      playSfx('ttr-ticket');
    }

    if (!active(previous) && active(next) && !claimedAny && !added.length) {
      playSfx('ttr-turn', 160);
    }
  }

  function lobby(host: HTMLElement) {
    const intro = el('div', 'tr-intro');
    intro.append(
      el('span', 'tr-eyebrow', 'UMA VIAGEM PELO MAPA CLÁSSICO'),
      el('h2', '', 'De costa a costa.'),
      el(
        'p',
        '',
        'Colecione vagões, conecte cidades e guarde seus destinos em segredo. Cada trecho aproxima sua ferrovia de uma grande viagem.',
      ),
    );
    const metrics = el('div', 'tr-metrics');
    for (const t of ['2–5 viajantes', '45 vagões por pessoa', '30 bilhetes de destino']) {
      metrics.append(el('span', '', t));
    }
    intro.append(metrics);
    host.append(intro);

    const grid = el('div', 'tr-lobby');
    const create = el('section', 'tr-panel');
    create.append(el('span', 'tr-eyebrow', 'PRÓXIMA PARTIDA'), el('h3', '', 'Uma nova ferrovia'));
    const label = el('label', '', 'Lugares na mesa ');
    const select = el('select');
    select.id = 'ticketToRidePlayers';
    select.setAttribute('aria-label', 'Lugares na mesa');
    for (let i = 2; i <= 5; i++) {
      const o = el('option', '', String(i));
      o.value = String(i);
      select.append(o);
    }
    label.append(select);
    create.append(
      label,
      button(
        'Criar mesa',
        () => {
          unlockAudio();
          void request('create', { maxPlayers: Number(select.value) });
        },
        'tr-button tr-primary',
      ),
    );

    const join = el('section', 'tr-panel');
    join.append(
      el('span', 'tr-eyebrow', 'VIAJE COM AMIGOS'),
      el('h3', '', 'Embarcar com um código'),
    );
    const code = el('input');
    code.id = 'ticketToRideCode';
    code.placeholder = 'Código da mesa';
    code.maxLength = 10;
    code.setAttribute('aria-label', 'Código da mesa');
    join.append(
      code,
      button('Entrar na mesa', () => {
        unlockAudio();
        void request('join', { roomId: code.value.trim().toUpperCase() });
      }),
    );
    if (resume) {
      join.append(
        button(
          'Retomar minha mesa',
          () => {
            unlockAudio();
            void request('resume', { roomId: resume });
          },
          'tr-button tr-primary',
        ),
      );
    }
    grid.append(create, join);
    host.append(grid);

    const list = el('section', 'tr-open-tables');
    list.append(el('h3', '', 'Mesas aguardando partida'));
    if (!rooms.length) list.append(el('p', '', 'A estação está tranquila. Crie a primeira mesa.'));
    for (const r of rooms) {
      list.append(
        button(r.name + ' · ' + r.players + '/' + r.maxPlayers + ' · ' + r.id, () => {
          unlockAudio();
          void request('join', { roomId: r.id });
        }),
      );
    }
    host.append(list);
  }

  function ticketCard(id: string, complete = false) {
    const t = D.tickets.find((ticket) => ticket.id === id)!;
    const n = el('div', 'tr-ticket' + (complete ? ' tr-complete' : ''));
    const preview = svg('svg', {
      viewBox: '0 0 1024 683',
      class: 'tr-ticket-mini-map',
      'aria-hidden': 'true',
    });
    n.dataset.ticketId = id;
    preview.append(svg('image', { href: A.board, width: 1024, height: 683 }));
    preview.append(
      svg('path', {
        d: ticketCurvePath(t),
        fill: 'none',
        stroke: complete ? '#248f48' : '#b83c24',
        'stroke-width': 18,
        'stroke-dasharray': '36 22',
        'stroke-linecap': 'round',
        opacity: 0.9,
      }),
    );
    const endpoints: readonly [string, string][] = [
      [t.a, complete ? '#22a34c' : '#e09b20'],
      [t.b, complete ? '#22a34c' : '#d64532'],
    ];
    for (const [city, fill] of endpoints) {
      const [x, y] = A.cities[city];
      preview.append(
        svg('circle', {
          cx: x,
          cy: y,
          r: 30,
          fill,
          stroke: '#fff7d6',
          'stroke-width': 13,
        }),
      );
    }
    n.append(
      preview,
      el('span', 'tr-ticket-icon', complete ? '✓' : '↔'),
      el('strong', '', t.a + ' → ' + t.b),
      el('b', '', t.points + ' pts'),
    );
    return n;
  }

  function tickets(host: HTMLElement, _s: TicketToRidePublicState, p: TicketToRidePublicPlayer) {
    const playerTickets = p.tickets || [];
    const panel = el('section', 'tr-panel tr-tickets' + (p.pending.length ? ' tr-has-choice' : ''));
    panel.setAttribute('aria-label', 'Seus objetivos');
    panel.append(
      el('span', 'tr-eyebrow', 'SUAS VIAGENS'),
      el('h2', '', 'Objetivos'),
      el(
        'p',
        'tr-muted',
        p.completed.length +
          ' de ' +
          playerTickets.length +
          ' concluídos · clique para ver no mapa',
      ),
    );
    const collection = el('div', 'tr-ticket-collection');
    for (const id of playerTickets) {
      const n = button(
        '',
        () => {
          highlight = highlight === id ? null : id;
          hoverTicket = null;
          collection.querySelectorAll<HTMLButtonElement>('.tr-ticket-button').forEach((btn) => {
            btn.setAttribute('aria-pressed', String(btn.dataset.ticketId === highlight));
          });
          updateMapTickets();
        },
        'tr-ticket-button',
      );
      n.dataset.ticketId = id;
      n.append(ticketCard(id, p.completed.includes(id)));
      n.setAttribute('aria-pressed', String(highlight === id));
      n.onmouseenter = () => {
        hoverTicket = id;
        updateMapTickets();
      };
      n.onmouseleave = () => {
        if (hoverTicket === id) {
          hoverTicket = null;
          updateMapTickets();
        }
      };
      n.onfocus = () => {
        hoverTicket = id;
        updateMapTickets();
      };
      n.onblur = () => {
        if (hoverTicket === id) {
          hoverTicket = null;
          updateMapTickets();
        }
      };
      collection.append(n);
    }
    panel.append(collection);

    if (p.pending.length) {
      // Prune stale selections that no longer belong to the active pending offer.
      const pendingSet = new Set(p.pending);
      for (const id of [...pendingPicks]) {
        if (!pendingSet.has(id)) pendingPicks.delete(id);
      }
      const minKeep = Math.min(p.initial ? 2 : 1, p.pending.length);
      const choose = el('div', 'tr-ticket-choice');
      choose.id = 'ticketToRideChoice';
      choose.setAttribute('role', 'region');
      choose.setAttribute('aria-label', 'Escolha de destinos');
      choose.append(
        el('span', 'tr-eyebrow', p.initial ? 'BILHETES INICIAIS' : 'NOVOS BILHETES'),
        el('h3', '', p.initial ? 'Escolha seus destinos iniciais' : 'Novos destinos'),
        el(
          'p',
          'tr-choice-hint',
          (p.initial
            ? 'Mantenha pelo menos 2 dos 3 bilhetes. '
            : 'Mantenha pelo menos 1 bilhete. ') +
            'Passe ou selecione um bilhete para ver partida e destino no mapa.',
        ),
      );
      const optionsWrap = el('div', 'tr-ticket-options');
      let confirmBtn: HTMLButtonElement;
      const syncConfirm = () => {
        const count = pendingPicks.size;
        confirmBtn.disabled = locked() || count < minKeep;
        confirmBtn.textContent =
          count < minKeep
            ? `Confirmar destinos (${count}/${minKeep} mín.)`
            : `Confirmar ${count} destino${count > 1 ? 's' : ''}`;
      };
      for (const id of p.pending) {
        const label = el('label', 'tr-ticket-option');
        label.dataset.ticketId = id;
        const check = el('input');
        check.type = 'checkbox';
        check.value = id;
        check.checked = pendingPicks.has(id);
        label.classList.toggle('tr-ticket-checked', check.checked);
        check.onchange = () => {
          unlockAudio();
          if (check.checked) pendingPicks.add(id);
          else pendingPicks.delete(id);
          label.classList.toggle('tr-ticket-checked', check.checked);
          hoverTicket = id;
          syncConfirm();
          updateMapTickets();
        };
        label.onmouseenter = () => {
          hoverTicket = id;
          updateMapTickets();
        };
        label.onmouseleave = () => {
          if (hoverTicket === id) {
            hoverTicket = null;
            updateMapTickets();
          }
        };
        label.addEventListener('focusin', () => {
          hoverTicket = id;
          updateMapTickets();
        });
        const card = ticketCard(id);
        card.append(el('span', 'tr-ticket-map-cue', 'Ver no mapa'));
        label.append(check, card);
        optionsWrap.append(label);
      }
      choose.append(optionsWrap);
      confirmBtn = button(
        'Confirmar destinos',
        () => void commit({ kind: 'tickets', keep: [...pendingPicks] }),
        'tr-button tr-primary',
      );
      confirmBtn.id = 'ticketToRideKeep';
      syncConfirm();
      choose.append(confirmBtn);
      panel.append(choose);
    } else {
      pendingPicks.clear();
    }
    host.append(panel);
  }

  function map(s: TicketToRidePublicState) {
    const wrap = el('section', 'tr-map-wrap');
    const canvas = svg('svg', {
      viewBox: '0 0 1024 683',
      role: 'group',
      'aria-label': 'Ferrovias do mapa clássico dos Estados Unidos',
      class: 'tr-map',
    });
    const defs = svg('defs');
    for (const color of A.playerPieces) {
      const frame = A.pieceFrames[color === 'purple' ? 'blue' : color];
      const clipId = 'tr-piece-clip-' + color;
      const clip = svg('clipPath', { id: clipId, clipPathUnits: 'userSpaceOnUse' });
      const [x, y, width, height] = frame.clip;
      clip.append(svg('rect', { x, y, width, height }));
      defs.append(clip);
      const symbol = svg('symbol', { id: 'tr-piece-' + color, viewBox: frame.bounds.join(' ') });
      const level = svg('g', {
        transform: `rotate(${frame.rotation}) translate(${-frame.center[0]} ${-frame.center[1]})`,
      });
      const crop = svg('g', { 'clip-path': `url(#${clipId})` });
      const image = svg('image', { href: A.wagons, width: 768, height: 512 });
      if (color === 'purple') image.style.filter = 'hue-rotate(65deg)';
      crop.append(image);
      level.append(crop);
      symbol.append(level);
      defs.append(symbol);
    }
    canvas.append(defs);
    canvas.append(
      svg('image', {
        href: A.board,
        width: 1024,
        height: 683,
        class: 'tr-board-art',
        'aria-hidden': 'true',
      }),
    );
    for (const r of D.routes) {
      const owner = s.claimed[r.id];
      const player = s.players.findIndex((p) => p.id === owner);
      const geometry = A.geometry(r);
      const g = svg('g', {
        'data-route': r.id,
        role: 'button',
        tabindex: 0,
        'aria-label': `${r.a} — ${r.b} · ${r.length} ${D.names[r.color]}${owner ? ' · ' + s.players[player].name : ''}`,
        class: 'tr-route' + (owner ? ' tr-owned' : '') + (selection === r.id ? ' tr-selected' : ''),
      });
      g.append(
        svg('path', {
          d: geometry.path,
          fill: 'none',
          stroke: 'transparent',
          'stroke-width': 16,
          class: 'tr-route-path',
        }),
      );
      if (owner) {
        for (const wagon of geometry.wagons) {
          const slot = svg('g', {
            transform: `translate(${wagon.x} ${wagon.y}) rotate(${wagon.angle})`,
          });
          const art = svg('g', { class: 'tr-wagon-art' });
          art.append(
            svg('use', {
              href: '#tr-piece-' + A.playerPieces[player],
              x: -wagon.width / 2,
              y: -wagon.width * 0.215,
              width: wagon.width,
              height: wagon.width * 0.43,
              'aria-hidden': 'true',
            }),
          );
          slot.append(art);
          g.append(slot);
        }
      }
      g.append(
        svg('circle', {
          cx: geometry.middle.x,
          cy: geometry.middle.y,
          r: 8,
          fill: 'transparent',
          class: 'tr-route-target',
          'aria-hidden': 'true',
        }),
      );
      const choose = () => {
        unlockAudio();
        selection = r.id;
        notice = '';
        render();
        if (!target.matchMedia('(min-width: 1000px) and (min-aspect-ratio: 4/3)').matches) {
          $('ticketToRidePayment')?.scrollIntoView({
            block: 'nearest',
            behavior: reducedMotion() ? 'instant' : 'smooth',
          });
        }
      };
      (g as unknown as HTMLElement).onclick = choose;
      (g as unknown as HTMLElement).onkeydown = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          choose();
        }
      };
      canvas.append(g);
    }
    canvas.append(svg('g', { class: 'tr-fx-layer', 'aria-hidden': 'true' }));
    for (const [name, [x, y]] of Object.entries(A.cities)) {
      canvas.append(
        svg('circle', {
          cx: x,
          cy: y,
          r: 5,
          fill: 'transparent',
          stroke: 'transparent',
          'stroke-width': 3,
          class: 'tr-city',
          'aria-label': name,
        }),
      );
    }
    canvas.append(svg('g', { class: 'tr-ticket-overlay', 'aria-hidden': 'true' }));
    wrap.append(canvas);
    return wrap;
  }

  function payment(host: HTMLElement, s: TicketToRidePublicState, p: TicketToRidePublicPlayer) {
    const r = D.routes.find((route) => route.id === selection);
    if (!r) return;
    const panel = el('section', 'tr-panel tr-payment');
    panel.id = 'ticketToRidePayment';
    const meta = el('div', 'tr-payment-meta');
    const swatch = el('span', 'tr-route-swatch');
    swatch.dataset.routeColor = r.color;
    meta.append(
      swatch,
      el('span', '', r.length + ' vagões · +' + D.points[r.length] + ' pts · ' + D.names[r.color]),
    );
    panel.append(
      el('span', 'tr-eyebrow', 'CONSTRUIR FERROVIA'),
      el('h2', '', r.a + ' → ' + r.b),
      meta,
    );
    const options = R.payments(s, p, r);
    if (s.claimed[r.id]) {
      panel.append(el('p', '', 'Esta rota já tem uma ferrovia.'));
    } else if (!active(s) || s.drawn || p.pending.length) {
      panel.append(el('p', '', 'Construa no seu turno, antes de comprar cartas.'));
    } else if (!options.length) {
      panel.append(
        el(
          'p',
          '',
          'Você precisa de cartas e vagões suficientes. Rotas paralelas ficam bloqueadas em partidas com 2–3 pessoas e não podem pertencer à mesma pessoa.',
        ),
      );
    } else {
      const label = el('label', '', 'Pagamento ');
      const select = el('select');
      select.setAttribute('aria-label', 'Pagamento da rota');
      options.forEach((o, i) => {
        const opt = el(
          'option',
          '',
          r.length - o.locos + ' ' + D.names[o.color] + ' + ' + o.locos + ' locomotiva(s)',
        );
        opt.value = String(i);
        select.append(opt);
      });
      label.append(select);
      const pay = button(
        'Construir rota',
        () => void commit({ kind: 'claim', routeId: r.id, ...options[Number(select.value)] }),
        'tr-button tr-primary',
      );
      pay.id = 'ticketToRideClaim';
      pay.disabled = locked();
      panel.append(label, pay);
    }
    panel.append(
      button(
        'Fechar rota',
        () => {
          selection = null;
          render();
        },
        'tr-link',
      ),
    );
    host.append(panel);
  }

  function market(host: HTMLElement, s: TicketToRidePublicState, p: TicketToRidePublicPlayer) {
    const panel = el('section', 'tr-panel tr-supply');
    panel.setAttribute('aria-label', 'Compra de vagões');
    panel.append(
      el('span', 'tr-eyebrow', 'A ESTAÇÃO'),
      el('h2', '', 'Comprar vagões'),
      el(
        'p',
        'tr-muted',
        s.drawn ? 'Escolha a segunda carta.' : 'Duas cartas ou uma locomotiva aberta.',
      ),
    );
    const cards = el('div', 'tr-market');
    s.market.forEach((c, i) => {
      const n = trainCard(
        c,
        undefined,
        () => void commit({ kind: 'draw', source: 'market', index: i }),
      ) as HTMLButtonElement;
      n.dataset.marketIndex = String(i);
      n.setAttribute('aria-label', 'Comprar ' + D.names[c] + ' · carta ' + (i + 1));
      n.disabled = locked() || !active(s) || p.pending.length > 0 || (c === 'loco' && s.drawn > 0);
      cards.append(n);
    });
    const deck = button(
      '',
      () => void commit({ kind: 'draw', source: 'deck' }),
      'tr-train-card tr-deck',
    );
    deck.append(
      ...cardBack().childNodes,
      el('span', 'tr-card-name', 'MONTE FECHADO'),
      el('b', '', String(s.deckCount)),
    );
    deck.id = 'ticketToRideDeck';
    deck.setAttribute('aria-label', 'Comprar do monte fechado · ' + s.deckCount + ' cartas');
    deck.disabled =
      s.phase !== 'playing' ||
      locked() ||
      !active(s) ||
      p.pending.length > 0 ||
      (!s.deckCount && !s.discardCount);
    panel.append(deck, cards);
    if (!s.market.length && !s.deckCount && !s.discardCount && s.phase === 'playing') {
      const pass = button('Passar · sem cartas disponíveis', () => void commit({ kind: 'pass' }));
      pass.disabled =
        locked() || !active(s) || D.routes.some((r) => R.payments(s, p, r).length > 0);
      panel.append(pass);
    }
    host.append(panel);
  }

  function destinationDeck(
    host: HTMLElement,
    s: TicketToRidePublicState,
    p: TicketToRidePublicPlayer,
  ) {
    const panel = el('section', 'tr-panel tr-destination-deck');
    panel.setAttribute('aria-label', 'Pilha de cartas de destino');
    panel.append(el('span', 'tr-eyebrow', 'PRÓXIMA VIAGEM'), el('h2', '', 'Cartas de destino'));
    const take = button('', () => void commit({ kind: 'draw-tickets' }), 'tr-destination-card');
    take.append(
      ...cardBack(true).childNodes,
      el('span', '', 'COMPRAR DESTINOS'),
      el('strong', '', s.ticketCount + ' bilhetes'),
    );
    take.id = 'ticketToRideDrawTickets';
    take.setAttribute('aria-label', 'Comprar bilhetes · ' + s.ticketCount);
    take.disabled =
      s.phase !== 'playing' ||
      locked() ||
      !active(s) ||
      s.drawn > 0 ||
      p.pending.length > 0 ||
      !s.ticketCount;
    panel.append(take);
    host.append(panel);
  }

  function render() {
    const host = $('ticketToRideContent');
    if (!host) return;
    for (const animation of effects) {
      const animTarget = (animation.effect as KeyframeEffect | null)?.target;
      if (animTarget && host.contains(animTarget)) animation.cancel();
    }
    host.replaceChildren();
    $('ticketToRideScreen')?.classList.toggle('tr-at-table', Boolean(room?.state));
    const noticeEl = $('ticketToRideNotice');
    if (noticeEl) noticeEl.textContent = notice;
    const status = $('ticketToRideStatus');
    if (status) status.textContent = room ? 'MESA ' + room.id : 'ESTAÇÃO M&N';
    if (!room) {
      lobby(host);
      return;
    }

    const toolbar = el('div', 'tr-table-tools');
    toolbar.append(
      el('span', 'tr-room-code', 'Código: ' + room.id),
      button(
        room.state ? 'Sair da partida' : 'Sair da mesa',
        () => {
          if (!room?.state || target.confirm('Sair desta partida? Um bot assumirá seu lugar.')) {
            void request('leave');
          }
        },
        'tr-link',
      ),
    );
    host.append(toolbar);

    if (!room.state) {
      const wait = el('section', 'tr-panel');
      wait.append(
        el('span', 'tr-eyebrow', 'AGUARDANDO EMBARQUE'),
        el('h2', '', 'Sua mesa está pronta'),
      );
      for (const p of room.players) {
        wait.append(el('p', '', p.name + (p.online ? ' · online' : ' · reconectando')));
      }
      if (room.hostId === uid()) {
        wait.append(
          button(
            'Iniciar com bots',
            () => {
              unlockAudio();
              void request('start', { fillBots: true });
            },
            'tr-button tr-primary',
          ),
        );
        if (room.players.length >= 2) {
          wait.append(
            button('Iniciar com os presentes', () => {
              unlockAudio();
              void request('start');
            }),
          );
        }
      } else {
        wait.append(el('p', '', 'Aguardando o anfitrião iniciar.'));
      }
      host.append(wait);
      return;
    }

    const s = room.state;
    const p = mine(s);
    if (!p) return;

    const scores = el('div', 'tr-scoreboard');
    scores.setAttribute('aria-label', 'Placar dos viajantes');
    s.players.forEach((x, i) => {
      const isActive = s.phase === 'playing' && s.turn === i;
      const isMe = x.id === uid();
      const wagonPct = Math.max(0, Math.min(100, (x.trains / MAX_TRAINS) * 100));
      const lowWagons = x.trains <= 6;
      const criticalWagons = x.trains <= 2;
      const n = el(
        'article',
        'tr-player' +
          (isActive ? ' tr-active' : '') +
          (isMe ? ' tr-self' : '') +
          (criticalWagons ? ' tr-wagons-critical' : lowWagons ? ' tr-wagons-low' : ''),
      );
      n.dataset.playerId = x.id;
      n.style.setProperty('--player', palette[i]);

      const head = el('div', 'tr-player-head');
      const identity = el('div', 'tr-player-id');
      const nameRow = el('div', 'tr-player-name-row');
      nameRow.append(createWagonGlyphSvg(), el('strong', '', x.name));
      if (isMe) nameRow.append(el('span', 'tr-badge tr-badge-self', 'VOCÊ'));
      else if (x.bot) nameRow.append(el('span', 'tr-badge tr-badge-bot', 'BOT'));
      identity.append(nameRow);

      const scoreBadge = el('div', 'tr-player-score');
      scoreBadge.append(el('b', '', String(x.score)), el('span', '', 'pts'));
      head.append(identity, scoreBadge);

      const meter = el('div', 'tr-wagon-meter');
      meter.setAttribute('aria-hidden', 'true');
      const fill = el('span', 'tr-wagon-meter-fill');
      fill.style.width = wagonPct.toFixed(1) + '%';
      meter.append(fill);

      const stats = el('small', 'tr-player-stats');
      stats.append(
        el('span', 'tr-stat-wagons', `${x.trains} vagões`),
        el('span', 'tr-stat-sep', '·'),
        el('span', 'tr-stat-cards', `${x.handCount} cartas`),
        el('span', 'tr-stat-sep', '·'),
        el('span', 'tr-stat-tickets', `${x.ticketCount} destinos`),
      );

      n.append(head, meter, stats);
      scores.append(n);
    });

    const isMyTurn = active(s);
    const isFinal = s.finalTurns !== null && s.phase !== 'finished';
    const instruction =
      s.phase === 'setup'
        ? 'Escolha os destinos iniciais na lateral para começar.'
        : s.phase === 'finished'
          ? 'Viagem concluída. Veja os destinos revelados.'
          : isMyTurn
            ? p.pending.length
              ? 'Escolha os novos destinos na lateral.'
              : s.drawn
                ? 'Sua vez · escolha a segunda carta.'
                : 'Sua vez · compre cartas, construa uma rota ou compre destinos.'
            : 'Vez de ' + s.players[s.turn].name;
    const turn = el(
      'p',
      'tr-turn' + (isMyTurn ? ' tr-turn-mine' : '') + (isFinal ? ' tr-turn-final' : ''),
      instruction + (isFinal ? ' · Rodada final: ' + s.finalTurns + ' turno(s) restante(s)' : ''),
    );
    turn.setAttribute('role', 'status');
    host.append(turn);

    const layout = el('div', 'tr-layout' + (p.pending.length ? ' tr-choosing-tickets' : ''));
    const board = el('div', 'tr-board-column');
    const side = el('aside', 'tr-sidebar');
    board.append(map(s));
    payment(board, s, p);

    const hand = el('section', 'tr-panel tr-hand');
    hand.setAttribute('aria-label', 'Suas cartas compradas');
    hand.append(
      el('span', 'tr-eyebrow', 'SUA MÃO'),
      el('h2', '', 'Seus vagões'),
      el('p', 'tr-muted', p.handCount + ' cartas · mão privada'),
    );
    const cards = el('div', 'tr-hand-cards');
    const playerHand = p.hand || [];
    for (const color of [...D.colors, 'loco'] as const) {
      const count = playerHand.filter((c) => c === color).length;
      if (count) cards.append(trainCard(color, count));
    }
    if (!playerHand.length) cards.append(el('p', 'tr-muted', 'Compre cartas na estação.'));
    hand.append(cards);

    market(side, s, p);
    const players = el('aside', 'tr-players-column');
    players.append(scores);
    layout.append(hand, board, side, players);
    tickets(layout, s, p);
    destinationDeck(layout, s, p);
    host.append(layout);

    if (s.phase === 'finished' && s.results) {
      const results = el('section', 'tr-panel tr-results');
      results.id = 'ticketToRideResults';
      results.append(
        el(
          'h2',
          '',
          s.winners.map((id) => s.players.find((pl) => pl.id === id)?.name).join(' e ') +
            ' · vitória!',
        ),
      );
      for (const result of s.results) {
        const item = el('article');
        item.append(
          el(
            'h3',
            '',
            (s.players.find((pl) => pl.id === result.id)?.name || '') +
              ' · ' +
              result.total +
              ' pontos',
          ),
          el(
            'p',
            '',
            result.routeScore +
              ' de rotas + ' +
              result.ticketScore +
              ' de destinos + ' +
              result.bonus +
              ' de maior caminho (' +
              result.longest +
              ' vagões)',
          ),
        );
        for (const t of result.tickets) item.append(ticketCard(t.id, t.complete));
        results.append(item);
      }
      board.append(results);
    }

    const log = el('details', 'tr-log');
    log.append(el('summary', '', 'Diário da viagem'));
    for (const e of [...s.log].reverse().slice(0, 8)) {
      const who = s.players.find((pl) => pl.id === e.playerId)?.name;
      if (e.kind === 'claim') {
        const r = D.routes.find((route) => route.id === e.routeId);
        if (r) {
          log.append(
            el('p', '', who + ' conectou ' + r.a + ' a ' + r.b + ' · +' + e.points + ' pts'),
          );
        }
      } else {
        log.append(
          el(
            'p',
            '',
            who +
              (e.kind === 'final'
                ? ' iniciou a rodada final.'
                : e.card
                  ? ' comprou ' + D.names[e.card] + '.'
                  : ' comprou uma carta fechada.'),
          ),
        );
      }
    }
    players.append(log);
    updateMapTickets();
  }

  let observer: MutationObserver | undefined;
  let unsubscribeNetwork: (() => void) | undefined;

  const onFullscreenChange = () => {
    const screen = $('ticketToRideScreen');
    const full = doc.fullscreenElement === screen;
    const fsBtn = $('ticketToRideFullscreen');
    if (fsBtn) {
      fsBtn.textContent = full ? 'Sair da tela cheia' : 'Tela cheia';
      fsBtn.setAttribute('aria-pressed', String(full));
    }
    clearEffects();
  };

  const onAuthChange = () => {
    if (!uid()) {
      clearEffects();
      room = null;
      resume = null;
      pending = false;
      drawOrigin = null;
      clearTimeout(timer);
      selection = null;
      highlight = null;
      hoverTicket = null;
      pendingPicks.clear();
      render();
    }
  };

  function bind() {
    const playBtn = $('playTicketToRide');
    if (playBtn) playBtn.onclick = open;
    const backBtn = $('ticketToRideBack');
    if (backBtn) backBtn.onclick = () => runtime.TronoGames?.openLibrary();
    const rulesBtn = $('ticketToRideRulesButton');
    const rulesDialog = $('ticketToRideRulesDialog') as HTMLDialogElement | null;
    if (rulesBtn && rulesDialog) {
      rulesBtn.onclick = () => rulesDialog.showModal();
      const closeBtn = rulesDialog.querySelector<HTMLElement>('[data-close]');
      if (closeBtn) closeBtn.onclick = () => rulesDialog.close();
    }
    const fsBtn = $('ticketToRideFullscreen');
    if (fsBtn) {
      fsBtn.onclick = async () => {
        const screen = $('ticketToRideScreen');
        if (!screen) return;
        try {
          if (doc.fullscreenElement === screen) await doc.exitFullscreen();
          else await screen.requestFullscreen();
        } catch {
          notice = 'Tela cheia indisponível neste dispositivo.';
          render();
        }
      };
    }
    doc.addEventListener('fullscreenchange', onFullscreenChange);

    const screen = $('ticketToRideScreen');
    if (screen) {
      observer = new MutationObserver(() => {
        if (screen.classList.contains('hidden')) {
          clearEffects();
          if (doc.fullscreenElement === screen) void doc.exitFullscreen().catch(() => {});
          if (rulesDialog?.open) rulesDialog.close();
        }
      });
      observer.observe(screen, { attributes: true, attributeFilter: ['class'] });
    }

    unsubscribeNetwork = runtime.TronoNetwork?.onMessage((msg) => {
      if (msg.type === 'ticket-to-ride-state') {
        const nextRoom = msg.room as TicketToRideRoom;
        const previous = room?.id === nextRoom.id ? room.state : null;
        const event = nextRoom.state?.log.at(-1);
        const index = event?.card && previous ? previous.market.indexOf(event.card) : -1;
        const source =
          index >= 0
            ? doc.querySelector<HTMLElement>(`[data-market-index="${index}"]`)
            : $('ticketToRideDeck');
        const origin =
          drawOrigin?.revision === previous?.revision
            ? drawOrigin
            : { rect: source?.getBoundingClientRect() };
        room = nextRoom;
        resume = room.id;
        pending = false;
        if (!previous || (room.state && room.state.revision > previous.revision)) {
          drawOrigin = null;
        }
        clearTimeout(timer);
        if (
          previous &&
          Object.keys(room.state?.claimed || {}).some((id) => !previous.claimed[id])
        ) {
          selection = null;
        }
        const nextMine = room.state ? mine(room.state) : null;
        if (!nextMine?.pending.length) {
          hoverTicket = null;
          pendingPicks.clear();
        }
        render();
        animateState(previous, room.state, origin);
      }
      if (msg.type === 'ticket-to-ride-rooms') {
        rooms = (msg.rooms as TicketToRideOpenRoom[]) || [];
        resume = (msg.resumeId as string | null) ?? null;
        if (!room) render();
      }
      if (msg.type === 'ticket-to-ride-left') {
        clearEffects();
        room = null;
        resume = null;
        pending = false;
        drawOrigin = null;
        clearTimeout(timer);
        selection = null;
        highlight = null;
        hoverTicket = null;
        pendingPicks.clear();
        notice = (msg.reason as string) || '';
        render();
        void request('list');
      }
      if (msg.type === 'ticket-to-ride-error') {
        notice = (msg.message as string) || '';
        pending = false;
        drawOrigin = null;
        clearTimeout(timer);
        if (msg.code === 'TICKET_TO_RIDE_STALE') void request('state');
        render();
      }
      if (msg.type === 'connection' && !msg.connected && room) {
        pending = false;
        drawOrigin = null;
        notice = 'Conexão interrompida. Retome sua mesa em até 90 segundos.';
        render();
      }
      if (msg.type === 'auth-result' && msg.ok) {
        if (room) void request('resume', { roomId: room.id });
        else if (!$('ticketToRideScreen')?.classList.contains('hidden')) void request('list');
      }
    });

    target.addEventListener('trono-auth-change', onAuthChange);
    render();
  }

  target.addEventListener('trono:ready', bind, { once: true });

  const controller: TronoTicketToRideController = {
    open,
    get room() {
      return room;
    },
  };
  runtime.TronoTicketToRide = controller;

  const dispose = () => {
    target.removeEventListener('trono:ready', bind);
    target.removeEventListener('trono-auth-change', onAuthChange);
    doc.removeEventListener('fullscreenchange', onFullscreenChange);
    observer?.disconnect();
    unsubscribeNetwork?.();
    clearEffects();
    clearTimeout(timer);
    if (runtime.TronoTicketToRide === controller) delete runtime.TronoTicketToRide;
    installed.delete(target);
  };
  installed.set(target, dispose);
  return dispose;
}
