// ============================================================
// DATA LAPORAN — satu-satunya tempat mengubah isi website.
// Semua data di bawah ini CONTOH, bukan pelanggan asli.
// Cara menambah laporan: salin satu blok laporan, ganti tanggal
// dan isinya, taruh paling atas (terbaru dulu).
// ============================================================

const KONTAK = {
  namaUsaha: "GTG COMPUTER",
  tagline: "IT Support Canggu, Bali",
  whatsappTampil: "085738127969",
  whatsappLink: "https://wa.me/6285738127969",
};

// Status yang dipakai: "normal" | "perhatian" | "offline"
const LABEL_STATUS = {
  normal: "Normal",
  perhatian: "Perlu Perhatian",
  offline: "Offline",
};

function kamera(lokasi, status, keterangan) {
  return { lokasi, status, keterangan };
}

const VILLA = [
  {
    id: "villa-contoh",
    nama: "Villa Contoh",
    area: "Canggu, Bali (contoh)",
    laporan: [
      {
        tanggal: "16 Des 2026",
        jam: "10.00–11.00 WITA",
        teknisi: "Diyan Santoso",
        kunjunganBerikutnya: "30 Des 2026",
        statusKeseluruhan: "perhatian",
        ringkasan:
          "CCTV masih berfungsi dan merekam. Ada 1 kamera offline dan 1 kamera buram saat malam yang perlu ditindaklanjuti.",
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
        rekaman: { nilai: "Normal", keterangan: "Putar ulang bisa." },
        penyimpanan: { nilai: "± 21 hari", keterangan: "Harddisk sehat.", persen: 78 },
        lihatHp: { nilai: "Bisa", keterangan: "Internet stabil." },
        alatPerekam: { nilai: "Normal", keterangan: "Tidak panas, rapi." },
        rekomendasi: [
          { teks: "Ganti kabel/konektor kamera gudang belakang agar online lagi. Perkiraan biaya ditulis setelah survey.", kapan: "Segera", kelas: "offline" },
          { teks: "Cek lagi gambar malam kamera kolam renang pada kunjungan berikutnya.", kapan: "Berikutnya", kelas: "perhatian" },
        ],
        fokusBerikutnya: "gudang + kolam. Barang dibawa: konektor & kabel cadangan.",
        kesimpulan:
          "Perlu Perhatian. Sistem CCTV villa masih berfungsi dan merekam. Satu kamera offline menunggu persetujuan perbaikan, satu kamera dipantau kunjungan berikutnya. Rekaman, penyimpanan, dan akses HP tidak ada masalah.",
      },
      {
        tanggal: "2 Des 2026",
        jam: "10.00–10.45 WITA",
        teknisi: "Diyan Santoso",
        kunjunganBerikutnya: "16 Des 2026",
        statusKeseluruhan: "normal",
        ringkasan: "Semua kamera tampil dan merekam. Tidak ada temuan yang perlu ditindaklanjuti.",
        kamera: [
          kamera("Gerbang depan", "normal", "Gambar jelas siang dan malam."),
          kamera("Parkir", "normal", "Gambar jelas, arah kamera tepat."),
          kamera("Ruang tamu", "normal", "Gambar jelas."),
          kamera("Kolam renang", "normal", "Gambar jelas."),
          kamera("Dapur", "normal", "Gambar jelas."),
          kamera("Gudang belakang", "normal", "Gambar jelas."),
          kamera("Teras lantai 2", "normal", "Gambar jelas."),
          kamera("Jalan masuk staf", "normal", "Gambar jelas."),
        ],
        rekaman: { nilai: "Normal", keterangan: "Putar ulang bisa." },
        penyimpanan: { nilai: "± 21 hari", keterangan: "Harddisk sehat.", persen: 80 },
        lihatHp: { nilai: "Bisa", keterangan: "Internet stabil." },
        alatPerekam: { nilai: "Normal", keterangan: "Tidak panas, rapi." },
        rekomendasi: [
          { teks: "Tidak ada perbaikan. Lanjutkan pengecekan rutin dua mingguan.", kapan: "Pantau", kelas: "normal" },
        ],
        fokusBerikutnya: "pengecekan rutin semua kamera.",
        kesimpulan: "Normal. Semua kamera berfungsi, rekaman dan akses HP tidak ada masalah.",
      },
      {
        tanggal: "18 Nov 2026",
        jam: "09.30–10.15 WITA",
        teknisi: "Diyan Santoso",
        kunjunganBerikutnya: "2 Des 2026",
        statusKeseluruhan: "perhatian",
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
        rekaman: { nilai: "Normal", keterangan: "Putar ulang bisa." },
        penyimpanan: { nilai: "± 20 hari", keterangan: "Harddisk sehat.", persen: 82 },
        lihatHp: { nilai: "Bisa", keterangan: "Internet stabil." },
        alatPerekam: { nilai: "Normal", keterangan: "Tidak panas, rapi." },
        rekomendasi: [
          { teks: "Pantau kamera parkir, bersihkan lensa berkala.", kapan: "Pantau", kelas: "normal" },
        ],
        fokusBerikutnya: "kamera parkir + pengecekan rutin.",
        kesimpulan: "Perlu Perhatian ringan. Lensa kamera parkir sudah dibersihkan, sistem merekam normal.",
      },
    ],
  },
  {
    id: "villa-contoh-dua",
    nama: "Villa Contoh Dua",
    area: "Denpasar, Bali (contoh)",
    laporan: [
      {
        tanggal: "15 Des 2026",
        jam: "13.00–13.40 WITA",
        teknisi: "Diyan Santoso",
        kunjunganBerikutnya: "29 Des 2026",
        statusKeseluruhan: "normal",
        ringkasan: "Semua kamera tampil dan merekam. Rekaman dan akses HP normal.",
        kamera: [
          kamera("Gerbang", "normal", "Gambar jelas."),
          kamera("Halaman depan", "normal", "Gambar jelas."),
          kamera("Ruang keluarga", "normal", "Gambar jelas."),
          kamera("Dapur", "normal", "Gambar jelas."),
          kamera("Garasi", "normal", "Gambar jelas."),
          kamera("Belakang rumah", "normal", "Gambar jelas."),
        ],
        rekaman: { nilai: "Normal", keterangan: "Putar ulang bisa." },
        penyimpanan: { nilai: "± 30 hari", keterangan: "Harddisk sehat.", persen: 65 },
        lihatHp: { nilai: "Bisa", keterangan: "Internet stabil." },
        alatPerekam: { nilai: "Normal", keterangan: "Tidak panas, rapi." },
        rekomendasi: [
          { teks: "Tidak ada perbaikan. Lanjutkan pengecekan rutin dua mingguan.", kapan: "Pantau", kelas: "normal" },
        ],
        fokusBerikutnya: "pengecekan rutin semua kamera.",
        kesimpulan: "Normal. Semua kamera berfungsi dan merekam, tidak ada masalah.",
      },
      {
        tanggal: "1 Des 2026",
        jam: "13.00–13.35 WITA",
        teknisi: "Diyan Santoso",
        kunjunganBerikutnya: "15 Des 2026",
        statusKeseluruhan: "normal",
        ringkasan: "Semua kamera tampil dan merekam.",
        kamera: [
          kamera("Gerbang", "normal", "Gambar jelas."),
          kamera("Halaman depan", "normal", "Gambar jelas."),
          kamera("Ruang keluarga", "normal", "Gambar jelas."),
          kamera("Dapur", "normal", "Gambar jelas."),
          kamera("Garasi", "normal", "Gambar jelas."),
          kamera("Belakang rumah", "normal", "Gambar jelas."),
        ],
        rekaman: { nilai: "Normal", keterangan: "Putar ulang bisa." },
        penyimpanan: { nilai: "± 30 hari", keterangan: "Harddisk sehat.", persen: 67 },
        lihatHp: { nilai: "Bisa", keterangan: "Internet stabil." },
        alatPerekam: { nilai: "Normal", keterangan: "Tidak panas, rapi." },
        rekomendasi: [
          { teks: "Tidak ada perbaikan.", kapan: "Pantau", kelas: "normal" },
        ],
        fokusBerikutnya: "pengecekan rutin semua kamera.",
        kesimpulan: "Normal. Tidak ada masalah.",
      },
    ],
  },
  {
    id: "villa-contoh-tiga",
    nama: "Villa Contoh Tiga",
    area: "Badung, Bali (contoh)",
    laporan: [
      {
        tanggal: "14 Des 2026",
        jam: "09.00–10.00 WITA",
        teknisi: "Diyan Santoso",
        kunjunganBerikutnya: "28 Des 2026",
        statusKeseluruhan: "offline",
        ringkasan: "Dua kamera offline, perlu perbaikan kabel. Kamera lain merekam normal.",
        kamera: [
          kamera("Gerbang depan", "normal", "Gambar jelas."),
          kamera("Parkir", "offline", "Tidak tampil. Kabel putus, perlu diganti."),
          kamera("Lobi", "normal", "Gambar jelas."),
          kamera("Kolam renang", "normal", "Gambar jelas."),
          kamera("Dapur", "normal", "Gambar jelas."),
          kamera("Gudang", "offline", "Tidak tampil. Konektor rusak, perlu diganti."),
          kamera("Teras", "normal", "Gambar jelas."),
          kamera("Jalan staf", "normal", "Gambar jelas."),
          kamera("Atap", "normal", "Gambar jelas."),
          kamera("Belakang", "normal", "Gambar jelas."),
        ],
        rekaman: { nilai: "Normal", keterangan: "Putar ulang bisa untuk kamera online." },
        penyimpanan: { nilai: "± 14 hari", keterangan: "Harddisk sehat.", persen: 88 },
        lihatHp: { nilai: "Bisa", keterangan: "Internet stabil." },
        alatPerekam: { nilai: "Normal", keterangan: "Tidak panas, rapi." },
        rekomendasi: [
          { teks: "Ganti kabel kamera parkir dan konektor kamera gudang. Perkiraan biaya setelah survey.", kapan: "Segera", kelas: "offline" },
        ],
        fokusBerikutnya: "perbaikan parkir + gudang. Barang dibawa: kabel & konektor cadangan.",
        kesimpulan: "Ada kamera offline. Dua kamera menunggu perbaikan kabel/konektor, sisanya merekam normal.",
      },
      {
        tanggal: "30 Nov 2026",
        jam: "09.00–09.50 WITA",
        teknisi: "Diyan Santoso",
        kunjunganBerikutnya: "14 Des 2026",
        statusKeseluruhan: "perhatian",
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
          kamera("Atap", "normal", "Gambar jelas."),
          kamera("Belakang", "normal", "Gambar jelas."),
        ],
        rekaman: { nilai: "Normal", keterangan: "Putar ulang bisa." },
        penyimpanan: { nilai: "± 14 hari", keterangan: "Harddisk sehat.", persen: 90 },
        lihatHp: { nilai: "Bisa", keterangan: "Internet stabil." },
        alatPerekam: { nilai: "Normal", keterangan: "Tidak panas, rapi." },
        rekomendasi: [
          { teks: "Pantau kamera parkir, siapkan kabel cadangan.", kapan: "Berikutnya", kelas: "perhatian" },
        ],
        fokusBerikutnya: "kamera parkir.",
        kesimpulan: "Perlu Perhatian. Kamera parkir dipantau, sistem merekam normal.",
      },
    ],
  },
];
