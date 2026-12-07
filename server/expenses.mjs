import {createHash} from 'node:crypto';
import {reconcileReceiptRates,supportedReceiptLine,paymentAccount,categories,issues,validExpenseCode,validQuantity,completeReceiptSeller} from '../src/expenses/model.mjs';
const fail=(message,status=400)=>{throw Object.assign(Error(message),{status});};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const MAX_FILE=8*1024*1024,CHUNK=96*1024;
export async function limitedBytes(request,max){
  if(Number(request.headers.get('Content-Length'))>max)fail('Dosya / istek boyutu sınırı aşıldı.',413);
  const reader=request.body?.getReader();if(!reader)return new Uint8Array();
  const pieces=[];let length=0;
  while(true){const {value,done}=await reader.read();if(done)break;length+=value.length;if(length>max){await reader.cancel();fail('Dosya / istek boyutu sınırı aşıldı.',413);}pieces.push(value);}
  const result=new Uint8Array(length);let offset=0;for(const p of pieces){result.set(p,offset);offset+=p.length;}return result;
}
function cleanReceipt(input,company){
  if(!input||typeof input!=='object'||!Array.isArray(input.lines)||input.lines.length>40)fail('Fiş satırları geçersiz (en fazla 40).');
  const out={};for(const [key,max] of Object.entries({seller:200,taxId:11,date:10,number:40,currency:3,rawText:18000,error:300,paymentCard:20}))out[key]=String(input[key]??'').slice(0,max);
  const money=v=>v===null||v===undefined||v===''?null:Number.isSafeInteger(v)&&v>=0&&v<=1e11?v:fail('Tutar geçersiz.');
  out.total=money(input.total);out.vat=money(input.vat);
  out.lines=input.lines.map(l=>({description:String(l.description??'').slice(0,200),descriptionReady:true,descriptionEdited:l.descriptionEdited===true,category:l.category==='bakery'?'meal':Object.hasOwn(categories,l.category)?l.category:'other',expenseCode:l.expenseCode===undefined?'':validExpenseCode(l.expenseCode)||l.expenseCode===''?l.expenseCode:fail('Gider hesabı kodu geçersiz.'),quantity:l.quantity===undefined?1:l.quantity===null?null:validQuantity(l.quantity)?l.quantity:fail('Miktar geçersiz.'),gross:money(l.gross),vatRate:l.vatRate===null||l.vatRate===undefined?null:typeof l.vatRate==='number'&&Number.isFinite(l.vatRate)&&l.vatRate>=0&&l.vatRate<=100?l.vatRate:fail('KDV oranı geçersiz.'),vatIncluded:l.vatIncluded===undefined?true:typeof l.vatIncluded==='boolean'?l.vatIncluded:fail('KDV dahil/hariç seçimi geçersiz.')}));
  if(company==='PUSULA'&&out.lines.some(l=>l.vatRate!==null&&!supportedReceiptLine(l)))fail('KDV oranı %1, %10 veya %20 olmalı.');
  out.manualFields=[...new Set(Array.isArray(input.manualFields)?input.manualFields:[])].filter(k=>['seller','number','date','taxId','total','vat','currency','lines'].includes(k));
  out.notes=Array.isArray(input.notes)?input.notes.slice(0,12).map(n=>String(n).slice(0,250)):[];
  if(input.crop!==undefined){const c=input.crop;if(c===null)out.crop=null;else if(c&&['x','y','width','height'].every(k=>typeof c[k]==='number'&&Number.isFinite(c[k])&&c[k]>=0&&c[k]<=1)&&c.width>0&&c.height>0&&c.x+c.width<=1.000001&&c.y+c.height<=1.000001)out.crop={x:c.x,y:c.y,width:c.width,height:c.height,...(c.v===2?{v:2}:{})};else fail('Fiş görünüm sınırları geçersiz.');}
  out.confidence=typeof input.confidence==='number'&&Number.isFinite(input.confidence)?Math.max(0,Math.min(100,input.confidence)):null;
  out.reviewed=input.reviewed===true;out.archived=input.archived===true;out.ocrDone=input.ocrDone===true;out.exported=input.exported===true;
  if(out.reviewed&&issues(out).length)fail('Eksik veya tutarsız alanlar varken fiş onaylanamaz.');
  if(out.exported&&!out.reviewed)fail('Kontrol edilmemiş fiş aktarılmış olarak işaretlenemez.');
  return completeReceiptSeller(out);
}
export class ExpenseStore{
  constructor(storage,company){this.storage=storage;this.company=company;}
  readReceipt(record){
    const receipt=completeReceiptSeller(record);
    return this.company==='PUSULA'?reconcileReceiptRates(receipt):receipt;
  }
  async handle(request){
    const url=new URL(request.url),parts=url.pathname.split('/').filter(Boolean),action=parts[0],id=parts[1];
    if(action==='account-plan'){
      if(this.company!=='PUSULA')fail('Hesap planı bu firma için tanımlı değil.',403);
      if(request.method==='GET')return json(await this.storage.get('account-plan')||{revision:0,accounts:[]});
      if(request.method==='POST'){
        const body=JSON.parse(new TextDecoder().decode(await limitedBytes(request,1024*1024)));
        if(!Array.isArray(body.accounts)||!body.accounts.length||body.accounts.length>10000)fail('Hesap planı geçersiz.');
        const seen=new Set(),accounts=body.accounts.map(a=>{const code=String(a.code||'').trim(),name=String(a.name||'').trim();if(!validExpenseCode(code)||!name||name.length>200||seen.has(code))fail('Hesap planında geçersiz veya tekrarlanan kod var.');seen.add(code);return {code,name};});
        return this.storage.transaction(async tx=>{const previous=await tx.get('account-plan')||{revision:0};if(body.revision!==previous.revision)fail('Hesap planı başka cihazda değişti; yenileyip tekrar deneyin.',409);const value={revision:previous.revision+1,accounts};await tx.put('account-plan',value);return json({revision:value.revision,count:accounts.length});});
      }
    }
    if(action==='list'&&request.method==='GET'){
      const records=[...(await this.storage.list({prefix:'receipt:'})).values()].map(r=>this.readReceipt(r)).map(({rawText,...r})=>r);
      return json({company:this.company,receipts:records.sort((a,b)=>b.created-a.created),profiles:await this.storage.get('profiles')||{revision:0,categories:{}}});
    }
    if(action==='set-advance'&&request.method==='POST'){
      if(this.company!=='PUSULA')fail('Ödeme hesabı bu firma için tanımlı değil.',403);
      const {receipts,payment='195.01.002'}=JSON.parse(new TextDecoder().decode(await limitedBytes(request,128*1024)));
      if(!paymentAccount(payment))fail('Ödeme hesabını kontrol edin.');
      if(!Array.isArray(receipts)||!receipts.length||receipts.length>500||receipts.some(r=>!r||!/^[a-f0-9]{64}$/.test(r.id)||!Number.isSafeInteger(r.revision))||new Set(receipts.map(r=>r.id)).size!==receipts.length)fail('Fiş seçimi geçersiz.');
      return this.storage.transaction(async tx=>{
        const records=await Promise.all(receipts.map(r=>tx.get('receipt:'+r.id)));
        if(records.some((r,i)=>!r||r.archived||r.exported||r.revision!==receipts[i].revision))fail('Seçili fişler değişti. Listeyi yenileyip tekrar deneyin.',409);
        for(const r of records){
          if(r.paymentCard!==payment)await tx.put('receipt:'+r.id,{...r,paymentCard:payment,updated:Date.now(),revision:r.revision+1});
        }
        return json({count:records.length});
      });
    }
    if((action==='clear-active'||action==='clear-all')&&request.method==='POST'){
      if(this.company!=='PUSULA')fail('Bu işlem yalnızca Pusula firmasında kullanılabilir.',403);
      const body=JSON.parse(new TextDecoder().decode(await limitedBytes(request,50000)));
      if(!Array.isArray(body.receipts)||body.receipts.length>500||!body.receipts.every(r=>/^[a-f0-9]{64}$/.test(r.id)&&Number.isSafeInteger(r.revision)))fail('Fiş listesi geçersiz.');
      return this.storage.transaction(async tx=>{
        const all=[...(await tx.list({prefix:'receipt:'})).values()],active=action==='clear-all'?all:all.filter(r=>!r.archived),expected=new Map(body.receipts.map(r=>[r.id,r.revision]));
        if(expected.size!==body.receipts.length||active.length!==expected.size||active.some(r=>expected.get(r.id)!==r.revision))fail('Fişler başka bir cihazda değişti. Listeyi yenileyip tekrar deneyin.',409);
        const profiles=await tx.get('profiles')||{revision:0,categories:{}};
        if(body.profileRevision!==profiles.revision)fail('Gider kodu hafızası değişti. Listeyi yenileyip tekrar deneyin.',409);
        for(const r of active){await tx.delete('receipt:'+r.id);for(let i=0;i<r.source.chunks;i++)await tx.delete('image:'+r.id+':'+i);}
        await tx.put('count',all.length-active.length);await tx.put('bytes',all.filter(r=>!active.includes(r)).reduce((n,r)=>n+r.source.size,0));
        await tx.put('profiles',{...profiles,revision:profiles.revision+1});
        return json({deleted:active.length});
      });
    }
    if(action==='delete-archived'&&request.method==='POST'){
      if(this.company!=='PUSULA')fail('Bu işlem yalnızca Pusula firmasında kullanılabilir.',403);
      const body=JSON.parse(new TextDecoder().decode(await limitedBytes(request,50000)));
      if(!Array.isArray(body.receipts)||!body.receipts.length||body.receipts.length>500||!body.receipts.every(r=>/^[a-f0-9]{64}$/.test(r.id)&&Number.isSafeInteger(r.revision))||new Set(body.receipts.map(r=>r.id)).size!==body.receipts.length)fail('Fiş listesi geçersiz.');
      return this.storage.transaction(async tx=>{
        const records=await Promise.all(body.receipts.map(r=>tx.get('receipt:'+r.id)));
        if(records.some((r,i)=>!r||!r.archived||r.revision!==body.receipts[i].revision))fail('Arşiv başka cihazda değişti. Listeyi yenileyip tekrar deneyin.',409);
        for(const r of records){await tx.delete('receipt:'+r.id);for(let i=0;i<r.source.chunks;i++)await tx.delete('image:'+r.id+':'+i);}
        await tx.put('count',Math.max(0,(await tx.get('count')||0)-records.length));
        await tx.put('bytes',Math.max(0,(await tx.get('bytes')||0)-records.reduce((n,r)=>n+r.source.size,0)));
        return json({deleted:records.length});
      });
    }
    if(action==='profiles'&&request.method==='POST'){
      const body=JSON.parse(new TextDecoder().decode(await limitedBytes(request,16000))),map={};
      if(body.memory){
        const key=body.memory.key,code=body.memory.code;
        if(typeof key!=='string'||!key||key.length>300||!/^.{1,120}\|(?:meal|wash|fuel|parking|flight|transport|other)\|.{1,120}$/.test(key)||typeof code!=='string'||code!==''&&!validExpenseCode(code))fail('Gider kodu hafıza bilgisi geçersiz.');
        return this.storage.transaction(async tx=>{const previous=await tx.get('profiles')||{revision:0,categories:{}},memories={...previous.memories};if(body.revision!==previous.revision)fail('Kod hafızası başka cihazda değişti. Yenileyip tekrar dene.',409);if(code)memories[key]=code;else delete memories[key];if(Object.keys(memories).length>500)fail('Kod hafızası sınırına ulaşıldı.',409);const value={...previous,revision:previous.revision+1,memories};await tx.put('profiles',value);return json(value);});
      }
      for(const key of Object.keys(categories)){const p=body.categories?.[key]||{};map[key]={};for(const field of ['serviceCode','accountCode','costCenter','vatCode1','vatCode10','vatCode20','kkegCode','kkegVatCode'])map[key][field]=String(p[field]||'').trim().slice(0,60);}
      if(body.lineProfile&&(!/^(?:.{1,120})\|(?:meal|wash|fuel|parking|flight|transport|other)\|.{1,120}$/.test(body.lineProfile.key||'')||!Object.hasOwn(categories,body.lineProfile.category)||body.lineProfile.key.split('|')[1]!==body.lineProfile.category||!validExpenseCode(body.lineProfile.accountCode||'')))fail('Satır eşleştirmesi için geçerli gider hesap kodu gerekli.');
      return this.storage.transaction(async tx=>{const previous=await tx.get('profiles')||{revision:0};if(body.revision!==previous.revision)fail('Eşleştirmeler başka cihazda değişti. Yenileyip tekrar dene.',409);const lineProfiles={...previous.lineProfiles};if(body.lineProfile){lineProfiles[body.lineProfile.key]={...map[body.lineProfile.category],accountCode:body.lineProfile.accountCode};if(Object.keys(lineProfiles).length>500)fail('Satır eşleştirme hafızası sınırına ulaşıldı.',409);}const value={...previous,revision:previous.revision+1,categories:map,lineProfiles,verified:false};await tx.put('profiles',value);return json(value);});
    }
    if(!/^[a-f0-9]{64}$/.test(id||''))fail('Fiş kimliği geçersiz.');
    if(action==='image'&&request.method==='POST'){
      const bytes=await limitedBytes(request,MAX_FILE);let type;
      if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)type='image/jpeg';
      else if(Buffer.from(bytes.slice(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10])))type='image/png';
      else if(new TextDecoder().decode(bytes.slice(0,5))==='%PDF-')type='application/pdf';
      else fail('JPEG, PNG veya PDF seç. HEIC görüntüsünü JPEG olarak paylaş.');
      if(createHash('sha256').update(bytes).digest('hex')!==id)fail('Dosya bütünlüğü doğrulanamadı.');
      return this.storage.transaction(async tx=>{
        const previous=await tx.get('receipt:'+id);if(previous)return json({receipt:previous,duplicate:true});
        const count=await tx.get('count')||0,total=await tx.get('bytes')||0;if(count>=500||total+bytes.length>250*1024*1024)fail('Masraf arşivi sınırına ulaşıldı. Dosyalar korunuyor.',409);
        const chunks=Math.ceil(bytes.length/CHUNK);for(let i=0;i<chunks;i++)await tx.put('image:'+id+':'+i,bytes.slice(i*CHUNK,(i+1)*CHUNK));
        const receipt={id,company:this.company,created:Date.now(),updated:Date.now(),revision:1,source:{type,size:bytes.length,chunks},seller:'',taxId:'',number:'',date:'',currency:'TRY',total:null,vat:null,lines:[],notes:[],rawText:'',reviewed:false,ocrDone:false,archived:false};
        await tx.put('receipt:'+id,receipt);await tx.put('count',count+1);await tx.put('bytes',total+bytes.length);return json({receipt,duplicate:false},201);
      });
    }
    const record=await this.storage.get('receipt:'+id);if(!record)fail('Fiş bulunamadı.',404);
    if(action==='image'&&request.method==='GET'){
      let i=0;const storage=this.storage;return new Response(new ReadableStream({async pull(controller){if(i===record.source.chunks){controller.close();return;}const chunk=await storage.get('image:'+id+':'+i++);if(!chunk){controller.error(Error('Görsel parçası bulunamadı.'));return;}controller.enqueue(chunk);}}),{headers:{'Content-Type':record.source.type,'Content-Disposition':'inline','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
    }
    if(action==='record'&&request.method==='GET')return json(this.readReceipt(record));
    if(action==='record'&&request.method==='POST'){
      const body=JSON.parse(new TextDecoder().decode(await limitedBytes(request,64000))),clean=cleanReceipt(body,this.company);
      return this.storage.transaction(async tx=>{const current=await tx.get('receipt:'+id);if(current.revision!==body.revision)fail('Bu fiş başka cihazda değişti. Düzenlemeni yedekle, sonra yeniden aç.',409);if(body.exported===undefined&&clean.reviewed)clean.exported=current.exported===true;const value={...current,...clean,revision:current.revision+1,updated:Date.now()};await tx.put('receipt:'+id,value);return json(value);});
    }
    fail('İşlem bulunamadı.',404);
  }
}
