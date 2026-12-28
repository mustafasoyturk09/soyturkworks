import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('separate drops are processed in order while the first drop is still running', async () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  let bulkInProgress=false;'),source.indexOf('  bulkInput.addEventListener',source.indexOf('  let bulkInProgress=false;')));
 const saved=[]; let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const context={validYear:()=>2026,month:{value:'10'},clearGeneration:0,autoRunning:false,autoPending:false,
  extraTypes:{other:{id:'other'}},say(){},scheduleAuto(){},
  async classifyFile(file){if(file.name==='first') await gate; return {id:'pdf'};},
  async addFiles(type,files){saved.push(files[0].name);return true;}};
 vm.createContext(context);vm.runInContext(code,context);
 const first=context.addBulk([{name:'first'}]);
 await context.addBulk([{name:'second'}]);
 assert.deepEqual(saved,[]);release();await first;
 assert.deepEqual(saved,['first','second']);
});

test('queued files are not added to a different period', async () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  let bulkInProgress=false;'),source.indexOf('  bulkInput.addEventListener',source.indexOf('  let bulkInProgress=false;')));
 const saved=[];let release;const gate=new Promise(resolve=>{release=resolve;});
 const context={validYear:()=>2026,month:{value:'10'},clearGeneration:0,autoRunning:false,autoPending:false,extraTypes:{other:{id:'other'}},say(){},scheduleAuto(){},async classifyFile(){await gate;return {id:'pdf'};},async addFiles(type,files){saved.push(files[0].name);return true;}};
 vm.createContext(context);vm.runInContext(code,context);
 const pending=context.addBulk([{name:'first'}]);await context.addBulk([{name:'second'}]);context.month.value='11';release();await pending;
 assert.deepEqual(saved,[]);
});
