# Database Laporan CCTV — satu Supabase GTG, tabel terpisah terkunci

Keputusan: database jadi satu project Supabase GTG (yang sama dengan
it.gtg.my.id), tetapi tabel laporan terpisah (`laporan_*`) dan terkunci,
seperti tabel `bot_*`. Tidak mengganggu tabel GTG COMPUTER yang ada.

## Keadaan sekarang
- SQL `supabase/laporan-cctv.sql` **sudah dijalankan** Diyan di project GTG.
- Env Vercel `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` sudah diisi Diyan.
- API server `api/laporan.js` + akses terbatas admin/owner sudah dibangun.
- Tinggal satu env lagi: `LAPORAN_KODE_ADMIN` (kode login admin pilihan
  Diyan, minimal 8 karakter) di Vercel → Redeploy. Tanpa itu login admin
  belum bisa; halaman Masuk akan memberi tahu.
- Tanpa login halaman awal hanya layar kode owner, tanpa laporan sama sekali.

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

## Cara login & data lokasi asli (sudah dibangun)
1. **Admin**: buka laporan.gtg.my.id/admin → isi kode
   `LAPORAN_KODE_ADMIN`. Sesi berlaku 30 hari di browser itu.
2. **Data lokasi asli**: Admin → Data Lokasi Baru → isi nama, area, owner,
   pilih kategori kamera (Analog/DVR, IP PoE/NVR, Smart Wi-Fi), isi jumlah
   kamera, nama terisi Cam 1, Cam 2, dst. (ganti nama lokasi bila tahu) → Simpan.
   Kategori+jumlah masuk kolom `kategori_kamera`/`jumlah_kamera`; bila SQL
   aditif `supabase/laporan-kategori-kamera.sql` belum dijalankan, lokasi tetap
   tersimpan dan form memberi peringatan untuk menjalankan SQL itu. Satu kode
   owner langsung tampil; kirim ke owner lewat WhatsApp. Satu owner bisa punya
   beberapa lokasi: tulis nama owner yang sama pada tiap lokasinya, satu kode
   itu membuka semua lokasi owner tersebut. Kode bisa ditampilkan lagi kapan
   saja dari daftar lokasi ("Kode Owner (Semua Lokasinya)"). Jangan bagikan ke
   orang lain.
3. **Edit/hapus lokasi**: daftar lokasi terdaftar → **Edit Lokasi** untuk
   mengubah nama, area, owner, kategori, jumlah, dan nama kamera (kode
   owner mengikuti nama owner, riwayat laporan tidak hilang; kamera yang dihilangkan
   dinonaktifkan, bukan dihapus dari riwayat lama). **Hapus Lokasi**
   permanen wajib konfirmasi ketik `DELETE` atau nama lokasi persis;
   sesudah konfirmasi data lokasi, seluruh riwayat, dan foto buktinya
   terhapus, lokasi lain + kode owner-nya tidak terpengaruh.
4. **Laporan**: Admin Input → tanggal 16 / 30-1 → lokasi asli → OK /
   Perlu Perhatian / Tidak OK per item → Simpan Laporan (masuk database).
   Foto bukti diunggah dari form yang sama sesudah laporan tersimpan;
   bisa beberapa foto sekaligus, maksimal 12 foto per laporan lokasi,
   tiap foto dikompres di browser dan urutannya mengikuti urutan unggah.
   Bucket privat `laporan-foto` dibuat otomatis server; backup/restore
   ikut menyimpan isi semua foto.
5. **Owner**: buka laporan.gtg.my.id → isi kode owner di halaman awal.
   Satu kode membuka semua lokasi milik owner itu (dan hanya lokasi itu),
   bisa Print A4 / Unduh PDF dan
   memilih keputusan Setuju / Ditunda di detail laporan.
6. Catatan keamanan: kode owner diturunkan dari rahasia server. Bila
   service_role Supabase diganti, semua kode owner + sesi lama tidak
   berlaku dan kode baru harus dikirim ulang ke owner.
