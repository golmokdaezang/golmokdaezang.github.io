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
const defaults=()=>({positions:{},parents:{},shortcuts:[],notes:[{id:"memo-1",text:"",color:"cream"}],name:"이아현",field:"복수전공중",cardVersion:2,missions:[],announcements:["오늘도 정상적으로 출근하셨습니다."],photo:"",history:[],secrets:[],newsFolder:"",newsLayout:[],newsFill:[],newsPrefs:{mode:"mixed",lead:true},showNews:true,showCalendar:true,showEmblem:true,emblemImage:"",emblemStyle:"B",events:[]});
let personnelRank=null,drawer=null,drawerOpen=false,privateData={},mail=[],privateChain=Promise.resolve();
let client,admin=false,ready=false,sync=false,settings=defaults(),privateNotes=[],books=[],posts=[],loadError="",saveChain=Promise.resolve(),selectedIcon="",dragged="",contextMenu=null,calendarDate=new Date();
const openIds=new Set();
let newsMeta=new Map();
let trashedBooks=[],trashedPosts=[],archiveDrag=null,cutItem=null,archiveBusy=false;
const FRAMES={write:["문서 작성","/blog/write/"],manage:["기록물 관리","/blog/admin/"]};
const compact=()=>matchMedia("(max-width: 650px)").matches;
let loginBusy=false, phonePending=new URLSearchParams(location.search).get("phone")||"", missionOptions;
const fixed=[
 ["read","기록보관소","archive"],["news","보안 뉴스","news"],["calendar","달력","calendar"],["profile","인사기록","card"],["resume","이력서","resume"],["internet","인터넷","globe"],["notes","메모장","note"],["settings","환경 설정","settings"],["trash","휴지통","trash"],["summon","대장님 부르기","warning"],["mail","본부 우편함","mail"],["stats","활동통계","stats"],["terminal","터미널","terminal"]
];
const allowedColors=new Set(["cream","blue","green"]);
const cleanText=(v,max)=>typeof v==="string"?v.slice(0,max):"";
const systemKeywords=[
 ["근무",["퇴근","월급"]],
 ["화면",["야근","다크","dark","주간","light"]]
];
const supplyKeywords=[
 ["보급",["보급품","보급","supplies","supply"]],
 ["고추",["고추","pepper","chili"]],
 ["바나나",["바나나","banana"]],
 ["커피",["커피","coffee"]]
];
const eggBuiltins=new Set([...systemKeywords.flatMap(([,values])=>values),"손잡이"]);
const eggRetired=new Set(["404","marine.exe","marine.txt","marine_os_old.txt","삭제하지마.txt"]);
const eggKey=v=>String(v??"").trim().toLowerCase();
const cleanCustomEggs=raw=>(Array.isArray(raw)?raw:[]).slice(0,50).map(x=>({key:cleanText(x?.key,100),title:cleanText(x?.title,100),text:cleanText(x?.text,2000)})).filter(x=>x.key&&x.title&&!eggBuiltins.has(eggKey(x.key))&&!eggRetired.has(eggKey(x.key)));
function keywordDirectory(){
 const groups=[...systemKeywords,...supplyKeywords,["부속품",["손잡이"]],["인물 검색",[settings.name,"골목대장"].filter(Boolean)]];
 const known=new Set(groups.flatMap(([,values])=>values.map(eggKey)));
 const extras=settings.secrets.filter(x=>!known.has(eggKey(x.key))).map(x=>x.key);
 if(extras.length)groups.push(["사용자 지정",extras]);
 return ["MARINE INTERNET / KEYWORD INDEX","기록국 내부 검색어 목록","",...groups.flatMap(([label,values])=>[label+" : "+[...new Set(values)].join(", ")]),"","인터넷 검색창에서 입력하세요. 근무·화면 검색어는 터미널에서도 입력할 수 있습니다."].join("\n");
}
function nightMode(on){
 const desktop=$("desktop"),back=$("restoreDayMode");if(!desktop||!back)return;
 desktop.dataset.uiMode=on?"dark":"light";back.hidden=!on;
 try{sessionStorage.setItem("marine-night-mode",on?"dark":"light")}catch{}
 window.dispatchEvent(new CustomEvent("marine:theme-changed"));
}
let lastSalary=null;
function makeSalary(){
 let gross=(120+Math.floor(Math.random()*381))*1000;if(lastSalary===gross)gross=gross===500000?120000:gross+1000;lastSalary=gross;
 const deduct=Math.floor(gross*(0.04+Math.random()*.10)/1000)*1000;
 const total=gross-deduct;const fmt=n=>n.toLocaleString("ko-KR")+" 베리";
 return {gross:fmt(gross),deduct:fmt(deduct),total:fmt(total)};
}
function eggAction(raw){
 const q=eggKey(raw);
 if(q==="야근"||q==="다크"||q==="dark"){nightMode(true);return {kind:"night",text:"[야간 근무 모드] 전환 완료. 주간 모드 버튼으로 되돌릴 수 있습니다."}}
 if(q==="주간"||q==="light"){nightMode(false);return {kind:"day",text:"[주간 근무 모드] 복귀 완료."}}
 if(q==="퇴근")return {kind:"leave",text:"퇴근 신청 결과: 반려. 사유: "+["대장님이 아직 퇴근하지 않았습니다.","퇴근 도장이 아직 도착하지 않았습니다.","해군본부 업무가 남아 있습니다.","인사과에서 퇴근 신청서를 반려했습니다."][Math.floor(Math.random()*4)]};
 if(q==="월급"){const pay=makeSalary();return {kind:"pay",pay,text:"[해군본부 급여 명세서 / 가상 기록]\n지급액: "+pay.gross+"\n공제액: "+pay.deduct+"\n실수령액: "+pay.total}};
 return null;
}
function renderEggResult(root,egg,isAppeal=false){
 const box=node("section",null,"ws-egg-sheet");
 if(egg.kind==="leave"){
  const heading=node("h2","퇴근 신청서"),stage=node("div",null,"ws-leave-stage"),status=node("p","퇴근 신청서를 심사 중입니다…","ws-leave-status"),stamp=node("strong","반 려","ws-egg-stamp ws-stamp-hidden"),copy=node("p",egg.text.split("사유: ")[1],"ws-leave-reason"),appeal=button("이의 신청",()=>renderEggResult(root,eggAction("퇴근"),true));
  const progress=node("div",null,"ws-leave-progress");progress.append(node("i"));stage.append(status,progress,stamp,copy);box.append(node("small","해군본부 · 인사과"),heading,stage,appeal);copy.hidden=true;appeal.disabled=true;
  if(isAppeal)status.textContent="이의 신청 접수 · 재심사 중…";
  const result=()=>{if(!box.isConnected)return;progress.hidden=true;status.textContent="심사 결과";stamp.classList.remove("ws-stamp-hidden");stamp.classList.add("ws-stamp-hit");copy.hidden=false;appeal.disabled=false};
  setTimeout(()=>{if(box.isConnected)status.textContent="결재 도장 확인 중…"},650);setTimeout(result,1450);
 }else if(egg.kind==="pay"){
  box.classList.add("ws-pay-sheet");box.append(node("small","해군본부 · 급여과"),node("h2","급여 명세서"),node("small","가상 급여 · 실제 금전 및 공적 점수와 무관"));
  for(const [label,value] of [["지급액",egg.pay.gross],["공제액",egg.pay.deduct],["실수령액",egg.pay.total]]){const row=node("div",null,"ws-pay-row");row.append(node("span",label),node("strong",value));box.append(row)}
 }else{
  box.append(node("small","MARINE OS · 화면 설정"),node("h2",egg.kind==="night"?"MOON / 야간 근무":"SUN / 주간 근무"),node("p",egg.text));
  const back=button(egg.kind==="night"?"☀ 주간 모드로 되돌리기":"☾ 야간 모드로 전환",()=>renderEggResult(root,eggAction(egg.kind==="night"?"주간":"야근")));box.append(back);
 }
 root.replaceChildren(box);
}
const eventColors={personal:"#93aca5",school:"#91a9bd",competition:"#b6a16d",leave:"#ada3bd",other:"#9aa8a0",important:"#b97c73"};
function cleanEvents(raw){
 const seen=new Set();return (Array.isArray(raw)?raw:[]).slice(0,200).map(e=>{const date=cleanText(e?.date,10),end=cleanText(e?.end,10);return {id:cleanText(e?.id,80),date,end:/^\d{4}-\d{2}-\d{2}$/.test(end)&&end>=date?end:date,title:cleanText(e?.title,100),kind:Object.prototype.hasOwnProperty.call(eventColors,e?.kind)&&e.kind!=="important"?e.kind:"personal",important:!!e?.important,remind:!!e?.remind,note:cleanText(e?.note,1000)}}).filter(e=>e.id&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&e.title&&!seen.has(e.id)&&seen.add(e.id));
}
function cleanNewsLayout(raw){
 const seen=new Set();return (Array.isArray(raw)?raw:[]).slice(0,500).filter(x=>x&&typeof x.id==="string"&&x.id.length<=100&&x.id&&!seen.has(x.id)&&seen.add(x.id)).map(x=>({id:x.id,size:["auto","large","medium","small"].includes(x.size)?x.size:"auto",featured:!!x.featured,newPage:!!x.newPage,column:["left","right"].includes(x.column)?x.column:"auto",hidden:x.id.startsWith("world:")&&!!x.hidden}));
}
function cleanNewsFill(raw){
 const seen=new Set(),valid=new Set(["auto","none","brief","weather","economy","life","ad","academy"]);
 return (Array.isArray(raw)?raw:[]).slice(0,500).filter(x=>x&&Number.isInteger(x.page)&&x.page>=0&&x.page<500&&["left","right"].includes(x.column)&&typeof x.type==="string"&&(valid.has(x.type)||/^post:[^\s]{1,100}$/.test(x.type))&&!seen.has(x.page+":"+x.column)&&seen.add(x.page+":"+x.column)).map(x=>({page:x.page,column:x.column,type:x.type}));
}
function cleanNewsPrefs(raw){return {mode:raw?.mode==="security"?"security":"mixed",lead:raw?.lead!==false}}
function cleanPrivateNotes(raw){
 const seen=new Set();return (Array.isArray(raw)?raw:[]).slice(0,12).map((x,i)=>({id:cleanText(x?.id,80)||"private-"+i,text:cleanText(x?.text,1000),desktopHidden:x?.desktopHidden===true,color:allowedColors.has(x?.color)?x.color:"blue",x:Number.isFinite(x?.x)?Math.max(0,Math.min(1,x.x)):null,y:Number.isFinite(x?.y)?Math.max(0,Math.min(1,x.y)):null,w:Number.isFinite(x?.w)?Math.max(150,Math.min(480,x.w)):null,h:Number.isFinite(x?.h)?Math.max(110,Math.min(420,x.h)):null})).filter(x=>!seen.has(x.id)&&seen.add(x.id));
}
function cleanSettings(raw){
 const d=defaults(),r=raw&&typeof raw==="object"?raw:{};
 d.name=cleanText(r.name,40)||d.name;d.field=r.cardVersion!==2&&r.field==="정보보안"?d.field:cleanText(r.field,60)||d.field;
 if(window.MarinePets)d.pets=window.MarinePets.clean(r.pets);else if(r.pets)d.pets=r.pets;
 d.missions=window.MarineMissions?.clean(r.missions)||[];
 d.announcements=Array.isArray(r.announcements)?r.announcements.filter(x=>typeof x==="string"&&x.trim()).map(x=>x.slice(0,180)).slice(0,30):["오늘도 정상적으로 출근하셨습니다."];
 d.photo=typeof r.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(r.photo)&&r.photo.length<150000?r.photo:"";
 d.newsFolder=cleanText(r.newsFolder,100);d.newsLayout=cleanNewsLayout(r.newsLayout);d.newsFill=cleanNewsFill(r.newsFill);d.newsPrefs=cleanNewsPrefs(r.newsPrefs);d.showNews=r.showNews!==false;d.showCalendar=true;d.showEmblem=r.showEmblem!==false;d.emblemImage=typeof r.emblemImage==="string"&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(r.emblemImage)&&r.emblemImage.length<180000?r.emblemImage:"";d.emblemStyle=["B","F","G","legacy","custom"].includes(r.emblemStyle)?r.emblemStyle:(d.emblemImage?"custom":"B");if(d.emblemStyle==="custom"&&!d.emblemImage)d.emblemStyle="B";
 if(r.positions&&typeof r.positions==="object")for(const [k,v] of Object.entries(r.positions))if(typeof k==="string"&&k.length<130&&Number.isInteger(v)&&v>=0&&v<200)d.positions[k]=v;
 if(r.parents&&typeof r.parents==="object")for(const [k,v] of Object.entries(r.parents))if(typeof k==="string"&&typeof v==="string"&&k!==v&&k.length<110&&v.length<110)d.parents[k]=v;
 if(Array.isArray(r.shortcuts))d.shortcuts=r.shortcuts.filter(x=>typeof x==="string"&&x.length<110).slice(0,100);
 if(Array.isArray(r.notes))d.notes=r.notes.slice(0,12).map((x,i)=>({id:cleanText(x?.id,80)||"memo-"+i,text:cleanText(x?.text,1000),desktopHidden:x?.desktopHidden===true,color:allowedColors.has(x?.color)?x.color:"cream",x:Number.isFinite(x?.x)?Math.max(0,Math.min(1,x.x)):null,y:Number.isFinite(x?.y)?Math.max(0,Math.min(1,x.y)):null,w:Number.isFinite(x?.w)?Math.max(150,Math.min(480,x.w)):null,h:Number.isFinite(x?.h)?Math.max(110,Math.min(420,x.h)):null}));
 d.events=cleanEvents(r.events);
 if(Array.isArray(r.history))d.history=r.history.slice(0,50).map(x=>({title:cleanText(x?.title,100),text:cleanText(x?.text,2000)})).filter(x=>x.title);
 d.secrets=cleanCustomEggs(r.secrets);
 return d;
}
function localLoad(){try{return JSON.parse(localStorage.getItem(LOCAL)||"null")}catch{return null}}
function localSave(){try{localStorage.setItem(LOCAL,JSON.stringify(settings));return true}catch{return false}}
async function authenticate(){
 const r=await client.auth.getUser();
 if(r.error||r.data?.user?.id!==ADMIN_UID)throw Error("관리자 로그인이 필요합니다.");
 return r.data.user;
}

function mountLogin(root){
 const form=node("form",null,"ws-form ws-login-form"),status=node("p","","ws-status");status.setAttribute("role","status");
 const email=field(form,"이메일",""),password=field(form,"비밀번호","");email.type="email";email.required=true;email.autocomplete="username";password.type="password";password.required=true;password.autocomplete="current-password";
 const submit=node("button","로그인");submit.type="submit";form.append(submit,status);root.replaceChildren(form);
 form.onsubmit=async e=>{
  e.preventDefault();if(loginBusy||admin)return;loginBusy=true;submit.disabled=true;status.textContent="인증 중…";
  let signedIn=false;
  try{
   const result=check(await client.auth.signInWithPassword({email:email.value.trim(),password:password.value}));password.value="";
   if(result?.user?.id!==ADMIN_UID){await client.auth.signOut();throw Error("관리자 계정이 아닙니다.")}
   signedIn=true;
   await authenticate();
   // Keep the top-level document and its Audio object alive during login.
   // First close visitor-mode windows so they cannot retain old permissions or stale data.
   await MarineWindows.closeAll();
   if([...openIds].some(id=>MarineWindows.get(id)))throw Error("열린 창을 닫은 후 다시 로그인해 주세요.");
   ready=false;admin=true;
   await Promise.all([loadConfig(),loadData()]);loadDischarge();
   await authenticate();
   const rank=await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle();if(!rank.error)personnelRank=rank.data;
   $("commanderTop").textContent="관리자 모드";$("loginButton").hidden=true;$("exit").hidden=false;
   if(missionOptions){missionOptions.admin=true;window.MarineMissions?.refresh?.()}
   window.MarinePets?.updateMode?.(settings.pets,true);
   renderIcons();widgets();buildMenu();ready=true;refreshDrawer();window.MarineAudio?.auth(true);pendingRewards();checkScheduleMails();showAttendance();routePhone();
  }catch(err){
   if(signedIn){await client.auth.signOut().catch(()=>{});if(admin){$("desktop").hidden=true;location.reload();return}}
   const message="로그인하지 못했습니다. "+(err?.message||"계정을 확인해 주세요.");if(status.isConnected)status.textContent=message;else alert(message);password.value="";
  }finally{loginBusy=false;submit.disabled=false}
 };
}
function routePhone(kind){
 if(["mail","mission","contact","test"].includes(kind))phonePending=kind==="test"?"contact":kind;
 if(!ready||!["mail","mission","contact"].includes(phonePending))return;
 if(!admin){openApp("login");return}
 const target=phonePending;phonePending="";
 try{const u=new URL(location.href);u.searchParams.delete("phone");history.replaceState(null,"",u)}catch{}
 if(target==="mail"){openApp("mail");window.MarinePWA?.clearBadge()}
 else if(target==="mission"){window.MarineMissions?.open?.()}
 else{const a=openApp("settings");a?.content?._marineOpenPhoneTab?.()}
}
window.addEventListener("marine:phone-open",e=>{window.MarinePWA?.takePending?.();routePhone(e.detail?.kind)});
const queuedPhone=window.MarinePWA?.takePending?.();if(queuedPhone)routePhone(queuedPhone);

async function loadConfig(){
 try{
  const rows=check(await client.from(TABLE).select("scope,data").in("scope",admin?["public","private"]:["public"]));
  sync=true;
  const publicRow=rows.find(x=>x.scope==="public");
  if(publicRow)settings=cleanSettings(publicRow.data);
  else if(admin&&localLoad())settings=cleanSettings(localLoad());
  if(admin){const privateRow=rows.find(x=>x.scope==="private");privateData=privateRow?.data&&typeof privateRow.data==="object"?privateRow.data:{};privateData.events=cleanEvents(privateData.events);privateData.attendance=cleanAttendance(privateData.attendance);privateData.mailDeletedIds=cleanDeletedMailIds(privateData.mailDeletedIds);mail=(window.MarineExtras?.cleanMail(privateData.mail)||[]).filter(m=>!wasMailDeleted(m.id));privateNotes=cleanPrivateNotes(privateRow?.data?.notes);}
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
function cleanDeletedMailIds(raw){
 return [...new Set((Array.isArray(raw)?raw:[]).filter(id=>typeof id==="string"&&id.length>0&&id.length<120&&!id.startsWith("discharge-")))];
}
function wasMailDeleted(id){return (privateData.mailDeletedIds||[]).includes(id)}
async function savePrivate(){
 if(!admin||!sync)throw Error("관리자 전용 공유 저장 설정이 아직 준비되지 않았습니다.");
 const snapshot={...privateData,notes:cleanPrivateNotes(privateNotes),mail:window.MarineExtras?.cleanMail(mail)||[]};
 privateChain=privateChain.catch(()=>{}).then(async()=>{
  await authenticate();
  // Preserve attendance from another open tab/device before writing the existing private settings.
  const row=check(await client.from(TABLE).select("data").eq("scope","private").maybeSingle());
  snapshot.attendance=cleanAttendance([...(Array.isArray(row?.data?.attendance)?row.data.attendance:[]),...attendanceRecords()]);
  snapshot.mailDeletedIds=cleanDeletedMailIds([...cleanDeletedMailIds(row?.data?.mailDeletedIds),...cleanDeletedMailIds(snapshot.mailDeletedIds)]);
  const deleted=new Set(snapshot.mailDeletedIds);snapshot.mail=snapshot.mail.filter(m=>!deleted.has(m.id));
  check(await client.from(TABLE).upsert({scope:"private",data:snapshot},{onConflict:"scope"}));
  privateData.attendance=snapshot.attendance;privateData.mailDeletedIds=cleanDeletedMailIds([...cleanDeletedMailIds(privateData.mailDeletedIds),...snapshot.mailDeletedIds]);mail=mail.filter(m=>!wasMailDeleted(m.id));
 });
 await privateChain;return "관리자 전용 기록 저장 완료";
}
// Attendance stays in the administrator-only private settings row.
const attendanceDate=d=>newsWidgetDate(d).replaceAll(".","-");
const attendanceTime=d=>new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(new Date(d));
function cleanAttendance(raw){
 const byDay=new Map();
 for(const item of Array.isArray(raw)?raw:[]){
  if(!item||typeof item.at!=="string"||!Number.isFinite(Date.parse(item.at)))continue;
  const at=new Date(item.at).toISOString(),day=attendanceDate(at);
  if(item.date!==day)continue;
  const prev=byDay.get(day);
  if(!prev||at<prev.at)byDay.set(day,{date:day,at,name:cleanText(item.name,40),rank:cleanText(item.rank,50)});
 }
 return [...byDay.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
const attendanceRecords=()=>admin?cleanAttendance(privateData.attendance):[];
let attendanceSheet=null,attendancePending=false,attendanceMonth="";
function closeAttendance(){
 if(!attendanceSheet||attendancePending)return;
 const sheet=attendanceSheet;attendanceSheet=null;sheet.classList.add("is-leaving");
 setTimeout(()=>sheet.remove(),320);
}
async function recordAttendance(){
 if(!admin||!sync)throw Error("비공개 기록 저장 연결을 확인해 주세요.");
 let result;
 privateChain=privateChain.catch(()=>{}).then(async()=>{
  await authenticate();
  const row=check(await client.from(TABLE).select("data").eq("scope","private").maybeSingle());
  const data=row?.data||{},records=cleanAttendance([...(Array.isArray(data.attendance)?data.attendance:[]),...attendanceRecords()]);
  const now=new Date(),date=attendanceDate(now);
  result=records.find(x=>x.date===date);
  if(!result){
   result={date,at:now.toISOString(),name:settings.name,rank:personnelRank?.rank||"미확인"};
   records.unshift(result);
   check(await client.from(TABLE).upsert({scope:"private",data:{...data,attendance:records}},{onConflict:"scope"}));
  }
  privateData.attendance=records;
 });
 await privateChain;return result;
}
function showAttendance(){
 if(!admin||!ready||attendanceSheet||attendanceRecords().some(x=>x.date===attendanceDate(new Date())))return;
 const sheet=node("section",null,"ws-attendance-sheet"),head=node("header",null,"ws-attendance-head"),fields=node("dl",null,"ws-attendance-fields");
 sheet.setAttribute("aria-label","출근확인서");
 head.append(node("small","해군본부 중앙 기록국"),node("h2","출근확인서"));
 for(const [label,value] of [["소속","해군본부 중앙 기록국"],["성명",settings.name],["계급",personnelRank?.rank||"미확인"],["근무일",newsWidgetDate(new Date())]])fields.append(node("dt",label),node("dd",value));
 const slot=button("",async()=>{
  if(attendancePending||!admin)return;
  attendancePending=true;slot.disabled=true;status.textContent="";
  try{
   const record=await recordAttendance();
   slot.replaceChildren(node("span","출 근","ws-attendance-stamp-title"),node("small",record.date.replaceAll("-",".")),node("span","확 인","ws-attendance-stamp-foot"));
   slot.classList.add("is-stamped");window.MarineAudio?.play("stamp");slot.setAttribute("aria-label","출근 확인 완료");
   fields.lastElementChild.textContent=record.date.replaceAll("-",".");
   const stats=MarineWindows.get("stats");if(stats&&activityTab==="attendance")mountActivity(stats.content);
   setTimeout(closeAttendance,1050);
  }catch(e){status.textContent="저장 실패 · 다시 도장을 찍어 주세요.";slot.disabled=false}
  finally{attendancePending=false}
 },"ws-attendance-slot");
 slot.append(node("span","도장"),node("small","(인)"));slot.setAttribute("aria-label","출근 도장 찍기");
 const seal=node("div",null,"ws-attendance-seal"),status=node("p","","ws-attendance-status");status.setAttribute("role","status");
 seal.append(slot);sheet.append(head,fields,seal,status);$("work").append(sheet);attendanceSheet=sheet;
}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&attendanceSheet&&!attendancePending)closeAttendance()});
function mountAttendance(root){
 if(!admin)return;
 const today=attendanceDate(new Date()),month=attendanceMonth||today.slice(0,7),rows=attendanceRecords().filter(x=>x.date.startsWith(month+"-"));
 const bar=node("div",null,"ws-attendance-register-head"),monthLabel=node("strong",month.replace("-","년 ")+"월");
 const move=n=>{const [y,m]=month.split("-").map(Number),d=new Date(Date.UTC(y,m-1+n,1));attendanceMonth=d.toISOString().slice(0,7);mountAttendance(root)};
 const next=button("▶",()=>move(1));next.disabled=month>=today.slice(0,7);
 bar.append(button("◀",()=>move(-1)),monthLabel,next);
 const summary=node("p","출근 확인 "+rows.length+"일","ws-status"),table=node("table",null,"ws-attendance-register"),head=node("thead"),tr=node("tr"),body=node("tbody");
 for(const label of ["날짜","출근 시각","확인"])tr.append(node("th",label));head.append(tr);table.append(head,body);
 for(const record of [...rows].reverse()){const line=node("tr");line.append(node("td",record.date.replaceAll("-",".")),node("td",attendanceTime(record.at)),node("td","출근","ws-attendance-record-mark"));body.append(line)}
 root.replaceChildren(bar,summary,table);
 if(!rows.length)root.append(node("p","이번 달 출근 기록이 없습니다.","ws-status"));
 if(!attendanceRecords().some(x=>x.date===today))root.append(button("오늘 출근확인서 열기",showAttendance));
}

async function updateMail(next){if(!admin||!sync)throw Error("관리자 전용 공유 저장 설정이 필요합니다.");const prev=mail;mail=window.MarineExtras.cleanMail(next).filter(m=>!wasMailDeleted(m.id));try{await savePrivate();renderIcons();if(mail.some(m=>m.box==="inbox"&&!prev.some(x=>x.id===m.id)))window.MarineAudio?.play("mail");window.dispatchEvent(new CustomEvent("marine:missions-changed"))}catch(e){mail=prev;throw e}}
// Local, fictional discharge applications. Different stores for owner and visitors.
let dischargeState={records:[],mail:[]};
const dischargeKey=()=>admin?"marine-discharge-admin-v1":"marine-discharge-guest-v1";
const dischargeId=id=>typeof id==="string"&&id.startsWith("discharge-");
const dischargeReasons=[
 ["업무 인수인계 계획 미비","신청서 작성은 아주 꼼꼼하군요. 그 꼼꼼함을 업무 인수인계에도 발휘하기 바랍니다."],
 ["대체 인력 확보 불가","귀하의 빈자리를 채울 인원이 없습니다. 기록국은 오늘도 정상 운영됩니다. 남은 업무부터 정리하십시오."],
 ["당직 편성 변경 불가","당직표를 확인한 뒤 다시 생각해 보세요. 아직 귀하의 이름이 아주 선명하게 적혀 있습니다."],
 ["심사 서류 보완 필요","전역지원서보다 먼저 제출해야 할 서류가 남아 있군요. 순서부터 지켜 주시기 바랍니다."],
 ["본부 인력 운영상 승인 보류","인사과는 신청서를 확인했습니다. 작전행정과는 귀하의 복귀를 확인하고 싶어 합니다."]
];
function loadDischarge(){try{
 const x=JSON.parse(localStorage.getItem(dischargeKey())||"{}");
 dischargeState={records:(Array.isArray(x.records)?x.records:[]).filter(r=>r&&dischargeId(r.id)&&Number.isFinite(r.start)&&Number.isFinite(r.due)&&r.due>=r.start&&r.due-r.start<=120000).slice(-25),mail:window.MarineExtras.cleanMail(x.mail).filter(m=>dischargeId(m.id))};
 }catch{dischargeState={records:[],mail:[]}}}
function storeDischarge(next){localStorage.setItem(dischargeKey(),JSON.stringify(next));dischargeState=next}
function visibleMail(){return [...(admin?mail:[]),...dischargeState.mail]}
function notifyDischargeMail(){renderIcons();window.dispatchEvent(new Event("marine:discharge-mail"))}
async function saveVisibleMail(list){
 const local=window.MarineExtras.cleanMail(list.filter(m=>dischargeId(m.id)));
 const byId=new Map(local.map(m=>[m.id,m]));
 // Retain messages that arrived while the mailbox was open.
 const nextLocal=dischargeState.mail.map(m=>byId.get(m.id)||m);
 if(JSON.stringify(nextLocal)!==JSON.stringify(dischargeState.mail))storeDischarge({...dischargeState,mail:nextLocal});
 if(admin&&sync){const changes=new Map(list.filter(m=>!dischargeId(m.id)).map(m=>[m.id,m]));const next=mail.map(m=>changes.get(m.id)||m);for(const m of changes.values())if(!wasMailDeleted(m.id)&&!next.some(n=>n.id===m.id))next.push(m);if(JSON.stringify(next)!==JSON.stringify(mail))await updateMail(next)}
 renderIcons();
}
async function deleteVisibleMail(ids){
 const requested=new Set(Array.isArray(ids)?ids:[]);
 const shared=admin&&sync?mail.filter(m=>m.box==="trash"&&requested.has(m.id)):[];
 const locals=dischargeState.mail.filter(m=>m.box==="trash"&&requested.has(m.id));
 if(shared.length){
  const requestedShared=new Set(shared.map(m=>m.id));
  privateChain=privateChain.catch(()=>{}).then(async()=>{
   await authenticate();
   const row=check(await client.from(TABLE).select("data").eq("scope","private").maybeSingle());
   if(!row?.data||typeof row.data!=="object")throw Error("우편함을 다시 불러와 주세요.");
   const stored=window.MarineExtras.cleanMail(row.data.mail);
   const removed=new Set(stored.filter(m=>m.box==="trash"&&requestedShared.has(m.id)).map(m=>m.id));
   const deleted=cleanDeletedMailIds([...cleanDeletedMailIds(row.data.mailDeletedIds),...removed]);
   const deletedSet=new Set(deleted);
   const next=stored.filter(m=>!deletedSet.has(m.id));
   check(await client.from(TABLE).upsert({scope:"private",data:{...row.data,mail:next,mailDeletedIds:deleted}},{onConflict:"scope"}));
   privateData.mailDeletedIds=cleanDeletedMailIds([...cleanDeletedMailIds(privateData.mailDeletedIds),...deleted]);
   // Retain unrelated current records including mail that arrived while the save was pending.
   mail=mail.filter(m=>!deletedSet.has(m.id)&&!requestedShared.has(m.id));
   for(const m of next)if(!mail.some(x=>x.id===m.id))mail.push(m);
  });
  await privateChain;
 }
 if(locals.length){
  const removed=new Set(locals.map(m=>m.id));
  // Local discharge applications retain their completed records; only the mail is removed.
  storeDischarge({...dischargeState,mail:dischargeState.mail.filter(m=>!removed.has(m.id))});
 }
 notifyDischargeMail();
}
function dischargeMessage(id,title,body,sender,box,date){return {id,title,body,sender,box,date:new Date(date).toISOString(),read:box==="sent",star:box==="inbox"}}
function processDischarges(){
 if(!ready)return;
 const now=Date.now(),due=dischargeState.records.filter(r=>!r.done&&r.due<=now);if(!due.length)return;
 const messages=[];
 for(const r of due){const [reason,comment]=dischargeReasons[r.reasonIndex]||dischargeReasons[0];
  messages.push(dischargeMessage(r.id+"-result","전역지원 심사 결과 통보","해군본부 인사과\n전역지원 심사 결과 통보\n────────────────────\n문서번호: "+r.number+"\n지원자: "+r.name+"\n전역 희망일: "+r.date+"\n\n처리 결과: 반려\n사유: "+reason+"\n\n귀하는 기존 소속에서 업무를 지속하여 주시기 바랍니다.\n\n해군본부 인사과 · 가상 통보","인사과","inbox",r.due));
  messages.push(dischargeMessage(r.id+"-supervisor","상급자 전달 사항","전역지원서를 확인했습니다.\n\n"+comment+"\n\n— 중앙 기록국 당직 책임자","중앙 기록국 상급자","inbox",r.due+1));
 }
 try{storeDischarge({records:dischargeState.records.map(r=>due.includes(r)?{...r,done:true}:r),mail:window.MarineExtras.cleanMail([...dischargeState.mail,...messages])});notifyDischargeMail();window.MarineAudio?.play("mail");window.MarineExtras.announce($("desktop"),["본부 우편이 도착했습니다. 전역지원 심사 결과를 확인하십시오."])}catch(e){console.warn("가상 우편 저장 실패",e)}
}
function mountDischarge(root){
 const pending=dischargeState.records.find(r=>!r.done);
 const last=dischargeState.records.at(-1);
 function renderRecord(r){
  const sheet=node("article",null,"ws-discharge-paper"),header=node("header",null,"ws-discharge-head"),approval=node("div",null,"ws-discharge-approval"),stamps=[];
  header.append(node("small","해군본부 인사과"));
  ["담당","인사과장","승인권자"].forEach(label=>{const cell=node("div",null,"ws-discharge-cell"),stamp=node("span","","ws-discharge-stamp");cell.append(node("small",label),stamp);approval.append(cell);stamps.push(stamp)});
  header.append(approval);sheet.append(header,node("h1","전 역 지 원 서"),node("small","문서번호 "+r.number,"ws-discharge-number"));
  const table=node("div",null,"ws-discharge-table");for(const [label,value] of [["소속",r.dept],["계급",r.rank],["성명",r.name],["전역 희망일",r.date],["전역 사유",r.reason]]){const row=node("div",null,"ws-discharge-row");row.append(node("span",label),node("div",value));table.append(row)}
  sheet.append(table,node("p","본인은 위 사유로 전역을 희망하오니 허가하여 주시기 바랍니다.","ws-discharge-declaration"),node("p","지원자 : "+r.name+" (서명 확인)","ws-discharge-signline"),node("h3","해군본부 귀하","ws-discharge-address"));
  const status=node("p","","ws-discharge-progress"),open=button("본부 우편함 열기",()=>openApp("mail")),retry=button("새 지원서 작성",drawForm);retry.hidden=!r.done;
  const actions=node("div",null,"ws-discharge-actions");actions.append(open,retry);root.replaceChildren(sheet,status,actions);
  function syncMobileWidgets(){const b=$("marineMobileWidgets");b.hidden=!compact();if(!compact()){$("work").classList.remove("mobile-widgets-open");b.setAttribute("aria-expanded","false")}}
$("marineMobileWidgets").onclick=()=>{const on=$("work").classList.toggle("mobile-widgets-open");$("marineMobileWidgets").setAttribute("aria-expanded",String(on))};syncMobileWidgets();
function tick(){if(!root.isConnected||!sheet.isConnected)return;const current=dischargeState.records.find(x=>x.id===r.id)||r,elapsed=Math.max(0,Math.min(1,(Date.now()-r.start)/(r.due-r.start)));const states=[elapsed>=.15?"접수":"",elapsed>=.5?"검토":"",current.done?"반려":elapsed>=.8?"심사":""];stamps.forEach((stamp,i)=>{if(stamp.textContent!==states[i]){stamp.textContent=states[i];stamp.classList.remove("hit");void stamp.offsetWidth;if(states[i])stamp.classList.add("hit")}});status.textContent=current.done?"결재 완료 · 본부 우편함에 결과를 발송했습니다.":"결재 진행 중 · "+Math.max(0,Math.ceil((r.due-Date.now())/1000))+"초";retry.hidden=!current.done;if(!current.done)setTimeout(tick,500)}
  tick();
 }
 function drawForm(){
  const name=admin?(settings.name||"관리자"):"방문 해병",rank=admin?(personnelRank?.rank||"계급 미확인"):"견학 해병",dept=admin?"해군본부 중앙 기록국":"해군본부 견학 기록";
  const form=node("form",null,"ws-discharge-form"),paper=node("article",null,"ws-discharge-paper"),head=node("header",null,"ws-discharge-head"),approval=node("div",null,"ws-discharge-approval");head.append(node("small","해군본부 인사과"));for(const label of ["담당","인사과장","승인권자"]){const cell=node("div",null,"ws-discharge-cell");cell.append(node("small",label),node("span","","ws-discharge-stamp"));approval.append(cell)}head.append(approval);paper.append(head,node("h1","전 역 지 원 서"));
  const table=node("div",null,"ws-discharge-table"),date=node("input"),reason=node("textarea");date.type="date";date.required=true;reason.required=true;reason.maxLength=500;reason.placeholder="전역 사유를 작성하십시오.";date.setAttribute("aria-label","전역 희망일");reason.setAttribute("aria-label","전역 사유");
  function row(label,content){const r=node("div",null,"ws-discharge-row");r.append(node("span",label),typeof content==="string"?node("div",content):content);table.append(r)}
  row("소속",dept);row("계급",rank);row("성명",name);row("전역 희망일",date);row("전역 사유",reason);
  paper.append(table,node("p","본인은 위와 같은 사유로 전역을 희망하오니 허가하여 주시기 바랍니다.","ws-discharge-declaration"),node("p",new Date().toLocaleDateString("ko-KR"),"ws-discharge-address"));
  const signRow=node("div",null,"ws-discharge-signline"),canvas=node("canvas",null,"ws-discharge-sign"),ctx=canvas.getContext("2d");canvas.width=320;canvas.height=96;canvas.setAttribute("aria-label","가상 서명란");let signed=false,active=null;
  function point(e){const r=canvas.getBoundingClientRect();return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height]}
  if(ctx){ctx.lineWidth=2.4;ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle="#35444a";canvas.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();active=e.pointerId;canvas.setPointerCapture?.(active);ctx.beginPath();ctx.moveTo(...point(e))};canvas.onpointermove=e=>{if(active!==e.pointerId)return;ctx.lineTo(...point(e));ctx.stroke();signed=true};const end=e=>{if(active===e.pointerId)active=null};canvas.onpointerup=end;canvas.onpointercancel=end;canvas.onlostpointercapture=end}
  signRow.append(node("span","지원자 "+name),canvas,button("지우기",()=>{ctx?.clearRect(0,0,canvas.width,canvas.height);signed=false}));paper.append(signRow,node("h3","해군본부 귀하","ws-discharge-address"));
  const status=node("p","","ws-status"),submit=node("button","인사과에 제출");submit.type="submit";form.append(paper,node("small","가상 신청서 · 실제 개인정보나 실제 서명 대신 임의의 표시를 사용하세요.","ws-status"),status,submit);root.replaceChildren(form);
  form.onsubmit=e=>{e.preventDefault();if(!date.value||!reason.value.trim()){status.textContent="희망일과 사유를 입력하세요.";return}if(!signed){status.textContent="서명란에 표시를 그려 주세요.";return}if(dischargeState.records.some(r=>!r.done)){status.textContent="이미 심사 중인 신청이 있습니다.";return}submit.disabled=true;const start=Date.now(),id="discharge-"+(crypto.randomUUID?.()||start),number="HR-"+new Date(start).getFullYear()+"-"+String(start).slice(-6),r={id,number,dept,rank,name,date:date.value,reason:reason.value.trim(),start,due:start+30000+Math.floor(Math.random()*90001),reasonIndex:Math.floor(Math.random()*dischargeReasons.length),done:false};
   const sent=dischargeMessage(id+"-sent","전역지원서 · "+number,"수신: 해군본부 인사과\n문서번호: "+number+"\n소속: "+dept+"\n계급: "+rank+"\n지원자: "+name+"\n전역 희망일: "+r.date+"\n전역 사유: "+r.reason+"\n서명: 확인\n\n전역 지원을 요청합니다.",name,"sent",start);
   try{storeDischarge({records:[...dischargeState.records,r].slice(-25),mail:window.MarineExtras.cleanMail([...dischargeState.mail,sent])});notifyDischargeMail();renderRecord(r)}catch(err){status.textContent="신청서 저장 실패: "+err.message;submit.disabled=false}
  };
 }
 if(pending||last)renderRecord(pending||last);else drawForm();
}
window.addEventListener("marine:mission-completed",async e=>{if(!admin||!sync||!e.detail?.id)return;const id="mission-"+e.detail.id;if(wasMailDeleted(id)||mail.some(m=>m.id===id))return;try{await updateMail([...mail,{id,title:"임무 완료 확인서",body:"해군본부 작전행정과\n임무 완료 확인 통보\n────────────────────\n수신: "+settings.name+"\n완료 임무: "+e.detail.title+"\n처리 상태: 완료 확인\n\n귀하가 등록한 임무의 완료 처리 내역을 확인했습니다. 해당 기록은 월간 활동 보고서에 반영됩니다.\n\n작전행정과 · 자동 통보",sender:"작전행정과",date:new Date().toISOString(),read:false,star:true,box:"inbox"}])}catch(e){console.warn("임무 우편 저장 실패",e)}});

let meritQueue=Promise.resolve(),meritSeen=new Set(),meritTimer=null;
function showMeritNotice(points,reason){
 const desk=$("desktop");desk.querySelector(".ws-merit-notice")?.remove();clearTimeout(meritTimer);
 const box=node("div",null,"ws-merit-notice"),head=node("div","MARINE OS · 인사과","ws-merit-head"),body=node("div",null,"ws-merit-body"),badge=icon("card"),copy=node("div",null,"ws-merit-copy");
 box.setAttribute("role","status");copy.append(node("strong","공적 점수 획득"),node("small",reason));body.append(badge,copy,node("strong","+"+points+" P","ws-merit-points"));box.append(head,body);
 if(personnelRank){const total=Number(personnelRank.merit_points)||0,threshold=Number(personnelRank.promotion_threshold)||0,progress=node("div",null,"ws-merit-progress"),bar=node("i"),label=node("small",total+" / "+threshold+" P");bar.style.width=Math.min(100,threshold?total/threshold*100:0)+"%";progress.append(bar);box.append(label,progress)}
 desk.append(box);meritTimer=setTimeout(()=>{box.classList.add("ws-merit-away");setTimeout(()=>box.remove(),250)},4500);
}
async function receiveReward(event){
 if(!admin||!ready||!event||typeof event.postId!=="string"||!event.savedAt)return;
 const points=Number(event.points),isNew=event.isNew===true;if(points!==(isNew?10:2))return;
 const id="reward-"+event.postId+"-"+event.savedAt;if(meritSeen.has(id)||wasMailDeleted(id)||mail.some(m=>m.id===id))return;
 await authenticate();
 const rank=check(await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle());
 if(rank){personnelRank=rank;refreshDrawer()}
 meritSeen.add(id);const reason=isNew?"신규 보고서 작성":"보고서 수정";showMeritNotice(points,reason);
 if(sync){const messages=[{id,title:reason+" 확인서",body:"「"+cleanText(event.title,300)+"」 공적 등록을 확인했습니다. "+points+"P 지급.",sender:"기록국",date:new Date().toISOString(),read:false,star:false,box:"inbox"}];
  if(rank&&Number(rank.promotion_threshold)>0&&Number(rank.merit_points)>=Number(rank.promotion_threshold)){const key="promotion-ready-"+rank.rank;if(!wasMailDeleted(key)&&!mail.some(m=>m.id===key))messages.push({id:key,title:"진급 심사 대상자 안내",body:"진급 기준을 충족했습니다. 인사기록에서 심사를 신청하세요.",sender:"인사과",date:new Date().toISOString(),read:false,star:true,box:"inbox"})}
  try{await updateMail([...mail,...messages])}catch(e){console.warn("공적 우편 저장 실패",e)}
 }
 const activity=MarineWindows.get("stats");if(activity)mountActivity(activity.content);
}
window.MarineRewardConfirmed=event=>{meritQueue=meritQueue.catch(()=>{}).then(()=>receiveReward(event)).catch(e=>console.warn("공적 알림 실패",e));return meritQueue};
function pendingRewards(){if(!admin)return;try{const key="marine-pending-reward-v1",raw=JSON.parse(sessionStorage.getItem(key)||"[]");sessionStorage.removeItem(key);if(Array.isArray(raw))for(const e of raw.slice(-20))window.MarineRewardConfirmed(e)}catch{}}
async function loadData(){
 loadError="";
 try{
  const bs=check(await client.from("books").select("slug,name,sort_order,parent_slug,archive_deleted_at").order("sort_order"))||[];
  const ps=check(await client.from("posts").select("id,title,book_key,is_public,created_at,sort_order,island_key,archive_deleted_at").order("created_at",{ascending:false}))||[];
  books=bs.filter(b=>!b.archive_deleted_at);posts=ps.filter(p=>!p.archive_deleted_at);
  trashedBooks=admin?bs.filter(b=>b.archive_deleted_at):[];trashedPosts=admin?ps.filter(p=>p.archive_deleted_at):[];
  newsMeta=new Map();try{const ids=posts.filter(p=>p.is_public===true||admin).map(p=>p.id);if(ids.length){for(let i=0;i<ids.length;i+=100){const meta=check(await client.from("marine_news_article_v1").select("post_id,summary,cover_name").in("post_id",ids.slice(i,i+100)));for(const r of meta||[])newsMeta.set(String(r.post_id),r)}}}catch(e){console.warn("신문 정보 조회 실패",e)}
  if(admin&&trashedPosts.length){const purge=await client.from("posts").select("id,archive_purge_started_at").in("id",trashedPosts.map(p=>p.id));if(!purge.error){for(const r of purge.data||[]){const post=trashedPosts.find(p=>p.id===r.id);if(post)post.archive_purge_started_at=r.archive_purge_started_at}}}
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
 if(!admin||!item||item.kind==="folder"&&isNewsRoot(item.id))return false;
 if(target&&!books.some(b=>b.slug===target))return false;
 return item.kind==="folder"?books.some(b=>b.slug===item.id&&((b.parent_slug||"")!==target))&&!descendants(item.id).has(target):item.kind==="document"&&!!target&&posts.some(p=>String(p.id)===item.id&&p.book_key!==target);
}
async function archiveAction(item,action,value=null){
 if(!admin||archiveBusy)return false;if(item.kind==="folder"&&isNewsRoot(item.id)&&["trash","purge","delete","move","rename"].includes(action)){alert("보안기사 편집실은 보호된 폴더입니다.");return false}if(loadError){alert("기록 조회 오류: "+loadError);return false}
 archiveBusy=true;let saved=false;
 try{await authenticate();check(await client.rpc("marine_archive_action",{p_kind:item.kind,p_id:item.id,p_action:action,p_value:value}));saved=true;window.MarineAudio?.play(({move:"moveFile",trash:"trash",restore:"restoreFile"})[action]||"save");
  if(sameItem(cutItem,item)&&(action==="move"||action==="trash"))cutItem=null;
  await refreshArchive();return true;
 }catch(e){window.MarineAudio?.play("error");alert((saved?"저장은 완료되었으나 새로고침 실패: ":"작업 실패: ")+e.message);return saved}
 finally{archiveBusy=false}
}
function moveTo(item,target){if(!canMove(item,target)){alert("이 위치로 이동할 수 없습니다.");return}return archiveAction(item,"move",target||null)}
function markCut(item){if(item?.kind==="folder"&&isNewsRoot(item.id))return;cutItem=item;window.dispatchEvent(new Event("marine:records-refreshed"))}
function pasteAt(target){if(cutItem)return moveTo(cutItem,target);alert("잘라낸 항목이 없습니다.")}
function archiveMenu(x,y,item,target){
 if(!admin)return;
 clearContext();const r=$("work").getBoundingClientRect(),m=node("div",null,"ws-context");contextMenu=m;
 const add=(label,fn,disabled=false)=>{const b=button(label,()=>{clearContext();fn()});b.disabled=disabled;m.append(b)};
 if(item){
  add("열기",()=>openApp((item.kind==="folder"?"book:":"post:")+item.id));
  const protectedFolder=item.kind==="folder"&&isNewsRoot(item.id);
  if(!protectedFolder){add("이름 변경",()=>{const name=prompt("새 이름",item.label);if(name&&name.trim()!==item.label)archiveAction(item,"rename",name.trim())});
  add("잘라내기  Ctrl+X",()=>markCut(item));
  add("이동할 폴더 선택…",()=>chooseDestination(item));}
  if(item.kind==="document"){const p=posts.find(p=>String(p.id)===item.id);if(p)add(p.is_public?"비공개로 전환":"공개로 전환",()=>{if(p.is_public||confirm("이 문서의 본문을 공개할까요?"))archiveAction(item,"visibility",String(!p.is_public))})}
  if(!protectedFolder)add("휴지통으로 이동",()=>trashItem(item));
 }
 add("붙여넣기  Ctrl+V",()=>pasteAt(target),!canMove(cutItem,target));
 $("work").append(m);m.style.left=Math.max(0,Math.min(x-r.left,r.width-m.offsetWidth))+"px";m.style.top=Math.max(0,Math.min(y-r.top,r.height-m.offsetHeight))+"px";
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
 tile.draggable=!(item.kind==="folder"&&isNewsRoot(item.id));tile.classList.toggle("archive-cut",sameItem(item,cutItem));
 const original=tile.onclick;tile.onclick=e=>{select(item);original(e)};
 tile.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();select(item);tile.focus();archiveMenu(e.clientX,e.clientY,item,item.kind==="folder"?item.id:target)};
 tile.ondragstart=e=>{if(item.kind==="folder"&&isNewsRoot(item.id)){e.preventDefault();return}archiveDrag=item;e.dataTransfer.setData("text/x-marine-archive",JSON.stringify(item));e.dataTransfer.effectAllowed="move"};
 tile.ondragend=()=>{archiveDrag=null;document.querySelectorAll(".archive-over").forEach(e=>e.classList.remove("archive-over"))};
 if(item.kind==="folder")wireDrop(tile,item.id);
}
function legacyEmblemSvg(){return '<svg viewBox="0 0 36 24" shape-rendering="crispEdges" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" d="M8 3h2v1h-2zM26 3h2v1h-2zM6 4h6v1h-6zM24 4h6v1h-6zM5 5h8v1h-8zM23 5h8v1h-8zM3 6h12v1h-12zM21 6h12v1h-12zM2 7h14v1h-14zM20 7h13v1h-13zM3 8h5v1h-5zM10 8h7v1h-7zM19 8h7v1h-7zM28 8h4v1h-4zM4 9h2v1h-2zM11 9h6v1h-6zM19 9h5v1h-5zM30 9h1v1h-1zM13 10h4v1h-4zM19 10h4v1h-4zM14 11h8v1h-8zM15 12h6v1h-6zM15 13h6v1h-6zM16 14h4v1h-4zM12 15h2v1h-2zM16 15h4v1h-4zM22 15h2v1h-2zM12 16h3v1h-3zM16 16h4v1h-4zM21 16h3v1h-3zM13 17h10v1h-10zM14 18h8v1h-8zM15 19h6v1h-6zM16 20h4v1h-4zM17 21h2v1h-2z"/></svg>'}
function emblemSvg(style=settings.emblemStyle){
 const b='<path d="M16 43H24V39H32V35H44V39H52V43H60V51H64V60H55V55H47V50H39V46H31V51H16Z"/><path d="M124 43H116V39H108V35H96V39H88V43H80V51H76V60H85V55H93V50H101V46H109V51H124Z"/><path d="M64 60H76V73H70V82H64V73Z"/><path d="M52 72H60V78H80V72H88V80H82V86H58V80H52Z"/>';
 const f='<path d="M65 17H75V28H65Z"/><path d="M31 29H48V34H58V40H64V49H54V43H44V38H31ZM109 29H92V34H82V40H76V49H86V43H96V38H109Z"/><path d="M64 42H76V74H84V67H92V78H84V85H76V91H64V85H56V78H48V67H56V74H64Z"/><path d="M58 53H82V59H58Z"/>';
 const g='<path d="M35 29H61V34H75V42H86V55H76V47H62V40H35ZM165 29H139V34H125V42H114V55H124V47H138V40H165Z"/><path d="M94 51H106V74H94Z"/><path d="M87 73H113V79H106V86H94V79H87Z"/><text x="100" y="109" text-anchor="middle" font-family="Pixel Operator Boot,monospace" font-weight="bold" font-size="20" letter-spacing="5">MARINE</text>';
 if(style==="legacy")return legacyEmblemSvg();
 return '<svg viewBox="'+(style==="G"?"0 0 200 145":"0 0 140 110")+'" shape-rendering="crispEdges" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><g fill="currentColor">'+(style==="F"?f:style==="G"?g:b)+'</g></svg>';
}
function emblemContent(root,value=settings.emblemImage,style=settings.emblemStyle){
 root.replaceChildren();if(style==="custom"&&value){const img=node("img");img.src=value;img.alt="";root.append(img)}else root.innerHTML=emblemSvg(style);
}
async function emblemUpload(file){
 if(!file||file.type!=="image/png"||file.size>5*1024*1024)throw Error("5MB 이하 PNG 이미지를 선택하세요.");
 const image=await createImageBitmap(file);try{const canvas=node("canvas"),ratio=Math.min(1,192/Math.max(image.width,image.height));canvas.width=Math.max(1,Math.round(image.width*ratio));canvas.height=Math.max(1,Math.round(image.height*ratio));const ctx=canvas.getContext("2d");ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0,canvas.width,canvas.height);const png=canvas.toDataURL("image/png");if(png.length>=180000)throw Error("이미지가 너무 복잡합니다. 더 작은 PNG를 선택하세요.");return png}finally{image.close()}
}
function renderEmblem(){
 const mark=$("work-mark");if(!mark)return;
 mark.hidden=!settings.showEmblem;
 emblemContent(mark);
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
 resume:'<path d="M6 3H23L28 8V30H6Z" fill="#e7e5d6" stroke="#355863" stroke-width="2"/><path d="M23 3V9H28M10 22H24M10 26H24" stroke="#718f8c" fill="none" stroke-width="2"/><path d="M10 9H17V17H10Z" fill="#88a39c"/><path d="M19 11H24M19 15H24" stroke="#718f8c" stroke-width="2"/>',
 printer:'<path d="M9 2H25V15H9Z" fill="#e6e1cb" stroke="#34515a" stroke-width="2"/><path d="M12 5H22M12 8H22" stroke="#829994"/><path d="M3 13H29V25H3Z" fill="#99afaa" stroke="#34515a" stroke-width="2"/><path d="M6 17H9V20H6Z" fill="#d4bb78"/><path d="M8 23H24V31H8Z" fill="#e6e1cb" stroke="#34515a" stroke-width="2"/><path d="M11 26H21M11 28H21" stroke="#819994"/>',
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
function desc(id){if(id.startsWith("book:")){const b=books.find(b=>b.slug===id.slice(5));return b?[id,isNewsRoot(b.slug)?"보안기사":b.name,isNewsRoot(b.slug)?"printer":"folder"]:null}if(FRAMES[id])return[id,FRAMES[id][0],id];return fixed.find(x=>x[0]===id)}
function topBooks(){return books.filter(b=>!b.parent_slug)}
function items(){return [...fixed.filter(x=>!["read","terminal","profile","summon"].includes(x[0])&&(admin||x[0]!=="settings")),...books.filter(b=>!isNewsRoot(b.slug)&&(topBooks().includes(b)||settings.shortcuts.includes(b.slug))).map(b=>["book:"+b.slug,b.name,"folder"])]}
function gridCols(){const widths=getComputedStyle($("work-grid")).gridTemplateColumns;return widths.split(" ").filter(x=>x.endsWith("px")).length||2}
function gridRows(){return Math.max(3,Math.floor(($("work-grid").clientHeight-10)/95))||4}
function placeItems(){
 const grid=$("work-grid");
 if(compact()){for(const b of grid.children){b.style.gridColumn="";b.style.gridRow="";b.draggable=false}return}
 const cols=Math.max(1,gridCols()),rows=gridRows(),used=new Set();
 for(const b of grid.children){
  b.draggable=admin;let slot=settings.positions[b.dataset.app];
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
  b.append(icon(kind),node("span",title));if(id==="mail"){const count=visibleMail().filter(m=>m.box==="inbox"&&!m.read).length;if(count)b.append(node("b",String(count),"mx-mail-badge"))}b.onclick=e=>{selectIcon(id);if(id==="summon"){if(e.detail<2)openApp(id);return}if(compact()||matchMedia("(pointer: coarse)").matches)openApp(id)};
  b.ondblclick=()=>{if(id!=="summon")openApp(id)};b.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();openApp(id)}};
  b.ondragstart=e=>{if(!admin){e.preventDefault();return}dragged=id;b.classList.add("dragging");e.dataTransfer.setData("text/plain",id);e.dataTransfer.effectAllowed="move"};
  b.ondragend=()=>{dragged="";b.classList.remove("dragging");document.querySelectorAll(".ws-trash-over").forEach(x=>x.classList.remove("ws-trash-over"))};
  if(id==="trash")wireTrashDrop(b);
  b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();showContext(e.clientX,e.clientY,id)};
  grid.append(b);
 }
 placeItems();selectIcon(selectedIcon);
}
function dropIcon(e){
 if(!admin||!dragged||compact())return;e.preventDefault();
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
 if(admin&&id?.startsWith("book:")){const b=books.find(x=>x.slug===id.slice(5));if(b){archiveMenu(x,y,{kind:"folder",id:b.slug,label:b.name},b.slug);return}}
 clearContext();const r=$("work").getBoundingClientRect(),m=node("div",null,"ws-context");contextMenu=m;
 if(id)m.append(button("열기",()=>{openApp(id);clearContext()}));
 if(admin){m.append(button("새 폴더",()=>{openApp("newfolder");clearContext()}),button("아이콘 자동 정렬",()=>{settings.positions={};placeItems();savePublic().catch(e=>alert(e.message));clearContext()}));}
 if(admin)m.append(button("환경 설정",()=>{openApp("settings");clearContext()}));
 if(!m.children.length){clearContext();return}
 $("work").append(m);m.style.left=Math.max(0,Math.min(x-r.left,r.width-m.offsetWidth))+"px";m.style.top=Math.max(0,Math.min(y-r.top,r.height-m.offsetHeight))+"px";
}
function securityNewsBooks(){
 const normalized=x=>String(x||"").toLowerCase().replace(/[\s_-]+/g,"");
 const names=new Set(["보안뉴스","보안기사","보안소식","정보보안뉴스","정보보안소식","securitynews","securityarticles","cybersecuritynews"]);
 return books.filter(b=>names.has(normalized(b.name))||names.has(normalized(b.slug)));
}
function newsBooks(){const allowed=securityNewsBooks(),selected=allowed.filter(b=>b.slug===settings.newsFolder);return selected.length?selected:allowed}
function isNewsRoot(id){return securityNewsBooks().some(b=>b.slug===id)}
function newsFolderIds(){const ids=new Set(newsBooks().map(b=>b.slug));for(let i=0;i<books.length;i++){let changed=false;for(const b of books)if(ids.has(b.parent_slug)&&!ids.has(b.slug)){ids.add(b.slug);changed=true}if(!changed)break}return ids}
function newsPosts(){const ids=newsFolderIds();return posts.filter(p=>p.is_public===true&&ids.has(p.book_key)).map(p=>({...p,news:newsMeta.get(String(p.id))||null}))}
async function newsCover(p){const name=p.news?.cover_name;if(!name)return "";try{return await window.ReportFiles?.coverUrl(client,p.id,name)||""}catch{return ""}}
function widget(title,open){
 const w=node("section",null,"ws-widget"),head=node("div",title,"ws-widget-head"),body=node("div",null,"ws-widget-body");
 head.append(button("–",()=>w.hidden=true),button("□",open));w.append(head,body);return {w,body}
}
const memoVisibilityBusy=new Set();
async function setMemoVisibility(id,hidden){
 if(!admin)throw Error("관리자 전용 기능입니다.");
 const personal=id.startsWith("private:"),rawId=id.slice(id.indexOf(":")+1);
 if(personal&&!sync)throw Error("비공개 메모 저장 설정이 필요합니다.");
 const n=(personal?privateNotes:settings.notes).find(n=>n.id===rawId);
 if(!n||memoVisibilityBusy.has(id))return false;
 const previous=!!n.desktopHidden;if(previous===hidden)return true;
 memoVisibilityBusy.add(id);n.desktopHidden=hidden;
 try{await (personal?savePrivate():savePublic());renderDesktopMemos();MarineWindows.get("notes")?.content?._marineRefreshMemoVisibility?.();return true}
 catch(e){n.desktopHidden=previous;renderDesktopMemos();MarineWindows.get("notes")?.content?._marineRefreshMemoVisibility?.();throw e}
 finally{memoVisibilityBusy.delete(id)}
}
function renderDesktopMemos(){
 if(!window.MarineExtras)return;
 const publicMemos=settings.notes.filter(n=>!n.desktopHidden).map(n=>({...n,id:"public:"+n.id}));
 const personal=admin&&sync?privateNotes.filter(n=>!n.desktopHidden).map(n=>({...n,id:"private:"+n.id,private:true})):[];
 window.MarineExtras.memos($("work"),[...publicMemos,...personal],admin,()=>openApp("notes"),async (id,x,y,w,h)=>{
  const isPrivate=id.startsWith("private:"),rawId=id.slice(id.indexOf(":")+1);if(isPrivate&&(!admin||!sync))return;
  const n=(isPrivate?privateNotes:settings.notes).find(n=>n.id===rawId);if(!n)return;const old=[n.x,n.y,n.w,n.h];n.x=x;n.y=y;if(Number.isFinite(w))n.w=w;if(Number.isFinite(h))n.h=h;
  try{await (isPrivate?savePrivate():savePublic())}catch(e){[n.x,n.y,n.w,n.h]=old;throw e}
 },(id,value)=>{
  if(!admin)return;
  const personal=id.startsWith("private:"),rawId=id.slice(id.indexOf(":")+1);
  if(personal&&!sync)return;
  const n=(personal?privateNotes:settings.notes).find(n=>n.id===rawId);if(!n)return;
  n.text=cleanText(value,1000);
  const app=MarineWindows.get("notes");
  if(app)for(const input of app.content.querySelectorAll("[data-memo-id]"))if(input.dataset.memoId===id)input.value=n.text;
 },async id=>{
  if(!admin)throw Error("관리자 전용 기능입니다.");
  const personal=id.startsWith("private:"),rawId=id.slice(id.indexOf(":")+1);
  if(personal&&!sync)throw Error("관리자 전용 저장 설정이 필요합니다.");
  if(!(personal?privateNotes:settings.notes).some(n=>n.id===rawId))return;
  return personal?savePrivate():savePublic();
 },id=>setMemoVisibility(id,true));
}
function widgets(){
 renderEmblem();
 const root=$("work-widgets");root.replaceChildren();
 const calendar=node("section",null,"ws-widget ws-calendar-widget"),calendarHead=node("div","업무 달력","ws-widget-head"),calendarBody=node("div",null,"ws-widget-body");
 calendarHead.append(button("□",()=>openApp("calendar")));calendar.append(calendarHead,calendarBody);mountCalendar(calendarBody,true);root.append(calendar);
 if(admin){calendarHead.prepend(button("+ 메모",()=>openApp("notes"),"ws-add-memo"))}
 renderDesktopMemos();
 if(settings.showNews){
  const w=node("section",null,"ws-widget ws-news-widget"),head=node("div","보안 뉴스","ws-widget-head"),body=node("div",null,"ws-widget-body");
  const latest=newsPosts().sort((a,b)=>(Date.parse(b.created_at)||0)-(Date.parse(a.created_at)||0)||String(b.id).localeCompare(String(a.id)))[0];
  if(latest){
   const item=node("div",null,"ws-news-latest"),summary=String(latest.news?.summary||"").replace(/\s+/g," ").trim(),chars=Array.from(summary),excerpt=chars.length>110?chars.slice(0,110).join("")+"…":summary;
   const headline=node("div",null,"ws-news-latest-headline");headline.append(node("span",latest.title,"ws-news-latest-title"),node("span",newsWidgetDate(latest.created_at),"ws-news-latest-date"));item.append(headline,node("p",excerpt||"등록된 요약문 없음","ws-news-latest-summary"));body.append(item)
  }
  else body.append(node("p","등록된 보안 뉴스가 없습니다.","ws-status"));
  body.append(button("뉴스 보러가기 →",()=>openApp("news"),"ws-news-link"));w.append(head,body);root.append(w);
 }

}
const HANDLE_KEY="marine-secret-handle-v1";
const clamp01=v=>Math.max(0,Math.min(1,v));
let summonHatch=null,handlePosition=null,handleDrag=false,handlePlacing=false;
try{localStorage.removeItem(HANDLE_KEY)}catch{} // The hidden handle must be rediscovered on every visit.
function lever(){return node("span",null,"ws-pixel-lever")}
function positionSummonHatch(){
 const work=$("work"),shell=summonHatch;if(!handlePosition||!shell?.isConnected||!work.clientWidth||!work.clientHeight)return;
 const w=shell.offsetWidth,h=shell.offsetHeight;
 const x=Math.max(0,Math.min(Math.max(0,work.clientWidth-w),handlePosition.x*work.clientWidth-w/2));
 const y=Math.max(0,Math.min(Math.max(0,work.clientHeight-h),handlePosition.y*work.clientHeight-h/2));
 shell.style.left=x+"px";shell.style.top=y+"px";
 shell.dataset.openSide=x>=w?"left":"right";
}
function endHandlePlacement(){handlePlacing=false;$("work").classList.remove("ws-handle-placing")}
function startHandlePlacement(){clearContext();handlePlacing=true;$("work").classList.add("ws-handle-placing")}
function installHandle(e){
 const work=$("work"),r=work.getBoundingClientRect();if(!r.width||!r.height)return;
 handlePosition={x:clamp01((e.clientX-r.left)/r.width),y:clamp01((e.clientY-r.top)/r.height)};
 summonHatch?.remove();summonHatch=null;endHandlePlacement();mountSummonHatch();
}
function removeHandle(){summonHatch?.remove();summonHatch=null;handlePosition=null;handleDrag=false;$("work").classList.remove("ws-handle-dragging");try{localStorage.removeItem(HANDLE_KEY)}catch{};clearContext();endHandlePlacement()}
window.addEventListener("pageshow",e=>{if(e.persisted)removeHandle()});
function handleSearchResult(root){
 const card=node("div",null,"ws-result ws-handle-result"),name=node("h3","손잡이"),part=button("",()=>{MarineWindows.minimize("internet");startHandlePlacement()},"ws-handle-pickup");
 part.append(lever());part.draggable=true;part.setAttribute("aria-label","손잡이 설치");part.title="바탕화면으로 드래그";
 part.ondragstart=e=>{handleDrag=true;e.dataTransfer.effectAllowed="copy";e.dataTransfer.setData("application/x-marine-handle","lever");e.dataTransfer.setData("text/plain","손잡이");$("work").classList.add("ws-handle-dragging")};
 part.ondragend=()=>{handleDrag=false;$("work").classList.remove("ws-handle-dragging")};
 card.append(name,part,node("p","바탕화면으로 드래그하거나 손잡이를 눌러 배치하세요."));root.replaceChildren(card);
}
function canPlaceHandle(e){return !e.target.closest?.(".mw-window")&&!e.target.closest?.("#work-menu,.ws-context")}
const handleWork=$("work");
handleWork.addEventListener("dragover",e=>{if(handleDrag&&canPlaceHandle(e)){e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect="copy"}},true);
handleWork.addEventListener("drop",e=>{if(handleDrag&&canPlaceHandle(e)){e.preventDefault();e.stopPropagation();handleDrag=false;handleWork.classList.remove("ws-handle-dragging");installHandle(e)}},true);
handleWork.addEventListener("click",e=>{if(handlePlacing&&canPlaceHandle(e)){e.preventDefault();e.stopPropagation();installHandle(e)}},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&handlePlacing)endHandlePlacement()});
function mountSummonHatch(){
 if(!handlePosition)return null;
 if(summonHatch?.isConnected){positionSummonHatch();return summonHatch}
 const shell=node("aside",null,"ws-summon-hatch"),cavity=node("div",null,"ws-hatch-cavity"),door=button("",()=>{},"ws-hatch-door"),knob=lever(),panel=node("span",null,"ws-hatch-door-panel"),call=button("",()=>{},"ws-hatch-call"),lamp=node("span",null,"ws-hatch-lamp");
 knob.classList.add("ws-hatch-handle");call.setAttribute("aria-label","대장님 호출");call.title="대장님 호출";door.title="옆으로 밀어서 열기";door.setAttribute("aria-label","통신함 문 열기");shell.setAttribute("aria-label","숨겨진 통신함");door.append(panel,knob);cavity.append(lamp,call);shell.append(cavity,door);$("work").append(shell);summonHatch=shell;
 let opened=false,gesture=null;
 const direction=()=>shell.dataset.openSide==="right"?1:-1;
 function setOpen(value){const wasOpen=opened;opened=!!value;if(wasOpen!==opened)window.MarineAudio?.play("door");if(wasOpen&&!opened){shell.classList.add("is-closing");setTimeout(()=>shell.classList.remove("is-closing"),300)}else if(opened)shell.classList.remove("is-closing");shell.classList.toggle("is-open",opened);door.style.removeProperty("--hatch-slide");door.setAttribute("aria-expanded",String(opened));door.setAttribute("aria-label",opened?"통신함 문 닫기":"통신함 문 열기");door.title=opened?"드래그해서 닫기":"드래그해서 열기";call.disabled=!opened;call.tabIndex=opened?0:-1;cavity.setAttribute("aria-hidden",String(!opened))}
 function reset(){gesture=null;shell.classList.remove("is-dragging");door.style.removeProperty("--hatch-slide")}
 door.addEventListener("pointerdown",e=>{if(e.button!==0)return;const width=door.offsetWidth||44;gesture={id:e.pointerId,x:e.clientX,width,base:opened?width:0,moved:false};try{door.setPointerCapture(e.pointerId)}catch{}});
 door.addEventListener("pointermove",e=>{if(!gesture||e.pointerId!==gesture.id)return;const dx=e.clientX-gesture.x;if(Math.abs(dx)>4)gesture.moved=true;if(gesture.moved){shell.classList.add("is-dragging");door.style.setProperty("--hatch-slide",(direction()*Math.max(0,Math.min(gesture.width,gesture.base+dx*direction())))+"px");e.preventDefault()}});
 door.addEventListener("pointerup",e=>{if(!gesture||e.pointerId!==gesture.id)return;const g=gesture,dx=e.clientX-g.x;reset();if(g.moved)setOpen(g.base+dx*direction() > g.width/2);else setOpen(opened)});
 door.addEventListener("pointercancel",()=>{reset();setOpen(opened)});
 door.onclick=e=>{e.preventDefault()};
 door.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();setOpen(false)}};
 door.addEventListener("lostpointercapture",()=>{if(gesture){reset();setOpen(opened)}});
 shell.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();clearContext();const m=node("div",null,"ws-context"),r=$("work").getBoundingClientRect();contextMenu=m;m.append(button("손잡이 이동",()=>{setOpen(false);startHandlePlacement()}),button("손잡이 제거",removeHandle));$("work").append(m);m.style.left=Math.max(0,Math.min(e.clientX-r.left,r.width-m.offsetWidth))+"px";m.style.top=Math.max(0,Math.min(e.clientY-r.top,r.height-m.offsetHeight))+"px"};
 call.onclick=()=>{if(!opened)return;openApp("summon");shell.classList.remove("is-calling");void shell.offsetWidth;shell.classList.add("is-calling");setTimeout(()=>shell.classList.remove("is-calling"),500)};
 positionSummonHatch();setOpen(false);return shell;
}
function buildMenu(){
 const menu=$("work-menu");menu.replaceChildren();
 for(const [id,title,k] of fixed.filter(x=>!["summon","profile"].includes(x[0])&&(admin||x[0]!=="settings"))){const b=button("",()=>{menu.hidden=true;$("startMenu").setAttribute("aria-expanded","false");openApp(id)});b.append(icon(k,true),node("span",title));menu.append(b)}
 if(admin)for(const id of Object.keys(FRAMES)){const b=button("",()=>{menu.hidden=true;openApp(id)});b.append(icon(id,true),node("span",FRAMES[id][0]));menu.append(b)}
 if(admin)menu.append(button("새 폴더",()=>{menu.hidden=true;openApp("newfolder")}));
 menu.append(button("앱 설치",()=>{menu.hidden=true;window.MarinePWA?.install()}));
 menu.append(button("재부팅",()=>location.reload()));
}
function openApp(id){
 if(!ready)return;
 if(id==="login"&&admin)return;
 if((id==="settings"||id==="news-editor")&&!admin)return;
 if(id==="profile")return;
 if(id==="summon"){window.MarinePets?.summon();return}
 const scopedWrite=id.startsWith("write:"),scopedFolder=id.startsWith("newfolder:"), editDoc=id.startsWith("edit:");
 if((FRAMES[id]||scopedWrite||scopedFolder||editDoc||id==="newfolder")&&!admin)return;
 const folder=(scopedWrite||scopedFolder)?id.slice(id.indexOf(":")+1):"";
 if((scopedWrite||scopedFolder)&&!books.some(b=>b.slug===folder))return;
 let config={id,title:desc(id)?.[1]||"MARINE OS",width:650,height:490};
 if(id==="login"){Object.assign(config,{title:"관리자 로그인",width:390,height:330,mount:mountLogin});}
 else if(editDoc){const post=posts.find(p=>String(p.id)===id.slice(5));if(!post)return;config.title="문서 수정 · "+post.title;config.url="/blog/write/?id="+encodeURIComponent(post.id)}
 else if(scopedWrite){config.title="문서 작성 · "+books.find(b=>b.slug===folder).name;config.url="/blog/write/?folder="+encodeURIComponent(folder)}
 else if(FRAMES[id])config.url=FRAMES[id][1];
 else if(id==="read"||id.startsWith("book:")||id==="allfiles"){
  const slug=id.startsWith("book:")?id.slice(5):"";
  config.title=id==="allfiles"?"전체 문서":id==="read"?"중앙 기록보관소":desc(id)?.[1]||"폴더";
  config.width=720;config.height=510;config.mount=root=>mountExplorer(root,slug,id==="allfiles");
 }else if(id.startsWith("post:")){
  const post=posts.find(p=>String(p.id)===id.slice(5));
  if(!post)return;
  if(!admin&&!post.is_public){window.MarineAudio?.play("denied");return openAccessWarning(post)}
  config.title=post.title+" · 기록 열람";config.width=780;config.height=670;config.mount=root=>mountDocument(root,id.slice(5));
 }else if(id==="news-editor"){Object.assign(config,{title:"보안기사 · 지면 편집실",width:920,height:690,mount:mountNewsEditor});
 }else if(id==="news"){config.title="WORLD ECONOMY NEWS";config.width=710;config.height=720;config.mount=mountNews;
 }else if(id==="profile-edit"&&admin){Object.assign(config,{title:"인사기록 관리",width:380,height:400,mount:root=>mountProfile(root)})}
 else if(id==="resume"){Object.assign(config,{title:"이력서",width:560,height:570,mount:mountResume})}
 else if(id==="calendar"){Object.assign(config,{width:470,height:640,mount:root=>mountCalendar(root,false)})}
 else if(id==="notes"){Object.assign(config,{width:430,height:590,mount:mountNotes})}
 else if(id==="internet"){Object.assign(config,{width:570,height:630,mount:mountInternet})}
 else if(id==="trash"){Object.assign(config,{width:440,height:540,mount:mountTrash})}
 else if(id.startsWith("egg:")){const idx=Number(id.slice(4));if(!eggFiles[idx])return;Object.assign(config,{title:eggFiles[idx][0],width:410,height:280,mount:root=>mountEgg(root,idx)})}
 else if(id==="mail"){window.MarinePWA?.clearBadge();Object.assign(config,{width:850,height:570,mount:root=>window.MarineExtras.mailbox(root,{get:visibleMail,save:saveVisibleMail,remove:deleteVisibleMail,sync:true,allowLeave:admin&&sync,localOnly:!admin||!sync})});}
 else if(id==="discharge"){Object.assign(config,{title:"전역지원서",width:650,height:740,mount:mountDischarge})}
 else if(id==="stats"){config.mount=mountActivity;}
 else if(id==="terminal"){config.mount=root=>window.MarineExtras.terminal(root,keywordDirectory,eggAction,terminalIdentity);}
 else if(id==="settings"){config.mount=mountSettings}
 else if(id==="newfolder"||scopedFolder){Object.assign(config,{title:"새 폴더",width:450,height:350,mount:root=>mountNewFolder(root,folder)})}
 else return;
 config.taskIcon=icon(id==="login"?"lock":scopedWrite||editDoc||id==="write"?"write":scopedFolder||id==="newfolder"?"folder":id.startsWith("post:")?"doc":id==="allfiles"?"folder":id==="news-editor"?"printer":desc(id)?.[2]||"doc",true);
 if(id==="read"||id==="terminal"){config.pinnedTask=$(id==="read"?"archiveButton":"terminalButton");config.onPinnedClose=()=>openApp(id)}
 if(compact()){$("work").classList.remove("mobile-widgets-open");$("marineMobileWidgets").setAttribute("aria-expanded","false")}
 const app=MarineWindows.open(config);openIds.add(id);
 if(compact()&&id!=="profile"&&!app.maximized)MarineWindows.maximize(id);
 return app;
}
function renderAccessWarning(root,post,closeId="access-denied"){
 const warn=node("section",null,"ws-403"),head=node("div",null,"ws-403-top"),copy=node("div",null,"ws-403-copy"),foot=node("div",null,"ws-403-foot");
 warn.setAttribute("role","alert");
 head.append(icon("warning"),node("div","403 / ACCESS DENIED","ws-403-code"));
 copy.append(node("h2","열람 권한이 없습니다."),node("p","해당 문서는 비공개 기록입니다. 관리자만 열람할 수 있습니다."));
 if(post?.title)copy.append(node("p",post.title,"ws-403-document"));
 foot.append(button("확인",()=>MarineWindows.close(closeId)));
 warn.append(head,copy,foot);root.replaceChildren(warn);
}
function openAccessWarning(post){
 const id="access-denied",existing=MarineWindows.get(id);
 if(existing){renderAccessWarning(existing.content,post);MarineWindows.restore(id);return existing}
 const app=MarineWindows.open({id,title:"보안 경고",width:430,height:300,taskIcon:icon("warning",true),mount:root=>renderAccessWarning(root,post)});
 openIds.add(id);
 requestAnimationFrame(()=>{if(!app.window.isConnected)return;const work=$("work");app.window.style.left=Math.max(0,(work.clientWidth-app.window.offsetWidth)/2)+"px";app.window.style.top=Math.max(0,(work.clientHeight-app.window.offsetHeight)/2)+"px";});
 return app;
}
async function fetchContent(post,target,valid=()=>true){
 try{
  if(admin)await authenticate();
  else{const visible=check(await client.from("posts").select("id").eq("id",post.id).eq("is_public",true).maybeSingle());if(!visible){if(valid()){const host=target.closest(".mw-content")||target;renderAccessWarning(host,post,"post:"+post.id)}return}}
  const row=check(await client.from("post_contents").select("content").eq("post_id",post.id).maybeSingle());if(!valid())return;
  if(!row){if(!admin){const host=target.closest(".mw-content")||target;renderAccessWarning(host,post,"post:"+post.id)}else target.textContent="열람할 수 없습니다.";return}
  if(window.marked&&window.DOMPurify)target.innerHTML=DOMPurify.sanitize(marked.parse(row.content||""),{USE_PROFILES:{html:true}});
  else target.textContent=row.content||"";
  if(window.ReportFiles&&valid()){
    try{await window.ReportFiles.render(client,post.id,target,valid)}
    catch(e){if(valid())target.append(node("p","첨부 자료를 불러오지 못했습니다: "+e.message,"ws-status"))}
  }
 }catch(e){if(valid())target.textContent="조회 실패: "+e.message}
}
function postCategory(p){return books.find(b=>b.slug===p.book_key)?.name||p.island_key||"미분류"}
function newsWidgetDate(s){const d=new Date(s);if(Number.isNaN(d.getTime()))return "";const parts=Object.fromEntries(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(d).map(p=>[p.type,p.value]));return [parts.year,parts.month,parts.day].join(".")}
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
 b.onclick=()=>{for(const item of b.parentElement.children)item.classList.remove("selected");b.classList.add("selected");if(compact()||matchMedia("(pointer: coarse)").matches)action()};
 b.ondblclick=action;b.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();action()}};
 return b;
}
function mountExplorer(root,slug="",all=false){
 const wrap=node("div",null,"ws-file-explorer"),tools=node("div",null,"ws-file-toolbar"),path=node("div",null,"ws-file-path"),files=node("div",null,"ws-file-grid"),foot=node("div",null,"ws-window-foot"),count=node("span");
 let view="icons";
 let selected=null;let parent=slug?books.find(b=>b.slug===slug)?.parent_slug||"":null;
 const up=button("↑",()=>{window.MarineAudio?.play("folderClose");openApp(parent?"book:"+parent:"read")});up.title="상위 폴더";up.disabled=!slug&&!all;
 const home=button("⌂",()=>openApp("read"));home.title="기록보관소";
 const viewToggle=button("목록",()=>{view=view==="icons"?"list":"icons";viewToggle.textContent=view==="icons"?"목록":"아이콘";files.classList.toggle("list-mode",view==="list")});
 const search=node("input");search.type="search";search.placeholder="현재 폴더 검색";search.setAttribute("aria-label","현재 폴더 검색");
 tools.append(up,home,viewToggle);
 if(admin){
  const folderAction=button("",()=>openApp(slug?"newfolder:"+slug:"newfolder"));folderAction.append(icon("folder",true),node("span",slug?"하위 폴더 생성":"새 폴더 생성"));
  const writeAction=button("",()=>openApp(slug?"write:"+slug:"write"));writeAction.append(icon("write",true),node("span","문서 작성"));
  const actions=button("작업",()=>{const r=actions.getBoundingClientRect();archiveMenu(r.left,r.bottom,selected,selected?.kind==="folder"?selected.id:slug)});
  const paste=button("붙여넣기",()=>pasteAt(slug));tools.append(folderAction,writeAction,actions,paste);if(isNewsRoot(slug))tools.append(button("지면 편집",()=>openApp("news-editor")));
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
  for(const b of children.filter(b=>match(b.name))){const tile=fileTile(isNewsRoot(b.slug)?"보안기사":b.name,isNewsRoot(b.slug)?"printer":"folder",isNewsRoot(b.slug)?"신문 편집실":"파일 폴더",()=>openApp("book:"+b.slug));wireTile(tile,{kind:"folder",id:b.slug,label:b.name},slug,x=>selected=x);files.append(tile)}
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
 if(!admin&&!p.is_public){renderAccessWarning(root,p,"post:"+p.id);return}
 const wrap=node("div",null,"ws-document"),body=node("article",null,"ws-document-paper"),content=node("div","조회 중...","ws-document-content");
 explorerPath(wrap,p.book_key,p.title);
 if(admin){const tools=node("div",null,"ws-file-toolbar"),edit=button("",()=>openApp("edit:"+p.id));edit.append(icon("write",true),node("span","문서 수정"));tools.append(edit);wrap.append(tools)}
 body.append(node("h1",p.title),node("div",[dateLabel(p.created_at),postCategory(p),admin&&!p.is_public?"비공개":""].filter(Boolean).join(" · "),"ws-meta"));
 body.append(content);
 wrap.append(body);root.append(wrap);
 fetchContent(p,content,()=>content.isConnected);
}
function mountNewsEditor(root){
 if(!admin)return;const records=new Map(window.MarineExtras.newsLayoutEntries(newsPosts()).map(entry=>[entry.id,entry]));
 let draft=cleanNewsLayout(window.MarineExtras.orderedNewsEntries(newsPosts(),settings.newsLayout));
 const initial=()=>cleanNewsLayout(window.MarineExtras.orderedNewsEntries(newsPosts(),[]));
 let previewPage=0,fillDraft=cleanNewsFill(settings.newsFill),prefsDraft=cleanNewsPrefs(settings.newsPrefs);
 const tools=node("div",null,"ws-news-edit-toolbar"),list=node("div",null,"ws-news-edit-list"),preview=node("div",null,"ws-news-preview"),status=node("p","","ws-status"),box=node("div",null,"ws-news-editor");
 let busy=false,draggedId=null,scope="page";
 const pageTools=node("div",null,"ws-news-page-tools"),pageSelect=node("select"),scopeSelect=node("select"),search=node("input"),listInfo=node("small",null,"ws-news-list-info"),sidePanel=node("div",null,"ws-news-edit-sidebar");
 const previous=button("◀",()=>goPage(previewPage-1)),next=button("▶",()=>goPage(previewPage+1));
 previous.setAttribute("aria-label","이전 지면");next.setAttribute("aria-label","다음 지면");pageSelect.setAttribute("aria-label","편집할 지면");
 scopeSelect.setAttribute("aria-label","기사 목록 범위");
 for(const [value,label] of [["page","현재 지면"],["all","전체 기사"],["hidden","숨긴 기사"]]){const o=node("option",label);o.value=value;scopeSelect.append(o)}
 scopeSelect.value=scope;
 search.type="search";search.placeholder="기사 제목 검색";search.setAttribute("aria-label","기사 제목 검색");
 const pageNav=node("div",null,"ws-news-page-nav"),filterBar=node("div",null,"ws-news-list-filter");
 pageNav.append(previous,pageSelect,next);pageTools.append(node("strong","편집할 지면"),pageNav);
 filterBar.append(scopeSelect,search,listInfo);sidePanel.append(filterBar,list);
 const getPages=()=>window.MarineExtras.buildNewsPages(newsPosts(),draft,prefsDraft,fillDraft);
 const pageIds=pg=>new Set([...(pg?.cards||[]).map(x=>x.id),...Object.values(pg?.slots||{}).filter(t=>t.startsWith("post:")).map(t=>t.slice(5))]);
 const pageOf=(id,pages=getPages())=>pages.findIndex(pg=>pageIds(pg).has(id));
 function goPage(p){if(busy)return;previewPage=Math.max(0,Math.min(p,getPages().length-1));list.scrollTop=0;preview.scrollTop=0;render()}
 pageSelect.onchange=()=>goPage(Number(pageSelect.value));
 scopeSelect.onchange=()=>{scope=scopeSelect.value;list.scrollTop=0;renderList()};
 search.oninput=()=>{list.scrollTop=0;renderList()};
 function renderPageTools(pages){previewPage=Math.max(0,Math.min(previewPage,pages.length-1));pageSelect.replaceChildren();
  pages.forEach((pg,i)=>{const option=node("option",String(i+1).padStart(2,"0")+" 지면 / "+String(pages.length).padStart(2,"0")+" · "+pageIds(pg).size+"개 기사");option.value=String(i);pageSelect.append(option)});
  pageSelect.value=String(previewPage);previous.disabled=previewPage===0;next.disabled=previewPage===pages.length-1;
 }
 function follow(id){if(scope==="page"){const page=pageOf(id);if(page>=0&&page!==previewPage){previewPage=page;list.scrollTop=0;preview.scrollTop=0}}render()}
 const fillTools=node("div",null,"ws-news-fill-tools");
 const save=button("지면 저장",async()=>{if(busy)return;busy=true;save.disabled=true;const old=settings.newsLayout,oldFill=settings.newsFill,oldPrefs=settings.newsPrefs;settings.newsPrefs=cleanNewsPrefs(prefsDraft);settings.newsFill=cleanNewsFill(fillDraft);settings.newsLayout=cleanNewsLayout(draft).filter(x=>window.MarineExtras.newsLayoutEntries(newsPosts()).some(p=>p.id===x.id));try{status.textContent=await savePublic();window.MarineAudio?.play("save");const news=MarineWindows.get("news");if(news?.content?.isConnected)mountNews(news.content)}catch(e){settings.newsLayout=old;settings.newsFill=oldFill;settings.newsPrefs=oldPrefs;status.textContent=e.message}finally{busy=false;save.disabled=false}});
 const modeTools=node("div",null,"ws-news-mode-tools"),modeLabel=node("label"),modeSelect=node("select"),leadLabel=node("label"),leadCheck=node("input");
 for(const [value,label] of [["mixed","종합 신문"],["security","보안기사만 발행"]]){const o=node("option",label);o.value=value;modeSelect.append(o)}
 modeLabel.append(node("span","신문 구성"),modeSelect);leadCheck.type="checkbox";leadLabel.append(leadCheck,node("span","첫 지면 대표 해상 기사 표시"));
 modeSelect.onchange=()=>{if(busy)return;prefsDraft.mode=modeSelect.value;render()};
 leadCheck.onchange=()=>{if(busy)return;prefsDraft.lead=leadCheck.checked;render()};
 modeTools.append(modeLabel,leadLabel);
 tools.append(button("자동 배치 초기화",()=>{if(busy)return;draft=initial();fillDraft=[];prefsDraft=cleanNewsPrefs();previewPage=0;list.scrollTop=0;preview.scrollTop=0;render()}),save);
 box.append(sidePanel,preview);root.replaceChildren(tools,modeTools,pageTools,node("p","해상 소식의 표시 여부와 기사 위치를 선택하세요. 빈 공간에 보안기사를 고르면 기존 위치에서 옮겨 작은 기사로 배치됩니다.","ws-status"),fillTools,status,box);
 function reorder(from,to){if(busy||from===to||from<0||to<0||to>=draft.length)return;const [entry]=draft.splice(from,1);draft.splice(to,0,entry);follow(entry.id)}
 function renderFillTools(){
  const pages=getPages();renderPageTools(pages);
  fillTools.replaceChildren(node("strong","제 "+String(previewPage+1).padStart(2,"0")+" 지면 · 빈 공간 편집"));
  const current=pages[previewPage];
  modeSelect.value=prefsDraft.mode;leadCheck.checked=prefsDraft.lead;leadCheck.disabled=prefsDraft.mode==="security";
  for(const side of ["left","right"]){
   const label=node("label"),select=node("select");label.append(node("span",side==="left"?"왼쪽":"오른쪽"));
   const selected=current?.slots?.[side]||(prefsDraft.mode==="security"?"none":"auto");
   const choices=[...(prefsDraft.mode==="security"?[]:[["auto","남은 공간 자동 채우기"]]),["none",prefsDraft.mode==="security"?"기본 배치 (보안기사만)":"비워 두기"],...(prefsDraft.mode==="security"?[]:window.MarineExtras.newsFillMaterials.map(x=>[x.id,x.label])),...newsPosts().map(p=>["post:"+p.id,"보안기사 소형 · "+p.title])];
   if(!choices.some(x=>x[0]===selected))choices.push([selected,"선택한 기사 사용 불가"]);
   for(const [value,text] of choices){const option=node("option",text);option.value=value;select.append(option)}
   select.value=selected;select.onchange=()=>{if(busy)return;fillDraft=fillDraft.filter(x=>(x.page!==previewPage||x.column!==side)&&(!select.value.startsWith("post:")||x.type!==select.value));if(select.value!=="auto"&&!(prefsDraft.mode==="security"&&select.value==="none"))fillDraft.push({page:previewPage,column:side,type:select.value});render()};
   label.append(select);fillTools.append(label);
  }
 }
 function refreshPreview(){renderFillTools();window.MarineExtras.newspaper(preview,newsPosts(),p=>openApp("post:"+p.id),dateLabel,newsCover,draft,{page:previewPage,onPageChange:p=>{previewPage=p;list.scrollTop=0;renderFillTools();renderList()},onDrop:(id,column,before,page)=>{if(busy)return;const from=draft.findIndex(x=>x.id===id);if(from<0)return;draft[from].column=column;previewPage=page;if(before&&before!==id){const [item]=draft.splice(from,1),index=draft.findIndex(x=>x.id===before);draft.splice(index<0?draft.length:index,0,item)}follow(id)}},fillDraft,prefsDraft)}
 function renderList(){
  const scroll=list.scrollTop,pages=getPages(),visible=pageIds(pages[previewPage]),locations=new Map(pages.flatMap((pg,i)=>[...pageIds(pg)].map(id=>[id,i]))),query=search.value.trim().toLowerCase();let count=0;
  list.replaceChildren();const placedArticles=new Map(pages.flatMap((pg,i)=>Object.entries(pg.slots).filter(([,type])=>type.startsWith("post:")).map(([side,type])=>[type,{page:i,side}])));if(!draft.length)list.append(node("p","발행된 공개 보안기사가 없습니다.","ws-status"));
  draft.forEach((entry,index)=>{const p=records.get(entry.id);if(!p||(scope==="page"&&!visible.has(entry.id))||(scope==="hidden"&&locations.has(entry.id))||(query&&!p.title.toLowerCase().includes(query)))return;count++;const adjacent=step=>{let i=index+step;while(i>=0&&i<draft.length&&scope==="page"&&!locations.has(draft[i].id))i+=step;return i};const upIndex=adjacent(-1),downIndex=adjacent(1);const row=node("section",null,"ws-news-edit-row"),title=node("strong",p.title),actions=node("div",null,"ws-news-edit-actions"),size=node("select"),column=node("select"),feature=node("label"),check=node("input"),breakLabel=node("label"),breakCheck=node("input"),up=button("↑",()=>reorder(index,upIndex)),down=button("↓",()=>reorder(index,downIndex));
   row.draggable=true;row.ondragstart=e=>{if(busy){e.preventDefault();return}draggedId=entry.id;e.dataTransfer.setData("text/plain",entry.id);e.dataTransfer.effectAllowed="move"};row.ondragend=()=>draggedId=null;row.ondragover=e=>{if(draggedId&&!busy){e.preventDefault();e.dataTransfer.dropEffect="move"}};row.ondrop=e=>{if(!draggedId)return;e.preventDefault();const from=draft.findIndex(x=>x.id===draggedId);draggedId=null;reorder(from,index)};
   for(const [value,label] of [["auto","자동"],["large","대형"],["medium","중형"],["small","소형"]]){const o=node("option",label);o.value=value;size.append(o)}size.value=entry.size;size.setAttribute("aria-label",p.title+" 기사 크기");size.onchange=()=>{entry.size=size.value;follow(entry.id)};
   check.type="checkbox";check.checked=entry.featured;check.onchange=()=>{entry.featured=check.checked;follow(entry.id)};feature.append(check,node("span","대표 기사"));
   for(const [value,label] of [["auto","열 자동"],["left","왼쪽 열"],["right","오른쪽 열"]]){const o=node("option",label);o.value=value;column.append(o)}column.value=entry.column||"auto";column.setAttribute("aria-label",p.title+" 기사 열 위치");column.onchange=()=>{entry.column=column.value;follow(entry.id)};
   breakCheck.type="checkbox";breakCheck.checked=!!entry.newPage;breakCheck.onchange=()=>{entry.newPage=breakCheck.checked;follow(entry.id)};breakLabel.append(breakCheck,node("span","새 지면 시작"));up.disabled=upIndex<0;down.disabled=downIndex>=draft.length;up.setAttribute("aria-label","위로 이동");down.setAttribute("aria-label","아래로 이동");actions.append(up,down,size,column,feature,breakLabel);row.append(title,node("small",p.kind==="security"?"보안뉴스 · "+dateLabel(p.post.created_at):"해상 소식"),actions);
   if(scope!=="page"&&locations.has(entry.id))row.append(button(String(locations.get(entry.id)+1).padStart(2,"0")+" 지면으로 이동",()=>{scope="page";scopeSelect.value=scope;search.value="";goPage(locations.get(entry.id))},"ws-news-jump"));
   if(p.kind==="world"){
    const visibility=node("label",null,"ws-news-visibility"),show=node("input");show.type="checkbox";show.checked=!entry.hidden;show.disabled=prefsDraft.mode==="security";show.onchange=()=>{entry.hidden=!show.checked;render()};
    visibility.append(show,node("span",prefsDraft.mode==="security"?"보안기사 전용 모드에서 숨김":"신문에 이 해상 기사 표시"));row.append(visibility);row.classList.toggle("ws-news-hidden",entry.hidden||prefsDraft.mode==="security");
   }else{
    const placed=placedArticles.get("post:"+entry.id);
    if(placed){row.append(node("small",String(placed.page+1).padStart(2,"0")+" 지면 · "+(placed.side==="left"?"왼쪽":"오른쪽")+" 소형 배치"),button("기본 기사 배치로 되돌리기",()=>{fillDraft=fillDraft.filter(x=>x.type!=="post:"+entry.id);follow(entry.id)}));for(const control of actions.querySelectorAll("button,input,select"))control.disabled=true;row.draggable=false}
    row.append(button("기사 수정",()=>openApp("edit:"+entry.id)));
   }
   list.append(row)
  });
  listInfo.textContent=count+"개 기사";
  if(!count&&draft.length)list.append(node("p",query?"검색 결과가 없습니다.":scope==="hidden"?"숨긴 기사가 없습니다.":"이 지면에 편집할 기사가 없습니다.","ws-status"));
  list.scrollTop=scroll;
 }
 function render(){refreshPreview();renderList()}
 render();
 const updated=()=>{if(!root.isConnected||!list.isConnected){window.removeEventListener("marine:records-refreshed",updated);return}records.clear();for(const p of window.MarineExtras.newsLayoutEntries(newsPosts()))records.set(p.id,p);draft=draft.filter(x=>records.has(x.id));for(const entry of initial())if(!draft.some(x=>x.id===entry.id))draft.push(entry);render()};
 window.addEventListener("marine:records-refreshed",updated);
}
function mountNews(root){
 if(window.MarineExtras){window.MarineExtras.newspaper(root,newsPosts(),p=>openApp("post:"+p.id),dateLabel,newsCover,settings.newsLayout,null,settings.newsFill,settings.newsPrefs);return}
 root.textContent="신문을 불러올 수 없습니다.";
}
function mountProfile(root,cardOnly=false){
 const card=node("div",null,"ws-personnel"),head=node("div","PERSONNEL CARD","ws-personnel-head"),body=node("div",null,"ws-personnel-body"),photo=node("div",null,"ws-personnel-photo"),info=node("div",null,"ws-personnel-info");
 if(settings.photo){const im=node("img");im.src=settings.photo;im.alt="인사기록 사진";photo.append(im)}else{photo.innerHTML='<svg viewBox="0 0 32 40" shape-rendering="crispEdges"><path fill="#96a9a0" d="M11 6H21V9H24V20H21V23H11V20H8V9H11ZM9 26H23V29H27V38H5V29H9Z"/></svg>';photo.append(node("small","PHOTO"))}
 const emblem=node("span",null,"ws-personnel-emblem");emblemContent(emblem);
 info.append(node("small","NAME"),node("strong",settings.name),node("p",settings.field));if(personnelRank?.rank){info.append(node("small","RANK · "+personnelRank.rank),admin?button(String(personnelRank.merit_points??0)+" / "+String(personnelRank.promotion_threshold??0)+" P",()=>{setDrawer(false);openActivityTab("reward")},"ws-merit-link"):node("small",String(personnelRank.merit_points??0)+" / "+String(personnelRank.promotion_threshold??0)+" P"))}info.append(emblem);body.append(photo,info);card.append(head,body);root.replaceChildren(card);
 if(cardOnly)return card;
 if(admin&&personnelRank?.rank){const state=node("p","","ws-status"),promote=button("진급 심사 신청",async()=>{if(!confirm("기존 공적 점수로 진급 심사를 신청할까요?"))return;promote.disabled=true;try{await authenticate();const res=check(await client.rpc("marine_promote"));if(res?.status!=="success")throw Error(res?.status||"진급 조건을 확인하세요.");window.MarineAudio?.play("promotion");const r=await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle();if(!r.error)personnelRank=r.data;window.MarinePets?.notify("promotion");if(sync){const newId="promotion-"+Date.now();try{await updateMail([...mail,{id:newId,title:"진급 통지서",body:"진급이 완료되었습니다. 현재 계급: "+(personnelRank?.rank||""),sender:"인사과",date:new Date().toISOString(),read:false,star:true,box:"inbox"}])}catch(e){state.textContent="진급 완료 · 우편 저장 실패";return}}refreshDrawer();mountProfile(root)}catch(e){state.textContent=e.message}finally{promote.disabled=false}});root.append(promote,state)}
 if(admin){const edit=button("수정",()=>{const form=node("div",null,"ws-form"),name=field(form,"이름",settings.name),job=field(form,"소속 / 분야",settings.field),status=node("p","","ws-status"),file=node("input");file.type="file";file.accept="image/jpeg,image/png,image/webp";let photoValue=settings.photo;file.onchange=async()=>{try{photoValue=await window.MarineExtras.photo(file.files[0]);status.textContent="사진 준비 완료 · 저장 시 공개됩니다."}catch(e){status.textContent=e.message}};form.append(node("p","사진은 공개 프로필에 표시됩니다. 개인 정보가 없는 이미지를 권장합니다.","ws-status"),file,button("사진 제거",()=>{photoValue="";file.value="";status.textContent="저장 시 사진 제거"}));form.append(button("저장",async()=>{const prev=settings;settings=cleanSettings({...settings,name:name.value.trim()||"이아현",field:job.value.trim()||"복수전공중",photo:photoValue,cardVersion:2});try{const msg=await savePublic();refreshDrawer();mountProfile(root);root.append(node("p",msg,"ws-status"))}catch(e){settings=prev;status.textContent=e.message}}),button("취소",()=>mountProfile(root)));root.replaceChildren(form,status)},"ws-id-edit");root.append(edit)}
}
function setDrawer(open){
 if(!!open!==drawerOpen)window.MarineAudio?.play("cardPull");drawerOpen=!!open;if(!drawer)return;
 drawer.style.removeProperty("--slide");drawer.classList.toggle("is-open",drawerOpen);
 const handle=drawer.querySelector(".ws-drawer-handle");handle?.setAttribute("aria-expanded",String(drawerOpen));handle?.setAttribute("aria-label",drawerOpen?"인사기록 카드 넣기":"인사기록 카드 꺼내기");
 const controls=drawer.querySelector(".ws-drawer-controls");if(controls)controls.inert=!drawerOpen;
}
function refreshDrawer(){
 if(!drawer){drawer=node("aside",null,"ws-card-drawer");drawer.setAttribute("aria-label","인사기록 카드");$("work").append(drawer)}
 const card=mountProfile(drawer,true),handle=button("",()=>{},"ws-drawer-handle");
 handle.title="직원증을 좌우로 드래그";card.append(handle);
 const controls=node("div",null,"ws-drawer-controls");
 if(admin)controls.append(button("인사기록 관리",()=>{setDrawer(false);openApp("profile-edit")}));
 card.append(controls);
 let gesture=null;
 const travel=()=>Math.max(1,drawer.offsetWidth-(handle.offsetWidth||13));
 function down(e){if(e.button!==0||e.target.closest("button:not(.ws-drawer-handle)"))return;gesture={x:e.clientX,base:drawerOpen?0:travel(),id:e.pointerId,moved:false};drawer.classList.add("is-dragging");card.setPointerCapture(e.pointerId)}
 function move(e){if(!gesture||e.pointerId!==gesture.id)return;const dx=e.clientX-gesture.x;if(Math.abs(dx)>4)gesture.moved=true;if(gesture.moved){drawer.style.setProperty("--slide",Math.max(0,Math.min(travel(),gesture.base+dx))+"px");e.preventDefault()}}
 function end(e){if(!gesture||e.pointerId!==gesture.id)return;const g=gesture;gesture=null;drawer.classList.remove("is-dragging");if(e.type!=="pointerup"){setDrawer(drawerOpen);return}if(g.moved)setDrawer(g.base+e.clientX-g.x<travel()/2);else setDrawer(drawerOpen)}
 card.addEventListener("pointerdown",down);card.addEventListener("pointermove",move);card.addEventListener("pointerup",end);card.addEventListener("pointercancel",end);card.addEventListener("lostpointercapture",end);
 handle.onclick=e=>{e.preventDefault()};
 handle.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();setDrawer(false)}};
 setDrawer(drawerOpen);
}
async function terminalIdentity(){
 const lines=["[ MARINE OS / PERSONNEL RECORD ]","USER       : "+(admin?"marine":"visitor"),"NAME       : "+settings.name,"DEPARTMENT : 해군본부 중앙 기록국","FIELD      : "+settings.field];
 try{
  const record=check(await client.from("captain_about").select("content").eq("id",1).maybeSingle()),data=record?.content;
  if(data&&typeof data==="object"){
   if(cleanText(data.major,200))lines.push("MAJOR      : "+cleanText(data.major,200));
   if(cleanText(data.interests,500))lines.push("INTERESTS  : "+cleanText(data.interests,500));
   if(cleanText(data.bio,600))lines.push("ABOUT      : "+cleanText(data.bio,600));
   const activities=Array.isArray(data.activities)?data.activities.filter(x=>x&&typeof x==="object").slice(0,12):[];
   if(activities.length){lines.push("","[ ACTIVITY ]");for(const x of activities)if(cleanText(x.title,120))lines.push("- "+[cleanText(x.date,50),cleanText(x.title,120)].filter(Boolean).join(" · "))}
   const tools=Array.isArray(data.tools)?data.tools.filter(x=>x&&typeof x==="object").slice(0,8):[];
   if(tools.length){lines.push("","[ SKILLS ]");for(const x of tools)if(cleanText(x.label,80))lines.push("- "+cleanText(x.label,80)+" : "+cleanText(x.value,180))}
  }
 }catch{lines.push("이력서 조회 불가")}
 if(admin){try{await authenticate();const r=check(await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle());if(r){lines.push("","[ SERVICE RECORD / ADMIN ]","RANK       : "+r.rank,"MERIT      : "+r.merit_points+" / "+r.promotion_threshold+" P")}}catch{lines.push("인사기록 조회 불가")}}
 lines.push("","MODE       : "+(admin?"관리자":"공개 열람"));return lines.join("\n");
}
async function mountResume(root){
 root.replaceChildren(node("p","이력서 조회 중…","ws-status"));
 try{
  const record=check(await client.from("captain_about").select("content").eq("id",1).maybeSingle());if(!root.isConnected)return;
  const data=record?.content;if(!data||typeof data!=="object"){root.textContent="등록된 이력이 없습니다.";return}
  const page=node("article",null,"ws-resume ws-resume-form");
  const header=node("header",null,"ws-resume-heading");header.append(node("h2","이력서"),node("small","PERSONNEL RECORD"));page.append(header);
  const arr=x=>Array.isArray(x)?x.filter(v=>v&&typeof v==="object"):[];
  function section(label){const el=node("section");if(label)el.append(node("h3",label));page.append(el);return el}
  function table(labels,two=false){const t=node("table",null,"ws-resume-table"+(two?" ws-resume-two":"")),head=node("thead"),body=node("tbody");if(labels.length){const row=node("tr");for(const label of labels){const th=node("th",label);th.scope="col";row.append(th)}head.append(row);t.append(head)}t.append(body);return {t,body}}
  function appendRow(body,values,heading=false){const row=node("tr");values.forEach((v,i)=>{const cell=node(heading&&i===0?"th":"td");if(heading&&i===0)cell.scope="row";if(typeof v==="string")cell.textContent=v;else if(v)cell.append(v);row.append(cell)});body.append(row)}
  const intro=section(),personal=node("div",null,"ws-resume-personal"),photo=node("div",null,"ws-resume-photo");
  if(settings.photo){const im=node("img");im.src=settings.photo;im.alt="공개 인사 사진";photo.append(im)}else{photo.innerHTML='<svg viewBox="0 0 32 40" shape-rendering="crispEdges" aria-hidden="true"><path fill="#96a9a0" d="M11 6H21V9H24V20H21V23H11V20H8V9H11ZM9 26H23V29H27V38H5V29H9Z"/></svg>'}
  const info=table([],true);appendRow(info.body,["성명",cleanText(data.name,100)||settings.name],true);appendRow(info.body,["전공",cleanText(data.major,200)||"—"],true);appendRow(info.body,["소속 / 분야",settings.field||"—"],true);personal.append(photo,info.t);intro.append(personal);
  if(cleanText(data.bio,5000))section("자기소개").append(node("p",cleanText(data.bio,5000)));
  const tags=Array.isArray(data.tags)?data.tags.filter(x=>typeof x==="string"):[];
  if(tags.length)section("관심 태그").append(node("p",tags.join(" · ")));
  const activity=section("이력 및 활동"),activityTable=table(["기간","활동 및 상세 내용"]);activityTable.t.classList.add("ws-resume-activity-table");
  for(const a of arr(data.activities)){const detail=node("div",null,"ws-resume-detail");detail.append(node("strong",cleanText(a.title,200)));if(a.description)detail.append(node("p",cleanText(a.description,3000)));try{const u=new URL(a.url);if(["http:","https:"].includes(u.protocol)){const link=node("a","관련 링크");link.href=u.href;link.target="_blank";link.rel="noopener noreferrer";detail.append(link)}}catch{}appendRow(activityTable.body,[cleanText(a.date,100),detail])}
  if(!arr(data.activities).length)appendRow(activityTable.body,["—","등록된 활동 없음"]);activity.append(activityTable.t);
  const certificates=section("자격증"),certificateTable=table(["자격증명","발급기관","취득일"]);
  const certificateRows=arr(data.certificates).filter(a=>cleanText(a.title,200));
  for(const a of certificateRows)appendRow(certificateTable.body,[cleanText(a.title,200),cleanText(a.issuer,200)||"—",cleanText(a.date,100)||"—"]);
  if(!certificateRows.length){const row=node("tr"),cell=node("td","등록된 자격증 없음");cell.colSpan=3;row.append(cell);certificateTable.body.append(row)}
  certificates.append(certificateTable.t);
  const tools=section("기술 및 관심 분야"),skills=table([],true);for(const a of arr(data.tools))appendRow(skills.body,[cleanText(a.label,100),cleanText(a.value,1000)],true);if(data.interests)appendRow(skills.body,["관심 분야",cleanText(data.interests,3000)],true);if(!skills.body.children.length)appendRow(skills.body,["—","등록된 내용 없음"],true);tools.append(skills.t);
  for(const a of arr(data.sections))section(cleanText(a.title,100)).append(node("p",cleanText(a.body,5000)));
  root.replaceChildren(page);
  if(admin)root.append(button("이력서 편집",()=>editResume(root,data)));

 }catch(e){if(root.isConnected)root.textContent="이력서 조회 실패: "+e.message}
}
function editResume(root,data){
 const form=node("div",null,"ws-form ws-resume"),status=node("p","","ws-status"),name=field(form,"이름",data.name||""),major=field(form,"전공",data.major||""),bio=field(form,"소개",data.bio||"",true),interests=field(form,"관심 분야",data.interests||"",true);
 const tags=field(form,"태그 (줄마다 하나)",Array.isArray(data.tags)?data.tags.join("\n"):"",true),groups=[];
 function group(title,key,fields){
  const area=node("section"),rows=node("div"),entries=[];area.append(node("h3",title),rows);
  function add(entry={}){const box=node("div",null,"ws-form ws-resume-entry"),inputs=fields.map(([k,label,multi])=>[k,field(box,label,cleanText(entry[k],5000),multi)]),row={entry,inputs,box};entries.push(row);box.append(button("항목 제거",()=>{entries.splice(entries.indexOf(row),1);box.remove()}));rows.append(box)}
  for(const entry of Array.isArray(data[key])?data[key]:[])if(entry&&typeof entry==="object")add(entry);
  area.append(button("항목 추가",()=>add()));form.append(area);groups.push({key,entries});
 }
 group("이력 및 활동","activities",[["date","날짜"],["title","제목"],["description","설명",true],["url","관련 링크"]]);
 group("자격증","certificates",[["title","자격증명"],["issuer","발급기관"],["date","취득일 (예: 2026. 12.)"]]);
 group("기술 및 도구","tools",[["label","분류"],["value","내용",true]]);
 group("추가 항목","sections",[["title","제목"],["body","본문",true]]);
 const save=button("저장",async()=>{if(!name.value.trim()){status.textContent="이름을 입력하세요.";return}if(!confirm("공개 이력서를 수정할까요?"))return;save.disabled=true;
  try{await authenticate();const edited={...data,name:name.value.trim(),major:major.value,bio:bio.value,interests:interests.value,tags:tags.value.split("\n").map(x=>x.trim()).filter(Boolean)};for(const g of groups)edited[g.key]=g.entries.map(row=>({...row.entry,...Object.fromEntries(row.inputs.map(([k,input])=>[k,input.value]))}));check(await client.from("captain_about").update({content:edited}).eq("id",1).select("id").single());mountResume(root)}catch(e){status.textContent=e.message}finally{save.disabled=false}});
 form.append(save,button("취소",()=>mountResume(root)),status);root.replaceChildren(form);
}
let activityTab="monthly";
function openActivityTab(tab){activityTab=tab;const app=MarineWindows.get("stats");if(app){MarineWindows.restore("stats");mountActivity(app.content)}else openApp("stats")}
async function mountActivity(root){
 if(!admin){window.MarineExtras.stats(root,posts,settings.missions||[],dateLabel);return}
 const nav=node("nav",null,"ws-activity-tabs"),area=node("div",null,"ws-activity-area");root.replaceChildren(nav,area);
 for(const [key,title] of [["monthly","월별 활동"],["activity","활동 기록"],["reward","공적 기록"],["promotion","진급 이력"],["attendance","출근부"]]){const b=button(title,()=>{activityTab=key;mountActivity(root)});b.setAttribute("aria-pressed",String(activityTab===key));nav.append(b)}
 const tab=activityTab;
 if(tab==="attendance"){mountAttendance(area);return}
 if(tab==="monthly"){window.MarineExtras.stats(area,posts,settings.missions||[],dateLabel);return}
 if(tab==="activity"){
  const old=node("section",null,"ws-activity-log");old.append(node("h3","활동 기록"));area.append(old);
  try{await authenticate();const rows=check(await client.from("marine_activity").select("activity_type,title,description,points,created_at").eq("user_id",ADMIN_UID).order("created_at",{ascending:false}).limit(100));if(!old.isConnected)return;for(const a of rows||[]){const row=node("div",null,"ws-activity-log-row"),details=node("div",null,"ws-activity-log-info");details.append(node("span",a.title||a.activity_type),node("small",a.description||a.activity_type));row.append(node("time",dateLabel(a.created_at)),details,node("span",(Number(a.points)>0?"+":"")+(a.points??0)+" P","ws-activity-log-points"));old.append(row)}if(!rows?.length)old.append(node("p","기존 활동 기록이 없습니다."))}catch(e){if(old.isConnected)old.append(node("p","기존 활동 조회 실패: "+e.message,"ws-status"))}return;
 }
 area.append(node("p","기록 조회 중…","ws-status"));
 try{
  await authenticate();let rows;
  if(tab==="reward")rows=check(await client.from("marine_post_rewards").select("post_id,saved_at,is_new,points").eq("user_id",ADMIN_UID).order("saved_at",{ascending:false}).limit(300));
  else rows=check(await client.from("marine_promotions").select("promoted_at,previous_rank,new_rank,reason,merit_points").eq("user_id",ADMIN_UID).order("promoted_at",{ascending:false}).limit(300));
  if(!area.isConnected)return;area.replaceChildren();
  if(!rows?.length){area.append(node("p",tab==="reward"?"표시할 공적 기록이 없습니다. 기존 점수가 있다면 공적 조회 SQL을 확인하세요.":"진급 기록이 없습니다.","ws-status"));return}
  for(const row of rows){const line=node("div",null,"ws-merit-record"),text=node("div");
   if(tab==="reward"){const post=[...posts,...trashedPosts].find(p=>String(p.id)===String(row.post_id));text.append(node("small",dateLabel(row.saved_at)),node("strong",row.is_new?"신규 보고서 작성":"보고서 수정"),node("p",post?.title||"삭제되었거나 이동된 문서"));line.append(text,node("strong","+"+row.points+" P","ws-merit-points"))}
   else{text.append(node("small",dateLabel(row.promoted_at)),node("strong",[row.previous_rank,row.new_rank].filter(Boolean).join(" → ")),node("p",row.reason||"인사 발령"));line.append(text)}
   area.append(line);
  }
 }catch(e){if(area.isConnected)area.replaceChildren(node("p","기록 조회 실패: "+e.message,"ws-status"))}
}

function calendarKey(y,m,d){return String(y)+"-"+String(m+1).padStart(2,"0")+"-"+String(d).padStart(2,"0")}
function localDateKey(date){return calendarKey(date.getFullYear(),date.getMonth(),date.getDate())}
function scheduleRows(){return [...settings.events.map(e=>({...e,scope:"public"})),...(admin?cleanEvents(privateData.events).map(e=>({...e,scope:"private"})):[])]}
function reportMonth(date){const d=new Date(date);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit"}).format(d):""}
function monthlyReportBody(month,documents,missions,events,activity){
 const lines=["해군본부 중앙 기록국",month+" 월간 활동 보고서","보고 기간: "+month+"-01 ~ "+month+"-"+new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate(),"문서 번호: MR-"+month.replace("-",""),"────────────────────","","1. 문서 관리","• 신규 문서(현재 확인 가능): "+documents.length+"건","• 공개: "+documents.filter(p=>p.is_public===true).length+"건 / 비공개: "+documents.filter(p=>p.is_public!==true).length+"건"];
 for(const p of documents.slice(0,8))lines.push("  - "+dateLabel(p.created_at)+" · "+cleanText(p.title,55));
 if(documents.length>8)lines.push("  외 "+(documents.length-8)+"건");
 lines.push("","2. 임무 및 일정","• 완료 임무: "+missions.length+"건","• 등록 일정(기간 겹침): "+events.length+"건");
 for(const m of missions.slice(0,6))lines.push("  - "+cleanText(m.title,55));
 for(const e of events.slice(0,6))lines.push("  - "+e.date+" · "+cleanText(e.title,55)+(e.important?" [중요]":""));
 if(missions.length>6||events.length>6)lines.push("  상세 목록 일부 생략");
 lines.push("","3. 공적 및 활동 기록");
 if(activity===null)lines.push("• 활동 기록을 조회하지 못했습니다. 점수 집계 미확인.");
 else{
  const counts=activity.reduce((acc,a)=>{acc.points+=Number(a.points)||0;if(a.activity_type==="post_create")acc.created++;if(a.activity_type==="post_update")acc.updated++;return acc},{points:0,created:0,updated:0});
  lines.push("• 등록 활동: "+activity.length+"건","• 공적 등록 신규 "+counts.created+"건 / 수정 "+counts.updated+"건","• 활동 기록상 공적 점수 합계: "+counts.points+" P");
  for(const a of activity.slice(0,7))lines.push("  - "+dateLabel(a.created_at)+" · "+cleanText(a.title||a.description,55)+" · "+(Number(a.points)>0?"+":"")+(a.points??0)+" P");
  if(activity.length>7)lines.push("  외 "+(activity.length-7)+"건");
 }
 lines.push("","4. 종합","본 보고서는 확인 가능한 보관 문서, 임무, 일정 및 등록 활동을 기준으로 작성되었습니다. 영구 삭제된 문서 및 미등록 공적은 포함되지 않을 수 있습니다.","해군본부 중앙 기록국 · 자동 발행");
 return lines.join("\n");
}
async function monthlyMail(now){
 const month=reportMonth(new Date(now.getFullYear(),now.getMonth()-1,15)),nextMonth=reportMonth(now);
 const documents=[...posts,...trashedPosts].filter(p=>p.created_at&&reportMonth(p.created_at)===month);
 const missions=(settings.missions||[]).filter(m=>m.done&&m.completedAt&&reportMonth(m.completedAt)===month);
 const last=month+"-"+String(new Date(Number(month.slice(0,4)),Number(month.slice(5)),0).getDate()).padStart(2,"0");
 const events=scheduleRows().filter(e=>e.date<=last&&e.end>=month+"-01");
 let activity=null;try{const rows=check(await client.from("marine_activity").select("activity_type,title,description,points,created_at").eq("user_id",ADMIN_UID).gte("created_at",month+"-01T00:00:00+09:00").lt("created_at",nextMonth+"-01T00:00:00+09:00").order("created_at",{ascending:true}).limit(1000));if(Array.isArray(rows)&&rows.length<1000)activity=rows}catch(e){console.warn("월간 활동 조회 실패",e)}
 const id="monthly-"+month,existing=mail.find(m=>m.id===id);if(wasMailDeleted(id))return null;
 if(existing?.body.includes("문서 번호: MR-")&&(!existing.body.includes("점수 집계 미확인")||activity===null))return null;
 if(existing?.box==="trash")return null;
 if(!existing&&!documents.length&&!missions.length&&!events.length&&!activity?.length)return null;
 return existing?{...existing,body:monthlyReportBody(month,documents,missions,events,activity)}:{id,title:"월간 활동 보고서",body:monthlyReportBody(month,documents,missions,events,activity),sender:"기록국",date:now.toISOString(),read:false,star:true,box:"inbox"};
}
function missionDueBody(m,today){
 const kinds={main:"주요 임무",special:"특별 임무",weekly:"주간 임무",daily:"일일 임무"},steps=Array.isArray(m.steps)?m.steps:[],completed=steps.filter(x=>x.done).length;
 return ["해군본부 작전행정과","임무 기한 사전 통보","────────────────────","수신: "+settings.name,"발신일: "+today,"","담당 임무의 제출 기한이 임박하여 아래와 같이 통보합니다.","","임무명: "+m.title,"임무 구분: "+(kinds[m.kind]||"일반 임무"),"완료 기한: "+m.date,"진행 상태: "+(m.done?"완료":"진행 중"),"세부 임무: "+completed+" / "+steps.length+" 완료",...steps.map(t=>(t.done?"[완료] ":"[미완료] ")+t.title),"","기한 내 임무를 확인하시고 완료 시 MISSION BOARD에 결과를 등록해 주시기 바랍니다.","","해군본부 작전행정과 · 자동 통보"].join("\n");
}
function scheduleBody(e,today){return ["해군본부 행정과","주요 일정 통보","────────────────────","수신: "+settings.name,"발신일: "+today,"","등록된 중요 일정을 안내합니다.","일정명: "+e.title,"기간: "+e.date+(e.end!==e.date?" ~ "+e.end:""),"상태: "+(today===e.date?"금일 예정":"사전 안내"),"","업무 달력에서 일정을 확인해 주시기 바랍니다.","해군본부 행정과 · 자동 통보"].join("\n")}
let scheduleMailBusy=false;
async function checkScheduleMails(){
 if(!admin||!sync||scheduleMailBusy)return;scheduleMailBusy=true;
 try{
  await authenticate();const now=new Date(),today=localDateKey(now),tomorrow=localDateKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()+1)),newMail=[];
  const append=(id,title,body,sender="본부 행정과")=>{if(!wasMailDeleted(id)&&!mail.some(m=>m.id===id)&&!newMail.some(m=>m.id===id))newMail.push({id,title,body,sender,date:now.toISOString(),read:false,star:true,box:"inbox"})};
  for(const e of scheduleRows().filter(e=>e.important&&e.remind)){
   if(e.date===tomorrow)append("schedule-"+e.id+"-"+e.date+"-before","주요 일정 사전 통보",scheduleBody(e,today));
   if(e.date===today)append("schedule-"+e.id+"-"+e.date+"-today","금일 주요 일정 안내",scheduleBody(e,today));
  }
  for(const m of settings.missions||[])if(!m.done&&m.date===tomorrow)append("mission-due-"+m.id+"-"+m.date,"임무 기한 임박 안내",missionDueBody(m,today),"작전행정과");
  const monthly=await monthlyMail(now);
  // Upgrade today's legacy short notices without creating duplicates or changing read/star status.
  let revised=false;const improved=mail.map(item=>{
   if(item.box==="trash"||item.body.includes("────────────────────")||localDateKey(new Date(item.date))!==today)return item;
   const m=(settings.missions||[]).find(m=>item.id==="mission-due-"+m.id+"-"+m.date);
   if(m){revised=true;return {...item,body:missionDueBody(m,today)}}
   const e=scheduleRows().find(e=>["schedule-"+e.id+"-"+e.date+"-before","schedule-"+e.id+"-"+e.date+"-today"].includes(item.id));
   if(e){revised=true;return {...item,body:scheduleBody(e,today)}}return item;
  });
  if(monthly||newMail.length||revised){const next=improved.map(m=>m.id===monthly?.id?monthly:m);if(monthly&&!next.some(m=>m.id===monthly.id))next.push(monthly);await updateMail([...next,...newMail.filter(m=>!next.some(x=>x.id===m.id))])}
 }catch(e){console.warn("일정 우편 확인 실패",e)}finally{scheduleMailBusy=false}
}
function mountCalendar(root,compact=false){
 let year=calendarDate.getFullYear(),month=calendarDate.getMonth(),chosen=new Date().getDate();
 const header=node("div",null,"ws-cal-head"),label=node("strong"),grid=node("div",null,"ws-calendar ws-calendar-grid"),detail=node("div",null,"ws-calendar-detail");
 const key=calendarKey,move=delta=>{window.MarineAudio?.play("calendarMonth");const d=new Date(year,month+delta,1);year=d.getFullYear();month=d.getMonth();chosen=1;render()};
 const prev=button("◀",()=>move(-1),"ws-calendar-arrow"),next=button("▶",()=>move(1),"ws-calendar-arrow");prev.setAttribute("aria-label","이전 달");next.setAttribute("aria-label","다음 달");header.append(prev,label,next);
 root.replaceChildren(header,grid,detail);
 const datePosts=d=>posts.filter(p=>{const t=new Date(p.created_at);return t.getFullYear()===year&&t.getMonth()===month&&t.getDate()===d});
 const dateEvents=d=>scheduleRows().filter(e=>e.date<=key(year,month,d)&&e.end>=key(year,month,d));
 const dateMissions=d=>window.MarineMissions?.forDate(key(year,month,d))||[];
 const dateLeaves=d=>admin?mail.filter(m=>m.box!=="trash"&&m.leaveFrom&&m.leaveTo&&m.leaveFrom<=key(year,month,d)&&m.leaveTo>=key(year,month,d)):[];
 const labels={personal:"개인",school:"학교",competition:"대회",leave:"휴가",other:"기타"};
 async function storeEvent(scope,list){
  if(!admin)throw Error("관리자 전용 기능입니다.");
  if(scope==="private"){if(!sync)throw Error("비공개 저장 연결이 필요합니다.");const old=privateData.events;privateData={...privateData,events:cleanEvents(list)};try{await savePrivate()}catch(e){privateData={...privateData,events:old};throw e}}
  else{const old=settings.events;settings.events=cleanEvents(list);try{await savePublic()}catch(e){settings.events=old;throw e}}
  window.MarineAudio?.play("calendarEvent");
 }
 function openEvent(existing=null){
  const box=node("div",null,"ws-form ws-event-form"),heading=node("strong",existing?"일정 수정":"새 일정"),title=field(box,"일정 제목",existing?.title||""),start=field(box,"시작일",existing?.date||key(year,month,chosen)),end=field(box,"종료일",existing?.end||key(year,month,chosen)),category=node("select"),scope=node("select"),note=field(box,"메모",existing?.note||"",true),status=node("p","","ws-status");
  box.prepend(heading);start.type=end.type="date";title.maxLength=100;note.maxLength=1000;
  for(const [val,text] of Object.entries(labels)){const o=node("option",text);o.value=val;category.append(o)}category.value=existing?.kind||"personal";
  for(const [val,text] of [["private","관리자만"],["public","공개"]]){const o=node("option",text);o.value=val;scope.append(o)}scope.value=existing?.scope||"private";scope.disabled=!!existing;
  const makeLabel=(text,control)=>{const l=node("label",text);l.append(control);return l};
  const important=node("input"),remind=node("input");important.type=remind.type="checkbox";important.checked=!!existing?.important;remind.checked=!!existing?.remind;
  box.append(makeLabel("일정 분류",category),makeLabel("공개 범위",scope),makeLabel("★ 중요 일정",important),makeLabel("본부 우편함 알림",remind));
  const save=button("저장",async()=>{if(!title.value.trim()||!start.value||!end.value||end.value<start.value){status.textContent="제목과 기간을 확인하세요.";return}const sc=scope.value;if(sc==="public"&&!existing&&!confirm("이 일정을 방문자에게 공개할까요?"))return;save.disabled=true;
   try{const list=sc==="private"?cleanEvents(privateData.events):settings.events;const item={id:existing?.id||("event-"+(globalThis.crypto?.randomUUID?.()||Date.now())),title:title.value.trim(),date:start.value,end:end.value,kind:category.value,note:note.value,important:important.checked,remind:remind.checked};await storeEvent(sc,[...list.filter(e=>e.id!==item.id),item]);render();widgets();checkScheduleMails()}catch(e){status.textContent=e.message}finally{save.disabled=false}
  });
  box.append(save,button("취소",()=>render()),status);detail.replaceChildren(box);
 }
 function render(){
  label.textContent=year+"년 "+(month+1)+"월";grid.replaceChildren();
  for(const [i,d] of ["일","월","화","수","목","금","토"].entries())grid.append(node("span",d,"ws-weekday "+(i===0?"sunday":i===6?"saturday":"")));
  const start=new Date(year,month,1).getDay(),end=new Date(year,month+1,0).getDate(),now=new Date();
  for(let i=0;i<start;i++)grid.append(node("span",null,"ws-day empty"));
  for(let d=1;d<=end;d++){
   const n=datePosts(d).length,events=dateEvents(d),missions=dateMissions(d),leaves=dateLeaves(d),el=button("",()=>{window.MarineAudio?.play("calendarDate");chosen=d;render()},"ws-day");
   el.append(node("span",String(d),"ws-day-number"));
   const marks=node("span",null,"ws-calendar-marks");
   for(const e of events.slice(0,compact?2:3)){const mark=node("span",compact?"":(e.important?"★ ":"")+e.title,"ws-calendar-event");mark.style.background=eventColors[e.important?"important":e.kind];mark.title=e.title;mark.classList.toggle("single-day",e.date===e.end);mark.classList.toggle("range-start",e.date!==e.end&&e.date===key(year,month,d));mark.classList.toggle("range-end",e.date!==e.end&&e.end===key(year,month,d));marks.append(mark)}
   if(n||missions.length||leaves.length||events.length>(compact?2:3)){const mark=node("span",[n?"▪":"",missions.length?"◆":"",leaves.length?"▫":"",events.length>(compact?2:3)?"…":""].join(" "),"ws-calendar-extra");marks.append(mark)}
   el.append(marks);if(events.length)el.setAttribute("aria-label",d+"일 "+events.map(e=>e.title).join(", "));
   if((start+d-1)%7===0)el.classList.add("sunday");if((start+d-1)%7===6)el.classList.add("saturday");
   if(now.getFullYear()===year&&now.getMonth()===month&&now.getDate()===d)el.classList.add("today");
   if(d===chosen)el.classList.add("chosen");grid.append(el);
  }
  detail.replaceChildren(node("strong",(month+1)+"월 "+chosen+"일"));
  const records=datePosts(chosen),events=dateEvents(chosen);
  for(const p of records)detail.append(button("문서 · "+p.title,()=>openApp("post:"+p.id),"ws-date-record"));
  for(const e of events){const line=node("div",null,"ws-event-row"),mark=node("span",null,"ws-event-color"),copy=node("div",null,"ws-event-copy");mark.style.background=eventColors[e.important?"important":e.kind];copy.append(node("strong",(e.important?"★ ":"")+e.title),node("small",[e.date===e.end?e.date:e.date+" ~ "+e.end,labels[e.kind],e.scope==="private"?"비공개":""].filter(Boolean).join(" · ")));if(!compact&&e.note)copy.append(node("p",e.note));line.append(mark,copy);if(admin&&!compact){line.append(button("수정",()=>openEvent(e)),button("삭제",async()=>{if(!confirm("이 일정을 삭제할까요?"))return;try{const list=e.scope==="private"?cleanEvents(privateData.events):settings.events;await storeEvent(e.scope,list.filter(x=>x.id!==e.id));render();widgets()}catch(err){alert(err.message)}}))}detail.append(line)}
  for(const m of dateMissions(chosen)){const line=node("div",null,"ws-event-row"),c=node("input");c.type="checkbox";c.checked=m.done;c.disabled=!admin;c.onchange=()=>{c.checked=m.done;window.MarineMissions?.toggle(m.id)};line.append(c,node("span","임무 · "+m.title));detail.append(line)}
  for(const m of dateLeaves(chosen))detail.append(node("p","휴가 · "+m.leaveFrom+" ~ "+m.leaveTo,"ws-status"));
  if(!records.length&&!events.length&&!dateMissions(chosen).length&&!dateLeaves(chosen).length)detail.append(node("p","등록된 일정 또는 기록 없음.","ws-status"));
  if(admin&&!compact)detail.append(button("＋ 일정",()=>openEvent()));
 }
 render();
 const refresh=()=>{if(!root.isConnected){window.removeEventListener("marine:missions-changed",refresh);return}render()};window.addEventListener("marine:missions-changed",refresh);
}

function field(form,label,value,multi=false){
 const l=node("label",label),i=node(multi?"textarea":"input");i.value=value||"";l.append(i);form.append(l);return i
}
function mountNotes(root){
 const status=node("p",admin?(sync?"X는 바탕화면에서 숨기기만 합니다. 메모장 목록에서 다시 꺼낼 수 있습니다.":"공개 메모는 이 브라우저에 저장됩니다. 숨긴 메모는 목록에서 다시 꺼내세요."):"공개 메모","ws-status");root.replaceChildren(status);
 if(!admin){for(const n of settings.notes)if(n.text)root.append(node("div",n.text,"ws-sticky"));return}
 const form=node("div",null,"ws-form");root.append(form);let busy=false;
 async function saveScope(personal){return personal?savePrivate():savePublic()}
 async function remove(personal,n){if(busy||!confirm("메모를 영구 삭제할까요? 숨기기와 달리 복구할 수 없습니다."))return;busy=true;const arr=personal?privateNotes:settings.notes,index=arr.indexOf(n);if(index<0){busy=false;return}arr.splice(index,1);renderDesktopMemos();render();try{status.textContent=await saveScope(personal);window.MarineAudio?.play("memoDelete")}catch(e){arr.splice(index,0,n);renderDesktopMemos();render();status.textContent="삭제 실패: "+e.message}finally{busy=false}}
 function section(personal){
  const arr=personal?privateNotes:settings.notes,group=node("section",null,"ws-form");group.append(node("h3",personal?"관리자 전용 메모":"공개 메모"));
  arr.forEach((n,i)=>{const box=node("div",null,"ws-form"),input=field(box,(personal?"비공개":"공개")+" 메모 "+(i+1),n.text,true),colors=node("select");input.maxLength=1000;input.dataset.memoId=(personal?"private:":"public:")+n.id;input.oninput=()=>{n.text=input.value;const desktopInput=Array.from(document.querySelectorAll("#marine-memo-layer textarea")).find(x=>x.dataset.memoId===input.dataset.memoId);if(desktopInput&&desktopInput!==document.activeElement)desktopInput.value=n.text};for(const [id,label] of [["cream","아이보리"],["blue","블루"],["green","그린"]]){const op=node("option",label);op.value=id;colors.append(op)}colors.value=n.color;colors.onchange=()=>n.color=colors.value;const key=(personal?"private:":"public:")+n.id,visibility=button(n.desktopHidden?"바탕화면에 표시":"바탕화면에서 숨기기",async()=>{if(busy)return;busy=true;visibility.disabled=true;try{if(await setMemoVisibility(key,!n.desktopHidden))status.textContent=n.desktopHidden?"바탕화면에서 숨겼습니다.":"바탕화면에 다시 표시했습니다."}catch(e){status.textContent="표시 설정 저장 실패: "+e.message}finally{busy=false;visibility.disabled=false}});
  box.append(colors,node("small",n.desktopHidden?"바탕화면에서 숨김":"바탕화면에 표시 중"),visibility,button("메모 삭제",()=>remove(personal,n)));group.append(box)});
  group.append(button(personal?"비공개 메모 추가":"공개 메모 추가",()=>{if(busy||arr.length>=12)return;arr.push({id:(personal?"private-":"memo-")+(crypto.randomUUID?.()||Date.now()),text:"",color:personal?"blue":"cream"});render()}),button(personal?"비공개 메모 저장":"공개 메모 저장",async()=>{if(busy)return;busy=true;try{status.textContent=await saveScope(personal);window.MarineAudio?.play("memoSave");renderDesktopMemos()}catch(e){status.textContent=e.message}finally{busy=false}}));
  return group;
 }
 function render(){form.replaceChildren(section(false));if(sync)form.append(section(true))}
 root._marineRefreshMemoVisibility=render;render();
}
const searchPeekSprites=new Map([["사카즈키","akainu"],["보르살리노","kizaru"],["쿠잔","aokiji"]]);
function internetPeek(root,raw){
 const win=root.closest(".mw-window");if(!win)return;
 win.querySelector(".ws-search-peek")?.remove();
 const sprite=searchPeekSprites.get(raw.trim());if(!sprite)return;
 const peek=node("div",null,"ws-search-peek"),face=node("span",null,"ws-search-peek-sprite");
 peek.setAttribute("aria-hidden","true");face.style.backgroundImage='url("/assets/images/marine-pets/'+sprite+'.png?v=2")';
 peek.append(face);win.append(peek);
 const cleanup=()=>peek.remove();
 peek.addEventListener("animationend",cleanup,{once:true});setTimeout(cleanup,2050);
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
  if(query==="손잡이"){handleSearchResult(results);return}
  const egg=eggAction(query);if(egg){renderEggResult(results,egg);return}
  if(window.MarinePets?.searchTools(query,results,()=>MarineWindows.minimize("internet")))return;
  if(window.MarinePets?.searchPaper(query,results,()=>MarineWindows.minimize("internet")))return;
  if(window.MarinePets?.searchFood(query,results,()=>MarineWindows.minimize("internet")))return;
  const secret=settings.secrets.find(x=>x.key.trim().toLowerCase()===query);if(secret){const found=node("div",null,"ws-result ws-secret-result");found.append(node("h3",secret.title),node("p",secret.text));results.append(found);return}
  if([settings.name.toLowerCase(),"골목대장"].includes(query)){result(settings.name+" — 인물 정보","바탕화면에서 인사기록카드를 찾아보세요.");result("이력서","공개 이력 및 활동",()=>openApp("resume"));for(const h of settings.history)result(h.title,h.text)}
  for(const p of posts.filter(p=>p.is_public===true&&(p.title.toLowerCase().includes(query)||postCategory(p).toLowerCase().includes(query))))result(p.title,[postCategory(p),dateLabel(p.created_at)].join(" · "),()=>openApp("post:"+p.id));
  if(!results.children.length)results.append(node("p","등록된 검색 결과가 없습니다.","ws-status"));
 }
 bar.onsubmit=e=>{e.preventDefault();const query=input.value;if(query.trim())window.MarineAudio?.play("search");render(query,true);internetPeek(root,query)};render("",true);
}
const eggFiles=[
 ["퇴근신청서.txt","퇴근 신청서를 발견했습니다. 인터넷에서 ‘퇴근’을 검색해 보세요."]
];
function trashItem(item){
 if(!admin||!item)return;
 if(item.kind==="folder"&&isNewsRoot(item.id)){alert("보안기사 편집실은 삭제할 수 없습니다.");return}
 if(item.kind==="folder"&&([...books,...trashedBooks].some(b=>b.parent_slug===item.id)||[...posts,...trashedPosts].some(p=>p.book_key===item.id))){alert("폴더가 비어 있지 않습니다. 하위 폴더와 문서를 먼저 이동하거나 정리해 주세요.");return}
 if(confirm(item.label+" 항목을 휴지통으로 이동할까요?"))return archiveAction(item,"trash");
}
function draggedTrashItem(){
 if(archiveDrag)return archiveDrag;
 if(dragged.startsWith("book:")){const b=books.find(x=>x.slug===dragged.slice(5));if(b)return {kind:"folder",id:b.slug,label:b.name}}
 return null;
}
function wireTrashDrop(el){
 if(!admin)return;
 el.ondragover=e=>{if(!draggedTrashItem())return;e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect="move";el.classList.add("ws-trash-over")};
 el.ondragleave=()=>el.classList.remove("ws-trash-over");
 el.ondrop=e=>{const item=draggedTrashItem();if(!item)return;e.preventDefault();e.stopPropagation();el.classList.remove("ws-trash-over");dragged="";archiveDrag=null;trashItem(item)};
}
async function permanentDelete(item){
 if(!admin||archiveBusy)return;
 if(prompt("영구 삭제하면 복원할 수 없습니다. 문서와 첨부파일도 삭제됩니다. 공적 점수는 유지됩니다.\n확인하려면 삭제 를 입력하세요.")!=="삭제")return;
 archiveBusy=true;
 try{
  await authenticate();
  const args={p_kind:item.kind,p_id:item.id};
  if(item.kind==="document"){
   if(!window.ReportFiles)throw Error("첨부파일 모듈이 없습니다.");
   check(await client.rpc("marine_archive_purge",{...args,p_phase:"begin"}));
   await window.ReportFiles.removeAll(client,item.id);
  }
  check(await client.rpc("marine_archive_purge",{...args,p_phase:"finish"}));
  await refreshArchive();
 }catch(e){alert("영구 삭제를 완료하지 못했습니다: "+e.message+"\n첨부 정리가 시작된 문서는 복원할 수 없습니다. 휴지통에서 다시 시도하세요.");try{await refreshArchive()}catch{}}
 finally{archiveBusy=false}
}
function mountTrash(root){
 const wrap=node("div",null,"ws-file-explorer"),toolbar=node("div",null,"ws-file-toolbar"),path=node("div",null,"ws-pathbar"),list=node("div",null,"ws-recycle-list"),foot=node("div",null,"ws-window-foot");
 toolbar.append(icon("trash",true),node("span","휴지통"),button("바탕화면",()=>{for(const id of openIds)if(MarineWindows.get(id))MarineWindows.minimize(id)}));
 path.append(node("span","바탕화면"),node("span","›","ws-path-sep"),node("strong","휴지통"));wireTrashDrop(path);
 for(const [index,[name]] of eggFiles.entries()){
  const tile=fileTile(name,"doc","텍스트 문서",()=>openApp("egg:"+index));list.append(tile);
 }
 list.append(fileTile("전역지원서","doc","폐기된 신청 양식",()=>openApp("discharge")));
 if(admin){
  list.append(node("h3","복원 가능한 기록"));
  for(const [kind,rows] of [["folder",trashedBooks],["document",trashedPosts]])for(const r of rows){const item={kind,id:String(kind==="folder"?r.slug:r.id),label:kind==="folder"?r.name:r.title};const row=node("div",null,"ws-trash-row");const restore=button("복원",()=>archiveAction(item,"restore"));restore.disabled=!!r.archive_purge_started_at;row.append(icon(kind==="folder"?"folder":"doc"),node("span",item.label+(r.archive_purge_started_at?" · 첨부 정리 진행 중":"")),restore,button(r.archive_purge_started_at?"삭제 재시도":"영구 삭제",()=>permanentDelete(item),"ws-purge"));list.append(row)}
  if(!trashedBooks.length&&!trashedPosts.length)list.append(node("p","휴지통이 비어 있습니다.","ws-status"));
 }
 foot.append(node("span",eggFiles.length+1+trashedBooks.length+trashedPosts.length+"개 항목"),node("span",admin?"영구 삭제는 복원 불가":""));wrap.append(toolbar,path,list,foot);root.replaceChildren(wrap);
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
 const desktopPanel=panel("바탕화면"),petsPanel=panel("캐릭터"),memoPanel=panel("메모장");memoPanel.append(button("메모장 열기",()=>openApp("notes")));
 if(window.MarinePets)window.MarinePets.mountSettings(petsPanel,{admin,value:settings.pets,save:async val=>{const prev=settings.pets;settings.pets=val;try{return await savePublic()}catch(e){settings.pets=prev;throw e}}});
 if(!admin){root.append(button("관리자 로그인",()=>openApp("login")));return}
 const soundPanel=panel("소리");window.MarineAudio?.mount(soundPanel);
 const phonePanel=panel("통신 관리");window.MarinePhone?.mount(phonePanel,client);root._marineOpenPhoneTab=()=>{tabs.find(t=>t.part===phonePanel)?.b.click();window.MarinePhone?.openHistory?.(phonePanel)};
 const installPanel=panel("앱 설치");window.MarinePWA?.mount(installPanel);
 const personnelPanel=panel("인사기록"),internetPanel=panel("인터넷"),newsPanel=panel("신문"),announcePanel=panel("알림"),folderPanel=panel("폴더");
 const form=node("div",null,"ws-form"),name=field(form,"직원증 이름",settings.name),job=field(form,"직원증 분야",settings.field),hist=field(form,"공개 이력 (한 줄에 제목 | 설명)",settings.history.map(x=>x.title+" | "+x.text).join("\n"),true),secret=field(form,"사용자 지정 비밀 검색어 (한 줄에 검색어 | 제목 | 내용)",settings.secrets.map(x=>x.key+" | "+x.title+" | "+x.text).join("\n"),true);
 const newsLabel=node("label","보안 뉴스 폴더"),news=node("select"),auto=node("option","보안뉴스 폴더 전체");auto.value="";news.append(auto);for(const b of securityNewsBooks()){const o=node("option",b.name);o.value=b.slug;news.append(o)}news.value=securityNewsBooks().some(b=>b.slug===settings.newsFolder)?settings.newsFolder:"";newsLabel.append(news);form.append(newsLabel);
 const checkBox=(text,checked)=>{const l=node("label"),c=node("input");c.type="checkbox";c.checked=checked;l.append(c,node("span",text));l.style.display="flex";form.append(l);return c};
 const showNews=checkBox("보안 뉴스 자동 표시",settings.showNews);
 const markLabel=node("label","해군 마크"),markSelect=node("select");
 for(const [val,label] of [["on","표시"],["off","표시 안 함"]]){const o=node("option",label);o.value=val;markSelect.append(o)}
 markSelect.value=settings.showEmblem?"on":"off";markLabel.append(markSelect);
 const markPreview=node("div",null,"ws-emblem-preview");let pendingEmblem=settings.emblemImage,pendingStyle=settings.emblemStyle;
 const styleLabel=node("label","마크 디자인"),styleSelect=node("select");
 for(const [val,label] of [["B","B · 완만한 날개"],["F","F · 날개와 닻"],["G","G · MARINE 로고"],["legacy","기존 마크"],["custom","직접 등록한 PNG"]]){const o=node("option",label);o.value=val;styleSelect.append(o)}
 styleSelect.value=pendingStyle;styleLabel.append(styleSelect);
 function previewMark(){emblemContent(markPreview,pendingEmblem,pendingStyle);styleSelect.value=pendingStyle}
 styleSelect.onchange=()=>{if(styleSelect.value==="custom"&&!pendingEmblem){status.textContent="먼저 PNG를 등록하세요.";styleSelect.value=pendingStyle;return}pendingStyle=styleSelect.value;previewMark()};
 previewMark();markPreview.hidden=!settings.showEmblem;
 markSelect.onchange=()=>{markPreview.hidden=markSelect.value==="off"};
 desktopPanel.className="ws-form";const emblemFile=node("input");emblemFile.type="file";emblemFile.accept="image/png";emblemFile.setAttribute("aria-label","사용 권한이 있는 마크 PNG");emblemFile.onchange=async()=>{try{pendingEmblem=await emblemUpload(emblemFile.files[0]);pendingStyle="custom";previewMark()}catch(e){status.textContent=e.message}};desktopPanel.append(markLabel,styleLabel,markPreview,node("label","마크 이미지 (사용 권한이 있는 PNG)"),emblemFile,button("기본 마크로 복원",()=>{pendingStyle="B";emblemFile.value="";previewMark()}));
 const notices=field(form,"접속 알림 문구 (한 줄에 하나)",(settings.announcements||["오늘도 정상적으로 출근하셨습니다."]).join("\n"),true);
 personnelPanel.append(name.parentElement,job.parentElement,button("사진 편집 및 진급",()=>openApp("profile-edit")));
 internetPanel.append(hist.parentElement,secret.parentElement);
 newsPanel.append(newsLabel,showNews.parentElement);announcePanel.append(notices.parentElement);
 for(const p of [personnelPanel,internetPanel,newsPanel,announcePanel])p.className="ws-form";
 form.append(button("설정 저장",async()=>{settings.name=name.value.trim()||"이아현";settings.field=job.value.trim()||"복수전공중";settings.history=hist.value.split("\n").map(l=>{const [title,...text]=l.split("|");return{title:title.trim(),text:text.join("|").trim()}}).filter(x=>x.title);settings.secrets=secret.value.split("\n").map(l=>{const [key,title,...text]=l.split("|");return{key:key.trim(),title:(title||"").trim(),text:text.join("|").trim()}}).filter(x=>x.key&&x.title);settings.newsFolder=news.value;settings.showNews=showNews.checked;settings.showEmblem=markSelect.value==="on";settings.emblemImage=pendingEmblem;settings.emblemStyle=pendingStyle;settings.announcements=notices.value.split("\n").map(x=>x.trim()).filter(Boolean);settings.showCalendar=true;settings=cleanSettings(settings);try{status.textContent=await savePublic();window.MarineAudio?.play("save");widgets();refreshDrawer()}catch(e){status.textContent=e.message}}));
 const folderForm=node("div",null,"ws-form"),select=node("select");for(const b of books){const op=node("option",b.name);op.value=b.slug;select.append(op)}folderForm.append(node("h3","폴더 관리"),select);const sub=node("div");folderForm.append(sub);
 function folderFields(){sub.replaceChildren();const b=books.find(x=>x.slug===select.value);if(!b)return;const rename=field(sub,"폴더 이름",b.name),parent=parentSelect(sub,b.parent_slug||"",b.slug);if(isNewsRoot(b.slug)){rename.disabled=true;parent.disabled=true;sub.append(node("p","보안기사 편집실의 이름 및 위치는 보호됩니다.","ws-status"))}const short=node("input");short.type="checkbox";short.checked=!isNewsRoot(b.slug)&&settings.shortcuts.includes(b.slug);short.disabled=isNewsRoot(b.slug);const shortcutLabel=node("label",isNewsRoot(b.slug)?"보안기사 폴더는 기록보관소에서만 표시":"하위 폴더도 바탕화면에 표시");shortcutLabel.append(short);sub.append(shortcutLabel);sub.append(button("폴더 설정 저장",async()=>{try{await authenticate();if(!rename.value.trim())throw Error("이름을 입력하세요.");if(!isNewsRoot(b.slug))check(await client.from("books").update({name:rename.value.trim(),parent_slug:parent.value||null}).eq("slug",b.slug).is("archive_deleted_at",null).select("slug").single());settings.shortcuts=settings.shortcuts.filter(x=>x!==b.slug);if(short.checked)settings.shortcuts.push(b.slug);status.textContent=await savePublic();window.MarineAudio?.play("save");await refreshArchive();select.selectedOptions[0].textContent=rename.value.trim()}catch(e){status.textContent=e.message}}))}
 select.onchange=folderFields;folderFields();folderForm.append(button("새 폴더 만들기",()=>openApp("newfolder")),button("기록물 이동 · 관리",()=>openApp("manage")));folderPanel.append(folderForm);root.append(form);
}
window.MarineFolderPath=slug=>admin?folderPath(slug).map(b=>b.name).join(" / "):"";
window.MarineOpenSavedFolder=slug=>{if(admin&&ready)openApp(books.some(b=>b.slug===slug)?"book:"+slug:"read")};
let recordRefresh=Promise.resolve();
window.addEventListener("marine:records-changed",()=>{
 if(!admin||!ready)return;
 recordRefresh=recordRefresh.catch(()=>{}).then(async()=>{
  await refreshArchive();
  const r=await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle();if(!r.error){personnelRank=r.data;refreshDrawer()}
 }).catch(e=>console.warn("기록 새로고침 실패",e));
});
function initTaskbar(){
 for(const [id,kind,label] of [["startMenu","start","시작 메뉴"],["archiveButton","archive","기록보관소"],["terminalButton","terminal","터미널"],["closeAll","closeall","모든 창 닫기"],["loginButton","lock","관리자 로그인"],["exit","logout","로그아웃"]]){
  const b=$(id);if(!b)continue;b.replaceChildren(icon(kind,true));b.title=label;b.setAttribute("aria-label",label);b.classList.add("ws-task-icon");
 }
}
async function init(){
 try{
  if(!window.supabase)throw Error("Supabase 라이브러리 연결을 확인해 주세요.");
  client=window.supabase.createClient(window.SUPABASE_URL,window.SUPABASE_PUBLISHABLE_KEY);window.MarineClient=client;
  try{await authenticate();admin=true}catch{admin=false}
  window.MarineAudio?.auth(admin);
  await Promise.all([loadConfig(),loadData().catch(()=>{})]);loadDischarge();
  if(admin){try{const r=await client.from("marine_personnel").select("rank,merit_points,promotion_threshold").eq("user_id",ADMIN_UID).maybeSingle();if(!r.error)personnelRank=r.data}catch{}}
  $("commanderTop").textContent=admin?"관리자 모드":"공개 열람";$("loginButton").hidden=admin;$("exit").hidden=!admin;
  $("desktop").hidden=false;MarineWindows.init({desktop:$("work"),taskbar:$("tasks")});initTaskbar();
  missionOptions={admin,get:()=>settings.missions,save:async next=>{const prev=settings.missions;settings.missions=next;try{return await savePublic()}catch(e){settings.missions=prev;throw e}}};window.MarineMissions?.start($("work"),missionOptions);
  renderIcons();widgets();buildMenu();ready=true;refreshDrawer();mountSummonHatch();processDischarges();setInterval(processDischarges,1000);try{nightMode(sessionStorage.getItem("marine-night-mode")==="dark")}catch{nightMode(false)}
  client.auth.onAuthStateChange((_event,session)=>{if(loginBusy&&!admin&&session?.user?.id===ADMIN_UID)return;if(ready&&((admin&&session?.user?.id!==ADMIN_UID)||(!admin&&session?.user?.id===ADMIN_UID))){try{sessionStorage.setItem("marine-auth-sound",admin?"logout":"login")}catch{}ready=false;$("desktop").hidden=true;location.reload()}});
  if(window.MarineBoot)await window.MarineBoot.finish();else $("boot-screen").hidden=true;
  window.MarineAudio?.play("bootReady");
  window.MarineExtras?.announce($("desktop"),settings.announcements||["오늘도 정상적으로 출근하셨습니다."]);pendingRewards();checkScheduleMails();if(admin)showAttendance();
  try{window.MarineWeather?.start($("work"))}catch(e){console.warn("배경 효과 시작 실패",e)}
  try{window.MarinePets?.start($("work"),settings.pets,admin)}catch(e){console.warn("캐릭터 모듈 시작 실패",e)}
  routePhone();
 }catch(e){window.MarineAudio?.play("error");$("desktop").hidden=true;$("boot-status").textContent="시스템을 시작하지 못했습니다. "+e.message;$("retry").hidden=false;$("boot-screen").classList.add("boot-error")}
}
$("restoreDayMode").onclick=()=>nightMode(false);
$("retry").onclick=()=>location.reload();
$("closeAll").onclick=async()=>{const b=$("closeAll");b.disabled=true;try{setDrawer(false);await MarineWindows.closeAll()}finally{b.disabled=false}};
$("archiveButton").onclick=()=>openApp("read");
$("terminalButton").onclick=()=>openApp("terminal");
$("loginButton").onclick=()=>openApp("login");
$("exit").onclick=async()=>{if(!admin||!confirm("관리자 로그아웃 하시겠습니까?"))return;try{await authenticate();check(await client.auth.signOut());location.reload()}catch(e){alert(e.message)}};
$("startMenu").onclick=()=>{const m=$("work-menu");m.hidden=!m.hidden;$("startMenu").setAttribute("aria-expanded",String(!m.hidden))};
$("work-grid").ondragover=e=>{if(admin&&dragged)e.preventDefault()};$("work-grid").ondrop=dropIcon;
$("work-grid").oncontextmenu=e=>{e.preventDefault();showContext(e.clientX,e.clientY,null)};
$("work").oncontextmenu=e=>{if(e.target===$("work")){e.preventDefault();showContext(e.clientX,e.clientY,null)}};
document.addEventListener("pointerdown",e=>{if(contextMenu&&!contextMenu.contains(e.target))clearContext();if(!$("work-menu").hidden&&!$("work-menu").contains(e.target)&&!$("startMenu").contains(e.target)){$("work-menu").hidden=true;$("startMenu").setAttribute("aria-expanded","false")}});
window.addEventListener("resize",()=>{if(ready){placeItems();positionSummonHatch();syncMobileWidgets()}});
function tick(){$("clock").textContent=new Date().toLocaleTimeString("ko-KR",{hour:"2-digit",minute:"2-digit",hour12:false})}tick();setInterval(tick,1000);
init();
})();
