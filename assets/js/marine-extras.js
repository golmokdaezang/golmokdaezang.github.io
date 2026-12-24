(() => {
"use strict";
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const button=(text,fn)=>{const b=node("button",null,text);b.type="button";b.onclick=fn;return b};
const clamp=(x,a,b)=>Math.max(a,Math.min(Math.max(a,b),x));
const MEMO_KEY="marine-memo-layout-v2";
function local(){try{return JSON.parse(localStorage.getItem(MEMO_KEY)||"{}")||{}}catch{return {}}}
function memos(work,notes,admin,edit,save){
 let layer=work.querySelector("#marine-memo-layer");if(!layer){layer=node("div");layer.id="marine-memo-layer";work.append(layer)}layer.replaceChildren();const positions=local();let z=1;
 notes.filter(n=>n.text||admin).forEach((n,i)=>{const box=node("article","mx-sticky"),head=node("div","mx-sticky-head","MEMO"),text=node("div","mx-sticky-text",n.text||"메모를 작성하세요.");box.dataset.memo=n.id;box.dataset.color=n.color;head.tabIndex=0;head.setAttribute("aria-label","메모 위치 이동");if(admin)head.append(button("편집",edit));box.append(head,text);layer.append(box);
  let x=0,y=0,drag=null;const max=()=>({x:Math.max(0,layer.clientWidth-box.offsetWidth),y:Math.max(0,layer.clientHeight-box.offsetHeight)});
  function place(px,py){const b=max();x=clamp(px,0,b.x);y=clamp(py,0,b.y);box.style.left=x+"px";box.style.top=y+"px"}
  const saved=admin?n:positions[n.id]||n;const b=max();place(Number.isFinite(saved.x)?saved.x*b.x:Math.max(0,layer.clientWidth*.40+i*20),Number.isFinite(saved.y)?saved.y*b.y:Math.max(0,layer.clientHeight*.40+i*25));
  head.onpointerdown=e=>{if(e.button!==0||e.target.closest("button"))return;e.preventDefault();drag={id:e.pointerId,x:e.clientX,y:e.clientY,ox:x,oy:y};head.setPointerCapture(e.pointerId);box.style.zIndex=++z};
  head.onpointermove=e=>{if(drag?.id===e.pointerId)place(drag.ox+e.clientX-drag.x,drag.oy+e.clientY-drag.y)};
  async function persist(){const b=max(),xx=b.x?x/b.x:0,yy=b.y?y/b.y:0;if(admin){try{await save(n.id,xx,yy)}catch(e){box.title=e.message}}else{positions[n.id]={x:xx,y:yy};try{localStorage.setItem(MEMO_KEY,JSON.stringify(positions))}catch{}}}
  head.onpointerup=e=>{if(drag?.id!==e.pointerId)return;drag=null;persist()};
  head.onpointercancel=e=>{if(drag?.id!==e.pointerId)return;place(drag.ox,drag.oy);drag=null};
  head.onkeydown=e=>{const delta={ArrowUp:[0,-10],ArrowDown:[0,10],ArrowLeft:[-10,0],ArrowRight:[10,0]}[e.key];if(delta){e.preventDefault();place(x+delta[0],y+delta[1]);persist()}};
  if(window.ResizeObserver){const observer=new ResizeObserver(()=>{if(!box.isConnected){observer.disconnect();return}place(x,y)});observer.observe(layer)}
 })
}
function announce(root,lines){if(!Array.isArray(lines)||!lines.length)return;const b=node("div","mx-notice"),content=node("div"),head=node("strong",null,"MARINE OS · 본부 통신");content.append(head,node("p",null,lines[Math.floor(Math.random()*lines.length)]));b.append(content,button("×",()=>b.remove()));b.setAttribute("role","status");root.append(b);setTimeout(()=>{b.classList.add("mx-notice-away");setTimeout(()=>b.remove(),300)},4500)}
function photo(file){return new Promise((resolve,reject)=>{if(!file||!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>8*1024*1024){reject(Error("JPEG, PNG, WEBP 이미지 (8MB 이하)를 선택하세요."));return}const url=URL.createObjectURL(file),img=new Image();img.onload=()=>{try{const scale=Math.min(1,320/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*scale);c.height=Math.round(img.height*scale);const ctx=c.getContext("2d");ctx.fillStyle="#e8e7d9";ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);const result=c.toDataURL("image/jpeg",.75);if(result.length>145000)throw Error("사진이 너무 큽니다.");resolve(result)}catch(e){reject(e)}finally{URL.revokeObjectURL(url)}};img.onerror=()=>{URL.revokeObjectURL(url);reject(Error("이미지를 읽을 수 없습니다."))};img.src=url})}
// The world collection is fixed and ordered; public security records are interleaved once.
function buildNewsPages(posts){
 const seen=new Set(),real=(Array.isArray(posts)?posts:[]).filter(p=>{
  if(!p||p.is_public!==true||p.id==null)return false;
  const id=String(p.id);if(seen.has(id))return false;seen.add(id);return true;
 });
 // Oldest public post unlocks edition 2; later additions never redistribute earlier world stories.
 const time=p=>{const t=Date.parse(p.created_at);return Number.isFinite(t)?t:0};
 real.sort((a,b)=>time(a)-time(b)||String(a.id).localeCompare(String(b.id)));
 const world=window.MarineNewspaperArticles||[];
 const pages=Array.from({length:1+real.length},(_,i)=>({
  world:world.slice(i*4,i*4+4),real:i===0?[]:[real[i-1]]
 }));
 return pages;
}
function newspaper(root,posts,open,dateLabel){
 const pages=buildNewsPages(posts);let page=0;
 const paper=node("article","mx-news"),nav=node("div","mx-news-nav");
 const prev=button("◀ 이전 장",()=>move(-1)),next=button("다음 장 ▶",()=>move(1)),counter=node("span");
 counter.setAttribute("aria-live","polite");nav.append(prev,counter,next);root.replaceChildren(paper,nav);
 function imaginary(a,lead=false){
  const e=node("section","mx-news-story mx-fiction"+(lead?" lead":""));
  const img=node("img","mx-news-illustration");img.src="/assets/images/marine-newspaper/"+a.image;img.alt=a.title+" 관련 창작 삽화";img.width=160;img.height=96;img.decoding="async";
  e.append(node("small",null,a.section),node(lead?"h2":"h3",null,a.title),img,node("p",null,a.body));return e;
 }
 function actual(p){
  const e=node("section","mx-news-story mx-real-story"),b=button(p.title,()=>open(p));
  e.append(node("small",null,"보안뉴스 · "+dateLabel(p.created_at)),b,node("span","mx-news-read","전문 열람 ↗"));b.setAttribute("aria-label",p.title+" · 보안뉴스 전문 열람");return e;
 }
 function single(a,lead=false){const el=imaginary(a,lead);el.classList.add("mx-news-wide");return el}
 function pair(entries,lead=false){
  if(entries.length===1)return single(entries[0],lead);
  const row=node("div","mx-news-pair");row.append(...entries.map((a,i)=>imaginary(a,lead&&i===0)));return row;
 }
 function draw(){
  const variant=page%3,{world,real}=pages[page];
  paper.className="mx-news mx-news-variant-"+["a","b","c"][variant];
  const head=node("header","mx-masthead"),folio=node("div","mx-news-folio");
  folio.append(node("span",null,world.length?(world[0].era+(world[0].era!==world.at(-1).era?" ~ "+world.at(-1).era:"")):"보안 기록 특집"),node("span",null,"제 "+String(page+1).padStart(2,"0")+" 지면"));
  head.append(folio,node("h1",null,"WORLD ECONOMY NEWS"),node("div",null,["세계경제신문 · 종합 소식","세계경제신문 · 해상 특집","세계경제신문 · 주요 기사"][variant]));
  paper.replaceChildren(head);
  const addSecurity=()=>real.forEach(p=>paper.append(actual(p)));
  if(!world.length){addSecurity()}
  else if(variant===0){
   // A: horizontal headline, paired columns, full-width closing article.
   paper.append(single(world[0],true));
   if(world.length>1)paper.append(pair(world.slice(1,3)));
   addSecurity();
   if(world.length>3)paper.append(single(world[3]));
  }else if(variant===1){
   // B: two independent, even-width pairs with a full-width news item between.
   paper.append(pair(world.slice(0,2)));addSecurity();
   if(world.length>2)paper.append(pair(world.slice(2)));
  }else{
   // C: feature pair, then compact horizontal stories; no long uneven columns.
   paper.append(pair(world.slice(0,2),true));addSecurity();
   world.slice(2).forEach(a=>paper.append(single(a)));
  }
  paper.append(node("div","mx-news-disclaimer","원작 사건을 바탕으로 재구성한 비공식 창작 신문입니다. 생활·경제·해군 기사의 세부 내용과 시점은 창작입니다."));
  counter.textContent=String(page+1).padStart(2,"0")+" / "+String(pages.length).padStart(2,"0");prev.disabled=page===0;next.disabled=page===pages.length-1;
 }
 function move(delta){const newPage=clamp(page+delta,0,pages.length-1);if(page===newPage)return;page=newPage;draw();paper.classList.add(delta>0?"mx-page-turn":"mx-page-turn-back");paper.scrollIntoView?.({block:"start",behavior:"instant"})}
 draw();
}
function cleanMail(raw){const ids=new Set();return (Array.isArray(raw)?raw:[]).slice(-300).filter(x=>x&&typeof x.id==="string"&&x.id.length<120&&!ids.has(x.id)&&ids.add(x.id)&&typeof x.title==="string").map(x=>({id:x.id,title:x.title.slice(0,100),body:String(x.body||"").slice(0,3000),sender:String(x.sender||"해군본부").slice(0,50),date:String(x.date||"").slice(0,30),read:!!x.read,star:!!x.star,box:["inbox","sent","archive","trash"].includes(x.box)?x.box:"inbox",leaveFrom:/^\d{4}-\d{2}-\d{2}$/.test(x.leaveFrom||"")?x.leaveFrom:"",leaveTo:/^\d{4}-\d{2}-\d{2}$/.test(x.leaveTo||"")?x.leaveTo:""}))}
function mailbox(root,opts){
 let box="inbox",selected="",query="",busy=false;const status=node("p","mx-mail-status");
 async function save(list){if(busy)return false;busy=true;try{await opts.save(cleanMail(list));status.textContent="저장 완료";render();return true}catch(e){status.textContent=e.message;return false}finally{busy=false}}
 const update=(id,patch)=>save(opts.get().map(m=>m.id===id?{...m,...patch}:m));
 function compose(){const form=node("form","ws-form"),title=node("input"),body=node("textarea"),submit=node("button",null,"보내기");title.required=true;title.placeholder="우편 제목";title.maxLength=100;body.required=true;body.maxLength=3000;body.placeholder="내용";submit.type="submit";form.append(title,body,submit,button("취소",render));form.onsubmit=async e=>{e.preventDefault();const id=crypto.randomUUID?.()||"mail-"+Date.now();if(await save([...opts.get(),{id,title:title.value,body:body.value,sender:"관리자",date:new Date().toISOString(),read:true,star:false,box:"sent"}])){box="sent";selected=id;render()}};root.replaceChildren(form,status)}
 function leave(){const form=node("form","ws-form"),start=node("input"),end=node("input"),reason=node("textarea"),submit=node("button",null,"휴가 신청");start.type=end.type="date";start.required=end.required=true;reason.placeholder="사유 (선택 · 관리자 전용)";reason.maxLength=500;submit.type="submit";form.append(node("strong",null,"휴가 신청서"),node("label",null,"시작일"),start,node("label",null,"종료일"),end,reason,submit,button("취소",render));form.onsubmit=async e=>{e.preventDefault();if(end.value<start.value){status.textContent="종료일을 확인하세요.";return}const id="leave-"+(crypto.randomUUID?.()||Date.now());const date=new Date().toISOString(),period=start.value+" ~ "+end.value;const ok=await save([...opts.get(),{id,title:"휴가 신청서",body:period+"\n"+reason.value,sender:"관리자",date,read:true,star:false,box:"sent",leaveFrom:start.value,leaveTo:end.value},{id:id+"-receipt",title:"휴가 신청 접수 확인서",body:period+" 휴가 일정이 등록되었습니다.",sender:"인사과",date,read:false,star:true,box:"inbox"}]);if(ok){box="inbox";selected="";render()}};root.replaceChildren(form,status)}
 function render(){const wrap=node("div","mx-mail"),side=node("nav"),body=node("div","mx-mail-body"),search=node("input");search.placeholder="우편 검색";search.value=query;search.oninput=()=>{query=search.value;list.replaceChildren();fill()};
 side.append(button("＋ 우편 작성",compose),button("휴가 신청",leave));const unread=opts.get().filter(m=>m.box==="inbox"&&!m.read).length;for(const [k,t] of [["inbox","받은 우편 "+unread],["star","★ 중요 우편"],["sent","보낸 우편"],["archive","보관함"],["trash","휴지통"]])side.append(button(t,()=>{box=k;selected="";render()}));
 const list=node("div","mx-mail-list"),view=node("div","mx-mail-view");body.append(search,list,view);wrap.append(side,body);root.replaceChildren(wrap,status);
 function fill(){const items=opts.get().filter(m=>(box==="star"?m.star&&m.box!=="trash":m.box===box)&&(m.title+" "+m.body).includes(query)).slice().reverse();for(const m of items){const line=node("div","mx-mail-row"+(!m.read?" unread":"")),star=button(m.star?"★":"☆",()=>update(m.id,{star:!m.star})),open=button(m.sender+"　"+m.title,async()=>{selected=m.id;if(!m.read){if(!await update(m.id,{read:true}))return}else render()});line.append(star,open);list.append(line)}if(!items.length)list.append(node("p",null,"우편 없음"))}
 fill();const m=opts.get().find(x=>x.id===selected);if(m){view.append(node("h3",null,m.title),node("small",null,m.sender+" · "+m.date.slice(0,10)),node("p",null,m.body),button("읽지 않음",()=>{selected="";update(m.id,{read:false})}),button("보관",()=>{selected="";update(m.id,{box:"archive"})}),button("휴지통",()=>{selected="";update(m.id,{box:"trash"})}))}}
 if(!opts.sync){root.replaceChildren(node("p",null,"관리자 전용 공유 저장 설정을 연결한 후 우편함을 사용할 수 있습니다."));return}render()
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
function terminal(root,keywords){
 const wrap=node("div","mx-terminal"),out=node("div","mx-terminal-output"),header=node("div","mx-terminal-heading"),form=node("form"),prompt=node("span","mx-input-prompt","$"),input=node("input"),enter=node("button",null,"Enter");header.append(node("strong",null,"MARINE TERMINAL"),node("small",null,"가상 기록국 셸 · help"));
 out.setAttribute("role","log");out.setAttribute("aria-live","polite");input.placeholder="명령어 입력";input.autocomplete="off";input.spellcheck=false;input.setAttribute("aria-label","터미널 명령어");enter.type="submit";form.append(prompt,input,enter);wrap.append(header,out,form);root.replaceChildren(wrap);
 let cwd="/home/marine",history=[],historyIndex=0;
 const home="/home/marine",archive=home+"/archive",help=[
 ["help","명령어 목록"],["ls","폴더 및 파일 목록"],["ls -l","자세한 목록"],["pwd","현재 경로"],["cd <경로>","폴더 이동"],["cat <파일>","파일 내용 읽기"],["whoami","사용자 이름"],["date","현재 날짜와 시간"],["history","명령어 기록"],["clear","화면 지우기"]
 ];
 function resolve(path){const parts=(path.startsWith("/")?path:cwd+"/"+path).split("/"),stack=[];for(const s of parts){if(!s||s===".")continue;if(s==="..")stack.pop();else stack.push(s)}return "/"+stack.join("/")}
 const fs={
  "/":["home/"],"/home":["marine/"],[home]:["archive/","README.txt"],[archive]:["keywords.txt"]
 };
 const files={[home+"/README.txt"]:"기록국 내부 가상 터미널. archive/를 살펴보세요.",[archive+"/keywords.txt"]:keywords.length?"Marine Internet 검색어: "+keywords[0]:"발견된 검색어가 없습니다."};
 function line(old,command,result,error=false,table=false){
  const block=node("section","mx-terminal-block"),cmd=node("div","mx-terminal-command");cmd.append(node("span","mx-terminal-prompt","marine@hq:"+old+"$"),node("span","mx-terminal-typed",command));block.append(cmd);
  if(table){const grid=node("div","mx-terminal-help");for(const [k,v] of help){const row=node("div","mx-terminal-help-row");row.append(node("code",null,k),node("span",null,v));grid.append(row)}block.append(grid)}
  else if(result){block.append(node("pre","mx-terminal-response"+(error?" error":""),result))}
  out.append(block);if(out.children.length>150)out.firstElementChild.remove();out.scrollTop=out.scrollHeight;
 }
 out.append(node("p","mx-terminal-welcome","help를 입력해 명령어 목록을 확인하세요."));
 input.addEventListener("keydown",e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();historyIndex=clamp(historyIndex+(e.key==="ArrowUp"?-1:1),0,history.length);input.value=history[historyIndex]||""}});
 form.onsubmit=e=>{
  e.preventDefault();const command=input.value.trim();input.value="";if(!command)return;history.push(command);historyIndex=history.length;
  const old=cwd,[cmd,...args]=command.split(/\s+/);let result="",error=false,table=false;
  if(command==="clear"){out.replaceChildren();return}
  if(command==="help")result=[...new Set(help.map(([k])=>k.split(" ")[0]))].join("  ");
  else if(cmd==="ls"&&args.every(x=>["-l","-a","-la","-al"].includes(x))){
   const items=fs[cwd]||[],detail=args.some(x=>["-l","-la","-al"].includes(x));result=items.map(x=>detail?(x.endsWith("/")?"d  ":"-  ")+x:x).join(detail?"\n":"  ");
  }else if(command==="pwd")result=cwd;
  else if(cmd==="cd"&&args.length<=1){const target=args.length?resolve(args[0]):home;if(Object.hasOwn(fs,target))cwd=target;else{result="cd: "+args[0]+": No such directory";error=true}}
  else if(cmd==="cat"&&args.length===1){const path=resolve(args[0]);if(Object.hasOwn(files,path))result=files[path];else{result="cat: "+args[0]+": No such file";error=true}}
  else if(command==="whoami")result="marine";else if(command==="date")result=new Date().toLocaleString("ko-KR");else if(command==="history")result=history.map((x,i)=>(i+1)+"  "+x).join("\n");
  else {result=cmd+": command not found or unsupported usage";error=true}
  line(old,command,result,error,table);input.focus();
 };
}
window.MarineExtras={memos,announce,photo,newspaper,buildNewsPages,cleanMail,mailbox,stats,terminal};
})();
