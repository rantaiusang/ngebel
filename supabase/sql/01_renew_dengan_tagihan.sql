-- Jalankan manual SETELAH memeriksa hasil 00. Tidak mengubah tabel, RLS, trigger, atau RPC lama.
-- Rollback: drop function public.renew_campaign_with_payment(uuid,text);
begin;
-- Batal bila kolom yang dipakai tidak ada di database ini.
do $chk$
declare r text;
begin
  foreach r in array array['business_profiles.id','business_profiles.owner_id','business_profiles.status',
    'ad_campaigns.title','ad_campaigns.description','ad_campaigns.image_url','ad_campaigns.target_url','ad_packages.price','ad_slots.is_active'] loop
    if not exists (select 1 from information_schema.columns where table_schema = 'public'
        and table_name = split_part(r,'.',1) and column_name = split_part(r,'.',2)) then
      raise exception 'Kolom public.% tidak ditemukan; sesuaikan SQL sebelum dipasang', r;
    end if;
  end loop;
end $chk$;
create or replace function public.renew_campaign_with_payment(p_campaign uuid, p_payment_method text default 'manual')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_old public.ad_campaigns%rowtype;
  v_pkg public.ad_packages%rowtype;
  v_new public.ad_campaigns%rowtype;
  v_rows integer;
begin
  if auth.uid() is null then raise exception 'Silakan masuk terlebih dahulu'; end if;
  if p_payment_method is null or p_payment_method not in ('manual','gateway') then
    raise exception 'Metode pembayaran tidak valid';
  end if;
  select c.* into v_old from public.ad_campaigns c
    join public.business_profiles b on b.id = c.business_id
    where c.id = p_campaign and b.owner_id = auth.uid() and b.status = 'published'
    for update of c;  -- kunci: klik ganda diproses berurutan
  if not found then raise exception 'Kampanye tidak ditemukan atau bukan milik Anda'; end if;
  if v_old.status not in ('active','expired') then raise exception 'Kampanye ini belum dapat diperpanjang'; end if;

  select k.* into v_pkg from public.ad_packages k where k.id = v_old.package_id and k.is_active;
  if not found or v_pkg.price is null or v_pkg.price < 0 or coalesce(v_pkg.duration_days,0) <= 0 then
    raise exception 'Paket iklan tidak tersedia atau tidak aktif';
  end if;
  if not exists (select 1 from public.ad_slots s where s.id = v_old.slot_id and s.is_active) then
    raise exception 'Slot iklan tidak tersedia';
  end if;
  if exists (select 1 from public.ad_campaigns n where n.id <> v_old.id and n.business_id = v_old.business_id
      and n.package_id = v_old.package_id and n.slot_id = v_old.slot_id and n.title = v_old.title
      and n.status in ('pending_review','approved','awaiting_payment')) then
    raise exception 'Perpanjangan sebelumnya masih diproses';
  end if;

  insert into public.ad_campaigns (business_id, package_id, slot_id, title, description, image_url, target_url, status)
  values (v_old.business_id, v_pkg.id, v_old.slot_id, v_old.title, v_old.description, v_old.image_url, v_old.target_url, 'pending_review')
  returning * into v_new;
  -- Bila trigger mengubah hasilnya, batalkan seluruh transaksi.
  if v_new.id is null or v_new.status <> 'pending_review' or v_new.start_date is not null or v_new.end_date is not null then
    raise exception 'Kampanye perpanjangan tidak tersimpan dengan benar';
  end if;

  insert into public.ad_payments (campaign_id, amount, payment_method, status)
  values (v_new.id, v_pkg.price, p_payment_method, 'pending');
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then raise exception 'Tagihan gagal dibuat'; end if;
  return v_new.id;
end $$;
revoke all on function public.renew_campaign_with_payment(uuid,text) from public, anon;
grant execute on function public.renew_campaign_with_payment(uuid,text) to authenticated;
commit;
