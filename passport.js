"use strict";
/* NEVISTA Stil Pasaportu: kullanıcı açıkça Kaydet'e basmadıkça hiçbir tercih saklanmaz.
   Bu yalnızca cihazdaki localStorage kaydıdır; sunucuya veri gönderilmez. */
(() => {
 const cfg=window.SITE_CONFIG;
 const $=id=>document.getElementById(id);
 if(!cfg)return;
 const KEY="nevista_style_passport_v1";
 const MAX=5;
 const services=new Set(),validIds=new Set(cfg.services.map(s=>s.id));
 let barber="";
 const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=n=>Number(n).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0});
 function notice(text){$("passportNotice").textContent=text;}
 function load(){
  try {
   const data=JSON.parse(localStorage.getItem(KEY)||"null");
   if(!data||data.version!==1||!Array.isArray(data.services))return;
   data.services.filter(id=>validIds.has(id)).slice(0,MAX).forEach(id=>services.add(id));
   if(cfg.masters.some(m=>m.name===data.barber))barber=data.barber;
  } catch(_){notice("Kayıt okunamadı. Yeni tercihler belirleyebilirsiniz.");}
 }
 function render(){
  const selected=cfg.services.filter(s=>services.has(s.id));
  const mins=selected.reduce((n,s)=>n+Number(s.duration),0),cost=selected.reduce((n,s)=>n+Number(s.price),0);
  $("passportServiceList").innerHTML=cfg.services.map(s=>
   '<label class="passport-service"><input type="checkbox" value="'+esc(s.id)+'"'+(services.has(s.id)?' checked':'')+'><span><b>'+esc(s.name)+'</b><small>'+s.duration+' dk</small></span><strong>'+money(s.price)+'</strong></label>'
  ).join("");
  $("passportServiceList").querySelectorAll("input").forEach(el=>el.addEventListener("change",()=>{
   if(el.checked){
    if(services.size>=MAX){el.checked=false;notice("En fazla "+MAX+" hizmet seçebilirsiniz.");return;}
    services.add(el.value);
   }else services.delete(el.value);
   notice("");render();
  }));
  $("passportBarber").value=barber;
  $("passportPreviewServices").innerHTML=selected.length?selected.map(s=>'<div class="passport-preview-item"><span>'+esc(s.name)+'</span><small>'+s.duration+' dk</small></div>').join(""):'<p class="tiny">Bakım imzanızı oluşturmak için hizmet seçin.</p>';
  $("passportDuration").textContent=selected.length?mins+" dk":"—";
  $("passportPrice").textContent=selected.length?money(cost):"—";
  $("passportPreviewBarber").textContent=barber||"Fark etmez";
  const params=new URLSearchParams();
  if(selected.length)params.set("hizmet",selected.map(s=>s.id).join(","));
  if(barber)params.set("usta",barber);
  $("passportBooking").href="./booking.html"+(params.toString()?"?"+params.toString():"");
  $("passportBooking").setAttribute("aria-disabled",selected.length?"false":"true");
  $("passportBooking").tabIndex=selected.length?0:-1;
  $("passportBooking").classList.toggle("passport-book-disabled",!selected.length);
 }
 $("passportBarber").innerHTML='<option value="">Fark etmez</option>'+cfg.masters.map(m=>'<option value="'+esc(m.name)+'">'+esc(m.name)+'</option>').join("");
 $("passportBarber").addEventListener("change",e=>{barber=e.target.value;notice("");render();});
 $("savePassport").addEventListener("click",()=>{
  if(!services.size){notice("Kaydetmek için en az bir hizmet seçin.");return;}
  try{
   localStorage.setItem(KEY,JSON.stringify({version:1,services:[...services],barber,savedAt:new Date().toISOString()}));
   notice("Stil Pasaportunuz bu cihazda kaydedildi.");
  }catch(_){notice("Bu tarayıcıda kayıt yapılamadı. Özel gezinme veya depolama ayarlarını kontrol edin.");}
 });
 $("clearPassport").addEventListener("click",()=>{
  if(!window.confirm("Bu cihazdaki Stil Pasaportu silinsin mi?"))return;
  try{localStorage.removeItem(KEY)}catch(_){}
  services.clear();barber="";render();notice("Stil Pasaportu bu cihazdan silindi.");
 });
 $("passportBooking").addEventListener("click",e=>{if(!services.size){e.preventDefault();notice("Önce en az bir hizmet seçin.");}});
 $("exportPassport").addEventListener("click",()=>{
  let saved=null;
  try{saved=JSON.parse(localStorage.getItem(KEY)||"null")}catch(_){}
  if(!saved){notice("İndirmek için önce pasaportunuzu kaydedin.");return;}
  const json=JSON.stringify({version:1,services:saved.services,barber:saved.barber,savedAt:saved.savedAt},null,2);
  const blob=new Blob([json],{type:"application/json;charset=utf-8"});
  const url=URL.createObjectURL(blob),link=document.createElement("a");
  link.href=url;link.download="nevista-stil-pasaportu.json";document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  notice("Kaydedilmiş pasaport verileriniz indirildi.");
 });
 $("passportWa").href="https://wa.me/"+cfg.whatsapp;
 load();render();
 if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
})();