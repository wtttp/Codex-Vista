import {fontPanel,fontStore,fontCSS,validateFont} from './fonts.mjs';
import {background} from './background.mjs';
import {createStore} from './wall-store.mjs';
import {isMain} from './bridge.mjs';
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
function install(initial,background,saved,fontPanel,fonts,validFont){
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
  const wall=background({panel,el,btn},saved);
  function show(on){panel.hidden=!on;toggle.setAttribute('aria-expanded',String(on))}
  toggle.onclick=()=>show(panel.hidden);
  shell.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){show(false);toggle.focus()}};
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&e.target!==host)show(false)},true);
  display(initial);show(false);document.body.append(host);
  globalThis.wideView={wall,typography,alive:()=>host.isConnected,sync(n){
    if(!host.isConnected)return -2;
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
  await evaluate('('+install.toString()+')('+n+','+background.toString()+','+JSON.stringify(store.get())+','+fontPanel.toString()+','+JSON.stringify(initial)+','+validateFont.toString()+')');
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
