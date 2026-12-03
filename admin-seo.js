"use strict";
/* NEVISTA SEO draft and launch export, not connected to Search Console. */
(() => {
 const core=window.NEVISTA_SEO_CORE;
 if(!core)return;
 const $=id=>document.getElementById(id);
 const nav=document.querySelector("nav"),main=document.querySelector("main");
 const btn=document.createElement("button");btn.id="n-seo";
 btn.textContent="◈ SEO Operasyon Merkezi";btn.onclick=()=>tab("seo");
 const nearby=$("n-insights")||$("n-reports");
 if(nearby)nearby.after(btn);else nav.append(btn);
 const section=document.createElement("section");section.id="seo";
 section.innerHTML=
 '<div class="seo-hero"><div><div class="eyebrow">NEVISTA / MARKA VE GÖRÜNÜRLÜK</div>'+
 '<h2>SEO Operasyon Merkezi.</h2><p>Domain, arama görünürlüğü ve yayın hazırlığı tek yerde.</p></div>'+
 '<span>YAYIN HAZIRLIĞI</span></div>'+
 '<p class="seo-warning">Bu panel yalnız teknik SEO hazırlığını hesaplar. Google sıralaması, trafik ve Search Console verileri bağlı değildir. Taslak kayıtlar bu tarayıcıda kalır; web sitesine otomatik uygulanmaz.</p>'+
 '<div class="seo-metrics" id="seoMetrics"></div>'+
 '<div class="seo-columns"><div class="seo-panel"><h3>Alan adı & arama sonucu</h3>'+
 '<form id="seoForm"><label for="seoDomain">HTTPS alan adı</label><input id="seoDomain" type="text" placeholder="orneksalon.com" required>'+
 '<label for="seoTitle">Sayfa başlığı</label><input id="seoTitle" maxlength="100" required>'+
 '<label for="seoDescription">Meta açıklaması</label><textarea id="seoDescription" maxlength="240" rows="4" required></textarea>'+
 '<label for="seoAddress">Gerçek salon adresi (bilinmiyorsa boş)</label><input id="seoAddress" maxlength="250" placeholder="Sokak, ilçe, şehir">'+
 '<label for="seoPhone">Telefon</label><input id="seoPhone" type="tel" maxlength="40">'+
 '<label for="seoProfile">Google İşletme Profili adresi</label><input id="seoProfile" type="url" placeholder="https://...">'+
 '<label class="seo-inline"><input id="seoVerified" type="checkbox">Search Console alan adı doğrulaması tamamlandı</label>'+
 '<button class="primary" type="submit">SEO taslağını kaydet</button></form><p id="seoFeedback" role="status"></p></div>'+
 '<div class="seo-panel"><h3>Yayın denetimi</h3><div id="seoChecks"></div>'+
 '<div class="seo-preview"><small>Arama sonucu önizlemesi · temsili</small>'+
 '<strong id="seoPreviewTitle"></strong><span id="seoPreviewUrl"></span><p id="seoPreviewDesc"></p></div></div></div>'+
 '<div class="seo-panel seo-export"><h3>Yayına çıkış dosyaları</h3>'+
 '<p>Domain alındığında sitemap, robots ve canonical adresleri hazırlanır. Dosyaları indirmek siteye yayınlamak anlamına gelmez.</p>'+
 '<div class="seo-actions"><button id="seoSitemap" type="button">Sitemap XML</button>'+
 '<button id="seoRobots" type="button">Robots TXT</button><button id="seoCanonical" type="button">Canonical JSON</button>'+
 '<button id="seoSchema" type="button">LocalBusiness JSON-LD</button></div>'+
 '<p id="seoExportStatus" role="status"></p></div>'+
 '<div class="seo-panel"><h3>Domain sonrası yapılacaklar</h3><ol class="seo-steps">'+
 '<li>Alan adını GitHub Pages özel alan adına bağla; DNS ve HTTPS doğrulaması yap.</li>'+
 '<li>Gerçek işletme adresi ve iletişim bilgilerini kamuya açık sitede doğrula.</li>'+
 '<li>Sitemap, robots, canonical ve doğrulanmış schema bilgilerini depoya uygula.</li>'+
 '<li>Google Search Console mülkiyet doğrulaması yap, sitemap gönder ve indeks durumunu kontrol et.</li>'+
 '<li>Gerçek rezervasyon ve tahsilat için sunucu kimlik doğrulamasını ve veri koruma kontrollerini bitir.</li>'+
 '</ol></div>';
 main.append(section);
 if(typeof navLabels!=="undefined")navLabels.seo="SEO Operasyon Merkezi";
 const storeKey="nevista_seo_draft_v1";
 let saved={};try{saved=JSON.parse(localStorage.getItem(storeKey)||"{}")||{};}catch(e){}
 const defaults={
  domain:"",title:"NEVISTA | Erkek Bakım Atölyesi",
  description:"NEVISTA erkek bakım atölyesinde saç kesimi, sakal tıraşı ve kişisel bakım hizmetlerini keşfedin. Randevu talebi için bizimle iletişime geçin.",
  address:"",phone:window.SITE_CONFIG?.phone||"",googleBusiness:"",verified:false
 };
 const fields={domain:"seoDomain",title:"seoTitle",description:"seoDescription",
  address:"seoAddress",phone:"seoPhone",googleBusiness:"seoProfile",verified:"seoVerified"};
 for(const [key,id] of Object.entries(fields))$(id)[key==="verified"?"checked":"value"]=saved[key]??defaults[key];
 const data=()=>Object.fromEntries(Object.entries(fields).map(([k,id])=>[k,
  k==="verified"?$(id).checked:$(id).value.trim()]));
 const mk=(tag,value,cls)=>{const el=document.createElement(tag);if(value!=null)el.textContent=String(value);if(cls)el.className=cls;return el;};
 function paint(){
  const draft=data(),report=core.check(draft);
  $("seoMetrics").replaceChildren();
  for(const [label,value,sub] of [
   ["Domain",report.base?"Tanımlı":"Bekliyor","HTTPS alan adı"],
   ["Arama sayfası","2","Kamuya açık indeks planı"],
   ["Engelleyici",report.issues.filter(x=>x.severity==="blocking").length,"Yayın öncesi eksik"],
   ["SEO durumu",report.ready?"Denetime hazır":"Eksikler var","Sıralama garantisi yok"]
  ]){
   const tile=mk("div",null,"seo-metric");
   tile.append(mk("small",label),mk("strong",value),mk("span",sub));$("seoMetrics").append(tile);
  }
  const checks=$("seoChecks");checks.replaceChildren();
  for(const item of [
   {label:"Kamuya açık ana sayfa ve randevu sayfası",ok:true},
   {label:"Yönetim ekranları için noindex",ok:true},
   ...report.issues.map(x=>({label:x.label,ok:false}))
  ]){
   const line=mk("div",null,"seo-check");
   line.append(mk("b",item.ok?"✓":"!"),mk("span",item.label));checks.append(line);
  }
  $("seoPreviewTitle").textContent=draft.title||"NEVISTA";
  $("seoPreviewUrl").textContent=report.base||"Alan adı bekleniyor";
  $("seoPreviewDesc").textContent=draft.description||"Meta açıklaması girin.";
  $("seoExportStatus").textContent=report.base?"Dosya taslakları üretilebilir. Otomatik yayın yapılmaz.":"Alan adını girince yayın dosyaları hazırlanabilir.";
 }
 $("seoForm").onsubmit=e=>{
  e.preventDefault();
  try{localStorage.setItem(storeKey,JSON.stringify(data()));
   $("seoFeedback").textContent="Taslak bu tarayıcıda kaydedildi; gerçek site henüz güncellenmedi.";
  }catch(e){$("seoFeedback").textContent="Taslak kaydedilemedi.";}
  paint();
 };
 section.querySelectorAll("input,textarea").forEach(x=>{x.addEventListener("input",paint);x.addEventListener("change",paint);});
 function download(name,contents,mime){
  const uri=URL.createObjectURL(new Blob([contents],{type:mime}));
  const a=document.createElement("a");a.href=uri;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000);
 }
 function exportFile(kind){
  let p;try{p=core.plan(data());}catch(e){$("seoExportStatus").textContent=e.message;return;}
  const files={
   sitemap:["sitemap.xml",p.sitemap,"application/xml"],
   robots:["robots.txt",p.robots,"text/plain"],
   canonical:["canonical-plan.json",JSON.stringify(p.canonical,null,2),"application/json"],
   schema:["localbusiness.json",p.schema,"application/ld+json"]
  };
  download(...files[kind]);
  $("seoExportStatus").textContent=files[kind][0]+" indirildi. Siteye yayımlanmadı.";
 }
 for(const [id,kind] of [
  ["seoSitemap","sitemap"],["seoRobots","robots"],
  ["seoCanonical","canonical"],["seoSchema","schema"]
 ])$(id).onclick=()=>exportFile(kind);
 paint();
})();