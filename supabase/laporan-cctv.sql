-- ============================================================
-- LAPORAN CCTV GTG — tabel terpisah di project Supabase GTG
-- (project yang sama dengan it.gtg.my.id, tabel laporan_* saja)
--
-- CARA PAKAI (Diyan): Supabase project GTG -> SQL Editor ->
-- tempel seluruh file ini -> Run. Aman dijalankan ulang.
--
-- KEAMANAN: RLS aktif TANPA policy publik, hak anon/authenticated
-- dicabut. Hanya service_role (server) yang bisa membaca/menulis.
-- Kunci service_role JANGAN masuk kode website/chat; simpan di
-- env Vercel saja. Owner mengakses lewat API server + akses
-- terbatas, bukan langsung ke tabel ini.
-- ============================================================

create extension if not exists pgcrypto;

-- Data villa: dibuat sekali.
create table if not exists public.laporan_villa (
  id          uuid primary key default gen_random_uuid(),
  nama        text not null,
  area        text not null default '',
  owner_nama  text not null default '',
  aktif       boolean not null default true,
  dibuat_pada timestamptz not null default now()
);

-- Kategori + jumlah kamera (aditif, aman dijalankan ulang).
-- analog = CCTV Analog/DVR, ip-poe = IP Camera Pro PoE/NVR,
-- smart-wifi = Smart IP Camera Wi-Fi MicroSD/Cloud.
alter table public.laporan_villa
  add column if not exists kategori_kamera text
    check (kategori_kamera in ('analog','ip-poe','smart-wifi'));
alter table public.laporan_villa
  add column if not exists jumlah_kamera int
    check (jumlah_kamera between 1 and 64);

-- Daftar kamera tiap villa: dibuat sekali, dipakai tiap laporan.
create table if not exists public.laporan_kamera (
  id         uuid primary key default gen_random_uuid(),
  villa_id   uuid not null references public.laporan_villa(id) on delete cascade,
  lokasi     text not null,
  urutan     int  not null default 0,
  aktif      boolean not null default true,
  unique (villa_id, lokasi)
);

-- Satu baris = satu villa dicek pada satu tanggal (jadwal 16 dan 30/1).
create table if not exists public.laporan_cek (
  id                    uuid primary key default gen_random_uuid(),
  villa_id              uuid not null references public.laporan_villa(id) on delete cascade,
  tanggal               date not null,
  jam                   text not null default '',
  teknisi               text not null default 'Diyan Santoso',
  status_keseluruhan    text not null default 'normal'
                        check (status_keseluruhan in ('normal','perhatian','offline')),
  ringkasan             text not null default '',
  kesimpulan            text not null default '',
  fokus_berikutnya      text not null default '',
  kunjungan_berikutnya  date,
  keputusan_owner       text check (keputusan_owner in ('setuju','ditunda')),
  dibuat_pada           timestamptz not null default now(),
  diubah_pada           timestamptz not null default now(),
  unique (villa_id, tanggal)
);

-- Hasil cek per item template: kamera + rekaman/penyimpanan/HP/perekam.
-- status: normal = OK, perhatian, offline = Tidak OK.
create table if not exists public.laporan_item (
  id        uuid primary key default gen_random_uuid(),
  cek_id    uuid not null references public.laporan_cek(id) on delete cascade,
  jenis     text not null check (jenis in ('kamera','rekaman','penyimpanan','lihat_hp','alat_perekam')),
  nama      text not null,
  status    text not null default 'normal'
            check (status in ('normal','perhatian','offline')),
  nilai     text not null default '',
  catatan   text not null default '',
  urutan    int  not null default 0,
  unique (cek_id, jenis, nama)
);

create table if not exists public.laporan_rekomendasi (
  id      uuid primary key default gen_random_uuid(),
  cek_id  uuid not null references public.laporan_cek(id) on delete cascade,
  teks    text not null,
  kapan   text not null default 'Berikutnya'
          check (kapan in ('Segera','Berikutnya','Pantau')),
  urutan  int  not null default 0
);

-- Foto bukti: simpan path di Supabase Storage bucket privat,
-- bukan URL publik. Bucket dibuat terpisah (lihat docs/DATABASE.md).
create table if not exists public.laporan_foto (
  id           uuid primary key default gen_random_uuid(),
  cek_id       uuid not null references public.laporan_cek(id) on delete cascade,
  keterangan   text not null default '',
  storage_path text not null,
  urutan       int  not null default 0
);

create index if not exists laporan_cek_tanggal_idx on public.laporan_cek (tanggal desc);
create index if not exists laporan_cek_villa_idx   on public.laporan_cek (villa_id, tanggal desc);
create index if not exists laporan_item_cek_idx    on public.laporan_item (cek_id, urutan);

-- Kunci semua tabel: RLS aktif, tanpa policy = anon/authenticated
-- tidak bisa membaca/menulis apa pun. Hanya service_role server.
alter table public.laporan_villa       enable row level security;
alter table public.laporan_kamera      enable row level security;
alter table public.laporan_cek         enable row level security;
alter table public.laporan_item        enable row level security;
alter table public.laporan_rekomendasi enable row level security;
alter table public.laporan_foto        enable row level security;

revoke all on public.laporan_villa, public.laporan_kamera, public.laporan_cek,
  public.laporan_item, public.laporan_rekomendasi, public.laporan_foto
  from anon, authenticated;
grant all on public.laporan_villa, public.laporan_kamera, public.laporan_cek,
  public.laporan_item, public.laporan_rekomendasi, public.laporan_foto
  to service_role;

comment on table public.laporan_cek is
  'Laporan CCTV per villa per tanggal (16 dan 30/1). Akses hanya service_role server.';
