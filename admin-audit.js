"use strict";
/* NEVISTA Yerel Islem Gecmisi.
   Yalnizca ayni tarayicidaki demo degisikliklerini kaydeder; yetkili kimlik
   dogrulama, degistirilemez denetim izi veya merkezi olay sunucusu DEGILDIR. */
(() => {
 const $=id=>document.getElementById(id);
 const escape=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const labels={booked:"Randevulu",arrived:"Salona geldi",active:"İşlem başladı",finished:"İşlem tamamlandı",paid:"Tahsil edildi",refunded:"İade edildi",cancelled:"İptal edildi",noshow:"Gelmedi"};
 const currentDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const dateOf=iso=>iso?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso)):"";
 const formatDate=iso=>iso?new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",dateStyle:"medium",timeStyle:"short"}).format(new Date(iso)):"";
 const maxHistory=2000;
 db.auditLog??=[];
 const snapshot=()=>{
  const jobs=new Map(db.jobs.map(j=>[String(j.id),{status:j.status,date:j.date,worker:j.worker,chair:j.chair,total:j.total,method:j.method,cancelReason:j.cancelReason,refundReason:j.refundReason}]));
  const waiting=new Map((db.waitlist||[]).map(w=>[String(w.id),{status:w.status,jobId:w.jobId}]));
  return {jobs,waiting,expenses:(db.expenses||[]).length};
 };
 let prior=snapshot(),previousDb=db;
 const add=(events,action,details,recordId="",customer="")=>events.push({id:(crypto.randomUUID?.()||Date.now()+"-"+Math.random().toString(36).slice(2)),at:new Date().toISOString(),action,details:String(details).slice(0,300),recordId:String(recordId),customer:String(customer).slice(0,100),source:"Bu cihaz"});
 const originalSave=save;
 save=function(){
  if(loadError)return originalSave();
  if(db!==previousDb){previousDb=db;prior=snapshot();}
  if(simulation){prior=snapshot();return originalSave();}
  const current=snapshot(),events=[];
  for(const job of db.jobs){
   const old=prior.jobs.get(String(job.id));
   if(!old){add(events,"Randevu açıldı",(job.serviceName||"Hizmet")+" · "+(job.date||"")+" · Koltuk "+(Number(job.chair)+1),"#"+job.id,job.name);continue;}
   if(old.status!==job.status){
    let detail=(labels[old.status]||old.status)+" → "+(labels[job.status]||job.status);
    if(job.status==="cancelled"&&job.cancelReason)detail+=" · Neden: "+job.cancelReason;
    if(job.status==="refunded"&&job.refundReason)detail+=" · Neden: "+job.refundReason;
    if(job.status==="paid")detail+=" · "+(job.method||"Yöntem belirtilmedi")+" · ₺"+Number(job.total??job.price).toLocaleString("tr-TR");
    add(events,"Durum değişti",detail,"#"+job.id,job.name);
   }
   if(old.date!==job.date||old.worker!==job.worker||old.chair!==job.chair){
    add(events,"Randevu düzenlendi",(old.date||"")+" → "+(job.date||"")+" · Koltuk "+(Number(old.chair)+1)+" → "+(Number(job.chair)+1),"#"+job.id,job.name);
   }
  }
  for(const item of db.waitlist||[]){
   const old=prior.waiting.get(String(item.id));
   if(!old){add(events,"Bekleme talebi","Bekleme listesine eklendi",item.id,item.name);continue;}
   if(old.status!==item.status){
    add(events,"Bekleme durumu",(old.status||"")+" → "+(item.status||"")+(item.jobId?" · Randevu #"+item.jobId:""),item.id,item.name);
   }
  }
  if((db.expenses||[]).length>prior.expenses){
   for(const expense of db.expenses.slice(prior.expenses))add(events,"Gider kaydedildi",(expense.name||"Gider")+" · ₺"+Number(expense.amount||0).toLocaleString("tr-TR"),expense.id||"");
  }
  if(events.length){
   db.auditLog??=[];
   db.auditLog.push(...events);
   if(db.auditLog.length>maxHistory)db.auditLog.splice(0,db.auditLog.length-maxHistory);
  }
  prior=current;
  return originalSave();
 };
 const menu=document.createElement("button");menu.id="n-audit";menu.innerHTML='<span aria-hidden="true">◷</span><span>İşlem Geçmişi</span>';menu.onclick=()=>tab("audit");
 const target=$("n-daydesk")||$("n-reports");if(target)target.after(menu);else document.querySelector("nav").append(menu);
 const section=document.createElement("section");section.id="audit";
 section.innerHTML='<div class="audit-head"><div><div class="eyebrow">NEVISTA / SALON OPERASYONU</div><h2>İşlem Geçmişi.</h2><p>Randevu ve bekleme listesindeki değişiklikleri kronolojik izleyin.</p></div><span class="audit-demo">YEREL DEMO</span></div>'+
 '<p class="audit-warning">Bu geçmiş yalnızca bu tarayıcıda, özellik açıldıktan sonra yapılan işlemleri kapsar. Önceki kayıtların geçmişi geriye dönük oluşturulmaz. Gerçek personel kimliği doğrulanmadığı için işlemi kimin yaptığı tespit edilemez; kayıtlar cihaz sahibi tarafından değiştirilebilir veya silinebilir.</p>'+
 '<div class="audit-controls"><div><label for="auditDay">Tarih</label><input type="date" id="auditDay"></div><div><label for="auditType">İşlem</label><select id="auditType"><option value="all">Tüm işlemler</option><option value="Randevu açıldı">Yeni randevu</option><option value="Durum değişti">Durum değişikliği</option><option value="Randevu düzenlendi">Randevu düzenleme</option><option value="Bekleme talebi">Bekleme talebi</option><option value="Bekleme durumu">Bekleme değişikliği</option><option value="Gider kaydedildi">Gider</option></select></div><div><label for="auditSearch">Ara</label><input id="auditSearch" type="search" placeholder="Müşteri, işlem no, açıklama"></div></div>'+
 '<div class="audit-actions"><button id="auditToday" type="button">Bugün</button><button id="auditAllDays" type="button">Tüm tarihler</button><button id="auditCsv" type="button">CSV dışa aktar</button></div>'+
 '<p id="auditCount" class="audit-count"></p><div id="auditEvents" class="audit-list" aria-live="polite"></div><p id="auditFeedback" role="status"></p>';
 document.querySelector("main").append(section);
 navLabels.audit="İşlem Geçmişi";
 $("auditDay").value=currentDay();
 function filtered(){
  const day=$("auditDay").value,type=$("auditType").value,search=$("auditSearch").value.trim().toLocaleLowerCase("tr");
  return (db.auditLog||[]).filter(e=>(!day||dateOf(e.at)===day)&&(type==="all"||e.action===type)&&(!search||[e.customer,e.recordId,e.action,e.details].join(" ").toLocaleLowerCase("tr").includes(search))).slice().reverse();
 }
 function paint(){
  const entries=filtered();
  $("auditCount").textContent=entries.length+" olay görüntüleniyor · Toplam "+(db.auditLog||[]).length+" yerel kayıt";
  const root=$("auditEvents");root.replaceChildren();
  if(!entries.length){const p=document.createElement("p");p.className="audit-empty";p.textContent="Seçili filtrelerde işlem bulunamadı.";root.append(p);return;}
  for(const entry of entries){
   const row=document.createElement("article");row.className="audit-row";
   const timestamp=document.createElement("div");timestamp.className="audit-time";timestamp.textContent=formatDate(entry.at);
   const content=document.createElement("div");content.className="audit-content";
   const title=document.createElement("strong");title.textContent=entry.action||"İşlem";
   const detail=document.createElement("p");detail.textContent=entry.details||"";
   const meta=document.createElement("small");meta.textContent=[entry.recordId,entry.customer].filter(Boolean).join(" · ");
   content.append(title,detail,meta);row.append(timestamp,content);root.append(row);
  }
 }
 $("auditDay").addEventListener("change",paint);
 $("auditType").addEventListener("change",paint);
 $("auditSearch").addEventListener("input",paint);
 $("auditToday").onclick=()=>{$("auditDay").value=currentDay();paint();};
 $("auditAllDays").onclick=()=>{$("auditDay").value="";paint();};
 const cell=v=>{const s=String(v??"");return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
 $("auditCsv").onclick=()=>{
  const rows=[["Zaman","İşlem","Kayıt","Müşteri","Açıklama"],...filtered().map(e=>[e.at,e.action,e.recordId,e.customer,e.details])];
  const url=URL.createObjectURL(new Blob(["\ufeff"+rows.map(x=>x.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="nevista-islem-gecmisi-"+currentDay()+".csv";document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1200);
  $("auditFeedback").textContent="Filtrelenmiş işlem geçmişi indirildi. Müşteri verilerini güvenli saklayın.";
 };
 const previousRender=render;
 render=function(){previousRender();paint();};
 paint();
})();