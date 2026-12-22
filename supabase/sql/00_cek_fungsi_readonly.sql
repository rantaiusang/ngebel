-- HANYA SELECT, satu hasil. Salin seluruh tabel hasilnya (periksa data pribadi sebelum dikirim).
with nama(n) as (values ('submit_ad_campaign'),('admin_approve_ad_campaign'),('admin_review_campaign'),
  ('confirm_gateway_ad_payment'),('submit_payment_proof'),('renew_campaign'),('renew_campaign_with_payment'),
  ('get_active_ads'),('get_active_business_vip')),
f as (select p.* from pg_catalog.pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in (select n from nama))
select '1 fungsi ada?' bagian, nama.n::text objek, case when f.oid is null then 'TIDAK ADA' else
  'argumen: ' || pg_get_function_arguments(f.oid) || ' | hasil: ' || pg_get_function_result(f.oid) end detail
from nama left join f on f.proname = nama.n
union all select '2 definisi', proname::text, pg_get_functiondef(oid) from f
union all select '3 filter get_active_ads (petunjuk teks; baca definisi)', k, case when exists
  (select 1 from f where proname='get_active_ads' and prosrc ilike '%'||k||'%') then 'disebut' else 'TIDAK disebut' end
  from unnest(array['active','ad_payments','paid','start_date','end_date','is_active']) k
union all select '4 hak EXECUTE', f.proname || ' / ' || r.rolname, has_function_privilege(r.oid, f.oid, 'EXECUTE')::text
  from f cross join pg_catalog.pg_roles r where r.rolname in ('anon','authenticated','service_role')
union all select '5 slot', coalesce(to_jsonb(s)->>'placement', to_jsonb(s)->>'name', '?'), to_jsonb(s)::text from public.ad_slots s
union all select '5 slot directory_top', 'jumlah cocok', count(*)::text from public.ad_slots s
  where 'directory_top' in (to_jsonb(s)->>'placement', to_jsonb(s)->>'name', to_jsonb(s)->>'code')
union all select '6 aktif tapi belum paid', c.id::text, c.title from public.ad_campaigns c where c.status='active'
  and not exists (select 1 from public.ad_payments p where p.campaign_id=c.id and p.status='paid')
union all select '6 aktif di luar masa tayang', c.id::text, concat(c.start_date,' s/d ',c.end_date) from public.ad_campaigns c
  where c.status='active' and (c.start_date is null or c.end_date is null or current_date not between c.start_date::date and c.end_date::date)
union all select '7 trigger', t.tgrelid::regclass::text, pg_get_triggerdef(t.oid) from pg_catalog.pg_trigger t
  where not t.tgisinternal and t.tgrelid in ('public.ad_campaigns'::regclass,'public.ad_payments'::regclass)
union all select '8 constraint', conrelid::regclass::text, pg_get_constraintdef(oid) from pg_catalog.pg_constraint
  where conrelid in ('public.ad_campaigns'::regclass,'public.ad_payments'::regclass)
union all select '9 kolom usaha', column_name, data_type from information_schema.columns where table_schema='public' and table_name='business_profiles'
union all select '10 policy usaha', policyname, concat(cmd,' | ',qual,' | ',with_check) from pg_catalog.pg_policies where schemaname='public' and tablename='business_profiles'
union all select '11 metode/status bayar', concat(payment_method,' / ',status), count(*)::text from public.ad_payments group by payment_method, status
order by 1, 2;
