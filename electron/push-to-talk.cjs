'use strict';

const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { nativeHelperPath } = require('./native-helper.cjs');

/** Maps KeyboardEvent.code / Mouse button codes to Win32 Virtual-Key codes. */
const PTT_VK_CODES = {
  Space: 0x20,
  Tab: 0x09,
  CapsLock: 0x14,
  ShiftLeft: 0xa0,
  ShiftRight: 0xa1,
  ControlLeft: 0xa2,
  ControlRight: 0xa3,
  AltLeft: 0xa4,
  AltRight: 0xa5,
  Backquote: 0xc0,
  Minus: 0xbd,
  Equal: 0xbb,
  BracketLeft: 0xdb,
  BracketRight: 0xdd,
  Backslash: 0xdc,
  Semicolon: 0xba,
  Quote: 0xde,
  Comma: 0xbc,
  Period: 0xbe,
  Slash: 0xbf,
  Insert: 0x2d,
  Delete: 0x2e,
  Home: 0x24,
  End: 0x23,
  PageUp: 0x21,
  PageDown: 0x22,
  ArrowLeft: 0x25,
  ArrowUp: 0x26,
  ArrowRight: 0x27,
  ArrowDown: 0x28,
  NumpadAdd: 0x6b,
  NumpadSubtract: 0x6d,
  NumpadMultiply: 0x6a,
  NumpadDivide: 0x6f,
  NumpadDecimal: 0x6e,
  MouseMiddle: 0x04,
  MouseBack: 0x05,
  MouseForward: 0x06,
};
for (let i = 0; i < 26; i++) PTT_VK_CODES['Key' + String.fromCharCode(65 + i)] = 0x41 + i;
for (let i = 0; i < 10; i++) PTT_VK_CODES['Digit' + i] = 0x30 + i;
for (let i = 0; i < 10; i++) PTT_VK_CODES['Numpad' + i] = 0x60 + i;
for (let i = 1; i <= 12; i++) PTT_VK_CODES['F' + i] = 0x6f + i;

function virtualKeyForPttCode(code) {
  if (typeof code !== 'string') return null;
  const vk = PTT_VK_CODES[code];
  return typeof vk === 'number' ? vk : null;
}

class DesktopPushToTalk {
  constructor(app, publish, options = {}) {
    this.executable = options.executable || nativeHelperPath(app);
    this.platform = options.platform ?? process.platform;
    this.existsSync = options.existsSync || fs.existsSync;
    this.spawn = options.spawn || spawn;
    this.publish = publish;
    this.available =
      options.available ?? (this.platform === 'win32' && this.existsSync(this.executable));
    this.child = null;
    this.activeVk = null;
    this.pressed = false;
    this.buffer = '';
    this.disposed = false;
  }

  configure(config = {}) {
    if (this.disposed) return { supported: false, watching: false };
    if (!this.available) return { supported: false, watching: false };

    const active = Boolean(config && config.active);
    const vk = active ? virtualKeyForPttCode(config.key) : null;

    if (!active || !vk) {
      this.stop();
      return { supported: true, watching: false };
    }

    if (this.child && this.activeVk === vk) {
      return { supported: true, watching: true };
    }

    this.stop();
    this.activeVk = vk;
    this.buffer = '';
    let child;
    try {
      child = this.spawn(this.executable, ['--ptt-watch', String(vk)], {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'ignore'],
      });
    } catch {
      this.activeVk = null;
      return { supported: false, watching: false };
    }
    this.child = child;
    child.stdout?.on('data', (chunk) => {
      if (this.child !== child || this.disposed) return;
      this.buffer += String(chunk);
      let idx;
      while ((idx = this.buffer.indexOf('\n')) !== -1) {
        const line = this.buffer.slice(0, idx).replace(/\r$/, '').trim();
        this.buffer = this.buffer.slice(idx + 1);
        if (line === 'DOWN' && !this.pressed) {
          this.pressed = true;
          this.publish({ pressed: true });
        } else if (line === 'UP' && this.pressed) {
          this.pressed = false;
          this.publish({ pressed: false });
        }
      }
      if (this.buffer.length > 256) this.buffer = '';
    });
    const cleanup = () => {
      if (this.child !== child) return;
      this.child = null;
      this.activeVk = null;
      if (this.pressed) {
        this.pressed = false;
        this.publish({ pressed: false });
      }
    };
    child.once('error', cleanup);
    child.once('exit', cleanup);
    child.once('close', cleanup);
    return { supported: true, watching: true };
  }

  stop() {
    const child = this.child;
    this.child = null;
    this.activeVk = null;
    this.buffer = '';
    if (this.pressed) {
      this.pressed = false;
      this.publish({ pressed: false });
    }
    if (child) {
      try {
        child.stdin?.write('q');
        child.stdin?.end();
      } catch {}
      try {
        child.kill();
      } catch {}
    }
  }

  dispose() {
    this.disposed = true;
    this.stop();
  }
}

module.exports = { DesktopPushToTalk, virtualKeyForPttCode, PTT_VK_CODES };
