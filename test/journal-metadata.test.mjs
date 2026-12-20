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
const suggestStart = html.indexOf('  function lxSuggestAciklama(lx){', end);
const suggestEnd = html.indexOf('  // ---- SATIN ALMA XML', suggestStart);
assert.ok(suggestStart >= 0 && suggestEnd > suggestStart);
vm.runInContext(html.slice(suggestStart, suggestEnd), context);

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

test('confirmed suppliers use the displayed invoice number in the description', () => {
  const cases = [
    ['Cloudflare, Inc.', 'IN-85206531', 'Cloudflare, Inc.'],
    ['Figma, Inc.', 'BDBB3C49-0044', 'Figma, Inc.'],
    ['DigitalOcean LLC', '556932869', 'DigitalOcean LLC'],
    ['Microsoft Ireland Operations Limited', 'G189653620', 'Microsoft Ireland Operations Limited Summary'],
    ['MongoDB Limited', '12345678b332e14', 'MongoDB Limited', 'b332e14'],
    ['OpenAI OpCo, LLC', 'RQUEVUGU-0072', 'OpenAI OpCo, LLC'],
  ];
  for (const [seller, number, display, expected = number] of cases) {
    const result = context.y163Metadata([seller, 'Invoice number '+number, 'Invoice date 01.10.2026', 'Bill to'], 'Invoice.pdf');
    assert.equal(result.belgeNo, expected);
    assert.equal(result.tarih, '01.10.2026');
    assert.equal(result.aciklama, display+' - '+expected);
  }
});

test('Chatbase and Cursor names from seller or filename use the same description format', () => {
  for (const [seller, number] of [['Chatbase','QK4SCUDO-0024'], ['Cursor','1BALXNFZ-0007']]) {
    for (const [lines, filename] of [[[seller, 'Invoice number '+number, 'Bill to'], 'Invoice.pdf'], [['Invoice number '+number], seller+'_Invoice-'+number+'.pdf']]) {
      const result = context.y163Metadata(lines, filename);
      assert.equal(result.aciklama, seller+' - '+number);
    }
  }
});

test('unlisted seller name ends at its legal suffix', () => {
  const result = context.y163Metadata(['Example Company Inc. Address here', 'Invoice number ABC-1234', 'Bill to'], 'Invoice.pdf');
  assert.equal(result.aciklama, 'Example Company Inc. - ABC-1234');
});

test('known supplier in filename fills a missing seller without changing the number', () => {
  const result = context.y163Metadata(['Invoice number 5COVPCLS-0056', 'Invoice date 06.09.2026'], 'Anthropic_Invoice-5COVPCLS-0056.pdf');
  assert.equal(result.aciklama, 'Anthropic, PBC - 5COVPCLS-0056');
});

test('Cloudflare filenames with Inc and copy numbers keep each PDF invoice and date', () => {
  for (const [filename, number] of [['Cloudflare Inc - 1.254,28 TL.pdf', 'IN-80113101'], ['Cloudflare Inc1 - 1.254,28 TL.pdf', 'IN-80112305'], ['Cloudflare Inc2 - 1.254,28 TL.pdf', 'IN-80114492']]) {
    const result = context.y163Metadata(['Invoice number '+number, 'Invoice date 20.09.2026'], filename);
    assert.equal(result.belgeNo, number);
    assert.equal(result.tarih, '20.09.2026');
    assert.equal(result.aciklama, 'Cloudflare, Inc. - '+number);
  }
  assert.equal(context.y163Metadata(['Invoice number ABC-1234'], 'Cloudflare Partner Inc.pdf').firma, '');
});

test('a manually cleared or edited description is not replaced by the automatic suggestion', () => {
  const lx = {firma:'Cloudflare, Inc.', belgeNo:'IN-80113101', aciklama:'', y163Manual:{aciklama:true}};
  assert.equal(context.lxSuggestAciklama(lx), '');
  lx.aciklama = 'Elle yazılan açıklama';
  assert.equal(context.lxSuggestAciklama(lx), 'Elle yazılan açıklama');
  lx.y163Manual.aciklama = false;
  assert.equal(context.lxSuggestAciklama(lx), 'Cloudflare, Inc. - IN-80113101');
});

