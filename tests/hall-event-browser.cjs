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
  'New Year 2027 Medieval Hall: full E2E with real audio/screen bot, adaptive 4->6 table, TV drag/resize, games library and classic toggle',
  { timeout: 180000 },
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

            localStorage.setItem('mn.court.330.enabled.' + data.user.id, '0');
            window.WebSocket = class extends WebSocket {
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

      // Helper: convert Hall world coordinates -> canvas client coordinates (VIEW_W=1260, VIEW_H=720)
      async function clickHallWorld(page, worldX, worldY, cameraX = 0) {
        const box = await page.locator('[data-hall-canvas]').boundingBox();
        assert(box, 'Hall canvas must have boundingBox');
        const viewW = 1260;
        const viewH = 720;
        const scale = Math.min(box.width / viewW, box.height / viewH);
        const offsetX = (box.width - viewW * scale) / 2;
        const offsetY = (box.height - viewH * scale) / 2;
        const clientX = box.x + offsetX + (worldX - cameraX) * scale;
        const clientY = box.y + offsetY + worldY * scale;
        await page.mouse.click(clientX, clientY);
      }

      // 1. Launch Main User in Salão 2027
      const user = await spawnClient({ index: 1, nickname: 'Jonatha Host', toneHz: 440 });
      const p = user.page;

      await expect(p.locator('[data-hall-event-root="true"]')).toBeVisible();
      await expect(p.locator('#chatOnlyScreen')).toBeHidden();
      await p.waitForTimeout(450);
      await p.screenshot({ path: path.join(ARTIFACT_DIR, '01-salao-inicial.png') });

      // 2. Humanized Avatar Customizer
      await t.test(
        'humanized avatar customizer updates and persists fades/build and back-view toggle',
        async () => {
          await p.locator('[data-hall-open-avatar]').click();
          const modal = p.locator('[data-hall-avatar-modal]');
          await expect(modal).toBeVisible();
          await modal.getByRole('button', { name: 'Cabelo e óculos' }).click();
          await modal.getByRole('button', { name: 'Óculos: Redondo' }).click();
          await modal.getByLabel('Cor da armação').fill('#7c34ee');
          await modal.getByRole('button', { name: 'Black Power Alto', exact: true }).click();
          await modal.locator('[data-avatar-turn-toggle]').click();
          await expect(modal.locator('[data-avatar-turn-toggle]')).toContainText('Ver Frente');
          await modal.locator('[data-avatar-turn-toggle]').click();
          await modal.getByRole('button', { name: 'Degradê + Topete', exact: true }).click();
          await modal.getByRole('button', { name: 'Barba: Cheia', exact: true }).click();
          await p.waitForTimeout(200);
          await p.screenshot({ path: path.join(ARTIFACT_DIR, '02-avatar-customizer.png') });
          await modal.getByRole('button', { name: 'Salvar e Voltar ao Salão' }).click();
          await expect(modal).toBeHidden();
          const stored = await p.evaluate(() => {
            const id = window.TronoAuth.user.id;
            return JSON.parse(localStorage.getItem('mnHallAvatar2027:' + id) || 'null');
          });
          assert.equal(stored.hairStyle, 'fade-quiff');
          assert.equal(stored.glassesColor, '#7c34ee');
          assert.equal(stored.beard, 'full');
        },
      );

      // 3. Walk into Main Table -> pull chair -> sit -> connect real open-mic voice
      await t.test(
        'walking into main wooden table sits avatar and connects real voice call',
        async () => {
          // Player spawns at (650, 650); clicking on carpet at (650, 565) walks into the table zone
          await clickHallWorld(p, 650, 565, 0);
          await expect
            .poll(() => p.evaluate(() => window.TronoSocial.voiceJoined), { timeout: 15000 })
            .toBe(true);
          await expect
            .poll(() => p.locator('[data-hall-event-root]').getAttribute('data-hall-seated'), {
              timeout: 15000,
            })
            .toBe('true');
          assert.equal(
            await p.locator('[data-hall-event-root]').getAttribute('data-hall-table-tier'),
            '4',
          );
          assert.equal(
            await p.locator('[data-hall-event-root]').getAttribute('data-hall-table-occupants'),
            '1',
          );
        },
      );

      // 4. Real Audio Bot joins call (open-mic, NO PTT!)
      const bot2 = await spawnClient({ index: 2, nickname: 'Bot Cavaleiro', toneHz: 550 });
      await t.test(
        'real bot joins voice call with live WebRTC audio and triggers open-mic speaking indicator without PTT',
        async () => {
          await expect(bot2.page.locator('[data-hall-event-root="true"]')).toBeVisible();
          await clickHallWorld(bot2.page, 650, 565, 0);
          await expect
            .poll(() => bot2.page.evaluate(() => window.TronoSocial.voiceJoined), {
              timeout: 15000,
            })
            .toBe(true);
          // Verify real remote audio element & live receiver track on User
          await expect
            .poll(() => p.locator('#remoteAudioHost audio').count(), { timeout: 15000 })
            .toBe(1);
          await expect
            .poll(
              () => p.locator('[data-hall-event-root]').getAttribute('data-hall-table-occupants'),
              { timeout: 12000 },
            )
            .toBe('2');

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

          await p.waitForTimeout(350);
          await p.screenshot({ path: path.join(ARTIFACT_DIR, '03-call-com-bot-falando.png') });
        },
      );

      // 5. Adaptive Table Expansion (4 -> 6 when 5th participant joins, then contracts back!)
      await t.test(
        'adaptive wooden table expands from 4 to 6 seats when 5th participant enters call and contracts when they leave',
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

          await expect
            .poll(
              () => p.locator('[data-hall-event-root]').getAttribute('data-hall-table-occupants'),
              { timeout: 15000 },
            )
            .toBe('5');
          await expect
            .poll(() => p.locator('[data-hall-event-root]').getAttribute('data-hall-table-tier'), {
              timeout: 15000,
            })
            .toBe('6');

          await p.waitForTimeout(500);
          await p.screenshot({ path: path.join(ARTIFACT_DIR, '04-mesa-expandida-6-lugares.png') });

          // Disconnect extra bots and verify table contracts back to 4 seats
          for (const b of extraBots) {
            await b.page.evaluate(() => window.TronoCallToolbar.activate('joinVoiceBtn'));
            await b.context.close();
          }
          await expect
            .poll(() => p.locator('[data-hall-event-root]').getAttribute('data-hall-table-tier'), {
              timeout: 15000,
            })
            .toBe('4');
          await expect
            .poll(
              () => p.locator('[data-hall-event-root]').getAttribute('data-hall-table-occupants'),
              { timeout: 15000 },
            )
            .toBe('2');
        },
      );

      // 6. Bot shares screen -> appears on TV 1 -> Draggable & Diagonally Resizable -> Tela Cheia
      await t.test(
        'bot screen share appears on TV 1, opens reduced draggable/diagonally-resizable viewer, and toggles fullscreen',
        async () => {
          await bot2.page.locator('[data-hall-control="screenShareBtn"]').click();
          const screenDialog = bot2.page.locator('#screenOptionsDialog');
          await expect(screenDialog).toBeVisible();
          await bot2.page.locator('#screenOptionsConfirm').click();
          await expect
            .poll(
              () => p.locator('[data-hall-event-root]').getAttribute('data-hall-live-screens'),
              { timeout: 15000 },
            )
            .toBe('1');

          // Click directly on TV 1 on the Hall canvas (center world coords x: 475, y: 256)
          await clickHallWorld(p, 475, 256, 0);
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
          await bot2.page.locator('[data-hall-control="screenShareBtn"]').click();
          await expect
            .poll(
              () => p.locator('[data-hall-event-root]').getAttribute('data-hall-live-screens'),
              { timeout: 12000 },
            )
            .toBe('0');
        },
      );

      // 7. Bancada de Configurações & Mural #Geral Chat
      await t.test(
        'settings workbench and #Geral chat drawer open real app modals/chat',
        async () => {
          await p.locator('[data-hall-open-settings]').click();
          const settingsDialog = p.locator('dialog[open]');
          await expect(settingsDialog).toBeVisible();
          await p.keyboard.press('Escape');
          await expect(settingsDialog).toBeHidden();

          await p.locator('[data-hall-open-chat]').click();
          const chatDrawer = p.locator('[data-hall-drawer="chat"]');
          await expect(chatDrawer).toBeVisible();
          const composer = chatDrawer.locator('textarea, input[type="text"]').first();
          await expect(composer).toBeVisible();
          await composer.fill('Feliz 2027 no Salão Medieval!');
          await composer.press('Enter');
          await expect(chatDrawer.getByText('Feliz 2027 no Salão Medieval!')).toBeVisible();
          await chatDrawer.locator('button[aria-label="Fechar painel"]').click();
          await expect(chatDrawer).toBeHidden();
        },
      );

      // 8. Sala de Jogos Multiplayer (porta -> mantém call ativa! Só botão Levantar sai da call!)
      await t.test(
        'both clients see each other walk, and opening games keeps the voice connection',
        async () => {
          for (const [walker, observer, x] of [
            [p, bot2.page, 210],
            [bot2.page, p, 1080],
          ]) {
            await clickHallWorld(walker, x, 645);
            await expect(observer.locator('[data-hall-canvas]')).toHaveAttribute(
              'data-walking-peers',
              '1',
              { timeout: 8000 },
            );
            await expect(observer.locator('[data-hall-canvas]')).toHaveAttribute(
              'data-walking-peers',
              '0',
              { timeout: 8000 },
            );
            for (const page of [walker, observer])
              assert.equal(await page.evaluate(() => window.TronoSocial.voiceJoined), true);
          }
          await p.locator('[data-hall-games]').click();
          const dialog = p.getByRole('dialog', { name: 'Biblioteca de jogos' });
          await expect(dialog.locator('[data-game]').first()).toBeVisible();
          await dialog.getByRole('button', { name: 'Voltar ao Salão' }).click();
          await expect(dialog).toBeHidden();
          assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), true);
          // Now explicitly click "Levantar" -> ONLY this disconnects from the voice call!
          await p.locator('[data-hall-stand-up]').click();
          await expect
            .poll(() => p.locator('[data-hall-event-root]').getAttribute('data-hall-in-call'), {
              timeout: 12000,
            })
            .toBe('false');
        },
      );

      // 9. Guided Spotlight Tour
      await t.test('guided spotlight tour highlights targets with skip support', async () => {
        await p.locator('[data-hall-open-tour]').click();
        const tour = p.locator('[data-hall-tour="true"]');
        await expect(tour).toBeVisible();
        assert.equal(await tour.getAttribute('data-hall-tour-step'), 'settings');
        await p.locator('[data-hall-tour-next]').click();
        assert.equal(await tour.getAttribute('data-hall-tour-step'), 'table');
        await p.locator('[data-hall-tour-next]').click();
        await expect(tour).toHaveAttribute('data-hall-tour-step', 'tvs');
        const tv = await p.locator('[data-hall-tour-spotlight]').boundingBox();
        const canvas = await p.locator('[data-hall-canvas]').boundingBox();
        assert.ok(tv.y + tv.height / 2 < canvas.y + canvas.height * 0.42);
        await p.locator('[data-hall-tour-skip]').click();
        await expect(tour).toBeHidden();
      });

      // 10. Reversible Classic Layout toggle & return
      await t.test(
        'classic toggle restores original Discord layout untouched and returns to Hall',
        async () => {
          await p.locator('[data-hall-switch-classic]').click();
          await expect(p.locator('[data-hall-event-root]')).toBeHidden();
          await expect(p.locator('#chatOnlyScreen')).toBeVisible();
          await expect(p.locator('[data-return-hall-event="true"]')).toBeVisible();
          await p.locator('[data-return-hall-event="true"]').click();
          await expect(p.locator('[data-hall-event-root="true"]')).toBeVisible();
        },
      );

      await t.test('illustrated hall uses the signed-in account and existing call', async () => {
        await p.locator('[data-open-court]').click();
        const court = p.locator('[data-court]');
        await court.locator('#jumpHall').click();
        await court.locator('#edit').click();
        await court.getByRole('button', { name: 'Acessórios', exact: true }).click();
        await court.getByRole('button', { name: 'Samurai', exact: true }).click();
        await court.locator('#save').click();
        assert.equal(
          await p.evaluate(
            () =>
              JSON.parse(localStorage.getItem('mnHallAvatar2027:' + window.TronoAuth.user.id)).court
                .jewel,
          ),
          18,
        );
        if (!(await p.evaluate(() => window.TronoSocial.voiceJoined)))
          await court.locator('#seat').click();
        await expect
          .poll(() => p.evaluate(() => window.TronoSocial.voiceJoined), { timeout: 15000 })
          .toBe(true);
        async function switchToSmall(view) {
          const world = view.locator('#world');
          await expect(world).toHaveAttribute('data-seated', 'true', { timeout: 18000 });
          await view.locator('#swapTable').click();
          await expect(world).toHaveAttribute('data-court-seat', /^[6-9]$/);
          await expect(world).toHaveAttribute('data-seated', 'true', { timeout: 18000 });
          return world.getAttribute('data-court-seat');
        }
        const hostSeat = await switchToSmall(court);
        await expect(court.locator('#seat')).toHaveText('Levantar', { timeout: 15000 });
        assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), true);
        // The second account is still in the original hall's call.
        await bot2.page.locator('[data-open-court]').click();
        const remote = bot2.page.locator('[data-court]');
        await remote.locator('#jumpHall').click();
        await expect(remote.locator('#linkState')).toHaveText('2 no salão', { timeout: 10000 });
        assert.notEqual(await switchToSmall(remote), hostSeat);
        const world = court.locator('#world');
        const bounds = await world.boundingBox();
        await world.click({ position: { x: bounds.width * 0.53, y: bounds.height * 0.84 } });
        await expect(world).toHaveAttribute('data-seated', 'false');
        await expect(world).toHaveAttribute('data-court-seat', hostSeat);
        assert.equal(await p.evaluate(() => window.TronoSocial.voiceJoined), true);
        await court.locator('#returnBtn').click();
        await expect(world).toHaveAttribute('data-seated', 'true', { timeout: 18000 });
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
        await remote.locator('#share').click();
        await bot2.page.locator('#screenOptionsConfirm').click();
        await expect(p.locator('[data-hall-event-root]')).toHaveAttribute(
          'data-hall-live-screens',
          '1',
          { timeout: 15000 },
        );
        await court.locator('#tv0').click();
        await expect(p.locator('[data-hall-tv-viewer]')).toBeVisible();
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
        await p.locator('[data-court] #back3d').click();
        await expect(p.locator('[data-hall-canvas]')).toBeVisible();
      });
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
