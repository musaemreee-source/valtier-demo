-- NEVISTA 009: Muhasebe cekirdegi / KURUŞ HASSASIYETLI çift tarafli yevmiye
-- Sunucu altyapisi. Gercek fatura, e-Defter, KDV ve vergi otomasyonu DEGILDIR.
-- Apply after 001..008. No existing local demo data is imported automatically.
begin;

create table if not exists public.nv_fin_accounts(
 id uuid primary key default gen_random_uuid(),
 salon_id uuid not null references public.nv_salons(id) on delete restrict,
 code text not null check(code ~ '^[0-9]{3,6}$'),
 name text not null check(length(trim(name)) between 3 and 120),
 family text not null check(family in
  ('asset','liability','revenue','contra-revenue','expense','clearing')),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 unique(salon_id,code)
);

create table if not exists public.nv_fin_entries(
 id uuid primary key default gen_random_uuid(),
 salon_id uuid not null references public.nv_salons(id) on delete restrict,
 entry_date date not null,
 description text not null check(length(trim(description)) between 3 and 240),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 reversal_of uuid,
 unique(salon_id,id),
 unique(reversal_of),
 foreign key(salon_id,reversal_of)
  references public.nv_fin_entries(salon_id,id) on delete restrict
);

create table if not exists public.nv_fin_lines(
 salon_id uuid not null,
 entry_id uuid not null,
 line_no smallint not null check(line_no between 1 and 40),
 account_code text not null,
 debit numeric(14,2) not null default 0,
 credit numeric(14,2) not null default 0,
 primary key(entry_id,line_no),
 foreign key(salon_id,entry_id)
  references public.nv_fin_entries(salon_id,id) on delete restrict,
 foreign key(salon_id,account_code)
  references public.nv_fin_accounts(salon_id,code) on delete restrict,
 check((debit>0 and credit=0) or (credit>0 and debit=0))
);
create index if not exists nv_fin_entries_salon_date
 on public.nv_fin_entries(salon_id,entry_date desc,created_at desc);
create index if not exists nv_fin_lines_account
 on public.nv_fin_lines(salon_id,account_code);

alter table public.nv_fin_accounts enable row level security;
alter table public.nv_fin_entries enable row level security;
alter table public.nv_fin_lines enable row level security;
create policy "owner reads chart" on public.nv_fin_accounts
 for select to authenticated using(public.nv_role(salon_id)='owner');
create policy "owner reads journal" on public.nv_fin_entries
 for select to authenticated using(public.nv_role(salon_id)='owner');
create policy "owner reads lines" on public.nv_fin_lines
 for select to authenticated using(public.nv_role(salon_id)='owner');
revoke all on public.nv_fin_accounts,public.nv_fin_entries,public.nv_fin_lines
 from public,anon,authenticated;
grant select on public.nv_fin_accounts,public.nv_fin_entries,public.nv_fin_lines
 to authenticated;

create or replace function public.nv_fin_seed_chart(p_salon uuid)
returns void language plpgsql security definer set search_path=''
as $$
begin
 if public.nv_role(p_salon) is distinct from 'owner' then
  raise exception 'Hesap planini sadece salon sahibi olusturabilir' using errcode='42501';
 end if;
 insert into public.nv_fin_accounts(salon_id,code,name,family)
 values
 (p_salon,'100','Kasa','asset'),
 (p_salon,'102','Bankalar','asset'),
 (p_salon,'108','Kart / POS Takas','asset'),
 (p_salon,'120','Alicilar','asset'),
 (p_salon,'320','Saticilar','liability'),
 (p_salon,'600','Hizmet / Satis Gelirleri','revenue'),
 (p_salon,'610','Satis Iadeleri','contra-revenue'),
 (p_salon,'770','Genel Yonetim Giderleri','expense'),
 (p_salon,'799','Kaynak Kontrol Hesabi','clearing')
 on conflict(salon_id,code) do nothing;
end;$$;

create or replace function public.nv_fin_post_entry(
 p_salon uuid,p_date date,p_description text,p_lines jsonb
) returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_n integer;
 v_matched integer;
 v_debit numeric;
 v_credit numeric;
 v_valid boolean;
 v_id uuid;
begin
 if public.nv_role(p_salon) is distinct from 'owner' then
  raise exception 'Yevmiye kaydi sadece salon sahibi icindir' using errcode='42501';
 end if;
 if p_date is null or p_date<'2020-01-01'::date or p_date>current_date+1
  or p_description is null or length(trim(p_description)) not between 3 and 240
  or p_lines is null or jsonb_typeof(p_lines)<>'array'
  or jsonb_array_length(p_lines) not between 2 and 40 then
   raise exception 'Fis tarihi, aciklamasi veya satir sayisi gecersiz' using errcode='23514';
 end if;
 select count(*)::integer,sum(coalesce(debit,0)),sum(coalesce(credit,0)),
   bool_and(
     code is not null
     and coalesce(debit,0)>=0 and coalesce(credit,0)>=0
     and coalesce(debit,0)<=1000000000 and coalesce(credit,0)<=1000000000
     and scale(coalesce(debit,0))<=2 and scale(coalesce(credit,0))<=2
     and (
      (coalesce(debit,0)>0 and coalesce(credit,0)=0)
      or (coalesce(credit,0)>0 and coalesce(debit,0)=0)
     )
   )
 into v_n,v_debit,v_credit,v_valid
 from pg_catalog.jsonb_to_recordset(p_lines)
   as x(code text,debit numeric,credit numeric);
 if v_valid is distinct from true or v_debit<=0 or v_debit<>v_credit then
  raise exception 'Fis borc ve alacak tutarlari esit ve pozitif olmali' using errcode='23514';
 end if;
 select count(*)::integer into v_matched
 from pg_catalog.jsonb_to_recordset(p_lines)
    as x(code text,debit numeric,credit numeric)
 join public.nv_fin_accounts a on a.salon_id=p_salon
    and a.code=x.code and a.active=true;
 if v_matched<>v_n then
  raise exception 'Hesap kodu bulunamadi veya pasif' using errcode='23514';
 end if;
 insert into public.nv_fin_entries(salon_id,entry_date,description,created_by)
 values(p_salon,p_date,trim(p_description),auth.uid()) returning id into v_id;
 insert into public.nv_fin_lines
 (salon_id,entry_id,line_no,account_code,debit,credit)
 select p_salon,v_id,x.seq::smallint,(x.obj->>'code')::text,
  coalesce((x.obj->>'debit')::numeric,0),
  coalesce((x.obj->>'credit')::numeric,0)
 from pg_catalog.jsonb_array_elements(p_lines) with ordinality as x(obj,seq);
 return v_id;
end;$$;

create or replace function public.nv_fin_reverse_entry(
 p_entry uuid,p_date date,p_reason text
) returns uuid language plpgsql security definer set search_path=''
as $$
declare
 v_original public.nv_fin_entries%rowtype;
 v_lines jsonb;
 v_new uuid;
begin
 select * into v_original from public.nv_fin_entries
  where id=p_entry for update;
 if not found then raise exception 'Yevmiye fisi bulunamadi'; end if;
 if public.nv_role(v_original.salon_id) is distinct from 'owner' then
   raise exception 'Ters fis olusturma yetkiniz yok' using errcode='42501';
 end if;
 if v_original.reversal_of is not null
  or exists(select 1 from public.nv_fin_entries where reversal_of=v_original.id)
  or p_reason is null or length(trim(p_reason)) not between 3 and 180 then
   raise exception 'Fis daha once terslenmis veya aciklama gecersiz'
   using errcode='23514';
 end if;
 select pg_catalog.jsonb_agg(
  pg_catalog.jsonb_build_object(
   'code',l.account_code,'debit',l.credit,'credit',l.debit)
  order by l.line_no
 ) into v_lines
 from public.nv_fin_lines l where l.entry_id=v_original.id;
 v_new:=public.nv_fin_post_entry(
   v_original.salon_id,p_date,'Ters fis: '||trim(p_reason),v_lines);
 update public.nv_fin_entries set reversal_of=v_original.id where id=v_new;
 return v_new;
end;$$;

create or replace function public.nv_fin_trial_balance(p_salon uuid)
returns table(
 account_code text,account_name text,debit_total numeric,
 credit_total numeric,debit_balance numeric,credit_balance numeric
) language plpgsql stable security definer set search_path=''
as $$
begin
 if public.nv_role(p_salon) is distinct from 'owner' then
  raise exception 'Mizan goruntuleme yetkiniz yok' using errcode='42501';
 end if;
 return query
 select a.code,a.name,
  coalesce(sum(l.debit),0)::numeric,
  coalesce(sum(l.credit),0)::numeric,
  greatest(coalesce(sum(l.debit-l.credit),0),0)::numeric,
  greatest(coalesce(sum(l.credit-l.debit),0),0)::numeric
 from public.nv_fin_accounts a
 left join public.nv_fin_lines l on l.salon_id=a.salon_id
  and l.account_code=a.code
 where a.salon_id=p_salon
 group by a.code,a.name
 order by a.code;
end;$$;

revoke all on function public.nv_fin_seed_chart(uuid) from public,anon;
revoke all on function public.nv_fin_post_entry(uuid,date,text,jsonb) from public,anon;
revoke all on function public.nv_fin_reverse_entry(uuid,date,text) from public,anon;
revoke all on function public.nv_fin_trial_balance(uuid) from public,anon;
grant execute on function public.nv_fin_seed_chart(uuid) to authenticated;
grant execute on function public.nv_fin_post_entry(uuid,date,text,jsonb) to authenticated;
grant execute on function public.nv_fin_reverse_entry(uuid,date,text) to authenticated;
grant execute on function public.nv_fin_trial_balance(uuid) to authenticated;
commit;