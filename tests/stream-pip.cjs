'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');

const modulePromise = import('../src/lib/voice/stream-pip.ts');

test('isPictureInPictureSupported validates document support, video method and disablePictureInPicture', async () => {
  const { isPictureInPictureSupported } = await modulePromise;

  const video = {
    readyState: 2,
    disablePictureInPicture: false,
    requestPictureInPicture: async () => ({}),
  };

  assert.equal(isPictureInPictureSupported({ pictureInPictureEnabled: true }, video), true);
  assert.equal(isPictureInPictureSupported({ pictureInPictureEnabled: false }, video), false);
  assert.equal(isPictureInPictureSupported({}, video), false);
  assert.equal(isPictureInPictureSupported(null, video), false);
  assert.equal(isPictureInPictureSupported({ pictureInPictureEnabled: true }, null), false);
  assert.equal(
    isPictureInPictureSupported(
      { pictureInPictureEnabled: true },
      { ...video, disablePictureInPicture: true },
    ),
    false,
  );
  assert.equal(
    isPictureInPictureSupported(
      { pictureInPictureEnabled: true },
      { readyState: 2, disablePictureInPicture: false },
    ),
    false,
  );
});

test('togglePictureInPicture enters and exits PiP cleanly and handles rejections without throwing', async () => {
  const { togglePictureInPicture } = await modulePromise;

  let entered = 0;
  let exited = 0;
  let played = 0;

  const doc = {
    pictureInPictureEnabled: true,
    pictureInPictureElement: null,
    async exitPictureInPicture() {
      exited++;
      doc.pictureInPictureElement = null;
    },
  };

  const video = {
    readyState: 0,
    paused: true,
    disablePictureInPicture: false,
    async play() {
      played++;
      video.readyState = 2;
      video.paused = false;
    },
    async requestPictureInPicture() {
      entered++;
      doc.pictureInPictureElement = video;
      return {};
    },
  };

  const first = await togglePictureInPicture(doc, video);
  assert.equal(first, true);
  assert.equal(played, 1);
  assert.equal(entered, 1);
  assert.equal(exited, 0);
  assert.equal(doc.pictureInPictureElement, video);

  const second = await togglePictureInPicture(doc, video);
  assert.equal(second, false);
  assert.equal(entered, 1);
  assert.equal(exited, 1);
  assert.equal(doc.pictureInPictureElement, null);

  const rejectingVideo = {
    readyState: 2,
    paused: false,
    disablePictureInPicture: false,
    async requestPictureInPicture() {
      throw new Error('NotAllowedError');
    },
  };
  const rejected = await togglePictureInPicture(doc, rejectingVideo);
  assert.equal(rejected, false);
  assert.equal(doc.pictureInPictureElement, null);
});

test('exitPictureInPictureIfActive only exits when the given video is the active PiP element', async () => {
  const { exitPictureInPictureIfActive, isVideoInPictureInPicture } = await modulePromise;

  let exited = 0;
  const videoA = { readyState: 2, requestPictureInPicture: async () => ({}) };
  const videoB = { readyState: 2, requestPictureInPicture: async () => ({}) };
  const doc = {
    pictureInPictureEnabled: true,
    pictureInPictureElement: videoA,
    async exitPictureInPicture() {
      exited++;
      doc.pictureInPictureElement = null;
    },
  };

  assert.equal(isVideoInPictureInPicture(doc, videoA), true);
  assert.equal(isVideoInPictureInPicture(doc, videoB), false);

  const skipped = await exitPictureInPictureIfActive(doc, videoB);
  assert.equal(skipped, false);
  assert.equal(exited, 0);
  assert.equal(doc.pictureInPictureElement, videoA);

  const closed = await exitPictureInPictureIfActive(doc, videoA);
  assert.equal(closed, true);
  assert.equal(exited, 1);
  assert.equal(doc.pictureInPictureElement, null);

  const alreadyClosed = await exitPictureInPictureIfActive(doc, videoA);
  assert.equal(alreadyClosed, false);
  assert.equal(exited, 1);
});
