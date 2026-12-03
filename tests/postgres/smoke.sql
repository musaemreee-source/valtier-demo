-- NEVISTA CI smoke test. This database contains only synthetic test records.
-- Must run after tests/postgres/bootstrap.sql and migrations 001..009.
\set ON_ERROR_STOP on

-- Setup is privileged and used ONLY to simulate Supabase-managed role provisioning.
insert into auth.users(id) values
 ('00000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002'),
 ('00000000-0000-0000-0000-000000000003'),
 ('00000000-0000-0000-0000-000000000004'),
 ('00000000-0000-0000-0000-000000000005'),
 ('00000000-0000-0000-0000-000000000006');

insert into public.nv_salons(id,name) values
 ('10000000-0000-0000-0000-000000000001','Nevista CI Test Salon A'),
 ('10000000-0000-0000-0000-000000000002','Nevista CI Test Salon B');

insert into public.nv_memberships(salon_id,user_id,role,display_name)
values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','owner','Owner A'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','reception','Reception A'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','barber','Barber A'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004','barber','Barber B'),
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005','cashier','Cashier A'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000006','owner','Owner B');

insert into public.nv_customers(id,salon_id,display_name) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','Synthetic Customer A'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','Synthetic Customer B');

-- Authenticate as owner A (not superuser) to create an approved service.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare s uuid; h jsonb; wd integer;
begin
 for wd in 0..6 loop
  perform public.nv_set_barber_shift('10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000003',wd::smallint,'10:00'::time,'19:00'::time,true);
  perform public.nv_set_barber_shift('10000000-0000-0000-0000-000000000001',
    '00000000-0000-0000-0000-000000000004',wd::smallint,'10:00'::time,'19:00'::time,true);
 end loop;
 s:=public.nv_add_service('10000000-0000-0000-0000-000000000001',
    'Synthetic Cut',500,30);
 if s is null then raise exception 'Service creation failed'; end if;
 h:=public.nv_staging_health('10000000-0000-0000-0000-000000000001');
 if h->>'active_service_count' <> '1' then raise exception 'Staging health wrong count: %',h; end if;
 if h->>'appointments_rls_enabled'<>'true' then raise exception 'RLS health did not verify'; end if;
 if h->>'appointments_in_realtime_publication'<>'true' then raise exception 'Realtime publication missing'; end if;
end $$;

-- Test absence and off-shift enforcement THROUGH role-checked booking RPC.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$
declare svc uuid;
begin
 select id into svc from public.nv_services
 where salon_id='10000000-0000-0000-0000-000000000001' limit 1;
 perform public.nv_add_barber_time_off('10000000-0000-0000-0000-000000000001',
 '00000000-0000-0000-0000-000000000003',
 '2030-01-14'::date,'2030-01-14'::date,'Synthetic izin');
 begin
  perform public.nv_book_service('10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000003',1::smallint,svc,
  '2030-01-14 14:00+03'::timestamptz);
  raise exception 'Unblocked time off';
 exception when check_violation then null;
 end;
 begin
  perform public.nv_book_service('10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000004',1::smallint,svc,
  '2030-01-12 19:15+03'::timestamptz);
  raise exception 'Unblocked outside shift';
 exception when check_violation then null;
 end;
end $$;

-- Weekly lunch breaks block overlapping bookings, including partial overlaps.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $breaktest$
declare svc uuid; wd smallint;
begin
 select id into svc from public.nv_services where salon_id='10000000-0000-0000-0000-000000000001' limit 1;
 wd:=extract(dow from '2030-01-12 13:00+03'::timestamptz at time zone 'Europe/Istanbul')::smallint;
 perform public.nv_set_barber_break('10000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000003',wd,'13:00'::time,'14:00'::time,true);
 begin
  perform public.nv_book_service('10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000003',3::smallint,svc,'2030-01-19 12:45+03'::timestamptz);
  raise exception 'Overlapping lunch-break booking unexpectedly succeeded';
 exception when check_violation then null;
 end;
 -- A non-overlapping appointment exactly at break end is allowed.
 perform public.nv_book_service('10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000003',3::smallint,svc,'2030-01-19 14:00+03'::timestamptz);
 begin
  perform public.nv_set_barber_break('10000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000003',wd,'14:00'::time,'14:30'::time,true);
  raise exception 'Conflicting lunch-break edit unexpectedly succeeded';
 exception when check_violation then null;
 end;
end $breaktest$;

-- Reception A may book approved service with SERVER price, not arbitrary client price.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',false);
do $$
declare sid uuid; a uuid; collision_code text; service_price numeric;
begin
 select id into sid from public.nv_services
  where salon_id='10000000-0000-0000-0000-000000000001' limit 1;
 a:=public.nv_book_service(
  '10000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  '00000000-0000-0000-0000-000000000003',1::smallint,sid,'2030-01-12 14:00+03');
 select planned_price into service_price from public.nv_appointments where id=a;
 if service_price<>500 then raise exception 'Booking price was not from service catalog'; end if;
 begin
  perform public.nv_book_service(
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000004',1::smallint,sid,'2030-01-12 14:15+03');
  raise exception 'Double chair booking unexpectedly succeeded';
 exception when exclusion_violation then null;
 end;
 begin
  perform public.nv_create_appointment(
   '10000000-0000-0000-0000-000000000001',
   '20000000-0000-0000-0000-000000000001',
   '00000000-0000-0000-0000-000000000004',2::smallint,
   'Forged Price',1,'2030-01-12 15:00+03','2030-01-12 15:30+03');
  raise exception 'Old manual-price RPC must not be callable';
 exception when insufficient_privilege then null;
 end;
 perform public.nv_set_appointment_status(a,'arrived');
end $$;

-- Barber A may advance only own appointment, not edit other salon records.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$
declare a uuid;
begin
 select id into a from public.nv_appointments
  where salon_id='10000000-0000-0000-0000-000000000001' and starts_at='2030-01-12 14:00+03'::timestamptz limit 1;
 if (select count(*) from public.nv_customers)<>0 then
  raise exception 'Barber must not read customer profiles';
 end if;
 perform public.nv_set_appointment_status(a,'active');
 perform public.nv_set_appointment_status(a,'finished');
end $$;

-- Cashier may only record and refund an existing finished service.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $$
declare a uuid; payment uuid;
begin
 select id into a from public.nv_appointments
  where salon_id='10000000-0000-0000-0000-000000000001' and starts_at='2030-01-12 14:00+03'::timestamptz limit 1;
 payment:=public.nv_record_payment(a,'cash',0);
 if payment is null then raise exception 'Payment record missing'; end if;
 begin
  perform public.nv_record_payment(a,'cash',0);
  raise exception 'Double payment unexpectedly succeeded';
 exception when raise_exception then
  -- Error raised by function: must not be the assertion itself.
  if (select count(*) from public.nv_payment_records where appointment_id=a)<>1 then
   raise exception 'Payment uniqueness violated';
  end if;
 end;
 perform public.nv_refund_payment(a,'Synthetic test refund');
 if (select count(*) from public.nv_payment_records where appointment_id=a and refunded_at is not null)<>1 then
  raise exception 'Refund was not recorded';
 end if;
end $$;

-- 009: double-entry is enforced server-side, owner-only and tenant-isolated.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $ledger$
declare
 original uuid;
 reversal uuid;
 total_debit numeric;
 total_credit numeric;
begin
 perform public.nv_fin_seed_chart('10000000-0000-0000-0000-000000000001');
 original:=public.nv_fin_post_entry(
  '10000000-0000-0000-0000-000000000001',current_date,
  'Synthetic cash service sale',
  '[{"code":"100","debit":250.00,"credit":0},{"code":"600","debit":0,"credit":250.00}]'::jsonb
 );
 if original is null then raise exception 'Journal insert did not return ID';end if;
 select sum(debit_total),sum(credit_total) into total_debit,total_credit
 from public.nv_fin_trial_balance('10000000-0000-0000-0000-000000000001');
 if total_debit<>250 or total_credit<>250 then
  raise exception 'Trial balance totals incorrect: %/%',total_debit,total_credit;
 end if;
 begin
  perform public.nv_fin_post_entry(
    '10000000-0000-0000-0000-000000000001',current_date,'Unbalanced entry',
    '[{"code":"100","debit":10,"credit":0},{"code":"600","debit":0,"credit":9}]'::jsonb);
  raise exception 'Unbalanced journal unexpectedly accepted';
 exception when check_violation then null;
 end;
 reversal:=public.nv_fin_reverse_entry(original,current_date,'Synthetic reversal');
 if reversal is null then raise exception 'Reversal did not return ID';end if;
 begin
  perform public.nv_fin_reverse_entry(original,current_date,'Duplicate reversal');
  raise exception 'Duplicate reversal unexpectedly accepted';
 exception when check_violation then null;
 end;
 select sum(debit_balance),sum(credit_balance) into total_debit,total_credit
 from public.nv_fin_trial_balance('10000000-0000-0000-0000-000000000001');
 if total_debit<>0 or total_credit<>0 then
  raise exception 'Reversed ledger must have zero balances';
 end if;
end $ledger$;

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000005',false);
do $ledger$
begin
 begin
  perform public.nv_fin_seed_chart('10000000-0000-0000-0000-000000000001');
  raise exception 'Cashier created the owner-only chart';
 exception when insufficient_privilege then null;
 end;
end $ledger$;

-- Owner B must not see any of Salon A appointments or health details.
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000006',false);
do $$
begin
 if (select count(*) from public.nv_appointments)<>0 then
   raise exception 'Cross-salon appointment exposure';
 end if;
 begin
  perform public.nv_staging_health('10000000-0000-0000-0000-000000000001');
  raise exception 'Cross-salon staging health unexpectedly succeeded';
 exception when insufficient_privilege then null;
 end;
end $$;

reset role;
select 'NEVISTA CI Postgres smoke checks passed' as outcome;
