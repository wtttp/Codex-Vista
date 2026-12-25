// Serialized into Vista's isolated world. Question previews never leave the window.
export function navigation(shell,el){
  const views=new Map();
  const user='[data-user-message-bubble],[data-message-author-role="user"],[data-turn="user"]';
  const turn='[data-chatgpt-conversation-turn],[data-local-conversation-user-anchor]';
  const native='[data-thread-user-message-navigation-rail-list]';
  const ignore='[hidden],[aria-hidden="true"],[inert],[role="dialog"],aside,[data-chatgpt-assistant-response],pre,blockquote';
  const root=shell.getRootNode();
  el(root,'style',`
    .vnav{position:fixed;transform:translateY(-50%);display:grid;justify-items:center;
      color:CanvasText;font:13px/1.5 system-ui;--accent:light-dark(#08745e,#65dfbf);-webkit-app-region:no-drag}
    .vnav button{display:grid;place-items:center;background:none;border:none;cursor:pointer;
      border-radius:7px;color:inherit;padding:0;width:26px;height:25px;opacity:.55;font:16px system-ui}
    .vnav button:is(:hover,:focus-visible){opacity:1;background:color-mix(in srgb,CanvasText 10%,transparent)}
    .vnav .marks,.vnav .results{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
    .vnav .marks{scrollbar-width:none}
    .vnav .mark{height:12px;opacity:1}
    .vnav .mark:before{content:"";width:7px;height:2px;border-radius:3px;background:currentColor;opacity:.34}
    .vnav .mark[aria-current]:before,.vnav .mark:is(:hover,:focus-visible):before{width:17px;background:var(--accent);opacity:1}
    .vnav .card{position:absolute;left:31px;box-sizing:border-box;background:light-dark(#fff,#26282d);
      color:CanvasText;border:1px solid color-mix(in srgb,CanvasText 14%,transparent);border-radius:13px;
      padding:10px;box-shadow:0 6px 24px #0003;transform:translateY(-50%);overflow-wrap:anywhere}
    .vnav .preview{pointer-events:none;max-height:100px;overflow:hidden}
    .vnav .index{top:50%}
    .vnav input{box-sizing:border-box;width:100%;font:inherit;background:transparent;color:inherit;
      padding:6px 9px;border:1px solid color-mix(in srgb,CanvasText 22%,transparent);border-radius:8px}
    .vnav .results button{display:block;text-align:left;font:inherit;width:100%;opacity:1;height:auto;
      padding:6px 8px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .vnav .hint{opacity:.65;padding:7px 7px 4px;font-size:12px}
  `,'');
  function scroller(box){
    for(let n=box;n&&n!==document.body;n=n.parentElement){
      if(n.scrollHeight>n.clientHeight+4&&/^(auto|scroll|overlay)$/.test(getComputedStyle(n).overflowY))return n;
    }
  }
  // Cache only element references, and invalidate on updates to the mounted transcript.
  const cache=new WeakMap();
  const observer=new MutationObserver(changes=>{
    for(const {target} of changes){
      for(let p=target;p;p=p.parentElement)if(cache.has(p)){cache.delete(p);break}
    }
  });
  let watched=new Set();
  function questions(box){
    if(cache.has(box))return cache.get(box);
    const nodes=new Map();
    for(const n of box.querySelectorAll(user+',[data-thread-navigation-content="attachment"]')){
      if(n.closest(ignore))continue;
      const key=n.closest(turn)||n.parentElement?.closest(user)||n;
      if(!nodes.has(key)||n.matches('[data-user-message-bubble]'))nodes.set(key,n);
    }
    if(!nodes.size)for(const n of box.querySelectorAll(turn))if(!n.closest(ignore))nodes.set(n,n);
    const anchors=[...nodes.values()];
    cache.set(box,anchors);
    return anchors;
  }
  function create(port){
    const nav=el(shell,'nav','','');nav.className='vnav';
    nav.setAttribute('aria-label','聊天定位');
    const button=(parent,label,icon,action)=>{
      const b=el(parent,'button',icon,'');b.type='button';b.setAttribute('aria-label',label);
      if(icon)b.title=label;
      b.onclick=action;return b;
    };
    let items=[],current=-1,over=false;
    const find=button(nav,'查找提问','',null);
    const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');
    icon.setAttribute('width','16');icon.setAttribute('height','16');
    const path=document.createElementNS(icon.namespaceURI,'path');
    path.setAttribute('d','M11.7 7a4.7 4.7 0 1 1-9.4 0 4.7 4.7 0 1 1 9.4 0M10.5 10.5 14 14');
    path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');
    path.setAttribute('stroke-width','1.5');path.setAttribute('stroke-linecap','round');
    icon.append(path);find.append(icon);
    button(nav,'跳到聊天顶部','↑',()=>jump(-1));
    const marks=el(nav,'div','','');marks.className='marks';
    button(nav,'跳到最新消息','↓',()=>jump(items.length));
    const tip=el(nav,'div','','');tip.className='card preview';tip.hidden=true;
    const menu=el(nav,'div','','');menu.className='card index';menu.hidden=true;
    const input=el(menu,'input','','');input.type='search';input.placeholder='查找已加载的提问';
    input.setAttribute('aria-label',input.placeholder);input.autocomplete='off';input.spellcheck=false;
    const hint=el(menu,'div','','');hint.className='hint';
    const results=el(menu,'div','','');results.className='results';
    function hideTip(){tip.hidden=true;tip.textContent=''}
    function close(){
      hideTip();menu.hidden=true;find.setAttribute('aria-expanded','false');
      input.value='';results.replaceChildren();
    }
    function jump(i){
      const n=items[i];close();
      if(!port.isConnected||n&&!port.contains(n))return;
      const top=i<0?0:!n?port.scrollHeight:
        port.scrollTop+n.getBoundingClientRect().top-port.getBoundingClientRect().top-68;
      port.scrollTo({top:Math.max(0,top),behavior:'instant'});
      if(n&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
        n.animate([{outline:'2px solid #20b894a0'},{outline:'2px solid transparent'}],{duration:900});
    }
    function question(n){
      return n.matches(user)?(n.textContent||'').replace(/\s+/g,' ').trim():'';
    }
    function list(){
      results.replaceChildren();
      const query=input.value.trim().toLowerCase();
      items.forEach((n,i)=>{
        const text=question(n)||'附件或未展开的提问';
        const at=text.toLowerCase().indexOf(query);
        if(at<0)return;
        const start=Math.max(0,at-14);
        const label=(i+1)+' · '+(start?'…':'')+text.slice(start,start+120);
        button(results,label,label,()=>jump(i));
      });
      hint.textContent='已加载 '+items.length+' 条'+(query?' · 匹配 '+results.childElementCount+' 条':'');
      results.scrollTop=0;
    }
    find.onclick=()=>{
      if(!menu.hidden)return close();
      hideTip();menu.hidden=false;find.setAttribute('aria-expanded','true');list();input.focus({preventScroll:true});
    };
    input.oninput=list;
    nav.onkeydown=e=>{
      e.stopPropagation();
      if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();close();find.focus({preventScroll:true})}
      if(e.target===input&&e.key==='Enter'){e.preventDefault();results.firstChild?.click()}
    };
    marks.onpointerenter=()=>{over=true};
    marks.onpointerleave=()=>{over=false;hideTip()};
    function outside(e){if(e.target!==root.host&&!menu.hidden&&!e.composedPath().includes(nav))close()}
    document.addEventListener('pointerdown',outside,true);
    root.addEventListener('pointerdown',outside,true);
    function update(nodes,rect){
      const top=Math.max(58,rect.top),bottom=Math.min(innerHeight-16,rect.bottom);
      const h=bottom-top;
      nav.style.left=Math.max(0,rect.left+3)+'px';nav.style.top=(top+bottom)/2+'px';
      marks.style.maxHeight=Math.max(24,Math.min(540,h*.64-75))+'px';
      menu.style.width=tip.style.width=Math.min(330,rect.width-46)+'px';
      results.style.maxHeight=Math.max(56,Math.min(390,h-120))+'px';
      if(items.length!==nodes.length||items.some((n,i)=>n!==nodes[i])){
        close();items=nodes;current=-1;marks.replaceChildren();
        items.forEach((n,i)=>{
          const b=button(marks,'跳到第 '+(i+1)+' 条提问','',()=>jump(i));
          b.className='mark';
          b.onpointerenter=b.onfocus=()=>{
            if(!menu.hidden||!port.contains(n))return;
            tip.textContent=(i+1)+' · '+(question(n).slice(0,105)||'附件或未展开的提问');
            tip.style.top=(b.getBoundingClientRect().top-nav.getBoundingClientRect().top+6)+'px';
            tip.hidden=false;
          };
          b.onpointerleave=b.onblur=hideTip;
        });
      }
      let lo=0,hi=items.length;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(items[mid].getBoundingClientRect().top<=top+78)lo=mid+1;else hi=mid;
      }
      const idx=port.scrollTop+port.clientHeight>=port.scrollHeight-2?items.length-1:Math.max(0,lo-1);
      if(current!==idx){
        marks.children[current]?.removeAttribute('aria-current');
        current=idx;
        const b=marks.children[idx];b.setAttribute('aria-current','true');
        if(!over)marks.scrollTop=idx*b.offsetHeight-marks.clientHeight/2;
      }
    }
    function destroy(){
      close();document.removeEventListener('pointerdown',outside,true);
      root.removeEventListener('pointerdown',outside,true);nav.remove();items=[];
    }
    return {update,destroy};
  }
  return panes=>{
    const keep=new Set(),next=new Set();
    const rails=Array.from(document.querySelectorAll(native)).filter(n=>n.checkVisibility({opacityProperty:true,visibilityProperty:true}));
    for(const {box,type} of panes){
      if(type!=='ChatGPT'&&type!=='Work')continue;
      const port=scroller(box);
      if(!port||keep.has(port))continue;
      const rect=port.getBoundingClientRect();
      if(rect.width<230||Math.min(rect.bottom,innerHeight)-Math.max(rect.top,58)<200)continue;
      if(rails.some(n=>{
        if(port.contains(n))return true;
        const r=n.getBoundingClientRect();
        return r.width&&r.height&&r.right>rect.left&&r.left<rect.right&&r.bottom>rect.top&&r.top<rect.bottom;
      }))continue;
      next.add(box);
      const nodes=questions(box);
      if(!nodes.length)continue;
      keep.add(port);
      if(!views.has(port))views.set(port,create(port));
      views.get(port).update(nodes,rect);
    }
    if(next.size!==watched.size||[...next].some(n=>!watched.has(n))){
      observer.disconnect();
      for(const box of watched)if(!next.has(box))cache.delete(box);
      for(const box of next)observer.observe(box,{childList:true,subtree:true,attributes:true,
        attributeFilter:['hidden','inert','aria-hidden','data-user-message-bubble','data-message-author-role','data-turn']});
      watched=next;
    }
    for(const [port,view] of views)if(!keep.has(port)){view.destroy();views.delete(port)}
  };
}
