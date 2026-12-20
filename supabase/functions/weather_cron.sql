-- =====================================================================
-- NGEBEL LIVE: scheduler cuaca (jalankan SEKALI di Supabase SQL Editor)
-- Prasyarat: Edge Function "ngebel-weather" sudah di-deploy dan secret CRON_SECRET sudah di-set.
-- Ganti GANTI_DENGAN_CRON_SECRET dengan nilai yang SAMA dengan secret CRON_SECRET di Edge Function.
-- =====================================================================

-- 1) (Opsional tapi disarankan) pastikan upsert per location_key valid: satu baris per lokasi.
--    Jika sudah ada unique constraint/index pada location_key, perintah ini aman (tidak berbuat apa-apa).
--    Jika ada DUPLIKAT location_key, hapus duplikat dulu, kalau tidak perintah ini akan gagal.
create unique index if not exists ngebel_weather_cache_location_key_uidx
  on public.ngebel_weather_cache (location_key);

-- 2) Ekstensi
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 3) Simpan secret di Vault (sekali saja)
select vault.create_secret('GANTI_DENGAN_CRON_SECRET', 'ngebel_cron_secret');

-- 4) Jadwal tiap 20 menit
select cron.schedule(
  'ngebel-weather-refresh',
  '*/20 * * * *',
  $$
  select net.http_post(
    url := 'https://renfwkjadjokdsruwrgo.supabase.co/functions/v1/ngebel-weather',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ngebel_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 15000
  );
  $$
);

-- Pemeriksaan:
--   select * from cron.job where jobname = 'ngebel-weather-refresh';
--   select * from cron.job_run_details order by start_time desc limit 5;
--   select id, status_code, content from net._http_response order by created desc limit 5;
--   select location_key, temperature, weather_description, fetched_at from public.ngebel_weather_cache;
-- Menghentikan jadwal:  select cron.unschedule('ngebel-weather-refresh');
