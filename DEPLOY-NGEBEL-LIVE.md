# Deploy NGEBEL LIVE (cuaca, agenda, notifikasi)

File frontend: `index.html` (tidak ada file JS/CSS baru). Backend cuaca: Edge Function `ngebel-weather`.

## 1. Periksa skema (sekali)
Jalankan `supabase/PERIKSA-SKEMA.sql` di SQL Editor. Cocokkan nama kolom `ngebel_announcements` dan
`ngebel_events` dengan objek `F` di `index.html` (cari komentar "Pemetaan kolom"). Bila ada nama kolom yang
tidak tercantum, tambahkan ke daftar kandidatnya. Console browser juga akan memberi peringatan
`[NGEBEL Live] kolom ... tidak dikenali` beserta daftar kolom yang tersedia.

## 2. Deploy Edge Function
```bash
supabase login
supabase link --project-ref renfwkjadjokdsruwrgo
supabase secrets set CRON_SECRET="<string acak panjang>"
supabase functions deploy ngebel-weather --no-verify-jwt
```
`SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` otomatis tersedia di Edge Function. Jangan menaruhnya di frontend.

## 3. Uji manual
```bash
curl -X POST "https://renfwkjadjokdsruwrgo.supabase.co/functions/v1/ngebel-weather?force=1" \
  -H "x-cron-secret: <CRON_SECRET>"
```
Harapan: `{"status":"updated",...}`. Tanpa header yang benar harus `401`. Lalu cek baris di tabel:
`select * from public.ngebel_weather_cache where location_key='telaga-ngebel';`

## 4. Jadwalkan
Buka `supabase/weather_cron.sql`, ganti `GANTI_DENGAN_CRON_SECRET`, jalankan di SQL Editor (tiap 20 menit).
Fungsi melewati pemanggilan bila cache < 10 menit, sehingga aman dari pemanggilan berlebih.

## 4b. Struktur `forecast_data` (versi dashboard)
```
{ "current": {time,temperature,feels_like,humidity,precipitation,weather_code,wind_speed,wind_direction,
              rain_probability,wind_gusts,cloud_cover,visibility,uv_index},
  "hourly":  [ {time,temperature,feels_like,humidity,rain_probability,precipitation,weather_code,cloud_cover,
                visibility,wind_speed,wind_direction,wind_gusts,uv_index}, ... 30 jam mulai jam berjalan ],
  "daily":   [ {date,weather_code,temp_max,temp_min,rain_probability_max,sunrise,sunset,uv_index_max,
                precipitation_sum,wind_speed_max,wind_gusts_max}, ... 7 hari ] }
```
Setelah men-deploy versi baru fungsi, panggil sekali dengan `?force=1` (langkah 3) agar baris cache lama
(tanpa `hourly`/UV) diganti. Sampai itu dilakukan, widget tetap tampil tetapi bagian per jam menampilkan
"belum tersedia" dan metrik UV/jarak pandang/awan tampil "—".

## 5. Perilaku bila API gagal
Fungsi tidak menimpa cache saat Open-Meteo gagal; homepage tetap menampilkan data terakhir dengan label
"Data tersimpan" dan waktu pembaruan bila lebih dari 75 menit.

## Catatan RLS
Pengunjung cukup punya SELECT pada `ngebel_weather_cache`, serta `ngebel_announcements`/`ngebel_events` yang
dipublikasikan. Edge Function memakai service role sehingga tidak butuh policy tulis untuk pengunjung.

## Catatan config
Jika Anda memakai `supabase/config.toml`, tambahkan:
```toml
[functions.ngebel-weather]
verify_jwt = false
```
