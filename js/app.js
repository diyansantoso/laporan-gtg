// ============================================================
// SISTEM LAPORAN CCTV GTG — laporan.gtg.my.id
// Alur: data villa dibuat sekali → Admin pilih tanggal 16 / 30-1
// → pilih villa → OK / Tidak OK / Perlu Perhatian per item → Simpan
// → laporan ringkas per tanggal (A4) → owner klik villa = detail.
//
// Data asli: API server Vercel (api/laporan.js) + tabel laporan_*
// Supabase GTG, hanya tampil setelah login admin/owner.
// Tanpa login yang tampil data contoh berlabel. Input contoh di
// browser ini (localStorage) hanya untuk mencoba alur.
// ============================================================

const isi = document.getElementById("isi");
const KUNCI_ADMIN = "laporanGtgAdminV1";

/* ---------- Sesi login + data server ---------- */
let sesi = null;          // {peran: "admin"|"owner", nama, villaId}
let villaServer = [];     // villa asli dari database (setelah login)
let statusServer = null;  // {database, adminSiap}
async function api(aksi, body) {
  const resp = await fetch("/api/laporan?aksi=" + aksi, body === undefined
    ? { credentials: "same-origin" }
    : { method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body) });
  const hasil = await resp.json().catch(() => ({}));
  if (!resp.ok || hasil.ok === false)
    throw new Error(hasil.pesan || "Server tidak menjawab (" + resp.status + ").");
  return hasil;
}
/* ---------- Cegah double klik / double simpan ----------
   Semua tombol yang menyimpan data (villa, edit, laporan, foto,
   keputusan, login, hapus) lewat mulaiProses(): klik kedua saat
   proses pertama masih jalan langsung diabaikan, tombol terkait
   dimatikan (disabled) dan teksnya berubah jadi "Menyimpan…"
   sampai selesai. Sesudah selesai tombol hidup lagi seperti semula,
   jadi simpan ulang yang disengaja (edit) tetap bisa. */
const prosesBerjalan = new Set();
function mulaiProses(kunci, tombol, teksProses) {
  if (prosesBerjalan.has(kunci)) return null; // klik kedua: abaikan
  prosesBerjalan.add(kunci);
  const grup = tombol?.dataset?.grupProses;
  const wadah = grup ? null : tombol?.closest(".kartu-form, .kartu-cara");
  const terkait = grup
    ? [...document.querySelectorAll(`[data-grup-proses="${grup}"]`)]
    : wadah
      ? [...wadah.querySelectorAll("button, input, select, textarea")]
      : tombol ? [tombol] : [];
  const keadaanAwal = terkait.map((el) => ({
    el, disabled: el.disabled, teks: el.tagName === "BUTTON" ? el.textContent : null,
  }));
  terkait.forEach((el) => {
    el.disabled = true;
    el.setAttribute("aria-busy", "true");
    el.classList.add("sedang-proses");
  });
  if (wadah) wadah.classList.add("form-sibuk");
  if (tombol && teksProses) tombol.textContent = teksProses;
  let sudahSelesai = false;
  return function akhiriProses() {
    if (sudahSelesai) return;
    sudahSelesai = true;
    prosesBerjalan.delete(kunci);
    if (wadah && document.contains(wadah)) wadah.classList.remove("form-sibuk");
    keadaanAwal.forEach(({ el, disabled, teks }) => {
      if (!document.contains(el)) return; // halaman sudah digambar ulang
      el.disabled = disabled;
      el.removeAttribute("aria-busy");
      el.classList.remove("sedang-proses");
      if (teks !== null) el.textContent = teks;
    });
  };
}
// Print A4 / Unduh PDF: satu klik saja, tombol mati sebentar.
function cetakLaporan(tombol) {
  const selesai = mulaiProses("cetak", tombol, "Membuka cetak…");
  if (!selesai) return;
  try { window.print(); } finally { setTimeout(selesai, 800); }
}
async function muatServer() {
  try {
    statusServer = await api("status");
    sesi = statusServer.sesi;
    villaServer = sesi ? (await api("data")).villa : [];
  } catch { statusServer = null; sesi = null; villaServer = []; }
  perbaruiMenuMasuk();
}
function adaContoh() { return !(sesi && villaServer.length); }
function labelContoh() {
  return adaContoh()
    ? '<span class="label-contoh">CONTOH DATA — BUKAN PELANGGAN ASLI</span>' : "";
}
function perbaruiMenuMasuk() {
  document.querySelectorAll(".menu-masuk").forEach((a) => {
    a.textContent = sesi
      ? (sesi.peran === "admin" ? "Admin (masuk)" : sesi.nama + " (masuk)")
      : "Masuk";
    a.href = "#/masuk";
  });
  const kaki = document.getElementById("kakiContoh");
  if (kaki) kaki.textContent = adaContoh()
    ? "Data di halaman ini contoh, bukan pelanggan asli. Detail teknis disimpan teknisi terpisah."
    : "Laporan pribadi owner. Detail teknis disimpan teknisi terpisah.";
}

/* ---------- Util ---------- */
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const BULAN = ["Jan","Feb","Mar","Apr","Mei","Jun","Jul","Agu","Sep","Okt","Nov","Des"];
function labelTanggal(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${BULAN[m - 1]} ${y}`;
}
function tanggalBerikutnya(iso) {
  // Jadwal 16 dan 30/1: setelah 16 -> 30 bulan sama; setelah 30/1 -> 16.
  const [y, m, d] = iso.split("-").map(Number);
  if (d === 16) return labelTanggal(`${y}-${String(m).padStart(2, "0")}-30`);
  const nm = m === 12 ? 1 : m + 1, ny = m === 12 ? y + 1 : y;
  return labelTanggal(`${ny}-${String(nm).padStart(2, "0")}-16`);
}
function pilStatus(status, ok) {
  return `<span class="pil ${status}">${ok ? LABEL_OK[status] : LABEL_STATUS[status]}</span>`;
}
function ikonStatus(s) { return s === "normal" ? "&#10003;" : s === "perhatian" ? "!" : "&times;"; }

/* ---------- Data gabungan: contoh + admin (localStorage) ---------- */
function bacaAdmin() {
  try { return JSON.parse(localStorage.getItem(KUNCI_ADMIN)) || { villa: [], laporan: [] }; }
  catch { return { villa: [], laporan: [] }; }
}
function simpanAdmin(data) { localStorage.setItem(KUNCI_ADMIN, JSON.stringify(data)); }

function semuaVilla() {
  // Sudah login + ada data asli: tampilkan data asli saja.
  // Owner hanya menerima villanya sendiri dari server.
  if (sesi && villaServer.length) {
    const salin = JSON.parse(JSON.stringify(villaServer));
    for (const v of salin) {
      v.laporan.sort((a, b) => b.tanggalISO.localeCompare(a.tanggalISO));
      if (!v.daftarKamera?.length && v.laporan[0])
        v.daftarKamera = v.laporan[0].kamera.map((k) => k.lokasi);
    }
    return salin;
  }
  if (sesi?.peran === "owner") return [];
  const admin = bacaAdmin();
  const peta = new Map();
  for (const v of VILLA_CONTOH) peta.set(v.id, JSON.parse(JSON.stringify(v)));
  for (const v of admin.villa) {
    if (!peta.has(v.id)) peta.set(v.id, { ...v, laporan: [] });
    else Object.assign(peta.get(v.id), { nama: v.nama, area: v.area, owner: v.owner, daftarKamera: v.daftarKamera, kategoriKamera: v.kategoriKamera, jumlahKamera: v.jumlahKamera });
  }
  for (const lap of admin.laporan) {
    const v = peta.get(lap.villaId);
    if (!v) continue;
    const i = v.laporan.findIndex((l) => l.tanggalISO === lap.tanggalISO);
    if (i >= 0) v.laporan[i] = lap; else v.laporan.push(lap);
  }
  for (const v of peta.values()) {
    v.laporan.sort((a, b) => b.tanggalISO.localeCompare(a.tanggalISO));
    if (!v.daftarKamera && v.laporan[0]) v.daftarKamera = v.laporan[0].kamera.map((k) => k.lokasi);
  }
  return [...peta.values()];
}
function statusKeseluruhan(lap) {
  const semua = [...lap.kamera.map((k) => k.status),
    ...ITEM_SISTEM.map((i) => lap[i.kunci]?.status || "normal")];
  if (semua.includes("offline")) return "offline";
  if (semua.includes("perhatian")) return "perhatian";
  return "normal";
}
function hitung(lap) {
  const h = { total: lap.kamera.length, normal: 0, perhatian: 0, offline: 0 };
  lap.kamera.forEach((k) => { h[k.status] += 1; });
  return h;
}
function semuaTanggal(villas) {
  const set = new Set();
  villas.forEach((v) => v.laporan.forEach((l) => set.add(l.tanggalISO)));
  return [...set].sort().reverse();
}
function laporanTanggal(villas, iso) {
  return villas
    .map((v) => ({ villa: v, lap: v.laporan.find((l) => l.tanggalISO === iso) }))
    .filter((x) => x.lap)
    .sort((a, b) => urutStatus(statusKeseluruhan(a.lap)) - urutStatus(statusKeseluruhan(b.lap)));
}
function urutStatus(s) { return s === "offline" ? 0 : s === "perhatian" ? 1 : 2; }
function temuan(lap) {
  const t = lap.kamera.filter((k) => k.status !== "normal")
    .map((k) => `${k.lokasi}: ${k.keterangan}`);
  for (const i of ITEM_SISTEM) {
    const s = lap[i.kunci];
    if (s && s.status !== "normal") t.push(`${i.nama}: ${s.nilai} — ${s.keterangan}`);
  }
  return t;
}

/* ---------- Beranda owner ---------- */
function labelSistem(villa) {
  const k = kategoriKamera(villa.kategoriKamera);
  return k ? k.ringkas : "";
}
function kartuVilla(villa, lap) {
  const h = hitung(lap), st = statusKeseluruhan(lap);
  return `<a class="kartu-villa" href="#/villa/${villa.id}/${lap.tanggalISO}">
    <h3>${esc(villa.nama)}</h3><div class="area">${esc(villa.area)}</div>
    ${pilStatus(st)}
    <div class="baris-status"><span class="pil normal">${h.normal} Normal</span>
      ${h.perhatian ? `<span class="pil perhatian">${h.perhatian} Perlu Perhatian</span>` : ""}
      ${h.offline ? `<span class="pil offline">${h.offline} Offline</span>` : ""}</div>
    <div class="meta">${labelSistem(villa) ? `<span>Sistem: <strong>${esc(labelSistem(villa))}</strong></span>` : ""}
      <span>Total kamera: <strong>${h.total}</strong></span>
      <span>Cek terakhir: <strong>${esc(lap.tanggal)}</strong></span>
      <span>Kunjungan berikutnya: <strong>${esc(lap.kunjunganBerikutnya)}</strong></span></div>
    <div class="buka">Lihat detail laporan &rarr;</div></a>`;
}

function halamanBeranda() {
  const villas = semuaVilla();
  const tanggal = semuaTanggal(villas);
  const terbaru = tanggal[0];
  const isiTerbaru = terbaru ? laporanTanggal(villas, terbaru) : [];
  const totKam = isiTerbaru.reduce((a, x) => a + hitung(x.lap).total, 0);
  const bermasalah = villas
    .map((v) => ({ villa: v, lap: v.laporan[0] }))
    .filter((x) => x.lap && statusKeseluruhan(x.lap) !== "normal")
    .sort((a, b) => urutStatus(statusKeseluruhan(a.lap)) - urutStatus(statusKeseluruhan(b.lap)));
  const semuaKartu = villas
    .map((v) => ({ villa: v, lap: v.laporan[0] })).filter((x) => x.lap)
    .sort((a, b) => urutStatus(statusKeseluruhan(a.lap)) - urutStatus(statusKeseluruhan(b.lap)));

  isi.innerHTML = `
    <section class="hero">
      ${labelContoh()}
      <h1>Laporan Pengecekan CCTV Villa</h1>
      <p>Pengecekan tiap tanggal 16 dan 30/1. Laporan terbaru di paling atas,
         villa bermasalah di bawahnya, riwayat tanggal sebelumnya tetap bisa dibuka.</p>
    </section>

    <h2 class="judul-bagian">Laporan Terbaru Terakhir${terbaru ? ` — ${labelTanggal(terbaru)}` : ""}</h2>
    ${terbaru ? `<section class="kartu-terbaru">
      <div class="ringkas-atas">
        <div class="angka-kartu"><div class="angka">${isiTerbaru.length}</div><div class="keterangan">Villa dicek</div></div>
        <div class="angka-kartu"><div class="angka">${totKam}</div><div class="keterangan">Total kamera</div></div>
        <div class="angka-kartu"><div class="angka kuning">${isiTerbaru.filter((x) => statusKeseluruhan(x.lap) === "perhatian").length}</div><div class="keterangan">Perlu perhatian</div></div>
        <div class="angka-kartu"><div class="angka merah">${isiTerbaru.filter((x) => statusKeseluruhan(x.lap) === "offline").length}</div><div class="keterangan">Ada kamera offline</div></div>
      </div>
      <div class="daftar-villa">${isiTerbaru.map((x) => kartuVilla(x.villa, x.lap)).join("")}</div>
      <p class="aksi-baris"><a class="tombol utama" href="#/tanggal/${terbaru}">Laporan ringkas ${labelTanggal(terbaru)} (A4)</a>
      <a class="tombol" href="#/tanggal">Laporan per Tanggal</a></p>
    </section>` : "<p>Belum ada laporan.</p>"}

    <h2 class="judul-bagian">Perlu Dibahas / Bermasalah</h2>
    ${bermasalah.length
      ? `<section class="daftar-villa">${bermasalah.map((x) => kartuVilla(x.villa, x.lap)).join("")}</section>`
      : `<p class="kartu-cara">Tidak ada villa bermasalah pada laporan terakhir. Semua normal.</p>`}

    <h2 class="judul-bagian">Semua Villa</h2>
    <section class="daftar-villa">${semuaKartu.map((x) => kartuVilla(x.villa, x.lap)).join("")}</section>`;
  document.title = "Laporan CCTV Villa — GTG COMPUTER";
  window.scrollTo(0, 0);
}

/* ---------- Laporan per tanggal ---------- */
function halamanDaftarTanggal() {
  const villas = semuaVilla();
  const baris = semuaTanggal(villas).map((iso) => {
    const isiT = laporanTanggal(villas, iso);
    const masalah = isiT.filter((x) => statusKeseluruhan(x.lap) !== "normal").length;
    return `<a class="kartu-villa" href="#/tanggal/${iso}">
      <h3>${labelTanggal(iso)}</h3>
      <div class="meta"><span>${isiT.length} villa dicek</span>
      <span>${masalah ? `${masalah} villa perlu perhatian` : "Semua normal"}</span></div>
      <div class="buka">Buka laporan ringkas A4 &rarr;</div></a>`;
  }).join("");
  isi.innerHTML = `<h1 class="judul-halaman">Laporan per Tanggal</h1>
    <p class="pengantar">Pilih tanggal laporan (jadwal tanggal 16 dan 30/1). Satu tanggal berisi
    semua villa yang dicek hari itu dalam satu lembar A4 ringkas.</p>
    <section class="daftar-villa">${baris || "<p>Belum ada laporan.</p>"}</section>`;
  document.title = "Laporan per Tanggal — GTG COMPUTER";
}

function halamanTanggal(iso) {
  const villas = semuaVilla();
  const isiT = laporanTanggal(villas, iso);
  if (!isiT.length) { halamanDaftarTanggal(); return; }
  const totKam = isiT.reduce((a, x) => a + hitung(x.lap).total, 0);
  const masalah = isiT.filter((x) => statusKeseluruhan(x.lap) !== "normal");

  const baris = isiT.map(({ villa, lap }) => {
    const h = hitung(lap), t = temuan(lap);
    return `<tr class="baris-klik" onclick="location.hash='#/villa/${villa.id}/${iso}'">
      <td class="lokasi">${esc(villa.nama)}<div class="ket">${esc(villa.area)}${labelSistem(villa) ? ` &bull; ${esc(labelSistem(villa))}` : ""}</div></td>
      <td>${pilStatus(statusKeseluruhan(lap))}</td>
      <td>${h.normal}/${h.total} normal${h.perhatian ? `, ${h.perhatian} perhatian` : ""}${h.offline ? `, ${h.offline} offline` : ""}</td>
      <td class="ket">${t.length ? esc(t.join(" · ")) : "Tidak ada temuan."}</td>
      <td class="no-print"><a href="#/villa/${villa.id}/${iso}">Detail &rarr;</a></td></tr>`;
  }).join("");

  const rekomendasi = isiT.flatMap(({ villa, lap }) =>
    lap.rekomendasi.map((r) => `<li><span class="titik">&bull;</span>
      <span class="teks"><strong>${esc(villa.nama)}:</strong> ${esc(r.teks)}</span>
      <span class="pil ${r.kelas}">${esc(r.kapan)}</span></li>`)).join("");

  isi.innerHTML = `
    <div class="aksi-atas no-print">
      <a class="tombol" href="#/tanggal">&larr; Semua Tanggal</a>
      <button class="tombol utama" type="button" onclick="cetakLaporan(this)">Print A4</button>
      <button class="tombol teal" type="button" onclick="cetakLaporan(this)">Unduh PDF</button>
    </div>
    <article class="lembar">
      <div class="lembar-kepala">
        <div class="usaha">${KONTAK.namaUsaha}</div>
        <div class="kontak">${KONTAK.tagline} &nbsp;&bull;&nbsp; WA: ${KONTAK.whatsappTampil}</div>
        <h1>Laporan Ringkas CCTV — ${labelTanggal(iso)}</h1>
        <p class="sub">Semua villa yang dicek pada tanggal ini. Klik villa untuk detailnya.</p>
        ${labelContoh()}
      </div>
      <div class="lembar-isi">
        <div class="grid-4">
          <div class="angka-kartu"><div class="angka">${isiT.length}</div><div class="keterangan">Villa dicek</div></div>
          <div class="angka-kartu"><div class="angka">${totKam}</div><div class="keterangan">Total kamera</div></div>
          <div class="angka-kartu"><div class="angka teal">${isiT.length - masalah.length}</div><div class="keterangan">Villa normal</div></div>
          <div class="angka-kartu"><div class="angka kuning">${masalah.length}</div><div class="keterangan">Perlu perhatian</div></div>
        </div>
        <h2>1. Hasil Cek per Villa</h2>
        <div class="tabel-bungkus"><table class="tabel-kamera">
          <thead><tr><th>Villa</th><th>Status</th><th>Kamera</th><th>Info penting</th><th class="no-print"></th></tr></thead>
          <tbody>${baris}</tbody></table></div>
        <h2>2. Rekomendasi &amp; Tindak Lanjut</h2>
        <ul class="rekomendasi">${rekomendasi}</ul>
        <p>Keputusan owner: &#9744; Setuju &nbsp; &#9744; Ditunda</p>
        <h2>3. Kesimpulan</h2>
        <p>${masalah.length
          ? `${masalah.length} dari ${isiT.length} villa perlu perhatian: ${masalah.map((x) => esc(x.villa.nama)).join(", ")}. Villa lainnya normal dan merekam. Detail tiap villa bisa diklik pada tabel di atas.`
          : `Semua ${isiT.length} villa normal dan merekam. Tidak ada temuan yang perlu ditindaklanjuti.`}</p>
        <div class="ttd">
          <div class="kotak"><div class="label">Teknisi GTG Computer</div><div class="nilai">Diyan Santoso</div></div>
          <div class="kotak"><div class="label">Perwakilan Villa / Owner</div><div class="nilai">Nama: ....................</div></div>
        </div>
        <p class="catatan-kecil">Detail teknis disimpan teknisi terpisah. &bull; ${KONTAK.namaUsaha} &bull; WA: ${KONTAK.whatsappTampil}</p>
      </div>
    </article>`;
  document.title = `Laporan Ringkas CCTV ${labelTanggal(iso)} — GTG COMPUTER`;
  window.scrollTo(0, 0);
}

/* ---------- Detail villa (persis mockup laporan CCTV villa) ---------- */
function halamanDetail(idVilla, kunci) {
  const villa = semuaVilla().find((v) => v.id === idVilla);
  if (!villa || !villa.laporan.length) { halamanBeranda(); return; }
  let lap = villa.laporan.find((l) => l.tanggalISO === kunci);
  if (!lap) lap = villa.laporan[Math.min(parseInt(kunci, 10) || 0, villa.laporan.length - 1)];
  const h = hitung(lap), st = statusKeseluruhan(lap);

  const tombolRiwayat = villa.laporan.map((l) =>
    `<button type="button" class="${l.tanggalISO === lap.tanggalISO ? "aktif" : ""}"
      onclick="location.hash='#/villa/${villa.id}/${l.tanggalISO}'">${esc(l.tanggal)}${l === villa.laporan[0] ? " (terbaru)" : ""}</button>`).join("");
  const barisKamera = lap.kamera.map((k, i) => `<tr><td class="no">${i + 1}</td>
    <td class="lokasi">${esc(k.lokasi)}</td><td>${pilStatus(k.status)}</td>
    <td class="ket">${esc(k.keterangan)}</td></tr>`).join("");
  const rekomendasi = lap.rekomendasi.map((r) => `<li><span class="titik">&bull;</span>
    <span class="teks">${esc(r.teks)}</span><span class="pil ${r.kelas}">${esc(r.kapan)}</span></li>`).join("");
  const kotakSistem = (judul, s, extra = "") => `<div class="kotak"><div class="label">${judul}</div>
    <div class="nilai">${esc(s.nilai)}</div><div class="keterangan">${esc(s.keterangan)}</div>${extra}</div>`;

  isi.innerHTML = `
    <div class="aksi-atas no-print">
      <a class="tombol" href="#/tanggal/${lap.tanggalISO}">&larr; Laporan ${esc(lap.tanggal)}</a>
      <a class="tombol" href="#/">Beranda</a>
      <button class="tombol utama" type="button" onclick="cetakLaporan(this)">Print A4</button>
      <button class="tombol teal" type="button" onclick="cetakLaporan(this)">Unduh PDF</button>
    </div>
    <div class="riwayat no-print"><span>Riwayat laporan:</span>${tombolRiwayat}</div>
    <article class="lembar">
      <div class="lembar-kepala">
        <div class="usaha">${KONTAK.namaUsaha}</div>
        <div class="kontak">${KONTAK.tagline} &nbsp;&bull;&nbsp; WA: ${KONTAK.whatsappTampil}</div>
        <h1>Laporan Pengecekan CCTV Villa</h1>
        <p class="sub">Pemeriksaan berkala — ringkasan sederhana untuk owner</p>
        ${labelContoh()}
      </div>
      <div class="lembar-isi">
        <h2>1. Ringkasan Villa</h2>
        <div class="grid-4">
          <div class="kotak"><div class="label">Nama Villa</div><div class="nilai">${esc(villa.nama)}</div><div class="keterangan">${esc(villa.area)}</div></div>
          <div class="kotak"><div class="label">Tanggal</div><div class="nilai">${esc(lap.tanggal)}</div><div class="keterangan">${esc(lap.jam)}</div></div>
          <div class="kotak"><div class="label">Teknisi</div><div class="nilai">${esc(lap.teknisi)}</div><div class="keterangan">${KONTAK.namaUsaha}</div></div>
          <div class="kotak"><div class="label">Berikutnya</div><div class="nilai">${esc(lap.kunjunganBerikutnya)}</div><div class="keterangan">Jadwal 16 / 30-1</div></div>
        </div>
        ${kategoriKamera(villa.kategoriKamera) ? `<div class="kotak sistem-cctv">
          <div class="label">Sistem CCTV</div>
          <div class="nilai">${esc(kategoriKamera(villa.kategoriKamera).nama)} &mdash; ${villa.jumlahKamera || h.total} kamera</div>
          <div class="keterangan">${esc(kategoriKamera(villa.kategoriKamera).kabel)} &bull; Alat perekam: ${esc(kategoriKamera(villa.kategoriKamera).perekam)}</div>
        </div>` : ""}
        <div class="peringatan ${st}"><div class="ikon">${ikonStatus(st)}</div>
          <div><h3>${LABEL_STATUS[st]}</h3><p>${esc(lap.ringkasan)}</p></div></div>
        <div class="grid-4">
          <div class="angka-kartu"><div class="angka">${h.total}</div><div class="keterangan">Total kamera</div></div>
          <div class="angka-kartu"><div class="angka teal">${h.normal}</div><div class="keterangan">Normal</div></div>
          <div class="angka-kartu"><div class="angka kuning">${h.perhatian}</div><div class="keterangan">Perlu perhatian</div></div>
          <div class="angka-kartu"><div class="angka merah">${h.offline}</div><div class="keterangan">Offline / rusak</div></div>
        </div>
        <h2>2. Status Kamera <small>(online = tampil &amp; merekam)</small></h2>
        <div class="tabel-bungkus"><table class="tabel-kamera"><tbody>${barisKamera}</tbody></table></div>
        <h2>3. Rekaman, Penyimpanan &amp; Jaringan</h2>
        <div class="grid-4">
          ${kotakSistem("Rekaman", lap.rekaman)}
          ${kotakSistem("Penyimpanan", lap.penyimpanan, lap.penyimpanan.persen
            ? `<div class="bar"><i style="width:${lap.penyimpanan.persen}%"></i></div>` : "")}
          ${kotakSistem("Lihat dari HP", lap.lihatHp)}
          ${kotakSistem("Alat Perekam", lap.alatPerekam)}
        </div>
        <h2>4. Rekomendasi &amp; Tindak Lanjut</h2>
        <ul class="rekomendasi">${rekomendasi}</ul>
        ${lap.asli && sesi ? `<p class="no-print">Keputusan owner:
          <button type="button" class="tombol ${lap.keputusanOwner === "setuju" ? "utama" : ""}"
            data-grup-proses="keputusan-${lap.id}"
            onclick="kirimKeputusan('${lap.id}','setuju',this)">Setuju</button>
          <button type="button" class="tombol ${lap.keputusanOwner === "ditunda" ? "utama" : ""}"
            data-grup-proses="keputusan-${lap.id}"
            onclick="kirimKeputusan('${lap.id}','ditunda',this)">Ditunda</button>
          ${lap.keputusanOwner ? `<strong>Terpilih: ${lap.keputusanOwner === "setuju" ? "Setuju" : "Ditunda"}</strong>` : ""}</p>
        <p class="hanya-cetak">Keputusan owner: ${lap.keputusanOwner === "setuju" ? "&#9746; Setuju &nbsp; &#9744; Ditunda" : lap.keputusanOwner === "ditunda" ? "&#9744; Setuju &nbsp; &#9746; Ditunda" : "&#9744; Setuju &nbsp; &#9744; Ditunda"}</p>`
        : "<p>Keputusan owner: &#9744; Setuju &nbsp; &#9744; Ditunda</p>"}
        <p>Fokus berikutnya: ${esc(lap.fokusBerikutnya)}</p>
        <h2>5. Foto Bukti</h2>
        ${lap.foto?.length ? `<div class="foto-grid">${lap.foto.map((f) =>
          `<figure class="foto"><img src="${esc(f.url)}" alt="${esc(f.keterangan)}" loading="lazy">
           <figcaption>${esc(f.keterangan)}</figcaption></figure>`).join("")}</div>`
        : `<div class="foto-grid">
          <div class="foto"><strong>Foto 1</strong>Tampilan monitor (semua kamera)</div>
          <div class="foto"><strong>Foto 2</strong>Alat perekam &amp; ruang perangkat</div>
          <div class="foto"><strong>Foto 3</strong>Kamera bermasalah (sebelum)</div>
          <div class="foto"><strong>Foto 4</strong>Kamera bermasalah (sesudah)</div>
        </div>`}
        <h2>6. Kesimpulan</h2>
        <p>${esc(lap.kesimpulan)}</p>
        <div class="ttd">
          <div class="kotak"><div class="label">Teknisi GTG Computer</div><div class="nilai">${esc(lap.teknisi)}</div></div>
          <div class="kotak"><div class="label">Perwakilan Villa / Owner</div><div class="nilai">Nama: ....................</div></div>
        </div>
        <p class="catatan-kecil">Detail teknis disimpan teknisi di lampiran terpisah, tidak ditampilkan ke owner
          kecuali diminta. &bull; ${KONTAK.namaUsaha} &bull; WA: ${KONTAK.whatsappTampil}</p>
      </div>
    </article>`;
  document.title = `Laporan CCTV ${villa.nama} ${lap.tanggal} — GTG COMPUTER`;
  window.scrollTo(0, 0);
}

/* ---------- Semua villa: cari + filter ---------- */
let filterStatus = "semua", kataCari = "";
function halamanSemuaVilla() {
  const villas = semuaVilla()
    .map((v) => ({ villa: v, lap: v.laporan[0] })).filter((x) => x.lap)
    .filter((x) => filterStatus === "semua" || statusKeseluruhan(x.lap) === filterStatus)
    .filter((x) => x.villa.nama.toLowerCase().includes(kataCari.toLowerCase()))
    .sort((a, b) => urutStatus(statusKeseluruhan(a.lap)) - urutStatus(statusKeseluruhan(b.lap)));
  const chip = (nilai, teks) =>
    `<button type="button" class="${filterStatus === nilai ? "aktif" : ""}"
      onclick="filterStatus='${nilai}';halamanSemuaVilla()">${teks}</button>`;
  isi.innerHTML = `<h1 class="judul-halaman">Semua Villa</h1>
    <div class="alat-cari">
      <input type="search" placeholder="Cari nama villa…" value="${esc(kataCari)}"
        oninput="kataCari=this.value;halamanSemuaVilla();const i=document.querySelector('.alat-cari input');i.focus();i.setSelectionRange(i.value.length,i.value.length)">
      <div class="riwayat">${chip("semua", "Semua")}${chip("normal", "Normal")}
        ${chip("perhatian", "Perlu Perhatian")}${chip("offline", "Offline")}</div>
    </div>
    <section class="daftar-villa">${villas.map((x) => kartuVilla(x.villa, x.lap)).join("") ||
      "<p>Tidak ada villa yang cocok.</p>"}</section>`;
  document.title = "Semua Villa — GTG COMPUTER";
}

/* ---------- Admin input ---------- */
// Keadaan form admin (di memori selama halaman admin dibuka).
let admin = null;
function jadwalTerdekat() {
  const kini = new Date(), hasil = [];
  for (let tambah = 0; tambah < 3; tambah++) {
    const d = new Date(kini.getFullYear(), kini.getMonth() + tambah, 1);
    for (const tgl of [1, 16, 30]) {
      const calon = new Date(d.getFullYear(), d.getMonth(), tgl);
      if (calon >= new Date(kini.getFullYear(), kini.getMonth(), kini.getDate()))
        hasil.push(calon.toISOString().slice(0, 10));
    }
  }
  return hasil.slice(0, 4);
}
function mulaiAdmin() {
  const villas = semuaVilla();
  admin = {
    tanggalISO: jadwalTerdekat()[0], villaId: villas[0]?.id || "",
    item: {}, // kunci item -> {status, catatan}
    jam: "", teknisi: "Diyan Santoso", simpanHari: "", persen: "",
    rekomendasi: "", fokus: "", pesan: "",
  };
  muatItemAdmin();
}
function villaAdmin() { return semuaVilla().find((v) => v.id === admin.villaId); }
function daftarItemAdmin() {
  const v = villaAdmin();
  const kameraItems = (v?.daftarKamera || []).map((nama) => ({ kunci: "kam:" + nama, nama: "Kamera " + nama, kamera: nama }));
  return [...kameraItems, ...ITEM_SISTEM.map((i) => ({ kunci: i.kunci, nama: i.nama }))];
}
function muatItemAdmin() {
  // Bila laporan villa+tanggal sudah ada, muat untuk diedit; selain itu semua OK.
  const v = villaAdmin();
  const lama = v?.laporan.find((l) => l.tanggalISO === admin.tanggalISO);
  admin.item = {};
  for (const it of daftarItemAdmin()) {
    let status = "normal", catatan = "";
    if (lama) {
      if (it.kamera) {
        const k = lama.kamera.find((x) => x.lokasi === it.kamera);
        if (k) { status = k.status; catatan = k.status === "normal" ? "" : k.keterangan; }
      } else if (lama[it.kunci]) {
        status = lama[it.kunci].status || "normal";
        catatan = status === "normal" ? "" : lama[it.kunci].keterangan;
      }
    }
    admin.item[it.kunci] = { status, catatan };
  }
  admin.jam = lama?.jam || "";
  admin.simpanHari = lama ? String(lama.penyimpanan.nilai).replace(/[^0-9]/g, "") : "";
  admin.persen = lama?.penyimpanan.persen || "";
  admin.rekomendasi = lama ? lama.rekomendasi.map((r) => r.teks).join("\n") : "";
  admin.fokus = lama?.fokusBerikutnya || "";
}
function ringkasanAdmin() {
  const nilai = Object.values(admin.item);
  return {
    ok: nilai.filter((i) => i.status === "normal").length,
    perhatian: nilai.filter((i) => i.status === "perhatian").length,
    tidakOk: nilai.filter((i) => i.status === "offline").length,
  };
}
function halamanAdmin() {
  if (sesi?.peran !== "admin") {
    isi.innerHTML = `<section class="kartu-cara"><h1>Admin Input Laporan</h1>
      <p>Menu ini khusus admin GTG COMPUTER. Masuk dulu dengan kode admin.</p>
      ${statusServer && !statusServer.adminSiap
        ? `<div class="peringatan perhatian"><div class="ikon">!</div><div>
           <h3>Kode admin belum dipasang</h3>
           <p>Tambahkan env <code>LAPORAN_KODE_ADMIN</code> di Vercel project
           laporan-gtg (kode pilihanmu sendiri, minimal 8 karakter), lalu Redeploy.</p></div></div>` : ""}
      <p><a class="tombol utama" href="#/masuk">Masuk sebagai Admin</a></p></section>`;
    document.title = "Admin Input Laporan — GTG COMPUTER";
    return;
  }
  if (!admin) mulaiAdmin();
  const villas = semuaVilla();
  const r = ringkasanAdmin();
  const barisItem = daftarItemAdmin().map((it) => {
    const s = admin.item[it.kunci] || { status: "normal", catatan: "" };
    const tombol = ["normal", "perhatian", "offline"].map((st) =>
      `<button type="button" class="pilih ${st} ${s.status === st ? "aktif" : ""}"
        onclick="admin.item['${esc(it.kunci)}'].status='${st}';halamanAdmin()">${LABEL_OK[st]}</button>`).join("");
    return `<div class="item-cek">
      <div class="item-nama">${esc(it.nama)}</div>
      <div class="item-pilih">${tombol}</div>
      ${s.status !== "normal" ? `<input class="item-catatan" type="text"
        placeholder="Catatan singkat, mis. kamera offline, kabel perlu diganti"
        value="${esc(s.catatan)}"
        oninput="admin.item['${esc(it.kunci)}'].catatan=this.value">` : ""}
    </div>`;
  }).join("");

  isi.innerHTML = `
    <h1 class="judul-halaman">Admin Input Laporan</h1>
    ${adaContoh() ? `<div class="peringatan perhatian"><div class="ikon">!</div><div>
      <h3>Belum ada data villa asli</h3>
      <p>Yang tampil masih data contoh. Buat data villa asli lewat
      <strong>Data Villa Baru</strong>, laporan yang disimpan untuk villa asli
      masuk database Supabase GTG dan hanya bisa dibuka owner villa itu.</p></div></div>`
    : `<div class="peringatan normal"><div class="ikon">&#10003;</div><div>
      <p>Mode admin — laporan villa asli tersimpan di database Supabase GTG.</p></div></div>`}
    ${admin.pesan ? `<div class="peringatan normal"><div class="ikon">&#10003;</div><div><p>${admin.pesan}</p></div></div>` : ""}

    <section class="kartu-form">
      <h2>1. Pilih Tanggal Laporan (jadwal 16 dan 30/1)</h2>
      <div class="riwayat">${jadwalTerdekat().map((iso) =>
        `<button type="button" class="${admin.tanggalISO === iso ? "aktif" : ""}"
          onclick="admin.tanggalISO='${iso}';muatItemAdmin();halamanAdmin()">${labelTanggal(iso)}</button>`).join("")}</div>
      <label>Tanggal lain <input type="date" value="${admin.tanggalISO}"
        onchange="admin.tanggalISO=this.value;muatItemAdmin();halamanAdmin()"></label>

      <h2>2. Pilih Villa</h2>
      <label>Villa <select onchange="admin.villaId=this.value;muatItemAdmin();halamanAdmin()">
        ${villas.map((v) => `<option value="${v.id}" ${v.id === admin.villaId ? "selected" : ""}>${esc(v.nama)} — ${esc(v.area)}</option>`).join("")}
      </select></label>
      <p><a class="tombol" href="#/admin/villa">+ Data Villa Baru (dibuat sekali)</a></p>

      <h2>3. Hasil Cek — pilih OK / Perlu Perhatian / Tidak OK</h2>
      <p class="pengantar">Ringkasan otomatis: <strong>${r.ok} OK</strong>,
        <strong>${r.perhatian} Perlu Perhatian</strong>, <strong>${r.tidakOk} Tidak OK</strong>.</p>
      ${barisItem}

      <h2>4. Keterangan Tambahan</h2>
      <div class="grid-form">
        <label>Jam cek <input type="text" placeholder="10.00–11.00 WITA" value="${esc(admin.jam)}"
          oninput="admin.jam=this.value"></label>
        <label>Teknisi <input type="text" value="${esc(admin.teknisi)}"
          oninput="admin.teknisi=this.value"></label>
        <label>Rekaman tersimpan (hari) <input type="number" min="0" placeholder="21"
          value="${esc(admin.simpanHari)}" oninput="admin.simpanHari=this.value"></label>
        <label>Penyimpanan terpakai (%) <input type="number" min="0" max="100" placeholder="78"
          value="${esc(admin.persen)}" oninput="admin.persen=this.value"></label>
      </div>
      <label>Rekomendasi (satu baris satu rekomendasi)
        <textarea rows="3" placeholder="Ganti kabel kamera gudang. Perkiraan biaya setelah survey."
          oninput="admin.rekomendasi=this.value">${esc(admin.rekomendasi)}</textarea></label>
      <label>Fokus kunjungan berikutnya <input type="text"
        placeholder="gudang + kolam. Barang dibawa: konektor cadangan."
        value="${esc(admin.fokus)}" oninput="admin.fokus=this.value"></label>

      <p class="aksi-baris">
        <button class="tombol utama besar" type="button" onclick="simpanLaporanAdmin(this)">Simpan Laporan</button>
        <a class="tombol" href="#/tanggal/${admin.tanggalISO}">Lihat sebagai Owner</a>
      </p>
      <p class="catatan-kecil">Sesudah simpan, ulangi untuk villa berikutnya pada tanggal yang sama.
        Laporan ringkas per tanggal tersusun otomatis.</p>
      <h2>5. Foto Bukti (villa asli, sesudah laporan tersimpan)</h2>
      <div class="grid-form">
        <label>Keterangan foto <select id="fotoKet">
          <option>Tampilan monitor (semua kamera)</option>
          <option>Alat perekam &amp; ruang perangkat</option>
          <option>Kamera bermasalah (sebelum)</option>
          <option>Kamera bermasalah (sesudah)</option>
        </select></label>
        <label>File foto <input id="fotoFile" type="file" accept="image/*"
          onchange="tampilInfoFoto(this)"></label>
      </div>
      <p class="catatan-kecil" id="fotoInfo">Foto otomatis dikompres di HP/browser
        sebelum unggah (lebar maks 1600px, JPEG, target di bawah 500 KB, tetap
        terbaca) supaya hemat tempat penyimpanan.</p>
      <p class="aksi-baris"><button class="tombol" type="button"
        onclick="unggahFotoAdmin(this)">Unggah Foto Bukti</button></p>
      <p class="aksi-baris">
        <button class="tombol" type="button" onclick="unduhCadanganAdmin(this)">Unduh Cadangan Data Admin (JSON)</button>
      </p>
    </section>`;
  document.title = "Admin Input Laporan — GTG COMPUTER";
}
function kunjunganBerikutnyaISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  if (d === 16) return `${y}-${String(m).padStart(2, "0")}-30`;
  const nm = m === 12 ? 1 : m + 1, ny = m === 12 ? y + 1 : y;
  return `${ny}-${String(nm).padStart(2, "0")}-16`;
}
async function simpanLaporanAdmin(tombol) {
  const selesai = mulaiProses("simpan-laporan", tombol, "Menyimpan…");
  if (!selesai) return; // klik kedua saat menyimpan: abaikan
  try {
  const v = villaAdmin();
  if (!v || !admin.tanggalISO) return;
  const item = (kunci) => admin.item[kunci] || { status: "normal", catatan: "" };
  const kameraLap = (v.daftarKamera || []).map((nama) => {
    const s = item("kam:" + nama);
    return kamera(nama, s.status,
      s.status === "normal" ? "Gambar jelas." : (s.catatan || LABEL_STATUS[s.status] + "."));
  });
  const sistemLap = (kunci, nilaiOk) => {
    const s = item(kunci);
    return sistem(s.status, s.status === "normal" ? nilaiOk : LABEL_OK[s.status],
      s.status === "normal" ? "Tidak ada masalah." : (s.catatan || "Perlu ditindaklanjuti."));
  };
  const hari = admin.simpanHari ? `± ${admin.simpanHari} hari` : "—";
  const lap = {
    villaId: v.id, tanggalISO: admin.tanggalISO, tanggal: labelTanggal(admin.tanggalISO),
    jam: admin.jam || "—", teknisi: admin.teknisi || "Diyan Santoso",
    kunjunganBerikutnya: tanggalBerikutnya(admin.tanggalISO),
    ringkasan: "", kamera: kameraLap,
    rekaman: sistemLap("rekaman", "Normal"),
    penyimpanan: { ...sistemLap("penyimpanan", hari), nilai: hari,
      persen: Math.min(100, Math.max(0, Number(admin.persen) || 0)) },
    lihatHp: sistemLap("lihatHp", "Bisa"),
    alatPerekam: sistemLap("alatPerekam", "Normal"),
    rekomendasi: admin.rekomendasi.split("\n").map((t) => t.trim()).filter(Boolean)
      .map((teks) => ({ teks, kapan: "Berikutnya", kelas: "perhatian" })),
    fokusBerikutnya: admin.fokus || "pengecekan rutin semua kamera.",
    kesimpulan: "",
  };
  if (!lap.rekomendasi.length)
    lap.rekomendasi = [{ teks: "Tidak ada perbaikan. Lanjutkan pengecekan rutin.", kapan: "Pantau", kelas: "normal" }];
  const st = statusKeseluruhan(lap), t = temuan(lap), h = hitung(lap);
  lap.ringkasan = st === "normal"
    ? "Semua kamera tampil dan merekam. Tidak ada temuan yang perlu ditindaklanjuti."
    : `${h.normal} dari ${h.total} kamera normal. ${t.join(" ")}`;
  lap.kesimpulan = st === "normal"
    ? "Normal. Semua kamera berfungsi, rekaman dan akses HP tidak ada masalah."
    : `${LABEL_STATUS[st]}. ${t.join(" ")} Detail dan rekomendasi ada di laporan ini.`;

  if (v.asli) {
    // Villa asli -> database lewat API server.
    try {
      await api("simpan-laporan", { laporan: {
        ...lap, kunjunganBerikutnyaISO: kunjunganBerikutnyaISO(lap.tanggalISO) } });
      await muatServer();
      admin.pesan = `Laporan ${esc(v.nama)} tanggal ${esc(lap.tanggal)} tersimpan di database. ` +
        `<a href="#/tanggal/${lap.tanggalISO}">Lihat laporan ringkas tanggal ini</a> atau pilih villa berikutnya di atas.`;
    } catch (e) {
      admin.pesan = "Gagal simpan ke database: " + esc(e.message);
    }
  } else {
    const data = bacaAdmin();
    const i = data.laporan.findIndex((l) => l.villaId === v.id && l.tanggalISO === lap.tanggalISO);
    if (i >= 0) data.laporan[i] = lap; else data.laporan.push(lap);
    simpanAdmin(data);
    admin.pesan = `Laporan contoh ${esc(v.nama)} tanggal ${esc(lap.tanggal)} tersimpan di browser ini. ` +
      `<a href="#/tanggal/${lap.tanggalISO}">Lihat laporan ringkas tanggal ini</a> atau pilih villa berikutnya di atas.`;
  }
  halamanAdmin();
  window.scrollTo(0, 0);
  } finally { selesai(); }
}
/* ---------- Kompresi foto bukti di browser ----------
   Supaya bucket Storage gratis (1 GB) awet: foto dikecilkan
   sebelum unggah, lebar maks 1600px, JPEG kualitas 0,8, dan
   kualitas/lebar diturunkan bertahap sampai di bawah 500 KB
   bila bisa, tanpa membuat tulisan di foto tidak terbaca. */
const FOTO_LEBAR_MAKS = 1600;
const FOTO_TARGET_BYTE = 500 * 1024;
function formatUkuran(byte) {
  if (byte < 1024) return byte + " B";
  if (byte < 1024 * 1024)
    return (byte / 1024).toFixed(0).replace(".", ",") + " KB";
  return (byte / (1024 * 1024)).toFixed(1).replace(".", ",") + " MB";
}
function tampilInfoFoto(input) {
  const info = document.getElementById("fotoInfo");
  const file = input.files?.[0];
  if (!info || !file) return;
  info.textContent = `Foto dipilih: ${file.name} (${formatUkuran(file.size)}). ` +
    "Saat diunggah foto dikompres otomatis: lebar maks 1600px, JPEG, " +
    "target di bawah 500 KB.";
}
async function bacaGambar(file) {
  // createImageBitmap menghormati orientasi foto HP (EXIF).
  if (window.createImageBitmap) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { sumber: bmp, lebar: bmp.width, tinggi: bmp.height,
        tutup: () => bmp.close?.() };
    } catch { /* coba cara lain di bawah */ }
    try {
      const bmp = await createImageBitmap(file);
      return { sumber: bmp, lebar: bmp.width, tinggi: bmp.height,
        tutup: () => bmp.close?.() };
    } catch { /* coba cara lain di bawah */ }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((berhasil, gagal) => {
      const i = new Image();
      i.onload = () => berhasil(i);
      i.onerror = gagal;
      i.src = url;
    });
    return { sumber: img, lebar: img.naturalWidth, tinggi: img.naturalHeight,
      tutup: () => URL.revokeObjectURL(url) };
  } catch (e) {
    URL.revokeObjectURL(url);
    throw e;
  }
}
async function kompresFoto(file) {
  // Foto JPEG yang sudah kecil dan tidak terlalu lebar: pakai apa
  // adanya, tidak perlu dikompres ulang (kualitas tidak turun).
  let gambar;
  try {
    gambar = await bacaGambar(file);
  } catch {
    if (file.size <= FOTO_TARGET_BYTE)
      return { blob: file, mime: file.type || "image/jpeg", dikompres: false };
    throw new Error("format foto ini tidak bisa dibaca browser untuk " +
      "dikompres. Simpan/ekspor dulu sebagai JPG, lalu unggah lagi.");
  }
  try {
    if (file.type === "image/jpeg" && file.size <= FOTO_TARGET_BYTE &&
        gambar.lebar <= FOTO_LEBAR_MAKS)
      return { blob: file, mime: "image/jpeg", dikompres: false };
    const lebarAwal = Math.min(FOTO_LEBAR_MAKS, gambar.lebar);
    const buatJpeg = (lebarTarget, kualitas) => new Promise((berhasil, gagal) => {
      const tinggiTarget = Math.max(1,
        Math.round(gambar.tinggi * lebarTarget / gambar.lebar));
      const kanvas = document.createElement("canvas");
      kanvas.width = lebarTarget;
      kanvas.height = tinggiTarget;
      const ctx = kanvas.getContext("2d");
      ctx.fillStyle = "#ffffff"; // JPEG tidak punya transparansi
      ctx.fillRect(0, 0, lebarTarget, tinggiTarget);
      ctx.drawImage(gambar.sumber, 0, 0, lebarTarget, tinggiTarget);
      kanvas.toBlob((blob) => blob ? berhasil(blob)
        : gagal(new Error("kompresi foto gagal")), "image/jpeg", kualitas);
    });
    // Mulai kualitas 0,8; turun bertahap hanya bila masih > 500 KB.
    let blob = await buatJpeg(lebarAwal, 0.8);
    const langkah = [
      [lebarAwal, 0.7], [lebarAwal, 0.6],
      [Math.min(lebarAwal, 1280), 0.65],
      [Math.min(lebarAwal, 1024), 0.6],
      [Math.min(lebarAwal, 1024), 0.5],
    ];
    for (const [lebar, kualitas] of langkah) {
      if (blob.size <= FOTO_TARGET_BYTE) break;
      blob = await buatJpeg(lebar, kualitas);
    }
    // Hasil kompres lebih besar dari aslinya yang sudah kecil:
    // pakai file asli saja.
    if (blob.size >= file.size && file.size <= FOTO_TARGET_BYTE)
      return { blob: file, mime: file.type || "image/jpeg", dikompres: false };
    return { blob, mime: "image/jpeg", dikompres: true };
  } finally {
    gambar.tutup();
  }
}
async function unggahFotoAdmin(tombol) {
  const selesai = mulaiProses("unggah-foto", tombol, "Mengompres…");
  if (!selesai) return; // klik kedua saat mengunggah: abaikan
  try {
    const v = villaAdmin();
    const file = document.getElementById("fotoFile")?.files?.[0];
    if (!v?.asli) { admin.pesan = "Foto bukti hanya untuk villa asli. Buat data villa asli dulu."; halamanAdmin(); return; }
    if (!file) { admin.pesan = "Pilih file foto dulu."; halamanAdmin(); return; }
    if (!file.type.startsWith("image/")) { admin.pesan = "File yang dipilih bukan foto."; halamanAdmin(); return; }
    if (file.size > 25 * 1024 * 1024) { admin.pesan = "Foto asli terlalu besar, maksimal 25 MB sebelum dikompres."; halamanAdmin(); return; }
    const keterangan = document.getElementById("fotoKet").value;
    let hasilKompres;
    try {
      hasilKompres = await kompresFoto(file);
    } catch (e) {
      admin.pesan = "Gagal mengompres foto: " + esc(e.message);
      halamanAdmin(); window.scrollTo(0, 0); return;
    }
    if (tombol) tombol.textContent = "Mengunggah…";
    const ukuranInfo = hasilKompres.dikompres
      ? ` Ukuran ${formatUkuran(file.size)} → ${formatUkuran(hasilKompres.blob.size)} ` +
        "(dikompres di browser, lebar maks 1600px)."
      : ` Ukuran ${formatUkuran(file.size)} (sudah kecil, tidak dikompres ulang).`;
    const dataBase64 = await new Promise((berhasil, gagal) => {
      const r = new FileReader();
      r.onload = () => berhasil(String(r.result).split(",")[1]);
      r.onerror = gagal;
      r.readAsDataURL(hasilKompres.blob);
    });
    try {
      const hasil = await api("unggah-foto", { villaId: v.id, tanggalISO: admin.tanggalISO,
        keterangan, dataBase64, mime: hasilKompres.mime });
      await muatServer();
      admin.pesan = (hasil.sudahAda
        ? "Foto yang sama sudah tersimpan sebelumnya, tidak digandakan."
        : "Foto bukti terunggah ke bucket privat. Owner villa ini bisa melihatnya di detail laporan.")
        + ukuranInfo;
    } catch (e) { admin.pesan = "Gagal unggah foto: " + esc(e.message); }
    halamanAdmin();
    window.scrollTo(0, 0);
  } finally { selesai(); }
}
async function kirimKeputusan(cekId, keputusan, tombol) {
  const selesai = mulaiProses("keputusan-" + cekId, tombol, "Menyimpan…");
  if (!selesai) return; // Setuju/Ditunda diklik dua kali: abaikan
  try { await api("keputusan", { cekId, keputusan }); await muatServer(); arahkan(); }
  catch (e) { alert("Gagal menyimpan keputusan: " + e.message); }
  finally { selesai(); }
}
function unduhCadanganAdmin(tombol) {
  const selesai = mulaiProses("unduh-cadangan", tombol, "Menyiapkan…");
  if (!selesai) return;
  try {
    const blob = new Blob([JSON.stringify(bacaAdmin(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "cadangan-data-admin-laporan-gtg.json";
    a.click();
    URL.revokeObjectURL(a.href);
  } finally { setTimeout(selesai, 1000); }
}

/* ---------- Admin: data villa (tambah / edit / hapus) ---------- */
let kunciSimpanVilla = "";
function buatKunciSimpanVilla() {
  kunciSimpanVilla = window.crypto?.randomUUID
    ? crypto.randomUUID()
    : Date.now() + "-" + Math.random().toString(36).slice(2);
}
// villaEdit = null -> form tambah baru; terisi -> form edit villa itu.
function formVilla(villaEdit) {
  const v = villaEdit || {};
  const jumlah = v.jumlahKamera || (v.daftarKamera || []).length || 8;
  return `
    <h1 class="judul-halaman">${villaEdit ? "Edit Data Villa" : "Data Villa (dibuat sekali)"}</h1>
    <p class="pengantar">${villaEdit
      ? `Ubah data <strong>${esc(v.nama)}</strong> lalu simpan. Kode owner dan riwayat laporan villa ini tidak berubah.`
      : `Daftarkan villa dan daftar kameranya sekali saja. Sesudah itu,
      tiap tanggal 16 dan 30/1 tinggal pilih villa ini di Admin Input.`}</p>
    <section class="kartu-form">
      <label>Nama villa <input id="vNama" type="text" placeholder="Villa Contoh D"
        value="${esc(v.nama || "")}"></label>
      <label>Area <input id="vArea" type="text" placeholder="Canggu, Bali"
        value="${esc(v.area || "")}"></label>
      <label>Owner / perwakilan <input id="vOwner" type="text" placeholder="Nama owner"
        value="${esc(v.owner || "")}"></label>
      <h2>Kategori Kamera</h2>
      <div class="kategori-grid" role="radiogroup" aria-label="Kategori kamera">
        ${KATEGORI_KAMERA.map((k, i) => `<label class="kategori-pilih">
          <input type="radio" name="vKategori" value="${k.nilai}"
            ${(v.kategoriKamera ? v.kategoriKamera === k.nilai : i === 0) ? "checked" : ""}>
          <span><strong>${esc(k.nama)}</strong>
          <small>Kabel: ${esc(k.kabel)}<br>Alat perekam: ${esc(k.perekam)}<br>Cocok untuk: ${esc(k.target)}</small></span>
        </label>`).join("")}
      </div>
      <label>Jumlah kamera
        <input id="vJumlah" type="number" min="1" max="64" step="1" value="${jumlah}"
          oninput="gambarNamaKamera()"></label>
      <p class="pengantar">Nama kamera terisi otomatis <strong>Cam 1, Cam 2, dan seterusnya</strong>.
        Ganti dengan nama lokasi bila tahu, misalnya Gerbang depan atau Kolam renang.</p>
      <div id="vNamaKamera" class="grid-form"></div>
      <p class="aksi-baris"><button class="tombol utama besar" type="button"
        onclick="simpanVilla('${villaEdit ? villaEdit.id : ""}', this)">${villaEdit ? "Simpan Perubahan Villa" : "Simpan Data Villa"}</button>
      <a class="tombol" href="#/admin">&larr; Admin Input</a>
      ${villaEdit ? '<a class="tombol" href="#/admin/villa">Daftar Villa</a>' : ""}</p>
      <p id="vPesan" class="catatan-kecil"></p>
    </section>`;
}
function daftarVillaAdmin() {
  return `
    <h2 class="judul-bagian">Villa Terdaftar</h2>
    <section class="daftar-villa">${semuaVilla().map((v) => `<div class="kartu-villa">
      <h3>${esc(v.nama)}${v.asli ? "" : " (contoh)"}</h3><div class="area">${esc(v.area)}</div>
      <div class="meta">${labelSistem(v) ? `<span>Sistem: ${esc(labelSistem(v))}</span>` : ""}
      <span>${v.jumlahKamera || (v.daftarKamera || []).length} kamera: ${esc((v.daftarKamera || []).join(", "))}</span>
      <span>${v.laporan.length} laporan</span></div>
      ${v.asli ? `<p class="aksi-baris">
        <a class="tombol" href="#/admin/villa/${v.id}">Edit Villa</a>
        <button class="tombol" type="button"
          onclick="tampilKodeOwner('${v.id}', this)">Kode Owner</button>
        <button class="tombol bahaya" type="button"
          onclick="bukaHapusVilla('${v.id}')">Hapus Villa</button></p>
        <p class="catatan-kecil" id="kode-${v.id}"></p>
        <div id="hapus-${v.id}"></div>`
      : `<p class="catatan-kecil">Villa contoh tidak bisa diedit/dihapus. Buat data villa asli di form di atas.</p>`}
      </div>`).join("")}</section>`;
}
function halamanAdminVilla() {
  if (sesi?.peran !== "admin") { location.hash = "#/masuk"; return; }
  buatKunciSimpanVilla();
  isi.innerHTML = formVilla(null) + daftarVillaAdmin();
  gambarNamaKamera();
  document.title = "Data Villa — GTG COMPUTER";
}
function halamanAdminEditVilla(id) {
  if (sesi?.peran !== "admin") { location.hash = "#/masuk"; return; }
  const v = semuaVilla().find((x) => x.id === id && x.asli);
  if (!v) { halamanAdminVilla(); return; }
  buatKunciSimpanVilla();
  isi.innerHTML = formVilla(v) + `
    <section class="kartu-form zona-bahaya">
      <h2>Hapus Villa Ini</h2>
      <p>Menghapus <strong>${esc(v.nama)}</strong> bersifat permanen: data villa,
        daftar kamera, <strong>seluruh riwayat laporan (${v.laporan.length} laporan)</strong>,
        dan foto buktinya ikut terhapus. Kode owner villa ini tidak berlaku lagi.
        Villa lain tidak terpengaruh.</p>
      <div id="hapus-${v.id}"></div>
      <p class="aksi-baris"><button class="tombol bahaya" type="button"
        onclick="bukaHapusVilla('${v.id}')">Hapus Villa Permanen</button></p>
    </section>` + daftarVillaAdmin();
  gambarNamaKamera(v.daftarKamera || []);
  document.title = `Edit Villa ${v.nama} — GTG COMPUTER`;
  window.scrollTo(0, 0);
}
// Kotak konfirmasi hapus: wajib ketik DELETE atau nama villa persis.
function bukaHapusVilla(id) {
  const v = semuaVilla().find((x) => x.id === id);
  const wadah = document.getElementById("hapus-" + id);
  if (!v || !wadah) return;
  wadah.innerHTML = `
    <div class="peringatan offline"><div class="ikon">!</div><div>
      <h3>Hapus permanen ${esc(v.nama)}?</h3>
      <p>Seluruh riwayat laporan (${v.laporan.length} laporan) dan foto bukti villa ini
        ikut terhapus dan tidak bisa dikembalikan. Villa lain aman.</p>
      <label>Ketik <strong>DELETE</strong> atau nama villa persis (<strong>${esc(v.nama)}</strong>)
        <input id="konfirmasi-${v.id}" type="text" autocomplete="off"
          placeholder="DELETE"></label>
      <p class="aksi-baris">
        <button class="tombol bahaya" type="button" data-grup-proses="hapus-${v.id}"
          onclick="hapusVilla('${v.id}', this)">Ya, Hapus Permanen</button>
        <button class="tombol" type="button" data-grup-proses="hapus-${v.id}"
          onclick="document.getElementById('hapus-${v.id}').innerHTML=''">Batal</button>
      </p>
      <p class="catatan-kecil" id="pesanHapus-${v.id}"></p>
    </div></div>`;
  document.getElementById("konfirmasi-" + id)?.focus();
}
async function hapusVilla(id, tombol) {
  const selesai = mulaiProses("villa-" + id, tombol, "Menghapus…");
  if (!selesai) return; // klik kedua saat menghapus: abaikan
  try {
  const v = semuaVilla().find((x) => x.id === id);
  const konfirmasi = document.getElementById("konfirmasi-" + id)?.value.trim() || "";
  const pesan = document.getElementById("pesanHapus-" + id);
  if (!v) return;
  if (konfirmasi !== "DELETE" && konfirmasi !== v.nama) {
    if (pesan) pesan.textContent =
      `Konfirmasi tidak cocok. Ketik DELETE atau nama villa persis: ${v.nama}`;
    return;
  }
  if (!confirm(`Hapus permanen ${v.nama} beserta seluruh riwayat laporannya?`)) return;
  try {
    await api("hapus-villa", { villaId: id, konfirmasi });
    if (admin?.villaId === id) admin = null;
    await muatServer();
    location.hash = "#/admin/villa";
    halamanAdminVilla();
    const el = document.getElementById("vPesan");
    if (el) el.innerHTML =
      `Villa <strong>${esc(v.nama)}</strong> dan seluruh riwayatnya sudah terhapus.`;
  } catch (e) {
    if (pesan) pesan.textContent = "Gagal hapus: " + e.message;
  }
  } finally { selesai(); }
}
// Gambar kolom nama kamera Cam 1..N sesuai jumlah; nama yang sudah
// diganti (bukan pola Cam N) dipertahankan saat jumlah diubah.
function gambarNamaKamera(namaAwal) {
  const wadah = document.getElementById("vNamaKamera");
  const jumlahEl = document.getElementById("vJumlah");
  if (!wadah || !jumlahEl) return;
  const lama = namaAwal || [...wadah.querySelectorAll(".vNamaCam")].map((el) => el.value);
  let jumlah = Math.floor(Number(jumlahEl.value) || 0);
  jumlah = Math.min(64, Math.max(0, jumlah));
  wadah.innerHTML = Array.from({ length: jumlah }, (_, i) => {
    const nilai = lama[i] && lama[i].trim() ? lama[i] : `Cam ${i + 1}`;
    return `<label>Kamera ${i + 1}
      <input class="vNamaCam" type="text" value="${esc(nilai)}"
        placeholder="Cam ${i + 1}"></label>`;
  }).join("");
}
async function tampilKodeOwner(villaId, tombol) {
  const selesai = mulaiProses("kode-owner-" + villaId, tombol, "Memuat…");
  if (!selesai) return;
  const el = document.getElementById("kode-" + villaId);
  try {
    const hasil = await api("kode-owner", { villaId });
    el.innerHTML = `Kode login owner <strong>${esc(hasil.villa)}</strong>: ` +
      `<strong>${esc(hasil.kodeOwner)}</strong><br>` +
      `Kirim kode ini ke owner lewat WhatsApp. Owner membuka laporan.gtg.my.id, ` +
      `menu Masuk, lalu memasukkan kode ini. Jangan bagikan ke orang lain.`;
  } catch (e) { el.textContent = "Gagal: " + e.message; }
  finally { selesai(); }
}
// idEdit kosong = tambah villa baru; terisi = edit/update villa itu.
async function simpanVilla(idEdit, tombol) {
  const selesai = mulaiProses(
    idEdit ? "villa-" + idEdit : "villa-baru", tombol, "Menyimpan…");
  if (!selesai) return; // klik kedua saat menyimpan: abaikan
  try {
  const nama = document.getElementById("vNama").value.trim();
  const kategori = document.querySelector('input[name="vKategori"]:checked')?.value || "";
  const jumlahKamera = Math.floor(Number(document.getElementById("vJumlah").value) || 0);
  const daftarKamera = [...document.querySelectorAll(".vNamaCam")]
    .map((el, i) => el.value.trim() || `Cam ${i + 1}`);
  const pesan = document.getElementById("vPesan");
  if (!nama || !kategoriKamera(kategori) || jumlahKamera < 1 || jumlahKamera > 64
      || daftarKamera.length !== jumlahKamera) {
    pesan.textContent = "Nama villa, kategori kamera, dan jumlah kamera (1-64) wajib benar.";
    return;
  }
  if (new Set(daftarKamera.map((n) => n.toLowerCase())).size !== daftarKamera.length) {
    pesan.textContent = "Nama kamera tidak boleh sama. Ganti nama yang dobel, misalnya Cam 1 dan Cam 2.";
    return;
  }
  const isiForm = {
    nama,
    area: document.getElementById("vArea").value.trim() || "Bali",
    owner: document.getElementById("vOwner").value.trim(),
    kategoriKamera: kategori,
    jumlahKamera,
    daftarKamera,
  };
  try {
    const hasil = idEdit
      ? await api("edit-villa", { villaId: idEdit, ...isiForm })
      : await api("simpan-villa", { ...isiForm, kunciIdempoten: kunciSimpanVilla });
    await muatServer();
    if (admin) { admin.villaId = hasil.villaId; muatItemAdmin(); }
    if (idEdit) {
      halamanAdminEditVilla(idEdit);
      const el = document.getElementById("vPesan");
      if (el) el.innerHTML =
        `Perubahan villa <strong>${esc(nama)}</strong> tersimpan. Kode owner tetap: ` +
        `<strong>${esc(hasil.kodeOwner)}</strong>. Riwayat laporan tidak hilang.` +
        (hasil.peringatan ? `<br><strong>${esc(hasil.peringatan)}</strong>` : "") +
        `<br><a href="#/admin">Lanjut isi laporan &rarr;</a>`;
    } else {
      halamanAdminVilla();
      const el = document.getElementById("vPesan");
      if (el) el.innerHTML =
        `Data villa <strong>${esc(nama)}</strong> tersimpan di database.<br>` +
        `Kode login owner: <strong>${esc(hasil.kodeOwner)}</strong> — kirim ke owner ` +
        `lewat WhatsApp, jangan bagikan ke orang lain.` +
        (hasil.peringatan ? `<br><strong>${esc(hasil.peringatan)}</strong>` : "") +
        `<br><a href="#/admin">Lanjut isi laporan pertama &rarr;</a>`;
    }
    window.scrollTo(0, 0);
  } catch (e) {
    pesan.textContent = "Gagal simpan ke database: " + e.message;
  }
  } finally { selesai(); }
}

/* ---------- Cara membaca ---------- */
function halamanCara() {
  isi.innerHTML = `<section class="kartu-cara">
    <h1>Cara Membaca Laporan</h1>
    <ol>
      <li><strong>Beranda</strong> menampilkan laporan terbaru terakhir dan villa yang bermasalah.</li>
      <li><strong>Laporan per Tanggal</strong> membuka satu lembar A4 ringkas berisi semua villa yang dicek tanggal itu.</li>
      <li><strong>Klik villa</strong> untuk detail: status tiap kamera, rekaman, penyimpanan, rekomendasi, foto bukti.</li>
      <li><strong>Riwayat laporan</strong> di atas detail untuk membuka laporan tanggal sebelumnya.</li>
      <li><strong>Print A4 / Unduh PDF</strong> untuk mencetak atau menyimpan (pilih &ldquo;Save as PDF&rdquo;).</li>
    </ol>
    <p>Pertanyaan? Chat WhatsApp <a href="${KONTAK.whatsappLink}" target="_blank" rel="noopener">${KONTAK.whatsappTampil}</a>.</p>
    <p><a class="tombol utama" href="#/">&larr; Beranda</a></p></section>`;
  document.title = "Cara Membaca Laporan — GTG COMPUTER";
}

/* ---------- Masuk / keluar ---------- */
function halamanMasuk() {
  if (sesi) {
    isi.innerHTML = `<section class="kartu-cara"><h1>Sudah Masuk</h1>
      <p>Kamu masuk sebagai <strong>${sesi.peran === "admin" ? "Admin GTG" : "Owner " + esc(sesi.nama)}</strong>.</p>
      <p class="aksi-baris"><a class="tombol utama" href="#/">Lihat Laporan</a>
      ${sesi.peran === "admin" ? '<a class="tombol" href="#/admin">Admin Input</a>' : ""}
      <button class="tombol" type="button" onclick="keluar(this)">Keluar</button></p></section>`;
  } else {
    isi.innerHTML = `<section class="kartu-cara"><h1>Masuk Laporan CCTV</h1>
      <p>Owner: masukkan <strong>kode owner</strong> yang dikirim GTG COMPUTER
      lewat WhatsApp. Admin: masukkan kode admin.</p>
      ${statusServer && !statusServer.adminSiap
        ? `<div class="peringatan perhatian"><div class="ikon">!</div><div>
           <p>Admin: env <code>LAPORAN_KODE_ADMIN</code> belum dipasang di Vercel,
           jadi login admin belum bisa. Owner tetap bisa masuk dengan kode owner.</p></div></div>` : ""}
      <label>Kode masuk <input id="kodeMasuk" type="password" autocomplete="current-password"
        placeholder="Kode dari GTG COMPUTER"
        onkeydown="if(event.key==='Enter')masuk(document.getElementById('tombolMasuk'))"></label>
      <p class="aksi-baris"><button class="tombol utama besar" type="button" id="tombolMasuk"
        onclick="masuk(this)">Masuk</button></p>
      <p id="pesanMasuk" class="catatan-kecil"></p>
      <p class="catatan-kecil">Belum punya kode? Chat WhatsApp
        <a href="${KONTAK.whatsappLink}" target="_blank" rel="noopener">${KONTAK.whatsappTampil}</a>.</p>
      </section>`;
  }
  document.title = "Masuk — GTG COMPUTER";
}
async function masuk(tombol) {
  const selesai = mulaiProses("masuk", tombol, "Memeriksa…");
  if (!selesai) return; // klik/Enter kedua saat login: abaikan
  try {
    const kode = document.getElementById("kodeMasuk").value.trim();
    const pesan = document.getElementById("pesanMasuk");
    if (!kode) { pesan.textContent = "Kode wajib diisi."; return; }
    pesan.textContent = "Memeriksa kode…";
    try {
      await api("masuk", { kode });
      await muatServer();
      location.hash = sesi?.peran === "admin" ? "#/admin" : "#/";
      arahkan();
    } catch (e) { pesan.textContent = e.message; }
  } finally { selesai(); }
}
async function keluar(tombol) {
  const selesai = mulaiProses("keluar", tombol, "Keluar…");
  if (!selesai) return;
  try {
    try { await api("keluar", {}); } catch {}
    await muatServer();
    admin = null;
    location.hash = "#/";
    arahkan();
  } finally { selesai(); }
}

/* ---------- Pengarah + menu ---------- */
function arahkan() {
  const b = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (b[0] === "villa" && b[1]) halamanDetail(b[1], b[2] || "");
  else if (b[0] === "tanggal" && b[1]) halamanTanggal(b[1]);
  else if (b[0] === "tanggal") halamanDaftarTanggal();
  else if (b[0] === "semua") halamanSemuaVilla();
  else if (b[0] === "admin" && b[1] === "villa" && b[2]) halamanAdminEditVilla(b[2]);
  else if (b[0] === "admin" && b[1] === "villa") halamanAdminVilla();
  else if (b[0] === "admin") halamanAdmin();
  else if (b[0] === "cara") halamanCara();
  else if (b[0] === "masuk") halamanMasuk();
  else halamanBeranda();
  tutupMenu();
}
window.addEventListener("hashchange", arahkan);

const drawer = document.getElementById("drawer");
const drawerLatar = document.getElementById("drawerLatar");
const tombolMenu = document.getElementById("tombolMenu");
function bukaMenu() {
  drawer.classList.add("buka"); drawerLatar.hidden = false;
  tombolMenu.setAttribute("aria-expanded", "true");
}
function tutupMenu() {
  drawer.classList.remove("buka"); drawerLatar.hidden = true;
  tombolMenu.setAttribute("aria-expanded", "false");
}
tombolMenu.addEventListener("click", bukaMenu);
document.getElementById("tombolTutupMenu").addEventListener("click", tutupMenu);
drawerLatar.addEventListener("click", tutupMenu);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") tutupMenu(); });

// Muat sesi + data asli dulu, baru tampilkan halaman.
isi.innerHTML = "<p class=\"pengantar\">Memuat laporan\u2026</p>";
muatServer().then(arahkan);
