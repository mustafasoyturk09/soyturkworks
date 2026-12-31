/* Proje Adam/Ay çalışma kitabını seçili döneme göre düzenler. */
(function (global) {
  'use strict';
  const months = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  const normalize = value => String(value || '').trim().toLocaleUpperCase('tr-TR');
  function extractServicePeople(pages) {
    const people = [], ids = new Set();
    const amount = text => {
      const value = String(text || '').trim();
      if (!/^\d{1,3}(?:\.\d{3})*,\d{2}$|^\d+,\d{2}$/.test(value)) throw Error('Hizmet listesindeki tutar okunamadı.');
      return Number(value.replace(/\./g, '').replace(',', '.'));
    };
    for (const items of pages) {
      const list = items.filter(item => item && String(item.str || '').trim() && Array.isArray(item.transform));
      for (const id of list.filter(item => /^\d{11}$/.test(item.str.trim()))) {
        const x = id.transform[4], y = id.transform[5];
        const row = list.filter(item => Math.abs(item.transform[5] - y) < 2).sort((a,b) => a.transform[4] - b.transform[4]);
        const field = (from, to) => row.filter(item => item.transform[4] - x >= from && item.transform[4] - x < to).map(item => item.str.trim()).join(' ').trim();
        const first = field(40, 99), last = field(99, 190), wage = field(215, 285), bonus = field(285, 330);
        if (!first || !last || ids.has(id.str.trim())) throw Error('Hizmet listesinde eksik veya tekrarlanan personel var.');
        ids.add(id.str.trim());
        people.push({first, last, amount: Math.round((amount(wage) + amount(bonus)) * 100) / 100});
      }
    }
    if (!people.length) throw Error('Hizmet listesinde okunabilir personel bulunamadı.');
    return people;
  }
  const personKey = value => normalize(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Z0-9]/g, '');
  function matchPeople(service, adamay) {
    const projects = new Map();
    for (const person of adamay.people) {
      const key = personKey(person.name);
      if (projects.has(key)) throw Error('Adam/Ay dosyasında aynı isim birden fazla kez bulunuyor.');
      projects.set(key, person);
    }
    const seen = new Set(), used = new Set();
    return service.map(person => {
      const key = personKey(person.first + person.last);
      if (seen.has(key)) throw Error('Hizmet listesinde aynı isim birden fazla kez bulunuyor.');
      seen.add(key);
      const aliases = {HABIBEMUYESSERDINCER:'HABIBEMUYESSERCAKIROGLU', HABIBEMUYESSERCAKIROGLU:'HABIBEMUYESSERDINCER'};
      const project = projects.get(key) || projects.get(aliases[key]) || null;
      if (project) used.add(project);
      return {...person, first:normalize(person.first), last:normalize(person.last), project};
    }).map(person => {
      if (person.project) return person;
      // Soyadı değişmiş olabilir. Tek aday olması eşleşmeyi kesinleştirmez;
      // kullanıcıya ayrıca gösterilmesi için yalnızca aday olarak sunulur.
      const given = normalize(person.first) + ' ';
      const candidates = adamay.people.filter(p => !used.has(p) && normalize(p.name).startsWith(given));
      return {...person, candidates};
    });
  }
  function extractPayroll(book, year, month, XLSX) {
    const wanted = new Set(['GUNGORYILMAZ','FATIHCIFTCI']), result = {};
    const headers = ['ADI','SOYADI','MESAIKAZANCLARITOPLAMIBRUT','ODEMELERTOPLAMI','DONEMAYI','DONEMYILI'];
    for (const name of book.SheetNames) {
      const sheet=book.Sheets[name], range=XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
      for (let r=0; r<=Math.min(range.e.r,30); r++) {
        const columns={};
        for (let c=range.s.c;c<=range.e.c;c++) { const key=personKey((sheet[XLSX.utils.encode_cell({r,c})]||{}).v); if(headers.includes(key)) { if(columns[key]!==undefined) throw Error('Tahakkuk listesinde tekrarlanan sütun var.'); columns[key]=c; } }
        if (!headers.every(key=>columns[key]!==undefined)) continue;
        for (let row=r+1;row<=range.e.r;row++) {
          const get=key=>(sheet[XLSX.utils.encode_cell({r:row,c:columns[key]})]||{}).v;
          const key=personKey(String(get('ADI')||'')+String(get('SOYADI')||''));
          if (!wanted.has(key)) continue;
          if (result[key]) throw Error('Tahakkuk listesinde personel birden fazla kez bulunuyor.');
          const period=personKey(get('DONEMAYI'));
          if (Number(get('DONEMYILI'))!==Number(year) || (period!==personKey(months[month-1]) && Number(period)!==month)) throw Error('Tahakkuk listesindeki personelin dönemi seçilen dönemle uyuşmuyor.');
          const gross=get('MESAIKAZANCLARITOPLAMIBRUT'), payments=get('ODEMELERTOPLAMI');
          const amount=key==='GUNGORYILMAZ' ? gross : payments;
          if (typeof amount!=='number' || !Number.isFinite(amount) || amount<0) throw Error('Tahakkuk listesindeki personel tutarı okunamadı.');
          result[key]=key==='FATIHCIFTCI' ? Math.round(amount*50)/100 : amount;
        }
        return result;
      }
    }
    throw Error('Tahakkuk listesinde gerekli sütunlar bulunamadı.');
  }
  function planDistribution(book, year, month, service, adamay, XLSX, sgdp, payroll) {
    const serviceKeys=service.map(person=>personKey(person.first+person.last));
    if(new Set(serviceKeys).size!==serviceKeys.length) throw Error('5746 hizmet listesinde aynı ad ve soyad birden fazla kez bulunuyor.');
    const zeroPeople = new Set(service.filter(person=>person.amount===0).map(person=>personKey(person.first+person.last)));

    service = service.filter(person => person.amount > 0);
    if (!service.length) throw Error('5746 hizmet listesinde sıfırdan büyük tutarlı personel bulunamadı.');
    const address = (r,c) => XLSX.utils.encode_cell({r:r-1,c});
    const get = (sheet,r,c) => sheet[address(r,c)] || {};
    const wanted = normalize(months[month-1]) + '/' + year;
    const blocks = [];
    for (const name of book.SheetNames) {
      const sheet = book.Sheets[name], range = XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
      for (let r=1; r<=Math.min(range.e.r+1,100); r++) for (let c=0; c<=Math.min(range.e.c,150); c++) {
        if (normalize(get(sheet,r,c).v) === 'ADI' && normalize(get(sheet,r,c+1).v) === 'SOYADI' && normalize(get(sheet,r,c+2).v).includes('KAZANÇ')) {
          if (normalize(get(sheet,r-1,c).v).includes(wanted)) blocks.push({name,sheet,r,c,range});
        }
      }
    }
    if (blocks.length !== 1) throw Error('Seçilen dönemin personel tablosu tek olarak bulunamadı.');
    const {name,sheet,r:header,c,range} = blocks[0];
    let total=0, summary=0;
    for (let r=header+1;r<=Math.min(range.e.r+1,header+500);r++) {
      const label=normalize(get(sheet,r,c+2).v);
      if (!total && label.includes('TOPLAM ADAM/AY')) total=r;
      if (total && label === 'TOPLAM') {summary=r;break;}
    }
    if (!total || !summary || summary<=total) throw Error('Personel toplam satırları bulunamadı.');
    const projectId = value => (normalize(value).match(/PARGEM\s*\d+|\b\d{7}\b/) || [''])[0].replace(/\s/g,'');
    const columns=[];
    for(let col=c+3;col<=Math.min(c+30,range.e.c);col++) {
      const heading=String(get(sheet,header,col).v || '').trim(), code=String(get(sheet,header-1,col).v || '').trim();
      if(!/^750\.\d+$/.test(code) && !projectId(heading)) break;
      const id=projectId(heading), titleKey=personKey(heading);
      const matches=adamay.titles.map((title,i)=>(id ? projectId(title)===id : titleKey && personKey(title)===titleKey)?i:-1).filter(i=>i>=0);
      const index=matches.length===1?matches[0]:-1;
      if(index<0 || columns.some(x=>x.index===index)) throw Error('Proje başlıkları Adam/Ay dosyasıyla eşleşmiyor.');
      columns.push({col,index});
    }
    if(!columns.length || columns.length!==adamay.titles.length) throw Error('Proje sütunları eksik veya fazla.');
    const protectedRows=new Set(); let protectedSignature=null;
    for(const {col} of columns) {
      const colName=XLSX.utils.encode_col(col), formula=String(get(sheet,summary+1,col).f || '').replace(/\$/g,'').toUpperCase();
      const m=formula.match(new RegExp('^\\+?'+colName+summary+'((?:-'+colName+'\\d+)*)$'));
      if(!m) throw Error('Korunan personel satırlarını belirleyen formül desteklenmiyor.');
      const refs=Array.from(m[1].matchAll(new RegExp('-'+colName+'(\\d+)','g')),item=>Number(item[1])).sort((a,b)=>a-b);
      const signature=refs.join(','); if(protectedSignature!==null && protectedSignature!==signature) throw Error('Korunan personel formülleri proje sütunlarında farklı.');
      protectedSignature=signature;refs.forEach(row=>protectedRows.add(row));
      const costFormula=String(get(sheet,summary+2,col).f || '').replace(/[\s$+]/g,'').toUpperCase();
      const incentiveFormula=String(get(sheet,summary+3,col).f || '').replace(/[\s$+]/g,'').toUpperCase();
      if(costFormula!==`${colName}${summary+1}*23.75/100` || incentiveFormula!==`${colName}${summary+1}*0.09875`) throw Error('Teşvik hesaplama formülü desteklenmiyor.');
    }
    const available=[];for(let row=header+1;row<summary;row++) if(row!==total) available.push(row);
    const protectedPeople=[];
    const bagkurNames=new Set(['FATIHCIFTCI','GUNGORYILMAZ']);
    for(const row of protectedRows) {
      if(!available.includes(row)) throw Error('Korunan personel satırı tablo dışında.');
      const first=String(get(sheet,row,c).v||''), last=String(get(sheet,row,c+1).v||'');
      if(!bagkurNames.has(personKey(first+last))) throw Error('Teşvik dışında tutulan satırda beklenmeyen personel var.');
      protectedPeople.push({first,last,oldRow:row});
    }
    if(protectedPeople.length!==2 || new Set(protectedPeople.map(p=>personKey(p.first))).size!==2) throw Error('Fatih Çiftci ve Güngör Yılmaz için mevcut Bağ-Kur satırları bulunamadı.');
    for(let i=protectedPeople.length-1;i>=0;i--) if(zeroPeople.has(personKey(protectedPeople[i].first+protectedPeople[i].last))) protectedPeople.splice(i,1);
    for(const row of available) {
      const first=get(sheet,row,c).v, last=get(sheet,row,c+1).v;
      if(Boolean(first)!==Boolean(last)) throw Error(`${row}. satırda eksik personel adı var.`);
      if(!first && [c+2,...columns.map(x=>x.col)].some(col=>get(sheet,row,col).v!=null || get(sheet,row,col).f)) throw Error('İsimsiz bir satırda tutar veya formül var.');
    }
    if (sgdp) {
      const gungor = sgdp.filter(person => personKey(person.first+person.last)==='GUNGORYILMAZ');
      if (protectedPeople.some(p=>personKey(p.first+p.last)==='GUNGORYILMAZ') && (gungor.length!==1 || !(gungor[0].amount>0))) throw Error('SGDP hizmet listesinde Güngör Yılmaz için sıfırdan büyük tutar bulunamadı.');
      const protectedMatches=matchPeople(protectedPeople,adamay);
      for (const person of protectedPeople) {
        person.project=protectedMatches.find(item=>personKey(item.first+item.last)===personKey(person.first+person.last)).project;
        if (!person.project || person.project.values.some(v=>v!=null && (v<0 || v>1)) || Math.abs(person.project.values.reduce((n,v)=>n+(v||0),0)-1)>0.000001) throw Error(`${person.first} ${person.last} için Adam/Ay proje oranları bulunamadı veya toplamı 1 değil.`);
        const key=personKey(person.first+person.last);
        if (!payroll || !Object.hasOwn(payroll,key)) throw Error(`${person.first} ${person.last} için dönem tahakkuk listesinde tutar bulunamadı.`);
        person.amount=payroll[key];
      }
    }
    const count=service.length+protectedPeople.length, newTotal=header+1+count;
    if(newTotal>=summary) throw Error('Seçilen ayda personel için yeterli boş satır yok.');
    const rows=Array.from({length:count},(_,i)=>header+1+i);
    const existing=new Map();
    for(const row of available) {const key=personKey(String(get(sheet,row,c).v||'')+String(get(sheet,row,c+1).v||''));if(key)existing.set(key,row);}
    const matched=matchPeople(service,adamay), warnings=[], used=new Set();
    for(const person of matched) {
      if(!person.project) {
        if(person.candidates.length!==1 || normalize(person.first).split(/\s+/).length<2 || !existing.has(personKey(person.first+person.last)) || matched.filter(p=>personKey(p.first)===personKey(person.first)).length!==1) throw Error(`${person.first} ${person.last} için proje dağılımı tek olarak eşleşmedi.`);
        person.project=person.candidates[0]; warnings.push(`${person.first} ${person.last}: Adam/Ay kaydı ${person.project.name} ile eşleştirildi.`);
      }
      if(used.has(person.project)) throw Error('Bir Adam/Ay kaydı birden fazla personele eşleşiyor.');
      used.add(person.project);
      if(person.project.values.some(value => value != null && (value < 0 || value > 1))) throw Error('Proje oranı geçersiz.');
      const ratio=person.project.values.reduce((n,v)=>n+(v||0),0);
      if(person.amount && Math.abs(ratio-1)>0.000001) throw Error(`${person.first} ${person.last} için proje oranları toplamı 1 değil.`);
    }
    for(const row of protectedRows) if(matched.some(p=>personKey(p.first+p.last)===personKey(String(get(sheet,row,c).v||'')+String(get(sheet,row,c+1).v||'')))) throw Error('Korunan bir personel hizmet listesinde de bulunuyor; dosya kontrol edilmeli.');
    const ordered=[...matched,...protectedPeople].sort((a,b)=>`${a.first} ${a.last}`.localeCompare(`${b.first} ${b.last}`,'tr'));
    const assigned=new Map(ordered.map((person,index)=>[person,rows[index]]));
    const newProtectedRows=protectedPeople.map(person=>assigned.get(person)).sort((a,b)=>a-b);
    const changes=new Map(), values=new Map(), set=(row,col,value,formula,styleSource,font)=>{const a=address(row,col);changes.set(a,{value,formula,styleSource,font});values.set(a,value);};
    const ordinary=available.find(row=>!protectedRows.has(row) && get(sheet,row,c).v) || header+1;
    for(let row=header+1;row<summary;row++) for(let col=c;col<=c+2+columns.length;col++) set(row,col,null,undefined,'');
    for(let col=c;col<=c+2+columns.length;col++) set(newTotal,col,get(sheet,total,col).v,get(sheet,total,col).f,address(total,col));
    for(const person of matched) {
      const row=assigned.get(person);set(row,c,person.first,undefined,address(ordinary,c),'black');set(row,c+1,person.last,undefined,address(ordinary,c+1),'black');set(row,c+2,person.amount || null,undefined,address(ordinary,c+2),'black');
      for(const {col,index} of columns) {const ratio=person.project.values[index]||0, value=person.amount*ratio;set(row,col,value,ratio && person.amount ? `${XLSX.utils.encode_col(c+2)}${row}*${ratio}` : undefined,address(ordinary,col),value?'boldBlack':'pink');}
    }
    for(const person of protectedPeople) {
      const row=assigned.get(person);
      if (sgdp) {
        set(row,c,normalize(person.first),undefined,address(person.oldRow,c),person.amount?'black':'red');
        set(row,c+1,normalize(person.last),undefined,address(person.oldRow,c+1),person.amount?'black':'red');
        set(row,c+2,person.amount,undefined,address(person.oldRow,c+2),'black');
        for(const {col,index} of columns) {const ratio=person.project.values[index]||0, value=(person.amount||0)*ratio;set(row,col,value,ratio?`${XLSX.utils.encode_col(c+2)}${row}*${ratio}`:undefined,address(person.oldRow,col),value?'boldBlack':'pink');}
        continue;
      }
      for(let col=c;col<=c+2+columns.length;col++) {
        const cell=get(sheet,person.oldRow,col); let formula=cell.f;
        if(formula) formula=formula.replace(/(\$?[A-Z]{1,3}\$?)(\d+)/gi,(reference,prefix,sourceRow)=>{
          if(Number(sourceRow)!==person.oldRow) throw Error('Bağ-Kur satırındaki formül güvenle taşınamıyor.');
          return prefix+row;
        });
        const isProject=col>=c+3, value=isProject && cell.v==null ? 0 : (cell.v == null ? null : cell.v);
        set(row,col,value,formula,address(person.oldRow,col),isProject?(value?'boldBlack':'pink'):(col<=c+1 && personKey(person.first+person.last)==='FATIHCIFTCI'?'red':undefined));
      }
    }
    let incentive=0;
    for(const {col,index} of columns) {
      const letter=XLSX.utils.encode_col(col), sumRows=rows;
      const amount=sumRows.reduce((n,row)=>n+(Number(values.has(address(row,col))?values.get(address(row,col)):get(sheet,row,col).v)||0),0);
      const excluded=newProtectedRows.reduce((n,row)=>n+(Number(values.get(address(row,col)))||0),0);
      const base=amount-excluded, incentiveValue=base*0.09875;
      const protectedRatio=sgdp ? protectedPeople.reduce((n,p)=>n+(p.project.values[index]||0),0) : newProtectedRows.reduce((n,row)=>{const salary=Number(values.get(address(row,c+2)))||0, project=Number(values.get(address(row,col)))||0;return n+(salary?project/salary:0);},0);
      set(newTotal,col,protectedRatio+matched.reduce((n,p)=>n+(p.project.values[index]||0),0),undefined,address(total,col));
      set(summary,col,amount,`SUM(${sumRows.map(row=>letter+row).join(',')})`);
      set(summary+1,col,base,`${letter}${summary}${newProtectedRows.map(row=>'-'+letter+row).join('')}`);
      set(summary+2,col,base*0.2375,get(sheet,summary+2,col).f);
      set(summary+3,col,incentiveValue,get(sheet,summary+3,col).f);
      incentive+=incentiveValue;
    }
    for (const row of rows) for (const {col} of columns) changes.get(address(row,col)).borderKind = row===rows[0] ? 'top' : row===rows[rows.length-1] ? 'bottom' : 'middle';
    return {sheetName:name,changes,incentive,warnings,header,expenseProjects:columns.map(({col})=>({id:projectId(get(sheet,header,col).v),key:personKey(get(sheet,header,col).v),total:address(newTotal,col)})),commentRange:{firstRow:header+1,lastRow:summary-1,firstCol:c,lastCol:c+2+columns.length}};
  }
  function planProjectExpenses(book, plan, year, month, XLSX) {
    const sheet=book.Sheets[plan.sheetName], range=XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
    const addr=(r,c)=>XLSX.utils.encode_cell({r,c}), cell=(r,c)=>sheet[addr(r,c)] || {};
    const matches=[];
    for(let r=1;r<=range.e.r;r++) for(let c=0;c<=range.e.c;c++)
      if(normalize(cell(r,c).v)==='TOPLAM KİŞİ SAYISI' && normalize(cell(r-1,c).v).includes(normalize(months[month-1])+' '+year)) matches.push({r,c});
    if(matches.length!==1) throw Error('Gider tablosunun dönemi tek olarak bulunamadı.');
    const {r,c}=matches[0], countAddress=addr(r,c+1), count=Number(plan.changes.get(countAddress)?.value ?? cell(r,c+1).v);
    if(!Number.isSafeInteger(count) || count<=0) throw Error('Gider dağıtımı için toplam çalışan sayısı sıfırdan büyük olmalıdır.');
    const clean=f=>String(f||'').replace(/[\s$+]/g,'').toUpperCase();
    const categories=[['KİRA',6,3],['AİDAT',7,2],['ELEKTRİK',8,1],['YEMEK',5,4]];
    const per=[];
    for(const [label,perOffset,amountOffset] of categories) {
      const perRow=r+perOffset, amountRow=r+amountOffset, perAddress=addr(perRow,c+1), amountAddress=addr(amountRow,c+1);
      if(!normalize(cell(perRow,c).v).includes('KİŞİ BAŞI '+label) || !normalize(cell(amountRow,c).v).includes(label) || clean(cell(perRow,c+1).f)!==`${amountAddress}/${countAddress}`) throw Error(label+' gider formülü beklenen yapıda değil.');
      const amount=Number(cell(amountRow,c+1).v);
      if(!Number.isFinite(amount) || amount<0) throw Error(label+' gider tutarı okunamadı.');
      const value=amount/count; plan.changes.set(perAddress,{value,formula:cell(perRow,c+1).f}); per.push({value,amount,perAddress,amountAddress});
    }
    const first=r+10, ids=new Set(), projectRows=[];
    for(let row=first;row<first+plan.expenseProjects.length;row++) {
      const id=(normalize(cell(row,c).v).match(/PARGEM\s*\d+|\b\d{7}\b/)||[''])[0].replace(/\s/g,'');
      const candidates=plan.expenseProjects.filter(item=>item.id ? item.id===id : item.key && item.key===personKey(cell(row,c).v));
      if(candidates.length!==1 || ids.has(candidates[0].total)) throw Error('Gider tablosundaki proje başlıkları dağıtımla eşleşmiyor.');
      const project=candidates[0]; ids.add(project.total); const countCell=addr(row,c+1), value=Number(plan.changes.get(project.total)?.value);
      if(!Number.isFinite(value) || value<0) throw Error('Projenin adam/ay toplamı okunamadı.');
      plan.changes.set(countCell,{value}); projectRows.push(row);
      per.forEach((item,i)=>{const target=addr(row,c+2+i), formula=cell(row,c+2+i).f, actual=clean(formula);if(actual!==`${item.perAddress}*${countCell}` && actual!==`${countCell}*${item.perAddress}`) throw Error('Proje gider formülü beklenen yapıda değil: '+target);plan.changes.set(target,{value:item.value*value,formula});});
    }
    const totalRow=first+projectRows.length;
    if(!normalize(cell(totalRow,c+1).v).includes('740 HESAP KALANI')) throw Error('740 hesap kalanı satırı bulunamadı.');
    per.forEach((item,i)=>{const column=c+2+i, target=addr(totalRow,column), formula=cell(totalRow,column).f, refs=projectRows.map(row=>addr(row,column));if(clean(formula)!==`${item.amountAddress}-(${refs.join('')})`) throw Error('740 hesap kalanı formülü beklenen yapıda değil: '+target);const allocated=projectRows.reduce((sum,row)=>sum+plan.changes.get(addr(row,column)).value,0);plan.changes.set(target,{value:item.amount-allocated,formula});});
  }
  function extractDeclarationCount(items, year, month) {
    const list=items.filter(item=>item && Array.isArray(item.transform) && String(item.str || '').trim());
    const text=item=>normalize(item.str);
    const xy=item=>item.transform;
    const yearItems=list.filter(item=>text(item)===String(year));
    if (!yearItems.some(y=>list.some(m=>text(m)===normalize(months[month-1]) && Math.abs(xy(m)[4]-xy(y)[4])<20 && Math.abs(xy(m)[5]-xy(y)[5])<30))) throw Error('MuhSGK beyanname dönemi seçilen ay ve yılla eşleşmiyor.');
    const headers=list.filter(item=>text(item)==='TOPLAM' && list.some(other=>text(other)==='ÇALIŞAN' && Math.abs(xy(other)[4]-xy(item)[4])<12 && xy(item)[5]-xy(other)[5]>0 && xy(item)[5]-xy(other)[5]<15) && list.some(other=>text(other)==='SAYISI' && Math.abs(xy(other)[4]-xy(item)[4])<12 && xy(item)[5]-xy(other)[5]>10 && xy(item)[5]-xy(other)[5]<30));
    const rows=list.filter(item=>/^1\.\s*AY\s*-\s*DİĞER/.test(text(item)));
    const values=[];
    for (const header of headers) for (const row of rows) {
      if(xy(row)[5]>=xy(header)[5] || xy(header)[5]-xy(row)[5]>100) continue;
      const center=xy(header)[4]+(header.width||0)/2;
      for (const item of list) if(/^\d+$/.test(text(item)) && Math.abs(xy(item)[5]-xy(row)[5])<12 && Math.abs(xy(item)[4]+(item.width||0)/2-center)<18) values.push(Number(item.str));
    }
    if(values.length!==1 || !Number.isSafeInteger(values[0])) throw Error('MuhSGK toplam çalışan sayısı güvenle okunamadı.');
    return values[0];
  }
  function planEmployeeCount(book, plan, year, month, count, XLSX) {
    if(!Number.isSafeInteger(count) || count<0) throw Error('Çalışan sayısı geçersiz.');
    const sheet=book.Sheets[plan.sheetName], range=XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1'), matches=[];
    for(let r=1;r<=range.e.r;r++) for(let c=0;c<=range.e.c;c++) {
      const address=XLSX.utils.encode_cell({r,c}), label=normalize(sheet[address]?.v);
      if(label!=='TOPLAM KİŞİ SAYISI') continue;
      const previous=normalize(sheet[XLSX.utils.encode_cell({r:r-1,c})]?.v);
      if(previous.includes(normalize(months[month-1])+' '+year)) matches.push(XLSX.utils.encode_cell({r,c:c+1}));
    }
    if(matches.length!==1 || plan.changes.has(matches[0])) throw Error('Seçilen ayın toplam kişi sayısı hücresi tek olarak bulunamadı.');
    plan.changes.set(matches[0],{value:count});
  }
  function planCountAndBorders(book, year, month, count, XLSX) {
    const matches=[];
    const wanted=normalize(months[month-1])+'/'+year;
    for (const name of book.SheetNames) {
      const sheet=book.Sheets[name], range=XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
      for(let r=1;r<=Math.min(range.e.r,99);r++) for(let c=0;c<=Math.min(range.e.c,150);c++) {
        const cell=(row,col)=>sheet[XLSX.utils.encode_cell({r:row,c:col})] || {};
        if(normalize(cell(r,c).v)!=='ADI' || normalize(cell(r,c+1).v)!=='SOYADI' || !normalize(cell(r,c+2).v).includes('KAZANÇ') || !normalize(cell(r-1,c).v).includes(wanted)) continue;
        let end=r+1;
        while(end<=range.e.r && !normalize(cell(end,c+2).v).includes('TOPLAM ADAM/AY')) end++;
        if(end>range.e.r || end===r+1) throw Error('Personel tablosunun sonu bulunamadı.');
        let last=c+3;
        while(last<=Math.min(range.e.c,c+30) && (/^750\.\d+$/.test(String(cell(r-1,last).v || '').trim()) || /PARGEM\s*\d+|\b\d{7}\b/.test(normalize(cell(r,last).v))) && String(cell(r,last).v || '').trim()) last++;
        if(last===c+3) throw Error('Proje sütunları bulunamadı.');
        matches.push({name,sheet,r,c,end,last});
      }
    }
    if(matches.length!==1) throw Error('Seçilen dönemin personel tablosu tek olarak bulunamadı.');
    const {name,r,c,end,last}=matches[0], plan={sheetName:name,header:r+1,changes:new Map()};
    planEmployeeCount(book,plan,year,month,count,XLSX);
    for(let row=r+1;row<end;row++) for(let col=c+3;col<last;col++) {
      const address=XLSX.utils.encode_cell({r:row,c:col});
      plan.changes.set(address,{styleSource:address,borderKind:row===r+1?'top':row===end-1?'bottom':'middle',styleOnly:true});
    }
    return plan;
  }
  async function writeDistribution(blob, plan, JSZip, Parser, Serializer) {
    const zip=await JSZip.loadAsync(await blob.arrayBuffer());
    const parse=text=>new Parser().parseFromString(text,'application/xml');
    const workbook=parse(await zip.file('xl/workbook.xml').async('string'));
    const relations=parse(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
    const sheet=Array.from(workbook.getElementsByTagNameNS('*','sheet')).find(el=>el.getAttribute('name')===plan.sheetName);
    if(!sheet) throw Error('Çalışma sayfası bulunamadı.');
    const id=sheet.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id') || sheet.getAttribute('r:id');
    const relation=Array.from(relations.getElementsByTagNameNS('*','Relationship')).find(el=>el.getAttribute('Id')===id);
    const target=relation?.getAttribute('Target') || '';
    const path=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
    if(!zip.file(path)) throw Error('Çalışma sayfası dosyası bulunamadı.');
    const doc=parse(await zip.file(path).async('string'));
    const sheetData=doc.getElementsByTagNameNS('*','sheetData')[0], ns=sheetData?.namespaceURI;
    if(!sheetData || !ns) throw Error('Çalışma sayfası okunamadı.');
    const rows=new Map(Array.from(sheetData.getElementsByTagNameNS('*','row'),el=>[Number(el.getAttribute('r')),el]));
    const cellMap=new Map(Array.from(sheetData.getElementsByTagNameNS('*','c'),el=>[el.getAttribute('r'),el]));
    // Hücre biçimi satıra değil, taşınan içeriğe aittir. Kaynak biçimleri
    // hücreler değiştirilmeden önce al; diğer ayların stillerini değiştirme.
    const originalStyles=new Map(Array.from(cellMap,([key,cell])=>[key,cell.getAttribute('s') || '0']));
    const styles=parse(await zip.file('xl/styles.xml').async('string'));
    const fonts=styles.getElementsByTagNameNS('*','fonts')[0], xfs=styles.getElementsByTagNameNS('*','cellXfs')[0];
    if(!fonts || !xfs) throw Error('Excel hücre biçimleri okunamadı.');
    const borders=styles.getElementsByTagNameNS('*','borders')[0], styleCache=new Map();
    function styled(source,font,borderKind) {
      const base=originalStyles.get(source)||'0'; if(!font && !borderKind) return base;
      const key=base+':'+font+':'+borderKind; if(styleCache.has(key)) return styleCache.get(key);
      const xf=Array.from(xfs.children || xfs.childNodes).filter(el=>el.nodeType===1)[Number(base)]?.cloneNode(true);
      if(!xf) throw Error('Excel hücre biçimi bulunamadı.');
      if(borderKind) {
        const borderNodes=Array.from(borders.childNodes).filter(el=>el.nodeType===1);
        const border=borderNodes[Number(xf.getAttribute('borderId')||0)]?.cloneNode(true);
        if(!border) throw Error('Excel kenarlığı bulunamadı.');
        for(const side of ['top','bottom']) {
          let edge=Array.from(border.childNodes).find(el=>el.nodeType===1 && el.localName===side);
          if(!edge) {edge=styles.createElementNS(border.namespaceURI,side);border.appendChild(edge);}
          edge.setAttribute('style', (side==='top' && borderKind==='top') || (side==='bottom' && borderKind==='bottom') ? 'thick' : 'thin');
        }
        borders.appendChild(border);borders.setAttribute('count',String(borderNodes.length+1));xf.setAttribute('borderId',String(borderNodes.length));xf.setAttribute('applyBorder','1');
      }
      if(font) {
      const fontNodes=Array.from(fonts.children || fonts.childNodes).filter(el=>el.nodeType===1);
      const newFont=fontNodes[Number(xf.getAttribute('fontId')||0)]?.cloneNode(true);
      if(!newFont) throw Error('Excel yazı tipi bulunamadı.');
      for(const el of Array.from(newFont.childNodes)) if(el.nodeType===1 && (el.localName==='color' || (font==='boldBlack' && el.localName==='b'))) newFont.removeChild(el);
      const color=styles.createElementNS(newFont.namespaceURI,'color');color.setAttribute('rgb',font==='red'?'FFFF0000':font==='pink'?'FFFF0080':'FF000000');newFont.appendChild(color);
      if(font==='boldBlack') newFont.appendChild(styles.createElementNS(newFont.namespaceURI,'b'));
      xf.setAttribute('fontId',String(fontNodes.length));xf.setAttribute('applyFont','1');fonts.appendChild(newFont);fonts.setAttribute('count',String(fontNodes.length+1));
      }
      const xfCount=Array.from(xfs.childNodes).filter(el=>el.nodeType===1).length;xfs.appendChild(xf);xfs.setAttribute('count',String(xfCount+1));
      const result=String(xfCount);styleCache.set(key,result);return result;
    }
    for(const [address,change] of plan.changes) {
      const match=address.match(/^([A-Z]+)(\d+)$/); if(!match) throw Error('Geçersiz hücre adresi.');
      const rowNum=Number(match[2]); let row=rows.get(rowNum), cell=cellMap.get(address);
      if(!row) {row=doc.createElementNS(ns,'row');row.setAttribute('r',String(rowNum));const next=Array.from(sheetData.childNodes).find(el=>el.nodeType===1 && el.localName==='row' && Number(el.getAttribute('r'))>rowNum);sheetData.insertBefore(row,next||null);rows.set(rowNum,row);}
      if(!cell) {
        cell=doc.createElementNS(ns,'c');cell.setAttribute('r',address);
        const style=cellMap.get(match[1]+(plan.header+1))?.getAttribute('s'); if(style) cell.setAttribute('s',style);
        const colNumber=s=>[...s].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0);
        const next=Array.from(row.childNodes).find(el=>el.nodeType===1 && el.localName==='c' && colNumber((el.getAttribute('r').match(/^[A-Z]+/)||[''])[0])>colNumber(match[1]));
        row.insertBefore(cell,next||null);cellMap.set(address,cell);
      }
      if(change.styleSource!==undefined) {const style=change.styleSource ? styled(change.styleSource,change.font,change.borderKind) : '0'; if(style==='0') cell.removeAttribute('s'); else cell.setAttribute('s',style);}
      if(change.styleOnly) continue;
      while(cell.firstChild) cell.removeChild(cell.firstChild);
      cell.removeAttribute('t');
      if(typeof change.value==='string') {cell.setAttribute('t','inlineStr');const inline=doc.createElementNS(ns,'is'), text=doc.createElementNS(ns,'t');text.appendChild(doc.createTextNode(change.value));inline.appendChild(text);cell.appendChild(inline);}
      else if(change.value!=null) {
        if(!Number.isFinite(change.value)) throw Error('Hesaplanan tutar geçersiz.');
        if(change.formula) {const formula=doc.createElementNS(ns,'f');formula.appendChild(doc.createTextNode(change.formula));cell.appendChild(formula);}
        const value=doc.createElementNS(ns,'v');value.appendChild(doc.createTextNode(String(change.value)));cell.appendChild(value);
      }
    }
    let calc=workbook.getElementsByTagNameNS('*','calcPr')[0];
    if(!calc){calc=workbook.createElementNS(workbook.documentElement.namespaceURI,'calcPr');workbook.documentElement.appendChild(calc);}
    calc.setAttribute('calcMode','auto');calc.setAttribute('fullCalcOnLoad','1');calc.setAttribute('forceFullCalc','1');
    const serializer=new Serializer();
    // Değişen formüllerin eski hesaplama sırası artık geçerli değildir.
    // Zinciri ve paket referanslarını kaldır; Excel açılışta yeniden oluştursun.
    const chainPaths=new Set(['xl/calcChain.xml']);
    for(const rel of Array.from(relations.getElementsByTagNameNS('*','Relationship'))) {
      if(!(rel.getAttribute('Type')||'').endsWith('/calcChain')) continue;
      const target=rel.getAttribute('Target')||'', parts=(target.startsWith('/')?target.slice(1):'xl/'+target).split('/'), resolved=[];
      for(const part of parts) {if(part==='..') resolved.pop(); else if(part && part!=='.') resolved.push(part);}
      if(resolved.length) chainPaths.add(resolved.join('/'));
      rel.parentNode.removeChild(rel);
    }
    for(const chainPath of chainPaths) zip.remove(chainPath);
    const contentTypesFile=zip.file('[Content_Types].xml');
    if(contentTypesFile) {
      const contentTypes=parse(await contentTypesFile.async('string'));
      for(const entry of Array.from(contentTypes.getElementsByTagNameNS('*','Override'))) {
        if(chainPaths.has((entry.getAttribute('PartName')||'').replace(/^\//,''))) entry.parentNode.removeChild(entry);
      }
      zip.file('[Content_Types].xml',serializer.serializeToString(contentTypes));
    }
    zip.file('xl/_rels/workbook.xml.rels',serializer.serializeToString(relations));
    // Yalnızca işlenen ayın personel hücrelerindeki eski açıklamaları kaldır.
    const relPath=path.replace(/([^/]+)$/, '_rels/$1.rels'), relFile=zip.file(relPath);
    if(relFile && plan.commentRange) {
      const rels=parse(await relFile.async('string')), range=plan.commentRange;
      const inRange=(row,col)=>row>=range.firstRow && row<=range.lastRow && col>=range.firstCol && col<=range.lastCol;
      const resolveTarget=target=>{const parts=(target.startsWith('/')?target.slice(1):path.slice(0,path.lastIndexOf('/')+1)+target).split('/'), out=[];for(const part of parts) {if(part==='..')out.pop();else if(part && part!=='.')out.push(part);}return out.join('/');};
      for(const rel of Array.from(rels.getElementsByTagNameNS('*','Relationship'))) {
        const type=rel.getAttribute('Type')||'', file=zip.file(resolveTarget(rel.getAttribute('Target')||''));
        if(!file || (!type.endsWith('/comments') && !type.endsWith('/vmlDrawing'))) continue;
        const xml=parse(await file.async('string'));
        if(type.endsWith('/comments')) {
          for(const comment of Array.from(xml.getElementsByTagNameNS('*','comment'))) {const match=(comment.getAttribute('ref')||'').match(/^([A-Z]+)([0-9]+)$/);if(match) {const col=[...match[1]].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1;if(inRange(Number(match[2]),col))comment.parentNode.removeChild(comment);}}
        } else {
          for(const shape of Array.from(xml.getElementsByTagNameNS('*','shape'))) {const data=Array.from(shape.getElementsByTagNameNS('*','ClientData')).find(el=>el.getAttribute('ObjectType')==='Note');if(!data)continue;const row=data.getElementsByTagNameNS('*','Row')[0], col=data.getElementsByTagNameNS('*','Column')[0];if(row && col && inRange(Number(row.textContent)+1,Number(col.textContent)))shape.parentNode.removeChild(shape);}
        }
        zip.file(file.name,serializer.serializeToString(xml));
      }
    }
    zip.file(path,serializer.serializeToString(doc));zip.file('xl/workbook.xml',serializer.serializeToString(workbook));zip.file('xl/styles.xml',serializer.serializeToString(styles));
    return new Blob([await zip.generateAsync({type:'arraybuffer'})],{type:blob.type||'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  function extract(book, month, XLSX) {
    const name = book.SheetNames.find(n => personKey(n) === 'ADAMAY') || (book.SheetNames.length === 1 ? book.SheetNames[0] : null);
    if (!name || !book.Sheets[name]) throw Error('AdamAy sayfası bulunamadı.');
    const sheet = book.Sheets[name];
    const rows = XLSX.utils.sheet_to_json(sheet, {header:1, raw:true, defval:null, blankrows:true});
    const header = rows[0] || [], projects = rows[1] || [];
    const positions = [];
    header.forEach((value, col) => { const index = months.findIndex(m => normalize(value) === normalize(m)); if (index >= 0) positions.push({index, col}); });
    const matches = positions.filter(p => p.index === month - 1);
    if (matches.length !== 1) throw Error('Seçilen ay Excel’de açık ve tek bir başlık olarak bulunamadı.');
    const start = matches[0].col;
    const next = positions.filter(p => p.col > start).sort((a,b) => a.col-b.col)[0];
    const end = next ? next.col : projects.length;
    const columns = [];
    for (let col = start; col < end; col++) {
      const title = String(projects[col] || '').trim();
      if (!title) {
        if (next || projects.slice(col + 1, end).some(Boolean)) throw Error('Proje başlıklarında boş sütun var; dosyayı kontrol et.');
        break;
      }
      columns.push({col, title});
    }
    if (!columns.length) throw Error('Seçilen ayda proje başlığı bulunamadı.');
    const people = [];
    for (let r = 2; r < rows.length; r++) {
      const row = rows[r] || [], person = String(row[1] || '').trim();
      if (normalize(person).replace(/\s/g,'').startsWith('TOPLAMADAM/AY')) break;
      if (!person) {
        if (columns.some(({col}) => row[col] != null && row[col] !== '')) throw Error(`${r+1}. satırda adı olmayan dağılım var.`);
        continue;
      }
      const values = columns.map(({col}) => {
        const cell = sheet[XLSX.utils.encode_cell({r,c:col})];
        const value = row[col];
        if (cell?.f && (value === null || value === undefined || value === '')) throw Error(`${r+1}. satırdaki formülün hesaplanmış değeri yok; Excel’de kaydedip tekrar yükle.`);
        if (value === null || value === undefined || value === '') return null;
        if (typeof value !== 'number' || !Number.isFinite(value)) throw Error(`${r+1}. satırda sayısal olmayan proje dağılımı var.`);
        return value;
      });
      // Ham dosyada dönem dışındaki personel, ilgili ayın proje hücrelerinde boyalıdır.
      const marked = columns.some(({col}) => {
        const fill = sheet[XLSX.utils.encode_cell({r,c:col})]?.s;
        if (fill?.patternType !== 'solid' || !fill.fgColor) return false;
        const color = fill.fgColor;
        return !(color.rgb && /^(?:FF)?FFFFFF$/i.test(color.rgb));
      });
      people.push({number:row[0] ?? people.length + 1, name:person, values, marked});
    }
    if (!people.length) throw Error('Personel satırları bulunamadı.');
    return {titles:columns.map(c => c.title), people};
  }
  async function make(data, year, month, ExcelJS) {
    const wb = new ExcelJS.Workbook(), sheet = wb.addWorksheet('AdamAy');
    const last = data.titles.length + 2, bottom = data.people.length + 2, totalRow = bottom + 1;
    sheet.columns = [{width:5},{width:28.5},...data.titles.map(() => ({width:16.33}))];
    sheet.getRow(1).height = 47; sheet.getRow(2).height = 298;
    sheet.mergeCells(1,1,2,2); sheet.getCell('A1').value = `AR-GE ${year}`;
    if (last > 3) sheet.mergeCells(1,3,1,last);
    const heading = sheet.getCell('C1'); heading.value = months[month-1].toLocaleUpperCase('tr-TR');
    for (const cell of [sheet.getCell('A1'), heading]) { cell.font = {name:'Calibri',size:25,bold:true}; cell.alignment = {horizontal:'center',vertical:'middle',wrapText:true}; }
    sheet.getCell('A1').alignment = {horizontal:'center',vertical:'middle',wrapText:true,textRotation:45};
    heading.font = {name:'Calibri',size:25,bold:true,color:{theme:0}};
    heading.fill = {type:'pattern',pattern:'solid',fgColor:{theme:3,tint:-0.249977111117893}};
    const colors = [{theme:9},{theme:2},{theme:7},{theme:4,tint:0.3999755851924192},{theme:5},{theme:6}];
    const thick = {style:'thick'}, thin = {style:'thin'};
    data.titles.forEach((title,i) => {
      const c = sheet.getCell(2,i+3); c.value = title; c.font = {name:'Calibri',size:12}; c.fill = {type:'pattern',pattern:'solid',fgColor:colors[i % colors.length]};
      c.alignment = {horizontal:'center',vertical:'middle',textRotation:90,wrapText:true}; c.border = {left:thick,right:thick,top:thick};
    });
    data.people.forEach((person,i) => {
      const row = sheet.getRow(i+3); row.height = 16; row.getCell(1).value = person.number; row.getCell(2).value = person.name;
      row.getCell(1).border = {left:thick}; row.getCell(2).font = {name:'Calibri',size:12}; row.getCell(2).border = {left:thin,top:thin,bottom:thin};
      person.values.forEach((value,j) => { const c=row.getCell(j+3); c.value=value; c.font={name:'Calibri',size:12}; c.alignment={horizontal:'center',vertical:'middle'}; c.numFmt='0.0'; c.border={left:thick,right:thick,top:thin,bottom:thin}; });
      if (person.marked) {
        for (let col=1; col<=last; col++) { const cell = row.getCell(col); cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFFF2F92'}}; cell.font = {...cell.font,color:{theme:0}}; }
      }
    });
    const total = sheet.getRow(totalRow); total.height=26; total.getCell(2).value='Toplam Adam/Ay'; total.getCell(2).font={name:'Calibri',size:12,bold:true}; total.getCell(2).border={left:thin,top:thick,bottom:thick};
    data.titles.forEach((_,i) => { const c=total.getCell(i+3), col=c.address.replace(/[0-9]/g,''); const sum=data.people.reduce((n,p)=>n+(p.values[i] || 0),0); c.value={formula:`SUM(${col}3:${col}${bottom})`,result:sum}; c.font={name:'Calibri',size:12,bold:true}; c.alignment={horizontal:'center',vertical:'middle'}; c.numFmt='0.0'; c.border={left:thick,right:thick,top:thick,bottom:thick}; });
    sheet.views = [{state:'frozen',ySplit:2}];
    return wb.xlsx.writeBuffer();
  }
  global.SWArgeAdamAy = {extract, make, extractServicePeople, extractPayroll, matchPeople, planDistribution, planProjectExpenses, writeDistribution, extractDeclarationCount, planEmployeeCount, planCountAndBorders};
})(typeof window === 'undefined' ? globalThis : window);
