-- Jalankan manual di SQL Editor. Sebelumnya simpan hasil query ini untuk rollback:
-- select pg_get_functiondef('public.get_business_contact(uuid)'::regprocedure);
begin;
-- 1) Kontak terbuka bila kampanye active+paid (aturan lama) ATAU usaha VIP aktif (aturan tanggal WIB milik RPC VIP).
create or replace function public.get_business_contact(p_business_id uuid)
returns table (phone text, whatsapp text, address text, google_maps_url text)
language sql stable security definer set search_path = public, pg_temp
as $$
  select b.phone::text, b.whatsapp::text, b.address::text, b.google_maps_url::text
  from public.business_profiles b
  where b.id = p_business_id and b.status = 'published'
    and (exists (
      select 1 from public.ad_campaigns c
      join public.ad_payments p on p.campaign_id = c.id and p.status = 'paid'
      where c.business_id = b.id and c.status = 'active'
        and c.start_date::date <= (now() at time zone 'Asia/Jakarta')::date
        and c.end_date::date   >= (now() at time zone 'Asia/Jakarta')::date)
    or exists (select 1 from public.get_active_business_vip() v where to_jsonb(v)->>'slug' = b.slug));
$$;
-- 2) Paket menentukan lokasi; berlaku juga untuk request langsung. Data lama tidak diubah.
create or replace function public.cek_lokasi_paket_iklan() returns trigger
language plpgsql security definer set search_path = public, pg_temp
as $$
declare paket text; lokasi jsonb;
begin
  select name into paket from public.ad_packages where id = new.package_id;
  select to_jsonb(s) into lokasi from public.ad_slots s where s.id = new.slot_id;
  if coalesce(lokasi->>'placement', lokasi->>'code', lokasi->>'name') is distinct from
     (case when paket ~* '\mvip\M' then 'home_featured' else 'directory_top' end) then
    raise exception 'Lokasi tayang tidak sesuai dengan paket iklan.' using errcode = 'check_violation';
  end if;
  return new;
end $$;
drop trigger if exists trg_cek_lokasi_paket on public.ad_campaigns;
create trigger trg_cek_lokasi_paket before insert or update of package_id, slot_id
  on public.ad_campaigns for each row execute function public.cek_lokasi_paket_iklan();
commit;
-- Rollback: drop trigger trg_cek_lokasi_paket on public.ad_campaigns;
--           drop function public.cek_lokasi_paket_iklan(); lalu jalankan definisi lama yang disimpan.
