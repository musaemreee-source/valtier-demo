"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const core=require("../admin-invoice-core.js");
const ledger=require("../admin-ledger-core.js");
const date="2026-12-03";
const invoice=(type="sale")=>({
 id:"invoice-1",number:"NV-IC-000001",status:"posted",
 type,contactId:"customer-1",date,dueDate:"2026-12-20",
 lines:[{name:"Saç kesimi",quantity:2,unitPrice:"100.00",vatRate:20,kind:"service"},
  {name:"Ürün",sku:"URUN-1",quantity:1,unitPrice:"50.00",vatRate:10,kind:"stock"}]
});
test("Calculate line VAT in integer kuruş and aggregate across multiple rates",()=>{
 const result=core.calculate(invoice());
 assert.equal(result.net,25000);
 assert.equal(result.vat,4500);
 assert.equal(result.gross,29500);
 assert.deepEqual(result.lines.map(x=>x.gross),[24000,5500]);
});
test("Per-line VAT rounded only once at the line boundary",()=>{
 const result=core.calculate({type:"purchase",contactId:"c",date,dueDate:date,
 lines:[{name:"Malzeme",quantity:3,unitPrice:"0.05",vatRate:20}]});
 assert.equal(result.net,15);assert.equal(result.vat,3);assert.equal(result.gross,18);
});
test("Reject invalid invoice dates, quantity, rates and sub-kurus prices",()=>{
 for(const wrong of [
  {date:"2026-02-30"},
  {dueDate:"2026-12-01"},
  {lines:[{name:"Bir kalem",quantity:1.5,unitPrice:"100",vatRate:20}]},
  {lines:[{name:"Bir kalem",quantity:1,unitPrice:"100.001",vatRate:20}]},
  {lines:[{name:"Bir kalem",quantity:1,unitPrice:"100",vatRate:99}]},
  {contactId:""}
 ])assert.throws(()=>core.calculate({...invoice(),...wrong}));
});
test("Sales posted to cari use net revenue and distinct output VAT, not gross revenue",()=>{
 const doc=invoice(),t=core.calculate(doc);
 const stored={...doc,lines:t.lines.map(x=>({
  ...x,unitPrice:(x.unit/100).toFixed(2),vatRate:x.rate
 })),gross:t.gross,net:t.net,vat:t.vat};
 const p=ledger.project({
  invoices:[stored],
  dues:[{id:"due-1",type:"receivable",invoiceId:doc.id,
   amount:t.gross/100,createdAt:date+"T10:00:00Z"}]
 });
 assert.equal(p.warnings.length,0);
 assert.equal(p.trial.find(x=>x.code==="120").debit,29500);
 assert.equal(p.trial.find(x=>x.code==="600").credit,25000);
 assert.equal(p.trial.find(x=>x.code==="391").credit,4500);
 assert.equal(p.totalDebit,p.totalCredit);
});
test("Purchases debit operating expense and input VAT separately",()=>{
 const doc=invoice("purchase"),t=core.calculate(doc);
 const stored={...doc,lines:t.lines.map(x=>({...x,unitPrice:(x.unit/100).toFixed(2),vatRate:x.rate})),
  gross:t.gross,net:t.net,vat:t.vat};
 const p=ledger.project({invoices:[stored],dues:[{
  id:"due-2",invoiceId:doc.id,type:"payable",amount:t.gross/100,
  createdAt:date+"T10:00:00Z"
 }]});
 assert.equal(p.warnings.length,0);
 assert.equal(p.trial.find(x=>x.code==="770").debit,25000);
 assert.equal(p.trial.find(x=>x.code==="191").debit,4500);
 assert.equal(p.trial.find(x=>x.code==="320").credit,29500);
 assert.ok(p.balanced);
});
test("Saved draft invoice does not cause ledger accrual until posted",()=>{
 const doc=invoice(),calc=core.calculate(doc);
 const p=ledger.project({invoices:[{...doc,status:"draft",lines:calc.lines}],
  dues:[]});
 assert.equal(p.totalDebit,0);assert.equal(p.journals.length,0);
});
test("Ledger refuses gross mismatch instead of silently booking the wrong tax allocation",()=>{
 const doc=invoice(),calc=core.calculate(doc);
 const p=ledger.project({invoices:[{...doc,lines:calc.lines}],
  dues:[{id:"due",type:"receivable",invoiceId:doc.id,amount:123,
   createdAt:date+"T10:00:00Z"}]});
 assert.ok(p.warnings.some(w=>w.reason.includes("toplamı")));
 assert.equal(p.journals.length,0);
});
test("Invoice stock movements are counted only for posted documents and flagged if negative",()=>{
 const {stockMovement}=require("../admin-invoice-stock.js");
 const doc=invoice(),calc=core.calculate(doc);
 const posted={...doc,lines:calc.lines};
 const report=stockMovement([posted,{...posted,status:"draft",id:"draft"},{
   ...posted,id:"sale2",type:"sale",lines:[{...calc.lines[1],quantity:3}]
 }]);
 assert.equal(report.rows.length,1);
 assert.equal(report.rows[0].sku,"URUN-1");
 assert.equal(report.rows[0].purchased,0);
 assert.equal(report.rows[0].sold,4);
 assert.deepEqual(report.negative,["URUN-1"]);
});
test("Stock-item invoice lines require a valid SKU",()=>{
 assert.throws(()=>core.calculate({
  ...invoice(),lines:[{name:"Wax",kind:"stock",unitPrice:"20.00",quantity:1,vatRate:20}]
 }),/stok kodu/i);
});
test("Invoice UI loaded safely after its pure calculator and independent finance screens",()=>{
 const root=path.join(__dirname,".."),html=fs.readFileSync(path.join(root,"admin.html"),"utf8");
 const ui=fs.readFileSync(path.join(root,"admin-invoices.js"),"utf8");
 assert.doesNotThrow(()=>new Function(ui));
 assert.ok(html.indexOf("admin-invoice-core.js?v=1")>html.indexOf("admin-accounting.js?v="));
 assert.ok(html.indexOf("admin-invoices.js?v=1")>html.indexOf("admin-invoice-core.js?v=1"));
 for(const name of ["invoiceForm","invLines","invRegister","invTotals","invoice-post","invoiceId"])
  assert.ok(ui.includes(name),name);
 assert.doesNotMatch(ui,/localStorage\.clear\(/);
});
