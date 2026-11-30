import test from 'node:test';
import assert from 'node:assert/strict';
import {reserveDraft,finishDraft} from '../server/sales-draft-lock.mjs';
function storage(){const values=new Map();return {transaction:fn=>fn({get:async k=>values.get(k),put:async(k,v)=>values.set(k,v)})};}
test('A source invoice and month stay locked even when the result is unknown',async()=>{const store=storage(),input={company:'PUSULA',sourceInvoice:'ABC2026000000001',period:'2026-11'},first=await reserveDraft(store,input);assert.match(first.uuid,/^[0-9a-f-]{36}$/);await finishDraft(store,first.key,{verified:false});await assert.rejects(reserveDraft(store,input));assert((await reserveDraft(store,{...input,period:'2026-12'})).uuid);});
test('An existing result cannot be overwritten and malformed keys are rejected',async()=>{const store=storage(),first=await reserveDraft(store,{company:'PUSULA',sourceInvoice:'ABC2026000000001',period:'2026-11'});await finishDraft(store,first.key,{verified:true});await assert.rejects(finishDraft(store,first.key,{verified:false}));await assert.rejects(reserveDraft(store,{company:'PUSULA',sourceInvoice:'bad',period:'2026-11'}));});
