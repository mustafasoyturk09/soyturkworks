import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const html=await readFile(new URL('../src/app.html',import.meta.url),'utf8');

test('Pusula Excel preview is bounded, treats cells as text and clears completely',()=>{
 class Node{
  constructor(tag){this.tag=tag;this.children=[];this.textContent='';this.classes=new Set();this.classList={add:value=>this.classes.add(value),remove:value=>this.classes.delete(value)};}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  setAttribute(){}
  querySelector(selector){if(selector==='.dropzone')return this.drop;if(selector==='.pusula-excel-preview')return (this.drop||this).children.find(node=>node.className==='pusula-excel-preview')||null;return null;}
  remove(){this.parent.children=this.parent.children.filter(node=>node!==this);}
 }
 const step=new Node('section');step.drop=new Node('div');let reads=0;
 const context={window:{SWWorkspace:{companyId:'PUSULA'}},document:{getElementById:()=>step,createElement:tag=>new Node(tag)},console,XLSX:{utils:{decode_range:()=>({s:{r:0,c:0},e:{r:999999,c:10000}}),encode_cell:({r,c})=>{reads++;return r+':'+c;},format_cell:cell=>cell.v}}};
 vm.createContext(context);
 const start=html.lastIndexOf('function pusulaExcelPreview(');
 vm.runInContext(html.slice(start,html.indexOf('// ADIM 1: ESKİ',start)),context);
 const sheet={'!ref':'A1:ZZ999999','0:0':{v:'<img src=x onerror=alert(1)>'},'1:0':{v:'Fatura'}};
 context.pusulaExcelPreview(sheet,'deneme.xlsx','step1');
 assert.equal(reads,42);assert(step.classes.has('has-pusula-preview'));
 const preview=step.drop.children[0],table=preview.children[1],rows=table.children[0].children;
 assert.equal(rows.length,6);assert.equal(rows[0].children.length,7);assert.equal(rows[0].children[0].textContent,'<img src=x onerror=alert(1)>');
 context.pusulaExcelPreview(sheet,'yeni.xlsx','step1');assert.equal(step.drop.children.length,1);
 context.pusulaClearExcelPreview('step1');assert.equal(step.drop.children.length,0);assert(!step.classes.has('has-pusula-preview'));
 context.window.SWWorkspace.companyId='KIB';context.pusulaExcelPreview(sheet,'deneme.xlsx','step1');assert.equal(step.drop.children.length,0);
});
