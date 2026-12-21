import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {telegramSetup,enqueueTelegram,flushTelegram} from '../server/telegram.mjs';
import {enqueueNotification,flushNotifications} from '../server/push.mjs';

function storage(){
 const values=new Map(),db={get:async k=>structuredClone(values.get(k)),put:async(k,v)=>values.set(k,structuredClone(v)),delete:async keys=>{for(const k of [keys].flat())values.delete(k);},list:async({prefix=''})=>new Map([...values].filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k,structuredClone(v)])),transaction:async fn=>fn(db)};return db;
}
test('Telegram connects only after the private start code and queues the existing company and invoice count',async()=>{
 const db=storage(),key=randomBytes(32).toString('base64url'),token='123456789:'+ 'a'.repeat(35),calls=[];let updates=[];
 const fetcher=async(url,options)=>{const method=url.split('/').at(-1),body=JSON.parse(options.body);calls.push({method,body});return Response.json({ok:true,result:method==='getMe'?{is_bot:true,username:'soyturk_test_bot'}:method==='getUpdates'?updates:{message_id:1}});};
 const started=await telegramSetup(db,key,'begin',{token},1,fetcher),code=new URL(started.link).searchParams.get('start');
 assert(!JSON.stringify(await db.get('telegram:pending')).includes(token));
 updates=[{message:{chat:{id:17,type:'group'},text:'/start '+code}},{message:{chat:{id:18,type:'private'},text:'/start wrong'}}];
 await assert.rejects(()=>telegramSetup(db,key,'finish',{},1,fetcher));
 updates.push({message:{chat:{id:19,type:'private'},text:'/start '+code}});await telegramSetup(db,key,'finish',{},1,fetcher);
 const status=await telegramSetup(db,key,'status',{},1,fetcher);assert.equal(status.connected,true);assert(!JSON.stringify(status).includes(token));
 await enqueueNotification(db,{id:'cycle-one',company:'PUSULA',title:'Pusula · 3 Yeni Gelen',body:'Aralık 3 Adet',kind:'company-result',created:Date.now()});
 await enqueueNotification(db,{id:'cycle-one',company:'PUSULA',title:'Pusula · 3 Yeni Gelen',body:'Aralık 3 Adet',kind:'company-result',created:Date.now()});
 assert.equal((await db.list({prefix:'telegram:outbox:'})).size,1);await flushTelegram(db,key,1,fetcher);
 const sent=calls.filter(c=>c.method==='sendMessage');assert.equal(sent.length,1);assert.equal(sent[0].body.chat_id,19);assert.match(sent[0].body.text,/Pusula/);assert.match(sent[0].body.text,/3 Adet/);
 assert.equal((await db.list({prefix:'telegram:outbox:'})).size,0);
 await telegramSetup(db,key,'disconnect',{},1,fetcher);await enqueueTelegram(db,{id:'later',kind:'status'});assert.equal((await db.list({prefix:'telegram:outbox:'})).size,0);
});
test('Telegram failures retain the notification for retry without exposing credentials',async()=>{
 const db=storage(),key=randomBytes(32).toString('base64url'),token='123456789:'+ 'b'.repeat(35);let start;
 const ok=async(url)=>{const method=url.split('/').at(-1);return Response.json({ok:true,result:method==='getMe'?{is_bot:true,username:'fixture_test_bot'}:method==='getUpdates'?[{message:{chat:{id:5,type:'private'},text:'/start '+start}}]:{}});};
 const pending=await telegramSetup(db,key,'begin',{token},1,ok);start=new URL(pending.link).searchParams.get('start');await telegramSetup(db,key,'finish',{},1,ok);
 await enqueueTelegram(db,{id:'event',title:'Firma',body:'2 Adet',kind:'status',created:Date.now()});await flushTelegram(db,key,1,async()=>{throw Error(token);});
 const queued=await db.get('telegram:outbox:event');assert.equal(queued.attempts,1);assert(!JSON.stringify(queued).includes(token));
});


test('Telegram sends the separate return and rejection text for the company',async()=>{
 const db=storage(),key=randomBytes(32).toString('base64url'),token='123456789:'+ 'c'.repeat(35);let start,sent;
 const fetcher=async(url,options)=>{const method=url.split('/').at(-1);if(method==='sendMessage')sent=JSON.parse(options.body).text;return Response.json({ok:true,result:method==='getMe'?{is_bot:true,username:'fixture_test_bot'}:method==='getUpdates'?[{message:{chat:{id:5,type:'private'},text:'/start '+start}}]:{}});};
 const pending=await telegramSetup(db,key,'begin',{token},1,fetcher);start=new URL(pending.link).searchParams.get('start');await telegramSetup(db,key,'finish',{},1,fetcher);
 await enqueueNotification(db,{id:'returns',company:'PUSULA',kind:'return',title:'Pusula \u00b7 \u0130ade / RET',body:'2 Adet',telegramText:'Pusula\n\u{1F7E3} \u0130ADE: 1 Adet\n\u{1F534} RET: 1 Adet',created:Date.now()});await flushTelegram(db,key,1,fetcher);
 assert.equal(sent,'Pusula\n\u{1F7E3} \u0130ADE: 1 Adet\n\u{1F534} RET: 1 Adet');
});


test('Telegram connection stops old browser push and discards pending browser deliveries',async()=>{
 const db=storage();await db.put('telegram:config',{revision:1});await db.put('push:device:old',{id:'old',revision:1});await db.put('push:outbox:old:old',{event:{id:'old'},device:'old'});
 await enqueueNotification(db,{id:'new',company:'PUSULA',kind:'company-result',title:'Pusula',body:'1 Adet',created:Date.now()});
 assert(await db.get('telegram:outbox:new'));assert.equal(await db.get('push:outbox:new:old'),undefined);
 let calls=0;await flushNotifications(db,'https://example.com',1,async()=>{calls++;});assert.equal(calls,0);assert.equal((await db.list({prefix:'push:outbox:'})).size,0);
 await db.delete('telegram:config');await enqueueNotification(db,{id:'after',company:'PUSULA',kind:'company-result',created:Date.now()});assert.equal(await db.get('push:outbox:after:old'),undefined);
});


test('Queued Telegram messages refresh against current records, drop processed results and retry unavailable summaries',async()=>{
 const db=storage(),key=randomBytes(32).toString('base64url'),token='123456789:'+ 'd'.repeat(35);let start,sent=[];
 const fetcher=async(url,options)=>{const method=url.split('/').at(-1);if(method==='sendMessage')sent.push(JSON.parse(options.body).text);return Response.json({ok:true,result:method==='getMe'?{is_bot:true,username:'fixture_test_bot'}:method==='getUpdates'?[{message:{chat:{id:5,type:'private'},text:'/start '+start}}]:{}});};
 const pending=await telegramSetup(db,key,'begin',{token},1,fetcher);start=new URL(pending.link).searchParams.get('start');await telegramSetup(db,key,'finish',{},1,fetcher);
 await enqueueNotification(db,{id:'marked',company:'PUSULA',kind:'company-result',title:'Old count 5',body:'5 Adet',created:Date.now()});
 await flushTelegram(db,key,1,fetcher,async event=>{assert.equal(event.company,'PUSULA');return null;});assert.equal(sent.length,0);assert.equal((await db.list({prefix:'telegram:outbox:'})).size,0);
 await enqueueNotification(db,{id:'changed',company:'PUSULA',kind:'company-result',title:'Old count 5',body:'5 Adet',created:Date.now()});
 await flushTelegram(db,key,1,fetcher,async()=> 'Pusula · 1 Adet');assert.deepEqual(sent,['Pusula · 1 Adet']);
 await enqueueNotification(db,{id:'retry',company:'PUSULA',kind:'company-result',title:'Old',body:'5 Adet',created:Date.now()});
 await flushTelegram(db,key,1,fetcher,async()=>{throw Error('summary unavailable');});assert.equal((await db.get('telegram:outbox:retry')).attempts,1);assert.equal(sent.length,1);
});


test('Control warnings are discarded at enqueue and legacy queued warnings are not sent',async()=>{
 const db=storage();await db.put('telegram:config',{revision:1});
 await enqueueNotification(db,{id:'error',kind:'company-result',category:'error',title:'Pusula · Kontrol Uyarısı'});
 await enqueueTelegram(db,{id:'waiting',kind:'company-result',title:'Pusula · Kontrol Sürüyor'});
 assert.equal((await db.list({prefix:'telegram:outbox:'})).size,0);
 await db.put('telegram:outbox:legacy',{event:{id:'legacy',kind:'company-result',category:'error'},revision:1,attempts:0});
 let sends=0;await flushTelegram(db,'unused',1,async()=>{sends++;throw Error('must not send');});
 assert.equal(sends,0);assert.equal((await db.list({prefix:'telegram:outbox:'})).size,0);
});
