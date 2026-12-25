/* Optional, administrator-only phone push settings. No browser secrets. */
(()=>{
"use strict";
const FLAG="marine-phone-push-v1",SW="/marine-push-sw.js";
const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
const supports=()=>isSecureContext&&"serviceWorker"in navigator&&"PushManager"in window&&"Notification"in window;
const toBytes=value=>{const s=atob(value.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(value.length/4)*4,"="));return Uint8Array.from(s,c=>c.charCodeAt(0))};
const opts=[["mail","새 우편"],["mission","임무 마감 전날·당일"],["contact","상급자 연락"],["details","잠금화면에 우편 제목·임무 이름 표시"]];
function mount(root,client){
 root.className="ws-form";root.append(el("h3","휴대폰 알림"));
 const note=el("p","MARINE OS 앱 또는 휴대폰 브라우저에서 관리자 로그인 후 알림을 허용하세요. 블로그를 닫아도 발송 서버가 켜져 있으면 알림을 받을 수 있습니다.");
 const status=el("p","설정을 불러오는 중…");status.setAttribute("role","status");root.append(note,status);
 const values={};for(const [key,label] of opts){const line=el("label"),c=el("input");c.type="checkbox";c.checked=key!=="details";line.style.display="flex";line.append(c,el("span",label));root.append(line);values[key]=c}
 const enable=el("button","이 휴대폰 알림 켜기 / 설정 저장"),test=el("button","테스트 알림 보내기"),disable=el("button","이 기기 알림 끄기"),history=el("div");for(const b of [enable,test,disable])b.type="button";root.append(enable,test,disable,el("h3","최근 연락 기록"),history);
 test.disabled=disable.disabled=true;let active=null,reg=null,busy=false;
 const settings=()=>Object.fromEntries(opts.map(([k])=>[k,values[k].checked]));
 const invoke=async(body)=>{const {data,error}=await client.functions.invoke("marine-phone-push",{body});if(error)throw Error("발송 서버 연결 실패. Supabase 함수와 SQL 설치 상태를 확인하세요.");if(!data?.ok)throw Error(data?.error||"알림 설정에 실패했습니다.");return data};
 const setBusy=v=>{busy=v;enable.disabled=v;test.disabled=v||!active;disable.disabled=v||!active};
 function renderHistory(rows){history.replaceChildren();if(!rows?.length){history.append(el("p","아직 발송된 연락이 없습니다."));return}for(const row of rows){const item=el("section"),title=el("strong",row.title),body=el("p",row.body),time=el("small",new Date(row.sent_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"}));item.style.borderBottom="1px solid var(--line,#889c97)";item.append(title,time,body);history.append(item)}}
 async function registration(){return await navigator.serviceWorker.register(SW,{scope:"/"})}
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
window.MarinePhone={mount};
})();
