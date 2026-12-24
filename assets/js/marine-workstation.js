/* MARINE OS workstation — uses existing Supabase auth, books, posts and window manager.
   The optional workstation table stores layout/notes only. No migration runs from this code. */
(() => {
"use strict";
const ADMIN_UID="6e6288e5-3612-4d2f-8d8b-fb08007d86a9";
const TABLE="marine_workstation_settings_v1";
const LOCAL="marine-workstation-draft-v1";
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const button=(text,fn,cls)=>{const b=node("button",text,cls);b.type="button";b.onclick=fn;return b};
const check=r=>{if(r.error)throw r.error;return r.data};
const defaults=()=>({positions:{},parents:{},shortcuts:[],notes:[{id:"memo-1",text:"",color:"cream"}],name:"이아현",field:"복수전공중",cardVersion:2,missions:[],announcements:["오늘도 정상적으로 출근하셨습니다."],photo:"",history:[],secrets:[{key:"퇴근",title:"퇴근 신청서",text:"퇴근 신청이 접수되었습니다."},{key:"404",title:"404 — 잃어버린 문서",text:"이곳은 기록국의 숨겨진 페이지입니다."},{key:"MARINE.exe",title:"MARINE OS",text:"여기까지 찾아오셨군요."}],newsFolder:"",showNews:true,showCalendar:true,events:[]});
let personnelRank=null,privateData={},mail=[],privateChain=Promise.resolve();
let client,admin=false,ready=false,sync=false,settings=defaults(),privateNotes=[],books=[],posts=[],loadError="",saveChain=Promise.resolve(),selectedIcon="",dragged="",contextMenu=null,calendarDate=new Date();
const openIds=new Set();
let trashedBooks=[],trashedPosts=[],archiveDrag=null,cutItem=null,archiveBusy=false;
const FRAMES={write:["문서 작성","/blog/write/"],manage:["기록물 관리","/blog/admin/"],order:["문서 편철","/blog/order/"],design:["분류 디자인","/blog/design/"]};
const fixed=[
 ["read","기록보관소","archive"],["news","보안 뉴스","news"],["calendar","달력","calendar"],["profile","인사기록","card"],["internet","인터넷","globe"],["notes","메모장","note"],["settings","환경 설정","settings"],["trash","휴지통","trash"],["summon","대장님 부르기","warning"],["mail","본부 우편함","mail"],["stats","활동통계","stats"],["terminal","터미널","terminal"]
];
const allowedColors=new Set(["cream","blue","green"]);
const cleanText=(v,max)=>typeof v==="string"?v.slice(0,max):"";
function cleanSettings(raw){
 const d=defaults(),r=raw&&typeof raw==="object"?raw:{};
 d.name=cleanText(r.name,40)||d.name;d.field=r.cardVersion!==2&&r.field==="정보보안"?d.field:cleanText(r.field,60)||d.field;
 if(window.MarinePets)d.pets=window.MarinePets.clean(r.pets);else if(r.pets)d.pets=r.pets;
 d.missions=window.MarineMissions?.clean(r.missions)||[];
 d.announcements=Array.isArray(r.announcements)?r.announcements.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.slice(0,180)).slice(0,30):["오늘도 정상적으로 출근하셨습니다."];
 d.photo=typeof r.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.photo)&&r.photo.length<150000?r.photo:"";
 d.newsFolder=cleanText(r.newsFolder,100);d.showNews=r.showNews!==false;d.showCalendar=true;
 if(r.positions&&typeof r.positions==="object")for(const [k,v] of Object.entries(r.positions))if(typeof k==="string"&&k.length<130&&Number.isInteger(v)&&v>=0&&v<200)d.positions[k]=v;
 if(r.parents&&typeof r.parents==="object")for(const [k,v] of Object.entries(r.parents))if(typeof k==="string"&&typeof v==="string"&&k!==v&&k.length<110&&v.length<110)d.parents[k]=v;
 if(Array.isArray(r.shortcuts))d.shortcuts=r.shortcuts.filter(x=>typeof x==="string"&&x.length<110).slice(0,100);
 if(Array.isArray(r.notes))d.notes=r.notes.slice(0,12).map((x,i)=>({id:cleanText(x?.id,80)||"memo-"+i,text:cleanText(x?.text,1000),color:allowedColors.has(x?.color)?x.color:"cream",x:Number.isFinite(x?.x)?Math.max(0,Math.min(1,x.x)):null,y:Number.isFinite(x?.y)?Math.max(0,Math.min(1,x.y)):null}));
 if(Array.isArray(r.events))d.events=r.events.slice(0,200).map(e=>({id:cleanText(e?.id,80),date:cleanText(e?.date,10),title:cleanText(e?.title,100)})).filter(e=>e.id&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&e.title);
 if(Array.isArray(r.history))d.history=r.history.slice(0,50).map(x=>({title:cleanText(x?.title,100),text:cleanText(x?.text,2000)})).filter(x=>x.title);
 if(Array.isArray(r.secrets))d.secrets=r.secrets.slice(0,50).map(x=>({key:cleanText(x?.key,100),title:cleanText(x?.title,100),text:cleanText(x?.text,2000)})).filter(x=>x.key&&x.title);
 return d;
}
function localLoad(){try{return JSON.parse(localStorage.getItem(LOCAL)||"null")}catch{return null}}
function localSave(){try{localStorage.setItem(LOCAL,JSON.stringify(settings));return true}catch{return false}}
async function authenticate(){
 const r=await client.auth.getUser();
 if(r.error||r.data?.user?.id!==ADMIN_UID)throw Error("관리자 로그인이 필요합니다.");
 return r.data.user;
}
async function loadConfig(){
 try{
  const rows=check(await client.from(TABLE).select("scope,data").in("scope",admin?["public","private"]:["public"]));
  sync=true;
  const publicRow=rows.find(x=>x.scope==="public");
  if(publicRow)settings=cleanSettings(publicRow.data);
  else if(admin&&localLoad())settings=cleanSettings(localLoad());
  if(admin){const privateRow=rows.find(x=>x.scope==="private");privateData=privateRow?.data&&typeof privateRow.data==="object"?privateRow.data:{};mail=window.MarineExtras?.cleanMail(privateData.mail)||[];privateNotes=Array.isArray(privateRow?.data?.notes)?privateRow.data.notes.slice(0,12).map(x=>({id:cleanText(x?.id,80),text:cleanText(x?.text,1000)})):[];}
 }catch{
  sync=false;
  if(admin&&localLoad())settings=cleanSettings(localLoad());
 }
}
function savePublic(){
 if(!admin)return Promise.reject(Error("관리자 전용 기능입니다."));
 const snapshot=cleanSettings(settings);
 saveChain=saveChain.catch(()=>{}).then(async()=>{
  await authenticate();
  if(!sync){if(!localSave())throw Error("브라우저 저장에 실패했습니다.");return "이 브라우저에만 저장됨 · 공유 저장은 선택 SQL 설치 후 가능";}
  check(await client.from(TABLE).upsert({scope:"public",data:snapshot},{onConflict:"scope"}));
  return "공개 바탕화면 저장 완료";
 });
 return saveChain;
}
async function savePrivate(){
 if(!admin||!sync)throw Error("관리자 전용 공유 저장 설정이 아직 준비되지 않았습니다.");
 const snapshot={...privateData,notes:privateNotes,mail:window.MarineExtras?.cleanMail(mail)||[]};
 privateChain=privateChain.catch(()=>{}).then(async()=>{await authenticate();check(await client.from(TABLE).upsert({scope:"private",data:snapshot},{onConflict:"scope"}));privateData=snapshot});
 await privateChain;return "관리자 전용 기록 저장 완료";
}
async function updateMail(next){if(!admin||!sync)throw Error("관리자 전용 공유 저장 설정이 필요합니다.");const prev=mail;mail=window.MarineExtras.cleanMail(next);try{await savePrivate();renderIcons();window.dispatchEvent(new CustomEvent("marine:missions-changed"))}catch(e){mail=prev;throw e}}
window.addEventListener("marine:mission-completed",async e=>{if(!admin||!sync||!e.detail?.id)return;const id="mission-"+e.detail.id;if(mail.some(m=>m.id===id))return;try{await updateMail([...mail,{id,title:"임무 완료 확인서",body:e.detail.title+" 임무를 완료했습니다.",sender:"작전행정과",date:new Date().toISOString(),read:false,star:true,box:"inbox"}])}catch(e){console.warn("임무 우편 저장 실패",e)}});

async function loadData(){
 loadError="";
 try{
  const bs=check(await client.from("books").select("slug,name,sort_order,parent_slug,archive_deleted_at").order("sort_order"))||[];
  const ps=check(await client.from("posts").select("id,title,book_key,is_public,created_at,sort_order,island_key,archive_deleted_at").order("created_at",{ascending:false}))||[];
  books=bs.filter(b=>!b.archive_deleted_at);posts=ps.filter(p=>!p.archive_deleted_at);
  trashedBooks=admin?bs.filter(b=>b.archive_deleted_at):[];trashedPosts=admin?ps.filter(p=>p.archive_deleted_at):[];
 }catch(e){loadError=e.message||"기록 조회 실패";throw e}
}
async function refreshArchive(){
 await loadData();renderIcons();widgets();
 for(const id of openIds){
  if(id.startsWith("post:")){const app=MarineWindows.get(id);if(!posts.some(p=>String(p.id)===id.slice(5)))await MarineWindows.close(id);else if(app)mountDocument(app.content,id.slice(5))}
  if(id.startsWith("book:")&&!books.some(b=>b.slug===id.slice(5)))await MarineWindows.close(id);
  if(id.startsWith("edit:")&&!posts.some(p=>String(p.id)===id.slice(5)))await MarineWindows.close(id);
 }
 window.dispatchEvent(new Event("marine:records-refreshed"));
 const news=MarineWindows.get("news");if(news)mountNews(news.content);
 const trash=MarineWindows.get("trash");if(trash)mountTrash(trash.content);
}
function sameItem(a,b){return !!a&&!!b&&a.kind===b.kind&&a.id===b.id}
function canMove(item,target){
 if(!admin||!item)return false;
 if(target&&!books.some(b=>b.slug===target))return false;
 return item.kind==="folder"?books.some(b=>b.slug===item.id&&((b.parent_slug||"")!==target))&&!descendants(item.id).has(target):item.kind==="document"&&!!target&&posts.some(p=>String(p.id)===item.id&&p.book_key!==target);
}
async function archiveAction(item,action,value=null){
 if(!admin||archiveBusy)return false;if(loadError){alert("기록 조회 오류: "+loadError);return false}
 archiveBusy=true;let saved=false;
 try{await authenticate();check(await client.rpc("marine_archive_action",{p_kind:item.kind,p_id:item.id,p_action:action,p_value:value}));saved=true;
  if(sameItem(cutItem,item)&&(action==="move"||action==="trash"))cutItem=null;
  await refreshArchive();return true;
 }catch(e){alert((saved?"저장은 완료되었으나 새로고침 실패: ":"작업 실패: ")+e.message);return saved}
 finally{archiveBusy=false}
}
function moveTo(item,target){if(!canMove(item,target)){alert("이 위치로 이동할 수 없습니다.");return}return archiveAction(item,"move",target||null)}
function markCut(item){cutItem=item;window.dispatchEvent(new Event("marine:records-refreshed"))}
function pasteAt(target){if(cutItem)return moveTo(cutItem,target);alert("잘라낸 항목이 없습니다.")}
function archiveMenu(x,y,item,target){
 if(!admin)return;
 clearContext();const r=$("work").getBoundingClientRect(),m=node("div",null,"ws-context");contextMenu=m;
 const add=(label,fn,disabled=false)=>{const b=button(label,()=>{clearContext();fn()});b.disabled=disabled;m.append(b)};
 if(item){
  add("열기",()=>openApp((item.kind==="folder"?"book:":"post:")+item.id));
  add("이름 변경",()=>{const name=prompt("새 이름",item.label);if(name&&name.trim()!==item.label)archiveAction(item,"rename",name.trim())});
  add("잘라내기  Ctrl+X",()=>markCut(item));
  add("이동할 폴더 선택…",()=>chooseDestination(item));
  if(item.kind==="document"){const p=posts.find(p=>String(p.id)===item.id);if(p)add(p.is_public?"비공개로 전환":"공개로 전환",()=>{if(p.is_public||confirm("이 문서의 본문을 공개할까요?"))archiveAction(item,"visibility",String(!p.is_public))})}
  add("휴지통으로 이동",()=>{if(confirm(item.label+" 항목을 휴지통으로 이동할까요? 폴더는 완전히 비어 있어야 합니다."))archiveAction(item,"trash")});
 }
 add("붙여넣기  Ctrl+V",()=>pasteAt(target),!canMove(cutItem,target));
 $( "work").append(m);m.style.left=Math.max(0,Math.min(x-r.left,r.width-m.offsetWidth))+"px";m.style.top=Math.max(0,Math.min(y-r.top,r.height-m.offsetHeight))+"px";
}
function chooseDestination(item){
 MarineWindows.open({id:"archive-move",title:"이동 · "+item.label,width:440,height:330,taskIcon:icon("folder",true),mount:root=>{
  const form=node("div",null,"ws-form"),select=node("select");if(item.kind==="folder"){const o=node("option","기록보관소 / 최상위");o.value="";o.disabled=!canMove(item,"");select.append(o)}
  for(const b of books){if(!canMove(item,b.slug))continue;const o=node("option",folderPath(b.slug).map(x=>x.name).join(" / "));o.value=b.slug;select.append(o)}
  form.append(node("label","이동할 폴더"),select,button("이동",async()=>{if(select.selectedIndex>=0&&await moveTo(item,select.value))MarineWindows.close("archive-move")}),button("취소",()=>MarineWindows.close("archive-move")));root.replaceChildren(form)
 }});openIds.add("archive-move")
}
function dropTarget(e,target){
 if(!admin||!archiveDrag||!canMove(archiveDrag,target))return;
 e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect="move";
}
function wireDrop(el,target){
 el.ondragover=e=>{dropTarget(e,target);if(e.defaultPrevented)el.classList.add("archive-over")};
 el.ondragleave=()=>el.classList.remove("archive-over");
 el.ondrop=e=>{el.classList.remove("archive-over");if(!archiveDrag)return;e.preventDefault();e.stopPropagation();const item=archiveDrag;archiveDrag=null;moveTo(item,target)};
}
function wireTile(tile,item,target,select){
 if(!admin)return;
 tile.draggable=true;tile.classList.toggle("archive-cut",sameItem(item,cutItem));
 const original=tile.onclick;tile.onclick=e=>{select(item);original(e)};
 tile.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();select(item);tile.focus();archiveMenu(e.clientX,e.clientY,item,item.kind==="folder"?item.id:target)};
 tile.ondragstart=e=>{archiveDrag=item;e.dataTransfer.setData("text/x-marine-archive",JSON.stringify(item));e.dataTransfer.effectAllowed="move"};
 tile.ondragend=()=>{archiveDrag=null;document.querySelectorAll(".archive-over").forEach(e=>e.classList.remove("archive-over"))};
 if(item.kind==="folder")wireDrop(tile,item.id);
}
function icon(kind,small=false){
 const e=node("span",null,"ws-pixel"+(small?" small-icon":""));e.setAttribute("aria-hidden","true");
 const files={desktop:"computer",lock:"lock",archive:"archive",folder:"folder",settings:"settings",write:"write",manage:"books",order:"order",design:"settings"};
 if(files[kind]){const img=node("img");img.src="/assets/images/marine-os/"+files[kind]+".png";img.alt="";e.append(img);return e}
 const shapes={
 start:'<path d="M3 3H15V15H3ZM17 3H29V15H17ZM3 17H15V29H3ZM17 17H29V29H17Z" fill="#739a9b" stroke="#355863" stroke-width="1"/>',
 closeall:'<path d="M3 4H24V22H3Z" fill="#c4d3ca" stroke="#355863" stroke-width="2"/><path d="M8 9H29V28H8Z" fill="#e2e3d8" stroke="#355863" stroke-width="2"/><path d="M14 14L23 23M23 14L14 23" stroke="#a35d50" stroke-width="3"/>',
 logout:'<path d="M4 3H20V29H4Z" fill="#d6ded1" stroke="#355863" stroke-width="2"/><path d="M13 16H29M23 10L29 16L23 22" stroke="#567d7d" stroke-width="3" fill="none"/>',
 mail:'<path d="M3 7H29V26H3Z" fill="#e7e5d6" stroke="#355863" stroke-width="2"/><path d="M4 8L16 18L28 8M4 25L12 18M28 25L20 18" stroke="#75948b" fill="none" stroke-width="2"/>',
 stats:'<path d="M4 3H28V29H4Z" fill="#e2e3d8" stroke="#355863" stroke-width="2"/><path d="M8 24H12V17H8ZM14 24H18V12H14ZM20 24H24V7H20Z" fill="#63877b"/>',
 terminal:'<path d="M3 5H29V27H3Z" fill="#3e6267" stroke="#253d42" stroke-width="2"/><path d="M8 11L12 15L8 19M15 20H23" stroke="#c7dcc1" fill="none" stroke-width="2"/>',
 warning:'<path d="M15 2H17V5H19V8H21V12H24V16H26V20H29V25H31V29H1V25H3V20H6V16H8V12H11V8H13V5H15Z" fill="#805b35"/><path d="M15 5H17V9H20V14H23V19H26V25H28V27H4V25H6V19H9V14H12V9H15Z" fill="#e5c477"/><path d="M14 11H18V20H14ZM14 23H18V26H14Z" fill="#35474c"/>',
 news:'<path d="M5 3H29V29H5Z" fill="#e2e3d8" stroke="#355863" stroke-width="2"/><path d="M9 7H25V11H9ZM9 14H15V21H9Z" fill="#7d9c9f"/><path d="M18 14H25M18 18H25M9 24H25" stroke="#678784" stroke-width="2"/>',
 calendar:'<path d="M4 7H28V30H4Z" fill="#e2e3d8" stroke="#355863" stroke-width="2"/><path d="M5 8H27V13H5Z" fill="#7fa1a6"/><path d="M10 3V9M22 3V9M9 17H12V20H9ZM15 17H18V20H15ZM21 17H24V20H21ZM9 23H12V26H9ZM15 23H18V26H15ZM21 23H24V26H21Z" stroke="#648883" stroke-width="1" fill="#8ca9a0"/>',
 card:'<path d="M2 7H30V26H2Z" fill="#d9ded0" stroke="#365662" stroke-width="2"/><path d="M6 11H14V22H6Z" fill="#9aada8"/><path d="M17 12H26M17 16H26M17 20H24" stroke="#819994" stroke-width="2"/>',
 globe:'<path d="M10 3H22V6H27V11H30V22H27V27H22V30H10V27H5V22H2V11H5V6H10Z" fill="#9abbbe" stroke="#365662" stroke-width="2"/><path d="M3 16H29M7 8H25M7 24H25M16 3V30M10 5L8 15L10 28M22 5L24 15L22 28" stroke="#608d93" fill="none"/>',
 note:'<path d="M6 3H24L28 7V30H6Z" fill="#e9dfb7" stroke="#7b8a75" stroke-width="2"/><path d="M24 3V8H28M10 13H24M10 18H24M10 23H21" stroke="#a49d80" fill="none"/>',
 trash:'<path d="M7 9H25L23 30H9Z" fill="#b4c7c6" stroke="#294754" stroke-width="2"/><path d="M4 7H28M11 3H21M13 13V26M19 13V26" stroke="#557984" stroke-width="2"/>',
 doc:'<path d="M7 3H23L28 8V30H7Z" fill="#e9eee3" stroke="#829b96" stroke-width="1.5"/><path d="M23 3V9H28M11 14H24M11 19H24M11 24H21" stroke="#91a5a0" fill="none"/>'
 };
 e.innerHTML='<svg viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg">'+(shapes[kind]||shapes.doc)+'</svg>';return e;
}
function desc(id){if(id.startsWith("book:")){const b=books.find(b=>b.slug===id.slice(5));return b?[id,b.name,"folder"]:null}if(FRAMES[id])return[id,FRAMES[id][0],id];return fixed.find(x=>x[0]===id)}
function topBooks(){return books.filter(b=>!b.parent_slug)}
function items(){return [...fixed.filter(x=>admin||!["mail","settings"].includes(x[0])),...books.filter(b=>topBooks().includes(b)||settings.shortcuts.includes(b.slug)).map(b=>["book:"+b.slug,b.name,"folder"])]}
function gridCols(){const widths=getComputedStyle($("work-grid")).gridTemplateColumns;return widths.split(" ").filter(x=>x.endsWith("px")).length||2}
function gridRows(){return Math.max(3,Math.floor(($("work-grid").clientHeight-10)/95))||4}
function placeItems(){
 const grid=$("work-grid"),cols=Math.max(1,gridCols()),rows=gridRows(),used=new Set();
 for(const b of grid.children){
  let slot=settings.positions[b.dataset.app];
  if(!Number.isInteger(slot)||slot<0||slot>=200||used.has(slot)){slot=0;while(used.has(slot))slot++}
  used.add(slot);b.dataset.slot=String(slot);
  const page=Math.floor(slot/(cols*rows)),within=slot%(cols*rows);
  b.style.gridColumn=String(Math.floor(within/rows)+1);b.style.gridRow=String(within%rows+page*rows+1);
 }
}
function selectIcon(id){selectedIcon=id;for(const b of $("work-grid").children)b.classList.toggle("selected",b.dataset.app===id)}
function renderIcons(){
 const grid=$("work-grid");grid.replaceChildren();
 for(const [id,title,kind] of items()){
  const b=node("button",null,"ws-icon");b.type="button";b.dataset.app=id;b.draggable=admin;b.setAttribute("aria-label",title);
  b.append(icon(kind),node("span",title));if(id==="mail"){const count=mail.filter(m=>m.box==="inbox"&&!m.read).length;if(count)b.append(node("b",String(count),"mx-mail-badge"))}b.onclick=e=>{selectIcon(id);if(id==="summon"){if(e.detail<2)openApp(id);return}if(matchMedia("(pointer: coarse)").matches)openApp(id)};
  b.ondblclick=()=>{if(id!=="summon")openApp(id)};b.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();openApp(id)}};
  b.ondragstart=e=>{if(!admin){e.preventDefault();return}dragged=id;b.classList.add("dragging");e.dataTransfer.setData("text/plain",id);e.dataTransfer.effectAllowed="move"};
  b.ondragend=()=>{dragged="";b.classList.remove("dragging")};
  b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();showContext(e.clientX,e.clientY,id)};
  grid.append(b);
 }
 placeItems();selectIcon(selectedIcon);
}
function dropIcon(e){
 if(!admin||!dragged)return;e.preventDefault();
 const grid=$("work-grid"),all=[...grid.children],b=all.find(x=>x.dataset.app===dragged);if(!b)return;
 const rect=grid.getBoundingClientRect(),cols=gridCols(),style=getComputedStyle(grid),gap=parseFloat(style.columnGap)||4;
 const cell=(grid.clientWidth-10-gap*(cols-1))/cols;
 const col=Math.max(0,Math.min(cols-1,Math.floor((e.clientX-rect.left-5)/(cell+gap))));
 const row=Math.max(0,Math.floor((e.clientY-rect.top+grid.scrollTop-5)/95));
 const rows=gridRows(),page=Math.floor(row/rows);let slot=Math.min(199,page*cols*rows+col*rows+row%rows);
 const target=e.target.closest?.(".ws-icon");if(target)slot=Number(target.dataset.slot);
 const old=Number(b.dataset.slot),other=all.find(x=>Number(x.dataset.slot)===slot&&x!==b);
 for(const item of all)settings.positions[item.dataset.app]=Number(item.dataset.slot);
 settings.positions[dragged]=slot;if(other)settings.positions[other.dataset.app]=old;
 placeItems();savePublic().catch(e=>alert(e.message));
}
function clearContext(){contextMenu?.remove();contextMenu=null}
function showContext(x,y,id){
 clearContext();const r=$("work").getBoundingClientRect(),m=node("div",null,"ws-context");contextMenu=m;
 if(id)m.append(button("열기",()=>{openApp(id);clearContext()}));
 if(admin){m.append(button("새 폴더",()=>{openApp("newfolder");clearContext()}),button("아이콘 자동 정렬",()=>{settings.positions={};placeItems();savePublic().catch(e=>alert(e.message));clearContext()}));}
 if(admin)m.append(button("환경 설정",()=>{openApp("settings");clearContext()}));
 if(!m.children.length){clearContext();return}
 $("work").append(m);m.style.left=Math.max(0,Math.min(x-r.left,r.width-m.offsetWidth))+"px";m.style.top=Math.max(0,Math.min(y-r.top,r.height-m.offsetHeight))+"px";
}
function securityNewsBooks(){
 const normalized=x=>String(x||"").toLowerCase().replace(/[\s_-]+/g,"");
 const names=new Set(["보안뉴스","보안소식","정보보안뉴스","정보보안소식","securitynews","cybersecuritynews"]);
 return books.filter(b=>names.has(normalized(b.name))||names.has(normalized(b.slug)));
}
function newsBooks(){const allowed=securityNewsBooks(),selected=allowed.filter(b=>b.slug===settings.newsFolder);return selected.length?selected:allowed}
function newsPosts(){const ids=new Set(newsBooks().map(b=>b.slug));return posts.filter(p=>p.is_public===true&&ids.has(p.book_key))}
function widget(title,open){
 const w=node("section",null,"ws-widget"),head=node("div",title,"ws-widget-head"),body=node("div",null,"ws-widget-body");
 head.append(button("–",()=>w.hidden=true),button("□",open));w.append(head,body);return {w,body}
}
function widgets(){
 const root=$("work-widgets");root.replaceChildren();
 const calendar=node("section",null,"ws-widget ws-calendar-widget"),calendarHead=node("div","업무 달력","ws-widget-head"),calendarBody=node("div",null,"ws-widget-body");
 calendarHead.append(button("□",()=>openApp("calendar")));calendar.append(calendarHead,calendarBody);mountCalendar(calendarBody,true);root.append(calendar);
 if(admin){calendarHead.prepend(button("+ 메모",()=>openApp("notes"),"ws-add-memo"))}
 if(window.MarineExtras)window.MarineExtras.memos($("work"),settings.notes,admin,()=>openApp("notes"),async (id,x,y)=>{const n=settings.notes.find(n=>n.id===id);if(!n)return;const old=[n.x,n.y];n.x=x;n.y=y;try{await savePublic()}catch(e){[n.x,n.y]=old;throw e}});
 if(settings.showNews){
  const {w,body}=widget("보안 뉴스",()=>openApp("news"));for(const p of newsPosts().slice(0,4))body.append(button(p.title,()=>openApp("post:"+p.id),"ws-news-link"));
  if(!newsPosts().length)body.append(node("p","등록된 보안 뉴스가 없습니다.","ws-status"));body.append(button("전체 뉴스 →",()=>openApp("news"),"ws-news-link"));root.append(w);
 }

}
function buildMenu(){
 const menu=$("work-menu");menu.replaceChildren();
 for(const [id,title,k] of fixed.filter(x=>admin||!["mail","settings"].includes(x[0]))){const b=button("",()=>{menu.hidden=true;$("startMenu").setAttribute("aria-expanded","false");openApp(id)});b.append(icon(k,true),node("span",title));menu.append(b)}
 if(admin)for(const id of Object.keys(FRAMES)){const b=button("",()=>{menu.hidden=true;openApp(id)});b.append(icon(id,true),node("span",FRAMES[id][0]));menu.append(b)}
 if(admin)menu.append(button("새 폴더",()=>{menu.hidden=true;openApp("newfolder")}));
 menu.append(button("재부팅",()=>location.reload()));
}
function openApp(id){
 if(!ready)return;
 if(id==="settings"&&!admin)return;
 if(id==="summon"){window.MarinePets?.summon();return}
 const scopedWrite=id.startsWith("write:"),scopedFolder=id.startsWith("newfolder:"), editDoc=id.startsWith("edit:");
 if((FRAMES[id]||scopedWrite||scopedFolder||editDoc||id==="newfolder")&&!admin)return;
 const folder=(scopedWrite||scopedFolder)?id.slice(id.indexOf(":")+1):"";
 if((scopedWrite||scopedFolder)&&!books.some(b=>b.slug===folder))return;
 let config={id,title:desc(id)?.[1]||"MARINE OS",width:650,height:490};
 if(editDoc){const post=posts.find(p=>String(p.id)===id.slice(5));if(!post)return;config.title="문서 수정 · "+post.title;config.url="/blog/write/?id="+encodeURIComponent(post.id)}
 else if(scopedWrite){config.title="문서 작성 · "+books.find(b=>b.slug===folder).name;config.url="/blog/write/?folder="+encodeURIComponent(folder)}
 else if(FRAMES[id])config.url=FRAMES[id][1];
 else if(id==="read"||id.startsWith("book:")||id==="allfiles"){
  const slug=id.startsWith("book:")?id.slice(5):"";
  config.title=id==="allfiles"?"전체 문서":id==="read"?"중앙 기록보관소":desc(id)?.[1]||"폴더";
  config.width=720;config.height=510;config.mount=root=>mountExplorer(root,slug,id==="allfiles");
 }else if(id.startsWith("post:")){
  const post=posts.find(p=>String(p.id)===id.slice(5));
  if(!post)return;
  config.title=post.title+" · 기록 열람";config.width=780;config.height=670;config.mount=root=>mountDocument(root,id.slice(5));
 }else if(id==="news"){config.title="WORLD ECONOMY NEWS";config.width=710;config.height=720;config.mount=mountNews;
 }else if(id==="profile"){Object.assign(config,{width:380,height:335,mount:mountProfile})}
 else if(id==="calendar"){Object.assign(config,{width:470,height:640,mount:root=>mountCalendar(root,false)})}
 else if(id==="notes"){Object.assign(config,{width:430,height:590,mount:mountNotes})}
 else if(id==="internet"){Object.assign(config,{width:570,height:630,mount:mountInternet})}
 else if(id==="trash"){Object.assign(config,{width:440,height:540,mount:mountTrash})}
 else if(id.startsWith("egg:")){const idx=Number(id.slice(4));if(!eggFiles[idx])return;Object.assign(config,{title:eggFiles[idx][0],width:410,height:280,mount:root=>mountEgg(root,idx)})}
 else if(id==="mail"){if(!admin)return;config.mount=root=>window.MarineExtras.mailbox(root,{get:()=>mail,save:updateMail,sync});}
 else if(id==="stats"){config.mount=root=>window.MarineExtras.stats(root,posts,settings.missions||[],dateLabel);}
 else if(id==="terminal"){config.mount=root=>window.MarineExtras.terminal(root,settings.secrets.map(x=>x.key));}
 else if(id==="settings"){config.mount=mountSettings}
 else if(id==="newfolder"||scopedFolder){Object.assign(config,{title:"새 폴더",width:450,height:350,mount:root=>mountNewFolder(root,folder)})}
 else return;
 config.taskIcon=icon(scopedWrite||editDoc||id==="write"?"write":scopedFolder||id==="newfolder"?"folder":id.startsWith("post:")?"doc":id==="allfiles"?"folder":desc(id)?.[2]||"doc",true);
 const app=MarineWindows.open(config);openIds.add(id);
 if(matchMedia("(max-width:650px)").matches&&id!=="profile"&&!app.maximized)MarineWindows.maximize(id);
 return app;
}
async function fetchContent(post,target,valid=()=>true){
 try{
  if(admin)await authenticate();
  else{const visible=check(await client.from("posts").select("id").eq("id",post.id).eq("is_public",true).maybeSingle());if(!visible)throw Error("공개 열람이 종료된 기록입니다.")}
  const row=check(await client.from("post_contents").select("content").eq("post_id",post.id).maybeSingle());if(!valid())return;
  if(!row){target.textContent="열람할 수 없습니다.";return}
  if(window.marked&&window.DOMPurify)target.innerHTML=DOMPurify.sanitize(marked.parse(row.content||""),{USE_PROFILES:{html:true}});
  else target.textContent=row.content||"";
  if(window.ReportFiles&&valid()){
    try{await window.ReportFiles.render(client,post.id,target,valid)}
    catch(e){if(valid())target.append(node("p","첨부 자료를 불러오지 못했습니다: "+e.message,"ws-status"))}
  }
 }catch(e){if(valid())target.textContent="조회 실패: "+e.message}
}
function postCategory(p){return books.find(b=>b.slug===p.book_key)?.name||p.island_key||"미분류"}
function dateLabel(s){const d=new Date(s);return Number.isNaN(d.getTime())?"":d.toLocaleDateString("ko-KR")}
function descendants(key){const set=new Set([key]);for(let i=0;i<books.length;i++){let changed=false;for(const b of books)if(!set.has(b.slug)&&set.has(b.parent_slug)){set.add(b.slug);changed=true}if(!changed)break}return set}
function folderPath(slug){
 const chain=[],seen=new Set();let current=slug;
 while(current&&!seen.has(current)){seen.add(current);const b=books.find(x=>x.slug===current);if(!b)break;chain.unshift(b);current=b.parent_slug}
 return chain;
}
function explorerPath(root,slug,extra){
 const bar=node("nav",null,"ws-pathbar");bar.setAttribute("aria-label","파일 경로");
 const home=button("기록보관소",()=>openApp("read"));bar.append(home);
 for(const b of folderPath(slug)){bar.append(node("span","›","ws-path-sep"),button(b.name,()=>openApp("book:"+b.slug)))}
 if(extra)bar.append(node("span","›","ws-path-sep"),node("span",extra,"ws-path-current"));
 root.append(bar);
}
function fileTile(label,kind,meta,action,cls=""){
 const b=button("",null,"ws-file "+cls);b.append(icon(kind),node("span",label,"ws-file-name"));if(meta)b.append(node("small",meta,"ws-file-meta"));
 b.onclick=()=>{for(const item of b.parentElement.children)item.classList.remove("selected");b.classList.add("selected");if(matchMedia("(pointer: coarse)").matches)action()};
 b.ondblclick=action;b.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();action()}};
 return b;
}
function mountExplorer(root,slug="",all=false){
 const wrap=node("div",null,"ws-file-explorer"),tools=node("div",null,"ws-file-toolbar"),path=node("div",null,"ws-file-path"),files=node("div",null,"ws-file-grid"),foot=node("div",null,"ws-window-foot"),count=node("span");
 let view="icons";
 let selected=null;let parent=slug?books.find(b=>b.slug===slug)?.parent_slug||"":null;
 const up=button("↑",()=>openApp(parent?"book:"+parent:"read"));up.title="상위 폴더";up.disabled=!slug&&!all;
 const home=button("⌂",()=>openApp("read"));home.title="기록보관소";
 const viewToggle=button("목록",()=>{view=view==="icons"?"list":"icons";viewToggle.textContent=view==="icons"?"목록":"아이콘";files.classList.toggle("list-mode",view==="list")});
 const search=node("input");search.type="search";search.placeholder="현재 폴더 검색";search.setAttribute("aria-label","현재 폴더 검색");
 tools.append(up,home,viewToggle);
 if(admin){
  const folderAction=button("",()=>openApp(slug?"newfolder:"+slug:"newfolder"));folderAction.append(icon("folder",true),node("span",slug?"하위 폴더 생성":"새 폴더 생성"));
  const writeAction=button("",()=>openApp(slug?"write:"+slug:"write"));writeAction.append(icon("write",true),node("span","문서 작성"));
  const actions=button("작업",()=>{const r=actions.getBoundingClientRect();archiveMenu(r.left,r.bottom,selected,selected?.kind==="folder"?selected.id:slug)});
  const paste=button("붙여넣기",()=>pasteAt(slug));tools.append(folderAction,writeAction,actions,paste);
  if(!slug&&!all&&Object.keys(settings.parents).length)tools.append(button("기존 계층 가져오기",async()=>{
   if(!confirm("이전 브라우저 설정에 저장된 하위 폴더 위치를 DB로 가져올까요?"))return;
   for(const [id,parent] of Object.entries(settings.parents)){const b=books.find(x=>x.slug===id);if(b?.parent_slug===parent)delete settings.parents[id];else if(b&&!b.parent_slug&&canMove({kind:"folder",id},parent)&&await archiveAction({kind:"folder",id},"move",parent))delete settings.parents[id]}
   try{await savePublic()}catch(e){alert(e.message)}
  }));
  if(!all)wireDrop(files,slug);wireDrop(home,"");if(slug)wireDrop(up,parent);
  files.oncontextmenu=e=>{if(e.target===files){e.preventDefault();archiveMenu(e.clientX,e.clientY,null,slug)}};
  wrap.tabIndex=0;wrap.onkeydown=e=>{if(e.target.matches("input,textarea,select,[contenteditable]"))return;if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="x"&&selected){e.preventDefault();markCut(selected);wrap.focus()}else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="v"){e.preventDefault();pasteAt(slug)}else if(e.key==="Delete"&&selected){e.preventDefault();if(confirm(selected.label+" 항목을 휴지통으로 이동할까요?"))archiveAction(selected,"trash")}};

 }
 tools.append(search);
 explorerPath(path,slug,all?"전체 문서":null);
 wrap.append(tools,path,files,foot);foot.append(count,node("span",admin?"관리자 모드":"읽기 전용"));root.replaceChildren(wrap);
 function render(){
  selected=null;files.replaceChildren();const q=search.value.trim().toLowerCase();const match=t=>!q||t.toLowerCase().includes(q);
  const children=all?[]:slug?books.filter(b=>b.parent_slug===slug):topBooks();
  const records=all?posts:slug?posts.filter(p=>p.book_key===slug):posts.filter(p=>!p.book_key||!books.some(b=>b.slug===p.book_key));
  if(!slug&&!all&&match("전체 문서"))files.append(fileTile("전체 문서","folder",posts.length+"개 문서",()=>openApp("allfiles")));
  for(const b of children.filter(b=>match(b.name))){const tile=fileTile(b.name,"folder","파일 폴더",()=>openApp("book:"+b.slug));wireTile(tile,{kind:"folder",id:b.slug,label:b.name},slug,x=>selected=x);files.append(tile)}
  for(const p of records.filter(p=>match(p.title)).sort((a,b)=>(a.sort_order??Infinity)-(b.sort_order??Infinity)||String(b.created_at).localeCompare(String(a.created_at)))){const tile=fileTile(p.title,p.is_public||admin?"doc":"lock",[dateLabel(p.created_at),!p.is_public?"비공개":""].filter(Boolean).join(" · "),()=>openApp("post:"+p.id),"ws-document-tile");wireTile(tile,{kind:"document",id:String(p.id),label:p.title},slug,x=>selected=x);files.append(tile)}
  if(loadError)files.append(node("p","기록 조회 실패: "+loadError,"ws-status"));
  const n=files.querySelectorAll(".ws-file").length;
  if(!n&&!loadError)files.append(node("p","이 폴더는 비어 있습니다.","ws-status"));count.textContent=n+"개 항목";
 }
 search.oninput=render;render();
 const refresh=()=>{if(!root.isConnected){window.removeEventListener("marine:records-refreshed",refresh);return}parent=books.find(b=>b.slug===slug)?.parent_slug||"";if(admin&&slug)wireDrop(up,parent);path.replaceChildren();explorerPath(path,slug,all?"전체 문서":null);render()};
 window.addEventListener("marine:records-refreshed",refresh);
}
function mountDocument(root,id){
 const p=posts.find(x=>String(x.id)===String(id));
 root.replaceChildren();
 if(!p){root.append(node("p","열람할 수 없는 문서입니다.","ws-status"));return}
 if(!admin&&!p.is_public){const warn=node("section",null,"ws-403");warn.append(icon("warning"),node("h2","403 · ACCESS DENIED"),node("p","비공개 기록입니다. 관리자만 열람할 수 있습니다."));root.append(warn);return}
 const wrap=node("div",null,"ws-document"),body=node("article",null,"ws-document-paper"),content=node("div","조회 중...","ws-document-content");
 explorerPath(wrap,p.book_key,p.title);
 if(admin){const tools=node("div",null,"ws-file-toolbar"),edit=button("",()=>openApp("edit:"+p.id));edit.append(icon("write",true),node("span","문서 수정"));tools.append(edit);wrap.append(tools)}
 body.append(node("h1",p.title),node("div",[dateLabel(p.created_at),postCategory(p),admin&&!p.is_public?"비공개":""].filter(Boolean).join(" · "),"ws-meta"),content);
 wrap.append(body);root.append(wrap);
 fetchContent(p,content,()=>content.isConnected);
}
function mountNews(root){
 if(window.MarineExtras){window.MarineExtras.newspaper(root,newsPosts(),p=>openApp("post:"+p.id),dateLabel);return}
 root.textContent="신문을 불러올 수 없습니다.";
}
function mountProfile(root){
 const card=node("div",null,"ws-personnel"),head=node("div","PERSONNEL CARD","ws-personnel-head"),body=node("div",null,"ws-personnel-body"),photo=node("div",null,"ws-personnel-photo"),info=node("div",null,"ws-personnel-info");
 if(settings.photo){const im=node("img");im.src=settings.photo;im.alt="인사기록 사진";photo.append(im)}else{photo.innerHTML='<svg viewBox="0 0 32 40" shape-rendering="crispEdges"><path fill="#96a9a0" d="M11 6H21V9H24V20H21V23H11V20H8V9H11ZM9 26H23V29H27V38H5V29H9Z"/></svg>';photo.append(node("small","PHOTO"))}
 const emblem=node("span",null,"ws-personnel-emblem");emblem.innerHTML='<svg viewBox="0 0 36 24" shape-rendering="crispEdges"><path d="M2 7L9 3L16 7L18 12L20 7L27 3L34 7L31 10L27 8L22 11L20 15L20 19L16 19L16 15L14 11L9 8L5 10Z" fill="#b89c62"/><path d="M13 16L18 21L23 16" fill="none" stroke="#b89c62" stroke-width="2"/></svg>';
 info.append(node("small","NAME"),node("strong",settings.name),node("p",settings.field));if(personnelRank?.rank){info.append(node("small","RANK · "+personnelRank.rank),node("small",String(personnelRank.merit_points??0)+" / "+String(personnelRank.promotion_threshold??0)+" P"))}info.append(emblem);body.append(photo,info);card.append(head,body);root.replaceChildren(card);
 if(admin&&personnelRank?.rank){const state=node("p","","ws-status"),promote=button("진급 심사 신청",async()=>{if(!confirm("기존 공적 점수로 진급 심사를 신청할까요?"))return;promote.disabled=true;try{await authenticate();const res=check(await client.rpc("marine_promote"));if(res?.status!=="success")throw Error(res?.status||"진급 조건을 확인하세요.");const r=await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle();if(!r.error)personnelRank=r.data;window.MarinePets?.notify("promotion");if(sync){const newId="promotion-"+Date.now();try{await updateMail([...mail,{id:newId,title:"진급 통지서",body:"진급이 완료되었습니다. 현재 계급: "+(personnelRank?.rank||""),sender:"인사과",date:new Date().toISOString(),read:false,star:true,box:"inbox"}])}catch(e){state.textContent="진급 완료 · 우편 저장 실패";return}}mountProfile(root)}catch(e){state.textContent=e.message}finally{promote.disabled=false}});root.append(promote,state)}
 if(admin){const edit=button("수정",()=>{const form=node("div",null,"ws-form"),name=field(form,"이름",settings.name),job=field(form,"소속 / 분야",settings.field),status=node("p","","ws-status"),file=node("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";let photoValue=settings.photo;file.onchange=async()=>{try{photoValue=await window.MarineExtras.photo(file.files[0]);status.textContent="사진 준비 완료 · 저장 시 공개됩니다."}catch(e){status.textContent=e.message}};form.append(node("p","사진은 공개 프로필에 표시됩니다. 개인 정보가 없는 이미지를 권장합니다.","ws-status"),file,button("사진 제거",()=>{photoValue="";file.value="";status.textContent="저장 시 사진 제거"}));form.append(button("저장",async()=>{const prev=settings;settings=cleanSettings({...settings,name:name.value.trim()||"이아현",field:job.value.trim()||"복수전공중",photo:photoValue,cardVersion:2});try{const msg=await savePublic();mountProfile(root);root.append(node("p",msg,"ws-status"))}catch(e){settings=prev;status.textContent=e.message}}),button("취소",()=>mountProfile(root)));root.replaceChildren(form,status)},"ws-id-edit");root.append(edit)}
}
function mountCalendar(root,compact=false){
 let year=calendarDate.getFullYear(),month=calendarDate.getMonth(),chosen=new Date().getDate();
 const header=node("div",null,"ws-cal-head"),label=node("strong"),grid=node("div",null,"ws-calendar"),detail=node("div",null,"ws-calendar-detail");
 const key=(y,m,d)=>String(y)+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0");
 const move=delta=>{const d=new Date(year,month+delta,1);year=d.getFullYear();month=d.getMonth();chosen=1;render()};
 header.append(button("‹",()=>move(-1)),label,button("›",()=>move(1)));
 root.replaceChildren(header,grid,detail);
 const datePosts=d=>posts.filter(p=>{const t=new Date(p.created_at);return t.getFullYear()===year&&t.getMonth()===month&&t.getDate()===d});
 const dateEvents=d=>settings.events.filter(e=>e.date===key(year,month,d));
 const dateMissions=d=>window.MarineMissions?.forDate(key(year,month,d))||[];
 const dateLeaves=d=>admin?mail.filter(m=>m.box!=="trash"&&m.leaveFrom&&m.leaveTo&&m.leaveFrom<=key(year,month,d)&&m.leaveTo>=key(year,month,d)):[];
 function render(){
  label.textContent=year+"년 "+(month+1)+"월";grid.replaceChildren();
  for(const [i,d] of ["일","월","화","수","목","금","토"].entries())grid.append(node("span",d,"ws-weekday "+(i===0?"sunday":i===6?"saturday":"")));
  const start=new Date(year,month,1).getDay(),end=new Date(year,month+1,0).getDate(),now=new Date();
  for(let i=0;i<start;i++)grid.append(node("span",null,"ws-day empty"));
  for(let d=1;d<=end;d++){
   const n=datePosts(d).length,e=dateEvents(d).length+dateMissions(d).length+dateLeaves(d).length,el=button("",()=>{chosen=d;render()},"ws-day");
   el.append(node("span",String(d),"ws-day-number"));
   if(n||e){const label=node("span",n&&e?"▪ ▪":"▪",n?"ws-dot post":"ws-dot event");el.append(label)}
   if((start+d-1)%7===0)el.classList.add("sunday");if((start+d-1)%7===6)el.classList.add("saturday");
   if(now.getFullYear()===year&&now.getMonth()===month&&now.getDate()===d)el.classList.add("today");
   if(d===chosen)el.classList.add("chosen");grid.append(el);
  }
  detail.replaceChildren(node("strong",(month+1)+"월 "+chosen+"일"));
  const records=datePosts(chosen),events=dateEvents(chosen);
  for(const p of records)detail.append(button("문서 · "+p.title,()=>openApp("post:"+p.id),"ws-date-record"));
  for(const e of events){const line=node("div",null,"ws-event-row");line.append(node("span","일정 · "+e.title));if(admin&&!compact)line.append(button("삭제",async()=>{if(!confirm("이 일정을 삭제할까요?"))return;settings.events=settings.events.filter(x=>x.id!==e.id);try{await savePublic();render();widgets()}catch(err){alert(err.message)}}));detail.append(line)}
  for(const m of dateMissions(chosen)){const line=node("div",null,"ws-event-row"),c=node("input");c.type="checkbox";c.checked=m.done;c.disabled=!admin;c.onchange=()=>{c.checked=m.done;window.MarineMissions?.toggle(m.id)};line.append(c,node("span","임무 · "+m.title));detail.append(line)}
  for(const m of dateLeaves(chosen))detail.append(node("p","휴가 · "+m.leaveFrom+" ~ "+m.leaveTo,"ws-status"));
  if(!records.length&&!events.length&&!dateMissions(chosen).length&&!dateLeaves(chosen).length)detail.append(node("p","등록된 일정 또는 기록 없음.","ws-status"));
  if(admin&&!compact){const label=node("label","공개 일정 추가"),input=node("input");input.placeholder="일정 제목";input.maxLength=100;label.append(input);
   const status=node("p","","ws-status");detail.append(label,button("선택 날짜에 추가",async()=>{if(!input.value.trim())return;settings.events.push({id:"event-"+Date.now(),date:key(year,month,chosen),title:input.value.trim()});try{await savePublic();render();widgets()}catch(err){status.textContent=err.message}}),status)}
 }
 render();
 const refresh=()=>{if(!root.isConnected){window.removeEventListener("marine:missions-changed",refresh);return}render()};window.addEventListener("marine:missions-changed",refresh);
}
function field(form,label,value,multi=false){
 const l=node("label",label),i=node(multi?"textarea":"input");i.value=value||"";l.append(i);form.append(l);return i
}
function mountNotes(root){
 const status=node("p",admin?(sync?"공개 메모는 바탕화면에 표시됩니다.":"설치 전: 관리자 브라우저에만 저장됩니다."):"공개 메모","ws-status");root.replaceChildren(status);
 if(!admin){for(const n of settings.notes)if(n.text)root.append(node("div",n.text,"ws-sticky"));return}
 const form=node("div",null,"ws-form");root.append(form);
 function render(){
  form.replaceChildren();
  settings.notes.forEach((n,i)=>{
   const box=node("div",null,"ws-form"),input=field(box,"공개 메모 "+(i+1),n.text,true);
   input.maxLength=1000;input.oninput=()=>n.text=input.value;
   const colors=node("select");for(const [id,label] of [["cream","아이보리"],["blue","블루"],["green","그린"]]){const op=node("option",label);op.value=id;colors.append(op)}colors.value=n.color;colors.onchange=()=>n.color=colors.value;
   box.append(colors,button("메모 삭제",()=>{settings.notes.splice(i,1);render()}));form.append(box);
  });
  form.append(button("공개 메모 추가",()=>{if(settings.notes.length>=12)return;settings.notes.push({id:"memo-"+Date.now(),text:"",color:"cream"});render()}),button("공개 메모 저장",async()=>{try{status.textContent=await savePublic();widgets()}catch(e){status.textContent=e.message}}));
  if(sync){const privateBox=node("div",null,"ws-form");privateBox.append(node("h3","관리자 전용 메모"));const input=field(privateBox,"비공개 메모",privateNotes[0]?.text||"",true);input.maxLength=1000;privateBox.append(button("비공개 메모 저장",async()=>{privateNotes=[{id:"private",text:input.value}];try{status.textContent=await savePrivate()}catch(e){status.textContent=e.message}}));form.append(privateBox)}
 }
 render();
}
function mountInternet(root){
 const chrome=node("div",null,"ws-browser-chrome"),tab=node("div",null,"ws-browser-tab");tab.append(icon("globe",true),node("span","Marine Internet"),node("span","×","ws-browser-tab-x"));
 const nav=node("div",null,"ws-browser-nav"),address=node("input");address.readOnly=true;address.value="marine://search";address.setAttribute("aria-label","현재 페이지 주소");
 const heading=node("div",null,"ws-search-head"),brand=node("div",null,"ws-search-brand");brand.append(icon("globe"),node("span","MARINE","ws-search-wordmark"));heading.append(brand,node("small","SEARCH"));
 const bar=node("form",null,"ws-search-form"),input=node("input"),results=node("div",null,"ws-search-results"),page=node("div",null,"ws-browser-page");input.placeholder="기록 검색";input.type="search";input.setAttribute("aria-label","검색어");
 const submit=node("button","검색");submit.type="submit";bar.append(input,submit);
 const history=[],cursor={value:-1};
 const back=button("←",()=>go(-1)),forward=button("→",()=>go(1)),reload=button("↻",()=>render(input.value,false)),home=button("⌂",()=>render("",true));
 back.title="뒤로";forward.title="앞으로";reload.title="새로 고침";home.title="검색 홈";
 nav.append(back,forward,reload,home,address);chrome.append(tab,nav);page.append(heading,bar,results);root.replaceChildren(chrome,page);
 const result=(title,text,fn)=>{const b=node("div",null,"ws-result");b.append(node("small","marine://records/","ws-result-url"));const h=fn?button(title,fn,"ws-result-title"):node("h3",title);b.append(h,node("div",text));results.append(b)};
 function go(delta){const n=cursor.value+delta;if(n>=0&&n<history.length){cursor.value=n;render(history[n],false)}}
 function render(raw,push){
  input.value=raw;results.replaceChildren();const query=raw.trim().toLowerCase();
  if(push){history.splice(cursor.value+1);history.push(raw);cursor.value=history.length-1}
  back.disabled=cursor.value<=0;forward.disabled=cursor.value>=history.length-1;
  address.value="marine://search"+(query?"?q="+encodeURIComponent(raw.trim()):"");
  page.classList.toggle("has-results",!!query);
  if(!query)return;
  if(window.MarinePets?.searchFood(query,results,()=>MarineWindows.minimize("internet")))return;
  const secret=settings.secrets.find(x=>x.key.trim().toLowerCase()===query);if(secret){const found=node("div",null,"ws-result ws-secret-result");found.append(node("h3",secret.title),node("p",secret.text));results.append(found);return}
  if([settings.name.toLowerCase(),"골목대장"].includes(query)){result(settings.name+" — 인물 정보",settings.field,()=>openApp("profile"));for(const h of settings.history)result(h.title,h.text)}
  for(const p of posts.filter(p=>p.is_public===true&&(p.title.toLowerCase().includes(query)||postCategory(p).toLowerCase().includes(query))))result(p.title,[postCategory(p),dateLabel(p.created_at)].join(" · "),()=>openApp("post:"+p.id));
  if(!results.children.length)results.append(node("p","등록된 검색 결과가 없습니다.","ws-status"));
 }
 bar.onsubmit=e=>{e.preventDefault();render(input.value,true)};render("",true);
}
const eggFiles=[
 ["퇴근신청서.txt","퇴근 신청서를 발견했습니다. 인터넷에서 ‘퇴근’을 검색해 보세요."],
 ["삭제하지마.txt","여기까지 찾아오셨군요. 인터넷에 ‘404’를 입력해 보세요."],
 ["MARINE_OS_old.txt","시스템의 흔적: ‘MARINE.exe’를 검색하면 숨겨진 기록이 나타납니다."]
];
function mountTrash(root){
 const wrap=node("div",null,"ws-file-explorer"),toolbar=node("div",null,"ws-file-toolbar"),path=node("div",null,"ws-pathbar"),list=node("div",null,"ws-recycle-list"),foot=node("div",null,"ws-window-foot");
 toolbar.append(icon("trash",true),node("span","휴지통"),button("바탕화면",()=>{for(const id of openIds)if(MarineWindows.get(id))MarineWindows.minimize(id)}));
 path.append(node("span","바탕화면"),node("span","›","ws-path-sep"),node("strong","휴지통"));
 for(const [index,[name]] of eggFiles.entries()){
  const tile=fileTile(name,"doc","텍스트 문서",()=>openApp("egg:"+index));list.append(tile);
 }
 if(admin){
  list.append(node("h3","복원 가능한 기록"));
  for(const [kind,rows] of [["folder",trashedBooks],["document",trashedPosts]])for(const r of rows){const item={kind,id:String(kind==="folder"?r.slug:r.id),label:kind==="folder"?r.name:r.title};const row=node("div",null,"ws-trash-row");row.append(icon(kind==="folder"?"folder":"doc"),node("span",item.label),button("복원",()=>archiveAction(item,"restore")));list.append(row)}
  if(!trashedBooks.length&&!trashedPosts.length)list.append(node("p","휴지통이 비어 있습니다.","ws-status"));
 }
 foot.append(node("span",eggFiles.length+trashedBooks.length+trashedPosts.length+"개 항목"),node("span","영구 삭제 없음"));wrap.append(toolbar,path,list,foot);root.replaceChildren(wrap);
}
function mountEgg(root,index){
 const file=eggFiles[index];if(!file){root.textContent="파일 없음";return}
 root.replaceChildren(node("h2",file[0]),node("pre",file[1],"ws-notepad-text"));
}
function parentSelect(form,value="",exclude=""){
 const label=node("label","상위 폴더"),s=node("select");const none=node("option","바탕화면 / 최상위");none.value="";s.append(none);
 const blocked=exclude?descendants(exclude):new Set();
 for(const b of books.filter(b=>!blocked.has(b.slug))){const op=node("option",folderPath(b.slug).map(x=>x.name).join(" / "));op.value=b.slug;s.append(op)}
 s.value=value;label.append(s);form.append(label);return s;
}
function mountNewFolder(root,folder=""){
 if(!admin){root.textContent="관리자 전용 기능입니다.";return}
 const form=node("div",null,"ws-form"),name=field(form,"폴더 이름",""),parent=parentSelect(form,folder),status=node("p","","ws-status");name.maxLength=80;root.replaceChildren(form,status);if(folder)parent.disabled=true;
 let creating=false;form.append(button("폴더 생성",async()=>{
  if(creating)return;const value=name.value.trim();if(!value){status.textContent="폴더 이름을 입력하세요.";return}
  creating=true;try{
   await authenticate();
   const slug="folder-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,6);
   // Existing books schema may reject new slugs due to its original constraints; surface the error rather than bypassing it.
   const row=check(await client.from("books").insert({slug,name:value,description:"",color:"#527984",text_color:"#e2e3d8",symbol:"✧",sort_order:Math.max(0,...books.map(b=>b.sort_order||0))+1,parent_slug:parent.value||null}).select("slug").single());
   await refreshArchive();status.textContent="폴더 생성 완료.";name.value="";
  }catch(e){status.textContent="폴더 생성 실패: "+e.message+" (기존 DB 제약/권한을 확인하세요.)"}finally{creating=false}
 }));
}
function mountSettings(root){
 if(!admin)return;
 const status=node("p",admin?(sync?"공개 설정은 모든 방문자에게 반영됩니다.":"공유 저장용 선택 SQL이 아직 적용되지 않았습니다. 공개 설정은 현재 관리자 브라우저에만 저장됩니다."):"공개 열람 모드 · 바탕화면 편집은 관리자 전용입니다.","ws-status");
 root.replaceChildren(status);
 const layout=node("div",null,"mx-settings-layout"),nav=node("nav",null,"mx-settings-nav"),content=node("div",null,"mx-settings-panel"),tabs=[];
 layout.append(nav,content);root.append(layout);
 function panel(title){const part=node("section"),b=button(title,()=>{for(const t of tabs){t.part.hidden=t.part!==part;t.b.setAttribute("aria-selected",String(t.part===part))}});part.hidden=tabs.length>0;b.setAttribute("aria-selected",String(!part.hidden));tabs.push({part,b});nav.append(b);content.append(part);return part}
 const petsPanel=panel("캐릭터"),memoPanel=panel("메모장");memoPanel.append(button("메모장 열기",()=>openApp("notes")));
 if(window.MarinePets)window.MarinePets.mountSettings(petsPanel,{admin,value:settings.pets,save:async val=>{const prev=settings.pets;settings.pets=val;try{return await savePublic()}catch(e){settings.pets=prev;throw e}}});
 if(!admin){root.append(button("관리자 로그인",()=>location.href="/login/"));return}
 const personnelPanel=panel("인사기록"),internetPanel=panel("인터넷"),newsPanel=panel("신문"),announcePanel=panel("알림"),folderPanel=panel("폴더");
 const form=node("div",null,"ws-form"),name=field(form,"직원증 이름",settings.name),job=field(form,"직원증 분야",settings.field),hist=field(form,"공개 이력 (한 줄에 제목 | 설명)",settings.history.map(x=>x.title+" | "+x.text).join("\n"),true),secret=field(form,"비밀 검색어 (한 줄에 검색어 | 제목 | 내용)",settings.secrets.map(x=>x.key+" | "+x.title+" | "+x.text).join("\n"),true);
 const newsLabel=node("label","보안 뉴스 폴더"),news=node("select"),auto=node("option","보안뉴스 폴더 전체");auto.value="";news.append(auto);for(const b of securityNewsBooks()){const o=node("option",b.name);o.value=b.slug;news.append(o)}news.value=securityNewsBooks().some(b=>b.slug===settings.newsFolder)?settings.newsFolder:"";newsLabel.append(news);form.append(newsLabel);
 const checkBox=(text,checked)=>{const l=node("label"),c=node("input");c.type="checkbox";c.checked=checked;l.append(c,node("span",text));l.style.display="flex";form.append(l);return c};
 const showNews=checkBox("보안 뉴스 자동 표시",settings.showNews);
 const notices=field(form,"접속 알림 문구 (한 줄에 하나)",(settings.announcements||["오늘도 정상적으로 출근하셨습니다."]).join("\n"),true);
 personnelPanel.append(name.parentElement,job.parentElement,button("사진 편집",()=>openApp("profile")));
 internetPanel.append(hist.parentElement,secret.parentElement);
 newsPanel.append(newsLabel,showNews.parentElement);announcePanel.append(notices.parentElement);
 for(const p of [personnelPanel,internetPanel,newsPanel,announcePanel])p.className="ws-form";
 form.append(button("설정 저장",async()=>{settings.name=name.value.trim()||"이아현";settings.field=job.value.trim()||"복수전공중";settings.history=hist.value.split("\n").map(l=>{const [title,...text]=l.split("|");return{title:title.trim(),text:text.join("|").trim()}}).filter(x=>x.title);settings.secrets=secret.value.split("\n").map(l=>{const [key,title,...text]=l.split("|");return{key:key.trim(),title:(title||"").trim(),text:text.join("|").trim()}}).filter(x=>x.key&&x.title);settings.newsFolder=news.value;settings.showNews=showNews.checked;settings.announcements=notices.value.split("\n").map(x=>x.trim()).filter(Boolean);settings.showCalendar=true;settings=cleanSettings(settings);try{status.textContent=await savePublic();widgets()}catch(e){status.textContent=e.message}}));
 const folderForm=node("div",null,"ws-form"),select=node("select");for(const b of books){const op=node("option",b.name);op.value=b.slug;select.append(op)}folderForm.append(node("h3","폴더 관리"),select);const sub=node("div");folderForm.append(sub);
 function folderFields(){sub.replaceChildren();const b=books.find(x=>x.slug===select.value);if(!b)return;const rename=field(sub,"폴더 이름",b.name),parent=parentSelect(sub,b.parent_slug||"",b.slug);const short=node("input");short.type="checkbox";short.checked=settings.shortcuts.includes(b.slug);const shortcutLabel=node("label","하위 폴더도 바탕화면에 표시");shortcutLabel.append(short);sub.append(shortcutLabel);sub.append(button("폴더 설정 저장",async()=>{try{await authenticate();if(!rename.value.trim())throw Error("이름을 입력하세요.");check(await client.from("books").update({name:rename.value.trim(),parent_slug:parent.value||null}).eq("slug",b.slug).is("archive_deleted_at",null).select("slug").single());settings.shortcuts=settings.shortcuts.filter(x=>x!==b.slug);if(short.checked)settings.shortcuts.push(b.slug);status.textContent=await savePublic();await refreshArchive();select.selectedOptions[0].textContent=rename.value.trim()}catch(e){status.textContent=e.message}}))}
 select.onchange=folderFields;folderFields();folderForm.append(button("새 폴더 만들기",()=>openApp("newfolder")),button("기록물 이동 · 관리",()=>openApp("manage")));folderPanel.append(folderForm);root.append(form);
}
window.MarineFolderPath=slug=>admin?folderPath(slug).map(b=>b.name).join(" / "):"";
window.MarineOpenSavedFolder=slug=>{if(admin&&ready)openApp(books.some(b=>b.slug===slug)?"book:"+slug:"read")};
let recordRefresh=Promise.resolve();
window.addEventListener("marine:records-changed",()=>{
 if(!admin||!ready)return;
 recordRefresh=recordRefresh.catch(()=>{}).then(async()=>{
  await refreshArchive();
 }).catch(e=>console.warn("기록 새로고침 실패",e));
});
function initTaskbar(){
 for(const [id,kind,label] of [["startMenu","start","시작 메뉴"],["home","desktop","모든 창 최소화"],["archiveButton","archive","기록보관소"],["closeAll","closeall","모든 창 닫기"],["loginButton","lock","관리자 로그인"],["exit","logout","로그아웃"]]){
  const b=$(id);if(!b)continue;b.replaceChildren(icon(kind,true));b.title=label;b.setAttribute("aria-label",label);b.classList.add("ws-task-icon");
 }
}
async function init(){
 try{
  if(!window.supabase)throw Error("Supabase 라이브러리 연결을 확인해 주세요.");
  client=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_PUBLISHABLE_KEY);window.MarineClient=client;
  try{await authenticate();admin=true}catch{admin=false}
  await Promise.all([loadConfig(),loadData().catch(()=>{})]);
  if(admin){try{const r=await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle();if(!r.error)personnelRank=r.data}catch{}}
  $("commanderTop").textContent=admin?"관리자 모드":"공개 열람";$("loginButton").hidden=admin;$("exit").hidden=!admin;
  $("desktop").hidden=false;MarineWindows.init({desktop:$("work"),taskbar:$("tasks")});initTaskbar();
  window.MarineMissions?.start($("work"),{admin,get:()=>settings.missions,save:async next=>{const prev=settings.missions;settings.missions=next;try{return await savePublic()}catch(e){settings.missions=prev;throw e}}});
  renderIcons();widgets();buildMenu();ready=true;
  client.auth.onAuthStateChange((_event,session)=>{if(ready&&((admin&&session?.user?.id!==ADMIN_UID)||(!admin&&session?.user?.id===ADMIN_UID))){ready=false;$("desktop").hidden=true;location.reload()}});
  if(window.MarineBoot)await window.MarineBoot.finish();else $("boot-screen").hidden=true;
  window.MarineExtras?.announce($("desktop"),settings.announcements||["오늘도 정상적으로 출근하셨습니다."]);
  try{window.MarinePets?.start($("work"),settings.pets,admin)}catch(e){console.warn("캐릭터 모듈 시작 실패",e)}
 }catch(e){$("desktop").hidden=true;$("boot-status").textContent="시스템을 시작하지 못했습니다. "+e.message;$("retry").hidden=false;$("boot-screen").classList.add("boot-error")}
}
$("retry").onclick=()=>location.reload();
$("home").onclick=()=>{for(const id of openIds)if(MarineWindows.get(id))MarineWindows.minimize(id)};
$("closeAll").onclick=async()=>{const b=$("closeAll");b.disabled=true;try{await MarineWindows.closeAll()}finally{b.disabled=false}};
$("archiveButton").onclick=()=>openApp("read");
$("loginButton").onclick=()=>location.href="/login/";
$("exit").onclick=async()=>{if(!admin||!confirm("관리자 로그아웃 하시겠습니까?"))return;try{await authenticate();check(await client.auth.signOut());location.reload()}catch(e){alert(e.message)}};
$("startMenu").onclick=()=>{const m=$("work-menu");m.hidden=!m.hidden;$("startMenu").setAttribute("aria-expanded",String(!m.hidden))};
$("work-grid").ondragover=e=>{if(admin&&dragged)e.preventDefault()};$("work-grid").ondrop=dropIcon;
$("work-grid").oncontextmenu=e=>{e.preventDefault();showContext(e.clientX,e.clientY,null)};
$("work").oncontextmenu=e=>{if(e.target===$("work")){e.preventDefault();showContext(e.clientX,e.clientY,null)}};
document.addEventListener("pointerdown",e=>{if(contextMenu&&!contextMenu.contains(e.target))clearContext();if(!$("work-menu").hidden&&!$("work-menu").contains(e.target)&&!$("startMenu").contains(e.target)){$("work-menu").hidden=true;$("startMenu").setAttribute("aria-expanded","false")}});
window.addEventListener("resize",()=>{if(ready)placeItems()});
function tick(){$("clock").textContent=new Date().toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit",hour12:false})}tick();setInterval(tick,1000);
init();
})();
