import {fontPanel,fontStore,fontCSS,validateFont} from './fonts.mjs';
import {background} from './background.mjs';
import {navigation} from './navigation.mjs';
import {createStore} from './wall-store.mjs';
import {isMain,dotPane,workForm} from './bridge.mjs';
function updateFontSheet(text){
  const old=globalThis.wideViewFontSheet;
  if(!old&&!text)return;
  const others=document.adoptedStyleSheets.filter(s=>s!==old);
  if(!text){
    document.adoptedStyleSheets=others;
    delete globalThis.wideViewFontSheet;
    return;
  }
  const sheet=old||new CSSStyleSheet();
  sheet.replaceSync(text);
  if(!document.adoptedStyleSheets.includes(sheet))document.adoptedStyleSheets=[...others,sheet];
  globalThis.wideViewFontSheet=sheet;
}
// Runs in the widget's isolated world. Use UI attributes, never message text or IDs.
function conversationLabels(shell,el,dotPane,workForm,navigate){
  // Keep the badge in Vista's shadow tree, outside the app's title button and flex layout.
  const pill=el(shell,'span','','position:fixed;visibility:hidden;transform:translateY(-50%);'+
    'padding:0 8px;border-radius:10px;white-space:nowrap;pointer-events:none;user-select:none;'+
    'font:550 12px/20px system-ui;letter-spacing:.1px;background:color-mix(in srgb,currentColor 12%,transparent)');
  pill.setAttribute('role','status');
  pill.setAttribute('data-vista-badge','');
  const gpt='[data-chatgpt-composer]';
  const codex=':is([data-codex-composer-root],[data-codex-composer="true"]):not(.messaging-root *)';
  const gptTurn='[data-chatgpt-conversation-turn],[data-chatgpt-assistant-response]';
  const codeTurn='[data-local-conversation-final-assistant],[data-local-conversation-user-anchor]';
  const visible=node=>{
    if(node.closest('[hidden],[inert],[aria-hidden="true"]'))return false;
    if(!node.checkVisibility({visibilityProperty:true,opacityProperty:true,contentVisibilityAuto:true}))return false;
    const r=node.getBoundingClientRect();
    return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth;
  };
  const content='[data-thread-user-message-navigation-content]';
  const scroll='.thread-scroll-container,[data-thread-scroll-container]';
  const excluded='aside,[data-sidebar-navigation-root],[role="dialog"],[data-codex-inactive-chat-pane],[data-app-shell-active-page="false"]';
  const usable=node=>!node.closest(excluded)&&visible(node);
  // Only use the active sidebar route for a single pane. Selection and hover are not activation.
  function single(type,inputs){
    if(type==='Dot')return {type,inputs};
    const active='[data-interactive-row-link][aria-current="page"]';
    const chat='[data-sidebar-chatgpt-conversation-key] '+active+','+
      active+':is([href^="/c/"],[href^="#/c/"],[href^="/g/"][href*="/c/"])';
    const local='[data-app-action-sidebar-thread-active="true"][data-app-action-sidebar-thread-kind="local"]';
    const chats=Array.from(document.querySelectorAll(chat)).filter(visible);
    const tasks=Array.from(document.querySelectorAll(local)).filter(n=>visible(n)||
      Array.from(n.querySelectorAll('[data-thread-title]')).some(visible));
    if((!type||type==='Codex')&&chats.length&&!tasks.length)type='ChatGPT';
    if(!type&&tasks.length&&!chats.length)type='Codex';
    const row=chats.length+tasks.length===1?(type==='Codex'?tasks[0]:chats[0]):null;
    return {type:type||'未识别',inputs,row,singlePane:true};
  }
  // The thread host describes the session. It cannot identify the executor of every tool call.
  function hostName(row){
    const host=row?.getAttribute('data-app-action-sidebar-thread-host-id')||'';
    if(host==='local')return '本地';
    if(host==='durable')return '云端会话';
    if(host.startsWith('environment-git:hosted:'))return '云端环境';
    if(host.startsWith('remote-ssh')||host.startsWith('ssh:'))return 'SSH';
    if(host.startsWith('remote-wsl:'))return 'WSL';
    if(host.startsWith('remote-control:'))return '远程设备';
  }
  function activity(row,inputs){
    const indicator=row?.closest('[data-sidebar-indicator]')||row?.querySelector('[data-sidebar-indicator]');
    switch(indicator?.getAttribute('data-sidebar-indicator')){
      case 'approval':return '待批准';
      case 'input':return '待输入';
      case 'working':case 'workingWithSideChatError':return '处理中';
      case 'error':return '出错';
    }
    const stop='button:is([aria-label="Stop"],[aria-label="Stop generation"],[aria-label="停止"],[aria-label="停止生成"]):not(:disabled,[aria-disabled="true"])';
    if(inputs.some(input=>Array.from(input.querySelectorAll(stop)).some(n=>
      usable(n)&&!n.closest('[contenteditable="true"],[role="menu"],[data-composer-attachments-row]'))))return '处理中';
  }
  // Only inspect the open native run-location menu connected to this composer.
  function selection(inputs){
    const trigger='[data-composer-navigation-target="run-location"][aria-expanded="true"][aria-controls]';
    for(const input of inputs){
      const button=input.querySelector(trigger);
      if(!button||!usable(button))continue;
      const menu=document.getElementById(button.getAttribute('aria-controls'));
      if(!menu?.matches('[role="menu"]')||!visible(menu)||menu.closest(content))continue;
      const checked=menu.querySelectorAll('[role="menuitemradio"][aria-checked="true"]');
      if(checked.length!==1||!visible(checked[0]))continue;
      const option=(checked[0].getAttribute('aria-label')||checked[0].innerText).trim().split('\n')[0].trim();
      if(/^(In the cloud|在云端|云端|在云端运行)$/i.test(option))return '已选云端';
      if(/^(On your computer|在你的电脑上|在您的电脑上|在此电脑上|在本地运行|本地)$/i.test(option))return '已选本地';
    }
  }
  function details({type,inputs=[],row,singlePane}){
    const base=type==='Work'?'ChatGPT · Work':type;
    if(!['ChatGPT','Work','Codex'].includes(type))return [base];
    const state=activity(row,inputs);
    let place=type==='Codex'?hostName(row):null;
    if(!place&&singlePane&&Array.from(document.querySelectorAll('[data-codex-cloud-computer] [data-streaming="true"]'))
      .some(n=>usable(n)&&!n.closest(content)))place='云端画面';
    if(!place)place=selection(inputs);
    return [base,place,state].filter(Boolean);
  }
  function composerType(inputs){
    // The shared editor can expose Codex attributes inside a ChatGPT form.
    const active=inputs.filter(n=>n.contains(document.activeElement));
    const current=active.length?active:inputs;
    // In the shared ChatGPT form the ordinary chat flag is omitted in Work mode.
    if(current.some(n=>n.closest(workForm+',[data-merged-composer-mode="work"]')))return 'Work';
    if(current.some(n=>n.closest(gpt)))return 'ChatGPT';
    return inputs.length?'Codex':null;
  }
  function paneType(box,inputs){
    if(box.matches(dotPane))return 'Dot';
    const composer=composerType(inputs);
    if(composer==='Work'||box.closest('[data-work-side-chat="true"]'))return 'Work';
    // A full ChatGPT form identifies the conversation even when a tool turn uses local markup.
    if(inputs.some(n=>n.closest('form[data-chatgpt-composer][data-thread-find-composer="true"][data-composer-placement]')))return 'ChatGPT';
    // In a long chat the first turn may be above the viewport. Avoid measuring every row.
    const selector=gptTurn+','+codeTurn;
    let turn=box.querySelector(selector);
    const rendered=n=>!n.closest(excluded+',[hidden],[inert],[aria-hidden="true"]')&&
      n.checkVisibility({visibilityProperty:true,opacityProperty:true});
    if(turn&&!rendered(turn))turn=Array.from(box.querySelectorAll(selector)).find(rendered);
    return turn?(turn.matches(gptTurn)?'ChatGPT':'Codex'):composer;
  }
  function identify(){
    const inputs=Array.from(document.querySelectorAll([gpt,codex,workForm,dotPane+' [data-dot-composer]'].join(',')))
      .filter(n=>!n.closest(content)&&usable(n));
    const boxes=new Set(Array.from(document.querySelectorAll(dotPane)).filter(usable));
    for(const body of document.querySelectorAll(content)){
      if(!usable(body))continue;
      const box=body.closest(scroll)||body;
      if(box===body||usable(box))boxes.add(box);
    }
    // Some ChatGPT layouts omit the regular Codex transcript wrapper.
    for(const port of document.querySelectorAll(scroll)){
      if(!boxes.has(port)&&usable(port)&&port.querySelector('[data-chatgpt-conversation-turn],[data-user-message-bubble],[data-message-author-role="user"]'))boxes.add(port);
    }
    if(!boxes.size){
      const turn=document.querySelector('[data-chatgpt-conversation-turn]');
      for(let p=turn?.parentElement;p&&p!==document.body;p=p.parentElement){
        if(p.scrollHeight>p.clientHeight&&/^(auto|scroll|overlay)$/.test(getComputedStyle(p).overflowY)&&usable(p)){
          boxes.add(p);break;
        }
      }
    }
    const unique=[...boxes];
    const panes=unique.filter(box=>!unique.some(other=>other!==box&&other.contains(box)));
    if(panes.length<2){
      const info=single(panes.length?paneType(panes[0],inputs):composerType(inputs),inputs);
      navigate(panes.map(box=>({box,type:info.type})));
      return info;
    }

    // Associate each transcript only with composers in its own branch of the layout.
    const views=panes.map(box=>{
      let root=box;
      while(root.parentElement&&!panes.some(p=>p!==box&&root.parentElement.contains(p)))root=root.parentElement;
      const own=inputs.filter(n=>root.contains(n));
      const independent=own.length>0||box.matches(scroll)||box.matches(dotPane);
      return {box,root,independent,inputs:own,rect:box.getBoundingClientRect(),type:paneType(box,own)};
    }).filter(v=>v.type);
    navigate(views);
    const focused=views.find(v=>v.root.contains(document.activeElement));
    if(focused)return focused;
    for(const a of views)for(const b of views){
      if(!a.independent||!b.independent||a.type===b.type)continue;
      const x=a.rect,y=b.rect;
      if(x.right<=y.left||x.bottom<=y.top)return {type:'分屏'};
    }
    // During a switch the new pane can temporarily cover the old one.
    for(const view of views){
      const {root,rect}=view;
      const x=(Math.max(0,rect.left)+Math.min(innerWidth,rect.right))/2;
      const y=(Math.max(0,rect.top)+Math.min(innerHeight,rect.bottom))/2;
      if(root.contains(document.elementFromPoint(x,y)))return view;
    }
    return views[0]||{type:composerType(inputs)||'未识别'};
  }
  // The conversationTitle button wraps the truncated title and its chevron.
  const titleSelector='.conversation-header-control:is(.max-w-full.min-w-0,:has(.truncate))';
  function titleRect(){
    for(const node of document.querySelectorAll(titleSelector)){
      if(!visible(node)||node.closest('[data-sidebar-navigation-root],[role="dialog"]'))continue;
      const r=node.getBoundingClientRect();
      if(r.top>=0&&r.top<110&&r.height<=64)return r;
    }
  }
  function available(x,y,width){
    if(x+width+8>innerWidth)return false;
    for(let dx=0;dx<width+10;dx+=10){
      const hit=document.elementFromPoint(x+Math.min(width,dx),y);
      if(hit?.closest('button,a,[role="button"],[role="menu"],[role="dialog"],input,[contenteditable="true"]'))return false;
    }
    return true;
  }
  return ()=>{
    const info=identify(),type=info.type;
    const r=titleRect();
    if(!r){pill.style.visibility='hidden';return}
    const parts=details(info),full=parts.join(' · ');
    if(pill.getAttribute('aria-label')!==full){
      pill.setAttribute('aria-label',full);
      pill.style.color=type==='ChatGPT'?'light-dark(#067054,#82e3be)':
        type==='Work'?'light-dark(#7341a8,#d4b2ff)':
        type==='Dot'?'light-dark(#99450d,#ffc091)':
        type==='Codex'?'light-dark(#235cad,#abcfff)':'light-dark(#56606e,#c4cbd6)';
    }
    const x=r.right+8,y=r.top+r.height/2;
    pill.style.left=x+'px';
    pill.style.top=y+'px';
    for(const label of new Set([full,parts[0],type])){
      if(pill.textContent!==label)pill.textContent=label;
      if(available(x,y,pill.offsetWidth)){pill.style.visibility='visible';return}
    }
    pill.style.visibility='hidden';
  };
}

function install(initial,background,saved,fontPanel,fonts,validFont,labels,dotPane,workForm,navigation){
  if(globalThis.wideView?.alive())return;
  const host=document.createElement('div');
  host.id='wideview-control';
  const root=host.attachShadow({mode:'closed'});
  function el(parent,tag,text,style){
    const node=document.createElement(tag);
    node.textContent=text;
    node.style.cssText=style;
    parent.append(node);
    return node;
  }
  host.style.cssText='all:initial;position:fixed;right:14px;top:42%;z-index:10000;display:block;direction:ltr;-webkit-app-region:no-drag';
  const shell=el(root,'div','','font:13px system-ui;color:CanvasText;color-scheme:light dark');
  const btn='cursor:pointer;color:inherit;font:inherit;background:Canvas;border:1px solid color-mix(in srgb,CanvasText 20%,transparent);border-radius:9px;padding:5px 8px;';
  const toggle=el(shell,'button','','display:grid;place-items:center;width:34px;height:34px;padding:0;cursor:pointer;background:transparent;border:0;border-radius:50%');
  toggle.type='button';
  toggle.setAttribute('aria-label','对话外观设置');
  el(root,'style',[
    '.horizon{pointer-events:none;transition:transform 180ms ease-out,filter 180ms ease-out}',
    'button:is(:hover,:focus-visible) .horizon{transform:scale(1.1);filter:drop-shadow(0 0 4px #ff917a70) drop-shadow(0 0 7px #a26aff42)}',
    '@media(prefers-reduced-motion:reduce){.horizon{transition:none}button:is(:hover,:focus-visible) .horizon{transform:none}}'
  ].join(''));
  function svg(parent,name,attrs){
    const node=document.createElementNS('http://www.w3.org/2000/svg',name);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    parent.append(node);
    return node;
  }
  const icon=svg(toggle,'svg',{class:'horizon',width:26,height:26,viewBox:'0 0 64 64','aria-hidden':'true'});
  const defs=svg(icon,'defs',{});
  function gradient(id,x2,...colors){
    const g=svg(defs,'linearGradient',{id,x1:0,y1:0,x2,y2:1});
    colors.forEach((color,i)=>svg(g,'stop',{offset:i/(colors.length-1),'stop-color':color}));
  }
  gradient('sky',1,'#ffce73','#ff8976','#d54c91');
  gradient('ridge',0,'#be99ff','#6558df');
  gradient('hill',1,'#ffb48c','#f97591');
  svg(icon,'path',{fill:'url(#sky)',d:'M4 35A28 28 0 1 1 60 35Q52 29 43 31L33 21Q30 18 27 22L14 36Q9 34 4 35Z'});
  svg(icon,'circle',{fill:'#fff3c9',cx:43,cy:17,r:6});
  svg(icon,'path',{fill:'url(#ridge)',d:'M5 41Q13 42 22 33L29 26Q31 24 33 27L40 34C28 38 24 49 13 52Q8 48 5 41Z'});
  svg(icon,'path',{fill:'url(#hill)',d:'M17 55C33 50 38 29 59 40Q51 68 17 55Z'});
  const panel=el(shell,'div','','position:absolute;top:40px;right:0;width:min(286px,80vw);padding:16px;background:Canvas;border:1px solid color-mix(in srgb,CanvasText 16%,transparent);border-radius:15px;box-shadow:0 8px 32px #0003;max-height:calc(58vh - 90px);overflow:auto');
  const title=el(panel,'div','','font-weight:600');
  const range=el(panel,'input','','display:block;width:100%;margin:15px 0;accent-color:#159883');
  range.type='range';range.min=30;range.max=100;range.step=1;range.setAttribute('aria-label','可用宽度百分比');
  const row=el(panel,'div','','display:flex;justify-content:space-between;gap:3px;flex-wrap:wrap');
  let pending=null,value;
  function display(n){
    value=n;
    const width=n?n+'%':'原宽';
    toggle.title='Codex 视界 · 对话宽度 '+width+' · 字体与背景';
    title.textContent='对话宽度　'+width;
    range.value=n||61;
  }
  function change(n){display(n);pending=n}
  range.oninput=()=>change(+range.value);
  for(const n of [50,61,70,80,100])el(row,'button',n+'%',btn+'padding:5px').onclick=()=>change(n);
  el(panel,'button','恢复原宽',btn+'width:100%;margin-top:12px').onclick=()=>change(0);
  const typography=fontPanel({panel,el,btn},fonts,validFont);
  const wall=background({panel,el,btn},saved,dotPane);
  function show(on){panel.hidden=!on;toggle.setAttribute('aria-expanded',String(on))}
  toggle.onclick=()=>show(panel.hidden);
  shell.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){show(false);toggle.focus()}};
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&e.target!==host)show(false)},true);
  display(initial);show(false);document.body.append(host);
  const updateLabels=labels(shell,el,dotPane,workForm,navigation(shell,el));
  updateLabels();
  globalThis.wideView={wall,typography,alive:()=>host.isConnected,sync(n){
    if(!host.isConnected)return -2;
    updateLabels();
    if(pending!==null){const v=pending;pending=null;return v}
    if(n!==value)display(n);
    return -1;
  }};
}
export async function mount(call,n,check=isMain,store=createStore(),prefs=fontStore()){
  const {frameTree:{frame}}=await call('Page.getFrameTree');
  if(!check(frame.url))throw Error('unexpected window');
  const {executionContextId:contextId}=await call('Page.createIsolatedWorld',{frameId:frame.id,worldName:'WideViewControls'});
  const evaluate=async expression=>{
    const r=await call('Runtime.evaluate',{contextId,expression,returnByValue:true});
    if(r.exceptionDetails)throw Error('widget');
    return r.result.value;
  };
  const valid=x=>Number.isInteger(x)&&(x===0||x>=30&&x<=100);
  if(!valid(n))throw Error('percent');
  async function applyFonts(settings){
    const text=fontCSS(settings);
    await evaluate('('+updateFontSheet.toString()+')('+JSON.stringify(text)+')');
  }
  const initial=prefs.read();
  await evaluate('('+install.toString()+')('+n+','+background.toString()+','+JSON.stringify(store.get())+','+fontPanel.toString()+','+JSON.stringify(initial)+','+validateFont.toString()+','+conversationLabels.toString()+','+JSON.stringify(dotPane)+','+JSON.stringify(workForm)+','+navigation.toString()+')');
  await applyFonts(initial);
  return async v=>{
    if(!valid(v))throw Error('percent');
    const [k,revision,fonts]=await evaluate('[globalThis.wideView.sync('+v+'),globalThis.wideView.wall.tick(),globalThis.wideView.typography.poll()]');
    if(fonts&&Number.isSafeInteger(fonts.revision)){
      let status='字体设置未能应用。';
      try{
        await applyFonts(fonts.value);
        status='已应用，但未能保存。';
        prefs.save(fonts.value);
        status='已保存。未安装的字体会自动回退。';
      }catch{}
      await evaluate('globalThis.wideView.typography.ack('+fonts.revision+','+JSON.stringify(status)+')');
    }
    if(revision){
      const item=await evaluate('globalThis.wideView.wall.snapshot()');
      if(Number.isSafeInteger(item.revision)){
        let ok=false;
        try{store.save(item);ok=true}catch{}
        await evaluate('globalThis.wideView.wall.ack('+item.revision+','+ok+')');
      }
    }
    if(k===-1)return v;
    if(!valid(k))throw Error('widget');
    return k;
  };
}
