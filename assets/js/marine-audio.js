/* Original synthesized interface effects and original background music. */
(()=>{
"use strict";
const KEY="marine-os-sound-v1",defaults={enabled:true,volume:35,system:true,character:true,musicEnabled:true,musicVolume:30,musicTrack:"weather"};
let prefs={...defaults},ctx=null,master=null,noise=null;
try{const v=JSON.parse(localStorage.getItem(KEY)||"null");if(v){prefs={...defaults,...v,enabled:v.enabled===true,musicEnabled:v.musicEnabled===true};prefs.volume=clampVolume(v.volume,35);prefs.musicVolume=clampVolume(v.musicVolume,30);if(!["a","c","d","e","f","g","cycle","weather"].includes(prefs.musicTrack))prefs.musicTrack="weather"}}catch{}
try{if(!localStorage.getItem("marine-os-sound-defaults-v2")){prefs.enabled=true;prefs.musicEnabled=true;localStorage.setItem(KEY,JSON.stringify(prefs));localStorage.setItem("marine-os-sound-defaults-v2","1")}}catch{}
try{if(!localStorage.getItem("marine-os-weather-music-v1")){if(prefs.musicTrack==="cycle")prefs.musicTrack="weather";localStorage.setItem(KEY,JSON.stringify(prefs));localStorage.setItem("marine-os-weather-music-v1","1")}}catch{}
const last=new Map(),controls=new Set();
const tracks={a:"조용한 레트로 기록실",c:"잔잔한 전자 작업실",d:"포근한 픽셀 사무실",e:"눈 오는 밤",f:"비 오는 기록실",g:"잔잔한 바다"},order=Object.keys(tracks);
const characterCues=new Set(["lift","land","grip","climb","paper","scraps","shred","chair"]);
let music=null,cycleCurrent="a",normalCurrent="a",gesture=false,lastSpecific=-Infinity;
const PLAYBACK_KEY="marine-audio-position-v1";let checkpoint=null,restorePending=false,lastCheckpoint=0;
try{const c=JSON.parse(sessionStorage.getItem(PLAYBACK_KEY)||"null");if(c&&c.mode===prefs.musicTrack&&order.includes(c.track)&&Number.isFinite(c.time)&&c.time>=0&&Date.now()-c.at<86400000){checkpoint=c;if(order.includes(c.cycle))cycleCurrent=c.cycle;if(["a","c","d"].includes(c.normal))normalCurrent=c.normal}}catch{}
function savePosition(force=false){if(!music||restorePending||!music.dataset.track||!Number.isFinite(music.currentTime)||music.readyState<1)return;if(!force&&Date.now()-lastCheckpoint<3000)return;lastCheckpoint=Date.now();try{sessionStorage.setItem(PLAYBACK_KEY,JSON.stringify({mode:prefs.musicTrack,track:music.dataset.track,time:music.currentTime,normal:normalCurrent,cycle:cycleCurrent,at:Date.now()}))}catch{}}
window.addEventListener("pagehide",()=>savePosition(true));
const weatherTracks={snow:"e",rain:"f",sea:"g"},normalOrder=["a","c","d"];
function musicChoice(){const mode=window.MarineWeather?.get?.().mode||"off",track=prefs.musicTrack;
 if(track==="weather")return weatherTracks[mode]?{next:weatherTracks[mode]}:{next:normalCurrent,list:normalOrder};
 if(track==="cycle")return {next:cycleCurrent,list:order};
 return {next:track};
}
function clampVolume(v,fallback=0){return Number.isFinite(Number(v))?Math.max(0,Math.min(100,Number(v))):fallback}
function syncMusic(){
 if(!prefs.musicEnabled||!prefs.musicVolume||document.hidden ){savePosition(true);music?.pause();return}
 const {next,list}=musicChoice();
 if(!music){music=new Audio();music.preload="metadata";music.addEventListener("timeupdate",()=>savePosition());music.addEventListener("loadedmetadata",()=>{if(restorePending){const at=checkpoint?.time||0;try{music.currentTime=Math.min(at,Math.max(0,(music.duration||at)-0.2))}catch{}restorePending=false;checkpoint=null}});music.addEventListener("ended",()=>{const choice=musicChoice();if(!choice.list)return;const n=choice.list[(choice.list.indexOf(choice.next)+1)%choice.list.length];if(prefs.musicTrack==="weather")normalCurrent=n;else cycleCurrent=n;syncMusic()})}
 if(music.dataset.track!==next){restorePending=!!checkpoint&&checkpoint.track===next;if(!restorePending)checkpoint=null;music.dataset.track=next;music.src="/assets/audio/marine/"+next+".mp3?v=3"}
 music.loop=!list;music.volume=prefs.musicVolume/100;
 if(music.paused){Promise.resolve(music.play()).catch(()=>{}).finally(()=>{if(!prefs.musicEnabled||document.hidden||!prefs.musicVolume)music.pause()})}
}
let pendingBoot="bootLoad",pendingAuth="";const playedBoot=new Set();
function flushBoot(){
 if(!pendingBoot||!ctx||ctx.state!=="running"||document.hidden)return;
 const cue=pendingBoot;pendingBoot="";
 if(playCue(cue))playedBoot.add(cue);
}
function activate(){gesture=true;unlock();flushBoot();syncMusic();if(pendingAuth){play(pendingAuth);pendingAuth=""}}
function auth(isAdmin){try{const prior=sessionStorage.getItem("marine-admin-audio-state"),next=isAdmin?"admin":"visitor",event=sessionStorage.getItem("marine-auth-sound");sessionStorage.setItem("marine-admin-audio-state",next);sessionStorage.removeItem("marine-auth-sound");pendingAuth=event||(prior&&prior!==next?(isAdmin?"login":"logout"):"");if(pendingAuth&&gesture){play(pendingAuth);pendingAuth=""}}catch{}}


function unlock(){
 if(!prefs.enabled||document.hidden)return;
 try{if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=prefs.volume/100*.42;master.connect(ctx.destination);ctx.addEventListener("statechange",flushBoot)}
 if(ctx.state==="suspended")ctx.resume().catch(()=>{});
 }catch{}
}
function tone(t,f,end,len,amp=.2,type="sine"){
 const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;
 o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,end),t+len);
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+len);
 o.connect(g);g.connect(master);o.start(t);o.stop(t+len+.01);
}
function rustle(t,len,amp,frequency){
 if(!noise){noise=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
 const src=ctx.createBufferSource(),g=ctx.createGain(),f=ctx.createBiquadFilter();src.buffer=noise;f.type="bandpass";f.frequency.value=frequency;f.Q.value=.6;
 g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(amp,t+.013);g.gain.exponentialRampToValueAtTime(.0001,t+len);
 src.connect(f);f.connect(g);g.connect(master);src.start(t,Math.random()*.8);src.stop(t+len+.01);
}
const cues={
 lift:t=>tone(t,480,920,.13,.34,"triangle"),
 land:t=>{tone(t,145,75,.10,.35,"triangle");rustle(t,.065,.12,1800)},
 grip:t=>{tone(t,270,155,.09,.32,"triangle");rustle(t,.08,.12,1300)},
 climb:t=>{tone(t,380,480,.09,.25,"triangle");tone(t+.10,610,700,.11,.22,"triangle")},
 paper:t=>rustle(t,.29,.32,2100),
 scraps:t=>rustle(t,.12,.11,3000),
 shred:t=>{rustle(t,.83,.32,1100);for(let i=0;i<5;i++)tone(t+i*.12,95,68,.13,.11,"sawtooth")},
 chair:t=>{tone(t,185,97,.09,.25,"triangle");rustle(t+.02,.07,.13,900)},
 door:t=>{tone(t,160,265,.21,.18,"triangle");rustle(t,.24,.12,1000)},
 mail:t=>{tone(t,660,660,.12,.28);tone(t+.12,880,880,.23,.25)},
 stamp:t=>{tone(t,98,48,.15,.40,"triangle");rustle(t,.075,.2,600)},
 page:t=>rustle(t,.32,.29,1800),
 test:t=>{tone(t,520,520,.12,.27,"triangle");tone(t+.13,690,690,.16,.23,"triangle")}
};
const extra={
 bootLoad:t=>{for(let i=0;i<4;i++){tone(t+i*.19,205+i*23,245+i*23,.065,.17,"triangle");rustle(t+i*.19,.038,.055,1900)}},
 bootReady:t=>{tone(t,460,540,.13,.25,"triangle");tone(t+.14,700,700,.19,.22,"sine")},
 announcement:t=>{tone(t,720,720,.095,.25,"triangle");tone(t+.13,560,560,.18,.23,"triangle")},
 login:t=>{tone(t,355,510,.12,.24,"triangle");tone(t+.13,680,680,.16,.21)},
 logout:t=>{tone(t,530,410,.12,.23,"triangle");tone(t+.13,300,245,.14,.22,"triangle")},
 denied:t=>{tone(t,195,165,.12,.22,"triangle");tone(t+.15,175,105,.16,.21,"triangle")},
 error:t=>{tone(t,330,280,.10,.21,"square");tone(t+.14,210,185,.12,.14,"triangle")},
 click:t=>{rustle(t,.035,.19,3100);tone(t,540,430,.035,.13,"triangle")},
 button:t=>{tone(t,320,240,.06,.24,"triangle");rustle(t+.015,.04,.10,2000)},
 select:t=>tone(t,600,690,.055,.20,"triangle"),
 windowOpen:t=>{tone(t,270,530,.11,.23,"triangle");tone(t+.10,560,650,.08,.17)},
 windowClose:t=>tone(t,490,225,.14,.21,"triangle"),
 minimize:t=>{tone(t,455,160,.115,.19,"triangle");rustle(t,.075,.11,1350)},
 maximize:t=>{tone(t,260,560,.14,.22,"triangle");rustle(t+.10,.045,.07,2200)},
 restore:t=>{tone(t,520,390,.075,.19,"triangle");tone(t+.08,440,530,.075,.14)},
 windowMove:t=>rustle(t,.075,.085,1250),
 windowResize:t=>{tone(t,235,310,.055,.13,"triangle");rustle(t,.08,.06,1900)},
 folderOpen:t=>{rustle(t,.11,.10,1400);tone(t+.025,400,640,.13,.22,"triangle")},
 folderClose:t=>{tone(t,350,190,.10,.18,"triangle");rustle(t+.04,.065,.11,1050)},
 documentOpen:t=>{rustle(t,.17,.21,1900);tone(t+.10,510,560,.065,.12,"triangle")},
 moveFile:t=>{rustle(t,.14,.19,2100);tone(t+.10,310,410,.075,.17,"triangle")},
 save:t=>{tone(t,510,510,.075,.23,"triangle");tone(t+.09,690,690,.12,.22)},
 trash:t=>{rustle(t,.10,.16,1250);tone(t+.08,180,73,.115,.27,"triangle")},
 restoreFile:t=>{tone(t,260,420,.105,.2,"triangle");tone(t+.13,540,610,.095,.2)},
 terminalKey:t=>{rustle(t,.029,.14,2150);tone(t,720,570,.024,.075,"triangle")},
 terminalRun:t=>{tone(t,520,520,.06,.21,"triangle");tone(t+.065,635,700,.09,.17,"triangle")},
 terminalError:t=>{tone(t,240,210,.11,.19,"square");tone(t+.13,180,145,.12,.14,"triangle")},
 search:t=>{tone(t,360,470,.085,.16,"triangle");tone(t+.09,710,740,.10,.17,"sine")},
 calendarOpen:t=>{rustle(t,.11,.14,1600);tone(t+.075,495,570,.09,.2,"triangle")},
 calendarMonth:t=>{rustle(t,.12,.13,2600);tone(t+.085,420,490,.065,.14,"triangle")},
 calendarDate:t=>{tone(t,540,610,.055,.19,"triangle");rustle(t,.035,.07,2200)},
 calendarEvent:t=>{tone(t,480,480,.08,.22,"triangle");tone(t+.09,630,630,.105,.18,"triangle")},
 memoOpen:t=>{rustle(t,.13,.21,2450);tone(t+.085,440,515,.07,.15,"triangle")},
 memoSave:t=>{rustle(t,.125,.16,2750);tone(t+.1,580,650,.07,.18,"triangle")},
 memoDelete:t=>{rustle(t,.115,.19,2200);tone(t+.07,240,120,.09,.18,"triangle")},
 taskCheck:t=>{tone(t,555,675,.075,.23,"triangle");rustle(t,.035,.07,2000)},
 taskDone:t=>{tone(t,480,480,.095,.23,"triangle");tone(t+.10,700,700,.16,.22,"triangle")},
 taskAll:t=>{tone(t,610,700,.095,.25,"triangle");tone(t+.11,790,790,.15,.23);tone(t+.24,850,960,.16,.14,"triangle")},
 cardPull:t=>{rustle(t,.16,.19,1600);rustle(t+.11,.08,.09,3000);tone(t+.13,285,330,.055,.12)},
 promotion:t=>{tone(t,440,440,.10,.22,"triangle");tone(t+.12,620,620,.12,.21,"triangle");tone(t+.26,820,820,.20,.19)},
 page:t=>{rustle(t,.075,.17,1900);rustle(t+.06,.16,.29,3200);rustle(t+.16,.10,.11,1400)}
};
Object.assign(cues,extra);
const cooldown={scraps:450,paper:250,land:120,shred:850,mail:700};
function play(name){
 if(name==="bootLoad"||name==="bootReady"){
  if(playedBoot.has(name)||name==="bootLoad"&&(playedBoot.has("bootReady")||pendingBoot==="bootReady"))return false;
  if(!prefs.enabled||!prefs.system||!prefs.volume){pendingBoot="";return false}
  pendingBoot=name;unlock();flushBoot();return playedBoot.has(name);
 }
 return playCue(name);
}
function playCue(name){
 if(!prefs.enabled||!prefs.volume||document.hidden||!cues[name]||(!prefs.character&&characterCues.has(name))||(!prefs.system&&!characterCues.has(name)&&name!=="test"))return false;
 if(!["click","button","select","test"].includes(name))lastSpecific=performance.now();
 unlock();if(!ctx)return false;if(ctx.state!=="running"){if(gesture&&ctx.state==="suspended")ctx.resume().then(()=>{if(ctx.state==="running")playCue(name)}).catch(()=>{});return false}
 const now=performance.now();if(now-(last.get(name)??-Infinity)<(cooldown[name]||(name==="terminalKey"?35:110)))return false;last.set(name,now);
 try{cues[name](ctx.currentTime+.008);return true}catch{return false}
}
function set(next){prefs={...prefs,...next,volume:clampVolume(next.volume),musicVolume:clampVolume(next.musicVolume)};try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{}if(master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(prefs.enabled?prefs.volume/100*.42:0,ctx.currentTime,.025)}if(prefs.enabled)unlock();syncMusic();for(const c of controls){if(!c.root.isConnected){controls.delete(c);continue}c.refresh()}}
function mount(root){
 const box=document.createElement("section");box.className="mp-sound-settings";box.innerHTML='<h3>효과음</h3><label class="mp-sound-switch"><input data-pref="enabled" type="checkbox"> 효과음 켜기</label><label class="mp-sound-switch"><input data-pref="system" type="checkbox"> 시스템 효과음</label><label class="mp-sound-switch"><input data-pref="character" type="checkbox"> 캐릭터 효과음</label><label class="mp-sound-volume">볼륨 <output data-out="volume"></output><input data-pref="volume" type="range" min="0" max="100" step="1" aria-label="효과음 볼륨"></label><button type="button">효과음 들어보기</button><h3>배경음악</h3><label class="mp-sound-switch"><input data-pref="musicEnabled" type="checkbox"> 배경음악 켜기</label><label>재생곡 <select data-pref="musicTrack"><option value="weather">날씨에 맞춰 자동 재생</option><option value="cycle">A → C → D → E → F → G 순환 재생</option><option value="a">A · 조용한 레트로 기록실</option><option value="c">C · 잔잔한 전자 작업실</option><option value="d">D · 포근한 픽셀 사무실</option><option value="e">E · 눈 오는 밤</option><option value="f">F · 비 오는 기록실</option><option value="g">G · 잔잔한 바다</option></select></label><label class="mp-sound-volume">볼륨 <output data-out="musicVolume"></output><input data-pref="musicVolume" type="range" min="0" max="100" aria-label="배경음악 볼륨"></label><p>이 브라우저에만 설정이 저장됩니다.</p>';
 const test=box.querySelector("button"),fields=[...box.querySelectorAll("[data-pref]")];
 function refresh(){for(const c of fields){const k=c.dataset.pref;if(c.type==="checkbox")c.checked=!!prefs[k];else c.value=String(prefs[k]);if(c.type==="range")box.querySelector('[data-out="'+k+'"]').textContent=prefs[k]+"%"}test.disabled=!prefs.enabled||!prefs.volume}
 for(const c of fields){const update=()=>{gesture=true;set({...prefs,[c.dataset.pref]:c.type==="checkbox"?c.checked:c.type==="range"?Number(c.value):c.value})};if(c.type==="range")c.oninput=update;else c.onchange=update}
 test.onclick=()=>{activate();play("test")};
 root.append(box);controls.add({root:box,refresh});refresh();
}
function init(){
 const b=document.getElementById("marineSoundButton");if(!b)return;let panel=null;syncMusic();play("bootLoad");
 b.onclick=()=>{if(panel?.isConnected){panel.remove();panel=null;b.setAttribute("aria-expanded","false");return}panel=document.createElement("div");panel.id="marine-sound-panel";mount(panel);document.getElementById("work").append(panel);b.setAttribute("aria-expanded","true")};
 document.addEventListener("pointerdown",e=>{if(panel?.isConnected&&!panel.contains(e.target)&&!b.contains(e.target)){panel.remove();panel=null;b.setAttribute("aria-expanded","false")}},true);
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&panel?.isConnected){panel.remove();panel=null;b.setAttribute("aria-expanded","false");b.focus()}});
}
window.addEventListener("pointerdown",activate,{passive:true,capture:true});window.addEventListener("pointerup",activate,{passive:true,capture:true});window.addEventListener("keydown",activate,{passive:true,capture:true});
document.addEventListener("visibilitychange",()=>{syncMusic();flushBoot()});
document.addEventListener("click",e=>{
 const el=e.target.closest?.("button, a, select, input[type=checkbox], [role=button]");
 if(!el||el.disabled||el.closest(".mp-sound-settings,.mw-titlebar,.mw-task,.mm-card,.mx-terminal,.ws-calendar-grid,.ws-calendar-arrow"))return;
 if(performance.now()-lastSpecific<100)return;
 play(el.closest(".ws-icon")?"select":el.matches("button")?"button":"click");
});
window.addEventListener("marine:records-changed",()=>play("save"));
window.addEventListener("marine:mission-completed",e=>play(e.detail?.all?"taskAll":"taskDone"));

window.MarineAudio={play,mount,auth,weatherChanged:syncMusic,get:()=>({...prefs})};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
