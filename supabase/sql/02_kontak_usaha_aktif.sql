-- TIDAK dijalankan otomatis. Periksa dulu nama kolom di skema aktif, lalu jalankan manual di SQL Editor.
-- TAHAP 1: kontak hanya dikembalikan bila usaha published DAN ada kampanye active + paid + dalam periode.
create or replace function public.get_business_contact(p_business_id uuid)
returns table (phone text, whatsapp text, address text, google_maps_url text)
language sql stable security definer set search_path = ''
as $$
  select b.phone::text, b.whatsapp::text, b.address::text, b.google_maps_url::text
  from public.business_profiles b
  where b.id = p_business_id and b.status = 'published'
    and exists (
      select 1 from public.ad_campaigns c
      join public.ad_payments p on p.campaign_id = c.id and p.status = 'paid'
      where c.business_id = b.id and c.status = 'active'
        and c.start_date::date <= (now() at time zone 'Asia/Jakarta')::date
        and c.end_date::date   >= (now() at time zone 'Asia/Jakarta')::date
    );
$$;
revoke all on function public.get_business_contact(uuid) from public;
grant execute on function public.get_business_contact(uuid) to anon, authenticated;

-- TAHAP 2 (RANCANGAN, jangan jalankan sebelum disiapkan): menutup akses langsung ke tabel.
-- Selama policy publik masih ada, kolom kontak tetap bisa dibaca lewat API.
--   a. Buat view public.business_public berisi hanya: id,business_name,slug,category,description,
--      image_url,is_verified,status,created_at (where status = 'published').
--   b. Arahkan query publik (bisnis-detail, bisnis, index, promosi, ngebel.js) ke view itu.
--      promosi.html juga memakai address/whatsapp: ganti dengan get_business_contact.
--   c. Hapus policy select publik (cek nama aslinya di pg_policies). Policy pemilik dan admin tetap.
