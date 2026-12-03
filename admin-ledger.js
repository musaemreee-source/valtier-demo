"use strict";
/* NEVISTA local demo journal extension — never statutory or audited books. */
(() => {
 const core=window.NEVISTA_LEDGER,$=id=>document.getElementById(id);
 if(!core||!$("accounting"))return;
 const mk=(tag,value,cls)=>{const n=document.createElement(tag);if(value!=null)n.textContent=String(value);if(cls)n.className=cls;return n;};
 const money=c=>(Number(c||0)/100).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2})+" ₺";
 const date=d=>d&&Number.isFinite(Date.parse(d))?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(d)):"";
 const today=()=>date(new Date().toISOString());
 const state=()=>{db.accounting??={version:1,transactions:[],contacts:[],dues:[]};return db.accounting;};
 const acct=core.accounts;
 const tab=mk("button","Yevmiye & Mizan");tab.id="ledgerTab";tab.type="button";
 document.querySelector("#accounting .acct-tabs").append(tab);
 const panel=mk("div",null,"acct-pane");panel.id="acct-ledger";panel.hidden=true;
 panel.innerHTML='<div class="ledger-hero"><div><div class="eyebrow">NEVISTA / FİNANSAL KAYIT DÜZENİ</div><h3>Yevmiye. Mizan. Hesap Planı.</h3><p>Hesaplanan borç–alacak satırları ve kuruş bazında denge kontrolü.</p></div><span>YEREL DEMO · RESMÎ DEFTER DEĞİL</span></div>'+
 '<div id="ledgerMetrics" class="ledger-metrics"></div>'+
 '<p class="ledger-caution">Gerçek muhasebe, KDV, e-Fatura, e-Defter veya banka mutabakatı değildir. Cari, kasa ve gelir-gider hareketleri mevcut demo kayıtlarından türetilir. Aynı hareketi ikinci kez manuel girmeyin; kaynağı belirsiz kayıtlar ayrıca gösterilir.</p>'+
 '<div class="acct-two"><div class="acct-panel"><h3>Yeni mahsup fişi</h3><form id="ledgerForm">'+
 '<label for="ledgerDate">Tarih</label><input id="ledgerDate" type="date" required>'+
 '<label for="ledgerNote">Açıklama</label><input id="ledgerNote" maxlength="180" minlength="3" required>'+
 '<label for="ledgerDr">Borç hesabı</label><select id="ledgerDr" required></select>'+
 '<label for="ledgerCr">Alacak hesabı</label><select id="ledgerCr" required></select>'+
 '<label for="ledgerAmount">Tutar ₺</label><input id="ledgerAmount" type="number" min=".01" max="1000000000" step=".01" required>'+
 '<button class="primary" id="ledgerSave" type="submit">Dengeli fişi kaydet</button></form>'+
 '<p>Manuel bir fiş silinmez; gerekirse ters fiş oluşturulur. Tarayıcı verisi kullanıcı tarafından değiştirilebilir.</p></div>'+
 '<div class="acct-panel"><div class="ledger-heading"><h3>Hesap planı / Mizan</h3><button id="ledgerTrialCsv" type="button">Mizan CSV</button></div>'+
 '<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th>Hesap</th><th>Borç</th><th>Alacak</th><th>Borç bakiye</th><th>Alacak bakiye</th></tr></thead><tbody id="ledgerTrial"></tbody></table></div></div></div>'+
 '<div class="acct-panel acct-spaced"><div class="ledger-heading"><h3>Muavin Defteri · Hesap Ekstresi</h3><button type="button" id="ledgerStatementCsv">Muavin CSV</button></div>'+
 '<div class="ledger-controls"><label for="ledgerAccount">Hesap<select id="ledgerAccount"></select></label>'+
 '<label for="ledgerFrom">Başlangıç<input id="ledgerFrom" type="date"></label>'+
 '<label for="ledgerTo">Bitiş<input id="ledgerTo" type="date"></label></div>'+
 '<p id="ledgerStatementStatus" class="muted"></p>'+
 '<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th>Tarih / Fiş</th><th>Açıklama</th><th>Borç</th><th>Alacak</th><th>Bakiye (+ borç)</th></tr></thead><tbody id="ledgerStatement"></tbody></table></div></div>'+
 '<div class="acct-panel acct-spaced"><div class="ledger-heading"><h3>Yevmiye fişleri</h3><button type="button" id="ledgerJournalCsv">Yevmiye CSV</button></div>'+
 '<div class="ledger-controls"><label for="ledgerSearch">Ara<input id="ledgerSearch" type="search" placeholder="Hesap, fiş, açıklama"></label>'+
 '<label for="ledgerLimit">Göster<select id="ledgerLimit"><option value="50">50 fiş</option><option value="150">150 fiş</option><option value="500">500 fiş</option></select></label></div>'+
 '<p id="ledgerCount" class="muted"></p><div id="ledgerEntries"></div></div>'+
 '<details class="ledger-issues"><summary>Kaynağı belirsiz / atlanan kayıtlar: <span id="ledgerIssueCount">0</span></summary><div id="ledgerIssues"></div></details>'+
 '<p id="ledgerNotice" role="status" aria-live="polite"></p>';
 $("accounting").insertBefore(panel,$("acctFeedback"));
 for(const id of ["ledgerDr","ledgerCr"])for(const [code,info] of Object.entries(acct)){
  const option=mk("option",code+" · "+info.name);option.value=code;$(id).append(option);
 }
 $("ledgerDr").value="770";$("ledgerCr").value="100";$("ledgerDate").value=today();
 for(const [code,info] of Object.entries(acct)){
  const opt=mk("option",code+" · "+info.name);opt.value=code;$("ledgerAccount").append(opt);
 }
 $("ledgerAccount").value="100";

 const notice=t=>$("ledgerNotice").textContent=t;
 function sources(){
  const old=[];
  const method=m=>m==="Nakit"?"cash":m==="Havale"?"bank":m==="Kart"?"card":"unknown";
  for(const j of db.jobs||[]){
   if(!["paid","refunded"].includes(j.status)||!j.paidAt)continue;
   old.push({id:"paid-"+j.id,date:date(j.paidAt),type:"income",amount:Number(j.total??j.price??0),
    account:method(j.method),note:(j.serviceName||"Hizmet")+" · #"+j.id,source:"Otomatik tahsilat"});
   if(j.status==="refunded"&&j.refundedAt)old.push({id:"refund-"+j.id,date:date(j.refundedAt),
    type:"expense",amount:Number(j.total??j.price??0),account:method(j.method),
    note:"İade · #"+j.id,source:"Otomatik iade"});
  }
  for(const e of db.expenses||[])if(e.at)old.push({
   id:"expense-"+e.id,date:date(e.at),type:"expense",amount:Number(e.amount||0),
   account:"unknown",note:e.name||"Eski gider",source:"Eski gider (hesap bilinmiyor)"
  });
  return old;
 }
 const project=()=>core.project({transactions:state().transactions||[],dues:state().dues||[],
  legacy:sources(),manual:state().manualJournals||[],invoices:state().invoiceDrafts||[]});
 function persist(lines,note,stamp,reverseOf){
  if(simulation||loadError)return notice("Simülasyon veya kayıt hatası nedeniyle fiş kaydedilemez."),false;
  const before=state().manualJournals||[];
  const entry={id:crypto.randomUUID(),createdAt:new Date().toISOString(),date:stamp,
   note,lines,...(reverseOf?{reverseOf}:{})};
  const after=[...before,entry];
  if(core.project({manual:after}).warnings.length)return notice("Fiş denge veya veri doğrulamasından geçmedi."),false;
  state().manualJournals=after;
  try{localStorage.setItem(v2key,JSON.stringify(db));render();
   notice(reverseOf?"Ters fiş kaydedildi; eski kayıt korunuyor.":"Dengeli demo fişi kaydedildi.");return true;
  }catch(e){state().manualJournals=before;notice("Yerel kayıt başarısız; fiş eklenmedi.");return false;}
 }
 $("ledgerForm").onsubmit=e=>{
  e.preventDefault();
  const stamp=$("ledgerDate").value,desc=$("ledgerNote").value.trim(),dr=$("ledgerDr").value,cr=$("ledgerCr").value;
  const n=Number($("ledgerAmount").value),c=Math.round(n*100);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(stamp)||Number.isNaN(Date.parse(stamp+"T00:00:00Z"))||
   desc.length<3||dr===cr||!acct[dr]||!acct[cr]||!Number.isSafeInteger(c)||c<1||n>1e9||c/100!==n)
   return notice("Fiş bilgileri, tarih, iki ayrı hesap ve tutar geçerli olmalı.");
  if(!confirm("Bu fiş sadece yerel demo muhasebesine eklenecek. Devam?"))return;
  if(persist([{code:dr,debit:c,credit:0},{code:cr,debit:0,credit:c}],desc,stamp)){
   $("ledgerNote").value="";$("ledgerAmount").value="";
  }
 };
 function csv(filename,rows){
  const quote=v=>{const s=String(v??"");return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
  const blob=new Blob(["\uFEFF"+rows.map(r=>r.map(quote).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=filename;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function draw(){
  const p=project(),metrics=$("ledgerMetrics");metrics.replaceChildren();
  for(const [label,value,sub] of [
   ["Yevmiye fişi",p.journals.length,"Otomatik ve manuel"],["Borç toplamı",money(p.totalDebit),"Kuruş bazında"],
   ["Alacak toplamı",money(p.totalCredit),"Kuruş bazında"],["Mizan",p.balanced?"Dengede":"Hata","Borç = alacak"],
   ["Kontrol gereken",p.warnings.length,"Eksik kaynaklar"]]){
   const div=mk("div",null,"ledger-metric");div.append(mk("small",label),mk("strong",value),mk("span",sub));metrics.append(div);
  }
  const trial=$("ledgerTrial");trial.replaceChildren();
  for(const row of p.trial){
   const tr=document.createElement("tr");
   for(const item of [row.code+" · "+row.name,row.debit,row.credit,row.debitBalance,row.creditBalance])
    tr.append(mk("td",typeof item==="number"?money(item):item));
   trial.append(tr);
  }
  const accountCode=$("ledgerAccount").value;
  const statement=core.accountStatement(p,accountCode);
  const from=$("ledgerFrom").value,to=$("ledgerTo").value;
  const opening=statement.rows.filter(x=>from&&x.date<from).reduce((n,x)=>n+x.debit-x.credit,0);
  const filtered=statement.rows.filter(x=>(!from||x.date>=from)&&(!to||x.date<=to));
  const omitted=Math.max(0,filtered.length-500);
  const visible=filtered.slice(omitted);
  const carry=opening+filtered.slice(0,omitted).reduce((n,x)=>n+x.debit-x.credit,0);
  let running=carry;
  const statementBody=$("ledgerStatement");statementBody.replaceChildren();
  if(from||omitted){
   const openingRow=document.createElement("tr");
   for(const value of ["Başlangıç","Taşınan bakiye",money(0),money(0),money(carry)])
    openingRow.append(mk("td",value));
   statementBody.append(openingRow);
  }
  for(const line of visible){
   running+=line.debit-line.credit;
   const tr=document.createElement("tr");
   for(const value of [line.date+" · "+line.reference,line.description,money(line.debit),money(line.credit),money(running)])
    tr.append(mk("td",value));
   statementBody.append(tr);
  }
  if(!filtered.length)statementBody.append(mk("tr",null));
  $("ledgerStatementStatus").textContent=accountCode+" · "+statement.name+
   " · "+filtered.length+" hareket · Dönem toplam bakiye "+money(filtered.reduce((n,x)=>n+x.debit-x.credit,opening))+
   (filtered.length>500?" · Görünüm son 500 hareketle sınırlı, CSV tam dökümdür.":"");
  const list=$("ledgerEntries");list.replaceChildren();
  const term=$("ledgerSearch").value.toLocaleLowerCase("tr-TR").trim();
  const matched=p.journals.slice().reverse().filter(j=>!term||
    [j.id,j.description,...j.lines.map(l=>l.code+" "+acct[l.code].name)].join(" ").toLocaleLowerCase("tr-TR").includes(term));
  const shown=matched.slice(0,Number($("ledgerLimit").value)||50);
  $("ledgerCount").textContent=shown.length+" / "+matched.length+" fiş gösteriliyor.";
  if(!shown.length)list.append(mk("p","Henüz fiş bulunmuyor.","muted"));
  for(const j of shown){
   const article=mk("article",null,"ledger-voucher");
   article.append(mk("strong",j.date+" · "+j.id),mk("p",j.description));
   for(const l of j.lines)article.append(mk("small",l.code+" · "+acct[l.code].name+" · Borç "+money(l.debit)+" · Alacak "+money(l.credit)));
   const manualId=j.id.startsWith("M-")?j.id.slice(2):null;
   const original=(state().manualJournals||[]).find(x=>x.id===manualId);
   if(original&&!original.reverseOf&&!(state().manualJournals||[]).some(x=>x.reverseOf===manualId)){
    const reverse=mk("button","Ters fiş oluştur","ledger-reverse");reverse.type="button";
    reverse.onclick=()=>{
     if(!confirm("Manuel fiş için ters kayıt açılsın mı?"))return;
     persist(original.lines.map(l=>({code:l.code,debit:l.credit,credit:l.debit})),
      "Ters fiş · "+original.note,today(),manualId);
    };
    article.append(reverse);
   }
   list.append(article);
  }
  const issues=$("ledgerIssues");issues.replaceChildren();$("ledgerIssueCount").textContent=p.warnings.length;
  for(const w of p.warnings.slice(0,100))issues.append(mk("p",w.id+" · "+w.reason,"ledger-issue"));
  if(!p.warnings.length)issues.append(mk("p","Atlanan finans hareketi bulunmadı.","muted"));
 }
 tab.onclick=()=>{
  document.querySelectorAll("#accounting .acct-pane").forEach(p=>p.hidden=p!==panel);
  document.querySelectorAll("#accounting [data-pane]").forEach(b=>{b.classList.remove("active");b.setAttribute("aria-pressed","false");});
  tab.classList.add("active");tab.setAttribute("aria-pressed","true");draw();
 };
 document.querySelectorAll("#accounting [data-pane]").forEach(b=>b.addEventListener("click",()=>{tab.classList.remove("active");tab.setAttribute("aria-pressed","false");}));
 $("ledgerSearch").oninput=draw;$("ledgerLimit").onchange=draw;
 for(const id of ["ledgerAccount","ledgerFrom","ledgerTo"])$(id).onchange=draw;
 $("ledgerStatementCsv").onclick=()=>{
  const p=project(),info=core.accountStatement(p,$("ledgerAccount").value);
  const from=$("ledgerFrom").value,to=$("ledgerTo").value;
  const lines=info.rows.filter(x=>(!from||x.date>=from)&&(!to||x.date<=to));
  csv("nevista-muavin-"+info.code+"-"+today()+".csv",[
   ["Tarih","Fiş","Açıklama","Hesap","Borç","Alacak","Bakiye (+ borç)"],
   ...lines.map(x=>[x.date,x.reference,x.description,info.code,x.debit/100,x.credit/100,x.balance/100])
  ]);
 };

 $("ledgerTrialCsv").onclick=()=>{const p=project();csv("nevista-mizan-"+today()+".csv",[
  ["Kod","Hesap","Borç","Alacak","Borç bakiye","Alacak bakiye"],
  ...p.trial.map(x=>[x.code,x.name,x.debit/100,x.credit/100,x.debitBalance/100,x.creditBalance/100])]);};
 $("ledgerJournalCsv").onclick=()=>{const p=project();csv("nevista-yevmiye-"+today()+".csv",[
  ["Tarih","Fiş","Açıklama","Hesap","Ad","Borç","Alacak"],
  ...p.journals.flatMap(j=>j.lines.map(l=>[j.date,j.id,j.description,l.code,acct[l.code].name,l.debit/100,l.credit/100]))]);};
 const oldRender=render;render=function(){oldRender();draw();};draw();
})();