"use strict";
/* NEVISTA Cloud date domain: pure, testable Istanbul local-time conversion.
   Does not talk to network, browser storage or credentials. */
(function(root){
 function appointmentTimes(value,minutes,nowMs=Date.now()){
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))
   throw Error("Geçerli tarih ve saat girin.");
  if(!Number.isInteger(minutes)||minutes<10||minutes>480)
   throw Error("Süre 10–480 dakika olmalı.");
  const [year,month,day,hour,minute]=[
   Number(value.slice(0,4)),Number(value.slice(5,7)),Number(value.slice(8,10)),
   Number(value.slice(11,13)),Number(value.slice(14,16))
  ];
  if(month<1||month>12||day<1||day>31||hour>23||minute>59)
   throw Error("Tarih veya saat geçersiz.");
  // Europe/Istanbul is UTC+03:00 year-round since 2016.
  const start=new Date(value+":00+03:00");
  if(!Number.isFinite(start.getTime()))
   throw Error("Tarih veya saat geçersiz.");
  const check=new Date(start.getTime()+3*3600000);
  if(check.getUTCFullYear()!==year||check.getUTCMonth()+1!==month||
   check.getUTCDate()!==day||check.getUTCHours()!==hour||check.getUTCMinutes()!==minute)
   throw Error("Takvimde bulunmayan tarih veya saat.");
  if(start.getTime()<=nowMs)throw Error("Başlangıç tarihi gelecekte olmalı.");
  return {start:start.toISOString(),end:new Date(start.getTime()+minutes*60000).toISOString()};
 }
 const api=Object.freeze({appointmentTimes});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_DOMAIN=api;
})(typeof window!=="undefined"?window:null);