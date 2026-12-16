# Laporan CCTV Villa — GTG COMPUTER

Website report pengecekan CCTV villa untuk owner, domain **laporan.gtg.my.id**.
Pengecekan tiap tanggal **16 dan 30/1**; owner membuka laporan terbaru,
villa bermasalah, laporan per tanggal, dan riwayat sebelumnya.

## Alur sistem
1. **Data villa dibuat sekali** (Admin → Data Villa Baru): nama, area, owner,
   daftar kamera.
2. **Admin Input** tiap tanggal 16 dan 30/1: pilih tanggal → pilih villa →
   tiap item template (kamera, rekaman, penyimpanan, lihat dari HP,
   alat perekam) pilih **OK / Perlu Perhatian / Tidak OK** + catatan →
   **Simpan Laporan**. Ulangi untuk villa berikutnya tanggal yang sama.
3. **Laporan ringkas per tanggal** tersusun otomatis: satu lembar A4 berisi
   semua villa yang dicek tanggal itu, info penting, rekomendasi,
   keputusan owner, kesimpulan, tanda tangan. Print A4 / Unduh PDF.
4. **Owner** membuka beranda: laporan terbaru terakhir paling atas,
   section villa bermasalah/sedang dibahas, lalu semua villa.
   Klik villa = detail persis mockup laporan CCTV villa
   (ringkasan, status kamera, rekaman & penyimpanan, rekomendasi,
   foto bukti, kesimpulan, tanda tangan) + riwayat tanggal.

## Keadaan data (jujur)
- Data tampil sekarang **contoh berlabel**, bukan pelanggan asli.
- Input Admin tersimpan di **browser ini saja** (localStorage) sampai
  database aktif. Ada tombol unduh cadangan JSON di Admin Input.
- Database: satu project Supabase GTG, tabel `laporan_*` terpisah terkunci.
  SQL disiapkan di `supabase/laporan-cctv.sql` (**belum dijalankan**),
  panduan di `docs/DATABASE.md`.
- **Jangan isi data villa asli sebelum akses terbatas dipasang**
  (login admin + tautan/login owner) dan halaman tetap noindex.

## Struktur kode (terbaca manusia)
```
index.html                  kerangka halaman + menu
css/style.css               tampilan layar
css/print.css               tampilan cetak A4 (hanya lembar laporan)
js/data.js                  data contoh + template item cek
js/app.js                   logika: beranda, per tanggal, detail,
                            semua villa, admin input, data villa
supabase/laporan-cctv.sql   SQL tabel laporan_* (dijalankan Diyan)
docs/DATABASE.md            panduan database + akses terbatas
docs/DEPLOY.md              langkah deploy + domain laporan.gtg.my.id
AGENTS.md                   aturan kerja proyek ini
```

## Menjalankan lokal
Buka `index.html` langsung, atau `npx serve .`

## Deploy
Situs statis tanpa build. Siap Vercel (`vercel.json`) atau Cloudflare Pages
(`_headers`). Langkah domain ada di `docs/DEPLOY.md`.
