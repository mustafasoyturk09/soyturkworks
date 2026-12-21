const MONTH_NAMES=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

const validMonth=value=>typeof value==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value);

export function previousMonthKey(month){
  if(!validMonth(month))return null;
  const date=new Date(month+'-01T12:00:00Z');
  date.setUTCMonth(date.getUTCMonth()-1);
  return date.toISOString().slice(0,7);
}

export function monthLabel(month){
  if(!validMonth(month))return '';
  return MONTH_NAMES[Number(month.slice(5,7))-1];
}

export function notificationMonthCounts(rows,date){
  const keys=activeNotificationMonths(date);
  const eligible=(Array.isArray(rows)?rows:[]).filter(row=>!row?.deletedAt&&!row?.isRet&&!row?.done&&typeof row?.tarih==='string');
  return keys.map(month=>({month,count:eligible.filter(row=>row.tarih.startsWith(month)).length}));
}

export function activeNotificationMonths(date){
  const current=String(date||'').slice(0,7);
  if(!validMonth(current))return [];
  return Number(String(date).slice(8,10))<=17?[previousMonthKey(current),current]:[current];
}

export function normalizeNotificationMonths(value){
  if(!Array.isArray(value))return [];
  const seen=new Set(),months=[];
  for(const item of value){
    const month=item?.month,count=Math.max(0,Math.floor(Number(item?.count)||0));
    if(!validMonth(month)||seen.has(month))continue;
    seen.add(month);months.push({month,count});
    if(months.length===2)break;
  }
  return months.sort((a,b)=>a.month.localeCompare(b.month));
}

export function formatNotificationMonths(value){
  return normalizeNotificationMonths(value).map(item=>monthLabel(item.month)+' · '+item.count+' Yeni Gelen').join('\n');
}

export function formatCompanyNotificationLine(name,value){
  const months=normalizeNotificationMonths(value);
  if(!months.length)return String(name||'Firma')+' · Veri Bekleniyor';
  return String(name||'Firma')+' — '+months.map(item=>monthLabel(item.month)+' '+item.count).join(' · ')+' Yeni Gelen';
}

// Keep outstanding historical invoices visible until they are processed.
export function allNotificationMonthCounts(rows){
  const counts=new Map();
  for(const row of rows||[]){
    const month=String(row?.tarih||'').slice(0,7);
    if(!row?.deletedAt&&!row?.isRet&&!row?.done&&validMonth(month))counts.set(month,(counts.get(month)||0)+1);
  }
  return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([month,count])=>({month,count}));
}

export function returnMonthCounts(rows){
  const counts=new Map();
  for(const row of rows||[]){
    const month=String(row?.tarih||'').slice(0,7),type=String(row?.tip||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
    if(!row?.deletedAt&&!row?.done&&validMonth(month)&&(row?.isRet||/IADE$/.test(type)))counts.set(month,(counts.get(month)||0)+1);
  }
  return [...counts].sort(([a],[b])=>a.localeCompare(b)).map(([month,count])=>({month,count}));
}
// A rejected return is counted as RET once, not as both categories.
export function separateReturnMonthCounts(rows){
  const groups={returns:new Map(),rejected:new Map()};
  for(const row of rows||[]){
    const month=String(row?.tarih||'').slice(0,7),type=String(row?.tip||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
    if(row?.deletedAt||row?.done||!validMonth(month))continue;
    const group=row?.isRet?groups.rejected:/IADE$/.test(type)?groups.returns:null;
    if(group)group.set(month,(group.get(month)||0)+1);
  }
  return Object.fromEntries(Object.entries(groups).map(([key,counts])=>[key,[...counts].sort(([a],[b])=>a.localeCompare(b)).map(([month,count])=>({month,count}))]));
}
export function telegramReturnText(company,groups,months){
  const allowed=months?new Set(months):null, lines=[];
  for(const [key,label] of [['returns','\u{1F7E3} \u0130ADE'],['rejected','\u{1F534} RET']]){
    const items=(groups?.[key]||[]).filter(item=>validMonth(item.month)&&item.count>0&&(!allowed||allowed.has(item.month)));
    if(items.length)lines.push(label+': '+items.map(item=>monthLabel(item.month)+' '+item.month.slice(0,4)+' '+item.count+' Adet').join(' \u00b7 '));
  }
  return lines.length?company.name+' \u00b7 Fatura bildirimi\n'+lines.join('\n'):null;
}
export function returnNotifications(company,months,id,created=Date.now(),separated=null){
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(created)),allowed=new Set(activeNotificationMonths(date));
  const valid=(Array.isArray(months)?months:[]).filter(item=>allowed.has(item?.month)&&Number.isSafeInteger(item.count)&&item.count>0),events=[],years=new Set(valid.map(item=>item.month.slice(0,4)));
  for(let i=0;i<valid.length;i+=6){const part=valid.slice(i,i+6),index=i/6;events.push({id:id+':'+company.id+':returns:'+index,company:company.id,title:company.name+' \u00b7 \u0130ade / RET',body:'Mevcut iade / RET: '+part.map(item=>monthLabel(item.month)+(years.size>1?' '+item.month.slice(0,4):'')+' '+item.count+' Adet').join(' \u00b7 '),url:'/workspace/'+company.id+'/takip/?view=invoices',kind:'return',category:'returns',telegramText:telegramReturnText(company,separated,part.map(item=>item.month)),tag:'invoice-returns-'+id+'-'+company.id+'-'+index,created});}
  return events;
}
export function notificationSections(summary,created=Date.now()){
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(created));
  const keys=activeNotificationMonths(date),counts=new Map();
  for(const item of summary.allMonthly||summary.monthly||[])if(validMonth(item?.month))counts.set(item.month,Math.max(0,Math.floor(Number(item.count)||0)));
  const monthly=keys.map(month=>({month,count:counts.get(month)||0}));
  return {monthly,olderMonthly:[],pending:monthly.reduce((n,m)=>n+m.count,0)};
}
export function statusNotifications(company,summary,id,created=Date.now(),note=''){
  if(summary.error||summary.running||note)return [];
  const sections=notificationSections(summary,created);
  const months=[...sections.monthly,...sections.olderMonthly.map(m=>({...m,older:true}))],parts=[];
  const years=new Set(months.map(m=>m.month.slice(0,4)));
  const line=m=>monthLabel(m.month)+(years.size>1?' '+m.month.slice(0,4):'')+' '+m.count+' Adet';
  for(let i=0;i<Math.max(1,months.length);i+=6)parts.push(months.slice(i,i+6));
  const time=summary.lastFinished?new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}).format(new Date(summary.lastFinished)):'Henüz tamamlanmadı';
  return parts.map((part,index)=>({id:createStatusId(id,company.id,index),company:company.id,
    title:company.name+' · Faturalar Anlık Durum'+(parts.length>1?' ('+(index+1)+'/'+parts.length+')':''),
    body:[part.some(m=>!m.older)?'Yeni Gelen: '+part.filter(m=>!m.older).map(line).join(' · '):'',part.some(m=>m.older)?'Önceki aylardan bekleyen: '+part.filter(m=>m.older).map(line).join(' · '):'',note,summary.running?'Kontrol sürüyor':summary.error?'Son kontrol tamamlanamadı':'', 'Son kontrol: '+time].filter(Boolean).join('\n'),
    url:'/workspace/'+company.id+'/takip/?view=invoices',kind:'status',tag:'invoice-status-'+id+'-'+company.id+'-'+index,created}));
}
const createStatusId=(id,company,index)=>id+':'+company+':'+index;

export function isControlNotification(event){
  return event?.kind==='error'||event?.category==='error'||/ · Kontrol (?:Uyarısı|Sürüyor|Tamamlanamadı)$/.test(event?.title||'');
}
export function telegramStatusText(company,summary,created=Date.now()){
  if(summary.error||summary.running||!notificationSections(summary,created).pending)return null;
  const alert=statusNotifications(company,summary,'fresh',created)[0];
  return alert?company.name+'\n'+alert.body:null;
}
