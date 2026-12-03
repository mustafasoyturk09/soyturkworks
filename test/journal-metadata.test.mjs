import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
const start = html.lastIndexOf('  function y163PdfLines(items){');
const end = html.indexOf('  var y163ReadQueue=', start);
assert.ok(start >= 0 && end > start);
const context = vm.createContext({fcIsValidTRDate: value => /^\d{2}\.\d{2}\.\d{4}$/.test(value)});
vm.runInContext(html.slice(start,end), context);

test('PDF glyph separators preserve invoice numbers and the seller beside Bill to', () => {
  const items = [
    {str:'Invoice number 5COVPCLS', transform:[1,0,0,1,0,100]},
    {str:'\x00', transform:[1,0,0,1,150,100]},
    {str:'0158', transform:[1,0,0,1,155,100]},
    {str:'Anthropic, PBC', transform:[1,0,0,1,0,90]},
    {str:'Bill to', transform:[1,0,0,1,180,90]}
  ];
  const lines = context.y163PdfLines(items);
  const result = context.y163Metadata(lines, 'Invoice-5COVPCLS-0158 KK 6298 - 100,00 TL.pdf');
  assert.equal(result.belgeNo, '5COVPCLS-0158');
  assert.equal(result.firma, 'Anthropic, PBC');
  assert.equal(result.aciklama, 'Anthropic, PBC - 5COVPCLS-0158');
});

test('a conflicting full PDF invoice number is not replaced by the filename', () => {
  const result = context.y163Metadata(['Invoice number ABC-1234', 'Example GmbH', 'Bill to'],
    'Invoice-ABC-9999 KK 6298 - 100,00 TL.pdf');
  assert.equal(result.belgeNo, 'ABC-1234');
  assert.equal(result.firma, 'Example GmbH');
  assert.equal(result.aciklama, 'Example GmbH - ABC-1234');
});

