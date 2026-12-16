# AGENTS.md — Laporan CCTV Villa (laporan.gtg.my.id)

Aturan kerja proyek ini untuk agen coding (Hermes/Muse/dll).

## Tujuan
Website report pengecekan CCTV villa untuk owner GTG COMPUTER.
Pengecekan tiap tanggal 16 dan 30/1; owner membuka laporan terbaru,
villa bermasalah, laporan ringkas per tanggal A4, dan riwayat sebelumnya.
Admin: data villa dibuat sekali, lalu pilih tanggal → villa →
OK — Normal / Perlu Perhatian / Tidak OK — Bermasalah per item
   (tiap kamera, putar ulang rekaman, lama rekaman tersimpan, pantau CCTV
   dari HP owner, kondisi alat perekam) + catatan temuan → simpan.

## Aturan isi
- Bahasa sehari-hari untuk owner, tanpa singkatan teknis.
- Status owner hanya: Normal / Perlu Perhatian / Ada Masalah.
  Label admin: OK — Normal / Perlu Perhatian / Tidak OK — Bermasalah.
- Detail teknis (IP, password, model alat) TIDAK tampil di laporan owner.
- Jangan mengarang data villa, harga, atau temuan. Data contoh wajib berlabel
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
  membuka semua villa dengan nama owner yang sama (tulis nama owner
  yang sama pada tiap villanya), dan hanya villa milik owner itu.
  Admin bisa membuat kode owner sendiri yang mudah diingat (Data
  Villa -> Kode Owner), menggantinya, atau kembali ke kode otomatis
  GTG-XXXX; kode custom unik per owner, tidak boleh sama kode admin,
  hanya hash HMAC yang disimpan di app_settings kunci
  laporan_owner_kode (tanpa SQL baru), dan kode otomatis/lama owner
  itu mati begitu kode custom aktif.
  Menu admin cukup 5: Dashboard, Input Laporan, Data Villa, Laporan
  (tab Semua Laporan / Per Tanggal / Semua Villa), Keluar; menu tampil
  besar dengan ikon + keterangan singkat dan tanda menu aktif (drawer HP
  berupa kartu besar). Dashboard admin: ringkasan jadwal + progres,
  4 kartu aksi besar, villa belum dicek bisa diklik langsung ke input.
  Input Laporan: navigasi 5 langkah dan tombol simpan melayang yang
  selalu terlihat beserta ringkasan villa/tanggal/hasil cek. Pratinjau
  tampilan owner bukan menu utama, hanya tombol kecil sesudah laporan
  tersimpan dan di Data Villa. Menu tamu hanya Chat WhatsApp.
  Beranda owner (halaman utama): LAPORAN SINGKAT dulu yang dicek —
  ringkasan tanggal terbaru paling atas, bisa dipilih per tanggal
  laporan (tanggal terbaru urutan pertama, #/tanggal/<iso>); satu
  tanggal satu laporan singkat semua villa owner (satu baris ringkas
  per villa, yang belum dicek tanggal itu ditandai di laporan yang
  sama). Detail villa baru dibuka setelah owner mengklik baris villa
  itu ("Klik untuk Detail Villa"),
  sesudahnya daftar semua villa owner lalu riwayat pengecekan;
  pratinjau admin memakai tampilan yang sama persis. Owner juga punya
  lembar A4 per tanggal (#/a4/<iso>, pratinjau admin
  #/lihat-owner/<id>/a4/<iso>) yang SAMA PERSIS dengan laporan
  ringkas admin per tanggal (#/tanggal/<iso>): satu pembuat lembar
  lembarRingkasTanggal dipakai admin dan owner, bedanya hanya
  cakupan villa (owner hanya villa miliknya; yang belum dicek
  tanggal itu ditandai di tabel yang sama). Tombol "Laporan Ringkas
  A4 — Unduh PDF" di beranda owner; owner Print A4/Unduh PDF
  sendiri, hanya lembar itu yang tercetak bersih.
  Anti-dobel laporan: satu villa satu tanggal hanya satu laporan.
  Form Input Laporan memberi tanda villa yang sudah ada laporan
  pada tanggal terpilih dan langsung mode edit laporan itu;
  server menolak membuat laporan baru villa+tanggal yang sama
  (mode edit wajib untuk memperbarui laporan yang ada).
  Halaman Data Villa admin menampilkan daftar villa dulu (cari +
  tampilan kartu/daftar/tabel bisa diganti, pilihan tersimpan);
  form tambah villa dibuka lewat tombol + Tambah Villa
  (#/admin/villa/baru), bukan tampil duluan.
  localStorage hanya untuk mencoba alur data contoh.
- Situs statis tanpa build agar deploy Vercel/Cloudflare Pages sederhana.
- Mobile-first: hamburger + drawer, target sentuh minimal 44–48px,
  input 16px, safe-area, hormati prefers-reduced-motion.
- Detail laporan harus tetap bisa Print A4 dan Unduh PDF (css/print.css);
  yang tercetak hanya lembar laporan, tanpa header/footer browser
  (tanggal, jam, judul, alamat situs): @page margin 0 + padding lembar.
- Mockup acuan detail: navy gelap, teal, kuning perhatian; jangan ubah
  layout detail tanpa mockup baru yang disetujui Diyan.
- Secret tidak masuk kode/repo. Laporan owner asli bersifat pribadi:
  sebelum data asli tayang, pasang akses terbatas dan tetap noindex.

## Verifikasi sebelum selesai
- Buka halaman Semua Villa, klik tiap villa, ganti riwayat tanggal.
- Cek tampilan HP 375/390/430px dan desktop; drawer tidak bocor.
- Print preview A4: hanya lembar laporan tanpa header/footer browser,
  warna status terbaca, jarak tepi kertas tetap aman.
- Jangan klaim live sebelum domain benar-benar menjawab.
