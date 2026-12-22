(() => {
  'use strict';
  const root = document.getElementById('page-arge');
  if (!root || !window.SWWorkspace) return;
  const types = [
    { id: 'dagilim', title: 'Ar-Ge dağılım Excel’i', detail: 'Döneme ait çalışma dosyası', accept: '.xls,.xlsx,.xlsm', ext: /\.(xlsx|xlsm|xls)$/i, badge: 'EXCEL' },
    { id: 'adamay', title: 'Proje Adam Ay Excel’i', detail: 'Personelin projelere dağılımı', accept: '.xls,.xlsx,.xlsm', ext: /\.(xlsx|xlsm|xls)$/i, badge: 'EXCEL' },
    { id: '5746', title: '5746 hizmet listesi', detail: 'Personel ve kazanç bilgileri', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'sgdp', title: 'SGDP hizmet listesi', detail: 'Destekleyici personel listesi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'tahakkuk', title: '5746 tahakkuk fişi', detail: 'Teşvik tutarı kontrol belgesi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' }
  ];
  const months = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  root.innerHTML = `<div class="ag-shell">
    <header class="ag-hero"><div><div class="ag-kicker">ÇALIŞMA ALANI / AR-GE</div><h1>Ar-Ge Dağılımları</h1><p>Çalışacağın dönemi seç ve belgelerini yükle.</p></div></header>
    <div id="ag-work-view"><section class="ag-period" aria-labelledby="ag-period-title"><div><span class="ag-section-tag">01 / DÖNEM</span><h2 id="ag-period-title">Çalışma dönemini seç</h2><p>Hangi ayın dağılımını hazırlayacaksan o yılı ve ayı seç. Yüklediğin belgeler bu döneme kaydedilir.</p></div><div class="ag-selects"><label>Yıl <input id="ag-year" type="number" min="2000" max="2100" inputmode="numeric"></label><label>Çalışılacak ay <select id="ag-month"></select></label></div></section>
    <section class="ag-upload" aria-labelledby="ag-upload-title"><div class="ag-heading"><div><span class="ag-section-tag">02 / BELGELER</span><h2 id="ag-upload-title">Dönem belgeleri</h2><p>Dosyaları ilgili alana sürükle veya seçerek yükle.</p></div><span class="ag-period-pill" id="ag-period-label"></span></div><div class="ag-grid" id="ag-grid"></div></section>
    </div>
    <section class="ag-archive" hidden aria-labelledby="ag-archive-title"><div class="ag-heading"><div><span class="ag-section-tag">ARŞİV</span><h2 id="ag-archive-title">Yıllık belge arşivi</h2><p>Seçili yılın dosyalarını görüntüle ve indir.</p></div><div class="ag-archive-tools"><label>Yıl <input id="ag-archive-year" type="number" min="2000" max="2100" inputmode="numeric"></label><span class="ag-count" id="ag-count"></span></div></div><div id="ag-list"></div></section>
    <div class="ag-note"><strong>Bu sürümde:</strong> Belgelerin arşivlenir; hesaplama ve Excel’e işleme henüz yapılmaz. Dosyalar yalnızca bu cihazdaki tarayıcıda tutulur; başka cihazlara aktarılmaz ve tarayıcı verileri silinirse kaybolabilir. Orijinal dosyalarını saklamaya devam et.</div><p class="ag-status" id="ag-status" role="status" aria-live="polite"></p>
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
    card.innerHTML = `<div class="ag-drop-top"><span class="ag-document-icon ${type.badge === 'PDF' ? 'ag-icon-pdf' : 'ag-icon-excel'}">${icon}</span></div><h3>${type.title}</h3><p>${type.detail}</p><label class="ag-upload-button">Dosya seç<input type="file" accept="${type.accept}" multiple></label><span class="ag-drop-hint">veya buraya sürükle</span><div class="ag-card-previews"></div>`;
    const input = card.querySelector('input');
    input.addEventListener('change', () => { addFiles(type, input.files); input.value = ''; });
    card.addEventListener('dragover', event => { event.preventDefault(); card.classList.add('ag-over'); });
    card.addEventListener('dragleave', event => { if (!card.contains(event.relatedTarget)) card.classList.remove('ag-over'); });
    card.addEventListener('drop', event => { event.preventDefault(); card.classList.remove('ag-over'); addFiles(type, event.dataTransfer.files); });
    grid.append(card);
  });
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
  function say(message, isError = false) { status.textContent = message; status.classList.toggle('ag-error', isError); }
  async function addFiles(type, files) {
    const selectedYear = validYear(), selectedMonth = Number(month.value), chosen = Array.from(files || []);
    if (!chosen.length) return;
    if (!selectedYear) { say('Lütfen 2000 ile 2100 arasında bir yıl seç.', true); year.focus(); return; }
    if (chosen.some(file => !type.ext.test(file.name))) { say(`${type.title} için yalnızca ${type.badge} dosyası seç.`, true); return; }
    try {
      const db = await database();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(['files','metadata'], 'readwrite');
        for (const file of chosen) {
          const id = crypto.randomUUID();
          tx.objectStore('metadata').add({id, year:selectedYear, month:selectedMonth, type:type.id, name:file.name, size:file.size, created:Date.now()});
          tx.objectStore('files').add({id, blob:file});
        }
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('Kayıt tamamlanamadı.'));
      });
      say(`${chosen.length} dosya ${months[selectedMonth-1]} ${selectedYear} dönemi için kaydedildi.`); await refresh();
    } catch (error) { say('Dosyalar kaydedilemedi. Tarayıcı depolama alanını ve izinlerini kontrol et.', true); }
  }
  function button(label, handler) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', handler); return b; }
  async function download(item) {
    try {
      const db = await database();
      const data = await new Promise((resolve,reject) => { const req = db.transaction('files').objectStore('files').get(item.id); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      if (!data) throw new Error('Dosya bulunamadı');
      const url = URL.createObjectURL(data.blob), link = document.createElement('a'); link.href = url; link.download = item.name; document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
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
  let previewUrls = [];
  function clearPreviews() { previewUrls.forEach(URL.revokeObjectURL); previewUrls = []; grid.querySelectorAll('.ag-card-previews').forEach(container => container.replaceChildren()); }
  async function previewFile(item, area, trigger) {
    trigger.disabled = true; area.textContent = 'Ön izleme hazırlanıyor…';
    try {
      const db = await database();
      const data = await new Promise((resolve,reject) => { const req = db.transaction('files').objectStore('files').get(item.id); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      if (!data?.blob || !area.isConnected) throw Error('Dosya bulunamadı');
      area.replaceChildren();
      if (/\.pdf$/i.test(item.name)) {
        const url = URL.createObjectURL(data.blob); previewUrls.push(url);
        const frame = document.createElement('iframe'); frame.title = item.name + ' ön izlemesi'; frame.src = url; area.append(frame);
      } else {
        if (!window.XLSX) throw Error('Excel görüntüleyici yüklenemedi');
        const book = window.XLSX.read(await data.blob.arrayBuffer(), {type:'array', sheetRows: 21});
        if (!area.isConnected) return;
        const sheet = book.Sheets[book.SheetNames[0]]; const rows = window.XLSX.utils.sheet_to_json(sheet, {header:1, raw:false, defval:'', blankrows:true}).slice(0,20);
        const table = document.createElement('table'); const body = document.createElement('tbody');
        rows.forEach(row => { const tr = document.createElement('tr'); row.slice(0,10).forEach(value => { const td = document.createElement('td'); td.textContent = String(value); tr.append(td); }); body.append(tr); });
        table.append(body); const caption = document.createElement('p'); caption.className = 'ag-preview-caption'; caption.textContent = (book.SheetNames[0] || 'İlk sayfa') + ' · İlk 20 satır ve 10 sütun'; area.append(caption, table);
      }
    } catch { if (area.isConnected) area.textContent = 'Ön izleme açılamadı. Dosyayı indirerek açabilirsin.'; }
    finally { trigger.disabled = false; }
  }
  function renderPreviews(records) {
    clearPreviews();
    records.filter(item => item.month === Number(month.value)).sort((a, b) => b.created - a.created).forEach(item => {
      const container = grid.querySelector(`.ag-drop[data-type="${item.type}"] .ag-card-previews`);
      if (!container) return;
      const card = document.createElement('article'); card.className = 'ag-preview-card';
      const header = document.createElement('div'); header.className = 'ag-preview-head';
      const title = document.createElement('strong'); title.textContent = item.name;
      const area = document.createElement('div'); area.className = 'ag-preview-body';
      const open = button('Yenile', () => previewFile(item, area, open));
      const get = button('İndir', () => download(item)); header.append(title, open, get); card.append(header, area); container.append(card);
      previewFile(item, area, open);
    });
  }
  let generation = 0;
  async function refresh() {
    const selectedYear = validYear(), archiveSelectedYear = Number(archiveYear.value), current = ++generation;
    $('#ag-period-label').textContent = selectedYear ? `${months[Number(month.value)-1]} ${selectedYear}` : 'Yıl seç';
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
        const actions = document.createElement('div'); actions.className = 'ag-actions'; const d = button('İndir', () => download(item)), del = button('Sil', () => remove(item)); d.setAttribute('aria-label', `${item.name} indir`); del.setAttribute('aria-label', `${item.name} sil`); actions.append(d,del); row.append(icon,info,actions); list.append(row);
      });
    } catch { if (current === generation) { list.textContent = 'Arşiv açılamadı.'; say('Tarayıcı depolama alanına erişilemiyor.', true); } }
  }
  year.addEventListener('input', () => { archiveYear.value = year.value; refresh(); }); archiveYear.addEventListener('input', refresh); month.addEventListener('change', refresh); refresh();
})();
