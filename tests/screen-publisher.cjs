'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

const { ScreenPublisher, screenPublisherPath } = require('../electron/screen-publisher.cjs');

function createFakeProcess() {
  const proc = new EventEmitter();
  proc.stdout = new EventEmitter();
  proc.stderr = new EventEmitter();
  proc.written = [];
  proc.killed = false;
  proc.stdin = {
    destroyed: false,
    writable: true,
    write(chunk) {
      proc.written.push(chunk);
      return true;
    },
    end() {
      proc.stdin.destroyed = true;
    },
  };
  proc.kill = () => {
    proc.killed = true;
    proc.emit('exit', 0, null);
  };
  return proc;
}

test('screenPublisherPath resolves packaged and development binary paths', () => {
  const packaged = screenPublisherPath({ isPackaged: true }, '/app/resources');
  assert.match(packaged.replace(/\\/g, '/'), /\/app\/resources\/native\/MN-Screen-Publisher\.exe$/);

  const dev = screenPublisherPath({ isPackaged: false });
  assert.match(
    dev.replace(/\\/g, '/'),
    /artifacts\/native-audio\/Release\/MN-Screen-Publisher\.exe$/,
  );
});

test('ScreenPublisher manages start, SDP answer, bitrate, keyframe and clean stop', async () => {
  const processes = [];
  const events = [];
  const publisher = new ScreenPublisher({ isPackaged: false }, (ev) => events.push(ev), {
    platform: 'win32',
    existsSync: () => true,
    spawnImpl: (_exe, args) => {
      const proc = createFakeProcess();
      proc.args = args;
      processes.push(proc);
      return proc;
    },
  });

  const started = publisher.start({
    target: { kind: 'monitor', id: 'primary' },
    width: 1920,
    height: 1080,
    fps: 60,
    bitrateBps: 8_000_000,
    iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
  });
  assert.equal(started.ok, true);
  assert.equal(processes.length, 1);
  assert.deepEqual(processes[0].args, ['--ipc']);

  const startCmd = JSON.parse(processes[0].written[0]);
  assert.equal(startCmd.cmd, 'start');
  assert.equal(startCmd.fps, 60);

  processes[0].stdout.emit('data', '{"event":"sdp_offer","sdp":"v=0\\r\\n"}\n');
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'sdp_offer');

  assert.equal(publisher.setAnswer('v=0\r\n').ok, true);
  assert.equal(publisher.setBitrate(6_000_000).ok, true);
  assert.equal(publisher.requestKeyFrame().ok, true);
  assert.equal(JSON.parse(processes[0].written[1]).cmd, 'sdp_answer');
  assert.equal(JSON.parse(processes[0].written[2]).cmd, 'bitrate');
  assert.equal(JSON.parse(processes[0].written[3]).cmd, 'keyframe');

  publisher.stop();
  assert.equal(JSON.parse(processes[0].written[4]).cmd, 'stop');
});

test('ScreenPublisher replaces any prior active process so orphans cannot accumulate', () => {
  const processes = [];
  const publisher = new ScreenPublisher({ isPackaged: false }, () => {}, {
    platform: 'win32',
    existsSync: () => true,
    spawnImpl: () => {
      const proc = createFakeProcess();
      processes.push(proc);
      return proc;
    },
  });

  publisher.start({ target: { kind: 'monitor', id: 'primary' } });
  publisher.start({ target: { kind: 'window', id: '0x1234' } });

  assert.equal(processes.length, 2);
  assert.equal(processes[0].killed, true);
  publisher.dispose();
  assert.equal(processes[1].killed, true);
});

test('ScreenPublisher includes exit code and stderr tail when native process crashes', () => {
  const processes = [];
  const events = [];
  const publisher = new ScreenPublisher({ isPackaged: false }, (ev) => events.push(ev), {
    platform: 'win32',
    existsSync: () => true,
    spawnImpl: () => {
      const proc = createFakeProcess();
      processes.push(proc);
      return proc;
    },
  });

  publisher.start({ target: { kind: 'monitor', id: 'primary' } });
  processes[0].stderr.emit('data', 'NVENC MFT init error hr=0xC00D36B4\n');
  processes[0].emit('exit', 3, null);

  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'stopped');
  assert.match(events[0].reason, /code=3/);
  assert.match(events[0].reason, /0xC00D36B4/);
});
