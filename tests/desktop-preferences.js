'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {DesktopPreferences}=require('../electron/preferences.cjs');
const key=crypto.randomBytes(32),safe={isEncryptionAvailable:()=>true,encryptString(text){const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',key,iv);return Buffer.concat([iv,cipher.update(text),cipher.final(),cipher.getAuthTag()]);},decryptString(bytes){const decipher=crypto.createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));decipher.setAuthTag(bytes.subarray(-16));return Buffer.concat([decipher.update(bytes.subarray(12,-16)),decipher.final()]).toString();}};
const data={session:{access_token:'fixture-access-token',refresh_token:'fixture-refresh-token',expires_at:Date.now()/1000+3600},user:{id:'fixture-owner',email:'fixture@example.test'}};
test('remembered sessions are encrypted, survive a store restart, and logout removes credentials',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mn-preferences-'));try{const store=new DesktopPreferences(dir,safe);await store.load();await store.saveSession(data);const bytes=await fs.readFile(path.join(dir,'remembered-session.bin'));assert(!bytes.includes(Buffer.from(data.session.refresh_token)));assert(!bytes.includes(Buffer.from(data.session.access_token)));const restarted=new DesktopPreferences(dir,safe);await restarted.load();assert.deepEqual(await restarted.readSession(),data);await restarted.saveSession(null);assert.equal(await store.readSession(),null);await assert.rejects(fs.access(path.join(dir,'remembered-session.bin')));}finally{await fs.rm(dir,{recursive:true,force:true});}});
test('microphone and camera grants persist individually and can be reset',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mn-permissions-'));try{const store=new DesktopPreferences(dir,safe);await store.load();await Promise.all([store.grant(['audio']),store.grant(['video','forbidden'])]);const restarted=new DesktopPreferences(dir,safe);await restarted.load();assert.deepEqual([...restarted.permissions].sort(),['audio','video']);await restarted.reset();const cleared=new DesktopPreferences(dir,safe);await cleared.load();assert.equal(cleared.permissions.size,0);}finally{await fs.rm(dir,{recursive:true,force:true});}});
test('unavailable secure storage refuses plaintext fallback; corrupt data and invalid sessions fail safely',async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'mn-secure-'));try{const unavailable=new DesktopPreferences(dir,{isEncryptionAvailable:()=>false});assert.equal((await unavailable.saveSession(data)).saved,false);await assert.rejects(fs.access(path.join(dir,'remembered-session.bin')));const store=new DesktopPreferences(dir,safe);await assert.rejects(store.saveSession({session:{access_token:'x'}}));await fs.writeFile(path.join(dir,'remembered-session.bin'),'broken');assert.equal(await store.readSession(),null);await Promise.all([store.saveSession(data),store.saveSession(null)]);assert.equal(await store.readSession(),null);}finally{await fs.rm(dir,{recursive:true,force:true});}});

test('Windows startup is registered for the installed app and honors the OS disable toggle', () => {
  const { registerWindowsStartup } = require('../electron/windows-startup.cjs');
  let launchItems = [];
  const settings = [];
  const app = {
    isPackaged: true,
    getLoginItemSettings: () => ({ launchItems }),
    setLoginItemSettings: (item) => settings.push(item),
  };
  registerWindowsStartup(app, 'linux');
  registerWindowsStartup({ ...app, isPackaged: false }, 'win32');
  assert.deepEqual(settings, []);
  registerWindowsStartup(app, 'win32');
  assert.deepEqual(settings, [{ name: 'com.jonatha.mn.trono', openAtLogin: true }]);
  launchItems = [{ name: 'com.jonatha.mn.trono', enabled: false }];
  registerWindowsStartup(app, 'win32');
  assert.equal(settings.length, 1);
});
