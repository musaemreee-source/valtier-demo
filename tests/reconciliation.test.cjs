"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const {valueToCents,parseStatement,candidates,reconcile}=require("../admin-reconciliation-core.js");
test("Turkish bank amounts parse deterministically to signed kuruş",()=>{
 assert.equal(valueToCents("1.234,56"),123456);
 assert.equal(valueToCents("-12,50"),-1250);
 assert.equal(valueToCents("100.25"),10025);
 assert.throws(()=>valueToCents("1.234.56"));
 assert.throws(()=>valueToCents("1,234"));
});
test("Statement import checks columns and rejects invalid dates without posting",()=>{
 const statement=parseStatement("Tarih;Tutar;Açıklama\n2026-12-03;200,00;Hizmet\n2026-02-30;100,00;Hatalı\n2026-12-04;-40,00;Kira");
 assert.equal(statement.rows.length,2);
 assert.equal(statement.warnings.length,1);
 assert.equal(statement.rows[0].amount,20000);
 assert.equal(statement.rows[1].amount,-4000);
});
test("Incoming payments and outgoing expenses reconcile one-to-one",()=>{
 const ledger=candidates([
  {id:"a",date:"2026-12-03",type:"income",amount:200,account:"bank",note:"Hizmet"},
  {id:"b",date:"2026-12-04",type:"expense",amount:40,account:"bank",note:"Kira"},
  {id:"c",date:"2026-12-04",type:"transfer",amount:20,from:"bank",to:"cash"},
  {id:"d",date:"2026-12-04",type:"income",amount:10,account:"cash"}
 ],"bank");
 assert.deepEqual(ledger.map(x=>x.amount),[20000,-4000,-2000]);
 const bank=parseStatement("Tarih;Tutar;Açıklama\n2026-12-03;200;Hizmet\n2026-12-04;-40;Kira\n2026-12-04;-20;Virman").rows;
 const report=reconcile(bank,ledger);
 assert.equal(report.matches.length,3);
 assert.equal(report.unmatchedBank.length,0);
 assert.equal(report.unmatchedLedger.length,0);
 assert.equal(report.difference,0);
});
test("Ambiguous duplicate amount must remain unmatched rather than auto-post",()=>{
 const report=reconcile(
  [{id:"line",date:"2026-12-03",amount:5000,description:"Banka"}],
  [{id:"a",date:"2026-12-03",amount:5000},{id:"b",date:"2026-12-04",amount:5000}]
 );
 assert.equal(report.matches.length,0);
 assert.equal(report.unmatchedBank.length,1);
 assert.match(report.unmatchedBank[0].reason,/Birden fazla/);
});
test("Reconciliation scripts are loaded after accounting and never write financial entries",()=>{
 const dir=path.join(__dirname,"..");
 const html=fs.readFileSync(path.join(dir,"admin.html"),"utf8");
 const ui=fs.readFileSync(path.join(dir,"admin-reconciliation.js"),"utf8");
 const core=fs.readFileSync(path.join(dir,"admin-reconciliation-core.js"),"utf8");
 const accountingIndex=html.indexOf("admin-accounting.js?v=");
 const coreIndex=html.indexOf("admin-reconciliation-core.js?v=");
 const uiIndex=html.indexOf("admin-reconciliation.js?v=");
 assert.ok(accountingIndex>=0&&coreIndex>accountingIndex&&uiIndex>coreIndex);
 assert.doesNotThrow(()=>new Function(ui));assert.doesNotThrow(()=>new Function(core));
 assert.doesNotMatch(ui,/localStorage\.setItem|state\(\)\.transactions\.push/);
});
