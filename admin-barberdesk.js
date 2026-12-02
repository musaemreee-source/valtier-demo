"use strict";
/* NEVISTA Usta Masası: mevcut yerel demo kayıtlarını okur.
   Gerçek çalışan hesabı, erişim yetkisi veya cihazlar arası eşitleme DEĞİLDİR. */
(() => {
 const get=id=>document.getElementById(id);
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const currentDateTime=()=>new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date());
 const statusNames={booked:"Randevulu",arrived:"Salonda",active:"İşlemde",finished:"Kasada",paid:"Ödendi",cancelled:"İptal",noshow:"Gelmedi",refunded:"İade"};
 const money=n=>new Intl.NumberFormat("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0}).format(Number(n)||0);
 const toMinutes=milliseconds=>Math.max(0,Math.floor(milliseconds/60000));
 const formatTime=minutes=>Math.floor(minutes/60)+" sa "+String(minutes%60).padStart(2,"0")+" dk";
 const currentStaff=()=>db.staff.filter(s=>s&&Number.isInteger(Number(s.id))&&Number(s.id)>=0&&Number(s.id)<7);
 const menu=document.createElement("button");menu.id="n-barberdesk";
 menu.innerHTML='<span aria-hidden="true">✂</span><span>Usta Masası</span>';menu.onclick=()=>tab("barberdesk");
 const location=get("n-barber")||get("n-daydesk");
 if(location)location.after(menu);else document.querySelector("nav").append(menu);
 const area=document.createElement("section");area.id="barberdesk";area.setAttribute("aria-labelledby","barberdeskTitle");
 area.innerHTML='<div class="barberdesk-heading"><div><div class="eyebrow">NEVISTA / USTA ÇALIŞMA ALANI</div><h2 id="barberdeskTitle">Usta Masası.</h2><p>Karşılanan müşteriler, devam eden işlemler ve sıradaki randevular tek yerde.</p></div><span class="barberdesk-pill">YEREL DEMO</span></div>'+
 '<div class="barberdesk-toolbar"><div><label for="barberdeskWorker">Usta / Koltuk</label><select id="barberdeskWorker"><option value="all">Tüm ustalar · 7 koltuk</option></select></div><div class="barberdesk-now">Salon saati <strong id="barberdeskClock"></strong></div><button type="button" id="barberdeskRefresh">Görünümü yenile</button></div>'+
 '<p class="barberdesk-disclaimer">Yalnızca bu tarayıcıda oluşturulan yönetim demo kayıtları görünür. Her çalışan için özel hesap veya farklı cihazlarda ortak veri yoktur; müşteri sitesinin WhatsApp talepleri otomatik aktarılmaz.</p>'+
 '<div class="barberdesk-stats" id="barberdeskStats" aria-live="polite"></div>'+
 '<div class="barberdesk-columns"><div class="barberdesk-panel"><h3>İşlemde olanlar</h3><div id="barberdeskActive"></div></div><div class="barberdesk-panel"><h3>Salonda bekleyenler</h3><div id="barberdeskArrived"></div></div></div>'+
 '<div class="barberdesk-panel barberdesk-next"><h3>Bugünün sıradaki randevuları</h3><div id="barberdeskUpcoming"></div></div>'+
 '<div class="barberdesk-footer"><button type="button" class="primary" id="barberdeskReception">Resepsiyona git</button><button type="button" id="barberdeskPlan">7 Koltuk Planı</button><button type="button" id="barberdeskCash">Kasaya git</button></div>'+
 '<p id="barberdeskFeedback" role="status" aria-live="polite"></p>';
 document.querySelector("main").append(area);
 navLabels.barberdesk="Usta Masası";
 let selectedWorker="all";
 function refreshStaff(){
  const picker=get("barberdeskWorker");
  const previous=picker.value||selectedWorker;
  picker.replaceChildren();
  const all=document.createElement("option");all.value="all";all.textContent="Tüm ustalar · 7 koltuk";picker.append(all);
  currentStaff().forEach(s=>{
   const option=document.createElement("option");option.value=String(s.id);
   option.textContent=s.name+" · Koltuk "+(Number(s.id)+1)+(s.active?"":" · Pasif");
   picker.append(option);
  });
  picker.value=[...picker.options].some(o=>o.value===previous)?previous:"all";selectedWorker=picker.value;
 }
 const matches=j=>selectedWorker==="all"||Number(j.worker)===Number(selectedWorker);
 const jobs=()=>db.jobs.filter(j=>matches(j));
 const daily=j=>(j.date||"").slice(0,10)===today();
 const byStart=(a,b)=>(a.date||"").localeCompare(b.date||"");
 function textElement(tag,className,value){
  const el=document.createElement(tag);if(className)el.className=className;el.textContent=value;return el;
 }
 function button(title,operation,job){
  const el=textElement("button","barberdesk-action",title);el.type="button";el.dataset.action=operation;el.dataset.job=String(job.id);return el;
 }
 function jobCard(j,mode){
  const card=document.createElement("article");card.className="barberdesk-card";
  const top=textElement("div","barberdesk-card-heading","");
  top.append(textElement("strong","",j.name||"Müşteri"),textElement("span","barberdesk-status",statusNames[j.status]||j.status));
  const details=textElement("p","barberdesk-card-detail",(j.serviceName||db.services[j.service]?.name||"Hizmet")+" · "+(db.staff[j.worker]?.name||"Usta belirtilmedi"));
  const info=textElement("small","",((j.date||"").slice(11,16)||"—")+" · "+Number(j.duration||0)+" dk · "+money(j.price));
  const actions=textElement("div","barberdesk-card-actions","");
  if(mode==="active"){
   const clock=textElement("div","barberdesk-elapsed","");
   clock.dataset.startedAt=j.startedAt||"";
   clock.dataset.duration=String(Number(j.duration)||0);
   card.append(top,details,info,clock);
   actions.append(button("İşlemi tamamla","finish",j));
  } else{
   card.append(top,details,info);
   if(mode==="arrived")actions.append(button("İşlemi başlat","start",j));
   if(mode==="booked")actions.append(button("Müşteri geldi","arrive",j));
  }
  if(actions.children.length){card.append(actions);}
  return card;
 }
 function showList(target,items,mode,emptyMessage){
  const parent=get(target);parent.replaceChildren();
  if(!items.length){parent.append(textElement("p","barberdesk-empty",emptyMessage));return;}
  items.forEach(j=>parent.append(jobCard(j,mode)));
 }
 function elapsed(){
  get("barberdeskClock").textContent=currentDateTime();
  area.querySelectorAll(".barberdesk-elapsed").forEach(el=>{
   const start=Date.parse(el.dataset.startedAt);
   if(!Number.isFinite(start)){el.textContent="İşlem süresi: Başlangıç bilgisi yok";return;}
   const count=toMinutes(Date.now()-start),planned=Number(el.dataset.duration)||0;
   el.textContent="Geçen süre: "+formatTime(count)+" / Planlanan: "+planned+" dk";
   el.classList.toggle("barberdesk-over",planned>0&&count>planned);
  });
 }
 function draw(){
  refreshStaff();
  const filtered=jobs();
  const active=filtered.filter(j=>j.status==="active").sort(byStart);
  const arrived=filtered.filter(j=>j.status==="arrived").sort(byStart);
  const upcoming=filtered.filter(j=>j.status==="booked"&&daily(j)).sort(byStart);
  const finished=filtered.filter(j=>["finished","paid","refunded"].includes(j.status)&&daily(j));
  get("barberdeskStats").innerHTML='<div><small>İşlemde</small><strong>'+active.length+'</strong></div>'+
   '<div><small>Bekleyen</small><strong>'+arrived.length+'</strong></div>'+
   '<div><small>Bugünkü randevu</small><strong>'+upcoming.length+'</strong></div>'+
   '<div><small>Bugün tamamlanan</small><strong>'+finished.length+'</strong></div>';
  showList("barberdeskActive",active,"active","Şu anda devam eden işlem yok.");
  showList("barberdeskArrived",arrived,"arrived","Salonda bekleyen müşteri yok.");
  showList("barberdeskUpcoming",upcoming,"booked","Bugün sırada randevu yok.");
  elapsed();
 }
 const previousRender=render;
 render=function(){previousRender();draw();};
 get("barberdeskWorker").addEventListener("change",e=>{selectedWorker=e.target.value;draw();});
 get("barberdeskRefresh").onclick=draw;
 get("barberdeskReception").onclick=()=>tab("reception");
 get("barberdeskPlan").onclick=()=>tab("seatplan");
 get("barberdeskCash").onclick=()=>tab("cash");
 area.addEventListener("click",event=>{
  const btn=event.target.closest("button[data-action]");
  if(!btn)return;
  const id=Number(btn.dataset.job),job=db.jobs.find(j=>j.id===id);
  if(!job)return;
  const action=btn.dataset.action;
  const target={arrive:{from:"booked",to:"arrived"},start:{from:"arrived",to:"active"},finish:{from:"active",to:"finished"}}[action];
  if(!target||job.status!==target.from){
   get("barberdeskFeedback").textContent="İşlem durumu değişmiş. Görünümü yenileyin.";draw();return;
  }
  change(id,target.to);
 });
 // Sadece sayaç metinlerini günceller; kullanıcı seçimi veya mevcut form durumunu sıfırlamaz.
 const timer=setInterval(()=>{if(!document.hidden&&area.classList.contains("show"))elapsed();},30000);
 window.addEventListener("pagehide",()=>clearInterval(timer),{once:true});
 draw();
})();