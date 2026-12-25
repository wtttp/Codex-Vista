import {windowManager} from './windows.mjs';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as wait} from 'node:timers/promises';
import {connect} from './bridge.mjs';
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
 const probe=readFileSync(new URL('./detect-client.ps1',import.meta.url),'utf8');
 const [path,version,status]=execFileSync(ps,['-NoProfile','-NonInteractive','-Command',probe],
   {encoding:'utf8',timeout:30000,windowsHide:true,stdio:['ignore','pipe','ignore']}).trim().split(/\r?\n/);
 if(!version||!path.toLowerCase().endsWith('.exe'))throw Error('Invalid client');
 if(status==='busy')return 'busy';
 if(status!=='ready')throw Error('Unexpected probe result');
 return path;
}
async function start(){

 const exe=official();
 if(exe==='busy'){state('请完全退出客户端后重试。');return}

 const {child,send}=connect(exe);
 if(!child.pid){state('启动失败，请使用官方入口。');return}
 state('等待客户端管道响应…');
 child.once('exit',()=>{state('客户端已退出。');process.exit(0)});
 const tick=windowManager({send,readWidth:setting,saveWidth:n=>writeFileSync(file('width.txt'),String(n))});
 while(child.exitCode===null){
   try{
     const {active,failed}=await tick();
     const n=setting();
     state((active?'窗口控件 × '+active+' · '+(n?n+'%':'原生宽度'):'等待聊天窗口')+
       (failed?' · 重连中 '+failed:''));
   }catch{
     state('等待客户端管道重新连接…');
     await wait(1000);
   }
   await wait(250);
 }
}
start().catch(()=>state('无法启动，请检查商店安装和运行环境。'));
