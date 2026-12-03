"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const {appointmentTimes}=require("../cloud-domain.js");
const read=name=>fs.readFileSync(path.join(__dirname,"..",name),"utf8");
const NOW=Date.parse("2026-12-01T00:00:00Z");

test("Istanbul 30-minute appointment is UTC+03 converted",()=>{
 assert.deepEqual(appointmentTimes("2026-12-10T14:30",30,NOW),
  {start:"2026-12-10T11:30:00.000Z",end:"2026-12-10T12:00:00.000Z"});
});
test("Timezone outcome is independent of browser timezone",()=>{
 // Parse offset is explicit; JS's current host timezone must not influence result.
 assert.equal(appointmentTimes("2027-01-02T09:00",45,NOW).start,"2027-01-02T06:00:00.000Z");
});
test("Leap year February 29 is supported",()=>{
 assert.equal(appointmentTimes("2028-02-29T10:00",30,NOW).start,"2028-02-29T07:00:00.000Z");
});
test("Impossible calendar dates are rejected",()=>{
 for(const day of ["2027-02-29","2026-02-30","2027-04-31","2027-13-01","2027-00-01","2027-01-00"]){
  assert.throws(()=>appointmentTimes(day+"T11:00",30,NOW),day);
 }
});
test("Invalid time strings are rejected",()=>{
 for(const value of ["2027-01-01T25:00","2027-01-01T14:60","2027-01-01 14:00","2027-1-1T10:00",""]){
  assert.throws(()=>appointmentTimes(value,30,NOW),value);
 }
});
test("Past and current appointments are rejected",()=>{
 for(const value of ["2026-11-30T23:59","2026-12-01T03:00"]){
  assert.throws(()=>appointmentTimes(value,30,NOW));
 }
});
test("Booking duration bounds",()=>{
 for(const duration of [0,9,481,30.5,NaN,Infinity,-1]){
  assert.throws(()=>appointmentTimes("2027-01-01T10:00",duration,NOW));
 }
 assert.ok(appointmentTimes("2027-01-01T10:00",10,NOW));
 assert.ok(appointmentTimes("2027-01-01T10:00",480,NOW));
});
test("Cloud script syntax and load order",()=>{
 const html=read("cloud.html");
 const sources=[...html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map(x=>x[1]);
 const domain=sources.findIndex(x=>x.startsWith("./cloud-domain.js"));
 const main=sources.findIndex(x=>x.startsWith("./cloud.js"));
 assert.ok(domain>=0&&main>domain,"Domain script must be loaded before Cloud app");
 for(const file of ["cloud-domain.js","cloud.js"]){
  assert.doesNotThrow(()=>new vm.Script(read(file),{filename:file}));
 }
});
test("Cloud HTML references existing local files",()=>{
 const html=read("cloud.html");
 for(const [,href] of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)){
  const clean=href.split("?")[0].slice(2);
  assert.ok(fs.existsSync(path.join(__dirname,"..",clean)),clean+" must exist");
 }
});
test("Every JS-referenced element ID exists in Cloud HTML",()=>{
 const js=read("cloud.js"),html=read("cloud.html");
 const ids=[...js.matchAll(/\$\("([a-zA-Z][a-zA-Z0-9_-]*)"\)/g)].map(x=>x[1]);
 const missing=[...new Set(ids)].filter(id=>!html.includes('id="'+id+'"'));
 assert.deepEqual(missing,[],"Unresolved Cloud element IDs");
});
test("Cloud has no hard-coded live keys or service-role payload",()=>{
 const config=read("cloud-config.js");
 assert.match(config,/supabaseUrl:""/);
 assert.match(config,/publishableKey:""/);
 for(const file of ["cloud.js","cloud-config.js","cloud-domain.js"]){
  assert.doesNotMatch(read(file),/sb_secret_[a-zA-Z0-9]{12,}|sb_publishable_[a-zA-Z0-9]{16,}/);
 }
});
test("Booking is server-priced and old manual-price RPC is revoked",()=>{
 const js=read("cloud.js"),sql=read("backend/supabase/migrations/004_service_catalog.sql");
 assert.match(js,/rpc\("nv_book_service"/);
 assert.doesNotMatch(js,/rpc\("nv_create_appointment"/);
 assert.match(sql,/revoke execute on function public\.nv_create_appointment/);
 assert.match(sql,/svc\.price,p_start,end_at/);
});
test("Security policies and overlap constraints remain in migrations",()=>{
 const sql=read("backend/supabase/migrations/001_salon_core.sql");
 for(const value of ["nv_no_chair_collision","nv_no_barber_collision",
   "enable row level security","nv_role","nv_set_appointment_status"]){
  assert.ok(sql.includes(value),"Missing core security mechanism: "+value);
 }
});
test("Migration numbering is sequential and SQL files end with commit",()=>{
 const dir=path.join(__dirname,"..","backend","supabase","migrations");
 const files=fs.readdirSync(dir).filter(x=>/^\d{3}_.*\.sql$/.test(x)).sort();
 const ids=files.map(x=>Number(x.slice(0,3)));
 assert.deepEqual(ids,ids.map((_,i)=>i+1));
 for(const file of files){
  const sql=fs.readFileSync(path.join(dir,file),"utf8").trim();
  assert.match(sql,/^--/);assert.match(sql,/\bbegin;/i);
  assert.match(sql,/commit;\s*$/i);
 }
});
test("Critical Cloud operations call role-gated server RPCs",()=>{
 const js=read("cloud.js");
 for(const rpc of ["nv_book_service","nv_reschedule_appointment","nv_record_payment",
  "nv_refund_payment","nv_add_service","nv_update_service","nv_staging_health"]){
  assert.ok(js.includes('rpc("'+rpc+'"'),"Missing RPC "+rpc);
 }
 assert.doesNotMatch(js,/from\("nv_appointments"\)\.insert\(/);
});

test("Premium operations UI remains connected to real appointment state",()=>{
 const html=read("cloud.html"),js=read("cloud.js");
 for(const id of ["metricToday","metricWaiting","metricActive","metricCompleted","operationDate",
  "appointmentSearch","appointmentFilter","appointmentFilterInfo","cloudAppointments"]){
  assert.ok(html.includes('id="'+id+'"'),"Dashboard missing "+id);
  assert.ok(js.includes('"'+id+'"'),"Dashboard script missing "+id);
 }
 assert.match(js,/const today=rows\.filter/);
 assert.match(js,/renderAppointmentView\(rows,member\)/);
 assert.match(js,/toLocaleLowerCase\("tr-TR"\)/);
 assert.doesNotMatch(js,/Math\.random\(\)/);
});
test("Unconfigured cloud remains a truthful setup screen",()=>{
 const html=read("cloud.html"),config=read("cloud-config.js");
 assert.match(html,/id="cloudSetup"/);
 assert.match(html,/Supabase test projesi henüz bağlanmadı/);
 assert.match(html,/BEKLİYOR/);
 assert.match(config,/supabaseUrl:""/);
 assert.match(config,/publishableKey:""/);
});
