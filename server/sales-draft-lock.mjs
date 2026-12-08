import {createHash,randomUUID} from 'node:crypto';

// One source invoice can produce at most one new draft for a month. A failed
// or interrupted remote request stays locked until reconciled by a human.
function draftKey({company,sourceInvoice,period}){
  if(!/^[A-Z_]+$/.test(company||'')||!/^[A-Za-z0-9]{16}$/.test(sourceInvoice||'')||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period||''))throw Error('Taslak kaynağı doğrulanamadı.');
  return 'sales-draft:'+createHash('sha256').update([company,sourceInvoice,period].join(':')).digest('hex');
}
// Older duplicate decisions used only the header and never started an upload.
const headerOnlyDuplicate=record=>record?.state==='duplicate'&&record.detailCompared!==true;
export async function draftState(storage,input){const value=await storage.get(draftKey(input));return !headerOnlyDuplicate(value)&&['reserved','verified','unknown','duplicate'].includes(value?.state)?value.state:'none';}
export async function reserveDraft(storage,input){
  const key=draftKey(input);
  return storage.transaction(async tx=>{const old=await tx.get(key);if(old&&old.state!=='not-started'&&!headerOnlyDuplicate(old))throw Error('Bu kaynak ve dönem için bir taslak işlemi zaten mevcut; tekrar denenmeden önce İzibiz kontrol edilmeli.');const record={uuid:randomUUID(),state:'reserved',createdAt:Date.now()};await tx.put(key,record);return {key,...record};});
}
export async function finishDraft(storage,key,result){
  if(typeof key!=='string'||!/^sales-draft:[a-f0-9]{64}$/.test(key))throw Error('Taslak işlem kaydı geçersiz.');
  return storage.transaction(async tx=>{const current=await tx.get(key);if(!current||current.state!=='reserved')throw Error('Taslak işlem kaydı bulunamadı.');const next={...current,state:result?.verified?'verified':result?.duplicate?'duplicate':result?.beforeUpload?'not-started':'unknown',finishedAt:Date.now()};if(result?.duplicate)next.detailCompared=true;await tx.put(key,next);return next;});
}

// Claim a read-only reconciliation without allowing another upload. Existing
// records from previous releases carry the original UUID and work here too.
export async function reconcileDraft(storage,input,lookup){
  const key=draftKey(input),now=Date.now();
  const uuid=await storage.transaction(async tx=>{
    const record=await tx.get(key);
    if(!record||!(record.state==='unknown'||record.state==='reserved'&&now-record.createdAt>180000))return null;
    if(record.lastCheckedAt&&now-record.lastCheckedAt<4*3600000)return null;
    await tx.put(key,{...record,lastCheckedAt:now});
    return record.uuid;
  });
  if(!uuid)return draftState(storage,input);
  try{
    if((await lookup(uuid)).verified){
      await storage.transaction(async tx=>{
        const current=await tx.get(key);
        if(current?.uuid===uuid&&['reserved','unknown'].includes(current.state))await tx.put(key,{...current,state:'verified',finishedAt:Date.now()});
      });
    }
  }catch{/* An unavailable status service cannot establish the outcome of a write. */}
  return draftState(storage,input);
}
