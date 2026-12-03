"use strict";
/* NEVISTA SEO publication plan: pure, testable, no network or claims about Google indexing. */
(function(root){
 const paths=Object.freeze([
  {path:"/",name:"Ana sayfa",index:true},
  {path:"/booking.html",name:"Randevu talebi",index:true},
  {path:"/passport.html",name:"Stil pasaportu",index:false},
  {path:"/archive.html",name:"Kişisel stil arşivi",index:false},
  {path:"/admin.html",name:"Yönetim demosu",index:false},
  {path:"/cloud.html",name:"Personel bulut hazırlığı",index:false}
 ]);
 function parseDomain(value){
  const raw=String(value||"").trim();
  if(!raw||/[/?#\s]/.test(raw.replace(/^https?:\/\//,"")))return null;
  let url;
  try{url=new URL(raw.includes("://")?raw:"https://"+raw);}
  catch{return null;}
  if(url.protocol!=="https:"||url.username||url.password||url.port||url.pathname!=="/"||
   url.search||url.hash||!/^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname)||
   url.hostname.includes("..")||url.hostname.startsWith("www.www."))return null;
  return url.origin.toLowerCase();
 }
 function check(config){
  const base=parseDomain(config.domain);
  const title=String(config.title||"").trim(),description=String(config.description||"").trim();
  const issues=[];
  if(!base)issues.push({code:"domain",label:"HTTPS alan adı henüz onaylanmadı",severity:"blocking"});
  if(title.length<20||title.length>70)
   issues.push({code:"title",label:"Sayfa başlığını 20–70 karakter aralığında gözden geçirin",severity:"warning"});
  if(description.length<70||description.length>170)
   issues.push({code:"description",label:"Meta açıklamasını 70–170 karakter arasında düzenleyin",severity:"warning"});
  if(!config.address||String(config.address).includes("henüz"))
   issues.push({code:"address",label:"Gerçek salon adresi eklenmedi; LocalBusiness schema yayınlanamaz",severity:"blocking"});
  if(!config.googleBusiness)issues.push({code:"profile",label:"Google İşletme Profili bağlantısı doğrulanmadı",severity:"warning"});
  if(!config.verified)issues.push({code:"verification",label:"Alan adı doğrulaması / Search Console tamamlanmadı",severity:"blocking"});
  return {base,issues,ready:issues.every(x=>x.severity!=="blocking")};
 }
 function plan(config){
  const audit=check(config);
  if(!audit.base)throw Error("Önce geçerli HTTPS alan adını girin.");
  const base=audit.base,host=new URL(base).hostname;
  const publicPages=paths.filter(x=>x.index);
  const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n'+
   '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+
   publicPages.map(p=>'  <url><loc>'+base+(p.path==="/"?"/":p.path)+'</loc></url>').join("\n")+
   '\n</urlset>\n';
  // Sensitive/private pages use noindex HTML meta; robots must not block crawlers
  // from reading those meta tags. Authorization is separate from SEO directives.
  const robots=['User-agent: *','Allow: /','','Sitemap: '+base+'/sitemap.xml',''].join("\n");
  const canonical=publicPages.map(p=>({
   path:p.path,canonical:base+(p.path==="/"?"/":p.path)
  }));
  const title=String(config.title||"").trim()||"NEVISTA | Erkek Bakım Atölyesi";
  const description=String(config.description||"").trim();
  const schema={
   "@context":"https://schema.org","@type":"HairSalon",name:"NEVISTA",url:base+"/"
  };
  if(config.phone) schema.telephone=String(config.phone).trim();
  // Never invent address, locality, ratings, or opening hours.
  if(config.address && !String(config.address).includes("henüz")){
   schema.address={"@type":"PostalAddress",streetAddress:String(config.address).trim(),addressCountry:"TR"};
  }
  return {domain:host,base,title,description,sitemap,robots,canonical,
   schema:JSON.stringify(schema,null,2),audit};
 }
 const api=Object.freeze({parseDomain,check,plan,paths});
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(root)root.NEVISTA_SEO_CORE=api;
})(typeof window!=="undefined"?window:null);