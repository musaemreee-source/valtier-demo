-- NEVISTA / 003 — Resepsiyon için aktif ustaların güvenli listesi
-- Canlı sunucuda çalıştırılmadı. Önce 001 ve 002 uygulanmalıdır.
begin;

create or replace function public.nv_list_active_barbers(p_salon uuid)
returns table(user_id uuid, display_name text)
language sql stable security definer
set search_path = ''
as $$
  select m.user_id,m.display_name
  from public.nv_memberships m
  where m.salon_id=p_salon
    and m.role='barber'
    and m.is_active=true
    and public.nv_role(p_salon) in ('owner','reception')
  order by m.display_name, m.user_id;
$$;

revoke all on function public.nv_list_active_barbers(uuid) from public,anon;
grant execute on function public.nv_list_active_barbers(uuid) to authenticated;
commit;
