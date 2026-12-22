import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const context = {Buffer, process, console, require:createRequire(import.meta.url), setTimeout, clearTimeout, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer};
context.global = context; vm.createContext(context);
for (const file of ['vendor/xlsx.full.min.js','vendor/exceljs.min.js','src/arge-adamay.js']) vm.runInContext(fs.readFileSync(file,'utf8'),context);
const {XLSX, ExcelJS, SWArgeAdamAy} = context;
function workbook(rows) { const s=XLSX.utils.aoa_to_sheet(rows); return {SheetNames:['AdamAy'],Sheets:{AdamAy:s}}; }
test('seçilen ayın değişen proje sütunları, personel ve toplamları korunur', async () => {
  const book=workbook([['Sayı',null,'Ekim',null,'Kasım',null,null], [null,null,'Eski A','Eski B','Yeni A','Yeni B','Yeni C'], [1,'ÖRNEK BİR',1,0,0.5,0.5,null], [2,'ÖRNEK İKİ',0,1,1,null,0.5], [null,'Toplam Adam/Ay']]);
  const data=SWArgeAdamAy.extract(book,11,XLSX);
  assert.equal(data.titles.length,3); assert.equal(data.titles[2],'Yeni C'); assert.equal(data.people.length,2);
  const bytes=await SWArgeAdamAy.make(data,2026,11,ExcelJS), out=XLSX.read(bytes,{type:'buffer'});
  const rows=XLSX.utils.sheet_to_json(out.Sheets.AdamAy,{header:1,raw:true});
  assert.equal(rows[0][0],'AR-GE 2026'); assert.equal(rows[0][2],'KASIM');
  assert.equal(rows[2][1],'ÖRNEK BİR'); assert.equal(rows[3][4],0.5);
  assert.deepEqual(Array.from(rows[4].slice(2)),[1.5,0.5,0.5]);
});
test('eksik ay veya sayısal olmayan dağılım sessizce işlenmez', () => {
  const book=workbook([['Sayı',null,'Ekim'],[null,null,'Proje'],[1,'ÖRNEK','hatalı']]);
  assert.throws(()=>SWArgeAdamAy.extract(book,11,XLSX),/ay/);
  assert.throws(()=>SWArgeAdamAy.extract(book,10,XLSX),/sayısal olmayan/);
});
test('seçilen ayda ham dosyada işaretlenen satırlar pembe, boş ama işaretsiz satırlar normal kalır', async () => {
  const book=workbook([['Sayı',null,'Ekim',null,'Kasım'],[null,null,'A','B','C'],[1,'ÇALIŞAN',1,null,null],[2,'BOYALI',null,null,1],[3,'BOŞ AMA BOYASIZ',0,0,null],[4,'DİĞER AY',null,null,null]]);
  book.Sheets.AdamAy.C4={t:'z',s:{patternType:'solid',fgColor:{theme:3,rgb:'44546A'}}};
  book.Sheets.AdamAy.E6={t:'z',s:{patternType:'solid',fgColor:{rgb:'FFC000'}}};
  const data=SWArgeAdamAy.extract(book,10,XLSX);
  const bytes=await SWArgeAdamAy.make(data,2026,10,ExcelJS);
  const result=new ExcelJS.Workbook(); await result.xlsx.load(bytes);
  const sheet=result.getWorksheet('AdamAy');
  for (let col=1;col<=4;col++) { assert.equal(sheet.getCell(4,col).fill?.fgColor?.argb,'FFFF2F92'); assert.equal(sheet.getCell(4,col).font.color.theme,0); }
  assert.notEqual(sheet.getCell(3,2).fill?.fgColor?.argb,'FFFF2F92');
  assert.notEqual(sheet.getCell(5,2).fill?.fgColor?.argb,'FFFF2F92');
  assert.notEqual(sheet.getCell(6,2).fill?.fgColor?.argb,'FFFF2F92');
  assert.equal(sheet.getCell('C2').fill.fgColor.theme,9);
  assert.equal(sheet.getCell('D2').fill.fgColor.theme,2);
  assert.equal(sheet.getCell(4,3).value,null);
  assert.equal(sheet.getCell(5,3).value,0);
});
