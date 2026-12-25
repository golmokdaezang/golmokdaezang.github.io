/* MARINE OS: notification-only service worker. No caching or fetch interception. */
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
 let data={};try{data=event.data?.json()||{}}catch{}
 const kind=["mail","mission","contact","test"].includes(data.kind)?data.kind:"mail";
 const title=String(data.title||"MARINE OS · 새 알림").slice(0,100);
 event.waitUntil(self.registration.showNotification(title,{body:String(data.body||"새 연락을 확인하세요.").slice(0,220),icon:"/assets/images/marine-os/phone-mail.png",badge:"/assets/images/marine-os/phone-mail.png",tag:String(data.tag||kind).slice(0,120),data:{kind}}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();
 const kind=event.notification.data?.kind;
 const url=new URL("/?phone="+(["mail","mission","contact"].includes(kind)?kind:"contact"),self.location.origin).href;
 event.waitUntil((async()=>{for(const client of await self.clients.matchAll({type:"window",includeUncontrolled:true})){if(client.url===url){try{return await client.focus()}catch{}}}await self.clients.openWindow(url)})());
});
