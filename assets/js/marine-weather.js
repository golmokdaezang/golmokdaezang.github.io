/* Lightweight, local-only MARINE OS desktop weather. No external assets or network. */
(()=>{
"use strict";
const KEY="marine-weather-v1",MODES=["off","snow","rain","sea"],names={off:"끄기",snow:"눈",rain:"비",sea:"바다"},clamp=(v,a,b)=>Math.max(a,Math.min(Math.max(a,b),v)),rnd=(a,b)=>a+Math.random()*(b-a);
const holiday=()=>{try{return ["12/24","12/25"].includes(new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Seoul",month:"2-digit",day:"2-digit"}).format(new Date()))}catch{return false}};
let prefs={mode:holiday()?"snow":"off",sound:false,volume:25};try{const v=JSON.parse(localStorage.getItem(KEY)||"null");if(v){if(MODES.includes(v.mode))prefs.mode=v.mode;prefs.sound=v.sound===true;if(Number.isFinite(v.volume))prefs.volume=clamp(v.volume,0,100)}}catch{}
let work,back,front,ctx,fx,button,panel,raf=0,last=0,clock=0,w=0,h=0,token=0,accum=0,nextSpeech=0,nextCaps=0,nextBoat=0,seeded=false,highSnow=false,ballSeq=0,activeDrag=null;
const flakes=[],splashes=[],prints=[],balls=[],men=[],boats=[],collapseEvents=[],caps=new Map(),petTracks=new Map(),puddles=[];
let bank=[],surfaces=[];
const reduced=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const node=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const rect=(c,x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.round(a),Math.round(b))};
let ac=null,noise=null,filter=null,gain=null,unlocked=false;
function audio(){
 const active=unlocked&&prefs.sound&&prefs.volume&&prefs.mode!=="off"&&prefs.mode!=="snow"&&!document.hidden;
 if(!active){if(gain&&ac){gain.gain.setTargetAtTime(0,ac.currentTime,.10);if(ac.state==="running")ac.suspend().catch(()=>{})}return}
 try{if(!ac){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;ac=new C();const buf=ac.createBuffer(1,ac.sampleRate*3,ac.sampleRate),data=buf.getChannelData(0);let z=0;for(let i=0;i<data.length;i++){z=.84*z+.16*(Math.random()*2-1);data[i]=z}noise=ac.createBufferSource();noise.buffer=buf;noise.loop=true;filter=ac.createBiquadFilter();gain=ac.createGain();gain.gain.value=0;noise.connect(filter);filter.connect(gain);gain.connect(ac.destination);noise.start()}
 if(ac.state==="suspended")ac.resume().catch(()=>{});
 filter.type=prefs.mode==="rain"?"highpass":"lowpass";filter.frequency.setTargetAtTime(prefs.mode==="rain"?650:440,ac.currentTime,.15);gain.gain.setTargetAtTime(prefs.volume/100*(prefs.mode==="rain"?.18:.27),ac.currentTime,.25);
 }catch{}
}
function audioWave(){if(ac?.state==="running"&&gain&&prefs.sound&&prefs.mode==="sea"&&!document.hidden){const v=(.64+.36*Math.sin(clock/1200))*prefs.volume/100*.27;gain.gain.setTargetAtTime(v,ac.currentTime,.2)}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{}}
function disposeProps(){for(const b of [...balls,...men])b.el.remove();balls.length=men.length=0;activeDrag=null}
function clearSnow(){disposeProps();bank.fill(0);for(const cap of caps.values())cap.el.remove();caps.clear();prints.length=0;collapseEvents.length=0;highSnow=false;seeded=false;accum=0}
function reset(){flakes.length=splashes.length=prints.length=boats.length=0;clearSnow();surfaces=[];nextCaps=0;petTracks.clear();nextBoat=clock+5000;nextSpeech=0;ctx?.clearRect(0,0,w,h);fx?.clearRect(0,0,w,h)}
function setMode(mode){if(!MODES.includes(mode))return;if(prefs.mode!==mode){const previous=prefs.mode;prefs.mode=mode;token++;reset();window.MarinePets?.weatherChanged?.(mode,previous);window.MarineAudio?.weatherChanged?.(mode)}save();refreshPanel();audio();ensureLoop()}
function resize(){if(!work)return;const nw=work.clientWidth,nh=work.clientHeight;if(!nw||!nh||nw===w&&nh===h)return;const old=bank,ow=w;w=nw;h=nh;const n=Math.max(1,Math.ceil(w/12));bank=Array.from({length:n},(_,i)=>old.length?old[Math.min(old.length-1,Math.floor(i/n*old.length))]:0);back.width=front.width=w;back.height=front.height=h;back.style.width=front.style.width=w+"px";back.style.height=front.style.height=h+"px";for(const b of [...balls,...men]){if(ow)b.x=b.x/ow*w;b.x=clamp(b.x,b.r,w-b.r);b.y=h-b.r;drawProp(b)}puddles.length=0;for(let x=38;x<w-24;x+=115)puddles.push({x:x+rnd(-18,18),r:rnd(14,30)});nextCaps=0}
function collectSurfaces(){
 const wr=work.getBoundingClientRect(),sx=w/(wr.width||1),sy=h/(wr.height||1);const current=[];
 for(const e of work.querySelectorAll(".mw-window,#marine-memo-layer .mx-sticky,.ws-widget")){
  if(e.hidden||!e.isConnected)continue;const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
  const x=(r.left-wr.left)*sx,y=(r.top-wr.top)*sy,right=(r.right-wr.left)*sx,bottom=(r.bottom-wr.top)*sy;
  if(y<3||y>=h-3||right<0||x>w)continue;
  const id=e.dataset.memo?"memo:"+e.dataset.memo:e;
  const z=e.classList.contains("mw-window")?(parseFloat(e.style.zIndex)||100):e.classList.contains("mx-sticky")?10:2;
  current.push({id,el:e,x:clamp(x,0,w),right:clamp(right,0,w),y,bottom,z});
 }
 current.sort((a,b)=>a.y-b.y||b.z-a.z);surfaces=current;
 for(const [key,cap] of caps)if(!current.some(s=>s.id===key&&s.el===cap.el.parentElement)){cap.el.remove();caps.delete(key)}
}
function addCap(s){
 let cap=caps.get(s.id);
 if(!cap||cap.el.parentElement!==s.el){
  cap?.el.remove();const el=node("span","mw-attached-snow");if(getComputedStyle(s.el).position==="static")s.el.classList.add("mw-snow-host");el.setAttribute("aria-hidden","true");s.el.append(el);cap={el,level:0};caps.set(s.id,cap);
 }
 cap.level=Math.min(9,cap.level+.13);const n=Math.round(cap.level);
 if(cap.drawn!==n){cap.drawn=n;cap.el.style.height=(n+3)+"px";cap.el.dataset.stage=n<4?"a":n<7?"b":"c";cap.el.hidden=n<1}
}
function cleanFloor(x,r,mode,target=x){
 if(prefs.mode!=="snow"||!bank.length)return 0;
 const start=clamp(Math.floor((x-r)/12),0,bank.length-1),end=clamp(Math.floor((x+r)/12),0,bank.length-1);
 const dest=clamp(Math.floor(target/12),0,bank.length-1);
 let moved=0;
 for(let i=start;i<=end;i++){if(mode==="sweep"&&i===dest)continue;const take=bank[i];bank[i]=0;moved+=take}
 if(mode==="sweep")bank[dest]+=moved;
 if(mode==="collect")for(let i=prints.length-1;i>=0;i--)if(Math.abs(prints[i].x-x)<r)prints.splice(i,1);
 return moved;
}
function visibleTop(s,x){return !surfaces.some(t=>t!==s&&t.z>s.z&&x>=t.x&&x<=t.right&&t.y<s.y&&t.bottom>s.y-8)}
function contact(x,oldY,newY){return surfaces.find(s=>x>=s.x&&x<=s.right&&oldY<s.y&&newY>=s.y&&visibleTop(s,x))}
function splash(x,y,rain=true){if(splashes.length>=100)splashes.shift();splashes.push({x,y,at:clock,rain})}
function addSnow(x,amount){const i=clamp(Math.floor(x/12),0,bank.length-1);bank[i]=Math.max(bank[i]||0,Math.min(13,(bank[i]||0)+amount))}
function snowAt(x){return Math.min(24,bank[clamp(Math.floor(x/12),0,bank.length-1)]||0)}
function makeProp(kind,x,r,head=0){const isMan=kind==="man",el=node("button","mw-weather-prop "+(isMan?"mw-weather-man":"mw-weather-ball"));el.type="button";const b={kind,x,r,head,y:h-r,id:++ballSeq,rot:0,el};el.title=isMan?"드래그하여 이동 · 더블클릭하여 무너뜨리기":"바닥에서 굴리면 커져요. 다른 눈덩이 위에 놓아 보세요.";el.setAttribute("aria-label",isMan?"눈사람; 더블클릭 또는 Delete로 무너뜨리기":"눈덩이; 좌우로 굴리고 위로 올려 쌓기");el.addEventListener("pointerdown",e=>grab(e,b));el.addEventListener("dblclick",e=>{if(isMan){e.stopPropagation();collapse(b)}});el.addEventListener("keydown",e=>{if(isMan&&(e.key==="Delete"||e.key==="Backspace")){e.preventDefault();collapse(b)}else if(!isMan&&["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();roll(b,b.x+(e.key==="ArrowLeft"?-12:12));drawProp(b)}else if(!isMan&&e.key==="Enter"){e.preventDefault();const base=balls.find(o=>o!==b&&o.r>=b.r+1&&o.r>=11);if(base&&b.r>=7)join(b,base)}});(isMan?men:balls).push(b);work.append(el);drawProp(b);return b}
function drawProp(b){const el=b.el,man=b.kind==="man";el.style.setProperty("--snow-d",2*b.r+"px");el.style.setProperty("--snow-head",2*b.head+"px");el.style.setProperty("--snow-angle",b.rot+"deg");el.style.left=Math.round(b.x)+"px";el.style.top=Math.round(man?h-2*b.r-2*b.head+3:b.y-b.r)+"px";el.style.width=2*b.r+"px";el.style.height=(man?2*b.r+2*b.head-3:2*b.r)+"px";if(man&&!el.firstChild){const body=node("span","mw-man-base"),head=node("span","mw-man-head"),face=node("i","mw-man-face"),nose=node("i","mw-man-nose"),scarf=node("i","mw-man-scarf");head.append(face,nose);el.append(body,head,scarf)}}
function freeX(x,r=6){const max=Math.max(r,w-r),candidates=[clamp(x,r,max)];for(let k=1;k<22;k++){candidates.push(clamp(x+k*29,r,max),clamp(x-k*29,r,max))}return candidates.find(v=>[...balls,...men].every(b=>Math.abs(v-b.x)>b.r+r+6))??candidates[0]}
function addBall(){if(prefs.mode!=="snow"||balls.length+men.length*2>=14||!w)return false;const r=4.5;makeProp("ball",freeX(w*.42,r),r);return true}
function roll(b,x){const next=clamp(x,b.r,w-b.r),dx=next-b.x,travel=Math.abs(dx);if(travel>0){const steps=Math.min(12,Math.max(1,Math.ceil(travel/12)));let gain=0;for(let i=0;i<steps;i++){const xx=b.x+dx*(i+.5)/steps,idx=clamp(Math.floor(xx/12),0,bank.length-1),available=bank[idx]||0;gain+=Math.min(available*.045,travel/steps*.024);bank[idx]=Math.max(0,available-Math.min(available,.12+travel/steps*.018))}
 b.r=clamp(b.r+gain,4.5,23);b.rot=(b.rot+dx*180/(Math.PI*b.r))%360}
 b.x=clamp(next,b.r,w-b.r);b.y=h-b.r}
function removeProp(b){const a=b.kind==="man"?men:balls;const i=a.indexOf(b);if(i>=0)a.splice(i,1);b.el.remove()}
function join(top,base){if(top===base||top.r<7||base.r<11||top.r>=base.r||men.length>=6)return false;const x=base.x,r=base.r,head=top.r;removeProp(top);removeProp(base);makeProp("man",x,r,head);return true}
function collapse(m){if(!men.includes(m))return;const {x,r,head,id}=m;removeProp(m);makeProp("ball",freeX(x-r-5,r),Math.max(4.5,r*.87));makeProp("ball",freeX(x+r+5,head),Math.max(4.5,head*.83));for(let i=0;i<16;i++)splash(x+rnd(-r,r),h-rnd(0,20),false);collapseEvents.push({id,x,until:clock+12000})}
function grab(e,b){if(e.button!==0||activeDrag)return;e.preventDefault();e.stopPropagation();const wr=work.getBoundingClientRect(),scaleX=w/(wr.width||1),scaleY=h/(wr.height||1),sy=e.clientY,origin=b.x;activeDrag={b,id:e.pointerId,ox:b.x,oy:b.y,moved:false};try{b.el.setPointerCapture(e.pointerId)}catch{}
 const move=ev=>{if(activeDrag?.id!==ev.pointerId)return;const dx=(ev.clientX-e.clientX)*scaleX,dy=(ev.clientY-sy)*scaleY;if(Math.hypot(dx,dy)>3)activeDrag.moved=true;if(b.kind==="man"){b.x=clamp(origin+dx,b.r,w-b.r)}else if(dy< -9){b.x=clamp(origin+dx,b.r,w-b.r);b.y=clamp(h-b.r+dy,b.r,h-b.r)}else roll(b,origin+dx);drawProp(b)};
 const cleanup=(ev,cancel)=>{if(activeDrag?.id!==ev.pointerId)return;const moved=activeDrag.moved;activeDrag=null;b.el.removeEventListener("pointermove",move);b.el.removeEventListener("pointerup",up);b.el.removeEventListener("pointercancel",abort);b.el.removeEventListener("lostpointercapture",abort);if(b.kind==="ball"){if(!cancel&&moved&&b.y<h-b.r-4){const base=balls.filter(o=>o!==b&&o.r>=11&&b.r<o.r&&Math.abs(o.x-b.x)<=o.r+b.r*.7&&Math.abs(b.y-(h-2*o.r-b.r))<o.r+b.r+10).sort((a,z)=>Math.abs(a.x-b.x)-Math.abs(z.x-b.x))[0];if(base&&join(b,base))return}b.y=h-b.r;drawProp(b)}};
 const up=ev=>cleanup(ev,false),abort=ev=>cleanup(ev,true);b.el.addEventListener("pointermove",move);b.el.addEventListener("pointerup",up);b.el.addEventListener("pointercancel",abort);b.el.addEventListener("lostpointercapture",abort);
}
function petContact(p){if(prefs.mode==="off"||!w||!p)return;const x=p.x+p.w/2,y=p.y+p.h,old=petTracks.get(p.id);if(!old){petTracks.set(p.id,{x,y});return}if(Math.abs(x-old.x)<8&&Math.abs(y-old.y)<12)return;petTracks.set(p.id,{x,y});if(Math.abs(y-h)>12||!["walk","carry","chairWalk","brace"].includes(p.state))return;
 if(prefs.mode==="snow"&&snowAt(x)>1.3){if(prints.length>=100)prints.shift();prints.push({x,y:h-snowAt(x)+1,at:clock});}
 else if(prefs.mode==="rain"&&puddles.some(q=>Math.abs(x-q.x)<q.r))splash(x,h-4,true);
 else if(prefs.mode==="sea")splash(x,h-6,true);
}
function talk(){if(clock<nextSpeech)return;nextSpeech=clock+1300;const say=(kind,id,x)=>window.MarinePets?.weather?.(kind,id,x);say(prefs.mode,token);
 if(prefs.mode==="snow"){const heaviness=bank.reduce((a,b)=>a+b,0)/Math.max(1,bank.length);if(heaviness>=5.5)highSnow=true;if(highSnow)say("deep",token);for(const m of men)say("snowman",m.id,m.x);for(let i=collapseEvents.length-1;i>=0;i--){const e=collapseEvents[i];if(e.until<clock)collapseEvents.splice(i,1);else say("collapse",e.id,e.x)}}
}
function precip(dt){
 const snow=prefs.mode==="snow",rate=snow?Math.min(34,Math.max(13,w/42)):Math.min(65,Math.max(21,w/20));accum+=rate*dt/1000;const count=Math.floor(accum);accum-=count;
 for(let j=0;j<count&&flakes.length<(snow?220:180);j++)flakes.push({x:rnd(0,w),y:-10,v:snow?rnd(32,69):rnd(340,580),vx:snow?rnd(-10,10):-85,s:snow?Math.random()<.65?2:3:1,phase:rnd(0,6.28)});
 for(let i=flakes.length-1;i>=0;i--){const f=flakes[i],old=f.y;f.y+=f.v*dt/1000;f.x+=((snow?Math.sin(clock/700+f.phase)*12:0)+f.vx)*dt/1000;if(f.x<0)f.x+=w;if(f.x>w)f.x-=w;
  const hit=contact(f.x,old,f.y);
  if(hit){if(snow){addCap(hit)}else if(Math.random()<.55)splash(f.x,hit.y);flakes.splice(i,1);continue}
  if(f.y>=h-(snow?snowAt(f.x):0)){if(snow)addSnow(f.x,.63);else if(Math.random()<.4)splash(f.x,h-3);flakes.splice(i,1);continue}
  if(snow)rect(ctx,f.x,f.y,f.s,f.s,"#e6efebbb");else{ctx.strokeStyle="#a6c5cf77";ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(Math.round(f.x),Math.round(f.y));ctx.lineTo(Math.round(f.x+3),Math.round(f.y-11));ctx.stroke()}
 }
 if(snow){for(let i=0;i<bank.length;i++){const level=Math.min(24,Math.round(bank[i]));if(level){rect(ctx,i*12,h-level,12,level,"#dbe5df");rect(ctx,i*12,h-level,12,1,"#edf4ed")}}

 if(!seeded&&bank.some(v=>v>=2)){seeded=true;addBall();addBall()}
 for(let i=prints.length-1;i>=0;i--){const v=prints[i];if(clock-v.at>16000){prints.splice(i,1);continue}ctx.globalAlpha=1-(clock-v.at)/17000;rect(ctx,v.x-3,h-snowAt(v.x)+2,3,2,"#829d9b");rect(ctx,v.x+2,h-snowAt(v.x)+4,3,2,"#829d9b");ctx.globalAlpha=1}
 }else{for(const p of puddles){rect(ctx,p.x-p.r,h-5,p.r*2,3,"#95b8bd65");rect(ctx,p.x-p.r*.7,h-7,p.r*1.4,2,"#7199a6a0")}}
}
function sea(dt){const base=h-14,t=reduced()?0:clock;for(let x=0;x<w;x+=8){const wave=Math.round(Math.sin(x/49+t/1000)*2.4+Math.sin(x/26-t/1300)*1.4),wave2=Math.round(Math.sin(x/41-t/1000)*2);rect(ctx,x,base+wave,8,14-wave,"#638a96");rect(ctx,x,base+wave,8,1,"#aec9c6");rect(ctx,x,h-5+wave2,8,5-wave2,"#7ba0a7")}
 if(!reduced()&&clock>=nextBoat&&boats.length<2){nextBoat=clock+23000;boats.push({x:-32,v:rnd(16,24)})}
 for(let i=boats.length-1;i>=0;i--){const b=boats[i];b.x+=b.v*dt/1000;if(b.x>w+30){boats.splice(i,1);continue}const y=base+Math.sin(b.x/49+clock/1000)*2;rect(ctx,b.x,y-4,24,3,"#435d66");rect(ctx,b.x+3,y-1,18,2,"#d8ddc8");rect(ctx,b.x+11,y-16,2,12,"#d5ddd1");for(let j=0;j<9;j++)rect(ctx,b.x+11-j,y-14+j,1+j,1,"#e3e2cc")}
}
function renderSplashes(){for(let i=splashes.length-1;i>=0;i--){const p=splashes[i],q=(clock-p.at)/(p.rain?550:900);if(q>=1){splashes.splice(i,1);continue}const r=Math.round(q*8+2),yy=Math.round(p.y-Math.sin(q*Math.PI)*4);const c=p.y>h-22?ctx:fx;c.globalAlpha=1-q;rect(c,p.x-r,yy,2,1,p.rain?"#b2cdd0":"#e7eee7");rect(c,p.x+r,yy,2,1,p.rain?"#b2cdd0":"#e7eee7");c.globalAlpha=1}}
function loop(now){raf=0;if(prefs.mode==="off"||document.hidden)return;raf=requestAnimationFrame(loop);if(last&&now-last<32)return;const dt=Math.min(70,last?now-last:33);last=now;clock+=dt;resize();if(!w||!h)return;ctx.clearRect(0,0,w,h);fx.clearRect(0,0,w,h);if(clock>=nextCaps){collectSurfaces();nextCaps=clock+160}if(prefs.mode==="sea")sea(reduced()?0:dt);else precip(reduced()?dt*.25:dt);renderSplashes();talk();audioWave()}
function ensureLoop(){if(!work)return;const active=prefs.mode!=="off";back.hidden=front.hidden=!active;if(!active||document.hidden){if(raf)cancelAnimationFrame(raf);raf=0;last=0;return}if(!raf){last=0;raf=requestAnimationFrame(loop)}}
function refreshPanel(){if(button){button.title="배경 효과 · "+names[prefs.mode];button.setAttribute("aria-label",button.title)}if(!panel)return;panel.querySelector("select").value=prefs.mode;panel.querySelector("input[type=checkbox]").checked=prefs.sound;panel.querySelector("input[type=range]").value=prefs.volume;panel.querySelector("output").textContent=prefs.volume+"%";panel.querySelector(".mw-weather-snowtools").hidden=prefs.mode!=="snow"}
function mount(root){const area=node("section","mw-weather-settings");const title=node("h3",null,"배경 효과"),label=node("label",null,"날씨"),pick=node("select");for(const k of MODES){const op=node("option",null,names[k]);op.value=k;pick.append(op)}pick.value=prefs.mode;pick.onchange=()=>setMode(pick.value);label.append(pick);const check=node("input");check.type="checkbox";check.checked=prefs.sound;const soundLabel=node("label","mw-weather-check");soundLabel.append(check,document.createTextNode("비·파도 소리"));check.onchange=()=>{unlocked=true;prefs.sound=check.checked;save();audio();refreshPanel()};const vol=node("input");vol.type="range";vol.min=0;vol.max=100;vol.value=prefs.volume;vol.setAttribute("aria-label","환경음 음량");const output=node("output",null,prefs.volume+"%"),volLabel=node("label","mw-weather-volume", "환경음 볼륨");volLabel.append(output,vol);vol.oninput=()=>{prefs.volume=Number(vol.value);save();audio();output.textContent=prefs.volume+"%"};const snow=node("div","mw-weather-snowtools"),add=node("button",null,"눈덩이 추가"),clear=node("button",null,"눈 정리"),note=node("p",null,"눈 위로 굴려 커지게 한 뒤 작은 눈덩이를 큰 눈덩이 위에 올리세요. 눈사람을 더블클릭하면 무너집니다.");add.type=clear.type="button";add.onclick=()=>{if(!addBall())note.textContent="눈덩이 공간이 부족합니다. 눈을 정리하거나 눈사람을 만들어 주세요."};clear.onclick=()=>{clearSnow();note.textContent="눈을 정리했습니다."};snow.append(add,clear,note);snow.hidden=prefs.mode!=="snow";area.append(title,label,soundLabel,volLabel,snow);root.append(area);return area}
function start(target){if(work||!target)return;work=target;back=node("canvas","mw-weather-canvas");front=node("canvas","mw-weather-caps");back.setAttribute("aria-hidden","true");front.setAttribute("aria-hidden","true");work.prepend(back);work.append(front);ctx=back.getContext("2d");fx=front.getContext("2d");if(!ctx||!fx)return;resize();button=document.getElementById("marineWeatherButton");if(button){button.onclick=()=>{if(panel?.isConnected){panel.remove();panel=null;button.setAttribute("aria-expanded","false");return}panel=node("div","mw-weather-panel");mount(panel);work.append(panel);button.setAttribute("aria-expanded","true");refreshPanel()}}
 document.addEventListener("pointerdown",e=>{unlocked=true;audio();if(panel?.isConnected&&!panel.contains(e.target)&&!button.contains(e.target)){panel.remove();panel=null;button.setAttribute("aria-expanded","false")}},true);
 document.addEventListener("keydown",e=>{unlocked=true;audio();if(e.key==="Escape"&&panel?.isConnected){panel.remove();panel=null;button.setAttribute("aria-expanded","false");button.focus()}},true);
 document.addEventListener("visibilitychange",()=>{ensureLoop();audio()});refreshPanel();ensureLoop()
}
window.MarineWeather={start,setMode,petContact,cleanFloor,get:()=>({...prefs})};
})();
