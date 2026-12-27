/* Optional, administrator-only phone push settings. No browser secrets. */
(()=>{
"use strict";
const FLAG="marine-phone-push-v1",SW="/marine-push-sw.js";
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
const supports=()=>isSecureContext&&"serviceWorker"in navigator&&"PushManager"in window&&"Notification"in window;
const toBytes=value=>{const s=atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"="));return Uint8Array.from(s,c=>c.charCodeAt(0))};
const opts=[["mail","새 우편"],["mission","임무 마감 전날·당일"],["contact","대장님 연락 (출근·일상·취침)"],["details","잠금화면에 우편 제목·임무 이름 표시"]];
function mountDevice(root,client,openHistory){
 root.className="ws-form";root.append(el("h3","이 기기의 알림"));
 const note=el("p","전역 발송 규칙과 별도로 이 기기의 수신 종류를 선택할 수 있습니다.");
 const status=el("p","설정을 불러오는 중…");status.setAttribute("role","status");root.append(note,status);
 const values={};for(const [key,label] of opts){const line=el("label"),c=el("input");c.type="checkbox";c.checked=key!=="details";line.style.display="flex";line.append(c,el("span",label));root.append(line);values[key]=c}
 const enable=el("button","이 휴대폰 알림 켜기 / 설정 저장"),test=el("button","테스트 알림 보내기"),disable=el("button","이 기기 알림 끄기"),history=el("div");for(const b of [enable,test,disable])b.type="button";const clearSystem=el("button","이 기기 알림창 비우기"),manage=el("button","연락 기록 관리");clearSystem.type=manage.type="button";manage.onclick=()=>openHistory?.();root.append(enable,test,disable,clearSystem,el("h3","최근 연락 기록"),manage,history);
 test.disabled=disable.disabled=true;let active=null,reg=null,busy=false;
 const settings=()=>Object.fromEntries(opts.map(([k])=>[k,values[k].checked]));
 const invoke=async(body)=>{const {data,error}=await client.functions.invoke("marine-phone-push",{body});if(error)throw Error("발송 서버 연결 실패. Supabase 함수와 SQL 설치 상태를 확인하세요.");if(!data?.ok)throw Error(data?.error||"알림 설정에 실패했습니다.");return data};
 const setBusy=v=>{busy=v;enable.disabled=v;test.disabled=v||!active;disable.disabled=v||!active};
 function renderHistory(rows){history.replaceChildren();if(!rows?.length){history.append(el("p","아직 발송된 연락이 없습니다."));return}for(const row of rows){const item=el("section"),title=el("strong",row.title),body=el("p",row.body),time=el("small",new Date(row.sent_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"}));item.style.borderBottom="1px solid var(--line,#889c97)";const contactIcon={"사카즈키":"sakazuki","보르살리노":"borsalino","쿠잔":"kuzan"}[String(row.title).split(" · ")[0]];if(contactIcon){const icon=el("img");icon.src="/assets/images/marine-os/push-"+contactIcon+".png";icon.alt="";icon.width=28;icon.height=28;icon.style.cssText="image-rendering:pixelated;vertical-align:middle;margin-right:8px";item.append(icon)}item.append(title,time,body);history.append(item)}}
 root._marineRefreshHistory=async()=>{if(!active)return;try{const result=await invoke({op:"status",endpoint:active.endpoint});renderHistory(result.active?result.history:[])}catch(e){status.textContent=e.message}};
 async function registration(){return await navigator.serviceWorker.register(SW,{scope:"/"})}
 clearSystem.onclick=async()=>{if(busy)return;setBusy(true);clearSystem.disabled=true;try{if(!supports())throw Error("이 브라우저에서는 알림창을 관리할 수 없습니다.");const worker=reg||await registration();if(typeof worker.getNotifications!=="function")throw Error("이 기기는 알림창 비우기를 지원하지 않습니다.");const notices=await worker.getNotifications();notices.forEach(n=>n.close());window.MarinePWA?.clearBadge?.();status.textContent="이 기기의 MARINE OS 알림 "+notices.length+"개를 닫았습니다. 연락 기록은 별도로 유지됩니다."}catch(e){status.textContent=e.message}finally{clearSystem.disabled=false;setBusy(false)}};
 async function fetchStatus(){if(!supports()){status.textContent="이 브라우저는 웹 푸시를 지원하지 않습니다. HTTPS Chrome에서 열어 주세요.";enable.disabled=true;return}
 try{reg=await registration();const sub=await reg.pushManager.getSubscription();if(!sub){status.textContent="이 기기의 알림이 꺼져 있습니다.";return}
 const data=await invoke({op:"status",endpoint:sub.endpoint});active=data.active?sub:null;
 if(active){for(const [k] of opts)values[k].checked=!!data.settings[k];renderHistory(data.history);status.textContent=Notification.permission==="granted"?"이 기기의 휴대폰 알림이 켜져 있습니다.":"기기 알림 권한이 차단되어 있습니다."}else status.textContent="이 기기는 발송 서버에 등록되어 있지 않습니다.";
 }catch(e){status.textContent=e.message}finally{setBusy(false)}}
 enable.onclick=async()=>{if(busy)return;setBusy(true);try{
  if(!supports())throw Error("HTTPS Chrome에서 열어 주세요.");
  const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
  if(permission!=="granted")throw Error("앱 또는 브라우저의 알림 권한을 허용해 주세요.");
  const key=await invoke({op:"key"});reg=await registration();await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();const bytes=toBytes(key.publicKey);
  if(sub?.options?.applicationServerKey&&String(new Uint8Array(sub.options.applicationServerKey))!==String(bytes)){await sub.unsubscribe();sub=null}
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  await invoke({op:"register",subscription:sub.toJSON(),settings:settings()});active=sub;
  try{localStorage.setItem(FLAG,"1")}catch{}status.textContent="등록 완료. 테스트 알림을 보내 보세요.";
 }catch(e){status.textContent=e.message}finally{setBusy(false)}};
 test.onclick=async()=>{if(!active||busy)return;setBusy(true);try{await invoke({op:"test",endpoint:active.endpoint});status.textContent="테스트 알림 발송 요청 성공. 휴대폰 알림창을 확인하세요."}catch(e){status.textContent=e.message}finally{setBusy(false)}};
 disable.onclick=async()=>{if(!active||busy)return;setBusy(true);try{const sub=active;let removed=true;try{await invoke({op:"remove",endpoint:sub.endpoint})}catch{removed=false}await sub.unsubscribe();active=null;try{localStorage.removeItem(FLAG)}catch{}status.textContent=removed?"이 기기의 알림을 껐습니다.":"이 기기의 구독은 해제했습니다. 서버 등록은 연결 복구 후 자동 정리됩니다.";history.replaceChildren()}catch(e){status.textContent=e.message}finally{setBusy(false)}};
 fetchStatus();
}

function mount(root,client){
 root.className="ws-form mc-control";
 const mk=(tag,cls,text)=>{const e=el(tag,text);if(cls)e.className=cls;return e};
 const btn=(label,fn)=>{const b=el("button",label);b.type="button";b.onclick=fn;return b};
 const header=mk("div","mc-head"),title=el("h3","통신 관리"),status=mk("p","mc-status","서버 설정을 불러오는 중…");
 status.setAttribute("role","status");
 const reload=btn("새로고침",()=>refresh(true));header.append(title,reload);
 const nav=mk("div","mc-tabs"),area=mk("div","mc-area"),device=mk("div","mc-device");
 root.replaceChildren(header,status,nav,area,device);
 let data=null,busy=false,tab="rules",deviceMounted=false,rulesDirty=false,dialogueDirty=false,selectedChar="sakazuki",selectedTopic="arrival",filterKind="all",filterStatus="all";
 const names={sakazuki:"사카즈키",borsalino:"보르살리노",kuzan:"쿠잔"};
 const tabs=[["rules","발송 규칙"],["plan","통신 예정"],["history","연락 기록"],["dialogue","대사 관리"],["device","기기 설정"]];
 const textStatus=v=>status.textContent=v;
 async function invoke(body){
  const {data:result,error}=await client.functions.invoke("marine-phone-push",{body});
  if(error){let message="통신 관리 서버 연결 실패. SQL 및 Edge Function 업데이트를 확인하세요.";try{const response=await error.context?.json?.();if(typeof response?.error==="string")message=response.error}catch{}throw Error(message)}
  if(!result?.ok)throw Error(result?.error||"서버 요청 실패");return result
 }
 const dirty=()=>rulesDirty||dialogueDirty;
 function canLeave(){return !dirty()||confirm("저장하지 않은 변경 사항을 버릴까요?")}
 function selectTab(id){
  if(busy||id===tab)return;if(!canLeave())return;rulesDirty=dialogueDirty=false;tab=id;render()
 }
 for(const [id,label] of tabs){const b=btn(label,()=>selectTab(id));b.dataset.tab=id;nav.append(b)}
 function lock(v){busy=v;reload.disabled=v;nav.querySelectorAll("button").forEach(b=>b.disabled=v);area.querySelectorAll("button,input,select,textarea").forEach(b=>{if(v){b.dataset.wasDisabled=b.disabled?"1":"0";b.disabled=true}else if("wasDisabled" in b.dataset){b.disabled=b.dataset.wasDisabled==="1";delete b.dataset.wasDisabled}})}
 async function refresh(ask=false){
  if(busy||(ask&&!canLeave()))return;
  lock(true);try{const result=await invoke({op:"control"});data=result;rulesDirty=dialogueDirty=false;textStatus("등록 기기 "+data.deviceCount+"대 · 한국 시간 기준");render()}
  catch(e){textStatus(e.message);if(!data&&tab!=="device")area.replaceChildren(el("p","서버 설정을 불러오지 못했습니다. 업데이트 후 다시 시도해 주세요."))}
  finally{lock(false)}
 }
 const time=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
 const minute=v=>/^\d\d:\d\d$/.test(v)?Number(v.slice(0,2))*60+Number(v.slice(3)):NaN;
 const field=(parent,label,input)=>{const l=el("label",label);l.append(input);parent.append(l);return input};
 function timeInput(m,min,max){const input=el("input");input.type="time";input.step=300;input.min=min;input.max=max;input.value=time(m);input.required=true;return input}
 function numberInput(value,min,max,step=1){const n=el("input");n.type="number";n.min=min;n.max=max;n.step=step;n.required=true;n.value=value;return n}
 function iconFor(title){const c=Object.keys(names).find(k=>String(title).startsWith(names[k]));if(!c)return null;const im=el("img");im.src="/assets/images/marine-os/push-"+c+".png";im.alt="";im.width=28;im.height=28;im.className="mc-icon";return im}
 function renderRules(){
  const r=data.rules,group=mk("div","mc-rule-group"),checks={},times={};area.append(el("p","전체 등록 기기에 적용되는 발송 규칙입니다. 기기 설정의 수신 허용도 켜져 있어야 합니다."),group);
  const row=(key,label,desc,at,min,max)=>{const box=mk("div","mc-rule"),l=mk("label","mc-check"),c=el("input");c.type="checkbox";c.checked=r.enabled[key];checks[key]=c;l.append(c,el("strong",label));box.append(l);if(at!=null){const input=timeInput(at,min,max);input.setAttribute("aria-label",label+" 발송 시간");times[key]=input;box.append(input)}box.append(mk("small","mc-desc",desc));group.append(box)};
  for(const c of Object.keys(names))row(c,names[c]+" 출근","매일 · 지정 시각부터 30분 이내",r.arrival[c],"06:00","20:00");
  row("daily","일상 및 업무 연락","출근 이후 무작위 발송");
  const frequency=mk("div","mc-frequency");
  const count=field(frequency,"하루 일상 연락 최대 횟수",numberInput(r.dailyCount,0,3));
  const min=field(frequency,"최소 간격 (분)",numberInput(r.minGap,120,360,5));
  const max=field(frequency,"최대 간격 (분)",numberInput(r.maxGap,120,360,5));group.append(frequency);
  row("night","취침 인사","00:00 · 한 명, 이후 오전 6시까지 캐릭터 연락 없음");
  row("before","임무 마감 전날","미완료 임무별 1회 · 오후 9시까지",r.beforeAt,"06:00","20:55");
  row("today","임무 마감 당일","미완료 임무별 1회 · 오후 9시까지",r.todayAt,"06:00","20:55");
  row("mail","새 우편","등록 후 최근 48시간 이내 우편별 1회 · 수시");
  group.oninput=()=>{rulesDirty=true;textStatus("변경 사항이 아직 저장되지 않았습니다.")};
  area.append(btn("발송 규칙 저장",async()=>{
   if(busy)return;
   const next={enabled:Object.fromEntries(Object.entries(checks).map(([k,v])=>[k,v.checked])),arrival:Object.fromEntries(Object.keys(names).map(k=>[k,minute(times[k].value)])),beforeAt:minute(times.before.value),todayAt:minute(times.today.value),dailyCount:Number(count.value),minGap:Number(min.value),maxGap:Number(max.value)};
   const inputs=group.querySelectorAll("input");if([...inputs].some(e=>!e.checkValidity())||next.maxGap<next.minGap||next.arrival.borsalino-next.arrival.sakazuki<30||next.arrival.kuzan-next.arrival.borsalino<30){textStatus("발송 시각은 5분 단위, 세 출근 시간은 순서대로 30분 이상 간격을 두어 주세요. 최소 간격은 최대 간격 이하여야 합니다.");return}
   lock(true);try{await invoke({op:"save_rules",rules:next,version:data.rulesVersion});rulesDirty=false;const fresh=await invoke({op:"control"});data=fresh;render();textStatus("발송 규칙 저장 완료 · 이미 보낸 알림은 다시 발송하지 않습니다.")}
   catch(e){textStatus(e.message)}finally{lock(false)}
  }));
 }
 function renderPlans(){
  area.append(el("h4",data.day+" 통신 예정"),el("p","예정 시각은 서버가 확인을 시작할 시간입니다. 실제 도착 시간은 수신 상태·중복 방지에 따라 달라집니다."));
  if(!data.plans.length)area.append(el("p","오늘 예정된 연락이 없습니다."));
  for(const p of data.plans){const row=mk("article","mc-entry"),top=mk("div","mc-entry-head"),timeEl=mk("strong","mc-time",p.time),icon=iconFor(p.title);top.append(timeEl);if(icon)top.append(icon);top.append(el("strong",p.title));row.append(top,mk("small","mc-desc",p.status+" · "+p.sent+"/"+p.devices+"대 발송"+(p.failed?" · 실패 "+p.failed+"대":"")));area.append(row)}
  area.append(el("p",data.rules.enabled.mail?"새 우편: 도착 시 수시 확인 (시간 미정)":"새 우편 알림: 꺼짐"));
 }
 async function dismissHistory(row){
  if(busy||!confirm(row?"이 연락 기록을 목록에서 지울까요?":"모든 기기의 기존 연락 기록을 목록에서 지울까요? 이후 알림은 계속 표시됩니다."))return;
  lock(true);try{
   await invoke(row?{op:"dismiss_history",deviceId:row.deviceId,eventKey:row.eventKey}:{op:"dismiss_history",all:true});
   data=await invoke({op:"control"});render();device._marineRefreshHistory?.();
   textStatus(row?"연락 기록을 지웠습니다.":"기존 연락 기록을 모두 지웠습니다.");
  }catch(e){textStatus(e.message)}finally{lock(false)}
 }
 function renderHistory(){
  const bar=mk("div","mc-filters"),kind=el("select"),outcome=el("select");
  const populate=(sel,options,value)=>{for(const [v,label] of options){const op=el("option",label);op.value=v;sel.append(op)}sel.value=value};
  populate(kind,[["all","전체 종류"],["contact","대장님 연락"],["mission","임무"],["mail","우편"],["test","테스트"]],filterKind);
  populate(outcome,[["all","전체 상태"],["sent","발송 성공"],["failed","발송 실패"],["pending","미발송·처리 대기"],["unknown","미확인"]],filterStatus);
  kind.setAttribute("aria-label","알림 종류");outcome.setAttribute("aria-label","발송 상태");kind.onchange=()=>{filterKind=kind.value;render()};outcome.onchange=()=>{filterStatus=outcome.value;render()};bar.append(kind,outcome);const clear=btn("전체 기록 지우기",()=>dismissHistory(null));clear.disabled=!data.history.length;
  area.append(el("p","전체 등록 기기의 최근 100건 · 기록을 지워도 알림 발송 설정과 중복 방지는 유지됩니다."),clear,bar);
  const rows=data.history.filter(r=>(filterKind==="all"||r.kind===filterKind)&&(filterStatus==="all"||r.status===filterStatus));
  if(!rows.length)area.append(el("p","해당 기록이 없습니다."));
  for(const r of rows){const item=mk("article","mc-entry"),top=mk("div","mc-entry-head"),icon=iconFor(r.title);if(icon)top.append(icon);top.append(el("strong",r.title),mk("span","mc-outcome "+r.status,({sent:"발송 성공",failed:"발송 실패",pending:"미발송·처리 대기",unknown:"미확인"})[r.status]||"미확인"));const remove=btn("×",()=>dismissHistory(r));remove.className="mc-history-remove";remove.setAttribute("aria-label","연락 기록 지우기: "+r.title);remove.title="이 기록 지우기";top.append(remove);item.append(top,mk("small","mc-desc",new Date(r.sent_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" · "+r.device),mk("p","mc-message",r.body));area.append(item)}
 }
 function renderDialogue(){
  const cSel=el("select"),tSel=el("select"),form=mk("div","mc-dialogue"),c=data.catalog.find(x=>x.id===selectedChar)||data.catalog[0];
  for(const char of data.catalog){const op=el("option",char.name);op.value=char.id;cSel.append(op)}cSel.value=c.id;
  const topic=c.topics.find(x=>x.id===selectedTopic)||c.topics[0];for(const t of c.topics){const op=el("option",t.label);op.value=t.id;tSel.append(op)}tSel.value=topic.id;
  const switchTo=(id,value)=>{if(!canLeave()){cSel.value=c.id;tSel.value=topic.id;return}dialogueDirty=false;if(id==="c")selectedChar=value;else selectedTopic=value;render()};
  cSel.onchange=()=>switchTo("c",cSel.value);tSel.onchange=()=>switchTo("t",tSel.value);
  const selRow=mk("div","mc-filters");field(selRow,"발신자",cSel);field(selRow,"상황",tSel);form.append(selRow);
  const current=data.dialogues?.[c.id]?.[topic.id],textarea=el("textarea");textarea.rows=8;textarea.maxLength=4850;textarea.value=(current||topic.lines).join("\n");textarea.setAttribute("aria-label","상황별 대사");
  form.append(el("p",current?"사용자 수정 대사":"기본 대사"),textarea,mk("small","mc-desc","한 줄에 대사 하나 · 1~30개 · 한 줄 최대 160자. 줄을 추가·수정·삭제할 수 있습니다."));
  if(["empty","done","start","early","half","near","pending","late"].includes(topic.id))form.append(mk("small","mc-desc","{count} 남은 임무 수 / {progress} 진행률 숫자 / {overdue} 기한 초과 수. 발송 시 실제 값으로 바뀝니다."));
  textarea.oninput=()=>{dialogueDirty=true;textStatus("변경 사항이 아직 저장되지 않았습니다.")};
  async function save(reset){
   if(busy||reset&&!confirm("이 상황의 대사를 기본값으로 되돌릴까요?"))return;
   const lines=textarea.value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
   if(!reset&&(lines.length<1||lines.length>30||lines.some(x=>x.length>160))){textStatus("대사를 1~30개, 각 160자 이내로 입력해 주세요.");return}
   lock(true);try{await invoke({op:"save_dialogue",character:c.id,topic:topic.id,version:data.dialoguesVersion,reset,lines:reset?undefined:lines});dialogueDirty=false;data=await invoke({op:"control"});render();textStatus(reset?"기본 대사 복원 완료":"대사 저장 완료")}
   catch(e){textStatus(e.message)}finally{lock(false)}
  }
  const actions=mk("div","mc-actions");actions.append(btn("대사 저장",()=>save(false)),btn("기본값 복원",()=>save(true)));form.append(actions);area.append(form)
 }
 function render(){
  for(const b of nav.querySelectorAll("button"))b.setAttribute("aria-selected",String(b.dataset.tab===tab));
  device.hidden=tab!=="device";area.hidden=tab==="device";if(tab==="device"){if(!deviceMounted){deviceMounted=true;mountDevice(device,client,()=>selectTab("history"))}else device._marineRefreshHistory?.();return}
  area.replaceChildren();if(!data){area.append(el("p","서버 설정을 불러오고 있습니다."));return}
  if(tab==="rules")renderRules();else if(tab==="plan")renderPlans();else if(tab==="history")renderHistory();else renderDialogue()
 }
 root._marineShowContactHistory=()=>{if(tab!=="history"&&canLeave()){rulesDirty=dialogueDirty=false;tab="history";if(!busy)render()}};
 render();refresh();
}
window.MarinePhone={mount,openHistory:root=>root?._marineShowContactHistory?.()};
})();
