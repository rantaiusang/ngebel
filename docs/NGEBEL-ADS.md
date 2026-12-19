# NGEBEL Ads & Direktori Usaha: panduan setup

## 1. Jalankan migrasi (wajib, belum dijalankan)
Buka Supabase, SQL Editor, tempel isi `supabase/migrations/20261219000000_ngebel_ads.sql`, lalu Run.
Migrasi bersifat aditif: tidak mengubah tabel lama (`ngebelusers`, `ngebel_community`, dst.) dan tidak menyentuh bucket `images`.
Tabel baru: `business_profiles`, `ad_packages`, `ad_slots`, `ad_campaigns`, `ad_payments`, `ad_daily_stats`. Bucket baru: `business-media`.

## 2. Verifikasi keamanan sebelum go-live
- Admin ditentukan oleh `ngebelusers.role = 'admin'`. Pastikan RLS `ngebelusers` **tidak mengizinkan pengguna mengubah kolom `role` miliknya sendiri**; jika bisa, siapa pun dapat menjadi admin.
- Uji dengan 3 akun (pengunjung, mitra, admin): mitra tidak boleh membaca bisnis/kampanye mitra lain, tidak boleh mengubah `status`, `is_verified`, tanggal tayang, atau pembayaran.
- Service role key tidak dipakai di frontend. Semua key di repo ber-role `anon`.

## 3. Alur iklan
Mitra daftar usaha (pending) -> admin terbitkan/verifikasi -> mitra ajukan kampanye (pending_review) -> admin setujui (approved) -> mitra buat tagihan (awaiting_payment) dan unggah bukti -> admin konfirmasi lunas (`admin_confirm_payment`) -> kampanye aktif selama `duration_days`, kapasitas slot dicek saat aktivasi -> otomatis tidak tampil setelah `ends_on` (filter di `get_active_ads`; status diubah ke `expired` oleh `expire_campaigns()`).

## 4. Konfigurasi manual yang masih diperlukan
- **Instruksi pembayaran**: isi `window.NGEBEL_PAYMENT_INSTRUCTIONS` (mis. di tag script sebelum `ngebel.js` pada `portal-mitra.html`) berisi rekening tujuan. Sampai diisi, mitra melihat arahan menghubungi admin.
- **Payment gateway** (Midtrans/Xendit): belum terintegrasi. Buat Supabase Edge Function untuk webhook yang memverifikasi signature, lalu memanggil `_activate_paid_campaign(payment_id, null)` dengan service role. Fungsi itu sengaja tidak dapat dipanggil dari browser.
- **Kedaluwarsa otomatis**: jadwalkan `select public.expire_campaigns()` harian (pg_cron, baris contoh ada di migrasi). Tanpa itu tampilan tetap benar karena difilter tanggal, hanya status di database yang tertinggal.
- **Ikon PWA**: `manifest.json` masih memakai gambar placeholder picsum.photos; ganti dengan logo NGEBEL asli.

## 5. Batasan yang diketahui
- Penghitung tayangan/klik dikirim dari browser tanpa rate limit; cocok untuk indikasi, bukan penagihan per tayangan.
- Pemilik dapat mengubah konten usaha yang sudah terbit tanpa review ulang; teks iklan/foto kampanye tetap lewat review.
- Halaman sistem lama (dashboard, admin.html, pertanian, dll.) tidak diubah desainnya.
