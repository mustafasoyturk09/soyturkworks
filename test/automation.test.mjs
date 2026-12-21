import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createECDH,verify,createPublicKey,createHash} from 'node:crypto';
import ece from 'http_ece';
import {unzipSync,strFromU8} from 'fflate';
import {InvoiceArchive,nextCheck,workHours,previousMonth,trackingPeriod} from '../server/automation.mjs';
import {folderName,makeExcel,supplierFromXML,unwrapDocument,EXCEL_TEMPLATE_VERSION,excelTitleFontSize,excelTitle} from '../server/invoice-files.mjs';
import {IzibizConnector} from '../server/izibiz.mjs';
import {validateSubscription,vapidKeys,deliver,pushAPI,enqueueNotification,flushNotifications,includeCycleNotifications,digestNotification,notificationHistory,clearNotificationHistory} from '../server/push.mjs';
import {notificationMonthCounts,formatNotificationMonths} from '../server/notification-format.mjs';

function storage(){
 const data=new Map();
 const clone=v=>v===undefined?undefined:structuredClone(v);
 const db={get:async k=>clone(data.get(k)),put:async(k,v)=>{data.set(k,clone(v));},delete:async keys=>{for(const k of [keys].flat())data.delete(k);},list:async({prefix='',limit=Infinity}={})=>new Map([...data].filter(([k])=>k.startsWith(prefix)).sort(([a],[b])=>a.localeCompare(b)).slice(0,limit).map(([k,v])=>[k,clone(v)])),setAlarm:async at=>{db.alarm=at;},transaction:async fn=>{const before=clone(data);try{return await fn(db);}catch(e){data.clear();for(const [k,v]of before)data.set(k,v);throw e;}},data};
 return db;
}
const company={id:'PUSULA',name:'Pusula'},identifier='7330782805';
const remoteInvoice=(n,date)=>({id:n,uuid:'11111111-2222-4333-8444-'+String(n).padStart(12,'0'),documentNo:'TEST2026'+String(n).padStart(7,'0'),issueDate:date,direction:'IN',accountingCustomer:{identifier},accountingSupplier:{name:'Test supplier'},amount:100,currency:'TRY',profile:'TEMELFATURA',invoiceType:'SATIS',invoiceStatus:'RECEIVED'});
function fixture({date='2026-11-01T06:00:00Z',startMonth='2026-10'}={}){
 let now=Date.parse(date),remote=[remoteInvoice(1,'2026-10-27'),remoteInvoice(2,'2026-11-01')],failPdf=false,failList=false;
 const db=storage(),key=randomBytes(32).toString('base64url'),connector=new IzibizConnector({storage:db,key});
 if(startMonth)db.data.set('settings',{enabled:true,startMonth,periodVersion:1});
 const config={username:'synthetic-test',password:'synthetic',identifier,revision:'test-revision'},saved={...connector.seal(company.id,config),name:'Synthetic company',identifier},events=[],calls=[];
 const fetcher=async(url,options={})=>{
  calls.push({url,body:options.body?JSON.parse(options.body):null});
  const answer=data=>new Response(JSON.stringify({data,error:null}),{headers:{'Content-Type':'application/json'}});
  if(url.endsWith('/auth/token'))return answer({accessToken:'synthetic'});
  if(url.endsWith('/customers/me'))return answer({identifier,commercialName:'Synthetic company'});
  if(url.includes('/inbox?'))return failList?new Response('Unavailable',{status:503}):answer({contents:remote,pageable:{totalElements:remote.length,totalPages:remote.length?1:0}});
  const body=JSON.parse(options.body),row=remote.find(r=>r.id===body[0].id);
  if(url.endsWith('/pdf'))return failPdf?new Response('Unavailable',{status:503}):new Response('%PDF-1.7\nSYNTHETIC',{headers:{'Content-Type':'application/pdf'}});
  if(url.endsWith('/ubl'))return new Response('<Invoice><ID>'+row.documentNo+'</ID><UUID>'+row.uuid+'</UUID><AccountingCustomerParty><Party><PartyIdentification><ID schemeID="VKN">'+identifier+'</ID></PartyIdentification></Party></AccountingCustomerParty><AccountingSupplierParty><Party><PartyLegalEntity><RegistrationName>Test &amp; Bilişim A.Ş.</RegistrationName></PartyLegalEntity></Party></AccountingSupplierParty></Invoice>',{headers:{'Content-Type':'application/xml'}});
  throw Error('Unexpected request');
 };
 const engine=new InvoiceArchive({storage:db,company,now:()=>now,getConnection:async()=>({saved,key,active:true}),notify:async e=>events.push(e)});
 return {engine,db,events,calls,fetcher,advanceTime:(hours=2)=>{now+=hours*3600000;},setRemote:r=>remote=r,failPdf:()=>failPdf=true,failList:()=>failList=true};
}
async function drain(engine,db){
 for(let i=0;i<30;i++){if(!await db.get('job'))return;await engine.advance();}
 assert.fail('Job did not finish');
}
test('Removing selected processed invoices preserves their archive and does not remove unprocessed invoices or restore them on rescan',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await f.engine.start(true);await drain(f.engine,f.db);
  const done=await f.db.get('invoice:'+remoteInvoice(2,'2026-11-01').uuid),waiting=await f.db.get('invoice:'+remoteInvoice(1,'2026-10-27').uuid);
  await f.engine.handle('mark','POST',{items:[{uuid:done.uuid,revision:done.revision}],done:true});
  const marked=await f.db.get('invoice:'+done.uuid);
  await assert.rejects(()=>f.engine.handle('dismiss-processed','POST',{items:[{uuid:marked.uuid,revision:marked.revision},{uuid:waiting.uuid,revision:waiting.revision}]}));
  assert.equal((await f.engine.invoicePage(new URLSearchParams())).total,2);
  await f.engine.handle('dismiss-processed','POST',{items:[{uuid:marked.uuid,revision:marked.revision}]});
  const summary=await f.engine.summary();assert.equal(summary.visibleMonthly['2026-11'].total,0);assert.equal(summary.monthly['2026-11'].done,1);
  assert.equal((await f.engine.invoicePage(new URLSearchParams())).total,1);
  const archived=await f.engine.invoicePage(new URLSearchParams({folder:marked.folder}));assert.equal(archived.total,1);assert(archived.rows[0].pdfReady);
  f.advanceTime();await f.engine.start(true);await drain(f.engine,f.db);
  assert.equal((await f.engine.invoicePage(new URLSearchParams())).total,1);assert((await f.db.get('invoice:'+done.uuid)).dismissedAt);
 }finally{globalThis.fetch=original;}
});
test('Istanbul weekday schedule includes month/year changes and never runs on weekends',()=>{
 assert.equal(new Date(nextCheck(Date.parse('2026-10-30T14:00:00Z'))).toISOString(),'2026-11-02T06:00:00.000Z');
 assert.equal(new Date(nextCheck(Date.parse('2026-12-31T14:00:00Z'))).toISOString(),'2027-01-01T06:00:00.000Z');
 assert.equal(previousMonth('2027-01-02'),'2026-12-01');
 assert(workHours(Date.parse('2026-11-17T06:00:00Z')));assert(!workHours(Date.parse('2026-11-17T15:00:00Z')));assert(!workHours(Date.parse('2026-10-31T06:00:00Z')));
});
test('Professional notification month template keeps the previous month only through the seventeenth',()=>{
 const rows=[{tarih:'2026-10-02'},{tarih:'2026-10-31'},{tarih:'2026-11-01'},{tarih:'2026-11-02',isRet:true},{tarih:'2026-09-30'},{tarih:'2026-10-05',deletedAt:1}];
 const firstHalf=notificationMonthCounts(rows,'2026-11-15');
 assert.deepEqual(firstHalf,[{month:'2026-10',count:2},{month:'2026-11',count:1}]);
 assert.equal(formatNotificationMonths(firstHalf),'Ekim · 2 Yeni Gelen\nKasım · 1 Yeni Gelen');
 assert.deepEqual(notificationMonthCounts(rows,'2026-11-18'),[{month:'2026-11',count:1}]);
 assert.deepEqual(notificationMonthCounts([{tarih:'2026-12-31'},{tarih:'2027-01-01'}],'2027-01-15'),[{month:'2026-12',count:1},{month:'2027-01',count:1}]);
 assert.deepEqual(notificationMonthCounts([{tarih:'2027-01-01'}],'2027-01-15'),[{month:'2026-12',count:0},{month:'2027-01',count:1}]);
});
test('Tracking checks the full active months across month/year boundaries and preserves historical archives',async()=>{
 assert.deepEqual(trackingPeriod('2026-10-31','2026-10'),{startMonth:'2026-10',from:'2026-10-01',to:'2026-10-31'});
 assert.equal(trackingPeriod('2026-11-01','2026-10').from,'2026-10-01');
 assert.equal(trackingPeriod('2026-12-01','2026-10').from,'2026-11-01');
 assert.equal(trackingPeriod('2027-01-01','2026-10').from,'2026-12-01');
 const f=fixture({date:'2026-10-31T06:00:00Z',startMonth:null}),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  const old=remoteInvoice(1,'2026-08-20'),september=remoteInvoice(2,'2026-09-27'),processed=remoteInvoice(3,'2026-10-27'),fresh=remoteInvoice(4,'2026-10-30');
  f.setRemote([old,september,processed,fresh,remoteInvoice(5,'2026-11-01')]);
  await f.engine.handle('baseline','POST',{numbers:[processed.documentNo]});
  await f.engine.start(true);await drain(f.engine,f.db);
  assert.equal((await f.db.get('settings')).startMonth,'2026-10');
  assert.equal((await f.engine.summary()).counts.total,2);assert.equal((await f.engine.summary()).counts.done,1);
  assert.equal(f.calls.filter(c=>c.url.endsWith('/pdf')).length,2);assert.equal(f.events[0].count,1);assert.equal(f.events[0].pending,1);
  assert(f.calls.filter(c=>c.url.includes('/inbox?')).every(c=>c.url.includes('startDate=2026-10-01')));
  const before=f.calls.length;f.advanceTime(24);f.setRemote([september,remoteInvoice(6,'2026-10-31'),remoteInvoice(7,'2026-11-01')]);
  await f.engine.start(true);await drain(f.engine,f.db);
  assert(f.calls.slice(before).filter(c=>c.url.includes('/inbox?')).every(c=>c.url.includes('startDate=2026-10-')));
  assert.equal((await f.engine.summary()).counts.total,4);
  const december=f.calls.length;f.advanceTime(30*24);f.setRemote([remoteInvoice(8,'2026-10-28'),remoteInvoice(9,'2026-11-30'),remoteInvoice(10,'2026-12-01')]);
  await f.engine.start(true);await drain(f.engine,f.db);
  assert(f.calls.slice(december).filter(c=>c.url.includes('/inbox?')).every(c=>c.url.includes('startDate=2026-11-01')));
  assert.equal((await f.engine.all()).some(r=>r.uuid===remoteInvoice(8,'2026-10-28').uuid),false);
  assert.equal((await f.engine.summary()).counts.total,6);assert.equal((await f.engine.summary()).counts.done,1);
  assert((await f.engine.handle('folders','GET').then(r=>r.json())).folders.some(g=>g.month==='2026-10'),'Valid October archive remains available in December');
 }finally{globalThis.fetch=original;}
});
test('A first scan in November does not import October without an earlier tracking start',async()=>{
 const f=fixture({startMonth:null}),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{await f.engine.start(true);await drain(f.engine,f.db);assert.equal((await f.engine.summary()).counts.total,1);assert.equal((await f.db.get('settings')).startMonth,'2026-11');assert((await f.engine.all()).every(r=>r.tarih.startsWith('2026-11')));}finally{globalThis.fetch=original;}
});
test('Opening the tracking summary never waits for monthly Excel regeneration',async()=>{
 const f=fixture();f.engine.refreshMonthlyExcels=()=>assert.fail('Summary must not rebuild spreadsheets');const summary=await f.engine.summary();assert.equal(summary.company.id,'PUSULA');assert.equal(summary.counts.total,0);
});
test('Opening an invoice page reads the company archive only once',async()=>{
 const f=fixture();let reads=0;const all=f.engine.all.bind(f.engine);f.engine.all=async()=>{reads++;return all();};
 const page=await f.engine.handle('invoices','GET',{},new URLSearchParams({month:'2026-11'})).then(response=>response.json());assert.equal(page.total,0);assert.equal(reads,1);
});
test('Initial tracking bootstrap returns summary and invoices with one archive read',async()=>{
 const f=fixture();let reads=0;const all=f.engine.all.bind(f.engine);f.engine.all=async()=>{reads++;return all();};
 const data=await f.engine.handle('bootstrap','GET',{},new URLSearchParams({month:'2026-11'})).then(response=>response.json());assert.equal(data.summary.company.id,'PUSULA');assert.equal(data.invoices.total,0);assert.equal(reads,1);
});
test('Every scheduled cycle reports a company result even when no new invoice arrived',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  const first='a'.repeat(64),second='b'.repeat(64);await f.engine.start(false,first);await drain(f.engine,f.db);
  assert.equal(f.events.length,1);assert.equal(f.events[0].kind,'cycle-result');assert.equal(f.events[0].cycleId,first);assert.equal(f.events[0].fresh,2);assert.equal(f.events[0].company,'PUSULA');
  f.advanceTime();await f.engine.start(false,second);await drain(f.engine,f.db);
  assert.equal(f.events.length,2);assert.equal(f.events[1].cycleId,second);assert.equal(f.events[1].fresh,0);assert.equal(f.events[1].pending,2);
 }finally{globalThis.fetch=original;}
});
test('Invoice dates stay oldest first across pages, filters and refreshes regardless of arrival order',async()=>{
 const f=fixture(),expected=[];
 for(let n=1;n<=205;n++){
  const date=new Date(Date.UTC(2026,9,1+(n*17)%48)).toISOString().slice(0,10),source=remoteInvoice(n,date);
  const row={uuid:source.uuid,fatno:source.documentNo,tarih:date,firstSeen:1000-n,done:n%2===0,revision:0};
  await f.db.put('invoice:'+row.uuid,row);expected.push(row);
 }
 expected.sort((a,b)=>a.tarih.localeCompare(b.tarih)||a.firstSeen-b.firstSeen||a.fatno.localeCompare(b.fatno,'tr')||a.uuid.localeCompare(b.uuid));
 const load=async params=>(await f.engine.handle('invoices','GET',{},new URLSearchParams(params))).json();
 const actual=[];for(const offset of [0,100,200]){const page=await load({offset:String(offset)});assert.equal(page.total,205);actual.push(...page.rows);}
 assert.deepEqual(actual.map(r=>r.uuid),expected.map(r=>r.uuid));
 assert.deepEqual((await load({})).rows.map(r=>r.uuid),expected.slice(0,100).map(r=>r.uuid));
 const filtered=await load({status:'waiting',month:'2026-10'});
 assert.deepEqual(filtered.rows.map(r=>r.uuid),expected.filter(r=>!r.done&&r.tarih.startsWith('2026-10')).map(r=>r.uuid));
 const incoming={...expected.at(-1),uuid:remoteInvoice(206,expected.at(-1).tarih).uuid,fatno:'AAA2026000000001',firstSeen:2000};await f.db.put('invoice:'+incoming.uuid,incoming);
 assert.equal((await load({offset:'200'})).rows.at(-1).uuid,incoming.uuid,'A newly arrived invoice on the latest date goes last, even with an alphabetically earlier number');
});
test('An unconnected or paused company does not fix its first tracking month prematurely',async()=>{
 const f=fixture({date:'2026-10-31T06:00:00Z',startMonth:null}),connection=f.engine.getConnection;
 f.engine.getConnection=async()=>({saved:null,active:true});
 await assert.rejects(()=>f.engine.start(true),e=>e.status===409);assert.equal(await f.db.get('settings'),undefined);
 await f.db.put('settings',{enabled:false});assert((await f.engine.start()).skipped);assert.equal((await f.db.get('settings')).startMonth,undefined);
 f.advanceTime(24);await f.db.put('settings',{enabled:true});f.engine.getConnection=connection;
 const original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{await f.engine.start(true);await drain(f.engine,f.db);assert.equal((await f.db.get('settings')).startMonth,'2026-11');}finally{globalThis.fetch=original;}
});
test('A running legacy job restarts within the new period instead of continuing its old PDF queue',async()=>{
 const f=fixture({date:'2026-10-31T06:00:00Z',startMonth:null}),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  f.setRemote([remoteInvoice(1,'2026-09-20'),remoteInvoice(2,'2026-10-27')]);
  await f.db.put('job',{id:'11111111-2222-4333-8444-555555555555',phase:'pdf',documentStart:'2026-09-01',end:'2026-10-31',manual:true});
  await f.engine.advance();assert(f.calls.some(c=>c.url.includes('/inbox?')&&c.url.includes('startDate=2026-10-01')));assert(!f.calls.some(c=>c.url.endsWith('/pdf')));
  await drain(f.engine,f.db);assert.equal((await f.engine.summary()).counts.total,1);assert.equal((await f.engine.summary()).counts.pdfs,1);
 }finally{globalThis.fetch=original;}
});
test('Refreshing legacy archives removes pre-start months, reclaims files and preserves imported numbers and current-month status',async()=>{
 const f=fixture({date:'2026-10-31T06:00:00Z',startMonth:null}),at=Date.parse('2026-10-31T06:00:00Z');
 await f.db.put('settings',{enabled:false});await f.db.put('baseline:synthetic',{at:Date.parse('2026-10-27T06:00:00Z')});
 let used=0;
 for(const [i,date] of ['2026-08-20','2026-09-27','2026-10-27'].entries()){
  const uuid=remoteInvoice(i+1,date).uuid,folder=date.slice(0,7)+'_2026-10-31';
  const file=await f.engine.saveFile('pdf-'+uuid,'synthetic.pdf',new TextEncoder().encode('%PDF-1.7 synthetic'));
  const excel=await f.engine.saveFile('excel-'+uuid,'synthetic.xlsx',new TextEncoder().encode('synthetic XLSX'));
  used+=file.size+excel.size;
  await f.db.put('invoice:'+uuid,{uuid,tarih:date,fatno:'TEST'+i,firstSeen:at,revision:7,done:true,doneAt:at,file,folder});
  await f.db.put('folder:'+folder,{id:folder,month:date.slice(0,7),date:'2026-10-31',revision:0,excel});
 }
 await f.db.put('totalBytes',used);
 // Existing jobs must not continue the old September query/PDF queue after deployment.
 await f.db.put('job',{id:'11111111-2222-4333-8444-555555555555',phase:'pdf',documentStart:'2026-09-01',end:'2026-10-31',manual:false});
 const summary=await f.engine.summary();assert.equal(summary.period.startMonth,'2026-10');assert.equal(summary.counts.total,1);assert.equal(summary.counts.done,1);assert.equal(summary.counts.folders,1);assert.equal(summary.settings.enabled,false);
 const groups=(await f.engine.handle('folders','GET').then(r=>r.json())).folders;assert.deepEqual(groups.map(g=>g.month),['2026-10']);
 assert.equal((await f.engine.handle('invoices','GET').then(r=>r.json())).total,1);
 await assert.rejects(()=>f.engine.handle('pdf','GET',{},new URLSearchParams({id:remoteInvoice(1,'2026-08-20').uuid})),e=>e.status===404);
 await assert.rejects(()=>f.engine.handle('export','GET',{},new URLSearchParams({folder:'2026-09_2026-10-31'})),e=>e.status===404);
 for(let i=0;i<4;i++)await f.engine.advance();
 assert(await f.db.get('baseline:synthetic'));const current=await f.db.get('invoice:'+remoteInvoice(3,'2026-10-27').uuid);assert(current.file);assert.equal(current.revision,8);assert(current.done);assert(!current.deletedAt);
 assert((await f.engine.all()).filter(r=>r.tarih<'2026-10-01').every(r=>r.deletedAt&&r.excludedBeforeStart&&!r.file));
 const measured=[...f.db.data].filter(([k])=>k.startsWith('blob:')).reduce((n,[,v])=>n+v.length,0);assert.equal(await f.db.get('totalBytes'),measured);assert(measured>=current.file.size+(await f.db.get('folder:'+current.folder)).excel.size);
});
test('Automatic archive catches recent previous-month invoices, prepares Excel and preserves done/undo through rescans',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await f.engine.start();await drain(f.engine,f.db);
  const summary=await f.engine.summary();assert.equal(summary.counts.total,2);assert.equal(summary.counts.pdfs,2);assert.equal(summary.counts.fresh,2);assert(summary.status.lastSuccess);assert.equal(summary.checkHistory.length,1);assert.equal(summary.checkHistory[0].success,true);assert.equal(summary.checkHistory[0].fresh,2);assert.equal(summary.checkHistory[0].duration,0);
  const groups=(await(await f.engine.handle('folders','GET')).json()).folders;assert.equal(groups.length,2);assert(groups.every(g=>g.excel?.current));
  assert(groups.some(g=>g.name==='Pusula Ekim 2026 Gelen E-Faturalar'));
  assert(groups.some(g=>g.name==='Pusula Kasım 2026 Gelen E-Faturalar'));
  assert.equal(f.events.length,1);assert.equal(f.events[0].title,'Pusula · 2 Yeni Gelen');assert.equal(f.events[0].body,'Yeni Gelen: Ekim 1 Adet · Kasım 1 Adet\nSon kontrol: 01/11 09:00');assert(!f.events[0].title.includes('Soyturk'));assert.equal(f.events[0].count,2);assert.equal(f.events[0].pending,2);
  assert(f.calls.some(c=>c.url.includes('dateType=DELIVERY')));assert(f.calls.some(c=>c.url.includes('dateType=DOCUMENT')&&c.url.includes('startDate=2026-10-01')));
  const row=(await f.engine.all())[0];
  await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision}],done:true});
  await assert.rejects(f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:0}],done:false}),e=>e.status===409);
  f.advanceTime();await f.engine.start();await drain(f.engine,f.db);
  assert.equal((await f.engine.all()).find(r=>r.uuid===row.uuid).done,true);assert.equal(f.events.length,2);assert.equal(f.events.at(-1).pending,1);
  await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision+1}],done:false});assert.equal((await f.engine.summary()).counts.fresh,2);
  const folder=groups.find(g=>g.month==='2026-10');await f.engine.handle('excel','POST',{folder:folder.id});
  const excel=await f.engine.handle('export','GET',{},new URLSearchParams({folder:folder.id,excel:'1'})),files=unzipSync(new Uint8Array(await excel.arrayBuffer()));
  const xml=strFromU8(files['xl/worksheets/sheet1.xml']);assert(xml.includes('YENİ GELEN'));assert(xml.includes('01.10.2026 - 31.10.2026 PUSULA GELEN E-FATURALAR'));assert.equal((await f.engine.handle('folders','GET').then(r=>r.json())).folders.find(g=>g.id===folder.id).excel.current,true);
  await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision+2}],done:true});
  assert.equal((await f.engine.handle('folders','GET').then(r=>r.json())).folders.find(g=>g.id===folder.id).excel.current,true);
  await f.engine.handle('excel','POST',{folder:folder.id});
  const zipped=await f.engine.handle('export','GET',{},new URLSearchParams({folder:folder.id})),archive=unzipSync(new Uint8Array(await zipped.arrayBuffer()));
  assert.equal(Object.keys(archive).length,2);assert(Object.keys(archive).every(n=>n.startsWith(folder.name+'/')));
  const xlsx=Object.entries(archive).find(([n])=>n.endsWith('.xlsx'))[1];assert(strFromU8(unzipSync(xlsx)['xl/worksheets/sheet1.xml']).includes('İŞLENDİ'));
  const pdfCount=f.calls.filter(c=>c.url.endsWith('/pdf')).length;
  await f.engine.handle('delete-folder','POST',{folder:folder.id});await f.engine.advance();
  f.advanceTime();await f.engine.start();await drain(f.engine,f.db);
  const deleted=(await f.engine.all()).find(r=>r.uuid===row.uuid);assert(deleted.deletedAt);assert.equal(deleted.file,null);assert(deleted.done);assert.equal(f.calls.filter(c=>c.url.endsWith('/pdf')).length,pdfCount);
  f.setRemote([remoteInvoice(1,'2026-10-27'),remoteInvoice(2,'2026-11-01'),remoteInvoice(3,'2026-10-28')]);f.advanceTime();await f.engine.start();await drain(f.engine,f.db);
  const replacement=(await f.engine.all()).find(r=>r.uuid.endsWith('000000000003'));assert(replacement.file);assert(!replacement.deletedAt);assert.notEqual(replacement.folder,folder.id);
  assert.equal((await f.engine.all()).find(r=>r.uuid===row.uuid).deletedAt,deleted.deletedAt);
  const measured=[...f.db.data].filter(([k])=>k.startsWith('blob:')).reduce((n,[,v])=>n+v.length,0);assert.equal(await f.db.get('totalBytes'),measured);
 }finally{globalThis.fetch=original;}
});
test('Monthly Excel automatically retains older unresolved rows and updates immediately after marking',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await f.engine.start();await drain(f.engine,f.db);
  f.setRemote([remoteInvoice(1,'2026-10-27'),remoteInvoice(2,'2026-11-01'),remoteInvoice(3,'2026-10-28')]);f.advanceTime(24);await f.engine.start();await drain(f.engine,f.db);
  const groups=(await(await f.engine.handle('folders','GET')).json()).folders,folder=groups.find(g=>g.month==='2026-10');assert(folder);assert.equal(groups.filter(g=>g.month==='2026-10').length,1);assert.equal(folder.pdfs,2);assert.deepEqual(folder.receivedDates,['2026-11-01','2026-11-02']);
  await f.engine.handle('excel','POST',{folder:folder.id});
  const response=await f.engine.handle('export','GET',{},new URLSearchParams({folder:folder.id,excel:'1'}));const xml=strFromU8(unzipSync(new Uint8Array(await response.arrayBuffer()))['xl/worksheets/sheet1.xml']);
  assert(xml.includes(remoteInvoice(1,'2026-10-27').documentNo));assert(xml.includes(remoteInvoice(3,'2026-10-28').documentNo));assert(!xml.includes(remoteInvoice(2,'2026-11-01').documentNo));
  const earlier=(await f.engine.all()).find(r=>r.uuid.endsWith('000000000001'));await f.engine.handle('mark','POST',{items:[{uuid:earlier.uuid,revision:earlier.revision}],done:true});
  assert.equal((await(await f.engine.handle('folders','GET')).json()).folders.find(g=>g.id===folder.id).excel.current,true);
 }finally{globalThis.fetch=original;}
});
test('Legacy daily folders merge without deleting files, dates, Excel snapshots or accounting state',async()=>{
 const f=fixture(),dates=['2026-11-01','2026-11-02','2026-11-03'],original=[];
 for(let i=0;i<3;i++){
  const uuid=remoteInvoice(i+1,'2026-10-27').uuid,file=await f.engine.saveFile('legacy-'+i,'test-'+i+'.pdf',new TextEncoder().encode('%PDF-1.7\n'+i)),folder='2026-10_'+dates[i];
  const row={uuid,fatno:'LEGACY'+i,tarih:'2026-10-27',file,folder,firstSeen:Date.parse(dates[i]+'T06:00:00Z'),revision:7,done:i===0,manualOverride:true,published:true,notified:true,arrivalState:'waiting',arrivalBatch:'original'};
  await f.db.put('invoice:'+uuid,row);original.push(row);
  if(i<2)await f.db.put('folder:'+folder,{id:folder,month:'2026-10',date:dates[i],created:row.firstSeen,revision:3});
 }
 const excel=await f.engine.saveFile('legacy-excel','legacy.xlsx',new Uint8Array([1,2,3]));await f.db.put('folder:2026-10_2026-11-02',{...await f.db.get('folder:2026-10_2026-11-02'),excel});
 const before=[...await f.db.list({prefix:'blob:'})],bytes=before.reduce((n,[,b])=>n+b.length,0);await f.db.put('totalBytes',bytes);
 const result=await f.engine.repairFolders();assert.equal(result.repaired,3);assert.equal(result.merged,1);
 const live=[...(await f.db.list({prefix:'folder:'})).values()].filter(g=>!g.mergedInto&&!g.deletedAt);assert.equal(live.length,1);assert.deepEqual(live[0].receivedDates,dates);
 assert.equal((await f.db.get('folder:2026-10_2026-11-02')).excel.id,excel.id);
 for(let i=0;i<original.length;i++){const row=await f.db.get('invoice:'+original[i].uuid);assert.deepEqual(row,{...original[i],folder:live[0].id,receivedDate:dates[i]});}
 assert.deepEqual([...await f.db.list({prefix:'blob:'})],before);assert.equal(await f.db.get('totalBytes'),bytes);assert.equal(f.calls.length,0);assert.equal(f.events.length,0);
 const snapshot=structuredClone([...f.db.data]);assert.deepEqual(await f.engine.repairFolders(),{ok:true,repaired:0,merged:0,created:0});assert.deepEqual([...f.db.data],snapshot);
 const page=await f.engine.invoicePage(new URLSearchParams({folder:'2026-10_2026-11-02'}));assert.equal(page.total,3,'Old daily links resolve to the full monthly folder');
 const exported=await f.engine.handle('export','GET',{},new URLSearchParams({folder:'2026-10_2026-11-02'}));const entries=unzipSync(new Uint8Array(await exported.arrayBuffer()));assert.equal(Object.keys(entries).filter(k=>k.endsWith('.pdf')).length,3);
});

test('Folder checks reconstruct missing records and correct wrong-month links without downloading PDFs',async t=>{
 const f=fixture();t.mock.method(globalThis,'fetch',f.fetcher);await f.engine.start();await drain(f.engine,f.db);
 const before=await f.engine.all(),oct=before.find(r=>r.tarih.startsWith('2026-10')),nov=before.find(r=>r.tarih.startsWith('2026-11')),calls=f.calls.length;
 await f.db.delete('folder:'+oct.folder);await f.db.put('invoice:'+oct.uuid,{...oct,folder:nov.folder});
 const groups=await f.engine.handle('folders','GET').then(r=>r.json());assert.equal(groups.repair.created,1);
 const repaired=await f.db.get('invoice:'+oct.uuid);assert.notEqual(repaired.folder,nov.folder);assert.equal(repaired.receivedAt,oct.receivedAt);assert.equal(repaired.file.id,oct.file.id);assert.equal(repaired.revision,oct.revision);assert.equal(f.calls.length,calls);
 assert.equal(groups.folders.find(g=>g.month==='2026-10').pdfs,1);assert.equal(groups.folders.find(g=>g.month==='2026-11').pdfs,1);
 await f.db.delete('folder:'+repaired.folder);await f.db.put('invoice:'+oct.uuid,{...repaired,folder:null});
 await f.engine.repairFolders();assert((await f.db.get('invoice:'+oct.uuid)).folder);assert.equal(f.calls.length,calls);
});

test('Repair keeps unknown PDF collection dates unknown rather than substituting invoice discovery time',async()=>{
 const f=fixture(),file=await f.engine.saveFile('unknown-date','test.pdf',new TextEncoder().encode('%PDF-1.7')),uuid=remoteInvoice(1,'2026-10-27').uuid;
 const row={uuid,fatno:'UNKNOWN',tarih:'2026-10-27',file,folder:null,firstSeen:Date.parse('2026-11-01T06:00:00Z'),done:false,revision:5};await f.db.put('invoice:'+uuid,row);
 await f.engine.repairFolders();const saved=await f.db.get('invoice:'+uuid);assert.equal(saved.receivedDate,null);assert.equal(saved.firstSeen,row.firstSeen);assert.equal(saved.revision,5);
 const group=await f.db.get('folder:'+saved.folder);assert.deepEqual(group.receivedDates,[]);assert.equal(group.date,null);
});

test('Repair never resurrects deleted folders or their merged aliases, including after later arrivals',async()=>{
 const f=fixture(),date='2026-11-01',file=await f.engine.saveFile('kept','test.pdf',new TextEncoder().encode('%PDF-1.7'));
 const row={uuid:remoteInvoice(1,'2026-10-27').uuid,fatno:'TEST1',tarih:'2026-10-27',file,folder:'old',firstSeen:Date.parse(date+'T06:00:00Z'),revision:2,done:true};
 await f.db.put('folder:old',{id:'old',month:'2026-10',date});await f.db.put('folder:alias',{id:'alias',month:'2026-10',date,mergedInto:'old'});await f.db.put('invoice:'+row.uuid,row);
 await f.engine.handle('delete-folder','POST',{folder:'alias'});const deleted=await f.db.get('invoice:'+row.uuid);assert(deleted.deletedAt);assert.equal(deleted.file.id,file.id);
 await f.engine.repairFolders();assert.equal(await f.engine.resolveFolder('old'),null);assert.equal(await f.engine.resolveFolder('alias'),null);
 const uuid=remoteInvoice(2,'2026-10-28').uuid;await f.db.put('invoice:'+uuid,{...row,uuid,folder:null,deletedAt:null});await f.engine.repairFolders();
 const later=await f.db.get('invoice:'+uuid);assert.notEqual(later.folder,'old');assert.notEqual(later.folder,'alias');assert.deepEqual(await f.db.get('invoice:'+row.uuid),deleted);assert.equal(await f.engine.resolveFolder('alias'),null);
 await f.engine.repairFolders();assert.deepEqual(await f.db.get('invoice:'+row.uuid),deleted);
});

test('Merged monthly folders expose all PDF pages and clamp pages after records change',async()=>{
 const f=fixture(),file=await f.engine.saveFile('shared-test','test.pdf',new TextEncoder().encode('%PDF-1.7'));
 for(let i=0;i<205;i++){const uuid=remoteInvoice(i+1,'2026-10-27').uuid;await f.db.put('invoice:'+uuid,{uuid,fatno:'TEST'+String(i).padStart(4,'0'),tarih:'2026-10-27',unvan:'Synthetic',profile:'TEMELFATURA',tip:'SATIS',file,folder:i%2?'daily2':'daily1',firstSeen:i+1,revision:0});}
 for(const [id,date] of [['daily1','2026-11-01'],['daily2','2026-11-02']])await f.db.put('folder:'+id,{id,month:'2026-10',date});await f.engine.repairFolders();
 const ids=[];for(const offset of [0,100,200]){const page=await f.engine.invoicePage(new URLSearchParams({folder:'daily2',offset:String(offset)}));assert.equal(page.total,205);assert.equal(page.offset,offset);ids.push(...page.rows.map(r=>r.uuid));}
 assert.equal(new Set(ids).size,205);const last=await f.engine.invoicePage(new URLSearchParams({folder:'daily1',offset:'999999'}));assert.equal(last.offset,200);assert.equal(last.rows.length,5);
 for(const uuid of ids.slice(100))await f.db.put('invoice:'+uuid,{...await f.db.get('invoice:'+uuid),deletedAt:Date.now()});
 const reduced=await f.engine.invoicePage(new URLSearchParams({folder:'daily1',offset:'200'}));assert.equal(reduced.offset,0);assert.equal(reduced.rows.length,100);
});

test('Failed PDF fetches never become successful archives or new invoice success notifications',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;f.failPdf();
 try{await f.engine.start();await drain(f.engine,f.db);const summary=await f.engine.summary();assert.equal(summary.counts.pdfs,0);assert.equal(summary.counts.errors,2);assert(summary.status.error);assert.equal(summary.status.lastSuccess,null);assert.equal(summary.checkHistory.length,1);assert.equal(summary.checkHistory[0].success,false);assert.equal(f.events.filter(e=>e.kind==='invoices').length,0);assert.equal(f.events.filter(e=>e.kind==='error').length,1);}finally{globalThis.fetch=original;}
});
test('Initial processed-number import is company-local and does not require recurring Excel uploads',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{await f.engine.handle('baseline','POST',{numbers:[' '+remoteInvoice(1,'2026-10-27').documentNo+' ' ]});await f.engine.start();await drain(f.engine,f.db);assert.equal((await f.engine.summary()).counts.done,1);assert.equal((await f.engine.summary()).counts.fresh,1);}finally{globalThis.fetch=original;}
});
test('Clear all empties every invoice and archive, retains company setup and marks, then permits immediate reacquisition',async()=>{
 const f=fixture(),other=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  const a=remoteInvoice(1,'2026-10-27'),b=remoteInvoice(2,'2026-11-01'),rejected={...remoteInvoice(3,'2026-10-31'),invoiceStatus:'REJECTED'};f.setRemote([a,b,rejected]);
  await f.engine.handle('baseline','POST',{numbers:[a.documentNo]});await f.engine.start(true);await drain(f.engine,f.db);
  let records=await f.engine.all();const first=records.find(r=>r.uuid===a.uuid),second=records.find(r=>r.uuid===b.uuid);
  await f.engine.handle('mark','POST',{items:[{uuid:first.uuid,revision:first.revision}],done:false});await f.engine.handle('mark','POST',{items:[{uuid:second.uuid,revision:second.revision}],done:true});
  const folder=(await f.engine.handle('folders','GET').then(r=>r.json())).folders[0];await f.engine.handle('excel','POST',{folder:folder.id});
  await f.db.put('automation:company',company.id);await f.db.put('push:device:synthetic',{id:'keep'});await other.db.put('invoice:other',{uuid:'other',tarih:'2026-11-01'});
  const before=await f.engine.summary();assert.equal(before.counts.rejected,1);assert.equal(before.monthly['2026-10'].rejected,1);assert.equal(before.monthly['2026-11'].done,1);
  await assert.rejects(()=>f.engine.handle('clear-all','POST',{}),e=>e.status===400);assert.equal((await f.engine.all()).length,3);
  await f.engine.handle('clear-all','POST',{confirm:true});
  const empty=await f.engine.summary();assert.equal(empty.counts.total,0);assert.equal(empty.counts.folders,0);assert.equal(empty.bytes,0);assert.deepEqual(empty.monthly,{});assert(!empty.running);assert.equal(empty.settings.enabled,true);assert.equal(empty.period.startMonth,'2026-10');
  assert.equal((await f.db.list({prefix:'blob:'})).size,0);assert.equal((await f.db.list({prefix:'invoice:'})).size,0);assert.equal((await f.db.list({prefix:'folder:'})).size,0);assert.equal((await f.db.list({prefix:'month-revision:'})).size,0);assert.equal((await f.db.list({prefix:'active-folder:'})).size,0);
  assert.equal(await f.db.get('automation:company'),company.id);assert(await f.db.get('push:device:synthetic'));assert(await other.db.get('invoice:other'));
  await f.engine.queueTypeRefresh(records.map(r=>({...r,profile:undefined})));assert.equal(await f.db.get('job'),undefined,'A stale summary cannot queue an old metadata job after clearing');
  await assert.rejects(()=>f.engine.handle('pdf','GET',{},new URLSearchParams({id:a.uuid})),e=>e.status===404);await assert.rejects(()=>f.engine.handle('export','GET',{},new URLSearchParams({folder:folder.id})),e=>e.status===404);
  await f.engine.start(true);await drain(f.engine,f.db);records=await f.engine.all();assert.equal(records.length,3);assert.equal(records.find(r=>r.uuid===a.uuid).done,false);assert.equal(records.find(r=>r.uuid===b.uuid).done,true);
  assert.equal(records.filter(r=>r.file).length,2);assert.equal((await f.engine.handle('invoices','GET',{},new URLSearchParams({status:'done'})).then(r=>r.json())).total,1);assert.equal((await f.engine.handle('invoices','GET',{},new URLSearchParams({status:'rejected'})).then(r=>r.json())).total,1);
  assert((await f.engine.handle('folders','GET',{},new URLSearchParams({month:'2026-10'})).then(r=>r.json())).folders.every(g=>g.month==='2026-10'));assert.equal((await f.engine.handle('folders','GET',{},new URLSearchParams({month:'2026-01'})).then(r=>r.json())).folders.length,0);
 }finally{globalThis.fetch=original;}
});
for(const phase of ['list','pdf','metadata'])test('Clearing while '+phase+' is in flight cannot resurrect records or overwrite a new run',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  if(phase==='metadata'){await f.engine.start(true);await drain(f.engine,f.db);for(const row of await f.engine.all()){const {profile,...legacy}=row;await f.db.put('invoice:'+row.uuid,legacy);}await f.engine.summary();}
  else{await f.engine.start(true);if(phase==='pdf'){await f.engine.advance();await f.engine.advance();assert.equal((await f.db.get('job')).phase,'pdf');}}
  let unblock,started;const waiting=new Promise(r=>started=r),gate=new Promise(r=>unblock=r);let blocked=false;
  globalThis.fetch=async(url,options)=>{if(!blocked&&(phase==='pdf'?url.endsWith('/pdf'):url.includes('/inbox?'))){blocked=true;started();await gate;}return f.fetcher(url,options);};
  const pending=f.engine.advance();await waiting;await f.engine.handle('clear-all','POST',{confirm:true});const clearedAt=(await f.engine.status()).clearedAt;
  let newJob;if(phase==='list'){await f.engine.start(true);newJob=await f.db.get('job');assert.equal(newJob.generation,1);}
  unblock();await pending;assert.equal((await f.engine.all()).length,0);assert.equal((await f.db.list({prefix:'blob:'})).size,0);assert.equal((await f.engine.status()).clearedAt,clearedAt);assert.equal((await f.engine.status()).error,null);
  if(newJob){assert.equal((await f.db.get('job')).id,newJob.id);globalThis.fetch=f.fetcher;await drain(f.engine,f.db);assert.equal((await f.engine.summary()).counts.pdfs,2);}else assert.equal(await f.db.get('job'),undefined);
 }finally{globalThis.fetch=original;}
});
test('Legacy invoice scenarios refresh without downloads, new invoices, notifications or changes to accounting marks',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await f.engine.start();await drain(f.engine,f.db);
  const row=(await f.engine.all())[0];await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision}],done:true});
  const folder=(await f.engine.handle('folders','GET').then(r=>r.json())).folders.find(g=>g.month==='2026-10');await f.engine.handle('excel','POST',{folder:folder.id});
  const before=await f.engine.all(),status=await f.engine.status(),used=await f.db.get('totalBytes'),pdfs=f.calls.filter(c=>c.url.endsWith('/pdf')).length,events=f.events.length;
  for(const r of before){const {profile,...legacy}=r;await f.db.put('invoice:'+r.uuid,legacy);}
  await f.db.put('settings',{...await f.engine.settings(),enabled:false});
  f.setRemote([{...remoteInvoice(1,'2026-10-27'),profile:'TICARIFATURA'},remoteInvoice(2,'2026-11-01'),remoteInvoice(3,'2026-11-01')]);
  const summary=await f.engine.summary();assert(summary.updatingTypes);assert(summary.running);
  await drain(f.engine,f.db);
  const after=await f.engine.all();assert.equal(after.length,before.length);assert.equal(f.events.length,events);assert.equal(f.calls.filter(c=>c.url.endsWith('/pdf')).length,pdfs);assert.equal(await f.db.get('totalBytes'),[...f.db.data].filter(([k])=>k.startsWith('blob:')).reduce((n,[,v])=>n+v.length,0));
  for(const r of after){const old=before.find(x=>x.uuid===r.uuid);assert.deepEqual({...r,profile:old.profile},old);}
  const displayed=(await f.engine.handle('invoices','GET').then(r=>r.json())).rows;assert(displayed.some(r=>r.tipLabel==='Ticari - Satış'));assert(displayed.some(r=>r.tipLabel==='Temel - Satış'));
  assert.equal((await f.engine.status()).lastSuccess,status.lastSuccess);assert.equal((await f.engine.status()).lastAttempt,status.lastAttempt);assert.equal((await f.engine.settings()).enabled,false);assert.equal((await f.engine.summary()).updatingTypes,false);
  assert.equal((await f.engine.handle('folders','GET').then(r=>r.json())).folders.find(g=>g.id===folder.id).excel.current,true);
  await f.engine.handle('excel','POST',{folder:folder.id});const excel=await f.engine.handle('export','GET',{},new URLSearchParams({folder:folder.id,excel:'1'}));assert(strFromU8(unzipSync(new Uint8Array(await excel.arrayBuffer()))['xl/worksheets/sheet1.xml']).includes('Ticari - Satış'));
 }finally{globalThis.fetch=original;}
});
test('A failed scenario refresh leaves scan success and invoice files intact and sends no invoice alert',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await f.engine.start();await drain(f.engine,f.db);const before=await f.engine.all(),status=await f.engine.status(),events=f.events.length;
  for(const r of before){const {profile,...legacy}=r;await f.db.put('invoice:'+r.uuid,legacy);}
  f.failList();await f.engine.summary();await drain(f.engine,f.db);
  assert.equal((await f.engine.status()).lastSuccess,status.lastSuccess);assert.equal((await f.engine.status()).error,status.error);assert((await f.engine.status()).typeRefreshError);assert.equal(f.events.length,events);
  assert.deepEqual((await f.engine.all()).map(r=>r.file),before.map(r=>r.file));assert.equal((await f.engine.summary()).updatingTypes,false);
 }finally{globalThis.fetch=original;}
});
test('New means first discovery in the latest monthly batch; repeats, baseline, old dates and other months stay distinct',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 const processed=remoteInvoice(1,'2026-10-27'),old=remoteInvoice(2,'2026-10-01'),oct=remoteInvoice(3,'2026-10-28'),nov=remoteInvoice(4,'2026-11-01'),later=remoteInvoice(5,'2026-10-30');
 const load=async status=>(await f.engine.handle('invoices','GET',{},new URLSearchParams(status?{status}:{}))).json();
 const sheet=async month=>{const r=await f.engine.handle('month-excel','GET',{},new URLSearchParams({month}));return strFromU8(unzipSync(new Uint8Array(await r.arrayBuffer()))['xl/worksheets/sheet1.xml']);};
 const statusRow=(xml,no)=>xml.match(/<row\b[^>]*>.*?<\/row>/g).find(row=>row.includes(no));
 try{
  await f.engine.handle('baseline','POST',{numbers:[processed.documentNo]});f.setRemote([processed,old,oct,nov]);await f.engine.start();await drain(f.engine,f.db);
  assert.equal((await load()).total,4);assert.equal((await load('new')).total,2);assert.equal((await load('done')).total,1);assert.equal((await load('waiting')).total,1);assert(f.calls.some(c=>c.body?.[0]?.id===old.id));
  const firstOct=await sheet('2026-10'),firstNov=await sheet('2026-11');assert(statusRow(firstOct,processed.documentNo).includes('İŞLENDİ'));assert(statusRow(firstOct,oct.documentNo).includes('YENİ GELEN'));assert(!firstOct.includes(nov.documentNo));assert(firstNov.includes(nov.documentNo)&&!firstNov.includes(oct.documentNo));
  const events=f.events.length,firstFile=(await f.db.get('monthly-excel:2026-10')).file.id;f.advanceTime();await f.engine.start();await drain(f.engine,f.db);
  assert.equal(f.events.length,events+1);assert.equal(f.events.at(-1).pending,3);assert.equal((await load('new')).total,2);assert.equal((await f.db.get('monthly-excel:2026-10')).file.id,firstFile,'An unchanged check does not churn Excel or demote new arrivals');
  f.setRemote([processed,old,oct,nov,later]);f.advanceTime();await f.engine.start();await drain(f.engine,f.db);
  const rows=(await load()).rows;assert.equal(rows.find(r=>r.fatno===oct.documentNo).state,'waiting');assert.equal(rows.find(r=>r.fatno===later.documentNo).state,'new');assert.equal(rows.find(r=>r.fatno===nov.documentNo).state,'new','November arrivals do not get moved into October');assert.equal(rows.find(r=>r.fatno===processed.documentNo).state,'done');
  const nextOct=await sheet('2026-10');assert(statusRow(nextOct,oct.documentNo).includes('BEKLENİYOR'));assert(statusRow(nextOct,later.documentNo).includes('YENİ GELEN'));assert(statusRow(nextOct,processed.documentNo).includes('İŞLENDİ'));assert.equal(f.events.length,events+2);assert.equal(f.events.at(-1).count,4);
  const beforeUndo=(await load()).rows.find(r=>r.fatno===processed.documentNo);await f.engine.handle('mark','POST',{items:[{uuid:beforeUndo.uuid,revision:beforeUndo.revision}],done:false});assert.equal((await load()).rows.find(r=>r.uuid===beforeUndo.uuid).state,'waiting','Undoing an old processed invoice never calls it newly arrived');
  f.advanceTime(11*24);assert.equal((await f.engine.summary()).counts.fresh,0);assert((await sheet('2026-10')).includes('BEKLENİYOR'));
 }finally{globalThis.fetch=original;}
});
test('Legacy October invoices retain completion and outstanding ones remain in the notification total',async()=>{
 const f=fixture(),at=Date.parse('2026-10-31T06:00:00Z'),old=remoteInvoice(1,'2026-10-01'),done=remoteInvoice(2,'2026-10-01');
 await f.db.put('baseline:'+createHash('sha256').update(done.documentNo).digest('hex'),{at});
 for(const source of [old,done])await f.db.put('invoice:'+source.uuid,{uuid:source.uuid,fatno:source.documentNo,tarih:source.issueDate,unvan:'Synthetic',tip:'SATIS',profile:'TEMELFATURA',tutar:100,birim:'TRY',yanit:'Kanunen kabul',firstSeen:at,done:false,revision:3});
 const summary=await f.engine.summary();assert.equal(summary.counts.fresh,0);assert.equal(summary.counts.waiting,1);assert.equal(summary.counts.done,1);assert.equal(f.events.length,0);
 const rows=(await f.engine.handle('invoices','GET').then(r=>r.json())).rows;assert.equal(rows.find(r=>r.fatno===old.documentNo).state,'waiting');assert.equal(rows.find(r=>r.fatno===done.documentNo).state,'done');assert(rows.every(r=>r.published));
 await f.engine.clearAll();const original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{f.setRemote([remoteInvoice(1,'2026-10-01'),remoteInvoice(2,'2026-10-01')]);await f.engine.start(true);await drain(f.engine,f.db);assert.equal((await f.engine.summary()).counts.total,2,'The full October period remains eligible through November 15');assert.equal(f.events.at(-1).pending,1);}finally{globalThis.fetch=original;}
});
test('A confirmed reset reacquires recent invoices and announces them again for phone verification',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{await f.engine.start();await drain(f.engine,f.db);const events=f.events.length;await f.engine.clearAll();await f.engine.start(true);await drain(f.engine,f.db);const summary=await f.engine.summary();assert.equal(summary.counts.fresh,2);assert.equal(summary.counts.waiting,0);assert.equal(summary.counts.pdfs,2);assert.equal(f.events.length,events+1);assert.equal(f.events.at(-1).title,'Pusula · 2 Yeni Gelen');assert.equal(f.events.at(-1).body,'Yeni Gelen: Ekim 1 Adet · Kasım 1 Adet\nSon kontrol: 01/11 09:00');assert((await f.db.list({prefix:'monthly-excel:'})).size===2);}finally{globalThis.fetch=original;}
});
for(const action of ['clear','mark'])test('A stale monthly Excel snapshot cannot overwrite '+action+' while generation is in flight',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await f.engine.start();await drain(f.engine,f.db);const row=(await f.engine.all()).find(r=>r.tarih.startsWith('2026-10')),revisionKey='month-revision:2026-10';await f.db.put(revisionKey,(await f.db.get(revisionKey))+1);
  const get=f.db.get;let unblock,started,blocked=false;const gate=new Promise(r=>unblock=r),waiting=new Promise(r=>started=r);
  f.db.get=async key=>{if(!blocked&&key==='monthly-excel:2026-10'){blocked=true;started();await gate;}return get(key);};
  const pending=f.engine.refreshMonthlyExcels();await waiting;
  if(action==='clear')await f.engine.clearAll();else await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision}],done:true});
  unblock();await pending;f.db.get=get;
  if(action==='clear'){assert.equal((await f.db.list({prefix:'monthly-excel:'})).size,0);assert.equal((await f.db.list({prefix:'blob:'})).size,0);assert.equal(await f.db.get('totalBytes'),0);}
  else{const result=await f.engine.handle('month-excel','GET',{},new URLSearchParams({month:'2026-10'})),xml=strFromU8(unzipSync(new Uint8Array(await result.arrayBuffer()))['xl/worksheets/sheet1.xml']);assert(xml.includes('İŞLENDİ'));assert(!xml.includes('YENİ GELEN'));assert.equal((await f.db.get('monthly-excel:2026-10')).revision,await f.db.get(revisionKey));}
 }finally{globalThis.fetch=original;}
});
test('Undoing a processed invoice after a later arrival batch restores waiting rather than reviving the earlier new batch',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  await f.engine.start();await drain(f.engine,f.db);let row=(await f.engine.all()).find(r=>r.tarih.startsWith('2026-10'));await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision}],done:true});
  f.setRemote([remoteInvoice(1,'2026-10-27'),remoteInvoice(2,'2026-11-01'),remoteInvoice(3,'2026-10-30')]);f.advanceTime();await f.engine.start();await drain(f.engine,f.db);
  row=(await f.engine.all()).find(r=>r.uuid===row.uuid);assert(row.done);assert.equal(row.arrivalState,'waiting');await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision}],done:false});
  const display=(await f.engine.handle('invoices','GET').then(r=>r.json())).rows.find(r=>r.uuid===row.uuid);assert.equal(display.state,'waiting');assert.equal((await f.engine.summary()).counts.fresh,2);
 }finally{globalThis.fetch=original;}
});
test('Document validation rejects foreign recipients, wrong identities, DTDs and non-PDF bytes',()=>{
 const row={fatno:'TEST',uuid:'11111111-2222-4333-8444-555555555555'},enc=s=>new TextEncoder().encode(s);
 assert.throws(()=>supplierFromXML(enc('<!DOCTYPE Invoice><Invoice/>'),row,identifier));
 assert.throws(()=>supplierFromXML(enc('<Invoice><ID>WRONG</ID></Invoice>'),row,identifier));
 assert.throws(()=>unwrapDocument(enc('not a pdf'),'pdf'));
 assert.equal(folderName('KİB Dijital Tek','2026-10','2026-11-01'),'KİB Dijital Tek Ekim 2026 Gelen E-Faturalar (01.11.2026)');
 const bytes=makeExcel('KİB Dijital Tek','2026-10','2026-11-01',[{fatno:'<test>',tarih:'2026-10-01',unvan:'Test & <script>',tip:'SATIS',tutar:123.5,birim:'TRY',yanit:'Yanıt gerekmiyor',done:false}]);
 assert(strFromU8(unzipSync(bytes)['xl/worksheets/sheet1.xml']).includes('31.10.2026 KİB DİJİTAL TEK GELEN E-FATURALAR'));
});
function subscription(){const client=createECDH('prime256v1');client.generateKeys();const auth=randomBytes(16);return {client,auth,value:{endpoint:'https://web.push.apple.com/synthetic',keys:{p256dh:client.getPublicKey().toString('base64url'),auth:auth.toString('base64url')}}};}
test('Push requests use real encrypted Web Push payloads and VAPID signatures without exposing private keys',async()=>{
 const db=storage(),keys=await vapidKeys(db),sub=subscription(),payload={id:'test-event',title:'Pusula · 4 yeni fatura',body:'PDF’ler hazır.',url:'/takip?company=PUSULA'};
 validateSubscription(sub.value);
 let request;
 assert.equal(await deliver(sub.value,payload,keys,'https://soyturkworks.com',async(url,options)=>{request={url,...options};return new Response('',{status:201});}),'sent');
 assert.equal(request.redirect,'manual');assert(!request.body.includes(Buffer.from('PDF’ler')));
 const decrypted=ece.decrypt(request.body,{version:'aes128gcm',privateKey:sub.client,authSecret:sub.auth});
 assert.deepEqual(JSON.parse(decrypted.toString()),payload);
 const token=request.headers.Authorization.match(/t=([^,]+)/)[1],parts=token.split('.'),publicBytes=Buffer.from(keys.publicKey,'base64url');
 const jwk={kty:'EC',crv:'P-256',x:publicBytes.subarray(1,33).toString('base64url'),y:publicBytes.subarray(33).toString('base64url')};
 assert(verify('sha256',Buffer.from(parts[0]+'.'+parts[1]),{key:createPublicKey({key:jwk,format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(parts[2],'base64url')));
 assert.throws(()=>validateSubscription({...sub.value,endpoint:'https://127.0.0.1/private'}));assert.throws(()=>validateSubscription({...sub.value,endpoint:'https://web.push.apple.com.attacker.invalid/test'}));
});
test('Push outbox deduplicates events and revokes expired or old-session subscriptions',async()=>{
 const db=storage(),sub=subscription();await db.put('push:device:one',{id:'one',subscription:sub.value,revision:'current'});
 const event={id:'event-one',company:'PUSULA',title:'Pusula',body:'Yeni fatura var',created:Date.now()};await enqueueNotification(db,event);await enqueueNotification(db,event);
 assert.equal((await db.list({prefix:'push:outbox:'})).size,1);
 await flushNotifications(db,'https://soyturkworks.com','current',async()=>new Response('',{status:410}));assert.equal((await db.list({prefix:'push:device:'})).size,0);assert.equal((await db.list({prefix:'push:outbox:'})).size,0);
 await db.put('push:device:two',{id:'two',subscription:sub.value,revision:'old'});await enqueueNotification(db,{...event,id:'event-two'});
 await flushNotifications(db,'https://soyturkworks.com','new',()=>assert.fail('Old session must not receive notifications'));
});

test('Notification preferences are company scoped, validated and stop both new and already queued messages',async()=>{
 const db=storage(),sub=subscription(),call=(method,company,preferences)=>pushAPI(db,'https://soyturkworks.com','preferences',method,{company,revision:'current',...(preferences?{preferences}:{})});
 await db.put('push:device:one',{id:'one',subscription:sub.value,revision:'current'});
 assert.deepEqual((await (await call('GET','PUSULA')).json()).preferences,{newInvoice:true,returns:true,period:true,error:true});
 await enqueueNotification(db,{id:'before-disable',company:'PUSULA',kind:'company-result',created:Date.now()});
 assert.equal((await (await call('POST','PUSULA',{newInvoice:false})).json()).preferences.newInvoice,false);
 assert.equal((await (await call('GET','COMED')).json()).preferences.newInvoice,true);
 await enqueueNotification(db,{id:'disabled',company:'PUSULA',kind:'company-result',created:Date.now()});
 await enqueueNotification(db,{id:'other-company',company:'COMED',kind:'company-result',created:Date.now()});
 await enqueueNotification(db,{id:'error-still-enabled',company:'PUSULA',kind:'error',created:Date.now()});
 assert.equal(await db.get('push:event:disabled'),undefined);let sent=0;
 await flushNotifications(db,'https://soyturkworks.com','current',async()=>{sent++;return new Response('',{status:201});});
 assert.equal(sent,1);assert.equal(await db.get('push:event:error-still-enabled'),undefined);assert.equal((await db.get('push:event:before-disable')).deliveries.one.status,'disabled');
 await call('POST','PUSULA',{newInvoice:true,returns:false,period:false,error:false});
 await enqueueNotification(db,{id:'disabled',company:'PUSULA',kind:'company-result',created:Date.now()});
 for(const [id,kind] of [['no-return','return'],['no-period','period'],['no-error','error']])await enqueueNotification(db,{id,company:'PUSULA',kind,created:Date.now()});
 assert.equal((await db.list({prefix:'push:outbox:'})).size,0);assert.equal(await db.get('push:event:disabled'),undefined);
 await assert.rejects(()=>call('POST','PUSULA',{newInvoice:'false'}),/geçersiz/);
 await assert.rejects(()=>call('POST','PUSULA',{unexpected:true}),/geçersiz/);
});

test('Notification history distinguishes provider acceptance and retries without sending device details in payload',async()=>{
 const db=storage(),sub=subscription();await db.put('push:device:one',{id:'one',subscription:sub.value,revision:'current'});
 await enqueueNotification(db,{id:'delivery-test',company:'PUSULA',kind:'return',title:'İade',created:Date.now()});
 assert.equal((await db.get('push:event:delivery-test')).deliveries.one.status,'queued');let payload;
 await flushNotifications(db,'https://soyturkworks.com','current',async(url,options)=>{payload=JSON.parse(ece.decrypt(options.body,{version:'aes128gcm',privateKey:sub.client,authSecret:sub.auth}).toString());return new Response('',{status:201});});
 assert.equal((await db.get('push:event:delivery-test')).deliveries.one.status,'accepted');assert.equal(payload.deliveries,undefined);
 await enqueueNotification(db,{id:'retry-test',company:'PUSULA',kind:'company-result',created:Date.now()});
 await flushNotifications(db,'https://soyturkworks.com','current',async()=>new Response('',{status:503}));
 assert.equal((await db.get('push:event:retry-test')).deliveries.one.status,'retrying');
});

test('New return and calendar-period events are emitted once without changing accounting status',async()=>{
 const f=fixture({date:'2026-11-01T06:00:00Z'}),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{
  const returned={...remoteInvoice(3,'2026-11-01'),invoiceType:'IADE'};f.setRemote([returned]);
  await f.engine.start(true);await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='return').length,1);
  const saved=(await f.engine.all()).find(r=>r.uuid===returned.uuid);assert.equal(saved.done,false);
  f.advanceTime();await f.engine.start(true);await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='return').length,1);
  f.advanceTime(30*24);await f.engine.start(true);await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='period').length,1);
  assert.equal((await f.engine.all()).find(r=>r.uuid===returned.uuid).done,false);
 }finally{globalThis.fetch=original;}
});

test('A later RET transition alerts once without inventing a second invoice',async()=>{
 const f=fixture(),original=globalThis.fetch;globalThis.fetch=f.fetcher;
 try{const invoice=remoteInvoice(10,'2026-11-01');f.setRemote([invoice]);await f.engine.start(true);await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='return').length,0);
  f.setRemote([{...invoice,invoiceStatus:'REJECTED'}]);f.advanceTime();await f.engine.start(true);await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='return').length,1);assert.equal((await f.engine.all()).length,1);assert.equal((await f.engine.all())[0].isRet,true);
  f.advanceTime();await f.engine.start(true);await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='return').length,1);
 }finally{globalThis.fetch=original;}
});

test('One global test notification verifies the phone without per-company setup or invented invoices',async()=>{
 const db=storage(),sub=subscription();await db.put('push:device:test-device',{id:'test-device',subscription:sub.value,revision:'current'});
 let payload;
 const response=await pushAPI(db,'https://soyturkworks.com','test','POST',{id:'test-device',company:'PUSULA',companyName:'Pusula',revision:'current'},async(url,options)=>{
  payload=JSON.parse(ece.decrypt(options.body,{version:'aes128gcm',privateKey:sub.client,authSecret:sub.auth}).toString());return new Response('',{status:201});
 });
 assert.equal(response.status,200);assert.equal(payload.title,'Bildirim Testi');assert(!payload.title.includes('Soyturk Works'));assert.equal(payload.kind,'test');assert(!/\d+ Fatura/.test(payload.title));assert.equal(payload.body,'Telefon Bağlantısı Hazır\nTüm Firmalar Tek Seferde Bağlandı');
});

test('One phone subscription automatically covers every company and one removal disables the device',async()=>{
 const db=storage(),sub=subscription(),call=(action,company,body={})=>pushAPI(db,'https://soyturkworks.com',action,action==='devices'?'GET':'POST',{...body,company,companyName:company,revision:'current'});
 const first=await (await call('subscribe','PUSULA',{subscription:sub.value})).json(),id=first.id;
 assert(first.accountWide);assert.equal((await (await call('devices','COMED')).json()).devices.length,1);
 const event={id:'scoped',company:'PUSULA',title:'Pusula',body:'PDF hazır',created:Date.now()};
 await enqueueNotification(db,event);assert.equal((await db.list({prefix:'push:outbox:'})).size,1);
 const removed=await (await call('unsubscribe','COMED',{id})).json();assert.equal(removed.remaining,0);
 assert.equal((await (await call('devices','PUSULA')).json()).devices.length,0);
 await flushNotifications(db,'https://soyturkworks.com','current',()=>assert.fail('Removed device must not receive queued events'));
});

test('Existing company-scoped subscriptions migrate to account-wide delivery without user action',async()=>{
 const db=storage(),sub=subscription(),id='a'.repeat(64);await db.put('push:device:'+id,{id,subscription:sub.value,revision:'current'});
 const devices=await (await pushAPI(db,'https://soyturkworks.com','devices','GET',{company:'KIB_DIJITAL',revision:'current'})).json();assert.equal(devices.devices.length,1);assert(devices.devices[0].accountWide);
 await enqueueNotification(db,{id:'legacy-global',company:'COMED',title:'Comed',body:'PDF hazır',created:Date.now()});assert.equal((await db.list({prefix:'push:outbox:'})).size,1);
});

test('Completing an in-flight push never recreates a device removed during delivery',async()=>{
 const db=storage(),sub=subscription(),id='b'.repeat(64);await db.put('push:device:'+id,{id,subscription:sub.value,revision:'current',companies:['PUSULA','COMED']});
 await enqueueNotification(db,{id:'in-flight',company:'COMED',title:'Comed',body:'PDF hazır',created:Date.now()});
 await flushNotifications(db,'https://soyturkworks.com','current',async()=>{
  await pushAPI(db,'https://soyturkworks.com','unsubscribe','POST',{id,company:'PUSULA',revision:'current'});
  return new Response('',{status:201});
 });
 assert.equal(await db.get('push:device:'+id),undefined);
});

test('Two-hour digest leads with company names and includes every company count',()=>{
 const event=digestNotification({id:'cycle-one',created:1,results:{PUSULA:{fresh:2,pending:4,monthly:[{month:'2026-10',count:4},{month:'2026-11',count:2}]},COMED:{fresh:1,pending:1,monthly:[{month:'2026-11',count:1}]}},companies:[{id:'PUSULA',name:'Pusula',connected:true,enabled:true},{id:'COMED',name:'Comed',connected:true,enabled:true},{id:'KIB',name:'Kendine İyi Bak',connected:false,enabled:true}]});
 assert.equal(event.title,'2 Firmada Yeni Fatura');assert.equal(event.company,'ALL');assert.equal(event.tag,'invoice-digest');assert.equal(event.count,3);assert.match(event.body,/Pusula — Ekim 4 · Kasım 2 Yeni Gelen/);assert.match(event.body,/Comed — Kasım 1 Yeni Gelen/);assert(!event.title.includes('Soyturk Works'));
 const single=digestNotification({id:'cycle-single',results:{KIB:{fresh:2,pending:10,monthly:[{month:'2026-10',count:23},{month:'2026-11',count:2}]}},companies:[{id:'KIB',name:'Kendine İyi Bak',connected:true,enabled:true}]});
 assert.equal(single.title,'Kendine İyi Bak');assert.equal(single.body,'Ekim · 23 Yeni Gelen\nKasım · 2 Yeni Gelen');
 const waiting=digestNotification({id:'cycle-two',companies:[{id:'PUSULA',name:'Pusula',connected:true,enabled:true}],results:{}});assert.equal(waiting.title,'Tüm Firmalar · Kontrol Sürüyor');assert.match(waiting.body,/Pusula · Kontrol Sürüyor/);
});

test('Manual and scheduled cycles share an active scan and both get results, including zero-new follow-up',async t=>{
 const f=fixture(),first='a'.repeat(64),second='b'.repeat(64);
 t.mock.method(globalThis,'fetch',f.fetcher);
 await f.engine.start(false,first);await f.engine.advance();
 await f.engine.start(true,second);await drain(f.engine,f.db);
 const results=f.events.filter(e=>e.kind==='cycle-result');assert.equal(results.length,2);assert.deepEqual(new Set(results.map(e=>e.cycleId)),new Set([first,second]));
 assert(results.every(e=>e.allMonthly.length===2));
 assert.equal((await f.engine.start(true,'c'.repeat(64))).reason,'recent');
});

test('Push retries remain durable after five failures and delayed outbox items cannot starve a ready company',async()=>{
 const db=storage(),sub=subscription();await db.put('push:device:one',{id:'one',subscription:sub.value,revision:'current'});
 await enqueueNotification(db,{id:'zz-ready',company:'COMED',title:'Comed',body:'Gelen 2',created:Date.now()});
 for(let i=0;i<20;i++)await db.put('push:outbox:aa-delayed-'+i,{event:{created:Date.now()},device:'one',attempts:1,nextAttempt:Date.now()+60000});
 let attempts=0;for(let i=0;i<6;i++){
   const key='push:outbox:zz-ready:one',item=await db.get(key);assert(item);await db.put(key,{...item,nextAttempt:0});
   await flushNotifications(db,'https://soyturkworks.com','current',async()=>{attempts++;return new Response('',{status:503});});
 }
 assert.equal(attempts,6);assert.equal((await db.get('push:outbox:zz-ready:one')).attempts,6);
 const key='push:outbox:zz-ready:one';await db.put(key,{...await db.get(key),nextAttempt:0});
 await flushNotifications(db,'https://soyturkworks.com','current',async()=>new Response('',{status:201}));assert.equal(await db.get(key),undefined);
});

test('A company scenario backfill cannot silently skip a full invoice cycle or leave its cooldown behind',async t=>{
 const f=fixture();t.mock.method(globalThis,'fetch',f.fetcher);
 const previous='11111111-2222-4333-8444-555555555555';
 await f.db.put('job',{id:previous,metadataOnly:true,generation:0});
 await f.db.put('izibiz:scan:PUSULA',{run:previous,started:Date.parse('2026-11-01T06:00:00Z')});
 const result=await f.engine.start(false,'f'.repeat(64));assert(result.running);assert(!(await f.db.get('job')).metadataOnly);
 await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='cycle-result').length,1);assert.equal(f.events[0].fresh,2);
});

test('History selection is company scoped and deleting history preserves devices, queued sends and deduplication',async()=>{
 const db=storage();await db.put('push:device:one',{id:'one',revision:'current'});
 const event={id:'pusula-event',company:'PUSULA',created:Date.now(),title:'Test'};
 await enqueueNotification(db,event);await enqueueNotification(db,{...event,id:'comed-event',company:'COMED'});
 await assert.rejects(clearNotificationHistory(db,'PUSULA',{ids:['pusula-event','comed-event']}),{status:403});
 assert.equal((await notificationHistory(db,'PUSULA')).length,1);
 assert.equal((await clearNotificationHistory(db,'PUSULA',{ids:['pusula-event']})).deleted,1);
 assert.equal((await notificationHistory(db,'PUSULA')).length,0);assert.equal((await notificationHistory(db,'COMED')).length,1);
 await enqueueNotification(db,event);assert.equal((await notificationHistory(db,'PUSULA')).length,0);
 assert.equal((await db.list({prefix:'push:outbox:'})).size,2);assert(await db.get('push:device:one'));
 assert.equal((await clearNotificationHistory(db,'PUSULA',{all:true})).deleted,1);assert.equal((await notificationHistory(db,'COMED')).length,0);
 await enqueueNotification(db,{...event,id:'new-event'});assert.equal((await notificationHistory(db,'PUSULA')).length,1);
});

test('Excel export matches the bordered reference and fits every company title without changing invoice values',()=>{
 const names=['Pusula','Comed','Kendine İyi Bak','Dijital Garaj','KİB Dijital Tek'];
 const sizes=[];
 for(const name of names){
  const bytes=makeExcel(name,'2026-10','2026-11-03',[{fatno:'TEST20260000001',tarih:'2026-10-27',unvan:'Örnek Tedarikçi',profile:'TEMELFATURA',tip:'SATIS',tutar:123456.78,birim:'TRY',yanit:'Yanıt gerekmiyor',done:true}]);
  const files=unzipSync(bytes),sheet=strFromU8(files['xl/worksheets/sheet1.xml']),styles=strFromU8(files['xl/styles.xml']);
  const size=Number(styles.match(/<font><b\/><sz val="(\d+)"/)[1]);sizes.push(size);assert(size>=24&&size<=43);
  assert(sheet.includes(name.toLocaleUpperCase('tr-TR')));assert(sheet.includes('<mergeCell ref="A1:G1"/>'));
  for(const col of 'ABCDEFG')assert(sheet.includes('r="'+col+'1" s="1"'));
  assert.match(styles,/<left style="medium">/);assert.match(styles,/borderId="1"/);assert.match(styles,/horizontal="center" vertical="center" shrinkToFit="1"/);
  assert.match(styles,/FFBFE3D5/);assert.match(styles,/FFFF0066/);assert(sheet.includes('<v>123456.78</v>'));assert(sheet.includes('İŞLENDİ'));
 }
 assert.equal(sizes[0],43);assert(sizes[2]<sizes[0]);
 assert(excelTitleFontSize('ÇOK UZUN BİR FİRMA ÜNVANI '.repeat(4))<47);
});

test('Excel date range follows the selected month and the actual download date',()=>{
 assert.equal(excelTitle('Pusula','2026-11','2026-11-04'),'01.11.2026 - 04.11.2026 PUSULA GELEN E-FATURALAR (04.11.2026)');
 assert.equal(excelTitle('Pusula','2026-10','2026-11-04'),'01.10.2026 - 31.10.2026 PUSULA GELEN E-FATURALAR (04.11.2026)');
 assert.match(excelTitle('Comed','2028-02','2028-03-01'),/^01.02.2028 - 29.02.2028 COMED/);
 assert.match(excelTitle('Comed','2027-02','2027-03-01'),/^01.02.2027 - 28.02.2027 COMED/);
 assert.match(excelTitle('KİB Dijital Tek','2026-12','2027-01-02'),/^01.12.2026 - 31.12.2026 KİB DİJİTAL TEK/);
});

test('Excel replaces the processing column with Yanıt and colors USD/EUR separately',()=>{
 const rows=['TRY','USD','EUR','EURO'].map((birim,i)=>({fatno:'TEST'+i,tarih:'2026-11-01',unvan:'Synthetic',tutar:100+i,birim,done:true,yanit:'Yanıt gerekmiyor'}));
 const files=unzipSync(makeExcel('Pusula','2026-11','2026-11-04',rows)),xml=strFromU8(files['xl/worksheets/sheet1.xml']),styles=strFromU8(files['xl/styles.xml']);
 assert(!xml.includes('İşlem Durumu'));assert(!xml.includes('Yanıt gerekmiyor'));assert(!/<c r="H/.test(xml));
 assert.match(xml,/<c r="G3" s="4"[^>]*><is><t[^>]*>İŞLENDİ/);
 assert.match(xml,/<c r="F3" s="10"/);assert.match(xml,/<c r="F4" s="8"/);assert.match(xml,/<c r="F5" s="9"/);assert.match(xml,/<c r="F6" s="9"/);
 assert(styles.includes('FF0070C0'));assert(styles.includes('FF8B0000'));assert(!xml.includes('autoFilter'));
});

test('Excel preserves reference widths and typography, fitting only the merged company title',()=>{
 const row={fatno:'TEST2026000000001',tarih:'2026-11-01',unvan:'Örnek Firma',profile:'TEMELFATURA',tip:'SATIS',tutar:123456.78,birim:'TRY',done:true};
 const read=rows=>{const files=unzipSync(makeExcel('Kendine İyi Bak','2026-11','2026-11-05',rows));return {sheet:strFromU8(files['xl/worksheets/sheet1.xml']),styles:strFromU8(files['xl/styles.xml']),book:strFromU8(files['xl/workbook.xml'])};};
 const short=read([row]),long=read([row,{...row,unvan:'ULUSLARARASI TEKNOLOJİ VE DANIŞMANLIK HİZMETLERİ '.repeat(8)}]);
 assert.match(long.styles,/<cellXfs count="11"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"\/>/);
 assert.match(long.sheet,/<c r="A3" s="10"/);assert.match(long.sheet,/<dimension ref="A1:G4"/);assert.match(long.sheet,/zoomScale="100" zoomScaleNormal="100"/);
 assert(!long.sheet.includes('autoFilter'));assert(!long.sheet.includes('<c r="H'));assert(!/<col [^>]*style=/.test(long.sheet));assert(!/<row [^>]* s=/.test(long.sheet));
 assert(long.book.includes('!$A$1:$G$4'));assert.match(long.styles,/FFBFE3D5/);
 const widths=sheet=>[...sheet.matchAll(/<col [^>]*width="([\d.]+)"/g)].map(m=>Number(m[1]));
 const small=widths(short.sheet),large=widths(long.sheet);assert.deepEqual(large,small);assert.deepEqual(large,[31.28515625,18.42578125,142.85546875,22.28515625,29.42578125,15.42578125,24.28515625]);
 const height=(xml,n)=>Number(xml.match(new RegExp('<row r="'+n+'" ht="([\\d.]+)"'))[1]);assert.equal(height(long.sheet,1),54);assert.equal(height(long.sheet,2),43.5);assert.equal(height(long.sheet,3),26.25);assert.equal(height(long.sheet,4),26.25);
 assert.match(long.styles,/<font><b\/><sz val="25"/);assert.match(long.styles,/<font><sz val="20"/);assert.match(long.styles,/<font><sz val="14"/);assert.match(long.styles,/<font><b\/><sz val="14"/);
 assert(long.sheet.includes('ULUSLARARASI TEKNOLOJİ VE DANIŞMANLIK HİZMETLERİ '.repeat(8)));
});

test('Unchanged Excel and ZIP downloads roll the date at Istanbul midnight without altering invoices',async t=>{
 const f=fixture({date:'2026-11-03T20:30:00Z'});t.mock.method(globalThis,'fetch',f.fetcher);await f.engine.start();await drain(f.engine,f.db);
 const key='monthly-excel:2026-10',old=await f.db.get(key),rows=await f.engine.all();assert.equal(old.date,'2026-11-03');f.advanceTime(1);
 const response=await f.engine.handle('month-excel','GET',{},new URLSearchParams({month:'2026-10'}));
 assert(decodeURIComponent(response.headers.get('Content-Disposition')).includes('(04.11.2026)'));
 const xml=strFromU8(unzipSync(new Uint8Array(await response.arrayBuffer()))['xl/worksheets/sheet1.xml']);assert(xml.includes('31.10.2026 PUSULA GELEN E-FATURALAR (04.11.2026)'));
 const current=await f.db.get(key);assert.notEqual(current.file.id,old.file.id);assert.equal(current.date,'2026-11-04');assert.deepEqual(await f.engine.all(),rows);
 await f.engine.refreshMonthlyExcels();assert.equal((await f.db.get(key)).file.id,current.file.id);
 f.advanceTime(24);const folder=[...(await f.db.list({prefix:'folder:'})).values()].find(g=>g.month==='2026-10');
 const zip=await f.engine.handle('export','GET',{},new URLSearchParams({folder:folder.id}));const entries=unzipSync(new Uint8Array(await zip.arrayBuffer()));
 assert(Object.keys(entries).some(name=>name.endsWith('(05.11.2026).xlsx')));assert.equal((await f.db.get(key)).date,'2026-11-05');
});

test('PDF download preserves the original document and mobile inline viewing',async t=>{
 const f=fixture();t.mock.method(globalThis,'fetch',f.fetcher);await f.engine.start();await drain(f.engine,f.db);const row=(await f.engine.all()).find(r=>r.file);
 const inline=await f.engine.handle('pdf','GET',{},new URLSearchParams({id:row.uuid}));const download=await f.engine.handle('pdf','GET',{},new URLSearchParams({id:row.uuid,download:'1'}));
 assert.match(inline.headers.get('Content-Disposition'),/^inline;/);assert.match(download.headers.get('Content-Disposition'),/^attachment;/);assert.equal(download.headers.get('Content-Type'),'application/pdf');assert.equal(await download.text(),await inline.text());
});

test('Existing monthly Excel downloads regenerate the template once without changing invoice records',async t=>{
 const f=fixture();t.mock.method(globalThis,'fetch',f.fetcher);await f.engine.start();await drain(f.engine,f.db);
 const key='monthly-excel:2026-10',old=await f.db.get(key),rows=await f.engine.all();
 await f.db.put(key,{...old,templateVersion:1});
 const response=await f.engine.handle('month-excel','GET',{},new URLSearchParams({month:'2026-10'}));assert.equal(response.status,200);
 const current=await f.db.get(key);assert.equal(current.templateVersion,EXCEL_TEMPLATE_VERSION);assert.notEqual(current.file.id,old.file.id);assert.deepEqual(await f.engine.all(),rows);
 await f.engine.refreshMonthlyExcels();assert.equal((await f.db.get(key)).file.id,current.file.id);
});

test('An old outstanding invoice remains in instant status after closing, disappears on processing and returns on undo',async t=>{
 const f=fixture({date:'2026-11-15T06:00:00Z'});t.mock.method(globalThis,'fetch',f.fetcher);
 f.setRemote([remoteInvoice(1,'2026-10-01'),remoteInvoice(2,'2026-11-01')]);await f.engine.start();await drain(f.engine,f.db);
 assert.equal((await f.engine.notificationSummary()).pending,2);
 f.advanceTime(24);let summary=await f.engine.notificationSummary();assert.equal(summary.monthly.length,2);assert.deepEqual(summary.olderMonthly,[]);assert.equal(summary.pending,2);
 let row=(await f.engine.all()).find(r=>r.tarih==='2026-10-01');
 await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision}],done:true});summary=await f.engine.notificationSummary();assert.equal(summary.pending,1);assert.deepEqual(summary.olderMonthly,[]);
 row=await f.db.get('invoice:'+row.uuid);await f.engine.handle('mark','POST',{items:[{uuid:row.uuid,revision:row.revision}],done:false});assert.equal((await f.engine.notificationSummary()).pending,2);
 f.advanceTime(15*24);summary=await f.engine.notificationSummary();assert.deepEqual(summary.monthly,[{month:'2026-11',count:1},{month:'2026-12',count:0}]);assert.deepEqual(summary.olderMonthly,[]);assert.equal(summary.pending,1);
 assert.equal(trackingPeriod('2026-11-15','2026-10').from,'2026-10-01');assert.equal(trackingPeriod('2026-11-18','2026-10').from,'2026-11-01');
});

test('One global subscription gets all five firms, and provider acceptance or retry is retained per firm',async()=>{
 const db=storage(),sub=subscription();await db.put('push:device:one',{id:'one',subscription:sub.value,revision:'current'});
 // Match Durable Object transaction isolation for concurrent provider replies.
 const transact=db.transaction;let queue=Promise.resolve();
 db.transaction=fn=>{const run=queue.then(()=>transact(fn));queue=run.catch(()=>{});return run;};
 for(const company of ['PUSULA','COMED','KIB','DIJITAL_GARAJ','KIB_DIJITAL'])await enqueueNotification(db,{id:company,company,title:company,body:'İşlenmemiş 1',created:Date.now(),tag:'cycle-1-'+company});
 let n=0;await flushNotifications(db,'https://soyturkworks.com','current',async()=>{n++;return new Response('',{status:201});});assert.equal(n,5);
 let device=await db.get('push:device:one');assert.equal(Object.keys(device.deliveries).length,5);assert(Object.values(device.deliveries).every(d=>d.status==='sent'));
 await enqueueNotification(db,{id:'COMED-next',company:'COMED',title:'Comed',body:'İşlenmemiş 1',created:Date.now(),tag:'cycle-2-COMED'});
 await flushNotifications(db,'https://soyturkworks.com','current',async()=>new Response('',{status:503}));device=await db.get('push:device:one');assert.equal(device.deliveries.COMED.status,'retrying');assert.equal(device.deliveries.COMED.httpStatus,503);assert.equal(device.deliveries.PUSULA.status,'sent');
});


test('A later company push retains other company notifications in the same cycle',async()=>{
 const db=storage(),cycleId='cycle-test',ids=['PUSULA','COMED','KIB','DIJITAL_GARAJ','KIB_DIJITAL'],created=Date.now();
 for(const company of ids)await enqueueNotification(db,{id:company,company,cycleId,kind:'company-result',title:company+' - 2',body:'Ekim 1 Adet - Kasim 1 Adet',tag:'check-'+company,url:'/workspace/'+company+'/takip/',created});
 const event=await db.get('push:event:KIB'),merged=await includeCycleNotifications(db,event);
 assert.equal(merged.title,event.title);assert.equal(merged.batch.length,4);assert.deepEqual(new Set([merged.title,...merged.batch.map(x=>x.title)]),new Set(ids.map(x=>x+' - 2')));assert(Buffer.byteLength(JSON.stringify(merged))<=3000);
 await db.put('push:preferences:COMED',{newInvoice:false});const filtered=await includeCycleNotifications(db,event);assert(!filtered.batch.some(x=>x.title.startsWith('COMED')));
});


test('Scheduled checks carry previously recorded October returns into the later monthly summary',async t=>{
 const f=fixture({date:'2026-11-01T06:00:00Z'});t.mock.method(globalThis,'fetch',f.fetcher);
 const invoice={...remoteInvoice(42,'2026-10-20'),invoiceType:'IADE'};f.setRemote([invoice]);
 await f.engine.start(true);await drain(f.engine,f.db);assert.equal(f.events.filter(e=>e.kind==='return').length,1);
 f.advanceTime(40*24);await f.engine.start(false,'a'.repeat(64));await drain(f.engine,f.db);
 const result=f.events.filter(e=>e.kind==='cycle-result').at(-1);assert.deepEqual(result.returnMonthly,[{month:'2026-10',count:1}]);assert.equal(f.events.filter(e=>e.kind==='return').length,1);
 const summary=await f.engine.notificationSummary();assert.deepEqual(summary.returnMonthly,[{month:'2026-10',count:1}]);
});
