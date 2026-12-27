/* Install and notification lifecycle; reuses the existing push service worker. */
(()=>{
"use strict";
let prompt=null,pending=null;const buttons=new Set();
const installed=()=>matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
const label=()=>installed()?"MARINE OS 설치됨":"MARINE OS 앱 설치";
function redraw(){for(const b of buttons){if(!b.isConnected){buttons.delete(b);continue}b.disabled=installed();b.textContent=label()}}
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();prompt=e;redraw()});
window.addEventListener("appinstalled",()=>{prompt=null;redraw()});
function manual(){alert("Chrome 메뉴(⋮)에서 ‘설치 및 바로가기 만들기’ 또는 ‘앱 설치’를 선택하세요. 설치 메뉴가 보이지 않으면 Chrome에서 이 사이트를 직접 열어 주세요.")}
async function install(){if(installed())return;if(!prompt){manual();return}const p=prompt;prompt=null;try{await p.prompt();await p.userChoice}catch{manual()}finally{redraw()}}
function mount(root){const h=document.createElement("h3");h.textContent="MARINE OS 앱";const p=document.createElement("p");p.textContent="홈 화면에 설치하면 주소창 없이 실행할 수 있습니다. 현재 기기의 알림 설정은 휴대폰 알림에서 확인하세요.";const b=document.createElement("button");b.type="button";b.textContent=label();b.disabled=installed();b.onclick=install;root.append(h,p,b);buttons.add(b)}
if(isSecureContext&&"serviceWorker"in navigator){
 navigator.serviceWorker.addEventListener("message",e=>{if(e.data?.type==="marine:phone-open"&&["mail","mission","contact","test"].includes(e.data.kind)){pending=e.data.kind;window.dispatchEvent(new CustomEvent("marine:phone-open",{detail:{kind:e.data.kind}}))}});
 navigator.serviceWorker.register("/marine-push-sw.js",{scope:"/",updateViaCache:"none"}).then(reg=>reg.update()).catch(e=>console.warn("MARINE OS service worker",e));
}
function clearBadge(){try{navigator.clearAppBadge?.()?.catch?.(()=>{})}catch{}}
window.MarinePWA={install,mount,clearBadge,takePending:()=>{const value=pending;pending=null;return value}};
})();
