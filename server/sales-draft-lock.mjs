import {createHash,randomUUID} from 'node:crypto';

// One source invoice can produce at most one new draft for a month. A failed
// or interrupted remote request stays locked until reconciled by a human.
function draftKey({company,sourceInvoice,period}){
  if(!/^[A-Z_]+$/.test(company||'')||!/^[A-Za-z0-9]{16}$/.test(sourceInvoice||'')||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period||''))throw Error('Taslak kaynağı doğrulanamadı.');
  return 'sales-draft:'+createHash('sha256').update([company,sourceInvoice,period].join(':')).digest('hex');
}
export async function draftState(storage,input){const value=await storage.get(draftKey(input));return ['reserved','verified','unknown','duplicate'].includes(value?.state)?value.state:'none';}
export async function reserveDraft(storage,input){
  const key=draftKey(input);
  return storage.transaction(async tx=>{const old=await tx.get(key);if(old)throw Error('Bu kaynak ve dönem için bir taslak işlemi zaten mevcut; tekrar denenmeden önce İzibiz kontrol edilmeli.');const record={uuid:randomUUID(),state:'reserved',createdAt:Date.now()};await tx.put(key,record);return {key,...record};});
}
export async function finishDraft(storage,key,result){
  if(typeof key!=='string'||!/^sales-draft:[a-f0-9]{64}$/.test(key))throw Error('Taslak işlem kaydı geçersiz.');
  return storage.transaction(async tx=>{const current=await tx.get(key);if(!current||current.state!=='reserved')throw Error('Taslak işlem kaydı bulunamadı.');const next={...current,state:result?.verified?'verified':result?.duplicate?'duplicate':'unknown',finishedAt:Date.now()};await tx.put(key,next);return next;});
}
