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
  extraTypes:{other:{id:'other'}},say(){},scheduleAuto(){},async refresh(){},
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
 const context={validYear:()=>2026,month:{value:'10'},clearGeneration:0,autoRunning:false,autoPending:false,extraTypes:{other:{id:'other'}},say(){},scheduleAuto(){},async refresh(){},async classifyFile(){await gate;return {id:'pdf'};},async addFiles(type,files){saved.push(files[0].name);return true;}};
 vm.createContext(context);vm.runInContext(code,context);
 const pending=context.addBulk([{name:'first'}]);await context.addBulk([{name:'second'}]);context.month.value='11';release();await pending;
 assert.deepEqual(saved,[]);
});

test('bulk upload identifies Excel and PDF documents from their contents', async () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  const normalized ='),source.indexOf('  let bulkInProgress=false;'));
 const ids=['dagilim','adamay','payroll','5746','sgdp','tahakkuk'];
 const context={types:ids.map(id=>({id})),extraTypes:{other:{id:'other'},muhsgk:{id:'muhsgk'}},window:{
  XLSX:{read(bytes){return {SheetNames:['Sheet'],Sheets:{Sheet:bytes}};},utils:{sheet_to_csv(sheet){return sheet;}}},
  pdfjsLib:{getDocument({data}){return {promise:Promise.resolve({numPages:1,async getPage(){return {async getTextContent(){return {items:[{str:data}]};}};},async destroy(){}})};}}
 }};
 vm.createContext(context);vm.runInContext(code,context);
 const file=(name,content)=>({name,async arrayBuffer(){return content;}});
 for (const [name,content,id] of [
  ['ucret.xlsx','Mesai\nKazançları Toplamı,Ödemeler\nToplamı','payroll'],
  ['dagilim.xlsx','KAZANÇ,TOPLAM ADAM/AY','dagilim'],
  ['proje.xlsx','PROJE,ADAM AY','adamay'],
  ['bir.pdf','SİGORTALI HİZMET LİSTESİ KANUN 5746','5746'],
  ['iki.pdf','SGDP SİGORTALI HİZMET LİSTESİ','sgdp'],
  ['uc.pdf','SİGORTALI HİZMET LİSTESİ BELGE ÇEŞİDİ : 02 KANUN 00000','sgdp'],
  ['5510-tahakkuk.pdf','TAHAKKUK FİŞİ 5510 5746','tahakkuk']
 ]) assert.equal((await context.classifyFile(file(name,content))).id,id,name);
});

test('bulk upload distinguishes declaration, receipt and 5510 service list', async () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  const normalized ='),source.indexOf('  let bulkInProgress=false;'));
 const context={types:['5746','sgdp'].map(id=>({id})),extraTypes:Object.fromEntries(['other','muhsgk','muhsgkThk','service5510'].map(id=>[id,{id}])),window:{pdfjsLib:{getDocument({data}){return {promise:Promise.resolve({numPages:1,async getPage(){return {async getTextContent(){return {items:[{str:data}]};}};},async destroy(){}})};}}}};
 vm.createContext(context);vm.runInContext(code,context);
 for(const [name,content,id] of [
  ['034_MUHSGK.xml_BYN.pdf','MUHTASAR BEYANNAME','muhsgk'],
  ['034_MUHSGK.xml_THK.pdf','MUHTASAR BEYANNAME TAHAKKUK','muhsgkThk'],
  ['Ekim SGK Hizmet Listesi-5510.pdf','SİGORTALI HİZMET LİSTESİ 5510','service5510']
 ]) assert.equal((await context.classifyFile({name,async arrayBuffer(){return content;}})).id,id);
});

test('missing list updates for active files, partial declarations and selected month', () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  let missingPeriod'),source.indexOf('  function renderLoose('));
 const list={children:[],replaceChildren(){this.children=[];},append(item){this.children.push(item);}};
 const panel={hidden:true,classList:{toggle(name,value){panel.complete=value;},add(){},remove(){}}};
 const context={$:selector=>selector==='#ag-missing'?panel:list,month:{value:'10'},validYear:()=>2026,months:['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'],activePreviews:new Set(['a','b']),document:{createElement(){return {};}},clearTimeout,setTimeout,bulkInProgress:false};
 vm.createContext(context);vm.runInContext(code,context);
 const labels=()=>list.children.map(item=>item.textContent);
 context.renderMissing([{id:'a',month:10,type:'adamay'},{id:'b',month:10,type:'muhsgk'},{id:'old',month:10,type:'payroll'}]);
 assert.equal(labels().includes('Ar-Ge Adam/Ay'),false);
 assert.equal(labels()[0],'Muhtasar Tahakkuk Fişi');
 assert.equal(labels()[1],'Ekim Tahakkuk Listesi');
 context.month.value='11';context.renderMissing([]);
 assert.equal(labels()[0],'Ar-Ge Adam/Ay');assert.ok(labels().includes('Kasım Tahakkuk Listesi'));
 context.month.value='';context.renderMissing([]);assert.equal(panel.hidden,true);
});

test('completed missing panel dissolves only after queued uploads finish', () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  let missingPeriod'),source.indexOf('  function renderLoose('));
 const list={children:[],replaceChildren(){this.children=[];},append(item){this.children.push(item);}};
 const classes=new Set();const panel={hidden:true,classList:{toggle(name,value){value?classes.add(name):classes.delete(name);},add(name){classes.add(name);},remove(name){classes.delete(name);}}};
 let dismiss;const context={$:selector=>selector==='#ag-missing'?panel:list,month:{value:'10'},validYear:()=>2026,months:Array(12).fill('Ekim'),activePreviews:new Set(),document:{createElement(){return {};}},clearTimeout(){},setTimeout(fn){dismiss=fn;return 1;},bulkInProgress:true};
 vm.createContext(context);vm.runInContext(code,context);context.renderMissing([]);
 const types=['adamay','muhsgk','muhsgkThk','payroll','dagilim','service5510','5746','sgdp','sgk5510','tahakkuk','sgkSgdp'];
 const records=types.map((type,id)=>({id,month:10,type}));records.forEach(item=>context.activePreviews.add(item.id));
 context.renderMissing(records);assert.equal(panel.hidden,false);assert.equal(classes.has('is-dissolving'),false);
 context.bulkInProgress=false;context.renderMissing(records);assert.equal(classes.has('is-dissolving'),true);dismiss();assert.equal(panel.hidden,true);
});
