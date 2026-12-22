-- AUDIT READ-ONLY sistem iklan + profil NGEBEL.
-- Hanya SELECT. Jalankan di Supabase SQL Editor, lalu kirim hasilnya (tanpa data pribadi) agar sambungan kode bisa dipastikan.
-- Tujuan: memastikan hal-hal yang TIDAK dapat dipastikan dari repository (kode memakai tebakan adaptif untuk poin 1-3).

-- 1) Parameter + definisi RPC iklan (nama parameter admin_approve_ad_campaign & confirm_gateway_ad_payment, tipe kembalian submit_ad_campaign)
select p.proname,
       pg_get_function_identity_arguments(p.oid) as argumen,
       pg_get_function_result(p.oid)             as kembalian,
       p.prosecdef                               as security_definer,
       p.proconfig                               as config
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('submit_ad_campaign','admin_approve_ad_campaign','admin_review_campaign','confirm_gateway_ad_payment',
                    'get_active_ads','track_ad_event','is_master_admin','admin_review_business')
order by p.proname;

-- 2) Isi fungsi (untuk memeriksa syarat tayang get_active_ads dan perlindungan track_ad_event)
select p.proname, pg_get_functiondef(p.oid) as definisi
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('get_active_ads','track_ad_event','admin_approve_ad_campaign','confirm_gateway_ad_payment','submit_ad_campaign');

-- 3) Hak EXECUTE per peran (confirm_gateway_ad_payment harus HANYA service_role)
select p.proname, r.rolname as peran, has_function_privilege(r.rolname, p.oid, 'EXECUTE') as boleh_eksekusi
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
cross join (select rolname from pg_roles where rolname in ('anon','authenticated','service_role')) r
where n.nspname = 'public'
  and p.proname in ('submit_ad_campaign','admin_approve_ad_campaign','admin_review_campaign','confirm_gateway_ad_payment','get_active_ads','track_ad_event')
order by p.proname, r.rolname;

-- 4) Kolom tabel iklan dan profil (memastikan gateway_reference, payment_method, full_name_last_changed_at, dll.)
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in ('ad_campaigns','ad_payments','ad_packages','ad_slots','ad_daily_stats','business_profiles','profiles')
order by table_name, ordinal_position;

-- 5) Constraint: nilai status/payment_method yang diizinkan, unique gateway_reference
select conrelid::regclass as tabel, conname, pg_get_constraintdef(oid) as definisi
from pg_constraint
where conrelid in ('public.ad_campaigns'::regclass, 'public.ad_payments'::regclass, 'public.profiles'::regclass)
order by 1, 2;

-- 6) Kebijakan RLS pada tabel iklan, profil, usaha
select tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename in ('ad_campaigns','ad_payments','ad_packages','ad_slots','ad_daily_stats','business_profiles','profiles')
order by tablename, policyname;

-- 7) Trigger penguncian nama & updated_at pada profiles
select tgname, pg_get_triggerdef(oid) as definisi
from pg_trigger
where tgrelid = 'public.profiles'::regclass and not tgisinternal;

select p.proname, pg_get_functiondef(p.oid) as definisi
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('enforce_profile_name_cooldown');

-- 8) Bucket penyimpanan bukti pembayaran/foto iklan (nama bucket dipakai admin-iklan: payment-proofs)
select id, name, public from storage.buckets where id in ('payment-proofs','business-media');
