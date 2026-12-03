"use strict";
const cfg=window.SITE_CONFIG;
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money=n=>Number(n).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0});
const wa="https://wa.me/"+cfg.whatsapp;
/* Gizli bölümler üst menü, mobil menü ve alt bilgi bağlantılarında da gizlenir. */
const sectionVisibility={"ustalar":cfg.showTeam===true,"galeri":cfg.showGallery===true,"yorumlar":cfg.showReviews===true,"ulasim":cfg.showMap===true};
for(const [sectionId,enabled] of Object.entries(sectionVisibility)){
 const section=document.getElementById(sectionId);
 if(section){section.hidden=!enabled;section.setAttribute("aria-hidden",String(!enabled));}
 document.querySelectorAll('a[href="#'+sectionId+'"]').forEach(a=>{a.hidden=!enabled;});
}

if(location.search){const u=new URL(location.href);for(const k of [...u.searchParams.keys()])if(k.startsWith("utm_"))u.searchParams.delete(k);history.replaceState({},"",u.pathname+u.search+u.hash);}
function icon(name){
 const p={
 hand:'<path d="M7 11V5a1.5 1.5 0 0 1 3 0v4-6a1.5 1.5 0 0 1 3 0v6-4a1.5 1.5 0 0 1 3 0v5-2a1.5 1.5 0 0 1 3 0v7c0 4-3 6-7 6h-1c-4 0-6-2-7-5l-1-3c-.6-2 2-3 3-1l2 3"/>',
 foot:'<ellipse cx="13" cy="15" rx="6" ry="5"/><circle cx="6" cy="8" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="13" cy="4" r="1"/><circle cx="17" cy="6" r="1"/>',
 scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l12 12M8 16L20 4"/>',
 razor:'<path d="M4 5h16M8 5v12l-3 3M15 5v7M8 11h8"/>',
 comb:'<path d="M3 6h18v7H3zM6 13v7m3-7v7m3-7v7m3-7v7m3-7v7"/>',
 drop:'<path d="M12 2c-3 5-7 9-7 13a7 7 0 0 0 14 0c0-4-4-8-7-13z"/>',
 brush:'<path d="M3 20l7-7m1-1 8-8 2 2-8 8-4 1-1-4z"/>',
 eye:'<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
 star:'<path d="M12 2l3 7 7 1-5.5 5 1.5 7-6-4-6 4 1.5-7L2 10l7-1z"/>',
 diamond:'<path d="M6 3h12l4 7-10 12L2 10zM2 10h20M6 3l6 19L18 3"/>',
 spark:'<path d="M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z"/>',
 leaf:'<path d="M20 4C8 4 4 9 4 16a4 4 0 0 0 4 4c7 0 12-4 12-16zM5 19l10-10"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>'
 };return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">'+(p[name]||p.spark)+'</svg>';
}
function photo(src,label){return src?'<img src="'+esc(src)+'" alt="'+esc(label)+'" loading="lazy">':'<div class="photo-placeholder" aria-label="'+esc(label)+'"></div>';}
document.title=cfg.name+" | "+cfg.subtitle;
document.querySelectorAll(".brand-name").forEach(e=>{if(e.firstChild)e.firstChild.textContent=cfg.name;});
const name=$("heroTitle");if(name)name.innerHTML=esc(cfg.name)+"<span>.</span>";
$("slogan").textContent=cfg.slogan;$("loyaltyText").textContent=cfg.loyalty;$("year").textContent=new Date().getFullYear();
for(const id of ["heroWa","footerWa","floatingWa"])$(id).href=wa;
if(cfg.heroImage&&cfg.heroImage.trim()){document.querySelector(".hero").classList.remove("hero--no-photo");$("heroPhoto").style.backgroundImage='url("'+cfg.heroImage.trim().replace(/["'()]/g,"")+'")';}
else document.querySelector(".hero").classList.add("hero--no-photo");
const quickService=$("heroQuickService"),quickBarber=$("heroQuickBarber");
if(quickService&&quickBarber){
 for(const service of cfg.services){
  const option=document.createElement("option");
  option.value=service.id;option.textContent=service.name+" · "+money(service.price)+" (örnek)";
  quickService.append(option);
 }
 for(const master of cfg.masters){
  const option=document.createElement("option");
  option.value=master.name;option.textContent=master.name;
  quickBarber.append(option);
 }
 $("heroQuickForm").addEventListener("submit",event=>{
  event.preventDefault();
  if(!cfg.services.some(service=>service.id===quickService.value)){
   quickService.focus();return;
  }
  const params=new URLSearchParams({hizmet:quickService.value});
  if(cfg.masters.some(master=>master.name===quickBarber.value))
   params.set("usta",quickBarber.value);
  location.assign("./booking.html?"+params.toString());
 });
}
$("serviceGroups").innerHTML=["Saç & Sakal","Bakım","Özel Günler"].map(group=>{
 const items=cfg.services.filter(s=>s.category===group);
 const normalItems=group==='Özel Günler'?items.filter(s=>!s.featured):items;
 return '<article class="service-group"><h3>'+esc(group)+'</h3>'+normalItems.map(s=>'<div class="service-line">'+icon(s.icon)+'<div class="service-line-main"><strong>'+esc(s.name)+'</strong><p>'+esc(s.description)+' · '+s.duration+' dk</p></div><b class="price">'+money(s.price)+'</b><a class="service-select" href="./booking.html?hizmet='+encodeURIComponent(s.id)+'" aria-label="'+esc(s.name)+' hizmetini seçerek randevu talebi oluştur">Seç <span aria-hidden="true">↗</span></a></div>').join("")+(group==="Özel Günler"?'<div class="featured-grid">'+items.filter(s=>s.featured).map(s=>'<a class="featured-card" href="./booking.html?hizmet='+encodeURIComponent(s.id)+'" aria-label="'+esc(s.name)+' için randevu talebi oluştur"><div class="eyebrow">ÖZEL DENEYİM</div><h4>'+esc(s.name)+'</h4><p>'+esc(s.description)+'</p><b class="price">'+money(s.price)+'</b></a>').join("")+'</div>':"")+'</article>';
}).join("");
const savedFavoriteIds=window.NEVISTA_FAVORITES?.read(cfg.services)||[];
if(savedFavoriteIds.length){
 const savedServices=cfg.services.filter(x=>savedFavoriteIds.includes(x.id));
 if(savedServices.length){
  $("favoriteReturnServices").textContent=savedServices.map(x=>x.name).join(" · ");
  $("favoriteReturnLink").href="./booking.html?hizmet="+encodeURIComponent(savedFavoriteIds.join(","));
  $("favoriteReturn").hidden=false;
 }
}
$("mastersGrid").innerHTML=cfg.masters.map(m=>{
 const initial=(m.name||"").trim().charAt(0).toLocaleUpperCase("tr-TR");
 const portrait=m.photo?photo(m.photo,m.name):'<div class="master-monogram" aria-label="'+esc(m.name)+'">'+esc(initial)+'</div>';
 const details=[m.experience,m.expertise].filter(x=>typeof x==="string"&&x.trim()).join(" · ");
 return '<article class="master-card master-card--editorial"><div class="master-photo">'+portrait+'<span class="master-photo-label">NEVISTA / USTA PROFİLİ</span></div><div class="master-card-body"><span class="eyebrow">USTALIK & ÖZEN</span><h3>'+esc(m.name)+'</h3>'+(details?'<p class="master-specialty">'+esc(details)+'</p>':'')+'<a class="master-booking" href="./booking.html?usta='+encodeURIComponent(m.name)+'" aria-label="'+esc(m.name)+' için randevu talep et">Bu ustayı seç <span aria-hidden="true">↗</span></a></div></article>';
}).join("");
$("galleryGrid").innerHTML=cfg.gallery.map(g=>'<article class="gallery-card"><div class="gallery-images"><div class="gallery-image">'+(g.before?photo(g.before,"Önceki kesim"):"")+'<span>ÖNCE</span></div><div class="gallery-image">'+(g.after?photo(g.after,"Sonraki kesim"):"")+'<span>SONRA</span></div></div><p>'+esc(g.title)+'</p></article>').join("");
const reviews=cfg.reviews.filter(r=>r.consent===true);
$("reviewGrid").innerHTML=reviews.length?reviews.map(r=>'<article class="review-card"><div class="stars">'+('★'.repeat(Math.min(5,Math.max(1,Number(r.stars||5)))))+'</div><p>'+esc(r.text)+'</p><small>'+esc(r.name)+'</small></article>').join(""):'<div class="review-empty">Gerçek ve izinli müşteri yorumları yakında burada yayımlanacak.</div>';
if(cfg.googleReviews){$("googleReviewLink").href=cfg.googleReviews;$("googleReviewLink").hidden=false;}
$("addressText").textContent=cfg.address;
const days=["Pazar","Pazartesi","Salı","Çarşamba","Perşembe","Cuma","Cumartesi"];
$("openingTimes").innerHTML=days.map((d,i)=>'<div class="summary-line"><span>'+d+'</span><b>'+(cfg.closedDays.includes(i)?"Kapalı":cfg.open+" – "+cfg.close)+'</b></div>').join("");
if(cfg.mapsEmbed&&/^https:\/\/www\.google\.com\/maps\/embed/.test(cfg.mapsEmbed)){const frame=document.createElement("iframe");frame.loading="lazy";frame.referrerPolicy="no-referrer-when-downgrade";frame.title="Salonun Google Harita konumu";frame.src=cfg.mapsEmbed;$("mapHolder").replaceChildren(frame);}
if(cfg.mapsDirections){$("directionsLink").href=cfg.mapsDirections;$("directionsLink").hidden=false;}
if(cfg.instagram){$("instagramLink").href=cfg.instagram;$("instagramLink").hidden=false;}
for(const id of ["phoneLink","footerPhone"]){$(id).href="tel:+"+cfg.whatsapp;$(id).textContent=cfg.phone;}
const schema={"@context":"https://schema.org","@type":"HairSalon",name:cfg.name,description:cfg.description,telephone:"+"+cfg.whatsapp,url:location.origin+location.pathname,priceRange:"₺₺"};
if(cfg.address!=="Adres henüz eklenmedi")schema.address={"@type":"PostalAddress",streetAddress:cfg.address,addressCountry:"TR"};
$("salonSchema").textContent=JSON.stringify(schema);
try{if(!sessionStorage.getItem("nevistaIntroSeen")&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){sessionStorage.setItem("nevistaIntroSeen","1");$("introOverlay").classList.add("play");setTimeout(()=>$("introOverlay").remove(),1200);}}catch(e){}

/* Mobil tam ekran gezinme: erişilebilir açık/kapalı durumu ve odak yönetimi. */
const menuBtn=document.getElementById("mobileMenuToggle");
const mobileNav=document.getElementById("mobileNav");
if(menuBtn&&mobileNav){
 const closeMenu=()=>{mobileNav.hidden=true;menuBtn.setAttribute("aria-expanded","false");document.body.classList.remove("menu-open");menuBtn.focus({preventScroll:true});};
 menuBtn.addEventListener("click",()=>{
  const isOpen=menuBtn.getAttribute("aria-expanded")==="true";
  if(isOpen)closeMenu();
  else{mobileNav.hidden=false;menuBtn.setAttribute("aria-expanded","true");document.body.classList.add("menu-open");mobileNav.querySelector("a")?.focus();}
 });
 mobileNav.querySelectorAll("a").forEach(a=>a.addEventListener("click",()=>{mobileNav.hidden=true;menuBtn.setAttribute("aria-expanded","false");document.body.classList.remove("menu-open");}));
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!mobileNav.hidden)closeMenu();});
 const wider=window.matchMedia("(min-width: 851px)");
 wider.addEventListener("change",e=>{if(e.matches&&!mobileNav.hidden)closeMenu();});
}
if("IntersectionObserver" in window&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){const io=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add("visible");io.unobserve(e.target);}}),{threshold:.08});document.querySelectorAll(".reveal").forEach(e=>{e.classList.add("ready");io.observe(e);});}
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
