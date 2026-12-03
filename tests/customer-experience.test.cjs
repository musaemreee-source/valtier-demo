"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8");
test("Customer home retains booking flow and introduces signature journey",()=>{
 const html=read("index.html");
 for(const id of ["heroTitle","serviceGroups","stil-danismani","hizmetler","signatureTitle"]){
  assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.match(html,/class="customer-signature"/);
 assert.match(html,/class="signature-ribbon"/);
 assert.match(html,/class="hero-emblem"/);
 assert.match(html,/Randevu Al/);
 assert.match(html,/Randevu talep et|Randevu Talep Et|Randevu Al/i);
 assert.match(html,/salonun teyidini al/i);
 assert.ok(!html.includes("5 yıldız müşteri yorumu"));
});
test("Guest booking retains all four steps and clearly labels request as unconfirmed",()=>{
 const html=read("booking.html"),js=read("booking-v2.js");
 for(const id of ["bookingForm","categoryTabs","serviceChoices","dateStrip","timeGrid",
  "barberSelect","guestName","guestPhone","review","summaryTotal","successBox"]){
  assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.equal((html.match(/class="form-step"/g)||[]).length,4);
 assert.match(html,/class="container booking-trust"/);
 assert.match(html,/class="summary-monogram"/);
 assert.match(html,/salonun onayıyla kesinleşecektir/i);
 assert.match(js,/new URLSearchParams\(location.search\)\.get\("hizmet"\)/);
 assert.match(booking,/const requestMessage\s*=\s*message\(\)/);
 assert.match(booking,/encodeURIComponent\(requestMessage\)/);
 assert.match(booking,/requestText\.value\s*=\s*requestMessage/);
});
test("Every regular service links to booking with requested service ID",()=>{
 const site=read("site.js"),booking=read("booking-v2.js");
 assert.match(site,/class=\\"service-select\\"|class="service-select"/);
 assert.match(site,/booking\.html\?hizmet=/);
 assert.match(site,/encodeURIComponent\(s.id\)/);
 assert.match(booking,/state\.services\.add\(id\)/);
 assert.match(booking,/if\s*\(available\.length\)\s*\{\s*state\.category\s*=.*\n\s*state\.step\s*=\s*1;/);
});
test("Luxury styles include mobile breakpoints and motion preferences",()=>{
 const css=read("style.css");
 for(const selector of [".customer-signature",".signature-shell",".signature-step",
  ".booking-trust",".booking-panel-top",".summary-monogram",".site-home .service-select"]){
  assert.ok(css.includes(selector),"Missing selector "+selector);
 }
 assert.match(css,/@media\(max-width:680px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
test("Customer-facing scripts parse without syntax errors",()=>{
 assert.doesNotThrow(()=>new Function(read("site.js")));
 assert.doesNotThrow(()=>new Function(read("booking-v2.js")));
});

test("Real barbers appear as editorial cards with direct prefilling into booking",()=>{
 const config=read("config.js"),site=read("site.js"),booking=read("booking-v2.js"),html=read("index.html");
 assert.match(config,/showTeam:true/);
 assert.match(config,/Hakan Çalışır/);
 assert.match(config,/Özkan Çalışır/);
 assert.match(site,/master-card--editorial/);
 assert.match(site,/master-booking/);
 assert.match(site,/encodeURIComponent\(m.name\)/);
 assert.match(booking,/new URLSearchParams\(location.search\).get\("usta"\)/);
 assert.match(html,/id="ustalar"/);
 assert.match(html,/href="#ustalar" hidden/);
});
test("Customer FAQ and mobile call-to-action preserve honest booking semantics",()=>{
 const html=read("index.html"),css=read("style.css");
 for(const id of ["faqTitle","sorular"]){
  assert.match(html,new RegExp('id="'+id+'"'));
 }
 assert.match(html,/class="customer-mobile-cta"/);
 assert.match(html,/salon teyit ettiğinde randevu kesinleşir/i);
 assert.match(html,/tutarlar tanıtım amaçlı örnektir/i);
 assert.match(css,/\.customer-mobile-cta/);
 assert.match(css,/safe-area-inset-bottom/);
 assert.match(css,/\.master-card--editorial/);
 assert.match(css,/\.faq-items details/);
});
