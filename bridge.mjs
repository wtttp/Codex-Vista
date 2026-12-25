import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
const sheet=readFileSync(new URL('./wide.css',import.meta.url),'utf8');
// Limit room styles to Dot. Normal messaging, floating previews and reply threads share its layout.
export const dotPane='.messaging-root:not([data-floating]) .thread-pane:not([inert],[aria-hidden="true"])'+
  ':is(:has([data-dot-composer]),:has(.message-row[data-dot-message]):not(:has([data-role="composer"])))';
export const workForm='form[data-thread-find-composer="true"][data-composer-placement]:not([data-chatgpt-composer])';
export function css(n){
 if(!Number.isInteger(n)||n<30||n>100)throw Error('percent');
 return sheet.replaceAll('PERCENT_VALUE',n+'%').replaceAll('DOT_PANE',dotPane).replaceAll('WORK_FORM',workForm);
}
export function connect(exe,args=[]){
 const child=spawn(exe,['--remote-debugging-pipe',...args],{stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:false});
 const [, , ,tx,rx]=child.stdio;
 let id=0,buffer='',broken=false;
 const pending=new Map();
 function fail(){
   broken=true;
   for(const p of pending.values())p(null);
   pending.clear();
 }
 child.on('error',fail);child.on('exit',fail);
 tx.on('error',fail);rx.on('error',fail);rx.on('end',fail);
 rx.setEncoding('utf8');
 rx.on('data',chunk=>{
   buffer+=chunk;
   let end;
   while((end=buffer.indexOf('\0'))>=0){
     const str=buffer.slice(0,end);buffer=buffer.slice(end+1);
     if(!str.includes('"id"'))continue;
     try{const msg=JSON.parse(str);pending.get(msg.id)?.(msg.result)}catch{}
   }
 });
 function send(method,params={},sessionId){
   return new Promise((resolve,reject)=>{
     if(broken)return reject(Error('pipe'));
     const key=++id;
     function finish(data){
       clearTimeout(timer);pending.delete(key);
       if(data==null)reject(Error(method));else resolve(data);
     }
     const timer=setTimeout(()=>finish(null),5000);
     pending.set(key,finish);
     tx.write(JSON.stringify({id:key,method,params,sessionId})+'\0');
   });
 }
 return {child,send};
}
export function isMain(url){return /^app:\/\/-\/(?:index|detached-window)\.html(?:[?#]|$)/.test(url)}
export async function bind(send,targetId,check=isMain){
 const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
 const call=(m,p)=>send(m,p,sessionId);
 try{
   const {frameTree}=await call('Page.getFrameTree');
   if(!check(frameTree.frame.url))throw Error('unexpected target');
   await call('DOM.enable');await call('CSS.enable');
   const {styleSheetId}=await call('CSS.createStyleSheet',{frameId:frameTree.frame.id,force:true});
   const set=n=>call('CSS.setStyleSheetText',{styleSheetId,text:n===0?'':css(n)});
   return {call,set,detach:()=>send('Target.detachFromTarget',{sessionId})};
 }catch(e){await send('Target.detachFromTarget',{sessionId}).catch(()=>{});throw e}
}
