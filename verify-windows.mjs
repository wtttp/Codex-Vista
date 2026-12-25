import {runSuite,exitCode} from './test-browser.mjs';
import {bind,isMain} from './bridge.mjs';
import {mount} from './widget.mjs';
import {windowManager} from './windows.mjs';
import {setTimeout as wait} from 'node:timers/promises';
import assert from 'node:assert/strict';

async function verify({send,page}){
 assert(isMain('app://-/index.html?detached=1'));
 assert(isMain('app://-/detached-window.html#chat'));
 assert(!isMain('https://example.org/index.html'));
 assert(!isMain('app://-/settings.html'));
 const cls='mx-auto w-full max-w-(--thread-body-max-width)';
 const contents='<div data-codex-composer-root><div data-composer-body style="min-height:24px"></div></div>';
 const foot='<div data-pip-obstacle="thread-footer" class="'+cls+'">';
 const head='<html data-codex-window-type="electron"><style>:root{--padding-toolbar:16px}body{display:flex;margin:0}aside{width:260px}section{flex:1}article,.mx-auto{box-sizing:border-box;margin:auto;padding:0 16px;max-width:768px}.thread-composer-column{display:contents}</style><aside></aside><section><article data-thread-user-message-navigation-content><div id="body"></div></article>';
 const cases=[['ordinary','<footer data-thread-scroll-footer><div class="thread-composer-column">'+foot+contents+'</div></div></footer>'],['generic footer','<footer data-thread-scroll-footer>'+foot+'<div data-composer-body style="min-height:24px"></div></div></footer>'],['separate wrapper','<div class="'+cls+' pb-(--thread-composer-bottom-inset)">'+contents+'</div>'],['compact','<footer data-thread-scroll-footer><div data-pip-obstacle="thread-footer"><div class="mx-auto w-full max-w-3xl">'+contents+'</div></div></footer>']];

 const blank=url=>url==='about:blank';
 const create=async()=> (await send('Target.createTarget',{url:'about:blank',newWindow:true})).targetId;
 async function prepare(id,width,markup){
   const {call}=await bind(send,id,blank);
   const ev=async expression=>(await call('Runtime.evaluate',{expression,returnByValue:true})).result.value;
   const {frameTree}=await call('Page.getFrameTree');
   await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
   if(markup)await call('Page.setDocumentContent',{frameId:frameTree.frame.id,html:head+'<div id="switch">'+markup+'</div></section></html>'});
   return {ev,call,id};
 }
 let width=80;
 const persisted=[];
 const tick=windowManager({send,check:blank,readWidth:()=>width,saveWidth:v=>{persisted.push(v);width=v},
   install:(call,n,check)=>mount(call,n,check,{get:()=>null},{read:()=>({body:'',code:'',bodySize:0,codeSize:0})})});
 const first=await prepare(page.targetId,2560,cases[0][1]);
 const second=await prepare(await create(),1860,cases[1][1]);
 const utility=await prepare(await create(),1100,null);
 const sizes=async(win,expected)=>{
   const a=await win.ev("['#body','[data-composer-body]','aside'].map(s=>document.querySelector(s).offsetWidth)");
   assert.deepEqual(a,[expected,expected,260]);
 };
 async function click(win,label){
   const {nodes}=await win.call('Accessibility.getFullAXTree');
   const btn=nodes.find(n=>n.role.value==='button'&&n.name.value===label);
   assert(btn,label);
   const {model}=await win.call('DOM.getBoxModel',{backendNodeId:btn.backendDOMNodeId});
   const q=model.border;
   for(const type of ['mousePressed','mouseReleased'])await win.call('Input.dispatchMouseEvent',{type,x:(q[0]+q[4])/2,y:(q[1]+q[5])/2,button:'left',clickCount:1});
 }
 assert.deepEqual(await tick(true),{active:2,failed:0});
 assert.equal(await utility.ev("!!document.querySelector('#wideview-control')"),false);
 async function badge(win){
   const {root}=await win.call('DOM.getDocument',{pierce:true,depth:-1});
   function find(n){
     if(n.attributes?.includes('data-vista-badge'))return n.backendNodeId;
     for(const c of [...(n.shadowRoots||[]),...(n.children||[])]){
       const found=find(c);
       if(found)return found;
     }
   }
   const {object}=await win.call('DOM.resolveNode',{backendNodeId:find(root)});
   const {result}=await win.call('Runtime.callFunctionOn',{objectId:object.objectId,returnByValue:true,
     functionDeclaration:`function(){
       const r=this.getBoundingClientRect(),s=getComputedStyle(this);
       return {type:this.textContent,x:r.left,y:r.top+r.height/2,visible:s.visibility==='visible',events:s.pointerEvents,color:s.color};
     }`});
   await win.call('Runtime.releaseObject',{objectId:object.objectId});
   return result.value;
 }
 async function label(win){
   const b=await badge(win);
   assert(b.visible);
   assert.equal(b.events,'none');
   const [x,y]=await win.ev("(()=>{const r=document.querySelector('#title').getBoundingClientRect();return [r.right+8,r.top+r.height/2]})()");
   assert.equal(b.x,x);assert.equal(b.y,y);
   return b.type;
 }
 assert.equal((await badge(first)).visible,false);
 for(const win of [first,second])await win.ev(`document.body.insertAdjacentHTML('afterbegin',
   '<header data-app-shell-main-titlebar style="position:fixed;left:333px;top:36px;height:46px"><button id="title" aria-label="Example ⌄" class="conversation-header-control max-w-full min-w-0 select-none" style="margin:6px 0 0 12px;height:34px;width:160px" onclick="this.dataset.clicked=1"><span class="truncate">Example</span><span>⌄</span></button></header>')`);
 await first.ev(`document.querySelector('aside').innerHTML=
   '<div data-sidebar-chatgpt-conversation-key><span data-thread-title>Codex question</span></div>'+
   '<div data-app-action-sidebar-thread-kind="local"><span data-thread-title>GPT test</span></div>'+
   '<div><span data-thread-title>Unknown</span></div>'`);
 const colors=new Set();
 for(const value of ['light','dark']){
   await first.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value}]});
   assert.deepEqual(await first.ev("Array.from(document.querySelectorAll('[data-thread-title]'),e=>getComputedStyle(e,'::before').content)"),['none','none','none']);
   await tick();
   assert.equal(await label(first),'Codex');
   colors.add((await badge(first)).color);
 }
 assert.equal(colors.size,2);
 await click(first,'Example ⌄');
 assert.equal(await first.ev("document.querySelector('#title').dataset.clicked"),'1');
 await first.ev("document.querySelector('#title').style.width='480px';document.querySelector('header').style.left='0px'");
 await tick();assert.equal(await label(first),'Codex');
 await first.ev("document.querySelector('#title').insertAdjacentHTML('afterend','<button style=\"margin-left:6px\">Other</button>')");
 await tick();assert.equal((await badge(first)).visible,false);
 await first.ev("document.querySelector('#title').nextElementSibling.remove();document.querySelector('header').hidden=true");
 await tick();assert.equal((await badge(first)).visible,false);
 await first.ev("document.querySelector('header').hidden=false;document.querySelector('header').style.left='2050px'");
 await tick();assert.equal((await badge(first)).visible,false);
 await first.ev("document.querySelector('header').style.left='333px'");
 await first.ev("document.querySelector('[data-codex-composer-root]').textContent='ChatGPT'");
 await second.ev("document.querySelector('#switch').innerHTML='<form data-chatgpt-composer><textarea>Codex</textarea></form>'");
 await tick();
 assert.equal(await label(first),'Codex');assert.equal(await label(second),'ChatGPT');
 await second.ev("document.querySelector('form').hidden=true");
 await tick();assert.equal(await label(second),'未识别');
 await second.ev("document.querySelector('#body').innerHTML='<span data-local-conversation-final-assistant>test</span>'");
 await tick();assert.equal(await label(second),'Codex');
 await second.ev("document.querySelector('#body').innerHTML='<span data-chatgpt-conversation-turn>test</span>'");
 await tick();assert.equal(await label(second),'ChatGPT');
 await first.ev("document.querySelector('#switch').insertAdjacentHTML('beforeend','<form data-chatgpt-composer><textarea></textarea></form>')");
 // Two composer markers in one conversation are not evidence of two panes.
 async function expectBadge(change,expected){
   assert.equal(await first.ev('(()=>{'+change+';return true})()'),true);
   await tick();assert.equal(await label(first),expected,change);
 }
 await expectBadge("document.querySelector('#body').innerHTML='<div data-chatgpt-conversation-turn>test</div>'",'ChatGPT');
 await expectBadge("document.querySelector('#body').innerHTML='<div data-local-conversation-user-anchor>test</div>'",'Codex');
 await expectBadge("document.querySelector('#body').innerHTML='<div data-chatgpt-conversation-turn><span data-local-conversation-user-anchor>test</span></div>'",'ChatGPT');
 await expectBadge("document.querySelector('#body').replaceChildren();document.querySelector('[data-codex-composer-root]').append(document.querySelector('form'));document.querySelector('textarea').focus()",'ChatGPT');
 await expectBadge("document.querySelector('textarea').blur()",'ChatGPT');
 await expectBadge("document.querySelector('form').setAttribute('data-codex-inactive-chat-pane','')",'Codex');
 await expectBadge("const form=document.querySelector('form');form.removeAttribute('data-codex-inactive-chat-pane');form.style.marginTop='120px';form.setAttribute('role','dialog')",'Codex');
 await expectBadge("document.querySelector('form').remove();document.querySelector('aside').innerHTML='<form data-chatgpt-composer><textarea></textarea></form>'",'Codex');
 await expectBadge("document.querySelector('aside').replaceChildren();document.querySelector('[data-codex-composer-root]').innerHTML='<textarea></textarea>';document.querySelector('#body').innerHTML='<div data-local-conversation-user-anchor>test</div>'",'Codex');
 const activeRow='<div data-app-action-sidebar-thread-active="true" data-app-action-sidebar-thread-kind="local" data-app-action-sidebar-thread-host-id="local" data-sidebar-indicator="working">active</div>';
 await expectBadge("document.querySelector('aside').innerHTML="+JSON.stringify(activeRow),'Codex · 本地 · 处理中');
 const rowChange=(key,value,expected)=>expectBadge("document.querySelector('aside div').setAttribute('data-"+key+"','"+value+"')",expected);
 await rowChange('sidebar-indicator','approval','Codex · 本地 · 待批准');
 await rowChange('sidebar-indicator','input','Codex · 本地 · 待输入');
 await rowChange('sidebar-indicator','unread','Codex · 本地');
 await expectBadge("const h=document.querySelector('header');h.style.left=(innerWidth-75-document.querySelector('#title').getBoundingClientRect().right+h.getBoundingClientRect().left)+'px'",'Codex');
 await expectBadge("document.querySelector('header').style.left='333px'",'Codex · 本地');
 await rowChange('sidebar-indicator','error','Codex · 本地 · 出错');
 await rowChange('sidebar-indicator','idle','Codex · 本地');
 const host='app-action-sidebar-thread-host-id';
 await rowChange(host,'durable','Codex · 云端会话');
 await rowChange(host,'remote-ssh-discovered:test','Codex · SSH');
 await rowChange(host,'remote-wsl:example','Codex · WSL');
 await rowChange(host,'remote-control:example','Codex · 远程设备');
 await rowChange(host,'unknown','Codex');
 await rowChange(host,'local','Codex · 本地');
 await expectBadge("document.querySelector('aside').insertAdjacentHTML('beforeend',"+JSON.stringify(activeRow.replace('host-id="local"','host-id="durable"'))+")",'Codex');
 await expectBadge("document.querySelector('aside').replaceChildren();document.querySelector('#body').insertAdjacentHTML('beforeend','<button aria-label=Stop>test</button>')",'Codex');
 await expectBadge("document.querySelector('#switch [data-codex-composer-root]').insertAdjacentHTML('beforeend','<button aria-label=停止>test</button>')",'Codex · 处理中');
 await expectBadge("document.querySelector('#switch button').remove();document.querySelector('#body button').remove()",'Codex');
 console.log('host changes, activity, approval, input, ambiguous hosts and historical button exclusion OK');
 const fromChat='<div data-sidebar-chatgpt-conversation-key><a data-interactive-row-link aria-current="page"><span data-thread-title>test</span></a></div>';
 await expectBadge("document.querySelector('aside').innerHTML="+JSON.stringify(fromChat),'ChatGPT');
 await expectBadge("document.querySelector('#switch textarea').focus()",'ChatGPT');
 await expectBadge("document.querySelector('aside').hidden=true",'Codex');
 await expectBadge("document.querySelector('aside').hidden=false;document.querySelector('aside a').removeAttribute('aria-current')",'Codex');
 await expectBadge("const a=document.querySelector('aside a');a.setAttribute('aria-current','page');a.parentElement.removeAttribute('data-sidebar-chatgpt-conversation-key');a.setAttribute('href','/c/example')",'ChatGPT');
 await expectBadge("document.querySelector('aside a').setAttribute('href','/local/example')",'Codex');
 await expectBadge("document.querySelector('aside').innerHTML="+JSON.stringify(fromChat),'ChatGPT');
 await expectBadge("document.querySelector('aside a').setAttribute('aria-current','page');document.querySelector('aside').insertAdjacentHTML('beforeend','<div data-app-action-sidebar-thread-active=true data-app-action-sidebar-thread-kind=local>local</div>')",'Codex');
 await expectBadge("document.activeElement.blur();document.querySelector('aside').lastChild.remove()",'ChatGPT');
 const split='<section id="extra"><article data-thread-user-message-navigation-content><div data-chatgpt-conversation-turn>test</div></article><form data-chatgpt-composer><textarea></textarea></form></section>';
 await expectBadge("document.querySelector('section').insertAdjacentHTML('afterend',"+JSON.stringify(split)+")",'分屏');
 await expectBadge("document.querySelector('#extra textarea').focus()",'ChatGPT');
 await expectBadge("document.querySelector('aside').innerHTML="+JSON.stringify(activeRow),'ChatGPT');
 await expectBadge("document.querySelector('#switch [data-codex-composer-root]').insertAdjacentHTML('beforeend','<button aria-label=Stop>stop</button>')",'ChatGPT');
 await expectBadge("document.querySelector('#switch textarea').focus()",'Codex · 处理中');
 await expectBadge("document.querySelector('#switch button').remove()",'Codex');
 await expectBadge("document.querySelector('#switch textarea').focus()",'Codex');
 await expectBadge("document.querySelector('aside').replaceChildren();document.activeElement.blur();document.querySelector('#extra').style.cssText='position:fixed;inset:0 0 0 260px'",'ChatGPT');
 await expectBadge("document.querySelector('#extra').style.cssText='';document.querySelector('#extra').hidden=true",'Codex');
 await expectBadge("document.querySelector('#extra').remove();document.querySelector('#body').replaceChildren()",'Codex');
 await expectBadge("document.querySelector('#body').innerHTML='<div hidden data-chatgpt-conversation-turn>old</div><div data-local-conversation-user-anchor>test</div>'",'Codex');
 await expectBadge("document.querySelector('article').insertAdjacentHTML('afterend','<article id=fragment data-thread-user-message-navigation-content><span data-chatgpt-conversation-turn>fragment</span></article>')",'Codex');
 await expectBadge("document.querySelector('section').classList.add('thread-scroll-container')",'Codex');
 await expectBadge("document.querySelector('#fragment').remove();document.querySelector('section').classList.remove('thread-scroll-container');document.querySelector('#body').replaceChildren()",'Codex');
 console.log('mixed composers, nested turns, inactive pane, dialogs, independent panes, overlapping transitions and shared scroll OK');
 const work='<form data-thread-find-composer="true" data-composer-placement="thread"><div data-codex-composer-root><textarea data-codex-composer="true"></textarea></div></form>';
 await expectBadge("document.querySelector('#body').innerHTML='<div data-local-conversation-user-anchor>test</div>';document.querySelector('#switch').innerHTML="+JSON.stringify(work),'ChatGPT · Work');
 await expectBadge("document.querySelector('#switch textarea').focus()",'ChatGPT · Work');
 await expectBadge("document.querySelector('aside').innerHTML="+JSON.stringify(fromChat),'ChatGPT · Work');
 await expectBadge("document.querySelector('aside').replaceChildren()",'ChatGPT · Work');
 await expectBadge("document.querySelector('#body').innerHTML='<div data-chatgpt-conversation-turn>test</div>'",'ChatGPT · Work');
 const pick='<button data-composer-navigation-target="run-location" aria-expanded="true" aria-controls="where">location</button>';
 const menu='<div role="menu" id="where"><div role="menuitemradio" aria-checked="false">On your computer</div><div role="menuitemradio" aria-checked="true">In the cloud</div></div>';
 await expectBadge("document.querySelector('#switch form').insertAdjacentHTML('beforeend',"+JSON.stringify(pick)+");document.body.insertAdjacentHTML('beforeend',"+JSON.stringify(menu)+")",'ChatGPT · Work · 已选云端');
 await expectBadge("const m=document.querySelector('#where');m.firstChild.innerText='在此电脑上';m.firstChild.setAttribute('aria-checked','true');m.lastChild.setAttribute('aria-checked','false')",'ChatGPT · Work · 已选本地');
 await expectBadge("document.querySelector('#where').firstChild.innerText='other'",'ChatGPT · Work');
 await expectBadge("document.querySelector('#where').firstChild.innerText='云端';document.querySelector('#switch button').setAttribute('aria-expanded','false')",'ChatGPT · Work');
 await expectBadge("document.querySelector('#where').hidden=true",'ChatGPT · Work');
 await expectBadge("document.querySelector('#switch button').remove();document.querySelector('#where').remove();document.querySelector('section').insertAdjacentHTML('beforeend','<div data-codex-cloud-computer=observing><div data-streaming=true>preview</div></div>')",'ChatGPT · Work · 云端画面');
 await expectBadge("document.querySelector('[data-codex-cloud-computer]').remove()",'ChatGPT · Work');
 await expectBadge("document.querySelector('#switch form').setAttribute('data-chatgpt-composer','')",'ChatGPT');
 await expectBadge("document.querySelector('#body').innerHTML='<div data-local-conversation-final-assistant>test</div>'",'ChatGPT');
 await expectBadge("document.querySelector('#switch form').style.display='contents'",'ChatGPT');
 await expectBadge("document.querySelector('#switch form').style.display=''",'ChatGPT');
 await expectBadge("document.querySelector('#body').replaceChildren();document.querySelector('#switch form').removeAttribute('data-chatgpt-composer')",'ChatGPT · Work');
 await expectBadge("document.querySelector('#switch form').hidden=true;document.querySelector('#switch').insertAdjacentHTML('beforeend','<div data-codex-composer-root data-thread-find-composer=true data-composer-placement=thread>test</div>')",'Codex');
 const dot='<div class="messaging-root"><main class="thread-pane"><div class="conversation-viewport"><div class="messages-scroll"><div class="message-list '+cls+'"><div class="message-row"><div class="message-text">text</div></div></div></div></div><div class="conversation-footer"><div class="composer-wrap"><div data-role="composer"><div class="'+cls+'"><div data-dot-composer data-codex-composer-root><textarea style="width:100%;box-sizing:border-box"></textarea></div></div></div></div></div></main></div>';
 await expectBadge("document.querySelector('#switch').innerHTML="+JSON.stringify(dot),'Dot');
 await expectBadge("document.querySelector('[data-dot-composer] textarea').focus()",'Dot');
 const dotSizes=()=>first.ev("['.message-text','[data-dot-composer] textarea','aside'].map(q=>document.querySelector(q).offsetWidth)");
 assert.deepEqual(await dotSizes(),[1840,1840,260]);
 await first.ev("document.querySelector('[data-dot-composer]').parentElement.classList.add('pb-(--thread-composer-bottom-inset)')");
 assert.deepEqual(await dotSizes(),[1840,1840,260]);
 width=61;await tick();assert.deepEqual(await dotSizes(),[1403,1403,260]);
 width=0;await tick();assert.deepEqual(await dotSizes(),[736,736,260]);
 width=80;await tick();
 await expectBadge("document.querySelector('[data-dot-composer]').removeAttribute('data-dot-composer')",'未识别');
 assert.deepEqual(await first.ev("['.message-text','.composer-wrap textarea'].map(q=>document.querySelector(q).offsetWidth)"),[736,736]);
 await expectBadge("document.querySelector('.message-row').setAttribute('data-dot-message','true');document.querySelector('.conversation-footer').remove()",'Dot');
 console.log('Work form vs ChatGPT and Codex, Dot width, reset and ordinary messaging isolation OK');
 // Start directly in Dot, without a previously mounted regular thread or any Codex markers.
 const direct=await prepare(await create(),1860,null);
 const {frameTree:dotTree}=await direct.call('Page.getFrameTree');
 const heading=await first.ev("document.querySelector('header').outerHTML");
 const onlyDot=head.slice(0,head.indexOf('<article'))+heading+dot.replace(' data-codex-composer-root','')+'</section></html>';
 await direct.call('Page.setDocumentContent',{frameId:dotTree.frame.id,html:onlyDot});
 assert.deepEqual(await tick(true),{active:3,failed:0});
 assert.equal(await label(direct),'Dot');
 assert.equal(await direct.ev("document.querySelector('.message-text').offsetWidth"),1280);
 const side='<section><article data-thread-user-message-navigation-content><div data-local-conversation-user-anchor>text</div></article>'+work+'</section>';
 await direct.ev("document.querySelector('section').insertAdjacentHTML('afterend',"+JSON.stringify(side)+")");
 await tick();assert.equal(await label(direct),'分屏');
 await direct.ev("document.querySelector('form textarea').focus()");
 await tick();assert.equal(await label(direct),'ChatGPT · Work');
 await direct.ev("document.querySelector('[data-dot-composer] textarea').focus()");
 await tick();assert.equal(await label(direct),'Dot');
 await send('Target.closeTarget',{targetId:direct.id});await wait(180);
 assert.deepEqual(await tick(true),{active:2,failed:0});
 console.log('Dot cold start, independent window, Work/Dot split and focus OK');
 await second.ev("document.querySelector('#body').replaceChildren();document.getElementById('switch').innerHTML="+JSON.stringify(cases[1][1]));
 console.log('header geometry, click, collision, sidebar light/dark, two windows, hidden chat, transcript, split focus and unknown OK');
 for(const [name,markup] of cases){
   await first.ev("document.getElementById('switch').innerHTML="+JSON.stringify(markup));
   await sizes(first,1840);await sizes(second,1280);console.log(name,'1840 / 1280');
 }
 await first.ev("document.querySelector('article').hidden=true");
 assert.equal(await first.ev("document.querySelector('[data-composer-body]').offsetWidth"),1840);
 await first.ev("document.querySelector('article').hidden=false");
 await click(second,'对话外观设置');await click(second,'61%');await tick();await tick();
 await sizes(first,1403);await sizes(second,976);
 await click(first,'对话外观设置');await click(first,'恢复原宽');await tick();await tick();
 await sizes(first,736);await sizes(second,736);
 await click(first,'80%');await tick();await tick();
 assert.deepEqual(persisted,[61,0,80]);
 await sizes(first,1840);await sizes(second,1280);
 console.log('bidirectional sync, reset and empty chat OK');
 await send('Target.closeTarget',{targetId:first.id});await wait(200);
 assert.equal((await tick(true)).active,1);await sizes(second,1280);
 const third=await prepare(await create(),1260,cases[2][1]);
 assert.equal((await tick(true)).active,2);await sizes(third,800);await sizes(second,1280);
 await third.ev("const s=document.querySelector('section');s.after(s.cloneNode(true));");
 assert.deepEqual(await third.ev("Array.from(document.querySelectorAll('[data-composer-body],#body'),e=>e.offsetWidth)"),[468,468,468,468]);
 await second.call('Page.reload');await wait(300);await tick(true);
 const reloaded=await prepare(second.id,1860,cases[1][1]);
 await wait(1100);assert.equal((await tick(true)).active,2);await sizes(reloaded,1280);
 assert.deepEqual(persisted,[61,0,80]);
 console.log('close primary, open new, split, reload, utility exclusion OK');
 // Simulate two independently scrolling transcripts in an already mounted window.
 const thread=(key,count)=>'<div class="thread-scroll-container" id="'+key+'" style="height:790px;overflow:auto"><article data-thread-user-message-navigation-content>'+
   Array.from({length:count},(_,i)=>'<div data-chatgpt-conversation-turn style="height:320px"><div data-user-message-bubble><span data-message-author-role="user">question '+(i+1)+'</span></div><div data-chatgpt-assistant-response>private answer</div></div>').join('')+'</article></div>';
 const nav=third;
 const render=async (a,b='')=>{await nav.ev("document.querySelectorAll('section')[0].innerHTML="+JSON.stringify(a)+";document.querySelectorAll('section')[1].innerHTML="+JSON.stringify(b));await tick()};
 const names=async()=> (await nav.call('Accessibility.getFullAXTree')).nodes.filter(n=>n.role.value==='button').map(n=>n.name.value);
 await render(thread('chat',9),thread('other',6).replaceAll('data-chatgpt-conversation-turn','data-local-conversation-user-anchor'));
 assert.equal((await names()).filter(s=>s==='查找提问').length,1);
 await click(nav,'跳到第 4 条提问');
 assert(await nav.ev("Math.abs(chat.scrollTop-960)<100 && other.scrollTop===0"));
 await tick();
 const marker=(await nav.call('Accessibility.getFullAXTree')).nodes.find(n=>n.name?.value==='跳到第 4 条提问'&&n.role.value==='button');
 const {node}=await nav.call('DOM.describeNode',{backendNodeId:marker.backendDOMNodeId});
 assert(node.attributes.includes('aria-current'));
 const {model:mark}=await nav.call('DOM.getBoxModel',{backendNodeId:marker.backendDOMNodeId});
 await nav.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:100,y:250});await wait(50);
 await nav.call('Input.dispatchMouseEvent',{type:'mouseMoved',x:mark.border[0]+3,y:mark.border[1]+3});await wait(80);
 assert((await nav.call('Accessibility.getFullAXTree')).nodes.some(n=>n.name?.value==='4 · question 4'&&n.role.value==='StaticText'));
 console.log('hover preview and current marker OK');
 await click(nav,'跳到最新消息');
 assert(await nav.ev("chat.scrollTop===chat.scrollHeight-chat.clientHeight"));
 await click(nav,'跳到聊天顶部');
 assert.equal(await nav.ev("chat.scrollTop"),0);
 await click(nav,'查找提问');
 await nav.call('Input.insertText',{text:'question 6'});
 assert((await names()).includes('6 · question 6'));
 assert(!(await names()).includes('1 · question 1'));
 await click(nav,'6 · question 6');
 assert(await nav.ev('Math.abs(chat.scrollTop-1600)<100'));
 await nav.ev("chat.querySelector('article').lastElementChild.remove()");
 await tick();assert(!(await names()).includes('跳到第 9 条提问'));
 await nav.ev("chat.insertAdjacentHTML('afterbegin','<div data-thread-user-message-navigation-rail-list style=height:50px>native</div>')");
 await tick();assert(!(await names()).includes('查找提问'));
 await render(thread('work',7).replaceAll('data-chatgpt-conversation-turn','data-local-conversation-user-anchor')+'<div id="switch">'+work+'</div>');
 assert((await names()).includes('跳到第 7 条提问'));
 await click(nav,'查找提问');
 await render(thread('next',3));
 assert(!(await names()).includes('7 · question 7'));
 await render(thread('deep',120).replace('data-thread-user-message-navigation-content',''));
 await click(nav,'查找提问');
 await nav.call('Input.insertText',{text:'private answer'});
 assert(!(await names()).some(n=>n.includes('private answer')));
 const key=async(name,code)=>{
   for(const type of ['keyDown','keyUp'])await nav.call('Input.dispatchKeyEvent',{type,key:name,code:name,windowsVirtualKeyCode:code});
 };
 await key('Escape',27);
 await click(nav,'查找提问');
 await nav.call('Input.insertText',{text:'question 103'});
 await key('Enter',13);
 assert(await nav.ev('Math.abs(deep.scrollTop-32640)<100'));
 await nav.ev("deep.scrollTo(0,0);deep.querySelector('article').insertAdjacentHTML('beforeend','<div data-chatgpt-conversation-turn><div data-user-message-bubble>new</div></div>')");
 await tick();assert((await names()).includes('跳到第 121 条提问'));
 await render(thread('left',6),thread('right',4));
 assert.equal((await names()).filter(n=>n==='查找提问').length,2);
 await render(thread('small',1));
 assert(!(await names()).includes('查找提问'));
 console.log('Chat and Work navigation, search, native rail, split isolation, switching and short messages OK');
}
try{await runSuite(verify)}catch(e){console.error(e);process.exitCode=exitCode(e)}
