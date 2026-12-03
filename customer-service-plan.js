"use strict";
/* NEVISTA visitor service-selection planner. No personal data, persistence or booking.
 * Catalog service ids, prices and durations always come from SITE_CONFIG.
 */
(function(root){
 function normalize(ids,services){
  const allowed=new Set((services||[]).map(s=>s.id));
  const distinct=[...new Set(Array.isArray(ids)?ids:[])];
  return distinct.filter(id=>typeof id==="string"&&allowed.has(id)).slice(0,10);
 }
 function summary(ids,services){
  const valid=normalize(ids,services),records=valid.map(id=>services.find(s=>s.id===id));
  const price=records.reduce((n,s)=>n+(Number.isFinite(Number(s.price))?Number(s.price):0),0);
  const duration=records.reduce((n,s)=>n+(Number.isFinite(Number(s.duration))?Number(s.duration):0),0);
  return {ids:valid,records,count:records.length,price,duration};
 }
 function link(ids,services){
  const valid=normalize(ids,services);
  return "./booking.html"+(valid.length?"?hizmet="+encodeURIComponent(valid.join(",")):"");
 }
 function filterCatalog(services,{category="all",query=""}={}){
  const normalized=String(query).trim().toLocaleLowerCase("tr-TR");
  const group=String(category||"all");
  return (Array.isArray(services)?services:[]).filter(service=>{
   if(group!=="all"&&service.category!==group)return false;
   if(!normalized)return true;
   return [service.name,service.description,service.category].some(value=>
    String(value||"").toLocaleLowerCase("tr-TR").includes(normalized));
  });
 }
 const api=Object.freeze({normalize,summary,link,filterCatalog});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_SERVICE_PLAN=api;
})(typeof window!=="undefined"?window:null);