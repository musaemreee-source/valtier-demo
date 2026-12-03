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

test("Seven-chair overview computes current and next bookings without claiming vacancy",()=>{
 const {seatPlan}=require("../cloud-seatplan.js");
 const now=Date.parse("2027-01-12T11:00:00Z");
 const rows=[
  {id:"1",chair_no:1,status:"active",service_name:"Saç",starts_at:"2027-01-12T10:45:00Z",ends_at:"2027-01-12T11:20:00Z"},
  {id:"2",chair_no:1,status:"booked",service_name:"Sakal",starts_at:"2027-01-12T12:00:00Z",ends_at:"2027-01-12T12:30:00Z"},
  {id:"3",chair_no:2,status:"cancelled",service_name:"İptal",starts_at:"2027-01-12T10:55:00Z",ends_at:"2027-01-12T11:20:00Z"},
  {id:"4",chair_no:3,status:"booked",service_name:"Kesim",starts_at:"2027-01-12T12:10:00Z",ends_at:"2027-01-12T12:40:00Z"}
 ];
 const seats=seatPlan(rows,7,now);
 assert.equal(seats.length,7);
 assert.equal(seats[0].state,"occupied");
 assert.equal(seats[0].active.id,"1");
 assert.equal(seats[0].next.id,"2");
 assert.equal(seats[1].state,"no-visible-booking");
 assert.equal(seats[2].state,"upcoming");
 assert.equal(seats[6].state,"no-visible-booking");
});
test("Seat plan handles RLS-limited input and caps seven seats",()=>{
 const {seatPlan}=require("../cloud-seatplan.js");
 assert.equal(seatPlan([],7).length,7);
 assert.equal(seatPlan([],50).length,7);
 assert.equal(seatPlan([],0).length,0);
 assert.equal(seatPlan(null,7).every(s=>s.state==="no-visible-booking"),true);
});
test("Seven-seat UI and script integration are present",()=>{
 const html=read("cloud.html"),js=read("cloud.js");
 for(const id of ["seatplanGrid","seatplanDate","seatplanTitle"]){
  assert.ok(html.includes('id="'+id+'"'),id);
 }
 for(const id of ["seatplanGrid","seatplanDate"]){
  assert.ok(js.includes('"'+id+'"'),id);
 }
 assert.match(html,/cloud-seatplan\.js\?v=1/);
 assert.match(js,/NEVISTA_SEATPLAN\.seatPlan/);
 assert.match(html,/Görünür kayıt yok/);
});

test("Owner-only staff shifts and leave editor are wired to server RPCs",()=>{
 const html=read("cloud.html"),js=read("cloud.js"),sql=read("backend/supabase/migrations/007_barber_schedules.sql");
 for(const id of ["cloudScheduleAdmin","scheduleBarber","scheduleWeekday","scheduleEnabled",
  "scheduleStart","scheduleEnd","scheduleShiftSave","timeOffBarber","timeOffFrom",
  "timeOffThrough","timeOffReason","scheduleShifts","scheduleTimeOff"]){
  assert.ok(html.includes('id="'+id+'"'),"Missing schedule field "+id);
  assert.ok(js.includes('"'+id+'"'),"Missing JS schedule wire "+id);
 }
 assert.match(js,/rpc\("nv_set_barber_shift"/);
 assert.match(js,/rpc\("nv_add_barber_time_off"/);
 assert.match(sql,/create trigger nv_validate_barber_schedule/i);
 assert.match(sql,/public\.nv_assert_barber_available/);
 assert.match(sql,/mesai degisikligini yalniz sahip/i);
 assert.match(sql,/Usta izinli/i);
});

test("Premium weekly schedule and breaks are visible and checked by SQL",()=>{
 const html=read("cloud.html"),js=read("cloud.js"),sql=read("backend/supabase/migrations/008_barber_breaks.sql");
 for(const id of ["weeklyScheduleGrid","scheduleBreakForm","breakBarber","breakWeekday","breakEnabled","breakStart","breakEnd","breakSave"]){
  assert.ok(html.includes('id="'+id+'"'),"Missing weekly planner control: "+id);
  assert.ok(js.includes('"'+id+'"'),"Missing weekly planner JS wire: "+id);
 }
 assert.match(js,/rpc\("nv_set_barber_break"/);
 assert.match(js,/from\("nv_barber_breaks"\)/);
 assert.match(sql,/create table if not exists public\.nv_barber_breaks/);
 assert.match(sql,/create or replace function public\.nv_assert_barber_available/);
 assert.match(sql,/Usta mola saatinde/);
 assert.match(sql,/public\.nv_barber_schedule_lock/);
});

test("Seven-chair timeline uses Istanbul-local exact day ranges",()=>{
 const {dateRange,validDay,localDay,timeline}=require("../cloud-timeline.js");
 assert.ok(validDay("2028-02-29"));
 assert.equal(validDay("2027-02-29"),false);
 assert.equal(validDay("2027-04-31"),false);
 assert.equal(localDay("2027-01-11T21:00:00Z"),"2027-01-12");
 assert.deepEqual(dateRange("2027-01-12"),{
  start:"2027-01-11T21:00:00.000Z",end:"2027-01-12T21:00:00.000Z"
 });
 const rows=[
  {id:"at-start",chair_no:1,status:"booked",starts_at:"2027-01-12T07:00:00Z",ends_at:"2027-01-12T07:30:00Z"},
  {id:"partial",chair_no:2,status:"active",starts_at:"2027-01-12T07:45:00Z",ends_at:"2027-01-12T08:20:00Z"},
  {id:"cancelled",chair_no:1,status:"cancelled",starts_at:"2027-01-12T07:00:00Z",ends_at:"2027-01-12T08:00:00Z"}
 ];
 const plan=timeline(rows,7,"2027-01-12","10:00","12:00");
 assert.equal(plan.rows.length,7);
 assert.deepEqual(plan.hours,[10,11]);
 assert.deepEqual(plan.rows[0].slots[0].appointments.map(x=>x.id),["at-start"]);
 assert.equal(plan.rows[0].slots[1].appointments.length,0);
 assert.deepEqual(plan.rows[1].slots[0].appointments.map(x=>x.id),["partial"]);
 assert.deepEqual(plan.rows[1].slots[1].appointments.map(x=>x.id),["partial"]);
});
test("Timetable controls bind to RLS-scoped per-date fetch and appointment focus",()=>{
 const html=read("cloud.html"),js=read("cloud.js");
 for(const id of ["timelineTitle","timelineDate","timelineToday","timelineMessage","timelineScroll","timelineGrid"]){
  assert.ok(html.includes('id="'+id+'"'),"Missing timetable UI "+id);
 }
 assert.match(html,/cloud-timeline\.js\?v=1/);
 assert.match(js,/NEVISTA_TIMELINE\.dateRange/);
 assert.ok(js.includes('.eq("salon_id",member.salon_id)'));
 assert.match(js,/timelineFocusedJob=job/);
 assert.match(js,/renderAppointmentView\(appointmentRows,selectedMember\(\)\)/);
});
