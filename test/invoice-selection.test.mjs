import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/automation/app.js',import.meta.url),'utf8');
function functions(from,to){return source.slice(source.indexOf(from),source.indexOf(to));}
function fixture(api){
 const checkbox={setAttribute(){},checked:false,indeterminate:false,disabled:false},nodes=new Map();
 const context=vm.createContext({URLSearchParams,Map,Set,console,api,company:'PUSULA',companyContext:{id:'PUSULA'},status:'waiting',month:'2026-11',query:'test',rows:[],offset:0,more:true,selected:new Map(),invoiceRequest:0,selectingAll:false,marking:false,notices:[],
  $:id=>{if(!nodes.has(id))nodes.set(id,{setAttribute(){},querySelector:()=>checkbox,querySelectorAll:()=>[]});return nodes.get(id);},
  apiURL:(id,action)=>'/api/automation/'+id+'/'+action,hasAdvancedInvoiceFilters:()=>false,renderUndo(){},renderInvoicePagination(){},invoiceHeader:()=>'<header>',invoiceHTML:r=>r.uuid,empty:()=>'',notice(text){context.notices.push(text);}});
 vm.runInContext(functions('function renderSelection(){','async function mark('),context);
 return {context,checkbox,nodes,run:code=>vm.runInContext(code,context)};
}

test('Select all reads every filtered page, excludes rejected rows and supports partial and cleared selection',async()=>{
 const data=Array.from({length:205},(_,i)=>({uuid:String(i),isRet:i===204})),calls=[];
 const f=fixture(async url=>{const p=new URL(url,'https://example.test').searchParams;calls.push(p);return {rows:data.slice(+p.get('offset'),+p.get('offset')+100),total:data.length};});
 await f.run('selectAllInvoices(true)');
 assert.equal(f.context.selected.size,204);assert.equal(f.context.rows.length,205);assert.equal(f.context.more,false);assert.equal(f.checkbox.checked,true);assert.equal(f.checkbox.indeterminate,false);
 assert.deepEqual(calls.map(p=>p.get('offset')),['0','100','200']);for(const p of calls){assert.equal(p.get('month'),'2026-11');assert.equal(p.get('status'),'waiting');assert.equal(p.get('q'),'test');}
 f.context.selected.delete('PUSULA:0');f.run('renderSelection()');assert.equal(f.checkbox.checked,false);assert.equal(f.checkbox.indeterminate,true);
 await f.run('selectAllInvoices(false)');assert.equal(f.context.selected.size,0);assert.equal(f.checkbox.checked,false);assert.equal(f.checkbox.indeterminate,false);
});

test('Removing 103 selected processed rows sends every batch and leaves unprocessed rows untouched',async()=>{
 const calls=[],context=vm.createContext({marking:false,resetting:false,selectingAll:false,company:'PUSULA',selected:new Map(),undoEntries:[],invoiceFilterCache:null,renderSelection(){},toast(){},notice(){},refresh:async()=>{},apiURL:(id,action)=>action,api:async(action,body)=>calls.push({action,body})});
 for(let i=0;i<103;i++)context.selected.set(String(i),{uuid:String(i),revision:i,done:true});
 context.selected.set('new',{uuid:'new',revision:0,done:false});
 vm.runInContext(functions('async function dismissSelected(){','async function mark('),context);
 await context.dismissSelected();
 assert.deepEqual(calls.map(c=>c.body.items.length),[100,3]);assert(calls.every(c=>c.action==='dismiss-processed'));assert(!calls.some(c=>c.body.items.some(r=>r.uuid==='new')));assert.equal(context.selected.size,0);
});

test('Selection loading errors preserve the existing list and cannot silently select a partial batch',async()=>{
 let n=0;const f=fixture(async()=>{if(n++)throw Error('Network unavailable');return {rows:Array.from({length:100},(_,i)=>({uuid:String(i)})),total:101};});
 f.context.rows=[{uuid:'previous',company:{id:'PUSULA'}}];await f.run('selectAllInvoices(true)');
 assert.equal(f.context.rows[0].uuid,'previous');assert.equal(f.context.selected.size,0);assert.equal(f.context.selectingAll,false);assert.deepEqual(f.context.notices,['Network unavailable']);
});

test('Changing filters or clearing selection while loading discards the late result',async()=>{
 let resolve;const f=fixture(()=>new Promise(r=>resolve=r));const pending=f.run('selectAllInvoices(true)');
 assert.equal(f.checkbox.disabled,true);f.context.invoiceRequest++;resolve({rows:[{uuid:'old-filter'}],total:1});await pending;
 assert.equal(f.context.selected.size,0);assert.equal(f.context.rows.length,0);assert.equal(f.context.selectingAll,false);
});

test('Empty and rejected-only lists do not select invoices',async()=>{
 for(const data of [[],[{uuid:'rejected',isRet:true}]]){const f=fixture(async()=>({rows:data,total:data.length}));await f.run('selectAllInvoices(true)');assert.equal(f.context.selected.size,0);assert.equal(f.checkbox.checked,false);assert.equal(f.checkbox.disabled,true);}
});

test('Select all respects advanced filters and never selects rejected invoices',async()=>{
 const f=fixture(async()=>{throw Error('Unexpected unfiltered request');});
 f.context.hasAdvancedInvoiceFilters=()=>true;
 f.context.filteredInvoices=async()=>[{uuid:'filtered',isRet:false},{uuid:'rejected',isRet:true}];
 await f.run('selectAllInvoices(true)');
 assert.deepEqual([...f.context.selected.keys()],['PUSULA:filtered']);assert.equal(f.context.rows.length,2);
});

test('Preview and download remain separate on Windows, Mac and mobile',()=>{
 for(const platform of ['Win32','MacIntel','iPhone','Linux armv8l']){
  const context=vm.createContext({URLSearchParams,navigator:{userAgent:platform,platform},apiURL:()=>'/api/automation/PUSULA/pdf'});vm.runInContext(functions('function pdfLink(','function invoiceHTML('),context);
  const preview=vm.runInContext("pdfLink('PUSULA','test')",context),download=vm.runInContext("pdfLink('PUSULA','test',true)",context);
  assert(!preview.includes('download=1'));assert(preview.includes('target="_blank"'));assert(download.includes('download=1'));assert(!download.includes('target="_blank"'));
  const actions=vm.runInContext("pdfActions('PUSULA','test')",context);assert(actions.includes('PDF önizle'));assert(actions.includes('PDF indir'));
 }
});
