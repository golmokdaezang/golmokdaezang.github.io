/* Local-only, original procedural interface sound effects. No autoplay or music. */
(()=>{
"use strict";
const KEY="marine-os-sound-v1",defaults={enabled:false,volume:35};
let prefs={...defaults},ctx=null,master=null,noise=null;
try{const v=JSON.parse(localStorage.getItem(KEY)||"null");if(v){prefs.enabled=v.enabled===true;prefs.volume=Number.isFinite(v.volume)?Math.max(0,Math.min(100,v.volume)):35}}catch{}
const last=new Map(),controls=new Set();
function unlock(){
 if(!prefs.enabled||document.hidden)return;
 try{if(!ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;ctx=new AC();master=ctx.createGain();master.gain.value=prefs.volume/100*.42;master.connect(ctx.destination)}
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
const cooldown={scraps:450,paper:250,land:120,shred:850,mail:700};
function play(name){
 if(!prefs.enabled||!prefs.volume||document.hidden||!cues[name])return false;
 unlock();if(!ctx||ctx.state!=="running")return false;
 const now=performance.now();if(now-(last.get(name)??-Infinity)<(cooldown[name]||110))return false;last.set(name,now);
 try{cues[name](ctx.currentTime+.008);return true}catch{return false}
}
function set(next){prefs={enabled:next.enabled===true,volume:Math.max(0,Math.min(100,Number(next.volume)||0))};try{localStorage.setItem(KEY,JSON.stringify(prefs))}catch{}if(master){master.gain.cancelScheduledValues(ctx.currentTime);master.gain.setTargetAtTime(prefs.enabled?prefs.volume/100*.42:0,ctx.currentTime,.025)}if(prefs.enabled)unlock();for(const c of controls){if(!c.root.isConnected){controls.delete(c);continue}c.refresh()}}
function mount(root){
 const box=document.createElement("section");box.className="mp-sound-settings";box.innerHTML='<h3>효과음</h3><label class="mp-sound-switch"><input type="checkbox"> 효과음 켜기</label><label class="mp-sound-volume">볼륨 <output></output><input type="range" min="0" max="100" step="1" aria-label="효과음 볼륨"></label><button type="button">효과음 들어보기</button><p>현재 브라우저에만 저장됩니다.</p>';
 const cb=box.querySelector('input[type="checkbox"]'),range=box.querySelector('input[type="range"]'),out=box.querySelector("output"),test=box.querySelector("button");
 function refresh(){cb.checked=prefs.enabled;range.value=String(prefs.volume);out.textContent=prefs.volume+"%";test.disabled=!prefs.enabled||!prefs.volume}
 cb.onchange=()=>set({...prefs,enabled:cb.checked});range.oninput=()=>set({...prefs,volume:Number(range.value)});test.onclick=()=>{unlock();if(ctx?.state==="suspended")ctx.resume().then(()=>play("test")).catch(()=>{});else play("test")};
 root.append(box);controls.add({root:box,refresh});refresh();
}
function init(){
 const b=document.getElementById("marineSoundButton");if(!b)return;let panel=null;
 b.onclick=()=>{if(panel?.isConnected){panel.remove();panel=null;b.setAttribute("aria-expanded","false");return}panel=document.createElement("div");panel.id="marine-sound-panel";mount(panel);document.getElementById("work").append(panel);b.setAttribute("aria-expanded","true")};
 document.addEventListener("pointerdown",e=>{if(panel?.isConnected&&!panel.contains(e.target)&&!b.contains(e.target)){panel.remove();panel=null;b.setAttribute("aria-expanded","false")}},true);
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&panel?.isConnected){panel.remove();panel=null;b.setAttribute("aria-expanded","false");b.focus()}});
}
window.addEventListener("pointerdown",unlock,{passive:true,capture:true});window.addEventListener("keydown",unlock,{passive:true,capture:true});
window.MarineAudio={play,mount,get:()=>({...prefs})};
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();
