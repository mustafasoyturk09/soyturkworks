(() => {
  'use strict';
  const root = document.getElementById('page-arge');
  if (!root || !window.SWWorkspace) return;
  const types = [
    { id: 'dagilim', title: 'Ar-Ge dağılım Excel’i', detail: 'Döneme ait çalışma dosyası', accept: '.xls,.xlsx,.xlsm', ext: /\.(xlsx|xlsm|xls)$/i, badge: 'EXCEL' },
    { id: 'adamay', title: 'Proje Adam Ay Excel’i', detail: 'Personelin projelere dağılımı', accept: '.xls,.xlsx,.xlsm', ext: /\.(xlsx|xlsm|xls)$/i, badge: 'EXCEL' },
    { id: '5746', title: '5746 hizmet listesi', detail: 'Personel ve kazanç bilgileri', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'sgdp', title: 'SGDP hizmet listesi', detail: 'Güngör Yılmaz kazanç bilgisi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'tahakkuk', title: '5746 tahakkuk fişi', detail: 'Teşvik tutarı kontrol belgesi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' }
  ];
  const months = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  root.innerHTML = `<div class="ag-shell">
    <header class="ag-hero"><div><div class="ag-kicker">ÇALIŞMA ALANI / AR-GE</div><h1>Ar-Ge Dağılımları</h1><p>Çalışacağın dönemi seç ve belgelerini yükle.</p></div></header>
    <div id="ag-work-view"><section class="ag-period" aria-labelledby="ag-period-title"><div><h2 id="ag-period-title">Çalışma dönemini seç</h2></div><div class="ag-selects"><label>Yıl <input id="ag-year" type="number" min="2000" max="2100" inputmode="numeric"></label><label>Çalışılacak ay <select id="ag-month"></select></label><button type="button" class="ag-clear ef-trash" id="ag-clear" aria-label="Çalışma ekranını temizle"><svg class="ef-trash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><g class="ef-trash-lid"><path d="M4.5 6.5h15M9 6.5V4.7c0-.7.6-1.2 1.3-1.2h3.4c.7 0 1.3.5 1.3 1.2v1.8"/></g><path d="M6.5 8.2l.7 10.1c.1 1.2 1 2.2 2.3 2.2h5c1.3 0 2.2-1 2.3-2.2l.7-10.1M10 10.5v6.4M14 10.5v6.4"/></svg><span class="ef-trash-tip">Temizle</span></button></div></section>
    <section class="ag-upload" aria-label="Dönem belgeleri"><div class="ag-grid" id="ag-grid"></div></section>
    </div>
    <section class="ag-archive" hidden aria-labelledby="ag-archive-title"><div class="ag-heading"><div><span class="ag-section-tag">ARŞİV</span><h2 id="ag-archive-title">Yıllık belge arşivi</h2><p>Seçili yılın dosyalarını görüntüle ve indir.</p></div><div class="ag-archive-tools"><label>Yıl <input id="ag-archive-year" type="number" min="2000" max="2100" inputmode="numeric"></label><span class="ag-count" id="ag-count"></span></div></div><div id="ag-list"></div></section>
    <div class="ag-note">Dağılım Excel’i, Adam/Ay, 5746 ve SGDP hizmet listeleri ile tahakkuk yüklendiğinde seçili dönem otomatik işlenir. Dosyalar yalnızca bu cihazdaki tarayıcıda tutulur; başka cihazlara aktarılmaz ve tarayıcı verileri silinirse kaybolabilir. Orijinal dosyalarını saklamaya devam et.</div><div class="ag-status" id="ag-status" role="status" aria-live="polite" hidden></div>
  </div>`;
  const $ = s => root.querySelector(s);
  const year = $('#ag-year'), month = $('#ag-month'), status = $('#ag-status'), list = $('#ag-list');
  const archiveYear = $('#ag-archive-year');
  const now = new Date(); year.value = now.getFullYear(); archiveYear.value = year.value;
  months.forEach((name, i) => month.add(new Option(name, String(i + 1)))); month.value = String(now.getMonth() + 1);
  const grid = $('#ag-grid');
  types.forEach(type => {
    const card = document.createElement('div'); card.className = 'ag-drop'; card.dataset.type = type.id;
    const icon = type.badge === 'PDF'
      ? '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M10 2h22l12 12v37a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" fill="currentColor"/><path d="M32 2v12h12" fill="#ffffff77"/><rect x="2" y="24" width="38" height="19" rx="3" fill="currentColor" stroke="#ffffff99"/><text x="21" y="38" text-anchor="middle" fill="white" font-size="12" font-weight="800">PDF</text></svg>'
      : '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M10 2h22l12 12v37a3 3 0 0 1-3 3H10a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Z" fill="currentColor"/><path d="M32 2v12h12" fill="#ffffff77"/><path d="M15 21h19M15 27h19M15 33h19M15 39h19" stroke="#ffffff55" stroke-width="2"/><rect x="2" y="19" width="25" height="24" rx="3" fill="currentColor" stroke="#ffffff99"/><path d="m9 25 9 12m0-12L9 37" stroke="white" stroke-width="3"/></svg>';
    card.innerHTML = `<div class="ag-empty-upload"><div class="ag-drop-top"><span class="ag-document-icon ${type.badge === 'PDF' ? 'ag-icon-pdf' : 'ag-icon-excel'}">${icon}</span></div><h3>${type.title}</h3><label class="ag-upload-button">Dosya Seç<input type="file" accept="${type.accept}" multiple></label></div><div class="ag-card-previews"></div>`;
    const input = card.querySelector('input');
    input.addEventListener('change', () => { addFiles(type, input.files); input.value = ''; });
    card.addEventListener('dragover', event => { event.preventDefault(); card.classList.add('ag-over'); });
    card.addEventListener('dragleave', event => { if (!card.contains(event.relatedTarget)) card.classList.remove('ag-over'); });
    card.addEventListener('drop', event => { event.preventDefault(); card.classList.remove('ag-over'); addFiles(type, event.dataTransfer.files); });
    grid.append(card);
  });
  const activePreviews = new Set();
  let clearGeneration = 0;
  let dbPromise;
  function database() {
    if (!dbPromise) dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(window.SWWorkspace.databaseName('arge-dagilimlari'), 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('files', {keyPath:'id'}); const meta = req.result.createObjectStore('metadata', {keyPath:'id'}); meta.createIndex('year', 'year'); };
      req.onsuccess = () => { req.result.onversionchange = () => req.result.close(); resolve(req.result); };
      req.onerror = () => reject(req.error); req.onblocked = () => reject(new Error('Arşiv başka bir sekmede kullanılıyor.'));
    }).catch(error => { dbPromise = null; throw error; });
    return dbPromise;
  }
  function validYear() { const n = Number(year.value); return Number.isInteger(n) && n >= 2000 && n <= 2100 ? n : null; }
  let statusTimer;
  function say(message, isError = false, notify = false) {
    if (!isError && !notify) return;
    clearTimeout(statusTimer); status.textContent = message; status.classList.toggle('ag-error', isError); status.hidden = false;
    statusTimer = setTimeout(() => { status.hidden = true; }, 5000);
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !status.hidden) { clearTimeout(statusTimer); status.hidden = true; } });
  async function prepareAdamay(file, selectedYear, selectedMonth) {
    if (!window.XLSX || !window.ExcelJS || !window.SWArgeAdamAy) throw new Error('Excel araçları yüklenemedi; sayfayı yenileyip tekrar dene.');
    const book = window.XLSX.read(await file.arrayBuffer(), {type:'array', cellFormula:true, cellStyles:true});
    const data = window.SWArgeAdamAy.extract(book, selectedMonth, window.XLSX);
    const bytes = await window.SWArgeAdamAy.make(data, selectedYear, selectedMonth, window.ExcelJS);
    return new Blob([bytes], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  // Maaş hücrelerine örnek satırın tüm Excel biçemini uygula; değerleri ve
  // çalışma kitabının diğer özelliklerini yeniden yazmadan koru.
  async function formatSalaryCells(blob) {
    if (!window.XLSX || !window.JSZip) throw new Error('Excel araçları yüklenemedi.');
    const bytes = await blob.arrayBuffer();
    const book = window.XLSX.read(bytes, {type:'array', cellStyles:true});
    const zip = await window.JSZip.loadAsync(bytes);
    const parse = text => new DOMParser().parseFromString(text, 'application/xml');
    const workbookXml = parse(await zip.file('xl/workbook.xml').async('string'));
    const relsXml = parse(await zip.file('xl/_rels/workbook.xml.rels').async('string'));
    const relations = new Map(Array.from(relsXml.getElementsByTagNameNS('*', 'Relationship'), el => [el.getAttribute('Id'), el.getAttribute('Target')]));
    const paths = new Map(Array.from(workbookXml.getElementsByTagNameNS('*', 'sheet'), el => {
      const id = el.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || el.getAttribute('r:id');
      const target = relations.get(id) || '';
      return [el.getAttribute('name'), target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, '')];
    }));
    const norm = value => String(value == null ? '' : value).trim().toLocaleUpperCase('tr-TR').replace(/\s+/g, ' ');
    const cells = [], xmlByPath = new Map(), rowsByPath = new Map(); let example = null;
    for (const name of book.SheetNames) {
      const sheet = book.Sheets[name], path = paths.get(name), entry = path && zip.file(path);
      if (!sheet['!ref'] || !entry) continue;
      const range = window.XLSX.utils.decode_range(sheet['!ref']);
      const headers = [];
      for (let r = range.s.r; r <= Math.min(range.e.r, 100); r++) {
        for (let c = range.s.c; c <= Math.min(range.e.c - 2, 150); c++) {
          const value = (row, col) => norm(sheet[window.XLSX.utils.encode_cell({r:row,c:col})]?.v);
          if (value(r,c) === 'ADI' && value(r,c+1) === 'SOYADI') headers.push({r,c});
        }
      }
      if (!headers.length) continue;
      const xml = await entry.async('string'), tags = new Map();
      xml.replace(/<c\b[^>]*\br="([A-Z]+[0-9]+)"[^>]*>/g, (tag, address) => { tags.set(address, tag); return tag; });
      xmlByPath.set(path, xml);
      const personnelRows = new Set();
      rowsByPath.set(path, personnelRows);
      for (const header of headers) {
        const blockRows = [], namedRows = [];
        let foundTotal = false;
        for (let r = header.r + 1; r <= Math.min(range.e.r, header.r + 500); r++) {
          const get = c => sheet[window.XLSX.utils.encode_cell({r,c})];
          const first = norm(get(header.c)?.v), last = norm(get(header.c+1)?.v);
          const amount = get(header.c+2), address = window.XLSX.utils.encode_cell({r,c:header.c+2});
          if (norm(amount?.v).includes('TOPLAM ADAM/AY')) { foundTotal = true; break; }
          blockRows.push(r + 1);
          if (first && last) namedRows.push(r + 1);
          if (!first || !last || !amount || (amount.t !== 'n' && !amount.f) || !tags.has(address)) continue;
          cells.push({path,address});
          if (first === 'SELİM' && last === 'SÜZER') example = (tags.get(address).match(/\bs="([0-9]+)"/) || [])[1] || '0';
        }
        for (const row of (foundTotal ? blockRows : namedRows)) personnelRows.add(row);
      }
    }
    if (example == null) say('Selim Süzer’in örnek maaş biçimi bulunamadı; mevcut maaş biçimleri korundu.', true);
    for (const [path, xml] of xmlByPath) {
      const addresses = new Set(cells.filter(cell => cell.path === path).map(cell => cell.address));
      let updated = xml.replace(/<c\b[^>]*\br="([A-Z]+[0-9]+)"[^>]*>/g, (tag, address) => {
        if (example == null || !addresses.has(address)) return tag;
        return tag.replace(/\s+s="[^"]*"/, '').replace(/(\s*\/?>)$/, ` s="${example}"$1`);
      });
      const missingRows = new Set(rowsByPath.get(path));
      updated = updated.replace(/<row\b[^>]*\br="([0-9]+)"[^>]*>/g, (tag, number) => {
        if (!missingRows.delete(Number(number))) return tag;
        return tag.replace(/\s+(?:ht|customHeight)="[^"]*"/g, '').replace(/(\s*\/?>)$/, ' ht="16" customHeight="1"$1');
      });
      for (const number of missingRows) {
        let inserted = false;
        updated = updated.replace(/<row\b[^>]*\br="([0-9]+)"[^>]*>|<\/sheetData>/g, (tag, next) => {
          if (inserted || (next && Number(next) < number)) return tag;
          inserted = true;
          return `<row r="${number}" ht="16" customHeight="1"/>${tag}`;
        });
      }
      if (updated !== xml) zip.file(path, updated);
    }
    return new Blob([await zip.generateAsync({type:'arraybuffer'})], {type:blob.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  const updatedDagilim = new Map();
  const updatedAdamay = new Map();
  async function currentBlob(item, data) {
    if (item.derivedFrom) return data.blob;
    if (item.type === 'dagilim') {
      if (!updatedDagilim.has(item.id)) updatedDagilim.set(item.id, formatSalaryCells(data.blob).catch(error => { say(`Maaş biçimi uygulanamadı: ${error.message || 'Dosya biçimi desteklenmiyor.'} Orijinal dosya gösteriliyor.`, true); return data.blob; }));
      return updatedDagilim.get(item.id);
    }
    if (item.type !== 'adamay' || !data.originalBlob || data.formatVersion === 2) return data.blob;
    if (!updatedAdamay.has(item.id)) {
      const promise = prepareAdamay(data.originalBlob, item.year, item.month).catch(error => { updatedAdamay.delete(item.id); throw error; });
      updatedAdamay.set(item.id, promise);
    }
    return updatedAdamay.get(item.id);
  }
  async function addFiles(type, files) {
    const selectedYear = validYear(), selectedMonth = Number(month.value), chosen = Array.from(files || []);
    const generation = clearGeneration;
    if (!chosen.length) return;
    if (!selectedYear) { say('Lütfen 2000 ile 2100 arasında bir yıl seç.', true); year.focus(); return; }
    if (chosen.some(file => !type.ext.test(file.name))) { say(`${type.title} için yalnızca ${type.badge} dosyası seç.`, true); return; }
    try {
      const prepared = [];
      for (const file of chosen) {
        if (type.id !== 'adamay') { prepared.push({blob:file, name:file.name}); continue; }
        say(`${file.name} düzenleniyor…`);
        const blob = await prepareAdamay(file, selectedYear, selectedMonth);
        prepared.push({blob, originalBlob:file, originalName:file.name, name:`${file.name.replace(/\.[^.]+$/, '')} - ${months[selectedMonth-1]} ${selectedYear}.xlsx`});
      }
      const db = await database();
      if (generation !== clearGeneration) return;
      const createdIds = [];
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['files','metadata'], 'readwrite');
        for (const file of prepared) {
          const id = crypto.randomUUID();
          createdIds.push(id);
          tx.objectStore('metadata').add({id, year:selectedYear, month:selectedMonth, type:type.id, name:file.name, size:file.blob.size, created:Date.now(), hasOriginal:!!file.originalBlob});
          tx.objectStore('files').add({id, blob:file.blob, originalBlob:file.originalBlob, originalName:file.originalName, formatVersion:file.originalBlob ? 2 : undefined});
        }
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Kayıt tamamlanamadı.'));
      });
      if (generation !== clearGeneration) return;
      createdIds.forEach(id => activePreviews.add(id));
      say(`${chosen.length} dosya ${months[selectedMonth-1]} ${selectedYear} dönemi için kaydedildi.`); await refresh(); scheduleAuto();
    } catch (error) { say(`Dosya işlenemedi: ${error.message || 'Tarayıcı depolama alanını ve izinlerini kontrol et.'}`, true); }
  }
  let autoRunning=false, autoPending=false;
  function scheduleAuto() {
    autoPending=true;
    if(autoRunning) return;
    autoRunning=true;
    (async()=>{while(autoPending){autoPending=false;await processDistribution();}})().finally(()=>{autoRunning=false;if(autoPending)scheduleAuto();});
  }
  async function pdfPages(blob, selectedYear, selectedMonth) {
    if(!window.pdfjsLib) await import('./pdf-loader.mjs');
    if(!window.pdfjsLib) throw Error('PDF okuyucu henüz hazır değil; sayfayı yenileyip tekrar dene.');
    const pdf=await window.pdfjsLib.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false}).promise;
    try {
      if(pdf.numPages>100) throw Error('PDF sayfa sınırını aşıyor.');
      const pages=[];for(let i=1;i<=pdf.numPages;i++) pages.push((await (await pdf.getPage(i)).getTextContent()).items);
      const period=new RegExp(`^${selectedYear}\\s*[/.-]\\s*0?${selectedMonth}$`);
      if(!pages.some(items=>items.some(item=>period.test(String(item.str||'').trim())))) throw Error('PDF dönemi seçilen ay ve yılla eşleşmiyor.');
      return pages;
    } finally {await pdf.destroy();}
  }
  function incentiveFromPdf(pages) {
    const found=[];
    for(const items of pages) for(const label of items) {
      if(!/0?5746\s+SAYILI/i.test(label.str||'') || !/İNDİRİMİ/i.test(label.str||'')) continue;
      const values=items.filter(item=>Array.isArray(item.transform) && item.transform[4]>label.transform[4] && Math.abs(item.transform[5]-label.transform[5])<3 && /^\d{1,3}(?:\.\d{3})*,\d{2}$|^\d+,\d{2}$/.test(String(item.str||'').trim()));
      if(values.length===1) found.push(Number(values[0].str.replace(/\./g,'').replace(',','.')));
    }
    if(found.length!==1) throw Error('5746 teşvik tutarı tahakkuk fişinde tek olarak bulunamadı.');
    return found[0];
  }
  async function processDistribution() {
    const selectedYear=validYear(), selectedMonth=Number(month.value), generation=clearGeneration;
    if(!selectedYear) return;
    try {
      const db=await database();
      const records=await new Promise((resolve,reject)=>{const req=db.transaction('metadata').objectStore('metadata').index('year').getAll(selectedYear);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
      const current=records.filter(item=>item.month===selectedMonth && activePreviews.has(item.id)).sort((a,b)=>b.created-a.created);
      const input=['dagilim','adamay','5746','tahakkuk','sgdp'].map(type=>current.find(item=>item.type===type && !item.derivedFrom));
      if(input.some(item=>!item)) { const names=['Dağılım Excel’i','Adam/Ay','5746 hizmet listesi','5746 tahakkuk fişi','SGDP hizmet listesi']; say('Otomatik işlem için beklenen belgeler: '+names.filter((name,index)=>!input[index]).join(', ')+'.'); return; }
      const signature='arge-227|'+input.map(item=>item.id).join('|');
      if(current.some(item=>item.derivedFrom===signature)) return;
      say('Dönem belgeleri karşılaştırılıyor ve dağılım hazırlanıyor…');
      const files=await Promise.all(input.map(item=>new Promise((resolve,reject)=>{const req=db.transaction('files').objectStore('files').get(item.id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);})));
      if(files.some(file=>!file?.blob)) throw Error('Yüklenen dosyalardan biri bulunamadı.');
      if(!files[1].originalBlob) throw Error('Adam/Ay ham dosyası bulunamadı; dosyayı yeniden yükle.');
      const [servicePages,taxPages,sgdpPages]=await Promise.all([pdfPages(files[2].blob,selectedYear,selectedMonth),pdfPages(files[3].blob,selectedYear,selectedMonth),pdfPages(files[4].blob,selectedYear,selectedMonth)]);
      const service=window.SWArgeAdamAy.extractServicePeople(servicePages), tax=incentiveFromPdf(taxPages);
      const adamBook=window.XLSX.read(await files[1].originalBlob.arrayBuffer(),{type:'array',cellStyles:true,cellFormula:true});
      const adam=window.SWArgeAdamAy.extract(adamBook,selectedMonth,window.XLSX);
      const original=files[0].blob, book=window.XLSX.read(await original.arrayBuffer(),{type:'array',cellStyles:true,cellFormula:true});
      const plan=window.SWArgeAdamAy.planDistribution(book,selectedYear,selectedMonth,service,adam,window.XLSX,window.SWArgeAdamAy.extractServicePeople(sgdpPages));
      const difference=Math.abs(plan.incentive-tax);
      if(difference>0.05) throw Error(`Hesaplanan teşvik tahakkuktan ${difference.toFixed(2)} TL farklı; kaynakları kontrol et.`);
      if(/\.xls$/i.test(input[0].name)) throw Error('Dağılım dosyasını .xlsx veya .xlsm olarak kaydedip yeniden yükle.');
      const output=await window.SWArgeAdamAy.writeDistribution(original,plan,window.JSZip,DOMParser,XMLSerializer);
      if(generation!==clearGeneration || selectedYear!==validYear() || selectedMonth!==Number(month.value) || autoPending) return;
      const id=crypto.randomUUID(), extension=/\.xlsm$/i.test(input[0].name)?'xlsm':'xlsx', name=`${input[0].name.replace(/\.[^.]+$/,'')} - ${months[selectedMonth-1]} ${selectedYear} işlenmiş.${extension}`;
      await new Promise((resolve,reject)=>{const tx=db.transaction(['files','metadata'],'readwrite');tx.objectStore('metadata').add({id,year:selectedYear,month:selectedMonth,type:'dagilim',name,size:output.size,created:Date.now(),derivedFrom:signature});tx.objectStore('files').add({id,blob:output});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
      activePreviews.add(id);await refresh();
      const currency=n=>n.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2});
      say(`Dağılım hazır. Teşvik: ${currency(plan.incentive)} TL; tahakkuk: ${currency(tax)} TL.${plan.warnings.length?' Kontrol: '+plan.warnings.join(' '):''}`,false,true);
    } catch(error) {if(generation===clearGeneration && selectedYear===validYear() && selectedMonth===Number(month.value)) say(`Dağılım hazırlanamadı: ${error.message || 'Dosyalar kontrol edilmeli.'}`,true);}
  }
  function button(label, handler) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', handler); return b; }
  async function download(item, original = false) {
    try {
      const db = await database();
      const data = await new Promise((resolve,reject) => { const req = db.transaction('files').objectStore('files').get(item.id); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      if (!data) throw new Error('Dosya bulunamadı');
      const blob = original ? data.originalBlob : await currentBlob(item, data); if (!blob) throw new Error('Dosya bulunamadı');
      const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = original ? data.originalName : item.name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { say('Dosya indirilemedi.', true); }
  }
  async function remove(item) {
    if (!confirm(`“${item.name}” arşivden silinsin mi?`)) return;
    try {
      const db = await database();
      await new Promise((resolve,reject) => { const tx = db.transaction(['files','metadata'], 'readwrite'); tx.objectStore('files').delete(item.id); tx.objectStore('metadata').delete(item.id); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
      say('Dosya arşivden silindi.'); await refresh();
    } catch { say('Dosya silinemedi.', true); }
  }
  const nav = document.querySelector('aside .nav-item[data-page="arge"]');
  const submenu = document.createElement('div'); submenu.className = 'sw-follow-submenu ag-submenu'; submenu.hidden = true;
  submenu.innerHTML = '<button type="button" data-ag-view="work">Dağılım Çalışması</button><button type="button" data-ag-view="archive">Dönem Arşivi</button>';
  nav.after(submenu); nav.setAttribute('aria-expanded', 'false');
  function showView(view) {
    $('#ag-work-view').hidden = view !== 'work'; $('.ag-archive').hidden = view !== 'archive';
    root.querySelector('.ag-hero h1').textContent = view === 'archive' ? 'Dönem Arşivi' : 'Ar-Ge Dağılımları';
    root.querySelector('.ag-hero p').textContent = view === 'archive' ? 'Yıllara göre kaydettiğin belgelere ulaş.' : 'Çalışacağın dönemi seç ve belgelerini yükle.';
    submenu.querySelectorAll('button').forEach(b => { const active = b.dataset.agView === view; b.classList.toggle('active', active); b.setAttribute('aria-current', active ? 'page' : 'false'); });
    refresh(); window.scrollTo(0, 0);
  }
  nav.addEventListener('click', () => { const opening = submenu.hidden; submenu.hidden = !opening; nav.setAttribute('aria-expanded', String(opening)); if (opening) showView('work'); });
  submenu.addEventListener('click', event => { const b = event.target.closest('[data-ag-view]'); if (!b) return; if (root.style.display === 'none') nav.click(); showView(b.dataset.agView); });
  document.querySelector('body > aside').addEventListener('click', event => { const other = event.target.closest('.nav-item'); if (other && other !== nav) { submenu.hidden = true; nav.setAttribute('aria-expanded', 'false'); } });
  let previewCleanups = [];
  function clearPreviews() { previewCleanups.forEach(cleanup => cleanup()); previewCleanups = []; grid.querySelectorAll('.ag-card-previews').forEach(container => container.replaceChildren()); }
  const defaultExcelThemes = ['#ffffff','#000000','#e7e6e6','#44546a','#5b9bd5','#ed7d31','#a5a5a5','#ffc000','#4472c4','#70ad47'];
  function workbookThemes(workbook) {
    const themes = [...defaultExcelThemes], xml = workbook._themes?.theme1;
    if (!xml) return themes;
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const scheme = doc.getElementsByTagNameNS('*', 'clrScheme')[0];
    if (!scheme) return themes;
    ['lt1','dk1','lt2','dk2','accent1','accent2','accent3','accent4','accent5','accent6'].forEach((name, index) => {
      const color = scheme.getElementsByTagNameNS('*', name)[0]?.firstElementChild;
      const value = color?.getAttribute('lastClr') || color?.getAttribute('val');
      if (/^[0-9a-f]{6}$/i.test(value || '')) themes[index] = `#${value}`;
    });
    return themes;
  }
  function localizedExcelText(display, cell) {
    const value = display?.w ?? (cell.value == null ? '' : cell.text || '');
    if (display?.t !== 'n' || window.XLSX.SSF.is_date(display.z || cell.numFmt || 'General')) return value;
    return String(value).replace(/\d[\d,.]*/g, number => number.replace(/[,.]/g, separator => separator === ',' ? '.' : ','));
  }
  function excelColor(color, fallback, themes) {
    if (!color) return fallback;
    const base = color.argb && /^[0-9a-f]{8}$/i.test(color.argb) ? '#' + color.argb.slice(2) : Number.isInteger(color.theme) ? themes[color.theme] : null;
    if (!base) return fallback;
    if (!Number.isFinite(color.tint) || color.tint === 0) return base;
    const rgb = [1, 3, 5].map(i => parseInt(base.slice(i, i + 2), 16) / 255);
    const max = Math.max(...rgb), min = Math.min(...rgb), lightness = (max + min) / 2;
    const adjusted = color.tint < 0 ? lightness * (1 + color.tint) : lightness * (1 - color.tint) + color.tint;
    if (max === min) { const value = Math.round(adjusted * 255).toString(16).padStart(2, '0'); return `#${value}${value}${value}`; }
    const saturation = (max - min) / (1 - Math.abs(2 * lightness - 1));
    const chroma = (1 - Math.abs(2 * adjusted - 1)) * saturation, original = max - min;
    const result = rgb.map(v => Math.round(((v - min) / original * chroma + adjusted - chroma / 2) * 255).toString(16).padStart(2, '0'));
    return `#${result.join('')}`;
  }
  function renderSheet(sheet, formattedSheet, viewport, themes) {
    viewport.replaceChildren();
    const maxRows = Math.min(sheet.rowCount, 500), maxCols = Math.min(sheet.columnCount, 150);
    const table = document.createElement('table'); table.className = 'ag-excel-table';
    const cols = document.createElement('colgroup');
    for (let c = 1; c <= maxCols; c++) {
      const column = sheet.getColumn(c), col = document.createElement('col');
      col.style.width = column.hidden ? '0px' : `${Math.max(25, Math.min(500, (column.width || 10) * 7 + 5))}px`;
      cols.append(col);
    }
    table.append(cols);
    const merges = new Map(), covered = new Set();
    for (const ref of sheet.model.merges || []) {
      const range = window.XLSX.utils.decode_range(ref);
      const r0 = range.s.r + 1, c0 = range.s.c + 1, r1 = Math.min(range.e.r + 1, maxRows), c1 = Math.min(range.e.c + 1, maxCols);
      merges.set(`${r0}:${c0}`, [r1-r0+1, c1-c0+1]);
      for (let r=r0; r<=r1; r++) for (let c=c0; c<=c1; c++) if (r!==r0 || c!==c0) covered.add(`${r}:${c}`);
    }
    const body = document.createElement('tbody');
    for (let r=1; r<=maxRows; r++) {
      const row = sheet.getRow(r); if (row.hidden) continue;
      const tr = document.createElement('tr'); if (row.height) tr.style.height = `${row.height * 4 / 3}px`;
      for (let c=1; c<=maxCols; c++) {
        if (sheet.getColumn(c).hidden || covered.has(`${r}:${c}`)) continue;
        const cell = row.getCell(c), td = document.createElement('td'), merged = merges.get(`${r}:${c}`);
        if (merged) { td.rowSpan = merged[0]; td.colSpan = merged[1]; }
        const display = formattedSheet?.[cell.address];
        td.textContent = localizedExcelText(display, cell);
        const font = cell.font || {}, align = cell.alignment || {}, fill = cell.fill || {}, borders = cell.border || {};
        td.style.backgroundColor = excelColor(fill.fgColor, '#ffffff', themes); td.style.color = excelColor(font.color, '#000000', themes);
        if (font.bold) td.style.fontWeight = 'bold'; if (font.italic) td.style.fontStyle = 'italic';
        if (font.underline) td.style.textDecoration = 'underline';
        if (font.size) td.style.fontSize = `${font.size * 4 / 3}px`;
        if (font.name) td.style.fontFamily = `"${font.name.replace(/["\\]/g, '')}", sans-serif`;
        if (align.horizontal && ['left','right','center','justify'].includes(align.horizontal)) td.style.textAlign = align.horizontal;
        if (align.vertical) td.style.verticalAlign = align.vertical === 'middle' ? 'middle' : align.vertical;
        if (align.wrapText) { td.style.whiteSpace = 'normal'; td.style.overflowWrap = 'anywhere'; }
        for (const side of ['top','right','bottom','left']) if (borders[side]?.style) {
          const weight = /thick|double/.test(borders[side].style) ? 3 : /medium/.test(borders[side].style) ? 2 : 1;
          td.style[`border${side[0].toUpperCase()+side.slice(1)}`] = `${weight}px solid ${excelColor(borders[side].color, '#000000', themes)}`;
        }
        if (align.textRotation && typeof align.textRotation === 'number') {
          const inner = document.createElement('span'); inner.textContent = td.textContent; inner.className = 'ag-excel-rotated'; td.replaceChildren(inner);
        }
        tr.append(td);
      }
      body.append(tr);
    }
    table.append(body); viewport.append(table);
    if (sheet.rowCount > maxRows || sheet.columnCount > maxCols) {
      const notice = document.createElement('p'); notice.className = 'ag-excel-limit'; notice.textContent = `Ön izlemede ilk ${maxRows} satır ve ${maxCols} sütun gösteriliyor; dosyanın tamamını indirebilirsin.`; viewport.append(notice);
    }
  }
  function addZoom(area, viewport, kind = 'Excel', onZoom) {
    let previewZoom = 50;
    const minimum = kind === 'PDF' ? 20 : 50;
    const toolbar = document.createElement('div'); toolbar.className = 'ag-zoom';
    let dragging = null;
    const hand = button('', () => {
      const enabled = hand.getAttribute('aria-pressed') !== 'true';
      hand.setAttribute('aria-pressed', String(enabled));
      viewport.classList.toggle('ag-pan-enabled', enabled);
      if (!enabled) { dragging = null; viewport.classList.remove('ag-panning'); }
    });
    hand.setAttribute('aria-label', `${kind} ön izlemesinde el aracıyla kaydır`);
    hand.setAttribute('aria-pressed', 'false'); hand.title = 'El aracıyla kaydır';
    hand.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 12V5a1.5 1.5 0 0 1 3 0v5-6a1.5 1.5 0 0 1 3 0v6-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6.5 7H12c-2 0-3.5-.8-4.7-2.4l-3-4a1.6 1.6 0 0 1 2.4-2.1L8 14z"/></svg>';
    viewport.addEventListener('pointerdown', event => {
      if (hand.getAttribute('aria-pressed') !== 'true' || event.button !== 0) return;
      dragging = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
      viewport.setPointerCapture(event.pointerId); viewport.classList.add('ag-panning'); event.preventDefault();
    });
    viewport.addEventListener('pointermove', event => {
      if (!dragging || dragging.id !== event.pointerId) return;
      viewport.scrollLeft = dragging.left - (event.clientX - dragging.x);
      viewport.scrollTop = dragging.top - (event.clientY - dragging.y);
    });
    const stopDragging = event => { if (dragging?.id === event.pointerId) { dragging = null; viewport.classList.remove('ag-panning'); } };
    viewport.addEventListener('pointerup', stopDragging); viewport.addEventListener('pointercancel', stopDragging); viewport.addEventListener('lostpointercapture', stopDragging);
    const apply = () => { viewport.style.setProperty('--ag-zoom', String(previewZoom / 100)); value.textContent = `${previewZoom}%`; minus.disabled = previewZoom <= minimum; plus.disabled = previewZoom >= 200; if (onZoom) onZoom(previewZoom / 100); };
    const minus = button('−', () => { previewZoom = Math.max(minimum, previewZoom - 10); apply(); }); minus.setAttribute('aria-label', `${kind} ön izlemesini uzaklaştır`);
    const value = document.createElement('span'); value.className = 'ag-zoom-value';
    const plus = button('+', () => { previewZoom = Math.min(200, previewZoom + 10); apply(); }); plus.setAttribute('aria-label', `${kind} ön izlemesini yakınlaştır`);
    minus.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M7 10h6"/></svg>'; plus.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M7 10h6M10 7v6"/></svg>';
    toolbar.append(hand, minus, value, plus); area.append(toolbar); apply();
  }
  async function previewPdf(blob, area) {
    if (!window.pdfjsLib) await import('./pdf-loader.mjs');
    if (!area.isConnected) return;
    const bytes = await blob.arrayBuffer();
    if (!area.isConnected) return;
    const loading = window.pdfjsLib.getDocument({ data: bytes, isEvalSupported: false });
    let closed = false, observer;
    const activeRenders = new Set();
    previewCleanups.push(() => { closed = true; observer?.disconnect(); activeRenders.forEach(task => task.cancel()); loading.destroy(); });
    const pdf = await loading.promise;
    if (closed || !area.isConnected) return;
    const first = await pdf.getPage(1);
    if (closed || !area.isConnected) return;
    const initial = first.getViewport({ scale: 1 });
    const viewport = document.createElement('div'); viewport.className = 'ag-pdf-viewport'; viewport.tabIndex = 0;
    viewport.setAttribute('aria-label', 'PDF ön izlemesi; yatay ve dikey kaydırılabilir');
    const pages = document.createElement('div'); pages.className = 'ag-pdf-pages'; viewport.append(pages);
    let zoom = 0.5, zoomTimer;
    area.replaceChildren(viewport); addZoom(area, viewport, 'PDF', value => {
      zoom = value; clearTimeout(zoomTimer);
      zoomTimer = setTimeout(() => pages.querySelectorAll('[data-rendered]').forEach(element => renderPage(element, true)), 180);
    });
    previewCleanups.push(() => clearTimeout(zoomTimer));
    const renderPage = async (element, redraw = false) => {
      if (closed || (element.dataset.rendered && !redraw)) return;
      const revision = (Number(element.dataset.revision) || 0) + 1; element.dataset.revision = revision;
      element.dataset.rendered = 'true';
      try {
        const page = await pdf.getPage(Number(element.dataset.page));
        if (closed || !element.isConnected) return;
        const size = page.getViewport({ scale: 1 });
        const resolution = Math.min((window.devicePixelRatio || 1) * Math.max(1, zoom), 4, Math.sqrt(16000000 / (size.width * size.height)));
        const canvas = document.createElement('canvas'); canvas.width = Math.ceil(size.width * resolution); canvas.height = Math.ceil(size.height * resolution);
        canvas.style.width = `${size.width}px`; canvas.style.height = `${size.height}px`;
        element.style.width = `${size.width}px`; element.style.height = `${size.height}px`;
        const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: size, transform: [resolution, 0, 0, resolution, 0, 0] });
        activeRenders.add(task); try { await task.promise; if (!closed && element.isConnected && Number(element.dataset.revision) === revision) element.replaceChildren(canvas); } finally { activeRenders.delete(task); }
      } catch (error) { if (!closed && element.isConnected && Number(element.dataset.revision) === revision && !element.firstChild) element.textContent = 'Sayfa görüntülenemedi.'; }
    };
    if ('IntersectionObserver' in window) observer = new IntersectionObserver(entries => entries.forEach(entry => { if (entry.isIntersecting) { observer.unobserve(entry.target); renderPage(entry.target); } }), { root: viewport, rootMargin: '300px' });
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = document.createElement('div'); page.className = 'ag-pdf-page'; page.dataset.page = number;
      page.style.width = `${initial.width}px`; page.style.height = `${initial.height}px`; pages.append(page);
      if (observer) observer.observe(page); else renderPage(page);
    }
  }
  async function previewFile(item, area) {
    area.textContent = 'Ön izleme hazırlanıyor…';
    try {
      const db = await database();
      const data = await new Promise((resolve,reject) => { const req = db.transaction('files').objectStore('files').get(item.id); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      if (!data?.blob || !area.isConnected) return;
      const blob = await currentBlob(item, data);
      if (!area.isConnected) return;
      area.replaceChildren();
      if (/\.pdf$/i.test(item.name)) {
        await previewPdf(blob, area); return;
      }
      if (!window.XLSX || !window.ExcelJS) throw Error('Excel görüntüleyici yüklenemedi');
      const bytes = await blob.arrayBuffer();
      const formatted = window.XLSX.read(bytes, {type:'array', cellFormula:true, cellNF:true});
      if (!area.isConnected) return;
      if (/\.xls$/i.test(item.name)) {
        const sheet = formatted.Sheets[formatted.SheetNames[0]];
        const table = document.createElement('table'); table.className = 'ag-excel-table';
        const rows = window.XLSX.utils.sheet_to_json(sheet, {header:1, raw:false, defval:'', blankrows:true});
        rows.slice(0,500).forEach(row => { const tr = document.createElement('tr'); row.slice(0,150).forEach(value => { const td = document.createElement('td'); td.textContent = String(value); tr.append(td); }); table.append(tr); });
        const viewport = document.createElement('div'); viewport.className = 'ag-excel-viewport'; viewport.append(table);
        const notice = document.createElement('p'); notice.textContent = 'Eski .xls biçiminde renkler gösterilemiyor. Biçimli ön izleme için dosyayı .xlsx olarak kaydet.';
        area.append(viewport, notice); addZoom(area, viewport); return;
      }
      const workbook = new window.ExcelJS.Workbook(); await workbook.xlsx.load(bytes);
      if (!area.isConnected) return;
      const themes = workbookThemes(workbook);
      const sheets = workbook.worksheets.filter(sheet => sheet.state === 'visible');
      if (!sheets.length) throw Error('Görünür sayfa bulunamadı');
      const viewport = document.createElement('div'); viewport.className = 'ag-excel-viewport'; viewport.tabIndex = 0; viewport.setAttribute('aria-label', 'Excel ön izlemesi; yatay ve dikey kaydırılabilir');
      const tabs = document.createElement('div'); tabs.className = 'ag-excel-tabs';
      for (const sheet of sheets) {
        const tab = button(sheet.name, () => { tabs.querySelectorAll('button').forEach(b => b.classList.remove('active')); tab.classList.add('active'); renderSheet(sheet, formatted.Sheets[sheet.name], viewport, themes); });
        tabs.append(tab);
      }
      area.append(viewport, tabs); addZoom(area, viewport); tabs.firstElementChild.click();
    } catch { if (area.isConnected) area.textContent = 'Ön izleme açılamadı. Dosyayı indirerek açabilirsin.'; }
  }
  function renderPreviews(records) {
    clearPreviews();
    const currentRecords = records.filter(item => item.month === Number(month.value) && activePreviews.has(item.id)).sort((a, b) => b.created - a.created);
    const inputs=['dagilim','adamay','5746','tahakkuk','sgdp'].map(type=>currentRecords.find(item=>item.type===type && !item.derivedFrom));
    const signature=inputs.every(Boolean) ? 'arge-227|'+inputs.map(item=>item.id).join('|') : null;
    grid.querySelectorAll('.ag-drop').forEach(frame => {
      frame.classList.remove('ag-loaded'); frame.querySelector('.ag-frame-actions')?.remove();
      const item = frame.dataset.type === 'dagilim' ? (currentRecords.find(record => record.derivedFrom === signature && signature) || inputs[0]) : currentRecords.find(record => record.type === frame.dataset.type && !record.derivedFrom);
      if (!item) return;
      frame.classList.add('ag-loaded');
      const actions = document.createElement('div'); actions.className = 'ag-frame-actions';
      const choose = document.createElement('label'); choose.className = 'ag-change-file'; choose.textContent = 'Dosya değiştir';
      choose.addEventListener('click', () => frame.querySelector('input[type=file]').click());
      const get = button('↓ İndir', () => download(item)); get.setAttribute('aria-label', `${item.name} dosyasını indir`);
      actions.append(choose); if (frame.dataset.type !== 'dagilim' || !signature || item.derivedFrom === signature) actions.append(get); frame.append(actions);
      const container = frame.querySelector('.ag-card-previews');
      const area = document.createElement('div'); area.className = 'ag-preview-body'; container.append(area);
      previewFile(item, area);
    });
  }
  let generation = 0;
  async function refresh() {
    const selectedYear = validYear(), archiveSelectedYear = Number(archiveYear.value), current = ++generation;
    list.replaceChildren(); $('#ag-count').textContent = '';
    if (!selectedYear) { list.textContent = 'Geçerli bir yıl seç.'; return; }
    try {
      const db = await database();
      const readYear = value => new Promise((resolve,reject) => { const req = db.transaction('metadata').objectStore('metadata').index('year').getAll(value); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      const records = await readYear(selectedYear); const archived = archiveSelectedYear === selectedYear ? records.slice() : (archiveSelectedYear >= 2000 && archiveSelectedYear <= 2100 ? await readYear(archiveSelectedYear) : []);
      if (current !== generation) return;
      renderPreviews(records); archived.sort((a,b) => b.month-a.month || b.created-a.created);
      $('#ag-count').textContent = `${archived.length} dosya`;
      if (!archived.length) { const empty = document.createElement('div'); empty.className = 'ag-empty'; empty.textContent = 'Bu yıl için henüz belge yüklenmedi.'; list.append(empty); return; }
      let previousMonth;
      archived.forEach(item => {
        if (previousMonth !== item.month) { const heading = document.createElement('h3'); heading.className = 'ag-month'; heading.textContent = `${months[item.month-1]} ${archiveSelectedYear}`; list.append(heading); previousMonth = item.month; }
        const row = document.createElement('div'); row.className = 'ag-row';
        const icon = document.createElement('span'); icon.className = 'ag-row-icon'; icon.textContent = /\.pdf$/i.test(item.name) ? 'PDF' : 'XLS';
        const info = document.createElement('div'); info.className = 'ag-file-info'; const name = document.createElement('strong'); name.textContent = item.name; const detail = document.createElement('span'); detail.textContent = `${types.find(t => t.id === item.type)?.title || 'Belge'} · ${Math.max(1, Math.ceil(item.size/1024))} KB`; info.append(name,detail);
        const actions = document.createElement('div'); actions.className = 'ag-actions'; const d = button('İndir', () => download(item)), del = button('Sil', () => remove(item)); d.setAttribute('aria-label', `${item.name} indir`); del.setAttribute('aria-label', `${item.name} sil`); actions.append(d); if (item.hasOriginal) actions.append(button('Ham dosya', () => download(item, true))); actions.append(del); row.append(icon,info,actions); list.append(row);
      });
    } catch { if (current === generation) { list.textContent = 'Arşiv açılamadı.'; say('Tarayıcı depolama alanına erişilemiyor.', true); } }
  }
  $('#ag-clear').addEventListener('click', async () => {
    const selectedYear = validYear(), selectedMonth = Number(month.value);
    clearGeneration++;
    try {
      const db = await database();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['files', 'metadata'], 'readwrite');
        const metadata = tx.objectStore('metadata');
        const request = metadata.index('year').openCursor(selectedYear);
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          if (cursor.value.month === selectedMonth) {
            activePreviews.delete(cursor.value.id);
            tx.objectStore('files').delete(cursor.value.id);
            cursor.delete();
          }
          cursor.continue();
        };
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
      });
      await refresh();
      say('Seçili dönemin dosyaları tamamen temizlendi.');
    } catch { say('Dönem dosyaları temizlenemedi.', true); }
  });
  year.addEventListener('input', () => { archiveYear.value = year.value; refresh(); }); archiveYear.addEventListener('input', refresh); month.addEventListener('change', refresh); refresh();
})();
