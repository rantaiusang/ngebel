# Audit final iklan NGEBEL (22 Des 2026) — belum diuji di Supabase live, sandbox Duitku, atau browser

Basis: ngebel-iklan-final.zip (berkas "final-revisi" tidak terlampir).

## Berubah pada revisi ini
- _shared/duitku.ts: signature MD5/SHA256 → HMAC-SHA256 (docs.duitku.com/pop, sejak April 2026); gateway pending/awaiting_payment bisa dibayar dan dikonfirmasi; parameter konfirmasi tepat (p_payment_id, p_gateway_reference), tebakan dan CONFIRM_RPC_ARGS tidak dipakai lagi.
- _shared/db.ts: referensi gateway bisa disimpan untuk awaiting_payment.
- ngebel-ads-admin.js, admin-iklan.html, portal-mitra.html: transfer_manual dikenali. master-admin.html: versi skrip.
- SQL 01: batal dipasang bila kolom yang dipakai tidak ada. SQL 00: cek kolom/policy usaha dan nilai metode/status.
- tests/ (baru).

Dibanding project asli juga berubah: promosi.html.

## Uji lokal
Lulus: aturan 7 kombinasi metode/status; callback sukses, duplikat, nominal salah, signature salah, status Duitku belum sukses, status failed (RPC dan Duitku tiruan); TypeScript (stub untuk Deno/Supabase, tanpa strict pada index.ts); sintaks JS.
Lulus pada PostgreSQL 16 dengan skema tiruan tanpa RLS/trigger: paket nonaktif/NULL, slot nonaktif, bukan pemilik, insert tagihan gagal, dua permintaan bersamaan, tidak ada kampanye tanpa tagihan; SQL 00 read-only.
TIDAK diuji: kampanye belum disetujui di halaman publik (bergantung get_active_ads live).

## Verifikasi di Supabase
- confirm_gateway_ad_payment: menerima awaiting_payment, hanya service_role, idempoten, TIDAK mengaktifkan kampanye.
- admin_approve_ad_campaign: menerima transfer_manual dan menolak gateway belum paid.
- get_active_ads: hanya active, paid, dalam masa tayang.
- business_profiles.owner_id/status (belum terbukti dari skema yang diberikan) dan policy-nya.
- submit_payment_proof: ada, dan status yang diterima.
- Nilai metode di data: migrasi lama memakai "manual_transfer", yang tetap diblokir.

## Urutan deployment
1. Jalankan supabase/sql/00 dan periksa poin di atas.
2. Pasang supabase/sql/01. Rollback: drop function public.renew_campaign_with_payment(uuid,text);
3. Sandbox Duitku: DUITKU_ENV=sandbox; deploy duitku-create-payment, lalu duitku-callback --no-verify-jwt; uji bayar dan callback.
4. Deploy file web; uji manual, transfer manual, ACC, tolak, perpanjang, halaman publik.
5. Baru ganti ke kunci produksi.
