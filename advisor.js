"use strict";
/* NEVISTA Stil Danışmanı — sunucusuz, kural tabanlı öneri. Yanıtlar kaydedilmez. */
(() => {
 const config=window.SITE_CONFIG;
 const root=document.getElementById("advisorQuestions");
 const result=document.getElementById("advisorResult");
 const next=document.getElementById("advisorNext");
 const back=document.getElementById("advisorBack");
 const progress=document.getElementById("advisorProgress");
 if(!config||!root||!result||!next||!back||!progress)return;
 const questions=[
  {title:"Bugün neye odaklanalım?",hint:"Sizin için en önemli bakımı seçin.",choices:[
   {value:"sac",label:"Saçımın kesimi",note:"Klasik veya modern, temiz bir görünüm"},
   {value:"sacsakal",label:"Saç ve sakal birlikte",note:"Bütünlüklü bir yenilenme"},
   {value:"sakal",label:"Sakalımın şekli",note:"Net hatlar ve özenli dokunuş"}]},
  {title:"Bir ayrıntı daha ekleyelim mi?",hint:"Dilerseniz ekstra bakım seçebilirsiniz.",choices:[
   {value:"yok",label:"Şimdilik yeterli",note:"Yalnızca temel hizmet"},
   {value:"cilt",label:"Cilt bakımı",note:"Yüz bakımıyla tamamlayalım"},
   {value:"kas",label:"Kaş düzenleme",note:"Detaylara odaklanalım"}]},
  {title:"Özel bir gün için mi hazırlanıyorsunuz?",hint:"Paketler birden fazla işlem içerebilir; kapsamı salonla netleştirin.",choices:[
   {value:"normal",label:"Günlük bakım",note:"Seçtiğim hizmetlerle devam"},
   {value:"damat",label:"Damat hazırlığı",note:"Özel güne özel deneyim"},
   {value:"vip",label:"Kapsamlı VIP bakım",note:"Daha uzun bir bakım deneyimi"}]}
 ];
 const answers=[null,null,null];let step=0,finished=false;
 const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 const money=n=>Number(n).toLocaleString("tr-TR",{style:"currency",currency:"TRY",maximumFractionDigits:0});
 function render(){
  root.hidden=finished;result.hidden=!finished;
  progress.textContent=finished?"SONUÇ":String(step+1).padStart(2,"0")+" / 03";
  back.hidden=step===0&&!finished;
  next.hidden=finished;next.disabled=answers[step]==null;
  if(finished){renderResult();return;}
  const q=questions[step];
  root.innerHTML='<h3>'+safe(q.title)+'</h3><p class="advisor-hint">'+safe(q.hint)+'</p><div class="advisor-options">'+q.choices.map(c=>
   '<button type="button" class="advisor-option'+(answers[step]===c.value?' selected':'')+'" data-value="'+safe(c.value)+'" aria-pressed="'+(answers[step]===c.value)+'"><strong>'+safe(c.label)+'</strong><small>'+safe(c.note)+'</small></button>'
  ).join("")+'</div>';
  root.querySelectorAll("button[data-value]").forEach(b=>b.onclick=()=>{answers[step]=b.dataset.value;render();});
  next.textContent=step===2?"Önerimi göster →":"Devam et →";
 }
 function recommended(){
  let ids=answers[2]==="normal"?[answers[0],...(answers[1]==="yok"?[]:[answers[1]])]:[answers[2]];
  return ids.map(id=>config.services.find(s=>s.id===id)).filter(Boolean);
 }
 function renderResult(){
  const services=recommended(),total=services.reduce((n,s)=>n+s.price,0),mins=services.reduce((n,s)=>n+s.duration,0);
  const description=answers[2]==="vip"?"VIP bakım tercihinize uygun paket. İçeriğini salonla teyit edin.":answers[2]==="damat"?"Özel gün hazırlığına uygun paket. Ayrıntıları salonla teyit edin.":"Seçtiğiniz önceliklere uygun hizmetler.";
  const url="./booking.html?hizmet="+encodeURIComponent(services.map(s=>s.id).join(","));
  result.innerHTML='<span class="eyebrow">SİZE ÖZEL ÖNERİ</span><h3>NEVISTA imzanız hazır.</h3><p>'+safe(description)+'</p><div class="advisor-result-lines">'+services.map(s=>'<div><strong>'+safe(s.name)+'</strong><span>'+money(s.price)+' · '+s.duration+' dk</span></div>').join("")+'</div><p class="advisor-total">'+services.length+' hizmet · '+mins+' dk · '+money(total)+'</p><a class="btn btn-gold" href="'+url+'">Bu hizmetlerle randevu talep et ↗</a><button type="button" id="advisorRestart" class="advisor-reset">Baştan başla</button>';
  document.getElementById("advisorRestart").onclick=()=>{answers.fill(null);step=0;finished=false;render();root.querySelector("h3")?.focus?.();};
 }
 next.onclick=()=>{if(answers[step]==null)return;if(step<2){step++;}else{finished=true;}render();};
 back.onclick=()=>{if(finished){finished=false;step=2;}else if(step>0){step--;}render();};
 render();
})();