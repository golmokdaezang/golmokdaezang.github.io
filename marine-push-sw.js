/* MARINE OS push only. No network interception, caching, or stored private content. */
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
const kinds=["mail","mission","contact","test"];
const assets="/assets/images/marine-os/";
self.addEventListener("push",event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const kind=kinds.includes(data.kind)?data.kind:"mail";
 const title=String(data.title||"MARINE OS · 새 알림").slice(0,100);
 const characterIcons={sakazuki:"push-sakazuki.png",borsalino:"push-borsalino.png",kuzan:"push-kuzan.png"};
 const icon=(kind==="contact"||kind==="mission")&&Object.hasOwn(characterIcons,data.character)?characterIcons[data.character]:kind==="mission"?"push-calendar.png":kind==="contact"?"push-contact.png":kind==="test"?"app-icon-192.png":"push-mail.png";
 event.waitUntil((async()=>{
  await self.registration.showNotification(title,{body:String(data.body||"새 연락을 확인하세요.").slice(0,220),icon:assets+icon,badge:assets+"push-badge.png",tag:String(data.tag||kind).slice(0,120),data:{kind}});
  try{if(self.navigator?.setAppBadge)await self.navigator.setAppBadge()}catch{}
 })());
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const kind=kinds.includes(event.notification.data?.kind)?event.notification.data.kind:"mail";
 const url=new URL("/?phone="+(kind==="test"?"contact":kind),self.location.origin).href;
 event.waitUntil((async()=>{
  try{await self.navigator?.clearAppBadge?.()}catch{}
  // Reuse the live OS, never navigate an editor away from an unsaved document.
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  for(const client of windows){
   const u=new URL(client.url);
   if(u.origin===self.location.origin&&u.pathname==="/"){
    try{await client.focus();client.postMessage({type:"marine:phone-open",kind});return}catch{}
   }
  }
  await self.clients.openWindow(url);
 })());
});
