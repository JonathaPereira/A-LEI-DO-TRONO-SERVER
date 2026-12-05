'use strict';
const { expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { assertThroneSeats } = require('./throne-seat-assertions.cjs');
const { assertThroneTable } = require('./throne-table-assertions.cjs');
async function exerciseThroneChoices({ page, receiver }) {
  await page.evaluate(() => {
    const call = window.TronoSocial;
    window.__choiceMedia = {
      mic: call.getLocalAudioTrack(),
      camera: call
        .getMediaSources()
        .find((s) => s.self)
        .camera.getVideoTracks()[0],
      screen: call.getLocalDisplayStream().getVideoTracks()[0],
      peers: [...window.__layoutPeers],
      client: window.TronoNetwork.clientId,
    };
  });
  for (const client of [page, receiver]) {
    await client.evaluate(() => window.TronoThroneLobby.enter('sala-chave'));
    await expect(client.locator('#roomSeats')).toContainText('Layout Principal');
    await client.locator('#readyOnlineBtn').click();
    await expect(client.locator('#readyOnlineBtn')).toContainText('Retirar Pronto');
  }
  await expect(page.locator('#startOnlineBtn')).toBeEnabled();
  await page.locator('#startOnlineBtn').click();
  // The fixture offers Reserva only; both humans must make the private card choice.
  for (let attempt = 0; attempt < 40; attempt++) {
    for (const client of [page, receiver]) {
      const prompt = await client.evaluate(() => window.TronoThroneChoices.getSnapshot().prompt);
      if (prompt?.kind === 'choose-decree')
        await client.locator('#throneChoiceDialog .choice-card').first().click();
    }
    if (
      await page.evaluate(
        () => window.TronoThroneChoices.getSnapshot().prompt?.kind === 'choose-reserva',
      )
    )
      break;
    await page.waitForTimeout(40);
  }
  for (const client of [page, receiver]) {
    await expect(client.locator('#throneChoiceDialog')).toBeVisible();
    assert.equal(
      await client.evaluate(() => window.TronoThroneChoices.getSnapshot().prompt.kind),
      'choose-reserva',
    );
    await expect(client.locator('#throneChoiceDialog .choice-card')).toHaveCount(10);
    await assertThroneSeats(client, true);
    await assertThroneTable(client, true);
    assert(
      await client.evaluate(() =>
        Object.isFrozen(window.TronoThroneChoices.getSnapshot().context.hand[0]),
      ),
    );
  }
  // Leaving the view hides the native dialog without answering or losing its choice.
  await page.evaluate(() => window.TronoPortal.showOnly('portalScreen'));
  await expect(page.locator('#throneChoiceDialog')).toBeHidden();
  await page.evaluate(() => window.TronoPortal.showOnly('gameScreen'));
  await expect(page.locator('#throneChoiceDialog')).toBeVisible();
  await page.screenshot({ path: 'artifacts/throne-choices-electron.png' });
  await page.locator('#throneChoiceDialog .choice-card').first().click();
  await receiver.locator('#throneChoiceDialog .choice-card').first().click();
  // v1.1.0: the initial Shadow also picks the 1st Law before trick 1 play begins.
  const played = new Set();
  for (let attempt = 0; attempt < 120 && played.size < 2; attempt++) {
    for (const [index, client] of [page, receiver].entries()) {
      const prompt = await client.evaluate(() => window.TronoThroneChoices.getSnapshot().prompt);
      if (prompt?.kind === 'choose-law') {
        await client.locator('#throneChoiceDialog [data-law="ordem"]').click();
        continue;
      }
      const hand = await client.evaluate(() => window.TronoThroneHand.getSnapshot());
      if (
        hand.context?.phase === 'await-play' &&
        hand.context.turn === hand.context.you &&
        !hand.pending &&
        !played.has(index)
      ) {
        await expect(client.locator('#throneOnlineHand')).toBeVisible();
        assert(
          await client.evaluate(() => {
            const s = window.TronoThroneMatch.getSnapshot();
            return (
              s.mode === 'online' &&
              s.status.yourTurn &&
              document.getElementById('turnTimer').textContent ===
                document.getElementById('turnNoticeClock').textContent
            );
          }),
        );
        await expect(client.locator('#throneLocalHand')).toBeHidden();
        await client.locator('#throneHandSort').click();
        const button = client.locator('#throneOnlineHandCards .hand-card:enabled').first();
        await expect(button).toBeVisible();
        const cardId = await button.getAttribute('data-card');
        await button.click();
        await expect
          .poll(() =>
            client.evaluate(
              (id) =>
                !window.TronoThroneHand.getSnapshot().context.hand.some((card) => card.id === id),
              cardId,
            ),
          )
          .toBe(true);
        played.add(index);
      }
    }
    await page.waitForTimeout(30);
  }
  assert.equal(played.size, 2, 'Both Electron windows played through their React hand');
  await assertThroneSeats(page);
  await assertThroneSeats(receiver);
  await assertThroneTable(page);
  await assertThroneTable(receiver);
  for (const client of [page, receiver])
    await client.evaluate(() => window.TronoThroneBoard.backToLobby());
  assert(
    await page.evaluate(() => {
      const before = window.__choiceMedia,
        call = window.TronoSocial;
      return (
        call.getLocalAudioTrack() === before.mic &&
        before.mic.readyState === 'live' &&
        call
          .getMediaSources()
          .find((s) => s.self)
          .camera.getVideoTracks()[0] === before.camera &&
        before.camera.readyState === 'live' &&
        call.getLocalDisplayStream().getVideoTracks()[0] === before.screen &&
        before.screen.readyState === 'live' &&
        window.TronoNetwork.clientId === before.client &&
        before.peers.every(
          (peer, i) => peer === window.__layoutPeers[i] && peer.connectionState === 'connected',
        )
      );
    }),
  );
}
module.exports = { exerciseThroneChoices };
