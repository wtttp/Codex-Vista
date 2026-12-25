import {bind,isMain,dotPane,workForm} from './bridge.mjs';
import {mount} from './widget.mjs';

// Only a Codex chat surface may receive the local wallpaper and font settings.
const isChat = `document.documentElement.dataset.codexWindowType==='electron' &&
  !!document.querySelector('[data-thread-user-message-navigation-content], [data-thread-scroll-footer], [data-codex-composer-root]:not(.messaging-root *), [data-chatgpt-composer], .thread-scroll-container, [data-thread-scroll-container], ${workForm}, ${dotPane}')`;

export function windowManager({send,readWidth,saveWidth,check=isMain,install=mount}){
  const windows=new Map();
  let ticks=0;
  async function release(win){
    if(win.link){
      const old=win.link;
      win.link=null;
      await old.set(0).catch(()=>{});
      await old.detach().catch(()=>{});
    }
    win.sync=null;
    win.applied=-1;
  }
  async function scan(){
    const {targetInfos}=await send('Target.getTargets');
    const ids=new Set(targetInfos.filter(t=>t.type==='page' && check(t.url)).map(t=>t.targetId));
    for(const [id,win] of windows){
      if(!ids.has(id)){
        windows.delete(id);
        // A closed target already discarded its document and style sheets.
        if(win.link)await win.link.detach().catch(()=>{});
      }
    }
    for(const id of ids){
      if(!windows.has(id))windows.set(id,{id,applied:-1,retry:0,failures:0});
    }
  }
  async function update(win,width){
    if(win.retry>Date.now())return;
    try{
      if(!win.link)win.link=await bind(send,win.id,check);
      const {call,set}=win.link;
      if(!win.sync){
        const {frameTree:{frame}}=await call('Page.getFrameTree');
        if(!check(frame.url))throw Error('not a client window');
        const {executionContextId}=await call('Page.createIsolatedWorld',{frameId:frame.id,worldName:'WideViewControls'});
        const result=await call('Runtime.evaluate',{expression:isChat,contextId:executionContextId,returnByValue:true});
        if(result.result?.value!==true){win.retry=Date.now()+1000;return}
        win.sync=await install(call,width,check);
      }
      const requested=await win.sync(width);
      // Poll results from idle windows must never undo a change in another one.
      if(requested!==width){
        if(!Number.isInteger(requested)||(requested!==0&&(requested<30||requested>100)))throw Error('percent');
        saveWidth(requested);
      }
      const current=readWidth();
      if(win.applied!==current){await set(current);win.applied=current}
      win.failures=0;
    }catch{
      // Navigation, reload or closure invalidates only this window's session.
      await release(win);
      win.retry=Date.now()+Math.min(5000,250*2**Math.min(win.failures++,5));
    }
  }
  return async function tick(rescan=false){
    if(rescan||ticks++%4===0)await scan();
    const width=readWidth();
    await Promise.all([...windows.values()].map(win=>update(win,width)));
    const all=[...windows.values()];
    return {active:all.filter(w=>w.sync).length,failed:all.filter(w=>w.failures).length};
  };
}
