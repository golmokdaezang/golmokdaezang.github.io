(() => {
const bucket='report-attachments', prefix='/report-media/';
const image=/\.(png|jpe?g|webp|gif)$/i;
const allowed=/\.(pdf|md|txt|log|png|jpe?g|webp|gif|docx|hwp|hwpx|pptx|xlsx|csv|py|c|cpp|java|zip|7z)$/i;
const safeName=n=>n.normalize('NFC').replace(/[\\/\x00-\x1f\x7f]/g,'_').slice(0,180);
const make=(tag,text)=>{const e=document.createElement(tag); e.textContent=text; return e;};
const check=r=>{if(r.error)throw r.error;return r.data;};
async function list(c,id){return check(await c.storage.from(bucket).list(String(id),{limit:1000})).filter(x=>x.id);}
async function url(c,id,name,download=false){return check(await c.storage.from(bucket).createSignedUrl(id+'/'+name,60,download?{download:name.split('--').slice(1).join('--')}:{})).signedUrl;}
function original(n){return n.split('--').slice(1).join('--')||n;}
function ref(n){return prefix+encodeURIComponent(n);}
function refName(s){if(!s?.startsWith(prefix))return null;try{return decodeURIComponent(s.slice(prefix.length));}catch{return null;}}
function filename(f){return f.name.split('.').pop().toLowerCase();}
function stored(f){return crypto.randomUUID()+'--'+safeName(f.name).replace(/[^a-zA-Z0-9._-]/g,'_');}
// Encode a local copy only; never upload an additional original.
const MAX_FILE=20*1024*1024,MAX_PIXELS=40_000_000;
const formatSize=n=>n>=1048576?(n/1048576).toFixed(2)+' MB':Math.max(1,Math.round(n/1024))+' KB';
function imagePlan(name,mode){
 if(mode==='original')return null;
 if(/\.jpe?g$/i.test(name))return mode==='photo'?{edge:1920,quality:.86}:{edge:2560,quality:.90};
 if(mode==='photo'&&/\.png$/i.test(name))return {edge:1920,quality:.86,png:true};
 return null; // preserve PNG in auto mode, GIF, and any animated/previously compressed WebP
}
function safePng(buffer){
 const v=new DataView(buffer);if(v.byteLength<33||v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a)return false;
 for(let p=8;p+12<=v.byteLength;){const len=v.getUint32(p),kind=v.getUint32(p+4);if(len>v.byteLength-p-12)return false;if(kind===0x6163544c)return false;if(kind===0x49444154)return true;p+=len+12}
 return false;
}
async function optimizeImage(file,mode){
 const plan=imagePlan(file.name,mode);
 if(!plan)return {file,note:'원본 유지'};
 let bitmap,canvas;
 try{
  if(plan.png&&!safePng(await file.arrayBuffer()))return {file,note:'움직이는 PNG 또는 지원하지 않는 PNG · 원본 유지'};
  bitmap=await createImageBitmap(file);
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>MAX_PIXELS)return {file,note:'대형 이미지 · 원본 유지'};
  const scale=Math.min(1,plan.edge/Math.max(bitmap.width,bitmap.height)),w=Math.max(1,Math.round(bitmap.width*scale)),h=Math.max(1,Math.round(bitmap.height*scale));
  canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');
  ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,w,h);
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',plan.quality));
  if(!blob||blob.type!=='image/webp'||blob.size<=0)return {file,note:'변환 미지원 · 원본 유지'};
  if(blob.size>=file.size)return {file,note:'원본이 더 작음 · 원본 유지'};
  return {file:new File([blob],file.name.replace(/\.[^.]+$/,'.webp'),{type:'image/webp',lastModified:file.lastModified}),note:'WebP · '+w+' × '+h};
 }catch{return {file,note:'변환 실패 · 원본 유지'}}
 finally{bitmap?.close?.();if(canvas){canvas.width=canvas.height=0}}
}
// Signed URLs are minted when an attachment is near the viewport, not at page open.
const imageLoaders=new WeakMap(),observed=new Set();
let observer,cleanupObserver;
function lazyAttachment(im,getUrl,valid){
 let running=null;
 const load=async(force=false)=>{
  if(!valid()||!im.isConnected)return '';
  if(!force&&im.getAttribute('src'))return im.src;
  if(running)return running;
  running=(async()=>{try{const src=await getUrl();if(valid()&&im.isConnected){im.src=src;im.style.minHeight='';return src}}catch{if(valid()&&im.isConnected){im.alt=(im.alt||'사진')+' (불러오기 실패)';im.style.minHeight=''}}return ''})();
  try{return await running}finally{running=null}
 };
 imageLoaders.set(im,load);
 im.decoding='async';im.style.minHeight='100px';
 if(!('IntersectionObserver'in window)){void load();return}
 if(!observer){
  observer=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;observer.unobserve(entry.target);observed.delete(entry.target);void imageLoaders.get(entry.target)?.()}},{rootMargin:'500px'});
  cleanupObserver=new MutationObserver(()=>{for(const target of observed)if(!target.isConnected){observer.unobserve(target);observed.delete(target)}});
  cleanupObserver.observe(document.body,{childList:true,subtree:true});
 }
 observed.add(im);observer.observe(im);
}

function gallery(root){
 if(!document.getElementById('report-gallery-css')){const style=make('style','');style.id='report-gallery-css';style.textContent=`.rg{margin:1em 0}.rg-track{display:grid;gap:8px;align-items:start}.rg[data-layout=grid] .rg-track{grid-template-columns:repeat(2,minmax(0,1fr))}.rg[data-layout=row] .rg-track{display:flex}.rg[data-layout=row] figure{flex:1;min-width:0}.rg[data-layout=collage] .rg-track{grid-template-columns:repeat(2,minmax(0,1fr))}.rg[data-layout=collage] figure:first-child{grid-row:span 2}.rg[data-layout=slide] .rg-track{display:flex;overflow-x:auto;scroll-snap-type:x mandatory}.rg[data-layout=slide] figure{flex:0 0 100%;scroll-snap-align:start}.rg figure{margin:0!important;min-width:0}.rg img{display:block;width:100%;height:auto;cursor:zoom-in}.rg figcaption{text-align:center;font-size:.85em}.rg-controls{display:flex;justify-content:center;gap:12px;margin-top:8px}.rg-light{position:fixed;inset:0;max-width:100vw;max-height:100vh;width:100%;height:100%;margin:0;background:#111e;color:white;border:0;padding:12px;box-sizing:border-box}.rg-light img{max-width:95%;max-height:80vh;object-fit:contain;display:block;margin:auto}.rg-light div{display:flex;justify-content:center;gap:16px}.rg-light button{color:inherit;background:#333;padding:8px 16px}`;document.head.append(style);}
 for(const block of root.querySelectorAll('[data-report-gallery]')){if(block.classList.contains('rg'))continue;const mode=block.dataset.reportGallery;if(!['slide','grid','row','collage'].includes(mode))continue;const imgs=[...block.querySelectorAll('img')];if(!imgs.length)continue;block.className='rg';block.dataset.layout=mode;const track=make('div','');track.className='rg-track';block.replaceChildren(track);imgs.forEach((im,i)=>{const f=make('figure','');f.append(im);if(im.alt && !/\.(png|jpe?g|webp|gif)$/i.test(im.alt.trim()))f.append(make('figcaption',im.alt));track.append(f);im.tabIndex=0;im.onclick=()=>light(imgs,i,root);im.onkeydown=e=>{if(e.key==='Enter')im.click();};});if(mode==='slide'){const controls=make('div','');controls.className='rg-controls';const prev=make('button','‹'),next=make('button','›'),count=make('span','1 / '+imgs.length);prev.type=next.type='button';const move=d=>track.scrollBy({left:d*track.clientWidth,behavior:'smooth'});prev.onclick=()=>move(-1);next.onclick=()=>move(1);track.onscroll=()=>count.textContent=Math.min(imgs.length,Math.round(track.scrollLeft/Math.max(1,track.clientWidth))+1)+' / '+imgs.length;controls.append(prev,count,next);block.append(controls);}}
}
function light(imgs,i,root){const d=make('dialog','');d.className='rg-light';const im=make('img',''),bar=make('div',''),prev=make('button','이전'),next=make('button','다음'),close=make('button','닫기');for(const b of [prev,next,close])b.type='button';let seq=0;async function show(){const token=++seq,source=imgs[i];im.removeAttribute('src');im.alt=source.alt;const loader=imageLoaders.get(source),src=loader?await loader(true):source.getAttribute('src');if(token===seq&&src)im.src=src;}prev.onclick=()=>{i=(i+imgs.length-1)%imgs.length;show();};next.onclick=()=>{i=(i+1)%imgs.length;show();};close.onclick=()=>d.close();d.onclose=()=>d.remove();bar.append(prev,next,close);d.append(bar,im);(root.closest('dialog')||document.body).append(d);show();d.showModal();}
function markdown(source){return source;}
async function render(c,id,root,valid=()=>true){
 gallery(root); const rows=await list(c,id); if(!valid())return;
 const names=new Set(rows.map(r=>r.name)); const used=new Set();
 for(const im of root.querySelectorAll('img')){const n=refName(im.getAttribute('src'));if(!n){im.loading='lazy';im.decoding='async';continue}im.removeAttribute('src');if(names.has(n)&&image.test(n)){used.add(n);im.style.maxWidth='100%';im.style.height='auto';lazyAttachment(im,()=>url(c,id,n),valid);}}
 const rest=rows.filter(r=>!used.has(r.name));if(!rest.length||!valid())return;
 const section=make('section','');section.className='report-attachments';section.append(make('h3','첨부 자료'));
 for(const r of rest){const line=make('div','');line.className='report-file';line.append(make('span',original(r.name)+' · '+Math.ceil((r.metadata?.size||0)/1024)+' KB'));
 for(const mode of (image.test(r.name)||/\.pdf$/i.test(r.name)?['열기','다운로드']:['다운로드'])){const b=make('button',mode);b.type='button';b.onclick=async()=>{try{if(mode==='다운로드'){const a=document.createElement('a');a.href=await url(c,id,r.name,true);a.click();}else{const frame=make('iframe','');frame.title=original(r.name);frame.setAttribute('sandbox','');frame.style.cssText='width:100%;height:65vh;border:0';if(image.test(r.name)){const im=make('img','');im.alt=original(r.name);im.src=await url(c,id,r.name);im.style.maxWidth='100%';line.append(im);}else{frame.src=await url(c,id,r.name);line.append(frame);}b.disabled=true;}}catch(e){alert(e.message);}};line.append(b);}section.append(line);}root.append(section);
}
function editor(c,t,preview,getId,status){const pending=new Map(), existing=new Map(), removed=new Set(), blobs=new Map(), stats=new Map();const input=document.getElementById('report-files'),zone=document.getElementById('report-drop'),rows=document.getElementById('report-list');let working=false,adding=false;const selected=new Set(),mode=document.getElementById('report-image-mode'),total=document.getElementById('report-image-total');
 const displayName=(n,f)=>stats.get(n)?.name||(pending.has(n)?f.name:original(n));
 function updateTotal(){if(!total)return;const entries=[...stats.values()];const before=entries.reduce((s,x)=>s+x.before,0),after=entries.reduce((s,x)=>s+x.after,0);total.textContent=entries.length?'이번 첨부 사진 '+entries.length+'장 · '+formatSize(before)+' → '+formatSize(after)+' · '+Math.round((1-after/before)*100)+'% 절약':'사진 첨부 후 압축 용량이 표시됩니다.';}
 function insert(n,label){t.setRangeText('\n!['+label.replace(/[\[\]\n]/g,'')+']('+ref(n)+')\n',t.selectionStart,t.selectionEnd,'end');t.focus();preview();}
 function draw(){rows.replaceChildren();for(const [n,f] of [...existing,...pending]){if(removed.has(n))continue;const line=make('div','');line.className='report-file';line.append(make('span',displayName(n,f)));const info=stats.get(n);if(info){const small=make('small',formatSize(info.before)+' → '+formatSize(info.after)+' · '+info.note);small.className='report-opt-info';line.append(small);}if(image.test(n)){const cb=document.createElement('input');cb.type='checkbox';cb.checked=selected.has(n);cb.setAttribute('aria-label',original(n)+' 선택');cb.onchange=()=>{if(cb.checked)selected.add(n);else selected.delete(n);};line.prepend(cb);const b=make('button','본문 삽입');b.type='button';b.onclick=()=>{if(!working&&!adding)insert(n,displayName(n,f));};line.append(b);}const x=make('button','제거');x.type='button';x.onclick=()=>{if(working||adding)return;selected.delete(n);stats.delete(n);if(pending.has(n)){pending.delete(n);URL.revokeObjectURL(blobs.get(n));blobs.delete(n);}else removed.add(n);t.value=t.value.split('\n').filter(l=>!l.includes(ref(n))).join('\n');draw();preview();};line.append(x);rows.append(line);}updateTotal();document.dispatchEvent(new CustomEvent("marine:attachment-list-changed"));}
 async function add(files,inline=false){
  if(working||adding||window.MarineEditorIsBusy?.())return;
  adding=true;input.disabled=zone.disabled=true;if(mode)mode.disabled=true;
  const previous=t.readOnly;t.readOnly=true;const selectedMode=mode?.value||'auto';
  let count=0,skipped=0;
  try{
   for(const f of files){
    if(!allowed.test(f.name)||f.size>MAX_FILE||f.size===0){skipped++;continue}
    if(existing.size-removed.size+pending.size>=100){skipped+=files.length-count-skipped;break}
    if(/\.md$/i.test(f.name)&&confirm('Markdown 파일의 내용을 본문에 불러올까요?')){t.setRangeText(await f.text(),t.selectionStart,t.selectionEnd,'end');count++;continue}
    status('첨부 자료 준비 중 · '+(count+skipped+1)+' / '+files.length+' · '+f.name);
    const optimized=image.test(f.name)?await optimizeImage(f,selectedMode):{file:f,note:''};
    const actual=optimized.file,n=stored(actual);
    pending.set(n,actual);count++;
    if(image.test(n)){
     stats.set(n,{name:f.name,before:f.size,after:actual.size,note:optimized.note});
     blobs.set(n,URL.createObjectURL(actual));
     if(inline)insert(n,f.name);
     else{const key='![['+f.name+']]';t.value=t.value.split(key).join('!['+f.name.replace(/[\[\]]/g,'')+']('+ref(n)+')')}
    }
   }
   draw();preview();status('첨부 준비 완료 · '+count+'개'+(skipped?' · 제외 '+skipped+'개 (파일당 20MB, 문서당 100개, 지원 형식 확인)':''));
  }catch(e){draw();preview();status('첨부 처리 중 오류: '+e.message)}
  finally{adding=false;input.disabled=zone.disabled=working;if(mode)mode.disabled=working;t.readOnly=working||previous}
 }
 input.onchange=()=>{add([...input.files]);input.value='';};zone.onclick=()=>input.click();for(const target of [zone,t]){target.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault();});target.addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();add([...e.dataTransfer.files],target===t);}});}t.addEventListener('paste',e=>{const fs=[...e.clipboardData.files].filter(f=>image.test(f.name));if(fs.length){e.preventDefault();add(fs,true);}});
 return {images(){return [...existing,...pending].filter(([n])=>/^[A-Za-z0-9._-]+$/.test(n)&&image.test(n)&&!removed.has(n)).map(([n,f])=>({name:n,label:displayName(n,f)}));},async imageUrl(name){if(!image.test(name)||removed.has(name))return "";if(blobs.has(name))return blobs.get(name);if(existing.has(name)&&getId())return url(c,getId(),name);return "";},group(mode){if(working||adding)return;const ns=[...selected];if(!ns.length){status('첨부 사진을 먼저 선택하세요.');return;}const esc=v=>v.replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;');const html='\n\n<div data-report-gallery="'+mode+'">\n'+ns.map(n=>'<img src="'+ref(n)+'" alt="'+esc(original(n))+'">').join('\n')+'\n</div>\n\n';t.setRangeText(html,t.selectionStart,t.selectionEnd,'end');selected.clear();draw();preview();},async load(id){for(const r of await list(c,id))existing.set(r.name,r);draw();},async preview(root){gallery(root);for(const im of root.querySelectorAll('img')){const n=refName(im.getAttribute('src'));if(!n)continue;im.removeAttribute('src');if(blobs.has(n))im.src=blobs.get(n);else if(existing.has(n)&&!removed.has(n)){try{im.src=await url(c,getId(),n);}catch{}}}},isAdding(){return adding;},lock(v){working=v;input.disabled=zone.disabled=v||adding;if(mode)mode.disabled=v||adding;t.readOnly=v||adding;},async save(id){for(const [n,f] of pending){await check(await c.storage.from(bucket).upload(id+'/'+n,f,{contentType:({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',pdf:'application/pdf'})[filename(f)]||'application/octet-stream',upsert:false}));existing.set(n,{name:n,metadata:{size:f.size}});pending.delete(n);} },async cleanup(id){if(removed.size){check(await c.storage.from(bucket).remove([...removed].map(n=>id+'/'+n)));removed.clear();}}};
}
window.ReportFiles={editor,render,list,gallery,coverUrl:async(c,id,name)=>{if(!/^[A-Za-z0-9._-]+$/.test(name)||!image.test(name))return "";return url(c,id,name);},removeAll:async(c,id)=>{const rows=await list(c,id);if(rows.length)check(await c.storage.from(bucket).remove(rows.map(r=>id+'/'+r.name)));}};
})();