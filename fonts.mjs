import { readFileSync, writeFileSync } from 'node:fs';
import { dataFile } from './paths.mjs';
import { dotPane, workForm } from './bridge.mjs';

export function validateFont(value) {
  if (typeof value !== 'string' || !/^[\p{L}\p{N} ._+-]{0,64}$/u.test(value)) throw Error('字体名不合法');
  return value.trim();
}
export function normalize(settings) {
  const size = n => {
    if (n === 0 || (Number.isInteger(n) && n >= 10 && n <= 36)) return n;
    throw Error('字号必须为 10–36 的整数');
  };
  return {
    body: validateFont(settings.body), code: validateFont(settings.code),
    bodySize: size(settings.bodySize), codeSize: size(settings.codeSize)
  };
}

export function fontCSS(settings) {
  const {body, code, bodySize, codeSize} = normalize(settings);
  const root = ':root[data-codex-window-type="electron"] ';
  const chat = root+':is([data-thread-user-message-navigation-content],'+dotPane+' .conversation-viewport > .messages-scroll > .message-list)';
  const editor = root+':is([data-codex-composer-root]:not(.messaging-root *),'+workForm+','+dotPane+' [data-dot-composer]) :is(.ProseMirror,textarea,[contenteditable="true"])';
  const prose = ':is([data-user-message-bubble],[data-markdown-text-style="assistant-message"],[class*="MarkdownRoot-"],.markdown,.text-size-chat,.message-text,[data-dot-selectable-message])';
  const fixed = ':is(pre,code,kbd,.text-size-code,.font-mono,[data-code-block])';
  const safe = ':not(:is(.katex,.katex *,.MathJax,.MathJax *,math,math *,mjx-container,mjx-container *))';
  const bodyName = body ? '"' + body + '", system-ui, sans-serif' : '';
  const codeName = code ? '"' + code + '", ui-monospace, monospace' : '';
  const rule = (selector, declarations) => {
    const items = Object.entries(declarations).filter(([,v]) => v);
    return items.length ? selector + '{' + items.map(([k,v]) => k + ':' + v + ' !important;').join('') + '}' : '';
  };
  const px = n => n ? n + 'px' : '';
  const bodyVars = {
    '--codex-chat-font-size':px(bodySize),'--codex-chat-font-size-override':px(bodySize),
    '--markdown-host-font-size':px(bodySize),'--markdown-font-size':px(bodySize),
    '--codex-content-font-family':bodyName,'--font-content':bodyName
  };
  const codeVars = {
    '--codex-chat-code-font-size':px(codeSize),'--codex-chat-code-font-size-override':px(codeSize),
    '--font-code-family':codeName,'--font-mono':codeName
  };
  return rule(chat+','+editor, {...bodyVars,...codeVars}) +
    rule(chat+' '+prose+safe+':not(pre,code,.font-mono),'+editor, {
      ...bodyVars, 'font-family':bodyName,'font-size':px(bodySize),'line-height':bodySize?'1.6':''
    }) +
    rule(chat+' '+fixed+safe+','+editor+' :is(pre,code)'+safe, {
      ...codeVars,'font-family':codeName,'font-size':px(codeSize),'line-height':codeSize?'1.5':''
    });
}

export function fontStore(url=dataFile('fonts.json')) {
  const defaults = {body:'',code:'',bodySize:0,codeSize:0};
  return {
    read(){try{return normalize(JSON.parse(readFileSync(url,'utf8')))}catch{return defaults}},
    save(value){writeFileSync(url, JSON.stringify(normalize(value))+'\n')}
  };
}

// Runs in the isolated widget context. Only a validated settings object leaves it.
export function fontPanel({panel,el,btn},saved,valid) {
  const details=el(panel,'details','','margin-top:14px;padding-top:12px;border-top:1px solid #8885');
  el(details,'summary','字体与字号','cursor:pointer;font-weight:600;padding:3px 0');
  const fields={};
  const note=el(details,'div','字号单位为 px，默认跟随 Codex。','font-size:12px;opacity:.8;margin-top:8px');
  let revision=0,dirty=false;
  const changed=()=>{
    const settings=read();
    if(!settings)return;
    revision++;dirty=true;
    note.textContent='正在应用…';
  };
  function read(){
    const result={};
    for(const key of ['body','code']){
      const {select,input,size}=fields[key];
      try{
        result[key]=select.value==='custom'?valid(input.value):select.value;
        if(select.value==='custom'&&!result[key])throw Error();
      }catch{note.textContent='请输入有效的本机字体名。';return null}
      result[key+'Size']=Number(size.value);
    }
    return result;
  }
  for(const [key,label,fonts] of [
    ['body','正文',['Microsoft YaHei','Microsoft YaHei UI','DengXian','SimSun','KaiTi','FangSong','Source Han Sans SC','Noto Sans CJK SC','Segoe UI','Arial','Times New Roman']],
    ['code','代码',['Consolas','Cascadia Code','Cascadia Mono','JetBrains Mono','Fira Code','Courier New','Source Code Pro']]
  ]){
    const names={'Microsoft YaHei':'微软雅黑','Microsoft YaHei UI':'微软雅黑 UI',DengXian:'等线',SimSun:'宋体',KaiTi:'楷体',FangSong:'仿宋','Source Han Sans SC':'思源黑体'};
    const row=el(details,'div','','display:flex;align-items:center;gap:6px;margin:9px 0');
    el(row,'span',label,'white-space:nowrap');
    const select=el(row,'select','',btn+'min-width:0;flex:1;padding:5px 2px');
    select.setAttribute('aria-label',label+'字体');
    for(const name of ['',...fonts,'custom']){
      const text=name==='custom'?'自定义…':names[name]||name||'跟随 Codex';
      el(select,'option',text,'').value=name;
    }
    const size=el(row,'select','',btn+'width:72px;padding:5px 2px');
    size.setAttribute('aria-label',label+'字号');
    el(size,'option','默认','').value='0';
    for(let i=10;i<=36;i++)el(size,'option',i+' px','').value=String(i);
    const input=el(details,'input','',btn+'width:100%;box-sizing:border-box');
    input.placeholder='输入本机字体名，按回车应用';input.maxLength=64;
    input.setAttribute('aria-label','自定义'+label+'字体');
    input.spellcheck=false;
    const custom=saved[key]&&!fonts.includes(saved[key]);
    select.value=custom?'custom':saved[key];size.value=String(saved[key+'Size']);
    input.hidden=!custom;input.value=custom?saved[key]:'';
    fields[key]={select,size,input};
    select.onchange=()=>{input.hidden=select.value!=='custom';if(!input.hidden){input.focus();input.select()}changed()};
    size.onchange=changed;input.onchange=changed;
    input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();changed()}};
  }
  el(details,'button','恢复默认字体和字号',btn+'width:100%;margin-top:8px').onclick=()=>{
    for(const {select,size,input} of Object.values(fields)){
      select.value='';size.value='0';input.value='';input.hidden=true;
    }
    changed();
  };
  return {
    poll(){if(!dirty)return null;const value=read();return value?{revision,value}:null},
    ack(id,status){if(id===revision){dirty=false;note.textContent=status}}
  };
}
