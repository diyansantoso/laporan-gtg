// ============================================================
// LOGIKA WEBSITE LAPORAN CCTV
// Halaman: #/ semua villa · #/villa/<id>/<indeks laporan> detail
//          #/cara cara membaca laporan
// Isi laporan diubah di js/data.js, bukan di file ini.
// ============================================================

const isi = document.getElementById("isi");

function hitung(laporan) {
  const hasil = { total: laporan.kamera.length, normal: 0, perhatian: 0, offline: 0 };
  laporan.kamera.forEach((k) => { hasil[k.status] += 1; });
  return hasil;
}

function pilStatus(status) {
  return `<span class="pil ${status}">${LABEL_STATUS[status]}</span>`;
}

function ikonStatus(status) {
  if (status === "normal") return "&#10003;";
  if (status === "perhatian") return "!";
  return "&times;";
}

/* ---------- Halaman semua villa ---------- */
function halamanSemuaVilla() {
  const semua = VILLA.map((v) => ({ villa: v, laporan: v.laporan[0], hitung: hitung(v.laporan[0]) }));
  const totalKamera = semua.reduce((a, x) => a + x.hitung.total, 0);
  const totalNormal = semua.reduce((a, x) => a + x.hitung.normal, 0);
  const totalPerhatian = semua.reduce((a, x) => a + x.hitung.perhatian, 0);
  const totalOffline = semua.reduce((a, x) => a + x.hitung.offline, 0);

  const kartu = semua.map(({ villa, laporan, hitung: h }) => `
    <a class="kartu-villa" href="#/villa/${villa.id}/0">
      <h3>${villa.nama}</h3>
      <div class="area">${villa.area}</div>
      ${pilStatus(laporan.statusKeseluruhan)}
      <div class="baris-status">
        <span class="pil normal">${h.normal} Normal</span>
        ${h.perhatian ? `<span class="pil perhatian">${h.perhatian} Perlu Perhatian</span>` : ""}
        ${h.offline ? `<span class="pil offline">${h.offline} Offline</span>` : ""}
      </div>
      <div class="meta">
        <span>Total kamera: <strong>${h.total}</strong></span>
        <span>Cek terakhir: <strong>${laporan.tanggal}</strong></span>
        <span>Kunjungan berikutnya: <strong>${laporan.kunjunganBerikutnya}</strong></span>
        <span>Riwayat laporan: <strong>${villa.laporan.length} laporan</strong></span>
      </div>
      <div class="buka">Lihat laporan &rarr;</div>
    </a>`).join("");

  isi.innerHTML = `
    <section class="hero">
      <span class="label-contoh">CONTOH DATA — BUKAN PELANGGAN ASLI</span>
      <h1>Laporan Pengecekan CCTV Villa</h1>
      <p>Ringkasan sederhana untuk owner. Pengecekan berkala setiap dua minggu,
         laporan sebelumnya tetap bisa dibuka di halaman tiap villa.</p>
    </section>
    <section class="ringkas-atas" aria-label="Ringkasan semua villa">
      <div class="angka-kartu"><div class="angka">${totalKamera}</div><div class="keterangan">Total kamera</div></div>
      <div class="angka-kartu"><div class="angka teal">${totalNormal}</div><div class="keterangan">Normal</div></div>
      <div class="angka-kartu"><div class="angka kuning">${totalPerhatian}</div><div class="keterangan">Perlu perhatian</div></div>
      <div class="angka-kartu"><div class="angka merah">${totalOffline}</div><div class="keterangan">Offline / rusak</div></div>
    </section>
    <h2 class="judul-bagian">Semua Villa</h2>
    <section class="daftar-villa">${kartu}</section>`;
  document.title = "Laporan CCTV Villa — GTG COMPUTER";
}

/* ---------- Halaman detail laporan ---------- */
function halamanDetail(idVilla, indeks) {
  const villa = VILLA.find((v) => v.id === idVilla);
  if (!villa) { halamanSemuaVilla(); return; }
  const i = Math.min(Math.max(parseInt(indeks, 10) || 0, 0), villa.laporan.length - 1);
  const lap = villa.laporan[i];
  const h = hitung(lap);

  const tombolRiwayat = villa.laporan.map((l, idx) =>
    `<button type="button" class="${idx === i ? "aktif" : ""}"
       onclick="location.hash='#/villa/${villa.id}/${idx}'">${l.tanggal}${idx === 0 ? " (terbaru)" : ""}</button>`
  ).join("");

  const barisKamera = lap.kamera.map((k, idx) => `
    <tr>
      <td class="no">${idx + 1}</td>
      <td class="lokasi">${k.lokasi}</td>
      <td>${pilStatus(k.status)}</td>
      <td class="ket">${k.keterangan}</td>
    </tr>`).join("");

  const rekomendasi = lap.rekomendasi.map((r) => `
    <li><span class="titik">&bull;</span><span class="teks">${r.teks}</span>
        <span class="pil ${r.kelas}">${r.kapan}</span></li>`).join("");

  isi.innerHTML = `
    <div class="aksi-atas no-print">
      <a class="tombol" href="#/">&larr; Semua Villa</a>
      <button class="tombol utama" type="button" onclick="window.print()">Print A4</button>
      <button class="tombol teal" type="button" onclick="unduhPdf()">Unduh PDF</button>
    </div>
    <div class="riwayat no-print"><span>Riwayat laporan:</span>${tombolRiwayat}</div>

    <article class="lembar">
      <div class="lembar-kepala">
        <div class="usaha">${KONTAK.namaUsaha}</div>
        <div class="kontak">${KONTAK.tagline} &nbsp;&bull;&nbsp; WA: ${KONTAK.whatsappTampil}</div>
        <h1>Laporan Pengecekan CCTV Villa</h1>
        <p class="sub">Pemeriksaan berkala — ringkasan sederhana untuk owner</p>
        <span class="label-contoh">CONTOH DATA — BUKAN PELANGGAN ASLI</span>
      </div>
      <div class="lembar-isi">
        <h2>1. Ringkasan Villa</h2>
        <div class="grid-4">
          <div class="kotak"><div class="label">Nama Villa</div><div class="nilai">${villa.nama}</div><div class="keterangan">${villa.area}</div></div>
          <div class="kotak"><div class="label">Tanggal</div><div class="nilai">${lap.tanggal}</div><div class="keterangan">${lap.jam}</div></div>
          <div class="kotak"><div class="label">Teknisi</div><div class="nilai">${lap.teknisi}</div><div class="keterangan">${KONTAK.namaUsaha}</div></div>
          <div class="kotak"><div class="label">Berikutnya</div><div class="nilai">${lap.kunjunganBerikutnya}</div><div class="keterangan">2 minggu lagi</div></div>
        </div>

        <div class="peringatan ${lap.statusKeseluruhan}">
          <div class="ikon">${ikonStatus(lap.statusKeseluruhan)}</div>
          <div><h3>${LABEL_STATUS[lap.statusKeseluruhan]}</h3><p>${lap.ringkasan}</p></div>
        </div>

        <div class="grid-4">
          <div class="angka-kartu"><div class="angka">${h.total}</div><div class="keterangan">Total kamera</div></div>
          <div class="angka-kartu"><div class="angka teal">${h.normal}</div><div class="keterangan">Normal</div></div>
          <div class="angka-kartu"><div class="angka kuning">${h.perhatian}</div><div class="keterangan">Perlu perhatian</div></div>
          <div class="angka-kartu"><div class="angka merah">${h.offline}</div><div class="keterangan">Offline / rusak</div></div>
        </div>

        <h2>2. Status Kamera <small>(online = tampil &amp; merekam)</small></h2>
        <table class="tabel-kamera"><tbody>${barisKamera}</tbody></table>

        <h2>3. Rekaman, Penyimpanan &amp; Jaringan</h2>
        <div class="grid-4">
          <div class="kotak"><div class="label">Rekaman</div><div class="nilai">${lap.rekaman.nilai}</div><div class="keterangan">${lap.rekaman.keterangan}</div></div>
          <div class="kotak"><div class="label">Penyimpanan</div><div class="nilai">${lap.penyimpanan.nilai}</div><div class="keterangan">${lap.penyimpanan.keterangan}</div>
            <div class="bar"><i style="width:${lap.penyimpanan.persen}%"></i></div></div>
          <div class="kotak"><div class="label">Lihat dari HP</div><div class="nilai">${lap.lihatHp.nilai}</div><div class="keterangan">${lap.lihatHp.keterangan}</div></div>
          <div class="kotak"><div class="label">Alat Perekam</div><div class="nilai">${lap.alatPerekam.nilai}</div><div class="keterangan">${lap.alatPerekam.keterangan}</div></div>
        </div>

        <h2>4. Rekomendasi &amp; Tindak Lanjut</h2>
        <ul class="rekomendasi">${rekomendasi}</ul>
        <p>Keputusan owner: &#9744; Setuju &nbsp; &#9744; Ditunda<br>
           Fokus berikutnya: ${lap.fokusBerikutnya}</p>

        <h2>5. Foto Bukti</h2>
        <div class="foto-grid">
          <div class="foto"><strong>Foto 1</strong>Tampilan monitor (semua kamera)</div>
          <div class="foto"><strong>Foto 2</strong>Alat perekam &amp; ruang perangkat</div>
          <div class="foto"><strong>Foto 3</strong>Kamera bermasalah (sebelum)</div>
          <div class="foto"><strong>Foto 4</strong>Kamera bermasalah (sesudah)</div>
        </div>

        <h2>6. Kesimpulan</h2>
        <p>${lap.kesimpulan}</p>
        <div class="ttd">
          <div class="kotak"><div class="label">Teknisi GTG Computer</div><div class="nilai">${lap.teknisi}</div></div>
          <div class="kotak"><div class="label">Perwakilan Villa / Owner</div><div class="nilai">Nama: ....................</div></div>
        </div>
        <p class="catatan-kecil">Detail teknis disimpan teknisi di lampiran terpisah, tidak ditampilkan ke owner
           kecuali diminta. &bull; ${KONTAK.namaUsaha} &bull; WA: ${KONTAK.whatsappTampil}</p>
      </div>
    </article>`;
  document.title = `Laporan CCTV ${villa.nama} ${lap.tanggal} — GTG COMPUTER`;
  window.scrollTo(0, 0);
}

function unduhPdf() {
  // Judul dokumen jadi nama file PDF saat memilih "Save as PDF".
  window.print();
}

/* ---------- Halaman cara membaca ---------- */
function halamanCara() {
  isi.innerHTML = `
    <section class="kartu-cara">
      <h1>Cara Membaca Laporan</h1>
      <ol>
        <li><strong>Pilih villa</strong> di halaman Semua Villa. Kartu villa menunjukkan status terakhir secara singkat.</li>
        <li><strong>Status keseluruhan</strong> ada di bagian atas laporan: Normal, Perlu Perhatian, atau Offline.</li>
        <li><strong>Status kamera</strong> satu baris satu kamera, dengan keterangan sederhana.</li>
        <li><strong>Rekomendasi</strong> menunjukkan yang perlu persetujuan owner dan kapan dikerjakan.</li>
        <li><strong>Riwayat laporan</strong> di atas laporan untuk membuka laporan dua mingguan sebelumnya.</li>
        <li><strong>Print A4 / Unduh PDF</strong> untuk mencetak atau menyimpan laporan. Untuk PDF, pilih
            &ldquo;Save as PDF&rdquo; pada jendela cetak.</li>
      </ol>
      <p>Pertanyaan tentang laporan? Chat WhatsApp
         <a href="${KONTAK.whatsappLink}" target="_blank" rel="noopener">${KONTAK.whatsappTampil}</a>.</p>
      <p><a class="tombol utama" href="#/">&larr; Semua Villa</a></p>
    </section>`;
  document.title = "Cara Membaca Laporan — GTG COMPUTER";
}

/* ---------- Pengarah halaman (hash) ---------- */
function arahkan() {
  const bagian = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (bagian[0] === "villa" && bagian[1]) halamanDetail(bagian[1], bagian[2] || 0);
  else if (bagian[0] === "cara") halamanCara();
  else halamanSemuaVilla();
  tutupMenu();
}
window.addEventListener("hashchange", arahkan);

/* ---------- Menu hamburger + drawer (HP) ---------- */
const drawer = document.getElementById("drawer");
const drawerLatar = document.getElementById("drawerLatar");
const tombolMenu = document.getElementById("tombolMenu");

function bukaMenu() {
  drawer.classList.add("buka");
  drawerLatar.hidden = false;
  tombolMenu.setAttribute("aria-expanded", "true");
}
function tutupMenu() {
  drawer.classList.remove("buka");
  drawerLatar.hidden = true;
  tombolMenu.setAttribute("aria-expanded", "false");
}
tombolMenu.addEventListener("click", bukaMenu);
document.getElementById("tombolTutupMenu").addEventListener("click", tutupMenu);
drawerLatar.addEventListener("click", tutupMenu);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") tutupMenu(); });

arahkan();
