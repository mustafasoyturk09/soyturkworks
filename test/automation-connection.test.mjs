import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('../src/automation/app.js',import.meta.url),'utf8');
const connectionSource=source.slice(source.indexOf('async function openConnection(){'),source.indexOf('async function handleNavigation(e){'));
const urlSource=source.split('\n').find(line=>line.startsWith('const apiURL='));
function fixture(company,request=async()=>({})){
  const nodes=new Map(),calls=[],notices=[],toasts=[];
  const $=id=>{if(!nodes.has(id))nodes.set(id,{value:'',hidden:false,disabled:false,listeners:{},addEventListener(type,fn){this.listeners[type]=fn;},focus(){},showModal(){this.open=true;},close(){this.open=false;this.listeners.close?.();}});return nodes.get(id);};
  $('connectionForm').reset=()=>{for(const id of ['connectionUsername','connectionPassword','connectionIdentifier'])$(id).value='';};
  const context=vm.createContext({$,company,companyContext:{name:company},connecting:false,api:async(path,body)=>{calls.push({path,body});return request(path,body);},notice:text=>notices.push(text),toast:text=>toasts.push(text),refresh:async()=>calls.push({refresh:true})});
  vm.runInContext(urlSource+'\n'+connectionSource,context);
  const enter=()=>{$('connectionUsername').value='fixture-user';$('connectionPassword').value='TEST-ONLY-PASSWORD';$('connectionIdentifier').value='1111111111';};
  return {$,calls,notices,toasts,open:()=>context.openConnection(),save:()=>context.saveConnection({preventDefault(){}}),enter};
}

for(const company of ['PUSULA','COMED'])test(company+': saved credentials are verified before only this company resumes, and form secrets are cleared',async()=>{
  const f=fixture(company,async path=>path.endsWith('/status')?{identifier:'1111111111'}:{});
  await f.open();assert.equal(f.$('connectionIdentifier').value,'1111111111');assert(f.$('connectionDialog').open);
  f.enter();await f.save();
  assert.deepEqual(f.calls.filter(c=>c.body).map(c=>c.path),['/api/izibiz/'+company+'/connect','/api/automation/'+company+'/scan']);
  assert.equal(f.$('connectionPassword').value,'');assert.equal(f.$('connectionDialog').open,false);
  assert.equal(f.notices.length,0);assert(f.calls.some(c=>c.refresh));
});

test('A rejected replacement leaves the form open, clears the password and never starts a scan',async()=>{
  const f=fixture('PUSULA',async path=>{if(path.endsWith('/connect'))throw Error('Giriş reddedildi');return {};});
  await f.open();f.enter();await f.save();
  assert(f.$('connectionDialog').open);assert.equal(f.$('connectionPassword').value,'');
  assert.equal(f.$('connectionUsername').value,'fixture-user');assert.equal(f.$('connectionError').textContent,'Giriş reddedildi');
  assert(!f.calls.some(c=>c.path?.endsWith('/scan')));assert.equal(f.$('saveConnection').disabled,false);
});

test('A scan delay after successful replacement does not report that saving credentials failed',async()=>{
  const f=fixture('COMED',async path=>{if(path.endsWith('/scan'))throw Error('Beş dakika sonra yeniden deneyin');return {};});
  await f.open();f.enter();await f.save();
  assert.equal(f.$('connectionDialog').open,false);assert.equal(f.$('connectionPassword').value,'');
  assert.match(f.notices[0],/^Bağlantı kaydedildi\./);assert(f.calls.some(c=>c.refresh));
});

test('Repeated submit and Escape cannot interrupt an in-flight replacement',async()=>{
  let finish;
  const f=fixture('PUSULA',async path=>path.endsWith('/connect')?new Promise(resolve=>finish=resolve):{});
  await f.open();f.enter();const saving=f.save();await f.save();
  let prevented=false;f.$('connectionDialog').listeners.cancel({preventDefault(){prevented=true;}});
  assert(prevented);assert.equal(f.calls.filter(c=>c.path.endsWith('/connect')).length,1);
  finish({});await saving;assert.equal(f.$('saveConnection').disabled,false);
});
