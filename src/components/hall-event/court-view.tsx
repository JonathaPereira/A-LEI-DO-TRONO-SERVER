'use client';
import { useEffect, useRef, useState } from 'react';
import { Conversation } from '../application/conversation';
import { useModel, type ApplicationServices } from '../application/services';
import { HallTvViewer } from './tv-viewer';
import styles from './hall-event.module.css';

type Props = {
  runtime: ApplicationServices;
  catalog: React.ReactNode;
  onSelectHall(): void;
  onSwitchClassic(): void;
  accountId: string;
  name: string;
};

export function CourtView({
  runtime,
  catalog,
  onSelectHall,
  onSwitchClassic,
  accountId,
  name,
}: Props) {
  const stage = useModel(runtime.TronoCallStage);
  const network = useModel(runtime.TronoNetwork);
  const toolbar = useModel(runtime.TronoCallToolbar);
  const host = useRef<HTMLDivElement>(null);
  const games = useRef<HTMLDialogElement>(null);
  const scene = useRef<{ sync(): void; dispose(): void } | null>(null);
  const [showGames, setGames] = useState(false);
  const [chat, setChat] = useState(false);
  const [watch, setWatch] = useState<string | null>(null);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const index = stage.screens.findIndex((person) => person.id === watch);
  const latest = useRef({ stage, network, toolbar, onSelectHall, onSwitchClassic });
  latest.current = { stage, network, toolbar, onSelectHall, onSwitchClassic };
  useEffect(() => {
    let closed = false;
    async function voice(join: boolean) {
      if (
        pending.current ||
        closed ||
        join === runtime.TronoSocial.voiceJoined ||
        runtime.TronoSocial.voiceJoining
      )
        return;
      pending.current = true;
      scene.current?.sync();
      try {
        if (!join) {
          await runtime.TronoCallToolbar.activate('joinVoiceBtn');
          return;
        }
        runtime.TronoSocial.primeVoiceGesture();
        const channels = runtime.TronoChannels.getSnapshot().channels;
        const channelId =
          (
            channels.find((c) => c.id === 'chat-livre') ??
            channels.find((c) => c.type === 'mixed' || c.type === 'voice')
          )?.id ?? 'chat-livre';
        if (runtime.TronoPortal.getSnapshot().screen !== 'chatOnlyScreen') {
          const entered = await runtime.TronoCommunityNavigation.enter({
            channelId,
            textOnly: false,
          });
          if (
            !entered ||
            closed ||
            runtime.TronoSocial.voiceJoined ||
            runtime.TronoSocial.voiceJoining
          )
            return;
        }
        await runtime.TronoChatHub.switchChannel(channelId, { connectVoice: true });
      } catch {
        if (!closed) setError('Não foi possível alterar a chamada. Tente novamente.');
      } finally {
        pending.current = false;
        if (!closed) scene.current?.sync();
      }
    }
    const failed = () => {
      if (!closed)
        setError('Falha ao carregar o salão ilustrado. Use o modo clássico para continuar.');
    };
    void import('./court/scene')
      .then(({ mountCourt }) => {
        if (closed || !host.current) return;
        scene.current = mountCourt(host.current, accountId, {
          name,
          voice,
          primeAudio: () => runtime.TronoSocial.primeVoiceGesture(),
          failed,
          selectHall: () => latest.current.onSelectHall(),
          classic: () => latest.current.onSwitchClassic(),
          games: () => {
            setGames(true);
            games.current?.showModal();
          },
          chat: () => setChat(true),
          settings: () => runtime.TronoCallSettings.open('audio'),
          covered: () => !!games.current?.open,
          activate: (key: Parameters<typeof runtime.TronoCallToolbar.activate>[0]) =>
            void runtime.TronoCallToolbar.activate(key),
          watch: (i: number) => {
            const person = latest.current.stage.screens[i];
            if (!person) return;
            if (!person.watching) void runtime.TronoCallStage.toggleScreen(person.id);
            setWatch(person.id);
          },
          read: () => {
            const { network, stage, toolbar } = latest.current;
            return {
              clientId: network.clientId,
              connected: network.connected && !!network.clientId && network.features.hallEvent,
              buttons: toolbar.buttons,
              pending: pending.current || runtime.TronoSocial.voiceJoining,
              joined: stage.joined,
              room: stage.roomName || 'Geral',
              screens: stage.screens,
              participants: stage.participants,
            };
          },
          subscribe: (fn: Parameters<typeof runtime.TronoNetwork.onMessage>[0]) =>
            runtime.TronoNetwork.onMessage(fn),
          snapshot: () => runtime.TronoNetwork.requestHallSnapshot(),
          publish: (data: Record<string, unknown>) => runtime.TronoNetwork.sendHallState(data),
        });
      })
      .catch(failed);
    return () => {
      closed = true;
      scene.current?.dispose();
      scene.current = null;
    };
  }, [accountId, runtime, name]);
  useEffect(() => {
    scene.current?.sync();
  }, [stage, network, toolbar]);
  useEffect(() => {
    if (index < 0) setWatch(null);
  }, [index]);
  return (
    <section
      className={styles.root}
      data-hall-event-root="true"
      data-hall-engine="court"
      data-hall-in-call={stage.joined}
      data-hall-speaking-count={stage.participants.filter((person) => person.speaking).length}
      data-hall-live-screens={stage.screens.length}
    >
      <div ref={host} data-court="" style={{ height: '100%' }} />
      {error && (
        <div role="alert" className={styles.topRight}>
          {error}
          <button onClick={() => setError('')}>Fechar</button>
          <button onClick={onSwitchClassic}>Modo clássico</button>
        </div>
      )}
      <dialog
        ref={games}
        className={styles.gamesDialog}
        aria-label="Biblioteca de jogos"
        onClose={() => setGames(false)}
      >
        <button className={styles.roomSwitchBtn} onClick={() => games.current?.close()}>
          Voltar ao Salão
        </button>
        {showGames && catalog}
      </dialog>
      {chat && (
        <aside className={styles.drawer} data-hall-drawer="chat">
          <header className={styles.drawerHeader}>
            Chat
            <button className={styles.drawerClose} onClick={() => setChat(false)}>
              Fechar
            </button>
          </header>
          <div className={styles.drawerBody}>
            <Conversation runtime={runtime} />
          </div>
        </aside>
      )}
      {index >= 0 && (
        <HallTvViewer
          runtime={runtime}
          screens={stage.screens}
          activeSlotIndex={index}
          onSelectSlot={(i) => setWatch(stage.screens[i]?.id ?? null)}
          onClose={() => setWatch(null)}
        />
      )}
    </section>
  );
}
