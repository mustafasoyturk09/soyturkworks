import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../src/automation/app.js',import.meta.url),'utf8');
const render=source.slice(source.indexOf('async function renderNotifications(){'),source.indexOf('const notificationOptions='));
async function screen({standalone=false,permission='default',usable=true}={}){
 const nodes=new Map();
 const registration=usable?{pushManager:{getSubscription:async()=>null}}:null;
 const ctx=vm.createContext({pushWindow:{Notification:{permission}},navigator:{userAgent:'iPhone',platform:'iPhone',maxTouchPoints:5},window:{},Notification:{permission},matchMedia:()=>({matches:standalone}),registrationPromise:Promise.resolve(registration),pushEnvironment:()=>({ios:true,standalone,supported:usable}),preferenceRequest:0,company:'PUSULA',state:{},devices:[],deviceStateKnown:false,pushId:null,selectedEvents:new Set(),$:id=>{if(!nodes.has(id))nodes.set(id,{hidden:false,disabled:false,textContent:'',innerHTML:''});return nodes.get(id)},api:async path=>path==='devices'?{devices:[{id:'mac',active:true,name:'Mac’im'}]}:path==='events'?{events:[]}:{preferences:{}},pushURL:x=>x,apiURL:(id,x)=>x,renderNotificationPreferences(){},subscriptionId:async()=>'',icon:()=>'',escape:String,datetime:String,renderEventHistory(){},updateEventSelection(){},renderTrackingStatus(){}});
 vm.runInContext(render+'\nthis.renderNotifications=renderNotifications;',ctx);
 await ctx.renderNotifications();return nodes;
}
test('Mac bağlı olsa da iPhone Safari kurulum adımları gösterilir',async()=>{const nodes=await screen();assert.equal(nodes.get('pushSetupSteps').hidden,false);assert.match(nodes.get('pushSetupSteps').innerHTML,/Ana Ekrana Ekle/);assert.equal(nodes.get('enablePush').hidden,true)});
test('Ana ekrandaki iPhone uygulamasında cihaz bağlama düğmesi görünür',async()=>{const nodes=await screen({standalone:true});assert.equal(nodes.get('enablePush').hidden,false);assert.equal(nodes.get('enablePush').disabled,false);assert.match(nodes.get('enablePush').textContent,/iPhone/)});
test('Mac bağlı olması iPhone bildirim izni hatasını gizlemez',async()=>{const nodes=await screen({standalone:true,permission:'denied'});assert.match(nodes.get('pushStatus').textContent,/izni kapalı/);assert.equal(nodes.get('enablePush').disabled,true)});

test('Embedded screen uses top-level iPhone push service',async()=>{
 const permissionCalls=[],registrations=[],sub={endpoint:'https://example.test/push',toJSON(){return {endpoint:this.endpoint}}};
 const registration={pushManager:{getSubscription:async()=>null,subscribe:async()=>sub}};
 const parent={navigator:{userAgent:'iPhone',platform:'iPhone',standalone:true,serviceWorker:{register:(url,options)=>{registrations.push([url,options.scope]);return Promise.resolve(registration)},ready:Promise.resolve(registration)}},Notification:{permission:'default',requestPermission:()=>{permissionCalls.push(true);return Promise.resolve('granted')}},PushManager:function(){},matchMedia:()=>({matches:true})};
 const context=vm.createContext({window:{SW_EMBEDDED:true,parent},URLSearchParams,Promise,deviceName:()=> 'iPhone',publicBytes:()=>new Uint8Array(),pushURL:x=>x,api:async (action,body)=>action==='config'?{publicKey:'test'}:{id:'phone',created:true},pushId:null});
 const boot=source.slice(source.indexOf('const pushWindow='),source.indexOf('const date=ms=>'));
 const environment=source.slice(source.indexOf('function pushEnvironment(){'),source.indexOf('async function renderNotifications(){'));
 const connect=source.slice(source.indexOf('async function connectPushForAll(){'),source.indexOf("$('enablePush').onclick"));
 vm.runInContext(boot+'\n'+environment+'\n'+connect+'\nthis.connectPushForAll=connectPushForAll;this.pushEnvironment=pushEnvironment;',context);
 assert.equal(context.pushEnvironment().supported,true);const result=await context.connectPushForAll();assert.equal(result.ready,true);assert.equal(result.id,'phone');assert.deepEqual(registrations,[['/push-sw.js','/']]);assert.equal(permissionCalls.length,1);
});
