// This function runs only inside WideView's isolated renderer context.
export function background({panel,el,btn},saved,dotPane){
 const defaults={enabled:true,alpha:85,mode:'cover',x:50,y:50,blur:0};
 let opts={...defaults,...saved?.options}, image=null, data='', generation=0, dirty=false, revision=0,saveAt=0;
 const group=el(panel,'div','','border-top:1px solid #8885;margin-top:15px;padding-top:14px');
 const flex='display:flex;align-items:center;justify-content:space-between;gap:8px;';
 const head=el(group,'div','',flex+'font-weight:600');
 el(head,'span','对话背景','');
 const enabled=el(head,'button','',btn);
 const file=el(group,'input','','display:none');
 file.type='file';file.accept='image/jpeg,image/png,image/webp';
 const actions=el(group,'div','',flex+'margin-top:10px');
 const pick=el(actions,'button','选择本地图片',btn+'flex:1');
 const clear=el(actions,'button','移除',btn);
 const note=el(group,'div','','font-size:12px;opacity:.78;margin:8px 0;line-height:1.6');
 note.setAttribute('role','status');
 const controls=el(group,'div','','');
 const refresh=[];
 function slider(name,key,max,unit){
   const line=el(controls,'label','',flex+'margin:9px 0');
   el(line,'span',name,'min-width:42px');
   const r=el(line,'input','','min-width:0;flex:1;accent-color:#149783');
   r.type='range';r.min=0;r.max=max;r.setAttribute('aria-label',name);
   const label=el(line,'span','','min-width:43px;text-align:right;font-variant-numeric:tabular-nums');
   r.oninput=()=>{opts[key]=Number(r.value);change()};
   refresh.push(()=>{r.value=opts[key];label.textContent=opts[key]+unit});
 }
 slider('透明度','alpha',100,'%');
 const row=el(controls,'label','填充方式',flex);
 const select=el(row,'select','',btn+'min-width:135px');
 for(const [val,name] of Object.entries({cover:'铺满裁切',contain:'完整显示',stretch:'拉伸',native:'原尺寸',tile:'平铺'})){
   const option=el(select,'option',name,'');option.value=val;
 }
 select.onchange=()=>{opts.mode=select.value;change()};
 const align=el(controls,'div','','display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:11px 0');
 const cells=[];
 for(const y of [0,50,100])for(const x of [0,50,100]){
   const label=['左上','上方','右上','左侧','居中','右侧','左下','下方','右下'][cells.length];
   const b=el(align,'button',label,btn+'font-size:12px;padding:3px');
   b.onclick=()=>{opts.x=x;opts.y=y;change()};
   cells.push(()=>{const on=x===opts.x&&y===opts.y;b.style.background=on?'#117668':'Canvas';b.style.color=on?'white':'CanvasText';b.setAttribute('aria-pressed',String(on))});
 }
 slider('模糊','blur',20,'px');
 el(controls,'button','重置背景参数',btn+'width:100%').onclick=()=>{opts={...defaults};change()};
 const views=new Map();
 let frame=0;
 function schedule(){if(!frame)frame=requestAnimationFrame(()=>{frame=0;paint()})}
 function detach(){
   for(const view of views.values())view.release();
   views.clear();
 }
 function paint(){
   if(!image||!opts.enabled||!panel.isConnected){detach();return}
   const visible=new Set();
   const scroll='.thread-scroll-container,[data-thread-scroll-container],'+dotPane+' .conversation-viewport > .messages-scroll';
   const content='[data-thread-user-message-navigation-content]';
   // Cached threads can precede the active one. Empty chats may have only a scroller.
   for(const node of document.querySelectorAll(scroll+','+content)){
     const box=node.closest(scroll)||node;
     if(visible.has(box)||!box.clientWidth||!box.clientHeight||
        box.closest('[hidden],[inert],[aria-hidden="true"]')||
        !box.checkVisibility({visibilityProperty:true,opacityProperty:true,contentVisibilityAuto:true}))continue;
     const rect=box.getBoundingClientRect();
     if(rect.bottom<=0||rect.right<=0||rect.top>=innerHeight||rect.left>=innerWidth)continue;
     visible.add(box);
   }
   for(const [box,view] of views){
     if(!visible.has(box)){view.release();views.delete(box)}
   }
   for(const box of visible){
     if(!views.has(box))views.set(box,createView(box));
     views.get(box).draw();
   }
 }
 function createView(box){
   const layer=document.createElement('div');
   layer.setAttribute('aria-hidden','true');
   layer.setAttribute('data-wideview-background','');
   layer.style.cssText='all:initial;position:fixed;pointer-events:none;user-select:none;z-index:-1;overflow:hidden;display:block;contain:strict;';
   const canvas=el(layer.attachShadow({mode:'closed'}),'canvas','','display:block;width:100%;height:100%;pointer-events:none');
   const ctx=canvas.getContext('2d');
   const original=box.style.isolation;
   let previous='',geometry='';
   function release(){
     layer.remove();
     if(box.style.isolation==='isolate')box.style.isolation=original;
     canvas.width=canvas.height=1;
   }
   function draw(){
     if(box.style.isolation!=='isolate')box.style.isolation='isolate';
     if(layer.parentElement!==box)box.prepend(layer);
     const r=box.getBoundingClientRect();
     const left=Math.max(0,r.left),top=Math.max(0,r.top);
     const w=Math.round(Math.min(innerWidth,r.right)-left),h=Math.round(Math.min(innerHeight,r.bottom)-top);
     if(w<=0||h<=0)return;
     const style=layer.style;
     const rectKey=[left,top,w,h].join('/');
     if(geometry!==rectKey||Math.abs(layer.getBoundingClientRect().top-top)>.5||Math.abs(layer.getBoundingClientRect().left-left)>.5){
     geometry=rectKey;
     style.width=w+'px';style.height=h+'px';
     style.left=left+'px';style.top=top+'px';
     const actual=layer.getBoundingClientRect();
     if(Math.abs(actual.left-left)>0.5)style.left=(2*left-actual.left)+'px';
     if(Math.abs(actual.top-top)>0.5)style.top=(2*top-actual.top)+'px';
     }
     style.opacity=(100-opts.alpha)/100;
     canvas.style.filter=opts.blur?'blur('+opts.blur+'px)':'none';
     const sig=[generation,w,h,opts.mode,opts.x,opts.y].join('/');
     if(sig===previous)return;
     previous=sig;canvas.width=w;canvas.height=h;
     const iw=image.width,ih=image.height;
     const k=opts.mode==='cover'?Math.max(w/iw,h/ih):opts.mode==='contain'?Math.min(w/iw,h/ih):1;
     const dw=opts.mode==='stretch'?w:iw*k,dh=opts.mode==='stretch'?h:ih*k;
     const dx=(w-dw)*opts.x/100,dy=(h-dh)*opts.y/100;
     if(opts.mode==='tile'){
       ctx.save();ctx.translate(dx,dy);ctx.fillStyle=ctx.createPattern(image,'repeat');ctx.fillRect(-dx,-dy,w,h);ctx.restore();
     }else ctx.drawImage(image,dx,dy,dw,dh);
   }
   return {draw,release};
 }
 function render(){
   enabled.disabled=clear.disabled=!image;
   controls.hidden=!image;
   enabled.textContent=image&&opts.enabled?'已开启':'已关闭';
   enabled.setAttribute('aria-pressed',String(!!image&&opts.enabled));
   pick.textContent=image?'更换图片':'选择本地图片';
   select.value=opts.mode;align.style.display=opts.mode==='stretch'?'none':'grid';
   [...refresh,...cells].forEach(f=>f());
   note.textContent=image?'仅本机保存 · 透明度越高，图片越淡':'支持 JPG、PNG、WebP，最大 32 MB';
   schedule();
 }
 function change(withImage=false){
   revision++;dirty=true;saveAt=performance.now()+(withImage?0:380);if(withImage)dirtyImage=true;render();
 }
 let dirtyImage=false,token=0;
 async function load(blob,existing=''){
   const serial=++token;
   try{
     if(!['image/png','image/jpeg','image/webp'].includes(blob.type)||blob.size>33554432)throw Error();
     const bitmap=await createImageBitmap(blob);
     if(serial!==token){bitmap.close();return}
     const scale=Math.min(1,3840/Math.max(bitmap.width,bitmap.height));
     const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale));
     c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
     const next=existing||c.toDataURL('image/webp',0.88);
     if(next.length>12582912||!next.startsWith('data:image/webp;base64,'))throw Error();
     data=next;image=c;generation++;
     if(!existing){opts.enabled=true;change(true)}else render();
   }catch{note.textContent='图片无法读取或过大，请换一张。'}
 }
 pick.onclick=()=>file.click();
 file.onchange=()=>{const f=file.files[0];file.value='';if(f)load(f)};
 enabled.onclick=()=>{opts.enabled=!opts.enabled;change()};
 clear.onclick=()=>{token++;image=null;data='';generation++;opts={...defaults};detach();change(true)};
 window.addEventListener('resize',schedule);
 document.addEventListener('scroll',()=>{if(views.size)schedule()},true);
 render();
 if(saved?.image){
   const bytes=Uint8Array.from(atob(saved.image.split(',')[1]),v=>v.charCodeAt(0));
   load(new Blob([bytes],{type:'image/webp'}),saved.image);
 }
 return {tick(){if(image&&opts.enabled)schedule();return dirty&&performance.now()>=saveAt?revision:0},
   snapshot(){return {options:opts,...(dirtyImage?{image:data}:{}),revision}},
   ack(id,ok){if(id===revision){dirty=false;dirtyImage=false;if(!ok)note.textContent='保存失败，本次调整仅在当前窗口有效。'}}
 };
}
