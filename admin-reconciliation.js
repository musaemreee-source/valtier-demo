"use strict";
/* Local demonstration bank reconciliation. No bank account access, no posting. */
(() => {
 const core=window.NEVISTA_RECON,$=id=>document.getElementById(id);
 if(!core||!$("accounting"))return;
 const tabs=document.querySelector("#accounting .acct-tabs");
 if(!tabs)return;
 const button=document.createElement("button");
 button.id="reconTab";button.type="button";button.textContent="Banka Mutabakatı";
 tabs.append(button);
 const pane=document.createElement("div");
 pane.id="acct-reconciliation";pane.className="acct-pane";pane.hidden=true;
 pane.innerHTML='<div class="ledger-hero"><div><div class="eyebrow">NEVISTA / MUTABAKAT</div><h3>Kasa · Banka Kontrolü.</h3>'+
 '<p>Hareketleri bankadan aldığın CSV ekstresiyle karşılaştır. Şüpheli hareketler ayrı kalsın.</p></div>'+
 '<span>YEREL DEMO · BANKA BAĞLANTISI YOK</span></div>'+
 '<p class="ledger-caution">Bu ekran yalnız karşılaştırma yapar. CSV içeriği bankaya gönderilmez, finans kayıtlarına otomatik yazılmaz. Eşleşme kesin doğrulama değildir; banka ekstresindeki hassas verileri paylaşmayın.</p>'+
 '<div class="acct-two"><div class="acct-panel"><h3>Ekstreyi içe aktar</h3>'+
 '<label for="reconAccount">Karşılaştırılacak hesap</label><select id="reconAccount">'+
 '<option value="bank">102 · Bankalar</option><option value="card">108 · POS</option><option value="cash">100 · Kasa</option></select>'+
 '<label for="reconFile">CSV ekstre dosyası</label><input id="reconFile" type="file" accept=".csv,text/csv,text/plain">'+
 '<p class="muted">Beklenen sütunlar: <code>Tarih;Tutar;Açıklama</code>. Tarih YYYY-AA-GG. Giren para pozitif, çıkan para negatif. En fazla 1000 hareket.</p>'+
 '<label for="reconTolerance">Tarih toleransı</label><select id="reconTolerance"><option value="0">Aynı gün</option><option value="1">±1 gün</option><option value="2" selected>±2 gün</option><option value="3">±3 gün</option></select>'+
 '<button id="reconRun" type="button" class="primary">Mutabakatı hesapla</button>'+
 '<p id="reconFeedback" role="status" aria-live="polite"></p></div>'+
 '<div class="acct-panel"><h3>Mutabakat özeti</h3><div id="reconSummary"></div>'+
 '<p class="muted">Bir tutar için birden fazla uygun işlem varsa otomatik eşleştirme yapılmaz.</p></div></div>'+
 '<div class="acct-panel acct-spaced"><h3>Eşleşmeyen ekstre hareketleri</h3><div id="reconMissingBank"></div></div>'+
 '<div class="acct-panel acct-spaced"><h3>Ekstrede bulunmayan sistem hareketleri</h3><div id="reconMissingLedger"></div></div>'+
 '<div class="acct-panel acct-spaced"><h3>Eşleşen hareketler</h3><div id="reconMatches"></div></div>';
 $("accounting").insertBefore(pane,$("acctFeedback"));
 let upload=null;
 const trMoney=c=>(Number(c)/100).toLocaleString("tr-TR",{style:"currency",currency:"TRY"});
 const safe=(tag,content)=>{const x=document.createElement(tag);x.textContent=String(content??"");return x;};
 const show= (id,items,formatter)=>{
  const node=$(id);node.replaceChildren();
  if(!items.length){node.append(safe("p","Bu grupta hareket yok."));return;}
  const list=document.createElement("div");list.className="recon-list";
  for(const item of items.slice(0,200)){
   const row=document.createElement("div");row.className="recon-row";
   row.append(safe("strong",formatter(item)));list.append(row);
  }
  node.append(list);
  if(items.length>200)node.append(safe("p","İlk 200 hareket gösteriliyor."));
 };
 $("reconFile").onchange=()=>{
  upload=null;$("reconSummary").replaceChildren();
  $("reconFeedback").textContent="Ekstre seçildi; mutabakatı hesaplayın.";
 };
 $("reconRun").onclick=async()=>{
  const file=$("reconFile").files?.[0];
  if(!file){$("reconFeedback").textContent="Önce CSV dosyasını seçin.";return;}
  if(file.size>2000000){$("reconFeedback").textContent="Dosya 2 MB sınırını aşıyor.";return;}
  try{
   upload=core.parseStatement(await file.text());
   const ledgerLines=core.candidates((db.accounting||{}).transactions||[],$("reconAccount").value);
   const result=core.reconcile(upload.rows,ledgerLines,Number($("reconTolerance").value));
   const stats=$("reconSummary");stats.replaceChildren();
   for(const [k,v] of [
    ["Eşleşen",String(result.matches.length)],
    ["Eşleşmeyen ekstre",String(result.unmatchedBank.length)],
    ["Sistemde eşleşmeyen",String(result.unmatchedLedger.length)],
    ["Ekstre hareket toplamı",trMoney(result.bankTotal)],
    ["Sistem hareket toplamı",trMoney(result.ledgerTotal)],
    ["İki toplam farkı",trMoney(result.difference)]
   ]){
    const row=document.createElement("div");row.className="recon-row";
    row.append(safe("span",k),safe("strong",v));stats.append(row);
   }
   show("reconMissingBank",result.unmatchedBank,
    t=>t.date+" · "+trMoney(t.amount)+" · "+t.description+" · "+t.reason);
   show("reconMissingLedger",result.unmatchedLedger,
    t=>t.date+" · "+trMoney(t.amount)+" · "+t.description);
   show("reconMatches",result.matches,
    m=>m.bank.date+" · "+trMoney(m.bank.amount)+" · "+m.bank.description+" / "+m.ledger.description);
   $("reconFeedback").textContent=upload.warnings.length?
    upload.warnings.length+" satır aktarılmadı: "+upload.warnings.slice(0,4).join("; "):
    "Karşılaştırma tamamlandı. Hiçbir finans kaydı değiştirilmedi.";
  }catch(e){$("reconFeedback").textContent="Dosya okunamadı: "+e.message;}
 };
 button.onclick=()=>{
  document.querySelectorAll("#accounting .acct-pane").forEach(x=>x.hidden=x!==pane);
  document.querySelectorAll("#accounting [data-pane]").forEach(x=>{
   x.classList.remove("active");x.setAttribute("aria-pressed","false");
  });
  $("ledgerTab")?.classList.remove("active");
  button.classList.add("active");button.setAttribute("aria-pressed","true");
 };
 document.querySelectorAll("#accounting [data-pane],#ledgerTab").forEach(b=>b.addEventListener("click",()=>{
  button.classList.remove("active");button.setAttribute("aria-pressed","false");
 }));
})();