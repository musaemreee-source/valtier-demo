"use strict";
/* NEVISTA Cloud: pure Istanbul calendar projection for a salon's visible appointments. */
(function(root){
 function localDay(value){
  const d=new Date(value);
  if(!Number.isFinite(d.getTime()))return "";
  return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"})
   .format(d);
 }
 function validDay(day){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  const d=new Date(day+"T00:00:00+03:00");
  return Number.isFinite(d.getTime())&&localDay(d.toISOString())===day;
 }
 function dateRange(day){
  if(!validDay(day))throw Error("Geçerli gün seçin.");
  const start=Date.parse(day+"T00:00:00+03:00");
  return {start:new Date(start).toISOString(),end:new Date(start+86400000).toISOString()};
 }
 function timeline(rows,chairCount,day,open="09:00",close="22:00"){
  if(!validDay(day))throw Error("Geçerli gün seçin.");
  const count=Math.max(0,Math.min(7,Math.trunc(Number(chairCount)||0)));
  const parseHour=x=>/^\d{2}:\d{2}/.test(x||"")?Number(x.slice(0,2))+Number(x.slice(3,5))/60:NaN;
  let first=Math.floor(parseHour(open)),last=Math.ceil(parseHour(close));
  if(!Number.isFinite(first)||!Number.isFinite(last)||last<=first||first<0||last>24){first=9;last=22;}
  const hours=Array.from({length:last-first},(_,i)=>first+i);
  const source=(Array.isArray(rows)?rows:[]).filter(j=>
    !["cancelled","noshow"].includes(j.status)&&Number(j.chair_no)>=1&&Number(j.chair_no)<=count)
   .map(j=>({...j,_start:Date.parse(j.starts_at),_end:Date.parse(j.ends_at)}))
   .filter(j=>Number.isFinite(j._start)&&Number.isFinite(j._end)&&j._end>j._start);
  const dayStart=Date.parse(day+"T00:00:00+03:00");
  return {
   day,hours,rows:Array.from({length:count},(_,i)=>{
    const chair=i+1;
    return {chair,slots:hours.map(hour=>{
     const from=dayStart+hour*3600000,to=from+3600000;
     return {hour,appointments:source.filter(j=>Number(j.chair_no)===chair&&j._start<to&&j._end>from)};
    })};
   })
  };
 }
 const api=Object.freeze({localDay,validDay,dateRange,timeline});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_TIMELINE=api;
})(typeof window!=="undefined"?window:null);