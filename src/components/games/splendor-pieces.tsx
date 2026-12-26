import type { Splendor } from '../../lib/games/splendor';
import type {
  SplendorSnapshot,
  SplendorRules,
  SplendorData,
  SplendorReserve,
  SplendorNoble,
  SplendorPlayer,
} from '../../types/splendor';
export interface SplendorView {
  snapshot: SplendorSnapshot;
  controller: Splendor;
  rules: SplendorRules;
  data: SplendorData;
}
export const shown = (s: SplendorSnapshot) => s.replay?.state ?? s.room?.state;
export const blocked = (s: SplendorSnapshot) => s.pending || !!s.replay || !s.connected;
export const actionTurn = (s: SplendorSnapshot) =>
  shown(s)?.phase === 'action' && shown(s)?.players[shown(s)!.turn].id === s.accountId;
export function Gem({
  color,
  count,
  chip = false,
  rules,
  met,
  title,
}: {
  color: number;
  count?: number;
  chip?: boolean;
  rules: SplendorRules;
  met?: boolean;
  title?: string;
}) {
  return (
    <span
      className={'sp-gem sp-gem-' + color + (chip ? ' sp-chip' : '') + (met ? ' sp-met' : '')}
      title={title}
      aria-label={rules.colors[color] + (count !== undefined ? ': ' + count : '')}
    >
      <i>{rules.symbols[color]}</i>
      {count !== undefined && <b>{count}</b>}
    </span>
  );
}
export function Costs({
  cost,
  bonuses,
  rules,
}: {
  cost: number[];
  bonuses?: number[];
  rules: SplendorRules;
}) {
  return (
    <span className="sp-costs">
      {cost.map((n, i) =>
        n ? (
          <Gem
            key={i}
            color={i}
            count={n}
            rules={rules}
            met={bonuses ? bonuses[i] >= n : false}
            title={
              bonuses ? rules.colors[i] + ': ' + bonuses[i] + ' de ' + n + ' bônus' : undefined
            }
          />
        ) : null,
      )}
    </span>
  );
}
export function Card({
  card: c,
  small = false,
  actions = true,
  disabled = false,
  ...props
}: SplendorView & {
  card: SplendorReserve | null;
  small?: boolean;
  actions?: boolean;
  disabled?: boolean;
}) {
  const { snapshot: s, controller, rules } = props;
  if (!c) return <span className="sp-card sp-empty" />;
  if (c.hidden)
    return (
      <button
        type="button"
        className={
          'sp-card' + (small ? ' sp-card-small' : '') + ' sp-card-back sp-level-' + c.level
        }
        data-card=""
        disabled
        aria-label={'Carta reservada oculta, nível ' + c.level}
      >
        <span className="sp-back-emblem">✦</span>
        <small>NÍVEL {c.level}</small>
      </button>
    );
  const state = shown(s),
    p = state?.players.find((p) => p.id === s.accountId),
    affordable = p && !!rules.payment(p, c),
    index = (c.level - 1) * 4 + (Number(c.id.slice(1)) % 4);
  const title =
    'Nível ' + c.level + ' · ' + c.points + ' ponto(s) · bônus de ' + rules.colors[c.bonus];
  return (
    <button
      type="button"
      className={
        'sp-card' +
        (small ? ' sp-card-small' : '') +
        (actions && actionTurn(s) && affordable && !blocked(s) ? ' sp-affordable' : '')
      }
      data-card={c.id}
      data-no-click-sfx="1"
      title={title}
      aria-label={
        title +
        '. Custo: ' +
        c.cost
          .map((v, i) => (v ? v + ' ' + rules.colors[i] : null))
          .filter(Boolean)
          .join(', ') +
        (affordable ? '. Você pode comprar.' : '')
      }
      disabled={disabled}
      onClick={() => controller.openCard(c.id, actions)}
    >
      <span
        className="sp-card-art"
        style={{
          backgroundPosition: ((index % 4) * 100) / 3 + '% ' + Math.floor(index / 4) * 50 + '%',
        }}
      />
      <span className="sp-card-top">
        <b className="sp-card-points">{c.points || ''}</b>
        <Gem color={c.bonus} rules={rules} />
      </span>
      <Costs cost={c.cost} rules={rules} />
    </button>
  );
}
export function Noble({
  noble: n,
  inert = false,
  ...props
}: SplendorView & { noble: SplendorNoble; inert?: boolean }) {
  const { snapshot: s, controller, rules, data } = props,
    state = shown(s),
    p = state?.players.find((p) => p.id === s.accountId);
  const eligible =
    !inert &&
    state?.phase === 'noble' &&
    state.eligible.includes(n.id) &&
    state.players[state.turn].id === s.accountId;
  const i = data.nobles.findIndex((v) => v.id === n.id);
  return (
    <button
      type="button"
      className={'sp-noble' + (eligible ? ' sp-noble-eligible' : '')}
      data-noble={n.id}
      data-no-click-sfx="1"
      disabled={!eligible || blocked(s)}
      onClick={() => {
        if (eligible && !blocked(s)) void controller.submit({ kind: 'noble', id: n.id });
      }}
      aria-label={
        'Nobre: 3 pontos. Requer ' +
        n.cost
          .map((v, i) => (v ? v + ' bônus de ' + rules.colors[i] : null))
          .filter(Boolean)
          .join(', ') +
        (eligible ? '. Escolher este nobre.' : '')
      }
    >
      <span
        className="sp-noble-art"
        style={{ backgroundPosition: (i % 5) * 25 + '% ' + Math.floor(i / 5) * 100 + '%' }}
      />
      <b className="sp-noble-points">3</b>
      <Costs cost={n.cost} bonuses={p?.bonuses} rules={rules} />
    </button>
  );
}
export function Player({
  player: p,
  index,
  self = false,
  ...props
}: SplendorView & { player: SplendorPlayer; index: number; self?: boolean }) {
  const { snapshot: s, controller, rules } = props,
    state = shown(s)!,
    detail = s.replay,
    tokenSum = rules.sum(p.tokens),
    active = state.turn === index && state.phase !== 'finished',
    scoreShown = detail?.event.playerId === p.id ? detail.displayScore : p.score;
  return (
    <article
      className={
        'sp-player' +
        (self ? ' sp-self' : '') +
        (active ? ' sp-player-active' : '') +
        (tokenSum >= 9 ? ' sp-tokens-high' : '')
      }
      data-player={p.id}
    >
      <header>
        <div className="sp-player-id">
          <strong>
            {p.name}
            {self && <em className="sp-self-tag">você</em>}
          </strong>
          <small>
            {p.forfeited
              ? 'Saiu · bot assume'
              : p.bot
                ? 'Mercador automático'
                : index === state.starter
                  ? 'Primeiro da rodada'
                  : 'Mercador'}
          </small>
        </div>
        <div className="sp-player-badges">
          <span
            className={'sp-cap-pill' + (tokenSum >= 10 ? ' sp-cap-full' : '')}
            title={'Moedas na bolsa: ' + tokenSum + ' de 10'}
          >
            {tokenSum}/10
          </span>
          {p.nobles.length > 0 && (
            <span className="sp-noble-pill" title={p.nobles.length + ' nobre(s) patrono(s)'}>
              ♛ {p.nobles.length}
            </span>
          )}
          <b className="sp-score" data-score={p.id} title="Pontos de prestígio (meta: 15)">
            {scoreShown}
          </b>
        </div>
      </header>
      <section
        className="sp-holdings sp-inventory sp-purchasing-power"
        aria-label={'Poder de compra por cor de ' + p.name}
      >
        <strong className="sp-inventory-title">
          <span>CARTAS FIXAS</span>
          <span>MOEDAS</span>
          <span>TOTAL</span>
        </strong>
        <div className="sp-resource-colors">
          {rules.colors.map((name, color) => {
            const bonus = color < 5 ? p.bonuses[color] : 0,
              tokens = p.tokens[color],
              total = color < 5 ? bonus + tokens : tokens;
            return (
              <div
                className={
                  'sp-resource-color sp-col-' + color + (total === 0 ? ' sp-col-zero' : '')
                }
                data-resource-color={color}
                key={color}
                aria-label={
                  color < 5
                    ? name +
                      ': ' +
                      bonus +
                      ' cartas + ' +
                      tokens +
                      ' fichas = ' +
                      total +
                      ' de poder de compra'
                    : 'Ouro: ' + tokens + ' fichas curingas, usadas uma vez'
                }
              >
                <small className="sp-resource-name">{name}</small>
                <div className="sp-resource-equation">
                  {color < 5 ? (
                    <>
                      <span
                        className={
                          'sp-bonus-card sp-bonus-color-' +
                          color +
                          (bonus === 0 ? ' sp-is-zero' : '')
                        }
                        data-bonus={color}
                        title={
                          name +
                          ': ' +
                          bonus +
                          ' carta(s) — desconto permanente em todas as compras'
                        }
                      >
                        <Gem color={color} rules={rules} />
                        <b>{bonus}</b>
                      </span>
                      <i className="sp-resource-plus">+</i>
                    </>
                  ) : (
                    <span
                      className="sp-gold-crest"
                      aria-hidden="true"
                      title="Ouro curinga (recebido ao reservar cartas)"
                    >
                      ✦
                    </span>
                  )}
                  <span
                    className={'sp-wallet-color' + (tokens === 0 ? ' sp-is-zero' : '')}
                    data-wallet-color={color}
                    title={name + ': ' + tokens + ' moeda(s) na bolsa (gastas nas compras)'}
                  >
                    <Gem color={color} count={tokens} chip rules={rules} />
                  </span>
                </div>
                <b className={'sp-resource-total' + (total === 0 ? ' sp-is-zero' : '')}>
                  {color < 5 ? '= ' + total : tokens + ' curinga(s)'}
                </b>
              </div>
            );
          })}
        </div>
        <small className="sp-resource-legend">
          ▭ Cartas fixas · ● Moedas gastas · ✦ Ouro substitui qualquer cor
        </small>
      </section>
      <div className="sp-player-foot">
        <small>
          {tokenSum}/10 fichas · {p.cards.length} cartas · {p.nobles.length} nobres
        </small>
        <button type="button" className="sp-link" onClick={() => controller.openCollection(p.id)}>
          Ver cartas ({p.cards.length})
        </button>
      </div>
      <details className="sp-player-details">
        <summary>Reservas · {p.reserved.length}/3</summary>
        <div className="sp-reserved" aria-label={'Cartas reservadas de ' + p.name}>
          {p.reserved.map((c, i) => (
            <Card {...props} card={c} small key={c.hidden ? 'hidden-' + i : c.id} />
          ))}
          {!p.reserved.length && <small>Nenhuma carta reservada.</small>}
        </div>
      </details>
    </article>
  );
}
