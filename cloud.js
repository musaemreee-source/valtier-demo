"use strict";
/* NEVISTA Cloud Pilot. Requires externally provisioned Supabase project and migrations 001/002.
   NO service_role or sb_secret in browser. RLS/RPC is the enforcement boundary, not this UI. */
(() => {
 const $=id=>document.getElementById(id);
 const cfg=window.NEVISTA_CLOUD_CONFIG||{};
 const ready=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(cfg.supabaseUrl||"")&&
  /^(sb_publishable_|eyJ)/.test(cfg.publishableKey||"");
 const show=(name,value)=>$(name).hidden=!value;
 const status=text=>$("cloudStatus").textContent=text||"";
 const date=s=>{const d=new Date(s);return Number.isFinite(d.getTime())?new Intl.DateTimeFormat("tr-TR",{timeZone:"Europe/Istanbul",dateStyle:"medium",timeStyle:"short"}).format(d):"—";};
 const amount=n=>Number(n||0).toLocaleString("tr-TR",{style:"currency",currency:"TRY"});
 const make=(tag,value,klass)=>{const el=document.createElement(tag);el.textContent=value||"";if(klass)el.className=klass;return el;};
 let client=null,memberships=[],salon=null,user=null;
 const statuses={booked:"Randevulu",arrived:"Salonda",active:"İşlemde",finished:"Tamamlandı",paid:"Tahsil kaydı var",cancelled:"İptal",noshow:"Gelmedi",refunded:"İade kaydı var"};
 const validRoles=new Set(["owner","reception","barber","cashier"]);
 const allowed=(role,job)=>role==="barber"?
  ({arrived:"active",active:"finished"}[job.status]||""):
  ["owner","reception"].includes(role)?
  ({booked:"arrived",arrived:"active",active:"finished"}[job.status]||""):"";
 const fail=(error,fallback)=>{
  if(error){console.error("NEVISTA Cloud API error:",error.code||"request_failed");status(fallback||"İşlem başarısız. Yetkinizi veya bağlantıyı kontrol edin.");return true;}
  return false;
 };
 const busy=(button,on)=>{button.disabled=on;button.setAttribute("aria-busy",on?"true":"false");};
 async function loadMemberships(){
  const response=await client.from("nv_memberships").select("salon_id,role,display_name,is_active").eq("user_id",user.id).eq("is_active",true);
  if(fail(response.error,"Personel yetkileri okunamadı."))return false;
  memberships=(response.data||[]).filter(x=>validRoles.has(x.role));
  const list=$("cloudSalon");list.replaceChildren();
  for(const m of memberships){
   const opt=make("option",m.display_name+" · "+m.role);opt.value=m.salon_id;list.append(opt);
  }
  return true;
 }
 function selectedMember(){return memberships.find(m=>m.salon_id===$("cloudSalon").value);}
 async function loadAppointments(){
  const member=selectedMember();if(!member)return;
  const room=await client.from("nv_salons").select("id,name,chair_count").eq("id",member.salon_id).single();
  if(fail(room.error,"Salon kaydı okunamadı."))return;
  salon=room.data;
  const response=await client.from("nv_appointments")
   .select("id,chair_no,barber_id,service_name,starts_at,ends_at,status,planned_price")
   .eq("salon_id",salon.id).gte("starts_at",new Date(Date.now()-86400000).toISOString())
   .order("starts_at",{ascending:true}).limit(150);
  if(fail(response.error,"Randevular okunamadı."))return;
  $("cloudRole").textContent="Salon: "+salon.name+" · Rol: "+member.role+" · Koltuk: "+salon.chair_count;
  const rows=response.data||[];
  $("cloudCount").textContent=rows.length+" kayıt";
  const list=$("cloudAppointments");list.replaceChildren();
  if(!rows.length){list.append(make("p","Son 24 saat ve sonrasında size görünür randevu yok.","muted"));return;}
  rows.forEach(job=>{
   const article=make("article",null,"appointment");
   const data=make("div"),h=make("h4",job.service_name+" · Koltuk "+job.chair_no);
   const timing=make("p",date(job.starts_at)+" – "+date(job.ends_at));
   const info=make("small",(statuses[job.status]||job.status)+" · Planlanan ücret: "+amount(job.planned_price));
   data.append(h,timing,info);article.append(data);
   const actions=make("div",null,"act");
   const next=allowed(member.role,job);
   if(next){
    const move=make("button",next==="arrived"?"Müşteri geldi":next==="active"?"İşlemi başlat":"İşlemi bitir");
    move.onclick=async()=>{
     if(!confirm("Randevu durumu değiştirilsin mi?"))return;
     busy(move,true);
     const res=await client.rpc("nv_set_appointment_status",{p_appointment:job.id,p_status:next,p_reason:null});
     busy(move,false);
     if(!fail(res.error,"Durum değiştirilemedi.")){status("İşlem sunucuya kaydedildi.");await loadAppointments();}
    };
    actions.append(move);
   }
   if(["owner","cashier"].includes(member.role)&&job.status==="finished"){
    const pay=make("button","Demo tahsilat kaydı");
    pay.onclick=async()=>{
     const method=prompt("Ödeme yöntemi: cash, card veya bank","cash");
     if(method===null)return;
     if(!["cash","card","bank"].includes(method))return status("Geçerli ödeme yöntemi: cash, card veya bank.");
     const discount=prompt("İndirim tutarı (₺)","0");if(discount===null)return;
     if(!/^\d+(?:\.\d{1,2})?$/.test(discount))return status("İndirim için 0 veya en fazla iki ondalıklı tutar girin.");
     if(!confirm("Bu işlem GERÇEK para çekmez. Sadece DEMO tahsilat kaydı oluşturulsun mu?"))return;
     busy(pay,true);
     const res=await client.rpc("nv_record_payment",{p_appointment:job.id,p_method:method,p_discount:Number(discount)});
     busy(pay,false);
     if(!fail(res.error,"Tahsilat kaydı oluşturulamadı.")){status("Demo tahsilat kaydı oluşturuldu. Gerçek ödeme alınmadı.");await loadAppointments();}
    };
    actions.append(pay);
   }
   if(["owner","cashier"].includes(member.role)&&job.status==="paid"){
    const refund=make("button","Tam iade kaydı");
    refund.onclick=async()=>{
     const reason=prompt("Tam iade nedeni (en az 2 karakter):");
     if(reason===null)return;
     if(reason.trim().length<2)return status("İade nedeni en az 2 karakter olmalı.");
     if(!confirm("Bu işlem bankaya/POS'a para iadesi yapmaz. Sadece demo iade kaydı açılır. Devam?"))return;
     busy(refund,true);
     const res=await client.rpc("nv_refund_payment",{p_appointment:job.id,p_reason:reason.trim()});
     busy(refund,false);
     if(!fail(res.error,"İade kaydı oluşturulamadı.")){status("Tam iade demo kaydı oluşturuldu.");await loadAppointments();}
    };
    actions.append(refund);
   }
   article.append(actions);list.append(article);
  });
 }
 async function refreshWorkspace(){
  if(!user)return;
  if(!await loadMemberships())return;
  if(!memberships.length){
   show("cloudWorkspace",false);
   status("Bu hesabın aktif NEVISTA salon üyeliği yok. Yetkilendirme sadece güvenli sunucu üzerinden yapılmalıdır.");return;
  }
  $("cloudIdentity").textContent=user.email||"Personel";
  show("cloudAuth",false);show("cloudWorkspace",true);
  await loadAppointments();
 }
 async function signOut(){
  if(!client)return;
  const result=await client.auth.signOut();
  if(fail(result.error,"Çıkış yapılamadı."))return;
  user=null;memberships=[];salon=null;
  $("cloudPassword").value="";
  show("cloudWorkspace",false);show("cloudAuth",true);
  status("Oturum kapatıldı.");
 }
 async function init(){
  if(!ready){
   show("cloudSetup",true);status("Bulut bağlantısı yapılandırılmadı. Yerel demo çalışmaya devam eder.");return;
  }
  if(!window.supabase?.createClient){
   show("cloudSetup",true);status("Supabase istemci kütüphanesi yüklenemedi. İnternet bağlantısını kontrol edin.");return;
  }
  try{
   client=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
   });
   const res=await client.auth.getUser();
   if(res.error||!res.data?.user){show("cloudAuth",true);status("Test personel hesabınızla giriş yapın.");return;}
   user=res.data.user;await refreshWorkspace();
  }catch(_){show("cloudAuth",true);status("Bağlantı kurulamadı. Test Supabase yapılandırmasını kontrol edin.");}
 }
 $("cloudLogin").onsubmit=async e=>{
  e.preventDefault();
  if(!client)return;
  const submit=$("cloudLoginButton");busy(submit,true);status("Giriş doğrulanıyor…");
  const result=await client.auth.signInWithPassword({email:$("cloudEmail").value.trim(),password:$("cloudPassword").value});
  busy(submit,false);$("cloudPassword").value="";
  if(fail(result.error,"Giriş yapılamadı. Bilgileri kontrol edin."))return;
  const verified=await client.auth.getUser();
  if(fail(verified.error,"Oturum doğrulanamadı.")||!verified.data?.user)return;
  user=verified.data.user;status("");await refreshWorkspace();
 };
 $("cloudRefresh").onclick=()=>loadAppointments();
 $("cloudSalon").onchange=()=>loadAppointments();
 $("cloudLogout").onclick=signOut;
 init();
})();