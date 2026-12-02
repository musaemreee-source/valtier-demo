"use strict";
/* NEVISTA Dijital Stil Arşivi.
   Fotoğraflar yalnızca bu tarayıcının IndexedDB alanına kaydedilir.
   Sunucuya yükleme, analiz, izleme veya otomatik paylaşım yoktur. */
(() => {
 const cfg=window.SITE_CONFIG;
 const $=id=>document.getElementById(id);
 if(!cfg||!window.indexedDB)return void ($("archiveStatus").textContent="Bu tarayıcı yerel fotoğraf arşivini desteklemiyor.");
 const DB_NAME="nevista_style_archive_v1",STORE="photos",MAX=12,MAX_UPLOAD=12*1024*1024;
 const allowed=new Set(["image/jpeg","image/png","image/webp"]);
 const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const validServices=new Set(cfg.services.map(s=>s.id));
 let db=null,previewUrl=null,objectUrls=[];
 const notice=s=>{$("archiveStatus").textContent=s;};
 function openDB(){
  return new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB_NAME,1);
   req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE,{keyPath:"id"});};
   req.onsuccess=()=>resolve(req.result);
   req.onerror=()=>reject(req.error||new Error("Veritabanı açılamadı"));
   req.onblocked=()=>reject(new Error("Arşiv başka sekmede açık; sekmeleri kapatıp yeniden deneyin."));
  });
 }
 function operation(mode,run){
  return new Promise((resolve,reject)=>{
   const tx=db.transaction(STORE,mode);
   let result;
   tx.oncomplete=()=>resolve(result);
   tx.onerror=()=>reject(tx.error||new Error("Kayıt işlemi başarısız"));
   tx.onabort=()=>reject(tx.error||new Error("Kayıt iptal edildi"));
   try{
    const request=run(tx.objectStore(STORE));
    if(request)request.onsuccess=()=>{result=request.result;};
   }catch(e){try{tx.abort()}catch(_){}reject(e);}
  });
 }
 const list=()=>operation("readonly",s=>s.getAll());
 const add=item=>operation("readwrite",s=>s.add(item));
 const remove=id=>operation("readwrite",s=>s.delete(id));
 const clear=()=>operation("readwrite",s=>s.clear());
 function cleanupUrls(){for(const url of objectUrls)URL.revokeObjectURL(url);objectUrls=[];}
 function uuid(){return crypto.randomUUID?crypto.randomUUID():String(Date.now())+"-"+Math.random().toString(36).slice(2);}
 function compress(file){
  return new Promise((resolve,reject)=>{
   if(!allowed.has(file.type))return reject(new Error("Yalnızca JPEG, PNG veya WebP fotoğraf seçin."));
   if(file.size>MAX_UPLOAD)return reject(new Error("Fotoğraf 12 MB sınırını aşıyor."));
   const url=URL.createObjectURL(file);
   const img=new Image();
   img.onload=()=>{
    URL.revokeObjectURL(url);
    const scale=Math.min(1,1280/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext("2d",{alpha:false});
    if(!ctx)return reject(new Error("Görsel işlenemedi."));
    ctx.fillStyle="#ffffff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob=>blob?resolve(blob):reject(new Error("Fotoğraf küçültülemedi.")),"image/jpeg",.8);
   };
   img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Fotoğraf okunamadı."));};
   img.src=url;
  });
 }
 function resetPreview(){
  if(previewUrl)URL.revokeObjectURL(previewUrl);
  previewUrl=null;$("archivePreview").hidden=true;$("archivePreviewImage").removeAttribute("src");
 }
 $("archivePhoto").addEventListener("change",()=>{
  resetPreview();const file=$("archivePhoto").files[0];
  if(!file)return;
  if(!allowed.has(file.type)||file.size>MAX_UPLOAD){notice("JPEG, PNG veya WebP seçin (en fazla 12 MB).");$("archivePhoto").value="";return;}
  previewUrl=URL.createObjectURL(file);
  $("archivePreviewImage").src=previewUrl;$("archivePreview").hidden=false;notice("");
 });
 $("archivePreviewClear").addEventListener("click",()=>{$("archivePhoto").value="";resetPreview();$("archivePhoto").focus();});
 $("archiveForm").addEventListener("reset",()=>{setTimeout(()=>{resetPreview();notice("");},0);});
 $("archiveService").innerHTML=cfg.services.map(s=>'<option value="'+safe(s.id)+'">'+safe(s.name)+'</option>').join("");
 async function render(){
  if(!db)return;
  cleanupUrls();
  const all=(await list()).sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||""));
  $("archiveCount").textContent=all.length+" / "+MAX;
  const holder=$("archiveCards");holder.replaceChildren();
  if(!all.length){
   const p=document.createElement("p");p.className="archive-empty";p.textContent="Henüz kayıt yok. Beğendiğiniz ilk modeli ekleyerek başlayın.";
   holder.append(p);return;
  }
  for(const item of all){
   const card=document.createElement("article");card.className="archive-card";
   const url=URL.createObjectURL(item.image);objectUrls.push(url);
   const picture=document.createElement("img");picture.src=url;picture.alt=item.title+" model fotoğrafı";picture.loading="lazy";
   const inner=document.createElement("div");inner.className="archive-card-content";
   const title=document.createElement("h3");title.textContent=item.title;
   const service=cfg.services.find(s=>s.id===item.serviceId);
   const sub=document.createElement("p");sub.className="tiny";sub.textContent=service?service.name:"Hizmet";
   const note=document.createElement("p");note.className="archive-card-note";note.textContent=item.note||"";
   const actions=document.createElement("div");actions.className="archive-card-actions";
   const booking=document.createElement("a");booking.className="archive-mini-btn";booking.href="./booking.html"+(service?"?hizmet="+encodeURIComponent(service.id):"");booking.textContent="Randevu talep et ↗";
   const save=document.createElement("a");save.className="archive-mini-btn";save.href=url;save.download="nevista-stil-"+item.id+".jpg";save.textContent="Fotoğrafı indir";
   const del=document.createElement("button");del.type="button";del.className="archive-mini-btn archive-delete";del.textContent="Sil";del.setAttribute("aria-label",item.title+" modelini sil");
   del.addEventListener("click",async()=>{
    if(!confirm("“"+item.title+"” modeli bu cihazdan silinsin mi?"))return;
    try{await remove(item.id);notice("Model arşivden silindi.");await render();}catch(e){notice("Model silinemedi: "+e.message);}
   });
   actions.append(booking,save,del);inner.append(title,sub,note,actions);card.append(picture,inner);holder.append(card);
  }
 }
 $("archiveForm").addEventListener("submit",async e=>{
  e.preventDefault();
  if(!db)return notice("Tarayıcınızda arşiv açılamadı.");
  const file=$("archivePhoto").files[0],title=$("archiveTitle").value.trim(),serviceId=$("archiveService").value,note=$("archiveNote").value.trim();
  if(!file)return notice("Önce bir fotoğraf seçin.");
  if(title.length<2||title.length>60)return notice("Model adı 2–60 karakter olmalı.");
  if(!validServices.has(serviceId))return notice("Geçerli bir hizmet seçin.");
  const button=$("archiveSave");button.disabled=true;button.textContent="Fotoğraf hazırlanıyor…";
  try{
   const entries=await list();
   if(entries.length>=MAX)throw new Error("Arşivde en fazla 12 model tutulabilir. Birini silin.");
   const blob=await compress(file);
   await add({id:uuid(),title,serviceId,note,image:blob,createdAt:new Date().toISOString()});
   $("archiveForm").reset();resetPreview();notice("Model bu cihazdaki Stil Arşivine kaydedildi.");
   await render();
  }catch(e){notice(e.name==="QuotaExceededError"?"Cihazın saklama alanı dolu. Birkaç modeli silin.":"Kaydedilemedi: "+e.message);}
  finally{button.disabled=false;button.textContent="Koleksiyonuma Kaydet";}
 });
 $("archiveDeleteAll").addEventListener("click",async()=>{
  if(!db)return;
  if(!confirm("Tüm stil fotoğrafları ve notları bu cihazdan kalıcı olarak silinsin mi?"))return;
  try{await clear();notice("Koleksiyon bu cihazdan silindi.");await render();}catch(e){notice("Koleksiyon silinemedi: "+e.message);}
 });
 $("archiveWa").href="https://wa.me/"+cfg.whatsapp;
 addEventListener("pagehide",()=>{cleanupUrls();resetPreview();});
 openDB().then(async database=>{db=database;await render();}).catch(()=>notice("Bu tarayıcı arşivi açamadı. Özel gezinme veya depolama kısıtlamalarını kontrol edin."));
 if("serviceWorker" in navigator)addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
})();