import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculatePayrollVoucher } from '../src/arge-payroll-calculation.mjs';

const example = () => ({year: 2026, month: 10, personnel: [{name: 'Örnek Personel', code: '335.01.001', net: 20000}], projects: [{code: '750.15', wages: 5000, employerPremium: 1000, incentive: 500}], totalWages: 30000, totalEmployerPremium: 4000, incomeTax: 3000, researchIncomeTax: 1000, stampTax: 200, sgk5510: {incentive5510: 100, premium: 1200, unemployment: 100}, sgk5746: {incentive5510: 200, incentive5746: 500, premium: 3000, unemployment: 300}, sgdpPremium: 700, pensionDeduction: 100});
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

test('taslak XML dönemi ve satırları içerir, açıklamaları güvenle kodlar', async () => {
  const { createPayrollDraftXml } = await import('../src/arge-payroll-calculation.mjs');
  const { DOMParser } = await import('@xmldom/xmldom');
  const input = example(); input.personnel[0].name = 'Örnek & Personel';
  const xml = createPayrollDraftXml(calculatePayrollVoucher(input));
  const document = new DOMParser({ onError: level => { if (level !== 'warning') throw Error('Hatalı XML'); } }).parseFromString(xml, 'application/xml');
  assert.equal(document.getElementsByTagName('DATE')[0].textContent, '31.10.2026');
  assert.match(xml, /Örnek &amp; Personel/);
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
