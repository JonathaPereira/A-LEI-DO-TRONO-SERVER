import type { Dispatch, SetStateAction } from 'react';
import type { SimiloController, SimiloSnapshot } from '../../lib/games/similo/controller';
import type { SimiloSettings } from '../../types/similo';
import type { ThemeId } from '../../lib/games/similo/catalog';
import { Avatar } from '../profiles/avatar';
import { AppIcon as Icon } from '../application/icons';
import { Portrait, DeckPicker } from './similo-pieces';
import styles from './similo.module.css';
type Settings = Omit<SimiloSettings, 'narratorId'>;
const DECK_PRESETS: Array<{
  id: string;
  label: string;
  boardThemes: ThemeId[];
  clueThemes: ThemeId[];
}> = [
  {
    id: 'brasil',
    label: 'Folclore do Brasil',
    boardThemes: ['brasil'],
    clueThemes: ['brasil', 'myths'],
  },
  {
    id: 'fantasy',
    label: 'Fantasia × Mitos',
    boardThemes: ['fantasy'],
    clueThemes: ['myths', 'monsters'],
  },
  {
    id: 'science',
    label: 'Ciência × História',
    boardThemes: ['science'],
    clueThemes: ['history', 'science'],
  },
  {
    id: 'classic',
    label: 'Clássico Animais',
    boardThemes: ['animals'],
    clueThemes: ['animals'],
  },
];
const sameThemes = (a: ThemeId[], b: ThemeId[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

export function SimiloLobby({
  s,
  draft,
  setDraft,
  controller,
  locked,
  host,
  themes,
}: {
  s: SimiloSnapshot;
  draft: Settings;
  setDraft: Dispatch<SetStateAction<Settings>>;
  controller: SimiloController;
  locked: boolean;
  host: boolean;
  themes: (label: 'boardThemes' | 'clueThemes', v: ThemeId[]) => void;
}) {
  const room = s.room,
    settings = room?.settings || draft,
    canConfigure = !room || (host && !locked);

  function applyPreset(boardThemes: ThemeId[], clueThemes: ThemeId[]) {
    if (!canConfigure) return;
    if (room) {
      void controller.configure({ ...room.settings, boardThemes, clueThemes });
    } else {
      setDraft({ ...draft, boardThemes, clueThemes });
    }
  }

  return (
    <main className={styles.lobbyMain}>
      <section className={styles.intro}>
        <span className={styles.eyebrow}>DEDUÇÃO COOPERATIVA · 2–8 PESSOAS · 8 TEMAS</span>
        <h1>
          Uma pista.
          <br />
          <em>Mil conexões.</em>
        </h1>
        <p>
          Doze cartas, um segredo. Leia as conexões visuais e temáticas, debata com a mesa e deixe a
          carta certa para o final.
        </p>
        <div className={styles.fan} aria-hidden="true">
          {['brasil-0', 'fantasy-0', 'science-0'].map((id) => (
            <Portrait key={id} id={id} />
          ))}
        </div>
        <p className={styles.miniRule}>
          5 rodadas · Elimine 1 → 2 → 3 → 4 → 1<br />O capitão da rodada desempata divergências.
        </p>
        {room && (
          <section className={styles.members}>
            <h2>Mesa {room.id}</h2>
            {room.players.map((p) => {
              const isNarrator = p.id === room.settings.narratorId;
              const isHost = p.id === room.hostId;
              return (
                <div key={p.id}>
                  <Avatar
                    person={{ ...p, avatar_preset: p.avatar_preset ?? undefined }}
                    className={styles.avatar}
                  />
                  <div>
                    <strong>
                      {p.name}
                      {isHost ? ' · Anfitrião' : ''}
                    </strong>
                    <small>
                      {isNarrator ? 'Informante · dá as pistas' : 'Adivinhador · escolhe quem sai'}
                    </small>
                  </div>
                </div>
              );
            })}
            <p>Compartilhe o código ou peça para entrar na lista de mesas abertas.</p>
          </section>
        )}
      </section>
      <div className={styles.setup}>
        <div className={styles.setupTitle}>
          <div>
            <span className={styles.eyebrow}>{room ? 'LOBBY COMPARTILHADO' : 'CRIE SUA MESA'}</span>
            <h2>Quem faz o quê e qual baralho escolher</h2>
          </div>
          <span className={styles.pill}>8 temas · 192 cartas ilustradas</span>
        </div>
        <ol className={styles.roleGuide} aria-label="Papéis da mesa">
          <li className={styles.roleStep}>
            <span className={styles.stepNum}>1</span>
            <div>
              <strong>Anfitrião monta a mesa</strong>
              <p>
                {room && !host
                  ? 'Apenas o anfitrião troca os baralhos e define quem será o Informante.'
                  : 'Escolha os dois baralhos abaixo e defina quem será o Informante.'}
              </p>
            </div>
          </li>
          <li className={styles.roleStep}>
            <span className={styles.stepNum}>2</span>
            <div>
              <strong>Informante dá a dica</strong>
              <p>
                Só ele vê o segredo; joga 1 carta <b>em pé</b> (parece) ou <b>deitada</b>{' '}
                (diferente).
              </p>
            </div>
          </li>
          <li className={styles.roleStep}>
            <span className={styles.stepNum}>3</span>
            <div>
              <strong>Adivinhadores eliminam</strong>
              <p>Votam nas cartas erradas da mesa até restar só o segredo; o Capitão desempata.</p>
            </div>
          </li>
        </ol>
        <div className={styles.presetBar} role="group" aria-label="Combinações prontas de baralhos">
          <span className={styles.presetLabel}>Combinações rápidas:</span>
          <div className={styles.presetList}>
            {DECK_PRESETS.map((preset) => {
              const active =
                sameThemes(settings.boardThemes, preset.boardThemes) &&
                sameThemes(settings.clueThemes, preset.clueThemes);
              return (
                <button
                  key={preset.id}
                  type="button"
                  className={styles.presetBtn}
                  aria-pressed={active}
                  disabled={!canConfigure}
                  onClick={() => applyPreset(preset.boardThemes, preset.clueThemes)}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className={styles.deckChoices}>
          <DeckPicker
            label="12 cartas da mesa"
            stepBadge="PASSO 1 · NA MESA"
            whoUses="Todos veem · Adivinhadores eliminam daqui"
            description="Define quais 12 personagens entram no tabuleiro (incluindo a carta secreta)."
            selected={settings.boardThemes}
            onChange={(v) => themes('boardThemes', v)}
            disabled={!canConfigure}
          />
          <DeckPicker
            label="Baralho do informante"
            stepBadge="PASSO 2 · NA MÃO"
            whoUses="Só o Informante vê · Usado para dar pistas"
            description="Define a mão de 5 cartas de pista. Misturar outro tema deixa o desafio mais criativo!"
            selected={settings.clueThemes}
            onChange={(v) => themes('clueThemes', v)}
            disabled={!canConfigure}
          />
        </div>
        <div className={styles.lobbyActions}>
          <label>
            Vagas na mesa
            <select
              value={settings.maxPlayers}
              disabled={!canConfigure}
              onChange={(e) => {
                const maxPlayers = Number(e.target.value);
                if (room) void controller.configure({ ...room.settings, maxPlayers });
                else setDraft({ ...draft, maxPlayers });
              }}
            >
              {Array.from({ length: 7 }, (_, i) => i + 2).map((n) => (
                <option key={n} value={n} disabled={!!room && n < room.players.length}>
                  {n} pessoas
                </option>
              ))}
            </select>
          </label>
          {room && (
            <label>
              Quem dá as pistas? (Informante)
              <select
                value={room.settings.narratorId}
                disabled={!host || locked}
                onChange={(e) =>
                  void controller.configure({ ...room.settings, narratorId: e.target.value })
                }
              >
                {room.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {room ? (
            <button
              className={styles.primary}
              disabled={!host || locked || room.players.length < 2}
              onClick={() => void controller.startGame()}
            >
              {host ? 'Começar partida' : 'Aguardando o anfitrião'}
            </button>
          ) : (
            <button
              className={styles.primary}
              disabled={
                s.pending || !s.connected || !draft.boardThemes.length || !draft.clueThemes.length
              }
              onClick={() => void controller.create(draft)}
            >
              Criar mesa online <Icon name="arrow" />
            </button>
          )}
        </div>
        {!room && (
          <section className={styles.openRooms}>
            <h3>Mesas abertas</h3>
            <button onClick={() => void controller.refresh()} disabled={s.pending}>
              Atualizar lista
            </button>
            {s.resumeId && (
              <button
                className={styles.primary}
                onClick={() => void controller.resume()}
                disabled={s.pending}
              >
                Retomar minha mesa
              </button>
            )}
            {s.rooms.length ? (
              s.rooms.map((r) => (
                <button key={r.id} onClick={() => void controller.join(r.id)} disabled={s.pending}>
                  <span>
                    {r.name} · {r.id}
                  </span>
                  <strong>
                    Entrar · {r.players}/{r.maxPlayers}
                  </strong>
                </button>
              ))
            ) : (
              <p>Nenhuma mesa aberta. Crie a sua e convide alguém.</p>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
