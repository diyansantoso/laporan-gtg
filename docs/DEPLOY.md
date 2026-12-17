# Deploy & Domain laporan.gtg.my.id

Situs statis tanpa build. Pilih SATU jalur: Vercel (disarankan, sama seperti
it.gtg.my.id) atau Cloudflare Pages. DNS tidak diubah sebelum Diyan setuju.

## Jalur A — Vercel (disarankan)
1. Buka vercel.com → Add New → Project → Import repo `diyansantoso/laporan-gtg`.
2. Framework Preset: Other. Build Command kosong, Output Directory kosong (root).
3. Deploy. Cek alamat `*.vercel.app` yang diberikan: halaman Semua Lokasi tampil,
   klik lokasi, riwayat, Print/Unduh.
4. Project → Settings → Domains → Add `laporan.gtg.my.id`.
   Vercel menampilkan record DNS yang harus dibuat (biasanya CNAME
   `laporan` → `cname.vercel-dns.com`; ikuti persis yang tampil di layar).
5. Di Cloudflare DNS gtg.my.id, tambah record sesuai langkah 4.
   Untuk Vercel, proxy Cloudflare sebaiknya DNS only (awan abu-abu)
   agar sertifikat Vercel terbit tanpa bentrok.
6. Tunggu beberapa menit, buka https://laporan.gtg.my.id dan verifikasi
   halaman + detail + print. Baru bagikan ke owner.

## Jalur B — Cloudflare Pages
1. Cloudflare Dashboard → Workers & Pages → Create → Pages →
   Connect to Git → repo `diyansantoso/laporan-gtg`.
2. Build command kosong, build output directory `/` (root).
3. Deploy, cek alamat `*.pages.dev`.
4. Custom domains → Set up a domain → `laporan.gtg.my.id`.
   Karena DNS gtg.my.id sudah di Cloudflare, record dibuat otomatis
   setelah Diyan menyetujui di dashboard.
5. Verifikasi https://laporan.gtg.my.id seperti di atas.

## Catatan penting
- `vercel.json` dan `_headers` sudah disiapkan: halaman noindex
  (laporan owner tidak untuk Google) dan header keamanan dasar.
- Data sekarang contoh berlabel; input Admin masih localStorage browser.
  Sebelum data lokasi asli tayang: jalankan SQL `supabase/laporan-cctv.sql`
  di project Supabase GTG, bangun API server, dan pasang akses terbatas
  (login admin + tautan/login owner, atau Cloudflare Access).
  Panduan: `docs/DATABASE.md`.
- Update kode: commit + push repo ini; Vercel/Cloudflare deploy otomatis.
