"use strict";
/* NEVISTA Muhasebe Merkezi: sadece yerel demo finans takip aracı.
   E-fatura, KDV, vergi, gerçek POS, resmi defter veya banka entegrasyonu değildir. */
(() => {
 const $=id=>document.getElementById(id);
 const fmt=n=>Number(n||0).toLocaleString("tr-TR",{style:"currency",currency:"TRY",minimumFractionDigits:2,maximumFractionDigits:2});
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const localDay=stamp=>{if(!stamp)return "";const d=new Date(stamp);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(d):"";};
 const limit=(s,n=160)=>String(s||"").trim().slice(0,n);
 const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const channels={cash:"Nakit",card:"Kart / POS",bank:"Banka"};
 const validAmount=s=>s!==""&&Number.isFinite(Number(s))&&Number(s)>0&&Number(s)<=1e9&&Math.round(Number(s)*100)/100===Number(s);
 const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T00:00:00Z"));
 const record=o=>({id:crypto.randomUUID(),createdAt:new Date().toISOString(),...o});
 const state=()=>{db.accounting??={version:1,transactions:[],contacts:[],dues:[]};return db.accounting;};
 state();
 const button=document.createElement("button");button.id="n-accounting";button.innerHTML='<span aria-hidden="true">▤</span><span>Muhasebe Merkezi</span>';button.onclick=()=>tab("accounting");
 const target=$("n-smartcash")||$("n-cash");if(target)target.after(button);else document.querySelector("nav").append(button);
 const section=document.createElement("section");section.id="accounting";
 section.innerHTML='<div class="acct-head"><div><div class="eyebrow">NEVISTA / FİNANS YÖNETİMİ</div><h2>Muhasebe Merkezi.</h2><p>Gelir-gider, cari, vade, kasa, banka ve raporlar bir arada.</p></div><span class="acct-flag">YEREL DEMO</span></div>'+
 '<p class="acct-warning">İşletme içi finans takibi içindir: <strong>resmî muhasebe, fiş, e-Fatura, e-Arşiv, KDV, vergi beyannamesi veya POS işlemi yapmaz.</strong> Bu panelin PIN ekranı gerçek güvenlik sağlamaz; gerçek müşteri veya finans bilgilerini kaydetmeyin. Diğer cihazlarla eşitlenmez.</p>'+
 '<div class="acct-tabs"><button data-pane="summary" type="button">Genel Bakış</button><button data-pane="movements" type="button">Kasa & Banka</button><button data-pane="contacts" type="button">Cari Hesaplar</button><button data-pane="dues" type="button">Alacak & Borç</button><button data-pane="reports" type="button">Raporlar</button></div>'+
 '<div id="acct-summary" class="acct-pane"><div class="acct-metrics" id="acctMetrics"></div><div class="acct-two"><div class="acct-panel"><h3>Hızlı işlemler</h3><div class="acct-quick"><button type="button" data-go="movements" class="primary">+ Gelir / gider</button><button type="button" data-go="contacts">+ Cari hesap</button><button type="button" data-go="dues">+ Alacak / borç</button></div><p>Akıllı Kasa tahsilatları ve önceki giderler otomatik hesaplanır; tekrar gelir-gider girmeyin.</p></div><div class="acct-panel"><h3>Yaklaşan vadeler</h3><div id="acctNextDues"></div></div></div></div>'+
 '<div id="acct-movements" class="acct-pane" hidden><div class="acct-two"><div class="acct-panel"><h3>Yeni finans hareketi</h3><form id="acctMoveForm"><label for="amType">Tür</label><select id="amType"><option value="income">Gelir</option><option value="expense">Gider</option><option value="transfer">Hesaplar arası transfer</option></select><label for="amDate">Tarih</label><input id="amDate" type="date" required><label for="amAmount">Tutar (₺)</label><input id="amAmount" type="number" min=".01" max="1000000000" step=".01" required><label for="amAccount">Hesap</label><select id="amAccount"><option value="cash">Nakit</option><option value="card">Kart / POS</option><option value="bank">Banka</option></select><div id="amDestBox" hidden><label for="amDest">Hedef hesap</label><select id="amDest"><option value="bank">Banka</option><option value="cash">Nakit</option><option value="card">Kart / POS</option></select></div><div id="amCatBox"><label for="amCategory">Kategori</label><select id="amCategory"></select></div><label for="amNote">Açıklama</label><input id="amNote" maxlength="160" required><button type="submit" class="primary">Hareketi kaydet</button></form></div><div class="acct-panel"><h3>Hesap hareket bakiyeleri</h3><div id="acctAccounts"></div><p>Gerçek banka bakiyesi değil, yalnızca kaydedilmiş hareketlerin netidir. Açılış bakiyesi içermez.</p></div></div><div class="acct-panel acct-spaced"><div class="acct-toolbar"><h3>Hareketler</h3><select id="amFilter"><option value="all">Tüm işlemler</option><option value="income">Gelirler</option><option value="expense">Giderler</option><option value="transfer">Transferler</option></select></div><div id="acctMovementList"></div></div></div>'+
 '<div id="acct-contacts" class="acct-pane" hidden><div class="acct-two"><div class="acct-panel"><h3>Yeni cari</h3><form id="acctContactForm"><label for="acName">Kişi / firma</label><input id="acName" maxlength="100" required><label for="acType">Tür</label><select id="acType"><option value="customer">Müşteri</option><option value="supplier">Tedarikçi</option><option value="other">Diğer</option></select><label for="acPhone">Telefon (isteğe bağlı)</label><input id="acPhone" type="tel" maxlength="25"><button type="submit" class="primary">Cariyi kaydet</button></form></div><div class="acct-panel"><h3>Cari kartları</h3><div id="acctContactList"></div></div></div></div>'+
 '<div id="acct-dues" class="acct-pane" hidden><div class="acct-two"><div class="acct-panel"><h3>Yeni alacak / borç</h3><form id="acctDueForm"><label for="adType">İşlem türü</label><select id="adType"><option value="receivable">Alacak</option><option value="payable">Borç</option></select><label for="adContact">Cari hesap</label><select id="adContact" required></select><label for="adDate">Vade tarihi</label><input id="adDate" type="date" required><label for="adAmount">Tutar (₺)</label><input id="adAmount" type="number" min=".01" max="1000000000" step=".01" required><label for="adNote">Açıklama</label><input id="adNote" maxlength="160" required><button type="submit" class="primary">Alacak / borç kaydet</button></form></div><div class="acct-panel"><h3>Açık ve kapanan hesaplar</h3><div id="acctDuesList"></div></div></div><p class="acct-hint">Cari hesaplarda kısmi tahsilat ve ödeme yapılabilir. Kalan bakiye kuruş bazında hesaplanır; fazla ödeme reddedilir. Daha önce kapatılmış eski kayıtlar eksik hareket içeriyorsa kontrol gerektirir.</p></div>'+
 '<div id="acct-reports" class="acct-pane" hidden><div class="acct-panel"><h3>Finans raporu</h3><div class="acct-report-controls"><div><label for="arFrom">Başlangıç</label><input id="arFrom" type="date"></div><div><label for="arTo">Bitiş</label><input id="arTo" type="date"></div><button type="button" id="arCsv">CSV dışa aktar</button><button type="button" id="arBackup">Muhasebe JSON indir</button></div><div class="acct-metrics" id="acctReportMetrics"></div><div id="acctReportRows"></div></div></div><p id="acctFeedback" role="status"></p>';
 document.querySelector("main").append(section);navLabels.accounting="Muhasebe Merkezi";
 const feedback=s=>$("acctFeedback").textContent=s;
 const create=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=String(text);if(cls)el.className=cls;return el;};
 const contactName=id=>state().contacts.find(x=>x.id===id)?.name||"Bilinmeyen cari";
 const sources=()=>{
  const jobs=db.jobs.filter(j=>["paid","refunded"].includes(j.status)&&j.paidAt).map(j=>({id:"paid-"+j.id,date:localDay(j.paidAt),type:"income",amount:Number(j.total??j.price??0),account:j.method==="Nakit"?"cash":j.method==="Havale"?"bank":j.method==="Kart"?"card":"unknown",note:(j.serviceName||"Hizmet")+" · #"+j.id,source:"Otomatik tahsilat"}));
  const refunds=db.jobs.filter(j=>j.status==="refunded"&&j.refundedAt).map(j=>({id:"refund-"+j.id,date:localDay(j.refundedAt),type:"expense",amount:Number(j.total??j.price??0),account:j.method==="Nakit"?"cash":j.method==="Havale"?"bank":j.method==="Kart"?"card":"unknown",note:"İade · #"+j.id,source:"Otomatik iade"}));
  const oldExpenses=(db.expenses||[]).filter(e=>e.at).map(e=>({id:"expense-"+e.id,date:localDay(e.at),type:"expense",amount:Number(e.amount||0),account:"unknown",note:e.name||"Eski gider",source:"Eski gider (hesap bilinmiyor)"}));
  return [...jobs,...refunds,...oldExpenses].filter(x=>x.date&&Number.isFinite(x.amount));
 };
 const movements=()=>[...sources(),...state().transactions];
 const figures=rows=>({income:rows.filter(x=>x.type==="income").reduce((n,x)=>n+x.amount,0),expense:rows.filter(x=>x.type==="expense").reduce((n,x)=>n+x.amount,0)});
 const summary=(title,amount,note)=>{const c=create("div",undefined,"acct-metric");c.append(create("small",title),create("strong",fmt(amount)),create("span",note));return c;};
 const list=(el,rows,build,empty)=>{el.replaceChildren();if(!rows.length){el.append(create("p",empty,"acct-empty"));return;}rows.forEach(r=>el.append(build(r)));};
 function persist(change){
  if(simulation||loadError)return feedback("Simülasyonda veya kayıt hatasında finans hareketi kaydedilemez."),false;
  const backup=JSON.stringify(state());
  try{change();localStorage.setItem(v2key,JSON.stringify(db));render();feedback("Kayıt bu cihazda saklandı.");return true;}
  catch(e){db.accounting=JSON.parse(backup);feedback("Kayıt yapılamadı: "+e.message);return false;}
 }
 function setCategories(){
  const transfer=$("amType").value==="transfer",expense=$("amType").value==="expense";
  $("amDestBox").hidden=!transfer;$("amCatBox").hidden=transfer;
  const cats=expense?["Kira","Personel","Ürün / Stok","Faturalar","Bakım","Vergi / Harç","Diğer gider"]:["Hizmet","Ürün satışı","Diğer gelir"];
  $("amCategory").innerHTML=cats.map(c=>'<option>'+safe(c)+'</option>').join("");
 }
 $("amType").onchange=setCategories;setCategories();
 $("amDate").value=today();$("adDate").value=today();$("arFrom").value=today().slice(0,8)+"01";$("arTo").value=today();
 $("acctMoveForm").onsubmit=e=>{
  e.preventDefault();const type=$("amType").value,date=$("amDate").value,raw=$("amAmount").value,amount=Number(raw),accountId=$("amAccount").value,to=$("amDest").value,note=limit($("amNote").value);
  if(!["income","expense","transfer"].includes(type)||!validDate(date)||!validAmount(raw)||!note||!channels[accountId])return feedback("Tarih, hesap, tutar ve açıklamayı kontrol edin.");
  if(type==="transfer"&&(!channels[to]||to===accountId))return feedback("Farklı iki hesap seçin.");
  const value=record({type,date,amount,note,...(type==="transfer"?{from:accountId,to}:{account:accountId,category:$("amCategory").value})});
  if(persist(()=>state().transactions.push(value)))$("acctMoveForm").reset(),$("amDate").value=today(),setCategories();
 };
 $("acctContactForm").onsubmit=e=>{
  e.preventDefault();const name=limit($("acName").value,100),phone=limit($("acPhone").value,25),type=$("acType").value;
  if(name.length<2||!["customer","supplier","other"].includes(type)||state().contacts.length>=500)return feedback("Cari kart bilgilerini kontrol edin (en fazla 500).");
  if(persist(()=>state().contacts.push(record({name,phone,type}))))$("acctContactForm").reset();
 };
 $("acctDueForm").onsubmit=e=>{
  e.preventDefault();const contactId=$("adContact").value,type=$("adType").value,dueDate=$("adDate").value,raw=$("adAmount").value,note=limit($("adNote").value);
  if(!state().contacts.some(c=>c.id===contactId)||!["receivable","payable"].includes(type)||!validDate(dueDate)||!validAmount(raw)||!note)return feedback("Alacak veya borç bilgilerini kontrol edin.");
  if(persist(()=>state().dues.push(record({contactId,type,dueDate,amount:Number(raw),note,status:"open"}))))$("acctDueForm").reset(),$("adDate").value=today();
 };
 function txnRow(t){
  const a=create("article",undefined,"acct-entry"),title=t.type==="transfer"?"Transfer":t.type==="income"?"Gelir":"Gider";
  a.append(create("strong",title+" · "+fmt(t.amount)),create("p",t.date+" · "+t.note),create("small",t.type==="transfer"?channels[t.from]+" → "+channels[t.to]:(channels[t.account]||"Hesap belirtilmemiş")+" · "+(t.source||t.category||"Manuel")));
  if(!t.source&&!t.dueId){
   const del=create("button","Sil","acct-delete");del.type="button";
   del.onclick=()=>{if(confirm("Bu finans hareketi silinsin mi?"))persist(()=>{const idx=state().transactions.findIndex(x=>x.id===t.id);if(idx>=0)state().transactions.splice(idx,1);});};
   a.append(del);
  }
  return a;
 }
 const dueInfo=d=>window.NEVISTA_LEDGER.dueSettlement(d,state().transactions);
 function dueRow(d){
  const a=create("article",undefined,"acct-entry");
  let detail;
  try{detail=dueInfo(d);}catch(e){
   a.append(create("strong",contactName(d.contactId)),
    create("p","Cari tutarı doğrulanamıyor; düzenleme için yedek kontrolü gerekli."));
   return a;
  }
  const remaining=detail.remaining/100;
  a.append(
   create("strong",contactName(d.contactId)+" · "+(d.type==="receivable"?"Alacak":"Borç")),
   create("p",d.note+" · Vade "+d.dueDate+" · Toplam "+fmt(d.amount)),
   create("small","Tahsil/ödeme "+fmt(detail.settled/100)+" · Kalan "+fmt(remaining)),
   create("small",detail.inconsistentClosed?"Eski kapatma kaydı tutarsız: finans hareketlerini kontrol edin":
    detail.overpaid?"Fazla ödeme algılandı; kayıtları kontrol edin":
    remaining===0?"Kapandı":d.dueDate<today()?"Vadesi geçti":"Açık")
  );
  if(d.status==="open"&&detail.remaining>0&&!detail.overpaid&&!detail.invalid.length){
   const holder=create("div",undefined,"acct-inline"),sel=create("select");
   Object.entries(channels).forEach(([key,name])=>{
    const opt=create("option",name);opt.value=key;sel.append(opt);
   });
   const amountInput=create("input");amountInput.type="number";amountInput.min="0.01";
   amountInput.max=String(remaining);amountInput.step="0.01";
   amountInput.value=String(remaining);amountInput.setAttribute("aria-label","Kısmi tahsilat veya ödeme tutarı");
   amountInput.className="acct-partial-input";
   const btn=create("button",d.type==="receivable"?"Tahsil et":"Öde");btn.type="button";
   btn.onclick=()=>{
    const raw=amountInput.value,amount=Number(raw),enteredCents=Math.round(amount*100);
    let latest;
    try{latest=dueInfo(d);}catch{return feedback("Cari bakiye okunamadı.");}
    if(!validAmount(raw)||!Number.isSafeInteger(enteredCents)||enteredCents>latest.remaining||
       latest.overpaid||latest.invalid.length||d.status!=="open"){
     feedback("Ödeme tutarı kalan bakiyeyi aşamaz; 2 ondalık basamak ve pozitif tutar gerekli.");return;
    }
    if(!confirm(contactName(d.contactId)+" · "+fmt(amount)+" "+(d.type==="receivable"?"tahsil edilsin":"ödensin")+" mi?"))return;
    persist(()=>{
     // Re-evaluate before writing. Never duplicate settlement in the same record.
     const current=dueInfo(d);
     if(d.status!=="open"||enteredCents>current.remaining||current.overpaid)
      throw Error("Cari bakiye değişti; yenileyin.");
     state().transactions.push(record({
      date:today(),type:d.type==="receivable"?"income":"expense",
      amount:amount,account:sel.value,category:"Cari ödeme / tahsilat",
      note:d.note,contactId:d.contactId,dueId:d.id
     }));
     if(enteredCents===current.remaining){
      d.status="closed";d.closedAt=new Date().toISOString();
     }
    });
   };
   holder.append(amountInput,sel,btn);a.append(holder);
  }
  return a;
 }
 function draw(){
  const rows=movements(),f=figures(rows);
  const open=state().dues.filter(d=>d.status==="open"&&dueInfo(d).remaining>0);
  const recv=open.filter(d=>d.type==="receivable").reduce((n,d)=>n+dueInfo(d).remaining,0)/100;
  const pay=open.filter(d=>d.type==="payable").reduce((n,d)=>n+dueInfo(d).remaining,0)/100;
  const stats=$("acctMetrics");stats.replaceChildren();
  stats.append(summary("Toplam gelir",f.income,"Mevcut tüm kayıtlar"),summary("Toplam gider",f.expense,"İadeler dahil"),summary("Net hareket",f.income-f.expense,"Kâr / vergi matrahı değil"),summary("Açık alacak",recv,"Tahsil edilmedi"),summary("Açık borç",pay,"Ödenmedi"));
  const dueNext=open.slice().sort((a,b)=>a.dueDate.localeCompare(b.dueDate)).slice(0,5);
  list($("acctNextDues"),dueNext,d=>{const e=create("article",undefined,"acct-entry");e.append(create("b",contactName(d.contactId)),create("p",d.dueDate+" · Kalan "+fmt(dueInfo(d).remaining/100)));return e;},"Yaklaşan vade bulunmuyor.");
  const balance={cash:0,card:0,bank:0};
  rows.forEach(t=>{if(t.type==="transfer"){balance[t.from]-=t.amount;balance[t.to]+=t.amount;}else if(Object.hasOwn(balance,t.account))balance[t.account]+=(t.type==="income"?1:-1)*t.amount;});
  const accounts=$("acctAccounts");accounts.replaceChildren();
  Object.entries(channels).forEach(([key,label])=>{const row=create("div",undefined,"acct-balance");row.append(create("span",label),create("strong",fmt(balance[key])));accounts.append(row);});
  const filter=$("amFilter").value;
  list($("acctMovementList"),rows.filter(x=>filter==="all"||x.type===filter).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,150),txnRow,"Henüz hareket kaydı yok.");
  list($("acctContactList"),state().contacts,c=>{const a=create("article",undefined,"acct-entry");a.append(create("strong",c.name),create("p",(c.type==="customer"?"Müşteri":c.type==="supplier"?"Tedarikçi":"Diğer")+(c.phone?" · "+c.phone:"")));return a;},"Cari hesabı yok.");
  const contacts=$("adContact"),prev=contacts.value;contacts.replaceChildren();const initial=create("option","Cari seçin");initial.value="";contacts.append(initial);
  state().contacts.forEach(c=>{const option=create("option",c.name);option.value=c.id;contacts.append(option);});
  if([...contacts.options].some(o=>o.value===prev))contacts.value=prev;
  list($("acctDuesList"),state().dues.slice().sort((a,b)=>(a.status==="open"?0:1)-(b.status==="open"?0:1)||a.dueDate.localeCompare(b.dueDate)),dueRow,"Alacak veya borç kaydı yok.");
  const from=$("arFrom").value,to=$("arTo").value,period=rows.filter(x=>x.date>=from&&x.date<=to),pf=figures(period),panel=$("acctReportMetrics");
  panel.replaceChildren();panel.append(summary("Dönem geliri",pf.income,"Belirlenen tarih aralığı"),summary("Dönem gideri",pf.expense,"İadeler dahil"),summary("Dönem neti",pf.income-pf.expense,"Kâr değil"));
  list($("acctReportRows"),period.slice().sort((a,b)=>b.date.localeCompare(a.date)).slice(0,100),txnRow,"Bu dönemde hareket yok.");
 }
 let activePane="summary";
 function showPane(name){activePane=name;section.querySelectorAll(".acct-pane").forEach(x=>x.hidden=x.id!=="acct-"+name);section.querySelectorAll("[data-pane]").forEach(b=>{const on=b.dataset.pane===name;b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on));});draw();}
 section.querySelectorAll("[data-pane]").forEach(b=>b.onclick=()=>showPane(b.dataset.pane));
 section.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>showPane(b.dataset.go));
 $("amFilter").onchange=draw;$("arFrom").onchange=draw;$("arTo").onchange=draw;
 function download(name,text,mime){const url=URL.createObjectURL(new Blob([text],{type:mime}));const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
 $("arCsv").onclick=()=>{
  const from=$("arFrom").value,to=$("arTo").value;if(!validDate(from)||!validDate(to)||from>to)return feedback("Tarih aralığını kontrol edin.");
  const data=[["Tarih","Tür","Tutar","Hesap","Açıklama","Kaynak"],...movements().filter(x=>x.date>=from&&x.date<=to).map(x=>[x.date,x.type,x.amount,x.type==="transfer"?channels[x.from]+" > "+channels[x.to]:channels[x.account],x.note,x.source||"Manuel"])];
  const csv=v=>{const s=String(v??"");return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
  download("nevista-finans-"+from+"-"+to+".csv","\ufeff"+data.map(row=>row.map(csv).join(";")).join("\r\n"),"text/csv;charset=utf-8");feedback("Finans raporu indirildi.");
 };
 $("arBackup").onclick=()=>{download("nevista-muhasebe-"+today()+".json",JSON.stringify(state(),null,2),"application/json");feedback("Yalnızca muhasebe kayıtları indirildi. Tam yedek için Yedek Kurtarma bölümünü kullanın.");};
 const previous=render;render=function(){previous();draw();};
 showPane("summary");
})();