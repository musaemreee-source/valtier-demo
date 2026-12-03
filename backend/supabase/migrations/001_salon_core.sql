-- NEVISTA | Çoklu cihaz altyapısı, ilk güvenli veritabanı migrasyonu
-- Hedef: Supabase üzerinde PostgreSQL. Bu SQL henüz çalıştırılmadı.
-- Bu migrasyonun amacı: salon izolasyonu, roller, randevu çakışma koruması.
-- Gerçek müşteri kullanımından önce staging'de test ve güvenlik incelemesi gerekir.
begin;

create extension if not exists pgcrypto;
create extension if not exists btree_gist;

create table if not exists public.nv_salons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  timezone text not null default 'Europe/Istanbul',
  open_time time not null default '10:00',
  close_time time not null default '20:00',
  chair_count smallint not null default 7 check (chair_count between 1 and 7),
  created_at timestamptz not null default now(),
  constraint nv_valid_hours check (close_time > open_time)
);

create table if not exists public.nv_memberships (
  salon_id uuid not null references public.nv_salons(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','reception','barber','cashier')),
  is_active boolean not null default true,
  display_name text not null check (char_length(display_name) between 2 and 100),
  created_at timestamptz not null default now(),
  primary key(salon_id,user_id)
);

create table if not exists public.nv_customers (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.nv_salons(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 120),
  phone text check (char_length(phone) <= 25),
  notes text check (char_length(notes) <= 2000),
  created_at timestamptz not null default now(),
  unique(id,salon_id)
);
create index if not exists nv_customers_salon_ix on public.nv_customers(salon_id);

create table if not exists public.nv_appointments (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.nv_salons(id) on delete cascade,
  customer_id uuid not null,
  barber_id uuid not null references auth.users(id),
  chair_no smallint not null check (chair_no between 1 and 7),
  service_name text not null check (char_length(service_name) between 1 and 120),
  planned_price numeric(12,2) not null check (planned_price >= 0),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'booked'
    check (status in ('booked','arrived','active','finished','paid','cancelled','noshow','refunded')),
  cancelled_reason text check (char_length(cancelled_reason) <= 500),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint nv_appointment_time check (ends_at > starts_at and ends_at <= starts_at + interval '8 hours'),
  constraint nv_appointment_customer_fk foreign key(customer_id,salon_id)
    references public.nv_customers(id,salon_id),
  constraint nv_appointment_member_fk foreign key(salon_id,barber_id)
    references public.nv_memberships(salon_id,user_id),
  constraint nv_no_chair_collision exclude using gist (
    salon_id with =, chair_no with =, tstzrange(starts_at,ends_at,'[)') with &&
  ) where (status not in ('cancelled','noshow')),
  constraint nv_no_barber_collision exclude using gist (
    salon_id with =, barber_id with =, tstzrange(starts_at,ends_at,'[)') with &&
  ) where (status not in ('cancelled','noshow'))
);
create index if not exists nv_appointments_salon_time_ix on public.nv_appointments(salon_id,starts_at);
create index if not exists nv_appointments_barber_time_ix on public.nv_appointments(barber_id,starts_at);

create table if not exists public.nv_events (
  id bigint generated always as identity primary key,
  salon_id uuid not null references public.nv_salons(id) on delete cascade,
  appointment_id uuid references public.nv_appointments(id) on delete cascade,
  actor_id uuid references auth.users(id),
  action text not null,
  details jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now()
);
create index if not exists nv_events_salon_time_ix on public.nv_events(salon_id,occurred_at desc);

-- Yetki kontrolü SECURITY DEFINER ile üyelik tablosunun RLS döngüsünden ayrılır.
create or replace function public.nv_role(p_salon uuid)
returns text language sql stable security definer
set search_path = ''
as $$
  select m.role from public.nv_memberships m
  where m.salon_id=p_salon and m.user_id=(select auth.uid()) and m.is_active
  limit 1;
$$;
revoke all on function public.nv_role(uuid) from public, anon;
grant execute on function public.nv_role(uuid) to authenticated;

alter table public.nv_salons enable row level security;
alter table public.nv_memberships enable row level security;
alter table public.nv_customers enable row level security;
alter table public.nv_appointments enable row level security;
alter table public.nv_events enable row level security;

create policy "salon members read their salon" on public.nv_salons
for select to authenticated using (public.nv_role(id) is not null);

create policy "members see their own membership" on public.nv_memberships
for select to authenticated using (user_id=(select auth.uid()));

create policy "authorized staff read customers" on public.nv_customers
for select to authenticated using (public.nv_role(salon_id) in ('owner','reception','cashier'));

create policy "owner reception add customers" on public.nv_customers
for insert to authenticated with check (public.nv_role(salon_id) in ('owner','reception'));

create policy "owner reception edit customers" on public.nv_customers
for update to authenticated using (public.nv_role(salon_id) in ('owner','reception'))
with check (public.nv_role(salon_id) in ('owner','reception'));

create policy "staff read appointments by role" on public.nv_appointments
for select to authenticated using (
  public.nv_role(salon_id) in ('owner','reception','cashier')
  or (public.nv_role(salon_id)='barber' and barber_id=(select auth.uid()))
);

create policy "staff read event history by role" on public.nv_events
for select to authenticated using (
  public.nv_role(salon_id) in ('owner','reception')
  or (public.nv_role(salon_id)='barber' and
      exists (select 1 from public.nv_appointments a
        where a.id=appointment_id and a.barber_id=(select auth.uid())))
);

-- Tablolara doğrudan DML yerine kontrollü RPC. RLS olsa da uygulama sırlarına güvenmeyin.
revoke all on public.nv_salons,public.nv_memberships,public.nv_customers,
 public.nv_appointments,public.nv_events from anon,authenticated;
grant select on public.nv_salons,public.nv_memberships,public.nv_customers,
 public.nv_appointments,public.nv_events to authenticated;
grant insert,update on public.nv_customers to authenticated;

-- Müşterinin varlığı, salonun çalışma saatleri, koltuk ve usta üyeliği doğrulanır.
-- İki eşzamanlı istekte de exclusion constraints çakışmaları güvenli biçimde engeller.
create or replace function public.nv_create_appointment(
 p_salon uuid,p_customer uuid,p_barber uuid,p_chair smallint,
 p_service text,p_price numeric,p_start timestamptz,p_end timestamptz
) returns uuid language plpgsql security definer
set search_path = ''
as $$
declare
 v_role text;
 v_salon public.nv_salons%rowtype;
 v_id uuid;
 v_from_local timestamp;
 v_to_local timestamp;
begin
 v_role:=public.nv_role(p_salon);
 if v_role not in ('owner','reception') or v_role is null then
   raise exception 'Randevu açma yetkiniz yok' using errcode='42501';
 end if;
 select * into v_salon from public.nv_salons where id=p_salon;
 if not found then raise exception 'Salon bulunamadı'; end if;
 if p_chair<1 or p_chair>v_salon.chair_count then raise exception 'Koltuk geçersiz'; end if;
 if p_start<=now() or p_end<=p_start or p_end>p_start+interval '8 hours' then
   raise exception 'Randevu tarihi/süresi geçersiz';
 end if;
 v_from_local:=p_start at time zone v_salon.timezone;
 v_to_local:=p_end at time zone v_salon.timezone;
 if v_from_local::date<>v_to_local::date or v_from_local::time<v_salon.open_time
   or v_to_local::time>v_salon.close_time then raise exception 'Salon çalışma saatleri dışında'; end if;
 if not exists(select 1 from public.nv_customers where id=p_customer and salon_id=p_salon) then
   raise exception 'Müşteri salona ait değil'; end if;
 if not exists(select 1 from public.nv_memberships
   where salon_id=p_salon and user_id=p_barber and role='barber' and is_active) then
   raise exception 'Aktif usta bulunamadı'; end if;
 if p_service is null or length(trim(p_service)) not between 1 and 120
   or p_price is null or p_price<0 then raise exception 'Hizmet bilgileri geçersiz'; end if;
 insert into public.nv_appointments
 (salon_id,customer_id,barber_id,chair_no,service_name,planned_price,starts_at,ends_at,created_by)
 values(p_salon,p_customer,p_barber,p_chair,trim(p_service),p_price,p_start,p_end,auth.uid())
 returning id into v_id;
 insert into public.nv_events(salon_id,appointment_id,actor_id,action)
 values(p_salon,v_id,auth.uid(),'created');
 return v_id;
end;
$$;

-- Geçişler merkezi, yetki kontrollü ve kaydedilir; fiyat değiştirme bu fonksiyonda yok.
create or replace function public.nv_set_appointment_status(
 p_appointment uuid,p_status text,p_reason text default null
) returns void language plpgsql security definer set search_path = ''
as $$
declare
 a public.nv_appointments%rowtype;
 v_role text;
begin
 select * into a from public.nv_appointments where id=p_appointment for update;
 if not found then raise exception 'Randevu bulunamadı'; end if;
 v_role:=public.nv_role(a.salon_id);
 if v_role is null then raise exception 'Yetki yok' using errcode='42501'; end if;
 if not (
   (a.status='booked' and p_status in ('arrived','cancelled','noshow') and v_role in ('owner','reception'))
   or (a.status='arrived' and p_status='active' and
      (v_role in ('owner','reception') or (v_role='barber' and a.barber_id=auth.uid())))
   or (a.status='active' and p_status='finished' and
      (v_role in ('owner','reception') or (v_role='barber' and a.barber_id=auth.uid())))
   or (a.status='arrived' and p_status='cancelled' and v_role in ('owner','reception'))
 ) then raise exception 'Bu durum geçişi için yetki yok' using errcode='42501'; end if;
 if p_status='cancelled' and (p_reason is null or length(trim(p_reason))<2) then
   raise exception 'İptal nedeni gerekli'; end if;
 update public.nv_appointments set
   status=p_status, cancelled_reason=case when p_status='cancelled' then left(trim(p_reason),500)
     else cancelled_reason end, updated_at=now()
 where id=p_appointment;
 insert into public.nv_events(salon_id,appointment_id,actor_id,action,details)
 values(a.salon_id,a.id,auth.uid(),'status_changed',
   jsonb_build_object('from',a.status,'to',p_status));
end;
$$;

revoke all on function public.nv_create_appointment(uuid,uuid,uuid,smallint,text,numeric,timestamptz,timestamptz) from public,anon;
revoke all on function public.nv_set_appointment_status(uuid,text,text) from public,anon;
grant execute on function public.nv_create_appointment(uuid,uuid,uuid,smallint,text,numeric,timestamptz,timestamptz) to authenticated;
grant execute on function public.nv_set_appointment_status(uuid,text,text) to authenticated;
commit;
