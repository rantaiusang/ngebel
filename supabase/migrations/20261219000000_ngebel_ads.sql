-- =====================================================================
-- NGEBEL ADS & DIREKTORI USAHA  (migrasi aditif, tidak mengubah tabel lama)
-- Bergantung pada: auth.users dan public.ngebelusers (kolom id, role).
-- Admin = ngebelusers.role = 'admin' (sama dengan login.html yang sudah ada).
-- Jalankan di Supabase SQL Editor atau `supabase db push`.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- Helper ----------
create or replace function public.is_ngebel_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ngebelusers u where u.id = auth.uid() and u.role = 'admin');
$$;

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- Tabel ----------
create table if not exists public.business_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 3 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  category text not null check (category in ('penginapan','restoran','kuliner','kafe-warung','oleh-oleh','produk-umkm','jasa-wisata','aktivitas-wisata')),
  description text check (char_length(description) <= 2000),
  address text, latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  whatsapp text check (whatsapp is null or whatsapp ~ '^[0-9]{8,15}$'),
  website_url text check (website_url is null or website_url ~* '^https?://'),
  instagram_url text check (instagram_url is null or instagram_url ~* '^https?://'),
  cover_url text, gallery_urls text[] not null default '{}',
  status text not null default 'draft' check (status in ('draft','pending','published','suspended')),
  is_verified boolean not null default false, verified_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists business_owner_idx on public.business_profiles(owner_id);
create index if not exists business_pub_idx on public.business_profiles(status, category);

create table if not exists public.ad_packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, name text not null,
  price_idr integer not null check (price_idr >= 0),
  duration_days integer not null default 30 check (duration_days > 0),
  priority integer not null default 1,           -- makin besar makin diutamakan
  features text[] not null default '{}',
  is_active boolean not null default true, created_at timestamptz not null default now()
);

create table if not exists public.ad_slots (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, name text not null,
  max_items integer not null default 3 check (max_items > 0),   -- kapasitas slot
  is_active boolean not null default true
);

create table if not exists public.ad_campaigns (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.business_profiles(id) on delete cascade,
  package_id uuid not null references public.ad_packages(id),
  slot_id uuid not null references public.ad_slots(id),
  title text not null check (char_length(title) between 3 and 80),
  tagline text check (char_length(tagline) <= 160),
  image_url text not null,
  target_url text check (target_url is null or target_url ~* '^https?://'),
  status text not null default 'draft' check (status in
    ('draft','pending_review','approved','awaiting_payment','active','rejected','paused','expired')),
  admin_note text, starts_on date, ends_on date,
  renewed_from uuid references public.ad_campaigns(id),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index if not exists campaign_biz_idx on public.ad_campaigns(business_id);
create index if not exists campaign_live_idx on public.ad_campaigns(status, slot_id, ends_on);

create table if not exists public.ad_payments (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  amount_idr integer not null check (amount_idr >= 0),
  status text not null default 'pending' check (status in ('pending','paid','failed','refunded')),
  method text not null default 'manual_transfer',
  provider text, provider_ref text,
  proof_url text, paid_at timestamptz, confirmed_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create index if not exists payment_campaign_idx on public.ad_payments(campaign_id);

create table if not exists public.ad_daily_stats (
  campaign_id uuid not null references public.ad_campaigns(id) on delete cascade,
  day date not null default current_date,
  impressions integer not null default 0, clicks integer not null default 0,
  primary key (campaign_id, day)
);

drop trigger if exists t_biz_touch on public.business_profiles;
create trigger t_biz_touch before update on public.business_profiles for each row execute function public.touch_updated_at();
drop trigger if exists t_camp_touch on public.ad_campaigns;
create trigger t_camp_touch before update on public.ad_campaigns for each row execute function public.touch_updated_at();

-- ---------- Guard: pemilik tidak bisa menaikkan status / verifikasi sendiri ----------
create or replace function public.guard_business_write() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_ngebel_admin() or auth.uid() is null or current_setting('ngebel.internal', true) = '1' then return new; end if;
  if tg_op = 'INSERT' then
    new.is_verified := false; new.verified_at := null;
    if new.status not in ('draft','pending') then new.status := 'draft'; end if;
  else
    new.owner_id := old.owner_id; new.is_verified := old.is_verified; new.verified_at := old.verified_at;
    if new.status is distinct from old.status and not
       ((old.status in ('draft','pending') and new.status in ('draft','pending'))
        or (old.status = 'published' and new.status = 'pending')) then
      new.status := old.status;
    end if;
    if old.status = 'suspended' then new.status := 'suspended'; end if;
  end if;
  return new;
end $$;
drop trigger if exists t_biz_guard on public.business_profiles;
create trigger t_biz_guard before insert or update on public.business_profiles for each row execute function public.guard_business_write();

create or replace function public.guard_campaign_write() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_ngebel_admin() or auth.uid() is null or current_setting('ngebel.internal', true) = '1' then return new; end if;
  if tg_op = 'INSERT' then
    new.status := case when new.status = 'pending_review' then 'pending_review' else 'draft' end;
    new.starts_on := null; new.ends_on := null; new.admin_note := null; new.renewed_from := null;
  else
    -- pemilik hanya boleh mengedit konten saat draft/rejected dan mengajukan review
    if old.status in ('draft','rejected') then
      if new.status not in ('draft','pending_review') then new.status := old.status; end if;
    elsif old.status = 'pending_review' and new.status = 'draft' then null;  -- tarik pengajuan
    else
      new.status := old.status; new.package_id := old.package_id; new.slot_id := old.slot_id;
      new.title := old.title; new.tagline := old.tagline; new.image_url := old.image_url; new.target_url := old.target_url;
    end if;
    new.starts_on := old.starts_on; new.ends_on := old.ends_on; new.admin_note := old.admin_note;
    new.business_id := old.business_id; new.renewed_from := old.renewed_from;
  end if;
  return new;
end $$;
drop trigger if exists t_camp_guard on public.ad_campaigns;
create trigger t_camp_guard before insert or update on public.ad_campaigns for each row execute function public.guard_campaign_write();

-- ---------- RLS ----------
alter table public.business_profiles enable row level security;
alter table public.ad_packages enable row level security;
alter table public.ad_slots enable row level security;
alter table public.ad_campaigns enable row level security;
alter table public.ad_payments enable row level security;
alter table public.ad_daily_stats enable row level security;

create policy biz_public_read on public.business_profiles for select using (status = 'published');
create policy biz_owner_all on public.business_profiles for select to authenticated using (owner_id = auth.uid());
create policy biz_owner_insert on public.business_profiles for insert to authenticated with check (owner_id = auth.uid());
create policy biz_owner_update on public.business_profiles for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy biz_admin_all on public.business_profiles for all to authenticated using (public.is_ngebel_admin()) with check (public.is_ngebel_admin());

create policy pkg_read on public.ad_packages for select using (is_active or public.is_ngebel_admin());
create policy pkg_admin on public.ad_packages for all to authenticated using (public.is_ngebel_admin()) with check (public.is_ngebel_admin());
create policy slot_read on public.ad_slots for select using (is_active or public.is_ngebel_admin());
create policy slot_admin on public.ad_slots for all to authenticated using (public.is_ngebel_admin()) with check (public.is_ngebel_admin());

create policy camp_owner_read on public.ad_campaigns for select to authenticated
  using (exists (select 1 from public.business_profiles b where b.id = business_id and b.owner_id = auth.uid()));
create policy camp_owner_insert on public.ad_campaigns for insert to authenticated
  with check (exists (select 1 from public.business_profiles b where b.id = business_id and b.owner_id = auth.uid() and b.status = 'published')
              and exists (select 1 from public.ad_packages p where p.id = package_id and p.is_active)
              and exists (select 1 from public.ad_slots s where s.id = slot_id and s.is_active));
create policy camp_owner_update on public.ad_campaigns for update to authenticated
  using (exists (select 1 from public.business_profiles b where b.id = business_id and b.owner_id = auth.uid()));
create policy camp_admin on public.ad_campaigns for all to authenticated using (public.is_ngebel_admin()) with check (public.is_ngebel_admin());

create policy pay_owner_read on public.ad_payments for select to authenticated
  using (exists (select 1 from public.ad_campaigns c join public.business_profiles b on b.id = c.business_id where c.id = campaign_id and b.owner_id = auth.uid()));
create policy pay_admin on public.ad_payments for all to authenticated using (public.is_ngebel_admin()) with check (public.is_ngebel_admin());
-- Tidak ada policy INSERT/UPDATE untuk pemilik: pembayaran hanya lewat RPC di bawah.

create policy stats_owner_read on public.ad_daily_stats for select to authenticated
  using (exists (select 1 from public.ad_campaigns c join public.business_profiles b on b.id = c.business_id where c.id = campaign_id and b.owner_id = auth.uid()));
create policy stats_admin_read on public.ad_daily_stats for select to authenticated using (public.is_ngebel_admin());

-- ---------- RPC publik ----------
create or replace function public.get_active_ads(p_slot text, p_category text default null, p_limit int default 6)
returns table (campaign_id uuid, title text, tagline text, image_url text, target_url text,
               business_id uuid, business_name text, business_slug text, category text, is_verified boolean, package_code text)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, c.tagline, c.image_url, c.target_url, b.id, b.name, b.slug, b.category, b.is_verified, p.code
  from ad_campaigns c
  join ad_slots s on s.id = c.slot_id and s.is_active and s.code = p_slot
  join ad_packages p on p.id = c.package_id
  join business_profiles b on b.id = c.business_id and b.status = 'published'
  where c.status = 'active' and current_date between c.starts_on and c.ends_on
    and (p_category is null or b.category = p_category)
  order by p.priority desc, random()
  limit least(greatest(p_limit,1), s.max_items)
$$;

create or replace function public.track_ad_event(p_campaign uuid, p_type text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_type not in ('impression','click') then raise exception 'tipe tidak valid'; end if;
  if not exists (select 1 from ad_campaigns where id = p_campaign and status = 'active' and current_date between starts_on and ends_on) then return; end if;
  insert into ad_daily_stats (campaign_id, day, impressions, clicks)
  values (p_campaign, current_date, (p_type='impression')::int, (p_type='click')::int)
  on conflict (campaign_id, day) do update
    set impressions = ad_daily_stats.impressions + excluded.impressions, clicks = ad_daily_stats.clicks + excluded.clicks;
end $$;

-- ---------- RPC pemilik ----------
create or replace function public.create_payment_for_campaign(p_campaign uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_amount int; v_id uuid;
begin
  select p.price_idr into v_amount from ad_campaigns c join business_profiles b on b.id=c.business_id
    join ad_packages p on p.id=c.package_id
    where c.id=p_campaign and b.owner_id=auth.uid() and c.status in ('approved','awaiting_payment');
  if v_amount is null then raise exception 'Kampanye belum disetujui atau bukan milik Anda'; end if;
  select id into v_id from ad_payments where campaign_id=p_campaign and status='pending' limit 1;
  if v_id is null then
    insert into ad_payments(campaign_id, amount_idr) values (p_campaign, v_amount) returning id into v_id;
  end if;
  perform set_config('ngebel.internal','1',true);   -- hanya berlaku di transaksi ini
  update ad_campaigns set status='awaiting_payment' where id=p_campaign;
  perform set_config('ngebel.internal','',true);
  return v_id;
end $$;

create or replace function public.submit_payment_proof(p_payment uuid, p_proof_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update ad_payments set proof_url = p_proof_url
  where id = p_payment and status = 'pending' and exists (
    select 1 from ad_campaigns c join business_profiles b on b.id=c.business_id where c.id=campaign_id and b.owner_id=auth.uid());
  if not found then raise exception 'Pembayaran tidak ditemukan'; end if;
end $$;

create or replace function public.renew_campaign(p_campaign uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r ad_campaigns; v_new uuid;
begin
  select c.* into r from ad_campaigns c join business_profiles b on b.id=c.business_id
    where c.id=p_campaign and b.owner_id=auth.uid() and b.status='published' and c.status in ('active','expired');
  if r.id is null then raise exception 'Kampanye tidak dapat diperpanjang'; end if;
  perform set_config('ngebel.internal','1',true);
  insert into ad_campaigns(business_id,package_id,slot_id,title,tagline,image_url,target_url,status,renewed_from)
  values (r.business_id,r.package_id,r.slot_id,r.title,r.tagline,r.image_url,r.target_url,'approved',r.id) returning id into v_new;
  perform set_config('ngebel.internal','',true);
  return v_new;
end $$;

-- ---------- RPC admin / aktivasi ----------
create or replace function public._activate_paid_campaign(p_payment uuid, p_by uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_camp ad_campaigns; v_days int; v_cap int; v_used int; v_start date;
begin
  select c.* into v_camp from ad_campaigns c join ad_payments y on y.campaign_id=c.id where y.id=p_payment;
  if v_camp.id is null then raise exception 'Pembayaran tidak ditemukan'; end if;
  select duration_days into v_days from ad_packages where id=v_camp.package_id;
  select max_items into v_cap from ad_slots where id=v_camp.slot_id;
  select count(*) into v_used from ad_campaigns where slot_id=v_camp.slot_id and status='active' and ends_on >= current_date and id <> v_camp.id;
  if v_used >= v_cap then raise exception 'Slot penuh (% dari % terisi). Pindahkan slot atau tunggu kampanye lain berakhir.', v_used, v_cap; end if;
  v_start := current_date;
  update ad_payments set status='paid', paid_at=now(), confirmed_by=p_by where id=p_payment;
  update ad_campaigns set status='active', starts_on=v_start, ends_on=v_start + v_days - 1 where id=v_camp.id;
end $$;
revoke all on function public._activate_paid_campaign(uuid,uuid) from public, anon, authenticated;
-- Edge Function / webhook gateway memakai service_role untuk memanggil fungsi ini.

create or replace function public.admin_confirm_payment(p_payment uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_ngebel_admin() then raise exception 'Akses ditolak'; end if;
  perform public._activate_paid_campaign(p_payment, auth.uid());
end $$;

create or replace function public.admin_review_campaign(p_campaign uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_ngebel_admin() then raise exception 'Akses ditolak'; end if;
  update ad_campaigns set status = case when p_approve then 'approved' else 'rejected' end, admin_note = p_note
  where id = p_campaign and status = 'pending_review';
  if not found then raise exception 'Kampanye tidak dalam status review'; end if;
end $$;

create or replace function public.expire_campaigns() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update ad_campaigns set status='expired' where status='active' and ends_on < current_date;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.expire_campaigns() from public, anon, authenticated;
-- Jadwalkan harian bila pg_cron aktif:
--   select cron.schedule('ngebel-expire-ads','5 0 * * *','select public.expire_campaigns()');

grant execute on function public.get_active_ads(text,text,int) to anon, authenticated;
grant execute on function public.track_ad_event(uuid,text) to anon, authenticated;
grant execute on function public.create_payment_for_campaign(uuid) to authenticated;
grant execute on function public.submit_payment_proof(uuid,text) to authenticated;
grant execute on function public.renew_campaign(uuid) to authenticated;
grant execute on function public.admin_confirm_payment(uuid) to authenticated;
grant execute on function public.admin_review_campaign(uuid,boolean,text) to authenticated;

-- ---------- Storage (bucket baru, bucket 'images' lama tidak disentuh) ----------
insert into storage.buckets (id, name, public) values ('business-media','business-media', true) on conflict (id) do nothing;
create policy bm_read on storage.objects for select using (bucket_id = 'business-media');
create policy bm_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'business-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy bm_update on storage.objects for update to authenticated
  using (bucket_id = 'business-media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy bm_delete on storage.objects for delete to authenticated
  using (bucket_id = 'business-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- Konfigurasi awal (bukan data dummy; harga dapat diubah admin) ----------
insert into public.ad_packages (code,name,price_idr,duration_days,priority,features) values
  ('starter','Starter',100000,30,1,'{"Tampil di direktori usaha","Label Promosi"}'),
  ('featured','Featured',250000,30,2,'{"Tampil di direktori dan halaman kategori","Prioritas lebih tinggi"}'),
  ('premium','Premium',500000,30,3,'{"Tampil di beranda","Prioritas tertinggi pada slot"}')
on conflict (code) do nothing;
insert into public.ad_slots (code,name,max_items) values
  ('home_featured','Beranda — Promosi Pilihan',3),
  ('category_top','Halaman kategori',3),
  ('directory_top','Direktori usaha',4),
  ('destination','Halaman destinasi',2)
on conflict (code) do nothing;
