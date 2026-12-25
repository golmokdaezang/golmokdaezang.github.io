/* Original MARINE OS pixel cursors. Native touch and forced-colour cursors are preserved. */
(()=>{
 const installed=new WeakSet();
 const map={default:"arrow",auto:"arrow",pointer:"pointer",grab:"grab",grabbing:"grabbing",move:"grab",text:"text","vertical-text":"text",wait:"wait",progress:"wait",crosshair:"crosshair","not-allowed":"denied","no-drop":"denied","ew-resize":"resize-ew","e-resize":"resize-ew","w-resize":"resize-ew","col-resize":"resize-ew","ns-resize":"resize-ns","n-resize":"resize-ns","s-resize":"resize-ns","row-resize":"resize-ns","nwse-resize":"resize-nwse","nw-resize":"resize-nwse","se-resize":"resize-nwse","nesw-resize":"resize-nesw","ne-resize":"resize-nesw","sw-resize":"resize-nesw"};
 function install(doc){
  if(!doc?.documentElement||installed.has(doc)||doc.documentElement.dataset.marineCursors)return;installed.add(doc);
  const root=doc.documentElement,win=doc.defaultView;if(!win)return;root.dataset.marineCursors="on";
  if(!doc.querySelector('link[href*="/assets/css/marine-cursor.css"]')){const l=doc.createElement("link");l.rel="stylesheet";l.href="/assets/css/marine-cursor.css?v=1";doc.head?.append(l)}
  let marked=null,held="",last=0;
  function clear(){if(marked)marked.removeAttribute("data-marine-cursor");marked=null}
  function classify(el){
   if(el.closest("#boot-screen:not([hidden]):not(.boot-error)")&&!el.closest("#retry"))return "wait";
   if(el.closest(':disabled,[aria-disabled="true"]'))return "denied";
   if(el.closest('[aria-busy="true"]'))return "wait";
   const computed=win.getComputedStyle(el).cursor.split(",").pop().trim();
   if(computed==="none")return null;
   if(map[computed]&&!["default","auto","pointer"].includes(computed))return map[computed];
   if(el.closest(".mp-pet,.mp-food,.mp-paper,.mp-food-handle,.mp-tool,.mw-weather-prop,.ws-handle-pickup"))return "grab";
   if(el.closest("textarea,input:not([type]),input[type=text],input[type=search],input[type=password],input[type=email],input[type=url],input[type=number],[contenteditable=true]"))return "text";
   if(el.closest("button,a[href],select,label,input,[role=button]"))return "pointer";
   if(el.closest(".mw-titlebar,.mx-sticky-head,.mm-rope,[draggable=true]"))return "grab";
   return map[computed]||null;
  }
  function update(e,force=false){if(e.pointerType==="touch")return null;const el=e.target?.nodeType===1?e.target:e.target?.parentElement;if(!el)return null;if(!force&&marked===el&&performance.now()-last<130)return el.dataset.marineCursor;
   clear();last=performance.now();const kind=classify(el);if(kind){el.dataset.marineCursor=kind;marked=el}return kind;
  }
  function release(){held="";delete root.dataset.marineHeld;clear()}
  doc.addEventListener("pointerover",e=>update(e,true),true);doc.addEventListener("pointermove",e=>{if(!held)update(e)}, {capture:true,passive:true});
  doc.addEventListener("pointerdown",e=>{if(e.button!==0||e.pointerType==="touch")return;const k=update(e,true);if(k==="grab"||k==="grabbing"||k?.startsWith("resize-")){held=k.startsWith("resize-")?k:"grabbing";root.dataset.marineHeld=held}},true);
  for(const event of ["pointerup","pointercancel","lostpointercapture","dragend","drop"])doc.addEventListener(event,e=>{release();if(event==="pointerup")update(e,true)},true);
  win.addEventListener("blur",release);doc.addEventListener("visibilitychange",()=>{if(doc.hidden)release()});
  const frame=f=>{try{install(f.contentDocument)}catch{}};
  doc.addEventListener("load",e=>{if(e.target?.tagName==="IFRAME")frame(e.target)},true);doc.querySelectorAll("iframe").forEach(frame);
 }
 install(document);
})();
