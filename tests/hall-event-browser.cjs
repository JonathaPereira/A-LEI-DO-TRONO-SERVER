'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const express = require('express');
const { chromium, expect } = require('@playwright/test');
const { startFixture } = require('./auth-fixture');

const ARTIFACT_DIR = path.resolve('artifacts/hall-event-2027');

test(
  'Illustrated hall with adaptive seating, synchronized mirrors, open voice, TVs and classic mode',
  { timeout: 240000 },
  async (t) => {
    const server = await new Promise((resolve) => {
      const s = express()
        .use(express.static(path.resolve('out')))
        .listen(0, '127.0.0.1', () => resolve(s));
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    let restricted = false;
    if (process.platform === 'linux') {
      try {
        restricted =
          JSON.parse(await fs.readFile('/etc/chromium/policies/managed/misc.json', 'utf8'))
            .WebRtcIPHandling === 'disable_non_proxied_udp';
      } catch {}
    }

    const fixture = await startFixture({ port: 10938, appOrigin: origin });
    let browser;
    const errors = [];
    const openContexts = [];

    try {
      await fs.mkdir(ARTIFACT_DIR, { recursive: true });
      browser = await chromium.launch({
        ...(process.platform === 'win32'
          ? { channel: 'msedge' }
          : { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined }),
        args: [
          '--no-sandbox',
          '--use-fake-device-for-media-stream',
          '--use-fake-ui-for-media-stream',
          '--autoplay-policy=no-user-gesture-required',
          '--mute-audio',
        ],
      });

      async function spawnClient({ index, nickname, toneHz, classicMode = false }) {
        const email = `hall-bot-${index}@example.test`;
        await fixture.call('signup', { email, nickname, password: 'Senha12!' });
        await fixture.call('verify', {
          token_hash: [...fixture.links.keys()].at(-1),
          type: 'signup',
        });
        const data = (await fixture.call('login', { email, password: 'Senha12!' })).data;
        const context = await browser.newContext({
          viewport: { width: 1280, height: 800 },
          permissions: ['camera', 'microphone'],
        });
        openContexts.push(context);
        await context.route('**/*', (r) =>
          new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
        );
        await context.addInitScript(
          ({ base, data, toneHz, classicMode, nickname }) => {
            window.TRONO_BACKEND_URL = base;
            Object.defineProperty(window, 'TRONO_RTC_CONFIG', {
              configurable: true,
              get: () => ({ iceServers: [], iceCandidatePoolSize: 0 }),
              set: () => {},
            });
            sessionStorage.setItem('mn-auth-session-v1', JSON.stringify(data));
            localStorage.setItem('tronoSfxEnabled', '0');
            localStorage.setItem('tronoMusicEnabled', '0');
            localStorage.setItem('tronoNoiseSuppression', '0');
            localStorage.setItem('mnDesktopNoiseMode', 'off');
            localStorage.setItem('mnWelcomeIntroSeenV1', '1');
            localStorage.setItem('mnReleaseNotesSeenV1', '99.99.99');
            localStorage.setItem('mnHallEvent2027CinematicSeenV1', '1');
            localStorage.setItem('mnHallEvent2027TourSeenV1', '1');
            if (classicMode) localStorage.setItem('mnHallEvent2027Mode', 'classic');

            window.WebSocket = class extends WebSocket {
              send(data) {
                if (typeof data === 'string' && data.includes('"hall-state"')) {
                  const msg = JSON.parse(data);
                  window.__pose = msg;
                  if (window.__dropReservation && msg.courtTable) {
                    window.__dropReservation = false;
                    return;
                  }
                }
                return super.send(data);
              }
              constructor(...args) {
                super(...args);
                if (new URL(this.url).pathname === '/ws') window.__hallSocket = this;
              }
            };
            window.__pcs = [];
            const PC = RTCPeerConnection;
            window.RTCPeerConnection = class extends PC {
              constructor(...args) {
                super(...args);
                window.__pcs.push(this);
              }
            };

            // Real synthetic open-mic Web Audio tone (NO Push-to-Talk!)
            navigator.mediaDevices.getUserMedia = async (constraints) => {
              const stream = new MediaStream();
              if (constraints && constraints.audio) {
                const ctx = new AudioContext({ sampleRate: 48000 });
                await ctx.resume();
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                const dest = ctx.createMediaStreamDestination();
                osc.frequency.value = toneHz;
                gain.gain.value = 0.14;
                osc.connect(gain);
                gain.connect(dest);
                osc.start();
                (window.__toneContexts ||= []).push(ctx);
                for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
              }
              if (constraints && constraints.video) {
                const c = document.createElement('canvas');
                c.width = 320;
                c.height = 240;
                const g = c.getContext('2d');
                let tick = 0;
                setInterval(() => {
                  tick++;
                  g.fillStyle = '#1e293b';
                  g.fillRect(0, 0, 320, 240);
                  g.fillStyle = '#38bdf8';
                  g.beginPath();
                  g.arc(160 + Math.sin(tick * 0.2) * 40, 120, 42, 0, Math.PI * 2);
                  g.fill();
                }, 60);
                for (const tr of c.captureStream(15).getVideoTracks()) stream.addTrack(tr);
              }
              return stream;
            };

            // Real animated canvas stream for getDisplayMedia (TV screen share!)
            navigator.mediaDevices.getDisplayMedia = async () => {
              const c = document.createElement('canvas');
              c.width = 960;
              c.height = 540;
              const g = c.getContext('2d');
              let frame = 0;
              const draw = () => {
                frame++;
                g.fillStyle = '#0f172a';
                g.fillRect(0, 0, 960, 540);
                g.fillStyle = '#1e3a5f';
                g.fillRect(28, 28, 904, 484);
                g.fillStyle = '#f59e0b';
                g.fillRect(50 + ((frame * 8) % 740), 340, 120, 28);
                g.fillStyle = '#f8fafc';
                g.font = 'bold 44px sans-serif';
                g.textAlign = 'center';
                g.fillText('MEMES & NERDS · TV AO VIVO', 480, 180);
                g.fillStyle = '#4ade80';
                g.font = 'bold 28px sans-serif';
                g.fillText(`Transmitindo de ${nickname} · Frame #${frame}`, 480, 240);
              };
              draw();
              const timer = setInterval(draw, 50);
              const stream = c.captureStream(20);
              const track = stream.getVideoTracks()[0];
              if (track) track.addEventListener('ended', () => clearInterval(timer));
              return stream;
            };
          },
          { base: fixture.base, data, toneHz, classicMode, nickname },
        );

        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        page.on('pageerror', (e) => errors.push(`[${nickname}] pageerror: ${e.message}`));
        await page.goto(origin, { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.TronoAuth?.ready);
        await page.evaluate(() => window.TronoAuth.ready);
        // The welcome overlay automatically fades and stops accepting clicks during exit.
        await expect(page.locator('[data-welcome-intro]')).toBeHidden({ timeout: 8000 });
        return { page, context, data, nickname };
      }

      const user = await spawnClient({ index: 1, nickname: 'Jonatha Host', toneHz: 440 });
      const p = user.page;
      const court = p.locator('[data-court]'),
        world = court.locator('#world');
      const shot = async (name) => p.screenshot({ path: path.join(ARTIFACT_DIR, name + '.png') });
      const seated = async (canvas) =>
        expect(canvas).toHaveAttribute('data-seated', 'true', { timeout: 20000 });
      await court.locator('#jumpHall').click();
      await expect(p.locator('#chatOnlyScreen')).toBeHidden();
      await t.test('gender, facial shape and accessories persist per account', async () => {
        await court.locator('#edit').click();
        const choose = async (...names) => {
          for (const name of names) await court.getByRole('button', { name, exact: true }).click();
        };
        await choose(
          'Cabelo',
          'Cacheado',
          'Barba',
          'Sem barba',
          'Acessórios',
          'Nenhum',
          'Rosto',
          'Feminino',
          'Coração',
        );
        // Sample the center of the neck and the painted left ear in the 720x780 portrait.
        const sample = async (tone) => {
          await choose('Tom de pele ' + tone);
          return court.locator('#preview').evaluate((canvas) => {
            const ctx = canvas.getContext('2d');
            const red = (x, y) => ctx.getImageData(x, y, 1, 1).data[0];
            return { neck: red(360, 414), ear: red(239, 325) };
          });
        };
        const light = await sample('Porcelana');
        const dark = await sample('Ébano');
        assert.ok(light.neck > 205 && dark.neck < 90, JSON.stringify({ light, dark }));
        assert.ok(light.ear - dark.ear > 55, JSON.stringify({ light, dark }));
        await choose('Costas', 'Frente', 'Acessórios', 'Samurai');
        await court.locator('#save').click();
        const saved = await p.evaluate(() =>
          JSON.parse(localStorage.getItem('mnHallAvatar2027:' + window.TronoAuth.user.id)),
        );
        assert.equal(saved.gender, 'feminino');
        assert.equal(saved.court.face, 4);
        assert.equal(saved.court.jewel, 18);
        await court.locator('#edit').click();
        await expect(court.getByRole('button', { name: 'Feminino' })).toHaveAttribute(
          'aria-pressed',
          'true',
        );
        await court.locator('#closeBtn').click();
      });
      const walkTo = async (x, y) => {
        const bounds = await world.boundingBox();
        await world.click({
          position: { x: (x * bounds.width) / 1280, y: (y * bounds.height) / 720 },
        });
      };
      await t.test(
        'mouse and WASD can interrupt one another without joining far from the table',
        async () => {
          await walkTo(300, 480);
          await p.waitForFunction(() => window.__pose?.y < 565);
          await p.keyboard.down('d');
          await p.waitForFunction(() => window.__pose?.x > 200);
          await walkTo(130, 620);
          await p.keyboard.up('d');
          await p.waitForFunction(
            () => Math.abs(window.__pose.x - 130) < 3 && Math.abs(window.__pose.y - 620) < 3,
          );
          assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), false);
        },
      );
      const bot2 = await spawnClient({ index: 2, nickname: 'Bot Cavaleiro', toneHz: 550 });
      const remote = bot2.page.locator('[data-court]'),
        other = remote.locator('#world');
      await remote.locator('#jumpHall').click();
      await t.test(
        'mirror follows only nearby people on both clients, and fireworks respect the hook',
        async () => {
          await expect(world).toHaveAttribute('data-reflections', '0');
          await p.evaluate(() => (window.__mnForceFireworks = true));
          await expect(world).toHaveAttribute('data-fireworks', 'true');
          await shot('01-espelho-vazio');
          const hiddenDraws = await world.evaluate(async (canvas) => {
            const ctx = canvas.getContext('2d');
            const draw = ctx.drawImage;
            let draws = 0;
            ctx.drawImage = function (...args) {
              draws++;
              return draw.apply(this, args);
            };
            try {
              Object.defineProperty(document, 'hidden', { configurable: true, value: true });
              document.dispatchEvent(new Event('visibilitychange'));
              await new Promise((resolve) => setTimeout(resolve, 400));
              return draws;
            } finally {
              delete document.hidden;
              ctx.drawImage = draw;
              document.dispatchEvent(new Event('visibilitychange'));
            }
          });
          assert.equal(hiddenDraws, 0, 'background hall must stop drawing');

          await remote.locator('#glassHot').click();
          await expect(other).toHaveAttribute('data-reflections', '1', { timeout: 16000 });
          await expect(world).toHaveAttribute('data-reflections', '1', { timeout: 12000 });
          await shot('02-espelho-colega');
          await court.locator('#glassHot').click();
          await expect(other).toHaveAttribute('data-reflections', '2', { timeout: 18000 });
          await expect(world).toHaveAttribute('data-reflections', '2', { timeout: 12000 });
          await court.locator('#glassHot').click();
          await expect(court.locator('#glassBox')).toBeVisible();
          await court.locator('#closeGlass').click();
          await p.evaluate(() => (window.__mnForceFireworks = false));
          await expect(world).toHaveAttribute('data-fireworks', 'false');
        },
      );
      await t.test(
        'two simultaneous arrivals have separate chairs and open voice without PTT',
        async () => {
          for (const canvas of [world, other])
            await canvas.evaluate((el) => {
              window.seenPoses = new Set();
              new MutationObserver((records) => {
                for (const record of records)
                  window.seenPoses.add(
                    record.attributeName +
                      ':' +
                      el.getAttribute(record.attributeName).split('/')[1],
                  );
              }).observe(el, {
                attributes: true,
                attributeFilter: ['data-self-pose', 'data-peer-pose'],
              });
            });
          await p.evaluate(() => (window.__dropReservation = true));
          await Promise.all([court, remote].map((c) => c.locator('#seat').click()));
          await Promise.all([seated(world), seated(other)]);
          assert.notEqual(
            await world.getAttribute('data-court-seat'),
            await other.getAttribute('data-court-seat'),
          );
          await expect(world).toHaveAttribute('data-reflections', '0');
          // Verify real remote audio element & live receiver track on User
          await expect
            .poll(() => p.locator('#remoteAudioHost audio').count(), { timeout: 15000 })
            .toBe(1);
          const liveTracks = await p.evaluate(
            () =>
              window.__pcs
                .flatMap((pc) => pc.getReceivers())
                .filter((r) => r.track.kind === 'audio' && r.track.readyState === 'live').length,
          );
          assert(liveTracks >= 1, 'Must have at least 1 live remote WebRTC audio track');

          if (!restricted) {
            // Verify real open-mic speaking detection WITHOUT pressing Spacebar or PTT
            await expect
              .poll(
                async () =>
                  Number(
                    await p
                      .locator('[data-hall-event-root]')
                      .getAttribute('data-hall-speaking-count'),
                  ),
                { timeout: 15000 },
              )
              .toBeGreaterThanOrEqual(1);
            await expect
              .poll(() => p.evaluate(() => window.TronoSocial.voiceReception.rows.length), {
                timeout: 15000,
              })
              .toBe(1);
            const rx = await p.evaluate(() => window.TronoSocial.voiceReception);
            assert.equal(rx.rows[0].targetMs, 60);
            assert.equal(rx.playbackContext, null);
          }

          await shot('03-call-com-bot-falando');
        },
      );
      await t.test(
        'both viewers see the sit transition and the same timed effects on the same seat',
        async () => {
          for (const canvas of [world, other]) {
            for (const who of ['self', 'peer'])
              assert(
                await canvas.evaluate(
                  (_, tag) => window.seenPoses.has(tag),
                  'data-' + who + '-pose:transition',
                ),
                who + ' did not animate sitting',
              );
          }
          for (const [name, k] of [
            ['Orbe arcano', 1],
            ['Corte', 2],
            ['Proteção', 3],
            ['Giro de lâmina', 4],
            ['Relâmpago', 5],
            ['Fênix', 6],
            ['Cristais de gelo', 7],
            ['Chuva de estrelas', 8],
            ['Cura', 9],
          ]) {
            await court.locator('#edit').click();
            for (const label of ['Emotes', name])
              await court.getByRole('button', { name: label, exact: true }).click();
            await court.locator('#save').click();
            await court.locator('#trigger').click();
            await expect(world).toHaveAttribute(
              'data-self-pose',
              new RegExp('/seated/' + k + '/[1-9]'),
            );
            const pose = await world.getAttribute('data-self-pose');
            await expect(other).toHaveAttribute('data-peer-pose', pose, { timeout: 2100 });
            await expect(world).toHaveAttribute('data-self-pose', pose);
            if (k === 5) {
              await p.waitForTimeout(600);
              await Promise.all([
                shot('03-raio'),
                bot2.page.screenshot({ path: path.join(ARTIFACT_DIR, '03-raio-par.png') }),
              ]);
            }
          }
          for (const [canvas, who] of [
            [world, 'self'],
            [other, 'peer'],
          ])
            await expect(canvas).toHaveAttribute('data-' + who + '-pose', /seated\/0\/0$/);
        },
      );
      const hostSeat = await world.getAttribute('data-court-seat');
      await t.test('clicking the floor cannot leave a chair or stop the call', async () => {
        for (const canvas of [world, other]) {
          const bounds = await canvas.boundingBox();
          await canvas.click({ position: { x: bounds.width * 0.16, y: bounds.height * 0.86 } });
        }
        await p.waitForTimeout(900);
        for (const canvas of [world, other])
          await expect(canvas).toHaveAttribute('data-seated', 'true');
        await p.keyboard.down('a');
        await court.locator('#edit').click();
        await p.keyboard.up('a');
        await court.locator('#closeBtn').click();
        await seated(world);
        assert.equal(await world.getAttribute('data-court-seat'), hostSeat);
        assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), true);
      });
      await t.test(
        'classic callers expand the illustrated table and release their places',
        async () => {
          const extraBots = [];
          for (const idx of [3, 4, 5]) {
            const b = await spawnClient({
              index: idx,
              nickname: `Bot Nobre ${idx}`,
              toneHz: 400 + idx * 50,
              classicMode: true,
            });
            await b.page.evaluate(async () => {
              await window.TronoPortal.openVoice();
              if (!window.TronoSocial.voiceJoined) {
                await window.TronoChatHub.switchChannel('chat-livre', { connectVoice: true });
              }
            });
            await expect
              .poll(() => b.page.evaluate(() => window.TronoSocial.voiceJoined), { timeout: 15000 })
              .toBe(true);
            extraBots.push(b);
          }

          await expect(world).toHaveAttribute('data-tier', '6', { timeout: 15000 });
          await shot('04-mesa-expandida');
          for (const bot of extraBots) await bot.context.close();
          await expect(world).toHaveAttribute('data-tier', '4', { timeout: 15000 });
        },
      );
      await t.test('a signaling outage restores the reservation and open call', async () => {
        await p.evaluate(() => {
          window.__previousSocket = window.__hallSocket;
          window.__hallSocket.close(4000, 'fixture transient loss');
        });
        await p.waitForFunction(
          () =>
            window.__hallSocket !== window.__previousSocket &&
            window.__hallSocket.readyState === WebSocket.OPEN,
        );
        await expect(court.locator('#linkState')).toHaveText('2 no salão', { timeout: 15000 });
        await expect(remote.locator('#linkState')).toHaveText('2 no salão', { timeout: 15000 });
        await expect(world).toHaveAttribute('data-seated', 'true', { timeout: 18000 });
        assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), true);

        assert.equal(await world.getAttribute('data-court-seat'), hostSeat);
      });
      await t.test('screen sharing opens a draggable, resizable and full-screen TV', async () => {
        await remote.locator('#share').click();
        await bot2.page.locator('#screenOptionsConfirm').click();
        await expect(p.locator('[data-hall-event-root]')).toHaveAttribute(
          'data-hall-live-screens',
          '1',
          { timeout: 15000 },
        );
        await court.locator('#tv0').click();
        const viewer = p.locator('[data-hall-tv-viewer="table"]');
        await expect(viewer).toBeVisible();

        if (!restricted) {
          await expect
            .poll(() => viewer.locator('video').evaluate((v) => v.videoWidth), { timeout: 15000 })
            .toBeGreaterThan(0);
        }

        await p.waitForTimeout(300);
        await p.screenshot({ path: path.join(ARTIFACT_DIR, '05-tv-modo-mesa.png') });

        // Drag header by (+90, +45)
        const beforeDrag = await viewer.boundingBox();
        const dragBar = p.locator('[data-hall-tv-drag]');
        const dragBox = await dragBar.boundingBox();
        await p.mouse.move(dragBox.x + 80, dragBox.y + dragBox.height / 2);
        await p.mouse.down();
        await p.mouse.move(dragBox.x + 170, dragBox.y + dragBox.height / 2 + 45, { steps: 6 });
        await p.mouse.up();
        const afterDrag = await viewer.boundingBox();
        assert(
          afterDrag.x > beforeDrag.x + 40 && afterDrag.y > beforeDrag.y + 20,
          `TV window must move when dragged: before=${JSON.stringify(beforeDrag)} after=${JSON.stringify(afterDrag)}`,
        );

        // Diagonal resize (+140 width, +90 height)
        const resizeHandle = p.locator('[data-hall-tv-resize]');
        const rBox = await resizeHandle.boundingBox();
        await p.mouse.move(rBox.x + rBox.width / 2, rBox.y + rBox.height / 2);
        await p.mouse.down();
        await p.mouse.move(rBox.x + rBox.width / 2 + 140, rBox.y + rBox.height / 2 + 90, {
          steps: 6,
        });
        await p.mouse.up();
        const afterResize = await viewer.boundingBox();
        assert(
          afterResize.width > afterDrag.width + 90 && afterResize.height > afterDrag.height + 50,
          `TV window must resize diagonally in both axes: before=${JSON.stringify(afterDrag)} after=${JSON.stringify(afterResize)}`,
        );

        await p.screenshot({ path: path.join(ARTIFACT_DIR, '06-tv-redimensionada.png') });

        // Fullscreen mode (must stay safely below desktop titlebar and above dock, zero cropping)
        await p.locator('[data-hall-tv-mode-toggle]').click();
        const fsViewer = p.locator('[data-hall-tv-viewer="fullscreen"]');
        await expect(fsViewer).toBeVisible();
        const fsBox = await fsViewer.boundingBox();
        assert(
          fsBox && fsBox.y >= 40 && fsBox.x >= 10 && fsBox.y + fsBox.height <= 800,
          `Fullscreen TV must stay inside safe viewport bounds: ${JSON.stringify(fsBox)}`,
        );
        await p.screenshot({ path: path.join(ARTIFACT_DIR, '07-tv-tela-cheia.png') });

        // Close TV viewer and stop Bot screen share
        await p.locator('[data-hall-tv-viewer] button[aria-label="Fechar TV"]').click();
        await expect(p.locator('[data-hall-tv-viewer]')).toBeHidden();

        await court.locator('#tv0').click();
        await expect(p.locator('[data-hall-tv-viewer]')).toBeVisible();
      });
      await t.test('settings, guided tour, chat and games preserve voice', async () => {
        await p.locator('[data-hall-tv-viewer] button[aria-label="Fechar TV"]').click();
        await court.locator('#toolsHot').click();
        await expect(court.locator('#prefs')).toBeVisible();
        await court.locator('#donePrefs').click();
        await court.locator('#tourBtn').click();
        await expect(court.locator('#guide')).toBeVisible();
        await court.locator('#skipStep').click();
        await court.locator('#chat').click();
        const drawer = p.locator('[data-hall-drawer="chat"]');
        const composer = drawer.locator('textarea,input[type=text]').first();
        await composer.fill('Feliz Ano Novo!');
        await composer.press('Enter');
        await expect(drawer.getByText('Feliz Ano Novo!', { exact: true })).toBeVisible();
        await drawer.getByRole('button', { name: 'Fechar', exact: true }).click();
        await court.locator('#games').click();
        await expect(p.getByRole('dialog', { name: 'Biblioteca de jogos' })).toBeVisible();
        await p.keyboard.press('Escape');
        assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), true);
        await court.locator('#tv0').click();
        await expect(p.locator('[data-hall-tv-viewer]')).toBeVisible();
      });
      await t.test('only Levantar leaves voice, and classic remains reversible', async () => {
        await bot2.context.close();
        await expect(p.locator('[data-hall-tv-viewer]')).toBeHidden({ timeout: 15000 });
        await expect(court.locator('#linkState')).toHaveText('1 no salão', { timeout: 10000 });
        assert.equal(await court.locator('#world').getAttribute('data-court-seat'), hostSeat);
        await court.locator('#seat').click();
        await expect.poll(() => p.evaluate(() => window.TronoSocial.voiceJoined)).toBe(false);
        await court.locator('#games').click();
        await expect(p.getByRole('dialog', { name: 'Biblioteca de jogos' })).toBeVisible();
        await p.keyboard.press('Escape');
        await court.locator('#modeBtn').click();
        await expect(p.locator('#chatOnlyScreen')).toBeVisible();
        await p.locator('[data-return-hall-event="true"]').click();
        await expect(court.locator('#world')).toBeVisible();
      });
      await t.test(
        'approach by mouse or keyboard joins once and Levantar walks clear without rejoining',
        async () => {
          const leave = async () => {
            await court.locator('#seat').click();
            await expect(court.locator('#seat')).toHaveText('Sentar', { timeout: 12000 });
            await p.waitForTimeout(500);
            assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), false);
          };
          await walkTo(420, 520);
          await seated(world);
          await expect.poll(() => p.evaluate(() => window.__pose?.seated)).toBe(true);
          assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), true);
          await leave();
          const key = await p.evaluate(() => (window.__pose.x < 640 ? 'd' : 'a'));
          await p.keyboard.down(key);
          try {
            await seated(world);
          } finally {
            await p.keyboard.up(key);
          }
          await leave();
          await walkTo(725, 603);
          await seated(world);
          await expect(world).toHaveAttribute('data-court-seat', '3');
          await shot('08-banco-escolhido');
          await leave();
        },
      );
      assert.deepEqual(errors, [], 'Zero uncaught page errors expected');
    } finally {
      for (const ctx of openContexts) {
        await ctx.close().catch(() => {});
      }
      await browser?.close();
      await fixture.stop();
      await new Promise((resolve) => server.close(resolve));
    }
  },
);
