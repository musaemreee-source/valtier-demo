"use strict";
(function(root){
 function stockMovement(invoices){
  const map=new Map(),warnings=[];
  for(const doc of invoices||[]){
   if(doc.status!=="posted")continue;
   for(const line of doc.lines||[]){
    if(line.kind!=="stock")continue;
    const sku=String(line.sku||"").trim().toUpperCase();
    const qty=Number(line.quantity);
    if(!/^[A-Z0-9._-]{2,32}$/.test(sku)||!Number.isSafeInteger(qty)||qty<1){
     warnings.push(String(doc.number||doc.id||"Belge")+": stok kodu veya miktar geçersiz");continue;
    }
    if(!["purchase","sale"].includes(doc.type)){
     warnings.push(String(doc.number||doc.id||"Belge")+": stok işlem türü geçersiz");continue;
    }
    const current=map.get(sku)||{sku,name:String(line.name||""),purchased:0,sold:0,net:0};
    if(doc.type==="purchase")current.purchased+=qty;else current.sold+=qty;
    current.net=current.purchased-current.sold;
    map.set(sku,current);
   }
  }
  const rows=[...map.values()].sort((a,b)=>a.sku.localeCompare(b.sku,"tr"));
  return {rows,warnings,negative:rows.filter(x=>x.net<0).map(x=>x.sku)};
 }
 const api=Object.freeze({stockMovement});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_INVOICE_STOCK=api;
})(typeof window!=="undefined"?window:null);