"use strict";
/* Public website only. Local transient selection; no tracking or saved personal details. */
(() => {
 const api=window.NEVISTA_SERVICE_PLAN,services=window.SITE_CONFIG?.services||[];
 if(!api||!document.getElementById("servicePlan"))return;
 const $=id=>document.getElementById(id);
 const chosen=new Set();
 const format=amount=>Number(amount).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0});
 const make=(tag,text,cls)=>{
  const e=document.createElement(tag);
  if(text!==undefined&&text!==null)e.textContent=String(text);
  if(cls)e.className=cls;
  return e;
 };
 function render(){
  const state=api.summary([...chosen],services);
  $("servicePlanCount").textContent=state.count+" hizmet";
  $("servicePlanPrice").textContent=state.count?format(state.price):"—";
  $("servicePlanDuration").textContent=state.count?state.duration+" dakika":"—";
  const list=$("servicePlanItems");list.replaceChildren();
  if(!state.count)list.append(make("p","Yukarıdan istediğiniz hizmetleri ekleyin.","service-plan-empty"));
  for(const svc of state.records){
   const item=make("div",null,"service-plan-item");
   item.append(make("span",svc.name),make("small",format(svc.price)+" · "+svc.duration+" dk"));
   const remove=make("button","Kaldır","service-plan-remove");
   remove.type="button";remove.setAttribute("aria-label",svc.name+" hizmetini çıkar");
   remove.onclick=()=>{chosen.delete(svc.id);render();};
   item.append(remove);list.append(item);
  }
  const link=$("servicePlanBooking");link.href=api.link(state.ids,services);
  link.classList.toggle("is-empty",!state.count);
  link.setAttribute("aria-disabled",String(!state.count));
  link.tabIndex=state.count?0:-1;
  for(const button of document.querySelectorAll("[data-plan-service]")){
   const active=chosen.has(button.dataset.planService);
   button.textContent=active?"✓ Eklendi":"+ Ekle";
   button.classList.toggle("is-selected",active);
   button.setAttribute("aria-pressed",String(active));
  }
  $("servicePlanClear").disabled=!state.count;
  const mobile=document.querySelector(".customer-mobile-cta");
  if(mobile){
   const action=mobile.querySelector("a"),caption=mobile.querySelector("small");
   if(action&&caption){
    if(state.count){
     action.href=api.link(state.ids,services);
     action.textContent=state.count+" hizmetle devam et ↗";
     caption.textContent=state.duration+" dk · "+format(state.price)+" (örnek)";
    }else{
     action.href="./booking.html";
     action.textContent="Randevu Talep Et ↗";
     caption.textContent="Bir sonraki bakımın için";
    }
   }
  }
 }
 // site.js renders services before this deferred script executes.
 for(const row of document.querySelectorAll(".service-line")){
  const existing=row.querySelector(".service-select");
  if(!existing)continue;
  const url=new URL(existing.href,location.href);
  const id=url.searchParams.get("hizmet");
  if(!services.some(s=>s.id===id))continue;
  const button=make("button","+ Ekle","service-add");
  button.type="button";
  button.dataset.planService=id;
  button.setAttribute("aria-label","Bakım planına ekle: "+services.find(s=>s.id===id).name);
  button.onclick=()=>{
   if(chosen.has(id))chosen.delete(id);
   else if(chosen.size<10)chosen.add(id);
   else return;
   render();
  };
  row.insertBefore(button,existing);
 }
 for(const card of document.querySelectorAll(".featured-card")){
  const url=new URL(card.href,location.href),id=url.searchParams.get("hizmet");
  if(!services.some(s=>s.id===id))continue;
  const button=make("button","+ Plana ekle","featured-add");
  button.type="button";
  button.dataset.planService=id;
  button.setAttribute("aria-label","Bakım planına ekle: "+services.find(s=>s.id===id).name);
  button.onclick=e=>{
   e.preventDefault();e.stopPropagation();
   if(chosen.has(id))chosen.delete(id);
   else if(chosen.size<10)chosen.add(id);
   render();
  };
  card.parentElement.insertBefore(button,card.nextSibling);
 }
 let activeCategory="all";
 const searchInput=$("serviceSearch");
 const categoryButtons=[...document.querySelectorAll("[data-service-category]")];
 function updateServiceCatalog(){
  const matched=api.filterCatalog(services,{category:activeCategory,query:searchInput.value});
  const ids=new Set(matched.map(service=>service.id));
  let visible=0;
  for(const group of document.querySelectorAll("#serviceGroups .service-group")){
   let groupVisible=0;
   for(const row of group.querySelectorAll(".service-line")){
    const id=new URL(row.querySelector(".service-select").href,location.href).searchParams.get("hizmet");
    row.hidden=!ids.has(id);
    if(!row.hidden){groupVisible++;visible++;}
   }
   for(const card of group.querySelectorAll(".featured-card")){
    const id=new URL(card.href,location.href).searchParams.get("hizmet");
    const shown=ids.has(id);
    card.hidden=!shown;
    const next=card.nextElementSibling;
    if(next?.classList.contains("featured-add"))next.hidden=!shown;
    if(shown){groupVisible++;visible++;}
   }
   group.hidden=groupVisible===0;
  }
  for(const button of categoryButtons){
   const current=button.dataset.serviceCategory===activeCategory;
   button.classList.toggle("active",current);
   button.setAttribute("aria-pressed",String(current));
  }
  $("serviceSearchStatus").textContent=visible
   ?visible+" hizmet gösteriliyor. İstediğinizi bakım planına ekleyebilirsiniz."
   :"Aramanızla eşleşen hizmet bulunamadı. Başka bir kelime deneyin.";
 }
 searchInput.addEventListener("input",updateServiceCatalog);
 for(const button of categoryButtons)button.onclick=()=>{
  activeCategory=button.dataset.serviceCategory;
  updateServiceCatalog();
 };
 updateServiceCatalog();
 $("servicePlanClear").onclick=()=>{chosen.clear();render();};
 $("servicePlanBooking").addEventListener("click",e=>{
  if(!chosen.size)e.preventDefault();
 });
 render();
})();