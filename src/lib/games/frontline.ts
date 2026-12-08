const FRONTLINE_PAGE_URL = 'https://semchakra10.itch.io/project-frontline';

interface FrontlineWindow extends Window {
  TronoPortal?: {
    showOnly(id: string): void;
  };
  TronoSocial?: {
    showForRoom(show: boolean): void;
  };
  TronoGames?: {
    openLibrary(): unknown;
  };
  TronoFrontline?: {
    open(): void;
  };
}

const installed = new WeakMap<Window, () => void>();

export function initializeFrontline(target: Window): () => void {
  const previous = installed.get(target);
  if (previous) return previous;

  const runtime = target as FrontlineWindow;
  const doc = target.document;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => doc.getElementById(id) as T | null;

  const status = (text: string) => {
    const el = $('frontlineStatus');
    if (el) el.textContent = text;
  };

  function open() {
    runtime.TronoPortal?.showOnly('frontlineScreen');
    runtime.TronoSocial?.showForRoom(false);
    doc.body.dataset.gamesView = 'frontline';
    $('frontlineLaunch')?.focus();
  }

  function launch() {
    target.open(FRONTLINE_PAGE_URL, '_blank', 'noopener,noreferrer');
    status(
      'Página oficial do Projeto Frontline aberta no itch.io. Se o navegador bloqueou a aba, use o link “Abrir no itch.io ↗”.',
    );
  }

  const onBack = () => {
    void runtime.TronoGames?.openLibrary();
  };

  const onLaunch = () => {
    launch();
  };

  function bind() {
    $('frontlineBack')?.addEventListener('click', onBack);
    $('frontlineLaunch')?.addEventListener('click', onLaunch);
  }

  const facade = { open };
  runtime.TronoFrontline = facade;

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', bind, { once: true });
  } else {
    bind();
  }

  const dispose = () => {
    $('frontlineBack')?.removeEventListener('click', onBack);
    $('frontlineLaunch')?.removeEventListener('click', onLaunch);
    if (runtime.TronoFrontline === facade) delete runtime.TronoFrontline;
    installed.delete(target);
  };

  installed.set(target, dispose);
  return dispose;
}
