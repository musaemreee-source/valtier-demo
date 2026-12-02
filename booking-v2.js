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
 document.querySelectorAll("#serviceChoices input").forEach(c=>c.onchange=()=>{c.checked?state.services.add(c.value):state.services.delete(c.value);summary();});
}
function summary(){
 $("summaryServices").innerHTML=selected().length?selected().map(s=>'<div class="summary-line"><span>'+esc(s.name)+'</span><b>'+money(s.price)+'</b></div>').join(""):'<p class="tiny">Henüz hizmet seçilmedi.</p>';
 $("summaryTotal").textContent=selected().length?money(total()):"—";$("summaryDuration").textContent=selected().length?duration()+" dakika":"—";
}
function calendar(){
 const now=new Date();now.setHours(0,0,0,0);
 $("dateStrip").innerHTML=Array.from({length:14},(_,i)=>{
 const d=new Date(now);d.setDate(now.getDate()+i);const date=dateCode(d),closed=cfg.closedDays.includes(d.getDay());
 return '<button type="button" data-date="'+date+'" '+(closed?"disabled":"")+' class="'+(state.day===date?"selected":"")+'" aria-pressed="'+(state.day===date)+'"><small>'+weekdays[d.getDay()]+'</small><b>'+d.getDate()+'</b><small>'+(closed?"Kapalı":d.toLocaleDateString("tr-TR",{month:"short"}))+'</small></button>';
 }).join("");
 document.querySelectorAll("[data-date]").forEach(b=>b.onclick=()=>{state.day=b.dataset.date;state.time="";calendar();times()});
}
function times(){
 const start=clockMinutes(cfg.open),end=clockMinutes(cfg.close),slot=cfg.slotMinutes||30,now=new Date(),today=dateCode(now);
 let html="";for(let m=start;m+duration()<=end;m+=slot){
 const time=String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
 const past=state.day===today&&m<=now.getHours()*60+now.getMinutes();
 html+='<button type="button" data-time="'+time+'" '+(past?"disabled":"")+' class="'+(state.time===time?"selected":"")+'" aria-pressed="'+(state.time===time)+'">'+time+'</button>';
 }
 $("timeGrid").innerHTML=html||'<p>Bu hizmet için uygun saat aralığı bulunamadı.</p>';
 document.querySelectorAll("[data-time]").forEach(b=>b.onclick=()=>{state.time=b.dataset.time;times();});
}
function advance(n){
 if(n===1&&state.step===0&&!selected().length)return error("En az bir hizmet seçin.");
 if(n===1&&state.step===1&&(!state.day||!state.time))return error("Gün ve saat seçin.");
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
 $("stepHint").textContent=["Hizmetlerinizi seçin","Tercihinizi belirtin","İletişim bilgilerinizi girin","WhatsApp'a devam edin"][state.step];
}
function calendarFile(){
 const d=new Date(state.day+"T"+state.time+":00");const end=new Date(d.getTime()+duration()*60000);
 const stamp=x=>x.getFullYear()+String(x.getMonth()+1).padStart(2,"0")+String(x.getDate()).padStart(2,"0")+"T"+String(x.getHours()).padStart(2,"0")+String(x.getMinutes()).padStart(2,"0")+"00";
 const clean=s=>s.replace(/[\\,;]/g," ").replace(/\n/g," ");
 const data=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//NEVISTA//Talep Hatırlatıcısı//TR","BEGIN:VEVENT","UID:"+Date.now()+"@nevista-demo","DTSTART:"+stamp(d),"DTEND:"+stamp(end),"SUMMARY:"+clean(cfg.name+" - ONAYSIZ RANDEVU TALEBİ"),"DESCRIPTION:"+clean("WhatsApp üzerinden oluşturulan randevu talebidir. Salonun onayı gereklidir."),"END:VEVENT","END:VCALENDAR"].join("\r\n");
 const url=URL.createObjectURL(new Blob([data],{type:"text/calendar;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="nevista-randevu-talebi.ics";a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
$("barberSelect").innerHTML='<option value="">Fark etmez</option>'+cfg.masters.map(m=>'<option>'+esc(m.name)+'</option>').join("");
$("barberSelect").onchange=e=>state.barber=e.target.value;
$("backButton").onclick=()=>advance(-1);
$("bookingForm").onsubmit=e=>{e.preventDefault();if(state.step<3)return advance(1);const url="https://wa.me/"+cfg.whatsapp+"?text="+encodeURIComponent(message());$("openWaAgain").href=url;window.open(url,"_blank","noopener");$("bookingForm").hidden=true;$("successBox").hidden=false;};
$("addCalendar").onclick=calendarFile;
$("floatingWa").href="https://wa.me/"+cfg.whatsapp;
if(location.search){const u=new URL(location.href);for(const k of [...u.searchParams.keys()])if(k.startsWith("utm_"))u.searchParams.delete(k);history.replaceState({},"",u.pathname+u.search+u.hash);}
categoryRender();summary();calendar();times();paint();
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
