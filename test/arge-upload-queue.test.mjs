import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const months=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

test('separate drops are processed in order while the first drop is still running', async () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  let bulkInProgress=false;'),source.indexOf('  bulkInput.addEventListener',source.indexOf('  let bulkInProgress=false;')));
 const saved=[]; let release;
 const gate=new Promise(resolve=>{release=resolve;});
 const context={validYear:()=>2026,month:{value:'10'},clearGeneration:0,autoRunning:false,autoPending:false,
  extraTypes:{other:{id:'other'}},workFeedback:{},setFeedback(){},say(){},scheduleAuto(){},async refresh(){},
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
 const context={validYear:()=>2026,month:{value:'10'},clearGeneration:0,autoRunning:false,autoPending:false,extraTypes:{other:{id:'other'}},workFeedback:{},setFeedback(){},say(){},scheduleAuto(){},async refresh(){},async classifyFile(){await gate;return {id:'pdf'};},async addFiles(type,files){saved.push(files[0].name);return true;}};
 vm.createContext(context);vm.runInContext(code,context);
 const pending=context.addBulk([{name:'first'}]);await context.addBulk([{name:'second'}]);context.month.value='11';release();await pending;
 assert.deepEqual(saved,[]);
});

test('bulk upload identifies Excel and PDF documents from their contents', async () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  const normalized ='),source.indexOf('  let bulkInProgress=false;'));
 const ids=['dagilim','adamay','payroll','5746','sgdp','tahakkuk'];
 const excel=vm.createContext({});
 vm.runInContext(readFileSync('vendor/xlsx.full.min.js','utf8'),excel);
 const {XLSX}=excel;
 const book=(sheets)=>{
  const workbook=XLSX.utils.book_new();
  for (const [name,rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(rows),name);
  return XLSX.write(workbook,{type:'array',bookType:'xlsx'});
 };
 const context={months,excelExtension:/\.(xlsx|xlsm|xls)$/i,types:ids.map(id=>({id})),extraTypes:{other:{id:'other'},muhsgk:{id:'muhsgk'}},window:{
  XLSX,
  pdfjsLib:{getDocument({data}){return {promise:Promise.resolve({numPages:1,async getPage(){return {async getTextContent(){return {items:[{str:data}]};}};},async destroy(){}})};}}
 }};
 vm.createContext(context);vm.runInContext(code,context);
 const file=(name,content)=>({name,async arrayBuffer(){return content;}});
 for (const [name,content,id] of [
  ['belge-1.xlsx',book({Liste:[['EKİM'],['Adı','Soyadı','Mesai\nKazançları Toplamı (Brüt)','Ödemeler\nToplamı']]}),'payroll'],
  ['belge-2.xlsx',book({Sheet:[['EKİM/2027'],['ADI','SOYADI','MESAİ KAZANÇLARI'],...Array.from({length:105},()=>['Örnek','Kişi',10]),[null,null,'TOPLAM ADAM/AY']]}),'dagilim'],
  ['belge-3.xlsx',book({'Adam Ay':[['Sıra',null,'Ekim',null,'Kasım'],[null,null,9230035,9230019,'PARGEM 12'],[1,'Örnek Kişi',1,0,1]],Özet:[['Özet']]}),'adamay'],
  ['belge-4.xlsx',book({Sheet:[['Aylık Toplam','Ekim'],[null,null],['Örnek',1]]}),'other'],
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

test('missing list uses saved originals in the selected month', () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  let missingPeriod'),source.indexOf('  function renderLoose('));
 const list={children:[],replaceChildren(){this.children=[];},append(item){this.children.push(item);}};
 const panel={hidden:true,classList:{toggle(name,value){panel.complete=value;},add(){},remove(){}}};
 const context={$:selector=>selector==='#ag-missing'?panel:list,month:{value:'10'},validYear:()=>2026,months,document:{createElement(){return {};}},clearTimeout,setTimeout,bulkInProgress:false};
 vm.createContext(context);vm.runInContext(code,context);
 const labels=()=>list.children.map(item=>item.textContent);
 context.renderMissing([{id:'a',month:10,type:'adamay'},{id:'b',month:10,type:'muhsgk'},{id:'old',month:10,type:'payroll'},{id:'derived',month:10,type:'dagilim',derivedFrom:'signature'},{id:'c',month:11,type:'dagilim'}]);
 assert.equal(labels().includes('Ar-Ge Adam/Ay'),false);
 assert.equal(labels()[0],'Muhtasar Tahakkuk Fişi');
 assert.equal(labels().includes('Ekim Tahakkuk Listesi'),false);
 assert.ok(labels().includes('Ar-Ge Dağılım Excel’i'));
 context.month.value='11';context.renderMissing([]);
 assert.equal(labels()[0],'Ar-Ge Adam/Ay');assert.ok(labels().includes('Kasım Tahakkuk Listesi'));
 context.month.value='';context.renderMissing([]);assert.equal(panel.hidden,true);
});

test('completed missing panel dissolves only after queued uploads finish', () => {
 const source=readFileSync('src/arge.js','utf8');
 const code=source.slice(source.indexOf('  let missingPeriod'),source.indexOf('  function renderLoose('));
 const list={children:[],replaceChildren(){this.children=[];},append(item){this.children.push(item);}};
 const classes=new Set();const panel={hidden:true,classList:{toggle(name,value){value?classes.add(name):classes.delete(name);},add(name){classes.add(name);},remove(name){classes.delete(name);}}};
 let dismiss;const context={$:selector=>selector==='#ag-missing'?panel:list,month:{value:'10'},validYear:()=>2026,months,document:{createElement(){return {};}},clearTimeout(){},setTimeout(fn){dismiss=fn;return 1;},bulkInProgress:true};
 vm.createContext(context);vm.runInContext(code,context);context.renderMissing([]);
 const types=['adamay','muhsgk','muhsgkThk','payroll','dagilim','service5510','5746','sgdp','sgk5510','tahakkuk','sgkSgdp'];
 const records=types.map((type,id)=>({id,month:10,type}));
 context.renderMissing(records);assert.equal(panel.hidden,false);assert.equal(classes.has('is-dissolving'),false);
 context.bulkInProgress=false;context.renderMissing(records);assert.equal(classes.has('is-dissolving'),true);dismiss();assert.equal(panel.hidden,true);
});
