-- ============================================================
-- LAPORAN CCTV GTG — SQL ADITIF: kategori + jumlah kamera
-- ------------------------------------------------------------
-- CARA PAKAI (Diyan): Supabase project GTG -> SQL Editor ->
-- tempel seluruh file ini -> Run. Aman dijalankan ulang.
-- Tanpa SQL ini villa tetap bisa disimpan, tetapi kategori dan
-- jumlah kamera belum masuk database.
-- ============================================================

alter table public.laporan_villa
  add column if not exists kategori_kamera text
    check (kategori_kamera in ('analog','ip-poe','smart-wifi'));

alter table public.laporan_villa
  add column if not exists jumlah_kamera int
    check (jumlah_kamera between 1 and 64);

comment on column public.laporan_villa.kategori_kamera is
  'analog=CCTV Analog/DVR, ip-poe=IP Camera Pro PoE/NVR, smart-wifi=Smart IP Camera Wi-Fi MicroSD/Cloud';
comment on column public.laporan_villa.jumlah_kamera is
  'Jumlah kamera villa (1-64); nama kamera di laporan_kamera, bawaan Cam 1, Cam 2, dst.';
