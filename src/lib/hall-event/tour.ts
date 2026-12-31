/**
 * Pure tour step definitions, persistence helpers and spotlight placement math
 * for the post-update interactive guided tour of the Medieval Hall.
 */

export const HALL_TOUR_STORAGE_KEY = 'mnHallEvent2027TourSeenV1';

export interface HallTourWorldRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface HallTourStep {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** CSS selector for DOM HUD targets (e.g. "[data-hall-open-settings]"). */
  readonly selector?: string;
  /** Optional world-space rectangle in the 2.5D Hall canvas (1260x720 Room 1). */
  readonly worldRect?: HallTourWorldRect;
  readonly preferredSide: 'bottom' | 'top' | 'left' | 'right';
}

export const HALL_TOUR_STEPS: readonly HallTourStep[] = Object.freeze([
  {
    id: 'settings',
    title: 'Configurações de Áudio e Vídeo',
    description:
      'A opção de configurações permanece a mesma — microfone, áudio, câmera e transmissão — só mudou de lugar. Você também pode acessar pela bancada à esquerda do Salão.',
    selector: '[data-hall-open-settings]',
    preferredSide: 'bottom',
  },
  {
    id: 'table',
    title: 'Mesa da Corte & Voz Aberta',
    description:
      'Aproxime-se da mesa para sentar e entrar na call com voz aberta (sem push-to-talk). Depois de entrar, você pode andar pelo salão sem cair da call — só sai clicando no botão "Levantar".',
    worldRect: { x: 455, y: 375, w: 390, h: 180 },
    preferredSide: 'top',
  },
  {
    id: 'tvs',
    title: 'TVs de Transmissão ao Vivo',
    description:
      'Quem compartilhar a tela aparece nas 3 TVs acima da mesa. Clique em qualquer TV para assistir em janela arrastável e redimensionável, Tela Cheia ou Picture-in-Picture.',
    worldRect: { x: 405, y: 210, w: 490, h: 92 },
    preferredSide: 'bottom',
  },
  {
    id: 'avatar',
    title: 'Personalize Seu Avatar',
    description:
      'Clique em "Meu Avatar" (ou no espelho à direita) para escolher corte de cabelo, barba, rosto, altura, porte físico, roupas e acessórios — tudo 100% privado.',
    selector: '[data-hall-open-avatar]',
    preferredSide: 'bottom',
  },
  {
    id: 'chat',
    title: 'Chat #Geral e Membros',
    description:
      'O chat de texto #Geral e a lista de membros online abrem em painel lateral rápido, sem precisar sair do Salão nem interromper sua conversa.',
    selector: '[data-hall-open-chat]',
    preferredSide: 'bottom',
  },
  {
    id: 'games-room',
    title: 'Sala de Jogos Multiplayer',
    description:
      'Clique aqui ou atravesse pela porta à direita para entrar na Sala de Jogos. Chegue perto de qualquer mesa e aperte E para jogar mantendo a call ativa!',
    selector: '[data-hall-switch-room]',
    preferredSide: 'bottom',
  },
]);

export function readHallTourSeen(
  storage: Pick<Storage, 'getItem'> | null | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(HALL_TOUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function markHallTourSeen(
  storage: Pick<Storage, 'setItem'> | null | undefined = typeof localStorage !== 'undefined'
    ? localStorage
    : null,
): void {
  if (!storage) return;
  try {
    storage.setItem(HALL_TOUR_STORAGE_KEY, '1');
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export interface SpotlightRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface TourCardPlacement {
  readonly left: number;
  readonly top: number;
  readonly arrowSide: 'top' | 'bottom' | 'left' | 'right';
  readonly arrowOffset: number;
}

export function computeTourCardPlacement(
  target: SpotlightRect,
  viewportW: number,
  viewportH: number,
  preferredSide: HallTourStep['preferredSide'],
  cardW = 340,
  cardH = 178,
): TourCardPlacement {
  const pad = 16;
  const gap = 22;
  const targetCx = target.left + target.width / 2;
  const targetCy = target.top + target.height / 2;

  const fitsBottom = target.top + target.height + gap + cardH <= viewportH - pad;
  const fitsTop = target.top - gap - cardH >= pad;
  const fitsRight = target.left + target.width + gap + cardW <= viewportW - pad;
  const fitsLeft = target.left - gap - cardW >= pad;

  let side = preferredSide;
  if (side === 'bottom' && !fitsBottom) side = fitsTop ? 'top' : fitsLeft ? 'left' : 'bottom';
  else if (side === 'top' && !fitsTop) side = fitsBottom ? 'bottom' : fitsRight ? 'right' : 'top';
  else if (side === 'right' && !fitsRight)
    side = fitsLeft ? 'left' : fitsBottom ? 'bottom' : 'right';
  else if (side === 'left' && !fitsLeft)
    side = fitsRight ? 'right' : fitsBottom ? 'bottom' : 'left';

  if (side === 'bottom' || side === 'top') {
    const rawLeft = targetCx - cardW / 2;
    const left = Math.max(pad, Math.min(viewportW - cardW - pad, Math.round(rawLeft)));
    const top =
      side === 'bottom'
        ? Math.min(viewportH - cardH - pad, Math.round(target.top + target.height + gap))
        : Math.max(pad, Math.round(target.top - cardH - gap));
    const arrowOffset = Math.max(24, Math.min(cardW - 24, Math.round(targetCx - left)));
    return {
      left,
      top,
      arrowSide: side === 'bottom' ? 'top' : 'bottom',
      arrowOffset,
    };
  }

  const rawTop = targetCy - cardH / 2;
  const top = Math.max(pad, Math.min(viewportH - cardH - pad, Math.round(rawTop)));
  const left =
    side === 'right'
      ? Math.min(viewportW - cardW - pad, Math.round(target.left + target.width + gap))
      : Math.max(pad, Math.round(target.left - cardW - gap));
  const arrowOffset = Math.max(24, Math.min(cardH - 24, Math.round(targetCy - top)));
  return {
    left,
    top,
    arrowSide: side === 'right' ? 'left' : 'right',
    arrowOffset,
  };
}
