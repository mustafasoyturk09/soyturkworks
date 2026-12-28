import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const runtime=await readFile(new URL('../dist/app/runtime.js',import.meta.url),'utf8');

for(const [name,src,blocked] of [
 ['optional third-party analytics','https://static.cloudflareinsights.com/beacon.min.js',false],
 ['required local library','https://soyturkworks.com/assets/vendor/xlsx.full.min.js',true]
])test('Loading failure: '+name,()=>{
 const windowEvents={},documentEvents={};
 const element=()=>({style:{},setAttribute(){},replaceChildren(){},append(){},remove(){}});
 const document={body:element(),getElementById:element,createElement:element,createTextNode:s=>s,
  addEventListener(name,fn){documentEvents[name]=fn;}};
 const window={addEventListener(name,fn){windowEvents[name]=fn;}};
 for(const name of ['XLSX','ExcelJS','pdfjsLib','PDFLib','fontkit','JSZip'])window[name]={};
 vm.runInNewContext(runtime,{window,document,URL,
  location:{href:'https://soyturkworks.com/',origin:'https://soyturkworks.com'},
  localStorage:{setItem(){},removeItem(){}}});
 windowEvents.error({target:{tagName:'SCRIPT',src}});
 windowEvents.load();
 let prevented=false;
 documentEvents.click({target:{closest(){return {}; }},preventDefault(){prevented=true;},stopImmediatePropagation(){}});
 assert.equal(prevented,blocked);
});

test('ResizeObserver notification warnings do not appear as file failures, but real errors do',()=>{
 const events={};let notifications=0;
 const element=()=>({style:{},setAttribute(){},replaceChildren(){notifications++;},append(){},remove(){}});
 const document={body:element(),getElementById:element,createElement:element,createTextNode:s=>s,addEventListener(){}};
 const window={addEventListener(name,fn){events[name]=fn;}};
 vm.runInNewContext(runtime,{window,document,URL,location:{href:'https://soyturkworks.com/',origin:'https://soyturkworks.com'}});
 for(const message of ['ResizeObserver loop completed with undelivered notifications.','ResizeObserver loop limit exceeded']) events.error({message});
 assert.equal(notifications,0);
 events.error({message:'Unexpected error'});assert.equal(notifications,1);
});

test('fatal banner ignores only browser ResizeObserver warnings',async()=>{
 const html=await readFile(new URL('../src/app.html',import.meta.url),'utf8');
 const start=html.lastIndexOf("window.addEventListener('error', function(e){");
 const end=html.indexOf("window.addEventListener('unhandledrejection'",start);
 let handler;const errors=[];
 vm.runInNewContext(html.slice(start,end),{window:{addEventListener(name,fn){handler=fn;},_kdShowFatalError(message){errors.push(message);}}});
 handler({message:'ResizeObserver loop completed with undelivered notifications.'});
 handler({message:'ResizeObserver loop limit exceeded'});
 handler({message:'Unexpected error'});
 assert.deepEqual(errors,['Unexpected error']);
});
