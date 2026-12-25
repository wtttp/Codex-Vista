import {fontStore,fontCSS} from './fonts.mjs';
import {writeFileSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {createStore} from './wall-store.mjs';
import {mount} from './widget.mjs';
import {bind,isMain,css} from './bridge.mjs';
import {runSuite,exitCode} from './test-browser.mjs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
async function verify({dir,send,page}) {
 assert(isMain('app://-/index.html?hostId=local'));assert(!isMain('https://example.org'));assert.throws(()=>css(101));
 const {set,call}=await bind(send,page.targetId,u=>u==='about:blank');
 const {frameTree}=await call('Page.getFrameTree');
 const html='<html data-codex-window-type="electron"><style>:root{--padding-toolbar:16px}body{display:flex;margin:0;font:16px Arial}aside{width:260px}section{flex:1}article,form{box-sizing:border-box;margin:auto;padding:0 16px;max-width:768px}</style><aside>side</aside><section class="thread-scroll-container"><article data-thread-user-message-navigation-content><div class="MarkdownRoot-test"><p>abc</p><code>fn()</code><span class="katex" style="font-family:KaTeX_Main">X</span></div></article><footer data-thread-scroll-footer><form class="mx-auto w-full max-w-(--thread-body-max-width)"><div data-codex-composer-root><div class="ProseMirror" contenteditable="true">text</div></div></form></footer></section></html>';
 await call('Page.setDocumentContent',{frameId:frameTree.frame.id,html});
 for(const [width,n,expected] of [[2560,0,736],[2560,61,1403],[2560,70,1610],[2560,100,2268],[1200,61,736],[1000,61,708],[2560,0,736]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
  await set(n);
  const a=(await call('Runtime.evaluate',{expression:"['article div','form div','aside'].map(q=>{const e=document.querySelector(q);return [e.offsetWidth,getComputedStyle(e).fontSize]})",returnByValue:true})).result.value;
  console.log(width,n,a);assert.deepEqual(a,[[expected,'16px'],[expected,'16px'],[260,'16px']]);
 }
 const fontURL=pathToFileURL(join(dir,'fonts.json'));
 const cfg=pathToFileURL(join(dir,'test.json')); const sync=await mount(call,80,u=>u==='about:blank',createStore(cfg),fontStore(fontURL));
 await set(80);
 async function click(name){
   const {nodes}=await call('Accessibility.getFullAXTree');
   const node=nodes.find(x=>x.name?.value===name&&x.role.value==='button');
   assert(node,name);
   await call('DOM.scrollIntoViewIfNeeded',{backendNodeId:node.backendDOMNodeId});const {model}=await call('DOM.getBoxModel',{backendNodeId:node.backendDOMNodeId});
   const q=model.border;
   for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,x:(q[0]+q[4])/2,y:(q[1]+q[5])/2,button:'left',clickCount:1});
 }
 async function checkIcon(width){
   const {root}=await call('DOM.getDocument',{depth:-1,pierce:true});
   function lookup(n){return n.attributes?.includes('对话外观设置')?n:[...(n.shadowRoots||[]),...(n.children||[])].map(lookup).find(Boolean)}
   const button=lookup(root);
   assert(button?.attributes.some(x=>x.includes('对话宽度 '+width)));
   assert.deepEqual(button.children.map(x=>x.localName),['svg']);
   const {model}=await call('DOM.getBoxModel',{nodeId:button.nodeId});
   assert.equal(model.width,34);assert.equal(model.height,34);
   if(width!=='80%'||button.attributes.includes('true'))return;
   const {object}=await call('DOM.resolveNode',{nodeId:button.nodeId});
   const read=async()=> (await call('Runtime.callFunctionOn',{objectId:object.objectId,returnByValue:true,
     functionDeclaration:'function(){const b=getComputedStyle(this),i=getComputedStyle(this.firstChild);return [b.backgroundColor,b.borderTopWidth,b.boxShadow,i.transform,i.filter]}'})).result.value;
   assert.deepEqual(await read(),['rgba(0, 0, 0, 0)','0px','none','none','none']);
   const move=async(x,y)=>{
     await call('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
     await new Promise(r=>setTimeout(r,300));
   };
   await move(model.border[0]+17,model.border[1]+17);
   const hovered=await read();
   assert.match(hovered[3],/^matrix\(1\.1,/);
   assert.match(hovered[4],/drop-shadow/);
   await move(1,1);
   assert.deepEqual((await read()).slice(3),['none','none']);
 }
 for(const value of ['light','dark']){
   await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value}]});
   await checkIcon('80%');
 }
 await call('Emulation.setEmulatedMedia',{features:[]});
 await click('对话外观设置');
 for(const [name,old,next] of [['61%',80,61],['100%',61,100],['恢复原宽',100,0],['80%',0,80]]){
   await click(name);assert.equal(await sync(old),next);await set(next);await checkIcon(next?next+'%':'原宽');console.log('control',name,'OK');
 }
 const evalPage=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
 const pixel=async(x,y)=>{
   const {data}=await call('Page.captureScreenshot',{format:'png',clip:{x,y,width:2,height:2,scale:1}});
   const result=await call('Runtime.evaluate',{expression:"(async()=>{const b=await createImageBitmap(await (await fetch('data:image/png;base64,"+data+"')).blob());const c=document.createElement('canvas').getContext('2d');c.drawImage(b,0,0);return Array.from(c.getImageData(0,0,1,1).data)})()",awaitPromise:true,returnByValue:true});
   return result.result.value;
 };
 const baseline=await pixel(90,180);
 const image=await evalPage("(()=>{const c=document.createElement('canvas');c.width=400;c.height=300;const ctx=c.getContext('2d');ctx.fillStyle='red';ctx.fillRect(0,0,400,300);return c.toDataURL()})()");
 const local=join(dir,'test.png');writeFileSync(local,Buffer.from(image.split(',')[1],'base64'));
 const find=(n,check)=>check(n)?n:[...(n.shadowRoots||[]),...(n.children||[])].map(c=>find(c,check)).find(Boolean);
 async function field(nodeName,attr){
  const {root}=await call('DOM.getDocument',{depth:-1,pierce:true});
  const node=find(root,n=>n.nodeName===nodeName&&n.attributes?.includes(attr));
  assert(node,attr);return node.nodeId;
 }
 await call('DOM.setFileInputFiles',{nodeId:await field('INPUT','file'),files:[local]});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 for(let i=0;i<20&&!existsSync(cfg);i++){await wait(80);await sync(80)}
 const settings=()=>createStore(cfg).get();
 assert.equal(settings().options.alpha,85);
 const opacity=()=>evalPage("document.querySelector('[data-wideview-background]')?.style.opacity");
 await wait(120);assert.equal(await opacity(),'0.15');
 console.log('sidebar and chat',await pixel(90,180),await pixel(400,180));
 assert.deepEqual(await pixel(90,180),baseline);const rgb=await pixel(400,180);assert(rgb[0]>rgb[1]+25);
 // Switching chats may leave the old transcript mounted but invisible.
 async function checkViews(script,expected){
   await evalPage(script);await sync(80);await wait(100);
   const ids=await evalPage("Array.from(document.querySelectorAll('[data-wideview-background]'),e=>e.parentElement.id).sort()");
   assert.deepEqual(ids,expected);
   assert.deepEqual(await pixel(90,180),baseline);
   if(expected.length){const p=await pixel(400,180);assert(p[0]>p[1]+25)}
 }
 await checkViews(`(()=>{
   const a=document.querySelector('section');a.id='first';
   const b=a.cloneNode(true);b.id='second';b.querySelector('[data-wideview-background]')?.remove();
   b.style.isolation='';a.after(b);a.hidden=true;
 })()`,['second']);
 await checkViews("document.getElementById('first').hidden=false",['first','second']);
 await checkViews("document.getElementById('first').hidden=true;document.querySelector('#second article').remove()",['second']);
 await checkViews("document.getElementById('second').remove();document.getElementById('first').hidden=false",['first']);
 console.log('switch, split panes, empty chat, return OK');
 async function input(nodeId,value){
   const {object}=await call('DOM.resolveNode',{nodeId});
   await call('Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:"function(v){this.value=v;this.dispatchEvent(new Event('input'));this.dispatchEvent(new Event('change'))}",arguments:[{value}]});
   await wait(400);await sync(80);await wait(75);
 }
 async function openFonts(){
   const {root}=await call('DOM.getDocument',{depth:-1,pierce:true});
   const node=find(root,n=>n.nodeName==='DETAILS');
   const {object}=await call('DOM.resolveNode',{nodeId:node.nodeId});
   await call('Runtime.callFunctionOn',{objectId:object.objectId,functionDeclaration:"function(){this.open=true}"});
 }
 const typography=()=>evalPage("['article p','code','.ProseMirror','aside','.katex'].map(q=>{const s=getComputedStyle(document.querySelector(q));return [s.fontSize,s.fontFamily]})");
 const native=await typography();
 await openFonts();
 await input(await field('SELECT','正文字体'),'custom');
 await input(await field('INPUT','自定义正文字体'),'Microsoft JhengHei');
 assert.match((await typography())[0][1],/Microsoft JhengHei/);
 await input(await field('SELECT','正文字体'),'SimSun');
 await input(await field('SELECT','正文字号'),22);
 await input(await field('SELECT','代码字体'),'Consolas');
 await input(await field('SELECT','代码字号'),17);
 const styled=await typography();
 console.log('fonts',styled);
 assert.deepEqual(styled.map(t=>t[0]),['22px','17px','22px','16px','22px']);
 assert.match(styled[0][1],/SimSun/);assert.match(styled[1][1],/Consolas/);
 assert.equal(styled[4][1],native[4][1]);
 assert.deepEqual(styled[3],native[3]);
 assert.throws(()=>fontCSS({...fontStore(fontURL).read(),body:'a";color:red'}));
 assert.equal(fontStore(fontURL).read().bodySize,22);
 const dot='<section class="messaging-root" id="dot"><main class="thread-pane"><div class="conversation-viewport"><div class="messages-scroll" id="dot-scroll" style="height:780px"><div class="message-list"><div class="message-row"><div class="message-text">hello <code>test</code></div></div></div></div></div><div class="composer-wrap"><div data-dot-composer data-codex-composer-root><textarea></textarea></div></div></main></section>';
 await checkViews("document.querySelector('#first').hidden=true;document.querySelector('#first').insertAdjacentHTML('afterend',"+JSON.stringify(dot)+")",['dot-scroll']);
 assert.deepEqual(await evalPage("['.message-text','.message-text code','#dot textarea','aside'].map(q=>getComputedStyle(document.querySelector(q)).fontSize)"),['22px','17px','22px','16px']);
 await checkViews("document.querySelector('[data-dot-composer]').removeAttribute('data-dot-composer')",[]);
 assert.equal(await evalPage("getComputedStyle(document.querySelector('.message-text')).fontSize"),'16px');
 await checkViews("document.querySelector('#dot').remove();document.querySelector('#first').hidden=false",['first']);
 console.log('Dot background, typography, ordinary messages exclusion and return OK');
 await input(await field('INPUT','透明度'),60);
 assert.equal(await opacity(),'0.4');
 await input(await field('INPUT','模糊'),3);
 assert.equal(settings().options.blur,3);
 await click('右下');await wait(400);await sync(80);assert.equal(settings().options.x,100);
 for(const mode of ['contain','tile','stretch','native','cover']){
  const {root}=await call('DOM.getDocument',{depth:-1,pierce:true});
  await input(find(root,n=>n.nodeName==='SELECT'&&n.children?.some(c=>c.attributes?.includes('cover'))).nodeId,mode);assert.equal(settings().options.mode,mode);
 }
 await click('已开启');await sync(80);await wait(80);assert.equal(await opacity(),undefined);
 await click('已关闭');await sync(80);await wait(80);assert.equal(await opacity(),'0.4');
 await call('Page.setDocumentContent',{frameId:frameTree.frame.id,html});
 const next=await mount(call,79,u=>u==='about:blank',createStore(cfg),fontStore(fontURL));
 await wait(200);assert.equal(await opacity(),'0.4');
 assert.deepEqual(await typography(),styled);
 await click('对话外观设置');await openFonts();
 await click('恢复默认字体和字号');await next(79);await wait(80);
 assert.equal(fontStore(fontURL).read().bodySize,0);
 assert.deepEqual(await typography(),native);
 console.log('font change, restore and reset OK');
 await click('重置背景参数');await wait(400);await next(79);assert.equal(settings().options.alpha,85);
 await click('移除');await next(79);assert(!existsSync(cfg));assert.equal(await opacity(),undefined);
 assert(existsSync(local));console.log('image restore and removal OK');
}

try {
 await runSuite(verify);
} catch (error) {
 process.exitCode=exitCode(error);
 console.error(process.exitCode===2?'[环境故障]':'[功能测试失败]',error);
}
