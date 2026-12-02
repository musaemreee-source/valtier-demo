"use strict";
/* NEVISTA Akıllı Kasa — yalnızca yerel yönetim demosu.
   Ödeme işlemez, POS'a bağlanmaz, mali fiş veya e-fatura oluşturmaz. */
(() => {
 const el=id=>document.getElementById(id);
 const dateOf=iso=>{if(!iso)return "";const d=new Date(iso);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit"}).format(d):"";};
 const today=()=>dateOf(new Date().toISOString());
 const fmt=n=>Number(n||0).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:2});
 const methods=["Nakit","Kart","Havale"];
 const menu=document.createElement("button");menu.id="n-smartcash";
 menu.innerHTML='<span aria-hidden="true">▤</span><span>Akıllı Kasa</span>';menu.onclick=()=>tab("smartcash");
 const target=el("n-cash");if(target)target.after(menu);else document.querySelector("nav").append(menu);
 const page=document.createElement("section");page.id="smartcash";page.setAttribute("aria-labelledby","smartcashTitle");
 page.innerHTML='<div class="sc-head"><div><div class="eyebrow">NEVISTA / GÜN SONU</div><h2 id="smartcashTitle">Akıllı Kasa.</h2><p>Tahsilat, iadeler, giderler ve personel dağılımı tek ekranda.</p></div><span class="sc-demo">YEREL DEMO</span></div>'+
 '<div class="sc-controls"><div><label for="scDate">İşlem tarihi</label><input type="date" id="scDate"></div><button type="button" id="scToday">Bugün</button><button type="button" id="scCsv">Kasa CSV indir</button><button type="button" id="scPrint">Özeti yazdır</button></div>'+
 '<p class="sc-warning">Bu ekran yalnızca bu tarayıcıya kaydedilen demo ödeme, iade ve giderleri gösterir. Mali belge, POS işlemi, banka mutabakatı veya gerçek kâr raporu değildir. Başka cihazlarla eşitlenmez.</p>'+
 '<div id="scMetrics" class="sc-metrics" aria-live="polite"></div>'+
 '<div class="sc-grid"><div class="sc-panel"><h3>Ödeme yöntemi dağılımı</h3><div id="scMethods"></div></div>'+
 '<div class="sc-panel"><h3>Ustalara göre tahsilat</h3><div id="scStaff"></div></div></div>'+
 '<div class="sc-panel sc-movements"><h3>Günün kasa hareketleri</h3><div id="scEvents"></div></div>'+
 '<div class="sc-footer"><button type="button" id="scPending" class="primary">Tahsilat bekleyenlere git</button><button type="button" id="scExpenses">Gider kaydına git</button></div>'+
 '<p id="scMessage" role="status" aria-live="polite"></p>';
 document.querySelector("main").append(page);
 navLabels.smartcash="Akıllı Kasa";
 el("scDate").value=today();
 const amount=j=>Number(j.total??j.price??0)||0;
 const validOn=(iso,date)=>dateOf(iso)===date;
 const paidJobs=(date)=>db.jobs.filter(j=>["paid","refunded"].includes(j.status)&&validOn(j.paidAt,date));
 const refunds=(date)=>db.jobs.filter(j=>j.status==="refunded"&&validOn(j.refundedAt,date));
 const expenses=(date)=>(db.expenses||[]).filter(e=>validOn(e.at,date));
 const cashState=date=>{
  const payments=paidJobs(date),returns=refunds(date),costs=expenses(date);
  const gross=payments.reduce((n,j)=>n+amount(j),0),refunded=returns.reduce((n,j)=>n+amount(j),0),expenseTotal=costs.reduce((n,e)=>n+Number(e.amount||0),0);
  return {payments,returns,costs,gross,refunded,expenseTotal,net:gross-refunded-expenseTotal};
 };
 const reportName=date=>new Intl.DateTimeFormat("tr-TR",{timeZone:"UTC",day:"numeric",month:"long",year:"numeric"}).format(new Date(date+"T12:00:00Z"));
 function addText(parent,tag,text,className){
  const node=document.createElement(tag);node.textContent=text;if(className)node.className=className;parent.append(node);return node;
 }
 function empty(target,txt){target.replaceChildren();addText(target,"p",txt,"sc-empty");}
 function renderCash(){
  const date=el("scDate").value;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return;
  const state=cashState(date);
  const card=(name,val,note)=>'<div class="sc-metric"><small>'+name+'</small><strong>'+fmt(val)+'</strong><span>'+note+'</span></div>';
  el("scMetrics").innerHTML=card("Tahsilat",state.gross,state.payments.length+" kayıt")+
   card("İade",state.refunded,state.returns.length+" iade")+
   card("Gider",state.expenseTotal,state.costs.length+" kayıt")+
   card("Net kasa hareketi",state.net,"Kâr veya resmi bilanço değil");
  const byMethod=methods.map(name=>({name,amount:state.payments.filter(j=>(j.method||"").toLocaleLowerCase("tr-TR")===name.toLocaleLowerCase("tr-TR")).reduce((n,j)=>n+amount(j),0)}));
  const methodsEl=el("scMethods");methodsEl.replaceChildren();
  if(!state.payments.length)addText(methodsEl,"p","Seçili tarihte tahsilat kaydı yok.","sc-empty");
  for(const m of byMethod){
   const row=document.createElement("div");row.className="sc-distribution";
   addText(row,"span",m.name);
   const progress=document.createElement("div");progress.className="sc-bar";
   const fill=document.createElement("div");fill.style.width=(state.gross>0?Math.max(0,Math.min(100,100*m.amount/state.gross)):0)+"%";progress.append(fill);
   addText(row,"strong",fmt(m.amount));row.append(progress);methodsEl.append(row);
  }
  const byStaff=el("scStaff");byStaff.replaceChildren();
  for(const worker of db.staff){
   const staffPayments=state.payments.filter(j=>Number(j.worker)===Number(worker.id));
   const staffRefunds=state.returns.filter(j=>Number(j.worker)===Number(worker.id));
   const net=staffPayments.reduce((n,j)=>n+amount(j),0)-staffRefunds.reduce((n,j)=>n+amount(j),0);
   if(!staffPayments.length&&!staffRefunds.length)continue;
   const item=document.createElement("div");item.className="sc-staffrow";
   addText(item,"span",worker.name||"Usta");
   addText(item,"small",staffPayments.length+" tahsilat · "+staffRefunds.length+" iade");
   addText(item,"strong",fmt(net));byStaff.append(item);
  }
  if(!byStaff.children.length)empty(byStaff,"Bu tarihte ustalara ait tahsilat bulunamadı.");
  const events=[
   ...state.payments.map(j=>({at:j.paidAt,label:"Tahsilat",detail:(j.name||"Müşteri")+" · "+(j.method||"Yöntem belirtilmedi"),value:amount(j),sign:1})),
   ...state.returns.map(j=>({at:j.refundedAt,label:"İade",detail:(j.name||"Müşteri")+(j.refundReason?" · "+j.refundReason:""),value:amount(j),sign:-1})),
   ...state.costs.map(e=>({at:e.at,label:"Gider",detail:e.name||"Gider kaydı",value:Number(e.amount||0),sign:-1}))
  ].sort((a,b)=>(b.at||"").localeCompare(a.at||""));
  const eventList=el("scEvents");eventList.replaceChildren();
  if(!events.length)return empty(eventList,"Bu tarihte kasa hareketi bulunamadı.");
  for(const event of events){
   const row=document.createElement("div");row.className="sc-event";
   const label=document.createElement("div");label.className="sc-event-detail";
   addText(label,"b",event.label+" · "+new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",hour:"2-digit",minute:"2-digit"}).format(new Date(event.at)));
   addText(label,"small",event.detail);
   const value=addText(row,"strong",(event.sign<0?"−":"+")+fmt(event.value));
   value.className=event.sign<0?"sc-negative":"sc-positive";
   row.prepend(label);eventList.append(row);
  }
 }
 function csvSafe(s){const text=String(s??"");return '"'+(/^\s*[=+@-]/.test(text)?"'":"")+text.replaceAll('"','""')+'"';}
 function exportCash(){
  const date=el("scDate").value,state=cashState(date);
  const rows=[["Tarih","Hareket","Açıklama","Yöntem","Tutar (TL)"],
   ...state.payments.map(j=>[j.paidAt,"Tahsilat",j.name,j.method||"",amount(j)]),
   ...state.returns.map(j=>[j.refundedAt,"İade",j.name,j.method||"",-amount(j)]),
   ...state.costs.map(e=>[e.at,"Gider",e.name,"",-Number(e.amount||0)])];
  rows.push(["","TOPLAM NET","","",state.net]);
  const blob=new Blob(["\ufeff"+rows.map(row=>row.map(csvSafe).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob),anchor=document.createElement("a");anchor.href=url;anchor.download="nevista-kasa-"+date+".csv";
  document.body.append(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);
  el("scMessage").textContent="Seçili tarihin demo kasa raporu indirildi.";
 }
 const restore=()=>{document.body.classList.remove("sc-printing");applySalonBrand();};
 el("scToday").onclick=()=>{el("scDate").value=today();renderCash();};
 el("scDate").onchange=renderCash;
 el("scCsv").onclick=exportCash;
 el("scPrint").onclick=()=>{document.body.classList.add("sc-printing");document.title="NEVISTA · "+reportName(el("scDate").value)+" · Kasa Özeti";window.print();setTimeout(restore,600);};
 window.addEventListener("afterprint",restore);
 el("scPending").onclick=()=>tab("cash");
 el("scExpenses").onclick=()=>tab("reports");
 const beforeRender=render;render=function(){beforeRender();renderCash();};
 renderCash();
})();