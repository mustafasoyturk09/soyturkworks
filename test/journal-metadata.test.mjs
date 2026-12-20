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

test('Notion uses Invoice Number and never the sequential number', () => {
  for (const lines of [
    ['Notion Labs, Inc.', 'INVOICE NUMBER', 'BILLED TO', 'in _ 1ExampleABC123456', 'SEQUENTIAL INVOICE NUMBER', 'OTHER-0001'],
    ['Notion Labs, Inc.', 'INVOICE NUMBER', 'BILLED TO in_1ExampleABC123456', 'SEQUENTIAL INVOICE NUMBER', 'OTHER-0001'],
  ]) {
    const result = context.y163Metadata(lines, 'Notion Invoice.pdf');
    assert.equal(result.belgeNo, 'in_1ExampleABC123456');
    assert.equal(result.aciklama, 'Notion Labs, Inc. - in_1ExampleABC123456');
  }
  assert.equal(context.y163Metadata(['Notion Labs, Inc.', 'INVOICE NUMBER', 'SEQUENTIAL INVOICE NUMBER', 'OTHER-0001'], 'Notion Invoice.pdf').belgeNo, '');
});

test('invoice dates and identifiers follow each confirmed document layout', () => {
  const cases = [
    ['Getty Images_1234567.pdf',['Invoice No. 1234567 Bill To','Invoice Date 02-SEP-26'],'Getty Images International Unlimited Company','1234567','02.09.2026'],
    ['Github_INV123456.pdf',['GitHub, Inc. Invoice # INV123456','Invoice Date Sep 26, 2026'],'GitHub, Inc.','INV123456','26.09.2026'],
    ['Godaddy-fatura.pdf',['Makbuz/Fatura','№ 1234567890','TARİH: 14.09.2026'],'GoDaddy.com, LLC','1234567890','14.09.2026'],
    ['Google_123456.pdf',['Invoice number: 123456','30 Eyl 2026','Google Cloud EMEA Limited'],'Google Cloud EMEA Limited','123456','30.09.2026'],
    ['LinkedIn_123456.pdf',['LinkedIn Ireland Unlimited Company','Invoice Number: 123456','Invoice Date: 20-SEP-2026','Next Invoice Date 20-DEC-2026'],'LinkedIn Ireland Unlimited Company','123456','20.09.2026'],
    ['Sentry-dijital.pdf',['Sentry','Organization: Example Invoice: abcd1234567890','Account: Example Date: 17 Sep 2026'],'Sentry','abcd1234567890','17.09.2026'],
    ['Twilio.pdf',['Twilio Ireland Limited','Invoice Number Issue Date','TEST-2026-09 Sep 30 2026'],'Twilio Ireland Limited','TEST-2026-09','30.09.2026'],
  ];
  for (const [filename,lines,seller,number,date] of cases){
    const result=context.y163Metadata(lines,filename);
    assert.equal(result.firma,seller,filename);assert.equal(result.belgeNo,number,filename);assert.equal(result.tarih,date,filename);
    assert.equal(result.aciklama,seller+' - '+number,filename);
  }
});


test('Heroku image text uses its invoice number and beginning of the billing period', () => {
  const text='Heroku\nBilled To Invoice #\nExample customer\n114123456\nSep 01 - Oct 01, 2026';
  const result=context.y163HerokuOcr(text);
  assert.equal(result.belgeNo,'114123456');
  assert.equal(result.tarih,'01.09.2026');
  assert.equal(result.firma,'Heroku');
  assert.equal(context.y163HerokuOcr(text.replace('114123456','114123456 114999999')),null);
  const rollover=context.y163HerokuOcr('Heroku Invoice # 114123456\nDec 01 - Jan 01, 2027');
  assert.equal(rollover.tarih,'01.12.2026');
});

test('Microsoft Power BI retains the confirmed company name without changing summary invoices', () => {
  const result=context.y163Metadata(['Fatura Numarası: E03010M5VY', 'Fatura tarihi: 18.09.2026', 'MICROSOFT IRELAND OPERATIONS LIMITED footer'], 'Microsoft PowerBI_53535815000.pdf');
  assert.equal(result.aciklama,'Microsoft Ireland Operations Limited - E03010M5VY');
});

test('1Password uses the last seven characters of its Invoice ID', () => {
  const seller='AgileBits Inc. doing business as 1Password';
  for (const line of ['Invoice ID: in_ABC1234567xyZ89', 'Invoice ID: in _ ABC1234567xyZ89']) {
    const result=context.y163Metadata([seller, line, 'Bill to'], 'Password-invoice-2026-09-09.pdf');
    assert.equal(result.belgeNo,'67xyZ89');
    assert.equal(result.aciklama,'AgileBits Inc. - 67xyZ89');
  }
  const ambiguous=context.y163Metadata([seller,'Invoice ID: in_ABC1234567xyZ89','Invoice ID: in_DEF1234567xyZ90','Bill to'], 'Password.pdf');
  assert.equal(ambiguous.belgeNo,'');
});

test('1Password reads the unlabeled invoice date directly below Invoice ID', () => {
  const seller='AgileBits Inc. doing business as 1Password';
  for (const idLines of [['Invoice ID: in_ABC1234567xyZ89'], ['Invoice ID:', 'in_ABC1234567xyZ89']]) {
    const result=context.y163Metadata([seller,...idLines,'September 18, 2026','Description Price','Next invoice date October 18, 2026'], 'Password-invoice-2026-10-01.pdf');
    assert.equal(result.tarih,'18.09.2026');
    assert.equal(result.belgeNo,'67xyZ89');
    assert.equal(result.aciklama,'AgileBits Inc. - 67xyZ89');
  }
  const missing=context.y163Metadata([seller,'Invoice ID: in_ABC1234567xyZ89','Description Price','September 18, 2026'], 'Password.pdf');
  assert.equal(missing.tarih,'');
});
