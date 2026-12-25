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
const MOTION={
 akainu:{speed:1.24,shredDelay:0,shredPose:"carry",brace:"창 좀 치우게."},
 kizaru:{speed:.70,shredDelay:1200,shredPose:"inspect",brace:"오오~ 밀려나는군~"},
 aokiji:{speed:.91,shredDelay:950,shredPose:"paperPause",brace:"좀 비켜달라고."}
};
const ids=Object.keys(TYPES), choices={size:[32,40,48],speed:[0,1,2],talk:[0,30,60,120],food:[0,15,30,60]};
const defaults=()=>({enabled:["akainu","kizaru","aokiji"],size:40,speed:1,talk:60,food:0,interact:true});
function clean(raw){const v=raw&&typeof raw==="object"?raw:{},d=defaults();return {enabled:Array.isArray(v.enabled)?ids.filter(id=>v.enabled.includes(id)):d.enabled,size:choices.size.includes(v.size)?v.size:d.size,speed:choices.speed.includes(v.speed)?v.speed:d.speed,talk:choices.talk.includes(v.talk)?v.talk:d.talk,food:0,interact:v.interact!==false};}
function readLocal(){try{const x=localStorage.getItem(LOCAL);return x?clean(JSON.parse(x)):null}catch{return null}}
function writeLocal(v){try{localStorage.setItem(LOCAL,JSON.stringify(clean(v)));return true}catch{return false}}
function removeLocal(){try{localStorage.removeItem(LOCAL)}catch{}}
const elt=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const clamp=(n,a,b)=>Math.max(a,Math.min(Math.max(a,b),n)), rnd=(a,b)=>a+Math.random()*(b-a);
const sound=name=>window.MarineAudio?.play(name);
const WEATHER_LINES={
 snow:{akainu:"눈이 오는군.",kizaru:"이야~ 제법 춥군.",aokiji:"좋은 날씨네."},
 deep:{akainu:"누가 좀 치우게.",kizaru:"꽤 많이 쌓였어~",aokiji:"이대로 둬도 되겠는데."},
 snowman:{akainu:"나쁘지않군.",kizaru:"오오~ 제법이군.",aokiji:"잘 만들었네. 귀엽다."},
 collapse:{akainu:"다시 만들게.",kizaru:"이런이런~",aokiji:"아깝네."},
 rain:{akainu:"젠장 비가 오는군.",kizaru:"우산이 필요하겠어~",aokiji:"비가 오네.."},
 sea:{akainu:"잔잔하군.",kizaru:"평화롭구만~",aokiji:"바람이 좋네"}
};
const REST_LINES={get:{akainu:"잠시 쉬지.",kizaru:"좀 앉아 볼까~",aokiji:"어디 좀 앉자고."},sit:{akainu:"흠.",kizaru:"편하구만~",aokiji:"이제 좀 낫네."},lift:{akainu:"내려놓게.",kizaru:"쉬고 있었는데 말이지~",aokiji:"조금만 더 쉬자고."},paper:{akainu:"처리하지.",kizaru:"어디 보자~",aokiji:"이걸 또?"}};
function weather(kind,token,x){
 if(!config.talk||!WEATHER_LINES[kind])return;
 const now=performance.now();
 for(const p of pets.values()){
  if(!eligiblePet(p)||p.bubbleUntil||now-(p.weatherAt??-Infinity)<2500||Number.isFinite(x)&&Math.abs(p.x+size(p).w/2-x)>155)continue;
  p.weatherSeen ||= {};const seen=p.weatherSeen[kind] ||= new Set();if(seen.has(token))continue;if(seen.size>=64)seen.delete(seen.values().next().value);seen.add(token);p.weatherAt=now;p.lastAction=now;speak(p,WEATHER_LINES[kind][p.id]); 
 }
}
const UMBRELLA_LINES={
 receive:{akainu:"마침 필요했다.",kizaru:"오오~ 고맙군.",aokiji:"잘 쓸게. 고마워."},
 open:{akainu:"이제 좀 낫군.",kizaru:"이거 편리하군~",aokiji:"비 안 맞겠어."},
 close:{akainu:"그쳤군.",kizaru:"벌써 그친 건가~",aokiji:"이제 접어도 되겠다."}
};
const TOOL_NAMES={umbrella:"우산",broom:"빗자루",pan:"쓰레받이"};
const toolsOnFloor=new Map();let toolDrag=null,nextPanCheck=0,pendingPanCleaner=null;
const PAN_LINES={akainu:"쓰레받이를 가져오게.",kizaru:"쓰레받이가 필요하군~",aokiji:"쓰레받이 좀 줄래?"};
const PILE_LINES={akainu:"정리 좀 하게.",kizaru:"많이도 쌓였군~",aokiji:"청소해야겠는데."};
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
let work,layer,config=defaults(),publicConfig=defaults(),admin=false,raf=0,last=0,started=false,drag=null,seenAt=0,meetingAt=0,restWakeAt=0;
const pets=new Map(),foods=new Map();
// Fictional desktop props: no archive, filesystem, or database calls.
let shredder=null,confetti=null,ctx=null,paperDrag=null,searchGrab=null,shredJob=null,shredUntil=0,nextPaper=0,nextRest=0,sweep=null,mouseFloor=null;
const papers=new Map(),scraps=[];let paperId=0,pileTalkAt=0;
const PAPER_LIMIT=8,SCRAP_LIMIT=1200,REST_IDLE=90000;

const stateFrames={idle:[0,2,420],walk:[2,4,160],lift:[6,4,110],eat:[10,4,230],sleep:[14,2,650],land:[16,2,100],cheer:[6,4,170],carry:[2,4,200],jump:[6,1,150],brace:[6,1,120],chairWalk:[2,4,180],chairSit:[0,1,500],inspect:[0,2,550],paperPause:[0,1,500],chairPlace:[0,1,500],chairStand:[0,1,500],edgeSit:[0,1,500],hang:[6,4,150],climb:[2,4,140]};
function size(p){return {w:config.size,h:Math.round(config.size*1.2)}}
function dims(){return {w:layer?.clientWidth||0,h:layer?.clientHeight||0}}
function bounds(p){let {w,h}=dims(),s=size(p);return {x:Math.max(0,w-s.w),y:Math.max(0,h-s.h)}}
// Taskbar top is the ground; visible memo and window edges are optional platforms.
function ground(p){return Math.max(0,dims().h-size(p).h)}
function safeZone(){return {left:0,right:dims().w,floor:dims().h}}
function floor(p){return ground(p)}
// Use actual live DOM geometry, not saved desktop positions. Memo IDs survive re-rendering.
function surfaces(){
 const r=layer.getBoundingClientRect(),d=dims(),sx=d.w/(r.width||1),sy=d.h/(r.height||1);
 return Array.from(work.querySelectorAll(".mw-window, #marine-memo-layer .mx-sticky")).flatMap(el=>{
  if(el.hidden||!el.isConnected)return [];
  const b=el.getBoundingClientRect(),left=clamp((b.left-r.left)*sx,0,d.w),right=clamp((b.right-r.left)*sx,0,d.w),top=(b.top-r.top)*sy;
  if(!b.width||!b.height||right-left<config.size*.75||top<size().h||top>=d.h-4)return [];
  const memo=el.dataset.memo;
  return [{el,key:memo==null?el:"memo:"+memo,memo:memo!=null,left,right,top,z:memo==null?(Number(el.style.zIndex)||100)+1:9}];
 });
}
function surfaceRange(p,s){return [s.left,Math.max(s.left,s.right-size(p).w)]}
function exposed(p,s,x,list){
 const mid=x+size(p).w/2;
 // A surface covered by a higher window is not a landing target.
 return !list.some(t=>t.key!==s.key&&t.z>s.z&&mid>=t.left&&mid<=t.right&&t.top<=s.top&&t.el.getBoundingClientRect().bottom>s.el.getBoundingClientRect().top);
}
function surfaceAt(p,list,from,to){
 const mid=p.x+size(p).w/2;
 return list.filter(s=>mid>=s.left&&mid<=s.right&&s.top-size(p).h>=from-12&&s.top-size(p).h<=to+1&&exposed(p,s,p.x,list))
  .sort((a,b)=>a.top-b.top||b.z-a.z)[0];
}
function clearSurface(p){p.platform=null;p.hop=null;p.grip=null;delete p.el.dataset.platform;p.el.style.setProperty("--mp-platform-z","")}
function elevate(p,z){p.el.dataset.platform="true";p.el.style.setProperty("--mp-platform-z",String(z))}
function landSurface(p,s,now){
 p.hop=null;p.grip=null;p.platform=s;const [lo,hi]=surfaceRange(p,s);p.x=clamp(p.x,lo,hi);p.y=s.top-size(p).h;
 elevate(p,s.z);p.dir=0;setState(p,"land",220,now);p.next=now+rnd(1200,2600);sound("land");
}
function fallSurface(p,now){clearSurface(p);elevate(p,9000);p.silentLand=true;setState(p,"drop",0,now)}
function gripTarget(p,list){
 if(reduced())return null;
 const mid=p.x+size(p).w/2;
 return list.filter(s=>s.top<=floor(p)-7&&mid>=s.left+3&&mid<=s.right-3&&Math.abs(p.y-s.top)<=21&&exposed(p,s,p.x,list)).sort((a,b)=>Math.abs(p.y-a.top)-Math.abs(p.y-b.top)||b.z-a.z)[0];
}
function startGrip(p,s,now){
 const [lo,hi]=surfaceRange(p,s);p.x=clamp(p.x,lo,hi);p.y=s.top+2;
 p.hop=null;p.platform=null;p.grip={key:s.key,left:s.left,start:now,stage:"hang"};
 p.dir=3;elevate(p,s.z);setState(p,"hang",0,now);sound("grip");
 speak(p,{akainu:"흥.",kizaru:"오오~ 위험하군~",aokiji:"이런."}[p.id]);
}
function tickGrip(p,list,now){
 const a=p.grip,s=list.find(t=>t.key===a.key);
 if(!s||s.top>floor(p)-7){fallSurface(p,now);return}
 const [lo,hi]=surfaceRange(p,s);p.x=clamp(p.x+s.left-a.left,lo,hi);a.left=s.left;
 if(!exposed(p,s,p.x,list)){fallSurface(p,now);return}
 p.dir=3;elevate(p,s.z);
 if(a.stage==="hang"){
  p.y=s.top+2;
  if(now-a.start>=650||reduced()){a.stage="climb";a.start=now;setState(p,"climb",0,now);sound("climb")}
 }else{
  const q=reduced()?1:clamp((now-a.start)/620,0,1);
  p.y=s.top+2-(size(p).h+2)*(q*q*(3-2*q));
  if(q>=1){landSurface(p,s,now);if(p.id==="akainu")speak(p,"별것 아니군.");if(p.id==="aokiji")speak(p,"힘 빠지네.");if(p.id==="kizaru")speak(p,"올라왔네~")}
 }
}
function startHop(p,s,now){
 const [lo,hi]=surfaceRange(p,s),x=clamp(p.x,lo,hi);
 p.hop={key:s.key,x:p.x,y:p.y,start:now,duration:640+Math.min(300,Math.abs(x-p.x)*2),z:Math.max(p.platform.z,s.z)+1};p.platform=null;
 elevate(p,p.hop.z);p.dir=x<p.x?1:2;setState(p,"jump",0,now);
}
function tickHop(p,list,now){
 const a=p.hop,s=list.find(v=>v.key===a.key);
 if(!s){fallSurface(p,now);return}
 const [lo,hi]=surfaceRange(p,s),x=clamp(a.x,lo,hi),q=reduced()?1:clamp((now-a.start)/a.duration,0,1),end=s.top-size(p).h;
 if(!exposed(p,s,x,list)){fallSurface(p,now);return}
 const catchEdge=!reduced()&&a.y-end>85&&s.top<=floor(p)-7,aim=catchEdge?s.top+2:end;
 p.x=a.x+(x-a.x)*q;p.y=Math.max(0,a.y+(aim-a.y)*q-Math.sin(Math.PI*q)*Math.max(30,Math.abs(end-a.y)*.5+16));
 if(q>=1){if(catchEdge)startGrip(p,s,now);else landSurface(p,s,now)}
}
function tickSurface(p,list,now,dt,reduce){
 const old=p.platform,s=list.find(v=>v.key===old.key);
 if(!s){fallSurface(p,now);return}
 const [lo,hi]=surfaceRange(p,s);
 p.x=clamp(p.x+s.left-old.left,lo,hi);p.target=clamp(p.target+s.left-old.left,lo,hi);p.y=s.top-size(p).h;p.platform=s;elevate(p,s.z);
 if(!exposed(p,s,p.x,list)){fallSurface(p,now);return}
 if(p.until&&now>=p.until){setState(p,"idle",0,now);p.next=now+rnd(900,1800)}
 if(p.state==="walk"){
  const dx=p.target-p.x;if(!config.speed||reduce||Math.abs(dx)<2){setState(p,"idle",0,now);p.dir=0;p.next=now+rnd(500,1800)}
  else{p.x+=Math.sign(dx)*Math.min(Math.abs(dx),dt*(config.speed===2?.072:.034)*MOTION[p.id].speed);p.dir=dx<0?1:2}
 }else if(p.state==="idle"&&now>=p.next&&config.speed&&!reduce){
  const options=list.filter(t=>{
   if(t.key===s.key||Math.abs(t.top-s.top)>105)return false;
   const [a,b]=surfaceRange(p,t),x=clamp(p.x,a,b);
   return Math.abs(x-p.x)<=125&&Math.abs(x-p.x)+Math.abs(t.top-s.top)>18&&exposed(p,t,x,list);
  });
  if(options.length&&Math.random()<.36){startHop(p,options[Math.floor(Math.random()*options.length)],now);return}
  if(p.id==="kizaru"&&Math.random()<.38){p.dir=0;setState(p,"edgeSit",rnd(3800,7000),now)}
  else if(p.id==="aokiji"&&s.memo&&Math.random()<.52){p.dir=1;setState(p,"sleep",rnd(4500,8000),now)}
  else{p.target=Math.random()<.5?lo:hi;setState(p,"walk",0,now);p.next=now+1800;}
 }
}
const frameBottom=[45,45,48,45,48,45,43,44,43,44,45,45,45,45,45,45,46,46];
function paintFrame(p,f){
 const trimmed=p.id==="aokiji"&&p.dir===1&&(f===14||f===15)?48:frameBottom[f];
 const offset=p.state==="lift"?0:Math.round((48-trimmed)*size(p).h/48);
 p.el.style.setProperty("--mp-frame",String(f));
 p.el.style.setProperty("--mp-foot",offset+"px");
}
function draw(p){p.el.style.setProperty("--mp-x",Math.round(p.x)+"px");p.el.style.setProperty("--mp-y",Math.round(p.y)+"px");p.el.style.setProperty("--mp-w",size(p).w+"px");p.el.style.setProperty("--mp-h",size(p).h+"px");p.el.style.setProperty("--mp-dir",String(p.dir));p.el.dataset.dir=String(p.dir)}
function setState(p,state,duration=0,now=performance.now()){p.state=state;p.start=now;p.until=duration?now+duration:0;p.el.dataset.state=state}
function speak(p,msg,ms=2300){if(!msg)return;p.queuedSpeech=null;const b=p.bubble;b.textContent=msg;b.hidden=false;p.bubbleUntil=performance.now()+ms;b.style.left="50%";const {w}=dims();if(p.x<65)b.style.left="90%";else if(p.x>w-90)b.style.left="0%"}
function queueLanding(p){
 if(p.bubbleUntil>performance.now())p.queuedSpeech=TYPES[p.id].land;
 else speak(p,TYPES[p.id].land);
}
function clickPet(p){
 const now=performance.now(),t=TYPES[p.id];
 if(p.action){if(p.action.kind==="rest")p.action.wake=true;return}
 p.clickCount=now-(p.lastClick??-Infinity)<1200?(p.clickCount||1)+1:1;
 p.lastClick=now;p.lastAction=now;p.next=now+2500;
 if(p.state!=="drop"&&!p.hop&&!p.grip)setState(p,"idle");
 speak(p,p.clickCount>=3?t.repeat:t.click);
}
function addPet(id){const t=TYPES[id],el=elt("button","mp-pet");el.type="button";el.dataset.pet=id;el.setAttribute("aria-label",t.name+" · 클릭하거나 드래그");el.style.setProperty("--mp-sheet",'url("'+BASE+id+'.png?v=2")');const shadow=elt("span","mp-shadow"),sprite=elt("span","mp-sprite"),b=elt("span","mp-bubble");b.hidden=true;b.setAttribute("aria-hidden","true");const umbrella=elt("span","mp-held-umbrella"),brush=elt("span","mp-held-broom");umbrella.hidden=brush.hidden=true;const chair=elt("span","mp-chair"),seatLegs=elt("span","mp-seat-legs"),chairFront=elt("span","mp-chair-front"),held=elt("span","mp-held-paper"),light=elt("span","mp-lantern");
 chair.append(elt("i","mp-chair-back"),elt("i","mp-chair-seat"),elt("i","mp-chair-feet"));seatLegs.setAttribute("aria-hidden","true");chair.hidden=held.hidden=light.hidden=true;el.append(shadow,chair,sprite,seatLegs,chairFront,held,light,umbrella,brush,b);layer.append(el);const zone=safeZone();const p={id,el,sprite,chair,held,light,umbrella,brush,bubble:b,x:clamp(35+ids.indexOf(id)*70,0,zone.right-config.size),y:0,dir:0,state:"idle",start:0,until:0,next:performance.now()+rnd(1500,5000),target:0,lastAction:performance.now(),bubbleUntil:0,foodDue:performance.now()+1000+ids.indexOf(id)*1200};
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
function feed(p,f){if(!p||p.action||p.hop||p.grip||!f||p.id!==f.id||!foods.has(f.id)||(p.state==="lift"||p.state==="drop"))return false;f.el.remove();foods.delete(f.id);p.lastAction=performance.now();p.foodDue=p.lastAction+config.food*1000;p.next=p.lastAction+4000;p.dir=0;setState(p,"eat",2800);speak(p,TYPES[p.id].eat,2600);return true}
function begin(e,item,isFood){if(e.button!==0||drag||paperDrag||searchGrab||toolDrag)return;seenAt=performance.now();e.preventDefault();e.stopPropagation();const old={x:item.x,y:item.y};drag={item,isFood,id:e.pointerId,sx:e.clientX,sy:e.clientY,ox:old.x,oy:old.y,moved:false,platform:item.platform,resting:!isFood&&item.action?.kind==="rest"};try{item.el.setPointerCapture(e.pointerId)}catch{}
item.el.addEventListener("pointermove",move);item.el.addEventListener("pointerup",end);item.el.addEventListener("pointercancel",cancel);item.el.addEventListener("lostpointercapture",cancel);}
function move(e){if(!drag||e.pointerId!==drag.id)return;const d=drag,p=d.item,dx=(e.clientX-d.sx)*(dims().w/(layer.getBoundingClientRect().width||1)),dy=(e.clientY-d.sy)*(dims().h/(layer.getBoundingClientRect().height||1));if(!d.moved&&Math.hypot(dx,dy)<4)return;
if(!d.moved){d.moved=true;if(d.isFood)p.el.dataset.drag="true";else{cancelPetAction(p);clearSurface(p);p.light.hidden=true;p.lastAction=performance.now();d.liftedAt=p.lastAction;d.holdSpoken=false;p.summonPending=false;p.summonDrop=false;setState(p,"lift");p.dir=0;paintFrame(p,6);sound("lift");speak(p,d.resting?REST_LINES.lift[p.id]:TYPES[p.id].lift)}}
const b=d.isFood?{x:dims().w-22,y:dims().h-22}:bounds(p);p.x=clamp(d.ox+dx,0,b.x);p.y=clamp(d.oy+dy,0,b.y);if(d.isFood)foodDraw(p);else draw(p)}
function finish(e,canceled){if(!drag||e.pointerId!==drag.id)return;const d=drag,p=d.item;drag=null;p.el.removeEventListener("pointermove",move);p.el.removeEventListener("pointerup",end);p.el.removeEventListener("pointercancel",cancel);p.el.removeEventListener("lostpointercapture",cancel);try{if(p.el.hasPointerCapture(e.pointerId))p.el.releasePointerCapture(e.pointerId)}catch{}
if(d.isFood){
 delete p.el.dataset.drag;
 if(d.moved&&!canceled){
  const x=e.clientX,y=e.clientY;
  const targets=[...pets.values()].filter(t=>{
   if(t.action||t.hop||t.grip||t.state==="lift"||t.state==="drop")return false;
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
  const now=performance.now(),list=surfaces(),restored=canceled&&d.platform?list.find(v=>v.key===d.platform.key):null,near=restored||surfaceAt(p,list,p.y-8,p.y+22);
  if(restored)p.x+=restored.left-d.platform.left;
  if(near){landSurface(p,near,now);if(!canceled)queueLanding(p)}
  else if(!canceled&&gripTarget(p,list)){startGrip(p,gripTarget(p,list),now)}
  else if(reduced()||p.y>=floor(p)){const lower=surfaceAt(p,list,p.y,floor(p));if(lower)landSurface(p,lower,now);else{clearSurface(p);p.y=floor(p);setState(p,"land",250);sound("land")}if(!canceled)queueLanding(p)}
  else{p.silentLand=canceled;setState(p,"drop");elevate(p,9000)}
  paintFrame(p,p.grip?6:p.state==="drop"?0:16);draw(p);p.next=p.lastAction+2500;
 }else if(!canceled)clickPet(p);
}
}
const end=e=>finish(e,false),cancel=e=>finish(e,true);
function loop(now){if(!started)return;raf=requestAnimationFrame(loop);const dt=Math.min(60,now-(last||now));last=now;if(document.hidden||!layer.clientWidth||!layer.clientHeight)return;
const reduce=reduced(),zone=safeZone();
tickProps(now,dt);maybeRest(now);
if(config.talk&&scraps.length>=145&&now>=pileTalkAt){
 const candidates=[...pets.values()].filter(p=>!p.action&&!p.grip&&!p.hop&&!p.bubbleUntil&&p.state==="idle"&&now-(p.pileSpoken??-Infinity)>90000);
 const p=candidates[0];if(p){speak(p,PILE_LINES[p.id]);p.pileSpoken=now;p.lastAction=now;pileTalkAt=now+6500}
}
const list=[...pets.values()].some(p=>p.platform||p.hop||p.grip||p.state==="drop")?surfaces():[];
for(const p of pets.values()){
 const priorX=p.x;
 if(p.bubbleUntil&&now>=p.bubbleUntil){p.bubble.hidden=true;p.bubbleUntil=0;if(p.queuedSpeech){const msg=p.queuedSpeech;p.queuedSpeech=null;speak(p,msg)}}
 if(p.action&&drag?.item!==p){tickPetAction(p,now,dt);paintPet(p,now,reduce);pushScraps(p,priorX);continue}


 if(p.state==="lift"&&drag?.item===p&&drag.moved&&!drag.holdSpoken&&now-drag.liftedAt>=4000){drag.holdSpoken=true;speak(p,TYPES[p.id].hold)}
 if(p.state==="drop"&&drag?.item!==p){
  p.light.hidden=true;const fy=floor(p),next=reduce?fy:Math.min(fy,p.y+dt*.85);
  const surface=p.summonDrop?null:surfaceAt(p,list,p.y,next);
  if(surface){landSurface(p,surface,now);if(!p.silentLand)queueLanding(p);p.silentLand=false}
  else{p.y=next;if(p.summonPending&&(p.y>=55||p.y>=fy)){p.summonPending=false;speak(p,TYPES[p.id].summon)}
   if(p.y>=fy){p.summonDrop=false;clearSurface(p);setState(p,"land",220,now);p.next=now+1800;if(!p.silentLand)queueLanding(p);p.silentLand=false;sound("land")}}
  paintFrame(p,p.state==="drop"?0:16);draw(p);continue;
 }
 if(drag?.item!==p&&p.grip){tickGrip(p,list,now);paintPet(p,now,reduce);continue}
 if(drag?.item!==p&&p.hop){tickHop(p,list,now);paintPet(p,now,reduce);continue}
 if(drag?.item!==p&&p.platform){tickSurface(p,list,now,dt,reduce);paintPet(p,now,reduce);continue}
 if(p.state!=="lift"&&!(drag&&drag.item===p)){
  const maxX=Math.max(0,zone.right-size(p).w);p.x=clamp(p.x,0,maxX);
  const fy=floor(p);p.y=fy;
  if(p.until&&now>=p.until){setState(p,"idle",0,now);p.next=now+rnd(1600,4500)}
  if(p.state==="walk"){p.target=clamp(p.target,0,maxX);const dx=p.target-p.x,dist=Math.abs(dx);const step=Math.min(dist,dt*(config.speed===2?.072:.034)*MOTION[p.id].speed);if(dist>0)p.x+=Math.sign(dx)*step;if(dist>3)p.dir=dx<0?1:2;
    if(dist<2){setState(p,"idle",0,now);p.dir=0;p.next=now+rnd(1300,4000)}}
  else if(p.state==="idle"&&now>=p.next){p.next=now+rnd(2200,6000);if(config.speed&&!reduce&&Math.random()<.8){p.target=clamp(p.x+rnd(-120,120),5,maxX);if(Math.abs(p.target-p.x)>5)setState(p,"walk",0,now)}else p.dir=Math.random()<.18?3:0;}
  if(config.talk&&now-Math.max(p.lastAction,seenAt)>config.talk*1000&&p.state!=="eat"&&p.state!=="cheer"&&!p.bubbleUntil){p.lastAction=now;speak(p,TYPES[p.id].idle)}
 }
 
 paintPet(p,now,reduce);pushScraps(p,priorX);
}
if(config.interact&&config.talk&&now>meetingAt&&pets.size>1){meetingAt=now+18000;const ps=[...pets.values()];outer:for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++)if(Math.abs(ps[i].y-ps[j].y)<12&&Math.abs(ps[i].x-ps[j].x)<size(ps[i]).w+10&&ps[i].state==="idle"&&ps[j].state==="idle"&&!ps[i].bubbleUntil&&!ps[j].bubbleUntil){speak(ps[i],TYPES[ps[i].id].click);speak(ps[j],TYPES[ps[j].id].click);break outer}}
}
function apply(raw){config=clean(raw);if(!layer)return;for(const [id,p] of pets)if(!config.enabled.includes(id)){if(drag?.item===p)finish({pointerId:drag.id},true);cancelPetAction(p);p.el.remove();pets.delete(id)}for(const p of pets.values()){p.foodDue=performance.now()+1000;p.next=performance.now()+1200;if(!config.speed&&p.state==="walk")setState(p,"idle");draw(p)}}
function start(target,settings,isAdmin){if(started)return;work=target;if(!work)return;admin=!!isAdmin;publicConfig=clean(settings);layer=elt("div");layer.id="marine-pet-layer";layer.setAttribute("aria-label","바탕화면 캐릭터");work.append(layer);started=true;seenAt=performance.now();mountProps();apply(publicConfig);raf=requestAnimationFrame(loop);try{if(sessionStorage.getItem("marine-pet-report-pending")==="1"){sessionStorage.removeItem("marine-pet-report-pending");notify("report")}}catch{}}
function setPublic(v){publicConfig=clean(v);apply(publicConfig)}
function notify(kind){if(!["report","mission","promotion"].includes(kind))return;for(const p of pets.values()){if(p.action||p.hop||p.grip||p.state==="lift"||p.state==="drop"||drag?.item===p)continue;setState(p,"cheer",2200);p.dir=0;speak(p,kind==="report"?TYPES[p.id].report:TYPES[p.id].cheer);p.lastAction=performance.now()}}
window.addEventListener("marine:activity",e=>notify(e.detail?.kind));
window.addEventListener("pointerdown",()=>{seenAt=restWakeAt=performance.now()},{passive:true});
window.addEventListener("pointermove",()=>{seenAt=performance.now()},{passive:true});

window.addEventListener("keydown",()=>{seenAt=restWakeAt=performance.now()},{passive:true});

function machineRect(){
 const s=size(),h=s.h+14,w=Math.round(s.w*1.22)+12;
 return {x:Math.max(0,dims().w-w-28),y:Math.max(0,dims().h-h),w,h};
}
function mountProps(){
 confetti=elt("canvas","mp-paper-floor");confetti.setAttribute("aria-hidden","true");confetti.height=48;ctx=confetti.getContext("2d");layer.prepend(confetti);
 shredder=elt("div","mp-shredder");shredder.setAttribute("aria-label","미니 파쇄기");shredder.setAttribute("role","img");
 const cabinet=elt("span","mp-shredder-cabinet"),bin=elt("span","mp-shredder-bin"),head=elt("span","mp-shredder-head"),slot=elt("i","mp-shredder-slot"),light=elt("i","mp-shredder-led"),sheet=elt("i","mp-shredder-insert");
 head.append(slot,light,sheet);cabinet.append(bin);shredder.append(cabinet,head);layer.append(shredder);
 nextPaper=performance.now()+rnd(20000,36000);nextRest=performance.now()+REST_IDLE;
 // Track mouse hover at the window in capture phase. The pointer-transparent
 // canvas never needs a click or pointer capture to receive the hover effect.
 const blocked=target=>target?.closest?.(".mw-window,.ws-widget,.ws-sticky,.ws-drawer,.ws-attendance-sheet");
 const floorPoint=e=>{
  const r=layer.getBoundingClientRect(),w=layer.clientWidth,h=layer.clientHeight;
  if(!r.width||!r.height)return null;
  const x=(e.clientX-r.left)*w/r.width,y=(e.clientY-r.top)*h/r.height;
  return x>=0&&x<=w&&y>=h-48&&y<=h?{x,y,w,h}:null;
 };
 window.addEventListener("mousemove",e=>{
  const point=floorPoint(e);
  if(!point||blocked(e.target)){mouseFloor=null;return}
  const old=mouseFloor;
  mouseFloor={...point,dx:old?clamp(point.x-old.x,-14,14):0,at:performance.now(),clientX:e.clientX,clientY:e.clientY};
 },{capture:true,passive:true});
 window.addEventListener("mouseout",e=>{if(!e.relatedTarget)mouseFloor=null},{passive:true});
 window.addEventListener("blur",()=>{mouseFloor=null});
 work.addEventListener("pointerleave",()=>{mouseFloor=null});
 // Touch swiping remains available without intercepting normal desktop controls.
 work.addEventListener("pointerdown",e=>{
  if(e.pointerType==="mouse"||e.button!==0||blocked(e.target)||e.target.closest?.("button,input,textarea,select"))return;
  const point=floorPoint(e);if(!point)return;sweep={id:e.pointerId,...point};
  try{work.setPointerCapture(e.pointerId)}catch{}
 });
 work.addEventListener("pointermove",e=>{
  if(!sweep||e.pointerId!==sweep.id)return;const point=floorPoint(e);if(!point||blocked(e.target))return;
  const dx=clamp(point.x-sweep.x,-14,14);
  for(const p of scraps)if(p.grounded&&Math.hypot(p.x-point.x,point.h-2-p.y-point.y)<18)p.v=clamp(p.v+dx*.25,-3.5,3.5);
  Object.assign(sweep,point);
 },{passive:true});
 const stop=e=>{if(sweep?.id===e.pointerId)sweep=null};
 work.addEventListener("pointerup",stop);work.addEventListener("pointercancel",stop);work.addEventListener("lostpointercapture",stop);
 window.addEventListener("marine:window-drag",e=>pushWindow(e.detail));
}
function paperIcon(){const icon=elt("span","mp-paper-art");icon.setAttribute("aria-hidden","true");return icon}
function spawnPaper(point,air=false){
 if(!layer||papers.size>=PAPER_LIMIT)return null;
 const el=elt("button","mp-paper");el.type="button";el.setAttribute("aria-label","구겨진 종이 · 드래그해서 대장님에게 주기");el.append(paperIcon());layer.append(el);
 const {w,h}=dims(),left=Math.random()<.5,now=performance.now();
 const floorY=Math.max(0,h-24);
 const p={id:++paperId,el,x:air?(left?-24:w+4):clamp((point?.x??w*.4)-12,0,w-24),y:air?floorY*.82:floorY,vx:0,vy:0,rot:0,moving:air,
  arc:air?{left,elapsed:0,duration:rnd(1350,1750),reach:rnd(.65,.79),peak:rnd(.08,.16)}:null};
 papers.set(p.id,p);paperDraw(p);sound("paper");
 el.addEventListener("pointerdown",e=>beginPaper(e,p));el.addEventListener("click",e=>{if(e.detail===0&&!paperDrag){const target=[...pets.values()].find(eligiblePet);if(target)givePaper(target,p)}});
 nextPaper=now+rnd(45000,80000);return p;
}
function paperDraw(p){p.el.style.transform="translate3d("+Math.round(p.x)+"px,"+Math.round(p.y)+"px,0) rotate("+p.rot+"deg)"}
function eligiblePet(p){return p&&!p.action&&!p.hop&&!p.grip&&!["lift","drop"].includes(p.state)&&drag?.item!==p}
function hitPet(x,y){
 const top=document.elementsFromPoint?.(x,y)?.find(e=>!e.closest?.(".mp-paper,.mp-paper-ghost,.mp-tool"));if(top?.closest?.(".mw-window"))return null;
 return [...pets.values()].filter(eligiblePet).map(p=>({p,r:p.el.getBoundingClientRect()})).filter(({r})=>x>=r.left-9&&x<=r.right+9&&y>=r.top-9&&y<=r.bottom+9).sort((a,b)=>Math.hypot(x-(a.r.left+a.r.right)/2,y-(a.r.top+a.r.bottom)/2)-Math.hypot(x-(b.r.left+b.r.right)/2,y-(b.r.top+b.r.bottom)/2))[0]?.p;
}
function beginPaper(e,p){
 if(e.button!==0||paperDrag||drag||searchGrab||toolDrag)return;e.preventDefault();e.stopPropagation();
 const origin={x:p.x,y:p.y};p.arc=null;p.moving=false;p.vx=p.vy=0;paperDrag={p,id:e.pointerId,sx:e.clientX,sy:e.clientY,origin,moved:false};p.el.dataset.drag="true";
 try{p.el.setPointerCapture(e.pointerId)}catch{}
 const move=e=>{if(paperDrag?.id!==e.pointerId)return;const d=paperDrag,dx=e.clientX-d.sx,dy=e.clientY-d.sy;if(Math.hypot(dx,dy)>4)d.moved=true;p.x=clamp(origin.x+dx,0,dims().w-24);p.y=clamp(origin.y+dy,0,dims().h-24);p.rot=0;paperDraw(p)};
 const end=(e,cancel=false)=>{
  if(paperDrag?.id!==e.pointerId)return;const d=paperDrag;paperDrag=null;
  p.el.removeEventListener("pointermove",move);p.el.removeEventListener("pointerup",up);p.el.removeEventListener("pointercancel",abort);p.el.removeEventListener("lostpointercapture",abort);delete p.el.dataset.drag;
  const target=!cancel&&d.moved?hitPet(e.clientX,e.clientY):null;
  if(target&&givePaper(target,p))return;
  p.x=cancel?clamp(origin.x,0,dims().w-24):p.x;p.y=cancel?origin.y:p.y;p.moving=true;p.vx=0;p.vy=0;
 };
 const up=e=>end(e),abort=e=>end(e,true);
 p.el.addEventListener("pointermove",move);p.el.addEventListener("pointerup",up);p.el.addEventListener("pointercancel",abort);p.el.addEventListener("lostpointercapture",abort);
}
function givePaper(p,paper){
 if(!eligiblePet(p)||shredJob||!papers.has(paper.id))return false;
 paper.el.remove();papers.delete(paper.id);
 const now=performance.now(),profile=MOTION[p.id],above=!!p.platform;clearSurface(p);if(above)elevate(p,9000);p.action={kind:"shred",stage:above?"descend":profile.shredDelay?"prepare":"approach",start:now,inserted:false};shredJob=p;
 p.held.hidden=false;p.lastAction=now;p.bubble.hidden=true;p.bubbleUntil=0;p.queuedSpeech=null;p.dir=profile.shredDelay?0:p.dir;setState(p,above?"carry":profile.shredPose,0,now);speak(p,REST_LINES.paper[p.id]);return true;
}
function cancelPetAction(p){
 const a=p.action;if(!a)return;
 if(a.kind==="shred"){if(!a.inserted)spawnPaper({x:p.x+size(p).w/2});if(shredJob===p)shredJob=null}
 if(a.kind==="clean"){p.brush.hidden=true;spawnTool("broom",p.x+size(p).w/2)}p.held.hidden=true;p.chair.hidden=true;p.el.removeAttribute("data-chair");p.action=null;p.next=performance.now()+1600;
}
function finishPetAction(p,now){
 if(shredJob===p)shredJob=null;p.action=null;clearSurface(p);p.held.hidden=true;p.chair.hidden=true;p.el.removeAttribute("data-chair");p.y=floor(p);p.dir=0;setState(p,"idle",0,now);p.next=now+1800;p.lastAction=now;
}
function walkTo(p,target,dt){
 const d=target-p.x;if(Math.abs(d)<1.5){p.x=target;return true}
 p.dir=d<0?1:2;const step=reduced()?Math.abs(d):Math.min(Math.abs(d),Math.max(0,dt)*.075*MOTION[p.id].speed);p.x+=Math.sign(d)*step;return Math.abs(target-p.x)<1.5;
}
function startShred(p,now){
 sound("shred");
 const m=machineRect();p.action.inserted=true;p.held.hidden=true;shredUntil=now+1250;shredder.classList.remove("is-working");void shredder.offsetWidth;shredder.classList.add("is-working");
 // Small strips emerge just above floor: visual only.
 for(let i=0;i<52;i++)scraps.push({
  // Front floor outlet: bias the scatter toward the open desktop rather than under the machine.
  x:m.x+m.w*rnd(.12,.62),y:rnd(9,21),v:rnd(-3.8,.6),vy:rnd(0,.35),grounded:false,color:i%4
 });
 if(scraps.length>SCRAP_LIMIT)scraps.splice(0,scraps.length-SCRAP_LIMIT);
}
function tickPetAction(p,now,dt){
 const a=p.action;if(!a)return;const {w}=dims(),maxX=Math.max(0,w-size(p).w);
 if(a.kind==="clean"){
  p.brush.hidden=false;const s=size(p);if(a.stage==="descend"){p.y=Math.min(floor(p),p.y+dt*.85);if(p.y>=floor(p)){a.stage="approach";setState(p,"carry",0,now)}return}
  p.y=floor(p);
  const pan=floorPan(),panX=pan?.x??null;
  if((panX===null)!==(a.panX===null)||panX!==null&&Math.abs(panX-a.panX)>22){a.pass=0;planClean(p,a,panX);setState(p,"carry",0,now)}
  if(a.stage==="approach"){if(walkTo(p,clamp(a.startX,0,maxX),dt)){a.stage="sweep";cleanAt(a.pass===1?0:w-1,a.pass===1?1:-1,"broom",dt);setState(p,"walk",0,now)}return}
  const prior=p.x,done=walkTo(p,clamp(a.target,0,maxX),dt),delta=p.x-prior;
  if(Math.abs(delta)>.05||done){const dir=a.pass===1?1:-1,steps=Math.max(1,Math.ceil(Math.abs(delta)/12));for(let i=1;i<=steps;i++){const edge=prior+delta*i/steps+s.w*(dir<0?.15:.85);cleanAt(edge,delta/steps||dir,"broom",dt)}}
  if(done){
   if(pan){collectPan(pan,now);if(a.pass===0){a.pass=1;planClean(p,a,pan.x);setState(p,"carry",0,now);return}}
   else{pendingPanCleaner=p.id;speak(p,PAN_LINES[p.id]);}
   p.brush.hidden=true;spawnTool("broom",p.x+s.w/2);finishPetAction(p,now)
  }return;
 }
 if(a.kind==="shred"){
  const m=machineRect(),s=size(p),target=clamp(m.x-s.w+6,0,maxX);
  if(a.stage==="descend"){p.y=reduced()?floor(p):Math.min(floor(p),p.y+dt*.85);if(p.y>=floor(p)){clearSurface(p);a.stage=MOTION[p.id].shredDelay?"prepare":"approach";a.start=now;setState(p,MOTION[p.id].shredPose,0,now)}return}
  p.y=floor(p);
  if(a.stage==="prepare"){if(now-a.start>=MOTION[p.id].shredDelay){a.stage="approach";setState(p,"carry",0,now)}}
  else if(a.stage==="approach"){if(walkTo(p,target,dt)){p.x=target;p.dir=2;setState(p,"jump",0,now);a.stage="jump";a.start=now}}
  else if(a.stage==="jump"){
   p.x=target;p.dir=2;const q=reduced()?1:clamp((now-a.start)/620,0,1);
   p.y=Math.max(0,floor(p)-Math.sin(Math.PI*q)*Math.max(18,m.h-s.h+20));
   if(q>=.46&&!a.inserted)startShred(p,now);
   if(q>=1){a.stage="wait";a.start=now;setState(p,"idle",0,now)}
  }else if(a.stage==="wait"&&now-a.start>=850){a.stage="return";setState(p,"walk",0,now);a.target=clamp(target-s.w-14,0,maxX)}
  else if(a.stage==="return"&&walkTo(p,clamp(a.target,0,maxX),dt))finishPetAction(p,now);
 }else{
  // Chair is borrowed from just outside the desktop and returned there on activity.
  const s=size(p),edge=a.side<0?-s.w-10:w+8,seat=clamp(a.seat,0,maxX);
  p.y=floor(p);const wake=a.wake||restWakeAt>(a.started??a.start??now);
  if(wake&&a.stage==="out"){p.x=clamp(p.x,0,maxX);finishPetAction(p,now);return}
  if(wake&&a.stage==="back"){a.stage="return";p.el.dataset.chair="carry";setState(p,"chairWalk",0,now)}
  if(wake&&["place","sitDown","sit"].includes(a.stage)){
   a.stage="stand";a.start=now;p.el.dataset.chair="placed";setState(p,"chairStand",0,now);p.dir=0;
  }
  if(a.stage==="out"&&walkTo(p,edge,dt)){a.stage="back";p.chair.hidden=false;p.el.dataset.chair="carry";setState(p,"chairWalk",0,now)}
  else if(a.stage==="back"&&walkTo(p,seat,dt)){
   p.x=seat;a.stage="place";a.start=now;sound("chair");p.el.dataset.chair="placed";setState(p,"chairPlace",0,now);p.dir=0;
  }else if(a.stage==="place"&&now-a.start>=320){
   // Visible lowering onto the seat, instead of overlapping a standing sprite.
   a.stage="sitDown";a.start=now;p.el.dataset.chair="seat";setState(p,"chairSit",0,now);
  }else if(a.stage==="sitDown"&&now-a.start>=420){a.stage="sit";p.dir=0;speak(p,REST_LINES.sit[p.id])}
  else if(a.stage==="sit"){p.x=seat;p.dir=0}
  else if(a.stage==="stand"&&now-a.start>=320){
   a.stage="return";p.el.dataset.chair="carry";setState(p,"chairWalk",0,now);
  }else if(a.stage==="return"&&walkTo(p,edge,dt)){p.chair.hidden=true;p.el.removeAttribute("data-chair");a.stage="home";setState(p,"walk",0,now)}
  else if(a.stage==="home"&&walkTo(p,seat,dt))finishPetAction(p,now);
 }
}
function maybeRest(now){
 if(now<nextRest||now-seenAt<REST_IDLE||reduced()||!config.speed||shredJob||[...pets.values()].some(p=>p.action))return;
 const p=[...pets.values()].find(p=>eligiblePet(p)&&!p.platform&&p.state==="idle");if(!p)return;
 const {w}=dims(),side=p.x<w/2?-1:1,seat=clamp(side<0?36:w-size(p).w-115,0,w-size(p).w);
 p.action={kind:"rest",stage:"out",side,seat,started:now};speak(p,REST_LINES.get[p.id]);setState(p,"walk",0,now);nextRest=now+150000;
}
function paintPet(p,now,reduce){
 const [first,count,period]=stateFrames[p.state]||stateFrames.idle;const tempo=["walk","carry","chairWalk"].includes(p.state)?period/MOTION[p.id].speed:period;paintFrame(p,reduce?first:first+Math.floor((now-p.start)/tempo)%count);
 const dark=work?.closest("#desktop")?.dataset.uiMode==="dark";p.light.hidden=!(dark&&p.state==="walk"&&!p.action&&drag?.item!==p);
 updateUmbrella(p,now);draw(p);window.MarineWeather?.petContact({id:p.id,x:p.x,y:p.y,w:size(p).w,h:size(p).h,state:p.state});
}
function pushWindow(detail){
 if(!detail||!layer)return;const {before,after}=detail;if(!before||!after)return;
 const dx=after.x-before.x,dy=after.y-before.y;if(Math.abs(dx)+Math.abs(dy)<.1)return;
 const left=after.x,right=after.x+after.width,oldLeft=before.x,oldRight=before.x+before.width;
 for(const p of pets.values()){
  if(!eligiblePet(p)||(p.platform&&p.platform.el===detail.element))continue;
  const s=size(p),bottom=p.y+s.h;
  if(p.y>=after.y+after.height||bottom<=after.y)continue;
  const intersects=p.x<right+2&&p.x+s.w>left-2;
  const sweptRight=dx>0&&p.x>=oldRight-5&&p.x<right+5;
  const sweptLeft=dx<0&&p.x+s.w<=oldLeft+5&&p.x+s.w>left-5;
  if(!intersects&&!sweptRight&&!sweptLeft)continue;
  const toLeft=left-s.w-2,toRight=right+2,maxX=Math.max(0,dims().w-s.w);
  let target=sweptRight?toRight:sweptLeft?toLeft:Math.abs(dx)>Math.abs(dy)&&dx!==0?(dx>0?toRight:toLeft):Math.abs(p.x-toLeft)<Math.abs(p.x-toRight)?toLeft:toRight;
  if(target<0||target>maxX){const opposite=target===toRight?toLeft:toRight;if(opposite<0||opposite>maxX)continue;target=opposite}
  const now=performance.now(),prev=p.x;
  if(p.platform){const range=surfaceRange(p,p.platform);if(target<range[0]||target>range[1]){p.x=clamp(target,0,maxX);fallSurface(p,now);continue}}
  p.x=clamp(target,0,maxX);p.dir=target>prev?1:2;p.next=now+900;setState(p,"brace",360,now);
  // One line at the beginning of a collision, not once per pointer event.
  if(now-(p.lastBraceMove??-Infinity)>700&&now-(p.lastBraceSpeech??-Infinity)>2500){
   speak(p,MOTION[p.id].brace);p.lastBraceSpeech=now;p.lastAction=now;
  }
  p.lastBraceMove=now;paintPet(p,now,reduced());pushScraps(p,prev);
 }
}
function pushScraps(p,prevX){
 const d=p.x-prevX;if(!d||p.y<floor(p)-6||p.state==="lift")return;
 const s=size(p),edge=p.x+(d>0?s.w*.75:s.w*.25),dir=Math.sign(d);
 let touched=false;
 for(const strip of scraps){const gap=Math.abs(strip.x-edge);if(strip.grounded&&gap<24){strip.v=clamp(strip.v+dir*Math.min(.22,Math.abs(d)*.10)*(1-gap/24),-1.8,1.8);touched=true}}
 if(touched&&Math.abs(d)>.2)sound("scraps");
}
function hoverScraps(now,step){
 if(!mouseFloor||!step||!scraps.length||toolDrag)return;
 const m=mouseFloor,{w,h}=dims();
 if(m.w!==w||m.h!==h){mouseFloor=null;return}
 // Continue to push while the cursor is resting in contact with the pile.
 const hit=document.elementFromPoint?.(m.clientX,m.clientY);
 if(hit?.closest?.(".mw-window,.ws-widget,.ws-sticky,.ws-drawer,.ws-attendance-sheet")){mouseFloor=null;return}
 const dx=now-m.at<90?m.dx:0;if(Math.abs(dx)<.15)return;let touched=false;
 for(const p of scraps){
  if(!p.grounded)continue;
  const d=Math.hypot(p.x+2-m.x,h-2-p.y-m.y);
  if(d>=24)continue;
  const dir=Math.abs(dx)>.5?Math.sign(dx):(p.x+2>=m.x?1:-1);
  const force=(1-d/24)*(.24+Math.min(.42,Math.abs(dx)*.045));
  p.v=clamp(p.v+step*dir*force,-2.1,2.1);touched=true;
 }
 if(touched&&Math.abs(dx)>.7)sound("scraps");
}
function tickProps(now,dt){
 if(!shredder)return;
 const m=machineRect(),{w,h}=dims(),step=Math.min(3,dt/16.67);for(const t of toolsOnFloor.values())if(toolDrag?.t!==t&&(t.y!==h||t.x>w-16)){t.y=h;t.x=clamp(t.x,16,w-16);toolDraw(t)}
 if(now>=nextPanCheck){nextPanCheck=now+110;const pan=floorPan();if(pan){collectPan(pan,now);if(pendingPanCleaner){const cleaner=pets.get(pendingPanCleaner),broom=toolsOnFloor.get("broom");if(!cleaner){pendingPanCleaner=null}else if(broom&&toolDrag?.t!==broom&&eligiblePet(cleaner)){pendingPanCleaner=null;giveTool(cleaner,broom)}}}}
 shredder.style.left=m.x+"px";shredder.style.top=m.y+"px";shredder.style.width=m.w+"px";shredder.style.height=m.h+"px";
 if(shredUntil&&now>=shredUntil){shredder.classList.remove("is-working");shredUntil=0}
 if(now>=nextPaper&&!papers.size&&!shredJob&&!reduced())spawnPaper(null,true);
 else if(now>=nextPaper)nextPaper=now+10000;
 for(const p of papers.values()){
  if(paperDrag?.p===p)continue;const floorY=Math.max(0,h-24);
  if(p.arc){
   // Analytic screen-relative parabola: cross most of the desktop, peak near its top.
   // Using the current dimensions also keeps the arc inside bounds after a resize.
   const a=p.arc;a.elapsed+=Math.max(0,dt);
   const u=clamp(a.elapsed/a.duration,0,1),span=Math.max(0,w-24);
   const from=a.left?-24:w+4,to=span*(a.left?a.reach:1-a.reach);
   const launchY=floorY*.82,apex=floorY*a.peak;
   const rise=Math.sqrt(Math.max(0,launchY-apex)),fall=Math.sqrt(Math.max(0,floorY-apex));
   const peakTime=rise+fall>0?rise/(rise+fall):.5;
   p.x=from+(to-from)*u;p.y=apex+Math.pow((rise+fall)*(u-peakTime),2);
   p.rot=(a.left?1:-1)*u*720;
   if(u>=1){p.arc=null;p.y=floorY;p.entered=true;p.vx=(a.left?1:-1)*Math.min(3.1,Math.max(1,w*.004));p.vy=0;p.rot=0}
   paperDraw(p);continue;
  }
  if(p.moving){
   p.vy+=step*.28;p.x+=p.vx*step;p.y+=p.vy*step;p.rot+=p.vx*step*2;
   if(p.y>=floorY){p.y=floorY;p.vy=Math.abs(p.vy)>2.5?-p.vy*.14:0;p.vx*=Math.pow(.8,step);if(Math.abs(p.vx)<.1&&!p.vy){p.moving=false;p.rot=0}}
   if(p.x>=0&&p.x<=w-24)p.entered=true;
   if(p.entered&&(p.x<0||p.x>w-24)){p.x=clamp(p.x,0,w-24);p.vx*=-.3}
  }else{p.x=clamp(p.x,0,w-24);p.y=floorY}
  paperDraw(p);
 }
 if(!ctx||!w)return;
 if(confetti.width!==w){confetti.width=w;confetti.height=48}
 ctx.clearRect(0,0,w,48);
 hoverScraps(now,step);
 const count=new Map(),palette=["#e5dfc7","#f4efdc","#cfd5c4","#ede7d4"];
 for(const s of scraps)if(s.grounded){const bin=Math.floor(s.x/9);count.set(bin,(count.get(bin)||0)+1)}
 for(const s of scraps){
  const bin=Math.floor(s.x/9),left=count.get(bin-1)||0,right=count.get(bin+1)||0,own=count.get(bin)||0;
  // Dense patches gently spread sideways rather than forming a column.
  if(s.grounded&&own>3){const bias=left===right?((s.x%9)<4.5?-1:1):Math.sign(left-right);s.v=clamp(s.v+bias*Math.min(.13,own*.012)*step,-2.1,2.1)}
  s.x+=s.v*step;if(s.x<2||s.x>w-3){s.x=clamp(s.x,2,w-3);s.v*=-.25}
  s.v*=Math.pow(.80,step);if(Math.abs(s.v)<.025)s.v=0;
  const density=own+(left+right)*.48;
  const level=Math.min(5,Math.max(0,Math.floor(density/5)))*(.35+(s.color%3)*.25);
  if(!s.grounded){s.vy+=step*.48;s.y-=s.vy*step;if(s.y<=level){s.y=level;s.grounded=true}}
  else s.y+=(level-s.y)*Math.min(1,.28*step);
  ctx.fillStyle=palette[s.color];ctx.fillRect(Math.round(s.x),48-Math.round(s.y)-(s.color===1?2:1),4+(s.color%3),s.color===1?2:1);

 }
}
function toolArt(kind){const el=elt("span","mp-tool-art mp-tool-"+kind);el.setAttribute("aria-hidden","true");el.append(elt("i"),elt("b"));return el}
function pointInLayer(x,y){const r=layer?.getBoundingClientRect(),d=dims();if(!r?.width||!r.height)return null;return {x:(x-r.left)*d.w/r.width,y:(y-r.top)*d.h/r.height}}
function toolDraw(t){t.el.style.left=Math.round(t.x-16)+"px";t.el.style.top=Math.round(t.y-32)+"px"}
function spawnTool(kind,x=dims().w*.5){
 if(!layer||!TOOL_NAMES[kind]||kind==="broom"&&[...pets.values()].some(p=>p.action?.kind==="clean"&&!p.brush.hidden))return null;let t=toolsOnFloor.get(kind);
 if(!t){const el=elt("button","mp-tool");el.type="button";el.title=TOOL_NAMES[kind]+" · 드래그하여 사용";el.setAttribute("aria-label",el.title);el.append(toolArt(kind));layer.append(el);t={kind,el};toolsOnFloor.set(kind,t);el.addEventListener("pointerdown",e=>beginTool(e,t))}
 t.x=clamp(x,16,dims().w-16);t.y=dims().h;toolDraw(t);return t;
}
function removeTool(t){t.el.remove();toolsOnFloor.delete(t.kind)}
function sayUmbrella(p,kind,ms=2400){speak(p,UMBRELLA_LINES[kind][p.id],ms)}
function foldUmbrella(p,now){
 const wasOpen=p.umbrella.dataset.open==="true";delete p.umbrella.dataset.open;p.umbrellaOpening=0;
 if(wasOpen){p.umbrellaFolding=now+360;p.umbrella.dataset.folding="true";p.umbrella.hidden=false;sayUmbrella(p,"close")}
 else if(!p.umbrellaFolding)p.umbrella.hidden=true;
}
function updateUmbrella(p,now){
 if(!p.umbrellaOwned)return;const rain=window.MarineWeather?.get?.().mode==="rain";
 if(!rain){if(p.umbrella.dataset.open==="true")foldUmbrella(p,now);if(p.umbrellaFolding&&now>=p.umbrellaFolding){p.umbrellaFolding=0;delete p.umbrella.dataset.folding;p.umbrella.hidden=true}else if(!p.umbrellaFolding)p.umbrella.hidden=true;return}
 if(p.umbrellaFolding){p.umbrellaFolding=0;delete p.umbrella.dataset.folding;p.umbrella.hidden=true}
 if(p.umbrellaOpening&&now>=p.umbrellaOpening){p.umbrellaOpening=0;p.umbrella.dataset.open="true";p.umbrella.hidden=false;sayUmbrella(p,"open")}
 if(!p.umbrellaOpening&&p.umbrella.dataset.open!=="true"){p.umbrellaOpening=now+700;p.umbrella.hidden=true}
}
function weatherChanged(mode,previous){
 const now=performance.now();for(const p of pets.values())if(p.umbrellaOwned){if(mode==="rain"){p.umbrellaFolding=0;delete p.umbrella.dataset.folding;p.umbrella.hidden=true;p.umbrellaOpening=now+900}else foldUmbrella(p,now)}
}
function giveTool(p,t){
 if(!eligiblePet(p))return false;
 if(t.kind==="umbrella"){removeTool(t);p.umbrellaOwned=true;p.umbrella.hidden=true;p.umbrellaFolding=0;delete p.umbrella.dataset.folding;delete p.umbrella.dataset.open;p.umbrellaOpening=window.MarineWeather?.get?.().mode==="rain"?performance.now()+2600:0;sayUmbrella(p,"receive");p.lastAction=performance.now();return true}
 if(t.kind!=="broom")return false;
 removeTool(t);const now=performance.now(),above=!!p.platform;clearSurface(p);pendingPanCleaner=null;p.action={kind:"clean",pass:0};planClean(p,p.action,floorPan()?.x??null);if(above)p.action.stage="descend";p.brush.hidden=false;p.lastAction=now;setState(p,"carry",0,now);return true;
}
function floorPan(){const p=toolsOnFloor.get("pan");return p&&toolDrag?.t!==p&&Math.abs(p.y-dims().h)<3?p:null}
function planClean(p,a,panX){const max=Math.max(0,dims().w-size(p).w),s=size(p);a.panX=panX;a.stage="approach";a.startX=a.pass===1?0:max;a.target=panX===null?0:clamp(panX-s.w*(a.pass===1?.85:.15),0,max)}
function collectPan(p,now){if(cleanAt(p.x,0,"pan")){p.collectUntil=now+220;p.el.dataset.collect="true"}else if(now>=(p.collectUntil||0))delete p.el.dataset.collect}
function cleanAt(x,dx,kind,dt=16.7){
 const {w}=dims(),r=kind==="pan"?19:28,pan=kind==="broom"?floorPan():null,nearPan=pan&&Math.abs(pan.x-x)<=46,target=nearPan?pan.x:clamp(x+Math.sign(dx||-1)*25,3,w-3);let touched=false;
 if(kind==="pan"){for(let i=scraps.length-1;i>=0;i--){if(scraps[i].grounded&&Math.abs(scraps[i].x-x)<r){scraps.splice(i,1);touched=true}}}
 else if(Math.abs(dx)>.05){for(const s of scraps){if(s.grounded&&Math.abs(s.x-x)<r){const dir=Math.sign(dx),front=x+dir*18,move=clamp(dx*1.5,-9,9);s.x=nearPan?pan.x:clamp(dir>0?Math.max(s.x+move,front):Math.min(s.x+move,front),2,w-3);s.v=0;touched=true}}}
 const moved=window.MarineWeather?.cleanFloor?.(x,r,kind==="pan"?"collect":"sweep",target)||0;
 if(touched||moved>0)sound("scraps");
 return touched||moved>0;
}
function beginTool(e,t){
 if(e.button!==0||toolDrag||drag||paperDrag||searchGrab)return;e.preventDefault();e.stopPropagation();const first=pointInLayer(e.clientX,e.clientY);if(!first)return;
 toolDrag={t,id:e.pointerId,oldX:t.x,oldY:t.y,lastX:first.x,moved:false};t.el.dataset.drag="true";try{t.el.setPointerCapture(e.pointerId)}catch{}
 const move=ev=>{if(toolDrag?.id!==ev.pointerId)return;const a=toolDrag,q=pointInLayer(ev.clientX,ev.clientY);if(!q)return;if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>3)a.moved=true;if(!a.moved)return;t.x=clamp(q.x,16,dims().w-16);t.y=clamp(q.y+12,32,dims().h);const hit=document.elementsFromPoint?.(ev.clientX,ev.clientY).find(el=>!el.closest?.(".mp-tool"));if(q.y>dims().h-45&&!hit?.closest?.(".mw-window,.ws-widget,.mx-sticky")&&t.kind!=="umbrella")cleanAt(t.x,q.x-a.lastX,t.kind);a.lastX=q.x;toolDraw(t)};
 const end=(ev,cancel)=>{if(toolDrag?.id!==ev.pointerId)return;const a=toolDrag;toolDrag=null;delete t.el.dataset.drag;t.el.removeEventListener("pointermove",move);t.el.removeEventListener("pointerup",up);t.el.removeEventListener("pointercancel",abort);t.el.removeEventListener("lostpointercapture",abort);
  const pet=!cancel&&a.moved?hitPet(ev.clientX,ev.clientY):null;if(pet&&giveTool(pet,t))return;if(cancel)t.x=a.oldX;t.y=dims().h;if(!cancel&&t.kind==="pan"&&a.moved)cleanAt(t.x,0,"pan");toolDraw(t);
 };const up=ev=>end(ev,false),abort=ev=>end(ev,true);t.el.addEventListener("pointermove",move);t.el.addEventListener("pointerup",up);t.el.addEventListener("pointercancel",abort);t.el.addEventListener("lostpointercapture",abort);
}
function searchTools(query,root,onPlace){
 const q=String(query||"").trim().replace(/\s+/g,"");const kinds=q==="우산"?["umbrella"]:q==="빗자루"?["broom"]:q==="쓰레받이"?["pan"]:["청소","청소도구"].includes(q)?["broom","pan"]:null;if(!kinds)return false;
 const list=elt("div","mp-food-results");list.append(elt("h3",null,kinds.length>1?"청소도구":TOOL_NAMES[kinds[0]]));const status=elt("p","mp-search-status");status.setAttribute("role","status");
 for(const kind of kinds){const card=elt("div","mp-search-food"),handle=elt("button","mp-food-handle"),info=elt("div");handle.type="button";handle.setAttribute("aria-label",TOOL_NAMES[kind]+" · 드래그 또는 Enter로 꺼내기");handle.append(toolArt(kind));info.append(elt("strong",null,TOOL_NAMES[kind]),elt("p",null,kind==="umbrella"?"대장님에게 전달하세요.":kind==="broom"?"바닥을 쓸거나 대장님에게 건네세요.":"바닥의 종잇조각과 눈을 모아 수거하세요."));card.append(handle,info);list.append(card);
  const clean=()=>{if(searchGrab?.handle===handle){searchGrab.ghost?.remove();searchGrab=null}};
  handle.addEventListener("pointerdown",e=>{if(e.button!==0||toolDrag||drag||paperDrag||searchGrab)return;e.preventDefault();searchGrab={id:e.pointerId,x:e.clientX,y:e.clientY,handle,ghost:null};try{handle.setPointerCapture(e.pointerId)}catch{}});
  handle.addEventListener("pointermove",e=>{const d=searchGrab;if(d?.handle!==handle||d.id!==e.pointerId)return;if(!d.ghost&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;if(!d.ghost){d.ghost=elt("div","mp-paper-ghost");d.ghost.append(toolArt(kind));document.body.append(d.ghost)}d.ghost.style.left=e.clientX+"px";d.ghost.style.top=e.clientY+"px"});
  handle.addEventListener("pointerup",e=>{const d=searchGrab;if(d?.handle!==handle||d.id!==e.pointerId)return;const moved=!!d.ghost;clean();if(!moved){if(e.pointerType==="touch"&&spawnTool(kind))onPlace?.();return;}const hit=document.elementFromPoint(e.clientX,e.clientY),point=pointInLayer(e.clientX,e.clientY),pet=hitPet(e.clientX,e.clientY),bar=hit?.closest("#taskbar");if(!point||(!pet&&!bar&&(!hit?.closest("#work")||hit.closest(".mw-window")))){status.textContent="바탕화면에 놓아 주세요.";return}const t=spawnTool(kind,point.x);if(t&&pet)giveTool(pet,t);if(bar)onPlace?.();status.textContent=t?TOOL_NAMES[kind]+" 꺼냄":"지금 청소 중입니다."});
  handle.addEventListener("pointercancel",clean);handle.addEventListener("lostpointercapture",clean);handle.addEventListener("click",e=>{if(e.detail===0&&spawnTool(kind))onPlace?.()});
 }
 list.append(status);root.append(list);return true;
}
function searchPaper(query,root,onPlace){
 if(String(query||"").trim()!=="종이")return false;
 const list=elt("div","mp-food-results"),card=elt("div","mp-search-food"),handle=elt("button","mp-food-handle mp-search-paper"),info=elt("div"),status=elt("p","mp-search-status");
 handle.type="button";handle.setAttribute("aria-label","종이 · 드래그 또는 Enter로 꺼내기");handle.append(paperIcon());info.append(elt("strong",null,"구겨진 종이"),elt("p",null,"파쇄용 폐지"));card.append(handle,info);list.append(elt("h3",null,"종이"),card,status);root.append(list);
 status.setAttribute("role","status");
 const cleanup=()=>{if(searchGrab?.handle!==handle)return;searchGrab.ghost?.remove();searchGrab=null};
 handle.addEventListener("pointerdown",e=>{if(e.button!==0||searchGrab||paperDrag||drag)return;e.preventDefault();searchGrab={id:e.pointerId,x:e.clientX,y:e.clientY,handle,ghost:null};try{handle.setPointerCapture(e.pointerId)}catch{}});
 handle.addEventListener("pointermove",e=>{
  const d=searchGrab;if(d?.handle!==handle||d.id!==e.pointerId)return;if(!d.ghost&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
  if(!d.ghost){d.ghost=elt("div","mp-paper-ghost");d.ghost.append(paperIcon());document.body.append(d.ghost)}d.ghost.style.left=e.clientX+"px";d.ghost.style.top=e.clientY+"px";
 });
 handle.addEventListener("pointerup",e=>{
  const d=searchGrab;if(d?.handle!==handle||d.id!==e.pointerId)return;const moved=!!d.ghost;cleanup();if(!moved){if(e.pointerType==="touch"&&spawnPaper())onPlace?.();return;}
  const hit=document.elementFromPoint(e.clientX,e.clientY),r=layer?.getBoundingClientRect();if(!r)return;
  const bar=!!hit?.closest("#taskbar"),desktop=!!hit?.closest("#work")&&!hit?.closest(".mw-window");
  if(!bar&&!desktop){status.textContent="바탕화면에 놓아 주세요.";return}
  const p=spawnPaper({x:e.clientX-r.left});if(!p){status.textContent="바탕화면에 있는 종이를 먼저 사용해 주세요.";return}
  const target=hitPet(e.clientX,e.clientY);if(target)givePaper(target,p);if(bar)onPlace?.();status.textContent="종이를 꺼냈습니다.";
 });
 handle.addEventListener("pointercancel",cleanup);handle.addEventListener("lostpointercapture",cleanup);
 handle.addEventListener("click",e=>{if(e.detail===0&&!searchGrab&&spawnPaper())onPlace?.()});
 return true;
}

function mountSettings(root,opts){if(!opts.admin)return;const section=elt("section","mp-settings"),title=elt("h3",null,"바탕화면 캐릭터"),pick=elt("div","mp-pick-row"),options=elt("div","mp-options"),feedback=elt("p","mp-feedback",opts.admin?"부를 수 있는 대장님을 선택하세요. 공유 설정 연결 시 방문자 기본값으로 저장됩니다.":"이 브라우저에서 부를 수 있는 대장님을 선택하세요."),actions=elt("div","mp-actions");section.append(title,pick,options,actions,feedback);root.append(section);const draft=clean(opts.admin?opts.value:readLocal()||publicConfig);
for(const id of ids){const l=elt("label","mp-pick"),c=elt("input");c.type="checkbox";c.checked=draft.enabled.includes(id);const portrait=elt("span","mp-portrait");portrait.style.backgroundImage='url("'+BASE+id+'.png?v=2")';l.append(c,portrait,elt("span",null,TYPES[id].name));pick.append(l);c.onchange=()=>{draft.enabled=c.checked?[...draft.enabled,id]:draft.enabled.filter(x=>x!==id)}}
function option(key,label,values){const l=elt("label",null,label),s=elt("select");for(const [value,text] of values){const op=elt("option",null,text);op.value=String(value);s.append(op)}s.value=String(draft[key]);s.onchange=()=>draft[key]=Number(s.value);l.append(s);options.append(l)}
option("size","크기",[[32,"작게 (32px)"],[40,"기본 (40px)"],[48,"크게 (48px)"]]);option("speed","이동",[[0,"멈춤"],[1,"보통"],[2,"빠르게"]]);option("talk","말풍선 간격",[[0,"자동 대사 끄기"],[30,"30초"],[60,"1분"],[120,"2분"]]);
const l=elt("label",null,"캐릭터끼리 대화"),cb=elt("input");cb.type="checkbox";cb.checked=draft.interact;cb.onchange=()=>draft.interact=cb.checked;l.append(cb);options.append(l);
const save=elt("button",null,opts.admin?"캐릭터 기본 설정 저장":"내 캐릭터 설정 저장");save.type="button";actions.append(save);save.onclick=async()=>{save.disabled=true;try{const val=clean(draft);if(opts.admin){feedback.textContent=await opts.save(val);setPublic(val)}else{const ok=writeLocal(val);apply(val);feedback.textContent=ok?"이 브라우저에 저장했습니다.":"현재 화면에만 적용했습니다.";}}catch(e){feedback.textContent=e.message||"저장하지 못했습니다."}finally{save.disabled=false}};
if(!opts.admin){const reset=elt("button",null,"블로그 기본 배치로 복원");reset.type="button";reset.onclick=()=>{removeLocal();apply(publicConfig);section.remove();mountSettings(root,opts)};actions.append(reset)}
}
function summon(){
 if(!layer)return false;const id=config.enabled.find(x=>!pets.has(x));if(!id){if(!pets.size){const msg=elt("div","mp-summon-toast","환경 설정에서 대장님을 선택하세요.");layer.append(msg);setTimeout(()=>msg.remove(),2200)}return false}
 const p=addPet(id),zone=safeZone();p.x=clamp(zone.right*.55+(pets.size-2)*58,0,zone.right-size(p).w);p.y=reduced()?floor(p):-size(p).h;setState(p,reduced()?"land":"drop",reduced()?220:0);paintFrame(p,reduced()?16:0);draw(p);if(reduced()){speak(p,TYPES[id].summon);queueLanding(p)}else{p.summonPending=true;p.summonDrop=true}return true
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
   if(!grab||grab.id!==e.pointerId)return;const moved=!!grab.ghost;removeGhost();if(!moved){if(e.pointerType==="touch"&&spawnFood(key))onPlace?.();return;}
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
window.MarinePets={clean,start,mountSettings,notify,searchFood,searchPaper,searchTools,summon,weather,weatherChanged,updateMode:(settings,isAdmin)=>{admin=!!isAdmin;setPublic(settings)}};
})();
