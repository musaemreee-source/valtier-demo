-- NEVISTA | 002 | Resepsiyon randevu taşıma + güvenli demo tahsilat akışı
-- ÖNEMLİ: Bu ödeme tablosu gerçek POS/banka işlemi yapmaz, yalnızca kayıt tutar.
-- Çalıştırılmadan önce 001_salon_core.sql kurulmuş olmalıdır.
begin;

-- Bir randevu için tek aktif ödeme kaydı; tam iade aynı satırda tutulur.
create table if not exists public.nv_payment_records (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid not null references public.nv_salons(id) on delete cascade,
  appointment_id uuid not null unique references public.nv_appointments(id) on delete restrict,
  method text not null check (method in ('cash','card','bank')),
  listed_price numeric(12,2) not null check (listed_price >= 0),
  discount numeric(12,2) not null check (discount >= 0),
  amount numeric(12,2) not null check (amount > 0),
  received_by uuid not null references auth.users(id),
  received_at timestamptz not null default now(),
  refunded_at timestamptz,
  refunded_by uuid references auth.users(id),
  refund_reason text check (length(refund_reason) <= 500),
  check (amount=listed_price-discount and discount<=listed_price),
  check ((refunded_at is null and refunded_by is null and refund_reason is null)
      or (refunded_at is not null and refunded_by is not null and refund_reason is not null)),
  unique(id,salon_id)
);
create index if not exists nv_payments_salon_received_ix
  on public.nv_payment_records(salon_id,received_at desc);

alter table public.nv_payment_records enable row level security;
create policy "cashiers owners read salon payments" on public.nv_payment_records
  for select to authenticated
  using (public.nv_role(salon_id) in ('owner','cashier'));

revoke all on public.nv_payment_records from public,anon,authenticated;
grant select on public.nv_payment_records to authenticated;

-- Randevunun tarihi veya atanmış ustası değiştirilirken salon ve usta yeniden doğrulanır.
-- Çakışmaları database EXCLUDE kuralları engeller: yarış durumunda da iki kayıt oluşamaz.
create or replace function public.nv_reschedule_appointment(
  p_appointment uuid,
  p_new_barber uuid,
  p_new_chair smallint,
  p_new_start timestamptz,
  p_new_end timestamptz
) returns void language plpgsql security definer set search_path = ''
as $$
declare
  a public.nv_appointments%rowtype;
  s public.nv_salons%rowtype;
  local_start timestamp;
  local_end timestamp;
begin
  select * into a from public.nv_appointments where id=p_appointment for update;
  if not found then raise exception 'Randevu bulunamadı'; end if;
  if public.nv_role(a.salon_id) not in ('owner','reception')
    or public.nv_role(a.salon_id) is null then
    raise exception 'Randevu düzenleme yetkiniz yok' using errcode='42501';
  end if;
  if a.status not in ('booked','arrived') then
    raise exception 'Bu aşamadaki randevu taşınamaz';
  end if;
  select * into s from public.nv_salons where id=a.salon_id;
  if p_new_chair is null or p_new_chair < 1 or p_new_chair > s.chair_count then
    raise exception 'Koltuk geçersiz';
  end if;
  if p_new_start is null or p_new_end is null
    or p_new_start <= now() or p_new_end <= p_new_start
    or p_new_end > p_new_start+interval '8 hours' then
    raise exception 'Yeni tarih veya süre geçersiz';
  end if;
  local_start:=p_new_start at time zone s.timezone;
  local_end:=p_new_end at time zone s.timezone;
  if local_start::date<>local_end::date
    or local_start::time<s.open_time
    or local_end::time>s.close_time then
    raise exception 'Salon çalışma saatleri dışında';
  end if;
  if not exists (
    select 1 from public.nv_memberships m where m.salon_id=a.salon_id
    and m.user_id=p_new_barber and m.role='barber' and m.is_active
  ) then raise exception 'Seçilen usta aktif değil'; end if;

  update public.nv_appointments
    set barber_id=p_new_barber,chair_no=p_new_chair,
        starts_at=p_new_start,ends_at=p_new_end,updated_at=now()
    where id=p_appointment;

  insert into public.nv_events(salon_id,appointment_id,actor_id,action,details)
  values(a.salon_id,a.id,auth.uid(),'rescheduled',
    jsonb_build_object(
      'old_start',a.starts_at,'new_start',p_new_start,
      'old_chair',a.chair_no,'new_chair',p_new_chair,
      'old_barber',a.barber_id,'new_barber',p_new_barber
    ));
end;
$$;

-- Ödeme SADECE bitmiş işleme kaydedilebilir; sadece işletme sahibi/kasa.
-- POS'tan para çekmez, işlemciye talimat göndermez, mali belge kesmez.
create or replace function public.nv_record_payment(
  p_appointment uuid,
  p_method text,
  p_discount numeric default 0
) returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  a public.nv_appointments%rowtype;
  new_id uuid;
  final_amount numeric(12,2);
begin
  select * into a from public.nv_appointments where id=p_appointment for update;
  if not found then raise exception 'Randevu bulunamadı'; end if;
  if public.nv_role(a.salon_id) not in ('owner','cashier')
    or public.nv_role(a.salon_id) is null then
    raise exception 'Tahsilat kaydetme yetkiniz yok' using errcode='42501';
  end if;
  if a.status <> 'finished' then
    raise exception 'Yalnızca bitmiş işleme tahsilat kaydedilir';
  end if;
  if p_method is null or p_method not in ('cash','card','bank') then
    raise exception 'Ödeme yöntemi geçersiz';
  end if;
  if p_discount is null or p_discount < 0 or p_discount >= a.planned_price
    or scale(p_discount)>2 then
    raise exception 'İndirim geçersiz (tamamı ücretsiz işlem ayrı bir akıştır)';
  end if;
  final_amount:=a.planned_price-p_discount;
  if final_amount<=0 then raise exception 'Pozitif tahsilat gereklidir'; end if;

  insert into public.nv_payment_records(
    salon_id,appointment_id,method,listed_price,discount,amount,received_by
  ) values(
    a.salon_id,a.id,p_method,a.planned_price,p_discount,final_amount,auth.uid()
  ) returning id into new_id;
  update public.nv_appointments
    set status='paid',updated_at=now()
    where id=a.id;
  insert into public.nv_events(salon_id,appointment_id,actor_id,action,details)
    values(a.salon_id,a.id,auth.uid(),'payment_recorded',
      jsonb_build_object('payment_id',new_id,'method',p_method,'amount',final_amount));
  return new_id;
end;
$$;

-- Tam iade: yalnızca zaten tahsil edilmiş işleme; ikinci iadeyi reddeder.
create or replace function public.nv_refund_payment(
  p_appointment uuid,p_reason text
) returns void language plpgsql security definer set search_path = ''
as $$
declare
  a public.nv_appointments%rowtype;
  pay public.nv_payment_records%rowtype;
begin
  select * into a from public.nv_appointments where id=p_appointment for update;
  if not found then raise exception 'Randevu bulunamadı'; end if;
  if public.nv_role(a.salon_id) not in ('owner','cashier')
    or public.nv_role(a.salon_id) is null then
    raise exception 'İade kaydetme yetkiniz yok' using errcode='42501';
  end if;
  if a.status<>'paid' then raise exception 'Tahsil edilmiş işlem bulunamadı'; end if;
  if p_reason is null or char_length(trim(p_reason))<2 or char_length(p_reason)>500 then
    raise exception 'İade nedeni 2–500 karakter olmalı';
  end if;

  select * into pay from public.nv_payment_records
    where appointment_id=a.id and salon_id=a.salon_id
    for update;
  if not found or pay.refunded_at is not null then
    raise exception 'İade kaydı geçersiz veya daha önce yapılmış';
  end if;
  update public.nv_payment_records
    set refunded_at=now(),refunded_by=auth.uid(),refund_reason=trim(p_reason)
    where id=pay.id;
  update public.nv_appointments set status='refunded',updated_at=now()
    where id=a.id;
  insert into public.nv_events(salon_id,appointment_id,actor_id,action,details)
    values(a.salon_id,a.id,auth.uid(),'payment_refunded',
      jsonb_build_object('payment_id',pay.id,'amount',pay.amount));
end;
$$;

-- PostgreSQL fonksiyonlarinda PUBLIC varsayilan EXECUTE yetkisi olabilir.
-- Yetkiyi yalnızca oturum açmış kullanıcılara verin; RPC içinde rol de doğrulanır.
revoke all on function public.nv_reschedule_appointment(uuid,uuid,smallint,timestamptz,timestamptz) from public,anon;
revoke all on function public.nv_record_payment(uuid,text,numeric) from public,anon;
revoke all on function public.nv_refund_payment(uuid,text) from public,anon;
grant execute on function public.nv_reschedule_appointment(uuid,uuid,smallint,timestamptz,timestamptz) to authenticated;
grant execute on function public.nv_record_payment(uuid,text,numeric) to authenticated;
grant execute on function public.nv_refund_payment(uuid,text) to authenticated;

commit;
