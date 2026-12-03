-- NEVISTA 004 | Salonca onaylanmis hizmet ve fiyat katalugu
-- Sadece Supabase test ortaminda, 001 -> 002 -> 003 ardindan uygulayin.
-- Hizmet fiyati ve suresi artik resepsiyondan degil veritabanindan alinir.
begin;

create table if not exists public.nv_services (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.nv_salons(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 120),
  price numeric(12,2) not null check (price > 0),
  duration_minutes integer not null check (duration_minutes between 10 and 480),
  active boolean not null default true,
  version integer not null default 1 check(version>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id,salon_id)
);
create index if not exists nv_services_salon_ix on public.nv_services(salon_id,active);

create table if not exists public.nv_service_price_history (
  id bigint generated always as identity primary key,
  salon_id uuid not null references public.nv_salons(id) on delete cascade,
  service_id uuid not null,
  actor_id uuid references auth.users(id),
  old_price numeric(12,2),
  new_price numeric(12,2) not null check(new_price>0),
  old_duration integer,
  new_duration integer not null check(new_duration between 10 and 480),
  reason text not null check(char_length(trim(reason)) between 2 and 240),
  changed_at timestamptz not null default now(),
  foreign key (service_id,salon_id) references public.nv_services(id,salon_id)
);
create index if not exists nv_service_history_salon_idx on public.nv_service_price_history(salon_id,changed_at desc);

alter table public.nv_services enable row level security;
alter table public.nv_service_price_history enable row level security;

create policy "salon staff reads services" on public.nv_services
for select to authenticated
using (public.nv_role(salon_id) in ('owner','reception','cashier'));

create policy "owner reads service price history" on public.nv_service_price_history
for select to authenticated
using (public.nv_role(salon_id)='owner');

revoke all on public.nv_services,public.nv_service_price_history from public,anon,authenticated;
grant select on public.nv_services,public.nv_service_price_history to authenticated;

-- Sadece owner katalog karti acar. Yetkisiz veya devre disi hesap degistiremez.
create or replace function public.nv_add_service(
 p_salon uuid,p_name text,p_price numeric,p_minutes integer
) returns uuid language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
 if public.nv_role(p_salon) is distinct from 'owner' then
   raise exception 'Yalnizca isletme sahibi hizmet ekleyebilir' using errcode='42501';
 end if;
 if p_name is null or char_length(trim(p_name)) not between 2 and 120
   or p_price is null or p_price<=0 or p_minutes is null or p_minutes not between 10 and 480
   or scale(p_price)>2 then raise exception 'Hizmet bilgileri gecersiz'; end if;
 insert into public.nv_services(salon_id,name,price,duration_minutes)
 values(p_salon,trim(p_name),p_price,p_minutes) returning id into v_id;
 insert into public.nv_service_price_history
 (salon_id,service_id,actor_id,new_price,new_duration,reason)
 values(p_salon,v_id,auth.uid(),p_price,p_minutes,'Ilk fiyat kaydi');
 return v_id;
end;$$;

-- Guncelleme veya pasife alma; onceki rezervasyonlarin fiyat anlik goruntusu korunur.
create or replace function public.nv_update_service(
 p_service uuid,p_name text,p_price numeric,p_minutes integer,
 p_active boolean,p_reason text
) returns void language plpgsql security definer set search_path=''
as $$
declare svc public.nv_services%rowtype;
begin
 select * into svc from public.nv_services where id=p_service for update;
 if not found then raise exception 'Hizmet bulunamadi'; end if;
 if public.nv_role(svc.salon_id) is distinct from 'owner' then
   raise exception 'Hizmet duzenleme yetkiniz yok' using errcode='42501';
 end if;
 if p_name is null or char_length(trim(p_name)) not between 2 and 120
   or p_price is null or p_price<=0 or scale(p_price)>2
   or p_minutes is null or p_minutes not between 10 and 480
   or p_active is null or p_reason is null
   or char_length(trim(p_reason)) not between 2 and 240 then
     raise exception 'Guncelleme bilgileri ve degisiklik nedeni zorunludur'; end if;
 if svc.name=trim(p_name) and svc.price=p_price and svc.duration_minutes=p_minutes
    and svc.active=p_active then raise exception 'Degisiklik yok'; end if;
 update public.nv_services set
   name=trim(p_name),price=p_price,duration_minutes=p_minutes,
   active=p_active,version=version+1,updated_at=now()
   where id=p_service;
 insert into public.nv_service_price_history
 (salon_id,service_id,actor_id,old_price,new_price,old_duration,new_duration,reason)
 values(svc.salon_id,svc.id,auth.uid(),svc.price,p_price,svc.duration_minutes,p_minutes,trim(p_reason));
end;$$;

-- SECURE BOOKING V2: p_price veya p_duration istemciden KABUL ETMEZ.
-- Hizmet satiri SHARE lock ile okunarak eszamanli fiyat degisikligi senaryosu serilestirilir.
-- Koldaki eski nv_create_appointment API'si authenticated kullanicilara kapatilir.
create or replace function public.nv_book_service(
 p_salon uuid,p_customer uuid,p_barber uuid,p_chair smallint,
 p_service uuid,p_start timestamptz
) returns uuid language plpgsql security definer set search_path=''
as $$
declare
 s public.nv_salons%rowtype;
 svc public.nv_services%rowtype;
 new_id uuid;
 end_at timestamptz;
 local_start timestamp;
 local_end timestamp;
begin
 if public.nv_role(p_salon) not in ('owner','reception')
   or public.nv_role(p_salon) is null then
   raise exception 'Randevu yetkiniz yok' using errcode='42501'; end if;
 select * into s from public.nv_salons where id=p_salon;
 if not found then raise exception 'Salon bulunamadi'; end if;
 if p_chair is null or p_chair<1 or p_chair>s.chair_count then
   raise exception 'Koltuk gecersiz'; end if;
 if p_start is null or p_start<=now() then raise exception 'Gecmis randevu'; end if;
 select * into svc from public.nv_services
 where id=p_service and salon_id=p_salon and active=true for share;
 if not found then raise exception 'Aktif hizmet bulunamadi'; end if;
 end_at:=p_start+make_interval(mins=>svc.duration_minutes);
 local_start:=p_start at time zone s.timezone;
 local_end:=end_at at time zone s.timezone;
 if local_start::date<>local_end::date
  or local_start::time<s.open_time or local_end::time>s.close_time then
    raise exception 'Salon calisma saatleri disinda'; end if;
 if not exists(select 1 from public.nv_customers
   where id=p_customer and salon_id=p_salon) then
   raise exception 'Musteri bu salona ait degil'; end if;
 if not exists(select 1 from public.nv_memberships
   where salon_id=p_salon and user_id=p_barber and role='barber' and is_active) then
   raise exception 'Aktif usta yok'; end if;
 insert into public.nv_appointments
 (salon_id,customer_id,barber_id,chair_no,service_name,
  planned_price,starts_at,ends_at,created_by)
 values
 (p_salon,p_customer,p_barber,p_chair,svc.name,
  svc.price,p_start,end_at,auth.uid()) returning id into new_id;
 insert into public.nv_events(salon_id,appointment_id,actor_id,action,details)
 values(p_salon,new_id,auth.uid(),'created',
   jsonb_build_object('service_id',svc.id,'service_version',svc.version,
   'price_snapshot',svc.price,'duration_minutes',svc.duration_minutes));
 return new_id;
end;$$;

-- Eski p_price parametreli RPC artik terminalden/manipule istemciden cagrilamaz.
revoke execute on function public.nv_create_appointment(uuid,uuid,uuid,smallint,text,numeric,timestamptz,timestamptz) from authenticated,anon,public;
revoke all on function public.nv_add_service(uuid,text,numeric,integer) from public,anon;
revoke all on function public.nv_update_service(uuid,text,numeric,integer,boolean,text) from public,anon;
revoke all on function public.nv_book_service(uuid,uuid,uuid,smallint,uuid,timestamptz) from public,anon;
grant execute on function public.nv_add_service(uuid,text,numeric,integer) to authenticated;
grant execute on function public.nv_update_service(uuid,text,numeric,integer,boolean,text) to authenticated;
grant execute on function public.nv_book_service(uuid,uuid,uuid,smallint,uuid,timestamptz) to authenticated;
commit;