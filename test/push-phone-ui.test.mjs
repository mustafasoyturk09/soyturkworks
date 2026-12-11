import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/automation/app.js',import.meta.url),'utf8');
const render=source.slice(source.indexOf('async function renderNotifications(){'),source.indexOf('const notificationOptions='));
async function screen({standalone=false,permission='default',usable=true}={}){
 const nodes=new Map();
 const registration=usable?{pushManager:{getSubscription:async()=>null}}:null;
 const ctx=vm.createContext({navigator:{userAgent:'iPhone',platform:'iPhone',maxTouchPoints:5},window:{},Notification:{permission},matchMedia:()=>({matches:standalone}),registrationPromise:Promise.resolve(registration),pushEnvironment:()=>({ios:true,standalone,supported:usable}),preferenceRequest:0,company:'PUSULA',state:{},devices:[],deviceStateKnown:false,pushId:null,selectedEvents:new Set(),$:id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,disabled:false,textContent:'',innerHTML:''});return nodes.get(id)},api:async path=>path==='devices'?{devices:[{id:'mac',active:true,name:'Mac’im'}]}:path==='events'?{events:[]}:{preferences:{}},pushURL:x=>x,apiURL:(id,x)=>x,renderNotificationPreferences(){},subscriptionId:async()=>'',icon:()=>'',escape:String,datetime:String,renderEventHistory(){},updateEventSelection(){},renderTrackingStatus(){}});
 vm.runInContext(render+'\nthis.renderNotifications=renderNotifications;',ctx);
 await ctx.renderNotifications();return nodes;
}
test('Mac bağlı olsa da iPhone Safari kurulum adımları gösterilir',async()=>{const nodes=await screen();assert.equal(nodes.get('pushSetupSteps').hidden,false);assert.match(nodes.get('pushSetupSteps').innerHTML,/Ana Ekrana Ekle/);assert.equal(nodes.get('enablePush').hidden,true)});
test('Ana ekrandaki iPhone uygulamasında cihaz bağlama düğmesi görünür',async()=>{const nodes=await screen({standalone:true});assert.equal(nodes.get('enablePush').hidden,false);assert.equal(nodes.get('enablePush').disabled,false);assert.match(nodes.get('enablePush').textContent,/iPhone/)});
test('Mac bağlı olması iPhone bildirim izni hatasını gizlemez',async()=>{const nodes=await screen({standalone:true,permission:'denied'});assert.match(nodes.get('pushStatus').textContent,/izni kapalı/);assert.equal(nodes.get('enablePush').disabled,true)});
