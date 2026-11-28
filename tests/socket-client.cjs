'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const modules = Promise.all([
  import('../src/lib/socket/client.ts'),
  import('../src/lib/socket/browser.ts'),
]);

async function setup(options = {}) {
  const [{ createNetworkClient }] = await modules;
  const sent = [],
    warnings = [],
    listeners = new Set();
  const transport = {
    connected: true,
    connect: async () => true,
    send(type, payload = {}) {
      sent.push({ type, ...payload });
      return transport.connected;
    },
    request: async (type) => {
      throw Error('Unexpected request: ' + type);
    },
    serializeIdentity: (operation) => Promise.resolve().then(() => operation(transport)),
    onMessage(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    disconnect() {
      receive({ type: 'connection', connected: false });
    },
  };
  function receive(message) {
    if (message.type === 'connection') transport.connected = message.connected;
    for (const listener of listeners) listener(message);
  }
  const client = createNetworkClient({
    backendHttp: 'https://fixture.example',
    transport,
    warn: (error) => warnings.push(error),
    ...options,
  });
  receive({ type: 'connection', connected: true });
  return { client, sent, warnings, transport, receive };
}

const room = (id, kind = 'chat') => ({ id, kind });
test('cancelled room intent cannot send after identity preparation or connection completes', async () => {
  let releaseToken,
    valid = true;
  const h = await setup({
    getIdentity: () => ({
      user: { id: 'a' },
      getAccessToken: () =>
        new Promise((resolve) => {
          releaseToken = resolve;
        }),
    }),
  });
  h.transport.request = async () => ({
    type: 'auth-result',
    ok: true,
    user: { id: 'a', nickname: 'Alice', role: 'member', permissions: {} },
  });
  const joining = h.client.joinRoom('sala-cetro', 'Alice', () => valid);
  await new Promise((resolve) => setImmediate(resolve));
  valid = false;
  releaseToken('token');
  assert.equal(await joining, false);
  assert.deepEqual(h.sent, []);
  const second = await setup();
  const [{ createNetworkClient }] = await modules;
  let releaseConnection;
  valid = true;
  const transport = {
    ...second.transport,
    connected: false,
    connect: () =>
      new Promise((resolve) => {
        releaseConnection = () => {
          transport.connected = true;
          resolve(true);
        };
      }),
  };
  const client = createNetworkClient({ backendHttp: 'https://fixture.example', transport });
  const reconnecting = client.joinRoom('sala-cetro', 'Alice', () => valid);
  await new Promise((resolve) => setImmediate(resolve));
  valid = false;
  releaseConnection();
  assert.equal(await reconnecting, false);
  assert.deepEqual(second.sent, []);
});
const membership = (client) => {
  const { currentRoom, primaryRoom, gameRoom } = client.getSnapshot();
  return { currentRoom, primaryRoom, gameRoom };
};
const welcome = {
  type: 'welcome',
  clientId: 'peer-1',
  serverVersion: '0.13.0-alpha',
  features: {
    independentGameVoice: true,
    independentTextChannels: true,
    azul: true,
    splendor: true,
    loveLetter: true,
    gameActivity: true,
    soundboard: true,
  },
};

test('typed state keeps text, voice and game memberships independent throughout navigation', async () => {
  const { client, receive } = await setup();
  receive(welcome);
  receive({ type: 'joined-room', room: room('voice') });
  receive({ type: 'joined-text-channel', room: room('text'), primaryRoomId: 'voice' });
  receive({
    type: 'joined-game-room',
    room: room('sala-cetro', 'game'),
    primaryRoomId: 'voice',
    chatRoomId: 'text',
  });
  assert.deepEqual(membership(client), {
    currentRoom: 'text',
    primaryRoom: 'voice',
    gameRoom: 'sala-cetro',
  });
  receive({ type: 'channel-deleted', roomId: 'text' });
  assert.deepEqual(membership(client), {
    currentRoom: null,
    primaryRoom: 'voice',
    gameRoom: 'sala-cetro',
  });
  receive({ type: 'left-voice-room', chatRoomId: 'another-text' });
  assert.deepEqual(membership(client), {
    currentRoom: 'another-text',
    primaryRoom: null,
    gameRoom: 'sala-cetro',
  });
  receive({ type: 'voice-room-attached', room: room('sala-cetro', 'game') });
  assert.equal(client.currentRoom, 'another-text');
  assert.equal(client.primaryRoom, 'sala-cetro');
  receive({ type: 'left-game-room', primaryRoomId: 'voice-2', chatRoomId: 'another-text' });
  assert.deepEqual(membership(client), {
    currentRoom: 'another-text',
    primaryRoom: 'voice-2',
    gameRoom: null,
  });
  receive({ type: 'channel-deleted', roomId: 'voice-2' });
  assert.equal(client.currentRoom, 'another-text');
  assert.equal(client.primaryRoom, null);
  client.leaveRoom();
  assert.deepEqual(membership(client), { currentRoom: null, primaryRoom: null, gameRoom: null });
});

test('state subscriptions observe immutable stable snapshots before message consumers run', async () => {
  const { client, receive, warnings } = await setup();
  let updates = 0;
  const unsubscribe = client.subscribe(() => updates++);
  const throwing = client.subscribe(() => {
    throw Error('observer failed');
  });
  const before = client.getSnapshot();
  receive({ type: 'pong' });
  assert.equal(client.getSnapshot(), before);
  assert.equal(updates, 0);
  client.onMessage((message) => {
    if (message.type === 'welcome') {
      assert.equal(client.clientId, message.clientId);
      assert.equal(
        message.features.soundboard,
        true,
        'other domains keep the complete welcome payload',
      );
    }
  });
  receive(welcome);
  assert.equal(updates, 1);
  assert.equal(warnings.length, 1);
  throwing();
  const snapshot = client.getSnapshot();
  assert(Object.isFrozen(snapshot));
  assert(Object.isFrozen(snapshot.features));
  assert.throws(() => {
    snapshot.currentRoom = 'tampered';
  }, TypeError);
  assert.throws(() => {
    snapshot.features.azul = false;
  }, TypeError);
  unsubscribe();
  receive({ type: 'joined-room', room: room('voice') });
  assert.equal(updates, 1);
  assert.equal(snapshot.currentRoom, null, 'older snapshots remain unchanged');
});

test('malformed membership events cannot corrupt state or reach unconverted consumers', async () => {
  const { client, receive, warnings } = await setup();
  receive(welcome);
  const snapshot = client.getSnapshot();
  const seen = [];
  client.onMessage((message) => seen.push(message));
  for (const message of [
    { type: 'welcome', clientId: 7 },
    { ...welcome, features: { ...welcome.features, independentGameVoice: 'true' } },
    { type: 'joined-room', room: null },
    { type: 'joined-game-room', room: room('game', 'game'), primaryRoomId: [] },
    { type: 'joined-text-channel', room: room('text'), primaryRoomId: 8 },
    { type: 'left-game-room', chatRoomId: {} },
    { type: 'voice-room-attached', room: room('voice', 'unknown') },
    { type: 'channel-deleted', roomId: null },
  ])
    receive(message);
  assert.equal(client.getSnapshot(), snapshot);
  assert.equal(seen.length, 0);
  assert.equal(warnings.length, 8);
  receive({ type: 'chat-message', message: { text: 'still delivered' } });
  assert.equal(seen.length, 1);
});

test('new commands route to negotiated capabilities, while older servers retain room fallback', async () => {
  const { client, receive, sent } = await setup();
  receive(welcome);
  assert.equal(await client.joinRoom('sala-cetro', 'Guest'), true);
  assert.deepEqual(sent.at(-1), { type: 'join-game-room', roomId: 'sala-cetro', name: 'Guest' });
  await client.joinTextChannel('text');
  assert.equal(sent.at(-1).type, 'join-text-channel');
  assert.equal(client.azul('list'), true);
  assert.equal(client.splendor('list'), true);
  assert.equal(client.loveLetter('list'), true);
  assert.equal(client.setActivity({ name: 'Game' }), true);
  client.leaveVoiceRoom();
  assert.equal(sent.at(-1).type, 'leave-voice-room');
  receive({ type: 'welcome', clientId: 'older' });
  assert.equal(client.azul('list'), false);
  assert.equal(client.setActivity({ name: 'Game' }), false);
  await assert.rejects(client.ensureAzul(), /Atualize/);
  await assert.rejects(client.joinTextChannel('text'), /Atualize/);
  await client.joinRoom('sala-cetro');
  assert.equal(sent.at(-1).type, 'join-room');
  receive({ type: 'joined-room', room: room('sala-cetro', 'game') });
  client.leaveGameRoom();
  assert.equal(sent.at(-1).type, 'leave-room');
  assert.equal(client.gameRoom, null);
});

test('remote close retains last-known membership for cleanup, while explicit logout clears it', async () => {
  const { client, receive } = await setup();
  receive(welcome);
  receive({ type: 'joined-room', room: room('voice') });
  receive({ type: 'connection', connected: false });
  assert.equal(client.getSnapshot().connected, false);
  assert.equal(client.currentRoom, 'voice');
  assert.equal(client.gameActivitySupported, false);
  client.disconnect();
  assert.deepEqual(membership(client), { currentRoom: null, primaryRoom: null, gameRoom: null });
});

test('account, guest, name and voice responses are validated before their values are exposed', async () => {
  const { client, transport } = await setup();
  const account = {
    id: 'a',
    nickname: 'Account',
    role: 'member',
    permissions: { manageRoles: false },
  };
  let requests = 0;
  transport.request = async () => {
    requests++;
    return { type: 'auth-result', ok: true, user: account };
  };
  assert.deepEqual(await client.authenticate('token'), account);
  assert.deepEqual(await client.authenticate('token'), account);
  assert.equal(requests, 1);
  transport.request = async () => ({
    type: 'auth-result',
    ok: true,
    user: { ...account, permissions: { manageRoles: 'true' } },
  });
  await assert.rejects(client.authenticate('other-token'), { code: 'INVALID_RESPONSE' });
  transport.request = async () => ({
    type: 'guest-result',
    ok: true,
    guest: { id: 'g', nickname: 'Guest', ticket: 'ticket', expiresAt: 'tomorrow' },
  });
  await assert.rejects(client.authenticateGuest('Guest'), { code: 'INVALID_RESPONSE' });
  transport.request = async () => ({ type: 'name-check-result', available: 'yes' });
  await assert.rejects(client.checkName('Guest'), { code: 'INVALID_RESPONSE' });
  transport.request = async () => ({
    type: 'sfu-response',
    ok: true,
    data: { mode: 'invalid', revision: 1 },
  });
  await assert.rejects(client.prepareVoice(), { code: 'INVALID_RESPONSE' });
  transport.request = async () => ({
    type: 'sfu-response',
    ok: true,
    data: { mode: 'p2p', revision: 2 },
  });
  assert.deepEqual(await client.prepareVoice(), { mode: 'p2p', revision: 2 });
});

test('browser initialization is idempotent and resolves local, IPv6 and installed origins', async () => {
  const [, { initializeNetwork, resolveBackendHttp }] = await modules;
  assert.equal(resolveBackendHttp('127.0.0.1'), 'http://127.0.0.1:10000');
  assert.equal(resolveBackendHttp('localhost'), 'http://localhost:10000');
  assert.equal(resolveBackendHttp('::1'), 'http://[::1]:10000');
  assert.equal(resolveBackendHttp('[::1]'), 'http://[::1]:10000');
  assert.equal(
    resolveBackendHttp('a-lei-do-trono.surge.sh'),
    'https://a-lei-do-trono-server.onrender.com',
  );
  assert.equal(
    resolveBackendHttp('localhost', 'https://fixture.example/api/'),
    'https://fixture.example/api',
  );
  for (const address of [
    'file:///tmp',
    'https://user:secret@example.test',
    'https://example.test/?token=secret',
    'https://example.test/#hash',
  ])
    assert.throws(() => resolveBackendHttp('localhost', address));
  const runtime = { location: { hostname: 'localhost' } };
  const first = initializeNetwork(runtime);
  assert.equal(initializeNetwork(runtime), first);
  assert.equal(runtime.TronoNetwork, first);
  assert.equal(first.connected, false);
  assert.equal(first.BACKEND_WS, 'ws://localhost:10000/ws');
});

test('chat and text joins cannot send after their account preparation loses the navigation guard', async () => {
  for (const method of ['joinChatChannel', 'joinTextChannel']) {
    let release,
      current = true;
    const h = await setup({
      getIdentity: () => ({
        user: { id: 'a' },
        getAccessToken: () =>
          new Promise((resolve) => {
            release = resolve;
          }),
      }),
    });
    h.receive(welcome);
    h.transport.request = async () => ({
      type: 'auth-result',
      ok: true,
      user: { id: 'a', nickname: 'Alice', role: 'member', permissions: {} },
    });
    const pending = h.client[method]('text', 'Alice', () => current);
    await new Promise((resolve) => setImmediate(resolve));
    current = false;
    release('token');
    assert.equal(await pending, false);
    assert.deepEqual(h.sent, []);
  }
});

test('bounded voice recovery retries sequentially and releases its deadline after success', async (t) => {
  const { createVoiceRecovery } = await import('../src/lib/socket/voice-recovery.ts');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const delivered = [], restored = [], attempts = [];
  let reject, resolve, connections = 0, closes = 0;
  const recovery = createVoiceRecovery({
    identity: () => ({ resumeToken: 'secret', accountId: 'a' }),
    transport: { connect: async () => { connections++; return true; }, disconnect: () => closes++ },
    restore: async () => { attempts.push(connections); return new Promise((yes, no) => { resolve = yes; reject = no; }); },
    deliver: m => delivered.push(m), restored: m => restored.push(m),
  });
  assert.equal(recovery.filter({type:'connection',connected:false,code:1006}).recovering, true);
  t.mock.timers.tick(300); await new Promise(r => setImmediate(r));
  t.mock.timers.tick(1000); assert.equal(connections, 1, 'an in-flight attempt cannot overlap another');
  reject(Error('temporary')); await new Promise(r => setImmediate(r));
  t.mock.timers.tick(500); await new Promise(r => setImmediate(r));
  assert.equal(connections, 2);
  assert.equal(recovery.filter({type:'welcome',clientId:'unconfirmed'}), null);
  recovery.filter({type:'voice-roster',players:[]});
  resolve({type:'auth-result',ok:true,resumed:true,clientId:'original',resumeToken:'rotated',authToken:'private-token'});
  await new Promise(r => setImmediate(r));
  assert.equal(restored.length, 1);
  assert(delivered.some(m => m.type === 'welcome' && m.clientId === 'original'));
  assert(delivered.some(m => m.type === 'connection' && m.resumed));
  assert(!JSON.stringify(delivered).includes('private-token'), 'access tokens stay private to the identity owner');
  t.mock.timers.tick(45000); assert.equal(closes, 0); assert.equal(recovery.pending, undefined);
});
test('voice recovery expires once, ignores late authentication and never retries an explicit session replacement', async (t) => {
  const { createVoiceRecovery } = await import('../src/lib/socket/voice-recovery.ts');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const delivered = [], restored = [];
  let resolve, closes = 0;
  const recovery = createVoiceRecovery({
    identity: () => ({resumeToken:'secret',accountId:'a'}),
    transport: {connect: async () => true, disconnect: () => closes++},
    restore: () => new Promise(r => { resolve = r; }),
    deliver: m => delivered.push(m), restored: m => restored.push(m),
  });
  recovery.filter({type:'connection',connected:false,code:1006});
  t.mock.timers.tick(300); await new Promise(r => setImmediate(r));
  t.mock.timers.tick(44700);
  assert.equal(closes, 1);
  assert.equal(delivered.filter(m => m.recoveryFailed).length, 1);
  resolve({resumed:true,clientId:'old',resumeToken:'next'}); await new Promise(r => setImmediate(r));
  assert.equal(restored.length, 0);
  for(const code of [1000,1001,4001,4002]) {
    assert.equal(recovery.filter({type:'connection',connected:false,code}).recovering, undefined);
    assert.equal(recovery.pending, undefined);
  }
});

test('logout cancels identity commands already waiting for voice recovery', async () => {
  const h = await setup({ getIdentity: () => ({user:{id:'a'},getAccessToken:async ()=>'token'}) });
  let requests = 0;
  h.transport.request = async () => {
    requests++;
    return {type:'auth-result',ok:true,user:{id:'a',nickname:'Ana',role:'member',permissions:{}},resumeToken:'recovery-token'};
  };
  h.transport.connect = async () => { h.transport.connected = true; return true; };
  h.receive({type:'welcome',clientId:'old',features:{voiceResume:true}});
  await h.client.authenticate('token');
  h.client.setVoiceState(true);
  h.receive({type:'connection',connected:false,code:1006});
  const stale = h.client.authenticate('old-account-token');
  h.client.disconnect();
  await assert.rejects(stale,/Conexão encerrada/);
  assert.equal(requests,1,'a command submitted before logout cannot authenticate again');
});

test('a leave queued during an expired recovery cannot detach a later call', async (t) => {
  t.mock.timers.enable({apis:['setTimeout']});
  const h = await setup({recoveryWindowMs:1000,getIdentity:()=>({user:{id:'a'},getAccessToken:async()=>'token'})});
  let resumed=false;
  h.transport.request=async()=>({type:'auth-result',ok:true,user:{id:'a',nickname:'Ana',role:'member',permissions:{}},resumeToken:'capability',clientId:'original',resumed});
  h.transport.connect=async()=>{h.transport.connected=true;return true;};
  h.receive({type:'welcome',clientId:'original',features:{voiceResume:true,independentGameVoice:true}});
  await h.client.authenticate('token'); h.client.setVoiceState(true);
  h.receive({type:'connection',connected:false,code:1006});h.client.leaveVoiceRoom();
  t.mock.timers.tick(1000);
  await h.client.authenticate('token');h.client.setVoiceState(true);
  h.sent.length=0;resumed=true;
  h.receive({type:'connection',connected:false,code:1006});t.mock.timers.tick(300);
  await new Promise(r=>setImmediate(r));
  assert(!h.sent.some(m=>m.type==='leave-voice-room'||m.type==='leave-room'));
  assert(h.sent.some(m=>m.type==='voice-state'&&m.joined));
  h.client.disconnect();
});

test('ensureAuthenticated refreshes once on expired access token before expiring the session', async () => {
  let expired = 0;
  let refreshes = 0;
  const authTokens = [];
  const h = await setup({
    getIdentity: () => ({
      user: { id: 'a' },
      getAccessToken: async () => 'stale-token',
      refresh: async () => {
        refreshes++;
        return 'fresh-token';
      },
      expire: () => {
        expired++;
      },
      open: () => {},
    }),
  });
  h.transport.connect = async () => {
    h.transport.connected = true;
    return true;
  };
  h.transport.request = async (type, payload) => {
    if (type !== 'authenticate') return { type: 'ok' };
    authTokens.push(payload.access_token);
    if (payload.access_token === 'stale-token') {
      return {
        type: 'auth-result',
        ok: false,
        error: { code: 'AUTH_EXPIRED', message: 'Sua sessão expirou.' },
      };
    }
    return {
      type: 'auth-result',
      ok: true,
      user: { id: 'a', nickname: 'Ana', role: 'member', permissions: {} },
    };
  };
  const joined = await h.client.joinRoom('chat-livre');
  assert.equal(joined, true);
  assert.equal(refreshes, 1);
  assert.deepEqual(authTokens, ['stale-token', 'fresh-token']);
  assert.equal(expired, 0);
  h.client.disconnect();
});
