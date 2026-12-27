(() => {
"use strict";
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const button=(text,fn)=>{const b=node("button",null,text);b.type="button";b.onclick=fn;return b};
const clamp=(x,a,b)=>Math.max(a,Math.min(Math.max(a,b),x));
const MEMO_KEY="marine-memo-layout-v2";
function local(){try{return JSON.parse(localStorage.getItem(MEMO_KEY)||"{}")||{}}catch{return {}}}
function memos(work,notes,admin,edit,save,updateText,saveText,hide){
 let layer=work.querySelector("#marine-memo-layer");if(!layer){layer=node("div");layer.id="marine-memo-layer";work.append(layer)}layer.replaceChildren();const positions=local();let z=1;
 notes.filter(n=>!n.desktopHidden&&(n.text||admin)).forEach((n,i)=>{
  const box=node("article","mx-sticky"),head=node("div","mx-sticky-head","MEMO"),text=node(admin?"textarea":"div","mx-sticky-text",admin?null:n.text||"메모를 작성하세요.");
  box.dataset.memo=n.id;box.dataset.color=n.color;if(n.private){box.dataset.private="true";head.textContent="PRIVATE MEMO"};head.tabIndex=0;head.setAttribute("aria-label","메모 위치 이동");
  if(admin){
   text.value=n.text||"";text.placeholder="메모를 작성하세요.";text.maxLength=1000;text.dataset.memoId=n.id;text.setAttribute("aria-label",n.private?"비공개 메모 내용":"공개 메모 내용");
   const actions=node("span","mx-memo-actions"),saveBtn=button("저장",()=>flush());saveBtn.disabled=true;saveBtn.title="입력한 메모 저장";const manageBtn=button("편집",()=>{window.MarineAudio?.play("memoOpen");edit()});manageBtn.title="메모 색상 및 삭제 관리";const closeBtn=button("×",async()=>{if(!hide||closeBtn.disabled)return;closeBtn.disabled=true;clearTimeout(timer);updateText(n.id,text.value);try{await hide(n.id)}catch(e){box.title="숨기기 실패: "+e.message;alert(box.title)}finally{closeBtn.disabled=false}});closeBtn.className="mx-memo-close";closeBtn.title="바탕화면에서 숨기기 · 내용 유지";closeBtn.setAttribute("aria-label","바탕화면에서 메모 숨기기");actions.append(saveBtn,manageBtn,closeBtn);head.append(actions);
   let timer=null,revision=0,saved=0,running=false,composing=false;
   async function flush(){
    clearTimeout(timer);timer=null;if(running||composing||revision===saved)return;
    const version=revision;running=true;saveBtn.textContent="저장 중";saveBtn.disabled=true;box.title="";
    try{await saveText(n.id);window.MarineAudio?.play("memoSave");saved=version;saveBtn.textContent="저장됨"}
    catch(e){saveBtn.textContent="재시도";box.title="메모 저장 실패: "+(e.message||e);saveBtn.title=box.title}
    finally{running=false;if(revision!==saved){saveBtn.disabled=false;if(revision!==version&&!composing){saveBtn.textContent="저장";timer=setTimeout(flush,700)}}else{saveBtn.disabled=true;saveBtn.title="저장 완료"}}
   }
   function changed(){updateText(n.id,text.value);revision++;saveBtn.disabled=false;saveBtn.textContent="저장";saveBtn.title="입력한 메모 저장";clearTimeout(timer);if(!composing)timer=setTimeout(flush,700)}
   text.addEventListener("compositionstart",()=>{composing=true;clearTimeout(timer)});
   text.addEventListener("compositionend",()=>{composing=false;changed()});
   text.addEventListener("input",changed);text.addEventListener("blur",()=>{if(!composing)flush()});
   text.addEventListener("pointerdown",()=>{box.style.zIndex=++z});
   text.addEventListener("keydown",e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"){e.preventDefault();flush()}});
  }
  box.append(head,text);layer.append(box);
  let x=0,y=0,drag=null,resize=null,chosenW=Number.isFinite(n.w)?n.w:240,chosenH=Number.isFinite(n.h)?n.h:178;
  function size(w,h){const maxW=Math.max(90,Math.min(480,layer.clientWidth)),maxH=Math.max(80,Math.min(420,layer.clientHeight));box.style.width=clamp(w,Math.min(150,maxW),maxW)+"px";box.style.height=clamp(h,Math.min(110,maxH),maxH)+"px"}
  size(chosenW,chosenH);const max=()=>({x:Math.max(0,layer.clientWidth-box.offsetWidth),y:Math.max(0,layer.clientHeight-box.offsetHeight)});
  function place(px,py){const b=max();x=clamp(px,0,b.x);y=clamp(py,0,b.y);box.style.left=x+"px";box.style.top=y+"px"}
  const saved=admin?n:positions[n.id]||positions[n.id.replace(/^public:/,"")]||n;const b=max();place(Number.isFinite(saved.x)?saved.x*b.x:Math.max(0,layer.clientWidth*.40+i*20),Number.isFinite(saved.y)?saved.y*b.y:Math.max(0,layer.clientHeight*.40+i*25));
  head.onpointerdown=e=>{if(e.button!==0||e.target.closest("button"))return;e.preventDefault();drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:x,oy:y};head.setPointerCapture(e.pointerId);box.style.zIndex=++z};
  head.onpointermove=e=>{if(drag?.id!==e.pointerId)return;const rect=()=>({x,y,width:box.offsetWidth,height:box.offsetHeight}),before=rect();place(drag.ox+e.clientX-drag.x,drag.oy+e.clientY-drag.y);if(before.x!==x||before.y!==y){if(!drag.moved){drag.moved=true;window.MarineAudio?.play("windowMove")}window.dispatchEvent(new CustomEvent("marine:window-drag",{detail:{before,after:rect(),element:box}}))}};
  async function persist(sized=false){const b=max(),xx=b.x?x/b.x:0,yy=b.y?y/b.y:0;if(admin){try{await save(n.id,xx,yy,...(sized?[chosenW,chosenH]:[]))}catch(e){box.title=e.message}}else{positions[n.id]={x:xx,y:yy};try{localStorage.setItem(MEMO_KEY,JSON.stringify(positions))}catch{}}}
  head.onpointerup=e=>{if(drag?.id!==e.pointerId)return;drag=null;persist()};
  head.onpointercancel=e=>{if(drag?.id!==e.pointerId)return;place(drag.ox,drag.oy);drag=null};
  head.onkeydown=e=>{if(e.target!==head)return;const delta={ArrowUp:[0,-10],ArrowDown:[0,10],ArrowLeft:[-10,0],ArrowRight:[10,0]}[e.key];if(delta){e.preventDefault();place(x+delta[0],y+delta[1]);persist()}};
  if(admin){const grip=button("",()=>{});grip.className="mx-sticky-resize";grip.title="메모 크기 조절";grip.setAttribute("aria-label","메모 크기 조절 (화살표 키)");
   box.append(grip);grip.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();resize={id:e.pointerId,x:e.clientX,y:e.clientY,w:box.offsetWidth,h:box.offsetHeight,chosenW,chosenH};grip.setPointerCapture(e.pointerId);box.style.zIndex=++z};
   grip.onpointermove=e=>{if(resize?.id!==e.pointerId)return;size(resize.w+e.clientX-resize.x,resize.h+e.clientY-resize.y);place(x,y)};
   grip.onpointerup=e=>{if(resize?.id!==e.pointerId)return;resize=null;chosenW=box.offsetWidth;chosenH=box.offsetHeight;persist(true)};
   grip.onpointercancel=e=>{if(resize?.id!==e.pointerId)return;chosenW=resize.chosenW;chosenH=resize.chosenH;size(chosenW,chosenH);place(x,y);resize=null};
   grip.onkeydown=e=>{const d={ArrowRight:[12,0],ArrowLeft:[-12,0],ArrowDown:[0,12],ArrowUp:[0,-12]}[e.key];if(!d)return;e.preventDefault();size(box.offsetWidth+d[0],box.offsetHeight+d[1]);chosenW=box.offsetWidth;chosenH=box.offsetHeight;place(x,y);persist(true)};
  }
  if(window.ResizeObserver){const observer=new ResizeObserver(()=>{if(!box.isConnected){observer.disconnect();return}if(!resize)size(chosenW,chosenH);place(x,y)});observer.observe(layer)}
 })
}
function announce(root,lines){if(!Array.isArray(lines)||!lines.length)return;window.MarineAudio?.play("announcement");const b=node("div","mx-notice"),content=node("div"),head=node("strong",null,"MARINE OS · 본부 통신");content.append(head,node("p",null,lines[Math.floor(Math.random()*lines.length)]));b.append(content,button("×",()=>b.remove()));b.setAttribute("role","status");root.append(b);setTimeout(()=>{b.classList.add("mx-notice-away");setTimeout(()=>b.remove(),300)},4500)}
function photo(file){return new Promise((resolve,reject)=>{if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>8*1024*1024){reject(Error("JPEG, PNG, WEBP 이미지 (8MB 이하)를 선택하세요."));return}const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{try{const scale=Math.min(1,320/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);const ctx=c.getContext("2d");ctx.fillStyle="#e8e7d9";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);const result=c.toDataURL("image/jpeg",.75);if(result.length>145000)throw Error("사진이 너무 큽니다.");resolve(result)}catch(e){reject(e)}finally{URL.revokeObjectURL(url)}};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error("이미지를 읽을 수 없습니다."))};img.src=url})}
const newsFillMaterials=[
 {id:"brief",label:"해상 단신",title:"항구 정기 점검 완료",body:"중앙 항구의 선박 점검이 완료됐다. 주요 항로는 정상 운항 중이다."},
 {id:"weather",label:"해상 기상 정보",title:"오늘의 해상 기상",body:"중앙 해역 · 구름 조금\n파고 낮음 / 북동풍\n항해 상태: 양호"},
 {id:"economy",label:"경제 소식",title:"항구 거래량 회복",body:"정기 상선의 입항이 늘며 항구 시장의 물자 거래가 활기를 되찾고 있다."},
 {id:"life",label:"생활 소식",title:"항구 시장 재개장",body:"부두 근처 상점가가 정비를 마쳤다. 주민과 선원들을 위한 새 휴게 공간도 마련됐다."},
 {id:"ad",label:"신문 광고",title:"항구 앞 커피 상점",body:"야간 근무자의 든든한 동반자. 새벽에도 영업합니다."},
 {id:"academy",label:"해군 사관학교 모집",title:"해군 사관학교 생도 모집",body:"바다의 평화와 정의를 지키는 새로운 시대의 주인공\n정의의 깃발 아래."}
];
const newsFillImage=id=>"/assets/images/marine-newspaper/fill-"+id+".png";
const newspaperCleanup=new WeakMap();

// An edition begins with the original lead; each public post unlocks one world story.
function newsLayoutEntries(posts){
 const seen=new Set(),real=(Array.isArray(posts)?posts:[]).filter(p=>{
  if(!p||p.is_public!==true||p.id==null)return false;
  const id=String(p.id);if(seen.has(id))return false;seen.add(id);return true;
 });
 const time=p=>{const t=Date.parse(p.created_at);return Number.isFinite(t)?t:0};
 real.sort((a,b)=>time(a)-time(b)||String(a.id).localeCompare(String(b.id)));
 const world=window.MarineNewspaperArticles||[];
 return real.flatMap((p,i)=>[{id:String(p.id),post:p,title:p.title,kind:"security"},...(world[i+1]?[{id:"world:"+(i+1),world:world[i+1],title:world[i+1].title,kind:"world",pairedId:String(p.id)}]:[])]);
}
function orderedNewsEntries(posts,layout=[]){
 const entries=newsLayoutEntries(posts),byId=new Map(entries.map(x=>[x.id,x])),seen=new Set(),ordered=[];
 const saved=Array.isArray(layout)?layout:[];
 const hasWorld=saved.some(x=>x?.id?.startsWith("world:"));
 const add=(entry,option={})=>{if(!entry||seen.has(entry.id))return;seen.add(entry.id);ordered.push({...entry,size:["auto","large","medium","small"].includes(option.size)?option.size:"auto",featured:!!option.featured,newPage:!!option.newPage,column:["left","right"].includes(option.column)?option.column:"auto",hidden:entry.kind==="world"&&!!option.hidden})};
 for(const option of saved){const entry=byId.get(String(option?.id));add(entry,option);if(!hasWorld&&entry?.kind==="security")add(entries.find(x=>x.pairedId===entry.id))}
 for(const entry of entries)add(entry);
 return ordered;
}
function buildNewsPages(posts,layout=[],prefs={},fillLayout=[]){
 const securityOnly=prefs.mode==="security",entries=orderedNewsEntries(posts,layout).filter(e=>e.kind==="security"||(!securityOnly&&!e.hidden)),world=window.MarineNewspaperArticles||[];
 const pages=[{lead:securityOnly||prefs.lead===false?null:world[0]||null,cards:[]}];let units=0;
 for(const entry of entries){
  const weight=entry.featured||entry.size==="large"?1.5:entry.size==="small"?.75:1;
  const current=pages.at(-1);
  if((entry.newPage&&(current.cards.length||current.lead))||(current.cards.length&&(units+weight>6||current.cards.length>=6))){pages.push({lead:null,cards:[]});units=0}
  pages.at(-1).cards.push(entry);units+=weight;
 }
 // A compact placement moves a real article out of its normal column, never duplicates it.
 const ids=new Set(entries.filter(e=>e.kind==="security").map(e=>e.id)),placed=new Set();
 for(const p of pages)p.slots={};
 for(const x of fillLayout||[]){
  if(!x||!Number.isInteger(x.page)||!pages[x.page]||!["left","right"].includes(x.column)||typeof x.type!=="string")continue;
  const slots=pages[x.page].slots;if(Object.hasOwn(slots,x.column))continue;
  if(x.type.startsWith("post:")){const id=x.type.slice(5);if(!ids.has(id)||placed.has(id))continue;placed.add(id);slots[x.column]=x.type;}
  else if(!securityOnly)slots[x.column]=x.type;
 }
 for(const p of pages)p.cards=p.cards.filter(e=>!placed.has(e.id));
 // Keep explicitly selected page numbers stable; remove trailing pages emptied by a move.
 while(pages.length>1&&!pages.at(-1).lead&&!pages.at(-1).cards.length&&!Object.keys(pages.at(-1).slots).length)pages.pop();
 return pages;
}
function assignNewsColumns(cards){
 const columns={left:[],right:[]},height={left:0,right:0};
 const normalized=cards.map(entry=>({...entry,size:entry.featured?"large":entry.size==="auto"?"medium":entry.size}));
 const measure=entry=>{const text=(entry.post?.news?.summary||entry.world?.body||"").length,image=entry.post?.news?.cover_name||entry.world?.image;return (entry.size==="small"?.65:entry.size==="large"?1.25:1)*(1+(image?2:0)+Math.min(4,text/160))};
 // Reserve the size of explicitly positioned stories before placing automatic ones.
 for(const entry of normalized)if(entry.column!=="auto")height[entry.column]+=measure(entry);
 for(const entry of normalized){const side=entry.column==="auto"?(height.left<=height.right?"left":"right"):entry.column;columns[side].push(entry);if(entry.column==="auto")height[side]+=measure(entry)}
 return columns;
}
function newspaper(root,posts,open,dateLabel,coverUrl,layout=[],editor=null,fillLayout=[],prefs={}){
 newspaperCleanup.get(root)?.();
 let stopFill=()=>{};newspaperCleanup.set(root,()=>stopFill());
 const pages=buildNewsPages(posts,layout,prefs,fillLayout);let page=0,gesture=null,swiping=false,suppressUntil=0,draggedStory="";
 const paper=node("article","mx-news mx-news-grouped mx-news-editorial mx-news-two-column"),nav=node("div","mx-news-nav mx-swipe-nav"),counter=node("span");
 counter.setAttribute("aria-live","polite");nav.append(node("span",null,"‹ 지면을 좌우로 밀어 넘기기 ›"),counter);root.replaceChildren(paper,nav);
 paper.tabIndex=0;paper.setAttribute("aria-label","신문 지면. 좌우 화살표 키 또는 드래그로 넘기기");
 function imaginary(a,lead=false){const e=node("section","mx-news-story mx-fiction"+(lead?" lead":""));const img=node("img","mx-news-illustration");img.src="/assets/images/marine-newspaper/"+a.image;img.alt=a.title+" 관련 창작 삽화";img.width=160;img.height=96;img.decoding="async";img.draggable=false;e.append(node("small",null,a.section),node(lead?"h2":"h3",null,a.title),img,node("p",null,a.body));return e}
 function actual(p){
  const e=node("section","mx-news-story mx-real-story mx-news-article"),b=button(p.title,()=>open(p));
  b.setAttribute("aria-label",p.title+" · 보안뉴스 전문 열람");
  e.append(node("small",null,"보안뉴스 · "+dateLabel(p.created_at)),b);
  if(p.news?.cover_name&&coverUrl){const img=node("img","mx-news-cover");img.alt=p.title+" 대표 사진";img.draggable=false;img.hidden=true;e.classList.add("has-cover");e.append(img);Promise.resolve(coverUrl(p)).then(src=>{if(src&&img.isConnected){img.src=src;img.hidden=false}else e.classList.remove("has-cover")}).catch(()=>e.classList.remove("has-cover"))}
  if(p.news?.summary){e.classList.add("has-summary");e.append(node("p","mx-news-summary",p.news.summary))}
  const link=button("전문 열람 ↗",()=>open(p));link.className="mx-news-read";e.append(link);return e;
 }
 function fillTile(id,cardIds){
  const material=newsFillMaterials.find(x=>x.id===id);
  const box=node("section","mx-news-filler");box.dataset.fill=id;
  const image=(key,alt)=>{const img=node("img","mx-fill-image");img.src=newsFillImage(key);img.alt=alt;img.draggable=false;return img};
  if(material){
   const img=image(id,material.label+" 삽화");
   if(id==="academy"){box.classList.add("mx-fill-academy");box.append(node("h3",null,"정의를 향해, 드넓은 바다로!"),img,node("h3",null,material.title),node("p",null,material.body));}
   else {const body=node("div","mx-fill-copy");body.append(node("small",null,material.label),node("h3",null,material.title),node("p",null,material.body));box.append(img,body);if(id==="ad")box.classList.add("mx-fill-ad");}
   return box;
  }
  if(!id.startsWith("post:"))return null;
  const p=posts.find(x=>String(x.id)===id.slice(5)&&x.is_public===true);
  if(!p||cardIds.has(String(p.id)))return null;
  const img=image("security","보안뉴스 삽화"),body=node("div","mx-fill-copy"),title=button(p.title,()=>open(p));title.className="mx-fill-post-title";
  if(p.news?.cover_name&&coverUrl)Promise.resolve(coverUrl(p)).then(src=>{if(src&&img.isConnected){img.classList.add("mx-fill-photo");img.src=src;img.alt=p.title+" 대표 사진"}}).catch(()=>{});
  body.append(node("small",null,"보안뉴스 · "+dateLabel(p.created_at)),title);
  if(p.news?.summary)body.append(node("p",null,p.news.summary.slice(0,100)+(p.news.summary.length>100?"…":"")));
  const link=button("전문 열람 ↗",()=>open(p));link.className="mx-news-read";body.append(link);box.append(img,body);return box;
 }
 function installFill(grid,cards){
  const cols=[...grid.children],cardIds=new Set(cards.map(x=>x.id)),mode=col=>pages[page].slots[col.dataset.column]||(prefs.mode==="security"?"none":"auto");
  for(const col of cols){const choice=mode(col);if(choice!=="auto"&&choice!=="none"){const tile=fillTile(choice,cardIds);if(tile)col.append(tile)}}
  let raf=0,observer=null,disposed=false,last="";
  const height=col=>{const children=[...col.children].filter(x=>!x.classList.contains("mx-news-drop-hint"));const gap=parseFloat(getComputedStyle(col).rowGap)||0;return children.reduce((sum,x)=>sum+x.offsetHeight,0)+Math.max(0,children.length-1)*gap};
  const measure=()=>{
   raf=0;if(disposed||!grid.isConnected)return;
   if(!grid.offsetWidth)return;
   const fingerprint=grid.offsetWidth+":"+cols.map(c=>[...c.children].filter(x=>!x.classList.contains("mx-auto-fill")).map(x=>x.offsetHeight).join(",")).join("|");
   if(fingerprint===last)return;last=fingerprint;
   grid.querySelectorAll(".mx-auto-fill").forEach(x=>x.remove());
   const heights=cols.map(height),target=Math.max(...heights);
   for(let i=0;i<cols.length;i++){
    const col=cols[i];if(mode(col)!=="auto"||!cards.length||col.offsetWidth<100)continue;
    const gap=parseFloat(getComputedStyle(col).rowGap)||0;
    const available=target-height(col);
    const candidates=available>=240?["academy","ad","weather","economy","life","brief"]:available>=110?["weather","economy","life","ad","brief"]:["brief"];
    for(const id of candidates){
     const remaining=target-height(col);if(remaining<48)break;
     // Try the most substantial design first, but retain only blocks that fit the real space.
     const tile=fillTile(id,cardIds);tile.classList.add("mx-auto-fill");col.append(tile);
     if(tile.offsetHeight+gap>remaining+1)tile.remove();
     if(col.querySelectorAll(".mx-auto-fill").length>=2)break;
    }
   }
  };
  const schedule=()=>{if(!disposed&&!raf)raf=requestAnimationFrame(measure)};
  if(window.ResizeObserver){observer=new ResizeObserver(schedule);observer.observe(grid);for(const col of cols)for(const item of col.children)if(!item.classList.contains("mx-news-drop-hint"))observer.observe(item)}
  grid.addEventListener("load",schedule,true);grid.addEventListener("error",schedule,true);document.fonts?.ready.then(schedule);schedule();
  stopFill=()=>{disposed=true;observer?.disconnect();if(raf)cancelAnimationFrame(raf);grid.removeEventListener("load",schedule,true);grid.removeEventListener("error",schedule,true)};
 }
 function draw(){
  stopFill();stopFill=()=>{};
  const {lead,cards}=pages[page];paper.replaceChildren();
  const head=node("header","mx-masthead"),folio=node("div","mx-news-folio");
  folio.append(node("span",null,prefs.mode==="security"?"보안 뉴스":"종합 소식"),node("span",null,"제 "+String(page+1).padStart(2,"0")+" 지면"));head.append(folio,node("h1",null,"WORLD ECONOMY NEWS"));paper.append(head);
  if(lead){const el=imaginary(lead,true);el.classList.add("mx-news-wide");paper.append(el)}
  if(cards.length||Object.values(pages[page].slots).some(type=>type!=="none"&&type!=="auto")||editor){
   const grid=node("div","mx-newspaper-columns"),columns=assignNewsColumns(cards);
   for(const side of ["left","right"]){
    const col=node("section","mx-newspaper-column");col.dataset.column=side;
    if(editor){
     col.setAttribute("aria-label",side==="left"?"왼쪽 기사 배치":"오른쪽 기사 배치");
     col.ondragover=e=>{if(draggedStory){e.preventDefault();e.dataTransfer.dropEffect="move";col.classList.add("mx-news-drop-target")}};
     col.ondragleave=e=>{if(!col.contains(e.relatedTarget))col.classList.remove("mx-news-drop-target")};
     col.ondrop=e=>{if(!draggedStory)return;e.preventDefault();const before=e.target.closest("[data-story-id]")?.dataset.storyId||null,id=draggedStory;draggedStory="";editor.onDrop(id,side,before,page)};
    }
    for(const entry of columns[side]){
     const tile=node("div","mx-column-article");tile.dataset.size=entry.size;tile.dataset.storyId=entry.id;
     const story=entry.kind==="security"?actual(entry.post):imaginary(entry.world);
     if(editor){tile.draggable=true;tile.ondragstart=e=>{draggedStory=entry.id;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",entry.id);tile.classList.add("mx-news-being-dragged")};tile.ondragend=()=>{draggedStory="";tile.classList.remove("mx-news-being-dragged");grid.querySelectorAll(".mx-news-drop-target").forEach(x=>x.classList.remove("mx-news-drop-target"))}}
     tile.append(story);col.append(tile);
    }
    
    grid.append(col);
   }
   paper.append(grid);installFill(grid,cards);
  }
  if(!lead&&!cards.length&&!Object.values(pages[page].slots).some(type=>type!=="none"&&type!=="auto")&&!editor)paper.append(node("p",null,"이 지면에 등록된 기사가 없습니다."));
  if(prefs.mode!=="security")paper.append(node("div","mx-news-disclaimer","원작 사건을 바탕으로 재구성한 비공식 창작 신문입니다. 생활·경제·해군 기사의 세부 내용과 시점은 창작입니다."));
  counter.textContent=String(page+1).padStart(2,"0")+" / "+String(pages.length).padStart(2,"0");
 }
 function move(delta){
  const next=clamp(page+delta,0,pages.length-1);if(next===page)return false;
  page=next;window.MarineAudio?.play("page");editor?.onPageChange?.(page);paper.classList.remove("mx-swipe-next","mx-swipe-prev");paper.style.removeProperty("--mx-drag-x");draw();void paper.offsetWidth;paper.classList.add(delta>0?"mx-swipe-next":"mx-swipe-prev");root.scrollTop=0;return true;
 }
 paper.addEventListener("pointerdown",e=>{if(e.button!==0||e.target.closest("button,a,input,textarea,select")||(editor&&e.target.closest("[draggable=true]")))return;gesture={id:e.pointerId,x:e.clientX,y:e.clientY};swiping=false});
 paper.addEventListener("pointermove",e=>{if(!gesture||gesture.id!==e.pointerId)return;const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;if(!swiping&&Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){gesture=null;return}if(!swiping&&Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)){swiping=true;paper.classList.add("mx-news-dragging");try{paper.setPointerCapture(e.pointerId)}catch{}}if(swiping){e.preventDefault();paper.style.setProperty("--mx-drag-x",Math.max(-160,Math.min(160,dx*.65))+"px")}});
 function finish(e,cancel=false){if(!gesture||gesture.id!==e.pointerId)return;const dx=e.clientX-gesture.x,was=swiping;gesture=null;swiping=false;paper.classList.remove("mx-news-dragging");paper.style.removeProperty("--mx-drag-x");if(was){suppressUntil=Date.now()+350;if(!cancel&&Math.abs(dx)>Math.min(80,paper.clientWidth*.22))move(dx<0?1:-1)}}
 paper.addEventListener("pointerup",e=>finish(e));paper.addEventListener("pointercancel",e=>finish(e,true));paper.addEventListener("lostpointercapture",e=>finish(e,true));
 paper.addEventListener("click",e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopPropagation()}},true);
 paper.addEventListener("keydown",e=>{if(e.key==="ArrowRight"||e.key==="ArrowLeft"){e.preventDefault();move(e.key==="ArrowRight"?1:-1)}});
 paper.addEventListener("dragstart",e=>{if(!editor||!e.target.closest("[data-story-id]"))e.preventDefault()});
 draw();
 if(editor&&Number.isInteger(editor.page)&&editor.page>0){page=clamp(editor.page,0,pages.length-1);draw()}
}
function cleanMail(raw){const ids=new Set();return (Array.isArray(raw)?raw:[]).slice(-300).filter(x=>x&&typeof x.id==="string"&&x.id.length<120&&!ids.has(x.id)&&ids.add(x.id)&&typeof x.title==="string").map(x=>({id:x.id,title:x.title.slice(0,100),body:String(x.body||"").slice(0,3000),sender:String(x.sender||"해군본부").slice(0,50),date:String(x.date||"").slice(0,30),read:!!x.read,star:!!x.star,box:["inbox","sent","archive","trash"].includes(x.box)?x.box:"inbox",trashFrom:["inbox","sent","archive"].includes(x.trashFrom)?x.trashFrom:"",leaveFrom:/^\d{4}-\d{2}-\d{2}$/.test(x.leaveFrom||"")?x.leaveFrom:"",leaveTo:/^\d{4}-\d{2}-\d{2}$/.test(x.leaveTo||"")?x.leaveTo:""}))}
function mailbox(root,opts){
 let box="inbox",selected="",query="",busy=false;const checked=new Set(),status=node("p","mx-mail-status");status.setAttribute("role","status");
 const inBox=m=>box==="star"?m.star&&m.box!=="trash":m.box===box;
 const filtered=()=>{const q=query.toLowerCase();return opts.get().filter(m=>inBox(m)&&(m.sender+" "+m.title+" "+m.body).toLowerCase().includes(q)).slice().sort((a,b)=>b.date.localeCompare(a.date))};
 async function perform(fn,message){
  if(busy)return false;busy=true;const controls=[...root.querySelectorAll("button,input,textarea")].map(e=>[e,e.disabled]);controls.forEach(([e])=>e.disabled=true);
  try{await fn();status.textContent=message;busy=false;render();return true}
  catch(e){status.textContent=e.message||"저장 실패";return false}
  finally{busy=false;controls.forEach(([e,disabled])=>{if(e.isConnected)e.disabled=disabled})}
 }
 const save=list=>perform(()=>opts.save(list),"저장 완료");
 const update=(id,patch)=>save(opts.get().map(m=>m.id===id?{...m,...patch}:m));
 async function moveToTrash(ids){
  const targets=new Set(ids);if(!targets.size||busy)return;
  if(await perform(()=>opts.save(opts.get().map(m=>targets.has(m.id)&&m.box!=="trash"?{...m,trashFrom:m.box,box:"trash"}:m)),targets.size+"통을 휴지통으로 이동했습니다.")){checked.clear();selected="";render()}
 }
 async function erase(ids){
  if(busy||typeof opts.remove!=="function")return;
  const requested=new Set(ids),targets=opts.get().filter(m=>m.box==="trash"&&requested.has(m.id)).map(m=>m.id);
  if(!targets.length||!confirm("휴지통의 우편 "+targets.length+"통을 영구 삭제할까요? 복구할 수 없습니다."))return;
  if(await perform(()=>opts.remove(targets),"선택한 우편의 영구 삭제를 처리했습니다.")){checked.clear();selected="";render()}
 }
 function leave(){const form=node("form","ws-form"),start=node("input"),end=node("input"),reason=node("textarea"),submit=node("button",null,"휴가 신청");start.type=end.type="date";start.required=end.required=true;reason.placeholder="사유 (선택 · 관리자 전용)";reason.maxLength=500;submit.type="submit";form.append(node("strong",null,"휴가 신청서"),node("label",null,"시작일"),start,node("label",null,"종료일"),end,reason,submit,button("취소",render));form.onsubmit=async e=>{e.preventDefault();if(end.value<start.value){status.textContent="종료일을 확인하세요.";return}const id="leave-"+(crypto.randomUUID?.()||Date.now());const date=new Date().toISOString(),period=start.value+" ~ "+end.value;const ok=await save([...opts.get(),{id,title:"휴가 신청서",body:period+"\n"+reason.value,sender:"관리자",date,read:true,star:false,box:"sent",leaveFrom:start.value,leaveTo:end.value},{id:id+"-receipt",title:"휴가 신청 접수 확인서",body:"해군본부 인사과\n휴가 신청 접수 확인서\n────────────────────\n신청하신 휴가 일정이 접수되어 업무 달력에 반영되었습니다.\n\n신청 기간: "+period+"\n처리 상태: 접수 완료\n\n등록 일정을 확인하시고 변동 사항이 있을 경우 기록을 수정해 주시기 바랍니다.\n\n해군본부 인사과 · 자동 통보",sender:"인사과",date,read:false,star:true,box:"inbox"}]);if(ok){box="inbox";selected="";render()}};root.replaceChildren(form,status)}
 function render(){
  const wrap=node("div","mx-mail mx-mail-client"),side=node("nav","mx-mail-sidebar"),body=node("div","mx-mail-content"),search=node("input","mx-mail-search");
  const labels={inbox:"받은 우편",star:"중요 우편",sent:"보낸 우편",archive:"보관함",trash:"휴지통"};
  side.append(node("h3","mx-mail-folder-heading","우편함"));
  const unread=opts.get().filter(m=>m.box==="inbox"&&!m.read).length;
  for(const [k,t,mark] of [["inbox",labels.inbox,"▣"],["star",labels.star,"★"],["sent",labels.sent,"↗"],["archive",labels.archive,"▤"],["trash",labels.trash,"▥"]]){
   const n=button("",()=>{if(busy)return;box=k;selected="";query="";checked.clear();render()});n.className="mx-mail-folder";n.setAttribute("aria-current",String(box===k));n.append(node("span","mx-folder-mark",mark),node("span",null,t));if(k==="inbox"&&unread)n.append(node("b",null,String(unread)));side.append(n)
  }
  if(opts.allowLeave!==false){const leaveBtn=button("＋ 휴가 신청",leave);leaveBtn.className="mx-mail-leave";side.append(leaveBtn)}if(opts.localOnly)side.append(node("small","mx-mail-local","이 브라우저의 가상 우편"));
  search.placeholder="보낸 사람, 제목, 내용 검색";search.value=query;search.setAttribute("aria-label","우편 검색");
  const top=node("div","mx-mail-top"),heading=node("h2",null,labels[box]),list=node("div","mx-mail-table mx-mail-selectable"),view=node("div","mx-mail-reading"),toolbar=node("div","mx-mail-bulk"),count=node("span");
  const action=(text,fn)=>{const b=button(text,fn);b.className="mx-mail-action";return b};
  const bulk=action(box==="trash"?"선택 영구 삭제":"선택 삭제",()=>box==="trash"?erase([...checked]):moveToTrash([...checked]));
  toolbar.append(count,bulk);
  if(box==="trash"){const empty=action("휴지통 비우기",()=>erase(opts.get().filter(m=>m.box==="trash").map(m=>m.id)));empty.disabled=!opts.get().some(m=>m.box==="trash")||typeof opts.remove!=="function";toolbar.append(empty)}
  top.append(heading,search);body.append(top,toolbar,list,view);wrap.append(side,body);root.replaceChildren(wrap,status);
  function fill(){
   list.replaceChildren();const items=filtered(),visible=new Set(items.map(m=>m.id));for(const id of checked)if(!visible.has(id))checked.delete(id);
   const header=node("div","mx-mail-list-head"),all=node("input","mx-mail-select");all.type="checkbox";all.title="검색 결과 전체 선택";all.setAttribute("aria-label","현재 목록 전체 선택");header.append(all);for(const title of ["","보낸 사람","제목","날짜"])header.append(node("span",null,title));list.append(header);
   const boxes=[];
   function updateSelection(){count.textContent=checked.size+"통 선택";bulk.disabled=!checked.size||(box==="trash"&&typeof opts.remove!=="function");all.checked=items.length>0&&checked.size===items.length;all.indeterminate=checked.size>0&&checked.size<items.length;all.disabled=!items.length}
   all.onchange=()=>{checked.clear();if(all.checked)items.forEach(m=>checked.add(m.id));boxes.forEach(([m,c])=>c.checked=checked.has(m.id));updateSelection()};
   for(const m of items){
    const line=node("div","mx-mail-line"+(!m.read?" unread":"")+(selected===m.id?" selected":"")),pick=node("input","mx-mail-select"),star=button(m.star?"★":"☆",()=>update(m.id,{star:!m.star})),open=button("",async()=>{if(busy)return;selected=m.id;if(!m.read){if(!await update(m.id,{read:true}))return}else render()});
    pick.type="checkbox";pick.checked=checked.has(m.id);pick.setAttribute("aria-label",m.title+" 선택");pick.onchange=()=>{if(pick.checked)checked.add(m.id);else checked.delete(m.id);updateSelection()};boxes.push([m,pick]);
    star.className="mx-mail-star";star.setAttribute("aria-label",m.star?"중요 표시 해제":"중요 표시");star.setAttribute("aria-pressed",String(m.star));open.className="mx-mail-open";open.setAttribute("aria-label",m.sender+" "+m.title);open.append(node("span","mx-mail-sender",m.sender),node("span","mx-mail-subject",m.title),node("time","mx-mail-date",m.date.slice(0,10)));line.append(pick,star,open);list.append(line)
   }
   if(!items.length)list.append(node("p","mx-mail-empty","우편이 없습니다."));
   updateSelection()
  }
  search.oninput=()=>{query=search.value;checked.clear();fill()};fill();
  const m=opts.get().find(x=>x.id===selected&&inBox(x));
  if(m){
   const title=node("header","mx-mail-reading-head"),identity=node("div","mx-mail-sender-info"),actions=node("div","mx-mail-actions");
   identity.append(node("strong",null,m.sender),node("small",null,m.date.slice(0,10)));title.append(node("h3",null,m.title),identity);
   actions.append(action("읽지 않음",()=>{selected="";update(m.id,{read:false})}));
   if(m.box==="trash"){actions.append(action("복원",()=>{selected="";update(m.id,{box:m.trashFrom||"inbox",trashFrom:""})}));if(typeof opts.remove==="function")actions.append(action("영구 삭제",()=>erase([m.id])))}
   if(m.box==="archive")actions.append(action("받은 우편으로 복원",()=>{selected="";update(m.id,{box:"inbox"})}));
   if(m.box!=="archive"&&m.box!=="trash")actions.append(action("보관",()=>{selected="";update(m.id,{box:"archive"})}));
   if(m.box!=="trash")actions.append(action("삭제",()=>moveToTrash([m.id])));
   view.append(title,node("p","mx-mail-message"+(m.id.startsWith("monthly-")?" mx-monthly-report":""),m.body),actions)
  }else view.append(node("p","mx-mail-empty","읽을 우편을 선택하세요."));
 }
 if(!opts.sync){root.replaceChildren(node("p",null,"관리자 전용 공유 저장 설정을 연결한 후 우편함을 사용할 수 있습니다."));return}render();
 const previous=root._dischargeMailListener;if(previous)window.removeEventListener("marine:discharge-mail",previous);const refresh=()=>{if(!root.isConnected){window.removeEventListener("marine:discharge-mail",refresh);return}if(!busy)render()};root._dischargeMailListener=refresh;window.addEventListener("marine:discharge-mail",refresh);
}
function stats(root,posts,missions,dateLabel){
 const page=node("div","mx-stats"),now=new Date(),months=[];
 for(let i=5;i>=0;i--){const d=new Date(now.getFullYear(),now.getMonth()-i,1),key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");months.push({key,label:(d.getMonth()+1)+"월",p:posts.filter(x=>String(x.created_at).slice(0,7)===key).length,m:missions.filter(x=>x.done&&String(x.completedAt).slice(0,7)===key).length})}
 const last=months.at(-1),summary=node("div","mx-stat-summary");
 summary.append(node("div",null,"작성 기록 "+last.p+"건"),node("div",null,"완료 임무 "+last.m+"건"));page.append(node("h2",null,last.label+" 활동 보고서"),summary);
 const legend=node("div","mx-stat-legend");legend.append(node("span","posts","작성 기록"),node("span","missions","완료 임무"));page.append(legend);
 const max=Math.max(1,...months.map(x=>Math.max(x.p,x.m))),chart=node("div","mx-vertical-chart");
 chart.setAttribute("aria-label","최근 6개월 활동 통계");
 for(const m of months){
  const group=node("div","mx-vertical-month"),bars=node("div","mx-vertical-bars");group.setAttribute("aria-label",m.key+" 작성 "+m.p+"건, 완료 "+m.m+"건");
  for(const [n,c] of [[m.p,"posts"],[m.m,"missions"]]){const meter=node("div","mx-vertical-meter "+c),bar=node("i"),value=node("span",null,String(n));meter.style.height=(n/max*100)+"%";if(!n)meter.classList.add("zero");meter.append(bar,value);bars.append(meter)}
  group.append(bars,node("strong",null,m.label));chart.append(group)
 }page.append(chart);page.append(node("small",null,"최근 6개월 · 실제 등록 데이터 기준"));root.replaceChildren(page);
}
function terminal(root,keywordDirectory,onEgg,identity){
 const wrap=node("div","mx-terminal"),out=node("div","mx-terminal-output"),header=node("div","mx-terminal-heading"),form=node("form"),prompt=node("span","mx-input-prompt","$"),input=node("input"),enter=node("button",null,"Enter");header.append(node("strong",null,"MARINE TERMINAL"),node("small",null,"가상 기록국 셸 · help"));
 out.setAttribute("role","log");out.setAttribute("aria-live","polite");input.placeholder="명령어 입력";input.autocomplete="off";input.spellcheck=false;input.setAttribute("aria-label","터미널 명령어");enter.type="submit";form.append(prompt,input,enter);wrap.append(header,out,form);root.replaceChildren(wrap);
 let cwd="/home/marine",history=[],historyIndex=0;
 const home="/home/marine",archive=home+"/archive",help=[
 ["help","명령어 목록"],["ls","폴더 및 파일 목록"],["ls -l","자세한 목록"],["pwd","현재 경로"],["cd <경로>","폴더 이동"],["cat <파일>","파일 내용 읽기"],["whoami","인사기록 및 사용자 정보"],["date","현재 날짜와 시간"],["history","명령어 기록"],["clear","화면 지우기"]
 ];
 function resolve(path){const parts=(path.startsWith("/")?path:cwd+"/"+path).split("/"),stack=[];for(const s of parts){if(!s||s===".")continue;if(s==="..")stack.pop();else stack.push(s)}return "/"+stack.join("/")}
 const fs={
  "/":["home/"],"/home":["marine/"],[home]:["archive/","README.txt"],[archive]:[".keywords.txt"]
 };
 const files={[home+"/README.txt"]:"기록국 내부 가상 터미널. archive/를 살펴보세요. 숨김 항목도 확인할 수 있습니다.",[archive+"/.keywords.txt"]:()=>typeof keywordDirectory==="function"?keywordDirectory():"등록된 검색어가 없습니다."};

 function line(old,command,result,error=false,table=false){
  window.MarineAudio?.play(error?"terminalError":"terminalRun");
  const block=node("section","mx-terminal-block"),cmd=node("div","mx-terminal-command");cmd.append(node("span","mx-terminal-prompt","marine@hq:"+old+"$"),node("span","mx-terminal-typed",command));block.append(cmd);
  if(table){const grid=node("div","mx-terminal-help");for(const [k,v] of help){const row=node("div","mx-terminal-help-row");row.append(node("code",null,k),node("span",null,v));grid.append(row)}block.append(grid)}
  else if(result){block.append(node("pre","mx-terminal-response"+(error?" error":""),result))}
  out.append(block);if(out.children.length>150)out.firstElementChild.remove();out.scrollTop=out.scrollHeight;
 }
 out.append(node("p","mx-terminal-welcome","help를 입력해 명령어 목록을 확인하세요."));
 input.addEventListener("keydown",e=>{if(e.key.length===1||e.key==="Backspace")window.MarineAudio?.play("terminalKey");if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();historyIndex=clamp(historyIndex+(e.key==="ArrowUp"?-1:1),0,history.length);input.value=history[historyIndex]||""}});
 form.onsubmit=async e=>{
  e.preventDefault();if(input.disabled)return;const command=input.value.trim();input.value="";if(!command)return;history.push(command);historyIndex=history.length;
  const old=cwd,[cmd,...args]=command.split(/\s+/);let result="",error=false,table=false;
  if(command==="clear"){window.MarineAudio?.play("terminalRun");out.replaceChildren();return}
  const egg=onEgg?.(command);if(egg)result=egg.text;
  else if(command==="help")result=[...new Set(help.map(([k])=>k.split(" ")[0]))].join("  ");
  else if(cmd==="ls"&&args.every(x=>["-l","-a","-la","-al"].includes(x))){
   const all=args.some(x=>["-a","-la","-al"].includes(x)),items=(fs[cwd]||[]).filter(x=>all||!x.startsWith(".")),detail=args.some(x=>["-l","-la","-al"].includes(x));result=items.map(x=>detail?(x.endsWith("/")?"d  ":"-  ")+x:x).join(detail?"\n":"  ");
  }else if(command==="pwd")result=cwd;
  else if(cmd==="cd"&&args.length<=1){const target=args.length?resolve(args[0]):home;if(Object.hasOwn(fs,target))cwd=target;else{result="cd: "+args[0]+": No such directory";error=true}}
  else if(cmd==="cat"&&args.length===1){const path=resolve(args[0]);if(Object.hasOwn(files,path))result=typeof files[path]==="function"?files[path]():files[path];else{result="cat: "+args[0]+": No such file";error=true}}
  else if(command==="whoami"){input.disabled=true;try{result=identity?await identity():"marine"}catch{result="인사기록 조회 실패";error=true}finally{input.disabled=false}}else if(command==="date")result=new Date().toLocaleString("ko-KR");else if(command==="history")result=history.map((x,i)=>(i+1)+"  "+x).join("\n");
  else {result=cmd+": command not found or unsupported usage";error=true}
  line(old,command,result,error,table);input.focus();
 };
}
window.MarineExtras={memos,announce,photo,newspaper,buildNewsPages,newsLayoutEntries,orderedNewsEntries,assignNewsColumns,newsFillMaterials,cleanMail,mailbox,stats,terminal};
})();
