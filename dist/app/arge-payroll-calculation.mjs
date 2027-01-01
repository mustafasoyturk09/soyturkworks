const personnelNameKey = name => String(name || '').trim().replace(/\s+/g, ' ').normalize('NFC').toLocaleUpperCase('tr-TR');
export const isPersonnelCode = code => typeof code === 'string' && /^335(?:\.\d+)+$/.test(code);

const payrollAccountNames = new Map([
  ['335.01.001', 'Personele Ödenecek Ücretler'],
  ['360.02.001', 'Personel Ücreti Gelir Vergisi Stopajı'],
  ['360.02.002', 'Ücret Damga Vergisi'],
  ['361.01.001', 'Ödenecek SGK Primleri'],
  ['361.01.002', 'Ödenecek SGK İşsizlik Primleri'],
  ['361.01.003', 'Ödenecek Sosyal Güvenlik Destek Primi'],
  ['369.01.001', 'Bireysel Emeklilik Kesintisi'],
  ['602.01.001', '5510 SGK Prim Teşviki'],
  ['770.02.001', 'Genel Yönetim Ücretleri'],
  ['770.02.003', 'SGK Sigorta İşveren Payı']
]);

const projectAccountNames = new Map([
  ['001', 'Proje Ücretleri'],
  ['004', 'SGK İşveren Payı'],
  ['009', 'Ar-Ge Vergi İstisnası'],
  ['010', '5746 SGK Teşviki']
]);

export function payrollAccountName(code) {
  if (payrollAccountNames.has(code)) return payrollAccountNames.get(code);
  const match = /^750\.\d+\.(\d{3})$/.exec(code);
  return match ? projectAccountNames.get(match[1]) || '' : '';
}

function personnelCodeIndex(codes) {
  const byName = new Map(), byCode = new Map();
  for (const [name, code] of Object.entries(codes || {})) {
    const key = personnelNameKey(name);
    if (!key || !isPersonnelCode(code)) continue;
    byName.set(key, byName.has(key) && byName.get(key) !== code ? '' : code);
    byCode.set(code, byCode.has(code) && byCode.get(code) !== key ? '' : key);
  }
  return {byName, byCode};
}

export function matchPayrollPersonnelCodes(personnel, codes, identityCodes = {}) {
  const {byName, byCode} = personnelCodeIndex(codes);
  const matched = personnel.map(person => {
    const saved = person.identityToken && identityCodes[person.identityToken];
    if (isPersonnelCode(saved)) return {saved:true, code:saved};
    const key = personnelNameKey(person.name), code = byName.get(key);
    return {saved:false, code:byCode.get(code) === key ? code : ''};
  });
  const counts = new Map();
  for (const [index, {code}] of matched.entries()) {
    if (code && personnel[index].net) counts.set(code, (counts.get(code) || 0) + 1);
  }
  return personnel.map((person, index) => {
    const {saved, code} = matched[index];
    return {...person, code: saved || counts.get(code) === 1 ? code : ''};
  });
}

// Yalnızca doğrulanmış ad–kod çiftlerini aktar; mevcut veya tekrarlı kodları değiştirme.
export function mergePayrollPersonnelCodes(existing, entries) {
  if (!Array.isArray(entries)) throw new Error('Personel kodları dosyası geçersiz.');
  const codes = Object.assign(Object.create(null), existing);
  const {byName:keys, byCode:used} = personnelCodeIndex(codes);
  let added = 0, skipped = 0;
  for (const entry of entries) {
    const name = typeof entry?.name === 'string' ? entry.name.trim() : '', code = typeof entry?.code === 'string' ? entry.code.trim() : '';
    if (!name || ['__proto__', 'constructor', 'prototype'].includes(name) || !isPersonnelCode(code)) throw new Error('Personel adı veya 335 kodu geçersiz.');
    const key = personnelNameKey(name);
    if ((keys.has(key) && keys.get(key) !== code) || (used.has(code) && used.get(code) !== key)) { skipped++; continue; }
    if (!keys.has(key)) {
      codes[name] = code;
      keys.set(key, code);
      used.set(code, key);
      added++;
    }
  }
  return {codes, added, skipped};
}

// Logo XML yalnızca cari kod içerir; eşleştirme önceden doğrulanmış kodlarla yapılır.
export function reconcilePayrollPersonnel(rows, personnel) {
  const old = new Map();
  for (const row of rows) {
    if (!String(row.code || '').startsWith('335.')) continue;
    if (row.side !== 'credit' || !/^335(?:\.\d+)+$/.test(row.currentCode || '') || old.has(row.currentCode))
      throw new Error('Logo fişindeki 335 satırları belirsiz veya tekrarlı; elle kontrol edin.');
    old.set(row.currentCode, row);
  }
  const added = personnel.filter(person => person.net !== 0).map(person => {
    const previous = old.get(person.code);
    return {...previous, code:'335.01.001', currentCode:person.code || '', personName:person.name,
      accountName:payrollAccountName('335.01.001'), side:'credit', amount:person.net};
  });
  const result = [];
  let inserted = false;
  for (const row of rows) {
    if (String(row.code || '').startsWith('335.')) {
      if (!inserted) { result.push(...added); inserted = true; }
    } else if (row.amount !== 0) result.push(row);
  }
  if (!inserted) result.push(...added);
  return result;
}

// Yalnızca tahakkukta net tutarı olan kişileri uyar; geçmiş ad kimlik üzerinden karşılaştırılır.
export function payrollPersonnelWarnings(rows, personnel, previousNames, confirmedNames = new Set()) {
  const byName = new Map(rows.filter(row => row.personName).map(row => [row.personName, row]));
  const warnings = [];
  for (const person of personnel) {
    if (!person.net) continue;
    const row = byName.get(person.name), code = String(row?.currentCode || '').trim();
    const previous = person.identityToken && previousNames[person.identityToken];
    if (!/^335(?:\.\d+)+$/.test(code)) warnings.push({type:'missing', name:person.name});
    else if (previous?.name && previous.code && personnelNameKey(previous.name) !== personnelNameKey(person.name) && code === previous.code && !confirmedNames.has(person.identityToken))
      warnings.push({type:'changed', name:person.name, previousName:previous.name, code, identityToken:person.identityToken});
  }
  return warnings;
}

export function validatePayrollPersonnel(rows, personnel) {
  const expected = new Map(personnel.filter(p => p.net !== 0).map(p => [p.name, p.net]));
  const names = new Set(), codes = new Set();
  for (const row of rows.filter(r => r.personName || String(r.code || '').startsWith('335.'))) {
    if (!row.personName || !expected.has(row.personName) || names.has(row.personName) || row.code !== '335.01.001' || row.side !== 'credit' || row.amount !== expected.get(row.personName))
      throw new Error('335 personel satırlarını seçili dönemin tahakkuk listesine göre kontrol edin ve fişi güncelleyin.');
    names.add(row.personName);
    if (!/^335(?:\.\d+)+$/.test(row.currentCode || '')) throw new Error(row.personName + ' için geçerli cari hesap kodu girin.');
    if (codes.has(row.currentCode)) throw new Error('Personel cari hesap kodları birbirinden farklı olmalı.');
    codes.add(row.currentCode);
  }
  if (names.size !== expected.size) throw new Error('Tahakkuk listesindeki personel satırı eksik; fişi güncelleyin.');
}

// Tüm para değerleri kuruş cinsinden tam sayıdır; belge okuma ve eşleştirme ayrı yapılır.
export function calculatePayrollVoucher(input) {
  const fail = message => { throw new Error(message); };
  const money = (value, name) => {
    if (!Number.isSafeInteger(value) || value < 0) fail(`${name} geçerli bir kuruş tutarı olmalı.`);
    return value;
  };
  const add = (values, name) => {
    const result = values.reduce((sum, value) => sum + money(value, name), 0);
    if (!Number.isSafeInteger(result)) fail(`${name} toplamı çok büyük.`);
    return result;
  };
  if (!Number.isInteger(input?.year) || input.year < 2000 || input.year > 2100 || !Number.isInteger(input.month) || input.month < 1 || input.month > 12) fail('Geçerli bir dönem seçilmeli.');
  if (!Array.isArray(input.projects) || !input.projects.length) fail('Proje dağılımları bulunamadı.');
  if (!Array.isArray(input.personnel) || !input.personnel.length) fail('Personel listesi bulunamadı.');
  const rows = [], codes = new Set(), projectCodes = new Set();
  const row = (code, side, amount, description) => rows.push({ code, side, amount: money(amount, code), description });
  for (const person of input.personnel) {
    const name = String(person.name || '').trim(), code = String(person.code || '').trim();
    money(person.net, name || 'Personel');
    if (person.net === 0) continue;
    if (!name || (!input.allowMissingPersonnelCodes && !/^335(?:\.\d+)+$/.test(code))) fail('Her personel için ad ve geçerli 335 hesap kodu gerekli.');
    if (!input.allowMissingPersonnelCodes && codes.has(code)) fail('Bir 335 hesap kodu birden fazla personele atanamaz.');
    codes.add(code);
    if (input.allowMissingPersonnelCodes) {
      row('335.01.001', 'credit', person.net, name);
      Object.assign(rows[rows.length - 1], { currentCode: code, personName: name, accountName: payrollAccountName('335.01.001') });
    } else row(code, 'credit', person.net, name);
  }
  for (const project of input.projects) {
    const code = String(project.code || '').trim();
    if (!/^750\.\d+$/.test(code) || projectCodes.has(code)) fail('Proje hesap kodları geçerli ve benzersiz olmalı.');
    projectCodes.add(code);
    row(`${code}.001`, 'debit', project.wages, 'Proje ücretleri');
    row(`${code}.004`, 'debit', project.employerPremium, 'İşveren payı');
    if (project.taxRelief !== undefined) row(`${code}.009`, 'credit', project.taxRelief, 'Ar-Ge vergi istisnası');
    row(`${code}.010`, 'credit', project.incentive, '5746 SGK teşviki');
  }
  const remainingWages = money(input.totalWages, 'Ödemeler toplamı') - add(input.projects.map(p => p.wages), 'Proje ücretleri');
  const remainingPremium = money(input.totalEmployerPremium, 'SGK işveren primi') - add(input.projects.map(p => p.employerPremium), 'Proje işveren payı');
  const incomeTax = money(input.incomeTax, 'Gelir vergisi') - money(input.researchIncomeTax, 'Ar-Ge gelir vergisi');
  if (remainingWages < 0 || remainingPremium < 0 || incomeTax < 0) fail('Dağıtılan tutarlar kaynak toplamını aşıyor.');
  const incentive5510 = add([input.sgk5510.incentive5510, input.sgk5746.incentive5510], '5510 teşviki');
  row('361.01.001', 'debit', incentive5510, '5510 teşviki');
  row('361.01.001', 'debit', input.sgk5746.incentive5746, '5746 teşviki');
  row('770.02.001', 'debit', remainingWages, 'Genel yönetim ücretleri');
  row('770.02.003', 'debit', remainingPremium, 'Genel yönetim işveren primi');
  row('360.02.001', 'credit', incomeTax, 'Gelir vergisi');
  row('360.02.002', 'credit', input.stampTax, 'Damga vergisi');
  row('361.01.001', 'credit', add([input.sgk5510.premium, input.sgk5746.premium], 'SGK primi'), 'Ödenecek SGK primleri');
  row('361.01.002', 'credit', add([input.sgk5510.unemployment, input.sgk5746.unemployment], 'İşsizlik primi'), 'İşsizlik primi');
  row('361.01.003', 'credit', input.sgdpPremium, 'SGDP primi');
  row('369.01.001', 'credit', input.pensionDeduction, 'BES kesintisi');
  row('602.01.001', 'credit', incentive5510, '5510 teşviki');
  let adjustment = null;
  if (input.projects.every(project => project.taxRelief !== undefined)) {
    const debit = add(rows.filter(r => r.side === 'debit').map(r => r.amount), 'Borç');
    const credit = add(rows.filter(r => r.side === 'credit').map(r => r.amount), 'Alacak');
    const difference = debit - credit;
    const wageRow = rows.find(r => r.code === '770.02.001' && r.side === 'debit');
    const applied = difference > 0 && difference <= 20000000 && difference <= wageRow.amount;
    adjustment = { before: wageRow.amount, difference, deducted: applied ? difference : 0, after: applied ? wageRow.amount - difference : wageRow.amount, applied };
    if (applied) wageRow.amount = adjustment.after;
  }
  const rank = r => r.side === 'debit' && r.code === '361.01.001' ? 0 : r.side === 'debit' && r.code.startsWith('750.') ? 1 : r.side === 'debit' && r.code.startsWith('770.') ? 2 : r.code.startsWith('335.') ? 3 : r.code.startsWith('750.') ? 5 : 4;
  rows.sort((a,b) => rank(a)-rank(b));
  return { year: input.year, month: input.month, rows: rows.filter(row => row.amount !== 0), adjustment, complete: false };
}

const months = ['OCAK','ŞUBAT','MART','NİSAN','MAYIS','HAZİRAN','TEMMUZ','AĞUSTOS','EYLÜL','EKİM','KASIM','ARALIK'];

export function payrollPostingDescription(year, month, row) {
  const period = `${year}/${months[month - 1]} ÜCRET TAHAKKUKU`;
  if (row.code === '361.01.001' && row.side === 'debit') {
    if (row.description === '5510 teşviki') return `${period} - 5510 TEŞVİK`;
    if (row.description === '5746 teşviki') return `${period} - 5746 TEŞVİK`;
  }
  return period;
}
const key = value => String(value ?? '').trim().toLocaleUpperCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]/g,'');
const cents = (value, label) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) throw Error(`${label} tutarı okunamadı.`);
  const n = Math.round((value + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(n)) throw Error(`${label} tutarı çok büyük.`);
  return n;
};
export function readPayroll(book, year, month, XLSX) {
  const needed = ['ADI','SOYADI','ODEMELERTOPLAMI','SGKISVERENPRIMI','GELIRVERGISIODENECEK','DAMGAVERGISI','BESKESINTITUTARI','NETODEME','ARGEGELIRVERGISI','ARGEDAMGAVERGISIISTISNASI','DONEMAYI','DONEMYILI'];
  const identityColumn='TCKIMLIKNUMARASI';
  const found=[];
  for (const name of book.SheetNames) {
    const sheet=book.Sheets[name], range=XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
    for(let r=range.s.r;r<=Math.min(range.e.r,30);r++) {
      const cols={}; for(let c=range.s.c;c<=range.e.c;c++) {const k=key(sheet[XLSX.utils.encode_cell({r,c})]?.v);if(needed.includes(k)||k===identityColumn){if(k in cols) throw Error('Tahakkuk listesinde tekrarlanan sütun var.');cols[k]=c;}}
      if(needed.every(k=>k in cols)) found.push({sheet,range,r,cols});
    }
  }
  if(found.length!==1) throw Error('Personel tahakkuk listesinin sütunları tek olarak bulunamadı.');
  const {sheet,range,r,cols}=found[0], people=[], names=new Set(), identities=new Set();
  const totals={totalWages:0,totalEmployerPremium:0,incomeTax:0,stampTax:0,pensionDeduction:0,researchIncomeTax:0};
  const fields={totalWages:'ODEMELERTOPLAMI',totalEmployerPremium:'SGKISVERENPRIMI',incomeTax:'GELIRVERGISIODENECEK',stampTax:'DAMGAVERGISI',pensionDeduction:'BESKESINTITUTARI',researchIncomeTax:'ARGEGELIRVERGISI'};
  for(let row=r+1;row<=range.e.r;row++) {
    const get=k=>sheet[XLSX.utils.encode_cell({r:row,c:cols[k]})]?.v;
    const first=String(get('ADI')??'').trim(),last=String(get('SOYADI')??'').trim();
    if(!first&&!last) continue;
    if(!first||!last) throw Error('Tahakkuk listesinde eksik personel adı var.');
    const id=key(first+' '+last);if(names.has(id)) throw Error('Tahakkuk listesinde aynı adlı personel birden fazla kez var.');names.add(id);
    const period=key(get('DONEMAYI'));if(Number(get('DONEMYILI'))!==year || (period!==key(months[month-1]) && Number(period)!==month)) throw Error('Personel tahakkuk listesindeki dönem seçilen dönemle uyuşmuyor.');
    const stamp = get('ARGEDAMGAVERGISIISTISNASI'), income = get('ARGEGELIRVERGISI');
    if ([stamp,income].some(v => typeof v !== 'number' || !Number.isFinite(v) || v < 0)) throw Error('Ar-Ge vergi tutarı okunamadı.');
    const identity=identityColumn in cols ? String(get(identityColumn) ?? '').trim() : '';
    if(identity && !/^\d{11}$/.test(identity)) throw Error('Personel kimlik numarası okunamadı.');
    if(identity && identities.has(identity)) throw Error('Tahakkuk listesinde aynı personel kimliği birden fazla kez var.');
    if(identity) identities.add(identity);
    people.push({name:first+' '+last,identity,net:cents(get('NETODEME'),'Net ödeme'),stamp,income,excelRow:row+1});
    for(const [field,col] of Object.entries(fields)) totals[field]+=cents(get(col),col);
  }
  if(!people.length) throw Error('Tahakkuk listesinde personel bulunamadı.');
  return {...totals,personnel:people, sheetName:book.SheetNames.find(name => book.Sheets[name] === sheet), headerRow:r+1, stampColumn:cols.ARGEDAMGAVERGISIISTISNASI+1, incomeColumn:cols.ARGEGELIRVERGISI+1};
}
export function readProjects(book,year,month,XLSX) {
  const matches=[];const wanted=key(months[month-1]+year);
  for(const name of book.SheetNames){const sheet=book.Sheets[name],range=XLSX.utils.decode_range(sheet['!ref']||'A1:A1');
    for(let r=range.s.r;r<=Math.min(range.e.r,100);r++)for(let c=range.s.c;c<=range.e.c;c++){
      const value=key(sheet[XLSX.utils.encode_cell({r,c})]?.v);if(value.startsWith(wanted+'DONEMI') && key(sheet[XLSX.utils.encode_cell({r:r+1,c})]?.v)==='ADI' && key(sheet[XLSX.utils.encode_cell({r:r+1,c:c+1})]?.v)==='SOYADI')matches.push({sheet,range,r,c});
    }}
  if(matches.length!==1) throw Error('Dağılım dosyasında seçilen dönem tek olarak bulunamadı.');
  const {sheet,range,r,c}=matches[0];const get=(row,col)=>sheet[XLSX.utils.encode_cell({r:row,c:col})]?.v;
  let end=c+1;while(end<=range.e.c&&!key(get(r,end)).includes('DONEMI'))end++;
  const cols=[];for(let col=c;col<end;col++){const code=String(get(r,col)??'').trim();if(/^750\.\d+$/.test(code))cols.push({col,code});}
  if(!cols.length||new Set(cols.map(x=>x.code)).size!==cols.length)throw Error('Proje hesap başlıkları bulunamadı veya tekrarlanıyor.');
  const rowFor=label=>{const rows=[];for(let row=r+1;row<=range.e.r;row++)for(let col=c;col<end;col++)if(key(get(row,col))===label)rows.push(row);if(rows.length!==1)throw Error('Dağılım satırı tek olarak bulunamadı: '+label);return rows[0];};
  const wage=rowFor('TOPLAM'),premium=rowFor('5746SGKISVERENPAYI'),incentive=rowFor('7505746SGKTESVIKIH S'.replace(/ /g,''));
  return cols.map(({col,code})=>({code,title:String(get(r+1,col) || ''),wages:cents(get(wage,col),code),employerPremium:cents(get(premium,col),code),incentive:cents(get(incentive,col),code)}));
}
// Proje ve personel eşleşmesi belirsizse vergi dağılımı üretilmez.
export function allocateResearchTax(payroll, projects, adamay) {
  const projectId = value => (String(value || '').toLocaleUpperCase('tr-TR').match(/PARGEM\s*\d+|\b\d{7}\b/) || [''])[0].replace(/\s/g,'');
  const indexes = projects.map(project => {
    const id = projectId(project.title), titleKey=key(project.title);
    const matches = adamay.titles.map((title,i) => (id ? projectId(title) === id : titleKey && key(title) === titleKey) ? i : -1).filter(i => i >= 0);
    if (matches.length !== 1) throw Error('Proje başlığı Adam/Ay dosyasında tek olarak eşleşmedi: '+project.code);
    return matches[0];
  });
  if (new Set(indexes).size !== indexes.length || indexes.length !== adamay.titles.length) throw Error('Proje başlıkları arasında eksik veya tekrarlı eşleşme var.');
  const people = new Map();
  for (const person of adamay.people) { const id=key(person.name); if (people.has(id)) throw Error('Adam/Ay dosyasında aynı adlı personel birden fazla kez var.'); people.set(id,person); }
  const lines = [], totals = projects.map(()=>0);
  for (const person of payroll.personnel) {
    const id=key(person.name), aliases={HABIBEMUYESSERDINCER:'HABIBEMUYESSERCAKIROGLU',HABIBEMUYESSERCAKIROGLU:'HABIBEMUYESSERDINCER'}, match=people.get(id) || people.get(aliases[id]);
    if (!match) { if (person.stamp || person.income) throw Error('Ar-Ge vergisi bulunan personel Adam/Ay dosyasında eşleşmedi: '+person.name); lines.push({row:person.excelRow, values:projects.map(()=>0), stamp:0, income:0}); continue; }
    const values=indexes.map(index => match.values[index] || 0);
    if (values.some(value => value !== 0 && value !== 0.5 && value !== 1) || values.reduce((a,b)=>a+b,0)>1) throw Error('Adam/Ay dağılımı geçersiz: '+person.name);
    if ((person.stamp || person.income) && values.every(value => !value)) throw Error('Ar-Ge vergisi bulunan personelin proje dağılımı yok: '+person.name);
    values.forEach((ratio,i)=>{totals[i]+=(person.stamp+person.income)*ratio;});
    lines.push({row:person.excelRow, values, stamp:person.stamp, income:person.income});
  }
  return { projects:projects.map((project,i)=>({...project,taxRelief:cents(totals[i],project.code)})), lines };
}

export function readSgk(pages,kind) {
  const norm=s=>key(s);const values=(pattern,required=true)=>{const result=[];
    for(const items of pages)for(const item of items){if(!pattern.test(norm(item.str)))continue;const same=items.filter(x=>Array.isArray(x.transform)&&x.transform[4]>item.transform[4]&&Math.abs(x.transform[5]-item.transform[5])<3&&/^\d{1,3}(?:\.\d{3})*,\d{2}$|^\d+,\d{2}$/.test(String(x.str||'').trim()));if(same.length===1)result.push(Number(same[0].str.replace(/\./g,'').replace(',','.')));}
    if(!required&&!result.length)return 0;if(result.length!==1)throw Error('SGK belgesindeki tutar tek olarak okunamadı.');return cents(result[0],'SGK');};
  const text=pages.flat().map(x=>norm(x.str)).join(' ');
  if(kind==='5510' && /0?5746SAYILIKANUNDANDOGANPRIMINDIRIMI/.test(text)) throw Error('5510 yerine 5746 tahakkuk fişi seçilmiş.');
  if(kind==='sgdp' && /0?(5510|5746)SAYILIKANUNDANDOGANPRIMINDIRIMI/.test(text)) throw Error('SGDP yerine başka bir SGK tahakkuk fişi seçilmiş.');
  const premium=values(/^TOPLAMPRIM$/),unemployment=values(/^ISSIZLIKTUTARI$/);
  const incentive5510=kind==='sgdp'?0:values(/^0?5510SAYILIKANUNDANDOGANPRIMINDIRIMI/);
  const incentive5746=kind==='5746'?values(/^0?5746SAYILIKANUNDANDOGANPRIMINDIRIMI/):0;
  return {premium,unemployment,incentive5510,incentive5746};
}

// Bu çıktı yalnızca inceleme taslağıdır; kesin muhasebe fişi değildir.
export function createPayrollDraftXml(result) {
  if(!result || !Number.isInteger(result.year) || !Number.isInteger(result.month) || result.month<1 || result.month>12 || !Array.isArray(result.rows)) throw Error('Geçerli fiş taslağı gerekli.');
  const escape=value=>String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  const tag=(name,value)=>`<${name}>${escape(value)}</${name}>`;
  const date=`${String(new Date(Date.UTC(result.year,result.month,0)).getUTCDate()).padStart(2,'0')}.${String(result.month).padStart(2,'0')}.${result.year}`;
  const amount=value=>{if(!Number.isSafeInteger(value)||value<0)throw Error('Fişte geçersiz tutar var.');return (value/100).toFixed(2);};
  let debit=0,credit=0;
  const rows=result.rows.filter(row=>row.amount!==0).map((row,index)=>{
    if(!/^\d{3}(?:\.\d+)+$/.test(row.code)||!['debit','credit'].includes(row.side))throw Error('Fişte geçersiz hesap satırı var.');
    if(row.side==='debit')debit+=row.amount;else credit+=row.amount;
    return '<TRANSACTION>'+(row.currentCode?tag('LINE_TYPE',1)+tag('CODE',row.currentCode):'')+tag('GL_CODE',row.code)+tag('PARENT_GLCODE',row.code.split('.')[0])+tag(row.side==='debit'?'DEBIT':'CREDIT',amount(row.amount))+tag('LINENO',index+1)+tag('DESCRIPTION',row.logoDescription ?? payrollPostingDescription(result.year,result.month,row))+tag('TC_XRATE',1)+tag('TC_AMOUNT',amount(row.amount))+tag('QUANTITY',0)+tag('MONTH',result.month)+tag('YEAR',result.year)+tag('DOC_DATE',date)+'</TRANSACTION>';
  }).join('');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<GL_VOUCHERS><GL_VOUCHER DBOP="INS">'+tag('TYPE',4)+tag('DATE',date)+tag('NOTES1',`${result.year}/${months[result.month-1]} ÜCRET TAHAKKUKU`)+tag('TOTAL_DEBIT',amount(debit))+tag('TOTAL_CREDIT',amount(credit))+'<TRANSACTIONS>'+rows+'</TRANSACTIONS>'+tag('DOC_DATE',date)+'</GL_VOUCHER></GL_VOUCHERS>';
}
