"use strict";
/* NEVISTA reconciliation: deterministic candidate matching only.
 * Imported lines are never posted as accounting transactions.
 */
(function(root){
 const validDay=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&
  !Number.isNaN(Date.parse(x+"T00:00:00Z"))&&new Date(x+"T00:00:00Z").toISOString().slice(0,10)===x;
 function valueToCents(value){
  const s=String(value??"").trim().replace(/\s/g,"").replace(/₺/g,"");
  let normalized;
  if(/^-?\d{1,3}(?:\.\d{3})*,\d{1,2}$/.test(s))normalized=s.replace(/\./g,"").replace(",",".");
  else if(/^-?\d+,\d{1,2}$/.test(s))normalized=s.replace(",",".");
  else if(/^-?\d+(?:\.\d{1,2})?$/.test(s))normalized=s;
  else throw Error("Tutar biçimi geçersiz");
  const [whole,fraction=""]=normalized.split(".");
  const sign=whole.startsWith("-")?-1:1;
  const cents=sign*(Math.abs(Number(whole))*100+Number(fraction.padEnd(2,"0")));
  if(!Number.isSafeInteger(cents)||Math.abs(cents)>100000000000)throw Error("Tutar sınırı aşıldı");
  return cents;
 }
 function parseStatement(text){
  const lines=String(text||"").replace(/^\uFEFF/,"").trim().split(/\r?\n/);
  if(lines.length<2)throw Error("Ekstre için başlık ve en az bir hareket gerekiyor");
  if(lines.length>1001)throw Error("Tek seferde en fazla 1000 hareket");
  const delimiter=lines[0].includes(";")?";":",";
  const header=lines[0].toLocaleLowerCase("tr-TR").split(delimiter).map(x=>x.trim());
  const dateIndex=header.findIndex(x=>["tarih","date"].includes(x));
  const amountIndex=header.findIndex(x=>["tutar","amount"].includes(x));
  const descIndex=header.findIndex(x=>["açıklama","aciklama","description"].includes(x));
  if(dateIndex<0||amountIndex<0||descIndex<0)throw Error("Başlıklar: Tarih;Tutar;Açıklama");
  const result=[],warnings=[];
  for(let i=1;i<lines.length;i++){
   if(!lines[i].trim())continue;
   const columns=lines[i].split(delimiter);
   if(columns.length!==header.length){warnings.push("Satır "+(i+1)+": sütun sayısı hatalı");continue;}
   const date=columns[dateIndex].trim(),desc=columns[descIndex].trim();
   try{
    if(!validDay(date)||!desc||desc.length>240)throw Error("Tarih veya açıklama geçersiz");
    const amount=valueToCents(columns[amountIndex]);
    if(amount===0)throw Error("Sıfır tutar kabul edilmez");
    result.push({id:"bank-line-"+i,date,amount,description:desc});
   }catch(e){warnings.push("Satır "+(i+1)+": "+e.message);}
  }
  return {rows:result,warnings};
 }
 function candidates(transactions,account="bank"){
  const result=[];
  for(const t of transactions||[]){
   if(t.type==="transfer"){
    if(t.to===account||t.from===account)result.push({
     id:t.id,date:t.date,amount:Math.round(Number(t.amount)*100)*(t.to===account?1:-1),
     description:t.note||"Virman"});
   }else if(t.account===account&&["income","expense"].includes(t.type)){
    result.push({id:t.id,date:t.date,amount:Math.round(Number(t.amount)*100)*(t.type==="income"?1:-1),
      description:t.note||"Finans hareketi"});
   }
  }
  return result.filter(x=>validDay(x.date)&&Number.isSafeInteger(x.amount)&&x.amount!==0);
 }
 function reconcile(bankLines,ledgerLines,dayTolerance=2){
  const used=new Set(),matches=[],unmatchedBank=[];
  const dateNumber=d=>Date.parse(d+"T00:00:00Z")/86400000;
  for(const b of bankLines){
   const eligible=ledgerLines.filter(t=>!used.has(String(t.id))&&t.amount===b.amount&&
    Math.abs(dateNumber(t.date)-dateNumber(b.date))<=dayTolerance);
   if(eligible.length===1){
    const match=eligible[0];used.add(String(match.id));
    matches.push({bank:b,ledger:match});
   }else unmatchedBank.push({...b,reason:eligible.length?"Birden fazla olası eşleşme":"Eşleşen hareket yok"});
  }
  return {
   matches,unmatchedBank,unmatchedLedger:ledgerLines.filter(x=>!used.has(String(x.id))),
   bankTotal:bankLines.reduce((n,x)=>n+x.amount,0),
   ledgerTotal:ledgerLines.reduce((n,x)=>n+x.amount,0),
   difference:bankLines.reduce((n,x)=>n+x.amount,0)-ledgerLines.reduce((n,x)=>n+x.amount,0)
  };
 }
 const api=Object.freeze({valueToCents,parseStatement,candidates,reconcile});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_RECON=api;
})(typeof window!=="undefined"?window:null);