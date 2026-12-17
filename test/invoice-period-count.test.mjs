import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../src/automation/app.js',import.meta.url),'utf8');
const section=(start,end)=>source.slice(source.indexOf(start),source.indexOf(end));

test('Period cards count only new and waiting invoices, including after marking and undo',()=>{
  const summary={monthly:{'2026-11':{total:103,fresh:0,waiting:0,done:103,rejected:0},'2026-12':{total:54,fresh:4,waiting:3,done:45,rejected:2}}};
  const node={innerHTML:''};
  const context=vm.createContext({company:'PUSULA',month:'2026-11',info:()=>summary,localMonth:()=> '2026-12',previousMonth:()=> '2026-11',monthName:m=>m,escape:s=>s,icon:()=>'',monthCounts:()=>summary.monthly['2026-11'],$:()=>node});
  vm.runInContext(section('function pendingInvoiceCount(', 'function updateButtons(')+section('function renderInvoiceSummary(', 'function renderArchiveMonths('),context);
  const counts=()=>[...node.innerHTML.matchAll(/<em>(\d+)<\/em>/g)].map(m=>Number(m[1]));
  context.renderInvoiceSummary();assert.deepEqual(counts(),[0,7]);
  summary.monthly['2026-12'].fresh=0;summary.monthly['2026-12'].waiting=0;context.renderInvoiceSummary();assert.deepEqual(counts(),[0,0]);
  summary.monthly['2026-11'].waiting=1;context.renderInvoiceSummary();assert.deepEqual(counts(),[1,0]);
});
