import {mount} from './widget.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {connect,bind,isMain} from './bridge.mjs';
import {dataFile as file} from './paths.mjs';
let last='';
function state(s){if(last===s)return;try{writeFileSync(file('status.txt'),process.pid+'|'+s);last=s}catch{}}
function setting(){
 try{
   const v=readFileSync(file('width.txt'),'utf8').trim();
   if(/^(?:[3-9][0-9]|100|0)$/.test(v))return Number(v);
 }catch(e){if(e.code==='ENOENT')return 61}
 return 0;
}
function official(){
 const ps=process.env.SystemRoot+'\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
 return execFileSync(ps,['-NoProfile','-NonInteractive','-Command',`
 [Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='Stop'
 if(Get-Process ChatGPT -ErrorAction SilentlyContinue){'busy';exit}
 $p=Get-AppxPackage -Name OpenAI.Codex
 if($p.SignatureKind -ne 'Store' -or $p.PackageFamilyName -ne 'OpenAI.Codex_2p2nqsd0c76g0'){exit 1}
 $path=Join-Path $p.InstallLocation 'app\\ChatGPT.exe'
 if(!(Test-Path -LiteralPath $path -PathType Leaf)){exit 1}
 $path`],{encoding:'utf8',timeout:12000,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim();
}
async function start(){

 const exe=official();
 if(exe==='busy')return;
 if(!exe.endsWith('\\ChatGPT.exe'))throw Error();
 const {child,send}=connect(exe);
 if(!child.pid){state('启动失败，请使用官方入口。');return}
 state('等待客户端管道响应…');
 let current=null,applied=-1,failures=0,ticks=0;
 child.once('exit',()=>{state('客户端已退出。');process.exit(0)});
 while(child.exitCode===null){
  try{
   if(!current||ticks++%12===0){
    const {targetInfos}=await send('Target.getTargets');
    const main=targetInfos.filter(t=>t.type==='page'&&isMain(t.url));
    if(current&&!main.some(t=>t.targetId===current.id)){
      await current.detach().catch(()=>{});current=null;
    }
    if(!current){
      if(main.length!==1){state('等待唯一的 Codex 聊天主窗口…');await wait(1800);continue}
      current=await bind(send,main[0].targetId);
      current.id=main[0].targetId;applied=-1;
    }
   }
   let n=setting();
   if(!current.sync && !current.disabled){
     try{current.sync=await mount(current.call,n)}
     catch{current.disabled=true}
   }
   if(current.sync){
     const requested=await current.sync(n);
     if(requested!==n){
        try{writeFileSync(file('width.txt'),String(requested));n=requested}
        catch{state('不能保存比例，已恢复原值')}
     }
   }
   if(applied!==n){
     await current.set(n);applied=n;
     state((current.sync?'窗口控件':'仅样式')+' · '+(n?n+'%':'原生宽度'));
   }
   failures=0;
  }catch{
    if(current){await current.set(0).catch(()=>{});await current.detach().catch(()=>{});current=null}
    if(++failures>=4){state('管道或页面不兼容，已停止调整。请正常退出 Codex。');return}
    state('等待页面加载或重新连接…');await wait(1500);
  }
  await wait(250);
 }
}
start().catch(()=>state('无法启动，请检查商店安装和运行环境。'));
