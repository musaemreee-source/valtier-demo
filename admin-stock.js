"use strict";
/* NEVISTA stock workspace — local demonstration only, not warehouse automation. */
(() => {
 const core=window.NEVISTA_STOCK,$=id=>document.getElementById(id);
 if(!core||!$("accounting"))return;
 const btn=document.createElement("button");btn.type="button";btn.id="stockTab";
 btn.textContent="Stok & Depo";document.querySelector("#accounting .acct-tabs").append(btn);
 const pane=document.createElement("div");pane.className="acct-pane";pane.id="acct-stock";pane.hidden=true;
 pane.innerHTML=
 '<div class="stock-hero"><div><div class="eyebrow">NEVISTA / STOK OPERASYONU</div>'+
 '<h3>Ürün. Depo. Sayım.</h3><p>Alış–satış belgeleriyle bağlantılı stok kartları ve depo hareketleri.</p></div>'+
 '<span>YEREL DEMO · FİZİKİ STOK DEĞİL</span></div>'+
 '<p class="ledger-caution">Bu ekran, kayıtlı işlemlerden hesaplanan net hareketleri gösterir. Fiziksel sayımı, dönem başı mevcudunu, maliyet muhasebesini, barkod okuyucu entegrasyonunu veya yetkili sunucu kayıtlarını doğrulamaz. Gerçek işletme stokları için kullanmayın.</p>'+
 '<div class="stock-kpis" id="stockKpis"></div>'+
 '<div class="acct-two">'+
 '<div class="acct-panel"><h3>Ürün kartı</h3><form id="stockProductForm">'+
 '<label for="stockSku">Stok kodu (SKU)</label><input id="stockSku" maxlength="32" placeholder="URUN-001" required>'+
 '<label for="stockName">Ürün adı</label><input id="stockName" maxlength="160" required>'+
 '<label for="stockBarcode">Barkod (isteğe bağlı)</label><input id="stockBarcode" maxlength="64" placeholder="EAN / diğer barkod değeri">'+
 '<label for="stockMinimum">Asgari stok uyarısı</label><input id="stockMinimum" type="number" min="0" max="1000000" step="1" value="0" required>'+
 '<button type="submit" class="primary">Ürün kartı oluştur</button></form></div>'+
 '<div class="acct-panel"><h3>Depo tanımı</h3><form id="stockWarehouseForm">'+
 '<label for="stockWarehouseName">Depo adı</label><input id="stockWarehouseName" maxlength="100" required placeholder="Üst Kat Deposu">'+
 '<button type="submit" class="primary">Depo ekle</button></form>'+
 '<p class="muted">Ana Depo varsayılan olarak bulunur; eski belgeler bu depoya yansır.</p>'+
 '<div id="stockWarehouses"></div></div></div>'+
 '<div class="acct-two"><div class="acct-panel"><h3>Stok sayımı / düzeltme</h3>'+
 '<form id="stockCountForm"><label for="stockCountSku">Ürün</label><select id="stockCountSku" required></select>'+
 '<label for="stockCountWarehouse">Depo</label><select id="stockCountWarehouse" required></select>'+
 '<label for="stockPhysicalCount">Sayılan adet</label><input id="stockPhysicalCount" type="number" step="1" min="0" max="1000000" required>'+
 '<label for="stockCountNote">Sayım gerekçesi</label><input id="stockCountNote" maxlength="160" required placeholder="Fiili sayım farkı">'+
 '<button type="submit" class="primary">Sayım farkını kaydet</button></form>'+
 '<p class="muted">Girilen fiili sayım ile kayıtlı net miktar arasındaki fark ayrı düzeltme hareketi olarak saklanır; geçmiş fişler silinmez.</p></div>'+
 '<div class="acct-panel"><h3>Depolar arası aktarım</h3>'+
 '<form id="stockTransferForm"><label for="stockTransferSku">Ürün</label><select id="stockTransferSku" required></select>'+
 '<label for="stockTransferFrom">Kaynak depo</label><select id="stockTransferFrom" required></select>'+
 '<label for="stockTransferTo">Hedef depo</label><select id="stockTransferTo" required></select>'+
 '<label for="stockTransferQty">Miktar</label><input id="stockTransferQty" type="number" min="1" max="1000000" step="1" required>'+
 '<label for="stockTransferNote">Açıklama</label><input id="stockTransferNote" maxlength="160" required>'+
 '<button type="submit" class="primary">Depolar arası aktar</button></form></div></div>'+
 '<div class="acct-panel acct-spaced"><div class="ledger-heading"><h3>Ürün ve Miktar Özeti</h3><button id="stockExport" type="button">Stok CSV</button></div>'+
 '<div id="stockItems"></div></div>'+
 '<div class="acct-panel acct-spaced"><h3>Depo Bazlı Hareketler ve Kontroller</h3><div id="stockBalances"></div>'+
 '<div id="stockWarnings" role="status"></div></div>'+
 '<p id="stockFeedback" role="status" aria-live="polite"></p>';
 $("accounting").insertBefore(pane,$("acctFeedback"));
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=String(text);if(cls)e.className=cls;return e;};
 const state=()=>{db.accounting??={version:1,contacts:[],dues:[],transactions:[]};return db.accounting;};
 const data=()=>core.project({
  products:state().stockProducts||[],warehouses:state().stockWarehouses||[],
  invoices:state().invoiceDrafts||[],movements:state().stockMovements||[]
 });
 const today=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const fmt=n=>(n/100).toLocaleString("tr-TR",{style:"currency",currency:"TRY",minimumFractionDigits:2,maximumFractionDigits:2});
 const feedback=t=>$("stockFeedback").textContent=t;
 const safeSave=(edit)=>{
  if(simulation||loadError)return feedback("Simülasyon veya hatalı kayıtta stok değiştirme kapalı."),false;
  const snapshot=JSON.stringify(state());
  try{
   edit();localStorage.setItem(v2key,JSON.stringify(db));draw();
   feedback("Stok hareketi bu cihazda kaydedildi.");return true;
  }catch(error){db.accounting=JSON.parse(snapshot);feedback("İşlem kaydedilemedi: "+error.message);return false;}
 };
 const options=(id,list,selected)=>{
  const select=$(id),old=selected??select.value;select.replaceChildren();
  for(const [value,label] of list){
   const opt=node("option",label);opt.value=value;select.append(opt);
  }
  if([...select.options].some(x=>x.value===old))select.value=old;
 };
 function draw(){
  const p=data();
  const products=p.products.map(x=>[x.sku,x.sku+" · "+x.name]);
  const wh=p.warehouses.map(x=>[x.id,x.name]);
  for(const id of ["stockCountSku","stockTransferSku"])options(id,products);
  for(const id of ["stockCountWarehouse","stockTransferFrom","stockTransferTo"])options(id,wh);
  const kpis=$("stockKpis");kpis.replaceChildren();
  for(const [name,value,sub] of [
   ["Ürün kartları",p.products.length,"Kayıtlı SKU"],
   ["Depolar",p.warehouses.length,"Tanımlı depo"],
   ["Net hareket",p.items.reduce((n,x)=>n+x.onHand,0),"Toplam giriş – çıkış"],
   ["Kontrol gereken",p.issues.length,"Eksik kod / negatif hareket"]
  ]){
   const tile=node("div",null,"stock-kpi");
   tile.append(node("small",name),node("strong",value),node("span",sub));kpis.append(tile);
  }
  const warehouses=$("stockWarehouses");warehouses.replaceChildren();
  for(const w of p.warehouses)warehouses.append(node("p",w.name+" · "+w.id,"muted"));
  const productsEl=$("stockItems");productsEl.replaceChildren();
  if(!p.items.length)productsEl.append(node("p","Ürün kartı bulunmuyor.","muted"));
  for(const item of p.items){
   const row=node("div",null,"stock-item");
   row.append(node("strong",item.sku+" · "+item.name),
    node("span","Giriş "+item.inbound+" / Çıkış "+item.outbound+" / Net "+item.onHand),
    node("small",item.indicativeUnitCost==null?"Alış maliyeti bilinmiyor":
      "Gözlenen ortalama alış birimi "+fmt(item.indicativeUnitCost)+" (resmî maliyet değil)"));
   if(item.low)row.append(node("small","Asgari seviye uyarısı · eşik "+item.min,"stock-low"));
   productsEl.append(row);
  }
  const balances=$("stockBalances");balances.replaceChildren();
  if(!p.balances.length)balances.append(node("p","Depo hareketi yok.","muted"));
  for(const item of p.balances){
   const w=p.warehouses.find(x=>x.id===item.warehouseId)?.name||item.warehouseId;
   balances.append(node("p",w+" · "+item.sku+" · Net "+item.quantity+" adet","stock-balance-row"));
  }
  $("stockWarnings").replaceChildren();
  for(const issue of p.issues.slice(0,30))
   $("stockWarnings").append(node("p",issue.id+" · "+issue.reason,"stock-warning"));
 }
 $("stockProductForm").onsubmit=e=>{
  e.preventDefault();
  const sku=$("stockSku").value.trim().toUpperCase(),name=$("stockName").value.trim();
  const barcode=$("stockBarcode").value.trim(),min=Number($("stockMinimum").value);
  if(!core.validSku(sku)||name.length<2||name.length>160||barcode.length>64||
     !Number.isInteger(min)||min<0||min>1000000)
   return feedback("Stok kodu, barkod, ürün adı veya eşik geçersiz.");
  if(data().products.some(x=>x.sku===sku))return feedback("Bu stok kodu zaten mevcut.");
  if(barcode&&(state().stockProducts||[]).some(x=>x.barcode===barcode))
   return feedback("Barkod başka ürün kartında kullanılmış.");
  if(safeSave(()=>{
   state().stockProducts??=[];
   state().stockProducts.push({sku,name,barcode,min,createdAt:new Date().toISOString()});
  }))$("stockProductForm").reset();
 };
 $("stockWarehouseForm").onsubmit=e=>{
  e.preventDefault();const name=$("stockWarehouseName").value.trim();
  if(name.length<2||name.length>100)return feedback("Depo adı 2–100 karakter olmalı.");
  if(data().warehouses.some(x=>x.name.toLocaleLowerCase("tr")===name.toLocaleLowerCase("tr")))
   return feedback("Bu isimde depo mevcut.");
  if(safeSave(()=>{
   state().stockWarehouses??=[];
   state().stockWarehouses.push({id:crypto.randomUUID(),name,createdAt:new Date().toISOString()});
  }))$("stockWarehouseForm").reset();
 };
 $("stockCountForm").onsubmit=e=>{
  e.preventDefault();
  const sku=$("stockCountSku").value,warehouseId=$("stockCountWarehouse").value,
   physical=Number($("stockPhysicalCount").value),note=$("stockCountNote").value.trim();
  if(!Number.isInteger(physical)||physical<0||physical>1000000||note.length<3||note.length>160)
   return feedback("Sayım miktarı veya gerekçesi hatalı.");
  const p=data(),prior=p.balances.find(x=>x.sku===sku&&x.warehouseId===warehouseId)?.quantity||0;
  const quantity=physical-prior;
  if(!quantity)return feedback("Sayım farkı yok; hareket oluşturulmadı.");
  let movements;try{movements=core.validateMovement({kind:"adjustment",sku,warehouseId,quantity},p);}
  catch(error){return feedback(error.message);}
  if(!confirm(prior+" adet kayıtlı / "+physical+" adet sayıldı. Fark: "+quantity+". Düzeltme kaydedilsin mi?"))return;
  if(safeSave(()=>{
   state().stockMovements??=[];
   for(const m of movements)state().stockMovements.push({...m,id:crypto.randomUUID(),date:today(),note,
    createdAt:new Date().toISOString()});
  }))$("stockCountForm").reset();
 };
 $("stockTransferForm").onsubmit=e=>{
  e.preventDefault();
  const sku=$("stockTransferSku").value,warehouseId=$("stockTransferFrom").value,
   toWarehouse=$("stockTransferTo").value,quantity=Number($("stockTransferQty").value),
   note=$("stockTransferNote").value.trim();
  if(note.length<3||note.length>160)return feedback("Aktarım açıklaması zorunlu.");
  let movements;
  try{movements=core.validateMovement({kind:"transfer",sku,warehouseId,toWarehouse,quantity},data());}
  catch(error){return feedback(error.message);}
  if(!confirm("Depolar arasında "+quantity+" adet aktarım kaydedilsin mi?"))return;
  if(safeSave(()=>{
   const transferId=crypto.randomUUID();
   state().stockMovements??=[];
   for(const m of movements)state().stockMovements.push({...m,id:crypto.randomUUID(),
    transferId,date:today(),note,createdAt:new Date().toISOString()});
  }))$("stockTransferForm").reset();
 };
 $("stockExport").onclick=()=>{
  const p=data(),rows=[["SKU","Ürün","Giriş","Çıkış","Net hareket","Gözlenen ortalama alış ₺"],
   ...p.items.map(x=>[x.sku,x.name,x.inbound,x.outbound,x.onHand,
    x.indicativeUnitCost==null?"":x.indicativeUnitCost/100])];
  const cell=s=>{const t=String(s??"");return '"'+(/^[=+@-]/.test(t)?"'":"")+t.replaceAll('"','""')+'"';};
  const blob=new Blob(["\uFEFF"+rows.map(r=>r.map(cell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download="nevista-stok-hareketleri.csv";
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 btn.onclick=()=>{
  document.querySelectorAll("#accounting .acct-pane").forEach(p=>p.hidden=p!==pane);
  document.querySelectorAll("#accounting .acct-tabs button").forEach(b=>{
   b.classList.remove("active");b.setAttribute("aria-pressed","false");
  });
  btn.classList.add("active");btn.setAttribute("aria-pressed","true");draw();
 };
 document.querySelectorAll("#accounting .acct-tabs button").forEach(b=>{
  if(b!==btn)b.addEventListener("click",()=>{btn.classList.remove("active");btn.setAttribute("aria-pressed","false");});
 });
 const previous=render;render=function(){previous();draw();};draw();
})();