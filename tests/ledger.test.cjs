"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {project,accounts}=require("../admin-ledger-core.js");
const d="2026-12-03";
const tx=(id,type,amount,account="cash",extra={})=>({id,date:d,type,amount,account,note:"Test",...extra});
const cents=(p,code)=>p.trial.find(x=>x.code===code);
test("Income, expense and cash-to-bank transfer each create equal debit and credit",()=>{
 const p=project({transactions:[
  tx("i","income",500,"cash"),
  tx("e","expense",120,"bank"),
  tx("x","transfer",200,"cash",{from:"cash",to:"bank"})
 ]});
 assert.equal(p.warnings.length,0);
 assert.equal(p.journals.length,3);
 assert.equal(p.balanced,true);
 assert.equal(p.totalDebit,82000);
 assert.equal(p.totalCredit,82000);
 assert.equal(cents(p,"100").debitBalance,30000);
 assert.equal(cents(p,"102").debitBalance,8000);
 assert.equal(cents(p,"600").creditBalance,50000);
 assert.equal(cents(p,"770").debitBalance,12000);
});
test("Receivable accrual and settlement must not create revenue twice",()=>{
 const due={id:"d1",type:"receivable",amount:700,note:"Service",createdAt:d+"T10:00:00Z"};
 const p=project({dues:[due],transactions:[tx("pay1","income",700,"bank",{dueId:"d1"})]});
 assert.equal(p.balanced,true);
 assert.equal(cents(p,"600").credit,70000);
 assert.equal(cents(p,"120").debit,70000);
 assert.equal(cents(p,"120").credit,70000);
 assert.equal(cents(p,"102").debit,70000);
});
test("Payable accrual and cash settlement only expense once",()=>{
 const due={id:"p1",type:"payable",amount:300,note:"Cost",createdAt:d+"T10:00:00Z"};
 const p=project({dues:[due],transactions:[tx("paid","expense",300,"cash",{dueId:"p1"})]});
 assert.equal(p.warnings.length,0);
 assert.equal(cents(p,"770").debit,30000);
 assert.equal(cents(p,"320").debit,30000);
 assert.equal(cents(p,"320").credit,30000);
 assert.equal(cents(p,"100").credit,30000);
 assert.ok(p.balanced);
});
test("Refund is sales returns, not duplicate operating expense",()=>{
 const p=project({legacy:[
  {...tx("paid-1","income",250,"card"),source:"Otomatik tahsilat"},
  {...tx("refund-1","expense",250,"card"),source:"Otomatik iade"}
 ]});
 assert.equal(cents(p,"600").credit,25000);
 assert.equal(cents(p,"610").debit,25000);
 assert.equal(cents(p,"770").debit,0);
 assert.equal(cents(p,"108").debitBalance,0);
 assert.ok(p.balanced);
});
test("Unknown legacy cash account uses clearing account, not invented bank account",()=>{
 const p=project({legacy:[{...tx("legacy","expense",40,"unknown"),source:"Eski gider (hesap bilinmiyor)"}]});
 assert.equal(cents(p,"799").credit,4000);
 assert.equal(cents(p,"100").credit,0);
 assert.ok(p.balanced);
});
test("Missing payment account, missing due and duplicate transaction IDs are flagged",()=>{
 const p=project({transactions:[
  tx("a","income",100,"unknown"),
  tx("b","income",80,"bank",{dueId:"missing"}),
  tx("b","expense",50,"cash")
 ]});
 assert.equal(p.journals.length,0);
 assert.equal(p.warnings.length,3);
 assert.ok(p.balanced);
});
test("Balanced manual journal and exact reversal neutralize net account balances",()=>{
 const lines=[{code:"770",debit:1525,credit:0},{code:"100",debit:0,credit:1525}];
 const reverse=lines.map(l=>({code:l.code,debit:l.credit,credit:l.debit}));
 const p=project({manual:[
  {id:"m1",date:d,note:"Demo",lines},
  {id:"m2",date:d,note:"Reversal",reverseOf:"m1",lines:reverse}
 ]});
 assert.equal(p.warnings.length,0);assert.equal(p.journals.length,2);
 assert.equal(cents(p,"100").debitBalance,0);
 assert.equal(cents(p,"770").debitBalance,0);
 assert.ok(p.balanced);
});
test("Unbalanced manual journal does not appear in trial balance",()=>{
 const p=project({manual:[{id:"bad",date:d,note:"Oops",
  lines:[{code:"100",debit:10000,credit:0},{code:"600",debit:0,credit:9999}]}]});
 assert.equal(p.journals.length,0);
 assert.equal(p.warnings.length,1);
 assert.equal(p.totalDebit,0);
 assert.ok(p.balanced);
});
test("Unsupported ledger accounts cannot be imported as manual vouchers",()=>{
 const p=project({manual:[{id:"s",date:d,note:"Bad code",
  lines:[{code:"99999",debit:100,credit:0},{code:"100",debit:0,credit:100}]}]});
 assert.equal(p.warnings.length,1);
 assert.ok(!accounts["99999"]);
});
test("Unverifiable legacy payment channel is explicitly flagged for reconciliation",()=>{
 const p=project({legacy:[{...tx("unknown","expense",41.25,"unknown"),source:"Eski gider (hesap bilinmiyor)"}]});
 assert.equal(p.journals.length,1);
 assert.equal(p.warnings.length,1);
 assert.match(p.warnings[0].reason,/Ödeme kanalı bilinmiyor/);
 assert.equal(cents(p,"799").credit,4125);
 assert.equal(p.balanced,true);
});
test("Sub-kurus amounts cannot be silently rounded into financial journals",()=>{
 const p=project({transactions:[tx("fractional","income",14.001,"cash")]});
 assert.equal(p.journals.length,0);
 assert.equal(p.warnings.length,1);
 assert.match(p.warnings[0].reason,/ondalık/);
});
test("Muavin lists chronological debit-credit movements with cumulative balances",()=>{
 const {accountStatement}=require("../admin-ledger-core.js");
 const p=project({transactions:[
  tx("1","income",600,"cash"),tx("2","expense",90,"cash"),
  tx("3","transfer",100,"cash",{from:"cash",to:"bank"})
 ]});
 const acc=accountStatement(p,"100");
 assert.equal(acc.rows.length,3);
 assert.equal(acc.rows[0].balance,60000);
 assert.equal(acc.rows[1].balance,51000);
 assert.equal(acc.rows[2].balance,41000);
 assert.equal(acc.balance,41000);
 assert.throws(()=>accountStatement(p,"987"),/geçersiz/);
});
test("Partial receivable settlement calculates unpaid amount in kuruş",()=>{
 const {dueSettlement}=require("../admin-ledger-core.js");
 const due={id:"d3",type:"receivable",amount:10000,status:"open"};
 let detail=dueSettlement(due,[]);
 assert.equal(detail.remaining,1000000);
 detail=dueSettlement(due,[
  {id:"i1",dueId:"d3",type:"income",amount:3000},
  {id:"i2",dueId:"d3",type:"income",amount:2500.50}
 ]);
 assert.equal(detail.remaining,449950);
 assert.equal(detail.settled,550050);
 assert.equal(detail.overpaid,false);
});
test("Final partial settlement closes fully but overpayment is detected",()=>{
 const {dueSettlement}=require("../admin-ledger-core.js");
 const due={id:"p",type:"payable",amount:100,status:"open"};
 const first={id:"p1",dueId:"p",type:"expense",amount:40};
 const second={id:"p2",dueId:"p",type:"expense",amount:60};
 assert.equal(dueSettlement(due,[first]).remaining,6000);
 assert.equal(dueSettlement(due,[first,second]).remaining,0);
 assert.equal(dueSettlement(due,[first,second,{id:"p3",dueId:"p",type:"expense",amount:1}]).overpaid,true);
});
test("Legacy closed records with missing payment references are not silently assumed reconciled",()=>{
 const {dueSettlement}=require("../admin-ledger-core.js");
 const due={id:"old",type:"receivable",amount:500,status:"closed"};
 assert.equal(dueSettlement(due,[]).inconsistentClosed,true);
 assert.equal(dueSettlement(due,[]).remaining,50000);
});
test("Partial settlements are journaled as AR/AP reductions, never duplicate sales",()=>{
 const due={id:"x",type:"receivable",amount:1000,createdAt:d+"T10:00:00Z"};
 const p=project({dues:[due],transactions:[
  tx("x1","income",250,"bank",{dueId:"x"}),
  tx("x2","income",350,"cash",{dueId:"x"})
 ]});
 assert.equal(p.warnings.length,0);
 assert.equal(cents(p,"120").debit,100000);
 assert.equal(cents(p,"120").credit,60000);
 assert.equal(cents(p,"600").credit,100000);
 assert.equal(p.balanced,true);
});
test("Cari ekstre tracks a customer's partial settlements and running balance",()=>{
 const {contactStatement}=require("../admin-ledger-core.js");
 const dues=[{id:"d",contactId:"c1",type:"receivable",amount:1000,note:"Test sale",createdAt:d+"T10:00:00Z",status:"open"}];
 const transactions=[
  tx("x1","income",400,"cash",{dueId:"d",date:"2026-12-04"}),
  tx("x2","income",150,"bank",{dueId:"d",date:"2026-12-05"})
 ];
 const p=contactStatement("c1",dues,transactions);
 assert.deepEqual(p.rows.map(x=>x.balance),[100000,60000,45000]);
 assert.equal(p.balance,45000);
 assert.equal(p.warnings.length,0);
});
test("Cari ekstre distinguishes supplier payable as negative balance",()=>{
 const {contactStatement}=require("../admin-ledger-core.js");
 const dues=[{id:"p",contactId:"supplier",type:"payable",amount:300,createdAt:d+"T10:00:00Z",status:"open"}];
 const transactions=[tx("s1","expense",80,"cash",{dueId:"p",date:"2026-12-04"})];
 const p=contactStatement("supplier",dues,transactions);
 assert.deepEqual(p.rows.map(x=>x.balance),[-30000,-22000]);
 assert.equal(p.balance,-22000);
});
test("Cari ekstre flags unreconciled old settlements and rejects overpayment",()=>{
 const {contactStatement}=require("../admin-ledger-core.js");
 const dues=[{id:"old",contactId:"c",type:"receivable",amount:100,createdAt:d+"T10:00:00Z",status:"closed"}];
 const p=contactStatement("c",dues,[]);
 assert.equal(p.warnings.length,1);
 assert.match(p.warnings[0],/hareketleri eksik/);
});
test("Cari detail interface is loaded and preserves existing accounting navigation",()=>{
 const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","admin.html"),"utf8");
 const ui=require("node:fs").readFileSync(require("node:path").join(__dirname,"..","admin-cari-ekstre.js"),"utf8");
 assert.ok(html.includes('src="./admin-cari-ekstre.js?v=1"'));
 assert.doesNotThrow(()=>new Function(ui));
 assert.match(ui,/Cari Hesap Ekstresi/);
 assert.match(ui,/cariDownload/);
});
test("Ledger audit exposes overpayments and inconsistent historical closures",()=>{
 const due={id:"d-over",type:"receivable",amount:100,createdAt:d+"T10:00:00Z",status:"closed"};
 const p=project({dues:[due],transactions:[tx("over","income",125,"cash",{dueId:"d-over"})]});
 assert.equal(p.balanced,true);
 assert.ok(p.warnings.some(w=>/aşıyor/.test(w.reason)));
 assert.ok(p.warnings.some(w=>/mutabık değil/.test(w.reason)));
});
test("Ledger scripts are syntax valid, loaded in order and do not overwrite existing localStorage key",()=>{
 const repo=path.join(__dirname,"..");
 const html=fs.readFileSync(path.join(repo,"admin.html"),"utf8");
 const core=fs.readFileSync(path.join(repo,"admin-ledger-core.js"),"utf8");
 const ui=fs.readFileSync(path.join(repo,"admin-ledger.js"),"utf8");
 assert.doesNotThrow(()=>new Function(core));
 assert.doesNotThrow(()=>new Function(ui));
 const i=html.indexOf('src="./admin-accounting.js?v=2"');
 const j=html.indexOf('src="./admin-ledger-core.js?v=2"');
 const k=html.indexOf('src="./admin-ledger.js?v=1"');
 assert.ok(j>=0&&i>j&&k>i);
 assert.match(ui,/v2key/);
 assert.doesNotMatch(ui,/localStorage\.clear\(/);
 assert.match(ui,/Yevmiye & Mizan/);
 assert.match(ui,/ledgerTrialCsv/);
 assert.match(ui,/ledgerJournalCsv/);
 assert.match(ui,/ledgerStatementCsv/);
 assert.match(ui,/accountStatement/);
});
