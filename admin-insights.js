"use strict";
/* NEVISTA Analiz Atolyesi: yalnizca bu tarayicidaki kayitlardan betimleyici analiz.
   AI tahmini, gercek doluluk olcumu veya ortak bulut verisi degildir. */
(() => {
 const $=id=>document.getElementById(id);
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const localDay=stamp=>{if(!stamp)return "";const d=new Date(stamp);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(d):"";};
 const money=n=>Number(n||0).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0});
 const eligible=j=>!["cancelled","noshow"].includes(j.status);
 const mk=(tag,content,cls)=>{const n=document.createElement(tag);if(content!==undefined)n.textContent=String(content);if(cls)n.className=cls;return n;};
 const menu=mk("button",undefined,"");
 menu.id="n-insights";menu.innerHTML='<span aria-hidden="true">◫</span><span>Performans Analizi</span>';menu.onclick=()=>tab("insights");
 const near=$("n-radar")||$("n-reports");if(near)near.after(menu);else document.querySelector("nav").append(menu);
 const page=mk("section");page.id="insights";
 page.innerHTML='<div class="insights-head"><div><div class="eyebrow">NEVISTA / KARAR DESTEK</div><h2>Salon Analizi.</h2><p>Hangi saatler talep görüyor, hangi hizmetler öne çıkıyor, ustaların iş yükü nasıl dağılıyor?</p></div><span class="insights-tag">YEREL VERİ</span></div>'+
 '<p class="insights-disclaimer">Bu ekran yalnızca bu cihazda kayıtlı randevuları ve tahsilat tarihlerini kullanır. Kayıtlar eksikse analiz de eksik olur. <strong>İşletme doluluk oranı, müşteri talep tahmini, gerçek ciro veya personel verimliliği puanı değildir.</strong> İptal/gelmedi kayıtları hizmet ve saat sıralamasına alınmaz.</p>'+
 '<div class="insights-filter"><div><label for="insightsFrom">Başlangıç tarihi</label><input id="insightsFrom" type="date"></div><div><label for="insightsTo">Bitiş tarihi</label><input id="insightsTo" type="date"></div><button type="button" id="insights7">Son 7 gün</button><button type="button" id="insights30">Son 30 gün</button><button type="button" id="insightsCSV">CSV raporu indir</button></div>'+
 '<div id="insightsStats" class="insights-stats"></div>'+
 '<div class="insights-grid"><div class="insights-card"><div class="insights-title"><h3>Hizmet tercihleri</h3><small>Randevu adedi</small></div><div id="insightsServices"></div></div><div class="insights-card"><div class="insights-title"><h3>Günün hareketli saatleri</h3><small>Başlangıç saatine göre</small></div><div id="insightsHours"></div></div></div>'+
 '<div class="insights-grid"><div class="insights-card"><div class="insights-title"><h3>Usta iş dağılımı</h3><small>Atanmış randevu adedi</small></div><div id="insightsWorkers"></div></div><div class="insights-card"><div class="insights-title"><h3>Haftalık görünüm</h3><small>Randevu adedi</small></div><div id="insightsWeekdays"></div></div></div>'+
 '<div class="insights-card insights-spaced"><h3>Veriye dayalı gözlemler</h3><div id="insightsNotes"></div></div><p id="insightsFeedback" role="status"></p>';
 document.querySelector("main").append(page);
 navLabels.insights="Performans Analizi";
 const dateOk=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+"T00:00:00Z"));
 function setRange(days){
  const end=today(),start=new Date(end+"T00:00:00Z");start.setUTCDate(start.getUTCDate()-(days-1));
  $("insightsFrom").value=start.toISOString().slice(0,10);$("insightsTo").value=end;draw();
 }
 const weekdays=["Pazar","Pazartesi","Salı","Çarşamba","Perşembe","Cuma","Cumartesi"];
 const periods=()=>{
  const from=$("insightsFrom").value,to=$("insightsTo").value;
  const jobs=db.jobs.filter(j=>j.date&&j.date.slice(0,10)>=from&&j.date.slice(0,10)<=to);
  const performed=jobs.filter(eligible);
  const paid=db.jobs.filter(j=>["paid","refunded"].includes(j.status)&&localDay(j.paidAt)>=from&&localDay(j.paidAt)<=to);
  const refunds=db.jobs.filter(j=>j.status==="refunded"&&localDay(j.refundedAt)>=from&&localDay(j.refundedAt)<=to);
  return {jobs,performed,paid,refunds};
 };
 const countBy=(list,key)=>{const count=new Map();for(const j of list){const k=key(j);count.set(k,(count.get(k)||0)+1);}return [...count].sort((a,b)=>b[1]-a[1]);};
 function bars(target,groups){
  const root=$(target);root.replaceChildren();
  if(!groups.length){root.append(mk("p","Seçili dönemde yeterli kayıt yok.","insights-empty"));return;}
  const max=Math.max(1,...groups.map(x=>x[1]));
  groups.slice(0,12).forEach(([label,count])=>{
   const line=mk("div",undefined,"insights-bar-row");
   line.append(mk("span",label,"insights-bar-label"));
   const track=mk("div",undefined,"insights-track"),fill=mk("div",undefined,"insights-fill");
   fill.style.width=100*count/max+"%";track.append(fill);line.append(track,mk("strong",count));root.append(line);
  });
 }
 const metric=(label,value,note)=>{const card=mk("div",undefined,"insights-stat");card.append(mk("span",label),mk("strong",value),mk("small",note));return card;};
 function draw(){
  const from=$("insightsFrom").value,to=$("insightsTo").value;
  if(!dateOk(from)||!dateOk(to)||from>to){$("insightsFeedback").textContent="Geçerli bir başlangıç ve bitiş tarihi seçin.";return;}
  $("insightsFeedback").textContent="";
  const {jobs,performed,paid,refunds}=periods(),completed=jobs.filter(j=>["finished","paid","refunded"].includes(j.status));
  const collected=paid.reduce((sum,j)=>sum+Number(j.total??j.price??0),0)-refunds.reduce((sum,j)=>sum+Number(j.total??j.price??0),0);
  const appointments=jobs.length,missed=jobs.filter(j=>["cancelled","noshow"].includes(j.status)).length;
  const stats=$("insightsStats");stats.replaceChildren();
  stats.append(
   metric("Kayıtlı randevu",appointments,"Seçilen günlerde"),
   metric("İptal / gelmedi",missed,"Adet · toplam kayıt"),
   metric("Bitmiş işlem",completed.length,"Tahsil edilen dahil"),
   metric("Net demo tahsilat",money(collected),"Ödeme tarihine göre"),
   metric("Hizmet kalemi",new Set(performed.map(j=>j.serviceName||String(j.service))).size,"Kaydedilen farklı hizmet")
  );
  const services=countBy(performed,j=>j.serviceName||db.services.find(s=>s.id===j.service)?.name||"Hizmet");
  const hours=countBy(performed,j=>{const t=(j.date||"").slice(11,13);return /^\d\d$/.test(t)?t+":00–"+t+":59":"Saat bilinmiyor";}).sort((a,b)=>a[0].localeCompare(b[0]));
  const workers=countBy(performed,j=>db.staff.find(s=>s.id===j.worker)?.name||"Tanımsız usta");
  const days=countBy(performed,j=>{const date=new Date(j.date.slice(0,10)+"T00:00:00Z");return weekdays[date.getUTCDay()]||"Gün bilinmiyor";});
  bars("insightsServices",services);
  bars("insightsHours",hours);
  bars("insightsWorkers",workers);
  bars("insightsWeekdays",days);
  const notes=$("insightsNotes");notes.replaceChildren();
  if(!performed.length){notes.append(mk("p","Yorum oluşturmak için seçili dönemde iptal edilmemiş randevu kaydı olmalı.","insights-empty"));return;}
  function note(title,description){const r=mk("article",undefined,"insights-note");r.append(mk("strong",title),mk("p",description));notes.append(r);}
  if(services.length)note("Öne çıkan hizmet",services[0][0]+", seçilen dönemde "+services[0][1]+" kayıtla en sık tercih edilmiş görünüyor.");
  if(hours.length){const top=hours.slice().sort((a,b)=>b[1]-a[1])[0];note("En çok kayıt alınan saat",top[0]+" aralığında "+top[1]+" randevu başlangıcı kayıtlı. Bu, gerçek kapasite doluluğu anlamına gelmez.");}
  if(workers.length)note("İş dağılımı",workers[0][0]+" için "+workers[0][1]+" randevu kayıtlı. Atanmış iş adedi tek başına ustanın verimliliğini ölçmez.");
  if(appointments)note("İptal / gelmedi durumu",appointments+" kayıt içinde "+missed+" iptal veya gelmedi olarak işaretlenmiş. Kayıtların tamamı gerçek müşteri trafiğini temsil etmeyebilir.");
 }
 function download(name,text){
  const url=URL.createObjectURL(new Blob([text],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
 }
 $("insightsCSV").onclick=()=>{
  const from=$("insightsFrom").value,to=$("insightsTo").value;
  if(!dateOk(from)||!dateOk(to)||from>to)return;
  const rows=[["Tarih","Saat","Hizmet","Usta","Durum","Fiyat","Tahsilat durumu"],
   ...periods().jobs.map(j=>[j.date.slice(0,10),j.date.slice(11,16),j.serviceName||"",db.staff.find(s=>s.id===j.worker)?.name||"",j.status,j.price,j.status==="paid"?"Tahsil":j.status==="refunded"?"İade":"Diğer"])];
  const csv=x=>{const s=String(x??"");return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
  download("nevista-analiz-"+from+"-"+to+".csv","\ufeff"+rows.map(r=>r.map(csv).join(";")).join("\r\n"));
  $("insightsFeedback").textContent="Seçilen dönem CSV raporu indirildi.";
 };
 $("insights7").onclick=()=>setRange(7);$("insights30").onclick=()=>setRange(30);
 $("insightsFrom").onchange=draw;$("insightsTo").onchange=draw;
 const oldRender=render;render=function(){oldRender();draw();};
 setRange(30);
})();