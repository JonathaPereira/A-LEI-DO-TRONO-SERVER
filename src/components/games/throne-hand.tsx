import { useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import type { ThroneHand } from '../../lib/games/throne-hand';
import { throneSuits } from '../../lib/games/throne-choice-protocol';
import { GameDialog } from './game-dialog';

const names = { cetro: 'Cetro', chave: 'Chave', lamina: 'Lâmina', mascara: 'Máscara' };
const actions = {
  none: 'Nenhuma',
  sigilo: 'Sigilo',
  plus: 'Manobra +3',
  minus: 'Manobra -3',
  coringa: 'Coringa',
};
export function ThroneHandContents({
  controller,
  dialogHost,
  mode,
}: {
  controller: ThroneHand;
  dialogHost: HTMLElement;
  mode: 'local' | 'online';
}) {
  const s = useSyncExternalStore(
      controller.subscribe,
      controller.getSnapshot,
      controller.getSnapshot,
    ),
    c = s.mode === mode ? s.context : null;
  const local = mode === 'local',
    demo = local && s.mode === mode && s.demo,
    dialogId = local ? 'throneLocalHandDialog' : 'throneHandDialog';
  const awaiting = !!c && !c.automaticReserve && c.phase === 'await-play' && c.turn === c.you,
    usable = awaiting && (c.canUseInfluence || c.canUseCoringa) && !s.pending,
    isCoringa = !!c && s.action === 'coringa',
    hidden = !!c && s.action !== 'none' && !isCoringa,
    usingInfluence = !!c && s.action !== 'none';
  const legal = c
    ? isCoringa
      ? c.coringaLegal
      : hidden
        ? c.hiddenLegal.filter(
            (id) => !c.opening || c.hand.find((card) => card.id === id)?.suit === s.declaredSuit,
          )
        : c.legal
    : [];
  const hand = c ? [...c.hand] : [];
  if (s.sorted)
    hand.sort(
      (a, b) => throneSuits.indexOf(a.suit) - throneSuits.indexOf(b.suit) || a.value - b.value,
    );
  const instruction =
    s.notice ||
    (s.pending
      ? 'Enviando jogada ao servidor...'
      : awaiting
        ? isCoringa
          ? s.declaredSuit
            ? `Coringa (${names[s.declaredSuit]}): escolha qualquer carta elegível (jogada aberta).`
            : 'Coringa: escolha o naipe que sua carta assumirá.'
          : hidden && c.opening
            ? s.declaredSuit
              ? `${actions[s.action]}: escolha uma carta de ${names[s.declaredSuit]}.`
              : 'Influência ativa: anuncie primeiro o naipe.'
            : 'Sua vez: escolha uma carta válida.'
        : c?.automaticReserve && c.phase === 'await-play' && c.turn === c.you
          ? 'A Reserva será jogada automaticamente.'
          : c?.phase === 'game-over'
            ? 'Partida encerrada.'
            : 'Aguarde sua vez.');
  const maxInf = c?.maxInfluence ?? 3;
  const status = !c
    ? `0/${maxInf} • indisponível`
    : c.influenceBlocked
      ? `${c.influence}/${maxInf} • ${c.decreeName} bloqueia o uso`
      : !c.influence
        ? `0/${maxInf} • ganhe 1 ao ficar sem Coroa/Sombra`
        : usingInfluence
          ? `${c.influence}/${maxInf} • ${actions[s.action]} selecionado`
          : c.influence === 1
            ? `1/${maxInf} • Sigilo disponível`
            : c.influence === 2
              ? `2/${maxInf} • Sigilo ou Manobra disponíveis`
              : `${c.influence}/${maxInf} • Sigilo, Manobra ou Coringa disponíveis`;
  return (
    <>
      <div className="hand-toolbar">
        <div>
          <strong id={local ? 'handTitle' : undefined}>
            {demo
              ? 'Modo demonstração'
              : `Sua mão • ${hand.length}${c?.reserve ? ' + Reserva' : ''}`}
          </strong>
          <span id={local ? 'instructionText' : 'throneHandInstruction'} role="status">
            {demo ? 'Acompanhe a Crônica da Corte.' : instruction}
          </span>
        </div>
        <div className="hand-actions">
          <button
            className="small-btn"
            id={local ? 'sortHandBtn' : 'throneHandSort'}
            disabled={!c || demo}
            onClick={() => controller.sort()}
          >
            Ordenar
          </button>
          <label
            id={local ? 'influenceToggleWrap' : 'throneHandInfluenceWrap'}
            className={`influence-toggle ${c && c.influence >= 1 && !c.influenceBlocked ? 'ready' : ''} ${usable && c.opening ? 'opening-ready' : ''} ${!usable ? 'disabled' : ''}`}
          >
            <input
              type="checkbox"
              id={local ? 'influenceToggle' : 'throneHandInfluence'}
              disabled={!usable}
              checked={!!c && (usingInfluence || !!s.dialog)}
              onChange={(e) => c && controller.toggleInfluence(c, e.target.checked)}
            />
            <span className="influence-emblem">✦</span>
            <span className="influence-copy">
              <strong>INFLUÊNCIA</strong>
              <small id={local ? 'influenceStatusText' : undefined}>{demo ? '—' : status}</small>
            </span>
            <span className="influence-action">USAR</span>
          </label>
        </div>
      </div>
      <div
        id={local ? 'humanHand' : 'throneOnlineHandCards'}
        className="hand"
        aria-label="Sua mão"
        aria-busy={s.pending}
      >
        {demo && (
          <div className="throne-demo-hand">
            Modo simulação: quatro casas jogam automaticamente.
          </div>
        )}
        {hand.map((card) => {
          const locked = !awaiting || s.pending || !!s.dialog || !s.visible,
            illegal = awaiting && !legal.includes(card.id);
          return (
            <button
              type="button"
              key={card.id}
              data-card={card.id}
              disabled={locked || illegal}
              className={`hand-card ${card.public ? 'public' : ''} ${card.publicReason === 'Corte Aberta' ? 'corte-open-hand' : ''} ${card.publicReason === 'Desafio' ? 'desafio-open-hand' : ''} ${illegal ? 'illegal' : ''} ${locked ? 'locked' : ''}`}
              onClick={(event) => {
                const r = event.currentTarget.getBoundingClientRect();
                if (c)
                  controller.play(c, card.id, {
                    left: r.left,
                    top: r.top,
                    width: r.width,
                    height: r.height,
                  });
              }}
            >
              <img
                src={`assets/cards/${card.suit}_${String(card.value).padStart(2, '0')}.webp`}
                alt={`${names[card.suit]} ${card.value}${card.publicReason ? ' • ' + card.publicReason : ''}`}
              />
            </button>
          );
        })}
      </div>
      {createPortal(
        <GameDialog
          id={dialogId}
          className="throne-choice-dialog"
          aria-labelledby={`${dialogId}Title`}
          visible={!!c && !!s.dialog && s.visible}
          onDismiss={() => controller.dismiss()}
        >
          <div className="modal-card">
            <h2 id={`${dialogId}Title`}>
              {s.dialog === 'suit'
                ? isCoringa
                  ? 'Escolha o naipe do Coringa'
                  : 'Anuncie o naipe'
                : 'Influência da Corte'}
            </h2>
            <p>
              {s.dialog === 'suit'
                ? isCoringa
                  ? 'A carta será jogada aberta mantendo seu valor impresso e assumirá o naipe escolhido (ignora a obrigação de seguir naipe).'
                  : 'Ao abrir a vaza com Influência, anuncie o naipe real da carta antes de jogá-la.'
                : 'Escolha como gastar suas fichas de Influência. Sigilo e Manobra jogam a carta oculta; Coringa joga a carta aberta com qualquer naipe.'}
            </p>
            <div className="choice-grid">
              {c && s.dialog === 'influence' && (
                <>
                  {c.canUseInfluence && (
                    <button
                      className="choice-card"
                      data-influence="sigilo"
                      onClick={() => controller.chooseInfluence(c, 'sigilo')}
                    >
                      <strong>Sigilo — gastar 1</strong>
                      <span>Jogue a carta oculta sem mudar o valor.</span>
                    </button>
                  )}
                  {c.canUseManeuver && (
                    <>
                      <button
                        className="choice-card"
                        data-influence="plus"
                        onClick={() => controller.chooseInfluence(c, 'plus')}
                      >
                        <strong>Manobra +3 — gastar 2</strong>
                        <span>Soma +3 ao valor (pode ultrapassar 12, até 15).</span>
                      </button>
                      <button
                        className="choice-card"
                        data-influence="minus"
                        onClick={() => controller.chooseInfluence(c, 'minus')}
                      >
                        <strong>Manobra -3 — gastar 2</strong>
                        <span>Subtrai 3 do valor (pode ir abaixo de 1, até -2).</span>
                      </button>
                    </>
                  )}
                  {c.canUseCoringa && (
                    <button
                      className="choice-card"
                      data-influence="coringa"
                      onClick={() => controller.chooseInfluence(c, 'coringa')}
                    >
                      <strong>Coringa — gastar 3</strong>
                      <span>
                        Jogue aberta mantendo o valor e assumindo qualquer naipe (ignora seguir
                        naipe).
                      </span>
                    </button>
                  )}
                </>
              )}
              {c &&
                s.dialog === 'suit' &&
                throneSuits
                  .filter((suit) =>
                    isCoringa
                      ? suit !== c.forbiddenLeadSuit
                      : c.hand.some(
                          (card) => card.suit === suit && c.hiddenLegal.includes(card.id),
                        ),
                  )
                  .map((suit) => (
                    <button
                      key={suit}
                      className="choice-card suit-choice"
                      data-suit={suit}
                      onClick={() => controller.chooseSuit(c, suit)}
                    >
                      <span
                        className="suit-glyph"
                        style={{
                          color:
                            suit === 'cetro'
                              ? '#d4a63f'
                              : suit === 'chave'
                                ? '#2f8a5f'
                                : suit === 'lamina'
                                  ? '#c84b4b'
                                  : '#9b6bc2',
                        }}
                      >
                        {suit === 'cetro'
                          ? '♜'
                          : suit === 'chave'
                            ? '⚿'
                            : suit === 'lamina'
                              ? '⚔'
                              : '◉'}
                      </span>
                      <strong>{names[suit]}</strong>
                    </button>
                  ))}
            </div>
            <button className="small-btn" onClick={() => controller.dismiss()}>
              Cancelar
            </button>
          </div>
        </GameDialog>,
        dialogHost,
      )}
    </>
  );
}
