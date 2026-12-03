"use strict";
/* NEVISTA local demo warehouse ledger; no fiscal valuation, physical truth or real database.
 * Purchases/sales from posted internal documents and manual count/transfer corrections
 * are computed deterministically, with integer units and integer kuruş.
 */
(function(root){
 const key=s=>String(s||"").trim().toUpperCase();
 const validSku=x=>/^[A-Z0-9._-]{2,32}$/.test(key(x));
 const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000000;
 const integer=n=>Number.isSafeInteger(n)&&Math.abs(n)<=1000000;
 function project({products=[],warehouses=[],invoices=[],movements=[]}={}){
  const issues=[],events=[],productMap=new Map(),warehouseMap=new Map(),balances=new Map();
  const warn=(id,reason)=>issues.push({id:String(id||"—"),reason});
  for(const p of products){
   const sku=key(p.sku),name=String(p.name||"").trim();
   if(!validSku(sku)||name.length<2||name.length>160||productMap.has(sku)){
    warn(sku,"Ürün kartı geçersiz veya stok kodu yineleniyor");continue;
   }
   productMap.set(sku,{sku,name,barcode:String(p.barcode||"").trim(),min:Math.max(0,Math.trunc(Number(p.min)||0))});
  }
  for(const w of warehouses){
   const id=String(w.id||"").trim();
   if(!id||warehouseMap.has(id)){warn(id,"Depo kimliği geçersiz/tekrarlı");continue;}
   warehouseMap.set(id,{id,name:String(w.name||id)});
  }
  if(!warehouseMap.has("main"))warehouseMap.set("main",{id:"main",name:"Ana Depo"});
  const add=(event)=>{
   if(!validSku(event.sku)||!integer(event.quantity)||!event.quantity ||
    !warehouseMap.has(event.warehouseId)){
    warn(event.ref,"Hareket kodu, miktarı veya deposu hatalı");return;
   }
   events.push(event);
  };
  for(const doc of invoices){
   if(doc.status!=="posted")continue;
   if(!["purchase","sale"].includes(doc.type)){warn(doc.id,"Belge türü geçersiz");continue;}
   for(const [i,line] of (doc.lines||[]).entries()){
    if(line.kind!=="stock")continue;
    const sku=key(line.sku),qty=Number(line.quantity);
    if(!productMap.has(sku)){
     warn(doc.number||doc.id,"Kartsız stok kodu "+sku+"; miktar bilinçli olarak dahil edilmedi");continue;
    }
    if(!money(line.net)){warn(doc.number||doc.id,"Belge stok net bedeli geçersiz");continue;}
    add({ref:"F-"+doc.id+"-"+i,sku,warehouseId:line.warehouseId||"main",
     quantity:doc.type==="purchase"?qty:-qty,
     cost:doc.type==="purchase"?line.net:null,
     date:doc.date||"",kind:doc.type});
   }
  }
  for(const movement of movements){
   if(!["adjustment","transfer-out","transfer-in"].includes(movement.kind)){
    warn(movement.id,"Hareket türü geçersiz");continue;
   }
   add({ref:movement.id,sku:key(movement.sku),warehouseId:movement.warehouseId,
    quantity:Number(movement.quantity),cost:null,date:movement.date||"",kind:movement.kind});
  }
  // No economic cost assigned to inventory counts or inter-warehouse transfers here.
  // Unit weighted acquisition price is *indicative*; inventory valuation is not official.
  const aggregate=new Map();
  for(const p of productMap.values())aggregate.set(p.sku,{sku:p.sku,name:p.name,
   inbound:0,outbound:0,onHand:0,purchaseValue:0,purchased:0,sold:0,min:p.min});
  for(const event of events){
   const k=event.warehouseId+"|"+event.sku;
   if(!balances.has(k))balances.set(k,{warehouseId:event.warehouseId,sku:event.sku,inbound:0,outbound:0,quantity:0});
   const target=balances.get(k),sum=aggregate.get(event.sku);
   if(event.quantity>0){target.inbound+=event.quantity;sum.inbound+=event.quantity;}
   else{target.outbound+=-event.quantity;sum.outbound+=-event.quantity;}
   target.quantity+=event.quantity;sum.onHand+=event.quantity;
   if(event.kind==="purchase"){sum.purchaseValue+=event.cost;sum.purchased+=event.quantity;}
   if(event.kind==="sale")sum.sold+=-event.quantity;
  }
  for(const record of balances.values()){
   if(record.quantity<0)warn(record.sku,"Depo "+record.warehouseId+" net miktarı negatif; açılış/depo hareketleri eksik olabilir");
  }
  const items=[...aggregate.values()].sort((a,b)=>a.sku.localeCompare(b.sku,"tr"));
  for(const item of items){
   item.indicativeUnitCost=item.purchased?Math.round(item.purchaseValue/item.purchased):null;
   item.low=item.onHand<=item.min;
  }
  return {items,balances:[...balances.values()],events,issues,
   products:[...productMap.values()],warehouses:[...warehouseMap.values()]};
 }
 function validateMovement(input,projection){
  const sku=key(input.sku),warehouseId=String(input.warehouseId||"");
  if(!projection.products.some(p=>p.sku===sku))throw Error("Ürün kartı bulunamadı");
  if(!projection.warehouses.some(w=>w.id===warehouseId))throw Error("Depo bulunamadı");
  const count=Number(input.quantity);
  if(!integer(count)||!count)throw Error("Hareket miktarı tam sayı ve sıfırdan farklı olmalı");
  const actual=projection.balances.find(x=>x.sku===sku&&x.warehouseId===warehouseId)?.quantity||0;
  if(input.kind==="adjustment"){
   if(actual+count<0)throw Error("Sayım düzeltmesi net miktarı eksiye indiremez");
   return [{kind:"adjustment",warehouseId,sku,quantity:count}];
  }
  if(input.kind==="transfer"){
   const to=String(input.toWarehouse||"");
   if(!projection.warehouses.some(w=>w.id===to)||to===warehouseId||count<=0)
    throw Error("Virman hedefi veya miktarı geçersiz");
   if(actual<count)throw Error("Depoda yeterli net miktar yok");
   return [
    {kind:"transfer-out",warehouseId,sku,quantity:-count},
    {kind:"transfer-in",warehouseId:to,sku,quantity:count}
   ];
  }
  throw Error("Desteklenmeyen depo hareketi");
 }
 const api=Object.freeze({project,validateMovement,validSku});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_STOCK=api;
})(typeof window!=="undefined"?window:null);