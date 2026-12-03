-- NEVISTA 005 · Randevu ve onayli hizmet katalogu icin Supabase Realtime
-- Sadece 001-004 sonrasi TEST projesinde calistirin.
-- Realtime veri yetkisi: asagidaki tablolarda RLS politikalarina dayanir.
-- NOT: Bu migration yayini etkinlestirir, istemci hesaplarini veya sunucuyu kurmaz.
begin;

do $$
declare existing_publication boolean;
begin
  select exists(select 1 from pg_publication where pubname='supabase_realtime')
    into existing_publication;
  if not existing_publication then
    raise exception 'supabase_realtime publication yok. Bu migration yalniz Supabase test ortaminda uygulanabilir.';
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='nv_appointments'
  ) then
    alter publication supabase_realtime add table public.nv_appointments;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname='supabase_realtime' and schemaname='public' and tablename='nv_services'
  ) then
    alter publication supabase_realtime add table public.nv_services;
  end if;
end
$$;

-- UPDATE bildirimleri yeni satirin alanlarini tasir; gereksiz onceki satir verisi
-- yayilmasin diye REPLICA IDENTITY FULL bilerek kullanilmiyor.
-- Yetkili istemci gelisen olayi yalnizca "yeniden oku" tetigi olarak kullanir.
commit;
