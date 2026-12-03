"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const {parseDomain,check,plan,paths}=require("../admin-seo-core.js");
const read=x=>fs.readFileSync(path.join(__dirname,"..",x),"utf8");
const example={domain:"nevista.example",title:"NEVISTA | Erkek Bakım Atölyesi",
 description:"NEVISTA erkek bakım salonunda saç kesimi, sakal tıraşı ve kişisel bakım. Randevu talebi için bizimle iletişime geçin.",
 address:"Örnek Cadde 1, İstanbul",phone:"+90 555 000 00 00",googleBusiness:"https://maps.google.com",verified:true};
test("SEO domain validator requires origin-only HTTPS and rejects injection",()=>{
 assert.equal(parseDomain("nevista.com"),"https://nevista.com");
 assert.equal(parseDomain("https://www.nevista.com"),"https://www.nevista.com");
 assert.equal(parseDomain("https://www.nevista.com/"),"https://www.nevista.com");
 for(const candidate of ["http://nevista.com","https://nevista.com/path","https://nevista.com?abc=1",
 "https://x@nevista.com","https://nevista.com:8443","https://nevista.com/#hash",
 "javascript:alert(1)","invalid","https://ne vista.com",""]){
  assert.equal(parseDomain(candidate),null,candidate);
 }
});
test("Sitemap lists only public pages and never admin, cloud or personal archive",()=>{
 const p=plan(example);
 assert.match(p.sitemap,/<loc>https:\/\/nevista\.example\/<\/loc>/);
 assert.match(p.sitemap,/<loc>https:\/\/nevista\.example\/booking\.html<\/loc>/);
 for(const forbidden of ["admin.html","cloud.html","archive.html","passport.html"]){
  assert.ok(!p.sitemap.includes(forbidden));
 }
 assert.equal(paths.filter(x=>x.index).length,2);
});
test("Robots links to canonical sitemap and does not prevent noindex meta inspection",()=>{
 const p=plan(example);
 assert.match(p.robots,/Sitemap: https:\/\/nevista\.example\/sitemap\.xml/);
 assert.doesNotMatch(p.robots,/Disallow: \/admin\.html/);
 for(const file of ["admin.html","cloud.html","passport.html","archive.html"]){
  assert.match(read(file),/name="robots" content="noindex,nofollow"/);
 }
});
test("SEO schema does not invent address or Google ranking",()=>{
 const p=plan({...example,address:""});
 const schema=JSON.parse(p.schema);
 assert.equal(schema["@type"],"HairSalon");
 assert.equal(schema.url,"https://nevista.example/");
 assert.ok(!Object.hasOwn(schema,"address"));
 assert.ok(!Object.hasOwn(schema,"aggregateRating"));
 assert.ok(check({...example,address:""}).issues.some(x=>x.code==="address"));
});
test("Unverified domain is not marked launch ready",()=>{
 const p=check({...example,verified:false});
 assert.equal(p.ready,false);
 assert.ok(p.issues.some(x=>x.code==="verification"));
 assert.equal(check(example).ready,true);
});
test("Admin SEO scripts load in order and do not claim live Search Console data",()=>{
 const html=read("admin.html"),ui=read("admin-seo.js");
 const a=html.indexOf('src="./admin-seo-core.js?v=1"');
 const b=html.indexOf('src="./admin-seo.js?v=1"');
 assert.ok(a>0&&b>a);
 assert.doesNotThrow(()=>new Function(ui));
 assert.match(ui,/SEO Operasyon Merkezi/);
 assert.match(ui,/YAYIN HAZIRLIĞI/);
 assert.match(ui,/web sitesine otomatik uygulanmaz/i);
});
