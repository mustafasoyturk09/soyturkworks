import test from 'node:test';
import assert from 'node:assert/strict';
import {InvoiceCycles} from '../server/invoice-cycles.mjs';
import {allNotificationMonthCounts,statusNotifications,notificationMonthCounts,notificationSections,returnMonthCounts,separateReturnMonthCounts,returnNotifications,telegramStatusText} from '../server/notification-format.mjs';

function fixture(){
  const data=new Map();let queue=Promise.resolve(),now=Date.parse('2026-11-03T06:00:00Z');
  const tx={get:async k=>structuredClone(data.get(k)),put:async(k,v)=>data.set(k,structuredClone(v)),delete:async keys=>{for(const k of [keys].flat())data.delete(k);},list:async({prefix=''})=>new Map([...data].filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)]))};
  const storage={...tx,transaction(fn){const run=queue.then(async()=>{const before=structuredClone(data);try{return await fn(tx);}catch(e){data.clear();for(const [k,v] of before)data.set(k,v);throw e;}});queue=run.catch(()=>{});return run;}};
  const companies=['PUSULA','COMED','KIB','DIJITAL_GARAJ','KIB_DIJITAL'].map(id=>({id,name:id,active:true,deleted:false}));
  const calls=[],schedules=[],disconnected=new Set(),disabled=new Set(),failed=new Set();
  const cycles=new InvoiceCycles({storage,now:()=>now,companies:async()=>companies,connected:async id=>!disconnected.has(id),schedule:async at=>schedules.push(at),archive:async(id,action,method,body)=>{
    calls.push({id,action,method,body});if(failed.has(id))throw Error('Synthetic unavailable');
    if(body?.enableTracking)disabled.delete(id);
    return Response.json(action==='notification-summary'?{enabled:!disabled.has(id),monthly:[{month:'2026-11',count:0}]}:disabled.has(id)?{skipped:true,reason:'disabled'}:{running:true});
  }});
  return {cycles,storage,data,calls,schedules,disconnected,disabled,failed,advance:ms=>now+=ms,events:async()=>[...(await tx.list({prefix:'push:event:'})).values()]};
}

test('Every connected company starts from one manual request; disabled tracking is explicitly enabled',async()=>{
  const f=fixture(),result=await f.cycles.begin({manual:true});assert.equal(result.started,5);
  assert.equal(f.calls.length,5);assert(f.calls.every(c=>c.action==='scan'&&c.body.enableTracking&&c.body.cycleId===result.id));
  assert(f.schedules.length);assert(await f.storage.get('push:cycle:'+result.id));
});
test('A fast company notifies immediately, zero arrivals notify too, and late results survive the old eight minute deadline',async()=>{
  const f=fixture(),{id}=await f.cycles.begin();
  await f.cycles.record({cycleId:id,company:'PUSULA',fresh:0,allMonthly:[{month:'2026-10',count:22},{month:'2026-11',count:2}]});
  let events=await f.events();assert.equal(events.length,1);assert.match(events[0].body,/Ekim 22 Adet · Kasım 2 Adet/);assert.equal(events[0].title,'PUSULA');
  f.advance(9*60000);await f.cycles.maintain();assert(await f.storage.get('push:cycle:'+id));
  assert.equal((await f.events()).filter(e=>/Kontrol Sürüyor/.test(e.title)).length,0);
  await f.cycles.record({cycleId:id,company:'COMED',fresh:3,monthly:[{month:'2026-11',count:3}]});
  events=await f.events();assert(events.some(e=>e.company==='COMED'&&/Kasım 3 Adet/.test(e.body)));
  const count=events.length;await f.cycles.record({cycleId:id,company:'COMED',fresh:3});assert.equal((await f.events()).length,count);
});
test('Duplicate scheduled trigger never erases earlier company results or sends them again',async()=>{
  const f=fixture(),{id}=await f.cycles.begin();
  await f.cycles.record({cycleId:id,company:'PUSULA',fresh:1});
  await Promise.all([f.cycles.begin(),f.cycles.begin()]);
  assert.equal((await f.events()).length,1);assert.equal((await f.storage.get('push:cycle:'+id)).results.PUSULA.fresh,1);
});
test('A disconnected, disabled or failed company cannot conceal another company result; failed starts are retried',async()=>{
  const f=fixture();await f.storage.put('automation:all-firms-v2',true);f.disconnected.add('COMED');f.disabled.add('KIB');f.failed.add('DIJITAL_GARAJ');
  const result=await f.cycles.begin();assert.equal(result.results.find(r=>r.id==='COMED').status,'not-connected');assert.equal(result.results.find(r=>r.id==='DIJITAL_GARAJ').status,'error');
  await f.cycles.record({cycleId:result.id,company:'PUSULA',fresh:5});
  let events=await f.events();assert(!events.some(e=>e.company==='COMED'||e.company==='KIB'));assert((await f.storage.get('push:cycle:'+result.id)).results.COMED.error);assert(events.some(e=>e.company==='PUSULA'));
  f.failed.clear();f.advance(60000);await f.cycles.maintain();assert(f.calls.filter(c=>c.id==='DIJITAL_GARAJ').length>=2);
  await f.cycles.record({cycleId:result.id,company:'DIJITAL_GARAJ',fresh:0});assert((await f.events()).some(e=>e.company==='DIJITAL_GARAJ'));
});
test('The first scheduled migration enables every connected company once; later pauses remain paused',async()=>{
  const f=fixture();f.disabled.add('KIB');await f.cycles.begin();assert(!f.disabled.has('KIB'));
  f.disabled.add('KIB');f.advance(2*3600000);const result=await f.cycles.begin();assert(f.disabled.has('KIB'));assert.equal(result.results.find(r=>r.id==='KIB').reason,'disabled');
});
test('Concurrent company results persist all five notifications atomically',async()=>{
  const f=fixture(),{id}=await f.cycles.begin();
  await Promise.all(['PUSULA','COMED','KIB','DIJITAL_GARAJ','KIB_DIJITAL'].map(company=>f.cycles.record({cycleId:id,company,fresh:1})));
  const cycle=await f.storage.get('push:cycle:'+id);assert.equal(Object.keys(cycle.results).length,5);assert(cycle.completed);assert.equal((await f.events()).length,5);
});
test('Snapshot includes all archive months across years and splits readable notification pages without losing months',()=>{
  const rows=Array.from({length:20},(_,i)=>({tarih:new Date(Date.UTC(2025,3+i,2)).toISOString().slice(0,10)}));
  rows.push({tarih:'2025-04-05',done:true},{tarih:'2025-04-06',deletedAt:1},{tarih:'2025-04-07',isRet:true});
  const months=allNotificationMonthCounts(rows);assert.equal(months.length,20);assert.equal(months[0].count,1);
  const events=statusNotifications({id:'PUSULA',name:'Pusula'},{allMonthly:months,lastFinished:Date.parse('2026-11-03T06:00Z')},'id',Date.parse('2026-11-03T06:00Z'));
  assert.equal(events.length,1);assert(events[0].body.includes('Ekim 1 Adet'));assert(events[0].body.includes('Kasım 1 Adet'));assert(!events[0].body.includes('Nisan')); 
});

test('All five companies repeat outstanding totals without a new arrival, with distinct alert tags per control',async()=>{
  const f=fixture(),ids=['PUSULA','COMED','KIB','DIJITAL_GARAJ','KIB_DIJITAL'];
  const allMonthly=[{month:'2026-09',count:2},{month:'2026-10',count:3},{month:'2026-11',count:4}];
  for(let round=0;round<2;round++){
    const {id}=await f.cycles.begin();
    for(const company of ids)await f.cycles.record({cycleId:id,company,fresh:round?0:4,allMonthly,monthly:allMonthly.slice(1)});
    f.advance(2*3600000);
  }
  const events=await f.events();assert.equal(events.length,10);assert.equal(new Set(events.map(e=>e.tag)).size,10);
  for(const company of ids){
    const pair=events.filter(e=>e.company===company);assert.equal(pair.length,2);
    for(const event of pair){assert.equal(event.title,company);assert.match(event.body,/Ekim 3 Adet · Kasım 4 Adet/);assert.doesNotMatch(event.body,/Eylül|Önceki aylardan/);}
  }
});

test('Processed, rejected and deleted invoices leave totals; older outstanding months survive the 15th and year rollover',()=>{
  const rows=[{tarih:'2026-10-01',arrivalState:'waiting',notified:true},{tarih:'2026-11-01',arrivalState:'new',notified:true},{tarih:'2026-11-02',done:true},{tarih:'2026-11-03',isRet:true},{tarih:'2026-11-04',deletedAt:1}];
  assert.deepEqual(notificationMonthCounts(rows,'2026-11-15'),[{month:'2026-10',count:1},{month:'2026-11',count:1}]);
  let sections=notificationSections({allMonthly:allNotificationMonthCounts(rows)},Date.parse('2026-11-15T21:00:00Z'));
  assert.deepEqual(sections,{monthly:[{month:'2026-10',count:1},{month:'2026-11',count:1}],olderMonthly:[],pending:2});
  rows[0].done=true;sections=notificationSections({allMonthly:allNotificationMonthCounts(rows)},Date.parse('2026-11-16T06:00Z'));assert.equal(sections.pending,1);assert.equal(sections.olderMonthly.length,0);
  rows[0].done=false;sections=notificationSections({allMonthly:allNotificationMonthCounts(rows)},Date.parse('2026-12-01T06:00Z'));assert.equal(sections.pending,1);assert.deepEqual(sections.monthly,[{month:'2026-11',count:1},{month:'2026-12',count:0}]);assert.deepEqual(sections.olderMonthly,[]);
  const event=statusNotifications({id:'COMED',name:'Comed'},{allMonthly:[{month:'2026-12',count:1},{month:'2027-01',count:2}]},'rollover',Date.parse('2027-01-01T06:00Z'))[0];assert.match(event.body,/Aralık 2026 1 Adet · Ocak 2027 2 Adet/);
});


test('A scheduled result includes an independent return notification with older month counts',async()=>{
 const f=fixture(),{id}=await f.cycles.begin();
 await f.cycles.record({cycleId:id,company:'KIB',fresh:0,returnMonthly:[{month:'2026-10',count:3},{month:'2026-11',count:1}]});
 const alert=(await f.events()).find(e=>e.kind==='return');assert(alert);assert.equal(alert.company,'KIB');assert.equal(alert.category,'returns');assert.match(alert.body,/Ekim 3 Adet/);assert.match(alert.body,/Kas\u0131m 1 Adet/);assert.equal(alert.cycleId,id);
 await f.cycles.record({cycleId:id,company:'KIB',returnMonthly:[{month:'2026-10',count:3}]});assert.equal((await f.events()).filter(e=>e.kind==='return').length,1);
});


test('Return counts include old invoices once and ignore deleted and ordinary rows',()=>{
 const rows=[{tarih:'2026-10-02',tip:'IADE'},{tarih:'2026-10-03',tip:'TEVKIFATIADE',isRet:true},{tarih:'2026-10-04',tip:'SATIS',deletedAt:1,isRet:true},{tarih:'2026-11-05',tip:'SATIS'},{tarih:'2026-12-01',tip:'SATIS',isRet:true}];
 assert.deepEqual(returnMonthCounts(rows),[{month:'2026-10',count:2},{month:'2026-12',count:1}]);
});


test('Return reminders respect the company return switch even when summary notifications remain enabled',async()=>{
 const f=fixture();await f.storage.put('push:preferences:KIB',{returns:false,newInvoice:true});const {id}=await f.cycles.begin();
 await f.cycles.record({cycleId:id,company:'KIB',returnMonthly:[{month:'2026-10',count:3}]});
 const events=await f.events();assert(events.some(e=>e.company==='KIB'&&e.kind==='company-result'));assert(!events.some(e=>e.company==='KIB'&&e.kind==='return'));
});


test('Telegram separates return and rejected counts without double-counting rejected returns',async()=>{
 const rows=[{tarih:'2026-10-02',tip:'IADE'},{tarih:'2026-10-03',tip:'IADE',isRet:true},{tarih:'2026-11-03',tip:'SATIS',isRet:true},{tarih:'2026-11-04',tip:'IADE',deletedAt:1}];
 const separated=separateReturnMonthCounts(rows),f=fixture(),{id}=await f.cycles.begin();
 await f.cycles.record({cycleId:id,company:'KIB',returnMonthly:returnMonthCounts(rows),returnSeparated:separated});
 const alert=(await f.events()).find(e=>e.kind==='return');
 assert.match(alert.telegramText,/KIB/);assert.match(alert.telegramText,/\u{1F7E3} \u0130ADE: Ekim 2026 1 Adet/u);assert.match(alert.telegramText,/\u{1F534} RET: Ekim 2026 1 Adet \u00b7 Kas\u0131m 2026 1 Adet/u);
});


test('17th is inclusive, 18th closes previous month, with Istanbul and year boundaries',()=>{
 const months=[{month:'2026-10',count:9},{month:'2026-11',count:2},{month:'2026-12',count:3}];
 let s=notificationSections({allMonthly:months},Date.parse('2026-12-17T20:59:59Z'));assert.deepEqual(s.monthly,[{month:'2026-11',count:2},{month:'2026-12',count:3}]);assert.equal(s.pending,5);assert.deepEqual(s.olderMonthly,[]);
 s=notificationSections({allMonthly:months},Date.parse('2026-12-17T21:00:00Z'));assert.deepEqual(s.monthly,[{month:'2026-12',count:3}]);assert.equal(s.pending,3);
 s=notificationSections({allMonthly:months},Date.parse('2027-01-17T12:00:00Z'));assert.deepEqual(s.monthly,[{month:'2026-12',count:3},{month:'2027-01',count:0}]);
 s=notificationSections({allMonthly:months},Date.parse('2027-01-18T12:00:00Z'));assert.deepEqual(s.monthly,[{month:'2027-01',count:0}]);assert.equal(s.pending,0);
});


test('Return alerts exclude processed items and months outside the 17th window',()=>{
 const rows=[{tarih:'2026-10-01',tip:'IADE'},{tarih:'2026-11-01',tip:'IADE',done:true},{tarih:'2026-11-02',tip:'IADE'},{tarih:'2026-12-01',tip:'SATIS',isRet:true}],company={id:'KIB',name:'KIB'};
 const months=returnMonthCounts(rows),separated=separateReturnMonthCounts(rows);
 let alerts=returnNotifications(company,months,'test',Date.parse('2026-12-17T12:00:00Z'),separated);assert.equal(alerts.length,1);assert.doesNotMatch(alerts[0].telegramText,/Ekim/);assert.match(alerts[0].telegramText,/Kasım 2026 1 Adet/);assert.match(alerts[0].telegramText,/Aralık 2026 1 Adet/);
 alerts=returnNotifications(company,months,'test',Date.parse('2026-12-18T12:00:00Z'),separated);assert.equal(alerts.length,1);assert.doesNotMatch(alerts[0].telegramText,/Kasım/);assert.match(alerts[0].telegramText,/Aralık 2026 1 Adet/);
});


test('Telegram invoice summary has no duplicate count and excludes failed or running checks',()=>{
 const company={id:'KIB',name:'Kendine İyi Bak'},now=Date.parse('2026-12-21T06:00:00Z');
 const summary={allMonthly:[{month:'2026-12',count:3}],lastFinished:now};
 const text=telegramStatusText(company,summary,now);
 assert.equal(text,'Kendine İyi Bak\nYeni Gelen: Aralık 3 Adet\nSon kontrol: 21/12 09:00');
 assert.doesNotMatch(text,/İşlenmemiş|Kontrol Uyarısı/);
 assert.equal(telegramStatusText(company,{...summary,error:'connection failed'},now),null);
 assert.equal(telegramStatusText(company,{...summary,running:true},now),null);
 assert.deepEqual(statusNotifications(company,{...summary,error:'connection failed'},'bad',now),[]);
});

test('A failed cycle preserves its error for diagnostics without queuing alerts',async()=>{
 const f=fixture(),{id}=await f.cycles.begin();
 await f.cycles.record({cycleId:id,company:'PUSULA',error:'connection failed',monthly:[{month:'2026-11',count:3}]});
 assert.equal((await f.events()).length,0);
 assert.equal((await f.storage.get('push:cycle:'+id)).results.PUSULA.error,'connection failed');
});
