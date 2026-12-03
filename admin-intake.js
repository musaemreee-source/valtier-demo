"use strict";
/* NEVISTA Talep Karşılama: WhatsApp'tan OTOMATİK mesaj çekmez.
   Yalnız resepsiyon tarafından yapıştırılan metni analiz eder; yerel demo kaydıdır. */
(() => {
 const $=id=>document.getElementById(id);
 const normalized=s=>String(s||"").toLocaleLowerCase("tr-TR").replace(/\s+/g," ").trim();
 const escaped=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const names={"ocak":1,"şubat":2,"mart":3,"nisan":4,"mayıs":5,"haziran":6,"temmuz":7,"ağustos":8,"eylül":9,"ekim":10,"kasım":11,"aralık":12};
 const two=n=>String(n).padStart(2,"0");
 const istanbulNow=()=>{const parts=new Intl.DateTimeFormat("en-GB",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(new Date());const p=Object.fromEntries(parts.filter(x=>x.type!=="literal").map(x=>[x.type,x.value]));return {day:p.year+"-"+p.month+"-"+p.day,minute:Number(p.hour)*60+Number(p.minute)};};
 const safeDate=(y,m,d)=>{const x=new Date(Date.UTC(y,m-1,d));return x.getUTCFullYear()===y&&x.getUTCMonth()+1===m&&x.getUTCDate()===d?y+"-"+two(m)+"-"+two(d):"";};
 function parseDate(raw){
  const text=readLine(raw,"Tarih"),match=text.match(/^(\d{1,2})\s+([a-zçğıöşü]+)\s+(\d{4})/i);
  if(match)return safeDate(Number(match[3]),names[match[2].toLocaleLowerCase("tr-TR")]||0,Number(match[1]));
  const iso=text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  return iso?safeDate(Number(iso[1]),Number(iso[2]),Number(iso[3])):"";
 }
 function readLine(raw,key){
  const line=raw.split(/\r?\n/).find(x=>x.trim().toLocaleLowerCase("tr-TR").startsWith(key.toLocaleLowerCase("tr-TR")+":"));
  return line?line.slice(line.indexOf(":")+1).trim():"";
 }
 function analyze(raw){
  const start=raw.search(/^Hizmetler:\s*$/im);
  const end=start>=0?raw.indexOf("\nToplam tanıtım fiyatı:",start):-1;
  const lines=start>=0?raw.slice(start,end>=0?end:undefined).split(/\r?\n/):[];
  const services=db.services.filter(s=>s.active&&lines.some(line=>{
   const parsed=line.match(/^\s*[•-]\s*(.*?)\s*\(/);
   return parsed&&normalized(parsed[1])===normalized(s.name);
  }));
  const preferred=normalized(readLine(raw,"Usta tercihi"));
  const staff=db.staff.find(s=>s.active&&normalized(s.name)===preferred);
  const time=readLine(raw,"Saat").match(/^([01]\d|2[0-3]):[0-5]\d/)?.[0]||"";
  return {name:readLine(raw,"Müşteri").slice(0,80),phone:readLine(raw,"Telefon").slice(0,20),date:parseDate(raw),time,staff:staff?.id,services};
 }
 const menu=document.createElement("button");menu.id="n-intake";menu.innerHTML='<span aria-hidden="true">✉</span><span>Talep Karşılama</span>';menu.onclick=()=>tab("intake");
 const target=$("n-reception");if(target)target.after(menu);else document.querySelector("nav").append(menu);
 const section=document.createElement("section");section.id="intake";
 section.innerHTML='<div class="intake-heading"><div><div class="eyebrow">NEVISTA / RESEPSİYON</div><h2>Talep Karşılama.</h2><p>WhatsApp randevu mesajını yapıştırın, bilgileri kontrol edin, kayıt oluşturun.</p></div><span class="intake-label">YEREL DEMO</span></div>'+
 '<p class="intake-disclaimer">WhatsApp mesajları otomatik alınmaz. Yapıştırdığınız metin sunucuya gönderilmez. Kayıt, sizin onayınızdan sonra yalnızca bu tarayıcıya eklenir. Birden fazla hizmet için ayrı ayrı randevu planlayın.</p>'+
 '<div class="intake-columns"><div class="intake-panel"><h3>01 / Mesaj</h3><label for="intakeRaw">WhatsApp randevu talebi</label><textarea id="intakeRaw" maxlength="8000" rows="12" placeholder="NEVISTA RANDEVU TALEBİ&#10;Müşteri: ...&#10;Telefon: ...&#10;Hizmetler:&#10;• Saç Kesimi (...)&#10;Tarih: 3 Aralık 2026&#10;Saat: 14:30"></textarea><div class="intake-buttons"><button type="button" id="intakeAnalyze" class="primary">Mesajı çözümle</button><button type="button" id="intakeReset">Temizle</button></div></div>'+
 '<div class="intake-panel"><h3>02 / Randevu taslağı</h3><form id="intakeForm"><label for="intakeName">Müşteri</label><input id="intakeName" maxlength="80" required><label for="intakePhone">Telefon</label><input id="intakePhone" maxlength="20" type="tel"><label for="intakeService">Hizmet</label><select id="intakeService" required></select><label for="intakeStaff">Usta / Koltuk</label><select id="intakeStaff" required></select><label for="intakeDate">Tarih / Saat</label><input type="datetime-local" id="intakeDate" required><p id="intakeMany" class="intake-warning" hidden></p><button type="submit" class="primary">Kontrol et ve randevu oluştur</button></form></div></div>'+
 '<p id="intakeFeedback" role="status" aria-live="polite"></p><div class="intake-buttons"><button type="button" id="intakeToPlan">7 Koltuk Planı</button><button type="button" id="intakeToDaily">Günlük Akış</button></div>';
 document.querySelector("main").append(section);navLabels.intake="Talep Karşılama";
 let count=0;
 const feedback=s=>$("intakeFeedback").textContent=s;
 function options(){
  const a=$("intakeService").value,b=$("intakeStaff").value;
  $("intakeService").innerHTML='<option value="">Hizmet seçin</option>'+db.services.filter(s=>s.active).map(s=>'<option value="'+s.id+'">'+escaped(s.name)+'</option>').join("");
  $("intakeStaff").innerHTML='<option value="">Usta seçin</option>'+db.staff.filter(s=>s.active&&s.id>=0&&s.id<7).map(s=>'<option value="'+s.id+'">'+escaped(s.name)+'</option>').join("");
  if([...$("intakeService").options].some(x=>x.value===a))$("intakeService").value=a;
  if([...$("intakeStaff").options].some(x=>x.value===b))$("intakeStaff").value=b;
 }
 $("intakeReset").onclick=()=>{$("intakeRaw").value="";$("intakeForm").reset();count=0;$("intakeMany").hidden=true;feedback("");};
 $("intakeAnalyze").onclick=()=>{
  const raw=$("intakeRaw").value.trim();
  if(!raw)return feedback("Önce mesajı yapıştırın.");
  if(!/RANDEVU TALEBİ/i.test(raw))return feedback("NEVISTA talep biçimi tanınmadı. Alanları elle doldurabilirsiniz.");
  options();const parsed=analyze(raw);count=parsed.services.length;
  $("intakeName").value=parsed.name;$("intakePhone").value=parsed.phone;
  $("intakeService").value=count?String(parsed.services[0].id):"";
  $("intakeStaff").value=parsed.staff==null?"":String(parsed.staff);
  $("intakeDate").value=parsed.date&&parsed.time?parsed.date+"T"+parsed.time:"";
  $("intakeMany").hidden=count<=1;
  $("intakeMany").textContent=count>1?"Mesajda "+count+" hizmet var. Bu ekran tek seferde bir hizmet kaydeder; diğerlerini ayrıca planlamanız gerekir.":"";
  feedback("Taslak hazır. Tüm alanları kontrol edip onaylayın; henüz kayıt yapılmadı.");
 };
 $("intakeForm").onsubmit=e=>{
  e.preventDefault();
  const name=$("intakeName").value.trim(),phone=$("intakePhone").value.trim(),date=$("intakeDate").value,serviceId=$("intakeService").value,staffId=$("intakeStaff").value;
  if(name.length<2)return feedback("Müşteri adı en az 2 karakter olmalı.");
  if(!serviceId||!staffId)return feedback("Hizmet ve usta seçin.");
  if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(date))return feedback("Geçerli tarih ve saat seçin.");
  const clock=istanbulNow(),dateOnly=date.slice(0,10),minute=Number(date.slice(11,13))*60+Number(date.slice(14,16));
  if(dateOnly<clock.day||(dateOnly===clock.day&&minute<clock.minute+30))return feedback("Bugünden önceye veya 30 dakikadan yakın saate randevu oluşturulamaz.");
  const service=Number(serviceId),staff=Number(staffId),svc=db.services[service];
  if(!svc?.active||!db.staff[staff]?.active)return feedback("Hizmet veya usta artık aktif değil.");
  if(count>1&&!confirm("Birden fazla hizmet var. Sadece "+svc.name+" kaydedilsin mi?"))return;
  try{
   validSlot(staff,date,Number(svc.duration),undefined,staff);
   const result=createJob(name,phone,service,staff,date,false);
   feedback("Randevu #"+result.id+" kaydedildi. "+svc.name+" · "+date.replace("T"," ")+". Müşteriye WhatsApp'tan ayrıca teyit göndermeniz gerekir.");
   $("intakeForm").reset();$("intakeRaw").value="";count=0;$("intakeMany").hidden=true;
  }catch(err){feedback("Kayıt yapılamadı: "+err.message);}
 };
 $("intakeToPlan").onclick=()=>tab("seatplan");$("intakeToDaily").onclick=()=>tab("daydesk");
 const earlierRender=render;render=function(){earlierRender();options();};options();
})();