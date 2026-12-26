export function NexusScreen() {
  return (
    <section
      id="nexusScreen"
      className="screen hidden mn-games-screen nexus-screen"
      aria-labelledby="nexusTitle"
    >
      <header className="nexus-heading">
        <button id="nexusBack" className="secondary-button" type="button">
          ‹ Jogos
        </button>
        <h1 id="nexusTitle">
          Nexus <small>· Ecos do Crepúsculo</small>
        </h1>
        <div className="nexus-toolbar">
          <a
            className="secondary-button"
            href="https://semchakra10.itch.io/nexus-mn"
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir no itch.io ↗
          </a>
          <button id="nexusClose" className="secondary-button" type="button" hidden>
            Fechar jogo
          </button>
          <button
            id="nexusFullscreen"
            className="secondary-button"
            type="button"
            aria-pressed="false"
            hidden
          >
            Tela cheia
          </button>
        </div>
      </header>
      <div className="nexus-intro">
        <img
          src="assets/games/nexus-cover.webp"
          alt="Vesper e a cidade do Nexus"
          width="630"
          height="500"
          loading="lazy"
          decoding="async"
        />
        <div className="nexus-copy">
          <span className="nexus-tag">TRÊS HERÓIS · SEIS RESSONÂNCIAS · v2.0 REWORK</span>
          <h2>Ecos do Crepúsculo — Edição Remasterizada.</h2>
          <p>
            Jogue o novo <strong>Nexus v2.0</strong> direto aqui: combate animado 2.5D com folhas de
            8 poses para os 24 heróis, modo história com 3 capítulos (9 missões com diálogos),
            Ressonância do Trio, Oficina de Gemas e <strong>dublagem neural em PT-BR</strong> com
            vozes corrigidas por personagem.
          </p>
          <div className="nexus-actions">
            <button id="nexusPlayLocal" className="primary-button" type="button">
              ▶ Jogar Nexus v2.0 (História & Arena)
            </button>
            <button id="nexusLaunch" className="secondary-button" type="button">
              Jogar PvP Online (itch.io)
            </button>
            <a
              id="nexusExternal"
              href="https://semchakra10.itch.io/nexus-mn"
              target="_blank"
              rel="noopener noreferrer"
            >
              Abrir no itch.io ↗
            </a>
          </div>
          <ol className="nexus-help">
            <li>
              Clique em <strong>Jogar Nexus v2.0</strong> para a Campanha (3 capítulos), Arena
              Livre, Duelo Local 2P, Oficina de Gemas e galeria com dublagem PT-BR dos 24 heróis.
            </li>
            <li>
              Use <strong>Jogar PvP Online</strong> para partidas remotas pela sala de código no
              itch.io.
            </li>
          </ol>
          <p>
            Sua chamada continua no Trono. O progresso da Campanha v2.0 e engastes ficam salvos
            localmente neste dispositivo.
          </p>
        </div>
      </div>
      <p id="nexusStatus" className="nexus-status" role="status" aria-live="polite">
        Pronto para jogar. O jogo só é carregado quando você clicar em Jogar.
      </p>
      <p id="nexusLeaveNote" className="nexus-status" hidden>
        A partida e o áudio continuam ao navegar pelo Trono. Volte a Nexus para jogar ou use “Fechar
        jogo” para encerrar; fechar durante o PvP pode causar derrota.
      </p>
      <div id="nexusViewport" className="nexus-viewport"></div>
    </section>
  );
}
