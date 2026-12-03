"use strict";
/* NEVISTA internal purchase/sales DOCUMENT DRAFTS, not legal e-invoices.
 * Money is calculated in integer kuruş, VAT rounding per line.
 */
(function(root){
 const dateValid=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
   Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(s+"T00:00:00Z").toISOString().slice(0,10)===s;
 const rates=Object.freeze([0,1,10,20]); // examples only; rates need tax-professional confirmation
 function moneyCents(value){
  const s=String(value??"");
  if(!/^(0|[1-9]\d{0,8})(?:\.\d{1,2})?$/.test(s))throw Error("Tutar en fazla iki ondalık basamaklı ve pozitif olmalı");
  const [whole,decimal=""]=s.split(".");
  return Number(whole)*100+Number(decimal.padEnd(2,"0"));
 }
 function lineTotals(line){
  const name=String(line.name||"").trim();
  if(name.length<2||name.length>160)throw Error("Kalem açıklaması 2–160 karakter olmalı");
  const qty=Number(line.quantity);
  if(!Number.isInteger(qty)||qty<1||qty>100000)throw Error("Miktar 1–100000 arasında tam sayı olmalı");
  const unit=moneyCents(line.unitPrice);
  if(unit<1)throw Error("Birim fiyat sıfır olamaz");
  const kind=line.kind==="stock"?"stock":"service";
  const sku=String(line.sku||"").trim().toUpperCase();
  if(kind==="stock"&&!/^[A-Z0-9._-]{2,32}$/.test(sku))
    throw Error("Stok ürünü için 2–32 karakter stok kodu zorunlu");
  const rate=Number(line.vatRate);
  if(!rates.includes(rate))throw Error("Geçersiz örnek KDV oranı");
  const net=unit*qty;
  if(!Number.isSafeInteger(net)||net>100000000000)throw Error("Kalem toplamı sınırı aşıldı");
  const vat=Math.round(net*rate/100);
  return {name,quantity:qty,unit,rate,net,vat,gross:net+vat,kind,sku:kind==="stock"?sku:""};
 }
 function calculate(document){
  if(!["sale","purchase"].includes(document.type))throw Error("Belge türü geçersiz");
  if(!dateValid(document.date)||!dateValid(document.dueDate)||document.dueDate<document.date)
    throw Error("Belge veya vade tarihi geçersiz");
  if(!document.contactId||typeof document.contactId!=="string")throw Error("Cari hesap seçin");
  if(!Array.isArray(document.lines)||!document.lines.length||document.lines.length>50)
    throw Error("Belgede 1–50 kalem olmalı");
  const lines=document.lines.map(lineTotals);
  const net=lines.reduce((n,x)=>n+x.net,0),vat=lines.reduce((n,x)=>n+x.vat,0);
  const gross=net+vat;
  if(!Number.isSafeInteger(gross)||gross>100000000000)throw Error("Belge toplamı sınırı aşıldı");
  return {lines,net,vat,gross};
 }
 const api=Object.freeze({dateValid,rates,moneyCents,lineTotals,calculate});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_INVOICES=api;
})(typeof window!=="undefined"?window:null);