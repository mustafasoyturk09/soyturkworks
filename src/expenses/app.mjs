import {receiptVatRates,supportedReceiptLine,untaxedFlight,reconcileReceiptRates,categories,receiptPeriods,exportPeriods,needsReceiptReading,recoverReceipt,paymentAccount,normalize,cents,amount,groupedAmount,vatRateLabel,groupReadItems,parseReceipt,draftMissingLines,issues,duplicateIds,exportReadiness,categoryProfile,lineProfile,buildPurchaseXML,encodeLogoXML,splitFlight,lineAmounts,memoryKey,validExpenseCode,validQuantity,matchesReceiptFilters,receiptDescription,rememberedProfile,mergeReceiptReadings,calendarDays} from './model.mjs?v=defter8';
import {receiptPaperFromPixels} from './crop.mjs?v=ocr5';
const $=id=>document.getElementById(id),company=window.SW_CONTEXT?.company;
if(!company)throw Error('Önce firma çalışma alanından Masraf Fişleri’ni aç.');
if(!window.SW_EMBEDDED&&window.top===window){location.replace('/workspace/'+company.id+'/?module=masraf');}else{
const expenseRulesReady=company.id==='PUSULA';
const inlineAccounting=false;
if(expenseRulesReady)document.body.classList.add('pusula-expenses');
let accountPlan={revision:0,accounts:[]};
if(expenseRulesReady){
 const side=document.createElement('aside');side.className='expense-sidebar';side.setAttribute('aria-label','Modüller');
 side.innerHTML='<div class="expense-sidebar-brand"><img src="/assets/brand/sw-logo.png" alt="Soyturk Works SW amblemi" width="80" height="80"><strong>SOYTURK<br>WORKS</strong></div><div class="expense-sidebar-subtitle">FİNANS VE MUHASEBE</div><section class="expense-company-card"><span>AKTİF FİRMA</span><strong id="expenseSideCompany"></strong><a href="/companies">Firma değiştir ↗</a></section><nav><div class="expense-nav-label">MODÜLLER</div><a href="/workspace/PUSULA/" data-page="efatura"><i>▤</i> Gelen E-Fatura Takip</a><a href="/workspace/PUSULA/takip/"><i>☁</i> Gelen E-Fatura İzibiz</a><a href="/workspace/PUSULA/masraf/" class="active" aria-current="page"><i>▧</i> Masraf Fişleri</a><a href="/workspace/PUSULA/" data-page="satis"><i>▤</i> Satış Faturaları</a><a href="/workspace/PUSULA/" data-page="satis-kesme"><i>✎</i> Satış Faturası Kesme</a><a href="/workspace/PUSULA/" data-page="yevmiye"><i>✈</i> Yurt Dışı Yevmiye Kaydı</a><a href="/workspace/PUSULA/" data-page="mutabakat"><i>♧</i> Cari Mutabakat</a><a href="/workspace/PUSULA/" data-page="notlar"><i>▣</i> Not Alma</a><div class="expense-nav-disabled">• &nbsp; + Yeni modül ekle</div></nav><div class="expense-sidebar-foot"><a href="/workspace/PUSULA/" data-page="efatura" title="Aktarım için çalışma alanını aç">Eski yerel kayıtları aktar</a><div><a href="/account">Hesabım</a><button type="button" id="expenseLogout">Çıkış yap</button></div></div>';
 side.querySelector('#expenseSideCompany').textContent=company.name;
 const icons=['<path d="M6 3h12v18H6zM9 7h6M9 10h6M12 13v5m-3-3 3 3 3-3"/>','<path d="M4 12a8 8 0 0 1 14-5M20 12a8 8 0 0 1-14 5M18 3v4h-4M6 21v-4h4"/>','<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 7h6M9 11h6M9 15h3"/>','<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h4"/>','<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M13 3v6h6m-7 6 7-7 2 2-7 7-3 1z"/>','<circle cx="10" cy="10" r="7"/><path d="M3 10h14M10 3c-4 4-4 10 0 14M10 3c2 2 3 5 3 7M15 14h7v8h-7zM17 17h3M17 19h3"/>','<circle cx="7" cy="6" r="3"/><circle cx="17" cy="6" r="3"/><path d="M2 16v-2a4 4 0 0 1 8 0M14 14a4 4 0 0 1 8 0v2M7 18h10m-2-2 2 2-2 2M9 22l-2-2 2-2"/>','<path d="M5 3h14v14l-4 4H5zM15 21v-4h4M8 7h8M8 11h8M8 15h4"/>'];side.querySelectorAll('nav i').forEach((node,index)=>{node.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[index]+'</svg>';});
 side.addEventListener('click',e=>{const link=e.target.closest('[data-page]');if(link)try{sessionStorage.setItem('sw:company:v2:PUSULA:fc_active_page',link.dataset.page);}catch{}});
 side.querySelector('#expenseLogout').onclick=()=>run(async()=>{if(dirty||saving||busy)throw Error('Çıkış yapmadan önce devam eden işlemin tamamlanmasını bekleyin.');const response=await fetch('/api/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});if(!response.ok)throw Error('Çıkış tamamlanamadı.');location.href='/login';});
 document.body.prepend(side);
 const list=document.querySelector('.worklist'),grid=document.createElement('div'),left=document.createElement('div'),empty=document.createElement('section');grid.className='expense-work-grid';left.className='expense-left';empty.className='expense-detail-empty panel';empty.innerHTML='<h2>▧ &nbsp; Fiş Detayı</h2><p>Görseli, okunan bilgileri ve muhasebe satırlarını incelemek için listeden bir fiş açın.</p>';const main=document.querySelector('main');main.insertBefore(grid,document.querySelector('.heading'));grid.append(left,empty,document.getElementById('editor'));left.append(document.querySelector('.heading'),document.querySelector('.stats'),document.getElementById('notice'),document.getElementById('progressPanel'),list);list.insertBefore(document.querySelector('.capture'),document.querySelector('.filters'));
 const tabs=document.querySelector('.filters [role=group]');tabs.innerHTML='<button data-filter="all" aria-pressed="true">☷ &nbsp; Fişler (Tümü)</button><button data-filter="pending" aria-pressed="false">◷ &nbsp; İnceleme Bekleyen</button><button data-filter="checked" aria-pressed="false">⇧ &nbsp; Logo’ya Aktarılacak</button><button data-filter="exported" aria-pressed="false">✓ &nbsp; Aktarılanlar</button><button data-filter="archived" aria-pressed="false">Arşiv</button>';
 const toolbar=document.createElement('div');toolbar.className='expense-bulkbar';toolbar.innerHTML='<select id="expenseBulkAction" aria-label="Toplu işlemler"><option value="">Toplu işlemler</option><option value="advance">Ödeme hesabını 195.01.002 yap</option><option value="backup">Seçilenleri yedekle</option><option value="exported">Logo’da aktarıldı olarak işaretle</option></select><button id="expenseBulkApply" type="button" class="secondary">Uygula</button><span id="expenseSelected">0 seçili</span>';list.insertBefore(toolbar,document.getElementById('receipts'));
 const extra=document.createElement('div');extra.className='expense-extra-filters';extra.innerHTML='<label>Fiş tarihi: başlangıç<input id="expenseDateFrom" type="date"></label><label>Fiş tarihi: bitiş<input id="expenseDateTo" type="date"></label><label>Otomatik okuma<select id="expenseOcrFilter" aria-describedby="expenseFilterHelp"><option value="">Tüm okuma durumları</option><option value="done">Okundu</option><option value="pending">Okuma bekliyor</option><option value="error">Okuma hatası</option></select></label><button type="button" id="expenseClearFilters" class="secondary sw-trash-clear" data-clear-label="Aktif fişleri temizle" aria-label="Aktif fişleri temizle">Temizle</button>';list.insertBefore(extra,toolbar);
 const filterActions=document.createElement('div');filterActions.className='expense-filter-actions';const clearFilters=extra.querySelector('#expenseClearFilters');clearFilters.replaceWith(filterActions);filterActions.append(document.getElementById('copyLink'),clearFilters);
 const deleteArchived=document.createElement('button');deleteArchived.type='button';deleteArchived.id='expenseDeleteArchived';deleteArchived.className='secondary';deleteArchived.textContent='Seçilenleri sil';deleteArchived.hidden=true;extra.after(deleteArchived);
 const filters=document.querySelector('.filters'),capture=document.querySelector('.capture');list.insertBefore(tabs,capture);extra.prepend(document.getElementById('search'));filters.remove();list.insertBefore(toolbar,extra);
 capture.querySelector('.actions').append(document.getElementById('resume'));
 const scanHint=document.createElement('div');scanHint.className='expense-scan-hint';scanHint.textContent='Fotoğrafı kullan dedikten sonra “Bir fiş daha çek” ile devam edin. Dosya seçerek birden fazla fişi de ekleyebilirsiniz.';capture.querySelector('.actions').after(scanHint);
 const searchInput=document.getElementById('search'),searchLabel=document.createElement('label');searchLabel.className='expense-search-label';searchLabel.textContent='Fiş numarası';searchInput.replaceWith(searchLabel);searchLabel.append(searchInput);
 extra.insertAdjacentHTML('afterend','<p id="expenseFilterHelp" class="hint expense-filter-help">Tarih ve okuma durumu fiş listesini süzer. “Okundu”, belge kontrolünün tamamlandığı anlamına gelmez.</p>');
 const columnHead=document.createElement('div');columnHead.className='expense-table-head';columnHead.innerHTML='<label class="expense-select-all"><input id="expenseSelectAll" type="checkbox" aria-label="Görünür fişlerin tümünü seç ve XML indir"><span>Tümünü seç ve XML indir</span></label><span>Fiş</span><span>Tarih</span><span>Firma / İşletme</span><span>Tutar</span><span>OCR</span><span>Durum</span><span></span>';list.insertBefore(columnHead,document.getElementById('receipts'));
 const top=document.querySelector('.topbar'),theme=document.getElementById('expenseTheme'),companyLink=top.querySelector('a[href="/companies"]'),tools=document.createElement('div'),calendar=document.createElement('button'),notifications=document.createElement('button'),calendarWrap=document.createElement('div'),calendarPanel=document.createElement('div');
 tools.className='expense-top-tools';calendarWrap.className='expense-calendar-wrap';calendarPanel.className='expense-calendar-panel';calendarPanel.id='expenseCalendar';calendarPanel.hidden=true;calendarPanel.setAttribute('role','dialog');calendarPanel.setAttribute('aria-label','Fiş tarihi seç');
 const svg=body=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+body+'</svg>';
 notifications.type='button';notifications.id='expenseNotification';notifications.className='secondary expense-top-icon expense-notification';notifications.innerHTML=svg('<path d="M18 8a6 6 0 0 0-12 0c0 6-2 6-2 8h16c0-2-2-2-2-8M10 19a2 2 0 0 0 4 0"/>')+'<span class="expense-notification-dot" aria-hidden="true" hidden></span>';notifications.setAttribute('aria-label','Fiş bildirimleri');notifications.title='Fiş bildirimleri';notifications.onclick=()=>{const n=document.getElementById('pending').textContent;notice(n+' fiş inceleme bekliyor.');};
 calendar.type='button';calendar.className='secondary expense-top-icon expense-calendar-button';calendar.innerHTML=svg('<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M7.5 3v4M16.5 3v4M3.5 9h17M8 13h2M14 13h2M8 17h2"/>');calendar.setAttribute('aria-label','Fiş tarihi seç');calendar.setAttribute('aria-haspopup','dialog');calendar.setAttribute('aria-controls','expenseCalendar');calendar.setAttribute('aria-expanded','false');calendar.title='Fiş tarihi';calendar.onclick=()=>toggleExpenseCalendar();
 theme.classList.add('expense-top-icon','expense-theme-icon');theme.innerHTML=svg('<circle cx="12" cy="12" r="3.5"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/>');theme.title='Açık veya koyu görünüm';
 calendarWrap.append(calendar,calendarPanel);tools.append(notifications,calendarWrap,theme,companyLink);top.append(tools);
 document.querySelector('#count + span').textContent='Taranan Fiş';document.querySelector('#pending + span').textContent='İnceleme Bekleyen';document.querySelector('#checked + span').textContent='Düzeltilen';document.querySelector('#total + span').textContent='Logo’ya Aktarıma Hazır';document.getElementById('camera').textContent='＋ Fiş Yükle / Tara';document.getElementById('pick').textContent='▧ Dosya Seç';
 for(const id of ['count','pending','checked','total']){const value=document.getElementById(id);value.parentElement.append(value);}
 const editorHead=document.querySelector('#editor .dialog-head'),nav=document.createElement('div');nav.className='expense-detail-nav';nav.innerHTML='<span id="expenseDetailStatus" class="badge">İncelemede</span><button type="button" id="expensePrev" class="secondary" aria-label="Önceki fiş">‹</button><span id="expenseDetailPosition"></span><button type="button" id="expenseNext" class="secondary" aria-label="Sonraki fiş">›</button>';editorHead.insertBefore(nav,document.getElementById('closeEditor'));const controls=document.querySelector('#editor .source .actions');controls.insertAdjacentHTML('beforeend','<button type="button" id="expenseZoomOut" class="text-button" aria-label="Küçült">⊖</button><button type="button" id="expenseZoomIn" class="text-button" aria-label="Büyüt">⊕</button>');
 const viewerTools=document.createElement('div');viewerTools.className='expense-viewer-tools';viewerTools.setAttribute('role','group');viewerTools.setAttribute('aria-label','Fiş görseli kontrolleri');
 const viewerIcons={in:'<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M10 7v6M7 10h6"/>',out:'<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5 5M7 10h6"/>',rotate:'<path d="M20 11a8 8 0 1 1-2.3-5.7L20 8M20 3v5h-5"/>'};
 for(const [label,id,icon] of [['Yakınlaştır','expenseZoomIn','in'],['Uzaklaştır','expenseZoomOut','out'],['Görseli döndür','rotate','rotate']]){const button=document.createElement('button');button.type='button';button.title=label;button.setAttribute('aria-label',label);button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+viewerIcons[icon]+'</svg>';button.onclick=()=>$(id).click();viewerTools.append(button);}
 document.getElementById('preview').after(viewerTools);
 const fix=document.createElement('button');fix.type='button';fix.id='fixExportMapping';fix.className='secondary';fix.textContent='Eksik Logo alanlarını aç';fix.hidden=true;document.getElementById('exportReason').after(fix);
 const accounting=document.createElement('section');accounting.className='expense-accounting';accounting.hidden=true;const lineHead=document.getElementById('addLine').closest('.list-head'),lineHint=lineHead.nextElementSibling;lineHead.querySelector('h3').textContent='Muhasebe Satırları (Logo’ya Aktarılacak)';accounting.append(lineHead,lineHint,document.getElementById('flightSplit'),document.getElementById('lines'));(inlineAccounting?left:document.querySelector('#editor .editor-body')).append(accounting);
 const sellerLabel=document.querySelector('#editForm [name=seller]').closest('label');
 const descriptionLabel=document.createElement('label');descriptionLabel.className='full';
 descriptionLabel.textContent='Satır açıklaması';
 const descriptionText=document.createElement('textarea');descriptionText.id='expenseDescriptionMirror';descriptionText.maxLength=200;descriptionText.rows=2;
 descriptionLabel.append(descriptionText);sellerLabel.after(descriptionLabel);

 const archiveAction=document.createElement('button');archiveAction.type='button';archiveAction.className='secondary';archiveAction.id='expenseArchiveAction';archiveAction.textContent='Arşive ekle';archiveAction.onclick=()=>document.getElementById('archive').click();const headActions=document.createElement('div');headActions.className='expense-head-actions';const addLine=document.getElementById('addLine');addLine.before(headActions);headActions.append(addLine,archiveAction);
 document.getElementById('editWarnings').hidden=true;document.querySelector('#editForm .review').hidden=true;document.getElementById('save').hidden=true;
 document.querySelector('#editor .source details').hidden=true;document.getElementById('archive').hidden=true;document.getElementById('draftBackup').hidden=true;
 document.getElementById('search').placeholder='Fiş no ara…';document.getElementById('search').setAttribute('aria-label','Fiş numarası ara');
 const flightSelect=document.createElement('select');flightSelect.id='flightRate';
 flightSelect.innerHTML='<option value="">Seç</option>'+receiptVatRates.map(r=>'<option value="'+r+'">%'+r+'</option>').join('');
 $('flightRate').replaceWith(flightSelect);
 const desk=document.createElement('section');desk.id='receiptDesk';
 desk.innerHTML='<header class="desk-heading"><h1>Masraf fişleri</h1><label class="desk-period">İşlenecek ay<input type="month" id="postingMonth"></label><button type="button" id="clearAllDesk" class="secondary">Tümünü temizle</button><div id="deskSettings"></div></header><div class="desk-tools"><label>Ödeme hesabı<select id="deskPayment"><option value="">Fişteki hesap</option><option value="advance">195 · İş avansı</option><option value="309.07">9190 · Kredi kartı</option><option value="309.03">3915 · Kredi kartı</option></select></label><label id="advanceLabel" hidden>Avans hesabı<input id="advanceCode" value="195.01.002" maxlength="20" placeholder="195.01.002"></label><div id="deskCapture"></div></div><div class="desk-command"><div id="deskSelect"></div><div id="deskExport"></div></div><div id="deskMonth" role="status" hidden></div><div id="deskLedger"></div>';
 left.prepend(desk);
 const settings=document.createElement('details');settings.innerHTML='<summary>İşlemler</summary>';desk.querySelector('#deskSettings').append(settings);
 for(const element of [tabs,extra,toolbar,$('expenseDeleteArchived'),$('openProfiles'),$('backup')])settings.append(element);
 const captureActions=desk.querySelector('#deskCapture');
 for(const id of ['camera','pick','cameraInput','files','copyLink'])captureActions.append($(id));
 $('camera').textContent='Fiş çek';$('pick').textContent='Toplu yükle';
 desk.querySelector('#deskSelect').append(columnHead.querySelector('label'),$('expenseSelected'));
 desk.querySelector('#deskExport').append($('xml'));$('xml').textContent='XML indir';
 desk.querySelector('.desk-command').after($('progressPanel'),$('notice'));$('stopQueue').textContent='Durdur';
 desk.querySelector('#deskLedger').after($('exportReason'),$('readyGroups'),$('fixExportMapping'));
 $('accountSearch').before($('accountImport'),$('accountFile'));
 $('clearAllDesk').onclick=()=>$('expenseClearFilters').click();
 const previewDialog=document.createElement('dialog');previewDialog.id='receiptPreview';previewDialog.innerHTML='<button type="button" class="preview-close" aria-label="Kapat">×</button><div class="preview-stage"><div class="preview-content"></div></div><div class="preview-tools"><button type="button" data-preview-zoom="-1" aria-label="Uzaklaştır" title="Uzaklaştır"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"></circle><path d="M14.5 14.5 20 20M7 10h6"></path></svg></button><button type="button" data-preview-zoom="1" aria-label="Yakınlaştır" title="Yakınlaştır"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6"></circle><path d="M14.5 14.5 20 20M7 10h6M10 7v6"></path></svg></button><button type="button" data-preview-hand aria-label="Sürükle" title="Sürükle" aria-pressed="true"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 12V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v7c0 4-2.5 6-6 6h-2c-2 0-3.5-1-4.5-2.5L4 15a1.7 1.7 0 0 1 2.5-2z"></path></svg></button></div>';document.body.append(previewDialog);
 const previewStage=previewDialog.querySelector('.preview-stage'),previewContent=previewDialog.querySelector('.preview-content'),handButton=previewDialog.querySelector('[data-preview-hand]');
 let zoom=1,panX=0,panY=0,drag=null;
 const movePreview=()=>{previewContent.style.transform='translate('+panX+'px,'+panY+'px) scale('+zoom+')';};
 previewDialog.querySelector('.preview-close').onclick=()=>previewDialog.close();
 previewDialog.querySelectorAll('[data-preview-zoom]').forEach(button=>button.onclick=()=>{zoom=Math.max(.5,Math.min(4,Math.round((zoom+Number(button.dataset.previewZoom)*.25)*100)/100));movePreview();});
 handButton.onclick=()=>{const active=handButton.getAttribute('aria-pressed')!=='true';handButton.setAttribute('aria-pressed',String(active));previewStage.classList.toggle('panning',active);};
 previewStage.classList.add('panning');
 previewStage.addEventListener('pointerdown',event=>{if(handButton.getAttribute('aria-pressed')!=='true'||event.button!==0)return;drag={id:event.pointerId,x:event.clientX,y:event.clientY,startX:panX,startY:panY};previewStage.setPointerCapture(event.pointerId);previewStage.classList.add('dragging');event.preventDefault();});
 previewStage.addEventListener('pointermove',event=>{if(!drag||event.pointerId!==drag.id)return;panX=drag.startX+event.clientX-drag.x;panY=drag.startY+event.clientY-drag.y;movePreview();});
 const endPreviewDrag=()=>{drag=null;previewStage.classList.remove('dragging');};
 previewStage.addEventListener('pointerup',endPreviewDrag);previewStage.addEventListener('pointercancel',endPreviewDrag);previewStage.addEventListener('lostpointercapture',endPreviewDrag);
 previewDialog.addEventListener('click',event=>{if(event.target===previewDialog)previewDialog.close();});
 previewDialog.addEventListener('close',()=>{const source=previewDialog.dataset.url;if(source)URL.revokeObjectURL(source);previewContent.replaceChildren();delete previewDialog.dataset.url;zoom=1;panX=0;panY=0;drag=null;movePreview();handButton.setAttribute('aria-pressed','true');previewStage.classList.add('panning');});
 desk.querySelector('#deskSettings').before(theme);
 const today=new Date();$('postingMonth').value=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0');
 const monthInput=$('postingMonth'),monthLabel=monthInput.closest('label'),monthButton=document.createElement('button'),monthPanel=document.createElement('div');
 monthButton.type='button';monthButton.className='month-toggle';monthPanel.className='month-picker';monthPanel.hidden=true;
 monthLabel.after(monthButton,monthPanel);monthLabel.hidden=true;
 let calendarYear=today.getFullYear();
 function drawMonthPicker(){
   monthButton.textContent=new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(new Date(monthInput.value+'-15T12:00:00'));
   const labels=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('tr-TR',{month:'short'}).format(new Date(calendarYear,i,1)));
   monthPanel.innerHTML='<div class="month-year"><button type="button" data-year="-1" aria-label="Önceki yıl">‹</button><strong>'+calendarYear+'</strong><button type="button" data-year="1" aria-label="Sonraki yıl">›</button></div><div class="month-grid">'+labels.map((label,i)=>{const value=calendarYear+'-'+String(i+1).padStart(2,'0');return '<button type="button" data-month="'+value+'" aria-pressed="'+(value===monthInput.value)+'">'+label+'</button>';}).join('')+'</div>';
 }
 monthButton.onclick=()=>{monthPanel.hidden=!monthPanel.hidden;if(!monthPanel.hidden){calendarYear=Number(monthInput.value.slice(0,4));drawMonthPicker();}};
 monthPanel.onclick=event=>{const year=event.target.closest('[data-year]'),month=event.target.closest('[data-month]');if(year){calendarYear+=Number(year.dataset.year);drawMonthPicker();}if(month){monthInput.value=month.dataset.month;monthPanel.hidden=true;drawMonthPicker();render();}};
 document.addEventListener('click',event=>{if(!monthPanel.contains(event.target)&&event.target!==monthButton)monthPanel.hidden=true;});
 monthInput.onchange=()=>{drawMonthPicker();render();};drawMonthPicker();
 desk.querySelector('#deskPayment').onchange=()=>{$('advanceLabel').hidden=$('deskPayment').value!=='advance';render();};
 $('advanceCode').onchange=()=>render();
 const formPayment=$('editForm').elements.paymentCard;
 const free=document.createElement('input');free.name='paymentCard';free.maxLength=20;free.setAttribute('list','deskPaymentOptions');free.placeholder='195.xx veya kart hesabı';
 const paymentOptions=document.createElement('datalist');paymentOptions.id='deskPaymentOptions';
 paymentOptions.append(...Array.from(formPayment.options).filter(o=>o.value).map(o=>o.cloneNode(true)));formPayment.replaceWith(free,paymentOptions);
 document.body.classList.add('receipt-desk');
}
$('copyLink').textContent='Telefona Bağla';$('copyLink').title='Fiş bağlantısını kopyala; telefonda aynı hesapla aç';
$('company').textContent=company.name;$('workspace').href='/workspace/'+company.id+'/';document.title=company.name+' · Masraf Fişleri';
if(!expenseRulesReady){
  $('openProfiles').style.display='none';
  $('accountImport').style.display='none';
  $('expenseTheme').style.display='none';
  const cardLabel=$('editForm').elements.paymentCard.closest('label');
  cardLabel.style.display='none';
  if(cardLabel.previousElementSibling)cardLabel.previousElementSibling.style.display='none';
}
const base='/api/expenses/'+company.id+'/',escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let receipts=[],profiles={revision:0,categories:{}},filter='all',busy=false,stop=false,editing=null,dirty=false,saving=false,previewURL=null,previewSourceBlob=null,cropManual=false,cropEditToken=0,rotation=0,viewerX=0,viewerY=0,viewerDrag=null,worker=null,refreshPromise=null,pdfModule=null,openRequest=0,expenseZoom=100,saveTimer=null,activeLineIndex=0;
const expenseSelected=new Set();let expenseVisible=[],inlineExpanded=true;
function batchPayment(){
  return $('deskPayment').value==='advance'?$('advanceCode').value.trim():$('deskPayment').value;
}
let ledgerKey='';
function drawLedger(list){
  const key=JSON.stringify([profiles.revision,list.map(r=>[r.id,r.revision,expenseSelected.has(r.id)])]);
  if(key===ledgerKey||$('deskLedger').contains(document.activeElement))return;
  ledgerKey=key;

  const parts=['<div class="ledger-head"><span></span><span>Fiş</span><span>Kod</span><span>Kod açıklaması</span><span>Miktar</span><span>Birim fiyat</span><span>Dahil / hariç</span><span>KDV</span><span>KDV tutarı</span><span>Tarih</span><span>Açıklama</span></div>'];
  const groups=new Map();
  for(const r of [...list].sort((a,b)=>(a.created||0)-(b.created||0))){
    const lines=r.lines.length?r.lines:[{}];
    for(const [index,l] of lines.entries()){
      const category=l.category||'other';
      if(!groups.has(category))groups.set(category,[]);
      groups.get(category).push({r,l,index});
    }
  }
  for(const [category,rows] of groups){
    parts.push('<h3 class="ledger-category" data-category="'+escape(category)+'">'+escape(categories[category]||'Diğer')+'</h3>');
    for(const {r,l,index} of rows){
      const candidate=l.expenseCode||lineProfile(l,profiles,company.id,r).accountCode||'';
      const account=/^\d{3}(?:\.\d+)*$/.test(candidate)?candidate:'';
      const name=account?(accountPlan.accounts.find(a=>a.code===account)?.name||'—'):'—';
      const qty=l.quantity??1,price=Number.isSafeInteger(l.gross)&&validQuantity(qty)?Math.round(l.gross/qty):null;
      const vat=lineAmounts(l).vat;
      const issue=(condition,message)=>condition?' class="ledger-field-missing" aria-invalid="true" title="'+message+'"':'';
      const identityMissing=!r.number||!r.seller;
      const image=r.source?.type==='application/pdf'?'<span>PDF</span>':'<img loading="lazy" src="'+escape(imageURL(r.id))+'" alt="">';
      parts.push('<div class="ledger-row" data-id="'+escape(r.id)+'" data-index="'+index+'" data-original-date="'+escape(r.date||'')+'"><input type="checkbox" data-select="'+escape(r.id)+'" aria-label="Fişi seç" '+(expenseSelected.has(r.id)?'checked':'')+'><button type="button" class="ledger-thumb" data-preview="'+escape(r.id)+'" aria-label="Fişi görüntüle">'+image+'</button><button type="button" class="ledger-code'+(!account?' ledger-field-missing':'')+'" title="'+(!account?'Hesap kodu seçin':'Hesap planını aç')+'" data-ledger-plan>'+escape(account||'Hesap seç')+'</button><span class="ledger-name">'+escape(name)+'</span><input data-line-field="quantity" inputmode="decimal" aria-label="Miktar" value="'+escape(qty)+'"'+issue(!validQuantity(qty),'Miktar eksik veya geçersiz')+'><input data-line-field="price" inputmode="decimal" aria-label="Birim fiyat" placeholder="Tutar eksik" value="'+groupedAmount(price)+'"'+issue(!Number.isSafeInteger(l.gross)||l.gross<=0,'Birim fiyat eksik')+'><select data-line-field="vatIncluded" aria-label="KDV dahil veya hariç"><option value="true" '+(l.vatIncluded!==false?'selected':'')+'>Dahil</option><option value="false" '+(l.vatIncluded===false?'selected':'')+'>Hariç</option></select><select data-line-field="vatRate" aria-label="KDV oranı"'+issue(!supportedReceiptLine(l),'KDV oranı seçin')+'><option value="">KDV seç</option>'+receiptVatRates.map(rate=>'<option value="'+rate+'" '+(l.vatRate===rate?'selected':'')+'>%'+rate+'</option>').join('')+'</select><output>'+escape(amount(vat)||'—')+'</output><input type="date" data-line-field="date" aria-label="Fiş tarihi" value="'+escape(r.date||'')+'"'+issue(!r.date,'Fiş tarihi eksik')+'><input data-line-field="description" aria-label="Açıklama" value="'+escape((l.descriptionEdited?l.description:receiptDescription(r)).replace(/(F[İI][ŞS]\s*NO\s*:\s*\S+\s*)@\s*/iu,'$1'))+'"'+issue(identityMissing,!r.number&&!r.seller?'Fiş numarası ve satıcı eksik':!r.number?'Fiş numarası eksik':'Satıcı eksik')+'></div>');
    }
  }
  $('deskLedger').innerHTML=parts.join('')||'<p class="desk-empty">Fiş çek veya dosya yükle.</p>';

}
let expenseCalendarMonth=null;
const localISO=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
function drawExpenseCalendar(){
  const panel=$('expenseCalendar');if(!panel)return;const current=expenseCalendarMonth||new Date(),year=current.getFullYear(),month=current.getMonth(),first=new Date(year,month,1),selected=$('expenseDateFrom').value,today=localISO(new Date()),title=new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric'}).format(first);
  const headings=['Pt','Sa','Ça','Pe','Cu','Ct','Pz'].map(day=>'<span>'+day+'</span>').join(''),days=[];
  for(const {date,iso,outside} of calendarDays(year,month))days.push('<button type="button" data-expense-day="'+iso+'" class="'+(outside?'outside ':'')+(iso===today?'today ':'')+(iso===selected?'selected':'')+'" aria-label="'+escape(new Intl.DateTimeFormat('tr-TR',{day:'numeric',month:'long',year:'numeric'}).format(date))+'" aria-pressed="'+(iso===selected)+'">'+date.getDate()+'</button>');
  panel.innerHTML='<div class="expense-calendar-head"><button type="button" data-calendar-prev aria-label="Önceki ay">‹</button><strong>'+escape(title)+'</strong><button type="button" data-calendar-next aria-label="Sonraki ay">›</button></div><div class="expense-calendar-week">'+headings+'</div><div class="expense-calendar-days">'+days.join('')+'</div><p>Başlangıç tarihini seçin</p>';
}
function toggleExpenseCalendar(force){
  const panel=$('expenseCalendar'),button=document.querySelector('.expense-calendar-button');if(!panel||!button)return;const open=force===undefined?panel.hidden:force;panel.hidden=!open;button.setAttribute('aria-expanded',String(open));if(open){const value=$('expenseDateFrom').value,parts=value.split('-').map(Number);expenseCalendarMonth=value?new Date(parts[0],parts[1]-1,1):new Date(new Date().getFullYear(),new Date().getMonth(),1);drawExpenseCalendar();}
}
if(expenseRulesReady){
  $('expenseCalendar').addEventListener('click',event=>{const target=event.target.closest('button');if(!target)return;if(target.hasAttribute('data-calendar-prev')||target.hasAttribute('data-calendar-next')){const change=target.hasAttribute('data-calendar-prev')?-1:1;expenseCalendarMonth=new Date(expenseCalendarMonth.getFullYear(),expenseCalendarMonth.getMonth()+change,1);drawExpenseCalendar();return;}const day=target.dataset.expenseDay;if(day){$('expenseDateFrom').value=day;if($('expenseDateTo').value&&$('expenseDateTo').value<day)$('expenseDateTo').value='';toggleExpenseCalendar(false);render();}});
  document.addEventListener('click',event=>{if(!$('expenseCalendar').hidden&&!event.target.closest('.expense-calendar-wrap'))toggleExpenseCalendar(false);});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('expenseCalendar').hidden){event.preventDefault();toggleExpenseCalendar(false);document.querySelector('.expense-calendar-button').focus();}});
}
const money=(value,currency='TRY')=>Number.isSafeInteger(value)?new Intl.NumberFormat('tr-TR',{style:'currency',currency:['TRY','USD','EUR','GBP'].includes(currency)?currency:'TRY'}).format(value/100):'Tutar okunmadı';
const imageURL=id=>base+'image/'+id;
const normalizeLine=(line,receipt)=>{const oldFlight=line.category==='flight'&&line.vatIncluded===undefined&&Number.isSafeInteger(line.gross)&&Number.isFinite(line.vatRate);const prefix=receiptDescription(receipt);return {...line,category:line.category==='bakery'?'meal':line.category,gross:oldFlight?Math.round(line.gross*100/(100+line.vatRate)):line.gross,vatIncluded:oldFlight?false:line.vatIncluded!==false,description:!line.description?.trim()?prefix:!line.descriptionReady&&prefix&&!line.description.startsWith('FİŞ NO:')?(prefix+' · '+line.description).slice(0,200):line.description,descriptionReady:true};};
const suggestExpenseCode=(receipt,line)=>{if(!expenseRulesReady)return line;const code=rememberedProfile(receipt,line,profiles)?.accountCode||profiles.memories?.[memoryKey(receipt,line)];return !line.expenseCode&&code?{...line,expenseCode:code}:line;};
function notice(message){$('notice').textContent=message;$('notice').hidden=!message;}
async function api(action,body,raw=false){
  const r=await fetch(base+action,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':raw?body.type||'application/octet-stream':'application/json'},body:body===undefined?undefined:raw?body:JSON.stringify(body)});
  const data=await r.json();if(!r.ok){if(r.status===401)throw Error('Oturum sona erdi. Kaydedilmemiş düzenlemeyi yedekle; aynı firma bağlantısından yeniden giriş yap.');throw Object.assign(Error(data.error||'İşlem tamamlanamadı.'),{status:r.status});}return data;
}
function refresh(){
  if(refreshPromise)return refreshPromise;
  refreshPromise=(async()=>{const data=await api('list');receipts=data.receipts.map(r=>({...r,lines:r.lines.map(l=>normalizeLine(l,r))}));profiles=data.profiles;render();$('sync').textContent='Hesapla eşitlendi · '+new Date().toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'});})().finally(()=>{refreshPromise=null;});return refreshPromise;
}
let expenseHiddenAt=Date.now();window.SWSetEmbeddedActive=active=>{if(!active&&window.SW_EMBED_ACTIVE)expenseHiddenAt=Date.now();const stale=Date.now()-expenseHiddenAt>15000;window.SW_EMBED_ACTIVE=active;if(active&&stale&&!busy&&!dirty&&!saving&&!$('editor').open&&!$('profiles').open)refresh().catch(e=>{$('sync').textContent=e.message;});};
function render(){
  if(inlineAccounting&&document.querySelector('.expense-accounting')?.contains(document.activeElement)){if(dirty)$('xml').disabled=true;return;}
  const active=receipts.filter(r=>!r.archived),duplicates=duplicateIds(receipts),reviewed=r=>r.reviewed&&!issues(r).length&&!duplicates.has(r.id);
  $('count').textContent=active.length;$('checked').textContent=active.filter(reviewed).length;$('pending').textContent=active.filter(r=>!reviewed(r)).length;
  if(expenseRulesReady){const pending=Number($('pending').textContent),button=$('expenseNotification');button.querySelector('.expense-notification-dot').hidden=!pending;button.setAttribute('aria-label',pending+' fiş inceleme bekliyor');}
  $('total').textContent=expenseRulesReady?active.filter(r=>!r.exported&&!duplicates.has(r.id)&&exportReadiness([r],profiles,company.id).ready).length:money(active.filter(r=>r.currency==='TRY').reduce((sum,r)=>sum+(r.total||0),0));
  const queryText=normalize($('search').value),query=expenseRulesReady?queryText.trim().replace(/^fis\s*(?:no|numarasi)?\s*[:#-]?\s*/,''):queryText;const from=$('expenseDateFrom')?.value||'',to=$('expenseDateTo')?.value||'',ocr=$('expenseOcrFilter')?.value||'';
  const list=receipts.filter(r=>(filter==='archived'?r.archived:!r.archived)&&(filter!=='pending'||!reviewed(r))&&(filter!=='reviewed'||reviewed(r))&&(filter!=='checked'||(!r.exported&&!duplicates.has(r.id)&&exportReadiness([r],profiles,company.id).ready))&&(filter!=='exported'||r.exported)&&matchesReceiptFilters(r,{from,to,ocr})&&normalize(expenseRulesReady?r.number:r.seller+' '+r.number+' '+r.lines.map(l=>l.description).join(' ')).includes(query));expenseVisible=list;
  if(expenseRulesReady)drawLedger(list);
  else $('receipts').innerHTML=list.map(r=>{
    const problems=issues(r),ok=reviewed(r),types=[...new Set(r.lines.map(l=>categories[l.category]))].filter(Boolean).join(' · ');
    const warning=r.error||problems[0]||'';
    return '<article class="receipt panel"><div class="receipt-top"><span class="step">'+(r.source.type==='application/pdf'?'PDF BELGE':'MASRAF FİŞİ')+'</span><span class="badge '+(ok?'ok':'')+'">'+(r.archived?'Arşiv':ok?'Kontrol edildi':'Kontrol gerekli')+'</span></div><h3>'+escape(r.seller||'Satıcı henüz okunmadı')+'</h3><div class="meta">'+escape(r.date||'Tarih eksik')+' · '+escape(r.number||'Belge no eksik')+'</div><div class="money">'+escape(money(r.total,r.currency))+'</div><div class="types">'+escape(types||'Kategori seçilecek')+'</div><p class="issue '+(ok?'good':'')+'">'+escape(warning)+'</p><button class="secondary" data-open="'+r.id+'">Fişi aç →</button></article>';
  }).join('');
  if(expenseRulesReady)$('expenseDeleteArchived').hidden=filter!=='archived';$('empty').hidden=list.length>0;$('empty').querySelector('h3').textContent=receipts.length?'Bu filtrede fiş yok.':'Henüz fiş eklenmedi.';
  if(expenseRulesReady){const available=new Set(receipts.map(r=>r.id));for(const id of expenseSelected)if(!available.has(id))expenseSelected.delete(id);$('expenseSelected').textContent=expenseSelected.size+' seçili';$('expenseSelectAll').checked=!!list.length&&list.every(r=>expenseSelected.has(r.id));$('expenseSelectAll').indeterminate=list.some(r=>expenseSelected.has(r.id))&&!$('expenseSelectAll').checked;}
  const pendingRead=active.some(r=>!r.ocrDone);$('resume').disabled=busy||!pendingRead;if(expenseRulesReady)$('resume').hidden=!pendingRead;$('camera').disabled=false;$('pick').disabled=false;
  const selected=expenseRulesReady?active.filter(r=>!r.exported&&expenseSelected.has(r.id)):active,status=expenseRulesReady?null:exportReadiness(selected,profiles,company.id);

  if(expenseRulesReady){
    const months=[...receiptPeriods(selected).keys()].filter(month=>month&&month>$('postingMonth').value);
    $('deskMonth').hidden=!months.length;
    $('deskMonth').textContent=months.join(' / ')+' · İleri tarihli fişler ayrı XML olarak indirilir.';

  }else $('exportReason').textContent=status.ready?selected.length+' fiş aktarıma hazır.':status.reasons.join('\n');
  $('xml').disabled=expenseRulesReady?!selected.length||saving||busy:!status.ready||saving||busy||dirty;
  if(expenseRulesReady){const missing=selected.filter(r=>!r.exported).flatMap(r=>r.lines||[]).find(line=>{const p=lineProfile(line,profiles,company.id);return !p.serviceCode||!(line.expenseCode||p.accountCode);});const fix=$('fixExportMapping');fix.hidden=!missing;fix.dataset.category=missing?.category||'';fix.textContent=missing?(categories[missing.category]||'Masraf')+' için eksik Logo alanlarını aç':'';}
}
function downloadJSON(value,name){const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
const imageBlobCache=new Map(),imageCacheLimit=24*1024*1024;
function trimImageCache(){let bytes=[...imageBlobCache.values()].reduce((n,item)=>n+item.size,0);while(imageBlobCache.size>8||bytes>imageCacheLimit){const [id,item]=imageBlobCache.entries().next().value;imageBlobCache.delete(id);bytes-=item.size;}}
function getBlob(id){
  const cached=imageBlobCache.get(id);if(cached){imageBlobCache.delete(id);imageBlobCache.set(id,cached);return cached.promise;}
  const item={size:0,promise:null};imageBlobCache.set(id,item);item.promise=(async()=>{const r=await fetch(imageURL(id),{cache:'no-store'});if(!r.ok)throw Error('Kaynak belge açılamadı. Oturumunu kontrol et.');const blob=await r.blob();if(imageBlobCache.get(id)===item){item.size=blob.size;trimImageCache();}return blob;})().catch(error=>{if(imageBlobCache.get(id)===item)imageBlobCache.delete(id);throw error;});trimImageCache();return item.promise;
}
async function croppedBlob(blob,crop,maxSize){if(!crop||blob.type==='application/pdf')return blob;let bitmap;try{bitmap=await createImageBitmap(blob);const x=Math.floor(crop.x*bitmap.width),y=Math.floor(crop.y*bitmap.height),w=Math.max(1,Math.min(bitmap.width-x,Math.ceil(crop.width*bitmap.width))),h=Math.max(1,Math.min(bitmap.height-y,Math.ceil(crop.height*bitmap.height))),scale=Math.min(1,maxSize/Math.max(w,h));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));canvas.getContext('2d').drawImage(bitmap,x,y,w,h,0,0,canvas.width,canvas.height);return await new Promise(resolve=>canvas.toBlob(result=>resolve(result||blob),'image/jpeg',.9));}catch{return blob;}finally{bitmap?.close();}}
const paperCache=new Map();
async function detectedPaper(record,blob){
  if(!paperCache.has(record.id))paperCache.set(record.id,(async()=>{let bitmap;try{bitmap=await createImageBitmap(blob);const scale=Math.min(1,600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);return receiptPaperFromPixels(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);}catch{return null;}finally{bitmap?.close();}})());
  const detected=await paperCache.get(record.id),old=record.crop;if(!detected)return old||null;const paper={...detected};if(old?.v===2){const bottom=old.y+old.height;if(bottom>paper.y+paper.height*.5&&bottom<paper.y+paper.height)paper.height=bottom-paper.y;}return paper;
}
const thumbCache=new Map();
function clearImageCache(){imageBlobCache.clear();paperCache.clear();for(const promise of thumbCache.values())promise.then(url=>URL.revokeObjectURL(url)).catch(()=>{});thumbCache.clear();}
function loadCroppedThumbnail(record){const key=record.id+JSON.stringify(record.crop);if(!thumbCache.has(key)){if(thumbCache.size>=100){const [old,promise]=thumbCache.entries().next().value;thumbCache.delete(old);promise.then(url=>URL.revokeObjectURL(url)).catch(()=>{});}thumbCache.set(key,getBlob(record.id).then(async blob=>croppedBlob(blob,await detectedPaper(record,blob),400)).then(blob=>URL.createObjectURL(blob)).catch(error=>{thumbCache.delete(key);throw error;}));}thumbCache.get(key).then(url=>{const image=document.querySelector('[data-crop-thumb="'+record.id+'"]');if(image)image.src=url;}).catch(()=>{});}
let thumbnailObserver=null;
function observeThumbnails(list){
  thumbnailObserver?.disconnect();
  const records=new Map(list.filter(r=>r.source.type!=='application/pdf').map(r=>[r.id,r]));
  if(!('IntersectionObserver' in window)){for(const r of records.values())loadCroppedThumbnail(r);return;}
  const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);const record=records.get(entry.target.dataset.cropThumb);if(record)loadCroppedThumbnail(record);}},{rootMargin:'200px'});thumbnailObserver=observer;
  for(const image of $('receipts').querySelectorAll('[data-crop-thumb]'))thumbnailObserver.observe(image);
}
let workerPreparation=null,cancelWorkerPreparation=null;
function prepareOcr(){
  if(workerPreparation)return workerPreparation;
  worker??=new Worker('/expenses/ocr-worker.js?v=defter8');const active=worker;
  workerPreparation=new Promise((resolve,reject)=>{
    const finish=terminate=>{clearTimeout(timer);active.onmessage=null;active.onerror=null;cancelWorkerPreparation=null;if(terminate){active.terminate();if(worker===active)worker=null;}};
    const timer=setTimeout(()=>{finish(true);reject(Error('Okuma motoru zamanında hazırlanamadı.'));},180000);
    cancelWorkerPreparation=()=>{finish(true);reject(Error('Okuma hazırlığı durduruldu.'));};
    active.onmessage=({data})=>{if(data.progress)return;if(data.error){finish(true);reject(Error(data.error));return;}if(data.ready){finish(false);resolve();}};
    active.onerror=()=>{finish(true);reject(Error('Okuma motoru başlatılamadı.'));};active.postMessage({prepare:true});
  }).catch(error=>{workerPreparation=null;throw error;});return workerPreparation;
}
let cancelActiveOcr=null;
async function recognize(blob){
  await prepareOcr();
  return new Promise((resolve,reject)=>{
    const active=worker;
    if(stop){reject(Error('Okuma durduruldu.'));return;}
    const end=(terminate=false)=>{clearTimeout(timer);cancelActiveOcr=null;active.onmessage=null;active.onerror=null;if(terminate){active.terminate();if(worker===active){worker=null;workerPreparation=null;}}};
    const timer=setTimeout(()=>{end(true);reject(Error('Okuma 3 dakika içinde tamamlanamadı. Daha küçük ve net bir fotoğrafla yeniden dene.'));},180000);
    cancelActiveOcr=()=>{end(true);reject(Error('Okuma durduruldu.'));};
    active.onmessage=({data})=>{if(data.progress){$('progressText').textContent=data.progress;return;}end(!!data.error);if(data.error)reject(Error(data.error));else resolve(data.result);};
    active.onerror=()=>{end(true);reject(Error('Okuma motoru çalıştırılamadı. Belge kaydedildi; daha sonra yeniden okuyabilir veya elle tamamlayabilirsin.'));};
    active.postMessage({blob,company:company.id});
  });
}
async function pdf(){
  if(!pdfModule){pdfModule=await import('/assets/vendor/pdf.min.mjs');pdfModule.GlobalWorkerOptions.workerSrc='/assets/vendor/pdf.worker.min.mjs';}return pdfModule;
}
async function readPDF(blob){
  const lib=await pdf(),doc=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false}).promise;
  try{
    if(doc.numPages>8)throw Error('PDF 8 sayfadan uzun. Her belgeyi ayrı PDF olarak yükle.');
    const results=[];
    for(let p=1;p<=doc.numPages;p++){
      if(stop)throw Error('Okuma durduruldu.');
      $('progressText').textContent='PDF '+p+'/'+doc.numPages+' okunuyor…';const page=await doc.getPage(p),content=await page.getTextContent();
      const rows=new Map();for(const item of content.items){if(!item.str)continue;const y=Math.round(item.transform[5]/3)*3;const row=rows.get(y)||[];row.push(item);rows.set(y,row);}
      let text=[...rows].sort((a,b)=>b[0]-a[0]).map(([,items])=>items.sort((a,b)=>a.transform[4]-b.transform[4]).map(i=>i.str).join(' ')).join('\n');
      if(text.replace(/\s/g,'').length<60){const scale=Math.min(2,2400/Math.max(page.getViewport({scale:1}).width,page.getViewport({scale:1}).height)),viewport=page.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;const b=await new Promise(r=>canvas.toBlob(r,'image/png'));const result=await recognize(b);results.push(result);canvas.width=canvas.height=1;}else results.push({text,confidence:null,alternatives:[text]});
    }
    return {text:results.map(r=>r.text).join('\n'),confidence:results.every(r=>r.confidence===null)?null:Math.min(...results.map(r=>r.confidence??100)),alternatives:[],pages:doc.numPages};
  }finally{await doc.destroy();}
}
async function barcode(blob){
  if(!('BarcodeDetector' in window)||blob.type==='application/pdf')return null;
  let bitmap;try{const formats=await BarcodeDetector.getSupportedFormats();if(!formats.length)return null;bitmap=await createImageBitmap(blob);const found=await new BarcodeDetector({formats}).detect(bitmap);return found.length?found.map(x=>x.format+': '+x.rawValue.slice(0,100)).join(' · '):null;}catch{return null;}finally{bitmap?.close();}
}
async function processReceipt(record,blob,repair=false){
  let patch;
  try{
    const result=blob.type==='application/pdf'?await readPDF(blob):await recognize(blob);patch=parseReceipt(result.text,result.confidence,company.id);if(result.headerText)patch=mergeReceiptReadings(patch,[parseReceipt(result.headerText,null,company.id)]);
    if(result.alternatives?.length>1){const alternatives=[patch,...new Set(result.alternatives.filter(t=>t!==result.text))].map(t=>typeof t==='string'?parseReceipt(t,null,company.id):t);patch=mergeReceiptReadings(patch,alternatives);if(alternatives.some(r=>r.total!==patch.total||r.vat!==patch.vat||r.number!==patch.number))patch.notes.push('İki okuma denemesinde numara veya tutar farklı çıktı; belgeyi dikkatle karşılaştır.');}
    if(expenseRulesReady)patch=reconcileReceiptRates(patch);
    if(repair){
      if(stop)throw Error('Okuma durduruldu.');
      const fixed=recoverReceipt(record,patch);
      return fixed===record?record:api('record/'+record.id,{...fixed,revision:record.revision});
    }
    if(result.pages>1)patch.notes.push('Çok sayfalı PDF: tüm sayfaların aynı belgeye ait olduğunu kontrol et.');
    const code=await barcode(blob);if(code)patch.notes.push('Barkod / karekod okundu (alanlara otomatik uygulanmadı): '+code.slice(0,170));
    const keep=new Set(record.manualFields||[]);
    if(!record.ocrDone){
      for(const key of ['seller','number','taxId','date','total','vat']){
        if(record[key]!==null&&record[key]!==undefined&&record[key]!=='')keep.add(key);
      }
      if(record.lines?.length)keep.add('lines');
    }
    for(const key of keep)patch[key]=record[key];
    if(!keep.has('lines')){
      patch.lines=patch.lines.map(line=>suggestExpenseCode(patch,line));
      if(expenseRulesReady)patch.lines=groupReadItems(patch,profiles,company.id);
    }if(expenseRulesReady&&blob.type!=='application/pdf'&&result.crop)patch.crop=result.crop;patch={...patch,ocrDone:true,error:'',exported:false};
  }catch(error){if(stop||repair)throw error;patch={...record,ocrDone:true,reviewed:false,exported:false,error:error.message};}
  return api('record/'+record.id,{...record,...patch,revision:record.revision});
}
let lastQueueRefresh=0;
let requestedBatch=null;
const checkedScans=new Map();
let uploadsInFlight=0,ocrRunning=false,ocrTasks=[],ocrTaskIds=new Set(),queueErrors=[],queueDuplicates=0,queueTotal=0,queueDone=0;
function beginQueue(){if(!busy){busy=true;stop=false;queueErrors=[];queueDuplicates=0;queueTotal=0;queueDone=0;notice('');}$('progressPanel').hidden=false;render();}
function queueProgress(){ $('progress').max=Math.max(1,queueTotal);$('progress').value=Math.min(queueDone,queueTotal); }
function enqueueOcr(record,blob=null,repair=false){if(ocrTaskIds.has(record.id))return;ocrTaskIds.add(record.id);ocrTasks.push({record,blob,repair});queueTotal++;queueProgress();}
async function finishQueue(){
  if(uploadsInFlight||ocrRunning)return;
  if(!stop&&ocrTasks.length){runOcrQueue();return;}
  const stopped=stop,errors=queueErrors.slice(),duplicates=queueDuplicates,total=queueTotal;
  ocrTasks=[];ocrTaskIds.clear();cancelWorkerPreparation?.();worker?.terminate();worker=null;workerPreparation=null;busy=false;$('progressPanel').hidden=true;render();
  notice([stopped?'Okuma durduruldu; kaydedilen fişler korunuyor.':total?'Fişler kaydedildi ve okundu.':'Yeni fiş kaydedilmedi.',duplicates?duplicates+' dosya zaten kayıtlı.':'',...errors].filter(Boolean).join('\n'));
  const batch=requestedBatch;requestedBatch=null;
  if(!stopped&&!errors.length&&batch&&batch.length===expenseSelected.size&&batch.every(id=>expenseSelected.has(id)))$('xml').click();
}
async function runOcrQueue(){
  if(ocrRunning||stop||!ocrTasks.length)return;ocrRunning=true;
  try{while(ocrTasks.length&&!stop){const task=ocrTasks.shift();$('progressText').textContent='Fiş okunuyor · '+(queueDone+1)+' / '+queueTotal;
    try{const record=await api('record/'+task.record.id);if(record.archived||record.exported)continue;
      if(stop)break;
      if(!record.ocrDone)await processReceipt(record,task.blob||await getBlob(record.id));
      else if(task.repair&&needsReceiptReading(record)){
        let fixed=recoverReceipt(record);
        if(fixed!==record)fixed=await api('record/'+record.id,fixed);
        if(needsReceiptReading(fixed))fixed=await processReceipt(fixed,await getBlob(fixed.id),true);
        checkedScans.set(record.id,fixed.revision);
      }}
    catch(error){if(!stop)queueErrors.push('Fiş okunamadı: '+error.message);}
    finally{ocrTaskIds.delete(task.record.id);queueDone++;queueProgress();if(!ocrTasks.length||Date.now()-lastQueueRefresh>1500){lastQueueRefresh=Date.now();if(refreshPromise)await refreshPromise.catch(()=>{});await refresh().catch(()=>{});}}
  }}finally{ocrRunning=false;finishQueue();}
}
async function addFiles(files){
  if(files.length>50)throw Error('Bir seferde en fazla 50 fiş seçin; dosyalar yüklenmedi.');if(!files.length)return;
  beginQueue();uploadsInFlight++;$('camera').textContent='＋ Bir fiş daha çek';
  try{for(const blob of files){
    try{if(blob.size>8*1024*1024)throw Error('Belge 8 MB sınırını aşıyor.');if(!blob.size)throw Error('Dosya boş.');
      const hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
      const saved=await api('image/'+hash,blob,true);if(saved.duplicate){queueDuplicates++;continue;}
      enqueueOcr(saved.receipt,blob);if(!stop)runOcrQueue();
    }catch(error){queueErrors.push((blob.name||'Fiş')+': '+error.message);}
  }}finally{uploadsInFlight--;finishQueue();}
}
async function runQueue(){
  if(busy)return;const pending=receipts.filter(r=>!r.archived&&!r.ocrDone);if(!pending.length){notice('Bekleyen belge yok.');return;}beginQueue();for(const record of pending)enqueueOcr(record);runOcrQueue();
}
function lineHTML(line,index){return '<div class="line" data-index="'+index+'"><div class="line-head"><strong>MASRAF SATIRI '+(index+1)+'</strong><button type="button" class="text-button" data-remove="'+index+'" aria-label="'+(index+1)+'. satırı kaldır">Kaldır</button></div><div class="line-grid"><label class="full">Logo satır açıklaması<textarea data-field="description" rows="2" maxlength="200">'+escape(line.description)+'</textarea></label></div><div class="categories" role="group" aria-label="'+(index+1)+'. satır kategorisi">'+Object.entries(categories).map(([key,label])=>'<button type="button" data-category="'+key+'" aria-pressed="'+(line.category===key)+'">'+label+'</button>').join('')+'</div><div class="expense-code"><label>Gider hesabı kodu (Logo GL_CODE1)<input data-field="expenseCode" value="'+escape(line.expenseCode||'')+'" maxlength="60" placeholder="Örn. 770.11.004" autocomplete="off"></label><div class="expense-code-actions"><button type="button" data-remember>Hafızaya kaydet</button><button type="button" data-forget>Geri al</button><span data-memory-status></span></div></div><div class="line-grid"><label>Satır tutarı ('+(line.vatIncluded===false?'KDV hariç':'KDV dahil')+')<input data-field="gross" inputmode="decimal" value="'+amount(line.gross)+'"></label><label>KDV oranı (%)<input data-field="vatRate" inputmode="decimal" value="'+escape(line.vatRate??'')+'" placeholder="Okunmadı"></label></div><div class="vat-choice" role="group" aria-label="'+(index+1)+'. satır KDV tutar biçimi"><span>KDV</span><button type="button" data-vat-included="true" aria-pressed="'+(line.vatIncluded!==false)+'">Dahil</button><button type="button" data-vat-included="false" aria-pressed="'+(line.vatIncluded===false)+'">Hariç</button></div><div class="line-summary" data-line-summary aria-live="polite"></div></div>';}
function currencyField(){return '<label class="expense-line-currency">Para birimi<select data-field="currency" aria-label="Fiş para birimi">'+[['TRY','₺'],['USD','USD'],['EUR','EUR'],['GBP','GBP']].map(([value,label])=>'<option value="'+value+'" '+((editing.currency||'TRY')===value?'selected':'')+'>'+label+'</option>').join('')+'</select></label>';}
function inlineLineHTML(line,index){
  const qty=line.quantity===undefined?1:line.quantity,unit=Number.isSafeInteger(line.gross)&&validQuantity(qty)?Math.round(line.gross/qty):null,rates=receiptVatRates;
  return '<div class="line expense-inline-line" data-index="'+index+'"><div class="expense-inline-grid">'
    +'<div class="expense-code"><label>Gider kodu<input data-field="expenseCode" value="'+escape(line.expenseCode||'')+'" maxlength="60" autocomplete="off" placeholder="Hesap seç"></label></div>'
    +'<label>Miktar<input data-field="quantity" inputmode="decimal" value="'+escape(qty??'')+'"></label>'
    +'<label class="expense-unit-price">Birim fiyat<input data-field="gross" inputmode="decimal" value="'+groupedAmount(unit)+'"></label>'
    +'<label class="expense-vat-rate">KDV oranı<span class="expense-vat-control"><select data-field="vatRate">'+(untaxedFlight(line)?'<option value="0" selected>KDV’siz</option>':'<option value="">Seç</option>')+rates.map(rate=>'<option value="'+rate+'" '+(line.vatRate===rate?'selected':'')+'>'+vatRateLabel(rate)+'</option>').join('')+'</select><span class="expense-vat-value" aria-hidden="true">'+(untaxedFlight(line)?'KDV’siz':vatRateLabel(line.vatRate))+'</span></span></label>'
    +currencyField()
    +'<div class="vat-choice"><span>Tutar biçimi</span><div><button type="button" data-vat-included="true" aria-pressed="'+(line.vatIncluded!==false)+'">Dahil</button><button type="button" data-vat-included="false" aria-pressed="'+(line.vatIncluded===false)+'">Hariç</button></div></div>'
    +'<div class="expense-line-vat"><span>KDV tutarı</span><strong data-vat-amount>—</strong></div></div>'
    +'<label class="expense-line-description">Açıklama<textarea data-field="description" rows="2" maxlength="200">'+escape(line.description)+'</textarea></label>'
    +'<div class="categories" role="group" aria-label="Masraf kategorisi">'+Object.entries(categories).map(([key,label])=>'<button type="button" data-category="'+key+'" aria-pressed="'+(line.category===key)+'">'+label+'</button>').join('')+'</div>'
    +'<div class="expense-line-actions"><button type="button" data-forget title="Gider kodunu ve kayıtlı eşleşmesini geri al">Geri al</button><span data-memory-status></span><button type="button" class="text-button" data-remove="'+index+'" aria-label="Satırı kaldır">Satırı kaldır</button></div>'
    +'<div class="line-summary" data-line-summary aria-live="polite"></div></div>';
}
function syncRightDescription(){const target=$('expenseDescriptionMirror');if(target)target.value=editing?.lines?.[activeLineIndex]?.description||'';}
function renderLines(){
  $('lines').innerHTML=editing.lines.map(expenseRulesReady?inlineLineHTML:lineHTML).join('');
  if(expenseRulesReady)for(const node of $('lines').children){
    const row=editing.lines[Number(node.dataset.index)],priceInput=node.querySelector('[data-field=gross]');

    node.dataset.initialPrice=priceInput.value;node.dataset.initialQuantity=node.querySelector('[data-field=quantity]').value;node.dataset.initialGross=Number.isSafeInteger(row.gross)?String(row.gross):'';
    priceInput.addEventListener('blur',()=>{const value=cents(priceInput.value);if(value!==null)priceInput.value=groupedAmount(value);});
    const vatSelect=node.querySelector('select[data-field=vatRate]');if(vatSelect){const update=()=>{const display=node.querySelector('.expense-vat-value');if(display)display.textContent=vatRateLabel(vatSelect.value);};vatSelect.addEventListener('input',update);vatSelect.addEventListener('change',update);}
    const setup=document.createElement('button');setup.type='button';setup.className='expense-inline-setup';setup.dataset.setup='';setup.hidden=true;node.append(setup);
  }
  if(expenseRulesReady)$('lines').querySelectorAll('[data-field=expenseCode]').forEach(input=>{
    const picker=document.createElement('div');picker.className='expense-account-picker';input.replaceWith(picker);picker.append(input);
    const button=document.createElement('button');button.type='button';button.textContent='⌄';button.setAttribute('aria-label','Hesap planını aç');button.setAttribute('aria-haspopup','dialog');button.dataset.plan='';picker.append(button);
    input.addEventListener('click',()=>openAccountPlan(input));
    input.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();button.click();}});
    input.addEventListener('change',()=>rememberCodeAutomatically(input));
  });
  if(!expenseRulesReady){
    $('lines').querySelectorAll('.expense-code-actions').forEach(node=>{node.style.display='none';});
    $('lines').querySelectorAll('[data-field=expenseCode]').forEach(input=>{input.placeholder='Bu firmada gider kodu henüz tanımlanmadı';});
  }
  activeLineIndex=Math.max(0,Math.min(activeLineIndex,editing.lines.length-1));$('flightSplit').hidden=!editing.lines.some(l=>l.category==='flight');renderLineSummaries();syncRightDescription();
}
function renderLineSummaries(){
  for(const node of $('lines').children){
    const l=editing.lines[Number(node.dataset.index)],v=lineAmounts(l),p=lineProfile(l,profiles,company.id,editing);
    node.querySelector('[data-line-summary]').textContent=v.gross===null?'Tutar ve KDV oranını gir.':'Matrah '+money(v.net,editing.currency)+'  ·  KDV '+money(v.vat,editing.currency)+'  ·  Genel toplam '+money(v.gross,editing.currency);
    const tax=node.querySelector('[data-vat-amount]');if(tax)tax.textContent=v.vat===null?'—':money(v.vat,editing.currency);
    node.querySelector('[data-memory-status]').textContent=l.expenseCode&&profiles.memories?.[memoryKey(editing,l)]===l.expenseCode?'Hafızada':l.expenseCode?'Bu satıra özel':'Kategori kodu kullanılır';
    if(expenseRulesReady){
      const missing={expenseCode:!(l.expenseCode||p.accountCode),quantity:!validQuantity(l.quantity===undefined?1:l.quantity),gross:!Number.isSafeInteger(l.gross)||l.gross<=0,vatRate:!Number.isFinite(l.vatRate),description:!l.description?.trim()};
      for(const [field,isMissing] of Object.entries(missing)){const input=node.querySelector('[data-field="'+field+'"]');if(input)input.setAttribute('aria-invalid',String(isMissing));}
    }
    if(expenseRulesReady){
      const needs=[!p.serviceCode?'hizmet/stok kodu':'',!(l.expenseCode||p.accountCode)?'gider hesap kodu':''].filter(Boolean),setup=node.querySelector('[data-setup]');
      setup.hidden=!needs.length;setup.textContent='Logo için eksik: '+needs.join(', ')+' · Ayarları aç';
      setup.title='Her KDV oranı kendi Logo KDV hesabını kullanır. Oranı değiştirmek hizmet kodunu veya masraf merkezini değiştirmez.';
    }
  }
  if(expenseRulesReady){const status=$('expenseDetailStatus');status.textContent=editing.exported?'Aktarıldı':editing.reviewed&&!issues(editing).length?'Kontrol edildi':'İncelemede';status.classList.toggle('needs-review',!editing.reviewed||issues(editing).length>0);}
}
function collect(){
  const f=$('editForm').elements;for(const key of ['seller','taxId','date','number','currency'])editing[key]=f[key].value.trim();if(expenseRulesReady)editing.paymentCard=f.paymentCard.value.trim();for(const key of ['total','vat'])editing[key]=cents(f[key].value);
  editing.reviewed=f.reviewed.checked;
  for(const node of $('lines').children){const row=editing.lines[Number(node.dataset.index)];row.description=node.querySelector('[data-field=description]').value.trim();row.descriptionReady=true;row.expenseCode=node.querySelector('[data-field=expenseCode]').value.trim().toUpperCase();row.vatIncluded=node.querySelector('[data-vat-included=true]').getAttribute('aria-pressed')==='true';const priceInput=node.querySelector('[data-field=gross]'),price=cents(priceInput.value);if(node.querySelector('[data-field=quantity]')){const quantityInput=node.querySelector('[data-field=quantity]'),raw=quantityInput.value.trim().replace(',','.');const qty=/^\d+(?:\.\d{1,3})?$/.test(raw)?Number(raw):null;row.quantity=validQuantity(qty)?qty:null;const unchanged=priceInput.value===node.dataset.initialPrice&&quantityInput.value===node.dataset.initialQuantity;const total=unchanged&&node.dataset.initialGross!==''?Number(node.dataset.initialGross):price!==null&&row.quantity!==null?Math.round(price*row.quantity):null;row.gross=Number.isSafeInteger(total)&&total<=1e11?total:null;}else row.gross=price;const value=node.querySelector('[data-field=vatRate]').value.trim().replace(',','.');row.vatRate=/^\d+(?:\.\d{1,2})?$/.test(value)?Number(value):null;}
  return editing;
}
function warningList(){
  const problems=issues(editing);if(duplicateIds([...receipts.filter(r=>r.id!==editing.id),editing]).has(editing.id))problems.push('Olası mükerrer: aynı vergi no, belge no ve tarih başka bir fişte var.');
  if(expenseRulesReady){const fields=$('editForm').elements;for(const [name,invalid] of Object.entries({seller:!editing.seller?.trim(),date:!editing.date,number:!editing.number?.trim(),total:!Number.isSafeInteger(editing.total),vat:!Number.isSafeInteger(editing.vat)}))fields[name]?.setAttribute('aria-invalid',String(invalid));$('editWarnings').hidden=!problems.length&&!editing.error;$('editWarnings').innerHTML=(editing.error?'<p>'+escape(editing.error)+'</p>':'')+(problems.length?'<ul>'+problems.map(p=>'<li>'+escape(p)+'</li>').join('')+'</ul>':'');return;}
  $('editWarnings').innerHTML=(editing.error?'<p>'+escape(editing.error)+'</p>':'')+(problems.length?'<ul>'+problems.map(p=>'<li>'+escape(p)+'</li>').join('')+'</ul>':'<strong>Temel alanlar tutarlı. Belgeyle karşılaştırıp onayla.</strong>')+(!editing.reviewed?'<p>Aktarım için aşağıdaki “Fotoğrafla karşılaştırdım” kutusunu işaretleyip Kaydet’e basın.</p>':'')+(editing.notes||[]).map(n=>'<p class="note">'+escape(n)+'</p>').join('');
}
async function displayPreview(record,preloaded){
  const token=++cropEditToken,isCurrent=()=>token===cropEditToken&&editing?.id===record.id&&$('editor').open;
  if(previewURL){URL.revokeObjectURL(previewURL);previewURL=null;}$('preview').replaceChildren();$('original').href=imageURL(record.id);$('rotate').hidden=record.source.type==='application/pdf';rotation=0;expenseZoom=100;viewerX=0;viewerY=0;
  let img=null;if(record.source.type!=='application/pdf'){img=new Image();img.alt='Kaynak masraf fişi';const thumbnail=thumbCache.get(record.id+JSON.stringify(record.crop));thumbnail?.then(url=>{if(isCurrent()&&!previewURL&&img.isConnected)img.src=url;}).catch(()=>{});if(expenseRulesReady){const surface=document.createElement('div');surface.className='expense-image-surface';surface.append(img);$('preview').append(surface);}else $('preview').append(img);}
  const loaded=preloaded?await preloaded:{blob:await getBlob(record.id)};if(!isCurrent())return;if(loaded.error)throw loaded.error;const blob=loaded.blob;previewSourceBlob=blob;
  if(record.source.type==='application/pdf'){
    const lib=await pdf(),doc=await lib.getDocument({data:new Uint8Array(await blob.arrayBuffer()),isEvalSupported:false}).promise;
    try{for(let i=1;i<=Math.min(doc.numPages,8);i++){const page=await doc.getPage(i),v=page.getViewport({scale:1.5}),canvas=document.createElement('canvas');canvas.width=v.width;canvas.height=v.height;await page.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise;if(!isCurrent())return;if(expenseRulesReady){const surface=document.createElement('div');surface.className='expense-image-surface expense-pdf-surface';surface.append(canvas);$('preview').append(surface);}else $('preview').append(canvas);}}finally{await doc.destroy();}
  }else{previewURL=URL.createObjectURL(blob);img.src=previewURL;const crop=expenseRulesReady?await detectedPaper(record,blob):record.crop;if(!crop||!isCurrent())return;const shown=await croppedBlob(blob,crop,2000);if(!isCurrent())return;const oldURL=previewURL;previewURL=URL.createObjectURL(shown);img.src=previewURL;img.alt='Kırpılmış fiş görünümü';URL.revokeObjectURL(oldURL);}
}
async function openEditor(id){
  if(ocrTaskIds.has(id)){notice('Bu fiş okunuyor; okuma bitince düzenleyebilirsin.');return;}
  if(saving){notice('Değişiklikler kaydediliyor; lütfen bekleyin.');return;}
  if(editing&&editing.id===id&&$('editor').open){openRequest++;if(inlineAccounting)render();return;}
  if(editing&&editing.id!==id&&dirty){if(expenseRulesReady){if(saving){notice('Değişiklikler kaydediliyor; lütfen bekleyin.');return;}await saveEditor();if(dirty)return;}else if(!confirm('Kaydedilmemiş değişiklikler var. Başka fişe geçilsin mi?'))return;}
  inlineExpanded=true;const request=++openRequest;cropEditToken++;const preloaded=getBlob(id).then(blob=>({blob}),error=>({error}));
  const record=await api('record/'+id);if(request!==openRequest)return;
  editing=record;if(expenseRulesReady&&!editing.currency)editing.currency='TRY';activeLineIndex=0;const missingLines=expenseRulesReady&&!editing.lines.length;if(missingLines)editing.lines=reconcileReceiptRates({...editing,lines:draftMissingLines(editing)}).lines;editing.lines=editing.lines.map(l=>suggestExpenseCode(editing,normalizeLine(l,editing)));$('flightRate').value=editing.lines.find(l=>l.category==='flight'&&l.vatRate>0)?.vatRate||'';dirty=false;$('editTitle').textContent=editing.seller||'Masraf fişi';const f=$('editForm').elements;
  for(const key of ['seller','taxId','date','number','currency','paymentCard'])f[key].value=editing[key]||'';for(const key of ['total','vat'])f[key].value=amount(editing[key]);f.reviewed.checked=editing.reviewed;
  $('archive').textContent=editing.archived?'Arşivden geri getir':'Arşive al';if(expenseRulesReady)$('expenseArchiveAction').textContent=editing.archived?'Arşivden çıkar':'Arşive ekle';$('rawText').textContent=editing.rawText||'Henüz metin okunmadı.';$('editSaveState').textContent='Değişiklikler Kaydet ile hesaba aktarılır.';
  renderLines();warningList();if(missingLines)notice('Kayıtta masraf satırı bulunamadı. Belgeden bir taslak açıldı; kod, açıklama ve KDV’yi kontrol edin.');if(expenseRulesReady){document.querySelector('.expense-accounting').hidden=false;$('editTitle').textContent='Fiş Detayı';const index=expenseVisible.findIndex(r=>r.id===id);$('expenseDetailPosition').textContent=index>=0?(index+1)+' / '+expenseVisible.length:'';$('expensePrev').disabled=index<=0;$('expenseNext').disabled=index<0||index>=expenseVisible.length-1;}if(!$('editor').open){if(inlineAccounting){const x=window.scrollX,y=window.scrollY;document.querySelector('.expense-detail-empty').hidden=true;$('editor').show();window.scrollTo(x,y);}else $('editor').showModal();}if(expenseRulesReady)render();displayPreview(record,preloaded).catch(e=>{if(request===openRequest&&editing?.id===id)$('preview').textContent=e.message;});
}
async function closeEditor(){if(saving)return;if(dirty){if(expenseRulesReady){await saveEditor();if(dirty)return;}else if(!confirm('Kaydedilmemiş değişiklikler var. Kaydetmeden kapatılsın mı?'))return;}openRequest++;cropEditToken++;previewSourceBlob=null;$('editor').close();if(expenseRulesReady){document.querySelector('.expense-detail-empty').hidden=false;document.querySelector('.expense-accounting').hidden=true;}editing=null;dirty=false;if(previewURL)URL.revokeObjectURL(previewURL);previewURL=null;$('preview').replaceChildren();if(expenseRulesReady)render();}
async function saveEditor(){
  if(saving)return;const focused=inlineAccounting&&document.querySelector('.expense-accounting').contains(document.activeElement)?document.activeElement:null,selection=focused&&typeof focused.selectionStart==='number'?[focused.selectionStart,focused.selectionEnd]:null;clearTimeout(saveTimer);saving=true;$('save').disabled=true;$('editForm').inert=true;if(inlineAccounting)document.querySelector('.expense-accounting').inert=true;
  try{collect();if(editing.reviewed&&duplicateIds([...receipts.filter(r=>r.id!==editing.id),editing]).has(editing.id))throw Error('Mükerrer görünen fişi arşive al veya belge bilgilerini düzelt.');editing=await api('record/'+editing.id,editing);dirty=false;$('editSaveState').textContent='Kaydedildi.';await refresh();warningList();}
  catch(e){$('editSaveState').textContent=e.message+' Düzenlemen bu ekranda duruyor.';}
  finally{saving=false;$('save').disabled=false;$('editForm').inert=false;if(expenseRulesReady)document.querySelector('.expense-accounting').inert=false;if(expenseRulesReady)render();if(focused?.isConnected&&document.activeElement===document.body){focused.focus({preventScroll:true});if(selection)focused.setSelectionRange(...selection);}}
}
function scheduleAutoSave(){if(!expenseRulesReady||!editing)return;clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(!editing||!dirty)return;if(saving||busy){scheduleAutoSave();return;}saveEditor();},1200);}
function markManual(key){if(editing&&key)editing.manualFields=[...new Set([...(editing.manualFields||[]),key])];}
function edited(){dirty=true;editing.reviewed=false;editing.exported=false;$('editForm').elements.reviewed.checked=false;$('editSaveState').textContent='Otomatik kayıt bekleniyor…';collect();syncRightDescription();warningList();renderLineSummaries();scheduleAutoSave();if(expenseRulesReady)render();}
const run=fn=>Promise.resolve().then(fn).catch(e=>notice(e.message));
let memoryQueue=Promise.resolve();
function rememberCodeAutomatically(input){if(!editing||!input)return;collect();const node=input.closest('[data-index]'),line=node&&editing.lines[Number(node.dataset.index)],key=line&&memoryKey(editing,line),code=line?.expenseCode;if(!key||!code||!validExpenseCode(code)||profiles.memories?.[key]===code)return;memoryQueue=memoryQueue.catch(()=>{}).then(async()=>{try{try{profiles=await api('profiles',{revision:profiles.revision,memory:{key,code}});}catch(error){if(error.status!==409)throw error;await refresh();profiles=await api('profiles',{revision:profiles.revision,memory:{key,code}});}if(editing&&$('editor').open)renderLineSummaries();}catch(error){$('editSaveState').textContent='Fiş kaydı ayrı tutuldu; kod hafızası kaydedilemedi: '+error.message;}});}
function syncExpenseThemeIcon(){if(!expenseRulesReady)return;const light=document.body.classList.contains('expense-light'),button=$('expenseTheme');button.setAttribute('aria-label',light?'Koyu görünüme geç':'Açık görünüme geç');button.title=light?'Koyu görünüme geç':'Açık görünüme geç';button.setAttribute('aria-pressed',String(light));button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(light?'<path d="M20 15.5A8 8 0 0 1 8.5 4 8.5 8.5 0 1 0 20 15.5Z"/>':'<circle cx="12" cy="12" r="3.5"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/>')+'</svg>';}
$('expenseTheme').hidden=true;
$('expenseTheme').onclick=()=>{document.body.classList.toggle('expense-light');syncExpenseThemeIcon();try{localStorage.setItem('sw:expenses:theme',document.body.classList.contains('expense-light')?'light':'dark');}catch{}};
document.body.classList.remove('expense-light');
syncExpenseThemeIcon();
function showAccountPlan(){
 const embedded=new Map([['770.02.013','Yemek'],['770.02.014','Uçak bileti'],['770.11.004','Araç giderleri'],['770.15.006','Diğer giderler']]);
 for(const a of accountPlan.accounts)embedded.set(a.code,a.name);
 accountPlan.accounts=[...embedded].map(([code,name])=>({code,name}));
 $('accountCodes').replaceChildren(...accountPlan.accounts.map(a=>{const option=document.createElement('option');option.value=a.code;option.label=a.name;return option;})); }
let accountTarget=null;
function openAccountPlan(target=null){
  accountTarget=target;
  const dialog=$('accountPicker');
  $('accountSearch').value='';
  renderAccountResults();
  if(!dialog.open)dialog.showModal();
  $('accountSearch').focus();
}

function renderAccountResults(){const query=normalize($('accountSearch').value).trim(),found=accountPlan.accounts.filter(a=>!query||normalize(a.code+' '+a.name).includes(query));$('accountResults').innerHTML=found.slice(0,100).map(a=>'<button type="button" data-account="'+escape(a.code)+'"><strong>'+escape(a.code)+'</strong><span>'+escape(a.name)+'</span></button>').join('')+(found.length>100?'<p>İlk 100 sonuç gösteriliyor; aramayı daraltın.</p>':'')+(!found.length?'<p>Hesap bulunamadı. Önce hesap planı Excel dosyasını yükleyin veya aramayı değiştirin.</p>':'');}
$('accountSearch').oninput=renderAccountResults;$('closeAccountPicker').onclick=()=>$('accountPicker').close();
$('accountResults').onclick=e=>{const button=e.target.closest('[data-account]');if(!button)return;if(!accountTarget){$('accountSearch').value=button.dataset.account;renderAccountResults();return;}if(accountTarget.matches('[data-ledger-plan]')){
  accountTarget.dataset.code=button.dataset.account;accountTarget.textContent=button.dataset.account;
  accountTarget.closest('.ledger-row').querySelector('.ledger-name').textContent=button.querySelector('span').textContent;
  accountTarget.closest('.ledger-row').querySelector('[data-line-field=quantity]').dispatchEvent(new Event('change',{bubbles:true}));
}else {accountTarget.value=button.dataset.account;accountTarget.dispatchEvent(new Event('input',{bubbles:true}));}if(inlineAccounting)rememberCodeAutomatically(accountTarget);$('accountPicker').close();};
async function refreshAccountPlan(){if(!expenseRulesReady)return;accountPlan=await api('account-plan');showAccountPlan();ledgerKey='';render();if($('accountPicker').open)renderAccountResults();}
$('accountImport').onclick=()=>$('accountFile').click();
$('accountFile').onchange=event=>{const file=event.target.files[0];event.target.value='';if(!file)return;run(async()=>{if(!window.XLSX)throw Error('Excel okuyucu yüklenemedi.');const workbook=XLSX.read(await file.arrayBuffer(),{type:'array'}),map=new Map();for(const name of workbook.SheetNames){const rows=XLSX.utils.sheet_to_json(workbook.Sheets[name],{header:1,defval:''});for(const row of rows){const code=String(row[1]??'').trim(),description=String(row[2]??'').trim();if(/^\d{3}(?:\.\d+)+$/.test(code)&&description&&!map.has(code))map.set(code,{code,name:description.slice(0,200)});}}if(!map.size)throw Error('Excel içinde hesap kodu ve adı bulunamadı.');const result=await api('account-plan',{revision:accountPlan.revision,accounts:[...map.values()]});await refreshAccountPlan();notice(result.count+' hesap kodu Pusula hesabına kaydedildi. Fiş satırında kod alanından seçebilirsin.');});};
if(expenseRulesReady){showAccountPlan();run(refreshAccountPlan);}
$('camera').onclick=()=>$('cameraInput').click();$('pick').onclick=()=>$('files').click();
for(const id of ['cameraInput','files'])$(id).onchange=event=>{const files=[...event.target.files];event.target.value='';if(files.length)run(()=>addFiles(files));};
$('stopQueue').onclick=()=>{stop=true;requestedBatch=null;$('progressText').textContent='Okuma durduruluyor…';cancelActiveOcr?.();cancelWorkerPreparation?.();};
$('resume').onclick=()=>run(()=>runQueue());$('refresh').onclick=()=>run(refresh);
$('copyLink').onclick=()=>run(async()=>{await navigator.clipboard.writeText((window.SW_CONTEXT?.origin||location.origin)+'/workspace/'+company.id+'/masraf/');notice('Firma bağlantısı kopyalandı. Telefonda aynı hesapla açabilirsin.');});
$('search').oninput=render;function setExpenseFilter(value){if(inlineAccounting&&document.querySelector('.expense-accounting')?.contains(document.activeElement))document.activeElement.blur();filter=value;document.querySelectorAll('[data-filter]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.filter===value)));render();}document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>setExpenseFilter(b.dataset.filter));
if(expenseRulesReady){
 for(const [id,value] of [['count','all'],['pending','pending'],['checked','reviewed'],['total','checked']]){const card=$(id).parentElement;card.setAttribute('role','button');card.tabIndex=0;card.onclick=()=>setExpenseFilter(value);card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setExpenseFilter(value);}};}
 $('fixExportMapping').onclick=()=>{const category=$('fixExportMapping').dataset.category;$('openProfiles').click();const row=[...$('profileRows').children].find(node=>node.dataset.profile===category);if(row){row.open=true;row.scrollIntoView({block:'nearest'});}};
 for(const [id,delta] of [['expensePrev',-1],['expenseNext',1]])$(id).onclick=()=>{const index=expenseVisible.findIndex(r=>r.id===editing?.id),target=expenseVisible[index+delta];if(target)run(()=>openEditor(target.id));};
 for(const [id,delta] of [['expenseZoomOut',-25],['expenseZoomIn',25]])$(id).onclick=()=>{expenseZoom=Math.max(50,Math.min(300,expenseZoom+delta));const img=$('preview').querySelector('img');if(inlineAccounting&&img){updateViewerTransform();return;}$('preview').querySelectorAll('.expense-image-surface').forEach(node=>{node.style.maxWidth='none';node.style.width=expenseZoom+'%';});};
 const preview=$('preview');preview.addEventListener('pointerdown',e=>{if(!inlineAccounting||e.button!==0||!e.target.matches('img'))return;e.preventDefault();viewerDrag={x:e.clientX,y:e.clientY,originX:viewerX,originY:viewerY};preview.setPointerCapture(e.pointerId);preview.classList.add('dragging');});
 preview.addEventListener('pointermove',e=>{if(!viewerDrag)return;viewerX=viewerDrag.originX+e.clientX-viewerDrag.x;viewerY=viewerDrag.originY+e.clientY-viewerDrag.y;updateViewerTransform();});
 const endDrag=()=>{viewerDrag=null;preview.classList.remove('dragging');};preview.addEventListener('pointerup',endDrag);preview.addEventListener('pointercancel',endDrag);preview.addEventListener('lostpointercapture',endDrag);
 for(const id of ['expenseDateFrom','expenseDateTo','expenseOcrFilter'])$(id).addEventListener('change',render);
 $('expenseClearFilters').onclick=()=>run(async()=>{
   if(busy||saving)throw Error('Devam eden işlem tamamlanınca tekrar deneyin.');
   if(!confirm('Tüm fişler ve görselleri arşiv dahil kalıcı olarak silinecek. Devam edilsin mi?'))return;
   await window.flushLedger();
   if(editing)await closeEditor();if(editing)return;await memoryQueue;await refresh();
   const active=receipts.map(r=>({id:r.id,revision:r.revision}));
   await api('clear-all',{receipts:active,profileRevision:profiles.revision});clearImageCache();expenseSelected.clear();for(const id of ['search','expenseDateFrom','expenseDateTo','expenseOcrFilter'])$(id).value='';setExpenseFilter('all');await refresh();notice('Tüm fişler ve görseller temizlendi.');window.SWClearDone?.('expenseClearFilters');
 });
 $('expenseDeleteArchived').onclick=()=>run(async()=>{
   if(busy||saving)throw Error('Devam eden işlem tamamlanınca tekrar deneyin.');
   const chosen=receipts.filter(r=>r.archived&&expenseSelected.has(r.id));if(!chosen.length)throw Error('Arşivden silinecek fişleri seçin.');
   if(!confirm(chosen.length+' arşiv fişi ve görseli kalıcı olarak silinecek. Devam edilsin mi?'))return;
   if(editing&&chosen.some(r=>r.id===editing.id)){await closeEditor();if(editing)return;}
   await api('delete-archived',{receipts:chosen.map(r=>({id:r.id,revision:r.revision}))});clearImageCache();for(const r of chosen)expenseSelected.delete(r.id);await refresh();notice(chosen.length+' arşiv fişi silindi.');
 });
 $('expenseSelectAll').onchange=e=>{
   const checked=e.target.checked;
   for(const r of expenseVisible)checked?expenseSelected.add(r.id):expenseSelected.delete(r.id);
   render();
   requestedBatch=null;
   if(checked&&filter!=='archived'&&filter!=='exported'){
     const pending=receipts.filter(r=>expenseSelected.has(r.id)&&!r.archived&&!r.exported&&needsReceiptReading(r)&&checkedScans.get(r.id)!==r.revision);
     if(busy||pending.length){
       requestedBatch=[...expenseSelected];
       beginQueue();for(const r of pending)enqueueOcr(r,null,true);runOcrQueue();
     }else $('xml').click();
   }
 };
 $('deskLedger').addEventListener('change',e=>{if(!e.target.matches('[data-select]'))return;const id=e.target.dataset.select;if(e.target.checked)expenseSelected.add(id);else expenseSelected.delete(id);render();});
 $('expenseBulkApply').onclick=()=>run(async()=>{const action=$('expenseBulkAction').value,ids=[...expenseSelected];if(!action||!ids.length)throw Error('Önce işlem ve fiş seçin.');if(busy||saving||dirty)throw Error('Önce açık fişteki değişiklikleri kaydedin ve okumayı bitirin.');if(action==='advance'){
     const chosen=receipts.filter(r=>expenseSelected.has(r.id));
     if(chosen.some(r=>r.archived||r.exported))throw Error('Yalnızca aktif, aktarılmamış fişleri seçin.');
     if(editing&&expenseSelected.has(editing.id))await closeEditor();
     await api('set-advance',{receipts:chosen.map(({id,revision})=>({id,revision}))});
     await refresh();
     notice(chosen.length+' fişin ödeme hesabı 195.01.002 olarak kaydedildi.');
     return;
   }
   const full=[];for(const id of ids)full.push(await api('record/'+id));if(action==='backup'){downloadJSON({format:'soyturk-expenses-v1',company:company.id,created:new Date().toISOString(),receipts:full,sourceImagesIncluded:false},'secilen-masraf-fisleri.json');notice(ids.length+' fişin alanları yedeklendi.');return;}const dup=duplicateIds(receipts);if(full.some(r=>r.archived||dup.has(r.id)||!exportReadiness([r],profiles,company.id).ready))throw Error('Seçilen fişlerin tümü kontrol edilmiş ve Logo XML için hazır olmalı.');if(!confirm(ids.length+' fişi Logo’da gerçekten aktardınız mı? Bu işlem yalnızca durumlarını kaydeder.'))return;if(editing&&ids.includes(editing.id))closeEditor();let count=0;try{for(const r of full){await api('record/'+r.id,{...r,exported:true});count++;}}finally{await refresh();}notice(count+' fiş aktarıldı olarak işaretlendi.');});
}

if(expenseRulesReady){
  const rowSaves=new Map(),rowErrors=new Map();
  function saveLedgerRow(row){
    const id=row.dataset.id,index=Number(row.dataset.index);
    const values=Object.fromEntries([...row.querySelectorAll('[data-line-field]')].map(input=>[input.dataset.lineField,input.value]));
    const account=row.querySelector('[data-ledger-plan]').dataset.code;
    const previous=rowSaves.get(id)||Promise.resolve();
    const pending=previous.catch(()=>{}).then(async()=>{
      const record=await api('record/'+id);
      const line=record.lines[index];
      if(!line)throw Error('Fiş satırı değişti. Listeyi yenileyin.');
      const quantity=Number(values.quantity.replace(',','.')),price=cents(values.price);
      if(!validQuantity(quantity)||(values.price.trim()&&price===null))throw Error('Miktar ve birim fiyatı kontrol edin.');
      const rate=values.vatRate===''?null:Number(values.vatRate);
      Object.assign(line,{quantity,gross:price===null?null:Math.round(quantity*price),vatRate:rate,vatIncluded:values.vatIncluded==='true',description:values.description.trim(),descriptionReady:true,descriptionEdited:line.descriptionEdited||values.description.trim()!==receiptDescription(record),...(account?{expenseCode:account}:{})});
      if(row.isConnected)row.querySelector('output').textContent=amount(lineAmounts(line).vat)||'—';
      const identity=/^F[İI][ŞS]\s*NO\s*:\s*(\S+)\s+(.+)$/iu.exec(values.description.trim());
      if(identity&&(!record.number||!record.seller)){if(!record.number)record.number=identity[1];if(!record.seller)record.seller=identity[2].replace(/^@\s*/,'');}
      const dateChanged=row.dataset.originalDate!==values.date;
      if(dateChanged){record.date=values.date;for(const peer of $('deskLedger').querySelectorAll('.ledger-row'))if(peer.dataset.id===id){peer.dataset.originalDate=values.date;peer.querySelector('[data-line-field=date]').value=values.date;}}
      record.manualFields=[...new Set([...(record.manualFields||[]),'lines',...(dateChanged?['date']:[])])];
      record.reviewed=false;record.exported=false;
      await api('record/'+id,record);
      rowErrors.delete(id);
      if(row.isConnected){
        const states=[['[data-ledger-plan]',!/^\d{3}(?:\.\d+)*$/.test(account||line.expenseCode||'')],['[data-line-field=date]',!record.date],['[data-line-field=price]',!Number.isSafeInteger(line.gross)||line.gross<=0],['[data-line-field=quantity]',!validQuantity(line.quantity)],['[data-line-field=vatRate]',!supportedReceiptLine(line)],['[data-line-field=description]',!record.number||!record.seller]];
        for(const [selector,missing] of states){const element=row.querySelector(selector);element.classList.toggle('ledger-field-missing',missing);if(!missing){element.removeAttribute('aria-invalid');element.removeAttribute('title');}}
      }
      await refresh();
    }).catch(error=>{rowErrors.set(id,error);notice(error.message);throw error;}).finally(()=>{if(rowSaves.get(id)===pending)rowSaves.delete(id);});
    rowSaves.set(id,pending);
    return pending;
  }
  $('deskLedger').addEventListener('change',e=>{
    if(!e.target.matches('[data-line-field]'))return;
    const row=e.target.closest('.ledger-row');
    saveLedgerRow(row).catch(()=>{});
  });
  $('deskLedger').onclick=e=>{
    const preview=e.target.closest('[data-preview]');
    if(preview){run(async()=>{const blob=await getBlob(preview.dataset.preview),dialog=$('receiptPreview'),url=URL.createObjectURL(blob),view=document.createElement(blob.type==='application/pdf'?'iframe':'img');view.src=url;view.setAttribute('title','Fiş görüntüsü');dialog.dataset.url=url;view.draggable=false;dialog.querySelector('.preview-content').replaceChildren(view);dialog.showModal();});return;}
    const button=e.target.closest('[data-ledger-plan]');
    if(!button)return;
    openAccountPlan(button);
  };
  window.flushLedger=async()=>{
    await Promise.all(rowSaves.values());
    if(rowErrors.size)throw [...rowErrors.values()][0];
  };
}else $('receipts').onclick=e=>{const b=e.target.closest('[data-open]');if(b)run(()=>openEditor(b.dataset.open));};

$('closeEditor').onclick=closeEditor;$('editor').addEventListener('cancel',e=>{e.preventDefault();closeEditor();});
$('editForm').onsubmit=e=>{e.preventDefault();run(saveEditor);};
$('expenseDescriptionMirror')?.addEventListener('input',e=>{const field=$('lines').querySelector('[data-index="'+activeLineIndex+'"] [data-field=description]');if(field){field.value=e.target.value;markManual('lines');}});
function syncCurrency(value){$('editForm').elements.currency.value=value;for(const select of $('lines').querySelectorAll('[data-field=currency]'))select.value=value;}
$('editForm').addEventListener('input',e=>{if(['seller','number','date','taxId','total','vat','currency'].includes(e.target.name))markManual(e.target.name);if(e.target.name==='currency')syncCurrency(e.target.value);if(e.target.name==='reviewed'){dirty=true;if(!e.target.checked)editing.exported=false;collect();warningList();scheduleAutoSave();}else edited();});
if(expenseRulesReady){
 $('lines').addEventListener('input',e=>{markManual('lines');if(e.target.matches('[data-field=currency]'))syncCurrency(e.target.value);if(inlineAccounting)edited();});
 $('lines').addEventListener('focusin',e=>{const row=e.target.closest('[data-index]');if(row){activeLineIndex=Number(row.dataset.index);syncRightDescription();}});
 document.querySelector('.expense-accounting').addEventListener('focusout',e=>{if(inlineAccounting&&!e.currentTarget.contains(e.relatedTarget))setTimeout(()=>render(),0);});

}
$('lines').onclick=e=>{const b=e.target.closest('button');if(!b)return;const node=b.closest('[data-index]');if(!node)return;
  if(b.hasAttribute('data-plan')){openAccountPlan(node.querySelector('[data-field=expenseCode]'));return;}
  if(b.hasAttribute('data-setup')){const category=editing.lines[Number(node.dataset.index)].category;$('openProfiles').click();const target=[...$('profileRows').children].find(row=>row.dataset.profile===category);if(target){target.open=true;target.scrollIntoView({block:'nearest'});}return;}
  if(b.hasAttribute('data-remember')||b.hasAttribute('data-forget')){run(async()=>{try{collect();const line=editing.lines[+node.dataset.index],key=memoryKey(editing,line);if(!key)throw Error('Önce satıcıyı ve masraf kategorisini doldur.');const code=b.hasAttribute('data-forget')?'':line.expenseCode;if(code&&!validExpenseCode(code))throw Error('Gider kodu harf, rakam, nokta, tire veya alt çizgi içermeli.');if(!code&&b.hasAttribute('data-remember'))throw Error('Önce gider kodunu yaz.');await memoryQueue;profiles=await api('profiles',{revision:profiles.revision,memory:{key,code}});if(!code){markManual('lines');line.expenseCode='';}renderLines();edited();$('editSaveState').textContent=code?'Kod bu firmada hafızaya kaydedildi.':'Kod hafızadan kaldırıldı.';}catch(error){$('editSaveState').textContent=error.message;}});return;}
  markManual('lines');collect();if(b.dataset.category)editing.lines[+node.dataset.index].category=b.dataset.category;else if(b.dataset.vatIncluded!==undefined)editing.lines[+node.dataset.index].vatIncluded=b.dataset.vatIncluded==='true';else if(b.dataset.remove!==undefined)editing.lines.splice(+b.dataset.remove,1);renderLines();edited();};
$('addLine').onclick=()=>{if(editing.lines.length>=40){$('editSaveState').textContent='En fazla 40 satır eklenebilir.';return;}markManual('lines');collect();editing.lines.push({description:receiptDescription(editing),category:'other',expenseCode:'',gross:null,vatRate:null,vatIncluded:true,descriptionReady:true});renderLines();edited();};
function updateViewerTransform(){const img=$('preview').querySelector('.expense-image-surface')||$('preview').querySelector('img');if(img)img.style.transform='translate('+viewerX+'px, '+viewerY+'px) rotate('+rotation+'deg) scale('+(inlineAccounting?expenseZoom/100:1)+')';}
$('rotate').onclick=()=>{rotation=(rotation+90)%360;updateViewerTransform();};
$('archive').onclick=async()=>{if(saving)return;collect();editing.archived=!editing.archived;editing.reviewed=false;editing.exported=false;$('editForm').elements.reviewed.checked=false;dirty=true;await saveEditor();$('archive').textContent=editing.archived?'Arşivden geri getir':'Arşive al';if(expenseRulesReady)$('expenseArchiveAction').textContent=editing.archived?'Arşivden çıkar':'Arşive ekle';};
$('retry').onclick=()=>run(async()=>{
  if(busy||saving)return;if(!confirm('Mevcut alanlar yeni okuma sonucu ile değiştirilecek. Kaynak belge korunur. Devam edilsin mi?'))return;
  const record=editing;busy=true;$('editor').close();$('progressPanel').hidden=false;render();
  try{await processReceipt(record,await getBlob(record.id));dirty=false;editing=null;await refresh();}
  catch(e){if(inlineAccounting)$('editor').show();else $('editor').showModal();$('editSaveState').textContent=e.message+' Önceki düzenleme bu ekranda korunuyor.';return;}
  finally{cancelWorkerPreparation?.();worker?.terminate();worker=null;workerPreparation=null;busy=false;$('progressPanel').hidden=true;render();}
  await openEditor(record.id);
});
$('draftBackup').onclick=()=>{collect();downloadJSON({format:'soyturk-expense-draft-v1',company:company.id,receipt:editing},'masraf-duzenleme-'+company.id+'.json');};
$('backup').onclick=()=>run(async()=>{const full=[];for(const r of receipts)full.push(await api('record/'+r.id));downloadJSON({format:'soyturk-expenses-v1',company:company.id,created:new Date().toISOString(),receipts:full,profiles,sourceImagesIncluded:false},'masraf-calisma-'+company.id+'.json');notice('Alanlar ve eşleştirmeler indirildi. Bu yedek kaynak fotoğraf/PDF dosyalarını içermez; belgeler hesabında korunuyor.');});
let profileRevision=0;
$('openProfiles').onclick=()=>{profileRevision=profiles.revision;$('profileStatus').textContent='';$('profileRows').innerHTML=Object.entries(categories).map(([key,label])=>'<details class="profile-row" data-profile="'+key+'"><summary>'+label+'</summary><div class="profile-grid">'+[['serviceCode','Logo hizmet / stok kodu'],['accountCode','Gider hesap kodu'],['costCenter','Masraf merkezi'],['vatCode1','%1 KDV hesap kodu'],['vatCode10','%10 KDV hesap kodu'],['vatCode20','%20 KDV hesap kodu'],['kkegCode','KKEG gider hesabı'],['kkegVatCode','KKEG KDV hesabı']].map(([field,title])=>'<label>'+title+'<input data-profile-field="'+field+'" value="'+escape((editing?.lines?.[activeLineIndex]?.category===key?lineProfile(editing.lines[activeLineIndex],profiles,company.id,editing):categoryProfile(key,profiles,company.id))[field]||'')+'" maxlength="60"></label>').join('')+'</div></details>').join('');$('profiles').showModal();};
$('closeProfiles').onclick=()=>$('profiles').close();$('profileForm').onsubmit=async e=>{e.preventDefault();const button=e.target.querySelector('[type=submit]');button.disabled=true;try{const map={};for(const row of $('profileRows').children){map[row.dataset.profile]={};for(const input of row.querySelectorAll('input'))map[row.dataset.profile][input.dataset.profileField]=input.value;}const current=editing?.lines?.[activeLineIndex],key=current&&memoryKey(editing,current),entered=current&&map[current.category]?.accountCode,code=validExpenseCode(entered||'')?entered:current?.expenseCode;profiles=await api('profiles',{revision:profileRevision,categories:map,...(key&&validExpenseCode(code||'')?{lineProfile:{key,category:current.category,accountCode:code}}:{})});if(current&&key&&validExpenseCode(code||'')){current.expenseCode=code;dirty=true;scheduleAutoSave();}profileRevision=profiles.revision;render();if(editing&&$('editor').open)renderLines();$('profileStatus').textContent='Firma ayarları kaydedildi.';}catch(e){$('profileStatus').textContent=e.message;}finally{button.disabled=false;}};
window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
setInterval(()=>{if(!document.hidden&&(!window.SW_EMBEDDED||window.SW_EMBED_ACTIVE)&&!busy&&!saving&&!dirty&&!$('profiles').open)refresh().catch(e=>{$('sync').textContent=e.message;});},5000);
run(refresh);

let exporting=false;
$('xml').onclick=()=>run(async()=>{
  if(exporting)return;
  exporting=true;
  const ids=new Set(expenseSelected),payment=expenseRulesReady?batchPayment():'';
  $('readyGroups').replaceChildren();
  try{
    if(expenseRulesReady)await window.flushLedger();
    if(dirty){await saveEditor();if(dirty)throw Error('Açık fiş kaydedilemedi.');}
    if(refreshPromise)await refreshPromise;
    await refresh();
    let selected=expenseRulesReady?receipts.filter(r=>ids.has(r.id)&&!r.archived&&!r.exported):receipts;
    if(expenseRulesReady&&(!selected.length||selected.length!==ids.size))throw Error('Aktif fişleri seçin.');
    if(payment&&!paymentAccount(payment))throw Error('195 alt hesap kodunu tamamlayın.');
    if(payment&&selected.some(r=>r.paymentCard!==payment)){
      await api('set-advance',{payment,receipts:selected.map(({id,revision})=>({id,revision}))});
      await refresh();
      selected=receipts.filter(r=>ids.has(r.id)&&!r.archived&&!r.exported);
      if(selected.length!==ids.size||selected.some(r=>r.paymentCard!==payment))throw Error('Seçili fişler değişti. Seçimi kontrol edin.');
    }
    if(expenseRulesReady){
      for(let i=0;i<selected.length;i++){
        const r=selected[i];
        const incomplete=!r.date||!r.number||!r.seller||r.total==null||r.vat==null||!r.lines.length||r.lines.some(l=>l.gross==null||l.vatRate==null);
        if(incomplete){
          const detail=await api('record/'+r.id);
          if(detail.revision!==r.revision)throw Error('Fiş değişti. Liste yenilendi.');
          const fixed=recoverReceipt(detail);
          if(fixed!==detail)selected[i]=await api('record/'+r.id,fixed);
        }
      }
    }
    const groups=expenseRulesReady?exportPeriods(selected,$('postingMonth').value):[['',selected]];
    const files=groups.map(([period,rows])=>({period,xml:buildPurchaseXML(rows,profiles,company.id,{selected:expenseRulesReady})}));
    for(const file of files){
      const url=URL.createObjectURL(new Blob([encodeLogoXML(file.xml)],{type:'application/xml;charset=iso-8859-9'}));
      const a=document.createElement('a');a.href=url;a.download='masraf-'+company.id+(file.period?'-'+file.period:'')+'.xml';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
    }
    $('exportReason').textContent=selected.length+' fiş için '+files.length+' XML indirildi.';
  }catch(error){
    $('exportReason').textContent=error.message;
    if(expenseRulesReady){
      for(const r of receipts.filter(r=>ids.has(r.id)&&!r.archived&&!r.exported)){
        try{buildPurchaseXML([{...r,paymentCard:payment||r.paymentCard}],profiles,company.id,{selected:true});}
        catch(problem){
          const link=document.createElement('button');link.type='button';link.className='secondary';link.textContent=(r.number||r.seller||'Fiş')+' · Kontrol et';link.title=problem.message;link.onclick=()=>{const row=[...$('deskLedger').querySelectorAll('.ledger-row')].find(node=>node.dataset.id===r.id);row?.scrollIntoView({block:'center',behavior:'smooth'});(row?.querySelector('.ledger-field-missing')||row?.querySelector('[data-line-field]'))?.focus();};$('readyGroups').append(link);
        }
      }
      $('exportReason').scrollIntoView({block:'center'});
    }
  }finally{exporting=false;}
});

$('splitFlight').onclick=()=>{try{collect();const rate=Number($('flightRate').value);editing.lines=splitFlight(editing,rate);renderLines();edited();}catch(e){$('editSaveState').textContent=e.message;}};

}
