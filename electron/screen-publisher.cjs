'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const {
  encodeCommand,
  parseEventLine,
  createLineSplitter,
} = require('./screen-publisher-protocol.cjs');

function screenPublisherPath(app, resourcesPath = process.resourcesPath) {
  return app && app.isPackaged
    ? path.join(resourcesPath, 'native/MN-Screen-Publisher.exe')
    : path.resolve(__dirname, '../artifacts/native-audio/Release/MN-Screen-Publisher.exe');
}

class ScreenPublisher {
  constructor(app, publishEvent, deps = {}) {
    this.app = app;
    this.publishEvent = typeof publishEvent === 'function' ? publishEvent : () => {};
    this.platform = deps.platform || process.platform;
    this.existsSync = deps.existsSync || fs.existsSync;
    this.spawnImpl = deps.spawnImpl || spawn;
    this.executable = screenPublisherPath(app, deps.resourcesPath);
    this.child = null;
    this.killTimer = null;
  }

  isAvailable() {
    return this.platform === 'win32' && this.existsSync(this.executable);
  }

  async probe() {
    if (!this.isAvailable()) {
      return { available: false, d3d11: false, wgc: false, encoders: [] };
    }
    return new Promise((resolve) => {
      let settled = false;
      const done = (result) => {
        if (settled) return;
        settled = true;
        resolve(result);
      };
      const child = this.spawnImpl(this.executable, ['--probe'], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      const timer = setTimeout(() => {
        try {
          child.kill();
        } catch {}
        done({ available: false, d3d11: false, wgc: false, encoders: [] });
      }, 4000);
      const onLine = createLineSplitter((line) => {
        const parsed = parseEventLine(line);
        if (parsed.ok && parsed.value.event === 'ready') {
          clearTimeout(timer);
          const encoders = Array.isArray(parsed.value.encoders) ? parsed.value.encoders : [];
          done({
            available: Boolean(parsed.value.d3d11 && parsed.value.wgc && encoders.length > 0),
            d3d11: Boolean(parsed.value.d3d11),
            wgc: Boolean(parsed.value.wgc),
            encoders,
          });
        }
      });
      child.stdout.on('data', onLine);
      child.on('error', () => {
        clearTimeout(timer);
        done({ available: false, d3d11: false, wgc: false, encoders: [] });
      });
      child.on('exit', () => {
        clearTimeout(timer);
        done({ available: false, d3d11: false, wgc: false, encoders: [] });
      });
    });
  }

  start(options) {
    if (!this.isAvailable()) {
      return { ok: false, error: 'Transmissor nativo indisponível nesta plataforma.' };
    }
    let payload;
    try {
      payload = encodeCommand({ ...options, cmd: 'start' });
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Parâmetros inválidos.' };
    }

    this._terminateImmediately();

    const child = this.spawnImpl(this.executable, ['--ipc'], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.child = child;

    const handleLine = createLineSplitter((line) => {
      if (this.child !== child) return;
      const parsed = parseEventLine(line);
      if (parsed.ok) {
        this.publishEvent(parsed.value);
      }
    });

    let stderrTail = '';
    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        if (this.child !== child) return;
        const text = typeof chunk === 'string' ? chunk : chunk.toString('utf8');
        stderrTail = (stderrTail + text).slice(-512);
      });
    }

    child.stdout.on('data', handleLine);
    child.on('error', (err) => {
      if (this.child !== child) return;
      this.child = null;
      this.publishEvent({
        event: 'error',
        code: 'SPAWN_FAILED',
        message: err && err.message ? err.message : 'Falha ao iniciar MN-Screen-Publisher.',
        fatal: true,
      });
    });
    child.on('exit', (code, signal) => {
      if (this.child !== child) return;
      this.child = null;
      if (this.killTimer) {
        clearTimeout(this.killTimer);
        this.killTimer = null;
      }
      const cleanedStderr = stderrTail.replace(/\s+/g, ' ').trim();
      const suffix = cleanedStderr ? `: ${cleanedStderr.slice(-220)}` : '';
      const reason = signal
        ? `process_exit (signal=${signal}${suffix})`
        : typeof code === 'number' && code !== 0
          ? `process_exit (code=${code}${suffix})`
          : cleanedStderr
            ? `process_exit (${cleanedStderr.slice(-220)})`
            : 'process_exit';
      this.publishEvent({ event: 'stopped', reason });
    });

    this._writeRaw(child, payload);
    return { ok: true };
  }

  setAnswer(sdp) {
    return this._sendCommand({ cmd: 'sdp_answer', sdp });
  }

  setBitrate(bitrateBps) {
    return this._sendCommand({ cmd: 'bitrate', bitrateBps });
  }

  requestKeyFrame() {
    return this._sendCommand({ cmd: 'keyframe' });
  }

  stop() {
    const child = this.child;
    if (!child) return { ok: true };
    this._sendCommand({ cmd: 'stop' });
    if (this.killTimer) clearTimeout(this.killTimer);
    this.killTimer = setTimeout(() => {
      if (this.child === child) {
        this._terminateImmediately();
      }
    }, 500);
    return { ok: true };
  }

  dispose() {
    this._terminateImmediately();
  }

  _sendCommand(command) {
    if (!this.child) return { ok: false, error: 'Transmissor nativo não está ativo.' };
    try {
      const encoded = encodeCommand(command);
      return this._writeRaw(this.child, encoded);
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Comando inválido.' };
    }
  }

  _writeRaw(child, text) {
    if (!child || !child.stdin || child.stdin.destroyed || !child.stdin.writable) {
      return { ok: false, error: 'Canal stdin indisponível.' };
    }
    try {
      child.stdin.write(text);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err && err.message ? err.message : 'Falha de escrita IPC.' };
    }
  }

  _terminateImmediately() {
    if (this.killTimer) {
      clearTimeout(this.killTimer);
      this.killTimer = null;
    }
    const child = this.child;
    this.child = null;
    if (!child) return;
    try {
      if (child.stdin && !child.stdin.destroyed) child.stdin.end();
    } catch {}
    try {
      child.kill();
    } catch {}
  }
}

module.exports = { ScreenPublisher, screenPublisherPath };
