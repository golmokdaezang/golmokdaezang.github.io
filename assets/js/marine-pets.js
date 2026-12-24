/* MARINE OS: original low-resolution naval companions.
   No database or network access. Settings are passed by the workstation. */
(() => {
"use strict";
const BASE="/assets/images/marine-pets/", LOCAL="marine-pets-local-v1";
const TYPES={
 akainu:{name:"아카이누",food:"pepper",foodName:"고추",summon:"무슨 일인가.",land:"쯧.",click:"뭐냐?",repeat:"업무에 집중하게!",lift:"내려놓게!",hold:"아직도인가!",release:"이제 됐군.",eat:"고맙네.",wrong:"내 것이 아니군.",idle:"멍때리지말고 일해라!",report:"보고서 확인.",cheer:"잘했군."},
 kizaru:{name:"키자루",food:"banana",foodName:"바나나",summon:"나를 불렀나~?",land:"어이쿠~",click:"왜 그러시나~?",repeat:"자꾸 누르는군~",lift:"오~~ 무섭네~~",hold:"전망이 좋네~",release:"이제 그러지마~",eat:"오~ 잘 먹을게~",wrong:"주인을 잘못 찾았네~",idle:"일 안해~?",report:"수고했네~",cheer:"오~ 축하해~"},
 aokiji:{name:"아오키지",food:"coffee",foodName:"커피",summon:"응? 무슨 일이야?",land:"아라라.",click:"응?",repeat:"간지러운데.",lift:"내려줄래?",hold:"손가락 안 아파?",release:"휴.",eat:"커피 고마워.",wrong:"고맙지만 사양할게.",idle:"5분만 잘게",report:"수고했어.",cheer:"아라라, 축하해."}
};
const ids=Object.keys(TYPES), choices={size:[32,40,48],speed:[0,1,2],talk:[0,30,60,120],food:[0,15,30,60]};
const defaults=()=>({enabled:["akainu","kizaru","aokiji"],size:40,speed:1,talk:60,food:0,interact:true});
function clean(raw){const v=raw&&typeof raw==="object"?raw:{},d=defaults();return {enabled:Array.isArray(v.enabled)?ids.filter(id=>v.enabled.includes(id)):d.enabled,size:choices.size.includes(v.size)?v.size:d.size,speed:choices.speed.includes(v.speed)?v.speed:d.speed,talk:choices.talk.includes(v.talk)?v.talk:d.talk,food:0,interact:v.interact!==false};}
function readLocal(){try{const x=localStorage.getItem(LOCAL);return x?clean(JSON.parse(x)):null}catch{return null}}
function writeLocal(v){try{localStorage.setItem(LOCAL,JSON.stringify(clean(v)));return true}catch{return false}}
function removeLocal(){try{localStorage.removeItem(LOCAL)}catch{}}
const elt=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const clamp=(n,a,b)=>Math.max(a,Math.min(Math.max(a,b),n)), rnd=(a,b)=>a+Math.random()*(b-a);
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
let work,layer,config=defaults(),publicConfig=defaults(),admin=false,raf=0,last=0,started=false,drag=null,seenAt=0,meetingAt=0;
const pets=new Map(),foods=new Map();
const stateFrames={idle:[0,2,420],walk:[2,4,160],lift:[6,4,110],eat:[10,4,230],sleep:[14,2,650],land:[16,2,100],cheer:[6,4,170]};
function size(p){return {w:config.size,h:Math.round(config.size*1.2)}}
function dims(){return {w:layer?.clientWidth||0,h:layer?.clientHeight||0}}
function bounds(p){let {w,h}=dims(),s=size(p);return {x:Math.max(0,w-s.w),y:Math.max(0,h-s.h)}}
// Taskbar top is the bottom edge of #work. All walking takes place on that single baseline.
function ground(p){return Math.max(0,dims().h-size(p).h)}
function safeZone(){return {left:0,right:dims().w,floor:dims().h}}
function floor(p){return ground(p)}
const frameBottom=[45,45,48,45,48,45,43,44,43,44,45,45,45,45,45,45,46,46];
function paintFrame(p,f){
 const trimmed=p.id==="aokiji"&&p.dir===1&&(f===14||f===15)?48:frameBottom[f];
 const offset=p.state==="lift"?0:Math.round((48-trimmed)*size(p).h/48);
 p.el.style.setProperty("--mp-frame",String(f));
 p.el.style.setProperty("--mp-foot",offset+"px");
}
function draw(p){p.el.style.setProperty("--mp-x",Math.round(p.x)+"px");p.el.style.setProperty("--mp-y",Math.round(p.y)+"px");p.el.style.setProperty("--mp-w",size(p).w+"px");p.el.style.setProperty("--mp-h",size(p).h+"px");p.el.style.setProperty("--mp-dir",String(p.dir))}
function setState(p,state,duration=0,now=performance.now()){p.state=state;p.start=now;p.until=duration?now+duration:0;p.el.dataset.state=state}
function speak(p,msg,ms=2300){if(!msg)return;p.queuedSpeech=null;const b=p.bubble;b.textContent=msg;b.hidden=false;p.bubbleUntil=performance.now()+ms;b.style.left="50%";const {w}=dims();if(p.x<65)b.style.left="90%";else if(p.x>w-90)b.style.left="0%"}
function queueLanding(p){
 if(p.bubbleUntil>performance.now())p.queuedSpeech=TYPES[p.id].land;
 else speak(p,TYPES[p.id].land);
}
function clickPet(p){
 const now=performance.now(),t=TYPES[p.id];
 p.clickCount=now-(p.lastClick??-Infinity)<1200?(p.clickCount||1)+1:1;
 p.lastClick=now;p.lastAction=now;p.next=now+2500;
 if(p.state!=="drop")setState(p,"idle");
 speak(p,p.clickCount>=3?t.repeat:t.click);
}
function addPet(id){const t=TYPES[id],el=elt("button","mp-pet");el.type="button";el.dataset.pet=id;el.setAttribute("aria-label",t.name+" · 클릭하거나 드래그");el.style.setProperty("--mp-sheet",'url("'+BASE+id+'.png?v=2")');const shadow=elt("span","mp-shadow"),sprite=elt("span","mp-sprite"),b=elt("span","mp-bubble");b.hidden=true;b.setAttribute("aria-hidden","true");el.append(shadow,sprite,b);layer.append(el);const zone=safeZone();const p={id,el,sprite,bubble:b,x:clamp(35+ids.indexOf(id)*70,0,zone.right-config.size),y:0,dir:0,state:"idle",start:0,until:0,next:performance.now()+rnd(1500,5000),target:0,lastAction:performance.now(),bubbleUntil:0,foodDue:performance.now()+1000+ids.indexOf(id)*1200};
p.y=floor(p);pets.set(id,p);setState(p,"idle");paintFrame(p,0);draw(p);
el.addEventListener("pointerdown",e=>begin(e,p,false));el.addEventListener("click",e=>{if(e.detail===0){clickPet(p)}});return p}
function spawnFood(id,point){
 if(!layer||!TYPES[id])return null;
 if(foods.has(id)){const f=foods.get(id);if(point){f.x=clamp(point.x-11,0,dims().w-22);f.y=clamp(point.y-11,0,dims().h-22);foodDraw(f)}return f}
 const t=TYPES[id],el=elt("button","mp-food"),img=elt("img");el.type="button";el.dataset.food=id;
 el.setAttribute("aria-label",t.foodName+" · 드래그해서 주기");el.title=t.foodName+" → "+t.name;
 img.src=BASE+t.food+".png?v=2";img.alt="";el.append(img);layer.append(el);
 const {w,h}=dims(),y=Math.max(0,h-24),maxX=Math.max(0,w-22);
 const preferred=clamp(Math.round(w*.5)+(ids.indexOf(id)-1)*34,0,maxX);
 const occupied=[...foods.values()].map(f=>f.x).concat([...pets.values()].map(p=>p.x));
 const options=[preferred];for(let i=1;i<=Math.ceil(w/26);i++)options.push(preferred+i*28,preferred-i*28);
 const x=options.find(x=>x>=0&&x<=maxX&&occupied.every(v=>Math.abs(x-v)>=30))??preferred;
 const f={id,el,x:point?clamp(point.x-11,0,maxX):x,y:point?clamp(point.y-11,0,Math.max(0,h-22)):y};foods.set(id,f);foodDraw(f);
 el.addEventListener("pointerdown",e=>begin(e,f,true));
 el.addEventListener("click",e=>{if(e.detail===0)feed(pets.get(id),f)});return f;
}
function foodDraw(f){f.el.style.setProperty("--mp-x",Math.round(f.x)+"px");f.el.style.setProperty("--mp-y",Math.round(f.y)+"px")}
function feed(p,f){if(!p||!f||p.id!==f.id||!foods.has(f.id)||(p.state==="lift"||p.state==="drop"))return false;f.el.remove();foods.delete(f.id);p.lastAction=performance.now();p.foodDue=p.lastAction+config.food*1000;p.next=p.lastAction+4000;p.dir=0;setState(p,"eat",2800);speak(p,TYPES[p.id].eat,2600);return true}
function begin(e,item,isFood){if(e.button!==0||drag)return;e.preventDefault();e.stopPropagation();const old={x:item.x,y:item.y};drag={item,isFood,id:e.pointerId,sx:e.clientX,sy:e.clientY,ox:old.x,oy:old.y,moved:false};try{item.el.setPointerCapture(e.pointerId)}catch{}
item.el.addEventListener("pointermove",move);item.el.addEventListener("pointerup",end);item.el.addEventListener("pointercancel",cancel);item.el.addEventListener("lostpointercapture",cancel);}
function move(e){if(!drag||e.pointerId!==drag.id)return;const d=drag,p=d.item,dx=e.clientX-d.sx,dy=e.clientY-d.sy;if(!d.moved&&Math.hypot(dx,dy)<4)return;
if(!d.moved){d.moved=true;if(d.isFood)p.el.dataset.drag="true";else{p.lastAction=performance.now();d.liftedAt=p.lastAction;d.holdSpoken=false;p.summonPending=false;setState(p,"lift");p.dir=0;paintFrame(p,6);speak(p,TYPES[p.id].lift)}}
const b=d.isFood?{x:dims().w-22,y:dims().h-22}:bounds(p);p.x=clamp(d.ox+dx,0,b.x);p.y=clamp(d.oy+dy,0,b.y);if(d.isFood)foodDraw(p);else draw(p)}
function finish(e,canceled){if(!drag||e.pointerId!==drag.id)return;const d=drag,p=d.item;drag=null;p.el.removeEventListener("pointermove",move);p.el.removeEventListener("pointerup",end);p.el.removeEventListener("pointercancel",cancel);p.el.removeEventListener("lostpointercapture",cancel);try{if(p.el.hasPointerCapture(e.pointerId))p.el.releasePointerCapture(e.pointerId)}catch{}
if(d.isFood){
 delete p.el.dataset.drag;
 if(d.moved&&!canceled){
  const x=e.clientX,y=e.clientY;
  const targets=[...pets.values()].filter(t=>{
   if(t.state==="lift"||t.state==="drop")return false;
   const r=t.el.getBoundingClientRect();return x>=r.left-9&&x<=r.right+9&&y>=r.top-10&&y<=r.bottom+10;
  }).sort((a,b)=>{const dist=t=>{const r=t.el.getBoundingClientRect();return Math.hypot(x-(r.left+r.right)/2,y-(r.top+r.bottom)/2)};return dist(a)-dist(b)});
  const target=targets[0];
  if(target){if(target.id===p.id&&feed(target,p))return;if(target.id!==p.id){target.lastAction=performance.now();speak(target,TYPES[target.id].wrong,2800)}}
 }
 p.x=d.ox;p.y=d.oy;foodDraw(p);
}else{
 p.lastAction=performance.now();
 if(d.moved){
  p.x=canceled?d.ox:p.x;p.y=canceled?d.oy:p.y;
  if(!canceled)speak(p,TYPES[p.id].release);
  if(reduced()||p.y>=floor(p)){p.y=floor(p);setState(p,"land",250);if(!canceled)queueLanding(p)}
  else{p.silentLand=canceled;setState(p,"drop")}
  paintFrame(p,p.state==="drop"?0:16);draw(p);p.next=p.lastAction+2500;
 }else if(!canceled)clickPet(p);
}
}
const end=e=>finish(e,false),cancel=e=>finish(e,true);
function loop(now){if(!started)return;raf=requestAnimationFrame(loop);const dt=Math.min(60,now-(last||now));last=now;if(document.hidden||!layer.clientWidth||!layer.clientHeight)return;
const reduce=reduced(),zone=safeZone();
for(const p of pets.values()){
 if(p.bubbleUntil&&now>=p.bubbleUntil){p.bubble.hidden=true;p.bubbleUntil=0;if(p.queuedSpeech){const msg=p.queuedSpeech;p.queuedSpeech=null;speak(p,msg)}}
 if(p.state==="lift"&&drag?.item===p&&drag.moved&&!drag.holdSpoken&&now-drag.liftedAt>=4000){drag.holdSpoken=true;speak(p,TYPES[p.id].hold)}
 if(p.state==="drop"&&drag?.item!==p){const fy=floor(p);p.y=reduced()?fy:Math.min(fy,p.y+dt*.85);if(p.summonPending&&(p.y>=55||p.y>=fy)){p.summonPending=false;speak(p,TYPES[p.id].summon)}if(p.y>=fy){setState(p,"land",220,now);p.next=now+1800;if(!p.silentLand)queueLanding(p);p.silentLand=false;}paintFrame(p,p.state==="drop"?0:16);draw(p);continue}
 if(p.state!=="lift"&&!(drag&&drag.item===p)){
  const maxX=Math.max(0,zone.right-size(p).w);p.x=clamp(p.x,0,maxX);
  const fy=floor(p);p.y=fy;
  if(p.until&&now>=p.until){setState(p,"idle",0,now);p.next=now+rnd(1600,4500)}
  if(p.state==="walk"){p.target=clamp(p.target,0,maxX);const dx=p.target-p.x,dist=Math.abs(dx);const step=Math.min(dist,dt*(config.speed===2?.072:.034));if(dist>0)p.x+=Math.sign(dx)*step;if(dist>3)p.dir=dx<0?1:2;
    if(dist<2){setState(p,"idle",0,now);p.dir=0;p.next=now+rnd(1300,4000)}}
  else if(p.state==="idle"&&now>=p.next){p.next=now+rnd(2200,6000);if(config.speed&&!reduce&&Math.random()<.8){p.target=clamp(p.x+rnd(-120,120),5,maxX);if(Math.abs(p.target-p.x)>5)setState(p,"walk",0,now)}else if(p.id==="aokiji"&&Math.random()<.35)setState(p,"sleep",5500,now);else p.dir=Math.random()<.18?3:0;}
  if(config.talk&&now-Math.max(p.lastAction,seenAt)>config.talk*1000&&p.state!=="eat"&&p.state!=="cheer"&&!p.bubbleUntil){p.lastAction=now;speak(p,TYPES[p.id].idle);if(p.id==="aokiji")setState(p,"sleep",8000,now)}
 }
 
 const [first,count,period]=stateFrames[p.state]||stateFrames.idle;const f=reduce?first:first+Math.floor((now-p.start)/period)%count;
 paintFrame(p,f);draw(p);
}
if(config.interact&&config.talk&&now>meetingAt&&pets.size>1){meetingAt=now+18000;const ps=[...pets.values()];outer:for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++)if(Math.abs(ps[i].x-ps[j].x)<size(ps[i]).w+10&&ps[i].state==="idle"&&ps[j].state==="idle"&&!ps[i].bubbleUntil&&!ps[j].bubbleUntil){speak(ps[i],TYPES[ps[i].id].click);speak(ps[j],TYPES[ps[j].id].click);break outer}}
}
function apply(raw){config=clean(raw);if(!layer)return;for(const [id,p] of pets)if(!config.enabled.includes(id)){if(drag?.item===p)finish({pointerId:drag.id},true);p.el.remove();pets.delete(id)}for(const p of pets.values()){p.foodDue=performance.now()+1000;p.next=performance.now()+1200;if(!config.speed&&p.state==="walk")setState(p,"idle");draw(p)}}
function start(target,settings,isAdmin){if(started)return;work=target;if(!work)return;admin=!!isAdmin;publicConfig=clean(settings);layer=elt("div");layer.id="marine-pet-layer";layer.setAttribute("aria-label","바탕화면 캐릭터");work.append(layer);started=true;seenAt=performance.now();apply(publicConfig);raf=requestAnimationFrame(loop);try{if(sessionStorage.getItem("marine-pet-report-pending")==="1"){sessionStorage.removeItem("marine-pet-report-pending");notify("report")}}catch{}}
function setPublic(v){publicConfig=clean(v);apply(publicConfig)}
function notify(kind){if(!["report","mission","promotion"].includes(kind))return;for(const p of pets.values()){if(p.state==="lift"||p.state==="drop"||drag?.item===p)continue;setState(p,"cheer",2200);p.dir=0;speak(p,kind==="report"?TYPES[p.id].report:TYPES[p.id].cheer);p.lastAction=performance.now()}}
window.addEventListener("marine:activity",e=>notify(e.detail?.kind));
window.addEventListener("pointerdown",e=>{if(!e.target.closest?.("#marine-pet-layer"))seenAt=performance.now()},{passive:true});
window.addEventListener("keydown",()=>{seenAt=performance.now()},{passive:true});
function mountSettings(root,opts){if(!opts.admin)return;const section=elt("section","mp-settings"),title=elt("h3",null,"바탕화면 캐릭터"),pick=elt("div","mp-pick-row"),options=elt("div","mp-options"),feedback=elt("p","mp-feedback",opts.admin?"부를 수 있는 대장님을 선택하세요. 공유 설정 연결 시 방문자 기본값으로 저장됩니다.":"이 브라우저에서 부를 수 있는 대장님을 선택하세요."),actions=elt("div","mp-actions");section.append(title,pick,options,actions,feedback);root.append(section);const draft=clean(opts.admin?opts.value:readLocal()||publicConfig);
for(const id of ids){const l=elt("label","mp-pick"),c=elt("input");c.type="checkbox";c.checked=draft.enabled.includes(id);const portrait=elt("span","mp-portrait");portrait.style.backgroundImage='url("'+BASE+id+'.png?v=2")';l.append(c,portrait,elt("span",null,TYPES[id].name));pick.append(l);c.onchange=()=>{draft.enabled=c.checked?[...draft.enabled,id]:draft.enabled.filter(x=>x!==id)}}
function option(key,label,values){const l=elt("label",null,label),s=elt("select");for(const [value,text] of values){const op=elt("option",null,text);op.value=String(value);s.append(op)}s.value=String(draft[key]);s.onchange=()=>draft[key]=Number(s.value);l.append(s);options.append(l)}
option("size","크기",[[32,"작게 (32px)"],[40,"기본 (40px)"],[48,"크게 (48px)"]]);option("speed","이동",[[0,"멈춤"],[1,"보통"],[2,"빠르게"]]);option("talk","말풍선 간격",[[0,"자동 대사 끄기"],[30,"30초"],[60,"1분"],[120,"2분"]]);
const l=elt("label",null,"캐릭터끼리 대화"),cb=elt("input");cb.type="checkbox";cb.checked=draft.interact;cb.onchange=()=>draft.interact=cb.checked;l.append(cb);options.append(l);
const save=elt("button",null,opts.admin?"캐릭터 기본 설정 저장":"내 캐릭터 설정 저장");save.type="button";actions.append(save);save.onclick=async()=>{save.disabled=true;try{const val=clean(draft);if(opts.admin){feedback.textContent=await opts.save(val);setPublic(val)}else{const ok=writeLocal(val);apply(val);feedback.textContent=ok?"이 브라우저에 저장했습니다.":"현재 화면에만 적용했습니다.";}}catch(e){feedback.textContent=e.message||"저장하지 못했습니다."}finally{save.disabled=false}};
if(!opts.admin){const reset=elt("button",null,"블로그 기본 배치로 복원");reset.type="button";reset.onclick=()=>{removeLocal();apply(publicConfig);section.remove();mountSettings(root,opts)};actions.append(reset)}
}
function summon(){
 if(!layer)return false;const id=config.enabled.find(x=>!pets.has(x));if(!id){const last=[...pets.values()].at(-1);if(last)speak(last,"모두 도착했습니다.");else{const msg=elt("div","mp-summon-toast","환경 설정에서 대장님을 선택하세요.");layer.append(msg);setTimeout(()=>msg.remove(),2200)}return false}
 const p=addPet(id),zone=safeZone();p.x=clamp(zone.right*.55+(pets.size-2)*58,0,zone.right-size(p).w);p.y=reduced()?floor(p):-size(p).h;setState(p,reduced()?"land":"drop",reduced()?220:0);paintFrame(p,reduced()?16:0);draw(p);if(reduced()){speak(p,TYPES[id].summon);queueLanding(p)}else p.summonPending=true;return true
}
function searchFood(query,root,onPlace){
 const aliases={akainu:["고추","pepper","chili"],kizaru:["바나나","banana"],aokiji:["커피","coffee"]};
 const term=String(query||"").trim().toLowerCase(),id=ids.find(x=>aliases[x].includes(term));
 if(!id&&!["보급품","보급","supplies","supply"].includes(term))return false;
 const list=elt("div","mp-food-results"),status=elt("p","mp-search-status");
 status.setAttribute("role","status");list.append(elt("h3",null,id?TYPES[id].foodName:"보급품"),elt("p","mp-drag-hint","아이콘을 잡아 바탕화면에 놓으세요."));
 for(const key of id?[id]:ids){
  const t=TYPES[key],card=elt("div","mp-search-food"),handle=elt("button","mp-food-handle"),img=elt("img"),info=elt("div"),title=elt("strong",null,t.foodName);
  handle.type="button";handle.setAttribute("aria-label",t.foodName+" · 드래그 또는 Enter로 꺼내기");handle.title="드래그해서 바탕화면에 놓기";img.src=BASE+t.food+".png?v=2";img.alt="";img.draggable=false;handle.append(img);
  info.append(title,elt("p",null,t.name+" · 추천 보급품"));card.append(handle,info);list.append(card);
  let grab=null;
  const removeGhost=()=>{if(!grab)return;grab.ghost?.remove();grab=null;handle.classList.remove("mp-picked")};
  handle.addEventListener("pointerdown",e=>{if(e.button!==0||grab||drag)return;e.preventDefault();grab={id:e.pointerId,x:e.clientX,y:e.clientY,ghost:null};try{handle.setPointerCapture(e.pointerId)}catch{}});
  handle.addEventListener("pointermove",e=>{
   if(!grab||grab.id!==e.pointerId)return;
   if(!grab.ghost&&Math.hypot(e.clientX-grab.x,e.clientY-grab.y)<5)return;
   if(!grab.ghost){const g=elt("img","mp-food-ghost");g.src=img.src;g.alt="";g.setAttribute("aria-hidden","true");document.body.append(g);grab.ghost=g;handle.classList.add("mp-picked")}
   grab.ghost.style.left=e.clientX+"px";grab.ghost.style.top=e.clientY+"px";
  });
  handle.addEventListener("pointerup",e=>{
   if(!grab||grab.id!==e.pointerId)return;const moved=!!grab.ghost;removeGhost();if(!moved)return;
   const hit=document.elementFromPoint(e.clientX,e.clientY),r=layer?.getBoundingClientRect();if(!r)return;
   const taskbar=!!hit?.closest("#taskbar"),desktop=!!hit?.closest("#work")&&!hit?.closest(".mw-window");
   if(!desktop&&!taskbar){status.textContent="바탕화면에 놓아 주세요.";return}
   const f=spawnFood(key,{x:e.clientX-r.left,y:taskbar?r.height-12:e.clientY-r.top});
   if(f){status.textContent=t.foodName+" · 보급 완료";if(taskbar)onPlace?.();
    const petHit=hit?.closest("[data-pet]"),target=petHit&&pets.get(petHit.dataset.pet);if(target){if(target.id===key)feed(target,f);else speak(target,TYPES[target.id].wrong)}}
  });
  handle.addEventListener("pointercancel",removeGhost);handle.addEventListener("lostpointercapture",removeGhost);
  handle.addEventListener("click",e=>{if(e.detail===0&&!grab){spawnFood(key);onPlace?.()}});
 }
 list.append(status);root.append(list);return true;
}
window.MarinePets={clean,start,mountSettings,notify,searchFood,summon};
})();
