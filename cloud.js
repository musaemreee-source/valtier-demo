"use strict";
/* NEVISTA Cloud Pilot. Requires externally provisioned Supabase project and migrations 001/002.
   NO service_role or sb_secret in browser. RLS/RPC is the enforcement boundary, not this UI. */
(() => {
 const $=id=>document.getElementById(id);
 const cfg=window.NEVISTA_CLOUD_CONFIG||{};
 const ready=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(cfg.supabaseUrl||"")&&
  /^(sb_publishable_|eyJ)/.test(cfg.publishableKey||"");
 const show=(name,value)=>$(name).hidden=!value;
 const status=text=>$("cloudStatus").textContent=text||"";
 const date=s=>{const d=new Date(s);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",dateStyle:"medium",timeStyle:"short"}).format(d):"—";};
 const amount=n=>Number(n||0).toLocaleString("tr-TR",{style:"currency",currency:"TRY"});
 const make=(tag,value,klass)=>{const el=document.createElement(tag);el.textContent=value||"";if(klass)el.className=klass;return el;};
 let client=null,memberships=[],salon=null,user=null;
 let liveChannel=null,pollTimer=null,debounceTimer=null,liveSalonId=null;
 let channelSequence=0,refreshActive=false,refreshAgain=false;
 let activeBarbers=[],cloudServices=[],editing=null,editingService=null;
 let appointmentRows=[],appointmentSalonId=null;
 let timelineRequest=0,timelineSelectedJob=null,timelineFocusedJob=null;
 const canManage=member=>member&&["owner","reception"].includes(member.role);
 const localToISO=(value,duration)=>window.NEVISTA_DOMAIN.appointmentTimes(value,Number(duration));
 const istanbulInput=value=>{
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date(value)).filter(p=>p.type!=="literal").map(p=>[p.type,p.value]));
  return parts.year+"-"+parts.month+"-"+parts.day+"T"+parts.hour+":"+parts.minute;
 };
 const setOptions=(el,items,placeholder)=>{
  const prev=el.value;el.replaceChildren();const first=make("option",placeholder);first.value="";el.append(first);
  for(const item of items){const opt=make("option",item.label);opt.value=item.value;el.append(opt);}
  if(items.some(x=>x.value===prev))el.value=prev;
 };
 async function loadCatalog(){
  const member=selectedMember();
  show("cloudServiceAdmin",Boolean(member?.role==="owner"));
  if(!canManage(member)){cloudServices=[];return;}
  const res=await client.from("nv_services")
   .select("id,name,price,duration_minutes,active,version")
   .eq("salon_id",member.salon_id).order("name").limit(250);
  if(fail(res.error,"Hizmet kataloğu okunamadı. 004 migrasyonunu kontrol edin.")){cloudServices=[];return;}
  if(selectedMember()?.salon_id!==member.salon_id)return;
  cloudServices=res.data||[];
  setOptions($("cloudService"),cloudServices.filter(x=>x.active).map(x=>({
   value:x.id,label:x.name+" · "+amount(x.price)+" · "+x.duration_minutes+" dk"
  })),"Onaylı hizmet seçin");
  updateServicePreview();
  if(member.role==="owner")await renderOwnerServices();
 }
 function updateServicePreview(){
  const svc=cloudServices.find(x=>x.id===$("cloudService").value&&x.active);
  $("cloudServiceDetails").textContent=svc
   ?"Onaylı fiyat: "+amount(svc.price)+" · Süre: "+svc.duration_minutes+" dakika · Sürüm: "+svc.version
   :"Önce onaylı bir hizmet seçin.";
 }
 async function renderOwnerServices(){
  const member=selectedMember();if(member?.role!=="owner")return;
  const list=$("csList");list.replaceChildren();
  if(!cloudServices.length)list.append(make("p","Hizmet henüz eklenmedi.","muted"));
  for(const svc of cloudServices){
   const line=make("div",null,"catalog-service"),details=make("div");
   details.append(make("strong",svc.name),make("p",amount(svc.price)+" · "+svc.duration_minutes+" dk · "+(svc.active?"Aktif":"Pasif")+" · v"+svc.version));
   const btn=make("button","Düzenle");btn.type="button";
   btn.onclick=()=>{
    editingService=svc;
    $("csEditName").value=svc.name;$("csEditPrice").value=svc.price;
    $("csEditDuration").value=svc.duration_minutes;$("csEditActive").value=String(svc.active);
    $("csEditReason").value="";
    $("csEditDialog").showModal();
   };
   line.append(details,btn);list.append(line);
  }
  const history=await client.from("nv_service_price_history")
   .select("service_id,old_price,new_price,old_duration,new_duration,reason,changed_at")
   .eq("salon_id",member.salon_id).order("changed_at",{ascending:false}).limit(80);
  if(fail(history.error,"Fiyat değişiklik geçmişi okunamadı."))return;
  const box=$("csHistory");box.replaceChildren();
  if(!(history.data||[]).length)box.append(make("p","Henüz fiyat değişikliği yok.","muted"));
  for(const h of history.data||[]){
   const article=make("article",null,"catalog-history");
   const name=cloudServices.find(x=>x.id===h.service_id)?.name||"Hizmet";
   article.append(make("strong",name+" · "+date(h.changed_at)),
    make("p",(h.old_price==null?"İlk kayıt":amount(h.old_price))+" → "+amount(h.new_price)
      +" · "+(h.old_duration??"—")+" → "+h.new_duration+" dk"),
    make("small","Neden: "+h.reason));
   box.append(article);
  }
 }
 const weekdayNames=["Pazar","Pazartesi","Salı","Çarşamba","Perşembe","Cuma","Cumartesi"];
 async function loadSchedules(){
  const member=selectedMember(),owner=member?.role==="owner";
  show("cloudScheduleAdmin",Boolean(owner));
  if(!owner||!salon||salon.id!==member.salon_id)return;
  const options=activeBarbers.map(b=>({value:b.user_id,label:b.display_name}));
  setOptions($("scheduleBarber"),options,"Usta seçin");
  setOptions($("timeOffBarber"),options,"Usta seçin");
  setOptions($("breakBarber"),options,"Usta seçin");
  const [shifts,leave,breaks]=await Promise.all([
   client.from("nv_barber_shifts").select("barber_id,weekday,start_time,end_time").eq("salon_id",member.salon_id).order("weekday").limit(150),
   client.from("nv_barber_time_off").select("barber_id,off_from,off_through,reason").eq("salon_id",member.salon_id).order("off_from",{ascending:false}).limit(100),
   client.from("nv_barber_breaks").select("barber_id,weekday,break_start,break_end").eq("salon_id",member.salon_id).order("weekday").limit(150)
  ]);
  if(selectedMember()?.salon_id!==member.salon_id)return;
  if(fail(shifts.error,"Mesai kayıtları okunamadı. 007 migrasyonunu kontrol edin."))return;
  if(fail(leave.error,"İzin kayıtları okunamadı. 007 migrasyonunu kontrol edin."))return;
  if(fail(breaks.error,"Mola kayıtları okunamadı. 008 migrasyonunu kontrol edin."))return;
  const names=new Map(activeBarbers.map(b=>[b.user_id,b.display_name]));
  const draw=(id,rows,toLabel)=>{
   const wrap=$(id);wrap.replaceChildren();
   if(!rows.length){wrap.append(make("p","Henüz kayıt bulunmuyor.","muted"));return;}
   for(const value of rows){
    const el=make("div",null,"schedule-entry");
    el.append(make("strong",names.get(value.barber_id)||"Usta"),
      make("span",toLabel(value)));
    wrap.append(el);
   }
  };
  draw("scheduleShifts",shifts.data||[],v=>weekdayNames[v.weekday]+" · "+v.start_time.slice(0,5)+"–"+v.end_time.slice(0,5));
  draw("scheduleTimeOff",leave.data||[],v=>v.off_from+" – "+v.off_through+" · "+v.reason);
  const grid=$("weeklyScheduleGrid");grid.replaceChildren();
  const shiftsByKey=new Map((shifts.data||[]).map(v=>[v.barber_id+"-"+v.weekday,v]));
  const breaksByKey=new Map((breaks.data||[]).map(v=>[v.barber_id+"-"+v.weekday,v]));
  for(const b of activeBarbers){
   const person=make("div",null,"weekly-person");
   person.append(make("strong",b.display_name),make("small","Haftalık plan"));
   grid.append(person);
   for(const day of [1,2,3,4,5,6,0]){
    const key=b.user_id+"-"+day,shift=shiftsByKey.get(key),pause=breaksByKey.get(key);
    const cell=make("div",null,"weekly-day "+(shift?"scheduled":"day-off"));
    cell.append(make("span",weekdayNames[day],"day-title"));
    if(shift){
     cell.append(make("strong",shift.start_time.slice(0,5)+"–"+shift.end_time.slice(0,5)));
     if(pause)cell.append(make("small","Mola "+pause.break_start.slice(0,5)+"–"+pause.break_end.slice(0,5),"break-label"));
    }else cell.append(make("strong","Kapalı"));
    grid.append(cell);
   }
  }
  if(!activeBarbers.length)grid.append(make("p","Aktif usta bulunamadı.","muted"));
 }
 async function loadReception(){
  const member=selectedMember(),allowed=canManage(member);
  show("cloudReception",Boolean(allowed));
  if(!allowed)return;
  const expectedSalon=member.salon_id;
  const [customers,barbers]=await Promise.all([
   client.from("nv_customers").select("id,display_name").eq("salon_id",member.salon_id).order("display_name").limit(500),
   client.rpc("nv_list_active_barbers",{p_salon:member.salon_id})
  ]);
  if(fail(customers.error,"Müşteri kartları okunamadı."))return;
  if(fail(barbers.error,"Usta listesi alınamadı. 003 migrasyonunu kontrol edin."))return;
  if(selectedMember()?.salon_id!==expectedSalon)return;
  activeBarbers=barbers.data||[];
  setOptions($("cloudCustomer"),(customers.data||[]).map(x=>({value:x.id,label:x.display_name})),"Müşteri seçin");
  const barbersOptions=activeBarbers.map(x=>({value:x.user_id,label:x.display_name}));
  setOptions($("cloudBarber"),barbersOptions,"Usta seçin");
  setOptions($("cloudEditBarber"),barbersOptions,"Usta seçin");
  await loadCatalog();
  if(selectedMember()?.salon_id!==expectedSalon)return;
  await loadSchedules();
  if(selectedMember()?.salon_id!==expectedSalon)return;
  const chairs=Array.from({length:salon.chair_count},(_,i)=>({value:String(i+1),label:"Koltuk "+(i+1)}));
  setOptions($("cloudChair"),chairs,"Koltuk seçin");
  setOptions($("cloudEditChair"),chairs,"Koltuk seçin");
 }

 const statuses={booked:"Randevulu",arrived:"Salonda",active:"İşlemde",finished:"Tamamlandı",paid:"Tahsil kaydı var",cancelled:"İptal",noshow:"Gelmedi",refunded:"İade kaydı var"};
 const validRoles=new Set(["owner","reception","barber","cashier"]);
 const allowed=(role,job)=>role==="barber"?
  ({arrived:"active",active:"finished"}[job.status]||""):
  ["owner","reception"].includes(role)?
  ({booked:"arrived",arrived:"active",active:"finished"}[job.status]||""):"";
 const fail=(error,fallback)=>{
  if(error){console.error("NEVISTA Cloud API error:",error.code||"request_failed");status(fallback||"İşlem başarısız. Yetkinizi veya bağlantıyı kontrol edin.");return true;}
  return false;
 };
 const busy=(button,on)=>{button.disabled=on;button.setAttribute("aria-busy",on?"true":"false");};
 function healthResult(label,value,kind="neutral"){
  const row=make("div",null,"health-item "+kind);
  row.append(make("span",label),make("strong",value));
  $("healthResults").append(row);
 }
 async function runHealth(){
  const member=selectedMember(),button=$("healthRun"),root=$("healthResults");
  if(!client||!user||!member||member.role!=="owner"){
   status("Sistem sağlığı denetimini yalnızca işletme sahibi açabilir.");return;
  }
  const checkedSalon=member.salon_id;
  busy(button,true);root.replaceChildren();healthResult("Denetim","Sunucu yanıtı bekleniyor…");
  $("healthCheckedAt").textContent="";
  try{
   const auth=await client.auth.getUser();
   if(selectedMember()?.salon_id!==checkedSalon)return;
   if(auth.error||!auth.data?.user){root.replaceChildren();healthResult("Personel oturumu","Doğrulanamadı","bad");return;}
   const result=await client.rpc("nv_staging_health",{p_salon:checkedSalon});
   if(selectedMember()?.salon_id!==checkedSalon)return;
   root.replaceChildren();
   healthResult("Supabase Auth","Doğrulandı","ok");
   if(result.error){
    healthResult("Veritabanı denetimi","Yanıt alınamadı; 006 migrasyonunu ve yetkinizi kontrol edin","bad");
    $("healthCheckedAt").textContent="Denetim tamamlanamadı; canlıya hazır sonucu verilemez.";
    return;
   }
   const v=result.data||{};
   healthResult("Sunucu yanıtı",v.diagnostic_version===1?"Yapısal denetim yanıt verdi":"Beklenmedik yanıt",v.diagnostic_version===1?"ok":"bad");
   healthResult("Salon",String(v.salon_name||"Tanımlı değil"),v.salon_id===checkedSalon?"ok":"bad");
   healthResult("Koltuk sayısı",String(v.chair_count??"Bilinmiyor"),Number.isInteger(v.chair_count)&&v.chair_count>=1&&v.chair_count<=7?"ok":"bad");
   healthResult("Aktif usta",String(v.active_barber_count??"Bilinmiyor"),Number(v.active_barber_count)>0?"ok":"warn");
   healthResult("Aktif hizmet",String(v.active_service_count??"Bilinmiyor"),Number(v.active_service_count)>0?"ok":"warn");
   for(const [key,label] of [
    ["appointments_rls_enabled","Randevu RLS"],
    ["services_rls_enabled","Hizmet RLS"],
    ["appointments_in_realtime_publication","Randevu yayını"],
    ["services_in_realtime_publication","Hizmet yayını"]
   ])healthResult(label,v[key]===true?"Etkin":"Etkin değil",v[key]===true?"ok":"bad");
   const essentials=v.diagnostic_version===1&&v.salon_id===checkedSalon&&v.appointments_rls_enabled===true&&
    v.services_rls_enabled===true&&v.appointments_in_realtime_publication===true&&
    v.services_in_realtime_publication===true&&Number(v.active_barber_count)>0&&Number(v.active_service_count)>0;
   healthResult("Yapısal durum",essentials?"Temel kontroller olumlu · üretime hazır değil":"Eksik hazırlık var","warn");
   $("healthCheckedAt").textContent="Sunucu denetim zamanı: "+(v.observed_at?date(v.observed_at):"Bilinmiyor")+
    ". Bu sonuç RLS yetki testi, canlı cihaz senkronizasyonu veya rezervasyon çakışma testi değildir.";
  }catch(e){
   root.replaceChildren();healthResult("Bağlantı","Sunucu denetimi çalıştırılamadı","bad");
   $("healthCheckedAt").textContent="İşlem tamamlanamadı. Güvenlik/entegrasyon testleri ayrıca gereklidir.";
  }finally{busy(button,false);}
 }

 const syncState=(label,tone)=>{
  const el=$("cloudSyncStatus"),dot=$("cloudSyncDot");
  if(el)el.textContent=label;
  if(dot)dot.className="cloud-syncdot "+(tone||"waiting");
 };
 function stopLive(){
  channelSequence++;
  if(debounceTimer!==null){clearTimeout(debounceTimer);debounceTimer=null;}
  if(pollTimer!==null){clearInterval(pollTimer);pollTimer=null;}
  if(liveChannel&&client)client.removeChannel(liveChannel).catch(()=>{});
  liveChannel=null;liveSalonId=null;
 }
 function queueReload(){
  if(debounceTimer!==null)clearTimeout(debounceTimer);
  debounceTimer=setTimeout(()=>{debounceTimer=null;safeRefresh();},500);
 }
 async function safeRefresh(){
  if(!user||!selectedMember())return;
  if(refreshActive){refreshAgain=true;return;}
  refreshActive=true;
  try{await loadAppointments();}
  catch(error){console.error("NEVISTA Cloud refresh failed:",error.code||"request_failed");syncState("Veriler yenilenemedi. Tekrar denenecek.","offline");}
  finally{
   refreshActive=false;
   if(refreshAgain){refreshAgain=false;queueReload();}
  }
 }
 function startLive(){
  const member=selectedMember();
  if(!client||!user||!member)return;
  if(liveSalonId===member.salon_id&&liveChannel)return;
  stopLive();
  liveSalonId=member.salon_id;
  const salonId=member.salon_id,sequence=channelSequence;
  syncState("Canlı bağlantı kuruluyor. 60 saniyede bir ayrıca kontrol edilir.","waiting");
  liveChannel=client.channel("nevista-live-"+salonId+"-"+sequence)
   .on("postgres_changes",{event:"*",schema:"public",table:"nv_appointments",filter:"salon_id=eq."+salonId},()=>{if(channelSequence===sequence)queueReload();})
   .on("postgres_changes",{event:"*",schema:"public",table:"nv_services",filter:"salon_id=eq."+salonId},()=>{if(channelSequence===sequence)queueReload();})
   .subscribe(next=>{
    if(channelSequence!==sequence)return;
    if(next==="SUBSCRIBED")syncState("Canlı bağlantı açık · 60 saniyede bir kontrol","online");
    else if(["CHANNEL_ERROR","TIMED_OUT","CLOSED"].includes(next))syncState("Canlı bağlantı kesildi · otomatik kontrol devam ediyor","offline");
   });
  pollTimer=setInterval(()=>{if(!document.hidden&&user&&selectedMember()?.salon_id===salonId)safeRefresh();},60000);
 }
 function restartLive(){
  if(!user||!selectedMember())return;
  stopLive();
  startLive();queueReload();
 }
 window.addEventListener("online",restartLive);
 document.addEventListener("visibilitychange",()=>{
  if(!document.hidden&&user&&selectedMember())queueReload();
 });

 async function loadMemberships(){
  const response=await client.from("nv_memberships").select("salon_id,role,display_name,is_active").eq("user_id",user.id).eq("is_active",true);
  if(fail(response.error,"Personel yetkileri okunamadı."))return false;
  memberships=(response.data||[]).filter(x=>validRoles.has(x.role));
  const list=$("cloudSalon"),oldSalon=list.value;list.replaceChildren();
  for(const m of memberships){
   const opt=make("option",m.display_name+" · "+m.role);opt.value=m.salon_id;list.append(opt);
  }
  if(memberships.some(x=>x.salon_id===oldSalon))list.value=oldSalon;
  return true;
 }
 function selectedMember(){return memberships.find(m=>m.salon_id===$("cloudSalon").value);}
 async function loadAppointments(){
  const member=selectedMember();if(!member)return;
  show("cloudHealth",member.role==="owner");
  show("cloudScheduleAdmin",member.role==="owner");
  show("cloudServiceAdmin",member.role==="owner");
  show("cloudReception",canManage(member));
  const expectedSalon=member.salon_id;
  const room=await client.from("nv_salons").select("id,name,chair_count,open_time,close_time").eq("id",member.salon_id).single();
  if(fail(room.error,"Salon kaydı okunamadı."))return;
  if(selectedMember()?.salon_id!==expectedSalon)return;
  salon=room.data;
  const response=await client.from("nv_appointments")
   .select("id,chair_no,barber_id,service_name,starts_at,ends_at,status,planned_price")
   .eq("salon_id",salon.id).gte("starts_at",new Date(Date.now()-86400000).toISOString())
   .order("starts_at",{ascending:true}).limit(150);
  if(fail(response.error,"Randevular okunamadı."))return;
  if(selectedMember()?.salon_id!==expectedSalon)return;
  $("cloudRole").textContent="Salon: "+salon.name+" · Rol: "+member.role+" · Koltuk: "+salon.chair_count;
  await loadReception();
  if(selectedMember()?.salon_id!==expectedSalon)return;
  const rows=response.data||[];
  appointmentRows=rows;
  appointmentSalonId=expectedSalon;
  const last=$("cloudLastUpdate");
  if(last)last.textContent="Son okuma: "+new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(new Date());
  renderAppointmentView(rows,member);
  if(!$("timelineDate").value)$("timelineDate").value=window.NEVISTA_TIMELINE.localDay(new Date());
  void loadTimeline();
 }
 async function loadTimeline(){
  const member=selectedMember(),grid=$("timelineGrid"),dateValue=$("timelineDate").value;
  const request=++timelineRequest;
  if(!member||!salon||salon.id!==member.salon_id)return;
  grid.replaceChildren();
  if(!window.NEVISTA_TIMELINE.validDay(dateValue)){
   $("timelineMessage").textContent="Geçerli bir tarih seçin.";return;
  }
  $("timelineMessage").textContent="Seçilen günün randevuları sunucudan okunuyor…";
  let range;
  try{range=window.NEVISTA_TIMELINE.dateRange(dateValue);}
  catch(e){$("timelineMessage").textContent="Tarih geçersiz.";return;}
  const result=await client.from("nv_appointments")
   .select("id,chair_no,barber_id,service_name,starts_at,ends_at,status,planned_price")
   .eq("salon_id",member.salon_id)
   .lt("starts_at",range.end)
   .gt("ends_at",range.start)
   .order("starts_at",{ascending:true}).limit(500);
  if(request!==timelineRequest||selectedMember()?.salon_id!==member.salon_id)return;
  if(result.error){
   $("timelineMessage").textContent="Çizelge yüklenemedi. Bağlantıyı kontrol edip tekrar deneyin.";
   return;
  }
  const records=result.data||[];
  const view=window.NEVISTA_TIMELINE.timeline(records,salon.chair_count,dateValue,salon.open_time,salon.close_time);
  const labelHour=h=>String(h).padStart(2,"0")+":00";
  const header=make("div",null,"timeline-row");
  header.append(make("div","KOLTUK / SAAT","timeline-label timeline-corner"));
  for(const h of view.hours)header.append(make("div",labelHour(h),"timeline-hour"));
  grid.append(header);
  for(const row of view.rows){
   const line=make("div",null,"timeline-row");
   line.append(make("div","KOLTUK "+String(row.chair).padStart(2,"0"),"timeline-label"));
   for(const slot of row.slots){
    const cell=make("div",null,"timeline-cell");
    if(!slot.appointments.length){
     cell.append(make("span","—","timeline-empty"));
    }else for(const job of slot.appointments){
     const button=make("button",null,"timeline-job "+(job.status==="active"||job.status==="arrived"?"in-progress":job.status==="finished"||job.status==="paid"||job.status==="refunded"?"is-done":"is-planned"));
     button.type="button";
     const hour=new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit"});
     button.append(make("strong",job.service_name),make("span",hour.format(new Date(job.starts_at))));
     button.title="Koltuk "+row.chair+" · "+job.service_name+" · Randevu kartını aç";
     button.onclick=()=>{
      timelineSelectedJob=job.id;timelineFocusedJob=job;
      $("appointmentSearch").value="";
      $("appointmentFilter").value="all";
      renderAppointmentView(appointmentRows,selectedMember());
      $("appointmentsTitle").scrollIntoView({behavior:"smooth",block:"start"});
     };
     cell.append(button);
    }
    line.append(cell);
   }
   grid.append(line);
  }
  grid.style.setProperty("--time-cols",String(view.hours.length));
  const truncated=records.length===500;
  $("timelineMessage").textContent=dateValue+" · "+records.length+" yetkili kayıt"+(truncated?" · 500 kayıt sınırına ulaşıldı; çizelge eksik olabilir.":"")+" · Boş saatler kesin müsaitlik değildir.";
 } 
 function renderSeatPlan(rows,member){
  const grid=$("seatplanGrid");if(!grid||!salon||!member||salon.id!==member.salon_id)return;
  grid.replaceChildren();
  const seats=window.NEVISTA_SEATPLAN.seatPlan(rows,salon.chair_count,Date.now());
  const chairTotal=Number(salon.chair_count);
  $("seatplanDate").textContent=String(chairTotal)+" koltuk · İstanbul saati "+
    new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit"}).format(new Date());
  if(!seats.length){grid.append(make("p","Salon koltuk bilgisi bulunamadı.","muted"));return;}
  const hour=value=>new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit"}).format(new Date(value));
  for(const seat of seats){
   const card=make("button",null,"seat-card "+seat.state);
   card.type="button";
   card.setAttribute("aria-label","Koltuk "+seat.chair+"; "+(seat.active?"Planlı randevu saati içinde":seat.next?"Sırada randevu var":"Görünür randevu yok")+". Randevuları göster.");
   const top=make("div",null,"seat-top");
   top.append(make("span","KOLTUK "+String(seat.chair).padStart(2,"0"),"seat-index"),
    make("span",seat.active?"SAATİ İÇİNDE":seat.next?"SIRADA":"KAYIT YOK","seat-state"));
   const visual=make("div",null,"seat-visual");
   const chairSymbol=make("span","✂","seat-symbol");chairSymbol.setAttribute("aria-hidden","true");
   visual.append(chairSymbol);
   const info=make("div",null,"seat-info");
   const current=seat.active||seat.next;
   info.append(make("strong",current?current.service_name:"Görünür randevu yok"));
   info.append(make("p",seat.active?
    hour(seat.active.starts_at)+"–"+hour(seat.active.ends_at)+" · "+(statuses[seat.active.status]||seat.active.status):
    seat.next?"Sıradaki: "+hour(seat.next.starts_at):"Uygunluk teyidi gerekli"));
   if(seat.active&&seat.next){
    info.append(make("small","Sonraki: "+hour(seat.next.starts_at)+" · "+seat.next.service_name));
   }
   const foot=make("div",null,"seat-foot");
   foot.append(make("span",current?"Randevu kayıtlarına göre":"Yetkili kayıt görünmüyor"));
   foot.append(make("span","GÖR →","seat-see"));
   card.append(top,visual,info,foot);
   card.onclick=()=>{
    $("appointmentSearch").value="koltuk "+seat.chair;
    $("appointmentFilter").value="all";
    renderAppointmentView(appointmentRows,selectedMember());
    $("appointmentsTitle").scrollIntoView({behavior:"smooth",block:"start"});
   };
   grid.append(card);
  }
 }
 function renderAppointmentView(rows,member){
  if(!member||member.salon_id!==appointmentSalonId)return;
  const currentDay=istanbulInput(new Date()).slice(0,10);
  const today=rows.filter(j=>istanbulInput(j.starts_at).slice(0,10)===currentDay);
  const waitingStatuses=["booked","arrived"];
  const completedStatuses=["finished","paid","refunded"];
  $("metricToday").textContent=String(today.length);
  $("metricWaiting").textContent=String(today.filter(j=>waitingStatuses.includes(j.status)).length);
  $("metricActive").textContent=String(today.filter(j=>j.status==="active").length);
  $("metricCompleted").textContent=String(today.filter(j=>completedStatuses.includes(j.status)).length);
  $("operationDate").textContent=new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",dateStyle:"full"}).format(new Date());
  renderSeatPlan(rows,member);
  const filter=$("appointmentFilter").value;
  const query=$("appointmentSearch").value.trim().toLocaleLowerCase("tr-TR");
  const candidates=timelineFocusedJob&&!rows.some(job=>job.id===timelineFocusedJob.id)
   ?[...rows,timelineFocusedJob]:rows;
  const view=candidates.filter(job=>{
   if(timelineSelectedJob&&job.id!==timelineSelectedJob)return false;
   const matches=!query||(job.service_name+" koltuk "+job.chair_no).toLocaleLowerCase("tr-TR").includes(query);
   const state=filter==="all"||filter==="upcoming"&&waitingStatuses.includes(job.status)
    ||filter==="active"&&job.status==="active"
    ||filter==="completed"&&completedStatuses.includes(job.status)
    ||filter==="cancelled"&&["cancelled","noshow"].includes(job.status);
   return matches&&state;
  });
  $("cloudCount").textContent=rows.length+" kayıt";
  $("appointmentFilterInfo").textContent=(timelineSelectedJob?"Seçilen çizelge kaydı · Aramaya yazarak veya durumu değiştirerek filtreyi temizleyin. · ":"")+view.length+" randevu gösteriliyor · "+rows.length+" yüklenmiş kayıt (son 24 saatten itibaren, en fazla 150).";
  const list=$("cloudAppointments");list.replaceChildren();
  if(!view.length){
   const empty=make("div",null,"appointment-empty");
   empty.append(make("strong",rows.length?"Bu filtreye uygun randevu yok":"Görüntülenecek randevu bulunamadı."),
    make("p",rows.length?"Arama veya durum filtresini değiştirebilirsin.":"Sunucudan görülebilir kayıt gelmedi. Yenile ile tekrar kontrol edebilirsin."));
   list.append(empty);return;
  }
  view.forEach(job=>{
   const article=make("article",null,"appointment appointment-card");
   const data=make("div",null,"appointment-main");
   const heading=make("div",null,"appointment-heading");
   const h=make("h4",job.service_name);
   const indicator=make("span",statuses[job.status]||job.status,"appointment-status status-"+(Object.hasOwn(statuses,job.status)?job.status:"unknown"));
   heading.append(h,indicator);
   const timing=make("p",date(job.starts_at)+" – "+new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit"}).format(new Date(job.ends_at)),"appointment-time");
   const info=make("small","Koltuk "+job.chair_no+" · Planlanan ücret: "+amount(job.planned_price));
   data.append(heading,timing,info);article.append(data);
   const actions=make("div",null,"act appointment-actions");
   const next=allowed(member.role,job);
   if(next){
    const move=make("button",next==="arrived"?"Müşteri geldi":next==="active"?"İşlemi başlat":"İşlemi bitir");
    move.onclick=async()=>{
     if(!confirm("Randevu durumu değiştirilsin mi?"))return;
     busy(move,true);
     const res=await client.rpc("nv_set_appointment_status",{p_appointment:job.id,p_status:next,p_reason:null});
     busy(move,false);
     if(!fail(res.error,"Durum değiştirilemedi.")){status("İşlem sunucuya kaydedildi.");await loadAppointments();}
    };
    actions.append(move);
   }
   if(canManage(member)&&["booked","arrived"].includes(job.status)){
    const cancel=make("button","İptal et");
    cancel.type="button";cancel.className="danger-action";
    cancel.onclick=async()=>{
     const reason=prompt("İptal nedeni (en az 2 karakter):");
     if(reason===null)return;
     const clean=reason.trim();
     if(clean.length<2||clean.length>500)return status("İptal nedeni 2–500 karakter olmalı.");
     if(!confirm("Bu randevu iptal edilsin mi? İşlem geçmişe kaydedilir."))return;
     busy(cancel,true);
     try{
      const res=await client.rpc("nv_set_appointment_status",{p_appointment:job.id,p_status:"cancelled",p_reason:clean});
      if(!fail(res.error,"Randevu iptal edilemedi.")){status("Randevu iptal edildi.");await safeRefresh();}
     }finally{busy(cancel,false);}
    };
    actions.append(cancel);
   }
   if(canManage(member)&&job.status==="booked"){
    const noShow=make("button","Gelmedi");
    noShow.type="button";noShow.className="quiet-action";
    noShow.onclick=async()=>{
     if(!confirm("Müşteri GELMEDİ olarak işaretlensin mi?"))return;
     busy(noShow,true);
     try{
      const res=await client.rpc("nv_set_appointment_status",{p_appointment:job.id,p_status:"noshow",p_reason:null});
      if(!fail(res.error,"Gelmedi işlemi kaydedilemedi.")){status("Randevu gelmedi olarak kaydedildi.");await safeRefresh();}
     }finally{busy(noShow,false);}
    };
    actions.append(noShow);
   }
   if(canManage(member)&&["booked","arrived"].includes(job.status)){
    const edit=make("button","Saat / koltuk değiştir");
    edit.onclick=()=>{
     editing=job;const start=new Date(job.starts_at),end=new Date(job.ends_at);
     $("cloudEditStart").value=istanbulInput(job.starts_at);
     $("cloudEditDuration").value=String(Math.round((end-start)/60000));
     $("cloudEditBarber").value=job.barber_id;
     $("cloudEditChair").value=String(job.chair_no);
     $("cloudReschedule").showModal();
    };
    actions.append(edit);
   }
   if(["owner","cashier"].includes(member.role)&&job.status==="finished"){
    const pay=make("button","Demo tahsilat kaydı");
    pay.onclick=async()=>{
     const method=prompt("Ödeme yöntemi: cash, card veya bank","cash");
     if(method===null)return;
     if(!["cash","card","bank"].includes(method))return status("Geçerli ödeme yöntemi: cash, card veya bank.");
     const discount=prompt("İndirim tutarı (₺)","0");if(discount===null)return;
     if(!/^\d+(?:\.\d{1,2})?$/.test(discount))return status("İndirim için 0 veya en fazla iki ondalıklı tutar girin.");
     if(!confirm("Bu işlem GERÇEK para çekmez. Sadece DEMO tahsilat kaydı oluşturulsun mu?"))return;
     busy(pay,true);
     const res=await client.rpc("nv_record_payment",{p_appointment:job.id,p_method:method,p_discount:Number(discount)});
     busy(pay,false);
     if(!fail(res.error,"Tahsilat kaydı oluşturulamadı.")){status("Demo tahsilat kaydı oluşturuldu. Gerçek ödeme alınmadı.");await loadAppointments();}
    };
    actions.append(pay);
   }
   if(["owner","cashier"].includes(member.role)&&job.status==="paid"){
    const refund=make("button","Tam iade kaydı");
    refund.onclick=async()=>{
     const reason=prompt("Tam iade nedeni (en az 2 karakter):");
     if(reason===null)return;
     if(reason.trim().length<2)return status("İade nedeni en az 2 karakter olmalı.");
     if(!confirm("Bu işlem bankaya/POS'a para iadesi yapmaz. Sadece demo iade kaydı açılır. Devam?"))return;
     busy(refund,true);
     const res=await client.rpc("nv_refund_payment",{p_appointment:job.id,p_reason:reason.trim()});
     busy(refund,false);
     if(!fail(res.error,"İade kaydı oluşturulamadı.")){status("Tam iade demo kaydı oluşturuldu.");await loadAppointments();}
    };
    actions.append(refund);
   }
   article.append(actions);list.append(article);
  });
 }
 async function refreshWorkspace(){
  if(!user)return;
  if(!await loadMemberships())return;
  if(!memberships.length){
   show("cloudWorkspace",false);
   status("Bu hesabın aktif NEVISTA salon üyeliği yok. Yetkilendirme sadece güvenli sunucu üzerinden yapılmalıdır.");return;
  }
  $("cloudIdentity").textContent=user.email||"Personel";
  show("cloudAuth",false);show("cloudWorkspace",true);
  await safeRefresh();
  startLive();
 }
 async function signOut(){
  if(!client)return;
  const result=await client.auth.signOut();
  if(fail(result.error,"Çıkış yapılamadı."))return;
  stopLive();syncState("Oturum kapalı.","waiting");
  show("cloudScheduleAdmin",false);
  show("cloudHealth",false);
  $("healthResults").replaceChildren();$("healthCheckedAt").textContent="";
  timelineRequest++;timelineSelectedJob=null;timelineFocusedJob=null;appointmentRows=[];appointmentSalonId=null;
  user=null;memberships=[];salon=null;activeBarbers=[];cloudServices=[];editing=null;editingService=null;show("cloudServiceAdmin",false);show("cloudReception",false);
  $("cloudPassword").value="";
  show("cloudWorkspace",false);show("cloudAuth",true);
  status("Oturum kapatıldı.");
 }
 async function init(){
  if(!ready){
   show("cloudSetup",true);status("Bulut bağlantısı yapılandırılmadı. Yerel demo çalışmaya devam eder.");return;
  }
  if(!window.supabase?.createClient){
   show("cloudSetup",true);status("Supabase istemci kütüphanesi yüklenemedi. İnternet bağlantısını kontrol edin.");return;
  }
  try{
   client=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
   });
   const res=await client.auth.getUser();
   if(res.error||!res.data?.user){show("cloudAuth",true);status("Test personel hesabınızla giriş yapın.");return;}
   user=res.data.user;await refreshWorkspace();
  }catch(_){show("cloudAuth",true);status("Bağlantı kurulamadı. Test Supabase yapılandırmasını kontrol edin.");}
 }
 $("cloudLogin").onsubmit=async e=>{
  e.preventDefault();
  if(!client)return;
  const submit=$("cloudLoginButton");busy(submit,true);status("Giriş doğrulanıyor…");
  const result=await client.auth.signInWithPassword({email:$("cloudEmail").value.trim(),password:$("cloudPassword").value});
  busy(submit,false);$("cloudPassword").value="";
  if(fail(result.error,"Giriş yapılamadı. Bilgileri kontrol edin."))return;
  const verified=await client.auth.getUser();
  if(fail(verified.error,"Oturum doğrulanamadı.")||!verified.data?.user)return;
  user=verified.data.user;status("");await refreshWorkspace();
 };

 $("cloudCustomerForm").onsubmit=async e=>{
  e.preventDefault();
  const member=selectedMember();if(!canManage(member)||!salon||salon.id!==member.salon_id)return status("Müşteri oluşturma yetkisi yok.");
  const name=$("cloudCustomerName").value.trim(),phone=$("cloudCustomerPhone").value.trim();
  if(name.length<2||name.length>120||phone.length>25)return status("Müşteri bilgilerini kontrol edin.");
  const submit=$("cloudCustomerSave");busy(submit,true);
  const result=await client.from("nv_customers").insert({salon_id:salon.id,display_name:name,phone:phone||null}).select("id").single();
  busy(submit,false);
  if(fail(result.error,"Müşteri oluşturulamadı."))return;
  $("cloudCustomerForm").reset();await loadReception();
  $("cloudCustomer").value=result.data.id;
  status("Test müşteri kartı oluşturuldu. Randevu için hizmet ve saati belirleyin.");
 };
 $("cloudBookingForm").onsubmit=async e=>{
  e.preventDefault();
  const member=selectedMember();if(!canManage(member)||!salon||salon.id!==member.salon_id)return status("Randevu oluşturma yetkisi yok.");
  const customer=$("cloudCustomer").value,barber=$("cloudBarber").value,chair=Number($("cloudChair").value);
  const serviceId=$("cloudService").value;
  const chosen=cloudServices.find(x=>x.id===serviceId&&x.active);
  if(!customer||!barber||!chosen||!Number.isInteger(chair)||chair<1||chair>salon.chair_count)return status("Müşteri, onaylı hizmet, usta ve koltuğu kontrol edin.");
  let times;
  try{times=localToISO($("cloudStart").value,chosen.duration_minutes);}
  catch(error){return status(error.message);}
  if(!confirm(chosen.name+" için randevu açılsın mı? Güncel fiyat ve süre sunucudan belirlenecek."))return;
  const submit=$("cloudBookingSave");busy(submit,true);
  const res=await client.rpc("nv_book_service",{p_salon:salon.id,p_customer:customer,p_barber:barber,p_chair:chair,p_service:serviceId,p_start:times.start});
  busy(submit,false);
  if(fail(res.error,"Randevu oluşturulamadı. Saat/koltuk çakışması veya yetki olabilir."))return;
  $("cloudBookingForm").reset();updateServicePreview();status("Randevu onaylı hizmet fiyatıyla sunucuya kaydedildi.");await loadAppointments();
 };

 $("cloudService").onchange=updateServicePreview;
 $("cloudServiceAddForm").onsubmit=async e=>{
  e.preventDefault();if(selectedMember()?.role!=="owner"||!salon)return status("Yalnızca işletme sahibi hizmet ekleyebilir.");
  const name=$("csNewName").value.trim(),price=$("csNewPrice").value,minutes=Number($("csNewDuration").value);
  if(name.length<2||!/^\d+(?:\.\d{1,2})?$/.test(price)||Number(price)<=0||!Number.isInteger(minutes)||minutes<10||minutes>480)return status("Hizmet adı, ücret ve süreyi kontrol edin.");
  const button=$("csAddButton");busy(button,true);
  const res=await client.rpc("nv_add_service",{p_salon:salon.id,p_name:name,p_price:Number(price),p_minutes:minutes});
  busy(button,false);
  if(fail(res.error,"Hizmet eklenemedi."))return;
  $("cloudServiceAddForm").reset();status("Hizmet ve ilk fiyat geçmişi kaydedildi.");await loadCatalog();
 };
 $("csEditCancel").onclick=()=>{$("csEditDialog").close();editingService=null;};
 $("csEditForm").onsubmit=async e=>{
  e.preventDefault();
  if(selectedMember()?.role!=="owner"||!editingService)return status("Fiyat değiştirme yetkisi yok.");
  const name=$("csEditName").value.trim(),price=$("csEditPrice").value,minutes=Number($("csEditDuration").value),
   active=$("csEditActive").value==="true",reason=$("csEditReason").value.trim();
  if(name.length<2||!/^\d+(?:\.\d{1,2})?$/.test(price)||Number(price)<=0||!Number.isInteger(minutes)||minutes<10||minutes>480||reason.length<2)return status("Hizmet, fiyat, süre ve değişiklik nedenini kontrol edin.");
  if(!confirm(editingService.name+" hizmetinin fiyat/süre/durum kaydı değiştirilsin mi?"))return;
  const button=$("csEditSave");busy(button,true);
  const res=await client.rpc("nv_update_service",{p_service:editingService.id,p_name:name,p_price:Number(price),p_minutes:minutes,p_active:active,p_reason:reason});
  busy(button,false);
  if(fail(res.error,"Hizmet değişikliği kaydedilemedi."))return;
  $("csEditDialog").close();editingService=null;status("Hizmet güncellendi; değişiklik geçmişi kaydedildi.");await loadCatalog();
 };
 $("cloudEditCancel").onclick=()=>{$("cloudReschedule").close();editing=null;};
 $("cloudRescheduleForm").onsubmit=async e=>{
  e.preventDefault();
  if(!editing||!canManage(selectedMember()))return status("Randevu düzenleme yetkisi yok.");
  const barber=$("cloudEditBarber").value,chair=Number($("cloudEditChair").value);
  if(!barber||!Number.isInteger(chair)||chair<1||chair>salon.chair_count)return status("Usta ve koltuk seçin.");
  let times;try{times=localToISO($("cloudEditStart").value,$("cloudEditDuration").value);}
  catch(error){return status(error.message);}
  if(!confirm("Randevu yeni saat ve koltuğa taşınsın mı?"))return;
  const submit=$("cloudEditSave");busy(submit,true);
  const res=await client.rpc("nv_reschedule_appointment",{p_appointment:editing.id,p_new_barber:barber,p_new_chair:chair,p_new_start:times.start,p_new_end:times.end});
  busy(submit,false);
  if(fail(res.error,"Randevu taşınamadı. Koltuk/usta çakışmasını kontrol edin."))return;
  $("cloudReschedule").close();editing=null;status("Randevu yeni saatine taşındı.");await loadAppointments();
 };
 $("healthRun").onclick=runHealth;
 $("scheduleBreakForm").onsubmit=async e=>{
  e.preventDefault();
  const member=selectedMember();
  if(member?.role!=="owner"||salon?.id!==member.salon_id)return status("Mola düzenleme yetkiniz yok.");
  const barber=$("breakBarber").value,weekday=Number($("breakWeekday").value);
  const enabled=$("breakEnabled").value==="true",start=$("breakStart").value,end=$("breakEnd").value;
  if(!barber||!Number.isInteger(weekday)||weekday<0||weekday>6
   ||enabled&&(!/^\\d{2}:\\d{2}$/.test(start)||!/^\\d{2}:\\d{2}$/.test(end)||end<=start))
   return status("Mola günü veya saati geçersiz.");
  const button=$("breakSave");busy(button,true);
  try{
   const res=await client.rpc("nv_set_barber_break",{
    p_salon:member.salon_id,p_barber:barber,p_weekday:weekday,
    p_start:enabled?start:null,p_end:enabled?end:null,p_enabled:enabled
   });
   if(fail(res.error,"Mola kaydedilemedi. Ustanın mesaisini ve mevcut randevuları kontrol edin."))return;
   status("Usta molası güncellendi.");await loadSchedules();
  }finally{busy(button,false);}
 };
 $("scheduleShiftForm").onsubmit=async e=>{
  e.preventDefault();
  const member=selectedMember();
  if(member?.role!=="owner"||salon?.id!==member.salon_id)return status("Mesai düzenleme yetkiniz yok.");
  const barber=$("scheduleBarber").value,weekday=Number($("scheduleWeekday").value);
  const enabled=$("scheduleEnabled").value==="true",start=$("scheduleStart").value,end=$("scheduleEnd").value;
  if(!barber||!Number.isInteger(weekday)||weekday<0||weekday>6
    ||enabled&&(!/^\d{2}:\d{2}$/.test(start)||!/^\d{2}:\d{2}$/.test(end)||end<=start))
   return status("Mesai günü ve saatleri geçersiz.");
  const button=$("scheduleShiftSave");busy(button,true);
  try{
   const res=await client.rpc("nv_set_barber_shift",{
    p_salon:member.salon_id,p_barber:barber,p_weekday:weekday,
    p_start:enabled?start:null,p_end:enabled?end:null,p_enabled:enabled
   });
   if(fail(res.error,"Mesai kaydedilemedi. Mevcut gelecek randevuları kontrol edin."))return;
   status("Usta mesaisi güncellendi.");await loadSchedules();
  }finally{busy(button,false);}
 };
 $("scheduleTimeOffForm").onsubmit=async e=>{
  e.preventDefault();
  const member=selectedMember();
  if(member?.role!=="owner"||salon?.id!==member.salon_id)return status("İzin düzenleme yetkiniz yok.");
  const barber=$("timeOffBarber").value,from=$("timeOffFrom").value,through=$("timeOffThrough").value,
   reason=$("timeOffReason").value.trim();
  if(!barber||!/^\d{4}-\d{2}-\d{2}$/.test(from)||!/^\d{4}-\d{2}-\d{2}$/.test(through)
    ||through<from||reason.length<2||reason.length>240)return status("İzin bilgilerini kontrol edin.");
  if(!confirm("Ustanın izin günleri kaydedilsin mi? Gelecek randevular varsa sunucu işlemi reddeder."))return;
  const button=$("scheduleTimeOffSave");busy(button,true);
  try{
   const res=await client.rpc("nv_add_barber_time_off",{
    p_salon:member.salon_id,p_barber:barber,p_from:from,p_through:through,p_reason:reason
   });
   if(fail(res.error,"İzin kaydedilemedi. Tarihleri ve gelecek randevuları kontrol edin."))return;
   $("scheduleTimeOffForm").reset();
   status("Usta izin kaydı oluşturuldu.");await loadSchedules();
  }finally{busy(button,false);}
 };
 $("appointmentSearch").oninput=()=>{timelineSelectedJob=null;timelineFocusedJob=null;renderAppointmentView(appointmentRows,selectedMember());};
 $("appointmentFilter").onchange=()=>{timelineSelectedJob=null;timelineFocusedJob=null;renderAppointmentView(appointmentRows,selectedMember());};
 $("timelineDate").onchange=()=>{timelineSelectedJob=null;timelineFocusedJob=null;void loadTimeline();};
 $("timelineToday").onclick=()=>{$("timelineDate").value=window.NEVISTA_TIMELINE.localDay(new Date());timelineSelectedJob=null;timelineFocusedJob=null;void loadTimeline();};
 $("cloudRefresh").onclick=()=>safeRefresh();
 $("cloudSalon").onchange=()=>{
  timelineRequest++;timelineSelectedJob=null;timelineFocusedJob=null;appointmentRows=[];appointmentSalonId=null;stopLive();show("cloudHealth",selectedMember()?.role==="owner");
  $("healthResults").replaceChildren();$("healthCheckedAt").textContent="";
  safeRefresh().then(()=>{if(user&&selectedMember())startLive();});
 };
 $("cloudLogout").onclick=signOut;
 init();
})();