import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const html=await readFile(new URL('../src/app.html',import.meta.url),'utf8');

test('Pusula Excel preview is bounded, treats cells as text and clears completely',()=>{
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.style={};this.dataset={};this.handlers={};this.scrollTop=0;this.scrollLeft=0;this.clientHeight=110;this.clientWidth=320;this.classes=new Set();this.classList={add:value=>this.classes.add(value),remove:value=>this.classes.delete(value)};}
  append(...nodes){for(const node of nodes){if(node.tag==='fragment'){this.append(...node.children);continue;}node.parent=this;this.children.push(node);}}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  addEventListener(name,fn){this.handlers[name]=fn;}
  setAttribute(){}
  querySelector(selector){if(selector==='.dropzone')return this.drop;if(selector==='.pusula-excel-preview')return (this.drop||this).children.find(node=>node.className==='pusula-excel-preview')||null;return null;}
  remove(){this.parent.children=this.parent.children.filter(node=>node!==this);}
 }
 const step=new Node('section');step.drop=new Node('div');let reads=0;
 const context={window:{SWWorkspace:{companyId:'PUSULA'}},document:{getElementById:()=>step,createElement:tag=>new Node(tag),createDocumentFragment:()=>new Node('fragment')},console,XLSX:{utils:{decode_range:()=>({s:{r:0,c:0},e:{r:999999,c:10000}}),encode_cell:({r,c})=>{reads++;return r+':'+c;},format_cell:cell=>cell.v}}};
 vm.createContext(context);
 const start=html.lastIndexOf('function pusulaExcelPreview(');
 vm.runInContext(html.slice(start,html.indexOf('// ADIM 1: ESKİ',start)),context);
 const sheet={'!ref':'A1:ZZ999999','0:0':{v:'<img src=x onerror=alert(1)>'},'1:0':{v:'Fatura'}};
 context.pusulaExcelPreview(sheet,'deneme.xlsx','step1');
 assert(reads<=80);assert(step.classes.has('has-pusula-preview'));
 const preview=step.drop.children[0],viewport=preview.children[1],canvas=viewport.children[0];
 assert.equal(canvas.children[0].textContent,'<img src=x onerror=alert(1)>');assert(canvas.children.length<=80);
 const firstReads=reads;viewport.scrollTop=220;viewport.scrollLeft=224;viewport.handlers.scroll();assert(reads-firstReads<=80);assert.equal(canvas.children[0].style.top,'198px');
 context.pusulaExcelPreview(sheet,'yeni.xlsx','step1');assert.equal(step.drop.children.length,1);
 context.pusulaClearExcelPreview('step1');assert.equal(step.drop.children.length,0);assert(!step.classes.has('has-pusula-preview'));
 const oldDecode=context.XLSX.utils.decode_range;
 context.XLSX.utils.decode_range=()=>({s:{r:0,c:0},e:{r:2,c:6}});
 const reference={'!ref':'A1:G3','!merges':[{s:{r:0,c:0},e:{r:0,c:6}}],'0:0':{v:'01.11.2026 - 26.11.2026 PUSULA'},'1:0':{v:'Fatura No',s:{fgColor:{rgb:'00CCFF'}}},'2:4':{v:'72.000,00',s:{fgColor:{rgb:'FFFFFF00'}}}};
 context.pusulaExcelPreview(reference,'islenmis.xlsx','step1');
 const referencePreview=step.drop.children[0],referenceViewport=referencePreview.children[1],referenceCanvas=referenceViewport.children[0];referenceViewport.clientWidth=1200;referencePreview._draw();
 assert.equal(referenceCanvas.children[0].textContent,'01.11.2026 - 26.11.2026 PUSULA');assert.equal(referenceCanvas.children[0].style.width,'1080px');
 assert.equal(referenceCanvas.children.find(el=>el.style.top==='22px'&&el.style.left==='0px').style.backgroundColor,'#00CCFF');
 assert.equal(referenceCanvas.children.find(el=>el.style.top==='44px'&&el.style.left==='700px').style.backgroundColor,'#FFFF00');
 context.pusulaClearExcelPreview('step1');context.XLSX.utils.decode_range=oldDecode;
 context.detectedTitle='Fatura listesi';
 const sample=[{fatno:'A',tarih:'01.01.2026',unvan:'Firma',tip:'Sat??',tutar:100,birim:'TRY',yanit:'Yanıt gerekmez',islendi:false,isRet:false},{fatno:'B',tip:'İade',tutar:20,birim:'USD',yanit:'Kabul',islendi:true,isRet:false},{fatno:'C',tip:'Sat??',tutar:30,birim:'EUR',yanit:'RET',islendi:false,isRet:true}];
 context.pusulaExcelPreview(null,'ham.xlsx','step2',sample);
 const output=step.drop.children[0],outputViewport=output.children[1],outputCanvas=outputViewport.children[0];outputViewport.clientWidth=1200;output._draw();
 const cell=(row,col)=>outputCanvas.children.find(el=>el.style.top===row*22+'px'&&el.style.left===col+'px');
 assert.equal(cell(0,0).textContent,'FATURA LİSTESİ');assert.equal(cell(1,0).textContent,'Fatura No');
 assert.equal(cell(2,915).textContent,'YENİ GELEN');assert.match(cell(2,915).className,/is-output-new/);
 assert.match(cell(3,700).className,/is-output-done/);assert.match(cell(3,570).className,/is-output-return/);assert.match(cell(3,825).className,/is-output-usd/);
 assert.equal(cell(4,915).textContent,'RET');assert.match(cell(4,0).className,/is-output-ret/);
 sample[0].islendi=true;output._draw();assert.equal(cell(2,915).textContent,'Yanıt gerekmez');assert.match(cell(2,700).className,/is-output-done/);
 context.pusulaClearExcelPreview('step1');
 for(const companyId of ['KIB','COMED','DIJITAL_GARAJ','KIB_DIJITAL']){context.window.SWWorkspace.companyId=companyId;context.pusulaExcelPreview(sheet,'deneme.xlsx','step1');assert.equal(step.drop.children.length,1);context.pusulaClearExcelPreview('step1');}
});

test('comparison shows each invoice once while counting overlapping categories',()=>{
 const context={normFatno:value=>String(value).replace(/\s+/g,'').toUpperCase()};vm.createContext(context);
 const start=html.lastIndexOf('function ef115Status('),end=html.indexOf('function pusulaComparisonDialog(',start);
 vm.runInContext(html.slice(start,end),context);
 const fresh={fatno:'A',tip:'Temel',yanit:'',isRet:false},freshReturn={fatno:'B',tip:'İade',yanit:'',isRet:false},oldReturn={fatno:'C',tip:'İade',yanit:'',isRet:false},rejected={fatno:'D',tip:'Temel',yanit:'RET',isRet:true},old={fatno:'E',tip:'Temel',yanit:'',isRet:false};
 const result=context.pusulaComparisonGroups([fresh,freshReturn,oldReturn,rejected,old],new Set(['C','E']));
 assert.equal(result.fresh.length,2);assert.equal(result.returns.length,2);assert.equal(result.rejected.length,1);assert.equal(result.visible.length,4);assert.equal(new Set(result.visible).size,4);
 assert.deepEqual([...context.pusulaComparisonRows(result,'new')],[fresh,freshReturn]);assert.deepEqual([...context.pusulaComparisonRows(result,'return')],[freshReturn,oldReturn]);assert.deepEqual([...context.pusulaComparisonRows(result,'rejected')],[rejected]);assert.deepEqual([...context.pusulaComparisonRows(result,'')],[fresh,freshReturn,oldReturn,rejected]);
});
