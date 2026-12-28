import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';

test('indirilen işlenmiş dağılımda personel satırları 16 yüksekliğindedir', async () => {
 const require=createRequire(import.meta.url);
 const context={Buffer,Blob,process,console,require,setTimeout,clearTimeout,setImmediate,clearImmediate,TextEncoder,TextDecoder,Uint8Array,ArrayBuffer,DOMParser:require('@xmldom/xmldom').DOMParser,say(){}};
 context.global=context; context.window=context; vm.createContext(context);
 for (const file of ['vendor/xlsx.full.min.js','vendor/exceljs.min.js','vendor/jszip.min.js']) vm.runInContext(readFileSync(file,'utf8'),context);
 const source=readFileSync('src/arge.js','utf8');
 vm.runInContext(source.slice(source.indexOf('  async function formatSalaryCells(blob)'),source.indexOf('  async function addFiles(type, files)')),context);
 const book=new context.ExcelJS.Workbook();
 for (const name of ['Birinci','İkinci']) {
  const sheet=book.addWorksheet(name);
  sheet.getCell('A1').value='ADI'; sheet.getCell('B1').value='SOYADI'; sheet.getCell('C1').value='KAZANÇ'; sheet.getRow(1).height=23;
  sheet.getCell('A2').value='ÜMİT'; sheet.getCell('B2').value='KALKAN'; sheet.getCell('C2').value=100; sheet.getRow(2).height=21;
  sheet.getCell('C3').value='TOPLAM ADAM/AY'; sheet.getRow(3).height=19;
 }
 const bytes=await book.xlsx.writeBuffer();
 const result=await context.currentBlob({id:'derived',type:'dagilim',derivedFrom:'source'},{blob:new Blob([bytes])});
 const output=new context.ExcelJS.Workbook(); await output.xlsx.load(await result.arrayBuffer());
 for (const sheet of output.worksheets) {
  assert.equal(sheet.getRow(1).height,23);
  assert.equal(sheet.getRow(2).height,16);
  assert.equal(sheet.getRow(3).height,19);
  assert.equal(sheet.getCell('A2').value,'ÜMİT');
 }
});
