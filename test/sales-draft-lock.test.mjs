import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveDraft,finishDraft,draftState,reconcileDraft} from '../server/sales-draft-lock.mjs';
function storage(){const values=new Map();return {get:async k=>values.get(k),transaction:fn=>fn({get:async k=>values.get(k),put:async(k,v)=>values.set(k,v)})};}
test('A source invoice and month stay locked even when the result is unknown',async()=>{const store=storage(),input={company:'PUSULA',sourceInvoice:'ABC2026000000001',period:'2026-11'},first=await reserveDraft(store,input);assert.match(first.uuid,/^[0-9a-f-]{36}$/);await finishDraft(store,first.key,{verified:false});await assert.rejects(reserveDraft(store,input));assert((await reserveDraft(store,{...input,period:'2026-12'})).uuid);});
test('An existing result cannot be overwritten and malformed keys are rejected',async()=>{const store=storage(),first=await reserveDraft(store,{company:'PUSULA',sourceInvoice:'ABC2026000000001',period:'2026-11'});await finishDraft(store,first.key,{verified:true});await assert.rejects(finishDraft(store,first.key,{verified:false}));await assert.rejects(reserveDraft(store,{company:'PUSULA',sourceInvoice:'bad',period:'2026-11'}));});
test('Read-only status distinguishes no attempt, in-progress and uncertain result',async()=>{const store=storage(),input={company:'PUSULA',sourceInvoice:'ABC2026000000001',period:'2026-11'};assert.equal(await draftState(store,input),'none');const item=await reserveDraft(store,input);assert.equal(await draftState(store,input),'reserved');await finishDraft(store,item.key,{verified:false});assert.equal(await draftState(store,input),'unknown');});

test('Only a failure before upload allows a fresh reservation',async()=>{
  const store=storage(),input={company:'PUSULA',sourceInvoice:'ABC2026000000001',period:'2026-11'};
  const first=await reserveDraft(store,input);
  await finishDraft(store,first.key,{beforeUpload:true});
  assert.equal(await draftState(store,input),'none');
  const second=await reserveDraft(store,input);
  assert.notEqual(second.uuid,first.uuid);
  await finishDraft(store,second.key,{verified:false});
  let checks=0;
  const pending=async id=>{assert.equal(id,second.uuid);checks++;return {verified:false};};
  assert.equal(await reconcileDraft(store,input,pending),'unknown');
  assert.equal(await reconcileDraft(store,input,pending),'unknown');
  assert.equal(checks,1);
  await assert.rejects(reserveDraft(store,input));
});
test('An uncertain upload is verified later by its original UUID without a second upload',async()=>{
  const store=storage(),input={company:'PUSULA',sourceInvoice:'ABC2026000000001',period:'2026-11'};
  const lock=await reserveDraft(store,input);
  await finishDraft(store,lock.key,{verified:false});
  assert.equal(await reconcileDraft(store,input,async uuid=>({verified:uuid===lock.uuid})),'verified');
  await assert.rejects(reserveDraft(store,input));
});

test('A legacy header-only rejection is rechecked, a detail-confirmed duplicate stays locked',async()=>{
  const records=new Map(),store={get:async key=>records.get(key),put:async(key,value)=>records.set(key,value)};
  store.transaction=fn=>fn(store);
  const input={company:'PUSULA',period:'2026-12',sourceInvoice:'ABC2026000000001'};
  const old=await reserveDraft(store,input);
  await store.put(old.key,{...old,state:'duplicate'});
  assert.equal(await draftState(store,input),'none');
  const fresh=await reserveDraft(store,input);
  await finishDraft(store,fresh.key,{duplicate:true});
  assert.equal(await draftState(store,input),'duplicate');
  await assert.rejects(reserveDraft(store,input));
});
