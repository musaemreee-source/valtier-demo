"use strict";
/* NEVISTA internal invoice draft register: NOT official e-Fatura or legal invoice. */
(() => {
 const core=window.NEVISTA_INVOICES,$=id=>document.getElementById(id);
 if(!core||!$("accounting"))return;
 const tabButton=document.createElement("button");
 tabButton.textContent="Alış & Satış Belgeleri";tabButton.type="button";tabButton.id="invoiceTab";
 document.querySelector("#accounting .acct-tabs").append(tabButton);
 const pane=document.createElement("div");pane.id="acct-invoices";pane.className="acct-pane";pane.hidden=true;
 pane.innerHTML='<div class="invoice-hero"><div><div class="eyebrow">NEVISTA / TİCARİ BELGELER</div><h3>Alış. Satış. Cari Takip.</h3>'+
 '<p>Kalemli belgeler, KDV ayrımı, vade ve cari tahakkuk.</p></div><span>İÇ BELGE TASLAĞI · E-FATURA DEĞİL</span></div>'+
 '<p class="ledger-caution">Bu belgeler yalnız işletme içi taslaklardır; resmî fatura numarası, e-Fatura/e-Arşiv, e-belge gönderimi, stok miktar güncellemesi veya vergi beyanı oluşturmaz. Örnek KDV oranları mutlaka yetkili kişi tarafından doğrulanmalıdır. Gerçek finans verilerini bu yerel demoya kaydetmeyin.</p>'+
 '<div class="acct-two"><div class="acct-panel"><h3>Belge oluştur</h3><form id="invoiceForm">'+
 '<label for="invType">Belge türü</label><select id="invType"><option value="sale">Satış / Alacak</option><option value="purchase">Alış / Borç</option></select>'+
 '<label for="invContact">Cari hesap</label><select id="invContact" required></select>'+
 '<div class="invoice-split"><label for="invDate">İşlem tarihi<input id="invDate" type="date" required></label>'+
 '<label for="invDueDate">Vade tarihi<input id="invDueDate" type="date" required></label></div>'+
 '<label for="invNote">Belge açıklaması</label><input id="invNote" maxlength="160" placeholder="Sipariş veya açıklama">'+
 '<div class="ledger-heading"><h3>Kalemler</h3><button id="invAddLine" type="button">+ Kalem ekle</button></div>'+
 '<div id="invLines"></div><div id="invTotals" class="invoice-total"></div>'+
 '<button id="invSave" type="submit" class="primary">Taslak belgeyi kaydet</button></form>'+
 '<p id="invFeedback" role="status" aria-live="polite"></p></div>'+
 '<div class="acct-panel"><div class="ledger-heading"><h3>Belge kayıtları</h3><span id="invCount"></span></div>'+
 '<div class="invoice-filters"><label for="invFilter">Durum<select id="invFilter"><option value="all">Tümü</option><option value="draft">Taslak</option><option value="posted">Cariye işlendi</option></select></label></div>'+
 '<div id="invRegister" aria-live="polite"></div></div></div>'+
 '<div class="acct-panel acct-spaced"><div class="ledger-heading"><h3>Belge Bazlı Stok Hareketleri</h3><span>FİZİKİ STOK DEĞİL</span></div>'+
 '<p class="muted">Sadece cariye işlenmiş stok kalemlerinin alış ve satış miktarları. Açılış stoku, sayım, maliyet ve depolar dahil değildir.</p>'+
 '<div id="invStockReport"></div></div>';
 $("accounting").insertBefore(pane,$("acctFeedback"));
 const el=(tag,text,cls)=>{const x=document.createElement(tag);if(text!==undefined&&text!==null)x.textContent=String(text);if(cls)x.className=cls;return x;};
 const fmt=c=>(c/100).toLocaleString("tr-TR",{style:"currency",currency:"TRY",minimumFractionDigits:2,maximumFractionDigits:2});
 const localDay=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const account=()=>{db.accounting??={version:1,transactions:[],contacts:[],dues:[]};return db.accounting;};
 const messages=t=>$("invFeedback").textContent=t;
 function newLine(defaults={}){
  const line=el("div",null,"invoice-line");
  line.innerHTML='<label>Ürün kartından seç<select class="inv-product"><option value="">Manuel hizmet / ürün</option></select></label>'+ 
  '<label>Kalem adı<input class="inv-name" maxlength="160" required placeholder="Saç kesimi / Ürün"></label>'+
   '<label>Tür<select class="inv-kind"><option value="service">Hizmet</option><option value="stock">Stok ürünü (kayıt amaçlı)</option></select></label>'+
   '<label>Stok kodu<input class="inv-sku" maxlength="32" placeholder="URUN-001"></label>'+
   '<label>Miktar<input class="inv-qty" type="number" min="1" max="100000" step="1" required value="1"></label>'+
   '<label>Birim fiyat (KDV hariç) ₺<input class="inv-unit" type="number" min=".01" max="999999999" step=".01" required></label>'+
   '<label>Örnek KDV<select class="inv-vat"><option value="20">%20</option><option value="10">%10</option><option value="1">%1</option><option value="0">%0</option></select></label>'+
   '<button type="button" class="inv-remove" aria-label="Kalemi kaldır">×</button>';
  const selector=line.querySelector(".inv-product");
  for(const item of (account().stockProducts||[])){
   const option=el("option",item.sku+" · "+item.name);option.value=item.sku;selector.append(option);
  }
  selector.onchange=()=>{
   const item=(account().stockProducts||[]).find(x=>x.sku===selector.value);
   if(!item)return;
   line.querySelector(".inv-name").value=item.name;
   line.querySelector(".inv-sku").value=item.sku;
   line.querySelector(".inv-kind").value="stock";
   updateTotals();
  };
  line.querySelector(".inv-name").value=defaults.name||"";
  line.querySelector(".inv-kind").value=defaults.kind||"service";
  line.querySelector(".inv-sku").value=defaults.sku||"";
  line.querySelector(".inv-qty").value=defaults.quantity||1;
  line.querySelector(".inv-unit").value=defaults.unitPrice||"";
  line.querySelector(".inv-vat").value=defaults.vatRate??20;
  line.querySelector(".inv-remove").onclick=()=>{line.remove();updateTotals();};
  line.querySelectorAll("input,select").forEach(i=>i.addEventListener("input",updateTotals));
  $("invLines").append(line);updateTotals();
 }
 function snapshot(){
  const lines=[...$("invLines").querySelectorAll(".invoice-line")].map(row=>({
   name:row.querySelector(".inv-name").value,kind:row.querySelector(".inv-kind").value,
   sku:row.querySelector(".inv-sku").value,
   quantity:row.querySelector(".inv-qty").value,unitPrice:row.querySelector(".inv-unit").value,
   vatRate:row.querySelector(".inv-vat").value
  }));
  return {type:$("invType").value,contactId:$("invContact").value,
   date:$("invDate").value,dueDate:$("invDueDate").value,
   note:$("invNote").value.trim(),lines};
 }
 function updateTotals(){
  const target=$("invTotals");target.replaceChildren();
  try{
   const doc=snapshot();
   const total=core.calculate({...doc,contactId:doc.contactId||"_preview_",
    date:doc.date||localDay(),dueDate:doc.dueDate||doc.date||localDay()});
   for(const [name,value] of [["Ara toplam",total.net],["KDV toplamı (örnek)",total.vat],["Genel toplam",total.gross]]){
    const row=el("div",null,"invoice-total-row");
    row.append(el("span",name),el("strong",fmt(value)));target.append(row);
   }
  }catch{target.append(el("span","Kalemler tamamlandığında tutarlar hesaplanır."));}
 }
 function persist(mutator){
  if(simulation||loadError)return messages("Simülasyonda veya yükleme hatasında belge kaydedilemez."),false;
  const original=JSON.stringify(account());
  try{
   mutator();
   localStorage.setItem(v2key,JSON.stringify(db));
   draw();messages("İşlem bu cihazda kaydedildi.");return true;
  }catch(error){
   db.accounting=JSON.parse(original);
   messages("Kayıt yapılamadı: "+error.message);return false;
  }
 }
 function draw(){
  const dropdown=$("invContact"),selected=dropdown.value;
  dropdown.replaceChildren();
  const empty=el("option","Cari seçin");empty.value="";dropdown.append(empty);
  for(const contact of account().contacts||[]){
   const option=el("option",contact.name);option.value=contact.id;dropdown.append(option);
  }
  if([...dropdown.options].some(x=>x.value===selected))dropdown.value=selected;
  const invoices=account().invoiceDrafts||[];
  const stock=window.NEVISTA_INVOICE_STOCK.stockMovement(invoices);
  const stockBox=$("invStockReport");stockBox.replaceChildren();
  if(!stock.rows.length)stockBox.append(el("p","İşlenmiş stok ürünü hareketi yok.","muted"));
  for(const item of stock.rows){
   const row=el("div",null,"invoice-stock-row");
   row.append(el("strong",item.sku+" · "+item.name),
    el("span","Alış "+item.purchased+" / Satış "+item.sold+" / Net hareket "+item.net));
   stockBox.append(row);
  }
  if(stock.negative.length||stock.warnings.length)
   stockBox.append(el("p","Kontrol gerektiriyor: "+[
    ...stock.negative.map(x=>"Negatif net hareket "+x),...stock.warnings
   ].slice(0,8).join("; "),"invoice-stock-warning"));
  const filtered=invoices.filter(x=>$("invFilter").value==="all"||x.status===$("invFilter").value);
  $("invCount").textContent=filtered.length+" / "+invoices.length;
  const list=$("invRegister");list.replaceChildren();
  if(!filtered.length)list.append(el("p","Henüz belge kaydı bulunmuyor.","muted"));
  for(const doc of filtered.slice().reverse().slice(0,120)){
   const box=el("article",null,"invoice-record");
   const contact=account().contacts?.find(x=>x.id===doc.contactId)?.name||"Bilinmeyen cari";
   box.append(el("strong",(doc.type==="sale"?"SATIŞ":"ALIŞ")+" · "+doc.number),
    el("p",contact+" · "+doc.date+" · Vade "+doc.dueDate),
    el("p","Net "+fmt(doc.net)+" + KDV "+fmt(doc.vat)+" = "+fmt(doc.gross)),
    el("small",doc.status==="posted"?"Cari hesaba işlendi":"Taslak · Cari henüz etkilenmedi"));
   if(doc.status==="draft"){
    const post=el("button","Cari hesaba işle","invoice-post");post.type="button";
    post.onclick=()=>postInvoice(doc.id);box.append(post);
   }
   list.append(box);
  }
 }
 function postInvoice(id){
  const doc=account().invoiceDrafts?.find(x=>x.id===id);
  if(!doc||doc.status!=="draft")return messages("Belge zaten işlenmiş veya bulunamadı.");
  let calc;
  try{calc=core.calculate(doc);}catch(e){return messages("Belge geçersiz: "+e.message);}
  if(calc.gross!==doc.gross||calc.net!==doc.net||calc.vat!==doc.vat)
   return messages("Belge tutarları değişmiş, işlem reddedildi.");
  if(account().dues.some(x=>x.invoiceId===id))
   return messages("Bu belgeye bağlı cari tahakkuk zaten var; ikinci kez işlenemez.");
  if(!account().contacts.some(x=>x.id===doc.contactId))
   return messages("Belgenin cari hesabı artık bulunamıyor.");
  if(!confirm("Belge cari hesaba işlenecek; alacak/borç ve yevmiye projeksiyonu oluşturulacak. Devam?"))return;
  persist(()=>{
   const now=new Date().toISOString();
   const due={
    id:crypto.randomUUID(),createdAt:now,issueDate:doc.date,
    type:doc.type==="sale"?"receivable":"payable",
    contactId:doc.contactId,dueDate:doc.dueDate,amount:doc.gross/100,
    note:"İç belge "+doc.number+(doc.note?" · "+doc.note:""),
    status:"open",invoiceId:doc.id
   };
   account().dues.push(due);
   doc.status="posted";doc.postedAt=now;doc.dueId=due.id;
  });
 }
 $("invoiceForm").onsubmit=e=>{
  e.preventDefault();const doc=snapshot();
  let result;try{result=core.calculate(doc);}catch(e){messages(e.message);return;}
  if(!account().contacts.some(x=>x.id===doc.contactId))return messages("Geçerli cari seçin.");
  if(doc.note.length>160)return messages("Açıklama en çok 160 karakter olabilir.");
  if(!confirm("Bu yalnız işletme içi belge taslağıdır; resmî fatura oluşturulmaz. Kaydedilsin mi?"))return;
  if(persist(()=>{
   const id=crypto.randomUUID(),now=new Date().toISOString();
   const next=(account().invoiceDrafts||[]).length+1;
   account().invoiceDrafts??=[];
   account().invoiceDrafts.push({
    ...doc,id,createdAt:now,number:"NV-IC-"+String(next).padStart(6,"0"),
    status:"draft",lines:result.lines.map(x=>({
     name:x.name,kind:x.kind,sku:x.sku,quantity:x.quantity,unitPrice:(x.unit/100).toFixed(2),
     vatRate:x.rate,net:x.net,vat:x.vat,gross:x.gross
    })),net:result.net,vat:result.vat,gross:result.gross
   });
  })){
   $("invNote").value="";$("invLines").replaceChildren();newLine();
  }
 };
 $("invAddLine").onclick=()=>newLine();
 $("invFilter").onchange=draw;
 const day=localDay();$("invDate").value=day;$("invDueDate").value=day;
 $("invDate").onchange=updateTotals;$("invDueDate").onchange=updateTotals;
 newLine();
 tabButton.onclick=()=>{
  document.querySelectorAll("#accounting .acct-pane").forEach(p=>p.hidden=p!==pane);
  document.querySelectorAll("#accounting [data-pane]").forEach(b=>{b.classList.remove("active");b.setAttribute("aria-pressed","false");});
  $("ledgerTab")?.classList.remove("active");
  $("reconTab")?.classList.remove("active");
  tabButton.classList.add("active");tabButton.setAttribute("aria-pressed","true");
  draw();
 };
 document.querySelectorAll("#accounting [data-pane],#ledgerTab,#reconTab").forEach(b=>b?.addEventListener("click",()=>{
  tabButton.classList.remove("active");tabButton.setAttribute("aria-pressed","false");
 }));
 const oldRender=render;render=function(){oldRender();draw();};
 draw();
})();