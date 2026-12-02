"use strict";
/* NEVISTA 7 koltuk planı. Yerel yönetim demosundaki db.jobs verisini kullanır.
   Bu ekran canlı, cihazlar arası senkronize bir rezervasyon sistemi DEĞİLDİR. */
(() => {
 const el=id=>document.getElementById(id);
 const SLOT_MINUTES=30,CHAIRS=7;
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const min=time=>Number(time.slice(0,2))*60+Number(time.slice(3,5));
 const nowMinutes=()=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());return Number(parts.find(x=>x.type==="hour").value)*60+Number(parts.find(x=>x.type==="minute").value);};
 const hm=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
 const activeJob=j=>!["cancelled","noshow"].includes(j.status);
 function overlaps(j,day,at,chair){
  if(!activeJob(j)||Number(j.chair)!==chair||(j.date||"").slice(0,10)!==day)return false;
  const start=min((j.date||"").slice(11,16)),end=start+Number(j.duration||30);
  return at<end&&at+SLOT_MINUTES>start;
 }
 const tabButton=document.createElement("button");
 tabButton.id="n-seatplan";
 tabButton.innerHTML='<span aria-hidden="true">▦</span><span>7 Koltuk Planı</span>';
 tabButton.onclick=()=>tab("seatplan");
 const before=el("n-daydesk")||el("n-reports");
 if(before)before.before(tabButton);else document.querySelector("nav").append(tabButton);
 const section=document.createElement("section");
 section.id="seatplan";
 section.innerHTML='<div class="seatplan-head"><div><div class="eyebrow">NEVISTA / 7 KOLTUK</div><h2>Salon zaman çizelgesi.</h2><p>Randevuları 30 dakikalık aralıklarla görün, müsait saate dokunarak yeni kayıt açın.</p></div><span class="seatplan-demo">YEREL DEMO</span></div>'+
 '<div class="seatplan-controls"><div><label for="seatplanDate">Plan günü</label><input id="seatplanDate" type="date"></div><button type="button" id="seatplanToday">Bugüne dön</button><button type="button" id="seatplanBooking" class="primary">+ Yeni randevu</button></div>'+
 '<div class="seatplan-legend"><span><i class="sp-free"></i> Uygun</span><span><i class="sp-reserved"></i> Randevu</span><span><i class="sp-present"></i> Salonda / işlemde</span><span><i class="sp-done"></i> Tamamlandı</span><span><i class="sp-off"></i> Kapalı / pasif</span></div>'+
 '<p class="seatplan-notice">Kaynak: yalnızca bu cihazdaki NEVISTA yönetim demo kayıtları. WhatsApp müşteri talepleri otomatik gelmez. Çizelge gerçek zamanlı ortak takvim değildir.</p>'+
 '<div id="seatplanSummary" class="seatplan-summary" aria-live="polite"></div>'+
 '<div class="seatplan-scroll" tabindex="0" aria-label="Yedi koltuklu randevu çizelgesi; yatay kaydırılabilir"><div id="seatplanGrid" class="seatplan-grid"></div></div>'+
 '<p id="seatplanMessage" role="status" aria-live="polite"></p>';
 document.querySelector("main").append(section);
 navLabels.seatplan="7 Koltuk Planı";
 const dateInput=el("seatplanDate");
 dateInput.value=today();
 const toDate=s=>new Date(s+"T00:00:00Z");
 function paint(){
  const day=dateInput.value,info=el("seatplanSummary"),grid=el("seatplanGrid");
  const currentDay=today(),currentMinute=nowMinutes();
  const salon=db.salon||defaultSalon(),opened=min(salon.open||"10:00"),closed=min(salon.close||"20:00");
  const weekday=toDate(day).getUTCDay(),holiday=(salon.closedDays||[]).includes(weekday);
  const rows=db.jobs.filter(j=>activeJob(j)&&(j.date||"").slice(0,10)===day);
  info.textContent=holiday?"Seçilen gün salon kapalı.":rows.length+" randevu / işlem · "+salon.open+" – "+salon.close+" çalışma saatleri";
  grid.replaceChildren();
  if(!day||!Number.isFinite(opened)||!Number.isFinite(closed)||closed<=opened){
    info.textContent="Geçerli bir gün veya çalışma saati seçin.";return;
  }
  const headings=["Saat",...Array.from({length:CHAIRS},(_,i)=>"Koltuk "+(i+1))];
  for(const label of headings){
   const header=document.createElement("div");header.className="sp-cell sp-column-heading";header.textContent=label;grid.append(header);
  }
  for(let m=opened;m<closed;m+=SLOT_MINUTES){
   const timeCell=document.createElement("div");timeCell.className="sp-cell sp-time";timeCell.textContent=hm(m);grid.append(timeCell);
   for(let chair=0;chair<CHAIRS;chair++){
    const worker=db.staff.find(s=>Number(s.id)===chair);
    const occupant=rows.find(j=>overlaps(j,day,m,chair));
    const cell=document.createElement("button");cell.type="button";
    cell.className="sp-cell sp-slot";
    const inPast=day<currentDay||(day===currentDay&&m<currentMinute+30);
    const available=!holiday&&!inPast&&Boolean(worker?.active)&&!occupant;
    if(occupant){
     cell.classList.add(occupant.status==="active"||occupant.status==="arrived"?"sp-present":"sp-reserved");
     if(["finished","paid","refunded"].includes(occupant.status)){cell.classList.remove("sp-reserved");cell.classList.add("sp-done");}
     const name=document.createElement("b");name.textContent=occupant.name||"Randevu";
     const detail=document.createElement("small");detail.textContent=(occupant.serviceName||"Hizmet")+" · "+hm(min(occupant.date.slice(11,16)));
     cell.append(name,detail);
     cell.setAttribute("aria-label",hm(m)+"; koltuk "+(chair+1)+" dolu; "+occupant.name);
     if(["booked","arrived"].includes(occupant.status))cell.addEventListener("click",()=>reschedule(occupant.id));
     else cell.disabled=true;
    }else if(available){
     cell.classList.add("sp-free");cell.textContent="+ Müsait";
     cell.setAttribute("aria-label",hm(m)+"; koltuk "+(chair+1)+" müsait, randevu oluştur");
     cell.addEventListener("click",()=>{
      const service=el("service");const workerSelect=el("worker");
      if(workerSelect&&[...workerSelect.options].some(o=>o.value===String(chair))){
       workerSelect.value=String(chair);
      }else{
       el("seatplanMessage").textContent="Bu koltuğa bağlı aktif personel seçilemiyor. Personel ayarlarını kontrol edin.";return;
      }
      el("date").value=day+"T"+hm(m);
      const walkin=el("walkin");if(walkin)walkin.checked=false;
      tab("booking");
      el("seatplanMessage").textContent="";
      el("customer").focus();
     });
    }else{
     cell.classList.add("sp-off");cell.textContent=holiday?"Kapalı":inPast?"Geçti":"—";
     cell.disabled=true;
     cell.setAttribute("aria-label",hm(m)+"; koltuk "+(chair+1)+" kapalı veya personel pasif");
    }
    grid.append(cell);
   }
  }
 }
 dateInput.addEventListener("change",paint);
 el("seatplanToday").onclick=()=>{dateInput.value=today();paint();};
 el("seatplanBooking").onclick=()=>tab("booking");
 const oldRender=render;
 render=function(){oldRender();paint();};
 paint();
})();