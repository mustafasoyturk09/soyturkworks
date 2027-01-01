import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePayrollVoucher, matchPayrollPersonnelCodes, mergePayrollPersonnelCodes, payrollAccountName, payrollPersonnelWarnings } from '../src/arge-payroll-calculation.mjs';

test('doğrulanmış cari kodları aktarır, çakışmaları korur ve geçersiz dosyayı reddeder', () => {
  const existing = {'Örnek Kişi': '335.02.001'};
  const result = mergePayrollPersonnelCodes(existing, [
    {name: 'Yeni Kişi', code: '335.02.002'},
    {name: 'Örnek Kişi', code: '335.02.003'},
    {name: 'ÖRNEK  KİŞİ', code: '335.02.001'},
    {name: 'Başka Kişi', code: '335.02.001'}
  ]);
  assert.equal(result.codes['Yeni Kişi'], '335.02.002');
  assert.equal(result.codes['Örnek Kişi'], '335.02.001');
  assert.equal(result.added, 1);
  assert.equal(result.skipped, 2);
  assert.throws(() => mergePayrollPersonnelCodes(existing, [{name: 'Yanlış Kişi', code: '120.01.001'}]), /geçersiz/);
  assert.deepEqual(existing, {'Örnek Kişi': '335.02.001'});
});

test('335 kodunu tam ada göre doldurur ve yalnızca eşleşmeyen ücret satırını uyarır', () => {
  const people = [
    {name:'İpek Şahin', net:20000}, {name:'İpek Yılmaz', net:30000}, {name:'Sıfır Tutar', net:0}
  ];
  const codes = {'I\u0307PEK   ŞAHİN':'335.02.001'};
  const personnel = matchPayrollPersonnelCodes(people,codes);
  assert.deepEqual(personnel.map(person=>person.code), ['335.02.001','','']);
  const result = calculatePayrollVoucher({...example(),personnel,allowMissingPersonnelCodes:true});
  assert.deepEqual(result.rows.filter(row=>row.personName).map(row=>row.amount), [20000,30000]);
  assert.deepEqual(payrollPersonnelWarnings(result.rows,people,{}), [{type:'missing',name:'İpek Yılmaz'}]);
});

test('belirsiz adları ve başka personele atanmış 335 kodlarını otomatik doldurmaz', () => {
  const people = [
    {name:'İpek Şahin',net:20000}, {name:'Örnek Kişi',net:30000,identityToken:'saved'},
    {name:'Başka Kişi',net:40000}, {name:'Diğer Kişi',net:50000}
  ];
  const codes = {'İpek Şahin':'335.02.001','İPEK ŞAHİN':'335.02.002',
    'Başka Kişi':'335.02.003','Diğer Kişi':'335.02.004','Öteki Kişi':'335.02.004'};
  const personnel = matchPayrollPersonnelCodes(people,codes,{saved:'335.02.003'});
  assert.deepEqual(personnel.map(person=>person.code), ['','335.02.003','','']);
});

const example = () => ({year: 2026, month: 10, personnel: [{name: 'Örnek Personel', code: '335.01.001', net: 20000}], projects: [{code: '750.15', wages: 5000, employerPremium: 1000, incentive: 500}], totalWages: 30000, totalEmployerPremium: 4000, incomeTax: 3000, researchIncomeTax: 1000, stampTax: 200, sgk5510: {incentive5510: 100, premium: 1200, unemployment: 100}, sgk5746: {incentive5510: 200, incentive5746: 500, premium: 3000, unemployment: 300}, sgdpPremium: 700, pensionDeduction: 100});
test('fişteki hesap adları Excel proje başlığından bağımsızdır', () => {
  const input = example();
  Object.assign(input.projects[0], {code:'750.27', title:'Örnek Proje', taxRelief:100});
  const {rows} = calculatePayrollVoucher({...input, allowMissingPersonnelCodes:true});
  for (const row of rows) assert.ok(payrollAccountName(row.code), row.code);
  assert.equal(payrollAccountName('750.27.009'), 'Ar-Ge Vergi İstisnası');
  assert.equal(payrollAccountName('361.01.001'), 'Ödenecek SGK Primleri');
  assert.equal(payrollAccountName('750.42.004'), 'SGK İşveren Payı');
  assert.equal(payrollAccountName('999.99.001'), '');
});

test('seçili dönemde proje dağılımını ve SGK toplamlarını kuruşla hesaplar', () => {
  const result = calculatePayrollVoucher(example());
  const get = (code, side, description) => result.rows.find(r => r.code === code && r.side === side && (!description || r.description === description)).amount;
  assert.equal(get('770.02.001', 'debit'), 25000);
  assert.equal(get('770.02.003', 'debit'), 3000);
  assert.equal(get('361.01.001', 'debit', '5510 teşviki'), 300);
  assert.equal(get('361.01.001', 'credit'), 4200);
  assert.equal(get('361.01.002', 'credit'), 400);
  assert.equal(get('360.02.001', 'credit'), 2000);
  assert.equal(result.complete, false);
});
test('eşleşmeyen veya tekrar eden personel kodlarını ve hatalı tutarları reddeder', () => {
  const input = example(); input.personnel.push({name:'Başka Personel', code:'335.01.001', net:100});
  assert.throws(() => calculatePayrollVoucher(input), /birden fazla/);
  input.personnel.pop(); input.projects[0].wages = 30001;
  assert.throws(() => calculatePayrollVoucher(input), /aşıyor/);
  input.projects[0].wages = 1.5;
  assert.throws(() => calculatePayrollVoucher(input), /kuruş/);
});

test('personel cari kodu eksikken fişi önizler, sıkı hesaplamada eksik kodu reddeder', () => {
  const input = example();
  input.personnel[0].code = '';
  assert.throws(() => calculatePayrollVoucher(input), /geçerli 335/);
  input.allowMissingPersonnelCodes = true;
  const row = calculatePayrollVoucher(input).rows.find(r => r.personName === 'Örnek Personel');
  assert.equal(row.code, '335.01.001');
  assert.equal(row.currentCode, '');
  assert.equal(row.side, 'credit');
});

test('taslak XML dönemi ve satırları içerir, açıklamaları güvenle kodlar', async () => {
  const { createPayrollDraftXml } = await import('../src/arge-payroll-calculation.mjs');
  const { DOMParser } = await import('@xmldom/xmldom');
  const result = calculatePayrollVoucher({...example(), allowMissingPersonnelCodes:true});
  const personnelRow = result.rows.find(row => row.currentCode);
  personnelRow.logoDescription = 'Örnek & Açıklama';
  const xml = createPayrollDraftXml(result);
  const document = new DOMParser({ onError: level => { if (level !== 'warning') throw Error('Hatalı XML'); } }).parseFromString(xml, 'application/xml');
  assert.equal(document.getElementsByTagName('DATE')[0].textContent, '31.10.2026');
  assert.match(xml, /Örnek &amp; Açıklama/);
  assert.doesNotMatch(xml, /750\.15\.009/);
});

test('SGK belgesinden ilgili tutarları okur ve yanlış belge türünü reddeder', async () => {
  const { readSgk } = await import('../src/arge-payroll-calculation.mjs');
  const line = (label, value, y) => [{str:label,transform:[1,0,0,1,10,y]}, {str:value,transform:[1,0,0,1,200,y]}];
  const page = [...line('TOPLAM PRİM','1.200,00',100), ...line('İŞSİZLİK TUTARI','100,00',90), ...line('5510 SAYILI KANUNDAN DOĞAN PRİM İNDİRİMİ','50,00',80), ...line('5746 SAYILI KANUNDAN DOĞAN PRİM İNDİRİMİ','25,00',70)];
  assert.deepEqual(readSgk([page],'5746'), {premium:120000, unemployment:10000, incentive5510:5000, incentive5746:2500});
  assert.throws(()=>readSgk([page],'5510'), /5746/);
  assert.throws(()=>readSgk([page],'sgdp'), /başka/);
  assert.throws(()=>readSgk([[...page,...line('TOPLAM PRİM','2,00',60)]],'5746'), /tek olarak/);
});

test('vergi istisnasını personelin proje oranlarına göre dağıtır ve eşleşmeleri doğrular', async () => {
  const { allocateResearchTax } = await import('../src/arge-payroll-calculation.mjs');
  const projects = [{code:'750.15', title:'9230039 - Proje A'}, {code:'750.19', title:'PARGEM17 - Proje B'}];
  const payroll = {personnel:[{name:'Örnek Kişi', stamp:502.857, income:13506.615, excelRow:3}, {name:'Diğer Kişi', stamp:0, income:0, excelRow:4}]};
  const adamay = {titles:['PARGEM17', '9230039'], people:[{name:'Örnek Kişi',values:[0.5,0.5]}]};
  const result=allocateResearchTax(payroll,projects,adamay);
  assert.deepEqual(result.projects.map(p=>p.taxRelief),[700474,700474]);
  assert.deepEqual(result.lines.map(l=>l.values),[[0.5,0.5],[0,0]]);
  adamay.people[0].values=[1,1];
  assert.throws(()=>allocateResearchTax(payroll,projects,adamay),/geçersiz/);
  adamay.people=[];
  assert.throws(()=>allocateResearchTax(payroll,projects,adamay),/eşleşmedi/);
});

test('genel borç fazlasını sınır ve hesap bakiyesi uygunsa 770 ücretinden düşer', () => {
  const input=example();input.projects[0].taxRelief=100;
  const result=calculatePayrollVoucher(input), a=result.adjustment;
  assert.ok(a.difference>0 && a.applied);
  assert.equal(a.before-a.deducted,a.after);
  assert.equal(result.rows.find(r=>r.code==='750.15.009').amount,100);
  assert.equal(result.rows.find(r=>r.code==='770.02.001').amount,a.after);
  assert.equal(result.rows.reduce((sum,r)=>sum+(r.side==='debit'?r.amount:-r.amount),0),0);
  input.personnel[0].net=100000;
  const credit=calculatePayrollVoucher(input);
  assert.ok(credit.adjustment.difference<0);
  assert.equal(credit.adjustment.deducted,0);
  input.personnel[0].net=20000; input.totalWages=30000000;
  const large=calculatePayrollVoucher(input);
  assert.ok(large.adjustment.difference>20000000);
  assert.equal(large.adjustment.deducted,0);
});

test('iki, üç veya beş projeyi isimleriyle eşleştirir; belirsiz projeyi reddeder', async () => {
  const { allocateResearchTax } = await import('../src/arge-payroll-calculation.mjs');
  for (const count of [2,3,5]) {
    const projects=Array.from({length:count},(_,i)=>({code:`750.${i+21}`,title:`Yeni Proje ${String.fromCharCode(65+i)}`}));
    const adamay={titles:projects.map(p=>p.title).reverse(),people:[{name:'Örnek Kişi',values:Array.from({length:count},(_,i)=>i===0?1:0)}]};
    const result=allocateResearchTax({personnel:[{name:'Örnek Kişi',stamp:1,income:9,excelRow:3}]},projects,adamay);
    assert.equal(result.projects.length,count);
    assert.equal(result.projects[count-1].taxRelief,1000);
    adamay.titles[0]=adamay.titles[1];
    assert.throws(()=>allocateResearchTax({personnel:[]},projects,adamay),/eşleşme/);
  }
});

test('Logo sırası ve seçili dönem sonu XML alanları korunur', async () => {
  const { createPayrollDraftXml } = await import('../src/arge-payroll-calculation.mjs');
  const { DOMParser } = await import('@xmldom/xmldom');
  const input=example();input.month=11;input.projects[0].taxRelief=100;
  const result=calculatePayrollVoucher(input);
  assert.deepEqual(result.rows.slice(0,6).map(row=>row.code),['361.01.001','361.01.001','750.15.001','750.15.004','770.02.001','770.02.003']);
  const document=new DOMParser().parseFromString(createPayrollDraftXml(result),'application/xml');
  assert.equal(document.getElementsByTagName('DATE')[0].textContent,'30.11.2026');
  assert.equal(document.getElementsByTagName('NOTES1')[0].textContent,'2026/KASIM ÜCRET TAHAKKUKU');
  assert.deepEqual(Array.from(document.getElementsByTagName('DESCRIPTION')).map(node=>node.textContent), [
    '2026/KASIM ÜCRET TAHAKKUKU - 5510 TEŞVİK',
    '2026/KASIM ÜCRET TAHAKKUKU - 5746 TEŞVİK',
    ...result.rows.slice(2).map(()=>'2026/KASIM ÜCRET TAHAKKUKU')
  ]);
  assert.ok([...Array.from(document.getElementsByTagName('DOC_DATE'))].every(date=>date.textContent==='30.11.2026'));
  result.year=2028;result.month=2;
  assert.match(createPayrollDraftXml(result),/<DATE>29\.02\.2028<\/DATE>/);
});

test('sıfır netli personel ve diğer sıfır satırlar fişe veya XML çıktısına girmez', async () => {
  const { createPayrollDraftXml } = await import('../src/arge-payroll-calculation.mjs');
  const input=example();
  input.personnel.push({name:'Sıfır Personel',code:'',net:0});
  input.pensionDeduction=0;
  const result=calculatePayrollVoucher(input);
  assert.ok(result.rows.every(row=>row.amount>0));
  assert.ok(!result.rows.some(row=>row.description==='Sıfır Personel'));
  result.rows.push({code:'369.01.001',side:'credit',amount:0,description:'Sıfır satır'});
  assert.doesNotMatch(createPayrollDraftXml(result), /Sıfır satır/);
});

test('kimlik sütunu kişiyi ad değişikliğinde tanır ve tekrarlanan kimliği reddeder', async () => {
  const {readPayroll}=await import('../src/arge-payroll-calculation.mjs');
  const headers=['Adı','Soyadı','T.C Kimlik Numarası','Ödemeler Toplamı','SGK İşveren Primi','Gelir Vergisi Ödenecek','Damga Vergisi','BES Kesinti Tutarı','Net Ödeme','AR-GE Gelir Vergisi','AR-GE Damga Vergisi İstisnası','Dönem Ayı','Dönem Yılı'];
  const sheet={'!ref':'A1:M3'};
  const cell=(r,c)=>`${String.fromCharCode(65+c)}${r+1}`;
  headers.forEach((v,c)=>sheet[cell(0,c)]={v});
  const values=['Örnek','Eski','12345678901',1,1,1,1,1,1,1,1,'EKİM',2026];
  values.forEach((v,c)=>sheet[cell(1,c)]={v});
  const api={utils:{decode_range:()=>({s:{r:0,c:0},e:{r:2,c:12}}),encode_cell:({r,c})=>cell(r,c)}};
  const book={SheetNames:['Sheet'],Sheets:{Sheet:sheet}};
  assert.equal(readPayroll(book,2026,10,api).personnel[0].identity,'12345678901');
  sheet.B2.v='Yeni';
  assert.equal(readPayroll(book,2026,10,api).personnel[0].identity,'12345678901');
  values.forEach((v,c)=>sheet[cell(2,c)]={v});sheet.A3.v='Başka';
  assert.throws(()=>readPayroll(book,2026,10,api),/aynı personel kimliği/);
});

test('Logo 335 satırları yalnızca dönemin sıfır olmayan personeliyle yenilenir', async () => {
  const {reconcilePayrollPersonnel,validatePayrollPersonnel}=await import('../src/arge-payroll-calculation.mjs');
  const old=[{code:'770.01',side:'debit',amount:10000},{code:'335.01.001',currentCode:'335.02.001',side:'credit',amount:8000,sourceTransaction:'old'},{code:'335.01.001',currentCode:'335.02.002',side:'credit',amount:2000},{code:'360.01',side:'credit',amount:0}];
  const staff=[{name:'Yeni Soyadı',code:'335.02.001',net:9000},{name:'Yeni Personel',code:'',net:1000},{name:'Sıfır',code:'',net:0}];
  const rows=reconcilePayrollPersonnel(old,staff);
  assert.equal(rows.length,3);assert.equal(rows[1].sourceTransaction,'old');assert.equal(rows[1].amount,9000);
  assert.ok(!rows.some(r=>r.currentCode==='335.02.002'||r.personName==='Sıfır'));
  assert.throws(()=>validatePayrollPersonnel(rows,staff),/cari hesap kodu/);
  rows[2].currentCode='335.02.003';validatePayrollPersonnel(rows,staff);
  rows[2].currentCode='335.02.001';assert.throws(()=>validatePayrollPersonnel(rows,staff),/birbirinden farklı/);
  assert.throws(()=>reconcilePayrollPersonnel([...old,old[1]],staff),/tekrarlı/);
});

test('yalnızca eksik kodları ve kimliği aynı olan değişen isimleri uyarır', async () => {
  const {payrollPersonnelWarnings} = await import('../src/arge-payroll-calculation.mjs');
  const people=[{name:'Ayşe Yeni',identityToken:'a',net:100},{name:'Yeni Personel',identityToken:'b',net:200},{name:'Sıfır Kişi',identityToken:'c',net:0}];
  const rows=[{personName:'Ayşe Yeni',currentCode:'335.02.001'},{personName:'Yeni Personel',currentCode:''}];
  const previous={a:{name:'Ayşe Eski',code:'335.02.001'}};
  assert.deepEqual(payrollPersonnelWarnings(rows,people,previous).map(x=>x.type),['changed','missing']);
  assert.deepEqual(payrollPersonnelWarnings(rows,people,previous,new Set(['a'])).map(x=>x.type),['missing']);
  rows[0].currentCode='335.02.003';rows[1].currentCode='335.02.002';
  assert.deepEqual(payrollPersonnelWarnings(rows,people,previous),[]);
  rows[0].currentCode='335.02.001';previous.a.name='Ayşe Yeni';
  assert.deepEqual(payrollPersonnelWarnings(rows,people,previous),[]);
});
