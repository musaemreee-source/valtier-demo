"use strict";
/* NEVISTA SALON RADAR — kurala dayalı yerel operasyon görünümü.
   Canlı ortak takvim, otomatik bildirim veya AI tahmini değildir. */
(() => {
 const $=id=>document.getElementById(id);
 const dayInfo=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));return {day:p.year+"-"+p.month+"-"+p.day,minute:+p.hour*60+(+p.minute),stamp:p.hour+":"+p.minute};};
 const mins=s=>+s.slice(0,2)*60+(+s.slice(3,5));
 const clock=n=>String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0");
 const fmt=n=>Number(n||0).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0});
 const excluded=new Set(["cancelled","noshow","refunded"]);
 const workerName=j=>db.staff.find(s=>s.id===j.worker)?.name||"Usta belirtilmedi";
 const nav=document.createElement("button");nav.id="n-radar";nav.innerHTML='<span aria-hidden="true">◈</span><span>Salon Radar</span>';nav.onclick=()=>tab("radar");
 const place=$("n-home");if(place)place.after(nav);else document.querySelector("nav").prepend(nav);
 const view=document.createElement("section");view.id="radar";
 view.innerHTML='<div class="radar-hero"><div><div class="eyebrow">NEVISTA / CANLI DEĞİL · YEREL DEMO</div><h2>Salon Radar.</h2><p>Salonun bir sonraki doğru adımını tek bakışta görün.</p><div id="radarClock" class="radar-clock"></div></div><div class="radar-monogram" aria-hidden="true">N<span>◆</span></div></div>'+
 '<p class="radar-disclaimer">Bu radar yalnızca bu cihazda tutulan randevu kayıtlarını, mevcut zamanla karşılaştıran <strong>kurala dayalı</strong> bir paneldir. Gerçek zamanlı cihaz senkronizasyonu, otomatik müşteri mesajı veya yapay zekâ tahmini içermez.</p>'+
 '<div id="radarMetrics" class="radar-metrics"></div>'+
 '<div class="radar-columns"><div class="radar-panel"><div class="radar-panel-heading"><h3>Öncelikli aksiyonlar</h3><span id="radarAlertCount"></span></div><div id="radarAlerts" class="radar-alerts"></div></div>'+
 '<div class="radar-panel"><h3>Önümüzdeki 3 saat</h3><div id="radarUpcoming"></div><div class="radar-buttons"><button type="button" data-nav="daydesk">Günlük Akış</button><button type="button" data-nav="seatplan">7 Koltuk Planı</button></div></div></div>'+
 '<div class="radar-panel radar-spaced"><div class="radar-panel-heading"><h3>7 koltuğun durumu</h3><span>Yalnızca kayıtlı işlemler</span></div><div id="radarSeats" class="radar-seats"></div></div>'+
 '<div class="radar-bottom"><button type="button" class="primary" id="radarRefresh">Şimdi yenile</button><button type="button" data-nav="reception">Resepsiyon</button><button type="button" data-nav="barberdesk">Usta Masası</button><button type="button" data-nav="smartcash">Akıllı Kasa</button></div>';
 document.querySelector("main").append(view);
 navLabels.radar="Salon Radar";
 const add=(container,tag,text,cls)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;container.append(e);return e;};
 function statusCard(container,title,detail,navId,level){
  const row=add(container,"article",undefined,"radar-alert "+(level||""));
  const text=add(row,"div",undefined,"radar-alert-copy");add(text,"strong",title);add(text,"p",detail);
  const btn=add(row,"button","İncele →");btn.type="button";btn.addEventListener("click",()=>tab(navId));
 }
 function renderRadar(){
  const current=dayInfo(),today=current.day,now=current.minute,work=db.salon||defaultSalon();
  const active=db.jobs.filter(j=>j.status==="active"),arrived=db.jobs.filter(j=>j.status==="arrived"),finished=db.jobs.filter(j=>j.status==="finished");
  const booked=db.jobs.filter(j=>j.status==="booked"&&(j.date||"").slice(0,10)===today);
  const future=booked.filter(j=>mins((j.date||"").slice(11,16))>=now).sort((a,b)=>a.date.localeCompare(b.date));
  const due=finished.length,waiting=(db.waitlist||[]).filter(w=>w.status==="waiting").length;
  const busy=new Set(active.filter(j=>j.chair>=0&&j.chair<7).map(j=>j.chair));
  const counts=[["İşlemde",active.length],["Salonda bekleyen",arrived.length],["Tahsilat bekleyen",due],["Boş koltuk",7-busy.size],["Bekleme talepleri",waiting]];
  const metrics=$("radarMetrics");metrics.replaceChildren();
  counts.forEach(([label,val])=>{const e=add(metrics,"div",undefined,"radar-metric");add(e,"span",label);add(e,"strong",String(val));});
  $("radarClock").textContent=today+" · "+current.stamp+" İstanbul saati · Son güncelleme";
  const alerts=$("radarAlerts");alerts.replaceChildren();
  let n=0;
  function alert(title,description,target,priority){statusCard(alerts,title,description,target,priority);n++;}
  if(loadError)alert("Kayıt koruması devrede",loadError,"backuprestore","critical");
  if(due)alert(due+" işlem kasada bekliyor","Tamamlanan hizmetlerin demo tahsilatını kontrol edin.","smartcash","urgent");
  if(arrived.length)alert(arrived.length+" müşteri işlem bekliyor","Usta Masası üzerinden sıradaki işleri başlatın.","barberdesk","urgent");
  const overdue=active.filter(j=>j.startedAt&&Number.isFinite(Date.parse(j.startedAt))&&Date.now()-Date.parse(j.startedAt)>(Number(j.duration)||30)*60000+10*60000);
  if(overdue.length)alert(overdue.length+" işlem planlanan süreyi geçti","İşlem süresi, kayıtlı başlangıç ve hizmet süresine göre hesaplandı.","barberdesk","urgent");
  const late=booked.filter(j=>mins((j.date||"").slice(11,16))+10<now);
  if(late.length)alert(late.length+" randevunun saati geçti","Müşteri gelişini kontrol edin; gelmeyenleri resepsiyondan işaretleyin.","reception","warning");
  const approaching=future.filter(j=>mins((j.date||"").slice(11,16))-now<=30);
  if(approaching.length)alert(approaching.length+" randevu 30 dakika içinde","Karşılama hazırlıklarını ve koltuk durumunu kontrol edin.","daydesk","info");
  const low=(db.stock||[]).filter(s=>Number(s.qty)<=Number(s.min));
  if(low.length)alert(low.length+" ürün kritik stokta","Stok girişlerini kontrol edin; operasyon aksamadan tamamlayın.","stock","warning");
  if(waiting)alert(waiting+" bekleme talebi var","Boşalan saatlere uygun müşterileri manuel eşleştirin.","waitlist","info");
  if(!n)add(alerts,"p","Şu anda öncelikli uyarı bulunmuyor. Yeni kayıtlar geldikçe burada görünecek.","radar-empty");
  $("radarAlertCount").textContent=n+" uyarı";
  const next=$("radarUpcoming");next.replaceChildren();
  const soon=future.filter(j=>mins((j.date||"").slice(11,16))<=now+180).slice(0,8);
  if(!soon.length)add(next,"p","Önümüzdeki üç saat içinde kayıtlı randevu yok.","radar-empty");
  soon.forEach(j=>{const row=add(next,"div",undefined,"radar-upcoming");add(row,"b",(j.date||"").slice(11,16));const copy=add(row,"div");add(copy,"strong",j.name||"Müşteri");add(copy,"small",(j.serviceName||"Hizmet")+" · "+workerName(j));});
  const chairs=$("radarSeats");chairs.replaceChildren();
  for(let i=0;i<7;i++){
   const job=active.find(j=>j.chair===i),staff=db.staff.find(s=>Number(s.id)===i),card=add(chairs,"button",undefined,"radar-seat "+(job?"occupied":"free"));
   card.type="button";add(card,"span","KOLTUK "+String(i+1).padStart(2,"0"));
   add(card,"strong",job?"İşlemde":staff?.active?"Boş":"Personel pasif");
   add(card,"small",job?(job.name+" · "+workerName(job)):staff?.name||"Usta tanımlı değil");
   card.addEventListener("click",()=>tab(job?"barberdesk":"seatplan"));
  }
 }
 view.querySelectorAll("[data-nav]").forEach(b=>b.addEventListener("click",()=>tab(b.dataset.nav)));
 $("radarRefresh").onclick=renderRadar;
 const previousRender=render;
 render=function(){previousRender();renderRadar();};
 const refreshId=setInterval(()=>{if(!document.hidden&&view.classList.contains("show"))renderRadar();},60000);
 window.addEventListener("pagehide",()=>clearInterval(refreshId),{once:true});
 renderRadar();
})();