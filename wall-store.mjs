import {dataFile} from './paths.mjs';
import {readFileSync,writeFileSync,renameSync,statSync,unlinkSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
function validate({options:o,image}){
 const allowed=(x,v)=>v.includes(x);
 if(!o||typeof o.enabled!=='boolean'||!Number.isInteger(o.alpha)||o.alpha<0||o.alpha>100||
    !Number.isInteger(o.blur)||o.blur<0||o.blur>20||![o.x,o.y].every(x=>allowed(x,[0,50,100]))||
    !allowed(o.mode,['cover','contain','native','stretch','tile']))throw Error('settings');
 if(typeof image!=='string'||image.length>12582912||!/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+=*$/.test(image))throw Error('format');
 const {enabled,alpha,mode,x,y,blur}=o;
 return {options:{enabled,alpha,mode,x,y,blur},image};
}
export function createStore(url=dataFile('wallpaper.json')){
 let current=null;
 try{if(statSync(url).size<12600000)current=validate(JSON.parse(readFileSync(url,'utf8')))}catch{}
 return {get:()=>current,save(change){
    if(change.image===''){
      try{unlinkSync(url)}catch(e){if(e.code!=='ENOENT')throw e}
      current=null;return;
    }
    const next=validate({options:change.options,image:change.image??current?.image});
    const temp=new URL('wall-'+randomUUID()+'.tmp',url);
    writeFileSync(temp,JSON.stringify(next),{flag:'wx'});
    try{renameSync(temp,url)}catch(e){try{unlinkSync(temp)}catch{}throw e}
    current=next;
 }};
}
