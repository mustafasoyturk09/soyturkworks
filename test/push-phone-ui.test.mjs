import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const page=readFileSync(new URL('../src/automation/index.html',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/automation/app.js',import.meta.url),'utf8');
test('Telegram notifications retain connection, test and per-company settings without legacy phone setup',()=>{
 for(const id of ['telegramStatus','telegramTest','telegramDisconnect','notificationPreferences'])assert(page.includes(`id="${id}"`));
 for(const id of ['enablePush','testPush','deviceList','phoneSetupGuide'])assert(!page.includes(`id="${id}"`));
 assert(!app.includes('requestPermission()'));
});
