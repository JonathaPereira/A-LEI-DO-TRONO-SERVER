'use strict';

function registerWindowsStartup(app, platform = process.platform) {
  if (platform !== 'win32' || !app.isPackaged) return;
  const name = 'com.jonatha.mn.trono';
  // Windows reports disabled entries too. Its Startup apps switch remains authoritative.
  if (app.getLoginItemSettings().launchItems.some((item) => item.name === name)) return;
  app.setLoginItemSettings({ name, openAtLogin: true });
}
module.exports = { registerWindowsStartup };
