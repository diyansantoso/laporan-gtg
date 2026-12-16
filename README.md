# Laporan CCTV Villa — GTG COMPUTER

Website report pengecekan CCTV villa untuk owner, domain rencana **laporan.gtg.my.id**.
Pengecekan berkala setiap dua minggu; owner bisa membuka laporan sebelumnya.

## Isi website
- **Semua Villa** (`#/`) — kartu ringkas tiap villa: status terakhir, jumlah kamera
  Normal / Perlu Perhatian / Offline, cek terakhir, kunjungan berikutnya.
- **Detail laporan** (`#/villa/<id>/<indeks>`) — laporan lengkap sesuai mockup:
  ringkasan villa, status kamera, rekaman & penyimpanan, rekomendasi,
  foto bukti, kesimpulan, tanda tangan.
- **Riwayat laporan** — tombol tanggal di atas detail untuk laporan dua mingguan sebelumnya.
- **Print A4 / Unduh PDF** — tombol di detail; Unduh PDF memakai jendela cetak
  (pilih "Save as PDF"), hasil A4 hanya lembar laporan.
- **Cara Membaca** (`#/cara`) — panduan singkat untuk owner.
- Mobile: hamburger + drawer, target sentuh 48px, safe-area.

## Struktur kode (terbaca manusia)
```
index.html      kerangka halaman + menu
css/style.css   tampilan layar
css/print.css   tampilan cetak A4
js/data.js      SEMUA isi laporan (satu tempat mengubah data)
js/app.js       logika halaman (daftar, detail, riwayat, menu)
docs/DEPLOY.md  langkah deploy + domain laporan.gtg.my.id
AGENTS.md       aturan kerja proyek ini
```

## Mengubah / menambah laporan
Edit `js/data.js` saja. Salin satu blok laporan, ganti tanggal dan isinya,
taruh paling atas (terbaru dulu). Data sekarang **contoh, bukan pelanggan asli** —
ganti dengan data villa asli sebelum dibagikan ke owner, dan pertimbangkan
akses terbatas (password/tautan khusus) karena laporan owner bersifat pribadi.

## Menjalankan lokal
Buka `index.html` langsung, atau:
```
npx serve .
```

## Deploy
Situs statis tanpa build. Siap Vercel (`vercel.json`) atau Cloudflare Pages
(`_headers`). Langkah domain ada di `docs/DEPLOY.md`.
