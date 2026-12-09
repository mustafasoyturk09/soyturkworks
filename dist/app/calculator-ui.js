(() => {
  'use strict';
  const page=document.getElementById('page-yevmiye');
  const calc=document.getElementById('calc');
  const card=document.getElementById('fc165CardSelect');
  const clear=document.getElementById('yevmiyeClearBtn');
  const side=page?.querySelector('.yevmiye-side');
  if(!page || !calc || !card || !clear || !side || document.getElementById('swCalculatorDialog')) return;

  const tools=document.createElement('div'); tools.className='sw-yev-card-tools';
  card.before(tools); tools.append(card);
  const cardLabel=page.querySelector('label[for="fc165CardSelect"]');
  if(cardLabel) tools.prepend(cardLabel);
  const open=document.createElement('button'); open.type='button'; open.id='swCalculatorOpen';
  open.textContent='Hesap Makinesi'; open.setAttribute('aria-haspopup','dialog');
  open.setAttribute('aria-controls','swCalculatorDialog'); open.setAttribute('aria-expanded','false');
  tools.append(open);

  // Keep the existing select as the source of company-specific card values.
  const cardButton=document.createElement('button');
  cardButton.type='button';
  cardButton.id='yjCardPickerButton';
  cardButton.className='yj-card-picker-button';
  cardButton.setAttribute('aria-haspopup','dialog');
  cardButton.setAttribute('aria-controls','yjCardPickerDialog');
  cardButton.setAttribute('aria-expanded','false');
  card.hidden=true;
  card.after(cardButton);
  if(cardLabel)cardLabel.htmlFor=cardButton.id;

  const picker=document.createElement('dialog');
  picker.id='yjCardPickerDialog';
  picker.setAttribute('aria-labelledby','yjCardPickerTitle');
  picker.innerHTML='<div class="yj-picker-head"><div><span class="yj-picker-eyebrow">KREDİ KARTI</span><h2 id="yjCardPickerTitle">Kart seçin</h2></div><button type="button" class="yj-picker-close" aria-label="Kapat">×</button></div><div class="yj-picker-options"></div>';
  page.append(picker);
  const optionList=picker.querySelector('.yj-picker-options');
  const closePicker=()=>picker.close();
  function cardNumber(option){return option.textContent.match(/\((\d{4})\s*KK\)/i)?.[1] || '';}
  function cardVisual(number, mixed){
    const visual=document.createElement('span');
    visual.className='yj-bank-card';
    visual.dataset.card=number;
    visual.setAttribute('aria-hidden','true');
    visual.dataset.bank=number==='3915'?'akbank':number==='7692'?'card7692':['4288','6298','9190'].includes(number)?'isbank':mixed?'mixed':'other';
    const bank=document.createElement('span');bank.className='yj-bank-name';
    bank.textContent=visual.dataset.bank==='akbank'?'Akbank':visual.dataset.bank==='isbank'?'İş Bankası':mixed?'KARTLAR':'KREDİ KARTI';
    const chip=document.createElement('span');chip.className='yj-bank-chip';
    const digits=document.createElement('span');digits.className='yj-bank-digits';digits.textContent=mixed?'•••• '+([...card.options].filter(item=>item.value && item.value!=='__mixed__').map(cardNumber).filter(Boolean).join('/') || '••••'):number?'•••• '+number:'•••• ••••';
    visual.append(bank,chip,digits);
    return visual;
  }
  function updateCardButton(){
    const selected=card.selectedOptions[0];
    cardButton.textContent=selected?.textContent || 'Kart seçin';
    cardButton.disabled=card.disabled;
    cardButton.dataset.selected=card.value?'true':'false';
    cardButton.dataset.tone=card.value==='__mixed__'?'mixed':String(Math.max(0,[...card.options].filter(option=>option.value).findIndex(option=>option.value===card.value))%4);
  }
  function renderCardOptions(){
    optionList.replaceChildren();
    [...card.options].filter(option=>option.value).forEach((option,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='yj-picker-option';
      button.dataset.tone=option.value==='__mixed__'?'mixed':String(index%4);
      button.setAttribute('aria-pressed',String(card.value===option.value));
      const mixed=option.value==='__mixed__',number=cardNumber(option);
      const icon=cardVisual(number,mixed);
      const text=document.createElement('span');text.className='yj-picker-label';
      const code=document.createElement('span');code.className='yj-picker-code';
      code.textContent=mixed?'Karışık Kart':option.textContent.replace(/\s*\(.*$/, '');
      const detail=document.createElement('span');detail.className='yj-picker-detail';
      const numbers=[...card.options].filter(item=>item.value && item.value!=='__mixed__').map(cardNumber).filter(Boolean);
      detail.textContent=mixed?(numbers.length?numbers.join('/')+' Kredi Kartları':'Kredi Kartları'):(number?number+' Kredi Kartı':option.textContent);
      text.append(code,detail);
      const check=document.createElement('span');check.className='yj-picker-check';check.setAttribute('aria-hidden','true');check.textContent=card.value===option.value?'✓':'›';
      button.append(icon,text,check);
      button.addEventListener('click',()=>{
        card.value=option.value;
        card.dispatchEvent(new Event('change',{bubbles:true}));
        closePicker();
      });
      optionList.append(button);
    });
    if(card.value){
      const clearSelection=document.createElement('button');
      clearSelection.type='button';
      clearSelection.className='yj-picker-reset';
      clearSelection.textContent='Seçimi temizle';
      clearSelection.addEventListener('click',()=>{
        card.value='';
        card.dispatchEvent(new Event('change',{bubbles:true}));
        closePicker();
      });
      optionList.append(clearSelection);
    }
  }
  cardButton.addEventListener('click',()=>{
    renderCardOptions();
    picker.showModal();
    cardButton.setAttribute('aria-expanded','true');
    const selected=optionList.querySelector('[aria-pressed="true"]');
    (selected || optionList.querySelector('button') || picker.querySelector('.yj-picker-close')).focus();
  });
  picker.querySelector('.yj-picker-close').addEventListener('click',closePicker);
  picker.addEventListener('click',event=>{if(event.target===picker)closePicker();});
  picker.addEventListener('close',()=>{
    cardButton.setAttribute('aria-expanded','false');
    cardButton.focus();
  });
  card.addEventListener('change',updateCardButton);
  new MutationObserver(updateCardButton).observe(card,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
  updateCardButton();
  const actions=document.createElement('div'); actions.className='sw-yev-summary-actions';
  actions.append(clear); tools.parentElement.append(actions); clear.style.removeProperty('right');

  const dialog=document.createElement('dialog'); dialog.id='swCalculatorDialog';
  dialog.setAttribute('aria-labelledby','swCalculatorTitle');
  const head=document.createElement('div'); head.className='sw-calc-dialog-head';
  const title=document.createElement('h2'); title.id='swCalculatorTitle'; title.textContent='Hesap Makinesi';
  const close=document.createElement('button'); close.type='button'; close.id='swCalculatorClose';
  close.setAttribute('aria-label','Hesap makinesini kapat');
  close.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  head.append(title,close);
  const body=document.createElement('div'); body.className='sw-calc-dialog-body';
  const stage=document.createElement('div'); stage.className='sw-calc-stage';
  const oldWrap=calc.closest('.yevmiye-calc-wrap');
  stage.append(calc); body.append(stage); dialog.append(head,body); document.body.append(dialog);
  oldWrap?.remove(); calc.style.removeProperty('transform');
  const output=document.getElementById('calcOut'); output.tabIndex=0;
  output.setAttribute('role','status'); output.setAttribute('aria-live','polite');

  function fit(){
    if(!dialog.open) return;
    const viewport=window.visualViewport;
    const width=viewport?.width || window.innerWidth;
    const height=viewport?.height || window.innerHeight;
    const mobile=width<=1024;
    const padding=width<=540?24:32;
    const outer=width<=540?18:26;
    dialog.style.left=((viewport?.offsetLeft || 0)+width/2)+'px';
    dialog.style.top=((viewport?.offsetTop || 0)+height/2)+'px';
    dialog.style.maxWidth=Math.max(1,width-outer)+'px';
    dialog.style.maxHeight=Math.max(1,height-outer)+'px';
    const usableWidth=Math.max(1,width-outer-padding);
    const usableHeight=Math.max(1,height-outer-padding-head.offsetHeight);
    const desiredWidth=mobile?Math.min(usableWidth,390):Math.max(380,Math.min(width*.31,680));
    const naturalHeight=calc.offsetHeight;
    if(!naturalHeight) return;
    let scale=Math.min(usableWidth/270,desiredWidth/270,usableHeight/naturalHeight);
    // A short landscape phone keeps readable keys and scrolls inside the dialog.
    if(mobile && height<540) scale=Math.min(usableWidth/270,1.35);
    scale*=width<=540 ? .94 : .85;
    scale=Math.max(.1,scale);
    stage.style.width=(270*scale)+'px'; stage.style.height=(naturalHeight*scale)+'px';
    stage.style.setProperty('--sw-calc-scale',String(scale));
  }
  open.addEventListener('click',()=>{
    if(dialog.open) return;
    dialog.showModal(); document.body.classList.add('sw-calc-open');
    open.setAttribute('aria-expanded','true'); fit(); output.focus({preventScroll:true});
  });
  close.addEventListener('click',()=>dialog.close());
  dialog.addEventListener('keydown',event=>{
    if(event.key!=='Escape') return;
    event.preventDefault(); event.stopPropagation(); dialog.close();
  });
  dialog.addEventListener('close',()=>{
    window._fcResetYevmiyeCalc?.();
    document.getElementById('taxRatePanel')?.classList.remove('show');
    document.body.classList.remove('sw-calc-open'); open.setAttribute('aria-expanded','false');
    open.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{
    if(event.target!==dialog) return;
    const r=dialog.getBoundingClientRect();
    if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) dialog.close();
  });
  window.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('resize',fit);
  window.visualViewport?.addEventListener('scroll',fit);
  // Opening TAX RATE changes the natural height; retain the centered fit.
  new ResizeObserver(fit).observe(calc);
  document.fonts?.ready.then(fit).catch(()=>{});
})();
