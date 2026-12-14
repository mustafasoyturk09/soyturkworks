import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../src/app.html',import.meta.url),'utf8');
const start=html.indexOf('\nfunction swInvoiceFolderMonth('),end=html.indexOf('\nfunction ef115Render()',start);
const makeNode=(tag='svg')=>({tag,dataset:{},children:[],setAttribute(k,v){this[k]=v;},append(child){this.children.push(child);},replaceChildren(){this.children=[];}});
test('Folder labels show the selected Turkish month, fit all three spines and update without duplication',()=>{
 const svgs=[makeNode(),makeNode()];
 const document={querySelectorAll:()=>svgs,createElementNS:(_,tag)=>makeNode(tag)};
 const efMonthly={label:month=>new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',month:'long',year:'numeric'}).format(new Date(month+'-15T12:00:00Z')).toLocaleUpperCase('tr-TR')};
 const context=vm.createContext({document,efMonthly});vm.runInContext(html.slice(start,end),context);
 for(let m=1;m<=12;m++){
  const month='2026-'+String(m).padStart(2,'0'),name=efMonthly.label(month).split(/\s+/)[0];context.swInvoiceFolderMonth(month);
  for(const svg of svgs){assert.equal(svg.dataset.month,month);assert.equal(svg.children.filter(x=>x.tag==='path').length,3);const text=svg.children.filter(x=>x.tag==='text');assert.equal(text.length,name.length*3);for(let i=0;i<3;i++){const letters=text.slice(i*name.length,(i+1)*name.length);assert.equal(letters.map(x=>x.textContent).join(''),name);assert(letters.every(x=>Number(x['font-size'])>0));const midpoint=(Number(letters[0].y)+Number(letters.at(-1).y))/2;assert(Math.abs(midpoint-[59,63,66][i])<1e-9);}}
 }
 const before=svgs[0].children[0];context.swInvoiceFolderMonth('2026-12');assert.equal(svgs[0].children[0],before);
});
