"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const planner=require("../customer-service-plan.js");
const read=x=>fs.readFileSync(path.join(__dirname,"..",x),"utf8");
const services=[
 {id:"sac",name:"Saç",price:500,duration:30},
 {id:"sakal",name:"Sakal",price:250,duration:20},
 {id:"bakim",name:"Bakım",price:650,duration:45}
];
test("Service planner deduplicates, filters stale IDs and sums catalog-only prices",()=>{
 const s=planner.summary(["sac","sac","invalid","sakal"],services);
 assert.deepEqual(s.ids,["sac","sakal"]);
 assert.equal(s.count,2);
 assert.equal(s.price,750);
 assert.equal(s.duration,50);
 assert.deepEqual(s.records.map(x=>x.name),["Saç","Sakal"]);
});
test("Booking URL contains only known service IDs and supports empty selection",()=>{
 assert.equal(planner.link(["sac","sakal"],services),"./booking.html?hizmet=sac%2Csakal");
 assert.equal(planner.link(["injected","unknown"],services),"./booking.html");
 assert.deepEqual(planner.summary([],services).ids,[]);
});
test("Home loads catalog, service planner and UI in correct order",()=>{
 const html=read("index.html"),ui=read("customer-service-plan-ui.js"),site=read("site.js");
 const a=html.indexOf("site.js?v=nevista-favorites-1");
 const b=html.indexOf("customer-service-plan.js?v=1");
 const c=html.indexOf("customer-service-plan-ui.js?v=1");
 assert.ok(a>=0&&b>a&&c>b);
 for(const id of ["serviceGroups","servicePlan","servicePlanItems","servicePlanCount",
  "servicePlanPrice","servicePlanDuration","servicePlanBooking","servicePlanClear"])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(site,/service-select/);
 assert.match(ui,/data-plan-service/);
 assert.match(ui,/aria-pressed/);
 assert.match(ui,/customer-mobile-cta/);
 assert.match(ui,/servicePlanBooking/);
 assert.doesNotThrow(()=>new Function(ui));
});
test("Guest booking can accept multiple selected services in existing deep-link format",()=>{
 const booking=read("booking-v2.js");
 assert.match(booking,/requestedService\.split\(","\)/);
 assert.match(booking,/state\.services\.add\(id\)/);
 assert.match(booking,/state\.category=cfg\.services\.find/);
});
test("Planner explicitly labels estimates and keeps phone/person data out of localStorage",()=>{
 const home=read("index.html"),ui=read("customer-service-plan-ui.js"),core=read("customer-service-plan.js");
 assert.match(home,/Fiyatlar tanıtım amaçlıdır/);
 assert.match(home,/Randevu yalnız salonun onayıyla kesinleşir/);
 assert.doesNotMatch(ui,/localStorage\.|sessionStorage\./);
 assert.doesNotMatch(core,/localStorage\.|sessionStorage\./);
 const css=read("style.css");
 assert.match(css,/\.service-plan/);
 assert.match(css,/@media\(max-width:720px\)/);
});

test("Turkish locale catalog filtering searches service names, descriptions and category",()=>{
 const services=[
  {id:"sac",name:"Saç Kesimi",description:"Klasik",category:"Saç & Sakal"},
  {id:"cilt",name:"Cilt Bakımı",description:"Yüz bakımı",category:"Bakım"},
  {id:"vip",name:"VIP Bakım",description:"Özel gün",category:"Özel Günler"}
 ];
 assert.deepEqual(planner.filterCatalog(services,{query:"SAÇ"}).map(x=>x.id),["sac"]);
 assert.deepEqual(planner.filterCatalog(services,{query:"yüz"}).map(x=>x.id),["cilt"]);
 assert.deepEqual(planner.filterCatalog(services,{category:"Bakım"}).map(x=>x.id),["cilt"]);
 assert.deepEqual(planner.filterCatalog(services,{category:"Bakım",query:"vip"}),[]);
 assert.equal(planner.filterCatalog(services).length,3);
});
test("Desktop catalog has real search/filter controls and sticky active plan",()=>{
 const html=read("index.html"),ui=read("customer-service-plan-ui.js"),css=read("style.css");
 for(const id of ["serviceSearch","serviceFilters","serviceSearchStatus","serviceGroups","servicePlan"])
  assert.ok(html.includes('id="'+id+'"'),id);
 assert.match(html,/class="service-workspace"/);
 assert.match(html,/data-service-category="Saç & Sakal"/);
 assert.match(ui,/api\.filterCatalog/);
 assert.match(ui,/function updateServiceCatalog\(/);
 assert.match(ui,/group\.hidden=groupVisible===0/);
 assert.match(css,/\.service-workspace \.service-plan\{position:sticky/);
 assert.match(css,/@media\(max-width:480px\)/);
});
