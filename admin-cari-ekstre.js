"use strict";
/* NEVISTA Cari Ekstre extension. Local demo ONLY; no statutory invoice or bank feed. */
(() => {
 const ledger=window.NEVISTA_LEDGER,$=id=>document.getElementById(id);
 if(!ledger||!$("acct-contacts"))return;
 const wrap=document.createElement("div");
 wrap.className="acct-panel acct-spaced cari-extract";
 wrap.innerHTML='<div class="ledger-heading"><h3>Cari Hesap Ekstresi</h3><button type="button" id="cariDownload">Ekstre CSV</button></div>'+
 '<p class="muted">Cari tahakkuk ve ilişkilendirilmiş kısmi tahsilat/ödeme hareketleri; tutarlar ve tarih sırasına göre hesaplanır. Fatura yerine geçmez.</p>'+
 '<div class="cari-controls"><label for="cariSelect">Cari hesabı seç<select id="cariSelect"></select></label>'+
 '<label for="cariFrom">Başlangıç<input id="cariFrom" type="date"></label>'+
 '<label for="cariTo">Bitiş<input id="cariTo" type="date"></label></div>'+
 '<p id="cariBalance" class="cari-balance" aria-live="polite"></p>'+
 '<div class="ledger-scroll"><table class="ledger-table"><thead><tr><th>Tarih</th><th>Fiş / Kaynak</th><th>Açıklama</th><th>Borç artışı</th><th>Azalış</th><th>Bakiye (+ alacak)</th></tr></thead><tbody id="cariRows"></tbody></table></div>'+
 '<div id="cariWarnings" role="status" aria-live="polite"></div>';
 $("acct-contacts").append(wrap);
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!=null)el.textContent=String(text);return el;};
 const state=()=>db.accounting||{contacts:[],dues:[],transactions:[]};
 const money=value=>(Number(value||0)/100).toLocaleString("tr-TR",{minimumFractionDigits:2,maximumFractionDigits:2})+" ₺";
 function model(){
  const id=$("cariSelect").value;
  return ledger.contactStatement(id,state().dues||[],state().transactions||[]);
 }
 function filteredRows(){
  const m=model(),from=$("cariFrom").value,to=$("cariTo").value;
  const opening=m.rows.filter(r=>from&&r.date<from).reduce((n,r)=>n+r.change,0);
  const rows=m.rows.filter(r=>(!from||r.date>=from)&&(!to||r.date<=to));
  return {model:m,opening,rows,from,to};
 }
 function draw(){
  const select=$("cariSelect"),selected=select.value;
  select.replaceChildren();
  const blank=node("option","Cari seçin");blank.value="";select.append(blank);
  for(const contact of state().contacts||[]){
   const option=node("option",contact.name);option.value=contact.id;select.append(option);
  }
  if([...select.options].some(o=>o.value===selected))select.value=selected;
  const body=$("cariRows");body.replaceChildren();
  const msg=$("cariBalance");
  if(!select.value){msg.textContent="Ekstre için bir cari hesap seçin.";return;}
  const {model:m,opening,rows,from}=filteredRows();
  const missing=Math.max(0,rows.length-400),visible=rows.slice(missing);
  let balance=opening+rows.slice(0,missing).reduce((n,r)=>n+r.change,0);
  const put=values=>{
   const tr=node("tr");
   for(const value of values)tr.append(node("td",value));
   body.append(tr);
  };
  if(from||missing)put(["Dönem başı","—","Taşınan bakiye","—","—",money(balance)]);
  for(const item of visible){
   balance+=item.change;
   put([item.date,item.id,item.note,
    item.change>0?money(item.change):"—",
    item.change<0?money(-item.change):"—",money(balance)]);
  }
  const closing=opening+rows.reduce((n,r)=>n+r.change,0);
  msg.textContent=rows.length+" cari hareketi · Dönem sonu bakiye "+money(closing)+
    " (pozitif: müşteriden alacak, negatif: tedarikçiye borç)"+
    (missing?" · Son 400 hareket gösteriliyor; CSV tüm filtreli hareketleri içerir.":"");
  $("cariWarnings").textContent=m.warnings.length?
   "Kontrol gerektiren kayıtlar: "+m.warnings.slice(0,6).join(" · "):"";
 }
 $("cariSelect").onchange=draw;
 $("cariFrom").onchange=draw;
 $("cariTo").onchange=draw;
 $("cariDownload").onclick=()=>{
  const selection=$("cariSelect").value;
  if(!selection)return;
  const {rows,opening}=filteredRows();
  let balance=opening;
  const data=[["Tarih","Kaynak","Açıklama","Borç artışı ₺","Azalış ₺","Bakiye ₺"],...rows.map(r=>{
   balance+=r.change;
   return [r.date,r.id,r.note,Math.max(0,r.change)/100,Math.max(0,-r.change)/100,balance/100];
  })];
  const csv=v=>{const s=String(v??"");return '"'+(/^\s*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';};
  const uri=URL.createObjectURL(new Blob(["\uFEFF"+data.map(r=>r.map(csv).join(";")).join("\r\n")],
   {type:"text/csv;charset=utf-8"}));
  const a=node("a");a.href=uri;a.download="nevista-cari-ekstre-"+selection+".csv";
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),1000);
 };
 const previous=render;
 render=function(){previous();draw();};
 draw();
})();