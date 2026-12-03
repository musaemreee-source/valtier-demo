"use strict";
/* NEVISTA: customer-controlled service favorites.
 * Only service IDs are saved on this device, never identity, phone, date or appointment.
 */
(function(root){
 const storageKey="nevista_favorite_services_v1";
 function validIds(items,catalog){
  const allowed=new Set((Array.isArray(catalog)?catalog:[]).map(item=>item.id));
  return [...new Set((Array.isArray(items)?items:[]).filter(id=>
   typeof id==="string"&&id.length<=60&&allowed.has(id)))].slice(0,8);
 }
 function read(catalog,storage){
  try{
   const raw=(storage||(typeof localStorage!=="undefined"?localStorage:null))?.getItem(storageKey);
   if(!raw)return [];
   const parsed=JSON.parse(raw);
   if(!parsed||parsed.version!==1)return [];
   return validIds(parsed.ids,catalog);
  }catch{return [];}
 }
 function write(ids,catalog,storage){
  const safe=validIds(ids,catalog);
  try{
   const target=storage||(typeof localStorage!=="undefined"?localStorage:null);
   if(!target)return false;
   if(safe.length)target.setItem(storageKey,JSON.stringify({version:1,ids:safe}));
   else target.removeItem(storageKey);
   return true;
  }catch{return false;}
 }
 const api=Object.freeze({storageKey,validIds,read,write});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_FAVORITES=api;
})(typeof window!=="undefined"?window:null);