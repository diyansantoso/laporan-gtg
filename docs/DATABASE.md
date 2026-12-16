# Database Laporan CCTV — satu Supabase GTG, tabel terpisah terkunci

Keputusan: database jadi satu project Supabase GTG (yang sama dengan
it.gtg.my.id), tetapi tabel laporan terpisah (`laporan_*`) dan terkunci,
seperti tabel `bot_*`. Tidak mengganggu tabel GTG COMPUTER yang ada.

## Keadaan sekarang (jujur)
- SQL **disiapkan** di `supabase/laporan-cctv.sql`, **belum dijalankan**.
- Website saat ini menyimpan input Admin di **browser ini saja**
  (localStorage) + data contoh berlabel. Cocok untuk mencoba alur,
  belum untuk data villa asli yang harus dilihat owner dari HP-nya.
- Sebelum data asli tayang wajib: SQL dijalankan, API server dibuat,
  dan akses terbatas dipasang (lihat bawah).

## Langkah Diyan menjalankan SQL
1. Buka Supabase → project **gtg** (yang dipakai it.gtg.my.id).
2. Menu **SQL Editor** → New query.
3. Tempel seluruh isi `supabase/laporan-cctv.sql` → **Run**.
4. Hasil yang benar: tidak ada error; tabel baru muncul di Table Editor:
   `laporan_villa`, `laporan_kamera`, `laporan_cek`, `laporan_item`,
   `laporan_rekomendasi`, `laporan_foto`.
5. Kabari Muse "SQL laporan sudah jalan" untuk langkah API berikutnya.
   SQL ini aman dijalankan ulang (idempoten).

## Kenapa aman
- RLS aktif di semua tabel laporan **tanpa policy publik**, dan hak
  `anon`/`authenticated` dicabut. Browser owner tidak bisa membaca
  tabel langsung walau tahu alamat Supabase-nya.
- Hanya **service_role** di server yang bisa akses. Kunci service_role
  disimpan di env Vercel oleh Diyan sendiri, jangan di chat/kode/repo.
- Laporan owner tidak menampilkan IP/password/model alat.

## Langkah sesudah SQL (dibangun berikutnya, belum dikerjakan)
1. API server kecil di Vercel (repo ini) memakai service_role dari env:
   admin simpan laporan, owner baca laporan villanya.
2. Akses terbatas sebelum data asli:
   - Admin: login (akun GTG yang sudah ada / Cloudflare Access).
   - Owner: tautan khusus per villa (token acak) atau login owner,
     hanya membaca villa miliknya.
3. Bucket Storage privat `laporan-foto` untuk foto bukti
   (path tersimpan di `laporan_foto`, tampil lewat signed URL).
4. Pindahkan data Admin localStorage ke database lewat tombol
   "Unduh Cadangan Data Admin (JSON)" yang sudah ada.
