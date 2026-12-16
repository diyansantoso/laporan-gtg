# Laporan CCTV Villa — GTG COMPUTER

Website report pengecekan CCTV villa untuk owner, domain **laporan.gtg.my.id**.
Pengecekan tiap tanggal **16 dan 30/1**; owner membuka laporan terbaru,
villa bermasalah, laporan per tanggal, dan riwayat sebelumnya.

## Alur sistem
1. **Data villa dibuat sekali** (Admin → Data Villa → tombol + Tambah Villa; daftar villa tampil dulu dan tampilannya bisa diganti kartu/daftar/tabel): nama, area, owner,
   jenis sistem CCTV terpasang (CCTV Analog/DVR, IP Camera Pro PoE/NVR,
   Smart IP Camera Wi-Fi MicroSD/Cloud), jumlah kamera terpasang,
   nama/lokasi kamera otomatis Cam 1, Cam 2,
   dst. (bisa diganti nama lokasi). Admin bisa **Edit Villa** kapan saja
   (nama, area, owner, kategori, jumlah, nama kamera) — kode owner dan
   riwayat laporan tidak berubah — dan **Hapus Villa** permanen dengan
   konfirmasi ketik `DELETE` atau nama villa persis (riwayat + foto villa
   itu ikut terhapus, villa lain aman).
2. **Input Laporan (Admin)** tiap tanggal 16 dan 30/1: pilih tanggal
   pengecekan → pilih villa yang dicek → tiap item (tiap kamera, putar ulang
   rekaman, lama rekaman tersimpan, pantau CCTV dari HP owner, kondisi alat
   perekam) pilih **OK — Normal / Perlu Perhatian / Tidak OK — Bermasalah**
   + catatan temuan → **Simpan Hasil Pengecekan**. Ulangi untuk villa berikutnya tanggal yang sama.
   **Anti-dobel:** satu villa satu tanggal hanya satu laporan. Villa yang
   sudah ada laporan pada tanggal terpilih diberi tanda ✓ di form dan
   formnya langsung mode **edit laporan yang sudah ada** (tombol Simpan
   Perubahan Laporan); server menolak membuat laporan dobel hari yang sama.
3. **Laporan ringkas per tanggal** tersusun otomatis: satu lembar A4 berisi
   semua villa yang dicek tanggal itu, temuan penting, rekomendasi perbaikan,
   keputusan owner, kesimpulan, tanda tangan. Print A4 / Unduh PDF hanya
   lembar laporan: header/footer browser (tanggal, jam, judul, alamat situs)
   dimatikan lewat `@page { margin: 0 }` + padding lembar; bila browser masih
   menampilkannya, matikan opsi "Header dan footer" di jendela cetak.
4. **Tampilan terpisah per peran:**
   - Halaman awal (`laporan.gtg.my.id`) sebelum masuk: **hanya layar
     masukkan kode owner**, tanpa laporan sama sekali. Satu kode owner
     membuka semua villa CCTV milik owner itu.
   - `/admin`: hanya admin GTG (Diyan) yang bisa masuk (kode admin env,
     kode owner ditolak server). Menu admin tidak tampil untuk tamu/owner.
   - Owner: halaman utama Villa Saya menampilkan LAPORAN SINGKAT dulu
     untuk dicek (status besar + satu tanggal satu laporan singkat
     semua villa owner: satu baris ringkas per villa; tanggal laporan
     bisa dipilih di paling atas, tanggal terbaru urutan pertama).
     Detail villa baru dibuka setelah owner mengklik baris villa itu.
     Sesudahnya
     daftar semua villa miliknya lalu riwayat pengecekan, Riwayat
     semua villanya, Cara Membaca, WhatsApp,
     Keluar. Detail rapi: ringkasan → rekomendasi + keputusan
     Setuju/Ditunda → kondisi tiap kamera → rekaman & pantauan HP →
     foto bukti asli (tanpa foto, bagian ini disembunyikan) → kesimpulan.
     Istilah teknis kabel/DVR tidak tampil ke owner. Tombol
     **Laporan Ringkas A4 — Unduh PDF** membuka lembar ukuran kertas
     A4 yang sama persis dengan laporan ringkas admin per tanggal,
     hanya berisi semua villa owner itu dalam satu tanggal; owner bisa
     Print A4 / Unduh PDF sendiri dengan bersih.
   - Admin cukup 5 menu: Dashboard (jadwal terdekat, sudah/belum dicek,
     villa bermasalah, keputusan owner masuk), Input Laporan, Data Villa,
     Laporan (tab Semua Laporan / Per Tanggal / Semua Villa), Keluar.
     Pratinjau tampilan owner bukan menu utama: tombol kecil sesudah
     laporan tersimpan dan di Data Villa. Tombol keputusan hanya untuk
     owner; admin melihat hasilnya.
   - Tamu: menu hanya Chat WhatsApp; halaman awal sudah form kode owner,
     tanpa tautan /admin.

## Keadaan data (jujur)
- Tanpa login halaman awal hanya menampilkan layar kode owner; tidak ada
  laporan (termasuk contoh) yang ditampilkan sebelum masuk.
- SQL `supabase/laporan-cctv.sql` sudah dijalankan di project Supabase GTG;
  tabel `laporan_*` terpisah terkunci (RLS, hanya service_role server).
- API server `api/laporan.js` di Vercel memakai env `SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY` (diisi Diyan di Vercel, tidak di repo).
- **Login admin**: buka `/admin`, kode dari env `LAPORAN_KODE_ADMIN`
  (diisi Diyan sendiri di Vercel, minimal 8 karakter, lalu Redeploy).
- **Login owner**: satu kode owner per owner dari menu Admin → Data Villa →
  tombol "Kode Owner" pada villa itu, dikirim ke owner lewat WhatsApp.
  Admin bisa **membuat kode sendiri yang mudah diingat owner** (8-40
  karakter, ada huruf dan angka, huruf besar/kecil tidak dibedakan),
  menggantinya kapan saja, atau kembali ke kode otomatis
  (`GTG-XXXX-XXXX-XXXX`). Kode buatan sendiri unik per owner, tidak boleh
  sama dengan kode admin/owner lain, dan hanya hash-nya yang disimpan
  server (`app_settings` kunci `laporan_owner_kode`, tanpa SQL baru);
  begitu aktif, kode otomatis/lama owner itu tidak berlaku lagi.
  Owner dikenali dari nama owner pada data villa: tulis nama
  owner yang sama pada tiap villanya, satu kode membuka semua villa owner itu
  dan hanya villa itu.
- Foto bukti masuk bucket Storage privat `laporan-foto` (dibuat otomatis
  server), tampil ke owner lewat tautan bertanda tangan 1 jam. Sebelum
  unggah, foto dikompres di browser (lebar maks 1600px, JPEG kualitas
  0,8 turun bertahap, target di bawah 500 KB) supaya hemat kuota
  Storage gratis 1 GB; ukuran sebelum → sesudah ditampilkan sesudah
  unggah. Foto JPEG yang sudah di bawah 500 KB tidak dikompres ulang.
- Data villa asli dimasukkan admin sesudah login. Data contoh hanya tampil
  di mode admin bila belum ada data asli; tamu/owner tidak melihat contoh.
- **Anti double klik/simpan**: semua tombol simpan (villa, edit, laporan,
  foto, keputusan owner, login, hapus) mati (disabled) dan bertuliskan
  "Menyimpan…" selama proses, klik kedua diabaikan. Server juga menolak
  permintaan sama yang datang bersamaan (409) dan simpan ulang bersifat
  idempoten: villa/laporan/foto yang sama tidak menjadi dobel.

## Struktur kode (terbaca manusia)
```
index.html                  kerangka halaman + menu
css/style.css               tampilan layar
css/print.css               tampilan cetak A4 (hanya lembar laporan)
js/data.js                  data contoh + template item cek
js/app.js                   logika: beranda, per tanggal, detail,
                            semua villa, admin input, data villa, masuk
api/laporan.js              API server Vercel: login admin/owner,
                            tambah/edit/hapus villa, simpan laporan/foto, keputusan owner
supabase/laporan-cctv.sql   SQL tabel laporan_* (dijalankan Diyan)
supabase/laporan-kategori-kamera.sql  SQL aditif kategori+jumlah kamera
docs/DATABASE.md            panduan database + akses terbatas
docs/DEPLOY.md              langkah deploy + domain laporan.gtg.my.id
AGENTS.md                   aturan kerja proyek ini
```

## Menjalankan lokal
Buka `index.html` langsung, atau `npx serve .`

## Deploy
Situs statis + satu API server Vercel (`api/laporan.js`), tanpa build.
Env wajib di Vercel: lihat `.env.example`. Langkah domain di `docs/DEPLOY.md`.

- Admin UX (2026-12-17): menu besar berikon + keterangan + tanda aktif, dashboard progres jadwal + kartu aksi besar + klik villa belum dicek langsung input, input laporan navigasi 5 langkah + tombol simpan melayang.
