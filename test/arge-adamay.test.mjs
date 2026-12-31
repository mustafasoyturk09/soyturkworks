import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createRequire} from 'node:module';
const context = {Buffer, Blob, process, console, require:createRequire(import.meta.url), setTimeout, clearTimeout, setImmediate, clearImmediate, TextEncoder, TextDecoder, Uint8Array, ArrayBuffer};
const {DOMParser, XMLSerializer} = createRequire(import.meta.url)('@xmldom/xmldom');
context.global = context; vm.createContext(context);
for (const file of ['vendor/xlsx.full.min.js','vendor/exceljs.min.js','vendor/jszip.min.js','src/arge-adamay.js']) vm.runInContext(fs.readFileSync(file,'utf8'),context);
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
test('hizmet listesindeki ad, soyad ve kazançlar okunup proje ile eşleştirilir', () => {
  const item = (str, x, y = 100) => ({str, transform:[1, 0, 0, 1, x, y]});
  const pages = [[item('12345678901',51), item('Örnek',100), item('Çiftçi',156), item('12.345,67',296), item('100,03',368)]];
  const people = SWArgeAdamAy.extractServicePeople(pages);
  assert.equal(people[0].first,'Örnek');
  assert.equal(people[0].last,'Çiftçi');
  assert.equal(people[0].amount,12445.70);
  const matched = SWArgeAdamAy.matchPeople(people,{people:[{name:'ÖRNEK ÇİFTÇİ',values:[1]}]});
  assert.equal(matched[0].project.values[0],1);
  assert.equal(SWArgeAdamAy.matchPeople(people,{people:[]})[0].project,null);
});
test('soyadı değişikliği olası isimleri kesin eşleşme saymadan gösterir', () => {
  const service=[{first:'ÖRNEK İKİ ADLI',last:'YENİ',amount:100}];
  const result=SWArgeAdamAy.matchPeople(service,{people:[{name:'ÖRNEK İKİ ADLI ESKİ',values:[1]}]});
  assert.equal(result[0].project,null);
  assert.equal(result[0].candidates.length,1);
  assert.equal(result[0].candidates[0].name,'ÖRNEK İKİ ADLI ESKİ');
});

test('değişen dağıtımda eski hesaplama zinciri kaldırılır ve formüller korunur', async () => {
  const source=new ExcelJS.Workbook(), sheet=source.addWorksheet('Dağıtım');
  sheet.getCell('A1').value=2;
  sheet.getCell('B1').value={formula:'A1*2',result:4};
  const zip=await context.JSZip.loadAsync(await source.xlsx.writeBuffer());
  const rels=await zip.file('xl/_rels/workbook.xml.rels').async('string');
  zip.file('xl/_rels/workbook.xml.rels',rels.replace('</Relationships>','<Relationship Id="rIdCalcChain" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/calcChain" Target="calcChain.xml"/></Relationships>'));
  const types=await zip.file('[Content_Types].xml').async('string');
  zip.file('[Content_Types].xml',types.replace('</Types>','<Override PartName="/xl/calcChain.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.calcChain+xml"/></Types>'));
  zip.file('xl/calcChain.xml','<?xml version="1.0"?><calcChain xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><c r="B1" i="1"/></calcChain>');
  const input=await zip.generateAsync({type:'arraybuffer'});
  const output=await SWArgeAdamAy.writeDistribution(new Blob([input]),{sheetName:'Dağıtım',changes:new Map([['A1',{value:3}]])},context.JSZip,DOMParser,XMLSerializer);
  const result=await context.JSZip.loadAsync(await output.arrayBuffer());
  assert.equal(result.file('xl/calcChain.xml'),null);
  assert.doesNotMatch(await result.file('xl/_rels/workbook.xml.rels').async('string'),/calcChain/);
  assert.doesNotMatch(await result.file('[Content_Types].xml').async('string'),/calcChain/);
  assert.match(await result.file('xl/workbook.xml').async('string'),/fullCalcOnLoad="1"/);
  const read=new ExcelJS.Workbook(); await read.xlsx.load(await output.arrayBuffer());
  assert.equal(read.getWorksheet('Dağıtım').getCell('A1').value,3);
  assert.equal(read.getWorksheet('Dağıtım').getCell('B1').value.formula,'A1*2');
});

test('dağıtım Excel biçimini, diğer ayı ve korunan satırı korur', async () => {
  const source=new ExcelJS.Workbook(), sheet=source.addWorksheet('Dağıtım');
  for(const [cell,value] of Object.entries({A1:'EKİM/2026 DÖNEMİ',I1:'KASIM/2026',A2:'ADI',B2:'SOYADI',C2:'MESAİ KAZANÇLARI',D2:'PARGEM18 - Proje',A3:'ÖRNEK İKİ',B3:'YENİ',A4:'GÜNGÖR',B4:'YILMAZ',C4:100,A5:'AYRILAN',B5:'KİŞİ',C5:20,D5:20,A6:'FATİH',B6:'ÇİFTCİ',C6:50,C8:'TOPLAM ADAM/AY',C10:'TOPLAM',I3:'DOKUNMA'})) sheet.getCell(cell).value=value;
  for(const [cell,formula] of Object.entries({D4:'C4',D6:'C6',D10:'SUM(D3:D7)',D11:'D10-D4-D6',D12:'D11*23.75/100',D13:'D11*0.09875'})) sheet.getCell(cell).value={formula,result:cell==='D4'?100:cell==='D6'?50:0};
  const bytes=await source.xlsx.writeBuffer(), book=XLSX.read(bytes,{type:'buffer'});
  const service=[{first:'ÖRNEK İKİ',last:'YENİ',amount:200},{first:'YENİ',last:'KİŞİ',amount:100}];
  const adamay={titles:['PARGEM18 - Proje'],people:[{name:'ÖRNEK İKİ ESKİ',values:[1]},{name:'YENİ KİŞİ',values:[1]}]};
  const plan=SWArgeAdamAy.planDistribution(book,2026,10,service,adamay,XLSX);
  assert.equal(plan.warnings.length,1); assert.equal(plan.incentive,29.625);
  const output=await SWArgeAdamAy.writeDistribution(new Blob([bytes]),plan,context.JSZip,DOMParser,XMLSerializer);
  const result=XLSX.read(await output.arrayBuffer(),{type:'array'}).Sheets.Dağıtım;
  assert.equal(result.I3.v,'DOKUNMA');
  assert.deepEqual([3,4,5,6].map(row=>result['A'+row].v),['FATİH','GÜNGÖR','ÖRNEK İKİ','YENİ']);
  assert.equal(result.C3.v,50); assert.equal(result.D3.f,'C3'); assert.equal(result.C4.v,100); assert.equal(result.D4.f,'C4');
  assert.equal(result.C6.v,100); assert.equal(result.D10.v,450); assert.equal(result.D11.v,300); assert.equal(result.D11.f,'D10-D3-D4'); assert.equal(result.D13.v,29.625);
  book.Sheets.Dağıtım.A6.v='BAŞKA';
  assert.throws(()=>SWArgeAdamAy.planDistribution(book,2026,10,service,adamay,XLSX), /beklenmeyen personel/);
});

test('personel sayısına göre toplam taşınır, renkler kişiye ve tutara bağlı kalır', async () => {
  const source=new ExcelJS.Workbook(), sheet=source.addWorksheet('Dağıtım');
  for(const [cell,value] of Object.entries({A1:'EKİM/2026',I1:'KASIM/2026',A2:'ADI',B2:'SOYADI',C2:'MESAİ KAZANÇLARI',D2:'PARGEM18',A3:'FATİH',B3:'ÇİFTCİ',A4:'GÜNGÖR',B4:'YILMAZ',C5:'TOPLAM ADAM/AY',C9:'TOPLAM',I5:'DİĞER AY'})) sheet.getCell(cell).value=value;
  sheet.getCell('A3').font={color:{argb:'FFFF0000'}};sheet.getCell('B3').font={color:{argb:'FFFF0000'}};
  sheet.getCell('A3').note='Eski açıklama';sheet.getCell('I5').note='Diğer ay açıklaması';
  for(const cell of ['D3','D4']) sheet.getCell(cell).border={top:{style:'thick'},bottom:{style:'thick'},left:{style:'thick'},right:{style:'thick'}};
  for(const [cell,formula] of Object.entries({D9:'SUM(D3:D4)',D10:'D9-D3-D4',D11:'D10*23.75/100',D12:'D10*0.09875'})) sheet.getCell(cell).value={formula,result:0};
  const bytes=await source.xlsx.writeBuffer(), book=XLSX.read(bytes,{type:'buffer'});
  const service=[{first:'FATİH',last:'SARIYILDIZ',amount:200},{first:'ÜMİT',last:'KALKAN',amount:0},{first:'HABİBE MÜYESSER',last:'DİNÇER',amount:100}];
  const adamay={titles:['PARGEM18'],people:[{name:'FATİH SARIYILDIZ',values:[1]},{name:'ÜMİT KALKAN',values:[0]},{name:'HABİBE MÜYESSER ÇAKIROĞLU',values:[1]},{name:'FATİH ÇİFTCİ',values:[1]},{name:'GÜNGÖR YILMAZ',values:[1]}]};
  const sgdp=[{first:'GÜNGÖR',last:'YILMAZ',amount:80}];
  const payroll={FATIHCIFTCI:628056.75,GUNGORYILMAZ:103547.02};
  const plan=SWArgeAdamAy.planDistribution(book,2026,10,service,adamay,XLSX,sgdp,payroll);
  assert.deepEqual(Array.from(plan.warnings),[]);assert.equal(plan.incentive,29.625);
  assert.throws(()=>SWArgeAdamAy.planDistribution(book,2026,10,service,adamay,XLSX,[]),/SGDP/);
  const output=await SWArgeAdamAy.writeDistribution(new Blob([bytes]),plan,context.JSZip,DOMParser,XMLSerializer);
  const result=new ExcelJS.Workbook(); await result.xlsx.load(await output.arrayBuffer());const s=result.getWorksheet('Dağıtım');
  assert.equal(s.getCell('B3').value,'ÇİFTCİ');assert.equal(s.getCell('A3').font.color.argb,'FF000000');
  assert.equal(s.getCell('B4').value,'SARIYILDIZ');assert.equal(s.getCell('A4').font.color.argb,'FF000000');
  assert.equal(s.getCell('A6').value,'HABİBE MÜYESSER');assert.equal(s.getCell('B6').value,'DİNÇER');assert.equal(s.getCell('C6').value,100);
  assert.equal(s.getCell('C3').value,628056.75);assert.equal(s.getCell('D3').value.formula,'C3*1');assert.equal(s.getCell('C5').value,103547.02);assert.equal(s.getCell('D5').value.result,103547.02);
  assert.equal(s.getCell('A8').value,null);
  assert.equal(s.getCell('D4').font.color.argb,'FF000000');assert.equal(s.getCell('D4').font.bold,true);
  assert.equal(s.getCell('C7').value,'TOPLAM ADAM/AY');assert.equal(s.getCell('A8').value,null);
  assert.equal(s.getCell('D10').value.formula,'D9-D3-D5');assert.equal(s.getCell('I5').value,'DİĞER AY');
  assert.equal(s.getCell('A3').note,undefined);assert.equal(s.getCell('I5').note,'Diğer ay açıklaması');
  assert.equal(s.getCell('D4').border.top.style,'thin');assert.equal(s.getCell('D4').border.bottom.style,'thin');assert.equal(s.getCell('D4').border.left.style,'thick');assert.equal(s.getCell('D4').border.right.style,'thick');
  assert.equal(s.getCell('D3').border.top.style,'thick');assert.equal(s.getCell('D6').border.bottom.style,'thick');
});

test('MuhSGK çalışan sayısı doğru sütundan okunur ve seçilen ayın hücresine yazılır', () => {
  const item=(str,x,y,width=20)=>({str,transform:[1,0,0,1,x,y],width});
  const items=[item('2026',465,844),item('Ekim',465,830),item('Toplam',105,213,30),item('Çalışan',104,203,31),item('Sayısı',107,193,25),item('1. Ay - Diğer',32,171,50),item('41',115,167,10),item('0',165,167,5),item('72',215,167,10)];
  const count=SWArgeAdamAy.extractDeclarationCount(items,2026,10);
  assert.equal(count,41);
  assert.throws(()=>SWArgeAdamAy.extractDeclarationCount(items,2026,11),/dönemi/);
  const sheet=XLSX.utils.aoa_to_sheet([['EKİM 2026 DÖNEMİ A.Ş.'],['TOPLAM KİŞİ SAYISI',12],['KASIM 2026 DÖNEMİ A.Ş.'],['TOPLAM KİŞİ SAYISI',14]]);
  const plan={sheetName:'Dağılım',changes:new Map()};
  SWArgeAdamAy.planEmployeeCount({Sheets:{'Dağılım':sheet}},plan,2026,10,count,XLSX);
  assert.equal(plan.changes.get('B2').value,41);
  assert.equal(plan.changes.has('B4'),false);
});

test('Adam/Ay olmadan kişi sayısı ve çizgiler düzenlenirken hücreler ve diğer ay korunur', async () => {
  const source=new ExcelJS.Workbook(), sheet=source.addWorksheet('Dağıtım');
  for(const [cell,value] of Object.entries({A1:'EKİM/2026',A2:'ADI',B2:'SOYADI',C2:'MESAİ KAZANÇLARI',D2:'PARGEM18',A3:'ÖRNEK',B3:'KİŞİ',C3:100,A4:'DİĞER',B4:'KİŞİ',C4:50,C5:'TOPLAM ADAM/AY',A8:'EKİM 2026 DÖNEMİ A.Ş.',A9:'TOPLAM KİŞİ SAYISI',I1:'KASIM/2026',I2:'ADI',J2:'SOYADI',K2:'MESAİ KAZANÇLARI',L2:'PARGEM18',L3:77})) sheet.getCell(cell).value=value;
  sheet.getCell('D3').value={formula:'C3',result:100};sheet.getCell('D4').value=50;
  for(const address of ['D3','D4']) sheet.getCell(address).border={left:{style:'thick'},right:{style:'thick'},top:{style:'thick'},bottom:{style:'thick'}};
  const bytes=await source.xlsx.writeBuffer(), book=XLSX.read(bytes,{type:'buffer'});
  const plan=SWArgeAdamAy.planCountAndBorders(book,2026,10,41,XLSX);
  const output=await SWArgeAdamAy.writeDistribution(new Blob([bytes]),plan,context.JSZip,DOMParser,XMLSerializer);
  const result=new ExcelJS.Workbook();await result.xlsx.load(await output.arrayBuffer());const s=result.getWorksheet('Dağıtım');
  assert.equal(s.getCell('B9').value,41);assert.equal(s.getCell('D3').value.formula,'C3');assert.equal(s.getCell('D4').value,50);
  assert.equal(s.getCell('D3').border.top.style,'thick');assert.equal(s.getCell('D3').border.bottom.style,'thin');assert.equal(s.getCell('D4').border.top.style,'thin');assert.equal(s.getCell('D4').border.bottom.style,'thick');assert.equal(s.getCell('D4').border.left.style,'thick');assert.equal(s.getCell('L3').value,77);
  assert.throws(()=>SWArgeAdamAy.planCountAndBorders(book,2026,11,41,XLSX),/sonu|kişi sayısı/);
});


test('tahakkuk listesinden dönem ve özel kişi tutarları doğrulanır', () => {
  const rows=[['Adı','Soyadı','Mesai Kazançları Toplamı (Brüt)','Ödemeler Toplamı','Dönem Ayı','Dönem Yılı'],['Güngör','Yılmaz',103547.02,110000,'Ekim',2026],['Fatih','Çiftci',100,1256113.5,'Ekim',2026]];
  const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,XLSX.utils.aoa_to_sheet(rows),'Tahakkuk');
  const result=SWArgeAdamAy.extractPayroll(book,2026,10,XLSX);
  assert.equal(result.GUNGORYILMAZ,103547.02); assert.equal(result.FATIHCIFTCI,628056.75);
  assert.throws(()=>SWArgeAdamAy.extractPayroll(book,2026,11,XLSX),/dönem/);
});

test('proje adam/ay değerleri doğru gider satırlarına aktarılır ve formüllerin sonuçları yenilenir', async () => {
  const source=new ExcelJS.Workbook(), sheet=source.addWorksheet('Dağıtım');
  const values={A1:'EKİM 2026 DÖNEMİ A.Ş.',A2:'TOPLAM KİŞİ SAYISI',B2:20,A3:'ELEKTRİK',B3:4100,A4:'EKİM AİDAT',B4:8200,A5:'KİRA TUTARI',B5:12300,A6:'YEMEK TUTARI',B6:16400,A7:'KİŞİ BAŞI YEMEK',A8:'KİŞİ BAŞI KİRA',A9:'KİŞİ BAŞI AİDAT',A10:'KİŞİ BAŞI ELEKTRİK',A11:'EKİM PROJE ADAM GÜNLERİ',A12:'PARGEM18 proje',A13:'9230039 proje',B14:'740 Hesap Kalanı',I1:'KASIM 2026 DÖNEMİ A.Ş.',I2:'TOPLAM KİŞİ SAYISI',J2:99};
  for(const [address,value] of Object.entries(values)) sheet.getCell(address).value=value;
  for(const [address,formula] of Object.entries({B7:'B6/B2',B8:'B5/B2',B9:'B4/B2',B10:'B3/B2',C12:'B8*B12',D12:'B9*B12',E12:'B10*B12',F12:'B7*B12',C13:'B8*B13',D13:'B9*B13',E13:'B10*B13',F13:'B7*B13',C14:'B5-(C12+C13)',D14:'B4-(D12+D13)',E14:'B3-(E12+E13)',F14:'B6-(F12+F13)'})) sheet.getCell(address).value={formula,result:0};
  const bytes=await source.xlsx.writeBuffer(), book=XLSX.read(bytes,{type:'buffer'});
  const plan={sheetName:'Dağıtım',changes:new Map([['B2',{value:41}],['D20',{value:8}],['E20',{value:11.5}]]),expenseProjects:[{id:'9230039',total:'D20'},{id:'PARGEM18',total:'E20'}]};
  SWArgeAdamAy.planProjectExpenses(book,plan,2026,10,XLSX);
  assert.equal(plan.changes.get('B12').value,11.5);assert.equal(plan.changes.get('B13').value,8);
  assert.equal(plan.changes.get('C12').value,3450);assert.equal(plan.changes.get('D13').value,1600);
  assert.equal(plan.changes.get('E12').value,1150);assert.equal(plan.changes.get('F13').value,3200);
  assert.equal(plan.changes.get('C14').value,6450);assert.equal(plan.changes.has('J2'),false);
  const output=await SWArgeAdamAy.writeDistribution(new Blob([bytes]),plan,context.JSZip,DOMParser,XMLSerializer);
  const result=new ExcelJS.Workbook();await result.xlsx.load(await output.arrayBuffer());const s=result.getWorksheet('Dağıtım');
  assert.equal(s.getCell('C12').value.formula,'B8*B12');assert.equal(s.getCell('C12').value.result,3450);assert.equal(s.getCell('J2').value,99);
  book.Sheets['Dağıtım'].C12.f='B9*B12';assert.throws(()=>SWArgeAdamAy.planProjectExpenses(book,plan,2026,10,XLSX),/gider formülü/);
  book.Sheets['Dağıtım'].C12.f='B8*B12';book.Sheets['Dağıtım'].A12.v='PARGEM99';assert.throws(()=>SWArgeAdamAy.planProjectExpenses(book,plan,2026,10,XLSX),/eşleşmiyor/);
});
