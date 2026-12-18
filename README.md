# Laporan CCTV — GTG COMPUTER

Website report pengecekan CCTV untuk owner lokasi (rumah, toko, kantor, gudang, dan lokasi lain), domain **laporan.gtg.my.id**.
Pengecekan tiap tanggal **16 dan 30/1**; owner membuka laporan terbaru,
lokasi bermasalah, laporan per tanggal, dan riwayat sebelumnya.

## Istilah global
Tampilan memakai kata **CCTV/lokasi** saja supaya cocok untuk
rumah, toko, kantor, gudang, dan lokasi lain; kata generik "villa"
tidak dipakai di teks tampil, termasuk data contoh. Contoh: menu **Ringkasan Laporan** dan **Data
Lokasi CCTV**, kolom A4 **Lokasi yang Dicek**, form **Nama lokasi yang
dipantau**. Nama internal lama (`laporan_villa`, `villa_id`, rute
`#/admin/villa`) sengaja dipertahankan agar database dan tautan lama
tidak rusak; yang berubah hanya bahasa yang tampil.

## Alur sistem
1. **Owner dibuat dulu** (Admin → **Data Owner** → + Tambah Owner): nama owner,
   nomor WhatsApp, catatan admin, dan kode akses (otomatis atau buatan sendiri
   yang mudah diingat) — tanpa tergantung lokasi/kamera. **Data lokasi dibuat
   sekali** (Admin → Data Lokasi CCTV → tombol + Tambah Lokasi; daftar lokasi
   tampil dulu dan tampilannya bisa diganti kartu/daftar/tabel): nama, area,
   owner dipilih dari dropdown Data Owner, detail alat terpasang (mis. DVR
   Dahua 4 Channel, Ezviz H3C), media penyimpanan (HDD/MicroSD/Cloud),
   aplikasi/nama akun (admin saja), catatan untuk owner (tampil di laporan
   owner), dan catatan admin/note teknisi terpisah (tidak tampil ke owner),
   jenis sistem CCTV terpasang (bawaan: CCTV Analog/DVR, IP Camera Pro
   PoE/NVR, Smart IP Camera Wi-Fi MicroSD/Cloud), jumlah kamera terpasang,
   nama/lokasi kamera otomatis Cam 1, Cam 2,
   dst. (bisa diganti nama lokasi). Admin bisa **Edit Lokasi** kapan saja
   (nama, area, owner, kategori, jumlah, nama kamera) — kode owner dan
   riwayat laporan tidak berubah — dan **Hapus Lokasi** permanen dengan
   konfirmasi ketik `DELETE` atau nama lokasi persis (riwayat + foto lokasi
   itu ikut terhapus, lokasi lain aman). **Nama jenis sistem CCTV bisa
   di-rename admin sendiri** (Data Lokasi CCTV → **Atur Jenis Sistem CCTV**):
   nama + keterangan kabel yang dipakai, media/alat perekam, dan umumnya
   dipakai di ketiga jenis; nilai internal tetap, tersimpan server
   (`app_settings` kunci `laporan_kategori_sistem`, tanpa SQL baru), dan
   nama baru tampil sama di admin, owner (ringkasan/riwayat/detail), dan
   laporan ringkas A4. Tombol **Kembalikan ke Nama Bawaan** tersedia.
   Backup ikut menyimpan nama jenis sistem ini; restore mengembalikannya
   (backup lama tanpa bagian ini mengembalikan nama bawaan).
2. **Input Pengecekan (Admin)** tiap tanggal 16 dan 30/1: pilih tanggal
   pengecekan → pilih lokasi yang dicek → tiap item (tiap kamera, putar ulang
   rekaman, lama rekaman tersimpan, pantau CCTV dari HP owner, kondisi alat
   perekam) pilih **OK — Normal / Perlu Perhatian / Tidak OK — Bermasalah**
   + catatan temuan → **Simpan Hasil Pengecekan**. Ulangi untuk lokasi berikutnya tanggal yang sama.
   **Anti-dobel:** satu lokasi satu tanggal hanya satu laporan. Lokasi yang
   sudah ada laporan pada tanggal terpilih diberi tanda ✓ di form dan
   formnya langsung mode **edit laporan yang sudah ada** (tombol Simpan
   Perubahan Laporan); server menolak membuat laporan dobel hari yang sama.
3. **Laporan ringkas per tanggal** tersusun otomatis: satu lembar A4 berisi hanya lokasi yang dicek pada tanggal itu (lokasi belum dicek tidak tampil di A4), berisi
   semua lokasi yang dicek tanggal itu, temuan penting, rekomendasi perbaikan,
   keputusan owner, kesimpulan, tanda tangan. Print / Unduh hanya
   lembar laporan: header/footer browser (tanggal, jam, judul, alamat situs)
   dimatikan lewat `@page { margin: 0 }` + padding lembar; bila browser masih
   menampilkannya, matikan opsi "Header dan footer" di jendela cetak.
   Di HP tabel lembar A4 tampil sebagai kartu per lokasi bertumpuk
   berlabel (tidak terpotong, tanpa geser menyamping); desktop dan
   cetak tetap tabel A4. Beranda owner di HP tampil ringkas rapi:
   kartu ringkasan, pemilih tanggal, tombol Unduh Ringkasan Laporan/
   Hubungi Kami, tab Ringkasan/Tindak Lanjut, dan judul
   hasil pengecekan dipadatkan ukurannya (target sentuh tetap
   minimal 48px) supaya tidak terlalu besar di layar HP. Cetak ringkas: 4 kartu angka sejajar, kop/tabel/rekomendasi rapat,
   badge status tidak terpotong; sampai 5-6 lokasi targetnya 1 halaman A4.
   Rekomendasi selalu sesuai status (termasuk laporan lama): lokasi
   bermasalah/perlu perhatian yang rekomendasinya kosong atau hanya "ok"
   otomatis ditulis tindak lanjutnya dari temuan kamera; lokasi normal
   "ok/oke/normal/aman" otomatis jadi "Tidak ada perbaikan. Lanjutkan
   pengecekan rutin pada jadwal berikutnya." label Dipantau saja.
4. **Tampilan terpisah per peran:**
   - Halaman awal (`laporan.gtg.my.id`) sebelum masuk: **hanya layar
     masukkan kode owner**, tanpa laporan sama sekali. Satu kode owner
     membuka semua lokasi CCTV milik owner itu.
   - `/admin`: hanya admin GTG (Diyan) yang bisa masuk (kode admin env,
     kode owner ditolak server). Menu admin tidak tampil untuk tamu/owner.
   - Owner: beranda mengikuti mockup interaktif disetujui 17 Des 2026:
     judul "Laporan Terakhir — <tanggal>", kartu status ringkas
     (badge, penyebab 1 kalimat, 3 kotak angka), tombol utama
     "Lihat & Beri Keputusan", tanda tangan satu baris kecil,
     pemilih tanggal + Unduh Ringkasan Laporan; tab Ringkasan |
     Tindak Lanjut, kartu lokasi ketuk masuk detail, lokasi belum
     dicek dilipat; desktop dua kolom, HP satu kolom hamburger.
   - Owner: beranda membuka RINGKASAN LAPORAN per tanggal sebagai
     elemen pertama (status keseluruhan + ringkasan seluruh lokasi
     CCTV owner pada tanggal tersebut; bawaan tanggal terbaru, tanggal
     lain dipilih melalui pemilih ringkas di dalam kartu). Sesudahnya
     tab Ringkasan / Tindak Lanjut dan satu baris hasil
     per lokasi; detail dibuka setelah owner memilih lokasi. Daftar
     lokasi dan riwayat tidak diulang di beranda. Menu owner:
     Ringkasan Laporan, Riwayat Laporan, Panduan Laporan, Hubungi Kami,
     Keluar. Riwayat Laporan dilengkapi pencarian, filter tanggal/
     kondisi/lokasi, urutan terbaru/terlama, Reset Filter, dan tampilan
     Kartu/Daftar/Tabel yang bisa diganti (tersimpan di browser owner).
     Detail lokasi owner bisa langsung pindah ke lokasi lain pada
     tanggal yang sama tanpa kembali ke ringkasan: sidebar daftar
     lokasi + status di desktop, daftar di bawah detail dan pemilih
     cepat Pindah Lokasi di HP/tablet; lokasi yang belum dicek
     tanggal itu ditandai.
     Saat scroll, menu pindah lokasi tetap terlihat sticky
     (sidebar desktop, pemilih cepat HP/tablet di bawah header).
     Detail rapi: ringkasan → rekomendasi + keputusan
     Setuju/Ditunda → kondisi tiap kamera → rekaman & pantauan HP →
     foto bukti asli (tanpa foto, bagian ini disembunyikan) → kesimpulan.
     Jenis sistem CCTV yang terpasang (nama hasil rename admin + keterangan
     kabel/perekam/pemakaian) tampil di detail owner; detail teknis lain
     (IP, password, model alat) tidak tampil. Tombol
     Tombol **Unduh Ringkasan Laporan** pada kartu ringkasan membuka lembar A4
     berisi ringkasan hasil pengecekan lokasi owner yang diperiksa pada
     tanggal tersebut (lokasi belum dicek tidak tampil); owner bisa
     **Unduh** untuk menyimpan laporan sebagai PDF atau **Print** untuk
     mencetaknya. Penjelasan di atas lembar dibuat profesional dan ringkas,
     tanpa menyebut laporan admin atau "semua lokasi Anda". Yang dipendekkan hanya **Print A4** menjadi **Print** dan **Unduh PDF** menjadi **Unduh** di Tindak Lanjut, lembar A4, detail lokasi, dan Panduan; tombol beranda tetap **Unduh Ringkasan Laporan**. Owner yang membuka
     tautan laporan (mis. `#/a4/<tanggal>` dari WhatsApp) sebelum masuk
     berhenti di layar kode owner, lalu sesudah kode benar langsung
     dibawa ke laporan tautan itu, bukan ke beranda.
   - Admin menu profesional: Ringkasan (jadwal terdekat,
     sudah/belum dicek, lokasi bermasalah, keputusan owner masuk),
     Input Pengecekan, Data Lokasi CCTV, Laporan Pengecekan (tab Semua
     Laporan / Laporan per Tanggal / Semua Lokasi CCTV / Kamera
     Bermasalah), Aktivitas Owner (monitoring durasi sesi, lama tab aktif perkiraan, halaman terakhir, riwayat aksi, perangkat/IP owner, khusus admin,
maksimal 90 hari), Backup & Restore, Keluar.
     Pratinjau tampilan owner bukan menu utama: tombol kecil sesudah
     laporan tersimpan dan di Data Lokasi CCTV. Tombol keputusan hanya untuk
     owner; admin melihat hasilnya.
   - Tamu: menu hanya Hubungi Kami; halaman awal sudah form kode owner,
     tanpa tautan /admin.

## Backup, restore, dan bersihkan semua data (Admin)
**Tanda tangan teknisi + owner (dokumen terkunci):** tanda tangan
teknisi digambar sekali oleh admin di Ringkasan Admin (jari di HP atau
mouse), tersimpan, dan tampil otomatis di laporan ringkas, detail
lokasi, dan lembar A4. Owner yang sudah masuk bisa tanda tangan
(gambar langsung di HP) untuk dokumen satu tanggal laporannya dari
lembar A4 atau detail lokasi, sebagai bukti menerima laporan; laporan
tetap bisa dicek tanpa tanda tangan. Sesudah owner tanda tangan,
dokumen tanggal itu **terkunci dan tidak bisa diedit lagi** (hasil cek,
foto bukti, keterangan foto, dan keputusan Setuju/Ditunda), dan tanda
tangan tampil di ringkasan, detail, dan PDF A4 beserta nama dan waktu
tanda tangan. Tanda tangan teknisi (kiri) dan owner (kanan) selalu
bersebelahan dua kolom sama lebar dan sejajar rapi di web (desktop
maupun HP) dan di hasil unduh PDF/print A4.

Menu **Backup & Restore** (`#/admin/backup`, hanya admin):
- **Buat & Unduh Backup**: satu file JSON berisi semua data lokasi,
  kamera, laporan, item, rekomendasi, foto bukti (isi file foto ikut),
  hash kode owner buatan sendiri, dan nama jenis sistem CCTV hasil
  rename admin. File juga tersimpan di bucket
  Storage privat `laporan-backup` dan terdaftar di halaman itu untuk
  diunduh/direstore lagi. File backup bersifat pribadi (data pelanggan),
  simpan di tempat aman, jangan dibagikan.
- **Restore**: dari daftar backup server atau unggah file `.json`
  (maks ±4 MB dari browser; file besar pakai daftar server). Restore
  mengganti seluruh data sekarang dengan isi backup, ID dipertahankan
  supaya kode owner/tautan tetap sama. Wajib ketik `RESTORE`; sebelum
  restore server otomatis membuat backup keadaan sekarang.
- **Bersihkan Semua Data**: menghapus semua lokasi, laporan, foto, dan
  kode owner untuk buat ulang dari awal (kode admin tetap). Wajib ketik
  `HAPUS SEMUA`; server wajib membuat backup pengaman lengkap dulu —
  bila backup gagal/tidak utuh, penghapusan dibatalkan dan tidak ada
  data yang terhapus. Backup pengaman bisa direstore dari menu yang sama.

## Keadaan data (jujur)
- Tanpa login halaman awal hanya menampilkan layar kode owner; tidak ada
  laporan (termasuk contoh) yang ditampilkan sebelum masuk.
- SQL `supabase/laporan-cctv.sql` sudah dijalankan di project Supabase GTG;
  tabel `laporan_*` terpisah terkunci (RLS, hanya service_role server).
- API server `api/laporan.js` di Vercel memakai env `SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY` (diisi Diyan di Vercel, tidak di repo).
- **Login admin**: buka `/admin`, kode dari env `LAPORAN_KODE_ADMIN`
  (diisi Diyan sendiri di Vercel, minimal 8 karakter, lalu Redeploy).
- **Login owner**: satu kode owner per owner dari menu Admin → Data Lokasi CCTV →
  tombol "Kode Owner" pada lokasi itu, dikirim ke owner lewat WhatsApp.
  Admin bisa **membuat kode sendiri yang mudah diingat owner** (8-40
  karakter, ada huruf dan angka, huruf besar/kecil tidak dibedakan),
  menggantinya kapan saja, atau kembali ke kode otomatis
  (`GTG-XXXX-XXXX-XXXX`). Kode buatan sendiri unik per owner, tidak boleh
  sama dengan kode admin/owner lain, dan hanya hash-nya yang disimpan
  server (`app_settings` kunci `laporan_owner_kode`, tanpa SQL baru);
  begitu aktif, kode otomatis/lama owner itu tidak berlaku lagi.
  Owner dikenali dari nama owner pada data lokasi: tulis nama
  owner yang sama pada tiap lokasinya, satu kode membuka semua lokasi owner itu
  dan hanya lokasi itu.
- Foto bukti bisa **lebih dari 1 per laporan lokasi** (maksimal 12 foto):
  admin memilih beberapa foto sekaligus di langkah 5 Input Pengecekan, foto langsung tampil Foto 1, Foto 2, dst. dan otomatis terunggah sekaligus (laporan belum tersimpan: otomatis ikut sesudah Simpan Laporan),
  tiap foto punya keterangan sendiri yang bisa diedit admin dan foto bisa dihapus admin dengan konfirmasi (tampil ke
  owner + A4, ikut backup/restore), galeri foto yang sudah tersimpan tampil di form yang sama (pilihan foto
  tidak hilang saat laporan disimpan dulu; pesan unggah tampil di langkah 5), dan detail
  owner/admin menampilkan semua foto bernomor (klik membuka lightbox
  membesar di halaman yang sama: zoom cubit/roda/klik dua kali, geser
  saat diperbesar, foto sebelum/berikutnya, keterangan, tutup; panel
  lightbox selalu pas layar PC/HP, foto utuh di tengah tidak terpotong,
  kontrol zoom/tutup di atas; lembar
  A4 detail mencetaknya 3 kolom). Foto masuk bucket Storage
  privat `laporan-foto` (dibuat otomatis server), tampil ke owner lewat
  tautan bertanda tangan 1 jam. Sebelum unggah, tiap foto dikompres di
  browser (lebar maks 1600px, JPEG kualitas 0,8 turun bertahap, target
  di bawah 500 KB per foto) supaya hemat kuota Storage gratis 1 GB;
  total ukuran sebelum → sesudah ditampilkan sesudah unggah. Foto JPEG
  yang sudah di bawah 500 KB tidak dikompres ulang, foto yang sama
  tidak digandakan, dan backup/restore ikut menyimpan semua foto.
- Data lokasi asli dimasukkan admin sesudah login. Data contoh hanya tampil
  di mode admin bila belum ada data asli; tamu/owner tidak melihat contoh.
- **Anti double klik/simpan**: semua tombol simpan (lokasi, edit, laporan,
  foto, keputusan owner, login, hapus) mati (disabled) dan bertuliskan
  "Menyimpan…" selama proses, klik kedua diabaikan. Server juga menolak
  permintaan sama yang datang bersamaan (409) dan simpan ulang bersifat
  idempoten: lokasi/laporan/foto yang sama tidak menjadi dobel.

## Struktur kode (terbaca manusia)
```
index.html                  kerangka halaman + menu
css/style.css               tampilan layar
css/print.css               tampilan cetak A4 (hanya lembar laporan)
js/data.js                  data contoh + template item cek
js/app.js                   logika: beranda, per tanggal, detail,
                            semua lokasi, admin input, data lokasi, masuk
api/laporan.js              API server (Vercel utama + Cloudflare cadangan):
                            login admin/owner, tambah/edit/hapus lokasi,
                            simpan laporan/foto, keputusan owner
functions/api/laporan.js    adaptor Cloudflare Pages ke api/laporan.js
scripts/siapkan-cloudflare.js salin aset statis ke dist/ untuk Cloudflare
wrangler.toml               konfigurasi Cloudflare Pages web cadangan
supabase/laporan-cctv.sql   SQL tabel laporan_* (dijalankan Diyan)
supabase/laporan-kategori-kamera.sql  SQL aditif kategori+jumlah kamera
docs/DATABASE.md            panduan database + akses terbatas
docs/DEPLOY.md              langkah deploy + domain laporan.gtg.my.id
AGENTS.md                   aturan kerja proyek ini
```

## Menjalankan lokal
Buka `index.html` langsung, atau `npx serve .`

## Deploy
Web utama laporan.gtg.my.id di Vercel: situs statis + satu API server
(`api/laporan.js`), tanpa build. Env wajib: lihat `.env.example`.
Langkah domain di `docs/DEPLOY.md`.

Web cadangan **cadangan-laporan.gtg.my.id** di Cloudflare Pages memakai
repo, database Supabase, dan bucket foto yang sama, jadi data tidak
dobel. Env di Cloudflare wajib persis sama nilainya dengan Vercel.
Setiap perbaikan harus terdeploy ke dua-duanya. Panduan langkah dan
cara memakai saat Vercel down: `docs/WEB-CADANGAN-CLOUDFLARE.md`.

- Admin UX (2026-12-17): menu besar berikon + keterangan + tanda aktif, dashboard progres jadwal + kartu aksi besar + klik lokasi belum dicek langsung input, input laporan navigasi 5 langkah + tombol simpan melayang.

Catatan kecepatan homepage: kerangka muat di index.html, animasi masuk <0,6 detik, status+data API diminta bersamaan, aset css/js berversi ?v= di-cache immutable 1 tahun — naikkan ?v= setiap deploy yang mengubah css/js.
