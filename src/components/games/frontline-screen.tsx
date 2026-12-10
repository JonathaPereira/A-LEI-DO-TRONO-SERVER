export const FRONTLINE_ITCH_URL = 'https://semchakra10.itch.io/project-frontline';

export function FrontlineScreen() {
  return (
    <section
      id="frontlineScreen"
      className="screen hidden mn-games-screen nexus-screen"
      aria-labelledby="frontlineTitle"
    >
      <header className="nexus-heading">
        <button id="frontlineBack" className="secondary-button" type="button">
          ‹ Jogos
        </button>
        <h1 id="frontlineTitle">
          Projeto Frontline <small>· FPS Co-op &amp; Tower Defense</small>
        </h1>
        <div className="nexus-toolbar">
          <a
            className="secondary-button"
            href={FRONTLINE_ITCH_URL}
            target="_blank"
            rel="noopener noreferrer"
          >
            Abrir no itch.io ↗
          </a>
        </div>
      </header>
      <div className="nexus-intro">
        <img
          src="assets/games/frontline-cover.jpg"
          alt="Capa de Projeto Frontline com soldado tático, reator CORE e torreta"
          width="630"
          height="500"
          loading="lazy"
          decoding="async"
        />
        <div className="nexus-copy">
          <span className="nexus-tag">FPS · CO-OP 1–4 · TOWER DEFENSE</span>
          <h2>Defenda o CORE na linha de frente.</h2>
          <p>
            Shooter tático 3D em 1ª pessoa ou câmera isométrica (Godot 4 · Windows PC). Construa e
            evolua torretas MK.I–V, combine cartas elementais roguelike e enfrente ondas e
            expedições com até 4 jogadores.
          </p>
          <div className="nexus-actions">
            <button id="frontlineLaunch" className="primary-button" type="button">
              Baixar no itch.io ↗
            </button>
            <a
              id="frontlineExternal"
              href={FRONTLINE_ITCH_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              Página oficial no itch.io ↗
            </a>
          </div>
          <ol className="nexus-help">
            <li>
              Baixe <strong>ProjetoFrontline_Win64.zip</strong> na página oficial do itch.io e
              extraia em uma pasta.
            </li>
            <li>
              Execute <strong>ProjetoFrontline.exe</strong> (suporte completo a Teclado/Mouse e
              Controle Xbox).
            </li>
            <li>
              Escolha <strong>Cooperativo</strong> (Solo / Expedição / História) ou{' '}
              <strong>Multiplayer</strong> para criar/entrar em salas LAN/IP com amigos.
            </li>
          </ol>
          <p>
            O pacote do jogo (~488 MB) fica hospedado no itch.io. Sua chamada de voz continua ativa
            normalmente no MN Trono enquanto você joga.
          </p>
        </div>
      </div>
      <p id="frontlineStatus" className="nexus-status" role="status" aria-live="polite">
        Jogo para Windows PC hospedado no itch.io. Clique em “Baixar no itch.io” para abrir a página
        de download.
      </p>
    </section>
  );
}
