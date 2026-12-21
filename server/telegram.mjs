import {randomBytes} from 'node:crypto';
import {IzibizConnector} from './izibiz.mjs';
import {isControlNotification} from './notification-format.mjs';

const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const cipher=key=>new IzibizConnector({key});
const encode=(key,value)=>cipher(key).seal('TELEGRAM',value);
const decode=(key,value)=>cipher(key).unseal('TELEGRAM',value);
const api=async(token,method,body,fetcher=fetch)=>{
  let response,data;
  try{response=await fetcher('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(15000)});data=await response.json();}
  catch{fail('Telegram bağlantısına ulaşılamadı. Tekrar deneyin.',502);}
  if(!response.ok||!data.ok)fail(method==='getUpdates'?'Telegram bağlantısı doğrulanamadı. Botun başka bir uygulamaya bağlı olmadığını kontrol edin.':'Telegram işlemi tamamlanamadı. Bot anahtarını ve bağlantıyı kontrol edin.',502);
  return data.result;
};
export async function telegramSetup(storage,key,action,body,revision,fetcher=fetch){
  if(action==='status'){
    const config=await storage.get('telegram:config'),pending=await storage.get('telegram:pending');
    const waiting=!!pending&&pending.revision===revision&&pending.expires>Date.now();
    return {connected:!!config&&config.revision===revision,username:config?.revision===revision?config.username:null,pending:waiting,...waiting?{link:'https://t.me/'+pending.username+'?start='+decode(key,pending).code}:{}};
  }
  if(action==='begin'){
    const token=body.token;
    if(typeof token!=='string'||!/^\d{5,20}:[A-Za-z0-9_-]{30,100}$/.test(token))fail('Bot anahtarı geçersiz.');
    const bot=await api(token,'getMe',{},fetcher);if(!bot?.is_bot||!/^(?=.{5,32}$)[A-Za-z0-9_]+bot$/i.test(bot.username||''))fail('Telegram botu doğrulanamadı.');
    const code=randomBytes(18).toString('base64url'),expires=Date.now()+15*60000;
    await storage.put('telegram:pending',{...encode(key,{token,code}),username:bot.username,expires,revision});
    return {username:bot.username,link:'https://t.me/'+bot.username+'?start='+code,expires};
  }
  if(action==='finish'){
    const pending=await storage.get('telegram:pending');if(!pending||pending.revision!==revision||pending.expires<Date.now())fail('Bağlantı süresi doldu. Yeniden başlayın.');
    const {token,code}=decode(key,pending),updates=await api(token,'getUpdates',{limit:100,timeout:0,allowed_updates:['message']},fetcher);
    const matches=(Array.isArray(updates)?updates:[]).filter(u=>u.message?.chat?.type==='private'&&u.message?.text==='/start '+code&&Number.isSafeInteger(u.message?.chat?.id));
    if(!matches.length)fail('Telegram’da bağlantıyı açıp Başlat’a basın, ardından tekrar deneyin.');
    const chat=matches.at(-1).message.chat.id;
    await storage.transaction(async tx=>{const current=await tx.get('telegram:pending');if(!current||current.data!==pending.data||current.revision!==revision)fail('Bağlantı değişti. Yeniden deneyin.',409);await tx.put('telegram:config',{...encode(key,{token,chat}),username:pending.username,revision});await tx.put('push:telegram-only',true);await tx.delete('telegram:pending');});
    return {connected:true,username:pending.username};
  }
  if(action==='disconnect'){
    await storage.transaction(async tx=>{await tx.delete(['telegram:config','telegram:pending']);const out=await tx.list({prefix:'telegram:outbox:'});if(out.size)await tx.delete([...out.keys()]);});return {connected:false};
  }
  if(action==='test'){
    const saved=await storage.get('telegram:config');if(!saved||saved.revision!==revision)fail('Önce Telegram bağlantısını tamamlayın.');
    const {token,chat}=decode(key,saved);await api(token,'sendMessage',{chat_id:chat,text:'Soyturk Works · Telegram bağlantısı hazır. Firma adı ve fatura adetleri burada gösterilecek.'},fetcher);return {ok:true};
  }
  fail('Telegram işlemi bulunamadı.',404);
}
export async function enqueueTelegram(storage,event){
  if(isControlNotification(event))return;
  const config=await storage.get('telegram:config');if(!config||!['company-result','return','status'].includes(event.kind))return;
  await storage.put('telegram:outbox:'+event.id,{event:{id:event.id,company:event.company,kind:event.kind,category:event.category,title:event.title,body:event.body,telegramText:event.telegramText,created:event.created},revision:config.revision,attempts:0});
}
export async function flushTelegram(storage,key,revision,fetcher=fetch,refreshEvent=null){
  const saved=await storage.get('telegram:config'),items=[...(await storage.list({prefix:'telegram:outbox:'}))].filter(([,v])=>!v.nextAttempt||v.nextAttempt<=Date.now()).slice(0,20);
  for(const [id,item] of items){
    if(isControlNotification(item.event)){await storage.delete(id);continue;}
    if(!saved||saved.revision!==revision||item.revision!==revision){await storage.delete(id);continue;}
    try{const text=refreshEvent?await refreshEvent(item.event):(item.event.telegramText||item.event.title+'\n'+item.event.body);if(!text){await storage.delete(id);continue;}const {token,chat}=decode(key,saved);await api(token,'sendMessage',{chat_id:chat,text:text.slice(0,4000)},fetcher);await storage.delete(id);}
    catch{const attempts=item.attempts+1;await storage.put(id,{...item,attempts,nextAttempt:Date.now()+Math.min(3600000,15000*2**Math.min(8,attempts-1))});}
  }
}
