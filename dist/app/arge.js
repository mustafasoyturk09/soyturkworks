(() => {
  'use strict';
  const root = document.getElementById('page-arge');
  if (!root || !window.SWWorkspace) return;
  const excelExtension = /\.(xlsx|xlsm|xls)$/i;
  const types = [
    { id: 'dagilim', title: 'Ar-Ge dağılım Excel’i', detail: 'Döneme ait çalışma dosyası', accept: '.xls,.xlsx,.xlsm', ext: excelExtension, badge: 'EXCEL' },
    { id: 'adamay', title: 'Proje Adam Ay Excel’i', detail: 'Personelin projelere dağılımı', accept: '.xls,.xlsx,.xlsm', ext: excelExtension, badge: 'EXCEL' },
    { id: 'payroll', title: 'Personel tahakkuk listesi', detail: 'Döneme ait ücret ve ödemeler', accept: '.xls,.xlsx,.xlsm', ext: excelExtension, badge: 'EXCEL' },
    { id: '5746', title: '5746 hizmet listesi', detail: 'Personel ve kazanç bilgileri', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'sgdp', title: 'SGDP hizmet listesi', detail: 'Güngör Yılmaz kazanç bilgisi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'tahakkuk', title: '5746 tahakkuk fişi', detail: 'Teşvik tutarı kontrol belgesi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' }
  ];
  const distributionTypes = ['dagilim','adamay','5746','tahakkuk','sgdp','payroll'];
  const distributionSignature = (inputs, declaration) => inputs.every(Boolean) ? 'arge-229|' + inputs.map(item => item.id).join('|') + '|' + (declaration?.id || '') : null;
  const months = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  root.innerHTML = `<div class="ag-shell">
    <header class="ag-hero"><div><h1>Ar-Ge Dağılımları</h1></div></header>
    <div id="ag-work-view"><section class="ag-period" aria-labelledby="ag-period-title"><div><h2 id="ag-period-title">Çalışma dönemini seç</h2></div><div class="ag-selects"><label><input id="ag-year" aria-label="Yıl" type="number" min="2000" max="2100" inputmode="numeric"></label><input id="ag-month" type="hidden" value=""><button type="button" class="ag-clear ef-trash" id="ag-clear" aria-label="Çalışma ekranını temizle"><svg class="ef-trash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><g class="ef-trash-lid"><path d="M4.5 6.5h15M9 6.5V4.7c0-.7.6-1.2 1.3-1.2h3.4c.7 0 1.3.5 1.3 1.2v1.8"/></g><path d="M6.5 8.2l.7 10.1c.1 1.2 1 2.2 2.3 2.2h5c1.3 0 2.2-1 2.3-2.2l.7-10.1M10 10.5v6.4M14 10.5v6.4"/></svg><span class="ef-trash-tip">Temizle</span></button></div><div class="ag-months" role="group" aria-label="Çalışılacak ay"></div></section>
    <section class="ag-upload" aria-label="Dönem belgeleri"><div class="ag-book-stage"><button class="ag-bulk" id="ag-bulk" type="button" aria-label="Dosya seç; dönem belgeleri için çift tıkla veya dosyaları buraya bırak"><span class="ag-paper-art" aria-hidden="true"><i></i>${Array.from({length:12}, (_, i) => `<b class="ag-storm-sheet ag-storm-sheet-${i % 4}"></b>`).join('')}</span></button></div><section class="ag-missing" id="ag-missing" aria-live="polite" hidden><h3>Eksik Belgeler</h3><ol id="ag-missing-list"></ol></section><dialog class="ag-loose-dialog" id="ag-loose-dialog" aria-labelledby="ag-loose-title"><div class="ag-dialog-head"><h2 id="ag-loose-title">Dönem belgeleri</h2><div class="ag-dialog-actions"><label class="ag-bulk-button">Dosya ekle<input id="ag-bulk-input" type="file" multiple hidden></label><button type="button" id="ag-loose-close" aria-label="Kapat">×</button></div></div><div id="ag-loose" class="ag-loose"></div><div class="ag-dialog-footer"><button type="button" id="ag-loose-cancel">Vazgeç</button></div></dialog><p class="ag-feedback" id="ag-work-feedback" role="status" hidden></p><p class="ag-feedback" id="ag-distribution-feedback" role="status" hidden></p><div class="ag-grid" id="ag-grid"></div></section>
    </div>
    <section class="ag-archive" hidden aria-labelledby="ag-archive-title"><div class="ag-heading"><div class="ag-archive-heading"><h2 id="ag-archive-title">Yıllık Belge Arşivi</h2><span class="ag-count" id="ag-count"></span></div><div class="ag-archive-tools"><label class="ag-year-select"><select id="ag-archive-year" aria-label="Arşiv yılı"></select></label><button type="button" class="ag-clear ef-trash" id="ag-archive-clear" aria-label="Tüm arşivi temizle"><svg class="ef-trash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><g class="ef-trash-lid"><path d="M4.5 6.5h15M9 6.5V4.7c0-.7.6-1.2 1.3-1.2h3.4c.7 0 1.3.5 1.3 1.2v1.8"/></g><path d="M6.5 8.2l.7 10.1c.1 1.2 1 2.2 2.3 2.2h5c1.3 0 2.2-1 2.3-2.2l.7-10.1M10 10.5v6.4M14 10.5v6.4"/></svg><span class="ef-trash-tip">Tümünü temizle</span></button></div></div><p class="ag-feedback" id="ag-archive-feedback" role="status" hidden></p><div id="ag-list"></div></section>
    <section class="ag-payroll" hidden aria-labelledby="ag-payroll-title">
      <div class="ag-pay-intro"><h2 id="ag-payroll-title">Ücret Tahakkuku</h2><div class="ag-pay-period" aria-label="Seçili çalışma dönemi"><span id="ag-pay-period" role="status"></span></div></div>
      <div class="ag-pay-content"><div class="ag-pay-section-head"><h3>DÖNEM BELGELERİ</h3></div>
      <div class="ag-pay-files" id="ag-pay-files"></div><div class="ag-pay-actions"><button type="button" id="ag-pay-read">Belgeleri Oku</button><button type="button" id="ag-pay-code-import">335 kodlarını yükle</button><input id="ag-pay-code-file" type="file" accept=".json,application/json" hidden><button type="button" id="ag-pay-import" hidden tabindex="-1">Logo XML</button><input type="file" id="ag-pay-xml" accept=".xml,text/xml,application/xml" hidden><button type="button" id="ag-pay-clear" class="ag-clear ef-trash" aria-label="Fiş çalışmasını temizle"><svg class="ef-trash-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true"><g class="ef-trash-lid"><path d="M4.5 6.5h15M9 6.5V4.7c0-.7.6-1.2 1.3-1.2h3.4c.7 0 1.3.5 1.3 1.2v1.8"/></g><path d="M6.5 8.2l.7 10.1c.1 1.2 1 2.2 2.3 2.2h5c1.3 0 2.2-1 2.3-2.2l.7-10.1M10 10.5v6.4M14 10.5v6.4"/></svg><span class="ef-trash-tip">Fişi temizle</span></button></div><p class="ag-feedback" id="ag-pay-feedback" role="status"></p><div id="ag-pay-people"></div><div id="ag-pay-result"></div></div></section>
  </div>`;
  const $ = s => root.querySelector(s);
  const year = $('#ag-year'), month = $('#ag-month'), list = $('#ag-list');
  const archiveYear = $('#ag-archive-year');
  const now = new Date(); year.value = now.getFullYear();
  function setArchiveYear(value) {
    const selected = Math.max(2000, Math.min(2100, Number(value) || now.getFullYear()));
    archiveYear.replaceChildren();
    for (let candidate = Math.min(2100, selected + 5); candidate >= Math.max(2000, selected - 5); candidate--) {
      archiveYear.add(new Option(String(candidate), String(candidate)));
    }
    archiveYear.value = String(selected);
  }
  setArchiveYear(year.value);
  const monthButtons = $('.ag-months');
  months.forEach((name, i) => {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = name;
    button.style.setProperty('--month-color', ['#58b8ff','#b18aff','#ff718f','#ffb75e','#64d8aa','#55d7df','#ff8e70','#d68aff','#e0c568','#71a8ff','#e789bd','#83d68c'][i]);
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      month.value = month.value === String(i + 1) ? '' : String(i + 1);
      monthButtons.classList.toggle('has-selection', !!month.value);
      monthButtons.querySelectorAll('button').forEach((item, index) => item.setAttribute('aria-pressed', String(month.value === String(index + 1))));
      selectPeriod();
    });
    monthButtons.append(button);
  });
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
  const workFeedback = $('#ag-work-feedback'), distributionFeedback = $('#ag-distribution-feedback');
  const periodNotice = document.createElement('div'), genieSmoke = document.createElement('div');
  periodNotice.id = 'ag-period-notice';
  periodNotice.hidden = genieSmoke.hidden = true;
  periodNotice.setAttribute('role', 'status');
  periodNotice.innerHTML = '<div class="ag-genie-content"><img class="ag-genie" alt=""><strong></strong></div>';
  genieSmoke.className = 'ag-genie-smoke';
  genieSmoke.setAttribute('aria-hidden', 'true');
  document.body.append(genieSmoke, periodNotice);
  const genieImage = periodNotice.querySelector('img'), genieMessage = periodNotice.querySelector('strong');
  let periodNoticeTimer;
  function hidePeriodNotice() {
    clearTimeout(periodNoticeTimer);
    periodNotice.hidden = genieSmoke.hidden = true;
    periodNotice.classList.remove('is-dissolving');
    genieSmoke.classList.remove('is-returning');
  }
  function dissolvePeriodNotice() {
    periodNotice.classList.add('is-dissolving');
    genieSmoke.classList.add('is-returning');
    periodNoticeTimer = setTimeout(hidePeriodNotice, 1500);
  }
  function showGenie(message, announce = false) {
    if (!root.getClientRects().length) return;
    hidePeriodNotice();
    if (!genieImage.hasAttribute('src')) genieImage.src = '/assets/brand/arge-cin.png';
    periodNotice.setAttribute('aria-hidden', String(!announce));
    genieMessage.textContent = message;
    periodNotice.classList.toggle('is-long', message.length > 24);
    const book = $('#ag-bulk').getBoundingClientRect();
    const x = book.width ? Math.max(0, Math.min(innerWidth, book.left + book.width / 2)) : innerWidth / 2;
    const y = book.height ? Math.max(0, Math.min(innerHeight, book.top + book.height / 2)) : innerHeight / 2;
    periodNotice.style.setProperty('--genie-x', `${x - innerWidth / 2}px`);
    periodNotice.style.setProperty('--genie-y', `${y - innerHeight / 2}px`);
    genieSmoke.style.left = `${x}px`; genieSmoke.style.top = `${y}px`;
    periodNotice.hidden = genieSmoke.hidden = false;
    periodNoticeTimer = setTimeout(dissolvePeriodNotice, 4500 + Math.min(7000, Math.max(0, message.length - 40) * 60));
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !periodNotice.hidden) hidePeriodNotice(); });
  const copyPeriod = document.createElement('button');
  copyPeriod.type = 'button';
  copyPeriod.className = 'ag-bulk-button';
  copyPeriod.hidden = true;
  distributionFeedback.after(copyPeriod);
  function setFeedback(element, message = '') {
    element.textContent = message;
    element.hidden = !message;
    if (element === distributionFeedback) {
      copyPeriod.hidden = true;
      copyPeriod.onclick = null;
    }
  }
  function say(message) {
    setFeedback($('.ag-archive').hidden ? workFeedback : $('#ag-archive-feedback'), message);
    showGenie(message);
  }
  function selectPeriod() {
    hidePeriodNotice();
    setFeedback(workFeedback);
    setFeedback(distributionFeedback);
    refresh();
    scheduleAuto();
  }
  async function prepareAdamay(file, selectedYear, selectedMonth) {
    if (!window.XLSX || !window.ExcelJS || !window.SWArgeAdamAy) throw new Error('Excel araçları yüklenemedi; sayfayı yenileyip tekrar dene.');
    const book = window.XLSX.read(await file.arrayBuffer(), {type:'array', cellFormula:true, cellStyles:true});
    const data = window.SWArgeAdamAy.extract(book, selectedMonth, window.XLSX);
    const bytes = await window.SWArgeAdamAy.make(data, selectedYear, selectedMonth, window.ExcelJS);
    return new Blob([bytes], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
  }
  async function prepareUpload(type, file, name, selectedYear, selectedMonth) {
    if (type.id !== 'adamay') return {blob:file, name};
    const blob = await prepareAdamay(file, selectedYear, selectedMonth);
    return {blob, originalBlob:file, originalName:name, name:`${name.replace(/\.[^.]+$/, '')} - ${months[selectedMonth-1]} ${selectedYear}.xlsx`};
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
    if (item.type === 'dagilim') {
      if (!updatedDagilim.has(item.id)) updatedDagilim.set(item.id, formatSalaryCells(data.blob).catch(error => { updatedDagilim.delete(item.id); throw error; }));
      return updatedDagilim.get(item.id);
    }
    if (item.derivedFrom) return data.blob;
    if (item.type !== 'adamay' || !data.originalBlob || data.formatVersion === 2) return data.blob;
    if (!updatedAdamay.has(item.id)) {
      const promise = prepareAdamay(data.originalBlob, item.year, item.month).catch(error => { updatedAdamay.delete(item.id); throw error; });
      updatedAdamay.set(item.id, promise);
    }
    return updatedAdamay.get(item.id);
  }
  async function addFiles(type, files, bulkUpload = false) {
    const selectedYear = validYear(), selectedMonth = Number(month.value), chosen = Array.from(files || []);
    const generation = clearGeneration;
    if (!chosen.length) return;
    if (!bulkUpload) setFeedback(workFeedback);
    if (!selectedYear) { say('Lütfen 2000 ile 2100 arasında bir yıl seç.'); year.focus(); return; }
    if (!selectedMonth) { say('Lütfen önce çalışılacak ayı seç.'); monthButtons.querySelector('button').focus(); return; }
    if (chosen.some(file => !type.ext.test(file.name))) { say(`${type.title} için yalnızca ${type.badge} dosyası seç.`); return; }
    try {
      const prepared = [];
      for (const file of chosen) {
        prepared.push(await prepareUpload(type, file, file.name, selectedYear, selectedMonth));
      }
      const db = await database();
      if (generation !== clearGeneration) return;
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['files','metadata'], 'readwrite');
        for (const file of prepared) {
          const id = crypto.randomUUID();
          tx.objectStore('metadata').add({id, year:selectedYear, month:selectedMonth, type:type.id, name:file.name, size:file.blob.size, created:Date.now(), hasOriginal:!!file.originalBlob});
          tx.objectStore('files').add({id, blob:file.blob, originalBlob:file.originalBlob, originalName:file.originalName, formatVersion:file.originalBlob ? 2 : undefined});
        }
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Kayıt tamamlanamadı.'));
      });
      if (generation !== clearGeneration) return;
      if (!bulkUpload) { await refresh(); scheduleAuto(); }
      return true;
    } catch (error) { say(`Dosya işlenemedi: ${error.message || 'Tarayıcı depolama alanını ve izinlerini kontrol et.'}`); return false; }
  }
  const extraTypes = {
    sgk5510: {id:'sgk5510', title:'5510 SGK tahakkuk fişi', ext:/\.pdf$/i, badge:'PDF'},
    sgkSgdp: {id:'sgkSgdp', title:'SGDP tahakkuk fişi', ext:/\.pdf$/i, badge:'PDF'},
    muhsgk: {id:'muhsgk', title:'MuhSGK beyannamesi', ext:/\.pdf$/i, badge:'PDF'},
    muhsgkThk: {id:'muhsgkThk', title:'Muhtasar tahakkuk fişi', ext:/\.pdf$/i, badge:'PDF'},
    service5510: {id:'service5510', title:'5510 SGK hizmet listesi', ext:/\.pdf$/i, badge:'PDF'},
    other: {id:'other', title:'Diğer belge', ext:/./, badge:'DOSYA'}
  };
  const bulk = $('#ag-bulk'), bulkInput = $('#ag-bulk-input'), loose = $('#ag-loose'), looseDialog = $('#ag-loose-dialog');
  // One reversible timeline keeps the pile and every sheet in sync, even on a quick exit.
  const stormSheets = [...bulk.querySelectorAll('.ag-storm-sheet')];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let stormAnimations = [], stormActive = false, stormHover = false, stormDrag = false;
  function setStorm(active) {
    if (active === stormActive) return;
    stormActive = active;
    if (reducedMotion.matches) return;
    if (!stormAnimations.length && active) {
      const w = bulk.clientWidth, h = bulk.clientHeight, duration = 4800;
      const pile = bulk.querySelector('.ag-paper-art i');
      const bounds = bulk.getBoundingClientRect();
      const full = 'polygon(0 0,100% 0,100% 100%,0 100%)';
      const thinned = 'polygon(0 29%,100% 29%,100% 100%,0 100%)';
      stormAnimations.push(pile.animate([
        {clipPath:full, offset:0}, {clipPath:full, offset:.08},
        {clipPath:thinned, offset:.58}, {clipPath:thinned, offset:1}
      ], {duration, fill:'both', easing:'linear'}));
      stormAnimations[0].onfinish = () => {
        if (!stormActive) { stormAnimations.forEach(animation => animation.cancel()); stormAnimations = []; }
      };
      const area = bulk.closest('.ag-upload').getBoundingClientRect();
      // Irregular landing positions: some nearby, others further away and lower down.
      const landings = [
        [-.78,.24,-24,1], [.43,.67,102,0], [-.35,.86,157,0], [.91,.11,-42,1],
        [-.60,.57,74,1], [.20,.30,-61,0], [-.94,.92,168,1], [.72,.49,48,0],
        [-.18,.43,-108,1], [.38,.97,24,0], [-.51,.09,-151,0], [.91,.79,-76,1]
      ];
      // Clip to the edge of each page; the surrounding image is never shown.
      const outlines = [
        'polygon(20% 8%,87% 7%,89% 12%,89% 91%,85% 94%,19% 94%,17% 90%,17% 12%)',
        'polygon(20% 8%,83% 8%,83% 89%,78% 94%,16% 94%,16% 13%)',
        'polygon(15% 8%,81% 8%,84% 13%,84% 94%,16% 94%,12% 89%,12% 13%)',
        'polygon(19% 7%,87% 7%,88% 92%,84% 96%,18% 96%,16% 91%,16% 13%)',
        'polygon(14% 7%,85% 7%,87% 12%,87% 92%,84% 96%,13% 96%,11% 91%,11% 12%)',
        'polygon(12% 7%,81% 7%,84% 12%,84% 92%,81% 96%,11% 96%,9% 91%,9% 12%)'
      ];
      stormSheets.forEach((sheet, i) => {
        const [side, depth, angle, circles] = landings[i];
        const half = sheet.getBoundingClientRect().width / 2;
        const center = bounds.left + w / 2;
        const available = side < 0 ? center - area.left - half : area.right - center - half;
        const distance = side * Math.max(0, available - 12);
        const maxY = Math.max(0, Math.min(h * 1.75, area.bottom - bounds.top - sheet.offsetHeight - h * .1 - 16));
        const minY = Math.min(h * .35, maxY);
        const targetY = minY + depth * (maxY - minY);
        const radius = Math.min(w * .34, Math.max(0, available) * .14);
        sheet.style.backgroundPosition = `${(i % 3) * 50}% ${Math.floor((i % 6) / 3) * 100}%`;
        sheet.style.clipPath = outlines[i % 6];
        const delay = i * .018;
        const frames = [];
        for (let step = 0; step <= 32; step++) {
          const t = step / 32, p = Math.max(0, Math.min(1, (t - delay) / (.82 - delay)));
          const envelope = Math.sin(Math.PI * p);
          const phase = p * Math.PI * (circles ? 4 : 2) + i * .43;
          const x = distance * p + (circles ? radius * Math.sin(phase) * envelope : w * .09 * Math.sin(phase) * envelope);
          const y = targetY * p - h * (circles ? .46 : .20) * envelope + (circles ? h * .13 * Math.cos(phase) * envelope : 0);
          const turn = angle * p + (circles ? 360 * (i % 2 ? -1 : 1) * p : 28 * Math.sin(phase) * envelope);
          frames.push({offset:t, opacity:p === 0 ? 0 : Math.min(1, p * 18),
            transform:`translate(${x}px,${y}px) rotate(${turn}deg) rotateX(${32 * Math.sin(phase) * envelope}deg) rotateY(${26 * Math.sin(phase + i) * envelope}deg)`});
        }
        stormAnimations.push(sheet.animate(frames, {duration, fill:'both', easing:'linear'}));
      });
    } else {
      stormAnimations.forEach(animation => { animation.updatePlaybackRate(active ? 1 : -2); animation.play(); });
    }
  }
  bulk.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') { stormHover = true; setStorm(true); } });
  bulk.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') { stormHover = false; setStorm(stormDrag); } });
  function openLoose() { if (!looseDialog.open) looseDialog.showModal(); }
  let bulkPointerType = '';
  bulk.addEventListener('pointerdown', event => { bulkPointerType = event.pointerType; });
  let bulkClickTimer;
  bulk.addEventListener('dblclick', () => { clearTimeout(bulkClickTimer); openLoose(); });
  bulk.addEventListener('click', event => {
    if (event.detail === 0 || bulkPointerType === 'touch' || bulkPointerType === 'pen') { bulkInput.click(); return; }
    if (event.detail === 1) { clearTimeout(bulkClickTimer); bulkClickTimer=setTimeout(() => bulkInput.click(), 400); }
  });
  $('#ag-loose-close').addEventListener('click', () => looseDialog.close());
  $('#ag-loose-cancel').addEventListener('click', () => looseDialog.close());
  looseDialog.addEventListener('click', event => { if (event.target === looseDialog) looseDialog.close(); });
  const normalized = value => String(value || '').toLocaleUpperCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/İ/g,'I').replace(/\s+/g, ' ');
  async function classifyFile(file) {
    const name = normalized(file.name);
    if (/\.pdf$/i.test(file.name)) {
      if (!window.pdfjsLib) await import('./pdf-loader.mjs');
      const pdf = await window.pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
      try {
        const pages=[];
        for (let i=1;i<=Math.min(pdf.numPages,3);i++) pages.push((await (await pdf.getPage(i)).getTextContent()).items.map(x=>x.str).join(' '));
        const content=normalized(pages.join(' '));
        if (/MUHSGK|MUHTASAR VE PRIM HIZMET/.test(name+' '+content)) {
          if (/(?:^|[_\s.-])THK(?:[_\s.-]|$)/.test(name)) return extraTypes.muhsgkThk;
          if (/(?:^|[_\s.-])BYN(?:[_\s.-]|$)/.test(name) || /BEYANNAME/.test(content)) return extraTypes.muhsgk;
          if (/TAHAKKUK/.test(content)) return extraTypes.muhsgkThk;
        }
        const service=/HIZMET LISTESI/.test(name+' '+content), accrual=/TAHAKKUK/.test(name+' '+content);
        if (service && (/SGDP/.test(name+' '+content) || /BELGE\s+CESIDI\s*:?\s*0?2\b/.test(content))) return types.find(t=>t.id==='sgdp');
        if (service && /5746/.test(name+' '+content)) return types.find(t=>t.id==='5746');
        if (service && /5510/.test(name+' '+content)) return extraTypes.service5510;
        if (accrual && /SGDP/.test(name)) return extraTypes.sgkSgdp;
        if (accrual && /5510/.test(name) && !/5746/.test(name+' '+content)) return extraTypes.sgk5510;
        if (accrual && !/SGDP/.test(name) && /5746/.test(name+' '+content)) return types.find(t=>t.id==='tahakkuk');
      } finally { await pdf.destroy(); }
    } else if (excelExtension.test(file.name)) {
      return await classifyExcelFile(file) || extraTypes.other;
    }
    return extraTypes.other;
  }
  async function classifyExcelFile(file) {
    if (!window.XLSX) throw Error('Excel okuyucu yüklenemedi.');
    return classifyExcel(window.XLSX.read(await file.arrayBuffer(), {type:'array', sheetRows:100}));
  }
  function classifyExcel(book) {
    const key = value => normalized(value).replace(/[^A-Z0-9]/g, '');
    const monthKeys = new Set(months.map(key));
    const candidates = new Set();
    const workbookHasAdamAy = book.SheetNames.some(name => key(name) === 'ADAMAY');
    for (const name of book.SheetNames) {
      const rows = window.XLSX.utils.sheet_to_json(book.Sheets[name], {header:1, raw:true, blankrows:true});
      const headings = rows.map(row => row.map(key));
      if (headings.some(row => row.includes('ODEMELERTOPLAMI') && row.some(cell => cell?.startsWith('MESAIKAZANCLARITOPLAMI')))) {
        candidates.add('payroll');
        continue;
      }
      if (headings.some(row => row.some((cell, col) => cell === 'ADI' && row[col+1] === 'SOYADI' && row[col+2]?.includes('KAZANC')))) {
        candidates.add('dagilim');
        continue;
      }
      const hasProjects = headings[0]?.some((cell, col) => monthKeys.has(cell) && headings[1]?.[col]);
      if (hasProjects && (workbookHasAdamAy ? key(name) === 'ADAMAY' : book.SheetNames.length === 1)) candidates.add('adamay');
    }
    return candidates.size === 1 ? types.find(type => candidates.has(type.id)) : null;
  }

  let bulkInProgress=false;
  const bulkQueue=[];
  async function addBulk(files) {
    if (!validYear() || !Number(month.value)) { say('Önce çalışılacak yılı ve ayı seç.'); return; }
    const chosen=Array.from(files || []);
    if (!chosen.length) return;
    bulkQueue.push({files:chosen, selectedYear:validYear(), selectedMonth:Number(month.value), generation:clearGeneration});
    if (bulkInProgress) return;
    setFeedback(workFeedback);
    bulkInProgress=true;
    if (autoRunning) autoPending=true;
    try {
      while (bulkQueue.length) {
        const {files:batch, selectedYear, selectedMonth, generation}=bulkQueue.shift();
        const isCurrent = () => generation===clearGeneration && selectedYear===validYear() && selectedMonth===Number(month.value);
        for (const file of batch) {
          if (!isCurrent()) { say('Dönem değiştiği veya temizlendiği için kalan dosyalar yüklenmedi.'); break; }
          let type, readFailed = false;
          try { type=await classifyFile(file); } catch {
            readFailed = true;
            type=extraTypes.other;
          }
          if (!isCurrent()) { say('Dönem değiştiği veya temizlendiği için kalan dosyalar yüklenmedi.'); break; }
          const saved=await addFiles(type,[file],true);
          if (saved && readFailed && isCurrent()) say(`${file.name} okunamadı. Dosya dönem belgelerine kaydedildi.`);
          if (saved===false && type.id!=='other' && isCurrent()) await addFiles(extraTypes.other,[file],true);
        }
      }
    } finally {
      bulkInProgress=false;
      await refresh();
      scheduleAuto();
    }
  }
  bulkInput.addEventListener('change', () => { const files=Array.from(bulkInput.files); bulkInput.value=''; addBulk(files); });
  bulk.addEventListener('dragover', event => {event.preventDefault();stormDrag=true;setStorm(true);});
  bulk.addEventListener('dragleave', event => {if(!bulk.contains(event.relatedTarget)) {stormDrag=false;setStorm(stormHover);}});
  bulk.addEventListener('drop', event => {event.preventDefault();stormDrag=false;setStorm(stormHover);addBulk(event.dataTransfer.files);});
  let missingPeriod = '', missingHadItems = false, missingDismissTimer = null;
  function renderMissing(records) {
    const panel = $('#ag-missing'), list = $('#ag-missing-list');
    list.replaceChildren();
    const selectedMonth = Number(month.value);
    const period = validYear() && selectedMonth ? `${validYear()}-${selectedMonth}` : '';
    if (period !== missingPeriod) {
      clearTimeout(missingDismissTimer); missingDismissTimer = null; missingHadItems = false; missingPeriod = period;
      panel.classList.remove('is-dissolving');
    }
    if (!period) { panel.hidden = true; return; }
    const present = new Set(records.filter(item => item.month === selectedMonth && !item.derivedFrom).map(item => item.type));
    const declaration = !present.has('muhsgk'), declarationReceipt = !present.has('muhsgkThk');
    const required = [
      ['adamay', 'Ar-Ge Adam/Ay'],
      [null, declaration && declarationReceipt ? 'Muhtasar Beyannamesi ve Tahakkuk Fişi' : declaration ? 'Muhtasar Beyannamesi' : declarationReceipt ? 'Muhtasar Tahakkuk Fişi' : ''],
      ['payroll', `${months[selectedMonth - 1]} Tahakkuk Listesi`],
      ['dagilim', 'Ar-Ge Dağılım Excel’i'],
      ['service5510', '5510 SGK Hizmet Listesi'],
      ['5746', '5746 SGK Hizmet Listesi'],
      ['sgdp', 'SGDP Hizmet Listesi'],
      ['sgk5510', '5510 SGK Tahakkuk Fişi'],
      ['tahakkuk', '5746 SGK Tahakkuk Fişi'],
      ['sgkSgdp', 'SGDP Tahakkuk Fişi']
    ];
    for (const [type, title] of required) {
      if (!title || (type && present.has(type))) continue;
      const item = document.createElement('li'); item.textContent = title; list.append(item);
    }
    const complete = !list.children.length;
    panel.classList.toggle('is-complete', complete);
    if (!complete) {
      clearTimeout(missingDismissTimer); missingDismissTimer = null; missingHadItems = true;
      panel.classList.remove('is-dissolving'); panel.hidden = false;
    } else if (missingHadItems) {
      const item = document.createElement('li'); item.textContent = 'Tüm Belgeler Tamamlandı'; list.append(item);
      panel.hidden = false;
      if (!bulkInProgress && !missingDismissTimer) {
        panel.classList.add('is-dissolving');
        missingDismissTimer = setTimeout(() => { panel.hidden = true; panel.classList.remove('is-dissolving'); missingHadItems = false; missingDismissTimer = null; }, 900);
      }
    } else panel.hidden = true;
  }
  function renderLoose(records) {
    loose.replaceChildren();
    const items=records.filter(item=>item.month===Number(month.value)).sort((a,b)=>b.created-a.created);
    if (!items.length) {
      const empty=document.createElement('p');empty.className='ag-loose-empty';empty.textContent='Bu dönemde henüz belge yok.';loose.append(empty);return;
    }
    const groups=[['Excel',item=>/\.(xlsx?|xlsm|xlsb|csv)$/i.test(item.name)],['PDF',item=>/\.pdf$/i.test(item.name)],['Diğer',item=>!/\.(xlsx?|xlsm|xlsb|csv|pdf)$/i.test(item.name)]];
    groups.forEach(([title,matches])=>{
      const files=items.filter(matches);if(!files.length)return;
      const section=document.createElement('section');section.className='ag-loose-group';
      const heading=document.createElement('h3');heading.textContent=title;section.append(heading);
      const list=document.createElement('div');list.className='ag-loose-list';
      files.forEach((item,index)=>{
        const card=document.createElement('div');card.className='ag-loose-paper';card.style.setProperty('--ag-order', String(Math.min(index, 8)));
        const kind=document.createElement('span');kind.className='ag-loose-kind '+(title==='Excel'?'is-excel':title==='PDF'?'is-pdf':'is-other');kind.textContent=title==='Excel'?'X':title==='PDF'?'PDF':'•';kind.setAttribute('aria-hidden','true');
        const name=document.createElement('strong');name.textContent=item.name;name.title=item.name;
        const actions=document.createElement('div');actions.className='ag-loose-actions';
        const get=button('İndir',()=>download(item)),del=button('Sil',()=>remove(item));
        get.setAttribute('aria-label',item.name+' indir');del.setAttribute('aria-label',item.name+' sil');
        actions.append(get,del);card.append(kind,name,actions);list.append(card);
      });section.append(list);loose.append(section);
    });
  }
  let autoRunning=false, autoPending=false;
  function scheduleAuto() {
    autoPending=true;
    if(autoRunning) return;
    autoRunning=true;
    (async()=>{while(autoPending){autoPending=false;await processDistribution();}})().finally(()=>{autoRunning=false;if(autoPending)scheduleAuto();});
  }
  async function readPdfPages(blob, limit = 100) {
    if(!window.pdfjsLib) await import('./pdf-loader.mjs');
    if(!window.pdfjsLib) throw Error('PDF okuyucu henüz hazır değil; sayfayı yenileyip tekrar dene.');
    const pdf=await window.pdfjsLib.getDocument({data:await blob.arrayBuffer(),isEvalSupported:false}).promise;
    try {
      if(pdf.numPages>100) throw Error('PDF sayfa sınırını aşıyor.');
      const pages=[];for(let i=1;i<=Math.min(pdf.numPages, limit);i++) pages.push((await (await pdf.getPage(i)).getTextContent()).items);
      return pages;
    } finally {await pdf.destroy();}
  }
  function pdfPeriods(pages) {
    const periods = new Set();
    for (const items of pages) for (const item of items) {
      const date = /^(20\d{2}|2100)\s*[/.-]\s*(0?[1-9]|1[0-2])$/.exec(String(item.str || '').trim());
      if (date) periods.add(Number(date[1]) * 100 + Number(date[2]));
    }
    return periods;
  }
  async function pdfPages(blob, selectedYear, selectedMonth) {
    const pages = await readPdfPages(blob);
    if (!pdfPeriods(pages).has(selectedYear * 100 + selectedMonth)) throw Error('PDF dönemi seçilen ay ve yılla eşleşmiyor.');
    return pages;
  }
  async function copyDistributionPeriod(db, input, files, targetYear, selectedMonth, isCurrent) {
    const raw = files[1];
    const adamay = await prepareUpload(types[1], raw.originalBlob, raw.originalName || input[1].name, targetYear, selectedMonth);
    if (!isCurrent()) return;
    const copied = files.map((file, index) => index === 1 ? adamay : {...file, name:input[index].name});
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['files','metadata'], 'readwrite');
      const metadata = tx.objectStore('metadata'), contents = tx.objectStore('files');
      const existing = metadata.index('year').getAll(targetYear);
      let reason;
      existing.onsuccess = () => {
        if (!isCurrent() || existing.result.some(item => item.month === selectedMonth && input.some(source => source.type === item.type))) {
          reason = 'Hedef dönemde mevcut dağılım belgeleri var veya çalışma dönemi değişti.';
          tx.abort();
          return;
        }
        copied.forEach((file, index) => {
          const id = crypto.randomUUID();
          metadata.add({id, year:targetYear, month:selectedMonth, type:input[index].type, name:file.name, size:file.blob.size, created:Date.now(), hasOriginal:!!file.originalBlob});
          contents.add({id, blob:file.blob, originalBlob:file.originalBlob, originalName:file.originalName, formatVersion:file.originalBlob ? 2 : undefined});
        });
      };
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error || Error(reason || 'Belgeler kopyalanamadı.'));
    });
    if (!isCurrent()) return;
    year.value = String(targetYear);
    setArchiveYear(targetYear);
    selectPeriod();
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
  async function prepareCountOnly(db, current, distribution, declaration, selectedYear, selectedMonth, generation) {
    const signature='arge-count-1|'+distribution.id+'|'+declaration.id;
    if(current.some(item=>item.derivedFrom===signature)) return;
    if(/\.xls$/i.test(distribution.name)) throw Error('Dağılım dosyasını .xlsx veya .xlsm olarak yükle.');
    const getFile=item=>new Promise((resolve,reject)=>{const req=db.transaction('files').objectStore('files').get(item.id);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
    const [source,decl]=await Promise.all([getFile(distribution),getFile(declaration)]);
    if(!source?.blob || !decl?.blob) throw Error('Dağılım veya MuhSGK dosyası bulunamadı.');
    if(!window.pdfjsLib) await import('./pdf-loader.mjs');
    const pdf=await window.pdfjsLib.getDocument({data:await decl.blob.arrayBuffer(),isEvalSupported:false}).promise;
    let count;
    try { count=window.SWArgeAdamAy.extractDeclarationCount((await (await pdf.getPage(1)).getTextContent()).items,selectedYear,selectedMonth); }
    finally { await pdf.destroy(); }
    const book=window.XLSX.read(await source.blob.arrayBuffer(),{type:'array',cellStyles:true,cellFormula:true});
    const plan=window.SWArgeAdamAy.planCountAndBorders(book,selectedYear,selectedMonth,count,window.XLSX);
    const output=await window.SWArgeAdamAy.writeDistribution(source.blob,plan,window.JSZip,DOMParser,XMLSerializer);
    if(generation!==clearGeneration || selectedYear!==validYear() || selectedMonth!==Number(month.value) || autoPending) return;
    const id=crypto.randomUUID(), extension=/\.xlsm$/i.test(distribution.name)?'xlsm':'xlsx';
    const name=`${distribution.name.replace(/\.[^.]+$/,'')} - ${months[selectedMonth-1]} ${selectedYear} kişi sayısı.${extension}`;
    await new Promise((resolve,reject)=>{const tx=db.transaction(['files','metadata'],'readwrite');tx.objectStore('metadata').add({id,year:selectedYear,month:selectedMonth,type:'dagilim',name,size:output.size,created:Date.now(),derivedFrom:signature});tx.objectStore('files').add({id,blob:output});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
    await refresh();
  }
  function readStoredFile(db, id) {
    return new Promise((resolve, reject) => {
      const request = db.transaction('files').objectStore('files').get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  const checkedOtherExcel = new Set();
  async function recoverSavedExcel(db, records, selectedYear, selectedMonth, isCurrent) {
    if (!window.XLSX || !window.ExcelJS || !window.SWArgeAdamAy) return false;
    let changed = false;
    for (const item of records) {
      if (!isCurrent()) break;
      if (item.type !== 'other' || !excelExtension.test(item.name) || checkedOtherExcel.has(item.id)) continue;
      const source = await readStoredFile(db, item.id);
      if (!source?.blob) continue;
      let type, file;
      try {
        type = await classifyExcelFile(source.blob);
        if (type) file = await prepareUpload(type, source.blob, item.name, selectedYear, selectedMonth);
      } catch (error) {
        if (isCurrent()) say(`${item.name} işlenemedi: ${error.message}`);
      }
      if (!isCurrent()) break;
      if (!file) { checkedOtherExcel.add(item.id); continue; }
      const updated = {...item, type:type.id, name:file.name, size:file.blob.size, hasOriginal:!!file.originalBlob};
      const saved = await new Promise((resolve, reject) => {
        const tx = db.transaction(['metadata','files'], 'readwrite');
        const metadata = tx.objectStore('metadata'), request = metadata.get(item.id);
        let migrated = false;
        request.onsuccess = () => {
          if (request.result?.type !== 'other' || !isCurrent()) return;
          metadata.put(updated);
          if (file.originalBlob) tx.objectStore('files').put({id:item.id, blob:file.blob, originalBlob:file.originalBlob, originalName:file.originalName, formatVersion:2});
          migrated = true;
        };
        tx.oncomplete = () => resolve(migrated);
        tx.onabort = () => reject(tx.error || new Error('Kayıt tamamlanamadı.'));
      });
      if (saved) { Object.assign(item, updated); changed = true; }
    }
    return changed;
  }
  async function processDistribution() {
    if (bulkInProgress) return;
    const selectedYear=validYear(), selectedMonth=Number(month.value), generation=clearGeneration;
    if(!selectedYear || !selectedMonth) return;
    const isCurrent = () => generation===clearGeneration && selectedYear===validYear() && selectedMonth===Number(month.value) && !autoPending && !bulkInProgress;
    try {
      const db=await database();
      const records=await new Promise((resolve,reject)=>{const req=db.transaction('metadata').objectStore('metadata').index('year').getAll(selectedYear);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
      const current=records.filter(item=>item.month===selectedMonth).sort((a,b)=>b.created-a.created);
      if (await recoverSavedExcel(db, current, selectedYear, selectedMonth, isCurrent)) await refresh();
      if (!isCurrent()) return;
      const input=distributionTypes.map(type=>current.find(item=>item.type===type && !item.derivedFrom));
      const declaration=current.find(item=>item.type==='muhsgk');
      if(input.some(item=>!item)) {
        setFeedback(distributionFeedback);
        if (!$('.ag-payroll').hidden) await payrollFileStatus();
        return;
      }
      const signature=distributionSignature(input,declaration);
      if(current.some(item=>item.derivedFrom===signature)) {
        if (!$('.ag-payroll').hidden) await payrollFileStatus();
        return;
      }
      setFeedback(distributionFeedback);
      const files=await Promise.all(input.map(item=>readStoredFile(db,item.id)));
      if(files.some(file=>!file?.blob)) throw Error('Yüklenen dosyalardan biri bulunamadı.');
      if(!files[1].originalBlob) throw Error('Adam/Ay ham dosyası bulunamadı; dosyayı yeniden yükle.');
      const pdfs = await Promise.all(files.slice(2, 5).map(file => readPdfPages(file.blob)));
      const periods = pdfs.map(pdfPeriods);
      const selectedPeriod = selectedYear * 100 + selectedMonth;
      const payrollBook=window.XLSX.read(await files[5].blob.arrayBuffer(),{type:'array'});
      if (periods.some(values => !values.has(selectedPeriod))) {
        const common = [...periods[0]].filter(value => periods.every(values => values.size === 1 && values.has(value)));
        const actualYear = common.length === 1 ? Math.floor(common[0] / 100) : null;
        const actualMonth = common.length === 1 ? common[0] % 100 : null;
        if (!actualYear) {
          const invalid = periods.flatMap((values, index) => values.has(selectedPeriod) ? [] : [types.find(type => type.id === input[index + 2].type).title]);
          throw Error(`PDF dönemi okunamadı veya seçilen dönemle uyuşmuyor. Kontrol edilecek belgeler: ${invalid.join(', ')}.`);
        }
        const actualLabel = `${months[actualMonth - 1]} ${actualYear}`;
        if (actualMonth !== selectedMonth) throw Error(`PDF belgeleri ${actualLabel} dönemine ait.`);
        window.SWArgeAdamAy.extractPayroll(payrollBook, actualYear, selectedMonth, window.XLSX);
        if (declaration) {
          const file = await readStoredFile(db, declaration.id);
          if (!file?.blob) throw Error('MuhSGK beyannamesi bulunamadı.');
          const [items] = await readPdfPages(file.blob, 1);
          window.SWArgeAdamAy.extractDeclarationCount(items, actualYear, selectedMonth);
          input.push(declaration);
          files.push(file);
        }
        if (!isCurrent()) return;
        setFeedback(distributionFeedback, `Belgeler ${actualLabel} dönemine ait. Dağılımı bu dönem için hazırlamak üzere belgeleri kopyalayabilirsin.`);
        copyPeriod.textContent = `${actualLabel} dönemine kopyala`;
        copyPeriod.hidden = false;
        copyPeriod.onclick = async () => {
          copyPeriod.disabled = true;
          try { await copyDistributionPeriod(db, input, files, actualYear, selectedMonth, isCurrent); }
          catch (error) {
            if (isCurrent()) setFeedback(distributionFeedback, error.message || 'Belgeler kopyalanamadı.');
          } finally { copyPeriod.disabled = false; }
        };
        return;
      }
      const [servicePages,taxPages,sgdpPages]=pdfs;
      const service=window.SWArgeAdamAy.extractServicePeople(servicePages), tax=incentiveFromPdf(taxPages);
      const adamBook=window.XLSX.read(await files[1].originalBlob.arrayBuffer(),{type:'array',cellStyles:true,cellFormula:true});
      const adam=window.SWArgeAdamAy.extract(adamBook,selectedMonth,window.XLSX);
      const original=files[0].blob, book=window.XLSX.read(await original.arrayBuffer(),{type:'array',cellStyles:true,cellFormula:true});
      const payroll=window.SWArgeAdamAy.extractPayroll(payrollBook,selectedYear,selectedMonth,window.XLSX);
      const plan=window.SWArgeAdamAy.planDistribution(book,selectedYear,selectedMonth,service,adam,window.XLSX,window.SWArgeAdamAy.extractServicePeople(sgdpPages),payroll);
      if (declaration) {
        const declarationFile=await readStoredFile(db,declaration.id);
        if(!declarationFile?.blob) throw Error('MuhSGK beyannamesi bulunamadı.');
        const pdf=await window.pdfjsLib.getDocument({data:await declarationFile.blob.arrayBuffer(),isEvalSupported:false}).promise;
        try {
          const items=(await (await pdf.getPage(1)).getTextContent()).items;
          const count=window.SWArgeAdamAy.extractDeclarationCount(items,selectedYear,selectedMonth);
          window.SWArgeAdamAy.planEmployeeCount(book,plan,selectedYear,selectedMonth,count,window.XLSX);
        } finally { await pdf.destroy(); }
      }
      window.SWArgeAdamAy.planProjectExpenses(book,plan,selectedYear,selectedMonth,window.XLSX);
      const difference=Math.abs(plan.incentive-tax);
      if(Math.abs(Math.round(plan.incentive*100)-Math.round(tax*100))>5) throw Error(`Hesaplanan teşvik tahakkuktan ${difference.toFixed(2)} TL farklı; kaynakları kontrol et.`);
      if(/\.xls$/i.test(input[0].name)) throw Error('Dağılım dosyasını .xlsx veya .xlsm olarak kaydedip yeniden yükle.');
      const output=await window.SWArgeAdamAy.writeDistribution(original,plan,window.JSZip,DOMParser,XMLSerializer);
      if(!isCurrent()) return;
      const id=crypto.randomUUID(), extension=/\.xlsm$/i.test(input[0].name)?'xlsm':'xlsx', name=`${input[0].name.replace(/\.[^.]+$/,'')} - ${months[selectedMonth-1]} ${selectedYear} işlenmiş.${extension}`;
      await new Promise((resolve,reject)=>{const tx=db.transaction(['files','metadata'],'readwrite');tx.objectStore('metadata').add({id,year:selectedYear,month:selectedMonth,type:'dagilim',name,size:output.size,created:Date.now(),derivedFrom:signature});tx.objectStore('files').add({id,blob:output});tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error);});
      await refresh();
      if (isCurrent()) {
        setFeedback(distributionFeedback, plan.warnings.join(' '));
        if (!$('.ag-payroll').hidden) { payInput=null;payPeople.replaceChildren();payResult.replaceChildren();await payrollFileStatus(); }
      }
    } catch(error) {
      if (isCurrent()) {
        const message = `Dağılım hazırlanamadı: ${error.message || 'Dosyalar kontrol edilmeli.'}`;
        setFeedback(distributionFeedback, message);
        if (!$('#ag-work-view').hidden) showGenie(message);
        if (!$('.ag-payroll').hidden) await payrollFileStatus();
      }
    }
  }
  function button(label, handler) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', handler); return b; }
  async function download(item, original = false) {
    try {
      const db = await database();
      const data = await new Promise((resolve,reject) => { const req = db.transaction('files').objectStore('files').get(item.id); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      if (!data) throw new Error('Dosya bulunamadı');
      const blob = original ? data.originalBlob : await currentBlob(item, data); if (!blob) throw new Error('Dosya bulunamadı');
      const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = original ? data.originalName : item.name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch { say('Dosya indirilemedi.'); }
  }
  async function downloadArchive(items, selectedYear, selectedMonth) {
    try {
      if (!window.JSZip) throw new Error('ZIP aracı yüklenemedi.');
      const db = await database(), zip = new window.JSZip(), used = new Set();
      for (const item of items) {
        const data = await new Promise((resolve,reject) => { const req = db.transaction('files').objectStore('files').get(item.id); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
        if (!data) throw new Error(`${item.name} bulunamadı.`);
        const blob = await currentBlob(item, data); if (!blob) throw new Error(`${item.name} bulunamadı.`);
        const clean = item.name.replace(/[\\/]/g, '_'), dot = clean.lastIndexOf('.');
        const stem = dot > 0 ? clean.slice(0,dot) : clean, ext = dot > 0 ? clean.slice(dot) : '';
        let name = clean, number = 2; while (used.has(name.toLocaleLowerCase('tr-TR'))) name = `${stem} (${number++})${ext}`;
        used.add(name.toLocaleLowerCase('tr-TR')); zip.file(name, await blob.arrayBuffer());
      }
      const blob = await zip.generateAsync({type:'blob'}), url = URL.createObjectURL(blob), link = document.createElement('a');
      link.href = url; link.download = `Ar-Ge ${months[selectedMonth-1]} ${selectedYear}.zip`; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { say(`Toplu indirme tamamlanamadı: ${error.message}`); }
  }
  async function remove(item) {
    if (!confirm(`“${item.name}” arşivden silinsin mi?`)) return;
    try {
      const db = await database();
      await new Promise((resolve,reject) => { const tx = db.transaction(['files','metadata'], 'readwrite'); tx.objectStore('files').delete(item.id); tx.objectStore('metadata').delete(item.id); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
      await refresh(); scheduleAuto();
    } catch { say('Dosya silinemedi.'); }
  }
  const nav = document.querySelector('aside .nav-item[data-page="arge"]');
  const submenu = document.createElement('div'); submenu.className = 'sw-follow-submenu ag-submenu'; submenu.hidden = true;
  submenu.innerHTML = '<button type="button" data-ag-view="work">Dağılım Çalışması</button><button type="button" data-ag-view="archive">Dönem Arşivi</button><button type="button" data-ag-view="payroll">Ücret Tahakkuku</button>';
  nav.after(submenu); nav.setAttribute('aria-expanded', 'false');
  function showView(view) {
    hidePeriodNotice();
    $('#ag-work-view').hidden = view !== 'work'; $('.ag-archive').hidden = view !== 'archive'; $('.ag-payroll').hidden = view !== 'payroll';
    root.querySelector('.ag-hero h1').textContent = view === 'archive' ? 'Ar-Ge Dönem Arşivi' : view === 'payroll' ? 'Ücret Tahakkuku' : 'Ar-Ge Dağılımları';
    submenu.querySelectorAll('button').forEach(b => { const active = b.dataset.agView === view; b.classList.toggle('active', active); b.setAttribute('aria-current', active ? 'page' : 'false'); });
    if (view !== 'payroll') refresh(); else { payrollView(); scheduleAuto(); } window.scrollTo(0, 0);
    if (view === 'work' && (!validYear() || !Number(month.value))) showGenie('Dönem Seçiniz..!', true);
  }
  nav.addEventListener('click', () => { const opening = submenu.hidden; submenu.hidden = !opening; nav.setAttribute('aria-expanded', String(opening)); if (opening) showView('work'); });
  submenu.addEventListener('click', event => { const b = event.target.closest('[data-ag-view]'); if (!b) return; if (root.style.display === 'none') nav.click(); showView(b.dataset.agView); });
  document.querySelector('body > aside').addEventListener('click', event => { const other = event.target.closest('.nav-item'); if (other && other !== nav) { hidePeriodNotice(); submenu.hidden = true; nav.setAttribute('aria-expanded', 'false'); } });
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
  function addZoom(area, viewport, kind = 'Excel', onZoom, initialZoom = 50) {
    let previewZoom = initialZoom;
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
    return { fit(value) { previewZoom = Math.max(minimum, Math.min(200, value)); apply(); } };
  }
  function observePdfWidth(area, viewport, onResize) {
    if (typeof ResizeObserver !== 'function') return () => {};
    let width = area.clientWidth, frame = 0, active = true;
    const observer = new ResizeObserver(() => {
      const nextWidth = area.clientWidth;
      if (!nextWidth || nextWidth === width) return;
      width = nextWidth;
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (active && area.isConnected && viewport.clientWidth) onResize();
      });
    });
    observer.observe(area);
    return () => { active = false; observer.disconnect(); if (frame) cancelAnimationFrame(frame); };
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
    area.replaceChildren(viewport);
    const fitWidth = () => Math.max(20, Math.min(200, Math.floor(viewport.clientWidth / initial.width * 100)));
    const zoomControl = addZoom(area, viewport, 'PDF', value => {
      zoom = value; clearTimeout(zoomTimer);
      zoomTimer = setTimeout(() => pages.querySelectorAll('[data-rendered]').forEach(element => renderPage(element, true)), 180);
    }, fitWidth());
    const stopResize = observePdfWidth(area, viewport, () => zoomControl.fit(fitWidth()));
    previewCleanups.push(() => { clearTimeout(zoomTimer); stopResize(); });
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
  let renderedPreviews = '';
  function renderPreviews(records) {
    const currentRecords = records.filter(item => item.month === Number(month.value)).sort((a, b) => b.created - a.created);
    const inputs=distributionTypes.map(type=>currentRecords.find(item=>item.type===type && !item.derivedFrom));
    const declaration=currentRecords.find(item=>item.type==='muhsgk');
    const signature=distributionSignature(inputs,declaration);
    const frames = Array.from(grid.querySelectorAll('.ag-drop'));
    const items = frames.map(({dataset:{type}}) => type === 'dagilim'
      ? (signature && currentRecords.find(record => record.derivedFrom === signature)) || inputs[0]
      : currentRecords.find(record => record.type === type && !record.derivedFrom));
    const previews = JSON.stringify([signature, ...items.map(item => item?.id)]);
    if (previews === renderedPreviews) return;
    renderedPreviews = previews;
    clearPreviews();
    frames.forEach((frame, index) => {
      frame.classList.remove('ag-loaded'); frame.querySelector('.ag-frame-actions')?.remove();
      const item = items[index];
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
  let generation = 0, openArchiveMonth = null, activeFolderPreview = null;
  function closeFolderPreview() {
    if (activeFolderPreview) { activeFolderPreview.classList.remove('is-open'); activeFolderPreview.remove(); }
    activeFolderPreview = null;
  }
  async function refresh() {
    const selectedYear = validYear(), archiveSelectedYear = Number(archiveYear.value), current = ++generation;
    closeFolderPreview();
    list.replaceChildren(); $('#ag-count').textContent = '';
    if (!selectedYear) { $('#ag-missing').hidden = true; list.textContent = 'Geçerli bir yıl seç.'; return; }
    try {
      const db = await database();
      const readYear = value => new Promise((resolve,reject) => { const req = db.transaction('metadata').objectStore('metadata').index('year').getAll(value); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      const records = await readYear(selectedYear); const archived = archiveSelectedYear === selectedYear ? records.slice() : (archiveSelectedYear >= 2000 && archiveSelectedYear <= 2100 ? await readYear(archiveSelectedYear) : []);
      if (current !== generation) return;
      renderPreviews(records); renderLoose(records); renderMissing(records); archived.sort((a,b) => b.month-a.month || b.created-a.created);
      $('#ag-count').textContent = `${archived.length} dosya`;
      if (openArchiveMonth === null) {
        const folders = document.createElement('div'); folders.className = 'ag-folders';
        months.forEach((_, index) => {
          const value = index + 1;
          const folder = document.createElement('button'); folder.type = 'button'; folder.className = 'ag-folder';
          folder.setAttribute('aria-label', `${months[value-1]} ${archiveSelectedYear} klasörünü aç`);
          folder.title = 'Klasörü aç';
          const image = document.createElement('img'); image.src = 'data:image/avif;base64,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'; image.alt = '';
          const label = document.createElement('span'); label.className = 'ag-folder-label'; label.textContent = months[value-1].toLocaleUpperCase('tr-TR');
          const cover = document.createElement('span'); cover.className = 'ag-folder-cover';
          const folderYear = document.createElement('span'); folderYear.className = 'ag-folder-year'; folderYear.textContent = String(archiveSelectedYear);
          const brand = document.createElement('span'); brand.className = 'ag-folder-brand'; brand.setAttribute('aria-hidden', 'true');
          brand.innerHTML = '<svg viewBox="0 0 100 30" aria-hidden="true"><text x="50" y="21" text-anchor="middle" textLength="94" lengthAdjust="spacingAndGlyphs">SOYTÜRK</text></svg>';
          cover.append(image,brand,label,folderYear);
          const preview = document.createElement('span'); preview.className = 'ag-folder-preview'; preview.setAttribute('aria-hidden', 'true');
          const insideCover = document.createElement('span'); insideCover.className = 'ag-folder-inside-cover';
          const front = document.createElement('span'); front.className = 'ag-folder-preview-front'; front.append(cover.cloneNode(true));
          const flap = document.createElement('span'); flap.className = 'ag-folder-flap'; flap.append(front, insideCover);
          const rings = document.createElement('span'); rings.className = 'ag-folder-rings';
          const pages = document.createElement('span'); pages.className = 'ag-folder-pages';
          const previewTitle = document.createElement('span'); previewTitle.className = 'ag-folder-preview-title'; previewTitle.textContent = `${months[value-1].toLocaleUpperCase('tr-TR')} ${archiveSelectedYear}`; pages.append(previewTitle);
          const previewList = document.createElement('span'); previewList.className = 'ag-folder-preview-list';
          const previewListInner = document.createElement('span'); previewListInner.className = 'ag-folder-preview-list-inner'; previewList.append(previewListInner); pages.append(previewList);
          preview.append(pages, rings, flap);
          const folderItems = archived.filter(item => item.month === value);
          folderItems.sort((a, b) => { const rank = item => /\.xls[xm]?$/i.test(item.name) ? 0 : /\.pdf$/i.test(item.name) ? 1 : 2; return rank(a) - rank(b); }).forEach(item => {
            const line = document.createElement('span'); line.className = 'ag-folder-preview-item';
            const kind = document.createElement('b'); kind.className = /\.pdf$/i.test(item.name) ? 'ag-preview-pdf' : 'ag-preview-excel'; kind.textContent = /\.pdf$/i.test(item.name) ? 'PDF' : /\.xls[xm]?$/i.test(item.name) ? 'XLS' : 'DOS';
            const name = document.createElement('span'); name.textContent = item.name; line.append(kind, name); previewListInner.append(line);
          });
          folder.append(cover);
          folder.addEventListener('pointerenter', event => {
            if (event.pointerType === 'touch') return;
            closeFolderPreview();
            activeFolderPreview = preview;
            const rect = folder.getBoundingClientRect();
            preview.style.setProperty('--start-x', `${rect.left + rect.width / 2 - innerWidth / 2}px`);
            preview.style.setProperty('--start-y', `${rect.top + rect.height / 2 - innerHeight / 2}px`);
            document.body.append(preview);
            const overflow = previewListInner.scrollHeight - previewList.clientHeight;
            if (overflow > 0) { previewListInner.style.setProperty('--scroll-distance', `${overflow}px`); previewListInner.style.setProperty('--scroll-duration', `${Math.max(6, overflow / 18)}s`); previewListInner.classList.add('is-scrolling'); }
            requestAnimationFrame(() => requestAnimationFrame(() => {
              if (activeFolderPreview === preview) preview.classList.add('is-open');
            }));
          });
          folder.addEventListener('pointerleave', closeFolderPreview);
          folder.addEventListener('pointercancel', closeFolderPreview);
          const open = () => { openArchiveMonth = value; refresh(); };
          folder.addEventListener('click', open);
          folders.append(folder);
        });
        list.append(folders);
        return;
      }
      const items = archived.filter(item => item.month === openArchiveMonth);
      const toolbar = document.createElement('div'); toolbar.className = 'ag-folder-toolbar';
      const back = button('← Klasörler', () => { openArchiveMonth = null; refresh(); });
      const heading = document.createElement('h3'); heading.textContent = `${months[openArchiveMonth-1]} ${archiveSelectedYear}`;
      const all = button('Tümünü indir', () => downloadArchive(items, archiveSelectedYear, openArchiveMonth)); all.disabled = !items.length;
      toolbar.append(back,heading,all); list.append(toolbar);
      if (!items.length) { const empty = document.createElement('div'); empty.className = 'ag-empty'; empty.textContent = 'Bu klasörde belge yok.'; list.append(empty); }
      const actionIcons = {
        download: '<path d="M12 3v11m-4-4 4 4 4-4M5 17v2a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-2"/>',
        original: '<path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm7 0v4h4M9 12h6M9 16h6"/>',
        delete: '<path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/>'
      };
      const iconAction = (kind, label, handler) => {
        const control = button('', handler); control.className = `ag-action ag-action-${kind}`;
        control.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${actionIcons[kind]}</svg>`;
        control.title = label; control.setAttribute('aria-label', label); return control;
      };
      items.forEach(item => {
        const row = document.createElement('div'); row.className = 'ag-row';
        const isPdf = /\.pdf$/i.test(item.name), isExcel = /\.xlsx?$/i.test(item.name);
        const icon = document.createElement('span'); icon.className = `ag-row-icon ${isPdf ? 'ag-icon-pdf' : isExcel ? 'ag-icon-excel' : 'ag-icon-file'}`; icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = `<svg viewBox="0 0 48 56" aria-hidden="true"><path class="ag-doc-sheet" d="M7 2h23l11 11v39a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z"/><path class="ag-doc-fold" d="M30 2v11h11"/><text x="23" y="38" text-anchor="middle">${isPdf ? 'PDF' : isExcel ? 'X' : '•'}</text></svg>`;
        const info = document.createElement('div'); info.className = 'ag-file-info'; const name = document.createElement('strong'); name.textContent = item.name; const detail = document.createElement('span'); detail.textContent = `${types.find(t => t.id === item.type)?.title || extraTypes[item.type]?.title || 'Belge'} · ${Math.max(1, Math.ceil(item.size/1024))} KB`; info.append(name,detail);
        const actions = document.createElement('div'); actions.className = 'ag-actions';
        const d = iconAction('download', `${item.name} indir`, () => download(item));
        const original = iconAction('original', item.hasOriginal ? `${item.name} ham dosyayı indir` : 'Ham dosya yok', () => download(item, true)); original.disabled = !item.hasOriginal;
        const del = iconAction('delete', `${item.name} sil`, () => remove(item));
        actions.append(d, original, del); row.append(icon,info,actions); list.append(row);
      });
    } catch { if (current === generation) { list.textContent = 'Arşiv açılamadı.'; say('Tarayıcı depolama alanına erişilemiyor.'); } }
  }
  $('#ag-clear').addEventListener('click', async () => {
    const selectedYear = validYear(), selectedMonth = Number(month.value);
    if (!selectedYear || !selectedMonth) { say('Lütfen önce çalışma yılını ve ayını seç.'); return; }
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
      setFeedback(workFeedback); setFeedback(distributionFeedback);
    } catch { say('Dönem dosyaları temizlenemedi.'); }
  });
  $('#ag-archive-clear').addEventListener('click', async () => {
    if (!confirm('Tüm yıllardaki Ar-Ge arşiv belgeleri bu cihazdan kalıcı olarak silinecek. Devam edilsin mi?')) return;
    clearGeneration++;
    try {
      const db = await database();
      await new Promise((resolve,reject) => { const tx = db.transaction(['files','metadata'], 'readwrite'); tx.objectStore('files').clear(); tx.objectStore('metadata').clear(); tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); });
      updatedDagilim.clear(); updatedAdamay.clear(); openArchiveMonth = null;
      await refresh(); setFeedback(workFeedback); setFeedback(distributionFeedback); setFeedback($('#ag-archive-feedback'));
    } catch { say('Arşiv temizlenemedi.'); }
  });
  const payrollFiles = [
    ['dagilim','İşlenmiş Ar-Ge dağılım Excel’i'], ['payroll','Personel tahakkuk listesi'], ['adamay','Proje Adam Ay Excel’i'],
    ['sgk5510','5510 SGK tahakkuk PDF'], ['tahakkuk','5746 SGK tahakkuk PDF'], ['sgkSgdp','SGDP tahakkuk PDF']
  ];
  const payPeriod=$('#ag-pay-period'), payPeople=$('#ag-pay-people'), payResult=$('#ag-pay-result');
  const payStatus = $('#ag-pay-feedback');
  function reportPayrollWarning(message) {
    payStatus.textContent = message;
    if (!$('.ag-payroll').hidden) showGenie(message);
  }
  let payRevision=0, payInput=null;
  function missingPersonnelMessage(count) {
    return count ? ` ${count} cari hesap kodu eksik. Bu satırları fişten tamamlayın.` : '';
  }
  function savedPersonnelCode(person) {
    const storage=window.SWWorkspace.storage;
    const key=person.identityToken?'arge_payroll_identity_codes_v1':'arge_payroll_codes_v1';
    const personKey=person.identityToken||person.name;
    const read=()=>{
      const codes=JSON.parse(storage.getItem(key)||'{}');
      if(!codes||typeof codes!=='object'||Array.isArray(codes))throw Error('Kayıtlı 335 kodları okunamadı.');
      return codes;
    };
    return {
      get(){
        const codes=read();
        return Object.hasOwn(codes,personKey)?codes[personKey]:undefined;
      },
      set(code){
        const codes=read();
        if(code===undefined)delete codes[personKey];
        else Object.defineProperty(codes,personKey,{value:code,enumerable:true,configurable:true,writable:true});
        storage.setItem(key,JSON.stringify(codes));
      }
    };
  }
  const codeFile=$('#ag-pay-code-file');
  $('#ag-pay-code-import').addEventListener('click',()=>codeFile.click());
  codeFile.addEventListener('change',async()=>{try{
    const file=codeFile.files?.[0];if(!file)return;
    if(file.size>1024*1024)throw Error('Kod dosyası çok büyük.');
    const data=JSON.parse(await file.text()), core=await import('./arge-payroll-calculation.mjs?v=13');
    const existing=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_codes_v1')||'{}');
    if(!existing || typeof existing!=='object' || Array.isArray(existing))throw Error('Kayıtlı kodlar okunamadı.');
    const merged=core.mergePayrollPersonnelCodes(existing,data.personnel);
    window.SWWorkspace.storage.setItem('arge_payroll_codes_v1',JSON.stringify(merged.codes));
    const {updated=0,missing=0}=payResult._applyPrivateCodes?.(merged.codes)||{};
    payStatus.textContent=`335 kodları kaydedildi. ${updated} fiş satırı güncellendi.`+missingPersonnelMessage(missing)+(merged.skipped?` ${merged.skipped} çakışma atlandı. Elle kontrol edin.`:'');
  }catch(error){reportPayrollWarning('335 kodları yüklenemedi: '+error.message);}finally{codeFile.value='';}});

  function payrollView(){
    const selectedYear=validYear(), selectedMonth=Number(month.value);
    payPeriod.textContent=selectedYear && selectedMonth ? `${months[selectedMonth-1]} ${selectedYear}` : 'Dağılım Çalışmasında Dönem Seçin';
    payInput=null;payPeople.replaceChildren();payResult.replaceChildren();payStatus.textContent='';
  }
  async function payrollFileStatus(){
    const revision=++payRevision, area=$('#ag-pay-files'); area.replaceChildren();
    const selectedYear=validYear(),selectedMonth=Number(month.value);
    if(!selectedYear||!selectedMonth)return;
    try {
      const db=await database(), records=await new Promise((resolve,reject)=>{const req=db.transaction('metadata').objectStore('metadata').index('year').getAll(selectedYear);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
      if(revision!==payRevision)return;
      const current=records.filter(x=>x.month===selectedMonth).sort((a,b)=>b.created-a.created);
      const sources = distributionTypes.map(type => current.find(item => item.type === type && !item.derivedFrom));
      const signature = distributionSignature(sources, current.find(item => item.type === 'muhsgk'));
      if (!payInput && signature && current.some(item => item.derivedFrom === signature) && payrollFiles.every(([id]) => current.some(item => item.type === id))) $('#ag-pay-read').click();
    }catch(error){reportPayrollWarning('Belgeler açılamadı: '+error.message);}
  }
  $('#ag-pay-read').addEventListener('click',async()=>{
    const selectedYear=validYear(),selectedMonth=Number(month.value),revision=++payRevision;
    if(!selectedYear||!selectedMonth){reportPayrollWarning('Dağılım çalışmasında geçerli bir yıl ve ay seçin.');return;}
    payStatus.textContent='Belgeler okunuyor…';payInput=null;payPeople.replaceChildren();payResult.replaceChildren();
    try{
      const db=await database(),records=await new Promise((resolve,reject)=>{const req=db.transaction('metadata').objectStore('metadata').index('year').getAll(selectedYear);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});
      const current=records.filter(x=>x.month===selectedMonth).sort((a,b)=>b.created-a.created);
      const sources=distributionTypes.map(type=>current.find(item=>item.type===type && !item.derivedFrom));
      const signature=sources.every(Boolean)?distributionSignature(sources,current.find(item=>item.type==='muhsgk')):null;
      const processed=signature && current.find(item=>item.type==='dagilim' && item.derivedFrom===signature);
      if(!signature) {
        const missing = distributionTypes.filter((_, index) => !sources[index]);
        throw Error('Dağılım için eksik belgeler: '+missing.map(id => types.find(type => type.id === id).title).join(', ')+'.');
      }
      if(!processed)throw Error(distributionFeedback.textContent || 'Güncel Ar-Ge dağılımı hazırlanıyor.');
      const getRecord=id=>id==='dagilim'&&processed?processed:current.find(x=>x.type===id);
      const chosen=payrollFiles.map(([id,title])=>{const item=getRecord(id);if(!item)throw Error(title+' eksik.');return item;});
      const blobs=await Promise.all(chosen.map(item=>new Promise((resolve,reject)=>{const req=db.transaction('files').objectStore('files').get(item.id);req.onsuccess=()=>req.result?.blob?resolve(req.result.blob):reject(Error('Belge bulunamadı.'));req.onerror=()=>reject(req.error);})));
      const core=await import('./arge-payroll-calculation.mjs?v=13');
      const books=await Promise.all(blobs.slice(0,3).map(async blob=>window.XLSX.read(await blob.arrayBuffer(),{type:'array',cellStyles:true})));
      const payroll=core.readPayroll(books[1],selectedYear,selectedMonth,window.XLSX),projects=core.readProjects(books[0],selectedYear,selectedMonth,window.XLSX);
      if(payroll.personnel.some(p=>p.identity)){let salt=window.SWWorkspace.storage.getItem('arge_payroll_identity_salt_v1');if(!/^[a-f0-9]{64}$/.test(salt||'')){salt=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');window.SWWorkspace.storage.setItem('arge_payroll_identity_salt_v1',salt);}await Promise.all(payroll.personnel.map(async person=>{if(!person.identity)return;const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+person.identity));person.identityToken=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');delete person.identity;}));}
      const adamay=window.SWArgeAdamAy.extract(books[2],selectedMonth,window.XLSX);
      const allocation=core.allocateResearchTax(payroll,projects,adamay);
      const pages=await Promise.all(blobs.slice(3).map(blob=>pdfPages(blob,selectedYear,selectedMonth)));
      const sgk5510=core.readSgk(pages[0],'5510'),sgk5746=core.readSgk(pages[1],'5746'),sgdp=core.readSgk(pages[2],'sgdp');
      if(revision!==payRevision||selectedYear!==validYear()||selectedMonth!==Number(month.value))return;
      payInput={...payroll,projects:allocation.projects,year:selectedYear,month:selectedMonth,sgk5510,sgk5746,sgdpPremium:sgdp.premium};
      const projectPanel=document.createElement('section');projectPanel.className='ag-pay-projects';
      const projectHeading=document.createElement('h3');projectHeading.textContent='Proje Muhasebe Kodları';
      const projectList=document.createElement('div');projectList.className='ag-pay-project-list';
      let knownProjects={};try{knownProjects=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_projects_v1')||'{}')||{};}catch{knownProjects={};}
      let knownTitles=Object.keys(knownProjects);
      if(!knownTitles.length){for(const project of allocation.projects)knownProjects[project.title]=project.code;try{window.SWWorkspace.storage.setItem('arge_payroll_projects_v1',JSON.stringify(knownProjects));knownTitles=Object.keys(knownProjects);}catch{payStatus.textContent='Proje karşılaştırması kaydedilemedi.';}}
      for(const project of allocation.projects){const label=document.createElement('label'),name=document.createElement('span'),input=document.createElement('input'),confirm=document.createElement('button');name.textContent=project.title;input.value=project.code;input.placeholder='750.15';input.autocomplete='off';input.setAttribute('aria-label',project.title+' muhasebe kodu');const changed=knownTitles.length>0 && knownProjects[project.title]!==project.code;if(changed){label.classList.add('ag-pay-changed');name.textContent+=' · Yeni/değişen proje, kodu kontrol edin';}confirm.type='button';confirm.textContent='Onayla';confirm.addEventListener('click',()=>{const code=input.value.trim();if(!/^750\.\d+$/.test(code)){payStatus.textContent='Geçerli proje kodu girin.';return;}knownProjects[project.title]=code;try{window.SWWorkspace.storage.setItem('arge_payroll_projects_v1',JSON.stringify(knownProjects));label.classList.remove('ag-pay-changed');name.textContent=project.title;}catch{payStatus.textContent='Proje onayı kaydedilemedi.';}});input.addEventListener('input',()=>{label.classList.add('ag-pay-changed');payStatus.textContent='Proje kodunu onaylayıp fişi güncelleyin.';});project.codeInput=input;label.append(name,input,confirm);projectList.append(label);}
      if(knownTitles.length){const missing=knownTitles.filter(title=>!allocation.projects.some(p=>p.title===title));if(missing.length){const note=document.createElement('p'),ack=document.createElement('button');note.className='ag-pay-changed ag-pay-missing';note.textContent='Bu dönemde bulunmayan önceki projeler: '+missing.join(', ');ack.type='button';ack.textContent='Kontrol ettim';ack.addEventListener('click',()=>{for(const title of missing)delete knownProjects[title];try{window.SWWorkspace.storage.setItem('arge_payroll_projects_v1',JSON.stringify(knownProjects));note.remove();}catch{payStatus.textContent='Proje onayı kaydedilemedi.';}});note.append(' ',ack);projectPanel.append(note);}}
      projectPanel.append(projectHeading,projectList);
      const effectiveProjects=(preview=false)=>{if(!preview&&projectPanel.querySelector('.ag-pay-changed'))throw Error('Değişen proje kodlarını ve eksilen projeleri kontrol edip onaylayın.');const seen=new Set();return allocation.projects.map(project=>{const code=project.codeInput.value.trim();if(!/^750\.\d+$/.test(code)||seen.has(code))throw Error('Proje kodlarını 750.15 biçiminde ve birbirinden farklı girin.');seen.add(code);return {...project,code};});};
      let codes={};try{codes=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_codes_v1')||'{}');if(!codes||typeof codes!=='object'||Array.isArray(codes))codes={};}catch{codes={};}
      let identityCodes={};try{identityCodes=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_identity_codes_v1')||'{}');if(!identityCodes||typeof identityCodes!=='object'||Array.isArray(identityCodes))identityCodes={};}catch{identityCodes={};}
      const downloadTax=document.createElement('button');downloadTax.type='button';downloadTax.textContent='Dağıtılmış tahakkuk Excel’ini indir';
      downloadTax.addEventListener('click',async()=>{try{
        const effective=effectiveProjects();
        if (!/\.xlsx$/i.test(chosen[1].name)) throw Error('Tahakkuk çıktısı için .xlsx dosyası kullanın.');
        const workbook=new window.ExcelJS.Workbook();await workbook.xlsx.load(await blobs[1].arrayBuffer());
        const sheet=workbook.getWorksheet(payroll.sheetName);if(!sheet)throw Error('Tahakkuk sayfası bulunamadı.');
        const head=sheet.getRow(payroll.headerRow-1), header=sheet.getRow(payroll.headerRow), existing=new Map();
        head.eachCell((cell,col)=>{const code=String(cell.value || '').trim();if(/^750\.\d+$/.test(code)){if(existing.has(code))throw Error('Tahakkuk listesinde proje kodu tekrarlanıyor: '+code);existing.set(code,col);}});
        const columns=effective.map((project,i)=>{const source=allocation.projects[i];let col=existing.get(source.code);if(col){const oldTitle=String(header.getCell(col).value||'').trim();const normalize=value=>value.toLocaleUpperCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Z0-9]/g,'');const id=value=>(value.toLocaleUpperCase('tr-TR').match(/PARGEM\s*\d+|\b\d{7}\b/)||[''])[0].replace(/\s/g,'');if(oldTitle && !(id(oldTitle)&&id(oldTitle)===id(project.title)) && normalize(oldTitle)!==normalize(project.title))throw Error('Tahakkuk listesindeki '+source.code+' başka bir projeye ait. Eski sütunu kontrol edin.');}if(existing.has(project.code)&&existing.get(project.code)!==col)throw Error('Tahakkuk listesinde '+project.code+' kodu başka bir sütunda var.');if(!col)col=sheet.columnCount+1;existing.set(project.code,col);head.getCell(col).value=project.code;header.getCell(col).value=project.title;sheet.getColumn(col).width=24;header.getCell(col).alignment={textRotation:90,wrapText:true,vertical:'middle',horizontal:'center'};header.getCell(col).font={bold:true};return col;});
        const border={top:{style:'thin'},left:{style:'thin'},bottom:{style:'thin'},right:{style:'thin'}};
        const stamp=window.XLSX.utils.encode_col(payroll.stampColumn-1),income=window.XLSX.utils.encode_col(payroll.incomeColumn-1);
        for(const line of allocation.lines)columns.forEach((col,i)=>{const cell=sheet.getRow(line.row).getCell(col),ratio=line.values[i];cell.value=ratio?{formula:`(${stamp}${line.row}+${income}${line.row})${ratio===0.5?'/2':''}`,result:(line.stamp+line.income)*ratio}:null;cell.border=border;cell.numFmt='#,##0.00';});
        const firstRow=Math.min(...allocation.lines.map(line=>line.row)),totalRow=Math.max(...allocation.lines.map(line=>line.row))+1;columns.forEach((col,i)=>{const cell=sheet.getRow(totalRow).getCell(col),letter=window.XLSX.utils.encode_col(col-1);cell.value={formula:`SUM(${letter}${firstRow}:${letter}${totalRow-1})`,result:allocation.lines.reduce((sum,line)=>sum+(line.stamp+line.income)*line.values[i],0)};cell.border=border;cell.numFmt='#,##0.00';cell.font={bold:true};});
        const data=await workbook.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})),link=document.createElement('a');link.href=url;link.download=`tahakkuk-dagitim-${selectedYear}-${String(selectedMonth).padStart(2,'0')}.xlsx`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      }catch(error){reportPayrollWarning('Tahakkuk Excel’i hazırlanamadı: '+error.message);}});
      const settings=document.createElement('details');
      const summary=document.createElement('summary');summary.textContent='Proje kodları ve Excel çıktısı';
      const calculate=document.createElement('button');calculate.type='button';calculate.textContent='Fişi güncelle';calculate.addEventListener('click',()=>{
        try{
          codes=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_codes_v1')||'{}');
          identityCodes=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_identity_codes_v1')||'{}');
          const projects=effectiveProjects(true), projectSnapshot=projects.map(p=>p.code).join('|');
          const personnel=core.matchPayrollPersonnelCodes(payInput.personnel,codes,identityCodes);
          const result=core.calculatePayrollVoucher({...payInput,projects,allowMissingPersonnelCodes:true,personnel});
          result.validateExport=()=>{if(!payInput||payInput.year!==validYear()||payInput.month!==Number(month.value))throw Error('Dönem değişti; belgeleri tekrar okuyun.');if(effectiveProjects().map(p=>p.code).join('|')!==projectSnapshot)throw Error('Proje kodları değişti; fişi güncelleyin.');core.validatePayrollPersonnel(result.rows,payInput.personnel);};
          showPayrollResult(result,core,projects);
        }catch(error){payResult.replaceChildren();payResult.textContent=error.message;}
      });
      settings.append(summary,projectPanel,downloadTax,calculate);payPeople.append(settings);calculate.click();
    }catch(error){if(revision===payRevision)reportPayrollWarning('Belgeler okunamadı: '+(error.message||'Bilinmeyen hata'));}
  });
  $('#ag-pay-clear').addEventListener('click',()=>{payRevision++;payInput=null;payPeople.replaceChildren();payResult.replaceChildren();payResult.classList.remove('ag-pay-voucher');payStatus.textContent='Fiş çalışması temizlendi. Belgeler korunuyor.';});
  const importButton=$('#ag-pay-import');
  importButton.addEventListener('click',()=>$('#ag-pay-xml').click());
  $('#ag-pay-xml').addEventListener('change',event=>{const file=event.target.files[0];event.target.value='';if(file)importPayrollXml(file);});
  const dropArea=importButton.closest('section');
  dropArea.addEventListener('dragover',event=>{if([...event.dataTransfer.types].includes('Files'))event.preventDefault();});
  dropArea.addEventListener('drop',event=>{const file=event.dataTransfer.files[0];if(file&&/\.xml$/i.test(file.name)){event.preventDefault();importPayrollXml(file);}});
  async function importPayrollXml(file){
    try{
      const selectedYear=validYear(),selectedMonth=Number(month.value);if(!selectedYear||!selectedMonth)throw Error('Önce yıl ve ay seçin.');
      const sourceXml=await file.text(),doc=new DOMParser().parseFromString(sourceXml,'application/xml');
      if(doc.querySelector('parsererror')||doc.querySelectorAll('GL_VOUCHER').length!==1)throw Error('Tek fiş içeren geçerli bir Logo XML dosyası seçin.');
      const voucher=doc.querySelector('GL_VOUCHER'),nodes=[...voucher.querySelectorAll(':scope > TRANSACTIONS > TRANSACTION')];if(!nodes.length)throw Error('XML içinde fiş satırı bulunamadı.');
      const rows=nodes.map(node=>{const get=tag=>node.querySelector(':scope > '+tag)?.textContent?.trim()||'';const d=get('DEBIT'),c=get('CREDIT'),type=get('LINE_TYPE');if(!['','1'].includes(type)||(type==='1')!==!!get('CODE'))throw Error('Desteklenmeyen hesap türü; XML değiştirilemedi.');if((d&&c)||(!d&&!c))throw Error('XML satırındaki borç/alacak kontrol edilmeli.');const value=Number(d||c);if(!Number.isFinite(value)||value<0||!Number.isSafeInteger(Math.round(value*100)))throw Error('XML tutarı geçersiz.');return {code:get('GL_CODE'),currentCode:get('CODE'),side:d?'debit':'credit',amount:Math.round(value*100),logoDescription:get('DESCRIPTION'),sourceTransaction:new XMLSerializer().serializeToString(node)};});
      const nonzeroRows=rows.filter(row=>row.amount!==0);
      const sourceDate=voucher.querySelector(':scope > DATE')?.textContent?.trim()||'',expectedSuffix=`.${String(selectedMonth).padStart(2,'0')}.${selectedYear}`;
      if(!payInput||payInput.year!==selectedYear||payInput.month!==selectedMonth)throw Error('Önce seçili dönemin tahakkuk belgelerini okuyun.');
      if(!sourceDate.endsWith(expectedSuffix))throw Error('XML tarihi seçili dönemle uyuşmuyor.');
      const core=await import('./arge-payroll-calculation.mjs?v=13');
      if(!payInput||payInput.year!==selectedYear||payInput.month!==selectedMonth||validYear()!==selectedYear||Number(month.value)!==selectedMonth)throw Error('Dönem değişti; belgeleri tekrar okuyun.');
      let identityCodes={},codes={};try{identityCodes=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_identity_codes_v1')||'{}')||{};codes=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_codes_v1')||'{}')||{};}catch{identityCodes={};codes={};}
      const personnel=core.matchPayrollPersonnelCodes(payInput.personnel,codes,identityCodes);
      const result={year:selectedYear,month:selectedMonth,rows:core.reconcilePayrollPersonnel(nonzeroRows,personnel),sourceXml,sourceDate,voucherNo:voucher.querySelector(':scope > NUMBER')?.textContent||'',detail:voucher.querySelector(':scope > NOTES1')?.textContent||''};
      result.validateExport=()=>{if(!payInput||payInput.year!==selectedYear||payInput.month!==selectedMonth||validYear()!==selectedYear||Number(month.value)!==selectedMonth)throw Error('Dönem değişti; belgeleri tekrar okuyun.');core.validatePayrollPersonnel(result.rows,payInput.personnel);};
      showPayrollResult(result,core,payInput.projects);
    }catch(error){reportPayrollWarning('XML açılamadı: '+error.message);}
  }
  function importedPayrollXml(result){
    const doc=new DOMParser().parseFromString(result.sourceXml,'application/xml'),voucher=doc.querySelector('GL_VOUCHER'),container=voucher.querySelector(':scope > TRANSACTIONS');
    const originalPersonnel=new Map([...container.querySelectorAll(':scope > TRANSACTION')].filter(node=>(node.querySelector(':scope > GL_CODE')?.textContent||'').trim().startsWith('335.')).map(node=>[(node.querySelector(':scope > CODE')?.textContent||'').trim(),node]));
    const set=(node,tag,value)=>{let child=[...node.children].find(el=>el.tagName===tag);if(value===null){if(child)child.remove();return;}if(!child){child=doc.createElement(tag);node.append(child);}child.textContent=String(value);};
    if(!(voucher.querySelector(':scope > NOTES1')?.textContent||'').trim())set(voucher,'NOTES1',result.rows.find(row=>row.logoDescription)?.logoDescription||`${result.year}/${months[result.month-1].toLocaleUpperCase('tr-TR')} ÜCRET TAHAKKUKU`);
    container.replaceChildren();
    let debit=0,credit=0;
    result.rows.forEach((row,index)=>{
      const original=row.personName?(originalPersonnel.get(row.currentCode)||null):(row.sourceTransaction?new DOMParser().parseFromString(row.sourceTransaction,'application/xml').documentElement:null);
      const node=original?doc.importNode(original,true):doc.createElement('TRANSACTION');
      const get=tag=>node.querySelector(':scope > '+tag)?.textContent?.trim()||'';
      const oldAmount=Number(get('DEBIT')||get('CREDIT')||0),oldSide=get('DEBIT')?'debit':'credit',oldCode=get('GL_CODE');
      const tc=Number(get('TC_AMOUNT')||0),amountChanged=!original||row.amount!==Math.round(oldAmount*100)||row.side!==oldSide;
      if(original&&(row.amount!==Math.round(oldAmount*100)||row.side!==oldSide)&&tc!==0&&Math.round(tc*100)!==Math.round(oldAmount*100))throw Error(`${index+1}. satırın döviz tutarı farklı; tutarı bu ekranda değiştirmeyin.`);
      set(node,'LINENO',index+1);set(node,'GL_CODE',row.code);if(!original||oldCode!==row.code)set(node,'PARENT_GLCODE',row.code.split('.')[0]);
      set(node,'CODE',row.currentCode||null);set(node,'LINE_TYPE',row.currentCode?'1':null);
      set(node,'DEBIT',row.side==='debit'?(row.amount/100).toFixed(2):null);set(node,'CREDIT',row.side==='credit'?(row.amount/100).toFixed(2):null);
      if(!original){set(node,'TC_XRATE','1');set(node,'TC_AMOUNT',(row.amount/100).toFixed(2));set(node,'QUANTITY','0');set(node,'MONTH',result.month);set(node,'YEAR',result.year);set(node,'DOC_DATE',result.sourceDate);}else if(amountChanged&&tc!==0)set(node,'TC_AMOUNT',(row.amount/100).toFixed(2));
      if(amountChanged)set(node,'SIGN',row.side==='debit'?null:'1');set(node,'DESCRIPTION',row.logoDescription||'');
      if(row.side==='debit')debit+=row.amount;else credit+=row.amount;container.append(node);
    });
    set(voucher,'TOTAL_DEBIT',(debit/100).toFixed(2));set(voucher,'TOTAL_CREDIT',(credit/100).toFixed(2));
    return '<?xml version="1.0" encoding="UTF-8"?>\n'+new XMLSerializer().serializeToString(doc);
  }
  function showPayrollResult(result,core,projects){
    payResult.replaceChildren();payResult.classList.add('ag-pay-voucher');
    const heading=document.createElement('h3');heading.textContent='(04) Mahsup Fişi'+(result.voucherNo?' - '+result.voucherNo:'');
    let previousNames={};try{previousNames=JSON.parse(window.SWWorkspace.storage.getItem('arge_payroll_identity_names_v1')||'{}')||{};}catch{previousNames={};}
    const confirmedNames=new Set(),personnelWarnings=document.createElement('section');personnelWarnings.className='ag-pay-personnel-warnings';personnelWarnings.setAttribute('aria-live','polite');
    const getWarnings=()=>core.payrollPersonnelWarnings(result.rows,payInput?.personnel||[],previousNames,confirmedNames);
    const countMissing=()=>getWarnings().filter(warning=>warning.type==='missing').length;
    const personnelByName=new Map(payInput.personnel.map(person=>[person.name,person]));
    function changePersonnelCode(row,value){
      const code=value.trim(), person=personnelByName.get(row.personName);
      let savedChange;
      if(person&&core.isPersonnelCode(code)&&code!==row.currentCode){
        if(result.rows.some(other=>other!==row&&other.personName&&other.currentCode===code))throw Error('Bu 335 kodu fişte başka bir personele ait.');
        const entry=savedPersonnelCode(person), before=entry.get();
        if(before!==code){
          entry.set(code);
          savedChange={entry,before,after:code};
        }
      }
      row.currentCode=code;
      return savedChange;
    }
    function renderPersonnelWarnings(warnings){
      personnelWarnings.replaceChildren();personnelWarnings.hidden=!warnings.length;if(!warnings.length)return;
      const heading=document.createElement('strong');heading.textContent='335 personel kontrolü';personnelWarnings.append(heading);
      for(const warning of warnings){
        const item=document.createElement('div');item.className='ag-pay-personnel-warning';
        const label=document.createElement('label'),text=document.createElement('span'),input=document.createElement('input');
        text.textContent=warning.type==='changed'?`${warning.previousName} → ${warning.name}: İsim değişmiş. ${warning.code} bu kişiye aitse onaylayın veya doğru 335 kodunu girin.`:`${warning.name}: 335 kodu eksik. Logo’dan kontrol edip kodu girin; hesap yoksa Logo’da açın.`;
        input.type='text';input.placeholder='335.02.000';input.setAttribute('aria-label',warning.name+' 335 cari hesap kodu');input.value=result.rows.find(row=>row.personName===warning.name)?.currentCode||'';
        input.addEventListener('change',()=>{const row=result.rows.find(row=>row.personName===warning.name);if(row)editField(input,value=>changePersonnelCode(row,value));});
        label.append(text,input);item.append(label);
        if(warning.type==='changed'){const confirm=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.addEventListener('change',()=>{if(check.checked)confirmedNames.add(warning.identityToken);else confirmedNames.delete(warning.identityToken);render();});confirm.append(check,document.createTextNode(' Bu 335 kodu doğru'));item.append(confirm);}
        personnelWarnings.append(item);
      }
    }
    const actions=document.createElement('div');actions.className='ag-pay-result-actions';
    const undo=document.createElement('button'),redo=document.createElement('button');undo.type=redo.type='button';undo.textContent='↶ Geri al';redo.textContent='↷ Yinele';actions.append(undo,redo);
    const previous=[],next=[];const snapshot=()=>JSON.stringify(result.rows);
    function remember(rows=snapshot(),savedChange){previous.push({rows,savedChange});if(previous.length>30)previous.shift();next.length=0;}
    function editField(input,change){
      try{
        const before=snapshot(), savedChange=change(input.value);
        input.setCustomValidity('');
        if(before!==snapshot())remember(before,savedChange);
        render();
      }catch(error){input.setCustomValidity(error.message);reportPayrollWarning(error.message);input.focus();}
    }
    function restoreRows(from,to,undoing){
      const step=from.at(-1);
      if(!step)return;
      try{
        const change=step.savedChange;
        if(change&&change.entry.get()===(undoing?change.after:change.before))change.entry.set(undoing?change.before:change.after);
        to.push({rows:snapshot(),savedChange:change});
        result.rows=JSON.parse(from.pop().rows);
        render();
      }catch(error){reportPayrollWarning(error.message);}
    }
    undo.addEventListener('click',()=>restoreRows(previous,next,true));redo.addEventListener('click',()=>restoreRows(next,previous,false));
    if(result.needsReview){const review=document.createElement('button');review.type='button';review.textContent='Farklı dönem tutarlarını kontrol ettim';review.className='ag-pay-changed';review.addEventListener('click',()=>{result.needsReview=false;review.remove();payStatus.textContent='Dönem tutarları onaylandı; XML’in özgün fiş tarihi korunur.';});actions.append(review);}
    const insertRow=index=>{remember();result.rows.splice(index,0,{code:'',currentCode:'',side:'debit',amount:0});render();};
    const add=document.createElement('button');add.type='button';add.textContent='+ Sona satır ekle';add.addEventListener('click',()=>insertRow(result.rows.length));actions.append(add);
    if(result.adjustment){
      const {before,difference,deducted,after,applied}=result.adjustment;
      const info=document.createElement('button'),dialog=document.createElement('dialog');
      const title=document.createElement('h3'),intro=document.createElement('p'),list=document.createElement('dl'),close=document.createElement('button');
      info.type=close.type='button';
      info.textContent='Farkı Görüntüle';
      info.setAttribute('aria-haspopup','dialog');
      dialog.className='ag-adjustment-dialog';
      dialog.setAttribute('aria-labelledby','ag-pay-adjustment-title');
      title.id='ag-pay-adjustment-title';
      title.textContent='770 hesap farkı';
      intro.textContent=`770.02.001 · ${core.payrollAccountName('770.02.001')}`;
      const differenceLabel=difference>0?'İlk fark (borç fazlası)':difference<0?'İlk fark (alacak fazlası)':'İlk fark';
      for(const [label,value] of [['İlk tutar',before],[differenceLabel,Math.abs(difference)],['Düşülen tutar',deducted],['Kalan tutar',after]]){
        const term=document.createElement('dt'),amount=document.createElement('dd');
        term.textContent=label;
        amount.textContent=format(value)+' TL';
        list.append(term,amount);
      }
      dialog.append(title,intro,list);
      if(difference&&!applied){
        const note=document.createElement('p');
        note.textContent='Otomatik düşüm yapılmadı.';
        dialog.append(note);
      }
      close.className='ag-adjustment-close';
      close.textContent='Kapat';
      close.addEventListener('click',()=>dialog.close());
      dialog.append(close);
      info.addEventListener('click',()=>dialog.showModal());
      actions.append(info,dialog);
    }
    const exportButton=document.createElement('button');exportButton.type='button';exportButton.textContent='Logo XML İndir';exportButton.className='ag-pay-export';actions.append(exportButton);
    const meta=document.createElement('div');meta.className='ag-pay-voucher-meta';[['Fiş No.',result.voucherNo||''],['Tarih',result.sourceDate||(`${String(result.month).padStart(2,'0')}/${result.year}`)]].forEach(([label,value])=>{const item=document.createElement('div'),name=document.createElement('span'),box=document.createElement('span');name.textContent=label;box.textContent=value;box.className='ag-pay-meta-value';item.append(name,box);meta.append(item);});
    const wrap=document.createElement('div');wrap.className='ag-pay-table-wrap';const table=document.createElement('table');table.className='ag-pay-table ag-pay-edit';
    const thead=document.createElement('thead');thead.innerHTML='<tr><th>No</th><th>Hesap Türü</th><th>Hesap Türü Kodu</th><th>Hesap Türü Açıklaması</th><th>Hesap Kodu</th><th>Adı</th><th>Borç</th><th>Alacak</th><th>Alacak Hesabı</th><th>Alacak Hesabı Adı</th><th>Açıklama</th><th></th></tr>';table.append(thead);const body=document.createElement('tbody');
    function format(value){return (value/100).toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2});}
    const footer=document.createElement('div');footer.className='ag-pay-voucher-footer';const totals=document.createElement('div');totals.className='ag-pay-totals';const detail=document.createElement('div');detail.className='ag-pay-detail';const detailTitle=document.createElement('strong'),detailValue=document.createElement('div');detailTitle.textContent='Detaylı Bilgi';detailValue.textContent=result.detail||`${result.year}/${months[result.month-1].toLocaleUpperCase('tr-TR')} ÜCRET TAHAKKUKU`;detail.append(detailTitle,detailValue);footer.append(detail,totals);
    const update=()=>{let debit=0,credit=0;for(const row of result.rows){if(row.side==='debit')debit+=row.amount;else credit+=row.amount;}totals.replaceChildren();const title=document.createElement('strong');title.textContent='Yerel Para Birimi';totals.append(title);for(const [label,left,right] of [['Toplam',format(debit),format(credit)],['Bakiye',debit>credit?format(debit-credit):'',credit>debit?format(credit-debit):'']]){const line=document.createElement('div');line.className='ag-pay-total-line';for(const value of [label,left,right]){const part=document.createElement('span');part.textContent=value;line.append(part);}totals.append(line);}undo.disabled=!previous.length;redo.disabled=!next.length;};
    function render(){body.replaceChildren();const warnings=getWarnings(),warningsByName=new Map(warnings.map(warning=>[warning.name,warning]));result.rows.forEach((row,index)=>{const tr=document.createElement('tr'),warning=warningsByName.get(row.personName);if(warning){tr.classList.add('ag-pay-unresolved');tr.title=warning.type==='changed'?'İsim değişikliğini kontrol edin':'335 cari hesap kodunu girin';}tr.addEventListener('click',()=>{detailValue.textContent=row.logoDescription||result.detail||'';});tr.addEventListener('focusin',()=>{detailValue.textContent=row.logoDescription||result.detail||'';});if(row.logoDescription===undefined)row.logoDescription=`${result.year}/${months[result.month-1].toLocaleUpperCase('tr-TR')} ÜCRET TAHAKKUKU`+(row.description==='5510 teşviki'&&row.side==='debit'?' - 5510 TEŞVİK':row.description==='5746 teşviki'&&row.side==='debit'?' - 5746 TEŞVİK':'');
      const cell=text=>{const td=document.createElement('td');td.textContent=text;tr.append(td);};
      const field=(value,aria,change)=>{const td=document.createElement('td'),input=document.createElement('input');input.value=value;if(aria==='cari hesap kodu'&&warning){input.classList.add('ag-pay-unresolved-code');if(warning.type==='missing')input.placeholder='335.???.???';input.title=warning.type==='changed'?'Bu kodu isim değişikliği için onaylayın veya değiştirin':'Geçici gösterim: gerçek 335 kodunu girin';}input.setAttribute('aria-label',`${index+1}. satır ${aria}`);input.addEventListener('change',()=>editField(input,change));td.append(input);tr.append(td);};
      cell(index+1);cell(row.personName||row.currentCode?'Cari Hesap':'Muhasebe Hesabı');field(row.currentCode||'','cari hesap kodu',value=>changePersonnelCode(row,value));cell(row.personName||'');
      field(row.code,'hesap kodu',value=>{
        const code=value.trim();
        if(code!==row.code){row.code=code;delete row.accountName;}
      });
      const accountName=core.payrollAccountName(row.code,projects);
      if(accountName||!row.code)cell(accountName);
      else field(row.accountName||'','hesap adı',value=>{row.accountName=value.trim();});
      for(const side of ['debit','credit'])field(row.side===side?format(row.amount):'',side==='debit'?'borç':'alacak',v=>{const clean=v.trim().replace(/\./g,'').replace(',','.');if(!clean){if(row.side===side)row.amount=0;return;}if(!/^\d+(?:\.\d{1,2})?$/.test(clean))throw Error('Geçerli bir tutar girin.');const amount=Math.round(Number(clean)*100);if(!Number.isSafeInteger(amount))throw Error('Tutar çok büyük.');row.side=side;row.amount=amount;});
      cell('');cell('');field(row.logoDescription,'açıklama',v=>{row.logoDescription=v;});const td=document.createElement('td'),insert=document.createElement('button'),remove=document.createElement('button');td.className='ag-pay-row-actions';insert.type=remove.type='button';insert.textContent='+';insert.title='Bu satırın üstüne satır ekle';insert.setAttribute('aria-label',`${index+1}. satırın üstüne satır ekle`);insert.addEventListener('click',()=>insertRow(index));remove.textContent='×';remove.title='Satırı sil';remove.setAttribute('aria-label',`${index+1}. satırı sil`);remove.addEventListener('click',()=>{remember();result.rows.splice(index,1);render();});td.append(insert,remove);tr.append(td);body.append(tr);});update();renderPersonnelWarnings(warnings.filter(warning=>warning.type==='changed'));payStatus.textContent=`${payInput.personnel.length} personel okundu.`+missingPersonnelMessage(warnings.filter(warning=>warning.type==='missing').length);}
    table.append(body);wrap.append(table);render();
    payStatus.textContent=`${payInput.personnel.length} personel okundu.`+missingPersonnelMessage(countMissing());
    payResult._applyPrivateCodes=mappings=>{
      if(!payResult.contains(table))return;
      const used=new Set(result.rows.map(row=>row.currentCode).filter(Boolean)), targets=[];
      const pending=result.rows.filter(row=>row.personName&&!row.currentCode);
      const matches=core.matchPayrollPersonnelCodes(pending.map(row=>({name:row.personName,net:row.amount})),mappings);
      for(const [index,{code}] of matches.entries())if(code&&!used.has(code))targets.push([pending[index],code]);
      if(targets.length){remember();for(const [row,code] of targets)row.currentCode=code;render();}
      return {updated:targets.length,missing:countMissing()};
    };
    exportButton.addEventListener('click',()=>{try{if(result.validateExport)result.validateExport();if(getWarnings().length)throw Error('335 personel uyarılarını giderin ve değişen isimleri onaylayın.');if(result.rows.some(row=>row.amount===0))throw Error('Sıfır tutarlı satırları fişten silin.');if(result.needsReview)throw Error('Önce farklı dönemden gelen tutarları kontrol edip onaylayın.');if(table.querySelector('input:invalid'))throw Error('Hatalı satır alanlarını düzeltin.');const difference=result.rows.reduce((sum,row)=>sum+(row.side==='debit'?row.amount:-row.amount),0);if(Math.abs(difference)>5)throw Error('Borç ve alacak farkı 0,05 TL sınırını aşıyor.');const draft=core.createPayrollDraftXml(result),xml=result.sourceXml?importedPayrollXml(result):draft;for(const row of result.rows){const person=personnelByName.get(row.personName);if(person){const entry=savedPersonnelCode(person);if(entry.get()!==row.currentCode)entry.set(row.currentCode);}}for(const person of payInput?.personnel||[]){const row=result.rows.find(r=>r.personName===person.name);if(person.identityToken&&row&&person.net)previousNames[person.identityToken]={name:person.name,code:row.currentCode};}try{window.SWWorkspace.storage.setItem('arge_payroll_identity_names_v1',JSON.stringify(previousNames));}catch{throw Error('Personel isim kontrolü kaydedilemedi.');}const url=URL.createObjectURL(new Blob([xml],{type:'application/xml;charset=utf-8'}));const link=document.createElement('a');link.href=url;const dateParts=(result.sourceDate||'').match(/^(\d{2})\.(\d{2})\.(\d{4})$/);link.download=`ucret-tahakkuku-${dateParts?dateParts[3]:result.year}-${dateParts?dateParts[2]:String(result.month).padStart(2,'0')}.xml`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){payStatus.textContent='XML indirilemedi: '+error.message;}});
    payResult.append(heading,personnelWarnings,meta,wrap,footer,actions);
    payResult.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }
  year.addEventListener('input', () => { if (validYear()) setArchiveYear(year.value); selectPeriod(); }); archiveYear.addEventListener('change', () => { setArchiveYear(archiveYear.value); openArchiveMonth = null; refresh(); }); refresh();
})();
