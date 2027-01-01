'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function loadModel() {
  return import(pathToFileURL(path.resolve('src/lib/hall-event/model.ts')).href);
}

async function loadServerService() {
  return import(pathToFileURL(path.resolve('server/hall-event-service.ts')).href);
}

test('adaptive table tiers expand 4 -> 6 -> 8 -> 10 and preserve seated rows cleanly', async () => {
  const { neededTableTier, remapSeatsForTier } = await loadModel();

  assert.equal(neededTableTier(0), 4);
  assert.equal(neededTableTier(1), 4);
  assert.equal(neededTableTier(4), 4);
  assert.equal(neededTableTier(5), 6);
  assert.equal(neededTableTier(6), 6);
  assert.equal(neededTableTier(7), 8);
  assert.equal(neededTableTier(8), 8);
  assert.equal(neededTableTier(9), 10);
  assert.equal(neededTableTier(10), 10);

  // 4-seat table: 0,1 back row; 2,3 front row -> expanding to 6 seats keeps back on 0,1 and front on 3,4
  const remappedTo6 = remapSeatsForTier({ 0: 'a', 1: 'b', 2: 'c', 3: 'd' }, 4, 6);
  assert.deepEqual(remappedTo6, { 0: 'a', 1: 'b', 3: 'c', 4: 'd' });

  // Contracting back from 6 -> 4 when 5th left
  const remappedTo4 = remapSeatsForTier({ 0: 'a', 1: 'b', 3: 'c', 4: 'd' }, 6, 4);
  assert.deepEqual(remappedTo4, { 0: 'a', 1: 'b', 2: 'c', 3: 'd' });
});

test('local daylight boundaries and custom equipment survive presence validation', async () => {
  const { hallDaylight, sanitizeHallStatePayload } = await loadModel();
  assert.deepEqual(
    [5, 6, 16, 17, 23].map((h) => hallDaylight(h)),
    [false, true, true, false, false],
  );
  const avatar = { glassesColor: '#abcd12', headgearColor: '#112233', backColor: '#fed321' };
  const clean = sanitizeHallStatePayload({ avatar }).avatar;
  for (const key of Object.keys(avatar)) assert.equal(clean[key], avatar[key]);
  assert.notEqual(
    sanitizeHallStatePayload({ avatar: { glassesColor: 'bad' } }).avatar.glassesColor,
    'bad',
  );
});

test('hall avatar sanitizer clamps body height/build and rejects unknown options', async () => {
  const { sanitizeHallAvatar, defaultAvatarForId, DEFAULT_HALL_AVATAR } = await loadModel();

  const clean = sanitizeHallAvatar({
    height: 9.5,
    build: 0.1,
    hairStyle: 'fade-quiff',
    beard: 'trimmed',
    faceShape: 'invalid-shape',
    cloak: 'javascript:alert(1)',
  });
  assert.equal(clean.height, 1.14);
  assert.equal(clean.build, 0.78);
  assert.equal(clean.hairStyle, 'fade-quiff');
  assert.equal(clean.beard, 'trimmed');
  assert.equal(clean.faceShape, DEFAULT_HALL_AVATAR.faceShape);
  assert.equal(clean.cloak, DEFAULT_HALL_AVATAR.cloak);

  const detA = defaultAvatarForId('account-123');
  const detB = defaultAvatarForId('account-123');
  assert.deepEqual(detA, detB);
  const faces = new Set(
    Array.from({ length: 100 }, (_, i) => defaultAvatarForId(String(i)).court.face),
  );
  assert.equal(faces.size, 12);
});

test('shouldShowHallEvent suppresses Discord layout on desktop PC only and leaves Android untouched', async () => {
  const { shouldShowHallEvent } = await loadModel();

  assert.equal(
    shouldShowHallEvent({
      enabled: true,
      authenticated: true,
      inGameScreen: false,
      isAndroid: false,
      viewportWidth: 1280,
      userModeOverride: null,
    }),
    true,
  );
  assert.equal(
    shouldShowHallEvent({
      enabled: true,
      authenticated: true,
      inGameScreen: false,
      isAndroid: true,
      viewportWidth: 1280,
      userModeOverride: null,
    }),
    false,
  );
  assert.equal(
    shouldShowHallEvent({
      enabled: true,
      authenticated: true,
      inGameScreen: true,
      isAndroid: false,
      viewportWidth: 1280,
      userModeOverride: null,
    }),
    false,
  );
  assert.equal(
    shouldShowHallEvent({
      enabled: true,
      authenticated: true,
      inGameScreen: false,
      isAndroid: false,
      viewportWidth: 1280,
      userModeOverride: 'classic',
    }),
    false,
  );
});

test('server hall-event service validates state, broadcasts snapshots/updates and cleans up on disconnect', async () => {
  const { createHallEventService } = await loadServerService();

  const sent = [];
  const wsA = {
    clientId: 'client-a',
    account: { id: 'acc-a', nickname: 'Semchakra10', role: 'creator' },
    guest: null,
  };
  const wsB = {
    clientId: 'client-b',
    account: { id: 'acc-b', nickname: 'BotCorte', role: 'member' },
    guest: null,
  };
  const wsAnon = { clientId: 'client-anon', account: null, guest: null };

  const clients = new Set([wsA, wsB, wsAnon]);
  const service = createHallEventService({
    wss: { clients },
    send: (target, payload) => sent.push({ to: target.clientId, payload }),
  });

  // Unauthenticated client is ignored
  service.handleState(wsAnon, { x: 500, y: 500 });
  assert.equal(sent.length, 0);

  // Client A publishes hall state -> broadcast to authenticated clients A & B (never anon)
  service.handleState(wsA, {
    x: 650,
    y: 520,
    facingX: 0,
    facingY: -1,
    seated: true,
    seatIdx: 0,
    avatar: { hairStyle: 'fade-quiff', height: 1.05, build: 1.1 },
  });
  const updates = sent.filter((e) => e.payload.type === 'hall-update');
  assert.equal(updates.length, 2);
  assert.ok(updates.every((e) => e.to !== 'client-anon'));
  assert.equal(updates[0].payload.member.name, 'Semchakra10');
  assert.equal(updates[0].payload.member.avatar.hairStyle, 'fade-quiff');

  // Client B requests snapshot -> receives Client A
  sent.length = 0;
  service.sendSnapshot(wsB);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].payload.type, 'hall-snapshot');
  assert.equal(sent[0].payload.members.length, 1);
  assert.equal(sent[0].payload.members[0].clientId, 'client-a');

  // Client A disconnects -> hall-leave broadcast & removed from snapshot
  sent.length = 0;
  service.disconnect(wsA);
  const leaves = sent.filter((e) => e.payload.type === 'hall-leave');
  assert.equal(leaves.length, 1);
  assert.equal(leaves[0].to, 'client-b');
  assert.equal(leaves[0].payload.clientId, 'client-a');

  sent.length = 0;
  service.sendSnapshot(wsB);
  assert.equal(sent[0].payload.members.length, 0);
});

test('dimensional cinematic gates once on first PC desktop open and supports forced replay', async () => {
  const cinematic = await import(
    pathToFileURL(path.resolve('src/lib/hall-event/intro-cinematic.ts')).href
  );
  const {
    shouldPlayHallCinematic,
    readHallCinematicSeen,
    markHallCinematicSeen,
    HALL_CINEMATIC_STORAGE_KEY,
  } = cinematic;

  const store = new Map();
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };

  assert.equal(readHallCinematicSeen(fakeStorage), false);
  assert.equal(
    shouldPlayHallCinematic({
      hallEventActive: true,
      alreadySeen: readHallCinematicSeen(fakeStorage),
      inGameScreen: false,
      isAndroid: false,
    }),
    true,
  );

  // Never plays on Android or inside a game screen
  assert.equal(
    shouldPlayHallCinematic({
      hallEventActive: true,
      alreadySeen: false,
      inGameScreen: false,
      isAndroid: true,
    }),
    false,
  );
  assert.equal(
    shouldPlayHallCinematic({
      hallEventActive: true,
      alreadySeen: false,
      inGameScreen: true,
      isAndroid: false,
    }),
    false,
  );

  // Marking seen prevents automatic replay, but explicit forceReplay works
  markHallCinematicSeen(fakeStorage);
  assert.equal(store.get(HALL_CINEMATIC_STORAGE_KEY), '1');
  assert.equal(readHallCinematicSeen(fakeStorage), true);
  assert.equal(
    shouldPlayHallCinematic({
      hallEventActive: true,
      alreadySeen: true,
      inGameScreen: false,
      isAndroid: false,
    }),
    false,
  );
  assert.equal(
    shouldPlayHallCinematic({
      hallEventActive: true,
      alreadySeen: true,
      forceReplay: true,
      inGameScreen: false,
      isAndroid: false,
    }),
    true,
  );
});

test('dimensional cinematic timeline progresses classic-hold -> suction -> emerge -> settle -> done and honors reduced motion', async () => {
  const { evaluateCinematicFrame, HALL_CINEMATIC_DURATION_MS, HALL_CINEMATIC_REDUCED_DURATION_MS } =
    await import(pathToFileURL(path.resolve('src/lib/hall-event/intro-cinematic.ts')).href);

  // Phase 1: Classic layout visible and intact before suction
  const p1 = evaluateCinematicFrame(120, false);
  assert.equal(p1.phase, 'classic-hold');
  assert.equal(p1.showClassic, true);
  assert.equal(p1.showHall, false);
  assert.equal(p1.classicOpacity, 1);

  // Phase 2: Classic layout rotates, shrinks, and gets pulled into vortex
  const p2 = evaluateCinematicFrame(1750, false);
  assert.equal(p2.phase, 'suction');
  assert.equal(p2.showClassic, true);
  assert.equal(p2.showHall, false);
  assert.ok(p2.classicScale < 0.85, `Expected classicScale < 0.85, got ${p2.classicScale}`);
  assert.ok(
    p2.classicRotateDeg < -60,
    `Expected negative spiral rotation, got ${p2.classicRotateDeg}`,
  );
  assert.ok(p2.vortexAlpha > 0.9);

  // Phase 3: Classic gone, Medieval Hall emerges from center with title flash
  const p3 = evaluateCinematicFrame(2900, false);
  assert.equal(p3.phase, 'emerge');
  assert.equal(p3.showClassic, false);
  assert.equal(p3.showHall, true);
  assert.ok(p3.hallOpacity > 0.5);
  assert.ok(p3.hallScale > 0.4);
  assert.ok(p3.titleAlpha > 0.2);

  // Done: Hall 100% settled, classic hidden, vortex gone
  const done = evaluateCinematicFrame(HALL_CINEMATIC_DURATION_MS + 100, false);
  assert.equal(done.phase, 'done');
  assert.equal(done.showClassic, false);
  assert.equal(done.showHall, true);
  assert.equal(done.hallScale, 1);
  assert.equal(done.hallOpacity, 1);
  assert.equal(done.vortexAlpha, 0);

  // Reduced motion: zero rotation or shake, fast completion
  const redMid = evaluateCinematicFrame(420, true);
  assert.equal(redMid.classicRotateDeg, 0);
  assert.equal(redMid.classicShakeX, 0);
  assert.equal(redMid.hallRotateDeg, 0);
  const redDone = evaluateCinematicFrame(HALL_CINEMATIC_REDUCED_DURATION_MS + 10, true);
  assert.equal(redDone.phase, 'done');
});

test('expanded avatar catalog accepts new hairstyles, outfits, glasses, headgear and back items', async () => {
  const {
    sanitizeHallAvatar,
    HAIR_STYLES,
    OUTFIT_STYLES,
    GLASSES_STYLES,
    HEADGEAR_STYLES,
    BACK_ITEM_STYLES,
  } = await loadModel();

  assert.ok(HAIR_STYLES.length >= 20);
  assert.ok(OUTFIT_STYLES.length >= 9);
  assert.ok(GLASSES_STYLES.length >= 6);
  assert.ok(HEADGEAR_STYLES.length >= 10);
  assert.ok(BACK_ITEM_STYLES.length >= 8);

  const custom = sanitizeHallAvatar({
    hairStyle: 'black-power',
    outfit: 'hoodie',
    glasses: 'visor',
    headgear: 'headset',
    backItem: 'backpack',
  });
  assert.equal(custom.hairStyle, 'black-power');
  assert.equal(custom.outfit, 'hoodie');
  assert.equal(custom.glasses, 'visor');
  assert.equal(custom.headgear, 'headset');
  assert.equal(custom.backItem, 'backpack');

  const royal = sanitizeHallAvatar({
    hairStyle: 'curly-long',
    outfit: 'royal',
    glasses: 'monocle',
    headgear: 'wizard',
    backItem: 'wings',
  });
  assert.equal(royal.hairStyle, 'curly-long');
  assert.equal(royal.outfit, 'royal');
  assert.equal(royal.glasses, 'monocle');
  assert.equal(royal.headgear, 'wizard');
  assert.equal(royal.backItem, 'wings');
});

test('guided spotlight tour persists seen state and clamps card placement inside viewport', async () => {
  const tour = await import(pathToFileURL(path.resolve('src/lib/hall-event/tour.ts')).href);
  const {
    HALL_TOUR_STEPS,
    HALL_TOUR_STORAGE_KEY,
    readHallTourSeen,
    markHallTourSeen,
    computeTourCardPlacement,
  } = tour;

  assert.ok(HALL_TOUR_STEPS.length >= 5);
  assert.equal(HALL_TOUR_STEPS[0].id, 'settings');

  const store = new Map();
  const fakeStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  assert.equal(readHallTourSeen(fakeStorage), false);
  markHallTourSeen(fakeStorage);
  assert.equal(store.get(HALL_TOUR_STORAGE_KEY), '1');
  assert.equal(readHallTourSeen(fakeStorage), true);

  // Target near top-right corner should stay safely clamped inside viewport
  const placed = computeTourCardPlacement(
    { left: 1120, top: 12, width: 120, height: 34 },
    1280,
    720,
    'bottom',
  );
  assert.ok(placed.left >= 16 && placed.left + 340 <= 1280 - 16);
  assert.ok(placed.top >= 16 && placed.top + 178 <= 720 - 16);
  assert.equal(placed.arrowSide, 'top');
});

test('illustrated court fits ten reservations, contracts and keeps all seats inside the table', async () => {
  const { courtLayout, fireworksActive, nearCourtMirror } = await loadModel();
  for (let n = 0; n <= 10; n++) {
    const ids = Array.from({ length: n }, (_, i) => 9 - i);
    const layout = courtLayout(ids);
    assert.equal(layout.tier, Math.max(4, Math.ceil(n / 2) * 2));
    assert.equal(layout.spots.length, layout.tier);
    assert.equal(new Set(layout.spots.map((s) => [s.x, s.y].join())).size, layout.tier);
    for (const id of ids) assert(Math.abs(layout.byId.get(id).x - 640) < layout.width / 2);
    assert.deepEqual(courtLayout(ids.reverse()), layout);
  }
  assert.equal(nearCourtMirror(1150, 450), true);
  assert.equal(nearCourtMirror(640, 500), false);
  assert.equal(fireworksActive(0), true);
  assert.equal(fireworksActive(1), true);
  assert.equal(fireworksActive(2), false);
  assert.equal(fireworksActive(23), false);
});

test('court gender survives an update and late arrival with compatible legacy defaults', async () => {
  const { sanitizeHallAvatar } = await loadModel();
  const { createHallEventService } = await loadServerService();
  const user = { clientId: '1', account: { id: 'a', nickname: 'Nina' } };
  let msg;
  const hall = createHallEventService({
    wss: { clients: [user] },
    send(_, m) {
      msg = m;
    },
  });
  for (const gender of ['masculino', 'feminino']) {
    hall.handleState(user, { avatar: { gender, court: { v: 1, face: 8, gender } }, seatPose: 0.5 });
    assert.equal(msg.member.avatar.court.gender, gender);
    assert.equal(msg.member.seatPose, 0.5);
    hall.sendSnapshot(user);
    assert.equal(msg.members[0].avatar.gender, gender);
  }
  assert.equal(sanitizeHallAvatar({ court: { v: 1, gender: '??' } }).court.gender, 'masculino');
});

test('court avatar survives presence updates and late join with bounded equipment', async () => {
  const { createHallEventService } = await loadServerService();
  const a = { clientId: 'a', guest: { id: 'a', nickname: 'A' } };
  const b = { clientId: 'b', guest: { id: 'b', nickname: 'B' } };
  let last;
  const service = createHallEventService({
    wss: { clients: [a, b] },
    send(client, message) {
      if (client === b) last = message;
    },
  });
  const court = {
    v: 1,
    model: 11,
    jewel: 18,
    hatColor: '#123456',
    jewelFit: [94, -3],
    frameFit: [120, 7],
    frame: 2,
    hairTint: null,
    weapon: 8,
    face: 11,
    beard: 9,
  };
  service.handleState(a, { avatar: { court } });
  const saved = last.member.avatar.court;
  for (const [key, value] of Object.entries(court)) assert.deepEqual(saved?.[key], value);
  service.sendSnapshot(b);
  assert.deepEqual(last.members[0].avatar.court, saved);
  service.handleState(a, {
    avatar: {
      court: { ...court, jewel: 20, hatColor: 'bad', fits: { extra: true }, frameFit: [0, -99] },
    },
  });
  const clean = last.member.avatar.court;
  assert.equal(clean.jewel, 0);
  assert.equal(clean.fits, undefined);
  assert.equal(clean.hatColor, '#3458c7');
  assert.deepEqual(clean.frameFit, [100, 0]);
  for (const avatar of [{}, { court: { v: 2 } }]) {
    service.handleState(a, { avatar });
    assert.equal('court' in last.member.avatar, false);
  }
});

test('court reservations serialize competing arrivals, moves, full tables and departures', async () => {
  const { createHallEventService } = await loadServerService();
  const { COURT_SEATS } = await loadModel();
  const clients = Array.from({ length: 12 }, (_, i) => ({
    clientId: String(i),
    account: { id: 'u' + i, nickname: 'Person ' + i },
  }));
  let last;
  const hall = createHallEventService({
    wss: { clients },
    send(ws, m) {
      if (ws === clients[11]) last = m;
    },
  });
  function state(i, table = 'large', extra = {}) {
    hall.handleState(clients[i], { courtTable: table, seatIdx: 0, seated: false, ...extra });
  }
  function snapshot() {
    hall.sendSnapshot(clients[11]);
    return Object.fromEntries(last.members.map((m) => [m.clientId, m]));
  }
  for (let i = 0; i < 12; i++) state(i);
  const initial = snapshot();
  const seats = Object.values(initial)
    .map((m) => m.courtSeat)
    .filter((n) => Number.isInteger(n));
  assert.equal(seats.length, 10);
  assert.equal(new Set(seats).size, 10);
  assert.equal(COURT_SEATS.length, 10);
  assert.equal(seats.filter((n) => COURT_SEATS[n].table === 'large').length, 6);
  assert.equal(initial[10].courtSeat, null);
  state(0, 'small', { seated: true, courtSeat: initial[6].courtSeat });
  assert.equal(snapshot()[0].courtSeat, initial[0].courtSeat);
  state(0, 'large', { x: 1050, y: 650 });
  assert.equal(snapshot()[0].courtSeat, initial[0].courtSeat);
  hall.disconnect(clients[7]);
  assert.equal(snapshot()[10].courtSeat, initial[7].courtSeat);
  state(2, null);
  assert.equal(snapshot()[11].courtSeat, initial[2].courtSeat);
  state(6, null, { leaveHall: true });
  assert.equal(snapshot()[6], undefined);
  state(0, 'small');
  const after = snapshot();
  assert.equal(after[0].courtSeat, initial[6].courtSeat);
  for (const i of [1, 3, 4, 5, 8, 9]) assert.equal(after[i].courtSeat, initial[i].courtSeat);
  state(2, 'invalid', { courtSeat: 1 });
  assert.equal(snapshot()[2].courtSeat, null);
  // A client using the old protocol keeps its own index and gets a free illustrated seat.
  hall.handleState(clients[2], { seated: true, seatIdx: 9 });
  assert.equal(snapshot()[2].seatIdx, 9);
  assert.equal(snapshot()[2].courtSeat, initial[0].courtSeat);
});

test('clicking a bench requests that free place without taking another caller’s seat', async () => {
  const { courtLayout } = await loadModel();
  const { createHallEventService } = await loadServerService();
  const clients = ['a', 'b'].map((clientId) => ({
    clientId,
    account: { id: clientId, nickname: clientId },
  }));
  const updates = new Map();
  const hall = createHallEventService({
    wss: { clients },
    send(_, msg) {
      updates.set(msg.member.clientId, msg.member.courtSeat);
    },
  });
  for (const client of clients) hall.handleState(client, { courtTable: 'large', preferredSeat: 3 });
  assert.equal(updates.get('a'), 3);
  assert.notEqual(updates.get('b'), 3);
  assert.deepEqual(courtLayout([3]).byId.get(3), { x: 725, y: 665 });
  assert.deepEqual(courtLayout([3, 0]).byId.get(3), { x: 725, y: 665 });
});

test('automatic entry follows the adaptive table but excludes exits and mirror', async () => {
  const { courtLayout, nearCourtTable } = await loadModel();
  for (const n of [4, 6, 8, 10]) {
    const { width } = courtLayout(Array.from({ length: n }, (_, i) => i));
    for (const [x, y] of [
      [640, 680],
      [640, 441],
      [640 - width / 2 - 35, 540],
      [640 + width / 2 + 35, 540],
    ])
      assert.equal(nearCourtTable(x, y, width), true);
    for (const [x, y] of [
      [116, 635],
      [88, 675],
      [1192, 675],
      [1064, 451],
      [1220, 451],
    ])
      assert.equal(nearCourtTable(x, y, width), false);
  }
});

test('emotes are bounded, retain elapsed time and never restart for late viewers', async (t) => {
  const { createHallEventService } = await loadServerService();
  const { EMOTE_MS, sanitizeHallStatePayload } = await loadModel();
  const user = { clientId: '1', account: { id: 'a', nickname: 'Nina' } };
  let msg,
    now = 10000;
  t.mock.method(Date, 'now', () => now);
  const hall = createHallEventService({
    wss: { clients: [user] },
    send(_, m) {
      msg = m;
    },
  });
  const effect = { id: 55, k: 5, age: 30 };
  hall.handleState(user, { effect, step: 2 });
  assert.deepEqual(msg.member.effect, effect);
  assert.equal(msg.member.step, 2);
  now += 500;
  hall.handleState(user, { effect });
  assert.equal(msg.member.effect.age, 530);
  now += 300;
  hall.sendSnapshot(user);
  assert.equal(msg.members[0].effect.age, 830);
  now += EMOTE_MS;
  hall.sendSnapshot(user);
  assert.equal(msg.members[0].effect, null);
  for (const bad of [{ k: 10 }, { id: -1 }, { age: EMOTE_MS }, { age: -1 }, { k: 1.5 }]) {
    assert.equal(sanitizeHallStatePayload({ effect: { ...effect, ...bad } }).effect, null);
  }
});
