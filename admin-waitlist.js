"use strict";
/* NEVISTA Bekleme Listesi — yalnizca bu tarayicidaki yerel demo verileri.
   Otomatik WhatsApp mesajı, gerçek zamanli ortak takvim veya sunucu yoktur. */
(() => {
 const $=id=>document.getElementById(id);
 const nowTR=()=>{const a=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date()).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));return {date:a.year+"-"+a.month+"-"+a.day,minutes:Number(a.hour)*60+Number(a.minute)};};
 const dateToUTC=date=>new Date(date+"T00:00:00Z");
 const iso=d=>d.toISOString().slice(0,10);
 const hm=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
 const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
 const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 db.waitlist??=[];
 const nav=document.createElement("button");nav.id="n-waitlist";nav.innerHTML='<span aria-hidden="true">⌛</span><span>Bekleme Listesi</span>';nav.onclick=()=>tab("waitlist");
 const place=$("n-intake")||$("n-reception");if(place)place.after(nav);else document.querySelector("nav").append(nav);
 const section=document.createElement("section");section.id="waitlist";
 section.innerHTML='<div class="wl-heading"><div><div class="eyebrow">NEVISTA / RESEPSİYON</div><h2>Akıllı Bekleme Listesi.</h2><p>Müsait saat bulunmayan müşterileri kaydedin, boşlukları kontrol edin ve uygun randevuya dönüştürün.</p></div><span class="wl-demo">YEREL DEMO</span></div>'+
 '<p class="wl-privacy">Kayıtlar bu tarayıcıda saklanır ve sunucuya aktarılmaz. Otomatik bildirim veya gerçek ortak takvim değildir; resepsiyonun müşteriyle ayrıca iletişime geçmesi gerekir. Gerçek müşteri verileri yerine test verileri kullanın.</p>'+
 '<div class="wl-layout"><form id="wlForm" class="wl-panel"><h3>01 / Bekleme talebi</h3><label for="wlName">Müşteri adı</label><input id="wlName" maxlength="80" required autocomplete="off"><label for="wlPhone">Telefon</label><input id="wlPhone" maxlength="20" type="tel" required autocomplete="off"><label for="wlService">Hizmet</label><select id="wlService" required></select><label for="wlWorker">Usta tercihi</label><select id="wlWorker" required></select><label for="wlDate">İstenen günden itibaren</label><input id="wlDate" type="date" required><label for="wlNote">Resepsiyon notu</label><textarea id="wlNote" maxlength="240" rows="3" placeholder="Örn. öğleden sonra tercih ediyor"></textarea><button class="primary" type="submit">Bekleme listesine ekle</button></form>'+
 '<div class="wl-panel"><h3>02 / Bekleyenler</h3><div class="wl-toolbar"><label for="wlFilter">Gösterim</label><select id="wlFilter"><option value="waiting">Sırada bekleyenler</option><option value="all">Tüm geçmiş</option></select></div><div id="wlCount" class="wl-count"></div><div id="wlList"></div></div></div>'+
 '<p id="wlMessage" role="status" aria-live="polite"></p>';
 document.querySelector("main").append(section);
 navLabels.waitlist="Bekleme Listesi";
 $("wlDate").value=nowTR().date;
 const report=s=>$("wlMessage").textContent=s;
 function catalog(){
  const oldService=$("wlService").value,oldWorker=$("wlWorker").value;
  $("wlService").innerHTML='<option value="">Hizmet seçin</option>'+db.services.filter(s=>s.active).map(s=>'<option value="'+s.id+'">'+escape(s.name)+" · "+Number(s.duration)+" dk</option>").join("");
  $("wlWorker").innerHTML='<option value="any">Fark etmez</option>'+db.staff.filter(s=>s.active&&s.id>=0&&s.id<7).map(s=>'<option value="'+s.id+'">'+escape(s.name)+'</option>').join("");
  if([...$("wlService").options].some(o=>o.value===oldService))$("wlService").value=oldService;
  if([...$("wlWorker").options].some(o=>o.value===oldWorker))$("wlWorker").value=oldWorker;
 }
 function safeCandidates(item){
  const service=db.services.find(s=>s.id===item.serviceId);
  if(!service?.active)return [];
  const workers=db.staff.filter(s=>s.active&&s.id>=0&&s.id<7&&(item.worker==="any"||String(s.id)===String(item.worker)));
  const salon=db.salon||defaultSalon(),open=minutes(salon.open),close=minutes(salon.close);
  const current=nowTR(),start=item.fromDate>current.date?item.fromDate:current.date;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||!Number.isFinite(open)||!Number.isFinite(close)||open>=close)return [];
  const found=[];
  for(let offset=0;offset<14&&found.length<8;offset++){
   const d=dateToUTC(start);d.setUTCDate(d.getUTCDate()+offset);const day=iso(d);
   if((salon.closedDays||[]).includes(d.getUTCDay()))continue;
   for(let t=open;t+Number(service.duration)<=close&&found.length<8;t+=30){
    if(day===current.date&&t<current.minutes+30)continue;
    for(const worker of workers){
     const dateTime=day+"T"+hm(t);
     try{validSlot(worker.id,dateTime,Number(service.duration),undefined,worker.id);
      found.push({dateTime,workerId:worker.id,label:day+" · "+hm(t)+" · "+worker.name});break;
     }catch(_){}
    }
   }
  }
  return found;
 }
 function addEl(parent,tag,content,klass){
  const el=document.createElement(tag);if(klass)el.className=klass;el.textContent=content;parent.append(el);return el;
 }
 function draw(){
  const list=$("wlList");list.replaceChildren();
  const items=(db.waitlist||[]).filter(x=>$("wlFilter").value==="all"||x.status==="waiting").slice().sort((a,b)=>(a.createdAt||"").localeCompare(b.createdAt||""));
  $("wlCount").textContent=items.length+" talep";
  if(!items.length){addEl(list,"p","Bu filtrede bekleme talebi yok.","wl-empty");return;}
  for(const item of items){
   const card=addEl(list,"article","","wl-card");
   const title=addEl(card,"strong",item.name||"Müşteri","wl-title");
   const service=db.services.find(s=>s.id===item.serviceId);
   addEl(card,"p",(service?.name||"Artık mevcut olmayan hizmet")+" · "+item.fromDate+" sonrası","wl-details");
   addEl(card,"small",(item.phone||"Telefon yok")+(item.note?" · "+item.note:""),"wl-details");
   addEl(card,"span",item.status==="waiting"?"Bekliyor":item.status==="booked"?"Randevuya dönüştürüldü":"İptal edildi","wl-status");
   if(item.status!=="waiting")continue;
   const actions=addEl(card,"div","","wl-actions");
   const search=addEl(actions,"button","Müsait saatleri bul");search.type="button";
   const remove=addEl(actions,"button","Listeden çıkar");remove.type="button";
   const results=addEl(card,"div","","wl-results");
   remove.onclick=()=>{
    if(!confirm(item.name+" bekleme listesinden çıkarılsın mı?"))return;
    item.status="cancelled";item.closedAt=new Date().toISOString();save();report("Talep listeden çıkarıldı.");
   };
   search.onclick=()=>{
    results.replaceChildren();
    const times=safeCandidates(item);
    if(!times.length){addEl(results,"p","Önümüzdeki 14 günde uygun saat bulunamadı. Tercihi değiştirin veya başka gün deneyin.","wl-empty");return;}
    addEl(results,"p","Uygun saatler (salon takvimi bu cihazda değişebilir):","wl-results-heading");
    for(const slot of times){
     const button=addEl(results,"button",slot.label,"wl-slot");button.type="button";
     button.onclick=()=>{
      const current=db.waitlist.find(x=>x.id===item.id);
      if(!current||current.status!=="waiting")return report("Talep artık aktif değil.");
      const svc=db.services.find(s=>s.id===current.serviceId),worker=db.staff[slot.workerId];
      if(!svc?.active||!worker?.active)return report("Hizmet veya usta artık aktif değil.");
      if(!confirm(current.name+" için "+slot.label+" saatine "+svc.name+" randevusu oluşturulsun mu?"))return;
      try{
       validSlot(worker.id,slot.dateTime,Number(svc.duration),undefined,worker.id);
       const job=createJob(current.name,current.phone,svc.id,worker.id,slot.dateTime,false);
       if(loadError)return report("Kayıt hatası: "+loadError);
       current.status="booked";current.jobId=job.id;current.closedAt=new Date().toISOString();save();
       report("Randevu #"+job.id+" oluşturuldu. Müşteriye ayrıca haber vermelisiniz.");
      }catch(e){report("Saat artık uygun değil: "+e.message);}
     };
    }
   };
  }
 }
 $("wlForm").onsubmit=e=>{
  e.preventDefault();
  const name=$("wlName").value.trim(),phone=$("wlPhone").value.replace(/\s/g,""),service=$("wlService").value,worker=$("wlWorker").value,fromDate=$("wlDate").value,note=$("wlNote").value.trim();
  if(loadError)return report(loadError);
  if(name.length<2)return report("Müşteri adı en az 2 karakter olmalı.");
  if(!/^(?:\+?90|0)?5\d{9}$/.test(phone.replace(/[-()]/g,"")))return report("Geçerli Türkiye cep telefonu girin.");
  if(!service||!worker)return report("Hizmet ve usta tercihini seçin.");
  if(!db.services.some(s=>s.active&&String(s.id)===service))return report("Geçerli hizmet seçin.");
  if(worker!=="any"&&!db.staff.some(s=>s.active&&String(s.id)===worker))return report("Geçerli usta seçin.");
  if(!/^\d{4}-\d\d-\d\d$/.test(fromDate)||fromDate<nowTR().date)return report("Bugün veya sonraki bir tarihi seçin.");
  if(db.waitlist.filter(x=>x.status==="waiting").length>=100)return report("Bekleme listesi 100 aktif taleple sınırlandırıldı.");
  db.waitlist.push({id:uid(),name,phone,serviceId:Number(service),worker,fromDate,note,status:"waiting",createdAt:new Date().toISOString()});
  save();$("wlForm").reset();$("wlDate").value=nowTR().date;report("Talep bekleme listesine eklendi.");
 };
 $("wlFilter").onchange=draw;
 const prior=render;
 render=function(){prior();catalog();draw();};
 catalog();draw();
})();