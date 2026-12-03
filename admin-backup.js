"use strict";
/* NEVISTA Demo Veri Kurtarma. Sadece kullanıcı seçtiği JSON dosyasını tarayıcıda okur.
   Gerçek sunucu yedeği, otomatik bulut yedekleme veya kimlik doğrulaması değildir. */
(() => {
 const $=id=>document.getElementById(id);
 const KEY="valtier_demo_v2";
 const LIMIT=8*1024*1024;
 let candidate=null;
 let downloaded=false;
 const required=["jobs","customers","services","staff","stock"];
 const safeNumber=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
 const isObject=x=>x&&typeof x==="object"&&!Array.isArray(x);
 function validate(x){
  if(!isObject(x)||x.version!==2)throw Error("Bu dosya NEVISTA v2 yedeği değil.");
  for(const key of required)if(!Array.isArray(x[key]))throw Error("Eksik veya geçersiz tablo: "+key);
  for(const key of ["movements","expenses"])if(x[key]!=null&&!Array.isArray(x[key]))throw Error("Geçersiz tablo: "+key);
  if(x.waitlist!=null&&!Array.isArray(x.waitlist))throw Error("Geçersiz bekleme listesi.");
  if(x.auditLog!=null&&!Array.isArray(x.auditLog))throw Error("Geçersiz işlem geçmişi.");
  if(x.accounting!=null){
   const a=x.accounting;
   if(!isObject(a)||a.version!==1||!Array.isArray(a.transactions)||!Array.isArray(a.contacts)||!Array.isArray(a.dues))throw Error("Geçersiz muhasebe verisi.");
   if(a.transactions.length>30000||a.contacts.length>500||a.dues.length>30000)throw Error("Muhasebe kayıt sınırı aşıldı.");
   const refs=new Set();
   for(const c of a.contacts){
    if(!isObject(c)||typeof c.id!=="string"||refs.has(c.id)||typeof c.name!=="string"||c.name.length>100||!["customer","supplier","other"].includes(c.type))throw Error("Muhasebe cari kartları geçersiz.");
    refs.add(c.id);
   }
   const ids=new Set();
   for(const t of a.transactions){
    if(!isObject(t)||typeof t.id!=="string"||ids.has(t.id)||!["income","expense","transfer"].includes(t.type)||typeof t.date!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(t.date)||!safeNumber(t.amount)||t.amount===0||typeof t.note!=="string"||t.note.length>160)throw Error("Muhasebe hareketleri geçersiz.");
    if(t.type==="transfer"&&(!["cash","card","bank"].includes(t.from)||!["cash","card","bank"].includes(t.to)||t.from===t.to))throw Error("Geçersiz transfer.");
    if(t.type!=="transfer"&&!["cash","card","bank"].includes(t.account))throw Error("Geçersiz finans hesabı.");
    ids.add(t.id);
   }
   const dueIds=new Set();
   for(const d of a.dues){
    if(!isObject(d)||typeof d.id!=="string"||dueIds.has(d.id)||!refs.has(d.contactId)||!["receivable","payable"].includes(d.type)||!["open","closed"].includes(d.status)||!safeNumber(d.amount)||d.amount===0||typeof d.note!=="string"||typeof d.dueDate!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(d.dueDate))throw Error("Muhasebe alacak/borç kayıtları geçersiz.");
    dueIds.add(d.id);
   }
  }
  
  if(x.auditLog?.length>2000)throw Error("İşlem geçmişi sınırı aşıyor.");
  for(const event of x.auditLog||[])if(!isObject(event)||typeof event.at!=="string"||!Number.isFinite(Date.parse(event.at))||typeof event.action!=="string"||typeof event.details!=="string"||event.details.length>300)throw Error("İşlem geçmişinde geçersiz kayıt var.");
  if(x.waitlist?.length>500)throw Error("Bekleme listesi sınırı aşıyor.");
  for(const item of x.waitlist||[])if(!isObject(item)||typeof item.id!=="string"||typeof item.name!=="string"||typeof item.phone!=="string"||!["waiting","booked","cancelled"].includes(item.status)||typeof item.fromDate!=="string")throw Error("Bekleme listesinde geçersiz kayıt var.");
  if(!Number.isSafeInteger(x.next)||x.next<1)throw Error("Sonraki kayıt numarası geçersiz.");
  if(x.staff.length<1||x.staff.length>7)throw Error("Yedekte 1 ile 7 arasında personel bulunmalı.");
  if(x.services.length<1||x.services.length>100)throw Error("Hizmet kataloğu geçersiz.");
  if(x.jobs.length>30000||x.customers.length>30000||x.stock.length>2000)throw Error("Yedek kayıt sınırını aşıyor.");
  const staffIds=new Set(),serviceIds=new Set(),jobIds=new Set();
  for(const s of x.staff){
   if(!isObject(s)||!Number.isInteger(s.id)||s.id<0||s.id>=7||staffIds.has(s.id)||typeof s.name!=="string"||s.name.length>100||typeof s.active!=="boolean"||!safeNumber(s.commission??0)||s.commission>100)throw Error("Personel kayıtlarında sorun var.");
   staffIds.add(s.id);
  }
  for(const s of x.services){
   if(!isObject(s)||!Number.isInteger(s.id)||s.id<0||serviceIds.has(s.id)||typeof s.name!=="string"||!s.name.trim()||!safeNumber(s.price)||!safeNumber(s.duration)||s.duration>480||typeof s.active!=="boolean")throw Error("Hizmet kayıtlarında sorun var.");
   serviceIds.add(s.id);
  }
  const status=new Set(["booked","arrived","active","finished","paid","refunded","cancelled","noshow"]);
  for(const j of x.jobs){
   if(!isObject(j)||!Number.isInteger(j.id)||j.id<1||jobIds.has(j.id)||typeof j.name!=="string"||j.name.length>160||typeof j.date!=="string"||!Number.isFinite(Date.parse(j.date))||!status.has(j.status)||!staffIds.has(j.worker)||!serviceIds.has(j.service)||!safeNumber(j.price)||!safeNumber(j.duration)||j.duration>480||!Number.isInteger(Number(j.chair))||Number(j.chair)<0||Number(j.chair)>=7)throw Error("Randevu kayıtlarında geçersiz alan var.");
   jobIds.add(j.id);
  }
  if(x.jobs.length&&x.next<=Math.max(...x.jobs.map(j=>j.id)))throw Error("Sonraki kayıt numarası mevcut randevularla çakışıyor.");
  for(const p of x.customers)if(!isObject(p)||typeof p.name!=="string"||typeof p.phone!=="string")throw Error("Müşteri kayıtları geçersiz.");
  for(const p of x.stock)if(!isObject(p)||typeof p.name!=="string"||!safeNumber(p.qty)||!safeNumber(p.min))throw Error("Stok kayıtları geçersiz.");
  for(const p of x.expenses||[])if(!isObject(p)||!safeNumber(p.amount))throw Error("Gider kayıtları geçersiz.");
  return x;
 }
 const menu=document.createElement("button");
 menu.id="n-backuprestore";menu.innerHTML='<span aria-hidden="true">▣</span><span>Yedek Kurtarma</span>';
 menu.onclick=()=>tab("backuprestore");
 const near=$("n-settings");
 if(near)near.before(menu);else document.querySelector("nav").append(menu);
 const section=document.createElement("section");section.id="backuprestore";
 section.innerHTML='<div class="br-head"><div><div class="eyebrow">NEVISTA / VERİ GÜVENLİĞİ</div><h2>Yedek ve Kurtarma.</h2><p>Kayıtları dışarı aktarın, dosyayı kontrol edin ve yalnızca açık onayla geri yükleyin.</p></div><span class="br-tag">YEREL DEMO</span></div>'+
 '<div class="br-columns"><div class="br-panel"><h3>01 / Mevcut verinizi koruyun</h3><p>Geri yüklemeden önce bu cihazdaki mevcut kayıtların yedeğini indirin. JSON dosyası müşteri bilgileri içerebilir; güvenli bir yerde saklayın.</p><button type="button" class="primary" id="brDownload">Mevcut yedeği indir (.json)</button><p id="brCurrent" class="br-summary"></p></div>'+
 '<div class="br-panel"><h3>02 / Geri yüklenecek dosya</h3><label for="brFile">NEVISTA JSON yedeği</label><input id="brFile" type="file" accept=".json,application/json" aria-describedby="brHelp"><p class="muted" id="brHelp">Yalnız NEVISTA v2 JSON yedeği, en fazla 8 MB. Dosya sunucuya gönderilmez.</p><div id="brPreview" class="br-preview" aria-live="polite">Henüz dosya seçilmedi.</div></div></div>'+
 '<div class="br-panel br-confirm"><h3>03 / Güvenli geri yükleme</h3><p><strong>Uyarı:</strong> Geri yükleme bu tarayıcıdaki mevcut demo kayıtlarının tamamını seçtiğiniz dosyayla değiştirir. Otomatik birleştirme yapılmaz. Simülasyon açıkken geri yükleme kapalıdır.</p><label class="br-check"><input type="checkbox" id="brAgree"> Mevcut verilerimin yerini bu yedeğin alacağını anlıyorum.</label><button type="button" id="brRestore" class="primary" disabled>Doğrulanmış yedeği geri yükle</button><p id="brMessage" role="status" aria-live="polite"></p></div>';
 document.querySelector("main").append(section);
 navLabels.backuprestore="Yedek Kurtarma";
 const setMessage=s=>$("brMessage").textContent=s;
 function summary(){
  $("brCurrent").textContent=(simulation?"Simülasyon açık — önce simülasyonu kapatın. ":"")+"Şu anki kayıtlar: "+db.jobs.length+" randevu · "+db.customers.length+" müşteri · "+db.services.length+" hizmet.";
 }
 function state(){
  $("brRestore").disabled=!candidate||!downloaded||!$("brAgree").checked||simulation||Boolean(loadError);
 }
 $("brDownload").onclick=()=>{
  if(simulation)return setMessage("Simülasyon açık. Normal yedeği indirmek için önce simülasyonu kapatın.");
  if(loadError)return setMessage("Kayıt okuma hatası var. Önce mevcut veri sorununu çözün.");
  download("nevista-mevcut-yedek-"+new Date().toISOString().slice(0,10)+".json",JSON.stringify(db,null,2));
  downloaded=true;setMessage("Mevcut yedek için indirme başlatıldı. Dosyanın gerçekten kaydedildiğini kontrol edin.");
  state();
 };
 $("brAgree").onchange=state;
 $("brFile").onchange=async()=>{
  candidate=null;$("brAgree").checked=false;$("brPreview").textContent="Dosya kontrol ediliyor…";state();
  const file=$("brFile").files?.[0];
  if(!file){$("brPreview").textContent="Henüz dosya seçilmedi.";return;}
  if(file.size>LIMIT||file.size===0){$("brPreview").textContent="Dosya boş veya 8 MB sınırını aşıyor.";return;}
  try{
   const parsed=validate(JSON.parse(await file.text()));
   candidate=parsed;
   $("brPreview").replaceChildren();
   const title=document.createElement("strong");title.textContent="Doğrulandı: "+file.name;
   const detail=document.createElement("p");detail.textContent=parsed.jobs.length+" randevu · "+parsed.customers.length+" müşteri · "+parsed.services.length+" hizmet · "+parsed.staff.length+" personel · "+parsed.stock.length+" stok kalemi";
   $("brPreview").append(title,detail);
   setMessage("Dosya okunup denetlendi. Geri yükleme için mevcut yedeğinizi indirin ve onay kutusunu işaretleyin.");
  }catch(e){$("brPreview").textContent="Dosya doğrulanamadı: "+e.message;setMessage("Kayıtlar değiştirilmedi.");}
  state();
 };
 $("brRestore").onclick=()=>{
  if(!candidate||!downloaded||!$("brAgree").checked||simulation||loadError)return;
  if(!confirm("DİKKAT: Bu cihazdaki tüm NEVISTA demo kayıtları seçilen dosyayla değişecek. Devam edilsin mi?"))return;
  try{
   const text=JSON.stringify(validate(candidate));
   localStorage.setItem(KEY,text);
   setMessage("Yedek bu tarayıcıya yazıldı. Panel yeni kayıtlarla yeniden açılıyor.");
   location.reload();
  }catch(e){setMessage("Geri yükleme yapılamadı: "+e.message+". Mevcut kayıtlar değiştirilmedi veya depolama işlemi başarısız oldu.");}
 };
 const oldRender=render;render=function(){oldRender();summary();state();};
 summary();state();
})();