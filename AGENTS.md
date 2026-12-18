# AGENTS.md — Laporan CCTV (laporan.gtg.my.id)

Aturan kerja proyek ini untuk agen coding (Hermes/Muse/dll).

## Tujuan
Website report pengecekan CCTV untuk owner lokasi (rumah, toko, kantor, gudang, dan lokasi lain) GTG COMPUTER.
Pengecekan tiap tanggal 16 dan 30/1; owner membuka laporan terbaru,
lokasi bermasalah, laporan ringkas per tanggal A4, dan riwayat sebelumnya.
Admin: data lokasi dibuat sekali, lalu pilih tanggal → lokasi →
OK — Normal / Perlu Perhatian / Tidak OK — Bermasalah per item
   (tiap kamera, putar ulang rekaman, lama rekaman tersimpan, pantau CCTV
   dari HP owner, kondisi alat perekam) + catatan temuan → simpan.

## Istilah global
Bahasa tampil memakai **CCTV/lokasi** saja untuk semua jenis tempat
(rumah, toko, kantor, gudang, dll.): Lokasi Saya, Data Lokasi,
Lokasi yang Dicek, Kamera / Posisi di Lokasi. Jangan pakai kata
generik "villa" di teks tampil admin/owner, termasuk meta, drawer,
form, kategori kamera, placeholder, dan data contoh (keputusan
Diyan 17 Des 2026). Nama lokasi asli milik pelanggan tetap ditulis
apa adanya bila memang begitu namanya.
Nama internal `laporan_villa`, `villa_id`, rute `#/admin/villa` dan
identifier kode dipertahankan demi kompatibilitas database/tautan.

## Aturan isi
- Bahasa sehari-hari untuk owner, tanpa singkatan teknis.
- Status owner hanya: Normal / Perlu Perhatian / Ada Masalah.
  Label admin: OK — Normal / Perlu Perhatian / Tidak OK — Bermasalah.
- IP dan password perangkat CCTV TIDAK disimpan/ditampilkan (pengecualian
  disetujui Diyan 18 Des 2026: IP login owner dicatat di Aktivitas Owner
  khusus admin, lihat aturan Aktivitas Owner di bawah). Detail alat
  (perangkat mis. DVR Dahua 4 Channel / Ezviz H3C, penyimpanan, catatan
  untuk owner) tampil ke owner; aplikasi/akun + catatan admin hanya admin.
- Jangan mengarang data lokasi, harga, atau temuan. Data contoh wajib berlabel
  "CONTOH DATA — BUKAN PELANGGAN ASLI" sampai diganti data asli.
- Perkiraan biaya hanya ditulis setelah survey.
- Kontak tampil: WA 085738127969. Jangan ubah tanpa persetujuan Diyan.

## Aturan kode
- Kode terstruktur dan terbaca manusia; Diyan harus bisa update sendiri.
- Data contoh + template item di `js/data.js`. Tampilan di `css/`, logika di `js/app.js`.
- Data asli lewat API server `api/laporan.js` (Vercel) ke tabel `laporan_*`
  Supabase GTG terkunci; service_role hanya di env Vercel server.
  Login admin = env `LAPORAN_KODE_ADMIN` lewat `/admin` (hanya admin,
  kode owner ditolak server). Halaman awal sebelum masuk hanya layar
  masukkan kode owner, tanpa laporan sama sekali. Satu kode owner
  membuka semua lokasi milik owner itu, dan hanya lokasi miliknya.
  Owner + kode dibuat dulu di menu Data Owner sebelum lokasi/kamera
  ada; lokasi memilih owner dari dropdown. Admin bisa membuat kode
  owner sendiri yang mudah diingat (Data Owner -> Kode Owner),
  menggantinya, atau kembali ke kode otomatis
  GTG-XXXX; kode custom unik per owner, tidak boleh sama kode admin,
  Pemisahan kode tegas: halaman owner hanya menerima kode owner
  (kode admin ditolak di sana), /admin hanya kode admin. Ganti/hapus
  kode owner, ganti nama owner, hapus owner, restore, dan bersihkan
  semua data menaikkan versi sesi owner (app_settings
  laporan_versi_sesi_owner) sehingga sesi owner lama langsung
  terputus dan wajib masuk lagi dengan kode baru. Status ringkasan
  owner menyebut penyebabnya (kamera dan/atau sistem: rekaman,
  penyimpanan, pantauan HP, alat perekam); tab Tindak Lanjut berisi
  kamera + item sistem bermasalah supaya jumlahnya cocok dengan
  status. Kartu ringkasan menandai rekomendasi yang menunggu
  keputusan owner dengan tombol Lihat dan Beri Keputusan.
  hanya hash HMAC yang disimpan di app_settings kunci
  laporan_owner_kode (tanpa SQL baru), dan kode otomatis/lama owner
  itu mati begitu kode custom aktif.
  Menu admin bahasa profesional: Ringkasan, Input
  Pengecekan, Data Lokasi CCTV, Data Owner, Laporan Pengecekan (tab Semua Laporan /
  Laporan per Tanggal / Semua Lokasi CCTV / Tindak Lanjut),
  Aktivitas Owner, Backup & Restore, Keluar; menu tampil
  besar dengan ikon + keterangan singkat dan tanda menu aktif (drawer HP
  berupa kartu besar). Ringkasan admin: ringkasan jadwal + progres,
  4 kartu aksi besar, lokasi belum dicek bisa diklik langsung ke input.
  Input Pengecekan: navigasi 5 langkah dan tombol simpan melayang yang
  selalu terlihat beserta ringkasan lokasi/tanggal/hasil cek. Pratinjau
  tampilan owner bukan menu utama, hanya tombol kecil sesudah laporan
  tersimpan dan di Data Lokasi CCTV. Menu tamu hanya Hubungi Kami.
  Beranda owner mengikuti mockup interaktif yang disetujui Diyan
  17 Des 2026: judul "Laporan Terakhir — <tanggal>" langsung terlihat,
  kartu status ringkas (badge status, penyebab 1 kalimat, 3 kotak
  angka lokasi dicek/kamera normal/perlu tindak lanjut, pengecekan
  berikutnya), satu tombol utama kuning "Lihat & Beri Keputusan"
  (keterangan kecil jumlah rekomendasi menunggu), tanda tangan satu
  baris kecil + tombol (bukan kotak besar; laporan bisa dicek tanpa
  tanda tangan), pemilih tanggal + tombol Unduh Ringkasan Laporan.
  Tab Ringkasan | Tindak Lanjut (jumlah); daftar "Lokasi yang Dicek"
  kartu ketuk (ikon kamera, nama, label status, temuan 1 baris,
  panah) masuk detail; lokasi belum dicek dilipat (details) supaya
  tidak memenuhi layar. Desktop dua kolom (kiri kartu status sticky,
  kanan tab + daftar lokasi); HP satu kolom menu hamburger.
  Beranda owner (halaman utama): kartu RINGKASAN LAPORAN per tanggal
  adalah elemen pertama dan langsung terlihat setiap owner masuk
  (bawaan tanggal terbaru, #/tanggal/<iso>); pemilih tanggal ringkas
  satu baris di dalam kartu agar tidak mendorong ringkasan ke bawah.
  Sesudahnya tab Ringkasan / Tindak Lanjut dan satu
  baris hasil pengecekan per lokasi CCTV pada tanggal yang sama (yang
  belum dicek ditandai di laporan yang sama); detail dibuka setelah
  owner memilih lokasi ("Lihat Detail Lokasi"). Daftar lokasi dan
  riwayat tidak diulang di beranda. Detail lokasi owner interaktif
  pindah lokasi: sidebar daftar semua lokasi owner pada tanggal yang
  sama (status + kamera normal, lokasi aktif ditandai, yang belum
  dicek tanggal itu ditandai dan membuka laporan terakhirnya, tombol
  lokasi sebelum/berikutnya) di desktop; di HP/tablet daftarnya di
  bawah detail plus pemilih cepat Pindah Lokasi di atas. Owner
  langsung membuka lokasi lain tanpa kembali ke ringkasan; pratinjau
  admin sama persis dan hanya lokasi owner yang sama; navigasi tidak
  ikut cetak A4. Saat scroll detail, menu pindah lokasi tetap
  terlihat sticky: sidebar desktop dan pemilih cepat HP/tablet
  menempel di bawah header. Menu owner profesional:
  Ringkasan Laporan, Data Lokasi CCTV, Riwayat Laporan, Panduan Laporan,
  Hubungi Kami, Keluar. Data Lokasi CCTV owner (#/lokasi, disetujui
  Diyan 18 Des 2026; pratinjau admin #/lihat-owner/<id>/lokasi persis
  sama, hanya lokasi owner itu): kartu per lokasi milik owner yang
  login saja berisi nama lokasi, area, jenis sistem CCTV, jumlah +
  nama kamera, perangkat terpasang, media penyimpanan, catatan untuk
  owner, status + tanggal laporan terakhir, tombol Lihat Laporan
  Terakhir ke detail; pencarian nama/area/sistem/kamera bila lokasi
  >1. Beranda Laporan Terakhir tetap pertama dan tidak ditumpuki data
  Shortcut tampilan ala File Explorer (ikon + label Kartu/Daftar/
  Tabel, segmen aktif jelas, sentuh >=48px) sama persis di Data
  Lokasi CCTV Saya dan Riwayat Laporan owner; pilihan tersimpan
  terpisah per halaman di perangkat owner (localStorage
  laporanGtgTampilanLokasiOwner / laporanGtgTampilanRiwayatOwner),
  tidak mengubah data server, pratinjau admin sama persis. Data
  Lokasi: Kartu seperti semula, Daftar ringkas satu baris per lokasi
  (nama/area/sistem/jumlah kamera/status/terakhir dicek + aksi),
  Tabel/Detail kolom lokasi/area/sistem/kamera/perangkat/
  penyimpanan/terakhir dicek/status/aksi (HP digeser menyamping,
  tidak terpotong); ketiga tampilan mengambil field aman lewat satu
  infoLokasiOwner() supaya field admin/rahasia tidak bocor. Riwayat
  Kartu/Daftar/Tabel dirapikan visualnya (hierarki tanggal/status/
  lokasi jelas, ringkasan dibatasi 1-2 baris, kamera normal + aksi
  konsisten, tabel kepala jelas + baris hover + aksi 48px) dengan
  filter/pencarian/urutan dan data yang sama.
  lokasi. Halaman ini hanya mengambil field aman owner satu-satu
  (perangkat/penyimpanan/catatanOwner): catatan admin, aplikasi/nama
  akun admin, Catatan Rahasia Admin, dan kode owner tidak pernah
  dirender di sini, termasuk pratinjau admin yang datanya memuat field
  admin; server tetap menyaring lokasi + detailAlat owner.
  Riwayat Laporan owner profesional: pencarian + filter
  tanggal/kondisi/lokasi + urutan terbaru/terlama + Reset Filter,
  tampilan Kartu/Daftar/Tabel bisa diganti dan pilihan tersimpan di
  browser owner (filter tidak tersimpan). Pratinjau admin memakai tampilan yang sama persis. Owner juga punya
  lembar A4 per tanggal (#/a4/<iso>, pratinjau admin
  #/lihat-owner/<id>/a4/<iso>) yang SAMA PERSIS dengan laporan
  ringkas admin per tanggal (#/tanggal/<iso>): satu pembuat lembar
  lembarRingkasTanggal dipakai admin dan owner, bedanya hanya
  cakupan lokasi (owner hanya lokasi miliknya). Lembar A4 HANYA
  menampilkan lokasi yang dicek pada tanggal itu; lokasi belum
  dicek tidak tampil di A4 (tetap ditandai di ringkasan beranda).
  Penjelasan di atas lembar A4 owner wajib profesional dan ringkas:
  sebut ringkasan hasil pengecekan pada tanggal tersebut yang
  mencakup lokasi owner yang diperiksa pada tanggal itu, lalu
  fungsi Unduh (simpan PDF) / Print (cetak) dan tip singkat
  menonaktifkan "Header dan footer" bila tanggal/alamat situs
  masih muncul di tepi kertas. JANGAN tulis "sama seperti laporan
  admin" atau "berisi semua lokasi Anda" ke owner (koreksi Diyan
  17 Des 2026) — owner tidak perlu tahu laporan admin dan lembar
  hanya berisi lokasi yang dicek tanggal itu. Tombol laporan owner: yang dipendekkan HANYA "Print A4" menjadi "Print" dan "Unduh PDF"/"Unduh A4" menjadi "Unduh" (tab Tindak Lanjut, lembar A4, detail lokasi, Panduan; jangan "Print A4"/"Unduh PDF"/"Cetak"). Tombol beranda kartu ringkasan TETAP "Unduh Ringkasan Laporan" + keterangan kecil "Tanggal <tanggal> \u2022 PDF A4" \u2014 JANGAN dipendekkan menjadi "Unduh" saja (koreksi Diyan 17 Des 2026); owner Print/Unduh
  sendiri, hanya lembar itu yang tercetak bersih. Tautan laporan
  yang dibuka tamu (#/a4/<iso>, #/tanggal/<iso>, detail, bermasalah)
  diingat dan sesudah kode owner benar owner langsung dibawa ke
  tautan itu, bukan beranda. Rekomendasi tampil selalu sesuai
  status lewat rekomendasiTampil() (termasuk laporan lama):
  bermasalah/perlu perhatian + rekomendasi kosong/"ok" = tindak
  lanjut otomatis dari temuan kamera, tidak pernah "Tidak ada
  perbaikan"; normal + "ok/oke/normal/aman"/kosong = kalimat
  standar Dipantau saja. Tabel di dalam lembar A4 (ringkas per
  lokasi, tindak lanjut, kondisi tiap kamera; kelas tabel-kartu-hp +
  data-label per sel) di HP (<=760px) tampil sebagai kartu per
  lokasi/kamera bertumpuk berlabel, status utuh, tanpa geser
  menyamping dan tanpa kata patah; desktop tetap tabel dan cetak
  tetap tabel A4 utuh (css/print.css memulihkan display tabel).
  Cetak ringkas css/print.css: 4 kartu
  angka sejajar, kop/tabel rapat, badge utuh, target 5-6 lokasi
  1 halaman A4; kalimat "klik" di lembar hanya tampil di layar,
  di PDF diganti ajakan membuka tautan laporan.
  Anti-dobel laporan: satu lokasi satu tanggal hanya satu laporan.
  Form Input Laporan memberi tanda lokasi yang sudah ada laporan
  pada tanggal terpilih dan langsung mode edit laporan itu;
  server menolak membuat laporan baru lokasi+tanggal yang sama
  (mode edit wajib untuk memperbarui laporan yang ada).
  Halaman Data Lokasi admin menampilkan daftar lokasi dulu (cari +
  tampilan kartu/daftar/tabel bisa diganti, pilihan tersimpan);
  form tambah lokasi dibuka lewat tombol + Tambah Lokasi
  (#/admin/villa/baru), bukan tampil duluan.
  Jenis sistem CCTV bisa di-rename admin sendiri (Data Lokasi CCTV ->
  Atur Jenis Sistem CCTV, #/admin/kategori-cctv): nama + keterangan
  kabel yang dipakai, media/alat perekam, dan umumnya dipakai di
  ketiga jenis (nilai internal analog/ip-poe/smart-wifi tetap, data
  lokasi lama tidak diubah). Tersimpan di app_settings kunci
  laporan_kategori_sistem (tanpa SQL baru), dikirim bersama aksi
  data ke admin + owner, dan nama baru tampil sama di form/daftar
  lokasi admin, ringkasan/riwayat/detail owner, detail laporan, dan
  lembar ringkas A4. Nama ketiga jenis tidak boleh sama, semua kolom
  wajib terisi; ada tombol Kembalikan ke Nama Bawaan.
  Data Owner (#/admin/owner): owner + kode dibuat DULU sebelum lokasi/
  kamera ada (nama, WhatsApp, catatan admin, kode otomatis/custom);
  form lokasi memilih owner dari dropdown Data Owner, kamera mengikuti
  lokasi, satu kode membuka semua lokasi owner itu. Tersimpan di
  app_settings kunci laporan_data_owner (tanpa SQL baru); owner lama
  diturunkan dari nama owner pada lokasi yang sudah ada. Ganti nama
  owner memperbarui semua lokasinya + memindahkan kode custom; hapus
  owner hanya bila tidak punya lokasi. Detail alat per lokasi di form
  lokasi: perangkat, penyimpanan, aplikasi/akun (admin saja), catatan
  untuk owner (tampil di detail laporan owner), catatan admin/note
  teknisi (tidak tampil ke owner, tampil di daftar lokasi + detail
  admin no-print); tersimpan app_settings laporan_detail_lokasi.
  Backup ikut menyimpan data owner + detail alat/catatan dan restore
  mengembalikannya (backup lama = owner diturunkan, detail kosong);
  bersihkan semua data ikut menghapus data owner + detail alat.
  Backup ikut
  menyimpan nama jenis sistem ini dan restore mengembalikannya
  (backup lama tanpa bagian ini = nama bawaan); bersihkan semua data
  tidak menghapus nama jenis sistem (pengaturan admin, bukan data
  pelanggan), backup pengaman tetap menyimpannya.
  Foto bukti bisa lebih dari 1 per laporan lokasi: admin memilih
  beberapa foto sekaligus di langkah 5 Input Pengecekan, foto langsung
  tampil berpratinjau Foto 1, Foto 2, dst. dan otomatis terunggah
  sekaligus tanpa tombol unggah terpisah (bila laporan belum tersimpan,
  foto otomatis ikut terunggah sesudah Simpan Laporan; tombol yang ada
  hanya untuk mencoba lagi foto yang gagal) (maksimal 12
  foto per laporan, batas sama di browser + server), tiap foto
  dikompres di browser lalu diunggah satu per satu mengikuti urutan
  pilihan (urutan tersimpan berurutan, bukan acak); foto yang sama
  tidak digandakan, satu foto gagal tidak membatalkan foto lain.
  Tiap foto bukti punya keterangan sendiri: admin mengisi/mengubahnya
  per foto sebelum unggah, mengedit keterangan foto tersimpan, dan
  menghapus foto tersimpan dengan konfirmasi (file bucket + baris ikut
  terhapus, owner/A4 langsung tidak menampilkannya)
  (langkah 5 + detail admin, kontrol edit no-print); keterangan tampil
  ke owner di detail dan lembar A4, ikut backup/restore. Galeri foto tersimpan tampil di form admin; pilihan foto HP disimpan
  di memori halaman (tidak hilang saat Simpan Laporan menggambar ulang
  form, foto gagal tetap dipilih untuk dicoba lagi), pesan unggah tampil
  di langkah 5, status laporan belum/sudah tersimpan dijelaskan di
  langkah 5, HEIC/type kosong dikenali dari akhiran nama, dan bar
  Simpan melayang tidak menutupi langkah 5 di HP; detail owner/admin
  menampilkan semua foto bernomor (klik = lightbox membesar di halaman
  yang sama: zoom cubit/roda/klik dua kali, geser saat diperbesar,
  foto sebelum/berikutnya, keterangan, tutup; panel lightbox selalu
  pas layar PC/HP: baris foto minmax(0,1fr), gambar absolut di tengah
  panggung maks 100%x100% utuh tidak terpotong, kontrol zoom/tutup di
  atas, keterangan dibatasi tingginya) dan lembar
  A4 detail mencetaknya 3 kolom utuh tidak terpotong. Backup ikut
  menyimpan isi semua foto dan restore mengembalikannya.
  Catatan Rahasia Admin per lokasi (form Data Lokasi CCTV, disetujui
  Diyan 18 Des 2026): field "Catatan Rahasia Admin (Username &
  Password)" hanya sesi admin bisa baca/tulis (aksi ambil/simpan-
  catatan-rahasia wajib admin di server); server tidak pernah
  mengirimnya ke owner/tamu dan tidak tampil di laporan owner/A4/
  detail owner/pratinjau owner (data admin hanya menerima penanda
  punyaCatatanRahasia, isi diambil terpisah saat Lihat/Salin).
  Tersimpan TERENKRIPSI AES-256-GCM IV acak per catatan di
  app_settings kunci laporan_catatan_rahasia_admin, kunci turunan
  rahasia server env Vercel yang sudah ada (tanpa env baru); bila
  rahasia server berubah catatan lama tidak bisa dibuka. Tampil
  ter-masking dengan tombol Lihat/Salin/Sembunyikan/Hapus Catatan +
  peringatan jangan bagikan. Backup hanya membawa ciphertext,
  restore mengembalikannya terenkripsi; Bersihkan Semua Data dan
  hapus lokasi menghapusnya. Field catatan admin biasa dan aplikasi/
  akun tetap JANGAN isi password; pengecualian hanya field rahasia ini.
  Aktivitas Owner (menu admin #/admin/aktivitas, hanya admin, disetujui
  Diyan 18 Des 2026, monitoring diperluas hari yang sama): per sesi login
  dicatat waktu login/keluar, durasi sesi, lama tab aktif PERKIRAAN dari
  heartbeat owner tiap 60 detik saat tab terlihat (+ saat pindah halaman,
  throttle server 45 detik, kredit maks 90 detik per heartbeat, jeda
  panjang hanya dikreditkan 60 detik), halaman terakhir dibuka (nama
  ramah + konteks lokasi/tanggal), nama owner, IP, ringkasan perangkat/
  browser, dan riwayat aksi aman: login, membuka Ringkasan/Data Lokasi/
  Riwayat/detail lokasi, Print, Unduh, memberi keputusan (jenis +
  lokasi/tanggal), tanda tangan (tanggal), keluar. Tersimpan di
  app_settings kunci laporan_aktivitas_owner sebagai {sesi, aksi} (tanpa
  SQL baru; bentuk lama daftar sesi tetap terbaca), dipangkas 90 hari,
  maks 1000 sesi + 2000 aksi; lama aktif per hari WITA disimpan untuk
  total hari ini/7 hari. Ringkasan admin: owner sedang aktif perkiraan,
  total sesi, lama aktif hari ini/7 hari, aksi terbaru; pencarian/filter
  owner + shortcut Kartu/Daftar/Tabel. Kode owner, isi laporan, GPS,
  catatan rahasia, dan ketikan owner TIDAK dicatat; IP/perangkat/aksi
  hanya sesi admin (tamu 401, owner 403; heartbeat owner-aktif hanya sesi
  owner, admin/pratinjau tidak tercatat). Login bersamaan tetap tidak
  logout yang lain. Aktivitas TIDAK ikut backup dan ikut terhapus saat
  Bersihkan Semua Data/restore; ganti nama owner memindahkan riwayat
  sesi + aksi, hapus owner menghapusnya.
  Backup & Restore (menu admin #/admin/backup, hanya admin): backup
  JSON lengkap (semua tabel laporan_* + isi file foto base64 + hash
  kode owner custom) disimpan di bucket Storage privat laporan-backup
  dan bisa diunduh admin; file backup pribadi, jangan dibagikan.
  Restore mengganti seluruh data (ID dipertahankan), wajib ketik
  RESTORE, isi backup diperiksa relasi/nilainya sebelum data disentuh.
  Bersihkan Semua Data wajib ketik HAPUS SEMUA. Restore dan hapus
  semua WAJIB membuat backup pengaman utuh dulu di server; backup
  gagal/tidak utuh (foto/kode owner tidak terbaca) = proses batal,
  tidak ada data terhapus. Kode admin env tidak pernah ikut terhapus.
  Tanda tangan: teknisi digambar sekali oleh admin di Ringkasan
  Admin, tersimpan di app_settings kunci laporan_tanda_tangan
  (tanpa SQL baru), tampil otomatis di ringkas/detail/A4. Hanya
  owner yang sudah masuk yang bisa tanda tangan (gambar di HP) untuk
  dokumen satu tanggal laporannya, dari lembar A4/detail; laporan
  tetap bisa dicek tanpa tanda tangan. Sesudah owner tanda tangan
  dokumen tanggal itu TERKUNCI: server menolak edit laporan, unggah/
  edit keterangan/hapus foto, keputusan owner, hapus lokasi, dan
  pindah owner lokasi tersebut; tanda tangan tidak bisa diganti dari
  tampilan mana pun. Salinan tanda tangan teknisi saat penandatanganan
  ikut tersimpan supaya dokumen terkunci tidak berubah. Backup ikut
  menyimpan tanda tangan (backup lama = tanda tangan owner kosong,
  teknisi sekarang tetap); bersihkan semua data menghapus tanda
  tangan owner, tanda tangan teknisi tetap disimpan. Blok tanda
  tangan teknisi (kiri) + owner (kanan) SELALU bersebelahan dua
  kolom sama lebar dan sejajar rapi di web desktop, web HP, dan
  unduh PDF/print A4 (css/print.css mengunci grid dua kolom
  !important supaya mencetak dari HP layar sempit tidak membuatnya
  bertumpuk di bawah); jangan kembalikan jadi satu kolom di HP.
  localStorage hanya untuk mencoba alur data contoh.
- Situs statis tanpa build agar deploy Vercel/Cloudflare Pages sederhana.
- Homepage tidak boleh terasa kosong/loading lama: index.html wajib
  punya kerangka muat di dalam <main> (tampil sebelum JS jalan),
  animasi masuk halaman awal total <0,6 detik (jangan delay
  bertahap panjang dari opacity 0), muatServer meminta status+data
  bersamaan dengan batas waktu, dan aset css/js berversi ?v=
  memakai Cache-Control immutable 1 tahun (vercel.json + _headers)
  sehingga WAJIB menaikkan ?v= di index.html setiap deploy yang
  mengubah css/js, kalau tidak browser memakai aset lama.
- Mobile-first: hamburger + drawer, target sentuh minimal 44–48px,
  input 16px, safe-area, hormati prefers-reduced-motion. Di HP teks
  tombol/tab TIDAK boleh patah di tengah kata: aksi ringkasan owner
  = tombol Unduh selebar kartu + Hubungi Kami di bawahnya (Riwayat Laporan cukup di menu, tidak diulang di kartu/tautan bawah)
  kolom, tab dua kolom sama lebar; jangan pakai overflow-wrap:anywhere
  pada tombol. Beranda owner di HP tampil ringkas rapi (blok akhir
  css/style.css): kartu ringkasan/tanggal/tombol/tab/judul hasil
  pengecekan dipadatkan padding-huruf-jaraknya, target sentuh tetap
  minimal 48px, input tanggal tetap 16px; jangan kembalikan ukuran
  besar yang membuat satu layar HP hanya memuat sedikit isi.
  Halaman awal owner (layar kode owner + kartu ringkasan beranda)
  memakai animasi elegan halus di akhir css/style.css: background
  aurora navy-teal + grid/lingkaran lensa CCTV samar bergerak pelan,
  masuk bertahap, cahaya teal lembut, hover terangkat; wajib mati
  total pada prefers-reduced-motion dan saat cetak.
- Detail laporan harus tetap bisa Print dan Unduh (css/print.css);
  yang tercetak hanya lembar laporan, tanpa header/footer browser
  (tanggal, jam, judul, alamat situs): @page margin 0 + padding lembar.
- Mockup acuan detail: navy gelap, teal, kuning perhatian; jangan ubah
  layout detail tanpa mockup baru yang disetujui Diyan.
- Secret tidak masuk kode/repo. Laporan owner asli bersifat pribadi:
  sebelum data asli tayang, pasang akses terbatas dan tetap noindex.
- Web cadangan Cloudflare (disetujui Diyan 18 Des 2026): alamat
  cadangan terpisah cadangan-laporan.gtg.my.id di Cloudflare Pages,
  web utama laporan.gtg.my.id tetap Vercel, DNS utama tidak diubah.
  Database Supabase + bucket foto SATU sumber, data tidak dobel,
  kode owner/admin sama. Logika API tetap satu file api/laporan.js;
  Cloudflare memanggilnya lewat adaptor tipis functions/api/laporan.js
  (env dari binding Cloudflare, crypto Node disuntikkan adaptor),
  aset statis disalin ke dist/ oleh scripts/siapkan-cloudflare.js
  (kode server tidak tayang statis), /admin di-rewrite _redirects,
  konfigurasi wrangler.toml (nodejs_compat). Env Cloudflare
  SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, LAPORAN_KODE_ADMIN diisi
  Diyan sendiri di dashboard dan nilainya WAJIB persis sama dengan
  Vercel, kalau tidak sesi/kode owner/Catatan Rahasia lama tidak
  bisa dibuka di cadangan. Setiap perbaikan website WAJIB terdeploy
  ke Vercel DAN Cloudflare (push repo yang sama); jangan sampai
  versinya berbeda. Bila Vercel down: kirim alamat cadangan ke
  owner, admin masuk /admin di alamat cadangan, data input langsung
  masuk database yang sama; pindah DNS utama bukan langkah bawaan.
  Panduan langkah Diyan: docs/WEB-CADANGAN-CLOUDFLARE.md. Web
  cadangan tidak menolong bila Supabase down.

## Verifikasi sebelum selesai
- Buka halaman Semua Lokasi, klik tiap lokasi, ganti riwayat tanggal.
- Cek tampilan HP 375/390/430px dan desktop; drawer tidak bocor.
- Print preview A4: hanya lembar laporan tanpa header/footer browser,
  warna status terbaca, jarak tepi kertas tetap aman.
- Jangan klaim live sebelum domain benar-benar menjawab.
