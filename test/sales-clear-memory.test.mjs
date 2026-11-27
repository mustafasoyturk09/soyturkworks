import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('Pusula clear removes working invoices and PDFs without clearing stored matches or history',async()=>{
  const html=await readFile(new URL('../src/app.html',import.meta.url),'utf8');
  const clear=html.slice(html.lastIndexOf('  async function s182Clear()'),html.lastIndexOf('  async function s181Load()'));
  assert.match(clear,/objectStore\('pdfs'\)\.clear\(\)/);
  assert.match(clear,/state\.records=\[\]/);
  assert.match(clear,/s156Persist\(\)/);
  for(const forbidden of [/state\.history\s*=/,/s102Memory\s*=/,/s150Services\s*=/,/HISTORY_KEYS/,/fc_sales_dashboard_pusula_v1/])assert.doesNotMatch(clear,forbidden);
});
