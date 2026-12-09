import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
const start = html.lastIndexOf('function yjFilenameCard(name, company) {');
const end = html.indexOf('function fc165CardCaption', start);
assert.ok(start >= 0 && end > start);
const context = vm.createContext({});
vm.runInContext(html.slice(start, end), context);
const kib = {cards:[
  {uiCode:'309.01.001',label:'309.01.001 (4288 KK)'},
  {uiCode:'309.01.003',label:'309.01.003 (6298 KK)'},
  {uiCode:'309.01.004',label:'309.01.004 (7692 KK)'}
]};
const pusula = {cards:[{uiCode:'309.03',label:'309.03 (3915 KK)'}]};

test('filename card references use only the active company card list', () => {
  for (const [name, code] of [
    ['Invoice-5COVPCLS-0121 KK 4288 - 505,24 TL.pdf','309.01.001'],
    ['Invoice-5COVPCLS-0158 6298 KK - 100,00 TL.pdf','309.01.003'],
    ['invoice kk-4288.pdf','309.01.001'],
    ['Invoice KK 7692.pdf','309.01.004']
  ]) {
    const result=context.yjFilenameCard(name,kib);
    assert.equal(result.status,'matched');
    assert.equal(result.card.uiCode,code);
  }
  assert.equal(context.yjFilenameCard('Invoice KK 4288.pdf',pusula).status,'unresolved');
});

test('unknown, malformed and conflicting card markers do not choose a card', () => {
  for (const name of ['Invoice KK 0000.pdf','Invoice KK 123.pdf','Invoice KK 4288 KK 6298.pdf','Invoice KK 6298 KK 7692.pdf']) {
    assert.equal(context.yjFilenameCard(name,kib).status,'unresolved',name);
  }
  assert.equal(context.yjFilenameCard('Invoice-1234.pdf',kib).status,'absent');
});
