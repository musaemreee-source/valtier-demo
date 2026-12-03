"use strict";
const cfg=window.SITE_CONFIG, $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>Number(n).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0});
const state={step:0,category:"Saç & Sakal",services:new Set(),day:"",time:"",barber:""};
const categories=["Saç & Sakal","Bakım","Özel Günler"];
const weekdays=["Paz","Pzt","Sal","Çar","Per","Cum","Cmt"];
const icons={scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l12 12M8 16L20 4"/>',razor:'<path d="M4 5h16M8 5v12l-3 3M15 5v7"/>',comb:'<path d="M3 6h18v7H3zM6 13v7m3-7v7m3-7v7"/>',drop:'<path d="M12 2c-3 5-7 9-7 13a7 7 0 0 0 14 0c0-4-4-8-7-13z"/>',brush:'<path d="M3 20l7-7m1-1 8-8 2 2-8 8-4 1-1-4z"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2"/>',eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',diamond:'<path d="M6 3h12l4 7-10 12L2 10zM2 10h20"/>',star:'<path d="M12 2l3 7 7 1-5.5 5 1.5 7-6-4-6 4 1.5-7L2 10l7-1z"/>'};
const icon=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'+(icons[n]||'<path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>')+'</svg>';
const selected=()=>cfg.services.filter(x=>state.services.has(x.id));
const total=()=>selected().reduce((a,s)=>a+s.price,0);
const duration=()=>selected().reduce((a,s)=>a+s.duration,0);
const dateLabel=x=>{const d=new Date(x+"T12:00:00");return d.toLocaleDateString("tr-TR",{day:"numeric",month:"long",year:"numeric"});};
const dateCode=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const clockMinutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
function error(s){$("formError").textContent=s; if(s){$("formError").focus?.();}}
function categoryRender(){
 $("categoryTabs").innerHTML=categories.map(cat=>'<button type="button" role="tab" aria-selected="'+(state.category===cat)+'" class="'+(state.category===cat?'active':'')+'" data-category="'+esc(cat)+'">'+esc(cat)+'</button>').join("");
 $("serviceChoices").innerHTML=cfg.services.filter(s=>s.category===state.category).map(s=>'<label class="choice"><input type="checkbox" value="'+esc(s.id)+'" '+(state.services.has(s.id)?"checked":"")+'>'+icon(s.icon)+'<span style="flex:1"><b>'+esc(s.name)+'</b><br><small>'+s.duration+' dakika · '+esc(s.description||"")+'</small></span><strong class="price">'+money(s.price)+'</strong></label>').join("");
 document.querySelectorAll("[data-category]").forEach(b=>b.onclick=()=>{state.category=b.dataset.category;categoryRender()});
 document.querySelectorAll("#serviceChoices input").forEach(c=>c.onchange=()=>{c.checked?state.services.add(c.value):state.services.delete(c.value);summary();refreshSchedule(true);});
}
function favoriteStatus(){
 const api=window.NEVISTA_FAVORITES;
 const ids=api?api.read(cfg.services):[];
 const names=cfg.services.filter(x=>ids.includes(x.id)).map(x=>x.name);
 $("favoriteInfo").textContent=names.length
  ?"Kayıtlı bakım: "+names.join(" · ")+" · Bu cihazda saklanır."
  :"Henüz kayıtlı bakım yok. Hizmet seçip kaydedebilirsin.";
 $("favoriteApply").disabled=!ids.length;
 $("favoriteRemove").disabled=!ids.length;
}
function favoriteApply(){
 const ids=window.NEVISTA_FAVORITES?.read(cfg.services)||[];
 if(!ids.length)return favoriteStatus();
 state.services=new Set(ids);
 const first=cfg.services.find(x=>x.id===ids[0]);
 if(first)state.category=first.category;
 categoryRender();summary();refreshSchedule(true);favoriteStatus();
 error("Favori bakımın getirildi. Tarih ve saat seçimini yeniden kontrol et.");
}
function favoriteSave(){
 if(!selected().length)return error("Favori kaydetmek için önce hizmet seç.");
 if(!window.NEVISTA_FAVORITES?.write([...state.services],cfg.services))
  return error("Bu tarayıcı favori tercihlerini saklayamadı.");
 error("");favoriteStatus();
}
function favoriteRemove(){
 if(!window.NEVISTA_FAVORITES?.write([],cfg.services))
  return error("Favori silinemedi; cihaz depolaması kapalı olabilir.");
 favoriteStatus();error("Favori tercihin bu cihazdan kaldırıldı.");
}
function updateBottomHint(){
 const count=selected().length;
 $("stepHint").textContent=count
  ? count+" hizmet · "+duration()+" dk · "+money(total())
  : "Hizmet seçimiyle başlayın";
}
function summary(){
 $("summaryServices").innerHTML=selected().length?selected().map(s=>'<div class="summary-line"><span>'+esc(s.name)+'</span><b>'+money(s.price)+'</b></div>').join(""):'<p class="tiny">Henüz hizmet seçilmedi.</p>';
 $("summaryTotal").textContent=selected().length?money(total()):"—";$("summaryDuration").textContent=selected().length?duration()+" dakika":"—";
 updateBottomHint();
}

/* Türkiye saati sabittir; cihazın saat dilimi randevu uygunluğunu değiştirmez. */
function istanbulNow(){
 const now=new Date();
 const f=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(now);
 const p=Object.fromEntries(f.filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));
 return {date:p.year+"-"+p.month+"-"+p.day,minutes:Number(p.hour)*60+Number(p.minute)};
}
function dayDate(s){return new Date(s+"T00:00:00Z");}
function slotTimes(date){
 const start=clockMinutes(cfg.open),end=clockMinutes(cfg.close);
 const step=Number(cfg.slotMinutes)||30;
 const needed=Math.max(duration(),30);
 const clock=istanbulNow(),isToday=date===clock.date;
 const maxDay=dayDate(clock.date);maxDay.setUTCDate(maxDay.getUTCDate()+13);
 if(date<clock.date||date>maxDay.toISOString().slice(0,10))return [];
 const weekday=dayDate(date).getUTCDay();
 if((cfg.closedDays||[]).includes(weekday))return [];
 const slots=[];
 for(let m=start;m<end;m+=step){
  const valid=m+needed<=end&&(!isToday||m>=clock.minutes+30);
  slots.push({minutes:m,time:String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"),valid});
 }
 return slots;
}
function hasSlots(date){return slotTimes(date).some(x=>x.valid);}
function nextAvailableDay(){
 const base=dayDate(istanbulNow().date);
 for(let i=0;i<14;i++){
  const d=new Date(base);d.setUTCDate(base.getUTCDate()+i);
  const candidate=d.toISOString().slice(0,10);
  if(hasSlots(candidate))return candidate;
 }
 return "";
}
function refreshSchedule(showWarning=false){
 const oldDay=state.day,oldTime=state.time;
 if(!state.day||!hasSlots(state.day))state.day=nextAvailableDay();
 if(oldDay!==state.day)state.time="";
 if(state.time&&!slotTimes(state.day).some(s=>s.time===state.time&&s.valid))state.time="";
 if(showWarning&&oldTime&&!state.time)error("Seçtiğiniz saat artık uygun değil. Lütfen yeni bir saat seçin.");
 else if(showWarning&&oldDay&&oldDay!==state.day)error("Seçtiğiniz gün uygun değil. İlk uygun güne geçildi.");
 calendar();times();
}
function calendar(){
 const base=dayDate(istanbulNow().date);
 $("dateStrip").innerHTML=Array.from({length:14},(_,i)=>{
  const d=new Date(base);d.setUTCDate(base.getUTCDate()+i);
  const date=d.toISOString().slice(0,10);
  const closed=!hasSlots(date);
  const label=closed?"Kapalı":new Intl.DateTimeFormat("tr-TR",{month:"short",timeZone:"UTC"}).format(d);
  return '<button type="button" data-date="'+date+'" '+(closed?"disabled":"")+' class="'+(state.day===date?"selected":"")+'" aria-pressed="'+(state.day===date)+'" aria-label="'+date+(closed?", kapalı":", uygun gün")+'"><small>'+weekdays[d.getUTCDay()]+'</small><b>'+d.getUTCDate()+'</b><small>'+label+'</small></button>';
 }).join("");
 document.querySelectorAll("[data-date]").forEach(b=>b.onclick=()=>{if(b.disabled)return;state.day=b.dataset.date;state.time="";error("");calendar();times();});
}
function times(){
 const slots=state.day?slotTimes(state.day):[];
 $("timeGrid").innerHTML=slots.length?slots.map(s=>'<button type="button" data-time="'+s.time+'" '+(s.valid?"":"disabled")+' class="'+(state.time===s.time&&s.valid?"selected":"")+'" aria-pressed="'+(state.time===s.time&&s.valid)+'" aria-label="'+s.time+(s.valid?"":", uygun değil")+'">'+s.time+'</button>').join(""):'<p>Seçilen gün için uygun saat bulunamadı.</p>';
 document.querySelectorAll("[data-time]").forEach(b=>b.onclick=()=>{if(b.disabled)return;state.time=b.dataset.time;error("");times();});
}
function advance(n){
 if(n===1&&state.step===0&&!selected().length)return error("En az bir hizmet seçin.");
 if(n===1&&state.step===1&&(!state.day||!state.time||!slotTimes(state.day).some(x=>x.time===state.time&&x.valid)))return error("Uygun bir gün ve saat seçin.");
 if(n===1&&state.step===2){
  const name=$("guestName").value.trim(),phone=$("guestPhone").value.replace(/\s/g,"");
  if(name.length<3||name.split(/\s+/).length<2)return error("Ad ve soyadınızı yazın.");
  if(!/^05\d{9}$/.test(phone))return error("Telefon numarası 05 ile başlayan 11 haneli olmalı.");
 }
 error("");state.step=Math.min(3,Math.max(0,state.step+n));paint();
}
function message(){
 const name=$("guestName").value.trim(),phone=$("guestPhone").value.replace(/\s/g,""),note=$("guestNote").value.trim();
 return cfg.name+" RANDEVU TALEBİ\n\nMüşteri: "+name+"\nTelefon: "+phone+
 "\nHizmetler:\n"+selected().map(s=>"• "+s.name+" ("+money(s.price)+", "+s.duration+" dk)").join("\n")+
 "\nToplam tanıtım fiyatı: "+money(total())+"\nTahmini süre: "+duration()+" dakika"+
 "\nUsta tercihi: "+(state.barber||"Fark etmez")+
 "\nTarih: "+dateLabel(state.day)+"\nSaat: "+state.time+
 (note?"\nNot: "+note:"")+"\n\nRandevu salonun onayıyla kesinleşir.";
}
function paint(){
 document.querySelectorAll(".form-step").forEach((e,i)=>e.hidden=i!==state.step);
 document.querySelectorAll(".steps li").forEach((e,i)=>{e.classList.toggle("active",i===state.step);if(i===state.step)e.setAttribute("aria-current","step");else e.removeAttribute("aria-current");});
 $("backButton").hidden=state.step===0;
 $("nextButton").textContent=state.step===3?"Randevu Talebini WhatsApp'ta Aç ↗":"Devam Et →";
 if(state.step===3)$("review").innerHTML='<div><b>Hizmetler</b><br>'+selected().map(s=>esc(s.name)).join(", ")+'</div><div><b>Usta</b><br>'+esc(state.barber||"Fark etmez")+'</div><div><b>Gün / saat</b><br>'+dateLabel(state.day)+" · "+esc(state.time)+'</div><div><b>Toplam</b><br>'+money(total())+' · '+duration()+' dakika</div><div><b>Müşteri</b><br>'+esc($("guestName").value.trim())+'</div>';
 updateBottomHint();
}
function calendarFile(){
 const d=new Date(state.day+"T"+state.time+":00");const end=new Date(d.getTime()+duration()*60000);
 const stamp=x=>x.getFullYear()+String(x.getMonth()+1).padStart(2,"0")+String(x.getDate()).padStart(2,"0")+"T"+String(x.getHours()).padStart(2,"0")+String(x.getMinutes()).padStart(2,"0")+"00";
 const clean=s=>s.replace(/[\\,;]/g," ").replace(/\n/g," ");
 const data=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//NEVISTA//Talep Hatırlatıcısı//TR","BEGIN:VEVENT","UID:"+Date.now()+"@nevista-demo","DTSTART:"+stamp(d),"DTEND:"+stamp(end),"SUMMARY:"+clean(cfg.name+" - ONAYSIZ RANDEVU TALEBİ"),"DESCRIPTION:"+clean("WhatsApp üzerinden oluşturulan randevu talebidir. Salonun onayı gereklidir."),"END:VEVENT","END:VCALENDAR"].join("\r\n");
 const url=URL.createObjectURL(new Blob([data],{type:"text/calendar;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="nevista-randevu-talebi.ics";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
$("favoriteApply").onclick=favoriteApply;
$("favoriteSave").onclick=favoriteSave;
$("favoriteRemove").onclick=favoriteRemove;
favoriteStatus();
$("barberSelect").innerHTML='<option value="">Fark etmez</option>'+cfg.masters.map(m=>'<option>'+esc(m.name)+'</option>').join("");
$("barberSelect").onchange=e=>state.barber=e.target.value;
$("backButton").onclick=()=>advance(-1);
$("bookingForm").onsubmit=e=>{
 e.preventDefault();
 if(state.step<3)return advance(1);
 if(!state.day||!state.time||!slotTimes(state.day).some(slot=>slot.time===state.time&&slot.valid)){
  refreshSchedule();
  state.step=1;
  paint();
  return error("Seçtiğiniz saat artık uygun değil. Lütfen yeni bir saat seçin.");
 }
 const requestMessage=message();
 const url="https://wa.me/"+cfg.whatsapp+"?text="+encodeURIComponent(requestMessage);
 const requestText=$("requestText");
 if(requestText)requestText.value=requestMessage;
 if($("copyStatus"))$("copyStatus").textContent="";
 $("openWaAgain").href=url;
 $("bookingForm").hidden=true;
 $("successBox").hidden=false;
 $("requestReadyTitle")?.focus();
 window.open(url,"_blank","noopener");
};
$("addCalendar").onclick=calendarFile;
$("copyRequest")?.addEventListener("click",async()=>{
 const requestText=$("requestText");
 const status=$("copyStatus");
 const messageToCopy=requestText.value;
 try{
  await navigator.clipboard.writeText(messageToCopy);
  if(requestText.value===messageToCopy)status.textContent="Randevu mesajı kopyalandı.";
 }catch{
  if(requestText.value!==messageToCopy)return;
  requestText.focus();
  requestText.select();
  status.textContent="Mesaj seçildi. Cihazınızın kopyalama komutunu kullanabilirsiniz.";
 }
});
$("editRequest")?.addEventListener("click",()=>{
 $("successBox").hidden=true;
 $("requestText").value="";
 $("openWaAgain").removeAttribute("href");
 $("bookingForm").hidden=false;
 $("nextButton").focus();
});
$("floatingWa").href="https://wa.me/"+cfg.whatsapp;
if(location.search){const u=new URL(location.href);for(const k of [...u.searchParams.keys()])if(k.startsWith("utm_"))u.searchParams.delete(k);history.replaceState({},"",u.pathname+u.search+u.hash);}
const requestedBarber=new URLSearchParams(location.search).get("usta");
if(requestedBarber&&cfg.masters.some(m=>m.name===requestedBarber)){
 state.barber=requestedBarber;
 $("barberSelect").value=requestedBarber;
}
const requestedService=new URLSearchParams(location.search).get("hizmet");
if(requestedService){
 const requestedIds=[...new Set(requestedService.split(",").map(x=>x.trim()).filter(Boolean))].slice(0,10);
 const available=requestedIds.filter(id=>cfg.services.some(s=>s.id===id));
 for(const id of available)state.services.add(id);
 if(available.length){
  state.category=cfg.services.find(s=>s.id===available[0]).category;
  state.step=1;
 }
}
categoryRender();summary();refreshSchedule();paint();
window.addEventListener("focus",()=>refreshSchedule(true));
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refreshSchedule(true);});
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
