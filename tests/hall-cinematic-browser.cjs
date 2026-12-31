'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const express = require('express');
const { chromium, expect } = require('@playwright/test');
const { startFixture } = require('./auth-fixture');

const ARTIFACT_DIR = path.resolve('artifacts/hall-cinematic-2027');

test(
  'Dimensional Rift Cinematic: sucks real classic layout into vortex on first post-update open, reveals 2027 Hall, never repeats automatically, supports replay/skip and reduced motion',
  { timeout: 120000 },
  async (t) => {
    const server = await new Promise((resolve) => {
      const s = express()
        .use(express.static(path.resolve('out')))
        .listen(0, '127.0.0.1', () => resolve(s));
    });
    const origin = 'http://127.0.0.1:' + server.address().port;
    const fixture = await startFixture({ port: 10939, appOrigin: origin });
    let browser;
    const errors = [];

    try {
      await fs.mkdir(ARTIFACT_DIR, { recursive: true });
      browser = await chromium.launch({
        ...(process.platform === 'win32'
          ? { channel: 'msedge' }
          : { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined }),
        args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--mute-audio'],
      });

      const email = 'portal-2027@example.test';
      await fixture.call('signup', { email, nickname: 'Viajante 2027', password: 'Senha12!' });
      await fixture.call('verify', {
        token_hash: [...fixture.links.keys()].at(-1),
        type: 'signup',
      });
      const authData = (await fixture.call('login', { email, password: 'Senha12!' })).data;

      async function createFreshContext({ upgrade = false, reducedMotion = 'no-preference' } = {}) {
        const context = await browser.newContext({
          viewport: { width: 1280, height: 800 },
          reducedMotion,
        });
        await context.route('**/*', (r) =>
          new URL(r.request().url()).hostname === '127.0.0.1' ? r.continue() : r.abort(),
        );
        await context.addInitScript(
          ({ base, data, upgrade }) => {
            window.TRONO_BACKEND_URL = base;
            sessionStorage.setItem('mn-auth-session-v1', JSON.stringify(data));
            localStorage.setItem('tronoSfxEnabled', '0');
            localStorage.setItem('tronoMusicEnabled', '0');
            localStorage.setItem('mnReleaseNotesSeenV1', '99.99.99');
            localStorage.setItem('mnHallEvent2027TourSeenV1', '1');
            if (upgrade) {
              localStorage.setItem('mnHallEvent2027CinematicSeenV1', '1');
              if (!localStorage.getItem('mnHallEvent2027Mode'))
                localStorage.setItem('mnHallEvent2027Mode', 'classic');
            } else localStorage.setItem('mn.court.330.' + data.user.id + '.mode', 'hall');
          },
          { base: fixture.base, data: authData, upgrade },
        );
        return context;
      }

      await t.test(
        '3.3.0 opens the illustrated portal once after 3.2.5 and remembers classic',
        async () => {
          const upgraded = await createFreshContext({ upgrade: true });
          try {
            const tab = await upgraded.newPage();
            await tab.goto(origin);
            const court = tab.locator('[data-court]');
            await expect(court.locator('#jumpHall')).toBeVisible({ timeout: 10000 });
            await court.locator('#jumpHall').click();
            await tab.reload();
            await expect(court.locator('#world')).toBeVisible({ timeout: 10000 });
            await expect(court.locator('#jumpHall')).toBeHidden();
            await court.locator('#modeBtn').click();
            await tab.reload();
            await expect(tab.locator('[data-return-hall-event]')).toBeVisible({ timeout: 10000 });
            await expect(court).toHaveCount(0);
          } finally {
            await upgraded.close();
          }
        },
      );
      const context = await createFreshContext();
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      page.on('pageerror', (e) => errors.push(e.message));

      // 1. First launch after PC update: classic layout sucked into dimensional vortex -> 2027 Hall emerges
      await t.test(
        'plays full dimensional suction cinematic once on first desktop launch',
        async () => {
          await page.goto(origin, { waitUntil: 'domcontentloaded' });
          await page.waitForFunction(() => window.TronoAuth?.ready);
          await page.evaluate(() => window.TronoAuth.ready);

          // The portal starts after the welcome splash.
          // The welcome overlay automatically fades and stops accepting clicks during exit.
          await expect(page.locator('[data-welcome-intro]')).toBeHidden({ timeout: 8000 });

          const cinematic = page.locator('[data-hall-cinematic="true"]');
          await expect(cinematic).toBeVisible({ timeout: 5000 });

          // Capture Phase 1: classic layout visible with rift igniting
          await page.waitForTimeout(260);
          await page.screenshot({ path: path.join(ARTIFACT_DIR, '01-classic-before-suction.png') });

          // Capture Phase 2: suction phase (real classic layout twisting & shrinking into vortex!)
          await expect
            .poll(() => cinematic.getAttribute('data-hall-cinematic-phase'), { timeout: 5000 })
            .toBe('suction');
          await page.waitForTimeout(750);
          await page.screenshot({ path: path.join(ARTIFACT_DIR, '02-suction-into-vortex.png') });

          // Verify classic layout actually has non-identity transform while being sucked in!
          const suctionTransform = await page.evaluate(() => {
            const app = document.querySelector('#chatOnlyScreen')?.closest('[data-entry]');
            return app ? getComputedStyle(app).transform : 'none';
          });
          assert.notEqual(
            suctionTransform,
            'none',
            'Real classic layout must receive GPU transform during dimensional suction',
          );

          // Capture Phase 3: Medieval Hall 2027 emerging from the vortex
          await expect
            .poll(() => cinematic.getAttribute('data-hall-cinematic-phase'), { timeout: 5000 })
            .toBe('emerge');
          await page.waitForTimeout(420);
          await page.screenshot({ path: path.join(ARTIFACT_DIR, '03-hall-emerging-2027.png') });

          // Wait for clean completion
          await expect(cinematic).toBeHidden({ timeout: 6000 });
          await expect(page.locator('[data-hall-event-root="true"]')).toBeVisible();
          await expect(page.locator('#chatOnlyScreen')).toBeHidden();
          await page.waitForTimeout(250);
          await page.screenshot({
            path: path.join(ARTIFACT_DIR, '04-hall-settled-interactive.png'),
          });

          // Verify seen flag persisted and zero lingering inline transforms
          const stateAfter = await page.evaluate(() => {
            const hallStage = document.querySelector('[data-hall-event-root]')?.parentElement;
            return {
              seen: localStorage.getItem('mnHallEvent2027CinematicSeenV1'),
              hallTransform: hallStage ? hallStage.style.transform : '',
              hallOpacity: hallStage ? hallStage.style.opacity : '',
            };
          });
          assert.equal(stateAfter.seen, '1');
          assert.equal(stateAfter.hallTransform, '');
          assert.equal(stateAfter.hallOpacity, '');
        },
      );

      // 2. Subsequent reload does NOT auto-play the cinematic again
      await t.test('does not auto-play on subsequent reopen once seen', async () => {
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => window.TronoAuth?.ready);
        await page.evaluate(() => window.TronoAuth.ready);
        // The welcome overlay automatically fades and stops accepting clicks during exit.
        await expect(page.locator('[data-welcome-intro]')).toBeHidden({ timeout: 8000 });
        await page.waitForTimeout(500);
        await expect(page.locator('[data-hall-cinematic="true"]')).toBeHidden();
        await expect(page.locator('[data-hall-event-root="true"]')).toBeVisible();
      });

      // 3. Manual replay button (✦ Portal) + Pular skip button
      await t.test(
        'supports manual replay via Portal button and clean immediate skip',
        async () => {
          await page.locator('[data-court] #settings13').click();
          await page.locator('[data-hall-replay-cinematic]').click();
          const cinematic = page.locator('[data-hall-cinematic="true"]');
          await expect(cinematic).toBeVisible({ timeout: 3000 });
          await page.locator('[data-hall-cinematic-skip]').click();
          await expect(cinematic).toBeHidden({ timeout: 2000 });
          await expect(page.locator('[data-hall-event-root="true"]')).toBeVisible();
          await expect(page.locator('#chatOnlyScreen')).toBeHidden();
        },
      );

      await context.close();

      // 4. Reduced motion mode finishes swiftly without spin/shake
      await t.test('honors prefers-reduced-motion with swift gentle transition', async () => {
        const rmContext = await createFreshContext({ reducedMotion: 'reduce' });
        const rmPage = await rmContext.newPage();
        rmPage.on('pageerror', (e) => errors.push(e.message));
        await rmPage.goto(origin, { waitUntil: 'domcontentloaded' });
        await rmPage.waitForFunction(() => window.TronoAuth?.ready);
        await rmPage.evaluate(() => window.TronoAuth.ready);
        // The welcome overlay automatically fades and stops accepting clicks during exit.
        await expect(rmPage.locator('[data-welcome-intro]')).toBeHidden({ timeout: 8000 });
        // Should finish quickly and mark seen
        await expect
          .poll(
            () => rmPage.evaluate(() => localStorage.getItem('mnHallEvent2027CinematicSeenV1')),
            {
              timeout: 5000,
            },
          )
          .toBe('1');
        await expect(rmPage.locator('[data-hall-cinematic="true"]')).toBeHidden({ timeout: 3000 });
        await expect(rmPage.locator('[data-hall-event-root="true"]')).toBeVisible();
        await rmContext.close();
      });

      assert.deepEqual(errors, [], 'Zero uncaught page errors expected during cinematic');
    } finally {
      await browser?.close();
      await fixture.stop();
      await new Promise((resolve) => server.close(resolve));
    }
  },
);
