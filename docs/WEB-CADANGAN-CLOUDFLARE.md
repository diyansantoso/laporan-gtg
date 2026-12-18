# Web Cadangan Laporan CCTV di Cloudflare

Web utama tetap **laporan.gtg.my.id** di Vercel. Web cadangan ini
alamat darurat bila Vercel down, memakai database Supabase dan
bucket foto yang sama, jadi data tidak dobel dan kode owner/admin
tetap sama.

Alamat cadangan yang direncanakan: **cadangan-laporan.gtg.my.id**

## Cara kerjanya

- Repo yang sama (`diyansantoso/laporan-gtg`) dideploy ke dua tempat:
  Vercel (utama) dan Cloudflare Pages (cadangan).
- Logika API tetap satu file `api/laporan.js`. Di Cloudflare, adaptor
  tipis `functions/api/laporan.js` meneruskannya, jadi tidak ada dua
  logika yang bisa berbeda.
- Aset tampilan disalin ke `dist/` oleh
  `scripts/siapkan-cloudflare.js`; kode server tidak ikut tayang
  sebagai file statis.
- Setiap perbaikan website sesudah ini harus terdeploy ke Vercel DAN
  Cloudflare (push repo yang sama memicu keduanya bila Cloudflare
  sudah tersambung ke GitHub).

## Langkah Diyan di dashboard Cloudflare (sekali saja)

1. Buka dash.cloudflare.com, masuk akun yang memegang domain gtg.my.id.
2. Menu **Workers & Pages** → **Create** → tab **Pages** →
   **Connect to Git** → pilih repo `diyansantoso/laporan-gtg`.
3. Isi pengaturan build persis begini:
   - Project name: `laporan-gtg-cadangan`
   - Production branch: `main`
   - Build command: `node scripts/siapkan-cloudflare.js`
   - Build output directory: `dist`
4. Klik **Save and Deploy**, tunggu sampai selesai. Alamat sementara
   `laporan-gtg-cadangan.pages.dev` akan muncul; jangan bagikan dulu.
5. Buka project → **Settings** → **Environment variables** →
   **Add variable** untuk Production, tiga variabel ini. Nilainya
   salin PERSIS sama dari Vercel (Project laporan-gtg → Settings →
   Environment Variables). Jangan kirim nilainya ke chat.
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY` (tandai sebagai secret/encrypt)
   - `LAPORAN_KODE_ADMIN` (tandai sebagai secret/encrypt)

   Penting: nilai secret harus persis sama dengan Vercel. Bila
   berbeda, sesi login, kode owner, dan Catatan Rahasia Admin lama
   tidak bisa dibuka di web cadangan.
6. Sesudah env terisi: **Deployments** → deployment terakhir →
   **Retry deployment** (atau push commit baru), supaya env terbaca.
7. Buka alamat `*.pages.dev` tadi dan uji: halaman awal hanya form
   kode owner, login owner, Data Lokasi CCTV, Riwayat Laporan, foto,
   Print/Unduh, lalu `/admin` login admin dan menu Aktivitas Owner.
8. Bila uji lulus: project → **Custom domains** → **Set up a custom
   domain** → isi `cadangan-laporan.gtg.my.id` → **Continue** →
   **Activate domain**. Karena DNS gtg.my.id sudah di Cloudflare,
   record dibuat otomatis. Domain utama laporan.gtg.my.id TIDAK diubah.
9. Buka https://cadangan-laporan.gtg.my.id dan ulangi uji singkat
   langkah 7. Baru alamat ini siap jadi darurat.

## Bila Vercel down

1. Pastikan dulu yang down memang Vercel, bukan internet sendiri:
   buka laporan.gtg.my.id dari HP memakai data seluler.
2. Kirim alamat https://cadangan-laporan.gtg.my.id ke owner yang
   perlu membuka laporan. Kode owner mereka tetap sama.
3. Admin juga masuk lewat https://cadangan-laporan.gtg.my.id/admin
   dengan kode admin yang sama.
4. Data yang diinput dari web cadangan langsung tersimpan di database
   yang sama, jadi saat Vercel pulih tidak ada yang perlu disalin.
5. Pindah DNS domain utama tidak perlu. Bila suatu saat ingin domain
   utama diarahkan ke Cloudflare, itu keputusan terpisah dan harus
   diuji dulu.

## Batasnya

- Bila Supabase yang down, web utama dan cadangan sama-sama tidak
  bisa membaca data. Itu ditangani backup database + Backup &
  Restore aplikasi, bukan web cadangan.
- Sesi login di web cadangan terpisah dari web utama (cookie per
  alamat), jadi owner/admin masuk lagi sekali di alamat cadangan.
