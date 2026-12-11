import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
test('A combined push shows the firms separately and does not repeat a visible result',async()=>{
 const handlers={},shown=[],existing=[{tag:'first',title:'Pusula',body:'Ekim 2'}];
 const self={addEventListener:(name,fn)=>handlers[name]=fn,registration:{getNotifications:async()=>existing,showNotification:async(title,options)=>shown.push({title,...options})},navigator:{},location:{origin:'https://soyturkworks.com'}};
 vm.runInNewContext(readFileSync(new URL('../src/push-sw.js',import.meta.url),'utf8'),{self,URL,Date});
 let pending;handlers.push({data:{json:()=>({title:'KIB',body:'Kasim 3',tag:'second',kind:'company-result',url:'/workspace/KIB/takip/',batch:[{title:'Pusula',body:'Ekim 2',tag:'first',kind:'company-result',url:'/workspace/PUSULA/takip/'},{title:'Comed',body:'Ekim 1',tag:'third',kind:'company-result',url:'/workspace/COMED/takip/'}]})},waitUntil:p=>pending=p});
 await pending;assert.deepEqual(shown.map(n=>n.title),['Comed','KIB']);assert.equal(shown[0].body,'Ekim 1');assert.equal(shown[1].tag,'second');
});
