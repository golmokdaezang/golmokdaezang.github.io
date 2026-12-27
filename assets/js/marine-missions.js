/* Hidden mission roll-down board; uses the existing workstation public settings. */
(() => {
"use strict";
const kinds=["main","special","weekly","daily"], labels={main:"주요 임무",special:"특별 임무",weekly:"주간 임무",daily:"일일 임무"};
const txt=(v,n)=>typeof v==="string"?v.trim().slice(0,n):"",id=()=>globalThis.crypto?.randomUUID?.()||"mission-"+Date.now()+"-"+Math.random().toString(36).slice(2,9);
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const button=(text,fn)=>{const b=node("button",null,text);b.type="button";b.onclick=fn;return b};
function clean(raw){const seen=new Set();return (Array.isArray(raw)?raw:[]).slice(0,100).filter(x=>x&&txt(x.id,80)&&txt(x.title,100)&&!seen.has(x.id)&&seen.add(x.id)).map(x=>({id:txt(x.id,80),title:txt(x.title,100),kind:kinds.includes(x.kind)?x.kind:"daily",date:/^\d{4}-\d{2}-\d{2}$/.test(x.date||"")?x.date:"",done:!!x.done,progress:Number.isFinite(x.progress)?Math.max(0,Math.min(100,Math.round(x.progress/5)*5)):null,completedAt:typeof x.completedAt==="string"?x.completedAt.slice(0,30):"",steps:(Array.isArray(x.steps)?x.steps:[]).slice(0,30).map(t=>({title:txt(t?.title,100),done:!!t?.done})).filter(t=>t.title)})).map(x=>({...x,done:x.steps.length?x.steps.every(t=>t.done):x.done}))}
let board,inner,rope,opts,opened=false,busy=false,drag=null,editingDate="";
function relativeDate(days){
 const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
 const part=t=>Number(parts.find(p=>p.type===t).value);
 return new Date(Date.UTC(part("year"),part("month")-1,part("day")+days)).toISOString().slice(0,10);
}
function validDate(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;const stamp=new Date(value+"T00:00:00Z");return Number.isFinite(stamp.getTime())&&stamp.toISOString().slice(0,10)===value}
function setDateEditor(mid,open){if(busy||!opts?.admin)return;editingDate=open?mid:"";render();const panel=inner.querySelector(".mm-date-editor");if(panel)panel.scrollIntoView({block:"nearest"});else Array.from(inner.querySelectorAll(".mm-date-toggle")).find(b=>b.dataset.missionId===mid)?.focus({preventScroll:true})}
function dateEditor(m){
 const panel=node("div","mm-date-editor"),heading=node("strong",null,"임무 일정 변경"),choices=node("div","mm-date-choices"),form=node("form","mm-date-form"),label=node("label",null,"날짜 직접 선택"),input=node("input"),actions=node("div","mm-date-actions"),status=node("p","mm-date-status","");
 panel.setAttribute("role","group");panel.setAttribute("aria-label",m.title+" 일정 변경");
 async function change(value){
  if(busy||!opts?.admin)return;
  if(!validDate(value)){status.textContent="올바른 날짜를 선택해 주세요.";return}
  const list=data(),target=list.find(x=>x.id===m.id);if(!target)return;
  if(target.date===value){status.textContent="현재와 같은 날짜입니다.";return}
  target.date=value;
  panel.querySelectorAll("button,input").forEach(el=>el.disabled=true);status.textContent="저장 중…";
  const ok=await commit(list,false,true);
  if(ok){const feedback=inner.querySelector(".mm-status");if(feedback)feedback.textContent="임무 일정 변경 완료 · "+value}
  else if(panel.isConnected){panel.querySelectorAll("button,input").forEach(el=>el.disabled=false);status.textContent="저장하지 못했습니다. 날짜를 다시 확인해 주세요."}
 }
 for(const [name,days] of [["내일",1],["3일 뒤",3],["일주일 뒤",7]]){const b=button(name,()=>change(relativeDate(days)));b.title=relativeDate(days);choices.append(b)}
 input.type="date";input.required=true;input.value=m.date||relativeDate(1);label.append(input);
 const save=node("button",null,"변경");save.type="submit";actions.append(save,button("취소",()=>setDateEditor(m.id,false)));form.append(label,actions);
 form.onsubmit=e=>{e.preventDefault();change(input.value)};
 panel.append(heading,node("small","mm-date-hint","오늘 기준으로 미루기"),choices,form,status);return panel
}
function data(){return clean(opts?.get())}
function state(v,animate=true){if(!board)return;opened=v;board.style.transition=animate?"transform .32s cubic-bezier(.2,.8,.3,1)":"none";board.style.transform=v?"translate(-50%,0)":"translate(-50%,-100%)";rope.setAttribute("aria-expanded",String(v));inner.inert=!v}
async function commit(next,completed=false,closeEditor=false){if(busy||!opts?.admin)return false;busy=true;try{await opts.save(clean(next));if(closeEditor)editingDate="";render();window.dispatchEvent(new CustomEvent("marine:missions-changed"));if(completed){completed.all=next.length>0&&next.every(m=>m.done);window.MarinePets?.notify("mission");window.dispatchEvent(new CustomEvent("marine:mission-completed",{detail:completed}))}return true}catch(e){const s=board.querySelector(".mm-status");if(s)s.textContent=e.message||"저장 실패";return false}finally{busy=false}}
function toggle(mid,step){if(!opts?.admin||busy)return;const list=data(),m=list.find(x=>x.id===mid);if(!m)return;const old=m.done;if(Number.isInteger(step)){if(!m.steps[step])return;m.steps[step].done=!m.steps[step].done;m.done=m.steps.every(x=>x.done)}else{m.done=!m.done;m.steps.forEach(t=>t.done=m.done)}if(!old&&m.done&&!m.completedAt){m.completedAt=new Date().toISOString();return commit(list,{id:m.id,title:m.title})}window.MarineAudio?.play("taskCheck");return commit(list,false)}
// A manual estimate is independent of the checklist and never completes a mission.
function progressOf(m){return m.done?100:m.progress!==null&&Number.isFinite(m.progress)?m.progress:m.steps.length?Math.round(100*m.steps.filter(t=>t.done).length/m.steps.length):0}
function progressEditor(m){
 const wrap=node("div","mm-estimate"),head=node("div","mm-estimate-head"),label=node("span",null,"진행률"),value=node("output",null,progressOf(m)+"%");
 head.append(label,value);wrap.append(head);
 if(!opts.admin||m.done){const track=node("div","mm-progress"),bar=node("i");bar.style.width=progressOf(m)+"%";track.append(bar);wrap.append(track);return wrap}
 const slider=node("input","mm-estimate-range");slider.type="range";slider.min="0";slider.max="100";slider.step="5";
 slider.value=String(Math.round(progressOf(m)/5)*5);slider.setAttribute("aria-label",m.title+" 진행률");
 const paint=(v)=>{value.textContent=v+"%";slider.style.setProperty("--mm-value",v+"%")};
 paint(progressOf(m));slider.oninput=()=>paint(Number(slider.value));
 const hint=node("div","mm-estimate-hint"),mode=node("small",null,m.progress===null?"체크리스트 기준":"직접 설정"),reset=button("체크 기준",()=>save(null));reset.disabled=m.progress===null;hint.append(mode,reset);
 async function save(v){
  if(!opts?.admin||busy){slider.value=String(Math.round(progressOf(m)/5)*5);paint(progressOf(m));return}
  const list=data(),target=list.find(x=>x.id===m.id);if(!target||target.done)return;
  if(target.progress===v)return;target.progress=v;
  slider.disabled=reset.disabled=true;mode.textContent="저장 중…";
  if(!await commit(list)){slider.disabled=false;reset.disabled=m.progress===null;slider.value=String(Math.round(progressOf(m)/5)*5);paint(progressOf(m));mode.textContent="저장 실패 · 다시 시도"}
 }
 slider.onchange=()=>save(Number(slider.value));
 wrap.append(slider,hint);return wrap
}
function render(){if(!inner)return;const scroll=inner.querySelector(".mm-body")?.scrollTop||0;const list=data(),head=node("div","mm-title");head.append(node("strong",null,"MISSION BOARD"),button("접기",()=>state(false)));inner.replaceChildren(head);
 const body=node("div","mm-body");inner.append(body);
 for(const kind of kinds){const group=node("section","mm-group "+(kind==="main"?"mm-main":"")),rows=list.filter(x=>x.kind===kind);group.append(node("h3",null,labels[kind]));if(!rows.length){group.append(node("p","mm-empty","등록된 임무 없음"));body.append(group);continue}
 for(const m of rows){const row=node("article","mm-card"),title=node("div","mm-row"),c=node("input");c.type="checkbox";c.checked=m.done;c.disabled=!opts.admin;c.setAttribute("aria-label",m.title+" 완료");c.onchange=async()=>{c.checked=m.done;await toggle(m.id)};title.append(c,node("strong",m.done?"mm-done":"",m.title));if(opts.admin){const postpone=button("미루기",()=>setDateEditor(m.id,editingDate!==m.id));postpone.className="mm-date-toggle";postpone.dataset.missionId=m.id;postpone.setAttribute("aria-label",m.title+" 일정 변경");postpone.setAttribute("aria-expanded",String(editingDate===m.id));title.append(postpone,button("×",()=>{if(!busy&&confirm("임무를 삭제할까요?"))commit(data().filter(x=>x.id!==m.id),false,editingDate===m.id)}))}row.append(title);if(m.date)row.append(node("small",null,m.date));if(opts.admin&&editingDate===m.id)row.append(dateEditor(m));
 row.append(progressEditor(m));if(m.steps.length){const n=m.steps.filter(t=>t.done).length;row.append(node("small",null,n+" / "+m.steps.length+" 완료"));m.steps.forEach((t,i)=>{const l=node("label","mm-step"),ch=node("input");ch.type="checkbox";ch.checked=t.done;ch.disabled=!opts.admin;ch.onchange=async()=>{ch.checked=t.done;await toggle(m.id,i)};l.append(ch,node("span",t.done?"mm-done":"",t.title));row.append(l)})}group.append(row)}
 body.append(group)}
 if(opts.admin){const form=node("form","mm-form"),title=node("input"),kind=node("select"),date=node("input"),steps=node("textarea");title.placeholder="임무 제목";title.required=true;title.maxLength=100;for(const k of kinds){const o=node("option",null,labels[k]);o.value=k;kind.append(o)}date.type="date";steps.placeholder="세부 임무 (한 줄에 하나)";steps.rows=3;steps.maxLength=3000;const submit=node("button",null,"임무 등록");submit.type="submit";form.append(node("strong",null,"새 임무"),title,kind,date,steps,submit);form.onsubmit=e=>{e.preventDefault();if(!title.value.trim()||busy)return;commit([...data(),{id:id(),title:title.value,kind:kind.value,date:date.value,done:false,steps:steps.value.split("\n").filter(x=>x.trim()).map(title=>({title,done:false}))}])};body.append(form)}
 const status=node("p","mm-status","");status.setAttribute("role","status");inner.append(status);body.scrollTop=scroll}
function start(work,options){if(board)return;opts=options;board=node("aside","mm-board");board.id="marine-mission-board";inner=node("div","mm-paper");rope=button("",()=>{});rope.className="mm-rope";rope.setAttribute("aria-label","임무게시판 밧줄: 아래로 당기거나 눌러 열기");rope.innerHTML='<svg width="24" height="58" viewBox="0 0 24 58" shape-rendering="crispEdges" aria-hidden="true"><path d="M8 0H16V39H19V49H16V55H8V49H5V39H8Z" fill="#6f5739"/><path d="M9 0H15V39H17V48H15V53H9V48H7V40H9Z" fill="#c9ac78"/><path d="M9 2L15 6M9 10L15 14M9 18L15 22M9 26L15 30M9 34L15 38M7 42L17 46M9 49L15 52" stroke="#93734a" stroke-width="3"/><path d="M9 0V36" stroke="#e6c895"/></svg>';board.append(inner,rope);work.append(board);
 // Cap the paper using the actual desktop area, keeping the rope fully visible.
 const fit=()=>board.style.setProperty("--mm-paper-max-height",Math.max(0,work.clientHeight-64)+"px");
 fit();
 if(typeof ResizeObserver==="function"){const observer=new ResizeObserver(fit);observer.observe(work)}else window.addEventListener("resize",fit);
 render();state(false,false);
 rope.onclick=e=>{if(e.detail===0)state(!opened)};
 rope.onpointerdown=e=>{if(e.button!==0||drag)return;e.preventDefault();const h=inner.getBoundingClientRect().height;drag={id:e.pointerId,y:e.clientY,h,start:opened?h:0,was:opened,moved:false};rope.setPointerCapture(e.pointerId);board.style.transition="none";inner.inert=false;rope.classList.add("mm-grab")};
 rope.onpointermove=e=>{if(!drag||e.pointerId!==drag.id)return;const dy=e.clientY-drag.y;if(Math.abs(dy)>4)drag.moved=true;const pos=Math.max(0,Math.min(drag.h,drag.start+dy));board.style.transform="translate(-50%,calc(-100% + "+pos+"px))"};
 const finish=(e,cancel=false)=>{if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;rope.classList.remove("mm-grab");state(cancel?d.was:!d.moved?!d.was:d.start+e.clientY-d.y>d.h*.4);try{if(rope.hasPointerCapture(e.pointerId))rope.releasePointerCapture(e.pointerId)}catch{}};
 rope.onpointerup=e=>finish(e);rope.onpointercancel=e=>finish(e,true);rope.onlostpointercapture=e=>finish(e,true);
}
window.MarineMissions={clean,start,forDate:d=>data().filter(x=>x.date===d),toggle,refresh:render,open:()=>{render();state(true)}};
})();
