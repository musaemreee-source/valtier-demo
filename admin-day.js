"use strict";
/* NEVISTA GUNLUK AKIS: only local demo records; not multi-device synchronization. */
(() => {
 const $=id=>document.getElementById(id);
 const nowDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const dateKey=iso=>iso?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(iso)):"";
 const moneyDay=n=>new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0}).format(Number(n)||0);
 const statusLabel={booked:"Randevulu",arrived:"Salonda",active:"İşlemde",finished:"Kasada",paid:"Ödendi",cancelled:"İptal",noshow:"Gelmedi",refunded:"İade"};
 const nav=document.createElement("button");nav.id="n-daydesk";nav.innerHTML='<span aria-hidden="true">▦</span><span>Günlük Akış</span>';
 nav.onclick=()=>tab("daydesk");
 const before=$("n-reports");if(before)before.before(nav);else document.querySelector("nav").append(nav);
 const section=document.createElement("section");section.id="daydesk";section.setAttribute("aria-labelledby","daydeskTitle");
 section.innerHTML='<div class="daydesk-intro"><div><p class="daydesk-eyebrow">NEVISTA / GÜNLÜK OPERASYON</p><h2 id="daydeskTitle">Günün akışı.</h2><p>Resepsiyon, berber ve kasa için tek günlük görünüm.</p></div><span class="daydesk-local">Bu cihazdaki demo kayıtları</span></div>'+
 '<div class="daydesk-controls"><div><label for="daydeskDate">Gün</label><input type="date" id="daydeskDate"></div><div><label for="daydeskStatus">Durum</label><select id="daydeskStatus"><option value="all">Tüm durumlar</option>'+Object.entries(statusLabel).map(([id,t])=>'<option value="'+id+'">'+t+'</option>').join("")+'</select></div><div class="daydesk-search"><label for="daydeskSearch">Müşteri veya hizmet ara</label><input type="search" id="daydeskSearch" placeholder="Ad, telefon veya hizmet" autocomplete="off"></div></div>'+
 '<div class="daydesk-stats" id="daydeskStats" aria-live="polite"></div>'+
 '<div class="daydesk-actions"><button type="button" id="daydeskToday">Bugüne dön</button><button type="button" id="daydeskCsv">CSV indir</button><button type="button" id="daydeskPrint">Günlük listeyi yazdır</button><button type="button" id="daydeskNew" class="primary">+ Yeni randevu</button></div>'+
 '<p class="daydesk-note">Bu ekran yalnızca bu tarayıcıdaki yönetim kayıtlarını gösterir. Müşteri sitesinden gelen WhatsApp talepleri otomatik aktarılmaz. Günlük rakamlar mali rapor değildir.</p>'+
 '<div id="daydeskResults" class="daydesk-results" aria-live="polite"></div><p id="daydeskNotice" role="status"></p>';
 document.querySelector("main").append(section);
 navLabels.daydesk="Günlük Akış";
 $("daydeskDate").value=nowDay();
 const prettyDay=s=>!s?"Tarih seçilmedi":new Intl.DateTimeFormat("tr-TR",{day:"numeric",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(s+"T12:00:00Z"));
 const dateRows=()=>db.jobs.filter(j=>(j.date||"").slice(0,10)===$("daydeskDate").value).sort((a,b)=>(a.date||"").localeCompare(b.date||"")||Number(a.id)-Number(b.id));
 const filtered=()=>{const status=$("daydeskStatus").value,term=$("daydeskSearch").value.trim().toLocaleLowerCase("tr-TR");return dateRows().filter(j=>(status==="all"||j.status===status)&&(!term||[j.name,j.phone,j.serviceName,db.staff[j.worker]?.name].join(" ").toLocaleLowerCase("tr-TR").includes(term)));};
 function stat(label,value){return '<div class="daydesk-stat"><span>'+label+'</span><strong>'+value+'</strong></div>';}
 function button(label,action,id){const b=document.createElement("button");b.type="button";b.textContent=label;b.dataset.action=action;b.dataset.id=String(id);return b;}
 function renderDay(){
  const all=dateRows(),rows=filtered(),container=$("daydeskResults");
  const count=status=>all.filter(j=>j.status===status).length;
  const selectedDate=$("daydeskDate").value;
  const income=db.jobs.filter(j=>(j.status==="paid"||j.status==="refunded")&&j.paidAt&&dateKey(j.paidAt)===selectedDate).reduce((n,j)=>n+Number(j.total??j.price??0),0);
  const refunds=db.jobs.filter(j=>j.status==="refunded"&&j.refundedAt&&dateKey(j.refundedAt)===selectedDate).reduce((n,j)=>n+Number(j.total??j.price??0),0);
  $("daydeskStats").innerHTML=stat("Günlük kayıt",all.length)+stat("Randevulu",count("booked"))+stat("Salonda / işlemde",count("arrived")+count("active"))+stat("Kasada",count("finished"))+stat("Net günlük demo tahsilat",moneyDay(income-refunds));
  container.replaceChildren();
  const heading=document.createElement("h3");heading.textContent=prettyDay($("daydeskDate").value)+" · "+rows.length+" kayıt";container.append(heading);
  if(!rows.length){const p=document.createElement("p");p.className="daydesk-empty";p.textContent=all.length?"Filtreye uygun randevu bulunamadı.":"Bu gün için kayıt yok.";container.append(p);return;}
  for(const j of rows){
   const card=document.createElement("article");card.className="daydesk-item";
   const hour=document.createElement("div");hour.className="daydesk-time";hour.textContent=(j.date||"").slice(11,16)||"—";
   const content=document.createElement("div");content.className="daydesk-item-body";
   const title=document.createElement("strong");title.textContent=j.name||"Müşteri";
   const info=document.createElement("p");info.textContent=[j.serviceName||db.services[j.service]?.name||"Hizmet",db.staff[j.worker]?.name||"Usta belirtilmedi",j.chair==null?"":(Number(j.chair)+1)+". koltuk"].filter(Boolean).join(" · ");
   const amount=document.createElement("small");amount.textContent=(j.phone?j.phone+" · ":"")+moneyDay(j.price)+" · "+Number(j.duration||0)+" dk";
   content.append(title,info,amount);
   const right=document.createElement("div");right.className="daydesk-item-right";
   const chip=document.createElement("span");chip.className="daydesk-chip";chip.textContent=statusLabel[j.status]||"Diğer";
   const actions=document.createElement("div");actions.className="daydesk-item-actions";
   if(j.status==="booked")actions.append(button("Müşteri geldi","arrive",j.id),button("Düzenle","edit",j.id));
   if(j.status==="arrived")actions.append(button("Başlat","start",j.id),button("Düzenle","edit",j.id));
   if(j.status==="active")actions.append(button("Tamamla","finish",j.id));
   if(j.status==="finished")actions.append(button("Tahsilat","pay",j.id));
   right.append(chip,actions);card.append(hour,content,right);container.append(card);
  }
 }
 const beforeRender=render;
 render=function(){beforeRender();renderDay();};
 for(const id of ["daydeskDate","daydeskStatus","daydeskSearch"])$(id).addEventListener(id==="daydeskSearch"?"input":"change",renderDay);
 $("daydeskToday").onclick=()=>{$("daydeskDate").value=nowDay();$("daydeskStatus").value="all";$("daydeskSearch").value="";renderDay();};
 $("daydeskNew").onclick=()=>tab("booking");
 $("daydeskResults").addEventListener("click",e=>{
  const b=e.target.closest("button[data-action]");if(!b)return;const id=Number(b.dataset.id);
  if(!db.jobs.some(j=>j.id===id))return;
  if(b.dataset.action==="arrive")change(id,"arrived");
  if(b.dataset.action==="start")change(id,"active");
  if(b.dataset.action==="finish")change(id,"finished");
  if(b.dataset.action==="edit")reschedule(id);
  if(b.dataset.action==="pay")pay(id);
 });
 const csvCell=x=>{const v=String(x??"");return '"'+(/^\s*[=+@-]/.test(v)?"'":"")+v.replaceAll('"','""')+'"';};
 $("daydeskCsv").onclick=()=>{
  const rows=[["Saat","Müşteri","Telefon","Hizmet","Usta","Koltuk","Süre (dk)","Durum","Tutar (TL)"],...filtered().map(j=>[(j.date||"").slice(11,16),j.name,j.phone,j.serviceName||db.services[j.service]?.name,db.staff[j.worker]?.name,j.chair==null?"":Number(j.chair)+1,j.duration,statusLabel[j.status]||j.status,j.total??j.price])];
  const blob=new Blob(["\ufeff"+rows.map(row=>row.map(csvCell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download="nevista-gunluk-"+$("daydeskDate").value+".csv";document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);$("daydeskNotice").textContent="Filtrelenmiş liste CSV olarak indirildi.";
 };
 const resetPrint=()=>{document.body.classList.remove("daydesk-printing");applySalonBrand();};
 $("daydeskPrint").onclick=()=>{
  document.body.classList.add("daydesk-printing");
  document.title="NEVISTA · "+prettyDay($("daydeskDate").value)+" · Günlük randevular";
  window.print();setTimeout(resetPrint,500);
 };
 window.addEventListener("afterprint",resetPrint);
 renderDay();
})();