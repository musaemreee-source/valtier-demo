-- NEVISTA 006 | Owner-only staging health diagnostics (read-only)
-- Apply only after 001..005 on a test Supabase instance.
-- This returns structural signals, not a security certification or proof of working Realtime.
begin;

create or replace function public.nv_staging_health(p_salon uuid)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_salon public.nv_salons%rowtype;
  v_appointments_realtime boolean;
  v_services_realtime boolean;
  v_appointments_rls boolean;
  v_services_rls boolean;
  v_active_barbers integer;
  v_active_services integer;
begin
  -- Never return diagnostics about a salon to an unauthorised user.
  if public.nv_role(p_salon) is distinct from 'owner' then
    raise exception 'Only the salon owner can inspect staging health' using errcode = '42501';
  end if;

  select * into v_salon from public.nv_salons where id = p_salon;
  if not found then raise exception 'Salon not found'; end if;

  select exists(
    select 1 from pg_catalog.pg_publication_tables
    where pubname='supabase_realtime'
      and schemaname='public' and tablename='nv_appointments'
  ) into v_appointments_realtime;
  select exists(
    select 1 from pg_catalog.pg_publication_tables
    where pubname='supabase_realtime'
      and schemaname='public' and tablename='nv_services'
  ) into v_services_realtime;

  select c.relrowsecurity into v_appointments_rls
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
    where ns.nspname='public' and c.relname='nv_appointments';
  select c.relrowsecurity into v_services_rls
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
    where ns.nspname='public' and c.relname='nv_services';

  select count(*)::integer into v_active_barbers
    from public.nv_memberships
    where salon_id=p_salon and is_active=true and role='barber';
  select count(*)::integer into v_active_services
    from public.nv_services
    where salon_id=p_salon and active=true;

  return pg_catalog.jsonb_build_object(
    'diagnostic_version', 1,
    'observed_at', pg_catalog.clock_timestamp(),
    'salon_id', v_salon.id,
    'salon_name', v_salon.name,
    'chair_count', v_salon.chair_count,
    'active_barber_count', v_active_barbers,
    'active_service_count', v_active_services,
    'appointments_rls_enabled', coalesce(v_appointments_rls,false),
    'services_rls_enabled', coalesce(v_services_rls,false),
    'appointments_in_realtime_publication', v_appointments_realtime,
    'services_in_realtime_publication', v_services_realtime
  );
end;
$$;

revoke all on function public.nv_staging_health(uuid) from public,anon;
grant execute on function public.nv_staging_health(uuid) to authenticated;
commit;
