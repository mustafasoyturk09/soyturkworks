(() => {
  'use strict';
  const root = document.getElementById('page-arge');
  if (!root || !window.SWWorkspace) return;
  const types = [
    { id: 'adamay', title: 'Proje Adam Ay Excel’i', detail: 'Personelin projelere dağılımı', accept: '.xls,.xlsx,.xlsm', ext: /\.(xlsx|xlsm|xls)$/i, badge: 'EXCEL' },
    { id: 'dagilim', title: 'Ar-Ge dağılım Excel’i', detail: 'Döneme ait çalışma dosyası', accept: '.xls,.xlsx,.xlsm', ext: /\.(xlsx|xlsm|xls)$/i, badge: 'EXCEL' },
    { id: '5746', title: '5746 hizmet listesi', detail: 'Personel ve kazanç bilgileri', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'sgdp', title: 'SGDP hizmet listesi', detail: 'Destekleyici personel listesi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' },
    { id: 'tahakkuk', title: '5746 tahakkuk fişi', detail: 'Teşvik tutarı kontrol belgesi', accept: '.pdf', ext: /\.pdf$/i, badge: 'PDF' }
  ];
  const months = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
  root.innerHTML = `<div class="ag-shell">
    <header class="ag-hero"><div><div class="ag-kicker">ÇALIŞMA ALANI / AR-GE</div><h1>Ar-Ge Dağılımları</h1><p>Çalışacağın dönemi seç ve belgelerini yükle.</p></div></header>
    <section class="ag-period" aria-labelledby="ag-period-title"><div><span class="ag-section-tag">01 / DÖNEM</span><h2 id="ag-period-title">Çalışma dönemini seç</h2><p>Hangi ayın dağılımını hazırlayacaksan o yılı ve ayı seç. Yüklediğin belgeler bu döneme kaydedilir.</p></div><div class="ag-selects"><label>Yıl <input id="ag-year" type="number" min="2000" max="2100" inputmode="numeric"></label><label>Çalışılacak ay <select id="ag-month"></select></label></div><div class="ag-months" id="ag-months" aria-label="Çalışılacak ay"></div></section>
    <section class="ag-upload" aria-labelledby="ag-upload-title"><div class="ag-heading"><div><span class="ag-section-tag">02 / BELGELER</span><h2 id="ag-upload-title">Dönem belgeleri</h2><p>Dosyaları ilgili alana sürükle veya seçerek yükle.</p></div><span class="ag-period-pill" id="ag-period-label"></span></div><div class="ag-grid" id="ag-grid"></div></section>
    <section class="ag-archive" aria-labelledby="ag-archive-title"><div class="ag-heading"><div><span class="ag-section-tag">03 / ARŞİV</span><h2 id="ag-archive-title">Yıllık belge arşivi</h2><p>Seçili yılın dosyalarını görüntüle ve indir.</p></div><span class="ag-count" id="ag-count"></span></div><div id="ag-list"></div></section>
    <div class="ag-note"><strong>Bu sürümde:</strong> Belgelerin arşivlenir; hesaplama ve Excel’e işleme henüz yapılmaz. Dosyalar yalnızca bu cihazdaki tarayıcıda tutulur; başka cihazlara aktarılmaz ve tarayıcı verileri silinirse kaybolabilir. Orijinal dosyalarını saklamaya devam et.</div><p class="ag-status" id="ag-status" role="status" aria-live="polite"></p>
  </div>`;
  const $ = s => root.querySelector(s);
  const year = $('#ag-year'), month = $('#ag-month'), status = $('#ag-status'), list = $('#ag-list');
  const now = new Date(); year.value = now.getFullYear();
  months.forEach((name, i) => month.add(new Option(name, String(i + 1)))); month.value = String(now.getMonth() + 1);
  const monthButtons = months.map((name, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = name; b.addEventListener('click', () => { month.value = String(i + 1); refresh(); }); $('#ag-months').append(b); return b; });
  const grid = $('#ag-grid');
  types.forEach(type => {
    const card = document.createElement('div'); card.className = 'ag-drop';
    card.innerHTML = `<div class="ag-drop-top"><span class="ag-file-icon" aria-hidden="true">⇧</span><span class="ag-badge">${type.badge}</span></div><h3>${type.title}</h3><p>${type.detail}</p><label class="ag-upload-button">Dosya seç<input type="file" accept="${type.accept}" multiple></label><span class="ag-drop-hint">veya buraya sürükle</span>`;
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
  let generation = 0;
  async function refresh() {
    const selectedYear = validYear(), current = ++generation;
    monthButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === Number(month.value))));
    $('#ag-period-label').textContent = selectedYear ? `${months[Number(month.value)-1]} ${selectedYear}` : 'Yıl seç';
    list.replaceChildren(); $('#ag-count').textContent = '';
    if (!selectedYear) { list.textContent = 'Geçerli bir yıl seç.'; return; }
    try {
      const db = await database();
      const records = await new Promise((resolve,reject) => { const req = db.transaction('metadata').objectStore('metadata').index('year').getAll(selectedYear); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      if (current !== generation) return;
      records.sort((a,b) => b.month-a.month || b.created-a.created);
      $('#ag-count').textContent = `${records.length} dosya`;
      if (!records.length) { const empty = document.createElement('div'); empty.className = 'ag-empty'; empty.textContent = 'Bu yıl için henüz belge yüklenmedi.'; list.append(empty); return; }
      let previousMonth;
      records.forEach(item => {
        if (previousMonth !== item.month) { const heading = document.createElement('h3'); heading.className = 'ag-month'; heading.textContent = `${months[item.month-1]} ${selectedYear}`; list.append(heading); previousMonth = item.month; }
        const row = document.createElement('div'); row.className = 'ag-row';
        const icon = document.createElement('span'); icon.className = 'ag-row-icon'; icon.textContent = /\.pdf$/i.test(item.name) ? 'PDF' : 'XLS';
        const info = document.createElement('div'); info.className = 'ag-file-info'; const name = document.createElement('strong'); name.textContent = item.name; const detail = document.createElement('span'); detail.textContent = `${types.find(t => t.id === item.type)?.title || 'Belge'} · ${Math.max(1, Math.ceil(item.size/1024))} KB`; info.append(name,detail);
        const actions = document.createElement('div'); actions.className = 'ag-actions'; const d = button('İndir', () => download(item)), del = button('Sil', () => remove(item)); d.setAttribute('aria-label', `${item.name} indir`); del.setAttribute('aria-label', `${item.name} sil`); actions.append(d,del); row.append(icon,info,actions); list.append(row);
      });
    } catch { if (current === generation) { list.textContent = 'Arşiv açılamadı.'; say('Tarayıcı depolama alanına erişilemiyor.', true); } }
  }
  year.addEventListener('input', refresh); month.addEventListener('change', refresh); refresh();
})();
