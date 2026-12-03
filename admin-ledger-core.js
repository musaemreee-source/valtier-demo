"use strict";
/* NEVISTA demo double-entry projection. Never a statutory accounting journal.
 * Deterministic and side-effect-free; does not modify legacy financial data.
 * Balances must equal to the kuruş. Historical legacy payments without paidAt
 * are excluded until verifiable timestamps exist.
 */
(function(root){
 const accounts=Object.freeze({
  "100":{name:"Kasa (Nakit)",kind:"asset"},
  "102":{name:"Bankalar",kind:"asset"},
  "108":{name:"Kart / POS Takas",kind:"asset"},
  "120":{name:"Alıcılar",kind:"asset"},
  "191":{name:"İndirilecek KDV (taslak)",kind:"asset"},
  "320":{name:"Satıcılar",kind:"liability"},
  "391":{name:"Hesaplanan KDV (taslak)",kind:"liability"},
  "600":{name:"Hizmet / Satış Gelirleri",kind:"revenue"},
  "610":{name:"İadeler / Satıştan İadeler",kind:"contra-revenue"},
  "770":{name:"Genel Yönetim Giderleri",kind:"expense"},
  "799":{name:"Kaynağı Belirsiz Hareket Karşılığı",kind:"clearing"}
 });
 const cashMap={cash:"100",bank:"102",card:"108"};
 const cents=n=>{
  if(!Number.isFinite(Number(n))||Number(n)<=0||Number(n)>1e9)
   throw Error("Tutar pozitif ve geçerli olmalı.");
  const exact=Number(n)*100;
  const rounded=Math.round(exact);
  if(Math.abs(exact-rounded)>1e-6)throw Error("Tutar en fazla iki ondalık basamak içermeli.");
  return rounded;
 };
 const validDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)
  &&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
 function windowUnusedInvoiceTotals(invoice){
  // Validate a stored invoice snapshot without trusting a mutable total field.
  const items=invoice.lines;
  if(!Array.isArray(items)||!items.length)throw Error("Belge kalemleri eksik");
  let net=0,vat=0;
  for(const line of items){
   if(!Number.isSafeInteger(line.net)||!Number.isSafeInteger(line.vat)||line.net<0||line.vat<0)
    throw Error("Belge kuruş değerleri geçersiz");
   net+=line.net;vat+=line.vat;
  }
  return {net,vat,gross:net+vat};
 }
 function project({transactions=[],dues=[],legacy=[],manual=[],invoices=[]}={}){
  const journals=[],warnings=[];
  const warn=(id,reason)=>warnings.push({id:String(id||"—"),reason});
  function entry(ref,date,description,lines){
   if(!validDate(date))return warn(ref,"Geçerli işlem tarihi yok");
   const normalized=lines.map(line=>({code:line[0],debit:line[1]||0,credit:line[2]||0}));
   if(normalized.some(x=>!accounts[x.code]||!Number.isSafeInteger(x.debit)||!Number.isSafeInteger(x.credit)||x.debit<0||x.credit<0))
    return warn(ref,"Hesap planı veya kuruş tutarı geçersiz");
   const debits=normalized.reduce((n,x)=>n+x.debit,0),credits=normalized.reduce((n,x)=>n+x.credit,0);
   if(!debits||debits!==credits)return warn(ref,"Borç ve alacak eşit değil");
   journals.push({id:String(ref),date,description:String(description||"İşlem"),lines:normalized});
  }
  const asset=id=>cashMap[id]||null;
  const invoiceMap=new Map(invoices.filter(i=>i.status==="posted").map(i=>[i.id,i]));
  for(const due of dues){
   if(!["receivable","payable"].includes(due.type)){warn(due.id,"Cari kayıt türü geçersiz");continue;}
   try{
    const value=cents(due.amount),isReceive=due.type==="receivable";
    const date=validDate(due.issueDate)?due.issueDate:
      validDate(due.createdAt?.slice(0,10))?due.createdAt.slice(0,10):null;
    const invoice=invoiceMap.get(due.invoiceId);
    if(invoice){
     const totals=windowUnusedInvoiceTotals(invoice);
     if((invoice.type==="sale")!==isReceive || totals.gross!==value)
       {warn(due.id,"Fatura/tahakkuk toplamı veya türü uyuşmuyor");continue;}
     const lines=isReceive
      ?[["120",value,0],["600",0,totals.net],["391",0,totals.vat]]
      :[["770",totals.net,0],["191",totals.vat,0],["320",0,value]];
     entry("D-"+due.id,date,"Cari belge tahakkuku · "+(invoice.number||due.id),lines);
    }else entry("D-"+due.id,date,"Cari tahakkuk · "+(due.note||""),
      isReceive?[["120",value,0],["600",0,value]]:[["770",value,0],["320",0,value]]);
   }catch(e){warn(due.id,e.message);}
  }
  const dueMap=new Map(dues.map(d=>[d.id,d]));
  for(const due of dues){
   try{
    const info=dueSettlement(due,transactions);
    if(info.overpaid)warn(due.id,"Cari tahsilat / ödeme toplamı tahakkuku aşıyor");
    if(info.invalid.length)warn(due.id,"Cari ödeme türü veya tutarı geçersiz");
    if(info.inconsistentClosed)warn(due.id,"Eski cari kapatma kaydı ile ödeme hareketleri mutabık değil");
   }catch(e){warn(due.id,"Cari bakiye denetimi yapılamadı: "+e.message);}
  }

  const all=[...legacy,...transactions];
  const seen=new Set();
  for(const t of all){
   const id=String(t.id||"");if(!id||seen.has(id)){warn(id,"Tekrarlanan veya boş hareket kimliği");continue;}
   seen.add(id);
   try{
    const value=cents(t.amount),account=asset(t.account),date=t.date;
    if(t.dueId){
     const due=dueMap.get(t.dueId);
     if(!due){warn(id,"Bağlı cari tahakkuk bulunamadı");continue;}
     if(due.type==="receivable"&&t.type==="income"&&account)
      entry("T-"+id,date,t.note,[ [account,value,0],["120",0,value] ]);
     else if(due.type==="payable"&&t.type==="expense"&&account)
      entry("T-"+id,date,t.note,[["320",value,0],[account,0,value]]);
     else warn(id,"Cari kapama türü veya hesap tutarsız");
    }else if(t.type==="transfer"){
     const from=asset(t.from),to=asset(t.to);
     if(!from||!to||from===to){warn(id,"Geçersiz virman hesapları");continue;}
     entry("T-"+id,date,t.note,[[to,value,0],[from,0,value]]);
    }else if(t.type==="income"){
     if(!account){warn(id,"Gelirin tahsilat hesabı bilinmiyor");continue;}
     entry("T-"+id,date,t.note,[[account,value,0],["600",0,value]]);
    }else if(t.type==="expense"){
     const debit=t.source==="Otomatik iade"?"610":"770";
     if(account)entry("T-"+id,date,t.note,[[debit,value,0],[account,0,value]]);
     else {entry("T-"+id,date,t.note,[[debit,value,0],["799",0,value]]);
      warn(id,"Ödeme kanalı bilinmiyor: 799 kontrol hesabına alındı, banka/kasa ataması yapılmadı");}
    }else warn(id,"Desteklenmeyen hareket türü");
   }catch(e){warn(id,e.message);}
  }
  for(const journal of manual){
   const id=String(journal.id||"");
   if(!id||seen.has("manual-"+id)){warn(id,"Yevmiye kimliği tekrarlı veya boş");continue;}
   seen.add("manual-"+id);
   try{
    if(!Array.isArray(journal.lines)||journal.lines.length<2||journal.lines.length>20)
     throw Error("Yevmiye satırları 2–20 arasında olmalı.");
    const lines=journal.lines.map(line=>[
     String(line.code||""),
     Number(line.debit||0),
     Number(line.credit||0)
    ]);
    entry("M-"+id,journal.date,journal.note,lines);
   }catch(e){warn(id,e.message);}
  }
  journals.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  const sums=new Map(Object.keys(accounts).map(code=>[code,{debit:0,credit:0}]));
  for(const j of journals)for(const line of j.lines){
   const sum=sums.get(line.code);sum.debit+=line.debit;sum.credit+=line.credit;
  }
  const trial=[...sums].map(([code,total])=>({
   code,name:accounts[code].name,kind:accounts[code].kind,
   debit:total.debit,credit:total.credit,
   debitBalance:Math.max(0,total.debit-total.credit),
   creditBalance:Math.max(0,total.credit-total.debit)
  }));
  const totalDebit=trial.reduce((n,x)=>n+x.debit,0),totalCredit=trial.reduce((n,x)=>n+x.credit,0);
  return {journals,warnings,trial,totalDebit,totalCredit,balanced:totalDebit===totalCredit};
 }
 function dueSettlement(due,transactions=[]){
  const total=cents(due.amount);
  let settled=0;
  const invalid=[];
  for(const t of transactions){
   if(t.dueId!==due.id)continue;
   if((due.type==="receivable"&&t.type!=="income")||
      (due.type==="payable"&&t.type!=="expense")){
    invalid.push(String(t.id||"—"));continue;
   }
   try{settled+=cents(t.amount);}catch{invalid.push(String(t.id||"—"));}
  }
  return {total,settled,remaining:Math.max(0,total-settled),
   overpaid:settled>total,invalid,
   inconsistentClosed:due.status==="closed"&&settled!==total};
 }
 function contactStatement(contactId,dues=[],transactions=[]){
  const rows=[],warnings=[];
  const seen=new Set();
  for(const due of dues){
   if(due.contactId!==contactId)continue;
   const id=String(due.id||"");
   if(!id||seen.has(id)){warnings.push("Tekrarlı / boş cari tahakkuk kimliği");continue;}
   seen.add(id);
   let total;
   try{total=cents(due.amount);}catch(e){warnings.push(id+": "+e.message);continue;}
   const day=validDate(due.issueDate)?due.issueDate:
    validDate(due.createdAt?.slice(0,10))?due.createdAt.slice(0,10):null;
   if(!day){warnings.push(id+": Tahakkuk tarihi yok");continue;}
   rows.push({id:"D-"+id,date:day,note:due.note||"Cari tahakkuk",type:due.type,
    amount:total,kind:"accrual",dueId:id});
   let settled=0;
   for(const txn of transactions.filter(t=>t.dueId===id)){
    if((due.type==="receivable"&&txn.type!=="income")||
       (due.type==="payable"&&txn.type!=="expense")||
       !validDate(txn.date)){warnings.push(id+": Geçersiz tahsilat/ödeme hareketi");continue;}
    try{
     const value=cents(txn.amount);settled+=value;
     rows.push({id:"T-"+txn.id,date:txn.date,note:txn.note||"Ödeme",
      type:due.type,amount:value,kind:"settlement",dueId:id});
    }catch(e){warnings.push(id+": "+e.message);}
   }
   if(settled>total)warnings.push(id+": Fazla ödeme/tahsilat var");
   if(due.status==="closed"&&settled!==total)warnings.push(id+": Kapatılmış eski kaydın hareketleri eksik");
  }
  rows.sort((a,b)=>a.date.localeCompare(b.date)||
   (a.kind==="accrual"?-1:1)-(b.kind==="accrual"?-1:1)||a.id.localeCompare(b.id));
  let balance=0;
  const statement=rows.map(row=>{
   const change=row.type==="receivable"?(row.kind==="accrual"?row.amount:-row.amount):
    (row.kind==="accrual"?-row.amount:row.amount);
   balance+=change;
   return {...row,change,balance};
  });
  return {rows:statement,balance,warnings};
 }
 function accountStatement(projection,code){
  if(!accounts[code])throw Error("Hesap kodu geçersiz");
  let running=0;
  const rows=[];
  for(const journal of projection.journals){
   for(const line of journal.lines){
    if(line.code!==code)continue;
    running+=line.debit-line.credit;
    rows.push({date:journal.date,reference:journal.id,
     description:journal.description,debit:line.debit,credit:line.credit,balance:running});
   }
  }
  return {code,name:accounts[code].name,rows,balance:running};
 }
 const api=Object.freeze({accounts,project,accountStatement,dueSettlement,contactStatement});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_LEDGER=api;
})(typeof window!=="undefined"?window:null);