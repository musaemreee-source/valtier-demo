-- NEVISTA 007 | Haftalik usta mesaisi ve izin takvimi
-- Varsayilan: TANIMSIZ USTA MESAI = RANDEVU YOK (fail closed).
-- Mevcut booked/arrived randevular varsa, migration sonrasi vardiya planini
-- usta bazinda tanimlayin; eski kayitlar otomatik silinmez.
begin;

create table if not exists public.nv_barber_shifts (
  salon_id uuid not null,
  barber_id uuid not null,
  weekday smallint not null check(weekday between 0 and 6),
  start_time time not null,
  end_time time not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id),
  primary key(salon_id,barber_id,weekday),
  foreign key(salon_id,barber_id) references public.nv_memberships(salon_id,user_id),
  check(end_time>start_time)
);
create table if not exists public.nv_barber_time_off (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null,
  barber_id uuid not null,
  off_from date not null,
  off_through date not null,
  reason text not null check(char_length(trim(reason)) between 2 and 240),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  foreign key(salon_id,barber_id) references public.nv_memberships(salon_id,user_id),
  check(off_through>=off_from),
  check(off_through<=off_from+365)
);
create index if not exists nv_barber_time_off_lookup
 on public.nv_barber_time_off(salon_id,barber_id,off_from,off_through);

alter table public.nv_barber_shifts enable row level security;
alter table public.nv_barber_time_off enable row level security;
create policy "owner reception view barber shift" on public.nv_barber_shifts
 for select to authenticated using(public.nv_role(salon_id) in ('owner','reception'));
create policy "owner reception view barber timeoff" on public.nv_barber_time_off
 for select to authenticated using(public.nv_role(salon_id) in ('owner','reception'));
revoke all on public.nv_barber_shifts,public.nv_barber_time_off from public,anon,authenticated;
grant select on public.nv_barber_shifts,public.nv_barber_time_off to authenticated;

-- Important: all booking and schedule-write operations lock the same barber key
-- to serialize scheduling changes with concurrent bookings.
create or replace function public.nv_barber_schedule_lock(p_salon uuid,p_barber uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(
   pg_catalog.hashtextextended(p_salon::text||':'||p_barber::text,71234)
 );
end;$$;

create or replace function public.nv_assert_barber_available(
 p_salon uuid,p_barber uuid,p_start timestamptz,p_end timestamptz
) returns void language plpgsql security definer set search_path=''
as $$
declare
 salon_timezone text;
 local_from timestamp;
 local_to timestamp;
begin
 perform public.nv_barber_schedule_lock(p_salon,p_barber);
 select timezone into salon_timezone from public.nv_salons where id=p_salon;
 if not found then raise exception 'Salon bulunamadi'; end if;
 if p_start is null or p_end is null or p_end<=p_start then
   raise exception 'Randevu saati gecersiz';end if;
 local_from:=p_start at time zone salon_timezone;
 local_to:=p_end at time zone salon_timezone;
 if local_from::date<>local_to::date then
   raise exception 'Randevu ayni gunde bitmeli';end if;
 if not exists(
  select 1 from public.nv_barber_shifts b
  where b.salon_id=p_salon and b.barber_id=p_barber
    and b.weekday=extract(dow from local_from)::smallint
    and b.start_time<=local_from::time and b.end_time>=local_to::time
 ) then raise exception 'Usta bu gun/saatte calismiyor' using errcode='23514';end if;
 if exists(
  select 1 from public.nv_barber_time_off o
  where o.salon_id=p_salon and o.barber_id=p_barber
    and local_from::date between o.off_from and o.off_through
 ) then raise exception 'Usta izinli' using errcode='23514';end if;
end;$$;

create or replace function public.nv_guard_barber_schedule()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if new.status not in ('cancelled','noshow') then
   perform public.nv_assert_barber_available(
     new.salon_id,new.barber_id,new.starts_at,new.ends_at);
 end if;
 return new;
end;$$;
create trigger nv_validate_barber_schedule
before insert or update of barber_id,starts_at,ends_at on public.nv_appointments
for each row execute function public.nv_guard_barber_schedule();

create or replace function public.nv_set_barber_shift(
 p_salon uuid,p_barber uuid,p_weekday smallint,
 p_start time,p_end time,p_enabled boolean
) returns void language plpgsql security definer set search_path=''
as $$
declare
 candidate public.nv_appointments%rowtype;
 tz text;
begin
 if public.nv_role(p_salon) is distinct from 'owner' then
  raise exception 'Mesai degisikligini yalniz sahip yapabilir' using errcode='42501';end if;
 if p_weekday is null or p_weekday not between 0 and 6 or p_enabled is null then
  raise exception 'Hafta gunu/durum gecersiz';end if;
 if p_enabled and (p_start is null or p_end is null or p_end<=p_start) then
  raise exception 'Mesai saati gecersiz';end if;
 if not exists(select 1 from public.nv_memberships
 where salon_id=p_salon and user_id=p_barber and role='barber' and is_active) then
  raise exception 'Aktif usta bulunamadi';end if;
 perform public.nv_barber_schedule_lock(p_salon,p_barber);
 select timezone into tz from public.nv_salons where id=p_salon;
 -- Decline schedule edits that would invalidate existing future bookings.
 for candidate in select * from public.nv_appointments
 where salon_id=p_salon and barber_id=p_barber and starts_at>now()
  and status not in ('cancelled','noshow')
  and extract(dow from starts_at at time zone tz)::smallint=p_weekday
 loop
  if not p_enabled
    or (candidate.starts_at at time zone tz)::time<p_start
    or (candidate.ends_at at time zone tz)::time>p_end then
    raise exception 'Bu gunde mevcut gelecek randevu var; once yeniden planlayin';
  end if;
 end loop;
 if p_enabled then
  insert into public.nv_barber_shifts(salon_id,barber_id,weekday,start_time,end_time,updated_by)
  values(p_salon,p_barber,p_weekday,p_start,p_end,auth.uid())
  on conflict(salon_id,barber_id,weekday) do update set
    start_time=excluded.start_time,end_time=excluded.end_time,
    updated_at=now(),updated_by=auth.uid();
 else
  delete from public.nv_barber_shifts
   where salon_id=p_salon and barber_id=p_barber and weekday=p_weekday;
 end if;
end;$$;

create or replace function public.nv_add_barber_time_off(
 p_salon uuid,p_barber uuid,p_from date,p_through date,p_reason text
) returns uuid language plpgsql security definer set search_path=''
as $$
declare id_created uuid;
begin
 if public.nv_role(p_salon) is distinct from 'owner' then
  raise exception 'Izin tanimlama yetkisi yok' using errcode='42501';end if;
 if p_from is null or p_through is null or p_through<p_from
  or p_through>p_from+365 or p_through<current_date
  or p_reason is null or length(trim(p_reason)) not between 2 and 240 then
  raise exception 'Izin tarihi/gerekcesi gecersiz';end if;
 if not exists(select 1 from public.nv_memberships
  where salon_id=p_salon and user_id=p_barber and role='barber' and is_active) then
  raise exception 'Aktif usta bulunamadi';end if;
 perform public.nv_barber_schedule_lock(p_salon,p_barber);
 if exists(
  select 1 from public.nv_appointments a join public.nv_salons s on s.id=a.salon_id
  where a.salon_id=p_salon and a.barber_id=p_barber and a.starts_at>now()
   and a.status not in ('cancelled','noshow')
   and (a.starts_at at time zone s.timezone)::date between p_from and p_through
 ) then raise exception 'Izin gunlerinde gelecek randevu var; once tasiyin';end if;
 insert into public.nv_barber_time_off
 (salon_id,barber_id,off_from,off_through,reason,created_by)
 values(p_salon,p_barber,p_from,p_through,trim(p_reason),auth.uid())
 returning id into id_created;
 return id_created;
end;$$;

revoke all on function public.nv_barber_schedule_lock(uuid,uuid) from public,anon,authenticated;
revoke all on function public.nv_assert_barber_available(uuid,uuid,timestamptz,timestamptz) from public,anon,authenticated;
revoke all on function public.nv_guard_barber_schedule() from public,anon,authenticated;
revoke all on function public.nv_set_barber_shift(uuid,uuid,smallint,time,time,boolean) from public,anon;
revoke all on function public.nv_add_barber_time_off(uuid,uuid,date,date,text) from public,anon;
grant execute on function public.nv_set_barber_shift(uuid,uuid,smallint,time,time,boolean) to authenticated;
grant execute on function public.nv_add_barber_time_off(uuid,uuid,date,date,text) to authenticated;
commit;