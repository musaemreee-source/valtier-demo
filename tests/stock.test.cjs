"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {project,validateMovement,validSku}=require("../admin-stock-core.js");
const setup=()=>({
 products:[{sku:"WAX-001",name:"Wax",barcode:"1234",min:3},{sku:"SHAMPOO-1",name:"Şampuan",min:0}],
 warehouses:[{id:"second",name:"Üst Kat"}],
 invoices:[
 {id:"buy",number:"NV-IC-1",date:"2026-12-03",status:"posted",type:"purchase",
  lines:[{kind:"stock",sku:"WAX-001",quantity:10,net:80000,name:"Wax",unitPrice:"80.00"}]},
 {id:"sale",number:"NV-IC-2",date:"2026-12-03",status:"posted",type:"sale",
  lines:[{kind:"stock",sku:"WAX-001",quantity:4,net:50000,name:"Wax"}]},
 {id:"unposted",status:"draft",type:"sale",lines:[{kind:"stock",sku:"WAX-001",quantity:20,net:1000}]}
 ],
 movements:[]
});
test("Stock ledger counts posted purchases and sales but excludes draft documents",()=>{
 const p=project(setup());
 const wax=p.items.find(x=>x.sku==="WAX-001");
 assert.equal(wax.purchased,10);
 assert.equal(wax.sold,4);
 assert.equal(wax.inbound,10);
 assert.equal(wax.outbound,4);
 assert.equal(wax.onHand,6);
 assert.equal(wax.indicativeUnitCost,8000);
 assert.equal(p.balances.find(x=>x.sku==="WAX-001").quantity,6);
 assert.equal(p.issues.length,0);
});
test("Stock cards have unique valid SKU and invalid unknown SKU movements are flagged",()=>{
 const p=project({...setup(),products:[...setup().products,{sku:"WAX-001",name:"Copy"}],
  invoices:[...setup().invoices,{id:"unknown",type:"purchase",status:"posted",
   lines:[{kind:"stock",sku:"UNKNOWN-1",net:1000,quantity:2}]}]});
 assert.equal(p.products.length,2);
 assert.ok(p.issues.some(x=>/yineleniyor/.test(x.reason)));
 assert.ok(p.issues.some(x=>/Kartsız stok/.test(x.reason)));
 assert.equal(validSku("WAX-001"),true);
 assert.equal(validSku("bad value"),false);
});
test("Warehouse transfer has linked in/out quantities and does not create stock",()=>{
 const orig=project(setup());
 const entries=validateMovement({kind:"transfer",sku:"WAX-001",warehouseId:"main",
  toWarehouse:"second",quantity:3},orig);
 assert.deepEqual(entries.map(x=>x.quantity),[-3,3]);
 const updated=project({...setup(),movements:entries.map((x,i)=>({...x,
   id:"transfer-"+i,date:"2026-12-03"}))});
 assert.equal(updated.items.find(x=>x.sku==="WAX-001").onHand,6);
 assert.equal(updated.balances.find(x=>x.warehouseId==="main").quantity,3);
 assert.equal(updated.balances.find(x=>x.warehouseId==="second").quantity,3);
});
test("Stock count correction adjusts net recorded quantity without deleting invoice history",()=>{
 const orig=project(setup());
 const adjustment=validateMovement({kind:"adjustment",sku:"WAX-001",warehouseId:"main",
  quantity:-2},orig);
 const p=project({...setup(),movements:[{...adjustment[0],id:"count1",date:"2026-12-03"}]});
 assert.equal(p.items.find(x=>x.sku==="WAX-001").onHand,4);
 assert.equal(p.events.filter(x=>x.kind==="purchase").length,1);
 assert.equal(p.events.filter(x=>x.kind==="adjustment").length,1);
});
test("Transfers and count deductions cannot exceed known warehouse quantity",()=>{
 const p=project(setup());
 assert.throws(()=>validateMovement({kind:"transfer",sku:"WAX-001",warehouseId:"main",
  toWarehouse:"second",quantity:7},p),/yeterli/);
 assert.throws(()=>validateMovement({kind:"adjustment",sku:"WAX-001",warehouseId:"main",
  quantity:-7},p),/eksiye/);
 assert.throws(()=>validateMovement({kind:"transfer",sku:"WAX-001",warehouseId:"main",
  toWarehouse:"main",quantity:1},p),/hedefi/);
});
test("Inventory projection does not invent value when there is no posted purchase",()=>{
 const input=setup();input.invoices=input.invoices.filter(x=>x.type!=="purchase");
 const p=project(input);
 const wax=p.items.find(x=>x.sku==="WAX-001");
 assert.equal(wax.indicativeUnitCost,null);
 assert.ok(p.issues.some(x=>/negatif/.test(x.reason)));
});
test("Stock UI loads after stock engine and preserves other accounting screens",()=>{
 const dir=path.join(__dirname,"..");
 const html=fs.readFileSync(path.join(dir,"admin.html"),"utf8");
 const ui=fs.readFileSync(path.join(dir,"admin-stock.js"),"utf8");
 assert.ok(html.indexOf("admin-stock-core.js?v=1")>html.indexOf("admin-invoices.js?v=1"));
 assert.ok(html.indexOf("admin-stock.js?v=1")>html.indexOf("admin-stock-core.js?v=1"));
 assert.doesNotThrow(()=>new Function(ui));
 const invoices=fs.readFileSync(path.join(dir,"admin-invoices.js"),"utf8");
 assert.match(invoices,/class="inv-product"/);
 assert.match(invoices,/stockProducts/);
 for(const required of ["stockProductForm","stockWarehouseForm","stockCountForm",
 "stockTransferForm","stockItems","stockExport","stockWarnings"])
  assert.ok(ui.includes(required),required);
 assert.doesNotMatch(ui,/localStorage\.clear\(/);
});
