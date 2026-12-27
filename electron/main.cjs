'use strict';
const {
  app,
  BrowserWindow,
  screen,
  session,
  net,
  ipcMain,
  globalShortcut,
  dialog,
  Tray,
  Menu,
  nativeImage,
  shell,
  safeStorage,
  Notification,
  clipboard,
  powerSaveBlocker,
} = require('electron');
const path = require('node:path'),
  fs = require('node:fs/promises'),
  crypto = require('node:crypto'),
  { pathToFileURL } = require('node:url');
const { APP_ORIGIN, BACKEND_ORIGIN, isAppURL, bundlePath } = require('./policy.cjs');
const { registerWindowsStartup } = require('./windows-startup.cjs');
const { DesktopPreferences } = require('./preferences.cjs');
const { DesktopActivity } = require('./activity.cjs');
const { DesktopPushToTalk } = require('./push-to-talk.cjs');
const { createNotifications, notificationPayload } = require('./notifications.cjs');
const { createGameOverlay } = require('./overlay.cjs');
const { createSoundboardShortcuts } = require('./soundboard-shortcuts.cjs');
const { GameAssets } = require('./game-assets.cjs');
const atalaiaConfig = require('./atalaia-config.cjs');
const { createNexusLauncher, nexusConfig } = require('./nexus.cjs');
const { AudioPriority } = require('./audio-priority.cjs');
const { RemoteInput } = require('./remote-input.cjs');
const { ApplicationAudio } = require('./application-audio.cjs'),
  { ScreenPublisher } = require('./screen-publisher.cjs'),
  { createUpdates, RELEASE_PAGE_URL } = require('./updates.cjs');
const { contentSecurityPolicy } = require('./content-security.cjs');
const { developmentOrigin } = require('./development.cjs');
const devOrigin = developmentOrigin({
  packaged: app.isPackaged,
  value: app.commandLine.getSwitchValue('desktop-dev-url'),
});
// Development and native tests must not claim the installed app's Windows identity.
if (!app.isPackaged) app.setName('MN Trono Desenvolvimento');
const isTrustedAppURL = (value) => {
  try {
    return isAppURL(value) || (!!devOrigin && new URL(value).origin === devOrigin);
  } catch {
    return false;
  }
};
const root = app.isPackaged
  ? path.join(process.resourcesPath, 'renderer')
  : path.resolve(__dirname, '../out');
let window,
  tray,
  quitting = false,
  capture = null,
  applicationAudio,
  screenPublisher,
  updates,
  installingUpdate = false,
  preferences,
  activity,
  pushToTalk,
  overlay,
  soundboardShortcuts,
  activePresenceStatus = 'online';
let remoteInput,
  remotePermit = null,
  remoteNotice = null;
const REMOTE_STOP = 'Control+Alt+Shift+F12';
function stopRemote() {
  remotePermit = null;
  if (capture?.remote) cancelCapture();
  remoteInput?.reset();
  globalShortcut.unregister(REMOTE_STOP);
  if (remoteNotice) {
    const old = remoteNotice;
    remoteNotice = null;
    old.destroy();
  }
  if (window && !window.isDestroyed()) window.webContents.send('mn:remote', { type: 'ended' });
}
function showRemoteNotice(name) {
  if (remoteNotice) return;
  const area = screen.getPrimaryDisplay().workArea;
  remoteNotice = new BrowserWindow({
    width: 380,
    height: 112,
    x: Math.round(area.x + (area.width - 380) / 2),
    y: area.y + 8,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    title: 'PC compartilhado · Beta',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true },
  });
  remoteNotice.setMenu(null);
  remoteNotice.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  remoteNotice.webContents.on('will-navigate', (event) => {
    event.preventDefault();
    stopRemote();
  });
  remoteNotice.on('closed', () => {
    if (remoteNotice) {
      remoteNotice = null;
      stopRemote();
    }
  });
  const safe = String(name).replace(/[&<>"']/g, '');
  const html = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><style>body{margin:0;padding:10px 14px;background:#191d2d;color:#f1f2fa;font:12px system-ui}b{color:#c2b4ff}a{float:right;color:#ffc3c3}small{display:block;margin-top:6px;color:#b5bed2}</style><b>PC compartilhado · Beta</b><a href="mn-remote-stop:">Encerrar</a><div>${safe}</div><small>Encerrar: Ctrl + Alt + Shift + F12</small>`;
  void remoteNotice.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
}

const trace = (...values) => {
  if (!app.isPackaged && app.commandLine.hasSwitch('desktop-diagnostics'))
    console.error('[desktop]', ...values);
};
// Keep renderer Web Audio/RNNoise and remote/local video presentation at full 60 FPS
// when Windows occludes, moves to a secondary monitor, or minimizes the app,
// and keep D3D11 zero-copy capture active for hardware 1080p60 screen encoding.
if (process.platform === 'win32') {
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
  app.commandLine.appendSwitch('disable-background-timer-throttling');
  const existingFeatures = app.commandLine.getSwitchValue('enable-features');
  const d3d11Feature = 'MediaFoundationD3D11VideoCapture';
  app.commandLine.appendSwitch(
    'enable-features',
    existingFeatures ? `${existingFeatures},${d3d11Feature}` : d3d11Feature,
  );
}
function showMainWindow() {
  if (!window || window.isDestroyed()) return false;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
  return true;
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    showMainWindow();
  });
  app.on('before-quit', () => {
    quitting = true;
    overlay?.dispose();
    soundboardShortcuts?.dispose();
  });
  app.on('will-quit', () => {
    stopRemote();
    overlay?.dispose();
    soundboardShortcuts?.dispose();
    globalShortcut.unregisterAll();
    applicationAudio?.stopAll();
    screenPublisher?.dispose();
    activity?.dispose();
    pushToTalk?.dispose();
  });
  app.on('window-all-closed', () => app.quit());
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      trace('startup failure', error.stack || error.message);
      dialog.showErrorBox('Não foi possível abrir o M&N', error.message);
      app.quit();
    });
}
function trusted(event) {
  if (
    !window ||
    window.isDestroyed() ||
    event.sender !== window.webContents ||
    event.senderFrame !== window.webContents.mainFrame ||
    !isTrustedAppURL(event.senderFrame.url)
  )
    throw Error('Desktop access denied');
}
async function start() {
  app.setAppUserModelId(
    app.isPackaged ? 'com.jonatha.mn.trono' : 'com.jonatha.mn.trono.development',
  );
  preferences = new DesktopPreferences(app.getPath('userData'), safeStorage);
  await preferences.load();
  try {
    registerWindowsStartup(app);
  } catch (error) {
    console.warn('[Desktop] Inicialização no Windows:', error.message);
  }
  const browserSession = session.fromPartition('persist:mn-trono');
  const gameManifest = JSON.parse(
    await fs.readFile(path.join(root, 'roguelite/asset-manifest.json'), 'utf8'),
  );
  const gameAssets = new GameAssets({
    manifest: gameManifest,
    directory: path.join(app.getPath('userData'), 'game-assets'),
    origin: APP_ORIGIN,
    fetchAsset: (url) =>
      net.fetch(url, {
        bypassCustomProtocolHandlers: true,
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.timeout(60000),
      }),
  });
  const attachmentSession = session.fromPartition('persist:mn-attachments');
  attachmentSession.setPermissionCheckHandler(() => false);
  attachmentSession.setPermissionRequestHandler((_, __, callback) => callback(false));
  // This partition contains only the installed UI. External frames are blocked
  // by CSP and all popups get a separate, unprivileged network session.
  let testAPI = null;
  if (!app.isPackaged) {
    try {
      const candidate = new URL(app.commandLine.getSwitchValue('desktop-api-test-origin'));
      if (candidate.protocol === 'https:' && candidate.hostname === '127.0.0.1')
        testAPI = candidate.origin;
    } catch {}
  }
  // Local, versioned UI uses the existing origin for API/WS compatibility.
  // Code and HTML come only from the installed bundle. Listed game media may
  // use its verified cache; there is no remote HTML/script fallback.
  await browserSession.protocol.handle('https', async (request) => {
    if (!isAppURL(request.url)) {
      const headers = new Headers(request.headers),
        target = new URL(request.url).origin;
      // Protocol requests omit Chromium's automatic Origin header, including
      // no-referrer auth POSTs and XHR uploads. The app's dedicated partition
      // supplies its origin only to its own backend; foreign pages never use
      // this partition or receive desktop capabilities.
      if ((target === BACKEND_ORIGIN || target === testAPI) && !headers.has('origin'))
        headers.set('Origin', APP_ORIGIN);
      return net.fetch(request, { headers, bypassCustomProtocolHandlers: true });
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response('', { status: 405 });
    const gamePath = new URL(request.url).pathname.slice('/roguelite/'.length);
    if (new URL(request.url).pathname.startsWith('/roguelite/assets/')) {
      if (!gameAssets.has(gamePath)) return new Response('', { status: 404 });
      try {
        const data = await gameAssets.read(gamePath);
        return new Response(request.method === 'HEAD' ? null : data, {
          headers: {
            'Content-Type': gameAssets.entries.get(gamePath).type,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      } catch {
        return new Response('Não foi possível preparar os recursos do jogo.', { status: 503 });
      }
    }
    try {
      const file = bundlePath(root, request.url),
        real = await fs.realpath(file),
        realRoot = await fs.realpath(root);
      if (!real.startsWith(realRoot + path.sep)) return new Response('', { status: 403 });
      const response = await net.fetch(pathToFileURL(real).href),
        headers = new Headers(response.headers);
      headers.set('Cache-Control', 'no-store');
      headers.set('Referrer-Policy', 'no-referrer');
      headers.set(
        'Content-Security-Policy',
        contentSecurityPolicy(
          path.extname(real) === '.html' ? await fs.readFile(real, 'utf8') : '',
        ),
      );
      // Complete local responses before handing them back to Chromium. A file
      // stream crossing the HTTPS handler can leave embedded documents waiting.
      return new Response(request.method === 'HEAD' ? null : await response.arrayBuffer(), {
        status: response.status,
        headers,
      });
    } catch {
      return new Response('Arquivo local indisponível.', { status: 404 });
    }
  });
  const voicePriority = new AudioPriority({ metrics: () => app.getAppMetrics() });
  let voicePowerSaveId = null;
  const setVoicePowerSave = (active) => {
    if (active) {
      if (voicePowerSaveId === null || !powerSaveBlocker.isStarted(voicePowerSaveId))
        voicePowerSaveId = powerSaveBlocker.start('prevent-app-suspension');
    } else if (voicePowerSaveId !== null) {
      if (powerSaveBlocker.isStarted(voicePowerSaveId)) powerSaveBlocker.stop(voicePowerSaveId);
      voicePowerSaveId = null;
    }
  };
  app.on('will-quit', () => {
    setVoicePowerSave(false);
    voicePriority.dispose();
  });
  ipcMain.handle('mn:voice-protection', (event, active) => {
    trusted(event);
    const result = voicePriority.setActive(active);
    setVoicePowerSave(active === true);
    if (window && !window.isDestroyed()) {
      window.webContents.setBackgroundThrottling(active !== true);
    }
    return result;
  });
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  window = new BrowserWindow({
    title: 'M&N · A Lei do Trono',
    icon: path.join(__dirname, 'assets/icon.png'),
    width: Math.max(480, Math.min(1440, workArea.width)),
    height: Math.max(520, Math.min(960, workArea.height)),
    minWidth: 480,
    minHeight: 520,
    fullscreenable: true,
    ...(process.platform === 'win32' || process.platform === 'darwin'
      ? { titleBarStyle: 'hidden' }
      : {}),
    show: false,
    backgroundColor: '#141727',
    webPreferences: {
      session: browserSession,
      preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: [
        '--mn-desktop-version=' + app.getVersion(),
        ...(String(process.versions.electron || '').includes('wvcus')
          ? ['--mn-desktop-hw-h264=1']
          : []),
      ],
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: true,
    },
  });
  window.on('ready-to-show', () => {
    if (window && !window.isDestroyed()) window.show();
  });
  const nexus = createNexusLauncher({
    BrowserWindow,
    session,
    screen,
    dialog,
    parent: window,
    icon: path.join(__dirname, 'assets/icon.png'),
    config: nexusConfig,
    isQuitting: () => quitting,
  });
  ipcMain.handle('mn:nexus', (event) => {
    trusted(event);
    return nexus.open();
  });
  const atalaia = createNexusLauncher({
    BrowserWindow,
    session,
    screen,
    dialog,
    parent: window,
    icon: path.join(__dirname, 'assets/icon.png'),
    config: { pageUrl: atalaiaConfig.url, embedUrl: '', isEmbedURL: () => false },
    partition: 'persist:mn-atalaia',
    windowTitle: 'Atalaia · Guardiões do Cristal',
    closeMessage: 'Fechar Atalaia?',
    closeDetail:
      'O jogo salva automaticamente a cada poucos segundos. A chamada continua no Trono.',
    allowDownload: (item) =>
      /^atalaia-dano-onda-\d+\.csv$/.test(item.getFilename()) &&
      item.getMimeType().startsWith('text/csv'),
    extraOrigins: [],
    isQuitting: () => quitting,
  });
  ipcMain.handle('mn:atalaia', (event) => {
    trusted(event);
    return atalaia.open();
  });
  overlay = createGameOverlay({
    BrowserWindow,
    screen,
    globalShortcut,
    isMainFocused: () =>
      Boolean(window && !window.isDestroyed() && window.isFocused() && window.isVisible()),
    getDnd: () => activePresenceStatus === 'dnd',
    getBlockedShortcuts: () => soundboardShortcuts?.getRegisteredAccelerators?.() || [],
    initialConfig: preferences.getOverlayConfig(),
    saveConfig: (next) => preferences.setOverlayConfig(next),
    onConfigChanged: (config) => {
      if (window && !window.isDestroyed()) window.webContents.send('mn:overlay-config', config);
    },
  });
  soundboardShortcuts = createSoundboardShortcuts({
    app,
    globalShortcut,
    isShortcutReserved: (acc) => acc === REMOTE_STOP || acc === overlay?.getConfig?.()?.shortcut,
    onTrigger: (payload) => {
      if (window && !window.isDestroyed())
        window.webContents.send('mn:soundboard-shortcut-trigger', payload);
    },
  });
  ipcMain.handle('mn:soundboard-shortcuts-set', (event, payload) => {
    trusted(event);
    return soundboardShortcuts.configure(payload);
  });
  const notifications = createNotifications({
    Notification,
    window,
    icon: path.join(__dirname, 'assets/icon.png'),
    isDnd: () => activePresenceStatus === 'dnd',
    cacheDir: path.join(app.getPath('userData'), 'notification-images'),
    fetchImage: (url, init) => net.fetch(url, init),
    activate: (target) => {
      if (!showMainWindow()) return;
      window.webContents.send('mn:notification-click', target);
    },
  });
  ipcMain.handle('mn:notify', (event, value) => {
    trusted(event);
    const validated = notificationPayload(value);
    if (!validated.preview && activePresenceStatus === 'dnd') {
      return { shown: false, reason: 'dnd' };
    }
    if (!validated.preview && overlay?.shouldDisplayToast()) {
      overlay.pushToast({
        key: validated.key,
        title: validated.title,
        body: validated.body,
        imageUrl: validated.imageUrl,
      });
    }
    return notifications.notify(value);
  });
  ipcMain.handle('mn:presence-status-get', (event, accountId) => {
    trusted(event);
    if (typeof accountId !== 'string' || accountId.length > 128) return 'online';
    const saved = preferences.getPresenceStatus(accountId);
    activePresenceStatus = saved;
    if (saved === 'dnd') overlay?.clearToasts();
    return saved;
  });
  ipcMain.handle('mn:presence-status-set', async (event, value) => {
    trusted(event);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw Error('Status de presença inválido.');
    const accountId = typeof value.accountId === 'string' ? value.accountId : '';
    const status = value.status;
    const saved = await preferences.setPresenceStatus(accountId, status);
    activePresenceStatus = saved;
    if (saved === 'dnd') overlay?.clearToasts();
    return saved;
  });
  ipcMain.handle('mn:overlay-config-get', (event) => {
    trusted(event);
    return overlay.getConfig();
  });
  ipcMain.handle('mn:overlay-config-set', (event, patch) => {
    trusted(event);
    return overlay.configure(patch);
  });
  ipcMain.handle('mn:overlay-state', (event, nextState) => {
    trusted(event);
    return overlay.updateState(nextState);
  });
  ipcMain.handle('mn:overlay-toast', (event, toast) => {
    trusted(event);
    return overlay.pushToast(toast, { force: toast?.force === true });
  });
  app.on('will-quit', () => notifications.dispose());
  ipcMain.handle('mn:copy-diagnostics', (event, text) => {
    trusted(event);
    if (typeof text !== 'string' || text.length > 64000) throw Error('Invalid diagnostic report');
    clipboard.writeText(text);
    return { copied: true };
  });
  ipcMain.handle('mn:resources', (event) => {
    trusted(event);
    const metrics = app.getAppMetrics(),
      memory = process.getSystemMemoryInfo();
    const buckets = { browser: 0, renderer: 0, gpu: 0, utility: 0 };
    for (const row of metrics) {
      const cpu = Number(row.cpu?.percentCPUUsage) || 0;
      if (row.type === 'Browser') buckets.browser += cpu;
      else if (row.type === 'Tab' || row.type === 'Renderer') buckets.renderer += cpu;
      else if (row.type === 'GPU') buckets.gpu += cpu;
      else buckets.utility += cpu;
    }
    const round1 = (value) => Math.round(value * 10) / 10;
    return {
      appCpuPercent: round1(metrics.reduce((sum, row) => sum + (row.cpu.percentCPUUsage || 0), 0)),
      appMemoryMB: Math.round(
        metrics.reduce((sum, row) => sum + (row.memory.workingSetSize || 0), 0) / 1024,
      ),
      freeMemoryMB: Math.round(memory.free / 1024),
      voicePriority: voicePriority.snapshot(),
      cpuByProcess: {
        browser: round1(buckets.browser),
        renderer: round1(buckets.renderer),
        gpu: round1(buckets.gpu),
        utility: round1(buckets.utility),
      },
    };
  });
  applicationAudio = new ApplicationAudio(app, (data) => {
    if (window && !window.isDestroyed()) window.webContents.send('mn:application-audio', data);
  });
  screenPublisher = new ScreenPublisher(app, (data) => {
    if (window && !window.isDestroyed()) window.webContents.send('mn:screen-publisher', data);
  });
  remoteInput = new RemoteInput({
    app,
    displays: () => screen.getAllDisplays(),
    point: (p) => screen.dipToScreenPoint(p),
    publish: (data) => {
      if (window && !window.isDestroyed()) window.webContents.send('mn:remote', data);
    },
  });
  screen.on('display-removed', stopRemote);
  screen.on('display-metrics-changed', stopRemote);
  ipcMain.handle('mn:remote-capability', async (event) => {
    trusted(event);
    return {
      host: remoteInput.available,
      beta: true,
      audio: applicationAudio.capability.available,
      gamepad: await remoteInput.gamepadAvailable(),
    };
  });
  ipcMain.handle('mn:remote-driver', (event) => {
    trusted(event);
    return shell.openExternal('https://github.com/nefarius/ViGEmBus/releases/tag/v1.22.0');
  });
  ipcMain.handle('mn:remote-prepare', async (event, peerName) => {
    trusted(event);
    if (!remoteInput.available) throw Error('Instale a versão Windows com Compartilhar PC Beta.');
    if (remotePermit || capture)
      throw Error('Encerre o compartilhamento atual antes de iniciar outro.');
    if (typeof peerName !== 'string' || !peerName.trim() || peerName.length > 80)
      throw Error('Participante inválido.');
    // The HUD notice and the explicit monitor picker authorize viewing. Keep
    // this preflight short so getDisplayMedia retains the user's activation.
    if (!globalShortcut.register(REMOTE_STOP, stopRemote))
      throw Error(
        'O atalho de emergência está ocupado. Libere Ctrl + Alt + Shift + F12 para continuar.',
      );
    remotePermit = { peerName, expires: Date.now() + 60000, selected: false };
    return { allowed: true };
  });
  ipcMain.handle('mn:remote-allow', async (event, mode = 'desktop') => {
    if (!['desktop', 'gamepad'].includes(mode)) throw Error('Modo de controle inválido.');
    trusted(event);
    const permit = remotePermit;
    if (!permit?.selected) throw Error('Compartilhamento indisponível.');
    const answer = await dialog.showMessageBox(window, {
      type: 'question',
      buttons: ['Somente assistir', 'Permitir controle'],
      defaultId: 0,
      cancelId: 0,
      message: permit.peerName + ' quer controlar seu PC',
      detail:
        (mode === 'gamepad'
          ? 'Permite um controle Xbox virtual separado para o convidado. Seu controle local permanece independente.'
          : 'Permite mouse e teclado neste computador durante esta sessão beta.') +
        ' Não abra senhas ou informações privadas. Ctrl + Alt + Shift + F12 encerra o acesso.',
    });
    if (remotePermit !== permit || answer.response !== 1) return { allowed: false };
    const result = await remoteInput.start({ mode });
    if (remotePermit !== permit) {
      remoteInput.stop();
      return { allowed: false };
    }
    return { allowed: true, ...result };
  });
  ipcMain.on('mn:remote-input', (event, data) => {
    try {
      trusted(event);
      remoteInput.input(data?.token, data?.event);
    } catch {}
  });
  ipcMain.handle('mn:remote-revoke', (event) => {
    trusted(event);
    remoteInput.stop();
    return true;
  });
  ipcMain.handle('mn:remote-stop', (event) => {
    trusted(event);
    stopRemote();
    return true;
  });
  activity = new DesktopActivity(app, (state) => {
    if (window && !window.isDestroyed()) window.webContents.send('mn:activity', state);
  });
  ipcMain.handle('mn:activity-state', (event) => {
    trusted(event);
    return activity.snapshot();
  });
  ipcMain.handle('mn:activity-configure', (event, config) => {
    trusted(event);
    return activity.configure(config);
  });
  pushToTalk = new DesktopPushToTalk(app, (state) => {
    if (window && !window.isDestroyed()) window.webContents.send('mn:ptt-state', state);
  });
  ipcMain.handle('mn:ptt-configure', (event, config) => {
    trusted(event);
    return pushToTalk.configure(config);
  });
  ipcMain.handle('mn:application-audio-stop', (event, id) => {
    trusted(event);
    applicationAudio.stop(id);
  });
  ipcMain.handle('mn:screen-publisher-probe', (event) => {
    trusted(event);
    return screenPublisher.probe();
  });
  ipcMain.handle('mn:screen-publisher-start', (event, options) => {
    trusted(event);
    return screenPublisher.start(options);
  });
  ipcMain.handle('mn:screen-publisher-answer', (event, sdp) => {
    trusted(event);
    return screenPublisher.setAnswer(sdp);
  });
  ipcMain.handle('mn:screen-publisher-bitrate', (event, bitrateBps) => {
    trusted(event);
    return screenPublisher.setBitrate(bitrateBps);
  });
  ipcMain.handle('mn:screen-publisher-keyframe', (event) => {
    trusted(event);
    return screenPublisher.requestKeyFrame();
  });
  ipcMain.handle('mn:screen-publisher-stop', (event) => {
    trusted(event);
    return screenPublisher.stop();
  });
  await fs
    .rm(path.join(app.getPath('userData'), 'replay-temporary'), { recursive: true, force: true })
    .catch(() => {});
  ipcMain.handle('mn:session-read', (event) => {
    trusted(event);
    return preferences.readSession();
  });
  ipcMain.handle('mn:session-save', (event, value) => {
    trusted(event);
    return preferences.saveSession(value);
  });
  ipcMain.handle('mn:media-permissions', (event) => {
    trusted(event);
    return [...preferences.permissions];
  });
  ipcMain.handle('mn:media-reset', async (event) => {
    trusted(event);
    await preferences.reset();
    return [];
  });
  ipcMain.on('mn:application-audio-ack', (event, id) => {
    try {
      trusted(event);
      applicationAudio.ack(id);
    } catch {}
  });
  updates = createUpdates({
    updater: require('electron-updater').autoUpdater,
    enabled: app.isPackaged,
    publish: (state) => {
      if (window && !window.isDestroyed()) window.webContents.send('mn:update-state', state);
    },
    shouldConfirm: () => voicePriority.snapshot().active,
    confirm: async () => {
      if (!window || window.isDestroyed()) return true;
      const answer = await dialog.showMessageBox(window, {
        type: 'question',
        buttons: ['Continuar na chamada', 'Reiniciar e atualizar'],
        defaultId: 0,
        cancelId: 0,
        message: 'Reiniciar para atualizar?',
        detail:
          'Sua chamada será encerrada brevemente. Sua conta, preferências e arquivos locais serão preservados.',
      });
      return answer.response === 1;
    },
    prepareInstall: () => {
      installingUpdate = true;
      quitting = true;
      overlay?.dispose();
    },
  });
  ipcMain.handle('mn:update-state', (event) => {
    trusted(event);
    return updates.state;
  });
  ipcMain.handle('mn:update-check', (event) => {
    trusted(event);
    return updates.check({ force: true });
  });
  ipcMain.handle('mn:update-install', (event) => {
    trusted(event);
    return updates.install();
  });
  ipcMain.handle('mn:update-download-page', (event) => {
    trusted(event);
    return shell.openExternal(RELEASE_PAGE_URL);
  });
  if (app.isPackaged) {
    const first = setTimeout(() => void updates.check(), 3000),
      periodic = setInterval(() => void updates.check({ force: true }), 45 * 60 * 1000);
    first.unref();
    periodic.unref();
    app.on('will-quit', () => {
      clearTimeout(first);
      clearInterval(periodic);
      updates?.dispose?.();
    });
  }
  const windowState = () => ({
    fullscreen: Boolean(window && !window.isDestroyed() && window.isFullScreen()),
    maximized: Boolean(window && !window.isDestroyed() && window.isMaximized()),
  });
  // On Windows, isFullScreen() may still contain the previous value inside the event.
  for (const [name, fullscreen] of [
    ['enter-full-screen', true],
    ['leave-full-screen', false],
  ])
    window.on(name, () => {
      if (window && !window.isDestroyed())
        window.webContents.send('mn:window-state', {
          fullscreen,
          maximized: window.isMaximized(),
        });
    });
  for (const [name, maximized] of [
    ['maximize', true],
    ['unmaximize', false],
  ])
    window.on(name, () => {
      if (window && !window.isDestroyed())
        window.webContents.send('mn:window-state', {
          fullscreen: window.isFullScreen(),
          maximized,
        });
    });
  ipcMain.handle('mn:window-state', (event) => {
    trusted(event);
    return windowState();
  });
  ipcMain.handle('mn:fullscreen', (event) => {
    trusted(event);
    const fullscreen = !window.isFullScreen();
    window.setFullScreen(fullscreen);
    return { fullscreen, maximized: window.isMaximized() };
  });
  ipcMain.handle('mn:window-minimize', (event) => {
    trusted(event);
    if (window && !window.isDestroyed()) window.minimize();
    return windowState();
  });
  ipcMain.handle('mn:window-maximize', (event) => {
    trusted(event);
    if (!window || window.isDestroyed()) return { fullscreen: false, maximized: false };
    if (window.isFullScreen()) {
      window.setFullScreen(false);
      return { fullscreen: false, maximized: window.isMaximized() };
    }
    if (window.isMaximized()) {
      window.unmaximize();
      return { fullscreen: false, maximized: false };
    }
    window.maximize();
    return { fullscreen: false, maximized: true };
  });
  ipcMain.handle('mn:window-close', (event) => {
    trusted(event);
    if (window && !window.isDestroyed()) window.close();
    return { closed: true };
  });
  window.on('close', (event) => {
    if (tray && !quitting) {
      event.preventDefault();
      window.hide();
    }
  });
  window.on('closed', () => {
    overlay?.dispose();
    stopRemote();
    window = null;
    if (!quitting) {
      quitting = true;
      app.quit();
    }
  });
  window.webContents.on('will-prevent-unload', (event) => {
    if (installingUpdate) {
      event.preventDefault();
      return;
    }
    const response = dialog.showMessageBoxSync(window, {
      type: 'question',
      buttons: ['Continuar no app', 'Sair'],
      defaultId: 0,
      cancelId: 0,
      message: 'Encerrar o M&N?',
      detail:
        'Sua chamada será encerrada. A conta lembrada e as preferências ficam salvas neste computador.',
    });
    if (response === 1) event.preventDefault();
    else quitting = false;
  });
  window.webContents.on('render-process-gone', () => {
    setVoicePowerSave(false);
    voicePriority.setActive(false);
    stopRemote();
    overlay?.dispose();
    cancelCapture();
    applicationAudio.stopAll();
    screenPublisher.dispose();
    activity.dispose();
  });
  window.webContents.on('did-start-navigation', (_, _url, isInPlace, isMainFrame) => {
    if (isMainFrame && !isInPlace) {
      setVoicePowerSave(false);
      voicePriority.setActive(false);
      stopRemote();
      cancelCapture();
    }
  });
  window.webContents.on('did-navigate', () => {
    stopRemote();
    applicationAudio.stopAll();
    screenPublisher.dispose();
  });
  window.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedAppURL(url)) {
      event.preventDefault();
      if (/^https:\/\//.test(url)) void shell.openExternal(url);
    }
  });
  window.webContents.on('will-attach-webview', (event) => event.preventDefault());
  // window.open inherits the opener's Chromium partition, even with some
  // BrowserWindow overrides. File viewers are created through the fixed IPC
  // below, so foreign content never enters the app's API network partition.
  window.webContents.setWindowOpenHandler(({ url, frameName }) => {
    if (frameName === 'mn-stream-pip' && (url === '' || url === 'about:blank')) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          title: 'Mini-player · M&N',
          icon: path.join(__dirname, 'assets/icon.png'),
          width: 640,
          height: 360,
          minWidth: 280,
          minHeight: 158,
          resizable: true,
          maximizable: true,
          minimizable: false,
          alwaysOnTop: true,
          autoHideMenuBar: true,
          backgroundColor: '#090b12',
          webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
            backgroundThrottling: false,
          },
        },
      };
    }
    if (/^https:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  ipcMain.handle('mn:manual', (event) => {
    trusted(event);
    const manualSession = session.fromPartition('mn-manual');
    manualSession.setPermissionCheckHandler(() => false);
    manualSession.setPermissionRequestHandler((_, __, callback) => callback(false));
    const manualArea = screen.getDisplayMatching(window.getBounds()).workAreaSize;
    const viewer = new BrowserWindow({
      title: 'Manual da Corte · A Lei do Trono',
      width: Math.max(480, Math.min(1000, manualArea.width)),
      height: Math.max(520, Math.min(800, manualArea.height)),
      minWidth: 480,
      minHeight: 520,
      icon: path.join(__dirname, 'assets/icon.png'),
      webPreferences: {
        session: manualSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    const manual = pathToFileURL(path.join(root, 'manual/index.html')).href,
      pdf = pathToFileURL(path.join(root, 'manual/A_Lei_do_Trono_Manual_v0.9.0.pdf')).href;
    viewer.webContents.on('will-navigate', (event, url) => {
      if (url.split('#')[0] !== manual && url !== pdf) event.preventDefault();
    });
    viewer.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    void viewer.loadURL(manual).catch((error) => {
      dialog.showErrorBox('Não foi possível abrir o manual', error.message);
      viewer.destroy();
    });
    return { opened: true };
  });
  ipcMain.handle('mn:attachment', (event, choice) => {
    trusted(event);
    if (typeof choice?.url !== 'string' || choice.url.length > 16384)
      throw Error('Link de arquivo inválido.');
    const target = new URL(choice.url);
    if (target.protocol !== 'https:' || target.username || target.password || isAppURL(target.href))
      throw Error('Link de arquivo inválido.');
    const viewer = new BrowserWindow({
      title: 'Arquivo · M&N',
      width: 1024,
      height: 760,
      icon: path.join(__dirname, 'assets/icon.png'),
      webPreferences: {
        session: attachmentSession,
        nodeIntegration: false,
        contextIsolation: true,
        sandbox: true,
      },
    });
    const navigate = (event, url) => {
      if (isAppURL(url)) {
        event.preventDefault();
        void shell.openExternal(url);
      }
    };
    viewer.webContents.on('will-navigate', navigate);
    viewer.webContents.on('will-redirect', navigate);
    viewer.webContents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//.test(url)) void shell.openExternal(url);
      return { action: 'deny' };
    });
    void viewer.loadURL(target.href).catch((error) => {
      if (error.code === 'ERR_ABORTED') {
        viewer.destroy();
        return;
      }
      dialog.showErrorBox('Não foi possível abrir o arquivo', error.message);
      viewer.destroy();
    });
    return { opened: true };
  });
  browserSession.setPermissionCheckHandler((contents, permission, origin, details) => {
    trace('permission', permission, origin, contents === window.webContents);
    if (contents !== window.webContents || !isTrustedAppURL(origin)) return false;
    if (permission === 'media') return preferences.permissions.has(details?.mediaType);
    return [
      'display-capture',
      'fullscreen',
      'speaker-selection',
      'clipboard-sanitized-write',
      'clipboard-write',
    ].includes(permission);
  });
  browserSession.setPermissionRequestHandler(async (contents, permission, callback, details) => {
    trace('permission request', permission, details.mediaTypes, contents === window.webContents);
    if (
      contents !== window.webContents ||
      !isTrustedAppURL(details.requestingUrl || contents.getURL())
    )
      return callback(false);
    if (permission === 'fullscreen') return callback(true);
    if (
      permission === 'speaker-selection' ||
      permission === 'clipboard-sanitized-write' ||
      permission === 'clipboard-write'
    )
      return callback(true);
    // This authorizes opening our picker, not a screen source. The separate
    // display handler still requires the main frame and explicit selection.
    if (permission === 'display-capture') return callback(true);
    if (permission !== 'media') return callback(false);
    // Chromium asks for "media" with no device types before display capture.
    // The next handler presents the explicit screen/window picker. Do not
    // mislabel this as a camera/microphone permission or block behind that dialog.
    if (Array.isArray(details.mediaTypes) && details.mediaTypes.length === 0) return callback(true);
    const types = (details.mediaTypes || ['audio', 'video']).filter((type) =>
      ['audio', 'video'].includes(type),
    );
    if (!types.length) return callback(false);
    if (types.every((type) => preferences.permissions.has(type))) return callback(true);
    const label = types.includes('video')
      ? types.includes('audio')
        ? 'câmera e microfone'
        : 'câmera'
      : 'microfone';
    const answer = await dialog.showMessageBox(window, {
      type: 'question',
      buttons: ['Permitir', 'Cancelar'],
      defaultId: 0,
      cancelId: 1,
      message: 'Permitir acesso ao ' + label + '?',
      detail:
        'Sua escolha será lembrada neste computador. Você pode redefini-la em Configurações > Privacidade. Os controles da chamada permitem desligar quando desejar.',
    });
    if (answer.response === 0) {
      try {
        await preferences.grant(types);
      } catch {
        dialog.showErrorBox(
          'Permissão não salva',
          'O acesso funciona nesta sessão, mas não foi possível lembrar a escolha.',
        );
      }
    }
    callback(answer.response === 0);
  });
  browserSession.setDisplayMediaRequestHandler(async (request, callback) => {
    trace(
      'capture request',
      request.securityOrigin,
      request.frame === window.webContents.mainFrame,
    );
    if (
      request.frame !== window.webContents.mainFrame ||
      !isTrustedAppURL(request.securityOrigin) ||
      capture
    )
      return callback({});
    const pending = {
      id: crypto.randomUUID(),
      callback,
      sources: [],
      audio: request.audioRequested,
      timer: setTimeout(cancelCapture, 60000),
    };
    capture = pending;
    try {
      const isRemote =
        !!remotePermit && !remotePermit.selected && remotePermit.expires > Date.now();
      pending.remote = isRemote;
      const { desktopCapturer } = require('electron'),
        sources = await desktopCapturer.getSources({
          types: ['screen', 'window'],
          thumbnailSize: { width: 320, height: 180 },
        });
      if (capture !== pending || window.isDestroyed()) return;
      const all = sources.filter((s) => s.id !== window.getMediaSourceId()),
        options = isRemote ? all.filter((s) => s.id.startsWith('screen:')) : all;
      pending.sources = all;
      window.webContents.send('mn:capture', {
        id: pending.id,
        audio: request.audioRequested,
        windows: process.platform === 'win32',
        applicationAudio: applicationAudio.capability.available,
        remote: isRemote,
        audioSources: all
          .filter((s) => s.id.startsWith('window:'))
          .map((s) => ({ id: s.id, name: s.name })),
        sources: options.map((s) => ({
          id: s.id,
          name: s.name,
          thumbnail: s.thumbnail.toDataURL(),
        })),
      });
    } catch (error) {
      trace('capture failure', error.message);
      if (capture === pending) cancelCapture();
    }
  });
  ipcMain.handle('mn:capture-select', async (event, choice) => {
    trusted(event);
    if (!capture || choice?.id !== capture.id) return false;
    const current = capture;
    capture = null;
    clearTimeout(current.timer);
    const source = current.sources.find((s) => s.id === choice.source);
    if (!source || (current.remote && !source.id.startsWith('screen:'))) {
      current.callback({});
      if (current.remote) stopRemote();
      return { selected: false };
    }
    if (current.remote) {
      if (!remotePermit || remotePermit.expires < Date.now()) {
        current.callback({});
        stopRemote();
        return { selected: false };
      }
      try {
        remoteInput.select(source.display_id);
        remotePermit.selected = true;
        showRemoteNotice(remotePermit.peerName);
      } catch (error) {
        current.callback({});
        stopRemote();
        return { selected: false, error: error.message };
      }
    }
    let audio = null;
    if (current.audio && choice.audioMode === 'application') {
      const target = current.sources.find(
        (s) =>
          s.id === (source.id.startsWith('window:') ? source.id : choice.audioSource) &&
          s.id.startsWith('window:'),
      );
      try {
        if (!target) throw Error('Escolha uma janela para o áudio isolado.');
        audio = await applicationAudio.start(target.id);
      } catch (error) {
        current.callback({});
        return { selected: false, error: error.message };
      }
    }
    current.callback({
      video: source,
      ...(current.audio &&
      !current.remote &&
      (choice.audioMode === 'system' || choice.audio === true) &&
      process.platform === 'win32'
        ? { audio: 'loopback' }
        : {}),
    });
    return { selected: true, audio };
  });
  const icon = nativeImage
    .createFromPath(path.join(__dirname, 'assets/icon.png'))
    .resize({ width: 32, height: 32 });
  tray = new Tray(icon);
  tray.setToolTip('M&N · A Lei do Trono');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Abrir M&N',
        click: () => {
          showMainWindow();
        },
      },
      { type: 'separator' },
      { label: 'Sair', click: () => app.quit() },
    ]),
  );
  tray.on('double-click', () => {
    showMainWindow();
  });
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: 'M&N',
        submenu: [
          { label: 'Abrir site', click: () => void shell.openExternal(APP_ORIGIN) },
          { type: 'separator' },
          { label: 'Sair', click: () => app.quit() },
        ],
      },
      {
        label: 'Visualização',
        submenu: [
          { role: 'reload' },
          { role: 'resetZoom' },
          { role: 'zoomIn' },
          { role: 'zoomOut' },
          { role: 'togglefullscreen', label: 'Tela cheia', accelerator: 'F11' },
          ...(!app.isPackaged ? [{ role: 'toggleDevTools' }] : []),
        ],
      },
    ]),
  );
  await window.loadURL((devOrigin || APP_ORIGIN) + '/');
}
function cancelCapture() {
  if (!capture) return;
  const current = capture;
  capture = null;
  clearTimeout(current.timer);
  current.callback({});
  if (window && !window.isDestroyed())
    window.webContents.send('mn:capture-cancel', { id: current.id });
}
