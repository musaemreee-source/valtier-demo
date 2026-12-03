-- NEVISTA 008 | Weekly barber breaks, guarded server-side.
-- Apply after 007. Existing weekly shifts remain authoritative.
begin;

create table if not exists public.nv_barber_breaks (
 salon_id uuid not null,
 barber_id uuid not null,
 weekday smallint not null check (weekday between 0 and 6),
 break_start time not null,
 break_end time not null,
 updated_at timestamptz not null default now(),
 updated_by uuid references auth.users(id),
 primary key (salon_id,barber_id,weekday),
 foreign key (salon_id,barber_id) references public.nv_memberships(salon_id,user_id),
 check (break_end>break_start)
);
alter table public.nv_barber_breaks enable row level security;
create policy "owner and reception read barber breaks" on public.nv_barber_breaks
 for select to authenticated using (public.nv_role(salon_id) in ('owner','reception'));
revoke all on public.nv_barber_breaks from public,anon,authenticated;
grant select on public.nv_barber_breaks to authenticated;

-- Appointment insert and rescheduling already invoke nv_assert_barber_available
-- through the nv_validate_barber_schedule trigger installed in 007.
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
 if exists(
  select 1 from public.nv_barber_breaks b
  where b.salon_id=p_salon and b.barber_id=p_barber
   and b.weekday=extract(dow from local_from)::smallint
   and local_from::time < b.break_end
   and local_to::time > b.break_start
 ) then raise exception 'Usta mola saatinde' using errcode='23514';end if;
end;$$;

create or replace function public.nv_set_barber_break(
 p_salon uuid,p_barber uuid,p_weekday smallint,
 p_start time,p_end time,p_enabled boolean
) returns void language plpgsql security definer set search_path=''
as $$
declare
 s public.nv_barber_shifts%rowtype;
 tz text;
begin
 if public.nv_role(p_salon) is distinct from 'owner' then
  raise exception 'Mola duzenleme yetkisi yok' using errcode='42501';end if;
 if p_weekday is null or p_weekday not between 0 and 6 or p_enabled is null then
  raise exception 'Mola gunu/durumu gecersiz';end if;
 if p_enabled and (p_start is null or p_end is null or p_end<=p_start) then
  raise exception 'Mola saati gecersiz';end if;
 if not exists(select 1 from public.nv_memberships
  where salon_id=p_salon and user_id=p_barber and role='barber' and is_active) then
  raise exception 'Aktif usta bulunamadi';end if;
 perform public.nv_barber_schedule_lock(p_salon,p_barber);
 select timezone into tz from public.nv_salons where id=p_salon;
 if p_enabled then
  select * into s from public.nv_barber_shifts
   where salon_id=p_salon and barber_id=p_barber and weekday=p_weekday;
  if not found or p_start<s.start_time or p_end>s.end_time then
   raise exception 'Mola mesai araliginda olmali' using errcode='23514';end if;
  if exists(
    select 1 from public.nv_appointments a
    where a.salon_id=p_salon and a.barber_id=p_barber
     and a.status not in ('cancelled','noshow')
     and a.ends_at>now()
     and extract(dow from a.starts_at at time zone tz)::smallint=p_weekday
     and (a.starts_at at time zone tz)::time < p_end
     and (a.ends_at at time zone tz)::time > p_start
  ) then raise exception 'Mola saatinde mevcut randevu var; once tasiyin' using errcode='23514';end if;
  insert into public.nv_barber_breaks
    (salon_id,barber_id,weekday,break_start,break_end,updated_by)
   values(p_salon,p_barber,p_weekday,p_start,p_end,auth.uid())
   on conflict(salon_id,barber_id,weekday) do update
   set break_start=excluded.break_start,break_end=excluded.break_end,
       updated_at=now(),updated_by=auth.uid();
 else
  delete from public.nv_barber_breaks
  where salon_id=p_salon and barber_id=p_barber and weekday=p_weekday;
 end if;
end;$$;

-- A shift cannot be shortened into an existing break. Delete/move break first.
create or replace function public.nv_guard_barber_shift_break()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 if exists(
  select 1 from public.nv_barber_breaks b
  where b.salon_id=new.salon_id and b.barber_id=new.barber_id
   and b.weekday=new.weekday
   and (b.break_start<new.start_time or b.break_end>new.end_time)
 ) then raise exception 'Mesai mevcut molayi kapsamiyor; once molayi degistirin' using errcode='23514';end if;
 return new;
end;$$;
create trigger nv_validate_shift_break
 before insert or update of start_time,end_time on public.nv_barber_shifts
 for each row execute function public.nv_guard_barber_shift_break();

-- Schedule is always updated through owner RPC; avoid leaving an orphaned break
-- when disabling a shift.
create or replace function public.nv_remove_break_on_shift_delete()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 delete from public.nv_barber_breaks
 where salon_id=old.salon_id and barber_id=old.barber_id and weekday=old.weekday;
 return old;
end;$$;
create trigger nv_cleanup_break_on_shift_delete
 after delete on public.nv_barber_shifts
 for each row execute function public.nv_remove_break_on_shift_delete();

revoke all on function public.nv_set_barber_break(uuid,uuid,smallint,time,time,boolean) from public,anon;
grant execute on function public.nv_set_barber_break(uuid,uuid,smallint,time,time,boolean) to authenticated;
revoke all on function public.nv_guard_barber_shift_break() from public,anon,authenticated;
revoke all on function public.nv_remove_break_on_shift_delete() from public,anon,authenticated;
commit;