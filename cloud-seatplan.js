"use strict";
/* NEVISTA Cloud seat projection. Computes only from appointments visible under RLS.
 * Does not declare a chair truly vacant when data is truncated or access-limited.
 */
(function(root){
 const visibleStatuses=new Set(["booked","arrived","active","finished","paid","cancelled","noshow","refunded"]);
 const blocking=new Set(["booked","arrived","active","finished","paid","refunded"]);
 function seatPlan(rows,chairCount,nowMs=Date.now()){
  const count=Math.max(0,Math.min(7,Math.trunc(Number(chairCount)||0)));
  const source=Array.isArray(rows)?rows:[];
  return Array.from({length:count},(_,i)=>{
   const chair=i+1;
   const records=source.filter(j=>Number(j.chair_no)===chair&&visibleStatuses.has(j.status))
    .map(j=>({...j,startMs:Date.parse(j.starts_at),endMs:Date.parse(j.ends_at)}))
    .filter(j=>Number.isFinite(j.startMs)&&Number.isFinite(j.endMs)&&j.endMs>j.startMs)
    .sort((a,b)=>a.startMs-b.startMs);
   const activeNow=records.filter(j=>blocking.has(j.status)&&j.startMs<=nowMs&&nowMs<j.endMs)
    .sort((a,b)=>(a.status==="active"?-1:1)-(b.status==="active"?-1:1)||a.startMs-b.startMs)[0]||null;
   const next=records.find(j=>blocking.has(j.status)&&j.startMs>nowMs)||null;
   return {chair,active:activeNow,next,state:activeNow?"occupied":next?"upcoming":"no-visible-booking"};
  });
 }
 const api=Object.freeze({seatPlan});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_SEATPLAN=api;
})(typeof window!=="undefined"?window:null);