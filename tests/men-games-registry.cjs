'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  MEN_GAMES_REGISTRY,
  MEN_GAMES_REGISTRY_URL,
  MEN_GAMES_CACHE_KEY,
  fetchRemoteGamesRegistry,
  getAllRegisteredGames,
  getCachedOrRegisteredGames,
  getIndexedGame,
  getRegisteredGame,
  getGameByDestination,
  readCachedGamesRegistry,
  writeCachedGamesRegistry,
} = require('../src/lib/men-games/registry.ts');

test('MeN Games Registry exports all 10 canonical games with complete metadata', () => {
  const games = getAllRegisteredGames();
  assert.equal(games.length, 10);
  assert.equal(games, MEN_GAMES_REGISTRY);

  const expectedDestinations = [
    'throne',
    'azul',
    'splendor',
    'similo',
    'love-letter',
    'ticket-to-ride',
    'roguelite',
    'atalaia',
    'nexus',
    'frontline',
  ];

  for (const dest of expectedDestinations) {
    const game = games.find((g) => g.destination === dest);
    assert.ok(game, `Missing game in registry for destination: ${dest}`);
    assert.equal(typeof game.id, 'string');
    assert.equal(typeof game.title, 'string');
    assert.equal(typeof game.tag, 'string');
    assert.equal(typeof game.description, 'string');
    assert.equal(typeof game.version, 'string');
    assert.equal(typeof game.entryUrl, 'string');
    assert.equal(typeof game.image, 'string');
    assert.equal(typeof game.authRequired, 'boolean');
    assert.equal(typeof game.fullscreen, 'boolean');
    assert.equal(typeof game.multiplayer, 'boolean');
    assert.equal(game.status, 'available');
  }
});

test('getRegisteredGame finds games by canonical ID or destination', () => {
  const throne = getRegisteredGame('throne');
  assert.ok(throne);
  assert.equal(throne.title, 'A Lei do Trono');
  assert.equal(throne.launchMode, 'embedded-stage');

  const roguelite = getRegisteredGame('roguelite');
  assert.ok(roguelite);
  assert.equal(roguelite.title, 'Cinzas do Abismo');
  assert.equal(roguelite.launchMode, 'isolated-iframe');

  const atalaia = getRegisteredGame('atalaia');
  assert.ok(atalaia);
  assert.equal(atalaia.title, 'Atalaia');
  assert.equal(atalaia.launchMode, 'external-window');

  assert.equal(getRegisteredGame('non-existent-game'), undefined);
});

test('getGameByDestination resolves each destination route correctly', () => {
  assert.equal(getGameByDestination('nexus')?.title, 'Nexus');
  assert.equal(getGameByDestination('frontline')?.title, 'Projeto Frontline');
  assert.equal(getGameByDestination('similo')?.title, 'Similo');
  assert.equal(getGameByDestination('azul')?.title, 'Azul');
  assert.equal(getGameByDestination('community'), undefined);
});

test('games/registry.json matches TypeScript registry data integrity', () => {
  const jsonPath = path.resolve(__dirname, '../games/registry.json');
  assert.ok(fs.existsSync(jsonPath), 'games/registry.json must exist');
  const jsonContent = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

  assert.equal(jsonContent.version, '1.0.0');
  assert.equal(Array.isArray(jsonContent.games), true);
  assert.equal(jsonContent.games.length, MEN_GAMES_REGISTRY.length);

  for (const game of MEN_GAMES_REGISTRY) {
    const fromJson = jsonContent.games.find((g) => g.id === game.id);
    assert.ok(fromJson, `Game ${game.id} missing in games/registry.json`);
    assert.equal(fromJson.title, game.title);
    assert.equal(fromJson.destination, game.destination);
    assert.equal(fromJson.launchMode, game.launchMode);
    assert.equal(fromJson.version, game.version);
    assert.equal(fromJson.authRequired, game.authRequired);
  }
});

test('fetchRemoteGamesRegistry indexes remote MENGAMES catalog and keeps offline fallback', async () => {
  assert.equal(MEN_GAMES_REGISTRY_URL, 'https://men-games.surge.sh/registry.json');

  const offlineFallback = await fetchRemoteGamesRegistry(async () => {
    throw new Error('network offline');
  });
  assert.equal(offlineFallback.length, MEN_GAMES_REGISTRY.length);

  const remoteGames = await fetchRemoteGamesRegistry(async (url) => {
    assert.equal(url, MEN_GAMES_REGISTRY_URL);
    return {
      ok: true,
      async json() {
        return {
          version: '1.0.1',
          games: [
            {
              id: 'throne',
              destination: 'throne',
              title: 'A Lei do Trono (Remoto)',
              tag: 'ESTRATÉGIA · CARTAS',
              description: 'Atualizado via MENGAMES',
              version: '0.14.1',
              category: 'strategy',
              launchMode: 'embedded-stage',
              entryUrl: '/assets/cards/',
              image: '/assets/games/throne-cover.webp',
              authRequired: true,
              fullscreen: true,
              multiplayer: true,
              status: 'available',
            },
            {
              id: 'novo-jogo',
              destination: 'novo-jogo',
              title: 'Novo Jogo Indexado',
              tag: 'ARCADE',
              description: 'Publicado só no MENGAMES',
              version: '1.0.0',
              category: 'action',
              launchMode: 'isolated-iframe',
              entryUrl: '/novo-jogo/index.html',
              image: '/assets/games/novo-jogo.webp',
              authRequired: false,
              fullscreen: true,
              multiplayer: false,
              status: 'available',
            },
          ],
        };
      },
    };
  });

  assert.equal(remoteGames.length, 2);
  assert.equal(remoteGames[0].title, 'A Lei do Trono (Remoto)');
  assert.equal(remoteGames[1].entryUrl, 'https://men-games.surge.sh/novo-jogo/index.html');
  assert.equal(remoteGames[1].image, 'https://men-games.surge.sh/assets/games/novo-jogo.webp');
  assert.equal(getIndexedGame('novo-jogo')?.title, 'Novo Jogo Indexado');

  assert.equal(MEN_GAMES_CACHE_KEY, 'mn-games-registry-cache-v1');
  const backing = new Map();
  const mockStorage = {
    getItem: (k) => backing.get(k) ?? null,
    setItem: (k, v) => {
      backing.set(k, v);
    },
  };
  assert.equal(readCachedGamesRegistry(mockStorage), null);
  assert.equal(getCachedOrRegisteredGames(mockStorage), MEN_GAMES_REGISTRY);

  writeCachedGamesRegistry(remoteGames, mockStorage);
  const restored = readCachedGamesRegistry(mockStorage);
  assert.ok(restored);
  assert.equal(restored.length, 2);
  assert.equal(restored[1].id, 'novo-jogo');
  assert.equal(getCachedOrRegisteredGames(mockStorage)[1].title, 'Novo Jogo Indexado');

  const cachedOnOffline = await fetchRemoteGamesRegistry(async () => {
    throw new Error('offline after cache');
  }, mockStorage);
  assert.equal(cachedOnOffline.length, 2);
  assert.equal(cachedOnOffline[1].id, 'novo-jogo');
});
