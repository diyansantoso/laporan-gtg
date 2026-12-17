// ============================================================
// DATA CONTOH LAPORAN CCTV — BUKAN PELANGGAN ASLI
// Data lokasi asli nanti masuk lewat menu Input Laporan (Admin) dan
// database Supabase GTG (lihat docs/DATABASE.md + supabase/).
// Jadwal laporan: tanggal 16 dan 30/1 setiap bulan.
// ============================================================

const KONTAK = {
  namaUsaha: "GTG COMPUTER",
  tagline: "IT Support Canggu, Bali",
  whatsappTampil: "085738127969",
  whatsappLink: "https://wa.me/6285738127969",
};

// Status hasil pengecekan CCTV di lokasi:
// "normal" = OK, berfungsi baik · "perhatian" = masih berfungsi,
// perlu dipantau/ditindaklanjuti · "offline" = Tidak OK, bermasalah.
const LABEL_STATUS = {
  normal: "Normal",
  perhatian: "Perlu Perhatian",
  offline: "Ada Masalah",
};
const LABEL_OK = {
  normal: "OK — Normal",
  perhatian: "Perlu Perhatian",
  offline: "Tidak OK — Bermasalah",
};
// Waktu tindak lanjut rekomendasi, ditulis jelas untuk owner.
const LABEL_KAPAN = {
  "Segera": "Segera ditindaklanjuti",
  "Berikutnya": "Kunjungan berikutnya",
  "Pantau": "Dipantau saja",
};

// Pilihan jenis sistem CCTV saat data lokasi dibuat (sekali).
// Nama + keterangan kabel/perekam/pemakaian di bawah adalah bawaan;
// admin bisa mengubahnya sendiri dari Data Lokasi CCTV -> Atur Jenis
// Sistem CCTV. Hasil ubahan disimpan server (app_settings) dan
// diterapkan ke daftar ini setiap data dimuat, jadi nama baru tampil
// sama di admin, owner, detail, dan laporan A4. Nilai internal
// (analog/ip-poe/smart-wifi) tidak berubah supaya data lokasi lama
// tetap menunjuk jenis yang sama.
const KATEGORI_KAMERA = [
  { nilai: "analog", nama: "CCTV Analog",
    kabel: "Kabel Koaksial + Kabel Power", perekam: "DVR (wajib)",
    target: "Rumah/lokasi dengan sistem lama", ringkas: "CCTV Analog \u00b7 DVR" },
  { nilai: "ip-poe", nama: "IP Camera Pro (PoE)",
    kabel: "1 Kabel LAN (data + listrik)", perekam: "NVR (wajib)",
    target: "Kantor, gudang, lokasi besar, area luas", ringkas: "IP Camera Pro (PoE) \u00b7 NVR" },
  { nilai: "smart-wifi", nama: "Smart IP Camera",
    kabel: "Tanpa kabel data (Wi-Fi) + kabel adaptor / baterai",
    perekam: "MicroSD / Cloud (opsional ke NVR)",
    target: "Rumah, toko kecil, lokasi kecil", ringkas: "Smart IP Camera \u00b7 MicroSD / Cloud" },
];
const KATEGORI_KAMERA_BAWAAN = KATEGORI_KAMERA.map((k) => ({ ...k }));
function ringkasKategori(k) {
  // Label singkat laporan: nama + media perekam tanpa keterangan
  // dalam kurung, mis. "CCTV Analog \u00b7 DVR".
  const perekam = String(k.perekam || "").split("(")[0].trim();
  return perekam ? `${k.nama} \u00b7 ${perekam}` : k.nama;
}
function terapkanKategoriSistem(daftar) {
  if (!Array.isArray(daftar)) return;
  for (const bawaan of KATEGORI_KAMERA_BAWAAN) {
    const k = KATEGORI_KAMERA.find((x) => x.nilai === bawaan.nilai);
    const ubahan = daftar.find((x) => x && x.nilai === bawaan.nilai);
    const sumber = ubahan || bawaan;
    for (const kolom of ["nama", "kabel", "perekam", "target"]) {
      const nilai = String(sumber[kolom] || "").trim();
      if (nilai) k[kolom] = nilai;
    }
    k.ringkas = ringkasKategori(k);
  }
}
function kategoriKamera(nilai) {
  return KATEGORI_KAMERA.find((k) => k.nilai === nilai) || null;
}

// Item template selain kamera, dicek di setiap lokasi.
const ITEM_SISTEM = [
  { kunci: "rekaman", nama: "Putar ulang hasil rekaman",
    nilaiOk: "Bisa diputar ulang",
    keteranganOk: "Rekaman hari ini dan sebelumnya bisa dibuka kembali.",
    petunjukCatatan: "Catatan temuan, mis. rekaman kemarin tidak bisa dibuka" },
  { kunci: "penyimpanan", nama: "Lama rekaman tersimpan",
    nilaiOk: "Tersimpan normal",
    keteranganOk: "Ruang penyimpanan rekaman dalam keadaan sehat.",
    petunjukCatatan: "Catatan temuan, mis. rekaman hanya tersimpan 3 hari" },
  { kunci: "lihatHp", nama: "Pantau CCTV dari HP owner",
    nilaiOk: "Bisa dipantau dari HP",
    keteranganOk: "Semua kamera bisa dilihat dari HP, koneksi internet stabil.",
    petunjukCatatan: "Catatan temuan, mis. aplikasi HP tidak bisa terhubung" },
  { kunci: "alatPerekam", nama: "Kondisi alat perekam (DVR/NVR)",
    nilaiOk: "Berfungsi normal",
    keteranganOk: "Alat perekam menyala normal, tidak panas, area perangkat rapi.",
    petunjukCatatan: "Catatan temuan, mis. alat perekam panas atau sering mati" },
];

function kamera(lokasi, status, keterangan) { return { lokasi, status, keterangan }; }
function sistem(status, nilai, keterangan) { return { status, nilai, keterangan }; }

// laporan: tanggalISO dipakai pengelompokan per tanggal.
const VILLA_CONTOH = [
  {
    id: "villa-contoh-a", nama: "Lokasi Contoh A", area: "Canggu, Bali (contoh)", owner: "Owner contoh", kategoriKamera: "analog", jumlahKamera: 8,
    detailAlat: { perangkat: "DVR Dahua 8 Channel (contoh)", penyimpanan: "HDD 1 TB (contoh)",
      aplikasiAkun: "Aplikasi DMSS, akun atas nama owner (contoh)",
      catatanOwner: "Rekaman tersimpan sekitar 14 hari (contoh).",
      catatanAdmin: "Catatan admin contoh, tidak tampil ke owner." },
    laporan: [
      {
        tanggalISO: "2026-12-16", tanggal: "16 Des 2026", jam: "10.00–11.00 WITA",
        teknisi: "Diyan Santoso", kunjunganBerikutnya: "30 Des 2026",
        ringkasan: "CCTV masih berfungsi dan merekam. Ada 1 kamera offline dan 1 kamera buram saat malam yang perlu ditindaklanjuti.",
        kamera: [
          kamera("Gerbang depan", "normal", "Gambar jelas siang dan malam."),
          kamera("Parkir", "normal", "Gambar jelas, arah kamera tepat."),
          kamera("Ruang tamu", "normal", "Gambar jelas."),
          kamera("Kolam renang", "perhatian", "Buram saat malam, lensa kotor. Sudah dibersihkan, dicek lagi berikutnya."),
          kamera("Dapur", "normal", "Gambar jelas."),
          kamera("Gudang belakang", "offline", "Tidak tampil di monitor. Kabel/konektor perlu diganti, menunggu persetujuan owner."),
          kamera("Teras lantai 2", "normal", "Gambar jelas."),
          kamera("Jalan masuk staf", "normal", "Gambar jelas."),
        ],
        rekaman: sistem("normal", "Bisa diputar ulang", "Rekaman hari ini dan sebelumnya bisa dibuka kembali."),
        penyimpanan: { ...sistem("normal", "± 21 hari", "Ruang penyimpanan rekaman dalam keadaan sehat."), persen: 78 },
        lihatHp: sistem("normal", "Bisa dipantau dari HP", "Semua kamera bisa dilihat dari HP, koneksi internet stabil."),
        alatPerekam: sistem("normal", "Berfungsi normal", "Alat perekam menyala normal, tidak panas, area perangkat rapi."),
        rekomendasi: [
          { teks: "Ganti kabel/konektor kamera gudang belakang agar gambar tampil lagi. Perkiraan biaya ditulis setelah survey.", kapan: "Segera ditindaklanjuti", kelas: "offline" },
          { teks: "Cek lagi gambar malam kamera kolam renang pada kunjungan berikutnya.", kapan: "Kunjungan berikutnya", kelas: "perhatian" },
        ],
        fokusBerikutnya: "gudang + kolam. Barang dibawa: konektor & kabel cadangan.",
        kesimpulan: "Perlu Perhatian. Sistem CCTV di lokasi ini masih berfungsi dan merekam. Satu kamera offline menunggu persetujuan perbaikan, satu kamera dipantau kunjungan berikutnya. Rekaman, penyimpanan, dan akses HP tidak ada masalah.",
      },
      {
        tanggalISO: "2026-12-01", tanggal: "1 Des 2026", jam: "10.00–10.45 WITA",
        teknisi: "Diyan Santoso", kunjunganBerikutnya: "16 Des 2026",
        ringkasan: "Semua kamera tampil dan merekam. Tidak ada temuan yang perlu ditindaklanjuti.",
        kamera: ["Gerbang depan","Parkir","Ruang tamu","Kolam renang","Dapur","Gudang belakang","Teras lantai 2","Jalan masuk staf"]
          .map((n) => kamera(n, "normal", "Gambar jelas.")),
        rekaman: sistem("normal", "Bisa diputar ulang", "Rekaman hari ini dan sebelumnya bisa dibuka kembali."),
        penyimpanan: { ...sistem("normal", "± 21 hari", "Ruang penyimpanan rekaman dalam keadaan sehat."), persen: 80 },
        lihatHp: sistem("normal", "Bisa dipantau dari HP", "Semua kamera bisa dilihat dari HP, koneksi internet stabil."),
        alatPerekam: sistem("normal", "Berfungsi normal", "Alat perekam menyala normal, tidak panas, area perangkat rapi."),
        rekomendasi: [{ teks: "Tidak ada perbaikan. Lanjutkan pengecekan rutin.", kapan: "Dipantau saja", kelas: "normal" }],
        fokusBerikutnya: "pengecekan rutin semua kamera.",
        kesimpulan: "Normal. Semua kamera berfungsi, rekaman dan akses HP tidak ada masalah.",
      },
      {
        tanggalISO: "2026-11-16", tanggal: "16 Nov 2026", jam: "09.30–10.15 WITA",
        teknisi: "Diyan Santoso", kunjunganBerikutnya: "1 Des 2026",
        ringkasan: "Satu kamera perlu dibersihkan lensanya. Sisanya normal dan merekam.",
        kamera: [
          kamera("Gerbang depan", "normal", "Gambar jelas siang dan malam."),
          kamera("Parkir", "perhatian", "Lensa berdebu, sudah dibersihkan saat kunjungan."),
          kamera("Ruang tamu", "normal", "Gambar jelas."),
          kamera("Kolam renang", "normal", "Gambar jelas."),
          kamera("Dapur", "normal", "Gambar jelas."),
          kamera("Gudang belakang", "normal", "Gambar jelas."),
          kamera("Teras lantai 2", "normal", "Gambar jelas."),
          kamera("Jalan masuk staf", "normal", "Gambar jelas."),
        ],
        rekaman: sistem("normal", "Bisa diputar ulang", "Rekaman hari ini dan sebelumnya bisa dibuka kembali."),
        penyimpanan: { ...sistem("normal", "± 20 hari", "Ruang penyimpanan rekaman dalam keadaan sehat."), persen: 82 },
        lihatHp: sistem("normal", "Bisa dipantau dari HP", "Semua kamera bisa dilihat dari HP, koneksi internet stabil."),
        alatPerekam: sistem("normal", "Berfungsi normal", "Alat perekam menyala normal, tidak panas, area perangkat rapi."),
        rekomendasi: [{ teks: "Pantau kamera parkir, bersihkan lensa berkala.", kapan: "Dipantau saja", kelas: "normal" }],
        fokusBerikutnya: "kamera parkir + pengecekan rutin.",
        kesimpulan: "Perlu Perhatian ringan. Lensa kamera parkir sudah dibersihkan, sistem merekam normal.",
      },
    ],
  },
  {
    id: "villa-contoh-b", nama: "Rumah Contoh B", area: "Denpasar, Bali (contoh)", owner: "Owner contoh", kategoriKamera: "smart-wifi", jumlahKamera: 6,
    laporan: [
      {
        tanggalISO: "2026-12-16", tanggal: "16 Des 2026", jam: "13.00–13.40 WITA",
        teknisi: "Diyan Santoso", kunjunganBerikutnya: "30 Des 2026",
        ringkasan: "Semua kamera tampil dan merekam. Rekaman dan akses HP normal.",
        kamera: ["Gerbang","Halaman depan","Ruang keluarga","Dapur","Garasi","Belakang rumah"]
          .map((n) => kamera(n, "normal", "Gambar jelas.")),
        rekaman: sistem("normal", "Bisa diputar ulang", "Rekaman hari ini dan sebelumnya bisa dibuka kembali."),
        penyimpanan: { ...sistem("normal", "± 30 hari", "Ruang penyimpanan rekaman dalam keadaan sehat."), persen: 65 },
        lihatHp: sistem("normal", "Bisa dipantau dari HP", "Semua kamera bisa dilihat dari HP, koneksi internet stabil."),
        alatPerekam: sistem("normal", "Berfungsi normal", "Alat perekam menyala normal, tidak panas, area perangkat rapi."),
        rekomendasi: [{ teks: "Tidak ada perbaikan. Lanjutkan pengecekan rutin.", kapan: "Dipantau saja", kelas: "normal" }],
        fokusBerikutnya: "pengecekan rutin semua kamera.",
        kesimpulan: "Normal. Semua kamera berfungsi dan merekam, tidak ada masalah.",
      },
      {
        tanggalISO: "2026-12-01", tanggal: "1 Des 2026", jam: "13.00–13.35 WITA",
        teknisi: "Diyan Santoso", kunjunganBerikutnya: "16 Des 2026",
        ringkasan: "Semua kamera tampil dan merekam.",
        kamera: ["Gerbang","Halaman depan","Ruang keluarga","Dapur","Garasi","Belakang rumah"]
          .map((n) => kamera(n, "normal", "Gambar jelas.")),
        rekaman: sistem("normal", "Bisa diputar ulang", "Rekaman hari ini dan sebelumnya bisa dibuka kembali."),
        penyimpanan: { ...sistem("normal", "± 30 hari", "Ruang penyimpanan rekaman dalam keadaan sehat."), persen: 67 },
        lihatHp: sistem("normal", "Bisa dipantau dari HP", "Semua kamera bisa dilihat dari HP, koneksi internet stabil."),
        alatPerekam: sistem("normal", "Berfungsi normal", "Alat perekam menyala normal, tidak panas, area perangkat rapi."),
        rekomendasi: [{ teks: "Tidak ada perbaikan.", kapan: "Dipantau saja", kelas: "normal" }],
        fokusBerikutnya: "pengecekan rutin semua kamera.",
        kesimpulan: "Normal. Tidak ada masalah.",
      },
    ],
  },
  {
    id: "villa-contoh-c", nama: "Lokasi Contoh C", area: "Badung, Bali (contoh)", owner: "Owner contoh", kategoriKamera: "ip-poe", jumlahKamera: 8,
    laporan: [
      {
        tanggalISO: "2026-12-16", tanggal: "16 Des 2026", jam: "09.00–10.00 WITA",
        teknisi: "Diyan Santoso", kunjunganBerikutnya: "30 Des 2026",
        ringkasan: "Rekaman hanya tersimpan ± 9 hari, lebih pendek dari biasanya. Semua kamera tampil.",
        kamera: ["Gerbang depan","Parkir","Lobi","Kolam renang","Dapur","Gudang","Teras","Jalan staf"]
          .map((n) => kamera(n, "normal", "Gambar jelas.")),
        rekaman: sistem("normal", "Bisa diputar ulang", "Rekaman hari ini dan sebelumnya bisa dibuka kembali."),
        penyimpanan: { ...sistem("perhatian", "± 9 hari", "Lebih pendek dari biasanya, perlu dicek."), persen: 94 },
        lihatHp: sistem("normal", "Bisa dipantau dari HP", "Semua kamera bisa dilihat dari HP, koneksi internet stabil."),
        alatPerekam: sistem("normal", "Berfungsi normal", "Alat perekam menyala normal, tidak panas, area perangkat rapi."),
        rekomendasi: [{ teks: "Cek pengaturan rekaman dan kesehatan harddisk kunjungan berikutnya.", kapan: "Kunjungan berikutnya", kelas: "perhatian" }],
        fokusBerikutnya: "penyimpanan rekaman.",
        kesimpulan: "Perlu Perhatian. Semua kamera tampil, tetapi lama simpan rekaman memendek menjadi ± 9 hari.",
      },
      {
        tanggalISO: "2026-12-01", tanggal: "1 Des 2026", jam: "09.00–09.50 WITA",
        teknisi: "Diyan Santoso", kunjunganBerikutnya: "16 Des 2026",
        ringkasan: "Satu kamera kadang hilang gambar, dipantau kunjungan berikutnya.",
        kamera: [
          kamera("Gerbang depan", "normal", "Gambar jelas."),
          kamera("Parkir", "perhatian", "Gambar kadang hilang, konektor dikencangkan."),
          kamera("Lobi", "normal", "Gambar jelas."),
          kamera("Kolam renang", "normal", "Gambar jelas."),
          kamera("Dapur", "normal", "Gambar jelas."),
          kamera("Gudang", "normal", "Gambar jelas."),
          kamera("Teras", "normal", "Gambar jelas."),
          kamera("Jalan staf", "normal", "Gambar jelas."),
        ],
        rekaman: sistem("normal", "Bisa diputar ulang", "Rekaman hari ini dan sebelumnya bisa dibuka kembali."),
        penyimpanan: { ...sistem("normal", "± 14 hari", "Ruang penyimpanan rekaman dalam keadaan sehat."), persen: 90 },
        lihatHp: sistem("normal", "Bisa dipantau dari HP", "Semua kamera bisa dilihat dari HP, koneksi internet stabil."),
        alatPerekam: sistem("normal", "Berfungsi normal", "Alat perekam menyala normal, tidak panas, area perangkat rapi."),
        rekomendasi: [{ teks: "Pantau kamera parkir, siapkan kabel cadangan.", kapan: "Kunjungan berikutnya", kelas: "perhatian" }],
        fokusBerikutnya: "kamera parkir.",
        kesimpulan: "Perlu Perhatian. Kamera parkir dipantau, sistem merekam normal.",
      },
    ],
  },
];
