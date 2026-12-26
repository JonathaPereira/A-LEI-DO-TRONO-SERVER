import { createPortal } from 'react-dom';
import type { ThronePublicPlayer } from '../../types/throne-match';
import type { ThroneSeatsSnapshot } from '../../types/throne-seats';

const names = { cetro: 'Cetro', chave: 'Chave', lamina: 'Lâmina', mascara: 'Máscara' };

function PlayerDetails({
  player: p,
  local,
  maxInfluence,
}: {
  player: ThronePublicPlayer;
  local: boolean;
  maxInfluence: number;
}) {
  const cap = Math.max(maxInfluence, p.influence);
  const slots = Array.from({ length: cap }, (_, i) => i);
  const pairs = Math.min(p.totalCrowns, p.totalShadows);
  const prestige = p.totalCrowns + p.totalShadows + 2 * pairs;
  const influenceTip =
    p.influence >= 3
      ? `Influência ${p.influence}/${cap}: pode usar Sigilo (1), Manobra +3/-3 (2) ou Coringa (3).`
      : p.influence === 2
        ? `Influência 2/${cap}: pode usar Sigilo (1) ou Manobra +3/-3 (2). Com 3 fichas, libera Coringa.`
        : p.influence === 1
          ? `Influência 1/${cap}: já pode usar Sigilo para jogar uma carta oculta.`
          : `Influência ${p.influence}/${cap}. Quem termina a vaza sem Coroa nem Sombra ganha 1, até o máximo de 3 (4 com Favor Real).`;
  return (
    <>
      <div className="player-name">
        <span title={p.name}>{p.name}</span>
        <small className={local ? 'badge-local' : p.ai ? 'badge-ai' : 'badge-online'}>
          {p.ai ? 'IA' : local ? 'VOCÊ' : 'ONLINE'}
        </small>
      </div>
      <div className="score-board">
        <div className="score-tile crown-score" title={`Coroas totais: ${p.totalCrowns}`}>
          <span className="score-icon">♛</span>
          <div>
            <small>COROAS</small>
            <strong>{p.totalCrowns}</strong>
          </div>
        </div>
        <div className="score-tile shadow-score" title={`Sombras totais: ${p.totalShadows}`}>
          <span className="score-icon">☾</span>
          <div>
            <small>SOMBRAS</small>
            <strong>{p.totalShadows}</strong>
          </div>
        </div>
        <div
          className="prestige-score"
          title={`Prestígio = ${p.totalCrowns} Coroas + ${p.totalShadows} Sombras + 2×${pairs} pares = ${prestige}`}
        >
          <small>PRESTÍGIO</small>
          <strong>{prestige}</strong>
          <em className="pairs-chip">{pairs === 1 ? '1 par' : `${pairs} pares`}</em>
        </div>
      </div>
      <div
        className={`influence-meter ${p.influence >= 2 ? 'ready' : ''} ${p.influence >= 3 ? 'coringa-ready' : ''}`}
        data-tooltip={influenceTip}
        tabIndex={0}
      >
        <span className="influence-mark">✦</span>
        <span className="influence-label">INFLUÊNCIA</span>
        <span className="influence-pips">
          {slots.map((i) => (
            <i key={i} className={`influence-pip ${i < p.influence ? 'on' : ''}`} />
          ))}
        </span>
        <b>
          {p.influence}/{cap}
        </b>
      </div>
      <div className="player-meta">
        <span>
          Rodada: ♛ {p.roundCrowns} · ☾ {p.roundShadows}
        </span>
        <span>🂠 {p.handCount + (p.reservePresent ? 1 : 0)} cartas</span>
      </div>
      <div className="public-cards">
        {p.publicCards.length ? (
          p.publicCards.map((c) => {
            const court = c.publicReason === 'Corte Aberta',
              challenge = c.publicReason === 'Desafio',
              label = `${names[c.suit]} ${c.value}`;
            return (
              <div
                key={c.id}
                className={`public-card-chip ${court ? 'corte-open' : ''} ${challenge ? 'desafio-open' : ''}`}
                title={`${c.publicReason}: ${label}`}
              >
                {court && <span className="public-label">CORTE ABERTA</span>}
                {challenge && <span className="public-label desafio-label">DESAFIO</span>}
                <img
                  src={`assets/cards/${c.suit}_${String(c.value).padStart(2, '0')}.webp`}
                  alt={label}
                />
              </div>
            );
          })
        ) : (
          <span className="tag">Nenhuma carta revelada</span>
        )}
      </div>
    </>
  );
}

export function ThroneSeatContents({
  snapshot: s,
  panels,
  coins,
}: {
  snapshot: ThroneSeatsSnapshot;
  panels: readonly HTMLElement[];
  coins: HTMLElement;
}) {
  const maxInfluence = s.maxInfluence ?? 3;
  return (
    <>
      {panels.map((host, id) =>
        createPortal(
          <>
            {s.players[id] && (
              <PlayerDetails
                player={s.players[id]}
                local={id === s.localSeat}
                maxInfluence={maxInfluence}
              />
            )}
            {/* The effects owner writes only inside this stable, empty host. */}
            <div
              id={`playerEffects${id}`}
              className="throne-player-effects"
              style={{ display: 'contents' }}
            />
          </>,
          host,
          String(id),
        ),
      )}
      {createPortal(
        s.players.map((p) => {
          const cap = Math.max(maxInfluence, p.influence);
          return (
            <div
              key={p.id}
              id={`coinBank${p.id}`}
              className={`coin-bank coin-seat-${p.id} ${p.influence ? 'has-influence' : ''} ${p.influence >= 2 ? 'ready' : ''}`}
              data-tooltip={`${p.name}: ${p.influence}/${cap} Influências`}
              tabIndex={0}
            >
              {Array.from({ length: cap }, (_, i) => (
                <span key={i} className={`influence-coin ${i < p.influence ? '' : 'empty'}`}>
                  ✦
                </span>
              ))}
            </div>
          );
        }),
        coins,
      )}
    </>
  );
}
