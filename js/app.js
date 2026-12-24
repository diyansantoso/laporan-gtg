// ============================================================
// SISTEM LAPORAN CCTV GTG — laporan.gtg.my.id
// Alur: data lokasi dibuat sekali → Admin pilih tanggal 16 / 30-1
// → pilih lokasi → OK / Tidak OK / Perlu Perhatian per item → Simpan
// → laporan ringkas per tanggal (A4) → owner klik lokasi = detail.
//
// Data asli: API server Vercel (api/laporan.js) + tabel laporan_*
// Supabase GTG, hanya tampil setelah login admin/owner.
// Halaman awal sebelum masuk hanya layar kode owner, tanpa laporan
// sama sekali. Satu kode owner membuka semua lokasi milik owner itu.
// Admin GTG masuk terpisah lewat /admin.
// ============================================================

const isi = document.getElementById("isi");
const KUNCI_ADMIN = "laporanGtgAdminV1";
const FOTO_MAKS_PER_LAPORAN = 12; // sama dengan batas server api/laporan.js
// Foto yang sudah dipilih di HP disimpan di memori halaman: menekan
// Simpan Laporan / mengganti tanggal-lokasi menggambar ulang form dan
// dulu pilihan foto ikut hilang, sehingga unggah terasa "tidak bisa".
let fotoDipilihAdmin = [];
let fotoKetAdmin = "Layar monitor — semua kamera tampil";
let fotoKetDipilihAdmin = []; // keterangan per foto terpilih, sejajar fotoDipilihAdmin
let fotoPratinjauAdmin = []; // {file,url} pratinjau Foto 1, Foto 2, ... sebelum/saat unggah otomatis
const URUTAN_KET_FOTO = ["Layar monitor — semua kamera tampil",
  "Alat perekam & area perangkat",
  "Kondisi kamera bermasalah — sebelum perbaikan",
  "Kondisi kamera bermasalah — sesudah perbaikan",
  "Foto bukti pengecekan lainnya"];
function keteranganAwalFoto(urutan) {
  // Seringnya unggah 2 foto: Foto 1 layar monitor, Foto 2 alat perekam.
  // Keterangan tetap bisa diedit sesudah foto tersimpan.
  const mulai = Math.max(0, URUTAN_KET_FOTO.indexOf(fotoKetAdmin));
  return URUTAN_KET_FOTO[Math.min(mulai + urutan, URUTAN_KET_FOTO.length - 1)];
}
function sinkronPratinjauFoto() {
  fotoPratinjauAdmin.forEach((x) => {
    if (!fotoDipilihAdmin.includes(x.file)) URL.revokeObjectURL(x.url);
  });
  fotoPratinjauAdmin = fotoDipilihAdmin.map((file) =>
    fotoPratinjauAdmin.find((x) => x.file === file) ||
    { file, url: URL.createObjectURL(file) });
  return fotoPratinjauAdmin;
}

/* ---------- Lightbox foto bukti (owner + admin) ----------
   Klik foto membuka tampilan besar di halaman yang sama, bukan tab
   baru: bisa zoom (+/-/roda mouse/cubit dua jari/klik dua kali),
   geser foto saat sudah diperbesar, pindah foto sebelum/berikutnya
   (tombol, tombol panah keyboard, atau usap kiri/kanan di HP),
   keterangan tetap tampil, dan tutup dengan tombol/Esc/latar. */
const lightboxFoto = {
  el: null, gambar: null, panggung: null, keterangan: null,
  hitungan: null, tombolZoom: null, daftar: [], indeks: 0,
  skala: 1, x: 0, y: 0, pemicu: null, penunjuk: new Map(),
  awalGeser: null, awalCubit: null, ketukTerakhir: 0, baruKetukDuaKali: 0,
};
function tombolFotoBukti(f, i) {
  const ket = String(f?.keterangan || "").trim();
  return `<button class="foto-buka" type="button"
    data-foto-url="${esc(f.url)}" data-foto-keterangan="${esc(ket)}"
    onclick="bukaLightboxFoto(this)"
    aria-label="Perbesar Foto ${i + 1}${ket ? " — " + esc(ket) : ""}"
    title="Klik untuk membesarkan Foto ${i + 1}">
    <img src="${esc(f.url)}" alt="Foto ${i + 1}${ket ? " — " + esc(ket) : ""}" loading="lazy">
    <span class="foto-perbesar no-print" aria-hidden="true">&#10530; Perbesar</span>
  </button>`;
}
function buatLightboxFoto() {
  if (lightboxFoto.el) return lightboxFoto.el;
  const el = document.createElement("div");
  el.className = "lightbox-foto no-print";
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", "Foto bukti ukuran besar");
  el.innerHTML = `
    <div class="lightbox-latar" data-tutup-lightbox></div>
    <figure class="lightbox-panel">
      <div class="lightbox-atas">
        <span class="lightbox-hitungan" aria-live="polite"></span>
        <div class="lightbox-zoom" role="group" aria-label="Perbesar atau perkecil foto">
          <button type="button" data-zoom="-1" aria-label="Perkecil foto">&minus;</button>
          <button type="button" class="lightbox-zoom-nilai" data-zoom="0"
            aria-label="Kembalikan ukuran foto">100%</button>
          <button type="button" data-zoom="1" aria-label="Perbesar foto">+</button>
        </div>
        <button type="button" class="lightbox-tutup" data-tutup-lightbox
          aria-label="Tutup foto besar">&times;</button>
      </div>
      <div class="lightbox-panggung" tabindex="0"
        aria-label="Area foto. Cubit atau klik dua kali untuk zoom, geser untuk melihat bagian lain, usap kiri atau kanan untuk pindah foto.">
        <img class="lightbox-gambar" alt="" draggable="false">
        <p class="lightbox-status" aria-live="polite">Memuat foto&hellip;</p>
      </div>
      <button type="button" class="lightbox-nav lightbox-sebelumnya"
        aria-label="Foto sebelumnya">&#8249;</button>
      <button type="button" class="lightbox-nav lightbox-berikutnya"
        aria-label="Foto berikutnya">&#8250;</button>
      <figcaption class="lightbox-keterangan"></figcaption>
      <p class="lightbox-petunjuk">Cubit / klik dua kali untuk zoom &bull;
        geser foto saat diperbesar &bull; usap atau tombol panah untuk pindah foto</p>
    </figure>`;
  document.body.appendChild(el);
  Object.assign(lightboxFoto, {
    el,
    gambar: el.querySelector(".lightbox-gambar"),
    panggung: el.querySelector(".lightbox-panggung"),
    keterangan: el.querySelector(".lightbox-keterangan"),
    hitungan: el.querySelector(".lightbox-hitungan"),
    tombolZoom: el.querySelector(".lightbox-zoom-nilai"),
    status: el.querySelector(".lightbox-status"),
  });
  el.querySelectorAll("[data-tutup-lightbox]").forEach((b) =>
    b.addEventListener("click", tutupLightboxFoto));
  el.querySelectorAll("[data-zoom]").forEach((b) =>
    b.addEventListener("click", () => {
      const arah = Number(b.dataset.zoom);
      if (!arah) aturZoomLightbox(1);
      else aturZoomLightbox(lightboxFoto.skala * (arah > 0 ? 1.35 : 1 / 1.35));
    }));
  el.querySelector(".lightbox-sebelumnya").addEventListener("click", () =>
    pindahLightboxFoto(-1));
  el.querySelector(".lightbox-berikutnya").addEventListener("click", () =>
    pindahLightboxFoto(1));
  lightboxFoto.gambar.addEventListener("load", () => {
    lightboxFoto.status.hidden = true;
    jepitGeserLightbox(); gambarTransformLightbox();
  });
  lightboxFoto.gambar.addEventListener("error", () => {
    lightboxFoto.status.hidden = false;
    lightboxFoto.status.textContent =
      "Foto tidak bisa dimuat. Tutup lalu coba buka lagi; bila tetap gagal, tautan foto mungkin sudah kedaluwarsa dan halaman perlu dimuat ulang.";
  });
  const p = lightboxFoto.panggung;
  p.addEventListener("wheel", (e) => {
    e.preventDefault();
    const kotak = p.getBoundingClientRect();
    aturZoomLightbox(lightboxFoto.skala * (e.deltaY < 0 ? 1.15 : 1 / 1.15),
      e.clientX - kotak.left - kotak.width / 2,
      e.clientY - kotak.top - kotak.height / 2);
  }, { passive: false });
  p.addEventListener("dblclick", (e) => {
    if (Date.now() - lightboxFoto.baruKetukDuaKali < 500) return;
    const kotak = p.getBoundingClientRect();
    aturZoomLightbox(lightboxFoto.skala > 1 ? 1 : 2.5,
      e.clientX - kotak.left - kotak.width / 2,
      e.clientY - kotak.top - kotak.height / 2);
  });
  p.addEventListener("pointerdown", mulaiPenunjukLightbox);
  p.addEventListener("pointermove", gerakPenunjukLightbox);
  p.addEventListener("pointerup", akhirPenunjukLightbox);
  p.addEventListener("pointercancel", akhirPenunjukLightbox);
  el.addEventListener("keydown", tombolLightboxFoto);
  window.addEventListener("resize", () => {
    if (!el.hidden) { jepitGeserLightbox(); gambarTransformLightbox(); }
  });
  window.addEventListener("hashchange", () => {
    if (!el.hidden) tutupLightboxFoto();
  });
  return el;
}
function bukaLightboxFoto(tombol) {
  const galeri = tombol.closest(".foto-grid");
  const tombolGaleri = galeri
    ? [...galeri.querySelectorAll("[data-foto-url]")] : [tombol];
  lightboxFoto.daftar = tombolGaleri.map((b) => ({
    url: b.dataset.fotoUrl, keterangan: b.dataset.fotoKeterangan || "",
  })).filter((f) => f.url);
  lightboxFoto.indeks = Math.max(0, tombolGaleri.indexOf(tombol));
  lightboxFoto.pemicu = tombol;
  buatLightboxFoto().hidden = false;
  document.body.classList.add("lightbox-terbuka");
  tampilLightboxFoto();
  lightboxFoto.panggung.focus({ preventScroll: true });
}
function tutupLightboxFoto() {
  if (!lightboxFoto.el || lightboxFoto.el.hidden) return;
  lightboxFoto.el.hidden = true;
  document.body.classList.remove("lightbox-terbuka");
  lightboxFoto.penunjuk.clear();
  lightboxFoto.pemicu?.focus?.({ preventScroll: true });
}
function tampilLightboxFoto() {
  const foto = lightboxFoto.daftar[lightboxFoto.indeks];
  if (!foto) return tutupLightboxFoto();
  lightboxFoto.skala = 1; lightboxFoto.x = 0; lightboxFoto.y = 0;
  lightboxFoto.status.hidden = false;
  lightboxFoto.status.textContent = "Memuat foto…";
  lightboxFoto.gambar.src = foto.url;
  lightboxFoto.gambar.alt =
    `Foto ${lightboxFoto.indeks + 1}${foto.keterangan ? " — " + foto.keterangan : ""}`;
  lightboxFoto.hitungan.textContent =
    `Foto ${lightboxFoto.indeks + 1} dari ${lightboxFoto.daftar.length}`;
  lightboxFoto.keterangan.innerHTML =
    `<strong>Foto ${lightboxFoto.indeks + 1}</strong>` +
    (foto.keterangan ? ` — ${esc(foto.keterangan)}` : "");
  const banyak = lightboxFoto.daftar.length > 1;
  lightboxFoto.el.querySelector(".lightbox-sebelumnya").hidden = !banyak;
  lightboxFoto.el.querySelector(".lightbox-berikutnya").hidden = !banyak;
  gambarTransformLightbox();
  // Muat foto tetangga diam-diam supaya pindah foto terasa cepat.
  [-1, 1].forEach((arah) => {
    const lain = lightboxFoto.daftar[
      (lightboxFoto.indeks + arah + lightboxFoto.daftar.length) %
      lightboxFoto.daftar.length];
    if (lain && lain !== foto) new Image().src = lain.url;
  });
}
function pindahLightboxFoto(arah) {
  if (lightboxFoto.daftar.length < 2) return;
  lightboxFoto.indeks =
    (lightboxFoto.indeks + arah + lightboxFoto.daftar.length) %
    lightboxFoto.daftar.length;
  tampilLightboxFoto();
}
function jepitGeserLightbox() {
  const { gambar, panggung, skala } = lightboxFoto;
  if (!gambar || !panggung || skala <= 1) {
    lightboxFoto.x = 0; lightboxFoto.y = 0; return;
  }
  const maksX = Math.max(0, (gambar.offsetWidth * skala - panggung.clientWidth) / 2);
  const maksY = Math.max(0, (gambar.offsetHeight * skala - panggung.clientHeight) / 2);
  lightboxFoto.x = Math.min(maksX, Math.max(-maksX, lightboxFoto.x));
  lightboxFoto.y = Math.min(maksY, Math.max(-maksY, lightboxFoto.y));
}
function gambarTransformLightbox() {
  if (!lightboxFoto.gambar) return;
  lightboxFoto.gambar.style.transform =
    `translate(${lightboxFoto.x}px, ${lightboxFoto.y}px) scale(${lightboxFoto.skala})`;
  lightboxFoto.gambar.classList.toggle("bisa-digeser", lightboxFoto.skala > 1);
  lightboxFoto.tombolZoom.textContent =
    Math.round(lightboxFoto.skala * 100) + "%";
}
function aturZoomLightbox(skalaBaru, titikX = 0, titikY = 0) {
  const lama = lightboxFoto.skala;
  const baru = Math.min(4, Math.max(1, skalaBaru));
  if (baru === lama) return;
  // Titik di bawah jari/kursor tetap di tempatnya saat zoom berubah.
  lightboxFoto.x = titikX - (titikX - lightboxFoto.x) * (baru / lama);
  lightboxFoto.y = titikY - (titikY - lightboxFoto.y) * (baru / lama);
  lightboxFoto.skala = baru;
  jepitGeserLightbox(); gambarTransformLightbox();
}
function mulaiPenunjukLightbox(e) {
  lightboxFoto.panggung.setPointerCapture?.(e.pointerId);
  lightboxFoto.penunjuk.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (lightboxFoto.penunjuk.size === 1) {
    lightboxFoto.awalGeser = {
      x: e.clientX, y: e.clientY, geserX: lightboxFoto.x,
      geserY: lightboxFoto.y, waktu: Date.now(),
    };
    lightboxFoto.awalCubit = null;
  } else if (lightboxFoto.penunjuk.size === 2) {
    const [a, b] = [...lightboxFoto.penunjuk.values()];
    const kotak = lightboxFoto.panggung.getBoundingClientRect();
    lightboxFoto.awalCubit = {
      jarak: Math.hypot(a.x - b.x, a.y - b.y),
      tengahX: (a.x + b.x) / 2 - kotak.left - kotak.width / 2,
      tengahY: (a.y + b.y) / 2 - kotak.top - kotak.height / 2,
      skala: lightboxFoto.skala, geserX: lightboxFoto.x, geserY: lightboxFoto.y,
    };
    lightboxFoto.awalGeser = null;
  }
}
function gerakPenunjukLightbox(e) {
  if (!lightboxFoto.penunjuk.has(e.pointerId)) return;
  lightboxFoto.penunjuk.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (lightboxFoto.penunjuk.size === 2 && lightboxFoto.awalCubit) {
    const [a, b] = [...lightboxFoto.penunjuk.values()];
    const awal = lightboxFoto.awalCubit;
    const skala = Math.min(4, Math.max(1,
      awal.skala * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, awal.jarak)));
    lightboxFoto.x = awal.tengahX -
      (awal.tengahX - awal.geserX) * (skala / awal.skala);
    lightboxFoto.y = awal.tengahY -
      (awal.tengahY - awal.geserY) * (skala / awal.skala);
    lightboxFoto.skala = skala;
    jepitGeserLightbox(); gambarTransformLightbox();
  } else if (lightboxFoto.awalGeser && lightboxFoto.skala > 1) {
    lightboxFoto.x = lightboxFoto.awalGeser.geserX + e.clientX - lightboxFoto.awalGeser.x;
    lightboxFoto.y = lightboxFoto.awalGeser.geserY + e.clientY - lightboxFoto.awalGeser.y;
    jepitGeserLightbox(); gambarTransformLightbox();
  }
}
function akhirPenunjukLightbox(e) {
  const awal = lightboxFoto.awalGeser;
  lightboxFoto.penunjuk.delete(e.pointerId);
  if (lightboxFoto.penunjuk.size) return;
  lightboxFoto.awalCubit = null;
  lightboxFoto.awalGeser = null;
  if (!awal || e.type === "pointercancel") return;
  const dx = e.clientX - awal.x, dy = e.clientY - awal.y;
  const cepat = Date.now() - awal.waktu < 600;
  // Usap kiri/kanan saat ukuran normal = foto berikut/sebelumnya.
  if (lightboxFoto.skala === 1 && cepat && Math.abs(dx) > 55 &&
      Math.abs(dx) > Math.abs(dy) * 1.4) {
    pindahLightboxFoto(dx < 0 ? 1 : -1);
    return;
  }
  // Ketuk dua kali di HP = zoom masuk/keluar di titik ketukan.
  if (cepat && Math.hypot(dx, dy) < 12) {
    const sekarang = Date.now();
    if (sekarang - lightboxFoto.ketukTerakhir < 350) {
      const kotak = lightboxFoto.panggung.getBoundingClientRect();
      aturZoomLightbox(lightboxFoto.skala > 1 ? 1 : 2.5,
        e.clientX - kotak.left - kotak.width / 2,
        e.clientY - kotak.top - kotak.height / 2);
      lightboxFoto.ketukTerakhir = 0;
      lightboxFoto.baruKetukDuaKali = sekarang;
    } else lightboxFoto.ketukTerakhir = sekarang;
  }
}
function tombolLightboxFoto(e) {
  if (e.key === "Escape") { e.preventDefault(); tutupLightboxFoto(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); pindahLightboxFoto(-1); }
  else if (e.key === "ArrowRight") { e.preventDefault(); pindahLightboxFoto(1); }
  else if (e.key === "+" || e.key === "=") { e.preventDefault(); aturZoomLightbox(lightboxFoto.skala * 1.35); }
  else if (e.key === "-") { e.preventDefault(); aturZoomLightbox(lightboxFoto.skala / 1.35); }
  else if (e.key === "0") { e.preventDefault(); aturZoomLightbox(1); }
  else if (e.key === "Tab") {
    // Fokus tetap di dalam lightbox selama terbuka.
    const bisaFokus = [...lightboxFoto.el.querySelectorAll(
      "button:not([hidden]), .lightbox-panggung")];
    const pertama = bisaFokus[0], terakhir = bisaFokus[bisaFokus.length - 1];
    if (e.shiftKey && document.activeElement === pertama) {
      e.preventDefault(); terakhir.focus();
    } else if (!e.shiftKey && document.activeElement === terakhir) {
      e.preventDefault(); pertama.focus();
    }
  }
}

/* ---------- Sesi login + data server ---------- */
let sesi = null;          // {peran: "admin"|"owner", nama, villaId, ownerKey}
let tautanSesudahMasuk = ""; // tautan laporan yang dibuka tamu (mis. #/a4/<iso>):
                             // sesudah kode owner benar, owner langsung
                             // dibawa ke tautan itu, bukan ke beranda.
let villaServer = [];     // lokasi asli dari database (setelah login)
let dataOwnerServer = []; // Data Owner (admin saja): owner dibuat dulu,
                          // lokasi memilih owner, kamera mengikuti lokasi
let statusServer = null;  // {database, adminSiap}
let tandaTanganServer = { teknisi: null, owner: {} }; // dari API "data"
let kunciTandaTanganSaya = ""; // kunci owner sesi ini (owner saja)
async function api(aksi, body, batasMs) {
  // Di HP jaringan bisa menggantung: beri batas waktu supaya tombol
  // tidak mati selamanya dan admin dapat pesan yang jelas.
  const pengendali = batasMs && window.AbortController ? new AbortController() : null;
  const pewaktu = pengendali
    ? setTimeout(() => pengendali.abort(), batasMs) : null;
  let resp;
  try {
    resp = await fetch("/api/laporan?aksi=" + aksi, body === undefined
      ? { credentials: "same-origin", signal: pengendali?.signal }
      : { method: "POST", credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body), signal: pengendali?.signal });
  } catch (e) {
    if (e?.name === "AbortError")
      throw new Error("jaringan HP terlalu lambat/terputus, coba lagi di sinyal/Wi-Fi yang lebih baik");
    throw new Error("tidak bisa menghubungi server, periksa internet HP lalu coba lagi");
  } finally { if (pewaktu) clearTimeout(pewaktu); }
  const hasil = await resp.json().catch(() => ({}));
  if (!resp.ok || hasil.ok === false)
    throw new Error(hasil.pesan || "Server tidak menjawab (" + resp.status + ").");
  return hasil;
}
/* ---------- Monitoring aktivitas owner (heartbeat) ----------
   Saat owner masuk dan tab terlihat, kirim tanda aktif ringan tiap
   60 detik + saat pindah halaman. Server menghitung lama tab aktif
   perkiraan, halaman terakhir, dan riwayat aksi aman. Admin/
   pratinjau admin tidak dicatat. Kode owner, isi laporan, GPS, dan
   ketikan tidak pernah dikirim. */
let heartbeatOwnerTerakhir = 0;
let halamanOwnerTerakhirDicatat = "";
function konteksHalamanOwner() {
  const b = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (b[0] === "villa" && b[1]) {
    const villa = semuaVilla().find((v) => v.id === b[1]);
    const tanggal = b[2] || villa?.laporan?.[0]?.tanggalISO || "";
    return [villa?.nama || "", tanggal ? labelTanggal(tanggal) : ""]
      .filter(Boolean).join(", ");
  }
  if ((b[0] === "a4" || b[0] === "tanggal" || b[0] === "bermasalah") && b[1])
    return labelTanggal(b[1]);
  return "";
}
function kirimAktivitasOwner(aksiJenis, konteksAksi, paksa) {
  if (sesi?.peran !== "owner" || document.visibilityState === "hidden")
    return;
  const kini = Date.now();
  const halaman = location.hash || "#/";
  if (!paksa && !aksiJenis && kini - heartbeatOwnerTerakhir < 45000) return;
  heartbeatOwnerTerakhir = kini;
  api("owner-aktif", { halaman, konteksHalaman: konteksHalamanOwner(),
    aksiJenis: aksiJenis || "", konteksAksi: konteksAksi || "" }, 10000)
    .catch(() => {}); // monitoring tidak boleh mengganggu owner
}
function catatHalamanOwnerDibuka() {
  if (sesi?.peran !== "owner") return;
  const halaman = (location.hash || "#/") + "|" + konteksHalamanOwner();
  if (halaman === halamanOwnerTerakhirDicatat) return;
  halamanOwnerTerakhirDicatat = halaman;
  kirimAktivitasOwner("buka", "", true);
}
setInterval(() => kirimAktivitasOwner("", "", false), 60000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible")
    kirimAktivitasOwner("", "", true);
});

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
// Print / Unduh: satu klik saja, tombol mati sebentar.
// Judul dokumen dibersihkan dari judul lembar laporan (tanpa alamat
// situs/tanggal jam) supaya nama file PDF rapi; header/footer tepi
// kertas dimatikan lewat @page margin: 0 di css/print.css.
function cetakLaporan(tombol) {
  const selesai = mulaiProses("cetak", tombol, "Membuka cetak…");
  if (!selesai) return;
  const judulAsli = document.title;
  const judulLembar = document.querySelector(".lembar h1")?.textContent.trim();
  if (judulLembar) document.title = judulLembar + " — GTG COMPUTER";
  // Catat Print/Unduh owner (tombolnya sama-sama membuka dialog
  // cetak; label tombol membedakan niat owner). Admin tidak dicatat.
  if (sesi?.peran === "owner")
    kirimAktivitasOwner(/unduh/i.test(tombol?.textContent || "")
      ? "unduh" : "print", judulLembar || konteksHalamanOwner(), true);
  try { window.print(); }
  finally {
    setTimeout(() => { document.title = judulAsli; selesai(); }, 800);
  }
}
async function muatServer() {
  try {
    // Status + data diminta BERSAMAAN (dulu berurutan: dua kali
    // tunggu serverless + Supabase, homepage terasa loading lama).
    // Data yang belum login ditolak 401 dan diabaikan. Batas 15
    // detik supaya jaringan menggantung tidak membuat halaman
    // kosong selamanya.
    const [hasilStatus, hasilData] = await Promise.all([
      api("status", undefined, 15000),
      api("data", undefined, 15000).catch(() => null),
    ]);
    statusServer = hasilStatus;
    sesi = statusServer.sesi;
    if (sesi && hasilData) {
      villaServer = hasilData.villa;
      dataOwnerServer = hasilData.dataOwner || [];
      tandaTanganServer = hasilData.tandaTangan || { teknisi: null, owner: {} };
      kunciTandaTanganSaya = hasilData.kunciTandaTanganSaya || "";
      // Nama jenis sistem CCTV hasil rename admin berlaku untuk
      // admin + owner di semua tampilan laporan.
      terapkanKategoriSistem(hasilData.kategoriSistem);
    } else if (!sesi) { villaServer = []; dataOwnerServer = [];
      tandaTanganServer = { teknisi: null, owner: {} }; kunciTandaTanganSaya = ""; }
  } catch { statusServer = null; sesi = null; villaServer = []; dataOwnerServer = [];
    tandaTanganServer = { teknisi: null, owner: {} }; kunciTandaTanganSaya = ""; }
  perbaruiMenuMasuk();
}
function adaContoh() {
  // Contoh hanya untuk mode admin yang belum punya data asli.
  // Tamu tidak melihat laporan apa pun sebelum masuk.
  return sesi?.peran === "admin" && !villaServer.length;
}
function labelContoh() {
  return adaContoh()
    ? '<span class="label-contoh">CONTOH DATA — BUKAN PELANGGAN ASLI</span>' : "";
}
/* Menu berbeda per peran, dengan bahasa profesional CCTV/lokasi:
   - belum masuk: hanya Hubungi Kami (halaman awal sudah form kode owner).
   - owner: Ringkasan Laporan, Data Lokasi CCTV, Riwayat Laporan,
     Panduan Laporan, Hubungi Kami, Keluar.
   - admin: Ringkasan (/admin), Input Pengecekan, Data Lokasi CCTV,
     Data Owner, Laporan Pengecekan, Aktivitas Owner, Backup & Restore, Keluar.
     Pratinjau tampilan owner bukan menu utama: tombol kecil sesudah
     laporan tersimpan dan di Data Lokasi CCTV. */

/* Ikon SVG garis modern ala it.gtg.my.id (Lucide): stroke 2, sudut
   membulat, ukuran seragam. Hanya tampilan menu/shell. */
const IKON_SVG = {
  clipboard:'<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  chat:'<path d="M21 15a4 4 0 0 1-4 4H7l-4 4V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  activity:'<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  database:'<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/>',
  panel:'<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
  sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h13M21 18h-1"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="19" cy="18" r="2"/>',
  chev:'<path d="m9 18 6-6-6-6"/>'
};
function ikonSvg(nama) {
  return `<svg class="ikon-svg" viewBox="0 0 24 24" aria-hidden="true">${IKON_SVG[nama] || IKON_SVG.clipboard}</svg>`;
}
function ciutkanSidebar() {
  const ciut = document.body.classList.toggle("sidebar-ciut");
  try { localStorage.setItem("laporanGtgSidebarCiut", ciut ? "1" : "0"); } catch (e) {}
  gambarTombolCiutkan();
}
function gambarTombolCiutkan() {
  const b = document.getElementById("tombolCiutkan");
  if (!b) return;
  const ciut = document.body.classList.contains("sidebar-ciut");
  b.innerHTML = `${ikonSvg("panel")}<span class="menu-label">${ciut ? "Buka Menu" : "Ciutkan"}</span>`;
  b.setAttribute("aria-label", ciut ? "Buka Menu" : "Ciutkan");
  b.title = ciut ? "Buka Menu" : "Ciutkan";
}
function bukaSheetBuatBaru() {
  // Buat Baru hanya untuk admin; owner hanya membaca, memberi
  // keputusan, tanda tangan, Print/Unduh, dan Hubungi Kami.
  if (sesi?.peran !== "admin") return;
  document.getElementById("sheetLatar").hidden = false;
  const sh = document.getElementById("sheetBuatBaru");
  sh.hidden = false;
  requestAnimationFrame(() => sh.classList.add("buka"));
  sh.setAttribute("aria-hidden", "false");
}
function tutupSheetBuatBaru() {
  const latar = document.getElementById("sheetLatar");
  if (latar) latar.hidden = true;
  const sh = document.getElementById("sheetBuatBaru");
  if (sh) { sh.classList.remove("buka"); sh.setAttribute("aria-hidden", "true"); }
}
function daftarMenu() {
  const wa = { teks: "Hubungi Kami", href: KONTAK.whatsappLink, luar: true, ikon: "chat", grup: "Bantuan", ket: `Bantuan melalui WhatsApp ${KONTAK.whatsappTampil}` };
  if (!sesi) return [wa];
  if (sesi.peran === "owner") return [
    { teks: "Ringkasan Laporan", href: "#/", kunci: "owner", ikon: "clipboard", grup: "Laporan", ket: "Ringkasan laporan CCTV per tanggal" },
    { teks: "Data Lokasi CCTV", href: "#/lokasi", kunci: "lokasi", ikon: "pin", grup: "Laporan", ket: "Lokasi CCTV, kamera, dan perangkat Anda" },
    { teks: "Riwayat Laporan", href: "#/riwayat", kunci: "riwayat", ikon: "history", grup: "Laporan", ket: "Laporan pengecekan sebelumnya" },
    { teks: "Panduan Laporan", href: "#/cara", kunci: "cara", ikon: "help", grup: "Bantuan", ket: "Penjelasan status dan tindak lanjut" },
    wa,
    { teks: "Keluar", keluar: true, ikon: "logout", grup: "Bantuan", ket: "Keluar dari laporan Anda" },
  ];
  return [
    { teks: "Ringkasan", href: "/admin", kunci: "dashboard", ikon: "grid", grup: "Operasional", ket: "Jadwal dan status pengecekan" },
    { teks: "Input Pengecekan", href: "#/admin", kunci: "input", ikon: "plus", grup: "Operasional", ket: "Catat hasil pengecekan CCTV" },
    { teks: "Data Lokasi CCTV", href: "#/admin/villa", kunci: "villa", ikon: "pin", grup: "Data", ket: "Lokasi CCTV, detail alat, dan kamera" },
    { teks: "Data Owner", href: "#/admin/owner", kunci: "owner-admin", ikon: "users", grup: "Data", ket: "Owner dan kode akses dibuat dulu" },
    { teks: "Laporan Pengecekan", href: "#/laporan", kunci: "laporan", ikon: "clipboard", grup: "Operasional", ket: "Arsip hasil pengecekan CCTV" },
    { teks: "Aktivitas Owner", href: "#/admin/aktivitas", kunci: "aktivitas", ikon: "activity", grup: "Sistem", ket: "Durasi aktif, halaman terakhir, aksi, perangkat, dan IP" },
    { teks: "Backup & Restore", href: "#/admin/backup", kunci: "backup", ikon: "database", grup: "Sistem", ket: "Backup, restore, dan bersihkan data" },
    { teks: "Keluar", keluar: true, ikon: "logout", grup: "Sistem", ket: "Keluar dari akses admin" },
  ];
}
function kunciMenuAktif() {
  const b = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  if (sesi?.peran === "admin") {
    if (b[0] === "admin" && b[1] === "backup") return "backup";
    if (b[0] === "admin" && b[1] === "aktivitas") return "aktivitas";
    if (b[0] === "admin" && b[1] === "kategori-cctv") return "villa";
    if (b[0] === "admin" && b[1] === "owner") return "owner-admin";
    if (b[0] === "admin" && b[1] === "villa") return "villa";
    if (b[0] === "admin") return "input";
    if (["laporan", "tanggal", "semua", "villa"].includes(b[0])) return "laporan";
    return "dashboard";
  }
  if (b[0] === "lokasi") return "lokasi";
  if (b[0] === "riwayat") return "riwayat";
  if (b[0] === "cara") return "cara";
  return "owner";
}
function perbaruiMenu() {
  const merek = document.querySelector(".merek");
  if (merek) merek.href = sesi?.peran === "admin" ? "/admin" : "#/";
  const menu = daftarMenu();
  const aktif = kunciMenuAktif();
  const itemSidebar = (m) => m.keluar
    ? `<button type="button" class="menu-tautan menu-keluar" title="${m.teks}" aria-label="${m.teks}" onclick="keluar(this)"><span class="menu-ikon" aria-hidden="true">${ikonSvg(m.ikon)}</span><span class="menu-label">${m.teks}</span></button>`
    : `<a class="menu-tautan ${m.luar ? "tombol-wa" : ""} ${m.kunci === aktif ? "aktif" : ""}" title="${m.teks}" aria-label="${m.teks}" ${m.luar ? 'target="_blank" rel="noopener"' : ""} ${m.kunci === aktif ? 'aria-current="page"' : ""} href="${m.href}"><span class="menu-ikon" aria-hidden="true">${ikonSvg(m.ikon)}</span><span class="menu-label">${m.teks}</span></a>`;
  const desktop = document.getElementById("menuDesktop");
  if (desktop) {
    let grupTerakhir = "";
    desktop.innerHTML = menu.map((m) => {
      const label = m.grup && m.grup !== grupTerakhir ? `<p class="menu-grup">${m.grup}</p>` : "";
      grupTerakhir = m.grup || grupTerakhir;
      return label + itemSidebar(m);
    }).join("");
  }
  const drawerMenu = document.getElementById("menuDrawer");
  if (drawerMenu) drawerMenu.innerHTML = menu.map((m) => m.keluar
    ? `<button type="button" class="menu-kartu menu-keluar" onclick="keluar(this)"><span class="menu-ikon" aria-hidden="true">${ikonSvg(m.ikon)}</span><span><strong>${m.teks}</strong><small>${m.ket}</small></span></button>`
    : `<a class="menu-kartu ${m.kunci === aktif ? "aktif" : ""}" ${m.luar ? 'target="_blank" rel="noopener"' : ""} ${m.kunci === aktif ? 'aria-current="page"' : ""} href="${m.href}"><span class="menu-ikon" aria-hidden="true">${ikonSvg(m.ikon)}</span><span><strong>${m.teks}</strong><small>${m.ket}</small></span><span class="menu-panah" aria-hidden="true">${ikonSvg("chev")}</span></a>`).join("");
  // Menu bawah HP: 5 tujuan sejajar; Buat Baru hanya admin.
  const bawah = document.getElementById("menuBawah");
  if (bawah) {
    const tujuan = !sesi ? []
      : sesi.peran === "owner"
        ? [["Beranda", "#/", "clipboard", "owner"], ["Lokasi", "#/lokasi", "pin", "lokasi"],
           ["Panduan", "#/cara", "help", "cara"],
           ["Riwayat", "#/riwayat", "history", "riwayat"], ["Hubungi", KONTAK.whatsappLink, "chat", ""]]
        : [["Beranda", "/admin", "grid", "dashboard"], ["Input", "#/admin", "plus", "input"], null,
           ["Lokasi", "#/admin/villa", "pin", "villa"], ["Laporan", "#/laporan", "clipboard", "laporan"]];
    bawah.innerHTML = tujuan.map((t) => t === null
      ? `<button type="button" class="menu-bawah-buat" onclick="bukaSheetBuatBaru()">${ikonSvg("plus")}<span>Buat Baru</span></button>`
      : `<a class="${t[3] && t[3] === aktif ? "aktif" : ""}" ${t[1].startsWith("http") ? 'target="_blank" rel="noopener"' : ""} href="${t[1]}">${ikonSvg(t[2])}<span>${t[0]}</span></a>`).join("");
    bawah.hidden = !sesi;
  }
  // Pilihan Buat Baru: hanya tautan ke halaman existing.
  const sheetAksi = document.getElementById("sheetAksi");
  if (sheetAksi) {
    const pilihan = sesi?.peran !== "admin" ? []
        : [["Input Pengecekan Baru", "#/admin", "plus", "Catat hasil pengecekan CCTV"],
           ["Tambah Lokasi CCTV", "#/admin/villa/baru", "pin", "Lokasi, detail alat, dan kamera"],
           ["Tambah Owner", "#/admin/owner/baru", "users", "Owner dan kode akses dibuat dulu"],
           ["Laporan Pengecekan", "#/laporan", "clipboard", "Arsip dan tindak lanjut"]];
    sheetAksi.innerHTML = pilihan.map((p) =>
      `<a class="sheet-pilihan" ${p[4] ? 'target="_blank" rel="noopener"' : ""} href="${p[1]}" onclick="tutupSheetBuatBaru()"><span class="sheet-ikon">${ikonSvg(p[2])}</span><span><strong>${p[0]}</strong><small>${p[3]}</small></span><span class="menu-panah" aria-hidden="true">${ikonSvg("chev")}</span></a>`).join("");
  }
  const tombolBuat = document.getElementById("tombolBuatBaru");
  if (tombolBuat) {
    tombolBuat.hidden = sesi?.peran !== "admin";
    tombolBuat.innerHTML = `${ikonSvg("plus")}<span>Buat Baru</span>`;
  }
  if (sesi?.peran !== "admin") {
    tutupSheetBuatBaru();
    const sheet = document.getElementById("sheetBuatBaru");
    if (sheet) sheet.hidden = true;
  }
  const judulAtas = document.getElementById("judulAtas");
  if (judulAtas) judulAtas.textContent = !sesi ? "Laporan Pengecekan CCTV"
    : (menu.find((m) => m.kunci === aktif)?.teks || "Laporan Pengecekan CCTV");
  const avatar = document.getElementById("avatarAtas");
  if (avatar) avatar.textContent = sesi?.peran === "admin" ? "AD" : sesi ? "OW" : "GT";
  gambarTombolCiutkan();
  const kaki = document.getElementById("kakiContoh");
  if (kaki) kaki.textContent = !sesi
    ? "Laporan CCTV bersifat pribadi. Owner masuk dengan kode akses dari GTG COMPUTER."
    : sesi.peran === "owner"
      ? "Laporan pribadi lokasi Anda. Detail teknis perangkat disimpan teknisi terpisah."
      : adaContoh()
        ? "Mode admin: data yang tampil masih contoh, bukan pelanggan asli."
        : "Mode admin GTG COMPUTER.";
}
function perbaruiMenuMasuk() { perbaruiMenu(); }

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
function labelKapan(kapan) { return LABEL_KAPAN[kapan] || kapan; }
// Nilai/keterangan sistem laporan lama ("Normal"/"Bisa") ditampilkan
// dengan kalimat konteks pengecekan CCTV agar owner langsung paham.
function nilaiSistemTampil(kunci, s) {
  const item = ITEM_SISTEM.find((i) => i.kunci === kunci);
  if (!item || kunci === "penyimpanan") return s.nilai;
  if (s.status === "normal" && ["Normal", "Bisa"].includes(s.nilai)) return item.nilaiOk;
  if (s.status !== "normal" && ["Perlu Perhatian", "Tidak OK"].includes(s.nilai))
    return LABEL_OK[s.status];
  return s.nilai;
}
function keteranganSistemTampil(kunci, s) {
  const item = ITEM_SISTEM.find((i) => i.kunci === kunci);
  if (item && s.status === "normal" &&
      ["Tidak ada masalah.", "Putar ulang bisa.", "Internet stabil.",
       "Tidak panas, rapi.", "Harddisk sehat."].includes(s.keterangan))
    return item.keteranganOk;
  return s.keterangan;
}

/* ---------- Data gabungan: contoh + admin (localStorage) ---------- */
function bacaAdmin() {
  try { return JSON.parse(localStorage.getItem(KUNCI_ADMIN)) || { villa: [], laporan: [] }; }
  catch { return { villa: [], laporan: [] }; }
}
function simpanAdmin(data) { localStorage.setItem(KUNCI_ADMIN, JSON.stringify(data)); }

function semuaVilla() {
  // Sudah login + ada data asli: tampilkan data asli saja.
  // Owner hanya menerima lokasi-lokasi miliknya dari server.
  if (sesi && villaServer.length) {
    const salin = JSON.parse(JSON.stringify(villaServer));
    for (const v of salin) {
      v.laporan.sort((a, b) => b.tanggalISO.localeCompare(a.tanggalISO));
      if (!v.daftarKamera?.length && v.laporan[0])
        v.daftarKamera = v.laporan[0].kamera.map((k) => k.lokasi);
    }
    return salin;
  }
  if (!sesi || sesi.peran === "owner") return [];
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
    if (s && s.status !== "normal") t.push(`${i.nama}: ${nilaiSistemTampil(i.kunci, s)} — ${s.keterangan}`);
  }
  return t;
}
// Nama pendek item sistem untuk kalimat penyebab status owner.
const NAMA_PENDEK_SISTEM = {
  rekaman: "rekaman", penyimpanan: "penyimpanan rekaman",
  lihatHp: "pantauan dari HP", alatPerekam: "alat perekam",
};
function sistemBermasalah(lap) {
  return ITEM_SISTEM.filter((i) => lap[i.kunci] && lap[i.kunci].status !== "normal");
}
// Kalimat penyebab status keseluruhan, supaya status merah/kuning
// tidak membingungkan saat semua kamera normal tetapi sistemnya
// (rekaman/penyimpanan/pantauan HP/alat perekam) yang bermasalah.
function penyebabStatusLap(lap) {
  const kamera = lap.kamera.filter((k) => k.status !== "normal");
  const sistem = sistemBermasalah(lap);
  if (!kamera.length && !sistem.length) return "";
  const namaSistem = gabungNama(sistem.map((i) => NAMA_PENDEK_SISTEM[i.kunci] || i.nama.toLowerCase()));
  if (!kamera.length)
    return `Semua kamera normal, tetapi ada masalah pada ${namaSistem}.`;
  if (!sistem.length)
    return `Penyebabnya ${kamera.length} kamera bermasalah (${gabungNama(kamera.map((k) => k.lokasi))}).`;
  return `Penyebabnya ${kamera.length} kamera bermasalah dan masalah pada ${namaSistem}.`;
}
/* Rekomendasi yang tampil ke owner selalu disesuaikan dengan status
   lokasi, termasuk laporan lama yang sudah tersimpan:
   - Lokasi bermasalah/perlu perhatian TIDAK PERNAH tampil
     "Tidak ada perbaikan" atau "ok"; bila rekomendasi kosong/generik,
     tindak lanjutnya dibuat otomatis dari temuan kameranya.
   - Lokasi normal dengan isian "ok / oke / normal / aman" (atau
     kosong) tampil kalimat standar "Tidak ada perbaikan..." dengan
     label "Dipantau saja", bukan kata "ok" mentah.
   Rekomendasi khusus yang ditulis teknisi tetap dipakai apa adanya. */
const REKOMENDASI_STANDAR_NORMAL =
  "Tidak ada perbaikan. Lanjutkan pengecekan rutin pada jadwal berikutnya.";
function rekomendasiGenerik(teks) {
  const t = String(teks || "").trim().toLowerCase()
    .replace(/[.!]+$/g, "").replace(/\s+/g, " ");
  return !t || ["ok", "oke", "normal", "aman", "baik", "tidak ada",
    "tidak ada perbaikan", "tidak ada masalah", "nihil", "-"].includes(t) ||
    t.startsWith("tidak ada perbaikan") ||
    t.startsWith("tidak ada rekomendasi perbaikan");
}
function gabungNama(nama) {
  if (nama.length <= 1) return nama[0] || "";
  return nama.slice(0, -1).join(", ") + " dan " + nama[nama.length - 1];
}
function rekomendasiOtomatis(lap) {
  const kameraMasalah = lap.kamera.filter((k) => k.status !== "normal");
  const sistemMasalah = ITEM_SISTEM.filter((i) => lap[i.kunci]?.status !== "normal" && lap[i.kunci]);
  const bagian = [];
  const offline = kameraMasalah.filter((k) => k.status === "offline");
  const perhatian = kameraMasalah.filter((k) => k.status === "perhatian");
  if (offline.length)
    bagian.push(`Tindak lanjuti ${gabungNama(offline.map((k) => k.lokasi))} yang tidak tampil/bermasalah: periksa kamera, kabel, dan konektornya agar gambar tampil lagi, lalu cek ulang gambar dan rekamannya.`);
  if (perhatian.length)
    bagian.push(`Tindak lanjuti ${gabungNama(perhatian.map((k) => k.lokasi))} yang perlu perhatian, lalu cek ulang gambar dan rekamannya.`);
  if (sistemMasalah.length)
    bagian.push(`Tindak lanjuti ${gabungNama(sistemMasalah.map((i) => i.nama.toLowerCase()))} yang perlu perhatian, lalu cek ulang hasilnya.`);
  return bagian.join(" ") ||
    "Tindak lanjuti temuan pada laporan ini, lalu cek ulang hasilnya.";
}
function rekomendasiTampil(lap) {
  const st = statusKeseluruhan(lap);
  const khusus = (lap.rekomendasi || [])
    .filter((r) => r && !rekomendasiGenerik(r.teks));
  if (st === "normal") {
    if (!khusus.length)
      return [{ teks: REKOMENDASI_STANDAR_NORMAL, kapan: "Dipantau saja", kelas: "normal" }];
    return khusus.map((r) => ({ ...r, kelas: r.kelas || "normal" }));
  }
  if (!khusus.length)
    return [{ teks: rekomendasiOtomatis(lap), kapan: "Kunjungan berikutnya", kelas: st }];
  return khusus.map((r) => ({
    ...r,
    kapan: labelKapan(r.kapan) === "Dipantau saja" ? "Kunjungan berikutnya" : r.kapan,
    kelas: r.kelas && r.kelas !== "normal" ? r.kelas : st,
  }));
}

/* ---------- Tanda tangan teknisi + owner, dokumen terkunci ----------
   Teknisi: tanda tangan disimpan sekali oleh admin (dashboard
   Ringkasan Admin), tampil otomatis di ringkas/detail/A4. Owner:
   hanya owner yang sudah masuk yang bisa tanda tangan (gambar
   langsung di HP) untuk dokumen satu tanggal laporannya, dari
   lembar A4 atau detail lokasi. Laporan tetap bisa dicek tanpa
   tanda tangan. Sesudah owner tanda tangan, dokumen tanggal itu
   terkunci: laporan, foto, keterangan foto, dan keputusan tidak
   bisa diedit lagi (server juga menolak). */
function kunciOwnerJS(namaOwner) {
  return String(namaOwner || "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\s+/g, " ");
}
function kunciTtdUntukVilla(villa) {
  return kunciOwnerJS(villa?.owner) || ("villa:" + (villa?.id || ""));
}
function entriTandaTanganOwner(ownerKey, iso) {
  if (!ownerKey || !iso) return null;
  return tandaTanganServer.owner?.[ownerKey + "|" + iso] || null;
}
function waktuTandaTanganTampil(isoWaktu) {
  if (!isoWaktu) return "";
  const d = new Date(isoWaktu);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleString("id-ID", { timeZone: "Asia/Makassar",
      day: "numeric", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit" }) + " WITA";
  } catch { return labelTanggal(String(isoWaktu).slice(0, 10)); }
}
// Blok tanda tangan di lembar laporan (ringkas, tindak lanjut,
// detail, A4). Dokumen yang sudah ditandatangani owner menampilkan
// salinan tanda tangan teknisi saat penandatanganan, jadi tidak
// berubah walau tanda tangan teknisi diganti sesudahnya.
function blokTandaTangan(opsi = {}) {
  const entri = entriTandaTanganOwner(opsi.ownerKey, opsi.iso);
  const teknisi = entri?.teknisi || tandaTanganServer.teknisi;
  const namaTeknisi = teknisi?.nama || opsi.teknisiNama || "Diyan Santoso";
  return `<div class="ttd">
          <div class="kotak"><div class="label">Teknisi Pemeriksa GTG Computer</div>
            ${teknisi?.gambar ? `<img class="ttd-gambar" src="${esc(teknisi.gambar)}" alt="Tanda tangan teknisi ${esc(namaTeknisi)}">` : `<div class="ttd-kosong"></div>`}
            <div class="nilai">${esc(namaTeknisi)}</div>
            <div class="keterangan" aria-hidden="true">&nbsp;</div></div>
          <div class="kotak"><div class="label">Owner / Perwakilan Lokasi</div>
            ${entri ? `<img class="ttd-gambar" src="${esc(entri.gambar)}" alt="Tanda tangan owner ${esc(entri.nama)}">
            <div class="nilai">${esc(entri.nama)}</div>
            <div class="keterangan">Ditandatangani ${esc(waktuTandaTanganTampil(entri.ditandatanganiPada))} &bull; dokumen terkunci</div>`
            : `<div class="ttd-kosong"></div><div class="nilai">Nama: ....................</div>
            <div class="keterangan" aria-hidden="true">&nbsp;</div>`}</div>
        </div>`;
}
// Panel tanda tangan owner (tidak ikut tercetak): pad gambar di HP
// bila belum tanda tangan, pemberitahuan terkunci bila sudah.
function panelTandaTanganDokumen(iso, namaOwner, pratinjau) {
  if (!iso || !villaServer.length) return "";
  const ownerKey = !pratinjau && sesi?.peran === "owner"
    ? kunciTandaTanganSaya : kunciOwnerJS(namaOwner);
  const entri = entriTandaTanganOwner(ownerKey, iso);
  if (entri) return `<section class="kartu-form panel-ttd no-print" aria-label="Dokumen sudah ditandatangani">
      <h2>&#128274; Dokumen Terkunci — Sudah Ditandatangani</h2>
      <p>Laporan tanggal <strong>${labelTanggal(iso)}</strong> sudah ditandatangani
        <strong>${esc(entri.nama)}</strong> pada ${esc(waktuTandaTanganTampil(entri.ditandatanganiPada))}.
        Dokumen tanggal ini <strong>terkunci dan tidak bisa diedit lagi</strong>
        (laporan, foto bukti, dan keputusan). Laporan tetap bisa dicek dan
        diunduh seperti biasa.</p>
    </section>`;
  if (pratinjau || sesi?.peran !== "owner") return `<section class="kartu-form panel-ttd no-print">
      <h2>Tanda Tangan Owner</h2>
      <p>Dokumen tanggal <strong>${labelTanggal(iso)}</strong> belum ditandatangani owner.
        Hanya owner yang sudah masuk dengan kode aksesnya yang bisa tanda tangan
        (gambar langsung di HP) dari lembar ini atau detail lokasi.
        Sesudah tanda tangan, dokumen tanggal itu terkunci dan tidak bisa diedit lagi.</p>
    </section>`;
  return `<section class="kartu-form panel-ttd no-print" aria-label="Tanda tangan owner">
      <h2>Tanda Tangan Owner — Laporan ${labelTanggal(iso)}</h2>
      <p>Laporan tetap bisa dicek tanpa tanda tangan. Tanda tangan adalah bukti
        Anda sudah menerima laporan tanggal ini. <strong>Sesudah tanda tangan
        tersimpan, dokumen tanggal ini terkunci dan tidak bisa diedit lagi</strong>
        (termasuk keputusan Setuju/Ditunda), jadi pastikan isi laporan dan
        keputusan Anda sudah benar sebelum tanda tangan.</p>
      <label>Nama penanda tangan
        <input id="namaTtdOwner" type="text" maxlength="120"
          value="${esc(sesi?.nama || namaOwner || "")}"
          placeholder="Nama owner / perwakilan lokasi"></label>
      <p class="pad-ttd-label">Gambar tanda tangan di kotak ini (jari di HP atau mouse):</p>
      <canvas id="padTtdOwner" class="pad-ttd" width="640" height="240"
        aria-label="Kotak gambar tanda tangan owner"></canvas>
      <label class="cek-setuju-ttd"><input id="setujuTtdOwner" type="checkbox">
        Saya menyatakan sudah membaca laporan tanggal ${labelTanggal(iso)} dan
        setuju dokumen ini dikunci sesudah saya tanda tangan.</label>
      <p class="aksi-baris">
        <button type="button" class="tombol utama besar"
          onclick="simpanTandaTanganOwner('${iso}', this)">Simpan Tanda Tangan &amp; Kunci Dokumen</button>
        <button type="button" class="tombol besar"
          onclick="hapusPadTandaTangan('padTtdOwner')">Ulangi Gambar</button>
      </p>
      <p id="pesanTtdOwner" class="catatan-kecil" aria-live="polite"></p>
    </section>`;
}
/* Pad gambar tanda tangan (canvas): jari di HP / mouse di komputer.
   Hasil diekspor PNG terpotong rapi mengikuti goresan supaya kecil. */
const padTandaTangan = new Map();
function siapkanPadTandaTangan() {
  document.querySelectorAll("canvas.pad-ttd").forEach((kanvas) => {
    if (padTandaTangan.has(kanvas.id)) {
      // Halaman digambar ulang: kanvas baru, keadaan lama dibuang.
      if (padTandaTangan.get(kanvas.id).kanvas === kanvas) return;
      padTandaTangan.delete(kanvas.id);
    }
    const ctx = kanvas.getContext("2d");
    ctx.lineWidth = 3.2; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#12324f";
    const keadaan = { kanvas, ctx, menggambar: false, adaGoresan: false,
      terakhir: null };
    padTandaTangan.set(kanvas.id, keadaan);
    const posisi = (e) => {
      const kotak = kanvas.getBoundingClientRect();
      return { x: (e.clientX - kotak.left) * kanvas.width / kotak.width,
        y: (e.clientY - kotak.top) * kanvas.height / kotak.height };
    };
    kanvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      kanvas.setPointerCapture?.(e.pointerId);
      keadaan.menggambar = true;
      keadaan.terakhir = posisi(e);
      ctx.beginPath();
      ctx.moveTo(keadaan.terakhir.x, keadaan.terakhir.y);
      ctx.lineTo(keadaan.terakhir.x + 0.1, keadaan.terakhir.y + 0.1);
      ctx.stroke();
      keadaan.adaGoresan = true;
    });
    kanvas.addEventListener("pointermove", (e) => {
      if (!keadaan.menggambar) return;
      e.preventDefault();
      const p = posisi(e);
      ctx.beginPath();
      ctx.moveTo(keadaan.terakhir.x, keadaan.terakhir.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      keadaan.terakhir = p;
    });
    const selesaiGambar = () => { keadaan.menggambar = false; };
    kanvas.addEventListener("pointerup", selesaiGambar);
    kanvas.addEventListener("pointercancel", selesaiGambar);
  });
}
function hapusPadTandaTangan(id) {
  const keadaan = padTandaTangan.get(id);
  if (!keadaan) return;
  keadaan.ctx.clearRect(0, 0, keadaan.kanvas.width, keadaan.kanvas.height);
  keadaan.adaGoresan = false;
}
// PNG tanda tangan terpotong mengikuti goresan (lebar maks 560px).
function gambarPadTandaTangan(id) {
  const keadaan = padTandaTangan.get(id);
  if (!keadaan?.adaGoresan) return "";
  const { kanvas, ctx } = keadaan;
  const piksel = ctx.getImageData(0, 0, kanvas.width, kanvas.height).data;
  let minX = kanvas.width, minY = kanvas.height, maksX = -1, maksY = -1;
  for (let y = 0; y < kanvas.height; y++) {
    for (let x = 0; x < kanvas.width; x++) {
      if (piksel[(y * kanvas.width + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maksX) maksX = x;
        if (y < minY) minY = y;
        if (y > maksY) maksY = y;
      }
    }
  }
  if (maksX < 0) return "";
  const margin = 12;
  minX = Math.max(0, minX - margin); minY = Math.max(0, minY - margin);
  maksX = Math.min(kanvas.width - 1, maksX + margin);
  maksY = Math.min(kanvas.height - 1, maksY + margin);
  const lebar = maksX - minX + 1, tinggi = maksY - minY + 1;
  const skala = Math.min(1, 560 / lebar);
  const keluar = document.createElement("canvas");
  keluar.width = Math.max(1, Math.round(lebar * skala));
  keluar.height = Math.max(1, Math.round(tinggi * skala));
  keluar.getContext("2d").drawImage(kanvas,
    minX, minY, lebar, tinggi, 0, 0, keluar.width, keluar.height);
  return keluar.toDataURL("image/png");
}
async function simpanTandaTanganOwner(iso, tombol) {
  const pesan = document.getElementById("pesanTtdOwner");
  const nama = document.getElementById("namaTtdOwner")?.value.trim() || "";
  const gambar = gambarPadTandaTangan("padTtdOwner");
  if (!nama) { if (pesan) pesan.textContent = "Nama penanda tangan wajib diisi."; return; }
  if (!gambar) { if (pesan) pesan.textContent = "Gambar tanda tangan dulu di kotak yang tersedia."; return; }
  if (!document.getElementById("setujuTtdOwner")?.checked) {
    if (pesan) pesan.textContent = "Centang pernyataan sudah membaca laporan dulu.";
    return;
  }
  if (!confirm(`Tanda tangan laporan tanggal ${labelTanggal(iso)} atas nama ${nama}?\n\nSesudah tersimpan dokumen tanggal ini terkunci dan tidak bisa diedit lagi.`))
    return;
  const selesai = mulaiProses("tanda-tangan-owner", tombol, "Menyimpan…");
  if (!selesai) return;
  try {
    const hasil = await api("tanda-tangan-owner",
      { tanggalISO: iso, nama, gambar }, 30000);
    await muatServer();
    arahkan();
    alert(hasil.pesan);
  } catch (e) {
    if (pesan) pesan.textContent = "Tanda tangan gagal tersimpan: " + e.message;
  } finally { selesai(); }
}
async function simpanTandaTanganTeknisi(tombol) {
  const pesan = document.getElementById("pesanTtdTeknisi");
  const nama = document.getElementById("namaTtdTeknisi")?.value.trim() || "";
  const gambar = gambarPadTandaTangan("padTtdTeknisi");
  if (!nama) { if (pesan) pesan.textContent = "Nama teknisi wajib diisi."; return; }
  if (!gambar) { if (pesan) pesan.textContent = "Gambar tanda tangan teknisi dulu di kotak yang tersedia."; return; }
  const selesai = mulaiProses("tanda-tangan-teknisi", tombol, "Menyimpan…");
  if (!selesai) return;
  try {
    const hasil = await api("tanda-tangan-teknisi", { nama, gambar }, 30000);
    await muatServer();
    arahkan();
    alert(hasil.pesan);
  } catch (e) {
    if (pesan) pesan.textContent = "Tanda tangan teknisi gagal tersimpan: " + e.message;
  } finally { selesai(); }
}
async function hapusTandaTanganTeknisi(tombol) {
  if (!confirm("Hapus tanda tangan teknisi tersimpan?\n\nDokumen yang sudah ditandatangani owner tidak berubah; laporan lain tampil tanpa gambar tanda tangan teknisi."))
    return;
  const selesai = mulaiProses("tanda-tangan-teknisi", tombol, "Menghapus…");
  if (!selesai) return;
  try {
    const hasil = await api("tanda-tangan-teknisi", { hapus: true }, 30000);
    await muatServer();
    arahkan();
    alert(hasil.pesan);
  } catch (e) { alert("Hapus tanda tangan teknisi gagal: " + e.message); }
  finally { selesai(); }
}

/* ---------- Tab Tindak Lanjut (owner + admin) ----------
   Daftar semua yang perlu ditindaklanjuti pada satu tanggal: kamera
   bermasalah DAN item sistem bermasalah (rekaman, penyimpanan,
   pantauan HP, alat perekam), supaya jumlahnya tidak bertentangan
   dengan status keseluruhan. Bukan menu sendiri: tab/filter di
   laporan owner dan admin, supaya owner tetap sederhana. Lembarnya
   .lembar sehingga bisa Print / Unduh sendiri. */
function daftarTindakLanjut(villas, iso) {
  return laporanTanggal(villas, iso).flatMap(({ villa, lap }) => [
    ...lap.kamera.filter((k) => k.status !== "normal")
      .map((kamera) => ({ villa, lap, kamera })),
    ...sistemBermasalah(lap).map((i) => ({ villa, lap, kamera: {
      lokasi: i.nama, status: lap[i.kunci].status, sistem: true,
      keterangan: `${nilaiSistemTampil(i.kunci, lap[i.kunci])} — ${lap[i.kunci].keterangan}`,
    } })),
  ]).sort((a, b) => urutStatus(a.kamera.status) - urutStatus(b.kamera.status)
      || a.villa.nama.localeCompare(b.villa.nama, "id")
      || a.kamera.lokasi.localeCompare(b.kamera.lokasi, "id"));
}
// Nama lama dipertahankan sebagai alias internal.
function daftarKameraBermasalah(villas, iso) {
  return daftarTindakLanjut(villas, iso);
}
function tindakLanjutKamera(lap, kamera) {
  const semua = rekomendasiTampil(lap);
  const cocok = semua.filter((r) =>
    kamera.lokasi.toLowerCase().split(/\s+/).some((kata) =>
      kata.length > 3 && r.teks.toLowerCase().includes(kata)));
  const daftar = cocok.length ? cocok : semua;
  if (daftar.length)
    return daftar.map((r) => `${r.teks} (${labelKapan(r.kapan)})`).join(" ");
  return kamera.status === "offline"
    ? "Perlu ditindaklanjuti: periksa kamera, kabel, dan konektornya, lalu perbaiki agar gambar tampil lagi."
    : "Dipantau dan dicek lagi pada kunjungan berikutnya.";
}
let filterKameraBermasalah = "";
function saringKameraBermasalah(tombol) {
  filterKameraBermasalah = tombol.dataset.filter || "";
  document.querySelectorAll(".filter-kamera-bermasalah .pilih").forEach((b) =>
    b.classList.toggle("aktif", b === tombol));
  let tampil = 0;
  document.querySelectorAll("#tabelKameraBermasalah tbody tr[data-status]").forEach((el) => {
    const cocok = !filterKameraBermasalah || el.dataset.status === filterKameraBermasalah;
    el.hidden = !cocok;
    if (cocok) tampil += 1;
  });
  const kosong = document.getElementById("kameraBermasalahKosong");
  if (kosong) kosong.hidden = tampil > 0;
}
function lembarKameraBermasalah(villas, iso, opsi = {}) {
  const mode = opsi.mode || "admin"; // "admin" | "owner" | "pratinjau"
  const namaOwner = opsi.namaOwner || "";
  const rows = daftarTindakLanjut(villas, iso);
  const nPerhatian = rows.filter((x) => x.kamera.status === "perhatian").length;
  const nOffline = rows.filter((x) => x.kamera.status === "offline").length;
  const lokasiBermasalah = [...new Set(rows.map((x) => x.villa.nama))];
  const tautanDetail = (villa) => mode === "pratinjau"
    ? `#/lihat-owner/${villa.id}/${iso}` : `#/villa/${villa.id}/${iso}`;
  const baris = rows.map(({ villa, lap, kamera }) => `
    <tr data-status="${kamera.status}">
      <td class="lokasi" data-label="Lokasi yang Dicek">${esc(villa.nama)}<div class="ket">${esc(villa.area)}${mode === "admin" && villa.owner ? ` &bull; Owner: ${esc(villa.owner)}` : ""}</div></td>
      <td data-label="Kamera / Sistem"><strong>${esc(kamera.lokasi)}</strong></td>
      <td data-label="Kondisi">${pilStatus(kamera.status)}</td>
      <td class="ket" data-label="Masalahnya">${esc(kamera.keterangan)}</td>
      <td class="ket" data-label="Tindak Lanjut">${esc(tindakLanjutKamera(lap, kamera))}</td>
      <td class="no-print sel-detail"><a href="${tautanDetail(villa)}">Detail &rarr;</a></td></tr>`).join("");
  return `<article class="lembar lembar-tindak-lanjut">
      <div class="lembar-kepala">
        <div class="usaha">${KONTAK.namaUsaha}</div>
        <div class="kontak">${KONTAK.tagline} &nbsp;&bull;&nbsp; WA: ${KONTAK.whatsappTampil}</div>
        <h1>Tindak Lanjut — ${labelTanggal(iso)}</h1>
        <p class="sub">Daftar kamera dan sistem (rekaman, penyimpanan, pantauan HP,
          alat perekam) yang perlu ditindaklanjuti dari hasil pengecekan
          ${mode === "admin" ? "semua lokasi" : `lokasi Anda${namaOwner ? ` (${esc(namaOwner)})` : ""}`}
          pada tanggal ini, supaya jelas apa saja penyebab statusnya.</p>
        ${labelContoh()}
      </div>
      <div class="lembar-isi">
        <div class="grid-4">
          <div class="angka-kartu"><div class="angka">${rows.length}</div><div class="keterangan">Perlu tindak lanjut</div></div>
          <div class="angka-kartu"><div class="angka kuning">${nPerhatian}</div><div class="keterangan">Perlu perhatian</div></div>
          <div class="angka-kartu"><div class="angka merah">${nOffline}</div><div class="keterangan">Tidak tampil / ada masalah</div></div>
          <div class="angka-kartu"><div class="angka">${lokasiBermasalah.length}</div><div class="keterangan">Lokasi terdampak</div></div>
        </div>
        <h2>1. Daftar Tindak Lanjut</h2>
        <div class="filter-status filter-kamera-bermasalah no-print" role="group" aria-label="Filter kondisi tindak lanjut">
          <button type="button" class="pilih normal aktif" data-filter="" onclick="saringKameraBermasalah(this)">Semua (${rows.length})</button>
          <button type="button" class="pilih perhatian" data-filter="perhatian" onclick="saringKameraBermasalah(this)">Perlu Perhatian (${nPerhatian})</button>
          <button type="button" class="pilih offline" data-filter="offline" onclick="saringKameraBermasalah(this)">Ada Masalah (${nOffline})</button>
        </div>
        ${rows.length ? `<div class="tabel-bungkus"><table class="tabel-kamera tabel-kartu-hp tabel-tindak-lanjut" id="tabelKameraBermasalah">
          <thead><tr><th>Lokasi yang Dicek</th><th>Kamera / Sistem</th><th>Kondisi</th><th>Masalahnya</th><th>Tindak Lanjut</th><th class="no-print"></th></tr></thead>
          <tbody>${baris}</tbody></table></div>
        <p class="kartu-cara" id="kameraBermasalahKosong" hidden>Tidak ada tindak lanjut dengan kondisi ini pada tanggal tersebut.</p>`
        : `<p class="kartu-cara"><strong>Tidak ada yang perlu ditindaklanjuti</strong> pada ${labelTanggal(iso)}.
          Semua kamera dan sistem yang diperiksa normal.</p>`}
        <h2>2. Kesimpulan Tindak Lanjut</h2>
        <p>${rows.length
          ? `${rows.length} hal di ${lokasiBermasalah.length} lokasi (${lokasiBermasalah.map(esc).join(", ")}) perlu ditindaklanjuti. Yang berstatus ada masalah didahulukan, lalu yang perlu perhatian dicek/dipantau pada kunjungan berikutnya.`
          : `Tidak ada yang perlu ditindaklanjuti pada tanggal ini. Lanjutkan pengecekan rutin berikutnya.`}</p>
        ${blokTandaTangan({ iso,
          ownerKey: mode === "admin"
            ? (new Set(villas.map((v) => kunciTtdUntukVilla(v))).size === 1
              ? kunciTtdUntukVilla(villas[0]) : "")
            : (kunciTandaTanganSaya || kunciOwnerJS(namaOwner)) })}
        <p class="catatan-kecil">Detail teknis perangkat disimpan teknisi terpisah. &bull; ${KONTAK.namaUsaha} &bull; WA: ${KONTAK.whatsappTampil}</p>
      </div>
    </article>`;
}


/* ---------- Halaman awal: masukkan kode owner ---------- */
function halamanTamu() {
  isi.innerHTML = `<section class="layar-masuk">
    <span class="label-contoh">LAPORAN PRIBADI OWNER</span>
    <h1>Laporan CCTV Lokasi Anda</h1>
    <p class="pengantar">Masukkan kode owner dari GTG COMPUTER.
      <strong>Satu kode membuka semua lokasi CCTV milik Anda</strong> (rumah, toko, kantor, gudang, atau lokasi lain):
      kondisi kamera, hasil rekaman, pantauan dari HP, dan tindak lanjutnya.</p>
    ${tautanSesudahMasuk ? `<p class="pengantar"><strong>Anda membuka tautan laporan.</strong>
      Sesudah kode owner benar, Anda langsung dibawa ke laporan itu.</p>` : ""}
    <label>Kode owner
      <input id="kodeMasuk" type="password" autocomplete="current-password"
        placeholder="Kode owner dari GTG COMPUTER"
        onkeydown="if(event.key==='Enter')masuk(document.getElementById('tombolMasuk'))"></label>
    <p class="aksi-baris">
      <button class="tombol utama besar" type="button" id="tombolMasuk"
        onclick="masuk(this)">Lihat Laporan Saya</button>
    </p>
    <p id="pesanMasuk" class="catatan-kecil"></p>
    <p class="catatan-kecil">Kode owner dikirim GTG COMPUTER lewat WhatsApp.
      Kode akses hilang atau belum menerima kode? Hubungi Kami melalui WhatsApp
      <a href="${KONTAK.whatsappLink}" target="_blank" rel="noopener">${KONTAK.whatsappTampil}</a>.</p>
  </section>`;
  document.title = "Laporan CCTV Lokasi Anda — GTG COMPUTER";
  window.scrollTo(0, 0);
}


/* ---------- /admin: hanya admin GTG (Diyan) yang bisa masuk ---------- */
function halamanMasukAdmin() {
  isi.innerHTML = `<section class="layar-masuk layar-admin">
    <span class="label-contoh label-admin">KHUSUS ADMIN GTG COMPUTER</span>
    <h1>Masuk Admin</h1>
    <p class="pengantar">Halaman <strong>/admin</strong> hanya untuk admin/teknisi GTG.
      Owner lokasi tidak bisa masuk dari sini; owner memasukkan kode owner
      di <a href="/">halaman awal</a>.</p>
    <label>Kode admin
      <input id="kodeMasuk" type="password" autocomplete="current-password"
        placeholder="Kode admin GTG"
        onkeydown="if(event.key==='Enter')masuk(document.getElementById('tombolMasuk'), true)"></label>
    <p class="aksi-baris">
      <button class="tombol utama besar" type="button" id="tombolMasuk"
        onclick="masuk(this, true)">Masuk Akses Admin</button>
      <a class="tombol besar" href="/">Halaman Awal Owner</a>
    </p>
    <p id="pesanMasuk" class="catatan-kecil"></p>
  </section>`;
  document.title = "Masuk Admin — GTG COMPUTER";
  window.scrollTo(0, 0);
}

/* ---------- Owner: beranda personal, hanya hasil rapi ---------- */
function ringkasanSatuKalimat(lap) {
  const h = hitung(lap), t = temuan(lap);
  if (!t.length)
    return `Semua ${h.total} kamera normal, rekaman berjalan, dan CCTV bisa dipantau dari HP.`;
  const penyebab = penyebabStatusLap(lap);
  if (h.normal === h.total && penyebab) return penyebab;
  return `${h.normal} dari ${h.total} kamera normal. ${t[0]}`;
}
function tautanDetailOwner(villa, lap, pratinjau) {
  return pratinjau
    ? `#/lihat-owner/${villa.id}/${lap.tanggalISO}`
    : `#/villa/${villa.id}/${lap.tanggalISO}`;
}
function kartuVillaOwner(villa, pratinjau, lapPilihan) {
  const lap = lapPilihan || villa.laporan[0];
  if (!lap) return `<div class="kartu-villa">
    <h3>${esc(villa.nama)}</h3><div class="area">${esc(villa.area)}</div>
    <div class="meta"><span>Belum ada hasil pengecekan untuk lokasi ini.</span></div></div>`;
  const st = statusKeseluruhan(lap);
  return `<a class="kartu-villa" href="${tautanDetailOwner(villa, lap, pratinjau)}">
    <h3>${esc(villa.nama)}</h3><div class="area">${esc(villa.area)}</div>
    <div class="baris-status">${pilStatus(st)}</div>
    <div class="meta">
      <span>${esc(ringkasanSatuKalimat(lap))}</span>
      <span>Hasil cek tanggal ini: <strong>${esc(lap.tanggal)}</strong></span>
      <span>Pengecekan berikutnya: <strong>${esc(lap.kunjunganBerikutnya)}</strong></span>
    </div>
    <div class="buka">Lihat detail hasil pengecekan &rarr;</div></a>`;
}
/* Laporan singkat owner banyak lokasi: SATU tanggal = SATU laporan
   singkat berisi SEMUA lokasi owner pada tanggal yang sama. Satu baris
   ringkas per lokasi (kondisi, kamera normal, temuan utama), klik
   barisnya untuk membuka detail lokasi pada tanggal itu. Lokasi yang
   belum dicek tanggal itu tetap masuk laporan yang sama, ditandai
   jelas beserta tanggal cek terakhirnya. */
function barisLaporanSingkatOwner({ villa, lap }, pratinjau) {
  const h = hitung(lap), t = temuan(lap);
  return `<a class="baris-villa-owner baris-singkat-owner" href="${tautanDetailOwner(villa, lap, pratinjau)}" aria-label="Lihat detail ${esc(villa.nama)}">
    <span class="ikon-lokasi-owner" aria-hidden="true">&#128247;</span>
    <span class="baris-villa-utama"><strong>${esc(villa.nama)}</strong>
    <span>${esc(villa.area)}${labelSistem(villa) ? ` &bull; ${esc(labelSistem(villa))}` : ""} &bull; ${h.normal} dari ${h.total} kamera normal</span></span>
    ${pilStatus(statusKeseluruhan(lap))}
    <span class="baris-villa-meta">${t.length ? esc(t[0]) : "Tidak ada temuan masalah. Rekaman dan pantauan HP normal."}</span>
    <span class="buka panah-lokasi" aria-hidden="true">&rsaquo;</span></a>`;
}
function barisSingkatBelumDicekOwner(villa, tanggalISO, pratinjau) {
  const terakhir = villa.laporan[0];
  const isiBaris = `
    <span class="ikon-lokasi-owner" aria-hidden="true">&#128247;</span>
    <span class="baris-villa-utama"><strong>${esc(villa.nama)}</strong>
    <span>${esc(villa.area)}${labelSistem(villa) ? ` &bull; ${esc(labelSistem(villa))}` : ""} &bull; belum dicek ${labelTanggal(tanggalISO)}</span></span>
    <span class="pil perhatian">Belum Dicek Tanggal Ini</span>
    <span class="baris-villa-meta">${terakhir
      ? `Cek terakhir ${esc(terakhir.tanggal)}: ${esc(ringkasanSatuKalimat(terakhir))}`
      : "Belum pernah ada hasil pengecekan untuk lokasi ini."}</span>
    ${terakhir ? `<span class="buka panah-lokasi" aria-hidden="true">&rsaquo;</span>` : ""}`;
  return terakhir
    ? `<a class="baris-villa-owner baris-singkat-owner belum-dicek" href="${tautanDetailOwner(villa, terakhir, pratinjau)}">${isiBaris}</a>`
    : `<div class="baris-villa-owner baris-singkat-owner belum-dicek">${isiBaris}</div>`;
}
function tautanA4Owner(iso, pratinjau, villaAcuanId) {
  return pratinjau
    ? `#/lihat-owner/${villaAcuanId}/a4/${iso}`
    : `#/a4/${iso}`;
}
/* Lembar laporan ringkas per tanggal (A4) — SATU pembuat lembar
   dipakai admin (#/tanggal/<iso>, semua lokasi) DAN owner
   (#/a4/<iso>, hanya lokasi milik owner itu), jadi tampilan dan isi
   laporan ringkasan owner SAMA PERSIS dengan admin: kepala lembar,
   4 angka ringkasan, tabel hasil per lokasi, rekomendasi, keputusan,
   kesimpulan, tanda tangan. Owner mengunduh sendiri lewat tombol
   Print / Unduh di atas lembar (hanya lembar yang tercetak,
   bersih tanpa header/footer browser). Lembar HANYA menampilkan
   lokasi yang dicek pada tanggal itu; lokasi belum dicek tidak
   tampil di A4 (tetap terlihat di ringkasan beranda owner). */
function lembarRingkasTanggal(villas, iso, opsi = {}) {
  const mode = opsi.mode || "admin"; // "admin" | "owner" | "pratinjau"
  const namaOwner = opsi.namaOwner || "";
  const isiT = laporanTanggal(villas, iso)
    .sort((a, b) => urutStatus(statusKeseluruhan(a.lap)) - urutStatus(statusKeseluruhan(b.lap))
      || a.villa.nama.localeCompare(b.villa.nama, "id"));
  const totKam = isiT.reduce((a, x) => a + hitung(x.lap).total, 0);
  const masalah = isiT.filter((x) => statusKeseluruhan(x.lap) !== "normal");
  const tautanDetail = (villa) => mode === "pratinjau"
    ? `#/lihat-owner/${villa.id}/${iso}` : `#/villa/${villa.id}/${iso}`;

  const baris = isiT.map(({ villa, lap }) => {
    const h = hitung(lap), t = temuan(lap);
    return `<tr class="baris-klik" data-status="${statusKeseluruhan(lap)}" onclick="location.hash='${tautanDetail(villa)}'">
      <td class="lokasi" data-label="Lokasi yang Dicek">${esc(villa.nama)}<div class="ket">${esc(villa.area)}${labelSistem(villa) ? ` &bull; ${esc(labelSistem(villa))}` : ""}</div></td>
      <td data-label="Kondisi Keseluruhan">${pilStatus(statusKeseluruhan(lap))}</td>
      <td data-label="Kamera Berfungsi">${h.normal} dari ${h.total} kamera normal${h.perhatian ? `, ${h.perhatian} perlu perhatian` : ""}${h.offline ? `, ${h.offline} tidak tampil` : ""}</td>
      <td class="ket" data-label="Temuan Penting">${t.length ? esc(t.join(" · ")) : "Tidak ada temuan masalah."}</td>
      <td class="no-print sel-detail"><a href="${tautanDetail(villa)}">Detail &rarr;</a></td></tr>`;
  }).join("");
  const rekomendasi = isiT.flatMap(({ villa, lap }) =>
    rekomendasiTampil(lap).map((r) => `<li><span class="titik">&bull;</span>
      <span class="teks"><strong>${esc(villa.nama)}:</strong> ${esc(r.teks)}</span>
      <span class="pil ${r.kelas}">${esc(labelKapan(r.kapan))}</span></li>`)).join("");

  return `<article class="lembar lembar-ringkas">
      <div class="lembar-kepala">
        <div class="usaha">${KONTAK.namaUsaha}</div>
        <div class="kontak">${KONTAK.tagline} &nbsp;&bull;&nbsp; WA: ${KONTAK.whatsappTampil}</div>
        <h1>Laporan Ringkas Pengecekan CCTV — ${labelTanggal(iso)}</h1>
        <p class="sub">Ringkasan hasil pengecekan ${mode === "admin"
          ? "lokasi yang dicek"
          : `lokasi Anda yang dicek${namaOwner ? ` (${esc(namaOwner)})` : ""}`} pada tanggal ini.
          <span class="no-print">Klik nama lokasi untuk melihat detailnya.</span><span class="hanya-cetak">Detail tiap lokasi dan foto bukti bisa dilihat melalui tautan laporan dari GTG COMPUTER.</span></p>
        ${labelContoh()}
      </div>
      <div class="lembar-isi">
        <div class="grid-4">
          <div class="angka-kartu"><div class="angka">${isiT.length}</div><div class="keterangan">Lokasi yang dicek</div></div>
          <div class="angka-kartu"><div class="angka">${totKam}</div><div class="keterangan">Kamera yang diperiksa</div></div>
          <div class="angka-kartu"><div class="angka teal">${isiT.length - masalah.length}</div><div class="keterangan">Lokasi tanpa masalah</div></div>
          <div class="angka-kartu"><div class="angka kuning">${masalah.length}</div><div class="keterangan">Lokasi perlu perhatian</div></div>
        </div>
        <h2>1. Hasil Pengecekan per Lokasi</h2>
        <div class="tabel-bungkus"><table class="tabel-kamera tabel-kartu-hp">
          <thead><tr><th>Lokasi yang Dicek</th><th>Kondisi Keseluruhan</th><th>Kamera Berfungsi</th><th>Temuan Penting</th><th class="no-print"></th></tr></thead>
          <tbody>${baris}</tbody></table></div>
        <h2>2. Rekomendasi Perbaikan &amp; Tindak Lanjut</h2>
        <ul class="rekomendasi">${rekomendasi || `<li><span class="titik">&bull;</span><span class="teks">Tidak ada rekomendasi perbaikan pada tanggal ini.</span></li>`}</ul>
        <p>Keputusan owner atas rekomendasi: &#9744; Setuju ditindaklanjuti &nbsp; &#9744; Ditunda</p>
        <h2>3. Kesimpulan Hasil Pengecekan</h2>
        <p>${masalah.length
          ? `${masalah.length} dari ${isiT.length} lokasi perlu ditindaklanjuti: ${masalah.map((x) => esc(x.villa.nama)).join(", ")}. Lokasi lainnya normal, kamera tampil dan rekaman berjalan.`
          : `Semua ${isiT.length} lokasi normal: kamera tampil, rekaman berjalan, dan pantauan dari HP tidak ada masalah.`}</p>
        ${blokTandaTangan({ iso,
          ownerKey: mode === "admin"
            ? (new Set(isiT.map((x) => kunciTtdUntukVilla(x.villa))).size === 1
              ? kunciTtdUntukVilla(isiT[0].villa) : "")
            : (kunciTandaTanganSaya || kunciOwnerJS(namaOwner)) })}
        <p class="catatan-kecil">Detail teknis perangkat disimpan teknisi terpisah. &bull; ${KONTAK.namaUsaha} &bull; WA: ${KONTAK.whatsappTampil}</p>
      </div>
    </article>`;
}
/* Halaman A4 owner: lembar yang sama dengan admin per tanggal,
   hanya berisi lokasi milik owner itu. Owner bisa Print /
   Unduh sendiri dari halaman ini. */
function halamanOwnerA4(villas, isoPilihan, opsi = {}) {
  const pratinjau = !!opsi.pratinjau;
  const namaOwner = opsi.namaOwner || villas[0]?.owner || "";
  const villaAcuanId = opsi.villaAcuanId || villas[0]?.id || "";
  const daftarTanggal = semuaTanggal(villas);
  const iso = daftarTanggal.includes(isoPilihan) ? isoPilihan : daftarTanggal[0];
  const kembali = pratinjau
    ? `#/lihat-owner/${villaAcuanId}/tanggal/${iso || ""}`
    : iso ? `#/tanggal/${iso}` : "#/";
  if (!villas.length || !iso) {
    isi.innerHTML = `<section class="kartu-cara">
      <h1>Laporan Ringkas A4</h1>
      <p>Belum ada hasil pengecekan, jadi belum ada lembar laporan A4.</p>
      <p class="aksi-baris"><a class="tombol utama" href="${kembali}">&larr; Kembali</a></p>
    </section>`;
    document.title = "Laporan Ringkas A4 — GTG COMPUTER";
    window.scrollTo(0, 0);
    return;
  }
  isi.innerHTML = `
    <div class="aksi-atas no-print">
      <a class="tombol" href="${kembali}">&larr; ${pratinjau ? "Pratinjau Tampilan Owner" : "Ringkasan Laporan"}</a>
      <button class="tombol utama" type="button" onclick="cetakLaporan(this)">Print</button>
      <button class="tombol teal" type="button" onclick="cetakLaporan(this)">Unduh</button>
    </div>
    <p class="catatan-kecil no-print">Ringkasan hasil pengecekan CCTV pada
      <strong>${labelTanggal(iso)}</strong>, mencakup lokasi Anda yang diperiksa
      pada tanggal tersebut. Pilih <strong>Unduh</strong> untuk menyimpan laporan
      sebagai PDF, atau <strong>Print</strong> untuk mencetaknya. Apabila tanggal
      atau alamat situs masih muncul di tepi kertas, nonaktifkan opsi
      &ldquo;Header dan footer&rdquo; pada jendela cetak.</p>
    ${pratinjau ? `<div class="peringatan perhatian no-print"><div class="ikon">!</div><div>
      <h3>Pratinjau lembar A4 owner (mode admin)</h3>
      <p>Pratinjau ini menampilkan lembar A4 yang dilihat owner
      ${esc(namaOwner || "lokasi ini")}, mencakup lokasi miliknya yang diperiksa
      pada tanggal tersebut.</p>
      </div></div>` : ""}
    ${lembarRingkasTanggal(villas, iso, {
      mode: pratinjau ? "pratinjau" : "owner", namaOwner,
    })}
    ${panelTandaTanganDokumen(iso, namaOwner, pratinjau)}`;
  document.title = `Laporan Ringkas Pengecekan CCTV ${labelTanggal(iso)} — GTG COMPUTER`;
  siapkanPadTandaTangan();
  window.scrollTo(0, 0);
}
/* Beranda owner: RINGKASAN LAPORAN per tanggal tampil paling atas dan
   langsung terlihat setiap owner masuk (bawaan tanggal terbaru), karena
   itulah yang pertama dicari owner. Pemilih tanggal ringkas berada di
   dalam kartu ringkasan agar tidak mendorong laporan ke bawah. Sesudah
   ringkasan: tab Ringkasan Tanggal Ini / Tindak Lanjut, lalu satu
   baris per lokasi CCTV; detail dibuka setelah owner memilih lokasi.
   Daftar lokasi dan riwayat tidak diulang di beranda (ada menu Riwayat
   Laporan) supaya halaman fokus pada laporan hari itu. Dipakai juga
   untuk pratinjau admin agar tampilannya persis sama. */
function renderOwnerBeranda(villas, opsi = {}) {
  const pratinjau = !!opsi.pratinjau;
  const namaOwner = opsi.namaOwner || "";
  const villaAcuanId = opsi.villaAcuanId || villas[0]?.id || "";
  const peringatanPratinjau = pratinjau ? `<div class="peringatan perhatian no-print"><div class="ikon">!</div><div>
      <h3>Pratinjau Tampilan Owner (akses admin)</h3>
      <p>Tampilan ini sama persis dengan yang dilihat owner ${esc(namaOwner || "lokasi ini")}:
      ringkasan laporan per tanggal paling atas, satu kode akses membuka
      ${villas.length} lokasi CCTV miliknya. Tombol keputusan hanya dapat
      digunakan owner melalui kode aksesnya.</p></div></div>` : "";
  if (!villas.length) {
    isi.innerHTML = `<section class="kartu-cara">
      <h1>${pratinjau ? "Pratinjau Tampilan Owner" : "Ringkasan Laporan CCTV"}</h1>
      <p>Belum ada lokasi CCTV terdaftar untuk kode akses ini.</p>
      <p class="aksi-baris"><a class="tombol utama" href="${KONTAK.whatsappLink}"
        target="_blank" rel="noopener">Hubungi Kami melalui WhatsApp ${KONTAK.whatsappTampil}</a></p>
    </section>${peringatanPratinjau}`;
    document.title = "Ringkasan Laporan CCTV — GTG COMPUTER";
    window.scrollTo(0, 0);
    return;
  }

  // Tanggal laporan owner ini, terbaru urutan pertama dan jadi bawaan.
  const daftarTanggal = semuaTanggal(villas);
  const tanggalTerbaru = daftarTanggal[0] || "";
  const tanggalDipilih = daftarTanggal.includes(opsi.tanggalPilihan)
    ? opsi.tanggalPilihan : tanggalTerbaru;
  const tampilan = opsi.tampilan === "bermasalah" ? "bermasalah" : "singkat";
  const tautanTanggal = (iso) => pratinjau
    ? (tampilan === "bermasalah"
      ? `#/lihat-owner/${villaAcuanId}/bermasalah/${iso}`
      : `#/lihat-owner/${villaAcuanId}/tanggal/${iso}`)
    : (tampilan === "bermasalah" ? `#/bermasalah/${iso}` : `#/tanggal/${iso}`);

  // Hasil pengecekan pada tanggal terpilih (bawaan: tanggal terbaru).
  const dicek = laporanTanggal(villas, tanggalDipilih)
    .sort((a, b) => urutStatus(statusKeseluruhan(a.lap)) - urutStatus(statusKeseluruhan(b.lap))
      || a.villa.nama.localeCompare(b.villa.nama, "id"));
  const belumDicek = villas.filter((v) => !dicek.some((x) => x.villa.id === v.id));
  const jumlahBermasalah = daftarTindakLanjut(villas, tanggalDipilih).length;
  // Rekomendasi tanggal ini yang menunggu keputusan owner (belum
  // Setuju/Ditunda), ditandai di kartu ringkasan supaya owner tahu
  // ada tindakan berikutnya tanpa harus masuk detail dulu.
  const menungguKeputusan = dicek.filter((x) =>
    statusKeseluruhan(x.lap) !== "normal" && !x.lap.keputusanOwner &&
    rekomendasiTampil(x.lap).some((r) => r.kelas && r.kelas !== "normal"));

  // Pemilih tanggal satu baris di dalam kartu ringkasan: berapa pun
  // banyaknya tanggal, ringkasan tetap terlihat langsung di atas.
  const pemilihTanggal = daftarTanggal.length ? `
    <div class="pilih-tanggal-ringkas">
      <label for="pilihTanggalOwner">Tanggal Laporan</label>
      <select id="pilihTanggalOwner" onchange="location.hash=this.value">
        ${daftarTanggal.map((iso, i) => `<option value="${tautanTanggal(iso)}"${iso === tanggalDipilih ? " selected" : ""}>${labelTanggal(iso)}${i === 0 ? " (Terbaru)" : ""}</option>`).join("")}
      </select>
      ${tanggalDipilih !== tanggalTerbaru
        ? `<a class="tautan-terbaru" href="${tautanTanggal(tanggalTerbaru)}">Lihat Laporan Terbaru &rarr;</a>` : ""}
    </div>` : "";

  // Kartu ringkasan laporan per tanggal: elemen pertama di beranda.
  let kartuRingkasan = "";
  if (dicek.length) {
    const statusTerburuk = dicek
      .map((x) => statusKeseluruhan(x.lap))
      .sort((a, b) => urutStatus(a) - urutStatus(b))[0];
    const jumlahStatus = (st) =>
      dicek.filter((x) => statusKeseluruhan(x.lap) === st).length;
    const totalKamera = dicek.reduce((a, x) => a + hitung(x.lap).total, 0);
    const kameraNormal = dicek.reduce((a, x) => a + hitung(x.lap).normal, 0);
    const berikutnya = [...new Set(dicek.map((x) => x.lap.kunjunganBerikutnya).filter(Boolean))];
    const satu = villas.length === 1 ? dicek[0] : null;
    const lokasiTindakLanjut = dicek.length - jumlahStatus("normal");
    // Mockup disetujui Diyan 17 Des 2026: penyebab cukup 1 kalimat,
    // hitungan lokasi/kamera tampil sebagai 3 kotak angka di bawahnya.
    let ringkas;
    if (statusTerburuk === "normal") {
      ringkas = satu ? ringkasanSatuKalimat(satu.lap)
        : "Semua lokasi normal, kamera tampil, rekaman berjalan, dan CCTV bisa dipantau dari HP.";
    } else if (satu) {
      ringkas = ringkasanSatuKalimat(satu.lap);
    } else {
      const kameraMasalah = dicek.reduce((a, x) =>
        a + x.lap.kamera.filter((k) => k.status !== "normal").length, 0);
      const sistemMasalah = [...new Set(dicek.flatMap((x) =>
        sistemBermasalah(x.lap).map((i) => NAMA_PENDEK_SISTEM[i.kunci] || i.nama.toLowerCase())))];
      const lokasiSistem = dicek.filter((x) => sistemBermasalah(x.lap).length).length;
      if (!kameraMasalah && sistemMasalah.length)
        ringkas = `Semua kamera normal, tetapi ${lokasiSistem} lokasi ada masalah pada ${gabungNama(sistemMasalah)}.`;
      else if (kameraMasalah && sistemMasalah.length)
        ringkas = `Penyebabnya ${kameraMasalah} kamera bermasalah dan masalah pada ${gabungNama(sistemMasalah)}.`;
      else
        ringkas = `Penyebabnya ${kameraMasalah} kamera bermasalah.`;
    }
    const tandaKeputusan = menungguKeputusan.length ? `
      <div class="owner-aksi-utama" role="status">
        <a class="tombol tombol-keputusan-utama" href="${tautanDetailOwner(menungguKeputusan[0].villa, menungguKeputusan[0].lap, pratinjau)}">Lihat &amp; Beri Keputusan</a>
        <small>${menungguKeputusan.length} rekomendasi menunggu keputusan Anda
          (${menungguKeputusan.map((x) => esc(x.villa.nama)).join(", ")})</small>
      </div>` : "";
    const entriTtdBeranda = entriTandaTanganOwner(
      pratinjau ? kunciOwnerJS(namaOwner) : kunciTandaTanganSaya,
      tanggalDipilih);
    const tandaTtd = entriTtdBeranda ? `
      <div class="owner-ttd-baris terkunci" role="status">
        <span>&#128274; <strong>Sudah ditandatangani &amp; terkunci</strong>
          <small>${esc(entriTtdBeranda.nama)} &bull; ${esc(waktuTandaTanganTampil(entriTtdBeranda.ditandatanganiPada))}</small></span>
      </div>` : `
      <div class="owner-ttd-baris" role="status">
        <span><strong>Belum ditandatangani</strong>
          <small>Laporan bisa dicek tanpa tanda tangan.</small></span>
        <a class="tombol kecil" href="${tautanA4Owner(tanggalDipilih, pratinjau, villaAcuanId)}">Tanda Tangan</a>
      </div>`;
    kartuRingkasan = `
    <section class="owner-hero ringkasan-atas no-print ${statusTerburuk}" aria-label="Ringkasan laporan CCTV per tanggal">
      <p class="owner-kicker">${namaOwner ? `Halo, ${esc(namaOwner)}` : "Ringkasan Laporan CCTV"}</p>
      <h1>${tanggalDipilih === tanggalTerbaru ? "Laporan Terakhir" : "Laporan"} — ${labelTanggal(tanggalDipilih)}</h1>
      <div class="owner-status"><span class="ikon-besar">${ikonStatus(statusTerburuk)}</span>
        <span>${LABEL_STATUS[statusTerburuk]}</span></div>
      <p class="owner-ringkas">${esc(ringkas)}</p>
      <div class="owner-angka-tiga" aria-label="Angka ringkasan laporan">
        <div><strong>${dicek.length}</strong><span>lokasi dicek</span></div>
        <div><strong>${kameraNormal}/${totalKamera}</strong><span>kamera normal</span></div>
        <div><strong>${lokasiTindakLanjut}</strong><span>perlu tindak lanjut</span></div>
      </div>
      ${berikutnya.length ? `<p class="owner-berikutnya">Pengecekan berikutnya: <strong>${esc(berikutnya.join(" / "))}</strong></p>` : ""}
      ${tandaKeputusan}
      ${tandaTtd}
      ${pemilihTanggal}
      <p class="aksi-baris hero-aksi">
        <a class="tombol teal besar tombol-unduh-ringkasan" href="${tautanA4Owner(tanggalDipilih, pratinjau, villaAcuanId)}" aria-label="Unduh ringkasan laporan tanggal ${labelTanggal(tanggalDipilih)}"><span>Unduh Ringkasan Laporan</span><small>Tanggal ${labelTanggal(tanggalDipilih)} &bull; PDF A4</small></a>
      </p>
    </section>`;
  } else {
    kartuRingkasan = `<section class="owner-hero ringkasan-atas no-print" aria-label="Ringkasan laporan CCTV per tanggal">
      <p class="owner-kicker">Ringkasan Laporan CCTV</p>
      <h1>Ringkasan Laporan</h1>
      <p class="owner-ringkas">Belum ada hasil pengecekan. Ringkasan laporan pertama
      akan tampil di sini setelah kunjungan teknisi.</p>
      ${pemilihTanggal}
    </section>`;
  }

  const tabOwner = tanggalDipilih ? `
    <nav class="tab-laporan tab-owner no-print" aria-label="Pilihan laporan owner">
      <a class="${tampilan === "singkat" ? "aktif" : ""}" href="${pratinjau ? `#/lihat-owner/${villaAcuanId}/tanggal/${tanggalDipilih}` : `#/tanggal/${tanggalDipilih}`}">Ringkasan</a>
      <a class="${tampilan === "bermasalah" ? "aktif" : ""}" href="${pratinjau ? `#/lihat-owner/${villaAcuanId}/bermasalah/${tanggalDipilih}` : `#/bermasalah/${tanggalDipilih}`}">Tindak Lanjut (${jumlahBermasalah})</a>
    </nav>` : "";

  let isiLaporan = "";
  if (tampilan === "bermasalah" && tanggalDipilih) {
    isiLaporan = `
    <div class="aksi-atas no-print">
      <button class="tombol utama" type="button" onclick="cetakLaporan(this)">Print</button>
      <button class="tombol teal" type="button" onclick="cetakLaporan(this)">Unduh</button>
    </div>
    <p class="pengantar pengantar-singkat-owner no-print"><strong>Daftar yang memerlukan tindak lanjut</strong>
      pada ${labelTanggal(tanggalDipilih)}: kamera dan sistem (rekaman, penyimpanan,
      pantauan HP, alat perekam) beserta kondisi dan tindak lanjutnya.
      Pilih <strong>Detail</strong> untuk membuka laporan lokasi tersebut.</p>
    ${lembarKameraBermasalah(villas, tanggalDipilih, {
      mode: pratinjau ? "pratinjau" : "owner", namaOwner,
    })}`;
  } else if (dicek.length) {
    isiLaporan = `
    <h2 class="judul-bagian judul-ringkasan-lokasi">Lokasi yang Dicek</h2>
    <p class="pengantar pengantar-singkat-owner">Ketuk lokasi untuk melihat detail kamera,
      rekaman, foto bukti, dan rekomendasi.</p>
    <section class="daftar-ringkas-owner" aria-label="Lokasi CCTV yang dicek">${dicek.map((x) => barisLaporanSingkatOwner(x, pratinjau)).join("")}</section>
    ${belumDicek.length ? `<details class="lipatan-belum-dicek">
      <summary>${belumDicek.length} lokasi belum dicek tanggal ini</summary>
      <section class="daftar-ringkas-owner" aria-label="Lokasi CCTV yang belum dicek">${[...belumDicek]
        .sort((a, b) => a.nama.localeCompare(b.nama, "id"))
        .map((v) => barisSingkatBelumDicekOwner(v, tanggalDipilih, pratinjau)).join("")}</section>
    </details>` : ""}
`;
  }

  isi.innerHTML = `
    ${kartuRingkasan}
    <div class="owner-kolom-laporan">
      ${tabOwner}
      ${isiLaporan}
    </div>
    ${peringatanPratinjau}`;
  document.title = pratinjau
    ? "Pratinjau Tampilan Owner — GTG COMPUTER"
    : "Ringkasan Laporan CCTV — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function halamanOwnerPersonal(villa, pratinjau) {
  renderOwnerBeranda(villa ? [villa] : [], {
    pratinjau, namaOwner: villa?.owner || "", villaAcuanId: villa?.id || "",
  });
}
function halamanOwnerBeranda(tanggalPilihan, tampilan) {
  renderOwnerBeranda(semuaVilla(), {
    pratinjau: false, namaOwner: sesi?.nama || "", tanggalPilihan, tampilan,
  });
}
/* Shortcut tampilan owner ala File Explorer, dipakai bersama di
   Data Lokasi CCTV Saya dan Riwayat Laporan: Kartu / Daftar /
   Tabel (detail) dengan ikon + label, aktif jelas, sentuh >=48px.
   Pilihan tersimpan terpisah per halaman di perangkat owner
   (localStorage), tidak mengubah data server. */
const PILIHAN_TAMPILAN_OWNER = [
  ["kartu", "Kartu", "Tampilan kartu"],
  ["daftar", "Daftar", "Tampilan daftar ringkas"],
  ["tabel", "Tabel", "Tampilan tabel detail"],
];
function ikonTampilanOwner(mode) {
  const isiIkon = {
    kartu: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    daftar: '<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4.5" cy="6" r="1.3"/><circle cx="4.5" cy="12" r="1.3"/><circle cx="4.5" cy="18" r="1.3"/>',
    tabel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 10v10M15 10v10"/>',
  }[mode] || "";
  return `<svg class="ikon-tampilan" viewBox="0 0 24 24" width="20" height="20"
    fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
    stroke-linejoin="round" aria-hidden="true" focusable="false">${isiIkon}</svg>`;
}
function bacaTampilanOwner(kunci) {
  try {
    const t = localStorage.getItem(kunci);
    return ["kartu", "daftar", "tabel"].includes(t) ? t : "kartu";
  } catch { return "kartu"; }
}
function kontrolTampilanOwner({ modeAktif, atribut, fungsi, label }) {
  return `<div class="ganti-tampilan ganti-tampilan-owner" role="group" aria-label="${label}">
    <span>Tampilan</span>
    <div class="segmen-tampilan">
      ${PILIHAN_TAMPILAN_OWNER.map(([mode, teks, judul]) =>
        `<button type="button" class="pilih tombol-tampilan ${modeAktif === mode ? "aktif" : ""}"
          data-${atribut}="${mode}" aria-pressed="${modeAktif === mode}"
          title="${judul}" onclick="${fungsi}('${mode}')">${ikonTampilanOwner(mode)}<span>${teks}</span></button>`).join("")}
    </div>
  </div>`;
}
function tandaiTampilanOwner(atribut, mode) {
  document.querySelectorAll(`[data-${atribut}]`).forEach((b) => {
    const aktif = b.getAttribute(`data-${atribut}`) === mode;
    b.classList.toggle("aktif", aktif);
    b.setAttribute("aria-pressed", aktif ? "true" : "false");
  });
}

/* Data Lokasi CCTV owner: daftar lokasi milik owner yang login saja
   (server sudah menyaring; pratinjau admin dibatasi lokasi owner yang
   sama). Hanya field aman owner yang diambil satu-satu: perangkat,
   penyimpanan, catatan untuk owner. Catatan admin, aplikasi/nama akun
   admin, dan Catatan Rahasia Admin TIDAK pernah dirender di sini,
   termasuk saat admin membuka pratinjau (data admin memang memuatnya). */
let cariLokasiOwner = "";
let konteksLokasiOwner = { villas: [], pratinjau: false, villaAcuanId: "" };
let tampilanLokasiOwner = bacaTampilanOwner("laporanGtgTampilanLokasiOwner");
/* Satu-satunya pengambil field Data Lokasi owner: hanya field aman
   (perangkat, penyimpanan, catatan untuk owner). Ketiga tampilan
   Kartu/Daftar/Tabel memakai ini, jadi catatan admin, aplikasi/akun
   admin, dan Catatan Rahasia tidak bisa bocor lewat tampilan mana pun. */
function infoLokasiOwner(villa, pratinjau) {
  const lap = villa.laporan[0] || null;
  const detail = villa.detailAlat || {};
  const daftarKamera = (villa.daftarKamera || []).filter(Boolean);
  return {
    lap,
    perangkat: String(detail.perangkat || "").trim(),
    penyimpanan: String(detail.penyimpanan || "").trim(),
    catatanOwner: String(detail.catatanOwner || "").trim(),
    daftarKamera,
    jumlahKamera: villa.jumlahKamera || daftarKamera.length,
    sistem: labelSistem(villa),
    tautanDetail: lap
      ? (pratinjau ? `#/lihat-owner/${villa.id}/${lap.tanggalISO}`
        : `#/villa/${villa.id}/${lap.tanggalISO}`) : "",
    status: lap ? pilStatus(statusKeseluruhan(lap))
      : '<span class="pil perhatian">Belum Ada Laporan</span>',
  };
}
function kartuDataLokasiOwner(villa, pratinjau) {
  const { lap, perangkat, penyimpanan, catatanOwner, daftarKamera,
    jumlahKamera, sistem, tautanDetail, status } = infoLokasiOwner(villa, pratinjau);
  const baris = (label, nilai) => nilai
    ? `<span>${label}: <strong>${esc(nilai)}</strong></span>` : "";
  return `<article class="kartu-villa kartu-lokasi-owner">
    <h3>${esc(villa.nama)}</h3>
    ${villa.area ? `<div class="area">${esc(villa.area)}</div>` : ""}
    <div class="baris-status">${status}</div>
    <div class="meta">
      ${baris("Sistem CCTV", sistem)}
      ${jumlahKamera ? `<span>Jumlah kamera: <strong>${jumlahKamera} kamera</strong></span>` : ""}
      ${baris("Perangkat terpasang", perangkat)}
      ${baris("Media penyimpanan", penyimpanan)}
      ${catatanOwner ? `<span>Catatan: ${esc(catatanOwner)}</span>` : ""}
      ${lap ? `<span>Terakhir dicek: <strong>${esc(lap.tanggal)}</strong></span>`
        : "<span>Belum pernah dicek teknisi.</span>"}
    </div>
    ${daftarKamera.length ? `<p class="lokasi-kamera-judul">Kamera di lokasi ini</p>
      <div class="lokasi-kamera-daftar">${daftarKamera
        .map((nama) => `<span class="lokasi-kamera">${esc(nama)}</span>`).join("")}</div>` : ""}
    ${lap ? `<p class="aksi-lokasi-owner"><a class="tombol teal" href="${tautanDetail}">Lihat Laporan Terakhir</a></p>`
      : `<p class="aksi-lokasi-owner"><span class="catatan-kecil">Laporan pertama akan tampil di sini setelah pengecekan teknisi.</span></p>`}
  </article>`;
}
function barisDataLokasiOwner(villa, pratinjau) {
  const i = infoLokasiOwner(villa, pratinjau);
  const meta = [
    i.sistem,
    i.jumlahKamera ? `${i.jumlahKamera} kamera` : "",
    i.lap ? `Terakhir dicek ${i.lap.tanggal}` : "Belum pernah dicek",
  ].filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join("");
  return `<article class="baris-villa baris-lokasi-owner">
    <div class="baris-villa-isi">
      <h3>${esc(villa.nama)}</h3>
      ${villa.area ? `<div class="area">${esc(villa.area)}</div>` : ""}
      <div class="baris-lokasi-meta">${meta}</div>
    </div>
    <div class="baris-status baris-lokasi-status">${i.status}</div>
    <div class="aksi-baris-lokasi-owner">${i.lap
      ? `<a class="tombol teal" href="${i.tautanDetail}">Lihat Laporan Terakhir</a>`
      : '<span class="catatan-kecil">Belum ada laporan</span>'}</div>
  </article>`;
}
function tabelDataLokasiOwner(tampil, pratinjau) {
  const sel = (nilai) => nilai ? esc(nilai) : "&mdash;";
  return `<p class="petunjuk-geser-tabel">Geser tabel menyamping untuk melihat semua kolom.</p>
  <div class="tabel-bungkus tabel-villa-admin tabel-owner-rapi tabel-lokasi-owner"><table class="tabel-kamera">
    <thead><tr><th>Lokasi CCTV</th><th>Area</th><th>Sistem CCTV</th><th>Kamera</th>
      <th>Perangkat Terpasang</th><th>Media Penyimpanan</th>
      <th>Terakhir Dicek</th><th>Status</th><th>Aksi</th></tr></thead>
    <tbody>${tampil.map((villa) => {
      const i = infoLokasiOwner(villa, pratinjau);
      return `<tr>
        <td class="lokasi"><strong>${esc(villa.nama)}</strong>${i.catatanOwner
          ? `<div class="ket">Catatan: ${esc(i.catatanOwner)}</div>` : ""}</td>
        <td>${sel(villa.area)}</td>
        <td>${sel(i.sistem)}</td>
        <td>${i.jumlahKamera ? `<strong>${i.jumlahKamera} kamera</strong>` : "&mdash;"}
          ${i.daftarKamera.length ? `<div class="ket">${i.daftarKamera.map(esc).join(", ")}</div>` : ""}</td>
        <td>${sel(i.perangkat)}</td>
        <td>${sel(i.penyimpanan)}</td>
        <td>${i.lap ? esc(i.lap.tanggal) : "Belum pernah dicek"}</td>
        <td>${i.status}</td>
        <td>${i.lap ? `<a class="tombol kecil" href="${i.tautanDetail}">Lihat Laporan Terakhir</a>`
          : '<span class="catatan-kecil">Belum ada laporan</span>'}</td>
      </tr>`;
    }).join("")}</tbody></table></div>`;
}
function lokasiOwnerCocok(villa, q) {
  if (!q) return true;
  const detail = villa.detailAlat || {};
  return [villa.nama, villa.area, labelSistem(villa),
    ...(villa.daftarKamera || []),
    detail.perangkat || "", detail.penyimpanan || ""]
    .join(" ").toLowerCase().includes(q);
}
function daftarDataLokasiOwner() {
  const { villas, pratinjau } = konteksLokasiOwner;
  const q = cariLokasiOwner.trim().toLowerCase();
  const tampil = [...villas]
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"))
    .filter((v) => lokasiOwnerCocok(v, q));
  if (!tampil.length) return `<section class="kartu-cara kosong-villa">
      <h2>${q ? "Tidak ada lokasi yang cocok" : "Belum ada lokasi CCTV"}</h2>
      <p>${q ? "Coba ubah kata pencarian di atas."
        : "Data lokasi CCTV Anda akan tampil di sini setelah didaftarkan GTG COMPUTER."}</p>
      ${q ? `<p class="aksi-baris"><button type="button" class="tombol utama"
        onclick="resetCariLokasiOwner()">Tampilkan Semua Lokasi</button></p>` : ""}
    </section>`;
  if (tampilanLokasiOwner === "tabel") return tabelDataLokasiOwner(tampil, pratinjau);
  if (tampilanLokasiOwner === "daftar") return `<section class="daftar-villa-baris">${tampil
    .map((v) => barisDataLokasiOwner(v, pratinjau)).join("")}</section>`;
  return `<section class="daftar-villa">${tampil
    .map((v) => kartuDataLokasiOwner(v, pratinjau)).join("")}</section>`;
}
function perbaruiDataLokasiOwner() {
  const wadah = document.getElementById("daftarLokasiOwner");
  if (wadah) wadah.innerHTML = daftarDataLokasiOwner();
  const hitungEl = document.getElementById("hitungLokasiOwner");
  if (hitungEl) {
    const q = cariLokasiOwner.trim().toLowerCase();
    const jumlah = konteksLokasiOwner.villas
      .filter((v) => lokasiOwnerCocok(v, q)).length;
    hitungEl.textContent =
      `${jumlah} dari ${konteksLokasiOwner.villas.length} lokasi tampil`;
  }
}
function ubahCariLokasiOwner(nilai) {
  cariLokasiOwner = nilai;
  perbaruiDataLokasiOwner();
}
function resetCariLokasiOwner() {
  cariLokasiOwner = "";
  renderDataLokasiOwner(konteksLokasiOwner.villas, konteksLokasiOwner);
}
function gantiTampilanLokasiOwner(mode) {
  if (!["kartu", "daftar", "tabel"].includes(mode)) return;
  tampilanLokasiOwner = mode;
  try { localStorage.setItem("laporanGtgTampilanLokasiOwner", mode); } catch {}
  tandaiTampilanOwner("tampilan-lokasi-owner", mode);
  perbaruiDataLokasiOwner();
}
function renderDataLokasiOwner(villas, opsi = {}) {
  const pratinjau = !!opsi.pratinjau;
  konteksLokasiOwner = { villas, pratinjau, villaAcuanId: opsi.villaAcuanId || "" };
  const totalKamera = villas.reduce((n, v) =>
    n + (v.jumlahKamera || (v.daftarKamera || []).length), 0);
  isi.innerHTML = `
    ${pratinjau ? `<p class="aksi-baris no-print"><a class="tombol"
      href="#/lihat-owner/${opsi.villaAcuanId}">&larr; Pratinjau Tampilan Owner</a></p>` : ""}
    <h1 class="judul-halaman">Data Lokasi CCTV Saya</h1>
    <p class="pengantar">${villas.length
      ? `${villas.length} lokasi CCTV milik Anda${totalKamera ? ` dengan total ${totalKamera} kamera` : ""}. ` +
        "Pilih Lihat Laporan Terakhir pada lokasi untuk membuka hasil pengecekan paling baru."
      : "Data lokasi CCTV Anda akan tampil di sini setelah didaftarkan GTG COMPUTER."}</p>
    ${villas.length ? `<section class="alat-riwayat-owner alat-lokasi-owner" aria-label="Pencarian dan tampilan data lokasi CCTV">
      ${villas.length > 1 ? `<label class="cari-villa cari-riwayat">Cari lokasi
        <input type="search" placeholder="Nama lokasi, area, sistem, atau kamera"
          value="${esc(cariLokasiOwner)}" oninput="ubahCariLokasiOwner(this.value)"></label>`
        : '<p class="alat-lokasi-keterangan">Pilih tampilan data lokasi CCTV Anda.</p>'}
      ${kontrolTampilanOwner({ modeAktif: tampilanLokasiOwner,
        atribut: "tampilan-lokasi-owner", fungsi: "gantiTampilanLokasiOwner",
        label: "Ganti tampilan data lokasi CCTV" })}
    </section>
    <p class="catatan-kecil hitung-villa" id="hitungLokasiOwner" aria-live="polite">${villas
      .filter((v) => lokasiOwnerCocok(v, cariLokasiOwner.trim().toLowerCase())).length} dari ${villas.length} lokasi tampil</p>` : ""}
    <div id="daftarLokasiOwner">${daftarDataLokasiOwner()}</div>
    ${pratinjau ? `<div class="peringatan perhatian no-print"><div class="ikon">!</div><div>
      <h3>Pratinjau Tampilan Owner (akses admin)</h3>
      <p>Tampilan ini sama persis dengan yang dilihat owner: hanya
      ${villas.length} lokasi CCTV miliknya. Catatan admin, aplikasi/akun,
      dan catatan rahasia tidak tampil.</p></div></div>` : ""}`;
  document.title = pratinjau
    ? "Pratinjau Tampilan Owner — GTG COMPUTER"
    : "Data Lokasi CCTV Saya — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function halamanDataLokasiOwner() {
  renderDataLokasiOwner(semuaVilla(), { pratinjau: false });
}
/* Riwayat Laporan owner dibuat profesional seperti arsip laporan:
   ada pencarian, filter tanggal / kondisi / lokasi, urutan, dan
   tampilan Kartu / Daftar / Tabel yang bisa diganti (pilihan
   tersimpan di browser owner). Filter tidak tersimpan agar owner
   selalu mulai dari semua laporan terbaru. */
let tampilanRiwayatOwner = bacaTampilanOwner("laporanGtgTampilanRiwayatOwner");
let filterRiwayatOwner = { cari: "", tanggal: "", status: "", lokasi: "", urutan: "terbaru" };

function semuaRiwayatOwner() {
  return semuaVilla().flatMap((villa) =>
    villa.laporan.map((lap) => ({ villa, lap })));
}
function riwayatOwnerTampil() {
  const f = filterRiwayatOwner;
  const q = f.cari.trim().toLowerCase();
  return semuaRiwayatOwner()
    .filter(({ villa, lap }) => {
      const st = statusKeseluruhan(lap);
      if (f.tanggal && lap.tanggalISO !== f.tanggal) return false;
      if (f.status && st !== f.status) return false;
      if (f.lokasi && villa.id !== f.lokasi) return false;
      if (!q) return true;
      const teks = [villa.nama, villa.area, labelSistem(villa),
        kategoriKamera(villa.kategoriKamera)?.nama || "",
        kategoriKamera(villa.kategoriKamera)?.kabel || "",
        kategoriKamera(villa.kategoriKamera)?.perekam || "",
        kategoriKamera(villa.kategoriKamera)?.target || "",
        lap.tanggal, labelTanggal(lap.tanggalISO),
        LABEL_STATUS[st], ringkasanSatuKalimat(lap),
        ...lap.kamera.map((k) => `${k.lokasi} ${k.keterangan}`),
        ...temuan(lap)].join(" ").toLowerCase();
      return teks.includes(q);
    })
    .sort((a, b) => (f.urutan === "terlama"
      ? a.lap.tanggalISO.localeCompare(b.lap.tanggalISO)
      : b.lap.tanggalISO.localeCompare(a.lap.tanggalISO))
      || a.villa.nama.localeCompare(b.villa.nama, "id"));
}
function daftarRiwayatOwner() {
  const rows = riwayatOwnerTampil();
  if (!rows.length) {
    const adaFilter = filterRiwayatOwner.cari || filterRiwayatOwner.tanggal ||
      filterRiwayatOwner.status || filterRiwayatOwner.lokasi;
    return `<section class="kartu-cara kosong-villa">
      <h2>${adaFilter ? "Tidak ada laporan yang cocok" : "Belum ada hasil pengecekan"}</h2>
      <p>${adaFilter
        ? "Coba ubah pencarian atau filter di atas, atau tampilkan kembali semua laporan."
        : "Riwayat laporan akan tampil di sini setelah kunjungan teknisi pertama."}</p>
      ${adaFilter ? `<p class="aksi-baris"><button type="button" class="tombol utama"
        onclick="resetFilterRiwayatOwner()">Tampilkan Semua Laporan</button></p>` : ""}
    </section>`;
  }
  if (tampilanRiwayatOwner === "tabel") return `
    <p class="petunjuk-geser-tabel">Geser tabel menyamping untuk melihat semua kolom.</p>
    <div class="tabel-bungkus tabel-villa-admin tabel-owner-rapi tabel-riwayat-owner"><table class="tabel-kamera">
      <thead><tr><th>Tanggal Laporan</th><th>Lokasi CCTV</th><th>Kondisi</th>
        <th>Kamera Normal</th><th>Ringkasan Temuan</th><th>Aksi</th></tr></thead>
      <tbody>${rows.map(({ villa, lap }) => {
        const st = statusKeseluruhan(lap), h = hitung(lap);
        return `<tr>
          <td class="lokasi sel-tanggal-riwayat"><strong>${labelTanggal(lap.tanggalISO)}</strong></td>
          <td><strong>${esc(villa.nama)}</strong><div class="ket">${esc(villa.area)}${labelSistem(villa) ? ` &bull; ${esc(labelSistem(villa))}` : ""}</div></td>
          <td>${pilStatus(st)}</td>
          <td class="sel-kamera-riwayat"><strong>${h.normal} dari ${h.total}</strong></td>
          <td class="ket">${esc(ringkasanSatuKalimat(lap))}</td>
          <td><a class="tombol kecil" href="#/villa/${villa.id}/${lap.tanggalISO}">Lihat Detail</a></td>
        </tr>`;
      }).join("")}</tbody></table></div>`;
  if (tampilanRiwayatOwner === "daftar") return `
    <section class="daftar-villa-baris">${rows.map(({ villa, lap }) => {
      const h = hitung(lap);
      return `
      <a class="baris-villa baris-riwayat-owner" href="#/villa/${villa.id}/${lap.tanggalISO}">
        <div class="riwayat-tanggal"><span>Tanggal</span><strong>${labelTanggal(lap.tanggalISO)}</strong></div>
        <div class="baris-villa-isi riwayat-isi">
          <h3>${esc(villa.nama)}</h3>
          <div class="area">${esc(villa.area)}${labelSistem(villa) ? ` &bull; ${esc(labelSistem(villa))}` : ""}</div>
          <p class="riwayat-ringkasan">${esc(ringkasanSatuKalimat(lap))}</p>
        </div>
        <div class="riwayat-status">${pilStatus(statusKeseluruhan(lap))}
          <span class="riwayat-kamera-normal"><strong>${h.normal} dari ${h.total}</strong> kamera normal</span></div>
        <span class="buka-riwayat" aria-hidden="true">&rarr;</span>
        <span class="buka-riwayat-teks">Lihat Detail &rarr;</span>
      </a>`;
    }).join("")}</section>`;
  return `
    <section class="daftar-villa daftar-kartu-riwayat">${rows.map(({ villa, lap }) => {
      const h = hitung(lap);
      return `
      <a class="kartu-villa kartu-riwayat-owner" href="#/villa/${villa.id}/${lap.tanggalISO}">
        <div class="riwayat-kartu-atas">
          <span class="riwayat-tanggal-chip">${labelTanggal(lap.tanggalISO)}</span>
          ${pilStatus(statusKeseluruhan(lap))}
        </div>
        <h3>${esc(villa.nama)}</h3>
        <div class="area">${esc(villa.area)}${labelSistem(villa) ? ` &bull; ${esc(labelSistem(villa))}` : ""}</div>
        <p class="riwayat-ringkasan">${esc(ringkasanSatuKalimat(lap))}</p>
        <div class="riwayat-kartu-bawah">
          <span class="riwayat-kamera-normal"><strong>${h.normal} dari ${h.total}</strong> kamera normal</span>
          <span class="buka">Lihat Detail &rarr;</span>
        </div>
      </a>`;
    }).join("")}</section>`;
}
function perbaruiRiwayatOwner() {
  const wadah = document.getElementById("daftarRiwayatOwner");
  if (wadah) wadah.innerHTML = daftarRiwayatOwner();
  const hitungEl = document.getElementById("hitungRiwayatOwner");
  if (hitungEl) hitungEl.textContent =
    riwayatOwnerTampil().length === semuaRiwayatOwner().length
      ? `${semuaRiwayatOwner().length} laporan`
      : `${riwayatOwnerTampil().length} dari ${semuaRiwayatOwner().length} laporan`;
}
function ubahFilterRiwayatOwner(kunci, nilai) {
  filterRiwayatOwner[kunci] = nilai;
  perbaruiRiwayatOwner();
}
function resetFilterRiwayatOwner() {
  filterRiwayatOwner = { cari: "", tanggal: "", status: "", lokasi: "", urutan: "terbaru" };
  halamanRiwayatOwner();
}
function gantiTampilanRiwayatOwner(mode) {
  if (!["kartu", "daftar", "tabel"].includes(mode)) return;
  tampilanRiwayatOwner = mode;
  try { localStorage.setItem("laporanGtgTampilanRiwayatOwner", mode); } catch {}
  tandaiTampilanOwner("tampilan-riwayat", mode);
  perbaruiRiwayatOwner();
}
function bukaSaringanRiwayat(tombol) {
  const panel = document.getElementById("panelSaringanRiwayat");
  if (!panel) return;
  const buka = panel.classList.toggle("buka");
  tombol.setAttribute("aria-expanded", buka ? "true" : "false");
  tombol.classList.toggle("buka", buka);
}
function halamanRiwayatOwner() {
  const villas = semuaVilla();
  if (!villas.length) { halamanOwnerPersonal(null, false); return; }
  const f = filterRiwayatOwner;
  const daftarTanggal = semuaTanggal(villas);
  const total = semuaRiwayatOwner().length;
  const jumlahStatus = (st) => semuaRiwayatOwner()
    .filter(({ lap }) => statusKeseluruhan(lap) === st).length;
  isi.innerHTML = `<h1 class="judul-halaman riwayat-judul">Riwayat Laporan</h1>
    <p class="pengantar riwayat-pengantar">Hasil pengecekan CCTV ${villas.length > 1
      ? `di ${villas.length} lokasi Anda` : `di ${esc(villas[0].nama)}`}.
      Ketuk laporan untuk melihat detailnya.</p>
    <button type="button" class="shortcut-saringan-riwayat" aria-expanded="false"
      aria-controls="panelSaringanRiwayat" onclick="bukaSaringanRiwayat(this)">
      <span class="shortcut-saringan-ikon">${ikonSvg("sliders")}</span>
      <span class="shortcut-saringan-teks"><strong>Saring &amp; Tampilan</strong>
      <small>${f.cari || f.tanggal || f.status || f.lokasi ? "Saringan sedang dipakai" : "Cari, saring, atau ganti model tampilan"}</small></span>
      <span class="shortcut-saringan-panah">${ikonSvg("chev")}</span>
    </button>
    <section class="alat-riwayat-owner" id="panelSaringanRiwayat" aria-label="Pencarian, saringan, dan tampilan riwayat laporan">
      <label class="cari-villa cari-riwayat">Cari laporan
        <input type="search" placeholder="Cari lokasi atau tanggal"
          value="${esc(f.cari)}" oninput="ubahFilterRiwayatOwner('cari', this.value)"></label>
      <label class="filter-riwayat">Tanggal
        <select onchange="ubahFilterRiwayatOwner('tanggal', this.value)">
          <option value="">Semua tanggal</option>
          ${daftarTanggal.map((iso) => `<option value="${iso}"${f.tanggal === iso ? " selected" : ""}>${labelTanggal(iso)}</option>`).join("")}
        </select></label>
      <label class="filter-riwayat">Kondisi
        <select onchange="ubahFilterRiwayatOwner('status', this.value)">
          <option value="">Semua kondisi (${total})</option>
          <option value="normal"${f.status === "normal" ? " selected" : ""}>Normal (${jumlahStatus("normal")})</option>
          <option value="perhatian"${f.status === "perhatian" ? " selected" : ""}>Perlu Perhatian (${jumlahStatus("perhatian")})</option>
          <option value="offline"${f.status === "offline" ? " selected" : ""}>Ada Masalah (${jumlahStatus("offline")})</option>
        </select></label>
      <label class="filter-riwayat">Lokasi
        <select onchange="ubahFilterRiwayatOwner('lokasi', this.value)">
          <option value="">Semua lokasi</option>
          ${[...villas].sort((a, b) => a.nama.localeCompare(b.nama, "id"))
            .map((v) => `<option value="${v.id}"${f.lokasi === v.id ? " selected" : ""}>${esc(v.nama)}</option>`).join("")}
        </select></label>
      <label class="filter-riwayat">Urutan
        <select onchange="ubahFilterRiwayatOwner('urutan', this.value)">
          <option value="terbaru"${f.urutan === "terbaru" ? " selected" : ""}>Terbaru</option>
          <option value="terlama"${f.urutan === "terlama" ? " selected" : ""}>Terlama</option>
        </select></label>
      ${kontrolTampilanOwner({ modeAktif: tampilanRiwayatOwner,
        atribut: "tampilan-riwayat", fungsi: "gantiTampilanRiwayatOwner",
        label: "Ganti tampilan riwayat laporan" })}
      <button type="button" class="tombol reset-riwayat"
        onclick="resetFilterRiwayatOwner()">Tampilkan Semua Laporan</button>
    </section>
    <p class="catatan-kecil hitung-villa" id="hitungRiwayatOwner" aria-live="polite">${riwayatOwnerTampil().length === total ? `${total} laporan` : `${riwayatOwnerTampil().length} dari ${total} laporan`}</p>
    <div id="daftarRiwayatOwner">${daftarRiwayatOwner()}</div>`;
  document.title = "Riwayat Laporan Pengecekan CCTV — GTG COMPUTER";
  window.scrollTo(0, 0);
}

/* ---------- Admin: dashboard + pratinjau tampilan owner ---------- */
function halamanDashboardAdmin() {
  const villas = semuaVilla();
  const jadwal = jadwalTerdekat()[0];
  const sudah = villas.filter((v) => v.laporan.some((l) => l.tanggalISO === jadwal));
  const belum = villas.filter((v) => !v.laporan.some((l) => l.tanggalISO === jadwal));
  const bermasalah = villas
    .map((v) => ({ villa: v, lap: v.laporan[0] }))
    .filter((x) => x.lap && statusKeseluruhan(x.lap) !== "normal")
    .sort((a, b) => urutStatus(statusKeseluruhan(a.lap)) - urutStatus(statusKeseluruhan(b.lap)));
  const keputusan = villas.flatMap((v) => v.laporan
    .filter((l) => l.keputusanOwner)
    .map((l) => ({ villa: v, lap: l })))
    .sort((a, b) => b.lap.tanggalISO.localeCompare(a.lap.tanggalISO)).slice(0, 8);
  const daftarNama = (arr) => arr.length
    ? arr.map((v) => esc(v.nama)).join(", ") : "—";
  const persenSudah = villas.length ? Math.round(sudah.length / villas.length * 100) : 0;
  isi.innerHTML = `
    <section class="admin-hero">
      <p class="owner-kicker">MODE ADMIN &bull; GTG COMPUTER</p>
      <h1>Ringkasan Admin</h1>
      <p>Jadwal pengecekan terdekat <strong>${labelTanggal(jadwal)}</strong>:
        ${sudah.length} dari ${villas.length} lokasi sudah dicek,
        ${belum.length} lokasi belum dicek.</p>
      <div class="admin-progres" role="progressbar" aria-label="Kemajuan pengecekan jadwal terdekat"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="${persenSudah}">
        <i style="width:${persenSudah}%"></i></div>
      <p class="admin-progres-teks">${persenSudah}% selesai untuk jadwal ${labelTanggal(jadwal)}</p>
    </section>
    <nav class="admin-menu-besar" aria-label="Menu utama admin">
      <a class="admin-aksi utama" href="#/admin"><span class="admin-aksi-ikon">+</span>
        <strong>Input Pengecekan</strong><small>Isi hasil pengecekan lokasi tanggal ${labelTanggal(jadwal)}</small></a>
      <a class="admin-aksi" href="#/admin/villa"><span class="admin-aksi-ikon">&#8962;</span>
        <strong>Data Lokasi CCTV</strong><small>Lokasi, detail alat, catatan, dan kamera</small></a>
      <a class="admin-aksi" href="#/admin/owner"><span class="admin-aksi-ikon">&#9786;</span>
        <strong>Data Owner</strong><small>Owner dan kode akses dibuat dulu</small></a>
      <a class="admin-aksi" href="#/laporan"><span class="admin-aksi-ikon">&#9636;</span>
        <strong>Laporan Pengecekan</strong><small>Arsip laporan per tanggal dan per lokasi CCTV</small></a>
      <a class="admin-aksi" href="#/admin/villa/baru"><span class="admin-aksi-ikon">&#43;</span>
        <strong>Tambah Lokasi</strong><small>Daftarkan lokasi baru yang akan dipantau</small></a>
    </nav>
    ${adaContoh() ? `<div class="peringatan perhatian"><div class="ikon">!</div><div>
      <h3>Belum ada data lokasi asli</h3>
      <p>Yang tampil masih data contoh. Daftarkan lokasi asli melalui Data Lokasi CCTV.</p></div></div>` : ""}
    <section class="ringkas-atas">
      <div class="angka-kartu"><div class="angka">${villas.length}</div><div class="keterangan">Lokasi yang dipantau</div></div>
      <div class="angka-kartu"><div class="angka teal">${sudah.length}</div><div class="keterangan">Sudah dicek ${labelTanggal(jadwal)}</div></div>
      <div class="angka-kartu"><div class="angka kuning">${belum.length}</div><div class="keterangan">Belum dicek ${labelTanggal(jadwal)}</div></div>
      <div class="angka-kartu"><div class="angka merah">${bermasalah.length}</div><div class="keterangan">Lokasi perlu ditindaklanjuti</div></div>
    </section>
    <section class="kartu-cara admin-jadwal">
      <h2>Yang perlu dikerjakan — ${labelTanggal(jadwal)}</h2>
      ${belum.length ? `<p><strong>Belum dicek (${belum.length}):</strong> klik nama lokasi untuk langsung input laporannya.</p>
      <div class="admin-belum">${belum.map((v) =>
        `<button type="button" class="tanda-laporan belum" onclick="inputVillaAdmin('${v.id}','${jadwal}')">${esc(v.nama)} — input &rarr;</button>`).join("")}</div>`
      : `<p><strong>Semua lokasi sudah dicek</strong> untuk jadwal ini. Tinggal pantau lokasi bermasalah dan keputusan owner di bawah.</p>`}
      <p><strong>Sudah dicek (${sudah.length}):</strong> ${daftarNama(sudah)}</p>
    </section>
    <h2 class="judul-bagian">Lokasi Perlu Ditindaklanjuti</h2>
    ${bermasalah.length
      ? `<section class="daftar-villa">${bermasalah.map((x) => kartuVilla(x.villa, x.lap)).join("")}</section>`
      : `<p class="kartu-cara">Tidak ada lokasi yang perlu ditindaklanjuti pada laporan terakhir.</p>`}
    <h2 class="judul-bagian">Keputusan Owner yang Masuk</h2>
    ${keputusan.length ? `<section class="daftar-villa">${keputusan.map(({ villa, lap }) =>
      `<a class="kartu-villa" href="#/villa/${villa.id}/${lap.tanggalISO}">
        <h3>${esc(villa.nama)}</h3><div class="area">Laporan ${esc(lap.tanggal)}</div>
        <div class="baris-status"><span class="pil ${lap.keputusanOwner === "setuju" ? "normal" : "perhatian"}">
          ${lap.keputusanOwner === "setuju" ? "Setuju ditindaklanjuti" : "Ditunda"}</span></div>
        <div class="buka">Lihat detail &rarr;</div></a>`).join("")}</section>`
      : `<p class="kartu-cara">Belum ada keputusan owner yang masuk.</p>`}
    <section class="kartu-form panel-ttd" aria-label="Tanda tangan teknisi">
      <h2>Tanda Tangan Teknisi</h2>
      <p class="pengantar">Gambar tanda tangan teknisi <strong>sekali</strong> di sini
        (jari di HP atau mouse), lalu tanda tangan tersimpan dan tampil otomatis
        di laporan ringkas, detail lokasi, dan lembar A4. Dokumen yang sudah
        ditandatangani owner tidak berubah walau tanda tangan teknisi diganti.</p>
      ${tandaTanganServer.teknisi ? `<p><strong>Tanda tangan tersimpan:</strong>
        ${esc(tandaTanganServer.teknisi.nama)}</p>
        <img class="ttd-gambar ttd-pratinjau" src="${esc(tandaTanganServer.teknisi.gambar)}"
          alt="Tanda tangan teknisi tersimpan">`
        : `<p class="pengantar">Belum ada tanda tangan teknisi tersimpan.</p>`}
      <label>Nama teknisi
        <input id="namaTtdTeknisi" type="text" maxlength="120"
          value="${esc(tandaTanganServer.teknisi?.nama || "Diyan Santoso")}"></label>
      <p class="pad-ttd-label">Gambar tanda tangan baru di kotak ini:</p>
      <canvas id="padTtdTeknisi" class="pad-ttd" width="640" height="240"
        aria-label="Kotak gambar tanda tangan teknisi"></canvas>
      <p class="aksi-baris">
        <button type="button" class="tombol utama besar"
          onclick="simpanTandaTanganTeknisi(this)">Simpan Tanda Tangan Teknisi</button>
        <button type="button" class="tombol besar"
          onclick="hapusPadTandaTangan('padTtdTeknisi')">Ulangi Gambar</button>
        ${tandaTanganServer.teknisi ? `<button type="button" class="tombol besar"
          onclick="hapusTandaTanganTeknisi(this)">Hapus Tanda Tangan Tersimpan</button>` : ""}
      </p>
      <p id="pesanTtdTeknisi" class="catatan-kecil" aria-live="polite"></p>
    </section>`;
  siapkanPadTandaTangan();
  document.title = "Ringkasan Admin — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function halamanLihatOwner(idVilla, segmen, tanggalPilihan) {
  // Pratinjau kecil khusus admin (bukan menu utama): persis tampilan
  // owner, termasuk semua lokasi milik owner yang sama.
  // #/lihat-owner/<id> = beranda owner (hasil terbaru paling atas)
  // #/lihat-owner/<id>/tanggal/<iso> = beranda owner tanggal itu
  // #/lihat-owner/<id>/a4/<iso> = lembar A4 owner tanggal itu
  // #/lihat-owner/<id>/lokasi = Data Lokasi CCTV owner itu
  // #/lihat-owner/<id>/<iso> = detail laporan lokasi tanggal itu
  const villas = semuaVilla();
  const villa = villas.find((v) => v.id === idVilla);
  if (villa && segmen && segmen !== "tanggal" && segmen !== "a4" &&
      segmen !== "bermasalah" && segmen !== "lokasi") {
    halamanDetail(villa.id, segmen, true); return;
  }
  if (villa) {
    const namaOwner = (villa.owner || "").trim().toLowerCase();
    const milikOwner = namaOwner
      ? villas.filter((v) => (v.owner || "").trim().toLowerCase() === namaOwner)
      : [villa];
    if (segmen === "a4") {
      halamanOwnerA4(milikOwner, tanggalPilihan, {
        pratinjau: true, namaOwner: villa.owner || "", villaAcuanId: villa.id,
      });
      return;
    }
    if (segmen === "lokasi") {
      renderDataLokasiOwner(milikOwner, {
        pratinjau: true, namaOwner: villa.owner || "", villaAcuanId: villa.id,
      });
      return;
    }
    renderOwnerBeranda(milikOwner, {
      pratinjau: true, namaOwner: villa.owner || "",
      villaAcuanId: villa.id,
      tanggalPilihan: (segmen === "tanggal" || segmen === "bermasalah") ? tanggalPilihan : "",
      tampilan: segmen === "bermasalah" ? "bermasalah" : "singkat",
    });
    return;
  }
  isi.innerHTML = `<h1 class="judul-halaman">Pratinjau Tampilan Owner</h1>
    <p class="pengantar">Pilih lokasi untuk melihat tampilan persis seperti yang
    dilihat owner lokasi itu (hanya hasil rapi, tanpa menu admin).</p>
    <section class="daftar-villa">${villas.map((v) => {
      const lap = v.laporan[0];
      return `<a class="kartu-villa" href="#/lihat-owner/${v.id}">
        <h3>${esc(v.nama)}${v.asli ? "" : " (contoh)"}</h3><div class="area">${esc(v.area)}</div>
        ${lap ? `<div class="baris-status">${pilStatus(statusKeseluruhan(lap))}</div>
        <div class="meta"><span>Pengecekan terakhir: <strong>${esc(lap.tanggal)}</strong></span></div>`
        : `<div class="meta"><span>Belum ada laporan pengecekan.</span></div>`}
        <div class="buka">Pratinjau tampilan owner &rarr;</div></a>`;
    }).join("") || "<p>Belum ada lokasi terdaftar.</p>"}</section>`;
  document.title = "Pratinjau Tampilan Owner — GTG COMPUTER";
  window.scrollTo(0, 0);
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
    <div class="baris-status"><span class="pil normal">${h.normal} kamera normal</span>
      ${h.perhatian ? `<span class="pil perhatian">${h.perhatian} kamera perlu perhatian</span>` : ""}
      ${h.offline ? `<span class="pil offline">${h.offline} kamera tidak tampil</span>` : ""}</div>
    <div class="meta">${labelSistem(villa) ? `<span>Sistem CCTV terpasang: <strong>${esc(labelSistem(villa))}</strong></span>` : ""}
      <span>Kamera diperiksa: <strong>${h.total}</strong></span>
      <span>Pengecekan terakhir: <strong>${esc(lap.tanggal)}</strong></span>
      <span>Pengecekan berikutnya: <strong>${esc(lap.kunjunganBerikutnya)}</strong></span></div>
    <div class="buka">Lihat detail hasil pengecekan &rarr;</div></a>`;
}

/* Menu Laporan admin: satu halaman, tiga tab. */
function tabLaporan(aktif) {
  const tab = [
    ["semua", "Semua Laporan", "#/laporan"],
    ["tanggal", "Laporan per Tanggal", "#/laporan/tanggal"],
    ["villa", "Semua Lokasi CCTV", "#/laporan/villa"],
    ["bermasalah", "Tindak Lanjut", "#/laporan/bermasalah"],
  ];
  return `<nav class="tab-laporan no-print" aria-label="Pilihan laporan">${tab.map(([kunci, teks, href]) =>
    `<a class="${aktif === kunci ? "aktif" : ""}" href="${href}">${teks}</a>`).join("")}</nav>`;
}
function halamanBeranda() {
  // Khusus admin: SEMUA laporan, rapi dan mudah dimengerti.
  // Tamu tidak pernah ke sini (hanya layar kode owner) dan owner
  // melihat lokasi-lokasi miliknya saja.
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
  const nNormal = isiTerbaru.filter((x) => statusKeseluruhan(x.lap) === "normal").length;
  const nPerhatian = isiTerbaru.filter((x) => statusKeseluruhan(x.lap) === "perhatian").length;
  const nMasalah = isiTerbaru.filter((x) => statusKeseluruhan(x.lap) === "offline").length;

  const kartuTanggal = tanggal.map((iso) => {
    const isiT = laporanTanggal(villas, iso);
    const masalah = isiT.filter((x) => statusKeseluruhan(x.lap) !== "normal").length;
    return `<a class="kartu-tanggal" href="#/tanggal/${iso}">
      <strong>${labelTanggal(iso)}</strong>
      <span>${isiT.length} lokasi dicek &bull; ${masalah ? masalah + " perlu ditindaklanjuti" : "semua normal"}</span>
      <span class="buka">Laporan ringkas (A4) &rarr;</span></a>`;
  }).join("");

  isi.innerHTML = `
    ${tabLaporan("semua")}
    <section class="hero">
      ${labelContoh()}
      <h1>Semua Laporan Pengecekan CCTV</h1>
      <p>Pengecekan CCTV tiap tanggal 16 dan 30/1. Laporan terbaru di paling atas,
         lokasi yang perlu ditindaklanjuti sesudahnya, lalu semua tanggal dan
         semua lokasi. Klik lokasi untuk detail hasil pengecekannya.</p>
      <p class="aksi-baris hero-aksi">
        <a class="tombol teal besar" href="/admin">Ringkasan Admin</a>
        <a class="tombol besar" href="#/admin">Input Pengecekan</a>
      </p>
    </section>

    <h2 class="judul-bagian">Laporan Terbaru${terbaru ? ` — ${labelTanggal(terbaru)}` : ""}</h2>
    ${terbaru ? `<section class="kartu-terbaru">
      <div class="ringkas-atas">
        <div class="angka-kartu"><div class="angka">${isiTerbaru.length}</div><div class="keterangan">Lokasi yang dicek</div></div>
        <div class="angka-kartu"><div class="angka">${totKam}</div><div class="keterangan">Kamera yang diperiksa</div></div>
        <div class="angka-kartu"><div class="angka teal">${nNormal}</div><div class="keterangan">Lokasi normal</div></div>
        <div class="angka-kartu"><div class="angka kuning">${nPerhatian}</div><div class="keterangan">Lokasi perlu perhatian</div></div>
        <div class="angka-kartu"><div class="angka merah">${nMasalah}</div><div class="keterangan">Lokasi ada masalah</div></div>
      </div>
      <div class="daftar-villa">${isiTerbaru.map((x) => kartuVilla(x.villa, x.lap)).join("")}</div>
      <p class="aksi-baris"><a class="tombol utama" href="#/tanggal/${terbaru}">Laporan ringkas semua lokasi ${labelTanggal(terbaru)} (A4)</a>
      <a class="tombol" href="#/laporan/tanggal">Semua Tanggal Laporan</a></p>
    </section>` : "<p>Belum ada laporan pengecekan.</p>"}

    <h2 class="judul-bagian">Perlu Ditindaklanjuti</h2>
    ${bermasalah.length
      ? `<section class="daftar-villa">${bermasalah.map((x) => kartuVilla(x.villa, x.lap)).join("")}</section>`
      : `<p class="kartu-cara">Tidak ada lokasi yang perlu ditindaklanjuti pada laporan terakhir. Semua kamera dan rekaman normal.</p>`}

    <h2 class="judul-bagian">Semua Tanggal Laporan</h2>
    <section class="daftar-tanggal">${kartuTanggal || "<p>Belum ada laporan pengecekan.</p>"}</section>

    <h2 class="judul-bagian">Semua Lokasi yang Dipantau</h2>
    <div class="alat-cari">
      <input type="search" id="cariVilla" placeholder="Cari nama lokasi atau area…"
        aria-label="Cari nama lokasi atau area" oninput="saringVilla()">
      <div class="filter-status" role="group" aria-label="Filter kondisi lokasi">
        <button type="button" class="pilih normal aktif" data-filter="" onclick="pilihFilter(this)">Semua</button>
        <button type="button" class="pilih normal" data-filter="normal" onclick="pilihFilter(this)">Normal</button>
        <button type="button" class="pilih perhatian" data-filter="perhatian" onclick="pilihFilter(this)">Perlu Perhatian</button>
        <button type="button" class="pilih offline" data-filter="offline" onclick="pilihFilter(this)">Ada Masalah</button>
      </div>
    </div>
    <section class="daftar-villa" id="daftarSemuaVilla">${semuaKartu.map((x) =>
      `<div class="bungkus-kartu" data-status="${statusKeseluruhan(x.lap)}"
        data-cari="${esc((x.villa.nama + " " + x.villa.area).toLowerCase())}">${kartuVilla(x.villa, x.lap)}</div>`).join("")}</section>
    <p class="kartu-cara" id="villaTidakKetemu" hidden>Tidak ada lokasi yang cocok dengan pencarian/filter ini.</p>`;
  document.title = "Semua Laporan CCTV — GTG COMPUTER";
  window.scrollTo(0, 0);
}
let filterStatusVilla = "";
function pilihFilter(tombol) {
  filterStatusVilla = tombol.dataset.filter || "";
  document.querySelectorAll(".filter-status .pilih").forEach((b) =>
    b.classList.toggle("aktif", b === tombol));
  saringVilla();
}
function saringVilla() {
  const kata = (document.getElementById("cariVilla")?.value || "").trim().toLowerCase();
  let tampil = 0;
  document.querySelectorAll("#daftarSemuaVilla .bungkus-kartu").forEach((el) => {
    const cocok = (!filterStatusVilla || el.dataset.status === filterStatusVilla) &&
      (!kata || el.dataset.cari.includes(kata));
    el.hidden = !cocok;
    if (cocok) tampil += 1;
  });
  const kosong = document.getElementById("villaTidakKetemu");
  if (kosong) kosong.hidden = tampil > 0;
}

/* ---------- Laporan per tanggal ---------- */
function halamanDaftarTanggal() {
  const villas = semuaVilla();
  const baris = semuaTanggal(villas).map((iso) => {
    const isiT = laporanTanggal(villas, iso);
    const masalah = isiT.filter((x) => statusKeseluruhan(x.lap) !== "normal").length;
    return `<a class="kartu-villa" href="#/tanggal/${iso}">
      <h3>${labelTanggal(iso)}</h3>
      <div class="meta"><span>${isiT.length} lokasi yang dicek</span>
      <span>${masalah ? `${masalah} lokasi perlu ditindaklanjuti` : "Semua lokasi normal"}</span></div>
      <div class="buka">Buka laporan ringkas semua lokasi (A4) &rarr;</div></a>`;
  }).join("");
  isi.innerHTML = `${tabLaporan("tanggal")}<h1 class="judul-halaman">Laporan per Tanggal</h1>
    <p class="pengantar">Pilih tanggal pengecekan (jadwal tanggal 16 dan 30/1). Satu tanggal berisi
    ringkasan hasil cek semua lokasi pada hari itu dalam satu lembar A4.</p>
    <section class="daftar-villa">${baris || "<p>Belum ada laporan pengecekan.</p>"}</section>`;
  document.title = "Laporan per Tanggal — GTG COMPUTER";
}

function halamanTanggal(iso) {
  const villas = semuaVilla();
  const isiT = laporanTanggal(villas, iso);
  if (!isiT.length) { halamanDaftarTanggal(); return; }
  isi.innerHTML = `
    <div class="aksi-atas no-print">
      <a class="tombol" href="#/laporan/tanggal">&larr; Semua Tanggal Laporan</a>
      <button class="tombol utama" type="button" onclick="cetakLaporan(this)">Print</button>
      <button class="tombol teal" type="button" onclick="cetakLaporan(this)">Unduh</button>
    </div>
        <p class="catatan-kecil no-print">Hasil cetak/PDF hanya lembar laporan di bawah ini,
      tanpa tanggal, jam, judul, dan alamat situs dari browser. Bila browser masih
      menampilkannya di tepi kertas, matikan opsi &ldquo;Header dan footer&rdquo;
      (&ldquo;Headers and footers&rdquo;) di jendela cetak.</p>
    ${lembarRingkasTanggal(villas, iso, { mode: "admin" })}`;
  document.title = `Laporan Ringkas Pengecekan CCTV ${labelTanggal(iso)} — GTG COMPUTER`;
  window.scrollTo(0, 0);
}

/* Tab Tindak Lanjut admin: daftar tindak lanjut semua lokasi
   pada satu tanggal (bisa dipilih), lembar A4 siap Print/Unduh. */
function halamanKameraBermasalahAdmin(isoPilihan) {
  const villas = semuaVilla();
  const daftarTanggal = semuaTanggal(villas);
  const iso = daftarTanggal.includes(isoPilihan) ? isoPilihan : daftarTanggal[0];
  const pemilih = daftarTanggal.length ? `
    <nav class="pilih-tanggal-owner no-print" aria-label="Pilih tanggal laporan">
      <span class="label-pilih-tanggal">Tanggal laporan:</span>
      ${daftarTanggal.map((t, i) => `<a class="pil-tanggal${t === iso ? " aktif" : ""}"
        ${t === iso ? 'aria-current="true"' : ""}
        href="#/laporan/bermasalah/${t}">${labelTanggal(t)}${i === 0 ? " (terbaru)" : ""}</a>`).join("")}
    </nav>` : "";
  isi.innerHTML = `
    ${tabLaporan("bermasalah")}
    <h1 class="judul-halaman no-print">Tindak Lanjut</h1>
    <p class="pengantar no-print">Daftar kamera dan sistem yang perlu ditindaklanjuti pada satu tanggal:
      lokasi, kamera/sistem mana, masalahnya, dan tindak lanjutnya. Saring dengan tombol
      Perlu Perhatian / Ada Masalah, klik Detail untuk masuk ke lokasi itu.</p>
    ${pemilih}
    ${iso ? `<div class="aksi-atas no-print">
      <button class="tombol utama" type="button" onclick="cetakLaporan(this)">Print</button>
      <button class="tombol teal" type="button" onclick="cetakLaporan(this)">Unduh</button>
    </div>
    ${lembarKameraBermasalah(villas, iso, { mode: "admin" })}`
    : "<p>Belum ada laporan pengecekan.</p>"}`;
  document.title = "Tindak Lanjut — GTG COMPUTER";
  window.scrollTo(0, 0);
}


/* Navigasi pindah lokasi di detail owner: owner bisa langsung
   membuka lokasi lain pada tanggal yang sama tanpa kembali ke
   ringkasan. Desktop tampil sebagai sidebar, HP/tablet daftarnya
   di bawah detail + pemilih cepat di atas. Lokasi yang belum
   dicek tanggal itu tetap tampil, ditandai, dan tautannya membuka
   laporan terakhir lokasi tersebut. */
function navigasiLokasiOwner(villa, lap, pratinjauOwner) {
  const villas = (pratinjauOwner
    ? semuaVilla().filter((v) => v.owner === villa.owner)
    : semuaVilla()).filter((v) => v.laporan.length);
  if (villas.length < 2) return { samping: "", cepat: "" };
  const entri = villas.map((v) => {
    const lapTanggal = v.laporan.find((l) => l.tanggalISO === lap.tanggalISO) || null;
    const target = lapTanggal || v.laporan[0];
    return { v, lapTanggal, target,
      href: pratinjauOwner ? `#/lihat-owner/${v.id}/${target.tanggalISO}`
        : `#/villa/${v.id}/${target.tanggalISO}` };
  }).sort((a, b) =>
    urutStatus(a.lapTanggal ? statusKeseluruhan(a.lapTanggal) : "perhatian")
      - urutStatus(b.lapTanggal ? statusKeseluruhan(b.lapTanggal) : "perhatian")
    || a.v.nama.localeCompare(b.v.nama, "id"));
  const indeks = entri.findIndex((x) => x.v.id === villa.id);
  const sebelum = entri[indeks - 1], sesudah = entri[indeks + 1];
  const baris = entri.map((x) => {
    const aktif = x.v.id === villa.id;
    const h = x.lapTanggal ? hitung(x.lapTanggal) : null;
    return `<a class="pindah-lokasi-item${aktif ? " aktif" : ""}" href="${x.href}"
      ${aktif ? 'aria-current="page"' : ""}>
      <span class="pindah-lokasi-nama">${esc(x.v.nama)}${aktif ? " (sedang dibuka)" : ""}</span>
      <span class="pindah-lokasi-meta">${esc(x.v.area)}${h
        ? ` &bull; ${h.normal} dari ${h.total} kamera normal`
        : ` &bull; cek terakhir ${esc(x.target.tanggal)}`}</span>
      ${x.lapTanggal ? pilStatus(statusKeseluruhan(x.lapTanggal))
        : '<span class="pil belum-dicek">Belum Dicek Tanggal Ini</span>'}
    </a>`;
  }).join("");
  const samping = `<aside class="pindah-lokasi no-print" aria-label="Pindah ke lokasi lain">
      <h2>Lokasi Anda &mdash; ${esc(lap.tanggal)}</h2>
      <p class="pindah-lokasi-petunjuk">Klik lokasi lain untuk langsung membuka
        detailnya pada tanggal yang sama, tanpa kembali ke ringkasan.
        Lokasi ${indeks + 1} dari ${entri.length}.</p>
      <nav class="pindah-lokasi-daftar">${baris}</nav>
      <div class="pindah-lokasi-arah">
        ${sebelum ? `<a class="tombol kecil" href="${sebelum.href}">&larr; ${esc(sebelum.v.nama)}</a>` : "<span></span>"}
        ${sesudah ? `<a class="tombol kecil" href="${sesudah.href}">${esc(sesudah.v.nama)} &rarr;</a>` : "<span></span>"}
      </div>
    </aside>`;
  const cepat = `<div class="pindah-lokasi-cepat no-print">
      <label for="pilihLokasiDetail">Pindah Lokasi (${indeks + 1} dari ${entri.length})</label>
      <select id="pilihLokasiDetail" onchange="location.hash=this.value">
        ${entri.map((x) => `<option value="${x.href}"${x.v.id === villa.id ? " selected" : ""}>${esc(x.v.nama)} — ${x.lapTanggal ? LABEL_STATUS[statusKeseluruhan(x.lapTanggal)] : "Belum dicek tanggal ini"}</option>`).join("")}
      </select>
    </div>`;
  return { samping, cepat };
}

/* ---------- Detail lokasi (persis mockup laporan CCTV) ---------- */
function halamanDetail(idVilla, kunci, pratinjauOwner) {
  const villa = semuaVilla().find((v) => v.id === idVilla);
  if (!villa || !villa.laporan.length) { location.hash = "#/"; return; }
  let lap = villa.laporan.find((l) => l.tanggalISO === kunci);
  if (!lap) lap = villa.laporan[Math.min(parseInt(kunci, 10) || 0, villa.laporan.length - 1)];
  const h = hitung(lap), st = statusKeseluruhan(lap);

  const tombolRiwayat = villa.laporan.map((l) =>
    `<button type="button" class="${l.tanggalISO === lap.tanggalISO ? "aktif" : ""}"
      onclick="location.hash='${pratinjauOwner ? `#/lihat-owner/${villa.id}/${l.tanggalISO}` : `#/villa/${villa.id}/${l.tanggalISO}`}'">${esc(l.tanggal)}${l === villa.laporan[0] ? " (terbaru)" : ""}</button>`).join("");
  const barisKamera = lap.kamera.map((k, i) => `<tr data-status="${k.status}"><td class="no" data-label="No">${i + 1}</td>
    <td class="lokasi" data-label="Kamera / Posisi di Lokasi">${esc(k.lokasi)}</td><td data-label="Kondisi">${pilStatus(k.status)}</td>
    <td class="ket" data-label="Catatan Hasil Pengecekan">${esc(k.keterangan)}</td></tr>`).join("");
  const rekomendasi = rekomendasiTampil(lap).map((r) => `<li><span class="titik">&bull;</span>
    <span class="teks">${esc(r.teks)}</span><span class="pil ${r.kelas}">${esc(labelKapan(r.kapan))}</span></li>`).join("");
  const kotakSistem = (judul, kunci, s, extra = "") => `<div class="kotak"><div class="label">${judul}</div>
    <div class="nilai">${esc(nilaiSistemTampil(kunci, s))}</div>
    <div class="keterangan">${esc(keteranganSistemTampil(kunci, s))}</div>${extra}</div>`;

  const tombolKembali = pratinjauOwner
    ? `<a class="tombol" href="#/lihat-owner/${villa.id}">&larr; Pratinjau Tampilan Owner</a>`
    : sesi?.peran === "admin"
    ? `<a class="tombol" href="#/tanggal/${lap.tanggalISO}">&larr; Laporan ${esc(lap.tanggal)}</a>
       <a class="tombol" href="#/laporan">Laporan Pengecekan</a>
       <a class="tombol" href="/admin">Ringkasan Admin</a>`
    : sesi?.peran === "owner"
      ? `<a class="tombol" href="#/">&larr; Ringkasan Laporan</a>
         <a class="tombol" href="#/riwayat">Riwayat</a>`
      : `<a class="tombol" href="/">&larr; Masuk Owner</a>`;
  const navLokasi = (pratinjauOwner || sesi?.peran === "owner")
    ? navigasiLokasiOwner(villa, lap, pratinjauOwner) : { samping: "", cepat: "" };
  const entriTtdDetail = entriTandaTanganOwner(
    kunciTtdUntukVilla(villa), lap.tanggalISO);
  const dokumenTerkunci = !!entriTtdDetail;
  isi.innerHTML = `
    <div class="aksi-atas no-print">
      ${tombolKembali}
      <button class="tombol utama" type="button" onclick="cetakLaporan(this)">Print</button>
      <button class="tombol teal" type="button" onclick="cetakLaporan(this)">Unduh</button>
    </div>
    <div class="riwayat no-print"><span>Riwayat pengecekan lokasi ini:</span>${tombolRiwayat}</div>
    ${navLokasi.cepat}
    <div class="detail-layout${navLokasi.samping ? " ada-sidebar" : ""}">
    <div class="detail-utama">
    ${pratinjauOwner ? `<div class="peringatan perhatian no-print"><div class="ikon">!</div><div>
      <h3>Pratinjau Tampilan Owner (mode admin)</h3>
      <p>Detail persis seperti yang dilihat owner. Tombol keputusan hanya bisa
      dipakai owner saat masuk dengan kode aksesnya.</p></div></div>` : ""}
    ${sesi?.peran === "admin" && !pratinjauOwner ? `<p class="catatan-kecil no-print">Hasil cetak/PDF hanya lembar laporan di bawah ini,
      tanpa tanggal, jam, judul, dan alamat situs dari browser. Bila browser masih
      menampilkannya di tepi kertas, matikan opsi &ldquo;Header dan footer&rdquo;
      (&ldquo;Headers and footers&rdquo;) di jendela cetak.</p>` : ""}
    <article class="lembar">
      <div class="lembar-kepala">
        <div class="usaha">${KONTAK.namaUsaha}</div>
        <div class="kontak">${KONTAK.tagline} &nbsp;&bull;&nbsp; WA: ${KONTAK.whatsappTampil}</div>
        <h1>Laporan Pengecekan CCTV</h1>
        <p class="sub">Hasil pemeriksaan berkala di lokasi — ringkasan sederhana untuk owner</p>
        ${labelContoh()}
      </div>
      <div class="lembar-isi">
        <h2>1. Ringkasan Hasil Pengecekan</h2>
        <div class="grid-4">
          <div class="kotak"><div class="label">Lokasi yang Dicek</div><div class="nilai">${esc(villa.nama)}</div><div class="keterangan">${esc(villa.area)}</div></div>
          <div class="kotak"><div class="label">Tanggal &amp; Jam Pengecekan</div><div class="nilai">${esc(lap.tanggal)}</div><div class="keterangan">${esc(lap.jam)}</div></div>
          <div class="kotak"><div class="label">Teknisi Pemeriksa</div><div class="nilai">${esc(lap.teknisi)}</div><div class="keterangan">${KONTAK.namaUsaha}</div></div>
          <div class="kotak"><div class="label">Pengecekan Berikutnya</div><div class="nilai">${esc(lap.kunjunganBerikutnya)}</div><div class="keterangan">Jadwal rutin tanggal 16 / 30-1</div></div>
        </div>
        ${kategoriKamera(villa.kategoriKamera) ? `<div class="kotak sistem-cctv">
          <div class="label">Jenis Sistem CCTV yang Terpasang di Lokasi</div>
          <div class="nilai">${esc(kategoriKamera(villa.kategoriKamera).nama)} &mdash; ${villa.jumlahKamera || h.total} kamera</div>
          <div class="keterangan">Kabel yang dipakai: ${esc(kategoriKamera(villa.kategoriKamera).kabel)} &bull; Media/alat perekam: ${esc(kategoriKamera(villa.kategoriKamera).perekam)} &bull; Umumnya dipakai di: ${esc(kategoriKamera(villa.kategoriKamera).target)}</div>
        </div>` : `<div class="kotak sistem-cctv">
          <div class="label">Kamera Terpasang</div>
          <div class="nilai">${villa.jumlahKamera || h.total} kamera</div>
        </div>`}
        ${villa.detailAlat && (villa.detailAlat.perangkat || villa.detailAlat.penyimpanan || villa.detailAlat.catatanOwner) ? `<div class="kotak sistem-cctv detail-alat">
          <div class="label">Detail Alat CCTV di Lokasi</div>
          ${villa.detailAlat.perangkat ? `<div class="nilai">${esc(villa.detailAlat.perangkat)}</div>` : ""}
          <div class="keterangan">${[
            villa.detailAlat.penyimpanan ? "Penyimpanan: " + esc(villa.detailAlat.penyimpanan) : "",
            villa.detailAlat.catatanOwner ? "Catatan: " + esc(villa.detailAlat.catatanOwner) : "",
          ].filter(Boolean).join(" &bull; ")}</div>
        </div>` : ""}
        <div class="peringatan ${st}"><div class="ikon">${ikonStatus(st)}</div>
          <div><h3>${LABEL_STATUS[st]}</h3><p>${esc(lap.ringkasan)}</p></div></div>
        <div class="grid-4">
          <div class="angka-kartu"><div class="angka">${h.total}</div><div class="keterangan">Kamera yang diperiksa</div></div>
          <div class="angka-kartu"><div class="angka teal">${h.normal}</div><div class="keterangan">Kamera berfungsi normal</div></div>
          <div class="angka-kartu"><div class="angka kuning">${h.perhatian}</div><div class="keterangan">Kamera perlu perhatian</div></div>
          <div class="angka-kartu"><div class="angka merah">${h.offline}</div><div class="keterangan">Kamera tidak tampil / bermasalah</div></div>
        </div>
        <h2>2. Rekomendasi Perbaikan &amp; Tindak Lanjut</h2>
        <ul class="rekomendasi">${rekomendasi}</ul>
        ${lap.asli && sesi?.peran === "owner" ? `<p class="no-print">Keputusan Anda atas rekomendasi di atas:
          <button type="button" class="tombol ${lap.keputusanOwner === "setuju" ? "utama" : ""}"
            data-grup-proses="keputusan-${lap.id}" ${dokumenTerkunci ? "disabled" : ""}
            onclick="kirimKeputusan('${lap.id}','setuju',this)">Setuju ditindaklanjuti</button>
          <button type="button" class="tombol ${lap.keputusanOwner === "ditunda" ? "utama" : ""}"
            data-grup-proses="keputusan-${lap.id}" ${dokumenTerkunci ? "disabled" : ""}
            onclick="kirimKeputusan('${lap.id}','ditunda',this)">Ditunda</button>
          ${lap.keputusanOwner ? `<strong>Keputusan tersimpan: ${lap.keputusanOwner === "setuju" ? "Setuju ditindaklanjuti" : "Ditunda"}</strong>` : ""}
          ${dokumenTerkunci ? `<strong>Dokumen sudah ditandatangani dan terkunci, keputusan tidak bisa diubah lagi.</strong>` : ""}</p>
        <p class="hanya-cetak">Keputusan owner atas rekomendasi: ${lap.keputusanOwner === "setuju" ? "&#9746; Setuju ditindaklanjuti &nbsp; &#9744; Ditunda" : lap.keputusanOwner === "ditunda" ? "&#9744; Setuju ditindaklanjuti &nbsp; &#9746; Ditunda" : "&#9744; Setuju ditindaklanjuti &nbsp; &#9744; Ditunda"}</p>`
        : lap.asli && sesi?.peran === "admin" && !pratinjauOwner
          ? `<p>Keputusan owner: <strong>${lap.keputusanOwner === "setuju" ? "Setuju ditindaklanjuti" : lap.keputusanOwner === "ditunda" ? "Ditunda" : "belum ada keputusan"}</strong></p>`
          : "<p>Keputusan owner atas rekomendasi: &#9744; Setuju ditindaklanjuti &nbsp; &#9744; Ditunda</p>"}
        <p><strong>Fokus pengecekan berikutnya:</strong> ${esc(lap.fokusBerikutnya)}</p>
        <h2>3. Kondisi Tiap Kamera <small>(normal = gambar tampil jelas &amp; ikut terekam)</small></h2>
        <div class="tabel-bungkus"><table class="tabel-kamera tabel-kartu-hp">
          <thead><tr><th>No</th><th>Kamera / Posisi di Lokasi</th><th>Kondisi</th><th>Catatan Hasil Pengecekan</th></tr></thead>
          <tbody>${barisKamera}</tbody></table></div>
        <h2>4. Hasil Rekaman &amp; Pantauan dari HP</h2>
        <div class="grid-4">
          ${kotakSistem("Putar Ulang Hasil Rekaman", "rekaman", lap.rekaman)}
          ${kotakSistem("Lama Rekaman Tersimpan", "penyimpanan", lap.penyimpanan, lap.penyimpanan.persen
            ? `<div class="bar"><i style="width:${lap.penyimpanan.persen}%"></i></div>` : "")}
          ${kotakSistem("Pantau CCTV dari HP Owner", "lihatHp", lap.lihatHp)}
          ${kotakSistem("Kondisi Alat Perekam (DVR/NVR)", "alatPerekam", lap.alatPerekam)}
        </div>
        ${lap.foto?.length ? `<h2 id="langkah5" class="judul-langkah">5. Foto Bukti Pengecekan di Lokasi (${lap.foto.length} foto)</h2>
        <div class="foto-grid">${lap.foto.map((f, i) =>
          `<figure class="foto">${tombolFotoBukti(f, i)}
           <figcaption>${judulKeteranganFoto(f, i)}</figcaption>${sesi?.peran === "admin" && !pratinjauOwner ? kontrolEditKeteranganFoto(f, i, dokumenTerkunci) : ""}</figure>`).join("")}</div>
        <p class="catatan-kecil no-print">Klik foto untuk membesarkannya. Di tampilan besar, foto bisa di-zoom, digeser, dan dipindah ke foto sebelum/berikutnya.${sesi?.peran === "admin" && !pratinjauOwner ? " Keterangan tiap foto bisa diedit di bawah fotonya; hasil edit tampil ke owner dan di lembar A4." : ""}</p>`
        : adaContoh() ? `<h2>5. Foto Bukti Pengecekan di Lokasi (contoh)</h2>
        <div class="foto-grid">
          <div class="foto"><strong>Foto 1</strong>Layar monitor — semua kamera tampil</div>
          <div class="foto"><strong>Foto 2</strong>Alat perekam &amp; area perangkat</div>
          <div class="foto"><strong>Foto 3</strong>Kondisi kamera bermasalah — sebelum perbaikan</div>
          <div class="foto"><strong>Foto 4</strong>Kondisi kamera bermasalah — sesudah perbaikan</div>
        </div>` : ""}
        <h2>${lap.foto?.length || adaContoh() ? 6 : 5}. Kesimpulan Hasil Pengecekan</h2>
        <p>${esc(lap.kesimpulan)}</p>
        ${blokTandaTangan({ iso: lap.tanggalISO,
          ownerKey: kunciTtdUntukVilla(villa), teknisiNama: lap.teknisi })}
        <p class="catatan-kecil">Catatan admin dan data akun aplikasi disimpan teknisi terpisah dan tidak
          ditampilkan ke owner. &bull; ${KONTAK.namaUsaha} &bull; WA: ${KONTAK.whatsappTampil}</p>
      </div>
    </article>
    ${lap.asli ? panelTandaTanganDokumen(lap.tanggalISO, villa.owner || "", pratinjauOwner) : ""}
    ${sesi?.peran === "admin" && !pratinjauOwner && villa.detailAlat &&
      (villa.detailAlat.aplikasiAkun || villa.detailAlat.catatanAdmin)
      ? `<section class="kartu-form no-print"><h2>Catatan Admin Lokasi Ini (tidak tampil ke owner)</h2>
        ${villa.detailAlat.aplikasiAkun ? `<p><strong>Aplikasi / akun:</strong> ${esc(villa.detailAlat.aplikasiAkun)}</p>` : ""}
        ${villa.detailAlat.catatanAdmin ? `<p><strong>Catatan admin:</strong> ${esc(villa.detailAlat.catatanAdmin)}</p>` : ""}
        <p class="aksi-baris"><a class="tombol kecil" href="#/admin/villa/${villa.id}">Edit Detail Alat &amp; Catatan</a></p></section>` : ""}
    </div>
    ${navLokasi.samping}
    </div>`;
  document.title = `Hasil Pengecekan CCTV ${villa.nama} ${lap.tanggal} — GTG COMPUTER`;
  siapkanPadTandaTangan();
  window.scrollTo(0, 0);
}

/* ---------- Semua lokasi: cari + filter ---------- */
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
  isi.innerHTML = `${tabLaporan("villa")}<h1 class="judul-halaman">Semua Lokasi yang Dipantau</h1>
    <div class="alat-cari">
      <input type="search" placeholder="Cari nama lokasi yang dipantau…" value="${esc(kataCari)}"
        oninput="kataCari=this.value;halamanSemuaVilla();const i=document.querySelector('.alat-cari input');i.focus();i.setSelectionRange(i.value.length,i.value.length)">
      <div class="riwayat">${chip("semua", "Semua")}${chip("normal", "Normal")}
        ${chip("perhatian", "Perlu Ditindaklanjuti")}${chip("offline", "Ada Masalah")}</div>
    </div>
    <section class="daftar-villa">${villas.map((x) => kartuVilla(x.villa, x.lap)).join("") ||
      "<p>Tidak ada lokasi yang cocok dengan pencarian/filter ini.</p>"}</section>`;
  document.title = "Semua Lokasi yang Dipantau — GTG COMPUTER";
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
    modeLaporan: "baru", // "baru" | "edit" (sudah ada laporan lokasi+tanggal)
    jam: "", teknisi: "Diyan Santoso", simpanHari: "", persen: "",
    rekomendasi: "", fokus: "", pesan: "",
  };
  muatItemAdmin();
}
function villaAdmin() { return semuaVilla().find((v) => v.id === admin.villaId); }
function daftarItemAdmin() {
  const v = villaAdmin();
  const kameraItems = (v?.daftarKamera || []).map((nama) => ({ kunci: "kam:" + nama, nama: "Kamera " + nama, kamera: nama,
    petunjukCatatan: "Catatan temuan, mis. gambar tidak tampil, buram saat malam, arah kamera berubah" }));
  return [...kameraItems, ...ITEM_SISTEM.map((i) => ({ kunci: i.kunci, nama: i.nama, petunjukCatatan: i.petunjukCatatan }))];
}
function laporanSudahAdaAdmin(villa, tanggalISO) {
  return villa?.laporan.find((l) => l.tanggalISO === tanggalISO) || null;
}
function muatItemAdmin() {
  // Tanda anti-dobel: bila laporan lokasi+tanggal yang sama sudah ada,
  // form masuk mode EDIT laporan itu (tidak bisa buat laporan dobel
  // hari yang sama); selain itu mode laporan baru, semua item OK.
  const v = villaAdmin();
  const lama = laporanSudahAdaAdmin(v, admin.tanggalISO);
  admin.modeLaporan = lama ? "edit" : "baru";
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

function bersihkanFotoDipilihAdmin() {
  fotoDipilihAdmin = [];
  fotoKetDipilihAdmin = [];
  sinkronPratinjauFoto();
}
function gantiKonteksAdmin(villaId, tanggalISO) {
  const berubah = (villaId && villaId !== admin.villaId) ||
    (tanggalISO && tanggalISO !== admin.tanggalISO);
  if (berubah && fotoDipilihAdmin.length) {
    if (!confirm(`${fotoDipilihAdmin.length} foto bukti yang belum terunggah akan dibersihkan supaya tidak nyangkut ke lokasi/tanggal lain. Lanjut ganti?`)) {
      halamanAdmin();
      return;
    }
    bersihkanFotoDipilihAdmin();
  }
  if (villaId) admin.villaId = villaId;
  if (tanggalISO) admin.tanggalISO = tanggalISO;
  muatItemAdmin();
  halamanAdmin();
}
function inputVillaAdmin(villaId, tanggalISO) {
  if (!admin) mulaiAdmin();
  if ((villaId !== admin.villaId ||
      (tanggalISO && tanggalISO !== admin.tanggalISO)) &&
      fotoDipilihAdmin.length) bersihkanFotoDipilihAdmin();
  admin.villaId = villaId;
  if (tanggalISO) admin.tanggalISO = tanggalISO;
  admin.pesan = "";
  muatItemAdmin();
  if (location.hash === "#/admin") halamanAdmin();
  else location.hash = "#/admin";
}
function keLangkahAdmin(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
function judulKeteranganFoto(f, i) {
  const ket = String(f?.keterangan || "").trim();
  return ket ? `<strong>Foto ${i + 1}</strong> — ${esc(ket)}` : `<strong>Foto ${i + 1}</strong>`;
}
function kontrolEditKeteranganFoto(f, i, terkunci) {
  // Hanya admin (bukan pratinjau owner): edit keterangan foto tersimpan.
  // Dokumen yang sudah ditandatangani owner terkunci: tanpa kontrol edit.
  if (!f?.id || terkunci) return "";
  return `<div class="edit-ket-foto no-print">
    <label>Keterangan Foto ${i + 1}
      <input id="ket-foto-${esc(f.id)}" type="text" maxlength="160"
        placeholder="Mis. Cam 3 buram saat malam" value="${esc(f.keterangan || "")}"></label>
    <button class="tombol kecil" type="button"
      onclick="editKeteranganFotoAdmin('${esc(f.id)}', this)">Simpan Keterangan</button>
    <button class="tombol kecil tombol-hapus-foto" type="button"
      onclick="hapusFotoAdmin('${esc(f.id)}', ${i + 1}, this)">Hapus Foto ${i + 1}</button>
  </div>`;
}
async function editKeteranganFotoAdmin(fotoId, tombol) {
  const selesai = mulaiProses("ket-foto-" + fotoId, tombol, "Menyimpan…");
  if (!selesai) return;
  try {
    const keterangan = document.getElementById("ket-foto-" + fotoId)?.value || "";
    await api("edit-keterangan-foto", { fotoId, keterangan }, 30000);
    await muatServer();
    if (document.getElementById("langkah5") && location.hash === "#/admin") {
      admin.pesan = "Keterangan foto bukti tersimpan. Owner melihatnya di detail laporan dan lembar A4.";
      halamanAdmin();
      pesanFotoAdmin(admin.pesan, true);
    } else arahkan();
  } catch (e) {
    if (document.getElementById("fotoPesan"))
      pesanFotoAdmin("Gagal menyimpan keterangan foto: " + esc(e.message));
    else alert("Gagal menyimpan keterangan foto: " + e.message);
  } finally { selesai(); }
}
async function hapusFotoAdmin(fotoId, nomor, tombol) {
  const keterangan = document.getElementById("ket-foto-" + fotoId)?.value?.trim();
  if (!confirm(`Hapus Foto ${nomor}${keterangan ? " — " + keterangan : ""}?\n\n` +
      "Foto bukti ini akan hilang dari laporan owner dan lembar A4. " +
      "Tindakan ini tidak bisa dibatalkan (kecuali restore dari backup)."))
    return;
  const selesai = mulaiProses("hapus-foto-" + fotoId, tombol, "Menghapus…");
  if (!selesai) return;
  try {
    const hasil = await api("hapus-foto", { fotoId }, 30000);
    await muatServer();
    const pesan = `Foto ${nomor} berhasil dihapus. Sekarang ada ${hasil.jumlahFoto} foto pada laporan ini.`;
    if (document.getElementById("langkah5") && location.hash === "#/admin") {
      admin.pesan = pesan;
      halamanAdmin();
      pesanFotoAdmin(pesan, true);
    } else arahkan();
  } catch (e) {
    if (document.getElementById("fotoPesan"))
      pesanFotoAdmin("Gagal menghapus foto: " + esc(e.message));
    else alert("Gagal menghapus foto: " + e.message);
  } finally { selesai(); }
}

function kosongkanKeteranganFotoDipilih(i) {
  fotoKetDipilihAdmin[i] = "";
  const el = document.getElementById("ket-dipilih-" + i);
  if (el) { el.value = ""; el.focus(); }
}
function hapusFotoDipilihAdmin(i) {
  const f = fotoDipilihAdmin[i];
  if (!f) return;
  if (!confirm(`Hapus foto "${f.name}" dari pilihan? Foto ini tidak akan diunggah.`))
    return;
  fotoDipilihAdmin.splice(i, 1);
  fotoKetDipilihAdmin.splice(i, 1);
  sinkronPratinjauFoto();
  halamanAdmin();
}
function htmlKeteranganFotoDipilih() {
  if (!fotoDipilihAdmin.length) return "";
  const pratinjau = sinkronPratinjauFoto();
  let jumlahTersimpan = 0;
  try {
    jumlahTersimpan = laporanSudahAdaAdmin(villaAdmin(), admin.tanggalISO)?.foto?.length || 0;
  } catch { /* pratinjau tetap tampil mulai Foto 1 */ }
  return `<div class="daftar-ket-foto"><p class="pengantar"><strong>${fotoDipilihAdmin.length} foto dipilih</strong> — langsung tampil di bawah dan otomatis diunggah sekaligus. Keterangan tiap foto bisa kamu tambah/ubah sendiri sebelum diunggah, dan foto yang salah pilih bisa dihapus:</p>
    <div class="foto-grid foto-pratinjau-grid">` +
    fotoDipilihAdmin.map((f, i) => `<figure class="foto foto-pratinjau">
      <img src="${esc(pratinjau[i].url)}" alt="Pratinjau Foto ${jumlahTersimpan + i + 1} — ${esc(f.name)}"
        onerror="this.style.display='none';this.nextElementSibling.hidden=false">
      <div class="foto-pratinjau-kosong" hidden>Pratinjau tidak bisa ditampilkan browser ini, foto tetap diunggah.</div>
      <figcaption><strong>Foto ${jumlahTersimpan + i + 1}</strong>
      <span class="status-unggah-foto" id="status-unggah-foto-${i}">Siap diunggah otomatis</span></figcaption>
      <label>Keterangan Foto ${jumlahTersimpan + i + 1}
      <input id="ket-dipilih-${i}" type="text" maxlength="160" placeholder="Tulis keterangan sendiri, mis. Cam 3 buram saat malam"
        value="${esc(fotoKetDipilihAdmin[i] ?? keteranganAwalFoto(i))}"
        oninput="fotoKetDipilihAdmin[${i}]=this.value"></label>
      <p class="aksi-baris aksi-ket-foto">
        <button type="button" class="tombol kecil"
          onclick="document.getElementById('ket-dipilih-${i}')?.focus();document.getElementById('ket-dipilih-${i}')?.select()">Tambah / Edit Keterangan</button>
        <button type="button" class="tombol kecil"
          onclick="kosongkanKeteranganFotoDipilih(${i})">Hapus Keterangan</button>
        <button type="button" class="tombol kecil bahaya"
          onclick="hapusFotoDipilihAdmin(${i})">Hapus Foto Ini</button>
      </p></figure>`).join("") +
    "</div></div>";
}
function halamanAdmin() {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  if (!admin) mulaiAdmin();
  const villas = semuaVilla();
  const r = ringkasanAdmin();
  const villaDipilih = villaAdmin();
  const laporanAda = laporanSudahAdaAdmin(villaDipilih, admin.tanggalISO);
  const modeEdit = admin.modeLaporan === "edit" && !!laporanAda;
  const entriTtdAdmin = villaDipilih
    ? entriTandaTanganOwner(kunciTtdUntukVilla(villaDipilih), admin.tanggalISO)
    : null;
  const dokumenTerkunciAdmin = !!entriTtdAdmin;
  const fotoTersimpan = laporanAda?.foto || [];
  const sisaFoto = Math.max(0, FOTO_MAKS_PER_LAPORAN - fotoTersimpan.length);
  const galeriFotoAdmin = fotoTersimpan.length
    ? `<p class="pengantar"><strong>${fotoTersimpan.length} dari ${FOTO_MAKS_PER_LAPORAN} foto bukti sudah tersimpan</strong> untuk laporan ini${sisaFoto ? `, masih bisa tambah ${sisaFoto} foto lagi` : " (batas foto tercapai)"}.</p>
      <div class="foto-grid foto-grid-admin">${fotoTersimpan.map((f, i) =>
        `<figure class="foto">${tombolFotoBukti(f, i)}
         <figcaption>${judulKeteranganFoto(f, i)}</figcaption>${kontrolEditKeteranganFoto(f, i, dokumenTerkunciAdmin)}</figure>`).join("")}</div>`
    : `<p class="pengantar">Belum ada foto bukti untuk laporan ini. Bisa pilih beberapa foto sekaligus, maksimal ${FOTO_MAKS_PER_LAPORAN} foto per laporan lokasi.</p>`;
  const barisItem = daftarItemAdmin().map((it) => {
    const s = admin.item[it.kunci] || { status: "normal", catatan: "" };
    const tombol = ["normal", "perhatian", "offline"].map((st) =>
      `<button type="button" class="pilih ${st} ${s.status === st ? "aktif" : ""}"
        onclick="admin.item['${esc(it.kunci)}'].status='${st}';halamanAdmin()">${LABEL_OK[st]}</button>`).join("");
    return `<div class="item-cek">
      <div class="item-nama">${esc(it.nama)}</div>
      <div class="item-pilih">${tombol}</div>
      ${s.status !== "normal" ? `<input class="item-catatan" type="text"
        placeholder="${esc(it.petunjukCatatan || "Catatan temuan saat pengecekan di lokasi")}"
        value="${esc(s.catatan)}"
        oninput="admin.item['${esc(it.kunci)}'].catatan=this.value">` : ""}
    </div>`;
  }).join("");

  isi.innerHTML = `
    <h1 class="judul-halaman">Input Laporan Pengecekan CCTV</h1>
    <p class="pengantar">Ikuti 5 langkah dari atas ke bawah. Tombol simpan selalu
      terlihat di bawah layar, jadi tidak perlu menggulir sampai akhir.</p>
    <nav class="langkah-admin" aria-label="Langkah input laporan">
      ${[["langkah1","1. Tanggal"],["langkah2","2. Lokasi"],["langkah3","3. Hasil Cek"],["langkah4","4. Rekomendasi"],["langkah5","5. Foto"]].map(([id,teks]) =>
        `<button type="button" onclick="keLangkahAdmin('${id}')">${teks}</button>`).join("")}
    </nav>
    ${adaContoh() ? `<div class="peringatan perhatian"><div class="ikon">!</div><div>
      <h3>Belum ada data lokasi asli</h3>
      <p>Yang tampil masih data contoh. Daftarkan lokasi asli lewat
      <strong>Tambah Data Lokasi Baru</strong>; hasil pengecekan yang disimpan untuk
      lokasi asli masuk database dan hanya bisa dibuka owner lokasi itu.</p></div></div>`
    : `<div class="peringatan normal"><div class="ikon">&#10003;</div><div>
      <p>Mode admin GTG — hasil pengecekan lokasi asli tersimpan di database dan hanya tampil ke owner lokasi tersebut.</p></div></div>`}
    ${admin.pesan ? `<div class="peringatan normal"><div class="ikon">&#10003;</div><div><p>${admin.pesan}</p></div></div>` : ""}

    <section class="kartu-form">
      <h2 id="langkah1" class="judul-langkah">1. Tanggal Pengecekan di Lokasi (jadwal 16 dan 30/1)</h2>
      <div class="riwayat">${jadwalTerdekat().map((iso) =>
        `<button type="button" class="${admin.tanggalISO === iso ? "aktif" : ""}"
          onclick="gantiKonteksAdmin(null, '${iso}')">${labelTanggal(iso)}${laporanSudahAdaAdmin(villaDipilih, iso) ? " &#10003; sudah ada laporan" : ""}</button>`).join("")}</div>
      <label>Tanggal pengecekan lain <input type="date" value="${admin.tanggalISO}"
        onchange="gantiKonteksAdmin(null, this.value)"></label>

      <h2 id="langkah2" class="judul-langkah">2. Lokasi yang Dicek</h2>
      <label>Pilih lokasi yang dicek <select onchange="gantiKonteksAdmin(this.value, null)">
        ${villas.map((v) => `<option value="${v.id}" ${v.id === admin.villaId ? "selected" : ""}>${esc(v.nama)} — ${esc(v.area)}${laporanSudahAdaAdmin(v, admin.tanggalISO) ? " — \u2713 sudah ada laporan tanggal ini (edit)" : ""}</option>`).join("")}
      </select></label>
      <p class="status-laporan-tanggal"><strong>Status laporan ${labelTanggal(admin.tanggalISO)}:</strong>
        ${villas.map((v) => laporanSudahAdaAdmin(v, admin.tanggalISO)
          ? `<button type="button" class="tanda-laporan sudah" onclick="gantiKonteksAdmin('${v.id}', null)">&#10003; ${esc(v.nama)} — ${entriTandaTanganOwner(kunciTtdUntukVilla(v), admin.tanggalISO) ? "&#128274; terkunci (sudah ditandatangani owner)" : "sudah ada, edit"}</button>`
          : `<button type="button" class="tanda-laporan belum" onclick="gantiKonteksAdmin('${v.id}', null)">${esc(v.nama)} — belum ada</button>`).join(" ")}</p>
      ${modeEdit ? `<div class="peringatan perhatian tanda-dobel"><div class="ikon">!</div><div>
        <h3>Sudah ada laporan — ${esc(villaDipilih.nama)}, ${labelTanggal(admin.tanggalISO)}</h3>
        <p>Lokasi ini sudah dibuatkan laporan pada tanggal yang sama, jadi
        <strong>laporan dobel hari yang sama tidak bisa dibuat</strong>.
        Form di bawah ini <strong>mengedit laporan yang sudah ada</strong>;
        simpan untuk memperbaruinya.</p></div></div>`
      : `<div class="peringatan normal tanda-dobel"><div class="ikon">&#10003;</div><div>
        <p>Belum ada laporan <strong>${esc(villaDipilih?.nama || "")}</strong> tanggal
        <strong>${labelTanggal(admin.tanggalISO)}</strong> — form ini membuat laporan baru.</p></div></div>`}
      ${dokumenTerkunciAdmin ? `<div class="peringatan offline tanda-dobel"><div class="ikon">&#128274;</div><div>
        <h3>Dokumen Terkunci — Sudah Ditandatangani Owner</h3>
        <p>Laporan owner lokasi ini tanggal <strong>${labelTanggal(admin.tanggalISO)}</strong>
        sudah ditandatangani <strong>${esc(entriTtdAdmin.nama)}</strong> pada
        ${esc(waktuTandaTanganTampil(entriTtdAdmin.ditandatanganiPada))}, jadi
        <strong>tidak bisa diedit lagi</strong>: hasil cek, foto bukti, keterangan
        foto, dan keputusan terkunci. Perubahan dicatat pada laporan tanggal berikutnya.</p></div></div>` : ""}
      <p><a class="tombol" href="#/admin/villa/baru">+ Tambah Data Lokasi Baru (dibuat sekali)</a></p>

      <h2 id="langkah3" class="judul-langkah">3. Hasil Pengecekan di Lokasi${modeEdit ? " — Edit Laporan yang Sudah Ada" : ""} — pilih kondisi tiap item</h2>
      <p class="pengantar"><strong>OK — Normal</strong> berarti berfungsi baik.
        <strong>Perlu Perhatian</strong> berarti masih berfungsi, perlu dipantau atau
        ditindaklanjuti. <strong>Tidak OK — Bermasalah</strong> berarti tidak berfungsi
        dan perlu perbaikan. Bila tidak OK/perlu perhatian, isi catatan temuannya.</p>
      <p class="pengantar">Ringkasan hasil cek: <strong>${r.ok} item OK</strong>,
        <strong>${r.perhatian} item perlu perhatian</strong>,
        <strong>${r.tidakOk} item tidak OK</strong>.</p>
      ${barisItem}

      <h2 id="langkah4" class="judul-langkah">4. Keterangan Kunjungan &amp; Rekomendasi</h2>
      <div class="grid-form">
        <label>Jam pengecekan di lokasi <input type="text" placeholder="10.00–11.00 WITA" value="${esc(admin.jam)}"
          oninput="admin.jam=this.value"></label>
        <label>Teknisi pemeriksa <input type="text" value="${esc(admin.teknisi)}"
          oninput="admin.teknisi=this.value"></label>
        <label>Rekaman tersimpan berapa hari? <input type="number" min="0" placeholder="21"
          value="${esc(admin.simpanHari)}" oninput="admin.simpanHari=this.value"></label>
        <label>Ruang penyimpanan rekaman terpakai (%) <input type="number" min="0" max="100" placeholder="78"
          value="${esc(admin.persen)}" oninput="admin.persen=this.value"></label>
      </div>
      <label>Rekomendasi perbaikan / tindak lanjut (satu baris satu rekomendasi)
        <textarea rows="3" placeholder="Contoh: Ganti kabel/konektor kamera gudang agar gambar tampil lagi. Perkiraan biaya ditulis setelah survey."
          oninput="admin.rekomendasi=this.value">${esc(admin.rekomendasi)}</textarea>
        <small>Boleh dikosongkan: lokasi bermasalah otomatis ditulis tindak lanjutnya dari temuan kamera, lokasi normal otomatis "Tidak ada perbaikan — Dipantau saja". Jangan isi hanya "ok".</small></label>
      <label>Fokus pengecekan berikutnya <input type="text"
        placeholder="Contoh: kamera gudang + kolam. Barang dibawa: konektor dan kabel cadangan."
        value="${esc(admin.fokus)}" oninput="admin.fokus=this.value"></label>

      <div class="simpan-melayang">
        <div class="simpan-ringkas"><strong>${esc(villaDipilih?.nama || "Pilih lokasi")}</strong>
          <small>${labelTanggal(admin.tanggalISO)} &bull; ${r.ok} OK &bull; ${r.perhatian} perhatian &bull; ${r.tidakOk} tidak OK${modeEdit ? " &bull; mode edit" : ""}</small></div>
        <button class="tombol teal besar" type="button" ${dokumenTerkunciAdmin ? "disabled" : ""} onclick="simpanLaporanAdmin(this)">${dokumenTerkunciAdmin ? "&#128274; Terkunci — Sudah Ditandatangani" : modeEdit ? "Simpan Perubahan" : "Simpan Laporan"}</button>
      </div>
      <p class="catatan-kecil">${modeEdit
        ? "Satu lokasi satu tanggal hanya satu laporan: menyimpan di sini memperbarui laporan yang sudah ada, bukan membuat laporan dobel."
        : "Sesudah tersimpan, lanjutkan lokasi berikutnya yang dicek pada tanggal yang sama. Laporan ringkas semua lokasi tanggal itu tersusun otomatis."}</p>
      <h2 id="langkah5" class="judul-langkah">5. Foto Bukti Pengecekan (lokasi asli, sesudah hasil cek tersimpan)</h2>
      ${galeriFotoAdmin}
      ${!villaDipilih?.asli
        ? `<div class="peringatan perhatian"><div class="ikon">!</div><div><p>Foto bukti hanya bisa diunggah untuk <strong>lokasi asli</strong>. Daftarkan data lokasi asli dulu lewat Data Lokasi CCTV.</p></div></div>`
        : !laporanAda
        ? `<div class="peringatan perhatian"><div class="ikon">!</div><div><p>Laporan <strong>${esc(villaDipilih.nama)}</strong> tanggal <strong>${labelTanggal(admin.tanggalISO)}</strong> <strong>belum tersimpan</strong>, foto yang dipilih langsung tampil sebagai Foto 1, Foto 2, dan seterusnya. Tekan <strong>Simpan Laporan</strong> — sesudah laporan tersimpan, semua foto itu <strong>otomatis ikut terunggah sekaligus</strong>.</p></div></div>`
        : `<div class="peringatan normal"><div class="ikon">&#10003;</div><div><p>Laporan tanggal ini sudah tersimpan. Pilih 2 foto atau lebih dari HP — foto langsung tampil dan <strong>otomatis terunggah sekaligus</strong>, tidak perlu tekan tombol unggah lagi.</p></div></div>`}
      <div class="grid-form">
        <label>Jenis/keterangan awal foto bukti <select id="fotoKet" onchange="fotoKetAdmin=this.value">
          ${URUTAN_KET_FOTO.map((k) =>
            `<option ${k === fotoKetAdmin ? "selected" : ""}>${esc(k)}</option>`).join("")}
        </select></label>
        <label class="label-foto-file">Pilih foto dari HP (2 foto atau lebih, langsung terunggah)
          <input id="fotoFile" class="input-foto-file" type="file" accept="image/*,.heic,.heif" multiple
          ${dokumenTerkunciAdmin ? "disabled" : ""}
          onchange="tampilInfoFoto(this)">
          <small>Ketuk kotak di atas, pilih beberapa foto sekaligus dari galeri/kamera HP. Foto langsung tampil sebagai Foto 1, Foto 2, dan seterusnya lalu otomatis diunggah. Format JPG/PNG/WebP paling aman; foto HEIC iPhone/Samsung dicoba dikonversi otomatis.</small></label>
      </div>
      <p class="catatan-kecil" id="fotoInfo">${fotoDipilihAdmin.length
        ? `${fotoDipilihAdmin.length} foto sudah dipilih dan tampil di bawah. Bila laporan belum tersimpan, foto otomatis terunggah sesudah Simpan Laporan; bila unggah gagal, foto tetap tampil untuk dicoba lagi.`
        : `Bisa pilih lebih dari 1 foto sekaligus (maksimal ${FOTO_MAKS_PER_LAPORAN} foto per laporan lokasi). Tiap foto otomatis dikompres di HP/browser sebelum unggah (lebar maks 1600px, JPEG, target di bawah 500 KB, tetap terbaca) supaya hemat tempat penyimpanan. Hindari foto yang memuat tamu/pengunjung.`}</p>
      <div id="daftarKetFoto">${htmlKeteranganFotoDipilih()}</div>
      <div id="fotoPesan" aria-live="polite"></div>
      <p class="aksi-baris"><button class="tombol besar tombol-unggah-foto" type="button" ${sisaFoto && !dokumenTerkunciAdmin ? "" : "disabled"}
        onclick="unggahFotoAdmin(this)">${!sisaFoto ? "Batas Foto Bukti Tercapai" : fotoDipilihAdmin.length ? `Coba Unggah Lagi ${fotoDipilihAdmin.length} Foto Bukti` : "Foto Terunggah Otomatis Sesudah Dipilih"}</button></p>
      <p class="aksi-baris">
        <button class="tombol" type="button" onclick="unduhCadanganAdmin(this)">Unduh Cadangan Data Input Contoh (JSON)</button>
      </p>
    </section>`;
  document.title = "Input Laporan Pengecekan CCTV — GTG COMPUTER";
}
function kunjunganBerikutnyaISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  if (d === 16) return `${y}-${String(m).padStart(2, "0")}-30`;
  const nm = m === 12 ? 1 : m + 1, ny = m === 12 ? y + 1 : y;
  return `${ny}-${String(nm).padStart(2, "0")}-16`;
}
async function simpanLaporanAdmin(tombol) {
  const vTerkunci = villaAdmin();
  if (vTerkunci && entriTandaTanganOwner(
      kunciTtdUntukVilla(vTerkunci), admin.tanggalISO)) {
    admin.pesan = "Dokumen tanggal ini sudah ditandatangani owner dan " +
      "terkunci, jadi tidak bisa diedit lagi.";
    halamanAdmin();
    return;
  }
  const selesai = mulaiProses("simpan-laporan", tombol, "Menyimpan…");
  if (!selesai) return; // klik kedua saat menyimpan: abaikan
  try {
  const v = villaAdmin();
  if (!v || !admin.tanggalISO) return;
  const item = (kunci) => admin.item[kunci] || { status: "normal", catatan: "" };
  const kameraLap = (v.daftarKamera || []).map((nama) => {
    const s = item("kam:" + nama);
    return kamera(nama, s.status,
      s.status === "normal" ? "Gambar tampil jelas siang dan malam." : (s.catatan || LABEL_STATUS[s.status] + ", perlu ditindaklanjuti."));
  });
  const sistemLap = (kunci, nilaiOk) => {
    const s = item(kunci);
    const def = ITEM_SISTEM.find((i) => i.kunci === kunci);
    return sistem(s.status, s.status === "normal" ? nilaiOk : LABEL_OK[s.status],
      s.status === "normal" ? (def?.keteranganOk || "Tidak ada masalah.")
        : (s.catatan || "Perlu ditindaklanjuti pada kunjungan berikutnya."));
  };
  const hari = admin.simpanHari ? `± ${admin.simpanHari} hari` : "—";
  const lap = {
    villaId: v.id, tanggalISO: admin.tanggalISO, tanggal: labelTanggal(admin.tanggalISO),
    jam: admin.jam || "—", teknisi: admin.teknisi || "Diyan Santoso",
    kunjunganBerikutnya: tanggalBerikutnya(admin.tanggalISO),
    ringkasan: "", kamera: kameraLap,
    rekaman: sistemLap("rekaman", "Bisa diputar ulang"),
    penyimpanan: { ...sistemLap("penyimpanan", hari), nilai: hari,
      persen: Math.min(100, Math.max(0, Number(admin.persen) || 0)) },
    lihatHp: sistemLap("lihatHp", "Bisa dipantau dari HP"),
    alatPerekam: sistemLap("alatPerekam", "Berfungsi normal"),
    rekomendasi: admin.rekomendasi.split("\n").map((t) => t.trim()).filter(Boolean)
      .map((teks) => ({ teks, kapan: "Kunjungan berikutnya", kelas: "perhatian" })),
    fokusBerikutnya: admin.fokus || "Pengecekan rutin semua kamera, rekaman, dan pantauan dari HP.",
    kesimpulan: "",
  };
  // Simpan rekomendasi yang sudah disesuaikan status: kosong/"ok" di
  // lokasi bermasalah jadi tindak lanjut otomatis dari temuan, di
  // lokasi normal jadi kalimat standar "Dipantau saja".
  lap.rekomendasi = rekomendasiTampil(lap);
  const st = statusKeseluruhan(lap), t = temuan(lap), h = hitung(lap);
  lap.ringkasan = st === "normal"
    ? "Semua kamera tampil jelas dan ikut terekam. Rekaman bisa diputar ulang dan CCTV bisa dipantau dari HP owner."
    : `${h.normal} dari ${h.total} kamera berfungsi normal. Temuan: ${t.join(" ")}`;
  lap.kesimpulan = st === "normal"
    ? "Normal. Semua kamera berfungsi, hasil rekaman bisa diputar ulang, dan pantauan dari HP owner tidak ada masalah."
    : `${LABEL_STATUS[st]}. ${t.join(" ")} Detail dan rekomendasi ada di laporan ini.`;

  let laporanAsliTersimpan = false;
  if (v.asli) {
    // Lokasi asli -> database lewat API server.
    try {
      const hasilSimpan = await api("simpan-laporan", { laporan: {
        ...lap, mode: admin.modeLaporan,
        kunjunganBerikutnyaISO: kunjunganBerikutnyaISO(lap.tanggalISO) } });
      await muatServer();
      laporanAsliTersimpan = true;
      admin.modeLaporan = "edit"; // laporan tanggal ini sekarang sudah ada
      admin.pesan = `${hasilSimpan.mode === "edit" ? "Perubahan laporan" : "Hasil pengecekan"} ${esc(v.nama)} tanggal ${esc(lap.tanggal)} tersimpan di database. ` +
        `<a href="#/tanggal/${lap.tanggalISO}">Lihat laporan ringkas semua lokasi tanggal ini</a>, ` +
        `<a href="#/lihat-owner/${v.id}">pratinjau tampilan owner</a>, atau lanjutkan lokasi berikutnya di atas.`;
    } catch (e) {
      admin.pesan = "Gagal menyimpan hasil pengecekan ke database: " + esc(e.message);
      if (/sudah ada laporan/i.test(e.message)) {
        // Server menolak laporan dobel: muat laporan yang ada untuk diedit.
        await muatServer().catch(() => {});
        muatItemAdmin();
      }
    }
  } else {
    const data = bacaAdmin();
    const i = data.laporan.findIndex((l) => l.villaId === v.id && l.tanggalISO === lap.tanggalISO);
    const contohAda = i >= 0 || !!laporanSudahAdaAdmin(v, lap.tanggalISO);
    if (admin.modeLaporan !== "edit" && contohAda) {
      // Anti-dobel data contoh: jangan buat laporan kedua hari yang sama.
      admin.pesan = `Sudah ada laporan ${esc(v.nama)} tanggal ${esc(lap.tanggal)}. ` +
        "Laporan dobel hari yang sama tidak bisa dibuat; form ini sekarang mengedit laporan yang sudah ada.";
      muatItemAdmin();
    } else {
      if (i >= 0) data.laporan[i] = lap; else data.laporan.push(lap);
      simpanAdmin(data);
      admin.modeLaporan = "edit";
      admin.pesan = `${contohAda ? "Perubahan laporan contoh" : "Hasil pengecekan contoh"} ${esc(v.nama)} tanggal ${esc(lap.tanggal)} tersimpan di browser ini. ` +
      `<a href="#/tanggal/${lap.tanggalISO}">Lihat laporan ringkas semua lokasi tanggal ini</a>, ` +
        `<a href="#/lihat-owner/${v.id}">pratinjau tampilan owner</a>, atau lanjutkan lokasi berikutnya di atas.`;
    }
  }
  halamanAdmin();
  if (laporanAsliTersimpan && fotoDipilihAdmin.length) {
    // Foto dipilih sebelum laporan tersimpan: sekarang langsung
    // diunggah otomatis sekaligus, tetap di langkah 5.
    document.getElementById("langkah5")?.scrollIntoView({ behavior: "smooth", block: "start" });
    await unggahFotoAdmin(document.querySelector(".tombol-unggah-foto"));
  } else {
    window.scrollTo(0, 0);
  }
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
function mimeFotoDariFile(file) {
  // Sebagian HP memberi type kosong / HEIC: kenali dari akhiran nama juga.
  const tipe = String(file?.type || "").toLowerCase();
  if (tipe.startsWith("image/")) return tipe;
  const akhiran = String(file?.name || "").toLowerCase().match(/\.(jpe?g|png|webp|heic|heif)$/)?.[1];
  return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
    webp: "image/webp", heic: "image/heic", heif: "image/heif" }[akhiran] || "";
}

function tampilNotice(judul, teks, berhasil = true) {
  document.getElementById("noticeGtg")?.remove();
  const el = document.createElement("div");
  el.id = "noticeGtg";
  el.className = "notice-gtg " + (berhasil ? "berhasil" : "gagal");
  el.setAttribute("role", "status");
  el.innerHTML = `<span class="notice-ikon">${berhasil ? "✓" : "!"}</span>
    <span><strong>${esc(judul)}</strong><small>${esc(teks)}</small></span>
    <button type="button" aria-label="Tutup pemberitahuan"
      onclick="document.getElementById('noticeGtg')?.remove()">×</button>`;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add("tampil"), 30);
  setTimeout(() => {
    el.classList.remove("tampil");
    setTimeout(() => el.remove(), 350);
  }, 6000);
}
function pesanFotoAdmin(teks, berhasil) {
  // Pesan unggah tampil DI langkah 5 (tempat admin berada di HP),
  // bukan hanya di atas halaman yang tidak terlihat dari bawah.
  const kotak = document.getElementById("fotoPesan");
  if (kotak) kotak.innerHTML =
    `<div class="peringatan ${berhasil ? "normal" : "perhatian"}"><div class="ikon">${berhasil ? "&#10003;" : "!"}</div><div><p>${teks}</p></div></div>`;
  document.getElementById("langkah5")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
function tampilInfoFoto(input) {
  const info = document.getElementById("fotoInfo");
  const dipilih = [...(input.files || [])];
  if (!dipilih.length) {
    if (info && !fotoDipilihAdmin.length)
      info.textContent = "Belum ada foto dipilih. Ketuk kotak Pilih foto dari HP di atas.";
    return;
  }
  // Pilihan baru ditambahkan ke foto yang masih menunggu/gagal,
  // foto yang sama tidak ditampilkan dobel.
  const kunciFile = (f) => `${f.name}|${f.size}|${f.lastModified || 0}`;
  const sudahDipilih = new Set(fotoDipilihAdmin.map(kunciFile));
  const baru = dipilih.filter((f) => !sudahDipilih.has(kunciFile(f)));
  const awalBaru = fotoDipilihAdmin.length;
  fotoDipilihAdmin = [...fotoDipilihAdmin, ...baru];
  fotoKetDipilihAdmin = [...fotoKetDipilihAdmin,
    ...baru.map((_, i) => keteranganAwalFoto(awalBaru + i))];
  sinkronPratinjauFoto();
  const wadahKet = document.getElementById("daftarKetFoto");
  if (wadahKet) wadahKet.innerHTML = htmlKeteranganFotoDipilih();
  const daftar = fotoDipilihAdmin;
  const total = daftar.reduce((n, f) => n + f.size, 0);
  const bukanFoto = daftar.filter((f) => !mimeFotoDariFile(f));
  const terlaluBesar = daftar.filter((f) => f.size > 25 * 1024 * 1024);
  const v = villaAdmin();
  const laporanAda = v?.asli ? laporanSudahAdaAdmin(v, admin.tanggalISO) : null;
  if (info) info.textContent =
    `${daftar.length} foto tampil di bawah (${formatUkuran(total)}). ` +
    (bukanFoto.length ? `${bukanFoto.length} file bukan foto (pakai JPG/PNG/WebP). ` : "") +
    (terlaluBesar.length ? `${terlaluBesar.length} foto di atas 25 MB, perkecil dulu. ` : "") +
    (laporanAda
      ? "Foto sedang diunggah otomatis sekaligus; tiap foto dikompres di HP/browser sebelum unggah."
      : v?.asli
        ? "Tekan Simpan Laporan: sesudah laporan tersimpan, semua foto ini otomatis terunggah sekaligus."
        : "Foto bukti hanya untuk lokasi asli.") +
    ` Maksimal ${FOTO_MAKS_PER_LAPORAN} foto per laporan lokasi.`;
  const tombol = document.querySelector(".tombol-unggah-foto");
  if (tombol && !tombol.disabled)
    tombol.textContent = `Coba Unggah Lagi ${daftar.length} Foto Bukti`;
  // Inti permintaan: begitu foto dipilih dan laporan sudah tersimpan,
  // langsung unggah semuanya sekaligus tanpa tombol terpisah.
  if (laporanAda) unggahFotoAdmin(tombol);
}
async function bacaGambar(file) {
  // createImageBitmap menghormati orientasi foto HP (EXIF).
  if (window.createImageBitmap) {
    // Foto HP besar (48MP) bisa membuat browser HP kehabisan memori
    // saat didekode penuh: untuk file besar minta hasil maks 1600px.
    if (file.size > 2 * 1024 * 1024) {
      try {
        const bmp = await createImageBitmap(file,
          { imageOrientation: "from-image", resizeWidth: FOTO_LEBAR_MAKS, resizeQuality: "high" });
        return { sumber: bmp, lebar: bmp.width, tinggi: bmp.height,
          tutup: () => bmp.close?.() };
      } catch { /* coba cara biasa di bawah */ }
    }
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
    const mime = mimeFotoDariFile(file);
    // JPG/PNG/WebP yang tidak bisa didekode tapi muat batas kirim
    // server (base64) tetap bisa diunggah apa adanya.
    if (["image/jpeg", "image/png", "image/webp"].includes(mime) &&
        file.size <= 3 * 1024 * 1024)
      return { blob: file, mime, dikompres: false };
    if (mime === "image/heic" || mime === "image/heif")
      throw new Error("foto HEIC ini tidak bisa dibaca browser HP ini. " +
        "Ubah pengaturan kamera HP ke format JPG (iPhone: Pengaturan > Kamera > Format > Paling Kompatibel), " +
        "atau buka foto lalu screenshot/simpan sebagai JPG, kemudian unggah lagi.");
    throw new Error("format foto ini tidak bisa dibaca browser untuk " +
      "dikompres. Simpan/ekspor dulu sebagai JPG, lalu unggah lagi.");
  }
  try {
    if (mimeFotoDariFile(file) === "image/jpeg" && file.size <= FOTO_TARGET_BYTE &&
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
    // Canvas HP kadang gagal di ukuran besar: coba lebar lebih kecil.
    let blob;
    try { blob = await buatJpeg(lebarAwal, 0.8); }
    catch { blob = await buatJpeg(Math.min(lebarAwal, 1024), 0.7); }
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
    if (blob.size >= file.size && file.size <= FOTO_TARGET_BYTE &&
        ["image/jpeg", "image/png", "image/webp"].includes(mimeFotoDariFile(file)))
      return { blob: file, mime: mimeFotoDariFile(file), dikompres: false };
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
    const daftarFile = [...fotoDipilihAdmin];
    if (!v?.asli) { pesanFotoAdmin("Foto bukti pengecekan hanya untuk <strong>lokasi asli</strong>. Daftarkan data lokasi asli dulu lewat menu Data Lokasi CCTV."); return; }
    if (!daftarFile.length) { pesanFotoAdmin("Belum ada foto dipilih. Ketuk kotak <strong>Pilih foto dari HP</strong> di atas, pilih fotonya (boleh lebih dari 1), lalu tekan Unggah."); return; }
    const laporanAda = laporanSudahAdaAdmin(v, admin.tanggalISO);
    if (!laporanAda) {
      pesanFotoAdmin(`Laporan <strong>${esc(v.nama)}</strong> tanggal <strong>${labelTanggal(admin.tanggalISO)}</strong> belum tersimpan. ` +
        `${daftarFile.length} foto yang tampil di bawah <strong>tidak hilang</strong>: tekan tombol <strong>Simpan Laporan</strong> di bar bawah layar, ` +
        "sesudah itu semua foto otomatis terunggah sekaligus.");
      return;
    }
    const sudahAda = laporanAda.foto?.length || 0;
    const sisa = FOTO_MAKS_PER_LAPORAN - sudahAda;
    if (sisa <= 0) {
      pesanFotoAdmin(`Foto bukti laporan ini sudah ${sudahAda} foto (batas maksimal ${FOTO_MAKS_PER_LAPORAN} foto per laporan lokasi).`);
      return;
    }
    if (daftarFile.length > sisa) {
      pesanFotoAdmin(`Terlalu banyak foto dipilih: laporan ini sudah punya ${sudahAda} foto, ` +
        `maksimal ${FOTO_MAKS_PER_LAPORAN} foto per laporan lokasi, jadi pilih paling banyak ${sisa} foto lagi.`);
      return;
    }
    const keteranganAwal = document.getElementById("fotoKet")?.value || fotoKetAdmin;
    let terunggah = 0, duplikat = 0, totalAsli = 0, totalKompres = 0;
    const gagal = []; const fileGagal = []; const ketGagal = [];
    // Unggah satu per satu: tiap foto dikompres dulu, urutan foto
    // mengikuti urutan pilihan, dan satu foto gagal tidak membatalkan
    // foto lain yang berhasil.
    for (let i = 0; i < daftarFile.length; i++) {
      const file = daftarFile[i];
      if (tombol) tombol.textContent =
        `Mengunggah foto ${i + 1} dari ${daftarFile.length}…`;
      const statusFoto = document.getElementById("status-unggah-foto-" + i);
      if (statusFoto) statusFoto.textContent = "Sedang diunggah…";
      try {
        if (!mimeFotoDariFile(file))
          throw new Error("file yang dipilih bukan foto (pakai JPG/PNG/WebP)");
        if (file.size > 25 * 1024 * 1024)
          throw new Error("foto asli terlalu besar, maksimal 25 MB sebelum dikompres");
        const hasilKompres = await kompresFoto(file);
        const dataBase64 = await new Promise((berhasil, gagalBaca) => {
          const r = new FileReader();
          r.onload = () => berhasil(String(r.result).split(",")[1]);
          r.onerror = gagalBaca;
          r.readAsDataURL(hasilKompres.blob);
        });
        const keterangan = String(fotoKetDipilihAdmin[i] ?? keteranganAwal).trim() || keteranganAwal;
        const hasil = await api("unggah-foto", { villaId: v.id,
          tanggalISO: admin.tanggalISO, keterangan, dataBase64,
          mime: hasilKompres.mime }, 90000);
        totalAsli += file.size;
        totalKompres += hasilKompres.blob.size;
        if (hasil.sudahAda) duplikat += 1; else terunggah += 1;
        if (statusFoto) statusFoto.textContent = hasil.sudahAda
          ? "Sudah tersimpan sebelumnya" : "Tersimpan ✓";
      } catch (e) {
        gagal.push(`${esc(file.name)}: ${esc(e.message)}`); fileGagal.push(file); ketGagal.push(fotoKetDipilihAdmin[i] ?? keteranganAwal);
        if (statusFoto) statusFoto.textContent = "Gagal diunggah — tetap tampil untuk dicoba lagi";
      }
    }
    await muatServer().catch(() => {});
    const totalSekarang = laporanSudahAdaAdmin(villaAdmin(), admin.tanggalISO)?.foto?.length;
    const bagian = [];
    if (terunggah) bagian.push(`${terunggah} foto bukti terunggah ke penyimpanan privat`);
    if (duplikat) bagian.push(`${duplikat} foto yang sama sudah tersimpan sebelumnya, tidak digandakan`);
    if (totalSekarang !== undefined)
      bagian.push(`sekarang ada ${totalSekarang} dari ${FOTO_MAKS_PER_LAPORAN} foto pada laporan ini`);
    if (terunggah || duplikat)
      bagian.push(`ukuran ${formatUkuran(totalAsli)} → ${formatUkuran(totalKompres)} sesudah kompresi di browser`);
    // Foto yang gagal tetap dipilih supaya bisa dicoba lagi tanpa memilih ulang.
    fotoDipilihAdmin = fileGagal; fotoKetDipilihAdmin = ketGagal;
    sinkronPratinjauFoto();
    const sesiHabis = gagal.some((g) => /admin|masuk|sesi|401/i.test(g));
    admin.pesan = (bagian.length ? bagian.join("; ") + ". " : "") +
      (gagal.length ? `Gagal: ${gagal.join("; ")}.` +
        (sesiHabis ? " Sesi admin mungkin habis: buka /admin, masuk lagi dengan kode admin, lalu unggah ulang." : "") :
        "Owner lokasi ini bisa melihat semua foto di detail hasil pengecekan.");
    halamanAdmin();
    // Tetap di langkah 5 supaya hasil/gagalnya langsung terlihat di HP.
    pesanFotoAdmin(admin.pesan, !gagal.length);
    if (terunggah || duplikat)
      tampilNotice("Upload foto berhasil",
        `${terunggah + duplikat} foto tersimpan untuk ${v.nama}, ${labelTanggal(admin.tanggalISO)}.` +
        (gagal.length ? ` ${gagal.length} foto gagal, tetap tampil untuk dicoba lagi.` : ""),
        !gagal.length);
    else if (gagal.length)
      tampilNotice("Upload foto gagal",
        `${gagal.length} foto belum terunggah. Periksa pesan di langkah foto, lalu coba lagi.`,
        false);
  } finally { selesai(); }
}
async function kirimKeputusan(cekId, keputusan, tombol) {
  const selesai = mulaiProses("keputusan-" + cekId, tombol, "Menyimpan…");
  if (!selesai) return; // Setuju/Ditunda diklik dua kali: abaikan
  try { await api("keputusan", { cekId, keputusan }); await muatServer(); arahkan(); }
  catch (e) { alert("Gagal menyimpan keputusan owner: " + e.message); }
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

/* ---------- Admin: data lokasi (tambah / edit / hapus) ---------- */
let kunciSimpanVilla = "";
function buatKunciSimpanVilla() {
  kunciSimpanVilla = window.crypto?.randomUUID
    ? crypto.randomUUID()
    : Date.now() + "-" + Math.random().toString(36).slice(2);
}
// villaEdit = null -> form tambah baru; terisi -> form edit lokasi itu.
function formVilla(villaEdit) {
  const v = villaEdit || {};
  const jumlah = v.jumlahKamera || (v.daftarKamera || []).length || 8;
  return `
    <h1 class="judul-halaman">${villaEdit ? "Edit Data Lokasi yang Dipantau" : "Tambah Data Lokasi (dibuat sekali)"}</h1>
    <p class="pengantar">${villaEdit
      ? `Ubah data lokasi <strong>${esc(v.nama)}</strong> lalu simpan. Riwayat hasil pengecekan lokasi ini tidak berubah. Owner dipilih dari Data Owner; semua lokasi owner itu memakai satu kode akses yang sama.`
      : `Daftarkan lokasi CCTV (rumah, toko, kantor, gudang, atau lokasi lain), sistem CCTV yang terpasang, dan daftar kameranya sekali saja.
      Sesudah itu, tiap tanggal 16 dan 30/1 tinggal pilih lokasi ini saat mengisi
      hasil pengecekan.`}</p>
    <section class="kartu-form">
      <label>Nama lokasi CCTV yang dipantau (rumah/toko/kantor/gudang) <input id="vNama" type="text" placeholder="Contoh: Rumah Budi / Toko Berkah / Kantor Melati"
        value="${esc(v.nama || "")}"></label>
      <label>Area / alamat lokasi <input id="vArea" type="text" placeholder="Contoh: Canggu, Bali"
        value="${esc(v.area || "")}"></label>
      <label>Owner pemilik CCTV (pilih dari Data Owner)
        <select id="vOwner">${dataOwnerServer.length
          ? dataOwnerServer.map((o) => `<option value="${esc(o.ownerKey)}"
              ${o.nama === v.owner ? "selected" : ""}>${esc(o.nama)}${o.jumlahLokasi ? ` (${o.jumlahLokasi} lokasi)` : " (belum ada lokasi)"}</option>`).join("")
          : `<option value="">Belum ada owner — buat dulu di Data Owner</option>`}
        </select>
        <small>Owner dan kodenya dibuat dulu di <a href="#/admin/owner">menu Data Owner</a>,
        lalu lokasi ini memilih owner-nya. Kamera mengikuti lokasi, dan satu kode
        owner membuka semua lokasi milik owner itu.</small></label>
      <h2>Detail Alat CCTV di Lokasi</h2>
      <div class="grid-form">
        <label>Perangkat / alat perekam terpasang
          <input id="vPerangkat" type="text" maxlength="160"
            placeholder="Contoh: DVR Dahua 4 Channel / Ezviz H3C / NVR Hikvision 8 Channel"
            value="${esc(v.detailAlat?.perangkat || "")}">
          <small>Tampil ke owner di detail laporan.</small></label>
        <label>Media penyimpanan rekaman
          <input id="vPenyimpanan" type="text" maxlength="160"
            placeholder="Contoh: HDD 1 TB / MicroSD 64 GB / Cloud"
            value="${esc(v.detailAlat?.penyimpanan || "")}">
          <small>Tampil ke owner di detail laporan.</small></label>
        <label>Aplikasi / nama akun (admin saja)
          <input id="vAplikasiAkun" type="text" maxlength="200"
            placeholder="Contoh: Aplikasi Ezviz, akun atas nama owner"
            value="${esc(v.detailAlat?.aplikasiAkun || "")}">
          <small>Hanya admin yang melihat. Jangan isi password di sini; password masuk field Catatan Rahasia Admin di bawah.</small></label>
      </div>
      <label>Catatan untuk owner (tampil di laporan owner)
        <textarea id="vCatatanOwner" rows="2" maxlength="2000"
          placeholder="Contoh: Rekaman tersimpan sekitar 14 hari, aplikasi di HP owner sudah terhubung.">${esc(v.detailAlat?.catatanOwner || "")}</textarea></label>
      <label>Catatan admin / note teknisi (tidak tampil ke owner)
        <textarea id="vCatatanAdmin" rows="3" maxlength="2000"
          placeholder="Contoh: Kabel Cam 3 lewat plafon, adaptor cadangan di gudang, kunjungan berikutnya bawa konektor BNC.">${esc(v.detailAlat?.catatanAdmin || "")}</textarea>
        <small>Note pribadi teknisi untuk lokasi ini. Jangan isi password di sini; password masuk field Catatan Rahasia Admin di bawah.</small></label>
      <div class="catatan-rahasia-box">
        <strong>Catatan Rahasia Admin</strong>
        <span id="vStatusRahasia" class="status-rahasia ${v.punyaCatatanRahasia ? "ada" : "kosong"}">${v.punyaCatatanRahasia
          ? "● ADA DATA TERSIMPAN — klik Lihat untuk membuka"
          : "○ BELUM ADA DATA — isi lalu Simpan Catatan"}</span>
        <small>Hanya admin yang bisa melihat, tersimpan terenkripsi di server,
          tidak pernah tampil ke owner/laporan. Field kosong di bawah bukan
          berarti data hilang; isi sengaja disembunyikan sampai Lihat ditekan.</small>
        <label>User / Email
          <span class="field-copy">
            <button type="button" class="tombol-copy" title="Copy User / Email"
              aria-label="Copy User / Email" onclick="copyFieldRahasia('vRahasiaUser', this)">⧉</button>
            <input id="vRahasiaUser" type="text" maxlength="300" autocomplete="off"
              spellcheck="false" placeholder="Contoh: admin / email akun Ezviz">
          </span></label>
        <label>Password
          <span class="field-copy">
            <button type="button" class="tombol-copy" title="Copy Password"
              aria-label="Copy Password" onclick="copyFieldRahasia('vRahasiaPass', this)">⧉</button>
            <input id="vRahasiaPass" type="password" maxlength="300" autocomplete="off"
              spellcheck="false" placeholder="Password akun / DVR">
            <button type="button" class="tombol kecil"
              onclick="lihatPasswordRahasia(this)">Lihat</button>
          </span></label>
        <label>Keterangan
          <span class="field-copy">
            <button type="button" class="tombol-copy" title="Copy Keterangan"
              aria-label="Copy Keterangan" onclick="copyFieldRahasia('vRahasiaKet', this)">⧉</button>
            <textarea id="vRahasiaKet" rows="3" maxlength="2000" autocomplete="off"
              placeholder="Contoh: Akun Ezviz owner / DVR ruang server&#10;Baris berikutnya boleh ditambah ke bawah."></textarea>
          </span></label>
        <div class="foto-admin-box">
          <strong>Foto Admin (di bawah Keterangan)</strong>
          <small>Foto khusus admin untuk lokasi ini, beberapa foto, maksimal 12.
            Tidak tampil ke owner/laporan.</small>
          ${villaEdit ? `<div id="galeriFotoAdminForm" class="galeri-foto-admin">
              <p class="catatan-kecil">Memuat foto admin…</p></div>
            <label class="tombol kecil utama unggah-foto-admin">+ Tambah Foto Admin
              <input type="file" accept="image/*" multiple hidden
                onchange="unggahFotoAdminLokasi('${villaEdit.id}', this, 'galeriFotoAdminForm', 'pesanFotoAdminForm')"></label>
            <p id="pesanFotoAdminForm" class="catatan-kecil" role="status"></p>`
          : `<p class="catatan-kecil">Simpan Data Lokasi dulu, sesudah itu foto admin bisa ditambahkan di sini.</p>`}
        </div>
        <p class="aksi-baris aksi-rahasia">
          ${villaEdit ? `<button type="button" class="tombol kecil"
            onclick="lihatCatatanRahasia('${villaEdit.id}', this)">Lihat</button>
          <button type="button" class="tombol kecil"
            onclick="sembunyikanCatatanRahasia(this)">Sembunyikan</button>
          <button type="button" class="tombol kecil utama"
            onclick="simpanCatatanRahasiaSaja('${villaEdit.id}', this)">Simpan Catatan</button>
          <button type="button" class="tombol kecil"
            onclick="hapusCatatanRahasiaForm(this)">Hapus Catatan</button>` :
          `<small>Catatan ini ikut tersimpan saat Simpan Data Lokasi ditekan.</small>`}
          <span id="vPesanRahasia" class="catatan-kecil" role="status"></span>
        </p>
      </div>
      <h2>Jenis Sistem CCTV yang Terpasang di Lokasi</h2>
      <p class="pengantar">Nama dan keterangan ketiga jenis ini bisa diubah sendiri:
        <a href="#/admin/kategori-cctv">Atur Jenis Sistem CCTV</a>. Nama baru tampil
        sama di admin, owner, dan laporan.</p>
      <div class="kategori-grid" role="radiogroup" aria-label="Jenis sistem CCTV yang terpasang">
        ${KATEGORI_KAMERA.map((k, i) => `<label class="kategori-pilih">
          <input type="radio" name="vKategori" value="${k.nilai}"
            ${(v.kategoriKamera ? v.kategoriKamera === k.nilai : i === 0) ? "checked" : ""}>
          <span><strong>${esc(k.nama)}</strong>
          <small>Kabel yang dipakai: ${esc(k.kabel)}<br>Media/alat perekam: ${esc(k.perekam)}<br>Umumnya dipakai di: ${esc(k.target)}</small></span>
        </label>`).join("")}
      </div>
      <label>Jumlah kamera terpasang di lokasi
        <input id="vJumlah" type="number" min="1" max="64" step="1" value="${jumlah}"
          oninput="gambarNamaKamera()"></label>
      <p class="pengantar">Nama/lokasi tiap kamera terisi otomatis <strong>Cam 1, Cam 2,
        dan seterusnya</strong>. Ganti dengan posisi kamera bila tahu, misalnya
        Gerbang depan, Parkir, atau Kolam renang, supaya owner mudah mengenali kameranya.</p>
      <div id="vNamaKamera" class="grid-form"></div>
      <p class="aksi-baris"><button class="tombol utama besar" type="button"
        onclick="simpanVilla('${villaEdit ? villaEdit.id : ""}', this)">${villaEdit ? "Simpan Perubahan Data Lokasi" : "Simpan Data Lokasi Baru"}</button>
      <a class="tombol" href="#/admin/villa">&larr; Daftar Lokasi</a>
      <a class="tombol" href="#/admin">Input Pengecekan</a></p>
      <p id="vPesan" class="catatan-kecil"></p>
    </section>`;
}
/* Daftar lokasi admin tampil DULU (list rapi), form tambah lokasi
   dibuka lewat tombol + Tambah Lokasi (#/admin/villa/baru).
   Tampilan list bisa diganti: kartu / daftar / tabel, pilihan
   tersimpan di browser admin. */
let tampilanVillaAdmin = (() => {
  try {
    const t = localStorage.getItem("laporanGtgTampilanVillaAdmin");
    return ["kartu", "daftar", "tabel"].includes(t) ? t : "kartu";
  } catch { return "kartu"; }
})();
let cariVillaAdmin = "";
let pesanDaftarVilla = ""; // pesan sesudah simpan/hapus lokasi, tampil di atas list

function villaAdminTampil() {
  const q = cariVillaAdmin.trim().toLowerCase();
  return semuaVilla()
    .filter((v) => !q || [v.nama, v.area, v.owner, labelSistem(v)]
      .join(" ").toLowerCase().includes(q))
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
}
function statusTerakhirVilla(v) {
  const lap = v.laporan[0];
  if (!lap) return `<span class="pil perhatian">Belum ada laporan</span>`;
  return pilStatus(statusKeseluruhan(lap)) +
    ` <span class="cek-terakhir">cek terakhir ${labelTanggal(lap.tanggalISO)}</span>`;
}
function aksiVillaAdmin(v) {
  if (!v.asli) return `<p class="aksi-baris aksi-villa">
      <a class="tombol kecil" href="#/lihat-owner/${v.id}">Pratinjau Owner</a></p>
    <p class="catatan-kecil">Data contoh tidak bisa diedit/dihapus.
      Daftarkan lokasi asli lewat tombol + Tambah Lokasi.</p>`;
  return `<p class="aksi-baris aksi-villa">
      <button class="tombol kecil" type="button"
        onclick="lihatDataLokasiAdmin('${v.id}', this)">Lihat</button>
      <a class="tombol kecil" href="#/admin/villa/${v.id}">Edit</a>
      <button class="tombol kecil" type="button"
        onclick="tampilKodeOwner('${esc(dataOwnerServer.find((o) => o.nama === v.owner)?.id || "")}', this, 'kode-${v.id}')">Kode Owner</button>
      <a class="tombol kecil" href="#/lihat-owner/${v.id}">Pratinjau Owner</a>
      <button class="tombol kecil bahaya" type="button"
        onclick="bukaHapusVilla('${v.id}')">Hapus</button></p>
    <p class="catatan-kecil kode-owner-hasil" id="kode-${v.id}"></p>
    <div id="hapus-${v.id}"></div>`;
}

/* Lihat Data Lokasi (admin, hanya baca): info lokasi + Catatan
   Rahasia Admin dengan tombol copy per field, tanpa mode edit. */
async function lihatDataLokasiAdmin(villaId, tombol) {
  const v = semuaVilla().find((x) => x.id === villaId);
  if (!v) return;
  const selesai = mulaiProses("lihat-lokasi-" + villaId, tombol, "Membuka…");
  if (!selesai) return;
  let data = { user: "", pass: "", keterangan: "" }, ada = false, gagal = "";
  try {
    const hasil = await api("ambil-catatan-rahasia", { villaId });
    ada = !!hasil.ada;
    data = parseCatatanRahasia(hasil.isi || "");
  } catch (e) { gagal = e.message; }
  finally { selesai(); }
  document.getElementById("modalLihatLokasi")?.remove();
  const baris = (label, id, nilai, tipe) => `
    <label>${label}<span class="field-copy">
      <button type="button" class="tombol-copy" title="Copy ${label}"
        aria-label="Copy ${label}" onclick="copyFieldRahasia('${id}', this)">⧉</button>
      <input id="${id}" type="${tipe}" readonly value="${esc(nilai)}"
        placeholder="Belum diisi">
      ${tipe === "password" ? `<button type="button" class="tombol kecil"
        onclick="lihatPasswordRahasia(this)">Lihat</button>` : ""}
    </span></label>`;
  const modal = document.createElement("div");
  modal.id = "modalLihatLokasi";
  modal.className = "modal-lihat-lokasi";
  modal.innerHTML = `<div class="modal-lihat-kartu" role="dialog" aria-modal="true">
    <div class="modal-lihat-kepala"><strong>${esc(v.nama)}</strong>
      <button type="button" class="tombol kecil"
        onclick="document.getElementById('modalLihatLokasi').remove()">Tutup</button></div>
    <p class="catatan-kecil">${esc(v.area || "")} · Owner: ${esc(v.owner || "-")} ·
      ${esc(labelSistem(v) || "")}</p>
    <span class="status-rahasia ${ada ? "ada" : "kosong"}">${gagal
      ? "Gagal membuka catatan: " + esc(gagal)
      : ada ? "● ADA DATA TERSIMPAN" : "○ BELUM ADA DATA"}</span>
    ${baris("User / Email", "lihatRahasiaUser", data.user, "text")}
    ${baris("Password", "lihatRahasiaPass", data.pass, "password")}
    <label>Keterangan<span class="field-copy">
      <button type="button" class="tombol-copy" title="Copy Keterangan"
        aria-label="Copy Keterangan" onclick="copyFieldRahasia('lihatRahasiaKet', this)">⧉</button>
      <textarea id="lihatRahasiaKet" rows="4" readonly
        placeholder="Belum diisi">${esc(data.keterangan)}</textarea>
    </span></label>
    <p id="vPesanRahasia" class="catatan-kecil" role="status"></p>
    <div class="foto-admin-box">
      <strong>Foto Admin</strong>
      <small>Foto khusus admin untuk lokasi ini, tidak tampil ke owner/laporan.
        Bisa beberapa foto, maksimal 12.</small>
      <div id="galeriFotoAdmin" class="galeri-foto-admin">
        <p class="catatan-kecil">Memuat foto admin…</p></div>
      <label class="tombol kecil utama unggah-foto-admin">+ Tambah Foto Admin
        <input type="file" accept="image/*" multiple hidden
          onchange="unggahFotoAdminLokasi('${v.id}', this)"></label>
      <p id="pesanFotoAdmin" class="catatan-kecil" role="status"></p>
    </div>
    <p class="catatan-kecil">Catatan di atas hanya untuk dilihat dan disalin.
      Untuk mengubahnya, gunakan tombol Edit.</p>
  </div>`;
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  document.body.appendChild(modal);
  muatFotoAdmin(villaId);
}
async function muatFotoAdmin(villaId, wadahId = "galeriFotoAdmin", pesanId = "pesanFotoAdmin") {
  const wadah = document.getElementById(wadahId);
  if (!wadah) return;
  try {
    const hasil = await api("ambil-foto-admin", { villaId });
    wadah.innerHTML = hasil.foto.length ? hasil.foto.map((f) => `
      <figure class="foto-admin-item">
        <a href="${esc(f.url)}" target="_blank" rel="noopener">
          <img src="${esc(f.url)}" alt="${esc(f.nama || "Foto admin")}" loading="lazy"></a>
        <figcaption>${esc(f.nama || "Foto admin")}
          <button type="button" class="tombol kecil bahaya"
            onclick="hapusFotoAdminLokasi('${villaId}', '${esc(f.path)}', this, '${wadahId}', '${pesanId}')">Hapus</button>
        </figcaption>
      </figure>`).join("")
      : `<p class="catatan-kecil">Belum ada foto admin untuk lokasi ini.</p>`;
  } catch (e) {
    wadah.innerHTML = `<p class="catatan-kecil">Gagal memuat foto admin: ${esc(e.message)}</p>`;
  }
}
async function unggahFotoAdminLokasi(villaId, input, wadahId = "galeriFotoAdmin", pesanId = "pesanFotoAdmin") {
  const pesan = document.getElementById(pesanId);
  const files = [...(input.files || [])];
  if (!files.length) return;
  let berhasil = 0;
  for (const file of files) {
    try {
      if (pesan) pesan.textContent = `Mengunggah ${file.name}…`;
      const hasilKompres = await kompresFoto(file);
      const dataBase64 = await new Promise((berhasilBaca, gagalBaca) => {
        const r = new FileReader();
        r.onload = () => berhasilBaca(String(r.result).split(",")[1] || "");
        r.onerror = gagalBaca;
        r.readAsDataURL(hasilKompres.blob);
      });
      const hasil = await api("unggah-foto-admin",
        { villaId, nama: file.name, mime: hasilKompres.mime, dataBase64 });
      berhasil++;
      if (pesan) pesan.textContent = hasil.pesan || "Foto admin tersimpan.";
    } catch (e) {
      if (pesan) pesan.textContent = `Foto ${file.name} gagal: ${e.message}`;
    }
  }
  input.value = "";
  if (berhasil) {
    tampilNotice("Upload Foto Admin berhasil",
      `${berhasil} foto admin tersimpan, hanya admin yang bisa melihatnya.`);
    await muatFotoAdmin(villaId, wadahId, pesanId);
  }
}
async function hapusFotoAdminLokasi(villaId, path, tombol, wadahId = "galeriFotoAdmin", pesanId = "pesanFotoAdmin") {
  if (!confirm("Hapus foto admin ini? Foto hanya untuk admin dan akan hilang permanen."))
    return;
  const pesan = document.getElementById(pesanId);
  try {
    const hasil = await api("hapus-foto-admin", { villaId, path });
    if (pesan) pesan.textContent = hasil.pesan || "Foto admin terhapus.";
    await muatFotoAdmin(villaId, wadahId, pesanId);
  } catch (e) {
    if (pesan) pesan.textContent = "Gagal menghapus foto admin: " + e.message;
  }
}

function labelDataAdminVilla(v) {
  if (!v.asli) return "";
  const label = [];
  if (v.punyaCatatanRahasia)
    label.push(`<span class="label-admin note" title="Sudah ada Catatan Rahasia Admin"><span class="label-admin-ikon">✓</span>Note Admin</span>`);
  if (v.jumlahFotoAdmin > 0)
    label.push(`<span class="label-admin foto" title="Sudah ada ${v.jumlahFotoAdmin} Foto Admin"><span class="label-admin-ikon">▣</span>Foto Admin ${v.jumlahFotoAdmin}</span>`);
  return label.length
    ? `<div class="label-admin-baris">${label.join("")}</div>` : "";
}
function metaVillaAdmin(v) {
  const jumlah = v.jumlahKamera || (v.daftarKamera || []).length;
  return `<div class="meta">
    ${v.owner ? `<span>Owner: <strong>${esc(v.owner)}</strong></span>` : ""}
    ${labelSistem(v) ? `<span>Sistem CCTV: ${esc(labelSistem(v))}</span>` : ""}
    ${v.detailAlat?.perangkat ? `<span>Perangkat: ${esc(v.detailAlat.perangkat)}${v.detailAlat.penyimpanan ? ` · Penyimpanan: ${esc(v.detailAlat.penyimpanan)}` : ""}</span>` : ""}
    ${v.detailAlat?.catatanAdmin ? `<span>Catatan admin: ${esc(v.detailAlat.catatanAdmin)}</span>` : ""}
    <span>${jumlah} kamera terpasang${(v.daftarKamera || []).length
      ? `: ${esc(v.daftarKamera.join(", "))}` : ""}</span>
    <span>${v.laporan.length} laporan pengecekan</span></div>`;
}
function daftarVillaAdmin() {
  const villas = villaAdminTampil();
  if (!villas.length) return `<section class="kartu-cara kosong-villa">
    <h2>${cariVillaAdmin ? "Tidak ada lokasi yang cocok" : "Belum ada lokasi terdaftar"}</h2>
    <p>${cariVillaAdmin
      ? "Coba kata pencarian lain, atau kosongkan pencarian untuk melihat semua lokasi."
      : "Daftarkan lokasi pertama yang dipantau, sesudah itu tiap tanggal 16 dan 30/1 tinggal isi hasil pengecekannya."}</p>
    <p class="aksi-baris"><a class="tombol utama" href="#/admin/villa/baru">+ Tambah Lokasi</a></p>
  </section>`;
  if (tampilanVillaAdmin === "tabel") return `
    <div class="tabel-bungkus tabel-villa-admin"><table class="tabel-kamera">
      <thead><tr><th>Lokasi</th><th>Area</th><th>Owner</th><th>Sistem CCTV</th>
        <th>Kamera</th><th>Laporan</th><th>Kondisi Terakhir</th><th>Aksi</th></tr></thead>
      <tbody>${villas.map((v) => `<tr>
        <td class="lokasi">${esc(v.nama)}${v.asli ? "" : " (contoh)"}${labelDataAdminVilla(v)}</td>
        <td>${esc(v.area)}</td>
        <td>${esc(v.owner || "-")}</td>
        <td>${esc(labelSistem(v) || "-")}</td>
        <td>${v.jumlahKamera || (v.daftarKamera || []).length}</td>
        <td>${v.laporan.length}</td>
        <td>${statusTerakhirVilla(v)}</td>
        <td class="sel-aksi">${aksiVillaAdmin(v)}</td></tr>`).join("")}
      </tbody></table></div>`;
  if (tampilanVillaAdmin === "daftar") return `
    <section class="daftar-villa-baris">${villas.map((v) => `<div class="baris-villa">
      <div class="baris-villa-isi">
        <h3>${esc(v.nama)}${v.asli ? "" : " (contoh)"}</h3>
        <div class="area">${esc(v.area)}${v.owner ? ` · Owner: ${esc(v.owner)}` : ""}</div>
        <div class="baris-status">${statusTerakhirVilla(v)}</div>
        ${labelDataAdminVilla(v)}
        ${metaVillaAdmin(v)}
      </div>
      <div class="baris-villa-aksi">${aksiVillaAdmin(v)}</div>
    </div>`).join("")}</section>`;
  return `
    <section class="daftar-villa">${villas.map((v) => `<div class="kartu-villa">
      <h3>${esc(v.nama)}${v.asli ? "" : " (contoh)"}</h3>
      <div class="area">${esc(v.area)}</div>
      <div class="baris-status">${statusTerakhirVilla(v)}</div>
      ${labelDataAdminVilla(v)}
      ${metaVillaAdmin(v)}
      ${aksiVillaAdmin(v)}
    </div>`).join("")}</section>`;
}
function gantiTampilanVillaAdmin(mode) {
  if (!["kartu", "daftar", "tabel"].includes(mode)) return;
  tampilanVillaAdmin = mode;
  try { localStorage.setItem("laporanGtgTampilanVillaAdmin", mode); } catch {}
  document.querySelectorAll("[data-tampilan-villa]").forEach((b) => {
    const aktif = b.dataset.tampilanVilla === mode;
    b.classList.toggle("aktif", aktif);
    b.setAttribute("aria-pressed", aktif ? "true" : "false");
  });
  const wadah = document.getElementById("daftarVillaAdmin");
  if (wadah) wadah.innerHTML = daftarVillaAdmin();
}
function cariVillaAdminUbah(nilai) {
  cariVillaAdmin = nilai;
  const wadah = document.getElementById("daftarVillaAdmin");
  if (wadah) wadah.innerHTML = daftarVillaAdmin();
  const hitung = document.getElementById("hitungVillaAdmin");
  if (hitung) hitung.textContent =
    `${villaAdminTampil().length} dari ${semuaVilla().length} lokasi tampil`;
}

/* ---------- Export / Import Data Lokasi (Excel + PDF) ----------
   Export Excel format SpreadsheetML (.xls) yang dibuka Excel dan
   bisa diedit lalu di-import kembali. Isi termasuk User/Password/
   Keterangan Catatan Rahasia Admin, jadi file export wajib dijaga.
   Import mencocokkan baris lewat ID, atau Nama Lokasi + Area bila
   ID kosong; owner harus sudah ada di Data Owner. Foto Admin tidak
   ikut Excel, hanya jumlahnya. Export PDF membuka tampilan cetak
   A4 landscape; simpan sebagai PDF dari dialog print browser. */
const KOLOM_EXCEL_LOKASI = ["ID", "Nama Lokasi", "Area", "Owner",
  "Jenis Sistem CCTV", "Perangkat", "Penyimpanan", "Aplikasi / Akun",
  "Catatan Owner", "Catatan Admin", "Jumlah Kamera", "Daftar Kamera",
  "User / Email", "Password", "Keterangan", "Jumlah Foto Admin",
  "Link Foto Admin (berlaku 7 hari)"];
async function barisExcelLokasi() {
  const villas = semuaVilla().filter((v) => v.asli)
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  const baris = [];
  for (const v of villas) {
    let rahasia = { user: "", pass: "", keterangan: "" };
    if (v.punyaCatatanRahasia) {
      const hasil = await api("ambil-catatan-rahasia", { villaId: v.id });
      rahasia = parseCatatanRahasia(hasil.isi || "");
    }
    let linkFoto = "";
    if (v.jumlahFotoAdmin > 0) {
      const hasilFoto = await api("ambil-foto-admin",
        { villaId: v.id, masaHari: 7 });
      linkFoto = hasilFoto.foto.map((f) => f.url).join("\n");
    }
    baris.push([v.id, v.nama, v.area || "", v.owner || "",
      labelSistem(v) || v.kategoriKamera || "",
      v.detailAlat?.perangkat || "", v.detailAlat?.penyimpanan || "",
      v.detailAlat?.aplikasiAkun || "", v.detailAlat?.catatanOwner || "",
      v.detailAlat?.catatanAdmin || "",
      v.jumlahKamera || (v.daftarKamera || []).length,
      (v.daftarKamera || []).join(", "),
      rahasia.user, rahasia.pass, rahasia.keterangan,
      v.jumlahFotoAdmin || 0, linkFoto]);
  }
  return baris;
}
function unduhBlob(blob, nama) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function exportExcelLokasi(tombol) {
  if (!confirm("File Excel ini berisi User dan Password Catatan Rahasia Admin semua lokasi. Simpan file-nya di tempat aman dan jangan kirim ke owner. Lanjut export?"))
    return;
  const selesai = mulaiProses("export-excel-lokasi", tombol, "Menyiapkan…");
  if (!selesai) return;
  try {
    const baris = await barisExcelLokasi();
    const sel = (nilai) => `<Cell><Data ss:Type="${typeof nilai === "number" ? "Number" : "String"}">${esc(String(nilai ?? ""))}</Data></Cell>`;
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Data Lokasi"><Table>
<Row>${KOLOM_EXCEL_LOKASI.map(sel).join("")}</Row>
${baris.map((r) => `<Row>${r.map(sel).join("")}</Row>`).join("\n")}
</Table></Worksheet></Workbook>`;
    unduhBlob(new Blob(["\ufeff" + xml],
      { type: "application/vnd.ms-excel;charset=utf-8" }),
      "data-lokasi-gtg-" + new Date().toISOString().slice(0, 10) + ".xls");
  } catch (e) { alert("Export Excel gagal: " + e.message); }
  finally { selesai(); }
}
async function exportPdfLokasi(tombol) {
  if (!confirm("PDF ini berisi User dan Password Catatan Rahasia Admin semua lokasi. Simpan di tempat aman dan jangan kirim ke owner. Lanjut?"))
    return;
  const selesai = mulaiProses("export-pdf-lokasi", tombol, "Menyiapkan…");
  if (!selesai) return;
  // Jendela PDF dibuka SEBELUM mengambil data: sesudah await,
  // browser menganggapnya bukan klik pengguna dan memblokir popup.
  const w = window.open("", "_blank");
  if (!w) { selesai(); alert("Export PDF gagal: popup diblokir browser. Izinkan popup untuk situs ini, lalu coba lagi."); return; }
  w.document.write("<p style='font-family:Arial,sans-serif'>Menyiapkan PDF Data Lokasi…</p>");
  try {
    const baris = await barisExcelLokasi();
    w.document.write(`<!DOCTYPE html><html lang="id"><head><meta charset="utf-8">
<title>Data Lokasi GTG COMPUTER</title><style>
@page { size: A4 landscape; margin: 10mm; }
body { font-family: Arial, sans-serif; color: #102a43; }
h1 { font-size: 18px; margin: 0 0 4px; } p { font-size: 11px; color: #52616f; }
table { border-collapse: collapse; width: 100%; font-size: 9px; }
th, td { border: 1px solid #b8c6d3; padding: 4px; vertical-align: top;
  white-space: pre-wrap; word-break: break-word; }
th { background: #0f2a43; color: #fff; text-align: left; }
tr:nth-child(even) td { background: #f4f8fb; }
</style></head><body>
<h1>Data Lokasi CCTV — GTG COMPUTER</h1>
<p>Dicetak ${new Date().toLocaleString("id-ID")} · ${baris.length} lokasi ·
Dokumen admin, berisi password. Link foto berlaku 7 hari sejak export. Jangan kirim ke owner.</p>
<table><thead><tr>${KOLOM_EXCEL_LOKASI.map((k) => `<th>${esc(k)}</th>`).join("")}</tr></thead>
<tbody>${baris.map((r) => `<tr>${r.map((c, i) => i === r.length - 1 && c
  ? `<td>${String(c).split("\n").map((url, n) =>
      `<a href="${esc(url)}" target="_blank" rel="noopener">Foto ${n + 1}</a>`).join("<br>")}</td>`
  : `<td>${esc(String(c ?? ""))}</td>`).join("")}</tr>`).join("")}</tbody></table>
</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { try { w.print(); } catch {} }, 400);
  } catch (e) {
    try { w.close(); } catch {}
    alert("Export PDF gagal: " + e.message);
  }
  finally { selesai(); }
}
function parseCsvExcel(teks) {
  const baris = []; let sel = "", row = [], kutip = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (kutip) {
      if (c === '"' && teks[i + 1] === '"') { sel += '"'; i++; }
      else if (c === '"') kutip = false;
      else sel += c;
    } else if (c === '"') kutip = true;
    else if (c === "," || c === ";") { row.push(sel); sel = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && teks[i + 1] === "\n") i++;
      row.push(sel); sel = "";
      if (row.some((x) => x.trim())) baris.push(row);
      row = [];
    } else sel += c;
  }
  row.push(sel);
  if (row.some((x) => x.trim())) baris.push(row);
  return baris;
}
function parseExcelLokasi(teks) {
  if (!teks.includes("<Workbook") && !teks.includes("<Table"))
    return parseCsvExcel(teks.replace(/^\ufeff/, ""));
  const doc = new DOMParser().parseFromString(teks, "text/xml");
  return [...doc.getElementsByTagName("Row")].map((row) =>
    [...row.getElementsByTagName("Cell")].map((cell) =>
      cell.getElementsByTagName("Data")[0]?.textContent || ""));
}
async function importExcelLokasi(input) {
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const tabel = parseExcelLokasi(await file.text());
    if (tabel.length < 2) throw new Error("File tidak berisi baris data.");
    const kepala = tabel[0].map((h) => h.trim().toLowerCase());
    const idx = (nama) => kepala.indexOf(nama.toLowerCase());
    const wajib = ["Nama Lokasi", "Owner", "Jenis Sistem CCTV", "Jumlah Kamera"];
    for (const k of wajib)
      if (idx(k) < 0) throw new Error(`Kolom "${k}" tidak ditemukan. Pakai file hasil Export Excel dari halaman ini.`);
    const ambil = (row, nama) => (row[idx(nama)] || "").trim();
    const data = tabel.slice(1).filter((r) => ambil(r, "Nama Lokasi"));
    if (!confirm(`Import ${data.length} baris lokasi dari ${file.name}? Baris dengan ID atau Nama+Area yang sama akan diperbarui, yang belum ada akan ditambahkan. Owner harus sudah ada di Data Owner.`))
      return;
    let baru = 0, ubah = 0; const gagal = [];
    for (const row of data) {
      const nama = ambil(row, "Nama Lokasi");
      try {
        const owner = dataOwnerServer.find((o) =>
          o.nama.toLowerCase() === ambil(row, "Owner").toLowerCase());
        if (!owner) throw new Error(`Owner "${ambil(row, "Owner")}" belum ada di Data Owner`);
        const sistemTeks = ambil(row, "Jenis Sistem CCTV").toLowerCase();
        const kategori = KATEGORI_KAMERA.find((k) =>
          k.nilai.toLowerCase() === sistemTeks ||
          k.nama.toLowerCase() === sistemTeks ||
          sistemTeks.startsWith(k.nama.toLowerCase()))?.nilai;
        if (!kategori) throw new Error(`Jenis Sistem CCTV "${ambil(row, "Jenis Sistem CCTV")}" tidak dikenal`);
        const jumlahKamera = Math.min(64, Math.max(1,
          Math.floor(Number(ambil(row, "Jumlah Kamera")) || 1)));
        let daftarKamera = ambil(row, "Daftar Kamera").split(",")
          .map((x) => x.trim()).filter(Boolean).slice(0, jumlahKamera);
        while (daftarKamera.length < jumlahKamera)
          daftarKamera.push(`Cam ${daftarKamera.length + 1}`);
        const isiForm = { nama, area: ambil(row, "Area") || "Bali",
          ownerKey: owner.ownerKey, owner: owner.nama,
          kategoriKamera: kategori, jumlahKamera, daftarKamera,
          detailAlat: { perangkat: ambil(row, "Perangkat"),
            penyimpanan: ambil(row, "Penyimpanan"),
            aplikasiAkun: ambil(row, "Aplikasi / Akun"),
            catatanOwner: ambil(row, "Catatan Owner"),
            catatanAdmin: ambil(row, "Catatan Admin") } };
        const idBaris = ambil(row, "ID");
        const ada = semuaVilla().find((v) => v.asli &&
          ((idBaris && v.id === idBaris) ||
           (v.nama.toLowerCase() === nama.toLowerCase() &&
            (v.area || "").toLowerCase() === isiForm.area.toLowerCase())));
        const hasil = ada
          ? await api("edit-villa", { villaId: ada.id, ...isiForm })
          : await api("simpan-villa", { ...isiForm,
              kunciIdempoten: "import-" + Date.now() + "-" +
                Math.random().toString(36).slice(2) });
        const rahasia = { user: ambil(row, "User / Email"),
          pass: ambil(row, "Password"), keterangan: ambil(row, "Keterangan") };
        if (rahasia.user || rahasia.pass || rahasia.keterangan)
          await api("simpan-catatan-rahasia",
            { villaId: hasil.villaId, isi: JSON.stringify(rahasia) });
        if (ada) ubah++; else baru++;
      } catch (e) { gagal.push(`${nama}: ${e.message}`); }
    }
    await muatServer();
    pesanDaftarVilla = `Import Excel selesai: ${baru} lokasi baru, ${ubah} lokasi diperbarui` +
      (gagal.length ? `. Gagal ${gagal.length}: ${gagal.join("; ")}` : ".");
    halamanAdminVilla();
  } catch (e) { alert("Import Excel gagal: " + e.message); }
}
function halamanAdminVilla() {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  const total = semuaVilla().length;
  isi.innerHTML = `
    <div class="kepala-daftar-villa">
      <div>
        <h1 class="judul-halaman">Data Lokasi CCTV yang Dipantau</h1>
        <p class="pengantar">Daftar lokasi yang CCTV-nya dicek berkala tiap tanggal
          16 dan 30/1. Satu owner bisa punya beberapa lokasi; satu kode owner
          membuka semua lokasi miliknya.</p>
      </div>
      <p class="aksi-baris aksi-kepala-villa">
        <a class="tombol besar" href="#/admin/kategori-cctv">Atur Jenis Sistem CCTV</a>
        <button class="tombol besar" type="button" onclick="exportExcelLokasi(this)">Export Excel</button>
        <label class="tombol besar unggah-foto-admin">Import Excel
          <input type="file" accept=".xls,.csv,text/csv,application/vnd.ms-excel" hidden
            onchange="importExcelLokasi(this)"></label>
        <button class="tombol besar" type="button" onclick="exportPdfLokasi(this)">Export PDF</button>
        <a class="tombol utama besar" href="#/admin/villa/baru">+ Tambah Lokasi</a>
      </p>
    </div>
    ${labelContoh()}
    ${pesanDaftarVilla ? `<div class="peringatan normal"><div class="ikon">&#10003;</div>
      <div><h3>Berhasil</h3><p>${pesanDaftarVilla}</p></div></div>` : ""}
    <div class="alat-daftar-villa">
      <label class="cari-villa">Cari lokasi
        <input type="search" placeholder="Nama lokasi, area, atau owner"
          value="${esc(cariVillaAdmin)}" oninput="cariVillaAdminUbah(this.value)"></label>
      <div class="ganti-tampilan" role="group" aria-label="Ganti tampilan daftar lokasi">
        <span>Tampilan:</span>
        ${[["kartu", "Kartu"], ["daftar", "Daftar"], ["tabel", "Tabel"]].map(([mode, teks]) =>
          `<button type="button" class="pilih ${tampilanVillaAdmin === mode ? "aktif" : ""}"
            data-tampilan-villa="${mode}" aria-pressed="${tampilanVillaAdmin === mode}"
            onclick="gantiTampilanVillaAdmin('${mode}')">${teks}</button>`).join("")}
      </div>
    </div>
    <p class="catatan-kecil hitung-villa" id="hitungVillaAdmin">${villaAdminTampil().length} dari ${total} lokasi tampil</p>
    <div id="daftarVillaAdmin">${daftarVillaAdmin()}</div>`;
  pesanDaftarVilla = "";
  document.title = "Data Lokasi CCTV yang Dipantau — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function halamanAdminVillaBaru() {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  buatKunciSimpanVilla();
  isi.innerHTML = `
    <p class="aksi-baris"><a class="tombol" href="#/admin/villa">&larr; Daftar Lokasi</a></p>
    ${formVilla(null)}`;
  gambarNamaKamera();
  document.title = "Tambah Data Lokasi — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function halamanAdminEditVilla(id) {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  const v = semuaVilla().find((x) => x.id === id && x.asli);
  if (!v) { halamanAdminVilla(); return; }
  buatKunciSimpanVilla();
  isi.innerHTML = formVilla(v) + `
    <section class="kartu-form zona-bahaya">
      <h2>Hapus Data Lokasi Ini</h2>
      <p>Menghapus <strong>${esc(v.nama)}</strong> bersifat permanen: data lokasi,
        daftar kamera, <strong>seluruh riwayat hasil pengecekan (${v.laporan.length} laporan)</strong>,
        dan foto bukti pengecekannya ikut terhapus. Lokasi lain milik owner yang
        sama tetap bisa dibuka dengan kode owner yang sama.</p>
      <div id="hapus-${v.id}"></div>
      <p class="aksi-baris"><button class="tombol bahaya" type="button"
        onclick="bukaHapusVilla('${v.id}')">Hapus Data Lokasi Permanen</button></p>
    </section>`;
  gambarNamaKamera(v.daftarKamera || []);
  muatFotoAdmin(v.id, "galeriFotoAdminForm", "pesanFotoAdminForm");
  document.title = `Edit Data Lokasi ${v.nama} — GTG COMPUTER`;
  window.scrollTo(0, 0);
}
// Kotak konfirmasi hapus: wajib ketik DELETE atau nama lokasi persis.
function bukaHapusVilla(id) {
  const v = semuaVilla().find((x) => x.id === id);
  const wadah = document.getElementById("hapus-" + id);
  if (!v || !wadah) return;
  wadah.innerHTML = `
    <div class="peringatan offline"><div class="ikon">!</div><div>
      <h3>Hapus permanen data lokasi ${esc(v.nama)}?</h3>
      <p>Seluruh riwayat hasil pengecekan (${v.laporan.length} laporan) dan foto bukti
        lokasi ini ikut terhapus dan tidak bisa dikembalikan. Lokasi lain aman.</p>
      <label>Ketik <strong>DELETE</strong> atau nama lokasi persis (<strong>${esc(v.nama)}</strong>)
        <input id="konfirmasi-${v.id}" type="text" autocomplete="off"
          placeholder="DELETE"></label>
      <p class="aksi-baris">
        <button class="tombol bahaya" type="button" data-grup-proses="hapus-${v.id}"
          onclick="hapusVilla('${v.id}', this)">Ya, Hapus Data Lokasi Permanen</button>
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
      `Konfirmasi tidak cocok. Ketik DELETE atau nama lokasi persis: ${v.nama}`;
    return;
  }
  if (!confirm(`Hapus permanen data lokasi ${v.nama} beserta seluruh riwayat hasil pengecekannya?`)) return;
  try {
    await api("hapus-villa", { villaId: id, konfirmasi });
    if (admin?.villaId === id) admin = null;
    await muatServer();
    pesanDaftarVilla =
      `Data lokasi <strong>${esc(v.nama)}</strong> dan seluruh riwayat hasil pengecekannya sudah terhapus.`;
    location.hash = "#/admin/villa";
    halamanAdminVilla();
  } catch (e) {
    if (pesan) pesan.textContent = "Gagal menghapus data lokasi: " + e.message;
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
    return `<label>Kamera ${i + 1} — nama / posisi kamera
      <input class="vNamaCam" type="text" value="${esc(nilai)}"
        placeholder="Cam ${i + 1} atau lokasi, mis. Gerbang depan"></label>`;
  }).join("");
}
/* Panel kode owner per Data Owner: kode dibuat dulu sebelum lokasi
   ada, satu kode membuka semua lokasi owner itu. Admin bisa membuat
   kode sendiri yang mudah diingat, menggantinya, atau kembali ke
   kode otomatis GTG-XXXX. Kode buatan sendiri tidak ditampilkan lagi
   sesudah tersimpan (server hanya menyimpan hash-nya). */
function panelKodeOwner(ownerId, wadahId, hasil, pesan) {
  const namaOwner = hasil.owner ? ` <strong>${esc(hasil.owner)}</strong>` : "";
  const daftar = hasil.daftarVilla?.length
    ? ` (${hasil.daftarVilla.map(esc).join(", ")})` : "";
  const berlaku = hasil.kodeCustomAktif
    ? `Owner${namaOwner} sedang memakai <strong>kode buatan sendiri</strong> ` +
      `(tidak ditampilkan lagi demi keamanan). Satu kode itu membuka ` +
      `${hasil.jumlahVilla} lokasi miliknya${daftar}. Kode otomatisnya tidak berlaku.`
    : `Kode owner${namaOwner} saat ini (otomatis): ` +
      `<strong>${esc(hasil.kodeOwner)}</strong><br>` +
      `Satu kode ini membuka ${hasil.jumlahVilla} lokasi milik owner tersebut${daftar}. ` +
      `Kirim kode ini ke owner lewat WhatsApp, atau buat kode sendiri di bawah ` +
      `supaya owner mudah mengingatnya.`;
  const kunci = wadahId.replace(/[^A-Za-z0-9-]/g, "-");
  return `${pesan ? `<strong>${esc(pesan)}</strong><br>` : ""}${berlaku}
    <span class="form-kode-owner">
      <label>${hasil.kodeCustomAktif ? "Ganti kode owner buatan sendiri" : "Buat kode owner sendiri (mudah diingat owner)"}
        <input id="kodeBaru-${kunci}" type="text" autocomplete="off"
          placeholder="Contoh: LokasiBudi2026" maxlength="40">
        <small>8-40 karakter, ada huruf dan angka. Huruf besar/kecil tidak dibedakan.
        Satu kode hanya untuk owner ini dan semua lokasinya, tidak boleh sama dengan
        kode admin atau owner lain. Jangan pakai tanggal lahir/nomor HP.</small></label>
      <span class="aksi-baris">
        <button class="tombol kecil utama" type="button" data-grup-proses="kode-owner-${kunci}"
          onclick="simpanKodeOwner('${esc(ownerId)}', this, '${wadahId}')">${hasil.kodeCustomAktif ? "Simpan Kode Baru" : "Simpan Kode Owner"}</button>
        ${hasil.kodeCustomAktif ? `<button class="tombol kecil" type="button" data-grup-proses="kode-owner-${kunci}"
          onclick="hapusKodeOwner('${esc(ownerId)}', this, '${wadahId}')">Kembali ke Kode Otomatis</button>` : ""}
      </span>
      <span class="catatan-kecil" id="pesanKode-${kunci}"></span>
    </span>
    Owner membuka laporan.gtg.my.id lalu memasukkan kodenya di halaman awal.
    Jangan bagikan kode owner ke orang lain.`;
}
async function tampilKodeOwner(ownerId, tombol, wadahId) {
  const selesai = mulaiProses("kode-owner-" + wadahId, tombol, "Memuat…");
  if (!selesai) return;
  const el = document.getElementById(wadahId);
  try {
    if (!ownerId) throw new Error("owner lokasi ini belum ada di Data Owner. Buka menu Data Owner untuk membuat/mendaftarkannya.");
    const hasil = await api("kode-owner", { ownerId });
    el.innerHTML = panelKodeOwner(ownerId, wadahId, hasil);
    document.getElementById("kodeBaru-" +
      wadahId.replace(/[^A-Za-z0-9-]/g, "-"))?.focus();
  } catch (e) { el.textContent = "Gagal: " + e.message; }
  finally { selesai(); }
}
async function simpanKodeOwner(ownerId, tombol, wadahId) {
  const selesai = mulaiProses("kode-owner-" + wadahId, tombol, "Menyimpan…");
  if (!selesai) return;
  const el = document.getElementById(wadahId);
  const kunci = wadahId.replace(/[^A-Za-z0-9-]/g, "-");
  const pesan = document.getElementById("pesanKode-" + kunci);
  const kodeBaru = document.getElementById("kodeBaru-" + kunci)?.value.trim() || "";
  try {
    if (kodeBaru.length < 8) {
      if (pesan) pesan.textContent =
        "Kode owner buatan sendiri minimal 8 karakter, ada huruf dan angka, misalnya LokasiBudi2026.";
      return;
    }
    if (!confirm("Simpan kode owner buatan sendiri ini? Kode owner yang lama (termasuk kode otomatis) tidak berlaku lagi, owner harus memakai kode baru ini."))
      return;
    const hasil = await api("simpan-kode-owner", { ownerId, kodeBaru });
    await muatServer();
    el.innerHTML = panelKodeOwner(ownerId, wadahId, hasil, hasil.pesan);
  } catch (e) { if (pesan) pesan.textContent = "Gagal: " + e.message; }
  finally { selesai(); }
}
async function hapusKodeOwner(ownerId, tombol, wadahId) {
  const selesai = mulaiProses("kode-owner-" + wadahId, tombol, "Memproses…");
  if (!selesai) return;
  const el = document.getElementById(wadahId);
  const kunci = wadahId.replace(/[^A-Za-z0-9-]/g, "-");
  const pesan = document.getElementById("pesanKode-" + kunci);
  try {
    if (!confirm("Hapus kode buatan sendiri dan kembali ke kode otomatis? Kode buatan sendiri yang sekarang tidak berlaku lagi."))
      return;
    const hasil = await api("hapus-kode-owner", { ownerId });
    await muatServer();
    el.innerHTML = panelKodeOwner(ownerId, wadahId, hasil, hasil.pesan);
  } catch (e) { if (pesan) pesan.textContent = "Gagal: " + e.message; }
  finally { selesai(); }
}

/* ---------- Admin: Data Owner (owner + kode dibuat dulu) ----------
   Alur: buat owner + kode -> buat Data Lokasi CCTV pilih owner ->
   kamera mengikuti lokasi -> owner masuk satu kode melihat semua
   lokasinya. Catatan admin owner hanya tampil di halaman ini. */
let pesanDataOwner = "";
function halamanAdminOwner() {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  const owners = dataOwnerServer;
  isi.innerHTML = `
    <div class="kepala-daftar-villa">
      <div>
        <h1 class="judul-halaman">Data Owner CCTV</h1>
        <p class="pengantar">Owner dan kode aksesnya dibuat <strong>dulu</strong> di sini,
          tanpa tergantung lokasi/kamera. Sesudah itu buat Data Lokasi CCTV dan
          pilih owner-nya; kamera mengikuti lokasi, dan satu kode owner membuka
          semua lokasi milik owner itu.</p>
      </div>
      <p class="aksi-baris aksi-kepala-villa">
        <a class="tombol utama besar" href="#/admin/owner/baru">+ Tambah Owner</a>
      </p>
    </div>
    ${pesanDataOwner ? `<div class="peringatan normal"><div class="ikon">&#10003;</div>
      <div><h3>Berhasil</h3><p>${pesanDataOwner}</p></div></div>` : ""}
    ${owners.length ? `<section class="daftar-villa">${owners.map((o) => `
      <div class="kartu-villa">
        <h3>${esc(o.nama)}</h3>
        <div class="area">${o.wa ? "WhatsApp: " + esc(o.wa) : "WhatsApp belum diisi"}</div>
        <div class="baris-status"><span class="pil ${o.kodeCustomAktif ? "normal" : "perhatian"}">${o.kodeCustomAktif ? "Kode buatan sendiri aktif" : "Kode otomatis"}</span>
          <span class="cek-terakhir">${o.jumlahLokasi} lokasi CCTV</span></div>
        <div class="meta">
          <span>Lokasi: ${o.daftarLokasi?.length ? esc(o.daftarLokasi.join(", ")) : "belum ada — buat Data Lokasi CCTV lalu pilih owner ini"}</span>
          ${o.terdaftar ? "" : "<span>Owner lama dari data lokasi — edit untuk mendaftarkan WhatsApp/catatan.</span>"}
          ${o.catatanAdmin ? `<span>Catatan admin: ${esc(o.catatanAdmin)}</span>` : ""}
        </div>
        <p class="aksi-baris aksi-villa">
          <a class="tombol kecil" href="#/admin/owner/${esc(o.id)}">Edit Owner</a>
          <button class="tombol kecil" type="button"
            onclick="tampilKodeOwner('${esc(o.id)}', this, 'kode-owner-${esc(o.id)}')">Kode Owner</button>
          <a class="tombol kecil" href="#/admin/villa/baru">+ Tambah Lokasi</a>
          ${o.jumlahLokasi ? "" : `<button class="tombol kecil bahaya" type="button"
            onclick="bukaHapusOwner('${esc(o.id)}')">Hapus Owner</button>`}
        </p>
        <p class="catatan-kecil kode-owner-hasil" id="kode-owner-${esc(o.id)}"></p>
        <div id="hapus-owner-${esc(o.id)}"></div>
      </div>`).join("")}</section>`
    : `<section class="kartu-cara kosong-villa">
        <h2>Belum ada owner terdaftar</h2>
        <p>Buat owner pertama beserta kode aksesnya, sesudah itu buat Data Lokasi
          CCTV dan pilih owner tersebut.</p>
        <p class="aksi-baris"><a class="tombol utama" href="#/admin/owner/baru">+ Tambah Owner</a></p>
      </section>`}`;
  pesanDataOwner = "";
  document.title = "Data Owner CCTV — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function formOwner(ownerEdit) {
  const o = ownerEdit || {};
  return `
    <h1 class="judul-halaman">${ownerEdit ? "Edit Data Owner" : "Tambah Owner + Kode Akses"}</h1>
    <p class="pengantar">${ownerEdit
      ? `Ubah data owner <strong>${esc(o.nama)}</strong>. Mengganti nama owner memperbarui nama owner pada semua lokasinya dan kode aksesnya tetap berlaku.`
      : `Buat owner dulu beserta kode aksesnya, sebelum lokasi/kamera ada.
        Sesudah tersimpan, buat Data Lokasi CCTV dan pilih owner ini.`}</p>
    <section class="kartu-form">
      <label>Nama owner pemilik CCTV
        <input id="oNama" type="text" maxlength="120"
          placeholder="Contoh: Bapak/Ibu pemilik lokasi" value="${esc(o.nama || "")}"></label>
      <label>Nomor WhatsApp owner (untuk kirim laporan/kode)
        <input id="oWa" type="tel" maxlength="30"
          placeholder="Contoh: 081234567890" value="${esc(o.wa || "")}"></label>
      <label>Catatan admin / note tentang owner (tidak tampil ke owner)
        <textarea id="oCatatanAdmin" rows="3" maxlength="2000"
          placeholder="Contoh: Owner minta laporan dikirim tiap sesudah pengecekan, keputusan perbaikan lewat staf lokasi.">${esc(o.catatanAdmin || "")}</textarea></label>
      ${ownerEdit ? `<p class="catatan-kecil">Kode akses owner diatur dari tombol
        <strong>Kode Owner</strong> pada daftar Data Owner.</p>`
      : `<label>Buat kode owner sendiri sekarang (boleh dikosongkan = kode otomatis)
        <input id="oKodeBaru" type="text" autocomplete="off" maxlength="40"
          placeholder="Contoh: LokasiBudi2026">
        <small>8-40 karakter, ada huruf dan angka, mudah diingat owner.
        Jangan pakai tanggal lahir/nomor HP. Kode ini membuka semua lokasi
        owner tersebut, termasuk lokasi yang ditambahkan nanti.</small></label>`}
      <p class="aksi-baris">
        <button class="tombol utama besar" type="button"
          onclick="simpanOwnerAdmin('${ownerEdit ? esc(o.id) : ""}', this)">${ownerEdit ? "Simpan Perubahan Owner" : "Simpan Owner + Kode"}</button>
        <a class="tombol" href="#/admin/owner">&larr; Daftar Owner</a>
      </p>
      <p id="oPesan" class="catatan-kecil"></p>
    </section>`;
}
function halamanAdminOwnerBaru() {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  isi.innerHTML = `<p class="aksi-baris"><a class="tombol" href="#/admin/owner">&larr; Daftar Owner</a></p>
    ${formOwner(null)}`;
  document.title = "Tambah Owner — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function halamanAdminEditOwner(id) {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  const o = dataOwnerServer.find((x) => x.id === id);
  if (!o) { halamanAdminOwner(); return; }
  isi.innerHTML = formOwner(o);
  document.title = `Edit Data Owner ${o.nama} — GTG COMPUTER`;
  window.scrollTo(0, 0);
}
async function simpanOwnerAdmin(ownerId, tombol) {
  const selesai = mulaiProses("simpan-owner", tombol, "Menyimpan…");
  if (!selesai) return;
  const pesan = document.getElementById("oPesan");
  try {
    const nama = document.getElementById("oNama").value.trim();
    if (!nama) { pesan.textContent = "Nama owner wajib diisi."; return; }
    const hasil = await api("simpan-owner", {
      ownerId, nama,
      wa: document.getElementById("oWa").value.trim(),
      catatanAdmin: document.getElementById("oCatatanAdmin").value.trim(),
      kodeBaru: document.getElementById("oKodeBaru")?.value.trim() || "",
    });
    await muatServer();
    pesanDataOwner = `${esc(hasil.pesan)}` +
      (hasil.kodeCustomAktif ? ""
        : ` Kode otomatis owner: <strong>${esc(hasil.kodeOwner)}</strong>`) +
      ` <a href="#/admin/villa/baru">Buat Data Lokasi CCTV untuk owner ini &rarr;</a>`;
    location.hash = "#/admin/owner";
    halamanAdminOwner();
  } catch (e) { pesan.textContent = "Gagal menyimpan data owner: " + e.message; }
  finally { selesai(); }
}
function bukaHapusOwner(id) {
  const o = dataOwnerServer.find((x) => x.id === id);
  const wadah = document.getElementById("hapus-owner-" + id);
  if (!o || !wadah) return;
  wadah.innerHTML = `
    <div class="peringatan offline"><div class="ikon">!</div><div>
      <h3>Hapus data owner ${esc(o.nama)}?</h3>
      <p>Kode akses owner ini ikut terhapus dan tidak berlaku lagi.
        Owner ini belum punya lokasi, jadi tidak ada laporan yang terhapus.</p>
      <label>Ketik <strong>DELETE</strong> atau nama owner persis (<strong>${esc(o.nama)}</strong>)
        <input id="konfirmasi-owner-${esc(o.id)}" type="text" autocomplete="off" placeholder="DELETE"></label>
      <p class="aksi-baris">
        <button class="tombol bahaya" type="button" data-grup-proses="hapus-owner-${esc(o.id)}"
          onclick="hapusOwnerAdmin('${esc(o.id)}', this)">Ya, Hapus Owner</button>
        <button class="tombol" type="button" data-grup-proses="hapus-owner-${esc(o.id)}"
          onclick="document.getElementById('hapus-owner-${esc(o.id)}').innerHTML=''">Batal</button>
      </p>
      <p class="catatan-kecil" id="pesanHapusOwner-${esc(o.id)}"></p>
    </div></div>`;
  document.getElementById("konfirmasi-owner-" + id)?.focus();
}
async function hapusOwnerAdmin(id, tombol) {
  const selesai = mulaiProses("hapus-owner-" + id, tombol, "Menghapus…");
  if (!selesai) return;
  const pesan = document.getElementById("pesanHapusOwner-" + id);
  try {
    const konfirmasi =
      document.getElementById("konfirmasi-owner-" + id)?.value.trim() || "";
    const hasil = await api("hapus-owner", { ownerId: id, konfirmasi });
    await muatServer();
    pesanDataOwner = esc(hasil.pesan);
    halamanAdminOwner();
  } catch (e) { if (pesan) pesan.textContent = "Gagal menghapus owner: " + e.message; }
  finally { selesai(); }
}
/* Catatan Rahasia Admin: isi hanya diambil dari server saat admin
   menekan Lihat/Salin, tidak ikut data halaman. Sembunyikan
   mengosongkan field lagi supaya tidak tertinggal di layar. */
function parseCatatanRahasia(isi) {
  try {
    const o = JSON.parse(isi || "");
    if (o && typeof o === "object")
      return { user: o.user || "", pass: o.pass || "", keterangan: o.keterangan || "" };
  } catch (e) {}
  return { user: "", pass: "", keterangan: isi || "" };
}
function isiCatatanRahasiaForm() {
  const user = document.getElementById("vRahasiaUser")?.value.trim() || "";
  const pass = document.getElementById("vRahasiaPass")?.value || "";
  const keterangan = document.getElementById("vRahasiaKet")?.value.trim() || "";
  if (!user && !pass && !keterangan) return "";
  return JSON.stringify({ user, pass, keterangan });
}
function tandaiCatatanRahasiaDimuat() {
  const box = document.querySelector(".catatan-rahasia-box");
  if (box) { box.dataset.dimuat = "1"; box.dataset.hapus = ""; }
}
async function copyFieldRahasia(id, tombol) {
  const el = document.getElementById(id);
  const pesan = document.getElementById("vPesanRahasia");
  if (!el || !el.value) {
    if (pesan) pesan.textContent = "Field masih kosong. Klik Lihat dulu bila catatan sudah tersimpan.";
    return;
  }
  try {
    await navigator.clipboard.writeText(el.value);
    if (pesan) pesan.textContent = "Tersalin. Tempel hanya di tempat aman.";
    const lama = tombol.textContent; tombol.textContent = "✓";
    setTimeout(() => { tombol.textContent = lama; }, 1200);
  } catch (e) {
    if (pesan) pesan.textContent = "Gagal menyalin: " + e.message;
  }
}
function lihatPasswordRahasia(tombol) {
  const el = tombol.closest(".field-copy")?.querySelector("input") ||
    document.getElementById("vRahasiaPass");
  if (!el) return;
  const tampil = el.type === "password";
  el.type = tampil ? "text" : "password";
  tombol.textContent = tampil ? "Sembunyikan" : "Lihat";
}
async function lihatCatatanRahasia(villaId, tombol) {
  const selesai = mulaiProses("catatan-rahasia-lihat", tombol, "Membuka…");
  if (!selesai) return;
  const pesan = document.getElementById("vPesanRahasia");
  try {
    const hasil = await api("ambil-catatan-rahasia", { villaId });
    const data = parseCatatanRahasia(hasil.isi || "");
    document.getElementById("vRahasiaUser").value = data.user;
    document.getElementById("vRahasiaPass").value = data.pass;
    document.getElementById("vRahasiaKet").value = data.keterangan;
    tandaiCatatanRahasiaDimuat();
    const status = document.getElementById("vStatusRahasia");
    if (status) {
      status.className = "status-rahasia " + (hasil.ada ? "ada" : "kosong");
      status.textContent = hasil.ada
        ? "● ADA DATA TERSIMPAN — sedang terbuka"
        : "○ BELUM ADA DATA — isi lalu Simpan Catatan";
    }
    if (pesan) pesan.textContent = hasil.ada
      ? "Catatan tersimpan terbuka. Klik Sembunyikan sesudah selesai."
      : "Belum ada catatan tersimpan untuk lokasi ini. Isi lalu Simpan Catatan.";
  } catch (e) {
    if (pesan) pesan.textContent = "Gagal membuka catatan rahasia: " + e.message;
  } finally { selesai(); }
}
async function simpanCatatanRahasiaSaja(villaId, tombol) {
  const selesai = mulaiProses("catatan-rahasia-simpan", tombol, "Menyimpan…");
  if (!selesai) return;
  const pesan = document.getElementById("vPesanRahasia");
  try {
    const isi = isiCatatanRahasiaForm();
    if (!isi) {
      if (pesan) pesan.textContent = "Isi minimal satu field dulu, atau gunakan Hapus Catatan.";
      return;
    }
    const hasil = await api("simpan-catatan-rahasia", { villaId, isi });
    tandaiCatatanRahasiaDimuat();
    const status = document.getElementById("vStatusRahasia");
    if (status) {
      status.className = "status-rahasia ada";
      status.textContent = "● ADA DATA TERSIMPAN — baru saja disimpan";
    }
    if (pesan) pesan.textContent = "Catatan admin tersimpan terenkripsi. " + (hasil.pesan || "");
  } catch (e) {
    if (pesan) pesan.textContent = "Gagal menyimpan catatan admin: " + e.message;
  } finally { selesai(); }
}
function sembunyikanCatatanRahasia() {
  ["vRahasiaUser", "vRahasiaPass", "vRahasiaKet"].forEach((id) => {
    const el = document.getElementById(id); if (el) el.value = "";
  });
  const pass = document.getElementById("vRahasiaPass");
  if (pass) pass.type = "password";
  const box = document.querySelector(".catatan-rahasia-box");
  if (box) box.dataset.dimuat = "";
  const pesan = document.getElementById("vPesanRahasia");
  if (pesan) pesan.textContent = "Catatan disembunyikan. Data tersimpan tidak berubah.";
}
function hapusCatatanRahasiaForm() {
  if (!confirm("Hapus catatan rahasia admin lokasi ini saat Simpan ditekan? User/password yang tersimpan akan hilang."))
    return;
  ["vRahasiaUser", "vRahasiaPass", "vRahasiaKet"].forEach((id) => {
    const el = document.getElementById(id); if (el) el.value = "";
  });
  const box = document.querySelector(".catatan-rahasia-box");
  if (box) { box.dataset.dimuat = ""; box.dataset.hapus = "1"; }
  const pesan = document.getElementById("vPesanRahasia");
  if (pesan) pesan.textContent =
    "Catatan akan dihapus saat Simpan Perubahan Data Lokasi ditekan.";
}
// idEdit kosong = tambah lokasi baru; terisi = edit/update lokasi itu.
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
    pesan.textContent = "Nama lokasi, jenis sistem CCTV, dan jumlah kamera terpasang (1-64) wajib diisi dengan benar.";
    return;
  }
  if (new Set(daftarKamera.map((n) => n.toLowerCase())).size !== daftarKamera.length) {
    pesan.textContent = "Nama/lokasi kamera tidak boleh sama. Ganti yang dobel, misalnya Cam 1 dan Cam 2, atau beri nama lokasinya.";
    return;
  }
  const ownerKey = document.getElementById("vOwner").value;
  if (!ownerKey) {
    pesan.innerHTML = "Pilih owner dari Data Owner dulu. " +
      '<a href="#/admin/owner/baru">Buat owner + kode dulu &rarr;</a>';
    return;
  }
  const isiForm = {
    nama,
    area: document.getElementById("vArea").value.trim() || "Bali",
    ownerKey,
    owner: dataOwnerServer.find((o) => o.ownerKey === ownerKey)?.nama || "",
    kategoriKamera: kategori,
    jumlahKamera,
    daftarKamera,
    detailAlat: {
      perangkat: document.getElementById("vPerangkat").value.trim(),
      penyimpanan: document.getElementById("vPenyimpanan").value.trim(),
      aplikasiAkun: document.getElementById("vAplikasiAkun").value.trim(),
      catatanOwner: document.getElementById("vCatatanOwner").value.trim(),
      catatanAdmin: document.getElementById("vCatatanAdmin").value.trim(),
    },
  };
  try {
    const hasil = idEdit
      ? await api("edit-villa", { villaId: idEdit, ...isiForm })
      : await api("simpan-villa", { ...isiForm, kunciIdempoten: kunciSimpanVilla });
    // Catatan rahasia disimpan terpisah terenkripsi, hanya bila admin
    // mengisinya atau menekan Hapus Catatan. Field kosong yang tidak
    // dibuka tidak mengubah catatan lama.
    const boxRahasia = document.querySelector(".catatan-rahasia-box");
    const isiRahasia = isiCatatanRahasiaForm();
    let pesanRahasia = "";
    if (boxRahasia && (isiRahasia || boxRahasia.dataset.hapus)) {
      try {
        const hasilRahasia = await api("simpan-catatan-rahasia",
          { villaId: hasil.villaId, isi: isiRahasia });
        pesanRahasia = hasilRahasia.pesan;
      } catch (e) {
        pesanRahasia = "Data lokasi tersimpan, tetapi catatan rahasia " +
          "GAGAL disimpan: " + e.message +
          " Buka Edit Data Lokasi lalu isi dan simpan lagi.";
      }
    }
    await muatServer();
    if (admin) { admin.villaId = hasil.villaId; muatItemAdmin(); }
    if (idEdit) {
      halamanAdminEditVilla(idEdit);
      const el = document.getElementById("vPesan");
      if (el) el.innerHTML =
        `Perubahan data lokasi <strong>${esc(nama)}</strong> tersimpan. ` +
        (hasil.kodeCustomAktif
          ? `Owner ini memakai kode buatan sendiri (satu kode untuk semua lokasinya); ganti dari Data Owner &rarr; Kode Owner bila perlu. `
          : `Kode owner: <strong>${esc(hasil.kodeOwner)}</strong> (satu kode untuk semua lokasi owner ini; bisa diganti kode buatan sendiri dari Data Owner &rarr; Kode Owner). `) +
        `Riwayat hasil pengecekan tidak hilang.` +
        (hasil.peringatan ? `<br><strong>${esc(hasil.peringatan)}</strong>` : "") +
        (pesanRahasia ? `<br>${esc(pesanRahasia)}` : "") +
        `<br><a href="#/admin">Lanjut isi hasil pengecekan &rarr;</a>`;
    } else {
      pesanDaftarVilla =
        `Data lokasi <strong>${esc(nama)}</strong> tersimpan di database. ` +
        (hasil.kodeCustomAktif
          ? `Owner ini sudah memakai kode buatan sendiri yang membuka semua lokasinya. `
          : `Kode owner: <strong>${esc(hasil.kodeOwner)}</strong> — satu kode membuka semua lokasi ` +
            `owner ini. Kirim ke owner lewat WhatsApp, atau buat kode sendiri ` +
            `yang mudah diingat dari Data Owner &rarr; Kode Owner. Jangan bagikan ke orang lain. `) +
        (hasil.peringatan ? `<br><strong>${esc(hasil.peringatan)}</strong>` : "") +
        (pesanRahasia ? `<br>${esc(pesanRahasia)}` : "") +
        `<br><a href="#/admin">Lanjut isi hasil pengecekan pertama &rarr;</a>`;
      location.hash = "#/admin/villa";
      halamanAdminVilla();
    }
    window.scrollTo(0, 0);
  } catch (e) {
    pesan.textContent = "Gagal menyimpan data lokasi ke database: " + e.message;
  }
  } finally { selesai(); }
}

/* ---------- Admin: rename jenis sistem CCTV sendiri ----------
   Nama + keterangan kabel, media/alat perekam, dan umumnya dipakai
   di untuk ketiga jenis bisa diubah admin. Nilai internal
   (analog/ip-poe/smart-wifi) tetap, jadi data lokasi lama tidak
   perlu diubah; nama baru langsung tampil di admin, owner, detail,
   dan laporan A4 sesudah tersimpan di server. */
let pesanKategoriSistem = "";
let pesanKategoriSistemGagal = false;
function halamanAdminKategoriSistem() {
  if (sesi?.peran !== "admin") { halamanMasukAdmin(); return; }
  isi.innerHTML = `
    <p class="aksi-baris"><a class="tombol" href="#/admin/villa">&larr; Data Lokasi CCTV</a></p>
    <section class="kartu-form">
      <h1>Atur Jenis Sistem CCTV</h1>
      <p class="pengantar">Ubah <strong>nama</strong> dan keterangan ketiga jenis
        sistem CCTV sesuai bahasa yang ingin dipakai. Sesudah disimpan, nama baru
        langsung tampil sama di <strong>admin</strong> (form dan daftar Data Lokasi
        CCTV), <strong>owner</strong> (ringkasan, riwayat, dan detail lokasi), dan
        <strong>laporan</strong> (detail + ringkas A4). Data lokasi yang sudah ada
        tidak perlu diubah satu per satu.</p>
      ${pesanKategoriSistem ? `<p class="pesan-backup ${pesanKategoriSistemGagal ? "gagal" : "sukses"}" role="status">${esc(pesanKategoriSistem)}</p>` : ""}
      <div class="grid-kategori-sistem">
      ${KATEGORI_KAMERA.map((k) => `
        <fieldset class="kartu-kategori-sistem">
          <legend>${esc(k.nama)}</legend>
          <label>Nama jenis sistem CCTV
            <input id="kategori-${k.nilai}-nama" type="text" maxlength="80"
              value="${esc(k.nama)}" oninput="perbaruiPratinjauKategori('${k.nilai}')"></label>
          <label>Kabel yang dipakai
            <textarea id="kategori-${k.nilai}-kabel" rows="2" maxlength="160">${esc(k.kabel)}</textarea></label>
          <label>Media/alat perekam
            <input id="kategori-${k.nilai}-perekam" type="text" maxlength="120"
              value="${esc(k.perekam)}" oninput="perbaruiPratinjauKategori('${k.nilai}')"></label>
          <label>Umumnya dipakai di
            <textarea id="kategori-${k.nilai}-target" rows="2" maxlength="160">${esc(k.target)}</textarea></label>
          <p class="catatan-kecil">Label singkat di laporan:
            <strong id="kategori-${k.nilai}-ringkas">${esc(k.ringkas)}</strong></p>
        </fieldset>`).join("")}
      </div>
      <p class="pengantar">Ketiga nama tidak boleh sama dan semua kolom wajib diisi.
        Label singkat laporan tersusun otomatis dari nama + media perekam
        (keterangan dalam kurung tidak ikut), misalnya nama baru + DVR.</p>
      <p class="aksi-baris">
        <button class="tombol utama besar" type="button"
          onclick="simpanKategoriSistemAdmin(this)">Simpan Nama Jenis Sistem CCTV</button>
        <button class="tombol besar" type="button"
          onclick="resetKategoriSistemAdmin(this)">Kembalikan ke Nama Bawaan</button>
        <a class="tombol" href="#/admin/villa">Batal</a>
      </p>
      <p class="catatan-kecil" id="pesanKategoriSistem"></p>
    </section>`;
  pesanKategoriSistem = "";
  pesanKategoriSistemGagal = false;
  document.title = "Atur Jenis Sistem CCTV — GTG COMPUTER";
  window.scrollTo(0, 0);
}
function perbaruiPratinjauKategori(nilai) {
  const nama = document.getElementById(`kategori-${nilai}-nama`)?.value.trim() || "";
  const perekam = document.getElementById(`kategori-${nilai}-perekam`)?.value.trim() || "";
  const el = document.getElementById(`kategori-${nilai}-ringkas`);
  if (el) el.textContent = ringkasKategori({ nama, perekam }) || "—";
}
async function kirimKategoriSistemAdmin(body, tombol, teksProses) {
  const selesai = mulaiProses("kategori-sistem", tombol, teksProses);
  if (!selesai) return; // klik kedua saat menyimpan: abaikan
  const pesanEl = document.getElementById("pesanKategoriSistem");
  try {
    const hasil = await api("simpan-kategori-sistem", body);
    terapkanKategoriSistem(hasil.kategoriSistem);
    await muatServer();
    pesanKategoriSistem = hasil.pesan;
    pesanKategoriSistemGagal = false;
    halamanAdminKategoriSistem();
  } catch (e) {
    if (pesanEl) pesanEl.textContent = "Gagal: " + e.message;
  } finally { selesai(); }
}
async function simpanKategoriSistemAdmin(tombol) {
  const kategoriSistem = KATEGORI_KAMERA.map((k) => ({
    nilai: k.nilai,
    nama: document.getElementById(`kategori-${k.nilai}-nama`)?.value.trim() || "",
    kabel: document.getElementById(`kategori-${k.nilai}-kabel`)?.value.trim() || "",
    perekam: document.getElementById(`kategori-${k.nilai}-perekam`)?.value.trim() || "",
    target: document.getElementById(`kategori-${k.nilai}-target`)?.value.trim() || "",
  }));
  const pesanEl = document.getElementById("pesanKategoriSistem");
  const kosong = kategoriSistem.find((k) =>
    !k.nama || !k.kabel || !k.perekam || !k.target);
  if (kosong) {
    if (pesanEl) pesanEl.textContent =
      "Semua kolom wajib diisi: nama, kabel yang dipakai, media/alat perekam, dan umumnya dipakai di.";
    return;
  }
  const namaUnik = new Set(kategoriSistem.map((k) => k.nama.toLowerCase()));
  if (namaUnik.size !== kategoriSistem.length) {
    if (pesanEl) pesanEl.textContent =
      "Nama ketiga jenis sistem CCTV tidak boleh sama. Beri nama berbeda supaya admin dan owner tidak bingung.";
    return;
  }
  await kirimKategoriSistemAdmin({ kategoriSistem }, tombol, "Menyimpan…");
}
async function resetKategoriSistemAdmin(tombol) {
  if (!confirm("Kembalikan nama dan keterangan ketiga jenis sistem CCTV ke bawaan? Nama ubahan sendiri akan diganti nama bawaan di admin, owner, dan laporan."))
    return;
  await kirimKategoriSistemAdmin({ reset: true }, tombol, "Mengembalikan…");
}

/* ---------- Admin: Aktivitas Owner (monitoring) ----------
   Khusus admin: durasi sesi, lama tab aktif perkiraan (heartbeat
   60 detik saat tab terlihat), halaman terakhir, perangkat/IP,
   dan riwayat aksi owner. Status "Sedang aktif" adalah PERKIRAAN
   dari aktivitas terakhir (<15 menit), bukan koneksi live persis.
   Tersimpan maksimal 90 hari / 1000 sesi / 2000 aksi; kode owner,
   isi laporan, GPS, catatan rahasia, ketikan tidak dicatat. */
let aktivitasAdmin = { daftar: null, aksi: [], pesan: "", gagal: false,
  memuat: false, cari: "", owner: "", sekarang: "",
  tampilan: bacaTampilanOwner("laporanGtgTampilanAktivitasAdmin") };
function waktuAktivitasTampil(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d)) return "—";
  return d.toLocaleString("id-ID", { timeZone: "Asia/Makassar",
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit" }) + " WITA";
}
function relatifAktivitas(iso) {
  const selisih = Date.now() - Date.parse(iso || "");
  if (!Number.isFinite(selisih)) return "";
  const menit = Math.max(0, Math.floor(selisih / 60000));
  if (menit < 1) return "baru saja";
  if (menit < 60) return menit + " menit lalu";
  const jam = Math.floor(menit / 60);
  if (jam < 24) return jam + " jam lalu";
  return Math.floor(jam / 24) + " hari lalu";
}
function statusAktivitas(e) {
  if (e.keluarPada &&
      Date.parse(e.keluarPada) >= Date.parse(e.terakhirAktif))
    return { teks: "Sudah keluar", kelas: "perhatian" };
  if (Date.now() - Date.parse(e.terakhirAktif) < 15 * 60 * 1000)
    return { teks: "Sedang aktif (perkiraan)", kelas: "normal" };
  return { teks: "Tidak aktif", kelas: "offline" };
}
function labelTujuanAktivitas(tujuan) {
  const t = String(tujuan || "");
  if (t.startsWith("#/a4/")) return "Lembar ringkasan A4";
  if (t.startsWith("#/tanggal/")) return "Ringkasan per tanggal";
  if (t.startsWith("#/villa/")) return "Detail lokasi";
  if (t.startsWith("#/lokasi")) return "Data Lokasi CCTV";
  if (t.startsWith("#/riwayat")) return "Riwayat Laporan";
  if (t.startsWith("#/bermasalah")) return "Tindak lanjut";
  if (t.startsWith("#/cara")) return "Panduan Laporan";
  if (t === "(sesi lama)") return "Sesi lama (sebelum pencatatan)";
  return "Ringkasan Laporan";
}
function durasiTampil(detik) {
  const n = Math.max(0, Math.floor(Number(detik) || 0));
  if (n < 60) return n + " detik";
  const menit = Math.floor(n / 60), sisa = n % 60;
  if (menit < 60) return menit + " menit" + (sisa ? " " + sisa + " detik" : "");
  const jam = Math.floor(menit / 60), sisaMenit = menit % 60;
  return jam + " jam" + (sisaMenit ? " " + sisaMenit + " menit" : "");
}
function durasiSesiDetik(e) {
  const mulai = Date.parse(e.loginPada || "");
  if (!Number.isFinite(mulai)) return null;
  const akhir = Date.parse(e.keluarPada || e.terakhirAktif || "");
  return Number.isFinite(akhir) ? Math.max(0, Math.floor((akhir - mulai) / 1000)) : null;
}
function kunciHariWitaClient(ms) {
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function totalAktifPeriode(daftar, hari) {
  const batas = kunciHariWitaClient(Date.now() - (hari - 1) * 86400000);
  return daftar.reduce((total, e) => total +
    Object.entries(e.aktifHari || {})
      .filter(([h]) => h >= batas)
      .reduce((a, [, d]) => a + (Number(d) || 0), 0), 0);
}
function aktivitasTerfilter() {
  const cari = aktivitasAdmin.cari.trim().toLowerCase();
  return (aktivitasAdmin.daftar || []).filter((e) =>
    (!aktivitasAdmin.owner || e.ownerKey === aktivitasAdmin.owner) &&
    (!cari || [e.nama, e.perangkat, e.ip, e.halamanTerakhir]
      .join(" ").toLowerCase().includes(cari)));
}
function aksiTerfilter() {
  const cari = aktivitasAdmin.cari.trim().toLowerCase();
  return (aktivitasAdmin.aksi || []).filter((a) =>
    (!aktivitasAdmin.owner || a.ownerKey === aktivitasAdmin.owner) &&
    (!cari || [a.nama, a.label, a.konteks]
      .join(" ").toLowerCase().includes(cari)));
}
function aksiSesi(e) {
  return (aktivitasAdmin.aksi || []).filter((a) => a.sesiId === e.id)
    .slice(0, 5);
}
function barisAksiOwner(a) {
  return `<li><span>${esc(waktuAktivitasTampil(a.waktu))}</span>
    <strong>${esc(a.label)}</strong>${a.konteks
      ? ` <span class="ket">— ${esc(a.konteks)}</span>` : ""}</li>`;
}
function infoSesiAktivitas(e) {
  const durasi = durasiSesiDetik(e);
  return {
    status: statusAktivitas(e),
    durasiSesi: durasi === null ? "— (sesi lama)" : durasiTampil(durasi),
    lamaAktif: durasiTampil(e.aktifDetik || 0),
    halaman: e.halamanTerakhir || labelTujuanAktivitas(e.tujuan),
  };
}
function kartuAktivitas(e) {
  const info = infoSesiAktivitas(e);
  const aksi = aksiSesi(e);
  return `<div class="baris-aktivitas kartu-aktivitas">
    <div class="baris-aktivitas-info">
      <strong>${esc(e.nama || "Owner")}</strong>
      <span class="pil ${info.status.kelas}">${info.status.teks}</span>
      <small>Terakhir aktif: ${esc(waktuAktivitasTampil(e.terakhirAktif))}
        (${esc(relatifAktivitas(e.terakhirAktif))})</small>
      <small>Login: ${e.loginPada ? esc(waktuAktivitasTampil(e.loginPada)) : "— (sesi lama)"}
        ${e.keluarPada ? "· Keluar: " + esc(waktuAktivitasTampil(e.keluarPada)) : ""}</small>
      <small>Durasi sesi: <strong>${esc(info.durasiSesi)}</strong> ·
        Lama tab aktif (perkiraan): <strong>${esc(info.lamaAktif)}</strong></small>
      <small>Halaman terakhir: <strong>${esc(info.halaman)}</strong></small>
      ${aksi.length ? `<ul class="aksi-sesi-aktivitas">${aksi.map(barisAksiOwner).join("")}</ul>` : ""}
    </div>
    <div class="baris-aktivitas-alat">
      <strong>${esc(e.perangkat || "Perangkat lain")}</strong>
      <small>IP: ${esc(e.ip || "—")}</small>
    </div>
  </div>`;
}
function daftarAktivitasBaris(e) {
  const info = infoSesiAktivitas(e);
  return `<div class="baris-aktivitas baris-aktivitas-ringkas">
    <div class="baris-aktivitas-info">
      <strong>${esc(e.nama || "Owner")}</strong>
      <span class="pil ${info.status.kelas}">${info.status.teks}</span>
      <small>${esc(info.halaman)} · terakhir aktif ${esc(relatifAktivitas(e.terakhirAktif))}</small>
    </div>
    <div class="baris-aktivitas-alat">
      <strong>${esc(info.lamaAktif)} aktif</strong>
      <small>Sesi ${esc(info.durasiSesi)} · ${esc(e.perangkat || "")}</small>
    </div>
  </div>`;
}
function tabelAktivitas(daftar) {
  return `<p class="petunjuk-geser-tabel">Geser tabel ke samping untuk melihat semua kolom.</p>
  <div class="tabel-owner-rapi tabel-aktivitas-admin"><table>
    <thead><tr><th>Owner</th><th>Status</th><th>Login</th><th>Terakhir Aktif</th>
      <th>Durasi Sesi</th><th>Lama Tab Aktif</th><th>Halaman Terakhir</th>
      <th>Perangkat / IP</th></tr></thead>
    <tbody>${daftar.map((e) => {
      const info = infoSesiAktivitas(e);
      return `<tr><td><strong>${esc(e.nama || "Owner")}</strong></td>
        <td><span class="pil ${info.status.kelas}">${info.status.teks}</span></td>
        <td>${e.loginPada ? esc(waktuAktivitasTampil(e.loginPada)) : "— (sesi lama)"}
          ${e.keluarPada ? `<div class="ket">Keluar ${esc(waktuAktivitasTampil(e.keluarPada))}</div>` : ""}</td>
        <td>${esc(waktuAktivitasTampil(e.terakhirAktif))}
          <div class="ket">${esc(relatifAktivitas(e.terakhirAktif))}</div></td>
        <td>${esc(info.durasiSesi)}</td><td>${esc(info.lamaAktif)}</td>
        <td>${esc(info.halaman)}</td>
        <td>${esc(e.perangkat || "Perangkat lain")}
          <div class="ket">IP: ${esc(e.ip || "—")}</div></td></tr>`;
    }).join("")}</tbody></table></div>`;
}
function gantiTampilanAktivitas(mode) {
  aktivitasAdmin.tampilan = mode;
  try { localStorage.setItem("laporanGtgTampilanAktivitasAdmin", mode); } catch {}
  tandaiTampilanOwner("tampilan-aktivitas", mode);
  gambarDaftarAktivitas();
}
function gambarDaftarAktivitas() {
  const wadah = document.getElementById("daftarAktivitas");
  if (!wadah) return;
  const daftar = aktivitasTerfilter();
  const kosong = `<p class="pengantar">${aktivitasAdmin.daftar?.length
      ? "Tidak ada aktivitas yang cocok dengan pencarian/filter."
      : "Belum ada aktivitas owner tercatat. Pencatatan durasi, halaman, dan aksi mulai sejak fitur ini dibuat; login owner berikutnya akan tampil di sini."}</p>`;
  wadah.innerHTML = !daftar.length ? kosong
    : aktivitasAdmin.tampilan === "tabel" ? tabelAktivitas(daftar)
    : aktivitasAdmin.tampilan === "daftar"
      ? daftar.map(daftarAktivitasBaris).join("")
      : daftar.map(kartuAktivitas).join("");
  const wadahAksi = document.getElementById("aksiTerbaruAktivitas");
  if (wadahAksi) {
    const aksi = aksiTerfilter().slice(0, 30);
    wadahAksi.innerHTML = aksi.length
      ? `<ul class="daftar-aksi-owner">${aksi.map((a) =>
          `<li><span>${esc(waktuAktivitasTampil(a.waktu))}</span>
            <strong>${esc(a.nama || "Owner")}</strong> — ${esc(a.label)}${a.konteks
              ? ` <span class="ket">(${esc(a.konteks)})</span>` : ""}</li>`).join("")}</ul>`
      : `<p class="pengantar">Belum ada aksi owner tercatat pada filter ini.</p>`;
  }
  const ringkas = document.getElementById("ringkasAktivitas");
  if (ringkas && aktivitasAdmin.daftar) {
    const perOwner = new Map();
    for (const e of aktivitasAdmin.daftar)
      if (!perOwner.has(e.ownerKey)) perOwner.set(e.ownerKey, e);
    const sedangAktif = [...perOwner.values()]
      .filter((e) => statusAktivitas(e).kelas === "normal").length;
    ringkas.innerHTML = `
      <span><strong>${sedangAktif}</strong> owner sedang aktif (perkiraan)</span>
      <span><strong>${aktivitasAdmin.daftar.length}</strong> sesi tercatat (tampil ${daftar.length})</span>
      <span>Lama aktif hari ini <strong>${esc(durasiTampil(totalAktifPeriode(aktivitasAdmin.daftar, 1)))}</strong></span>
      <span>7 hari <strong>${esc(durasiTampil(totalAktifPeriode(aktivitasAdmin.daftar, 7)))}</strong></span>`;
  }
}
function halamanAdminAktivitas() {
  document.title = "Aktivitas Owner — GTG COMPUTER";
  const daftar = aktivitasAdmin.daftar || [];
  const owners = [...new Map(daftar.map((e) =>
    [e.ownerKey, e.nama || "Owner"])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], "id"));
  isi.innerHTML = `
  <section class="kartu-form">
    <h1>Aktivitas Owner</h1>
    <p class="pengantar">Monitoring owner khusus admin: kapan login,
      durasi sesi, lama tab aktif, halaman terakhir dibuka, perangkat/IP,
      dan riwayat aksi seperti Print, Unduh, keputusan, dan tanda tangan.
      Lama tab aktif adalah <strong>perkiraan</strong> dari tanda aktif
      tiap 60 detik saat tab owner terbuka dan terlihat; status
      <strong>Sedang aktif</strong> perkiraan dari aktivitas terakhir
      kurang dari 15 menit, bukan koneksi live persis. Riwayat tersimpan
      maksimal <strong>90 hari</strong> (1000 sesi, 2000 aksi); kode owner,
      isi laporan, lokasi GPS, dan ketikan owner tidak dicatat.</p>
    ${aktivitasAdmin.pesan ? `<p class="pesan-backup ${aktivitasAdmin.gagal ? "gagal" : "sukses"}" role="status">${esc(aktivitasAdmin.pesan)}</p>` : ""}
    <div class="ringkas-aktivitas" id="ringkasAktivitas">${aktivitasAdmin.memuat
      ? "Memuat aktivitas owner dari server…" : "Memuat aktivitas owner…"}</div>
    <div class="filter-aktivitas">
      <label>Cari owner / perangkat / IP / halaman
        <input type="search" id="cariAktivitas" autocomplete="off"
          placeholder="mis. nama owner atau Android"
          value="${esc(aktivitasAdmin.cari)}"
          oninput="aktivitasAdmin.cari=this.value;gambarDaftarAktivitas()">
      </label>
      <label>Owner
        <select onchange="aktivitasAdmin.owner=this.value;gambarDaftarAktivitas()">
          <option value="">Semua owner</option>
          ${owners.map(([kunci, nama]) => `<option value="${esc(kunci)}"
            ${aktivitasAdmin.owner === kunci ? "selected" : ""}>${esc(nama)}</option>`).join("")}
        </select>
      </label>
      ${kontrolTampilanOwner({ modeAktif: aktivitasAdmin.tampilan,
        atribut: "tampilan-aktivitas", fungsi: "gantiTampilanAktivitas",
        label: "Tampilan Aktivitas Owner" })}
      <button type="button" class="tombol besar"
        onclick="muatAktivitasAdmin(true)">Muat Ulang</button>
    </div>
    <h2>Sesi Owner</h2>
    <div class="daftar-aktivitas" id="daftarAktivitas"></div>
    <h2>Aksi Owner Terbaru</h2>
    <div id="aksiTerbaruAktivitas"></div>
  </section>`;
  gambarDaftarAktivitas();
  if (!aktivitasAdmin.daftar && !aktivitasAdmin.memuat)
    muatAktivitasAdmin(false);
}
async function muatAktivitasAdmin(gambarUlang) {
  if (aktivitasAdmin.memuat) return;
  aktivitasAdmin.memuat = true;
  try {
    const hasil = await api("aktivitas-owner", {});
    aktivitasAdmin.daftar = hasil.aktivitas || [];
    aktivitasAdmin.aksi = hasil.aksiOwner || [];
    aktivitasAdmin.sekarang = hasil.sekarang || "";
    aktivitasAdmin.pesan = "";
    aktivitasAdmin.gagal = false;
  } catch (e) {
    aktivitasAdmin.pesan = "Aktivitas owner belum terbaca: " + e.message;
    aktivitasAdmin.gagal = true;
    if (!aktivitasAdmin.daftar) aktivitasAdmin.daftar = [];
  } finally {
    aktivitasAdmin.memuat = false;
    if (location.hash === "#/admin/aktivitas") halamanAdminAktivitas();
  }
}

/* ---------- Admin: Backup & Restore + bersihkan semua data ----------
   Backup berisi semua data lokasi, laporan, foto bukti, dan hash
   kode owner buatan sendiri; file-nya disimpan di server privat
   dan bisa diunduh admin. Restore mengganti seluruh data dengan
   isi backup. Bersihkan semua data wajib ketik HAPUS SEMUA dan
   server membuat backup pengaman dulu sebelum menghapus. */
let backupAdmin = { info: null, pesan: "", gagal: false,
  dipilih: "", memuat: false };
function ukuranFileTampil(byte) {
  const n = Number(byte) || 0;
  if (n < 1024) return n + " B";
  if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace(".", ",") + " KB";
  return (n / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}
function waktuBackupTampil(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d)) return "";
  return d.toLocaleString("id-ID", { day: "numeric", month: "short",
    year: "numeric", hour: "2-digit", minute: "2-digit" }) + " WITA";
}
function unduhUrlBackup(url, namaFile) {
  const a = document.createElement("a");
  a.href = url + (url.includes("?") ? "&" : "?") +
    "download=" + encodeURIComponent(namaFile);
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
function halamanAdminBackup() {
  document.title = "Backup & Restore — GTG COMPUTER";
  const info = backupAdmin.info;
  const j = info?.jumlah;
  const daftar = info?.daftarBackup || [];
  isi.innerHTML = `
  <section class="kartu-form">
    <h1>Backup &amp; Restore Data Laporan CCTV</h1>
    <p class="pengantar">Backup menyimpan <strong>semua</strong> data owner, data lokasi CCTV
      (termasuk detail alat dan catatan admin/owner),
      laporan pengecekan, foto bukti, catatan rahasia admin dalam bentuk
      terenkripsi, tanda tangan teknisi dan owner (dokumen
      terkunci ikut kembali), kode owner buatan sendiri, dan nama jenis
      sistem CCTV hasil ubahan admin dalam satu
      file. Riwayat Aktivitas Owner (IP/perangkat) tidak ikut backup dan
      terhapus saat restore/bersihkan semua data. File backup juga tersimpan
      di server privat, jadi bisa direstore
      kapan saja dari halaman ini.</p>
    <div class="peringatan perhatian"><span class="ikon">!</span><div>
      <h3>File backup bersifat pribadi</h3>
      <p>Isinya data pelanggan dan foto bukti. Simpan di tempat aman,
        jangan kirim ke owner atau orang lain.</p></div></div>
    ${backupAdmin.pesan ? `<p class="pesan-backup ${backupAdmin.gagal ? "gagal" : "sukses"}" role="status">${esc(backupAdmin.pesan)}</p>` : ""}
    <h2>Keadaan Data Sekarang</h2>
    ${j ? `<p class="pengantar"><strong>${j.owner || 0}</strong> owner ·
      <strong>${j.villa}</strong> lokasi CCTV ·
      <strong>${j.kamera}</strong> kamera · <strong>${j.cek}</strong> laporan ·
      <strong>${j.foto}</strong> foto bukti</p>`
      : `<p class="pengantar">${backupAdmin.memuat ? "Memuat keadaan data dari server…" : "Keadaan data belum terbaca dari server."}</p>`}
    <p class="aksi-baris">
      <button type="button" class="tombol utama besar" onclick="buatBackupAdmin(this)">Buat &amp; Unduh Backup Sekarang</button>
      <button type="button" class="tombol besar" onclick="muatInfoBackup(true)">Muat Ulang</button>
    </p>
    <h2>Backup Tersimpan di Server</h2>
    ${daftar.length ? `<div class="daftar-backup">${daftar.map((b) => `
      <div class="baris-backup ${backupAdmin.dipilih === b.namaFile ? "dipilih" : ""}">
        <div class="baris-backup-info"><strong>${esc(b.namaFile)}</strong>
          <small>${esc(waktuBackupTampil(b.dibuatPada))} · ${ukuranFileTampil(b.ukuran)}</small></div>
        <div class="baris-backup-aksi">
          <button type="button" class="tombol kecil" onclick="unduhBackupAdmin('${esc(b.namaFile)}', this)">Unduh</button>
          <button type="button" class="tombol kecil" onclick="pilihBackupRestore('${esc(b.namaFile)}')">Pilih untuk Restore</button>
        </div>
      </div>`).join("")}</div>`
      : `<p class="pengantar">Belum ada backup tersimpan di server. Buat backup pertama dengan tombol di atas.</p>`}
  </section>

  <section class="kartu-form" style="margin-top:18px">
    <h2>Restore Data dari Backup</h2>
    <p class="pengantar">Restore <strong>mengganti seluruh data sekarang</strong>
      dengan isi backup (owner, lokasi + detail alat/catatan, laporan, foto,
      tanda tangan, kode owner, dan nama jenis
      sistem CCTV kembali seperti
      saat backup dibuat). Sebelum restore, server otomatis membuat backup
      keadaan sekarang, jadi masih bisa kembali bila salah pilih.</p>
    <label>Backup dari server yang dipilih
      <input type="text" id="backupDipilih" readonly
        value="${esc(backupAdmin.dipilih)}"
        placeholder="Pilih dari daftar backup di atas, atau unggah file di bawah">
    </label>
    <label>Atau unggah file backup (.json) dari komputer/HP
      <input type="file" id="fileBackupRestore" accept=".json,application/json">
      <small>File backup besar (banyak foto) lebih aman direstore dari daftar
        backup server di atas.</small>
    </label>
    <label>Ketik RESTORE untuk konfirmasi
      <input type="text" id="konfirmasiRestore" autocomplete="off"
        placeholder="RESTORE" oninput="cekTombolRestore()">
    </label>
    <p class="aksi-baris">
      <button type="button" id="tombolRestore" class="tombol teal besar" disabled
        onclick="jalankanRestoreAdmin(this)">Restore Data Sekarang</button>
    </p>
  </section>

  <section class="kartu-form zona-bahaya">
    <h2>Bersihkan Semua Data (Buat Ulang dari Awal)</h2>
    <p class="pengantar">Menghapus <strong>semua</strong> data owner, data lokasi CCTV
      (termasuk detail alat dan catatan), laporan, foto bukti, tanda tangan owner,
      catatan rahasia admin, riwayat Aktivitas Owner, dan kode owner. Tanda tangan teknisi tersimpan
      tetap disimpan.
      Sesudahnya data dibuat ulang dari
      awal. Kode admin tetap sama.</p>
    <div class="peringatan offline"><span class="ikon">!</span><div>
      <h3>Backup pengaman dibuat otomatis dulu</h3>
      <p>Server wajib membuat backup lengkap sebelum menghapus. Bila backup
        gagal, penghapusan dibatalkan. Backup pengaman tetap tersimpan di
        daftar backup server dan bisa direstore.</p></div></div>
    <label>Ketik HAPUS SEMUA untuk konfirmasi
      <input type="text" id="konfirmasiHapusSemua" autocomplete="off"
        placeholder="HAPUS SEMUA" oninput="cekTombolHapusSemua()">
    </label>
    <p class="aksi-baris">
      <button type="button" id="tombolHapusSemua" class="tombol bahaya besar" disabled
        onclick="jalankanHapusSemuaAdmin(this)">Bersihkan Semua Data</button>
    </p>
  </section>`;
  if (!info && !backupAdmin.memuat) muatInfoBackup(false);
}
async function muatInfoBackup(gambarUlang) {
  if (backupAdmin.memuat) return;
  backupAdmin.memuat = true;
  try {
    backupAdmin.info = await api("backup-info", {});
  } catch (e) {
    backupAdmin.pesan = "Keadaan data/backup belum terbaca: " + e.message;
    backupAdmin.gagal = true;
  } finally {
    backupAdmin.memuat = false;
    if (location.hash === "#/admin/backup") halamanAdminBackup();
  }
}
function pesanBackup(pesan, gagal) {
  backupAdmin.pesan = pesan;
  backupAdmin.gagal = !!gagal;
}
async function sesudahBackupBerubah(pesan) {
  pesanBackup(pesan, false);
  backupAdmin.info = null;
  backupAdmin.dipilih = "";
  await muatServer(); // data lokasi/laporan di halaman lain ikut segar
  await muatInfoBackup(true);
  window.scrollTo(0, 0);
}
async function buatBackupAdmin(tombol) {
  const selesai = mulaiProses("backup-buat", tombol, "Membuat backup…");
  if (!selesai) return;
  try {
    const hasil = await api("backup-buat", {});
    if (hasil.urlUnduh) unduhUrlBackup(hasil.urlUnduh, hasil.namaFile);
    await sesudahBackupBerubah(hasil.pesan +
      ` File: ${hasil.namaFile} (${ukuranFileTampil(hasil.ukuran)}).`);
  } catch (e) {
    pesanBackup("Backup gagal: " + e.message, true);
    halamanAdminBackup();
  } finally { selesai(); }
}
async function unduhBackupAdmin(namaFile, tombol) {
  const selesai = mulaiProses("backup-unduh", tombol, "Menyiapkan…");
  if (!selesai) return;
  try {
    const hasil = await api("backup-unduh", { namaFile });
    unduhUrlBackup(hasil.urlUnduh, hasil.namaFile);
  } catch (e) {
    pesanBackup("Unduh backup gagal: " + e.message, true);
    halamanAdminBackup();
  } finally { selesai(); }
}
function pilihBackupRestore(namaFile) {
  backupAdmin.dipilih = namaFile;
  halamanAdminBackup();
  document.getElementById("konfirmasiRestore")?.focus();
}
function cekTombolRestore() {
  const tombol = document.getElementById("tombolRestore");
  const konfirmasi = document.getElementById("konfirmasiRestore");
  if (tombol && konfirmasi)
    tombol.disabled = konfirmasi.value.trim() !== "RESTORE";
}
function cekTombolHapusSemua() {
  const tombol = document.getElementById("tombolHapusSemua");
  const konfirmasi = document.getElementById("konfirmasiHapusSemua");
  if (tombol && konfirmasi)
    tombol.disabled = konfirmasi.value.trim() !== "HAPUS SEMUA";
}
async function jalankanRestoreAdmin(tombol) {
  const konfirmasi = document.getElementById("konfirmasiRestore")?.value.trim();
  if (konfirmasi !== "RESTORE") return;
  const file = document.getElementById("fileBackupRestore")?.files?.[0];
  const namaFile = backupAdmin.dipilih;
  if (!file && !namaFile) {
    pesanBackup("Pilih backup dari daftar server atau unggah file backup dulu.", true);
    halamanAdminBackup();
    return;
  }
  if (file && file.size > 4 * 1024 * 1024) {
    pesanBackup("File backup itu lebih dari 4 MB, terlalu besar diunggah dari " +
      "browser. Restore dari daftar backup tersimpan di server di atas.", true);
    halamanAdminBackup();
    return;
  }
  const selesai = mulaiProses("restore-backup", tombol, "Merestore data…");
  if (!selesai) return;
  try {
    let body = { konfirmasi, namaFile };
    if (file) {
      let isiBackup;
      try { isiBackup = JSON.parse(await file.text()); }
      catch { throw new Error("File yang diunggah bukan file backup JSON yang sah."); }
      body = { konfirmasi, isiBackup };
    }
    const hasil = await api("restore-backup", body);
    await sesudahBackupBerubah(hasil.pesan);
  } catch (e) {
    pesanBackup("Restore gagal: " + e.message, true);
    halamanAdminBackup();
  } finally { selesai(); }
}
async function jalankanHapusSemuaAdmin(tombol) {
  const konfirmasi =
    document.getElementById("konfirmasiHapusSemua")?.value.trim();
  if (konfirmasi !== "HAPUS SEMUA") return;
  const selesai = mulaiProses("hapus-semua-data", tombol,
    "Membackup lalu membersihkan…");
  if (!selesai) return;
  try {
    const hasil = await api("hapus-semua-data", { konfirmasi });
    await sesudahBackupBerubah(hasil.pesan);
  } catch (e) {
    pesanBackup("Bersihkan semua data gagal: " + e.message, true);
    halamanAdminBackup();
  } finally { selesai(); }
}

/* ---------- Cara membaca ---------- */
function halamanCara() {
  const isiCara = sesi?.peran === "admin"
    ? `<ol>
      <li><strong>Ringkasan</strong> menampilkan jadwal terdekat, lokasi sudah/belum dicek,
        lokasi bermasalah, dan keputusan owner yang masuk.</li>
      <li><strong>Input Pengecekan</strong> untuk mencatat hasil pengecekan tiap tanggal 16 dan 30/1.</li>
      <li><strong>Data Owner</strong> dibuat dulu: tambah owner, nomor WhatsApp, catatan admin,
        dan kode aksesnya (otomatis atau buatan sendiri), sebelum lokasi/kamera ada.</li>
      <li><strong>Data Lokasi CCTV</strong> menampilkan daftar lokasi terlebih dahulu (tampilan kartu/daftar/tabel bisa diganti); tombol + Tambah Lokasi untuk mendaftarkan lokasi baru dengan memilih owner dari Data Owner, jenis sistem, detail alat (perangkat, penyimpanan, aplikasi/akun), catatan untuk owner, dan catatan admin terpisah. Edit/hapus lokasi dan tombol kecil Pratinjau Owner dari daftar itu.</li>
      <li><strong>Laporan Pengecekan</strong> berisi tab Semua Laporan, Laporan per Tanggal (satu lembar
        ringkas A4 seluruh lokasi CCTV pada tanggal tersebut), Semua Lokasi CCTV, dan Tindak Lanjut.</li>
      <li><strong>Atur Jenis Sistem CCTV</strong> (dari Data Lokasi CCTV) untuk
        mengubah sendiri nama dan keterangan kabel, media/alat perekam, dan
        umumnya dipakai di ketiga jenis sistem; nama baru tampil sama di admin,
        owner, dan laporan.</li>
      <li><strong>Tanda Tangan Teknisi</strong> digambar sekali di Ringkasan Admin,
        tersimpan, dan tampil otomatis di laporan ringkas, detail, dan A4.
        Owner tanda tangan sendiri (gambar di HP) sesudah masuk; sesudah itu
        dokumen tanggal tersebut terkunci dan tidak bisa diedit lagi.</li>
      <li><strong>Catatan Rahasia Admin</strong> di form Data Lokasi CCTV untuk
        username/password per lokasi: hanya admin, tersimpan terenkripsi,
        dibuka dengan tombol Lihat/Salin, tidak pernah tampil ke owner.</li>
      <li><strong>Aktivitas Owner</strong> memonitoring durasi sesi, lama
        tab aktif perkiraan, halaman terakhir, riwayat aksi, perangkat/
        browser, IP, dan terakhir aktif (khusus admin, tersimpan maksimal
        90 hari; status sedang aktif adalah perkiraan dari aktivitas
        terakhir, bukan koneksi live persis).</li>
      <li><strong>Backup &amp; Restore</strong> untuk membuat dan mengunduh backup
        seluruh data, merestore data dari backup, dan membersihkan semua data
        (wajib ketik HAPUS SEMUA; backup pengaman dibuat otomatis dulu).</li>
      <li><strong>Pratinjau Tampilan Owner</strong> bukan menu utama: tombol kecil
        setelah laporan tersimpan dan pada Data Lokasi CCTV, untuk mengecek tampilan
        rapi yang dilihat owner.</li>
    </ol>`
    : `<ol>
      <li><strong>Ringkasan Laporan</strong> tampil paling atas setiap Anda masuk:
        status keseluruhan Normal / Perlu Perhatian / Ada Masalah, ringkasan
        per tanggal, dan hasil pengecekan tiap lokasi CCTV. Tanggal laporan
        dapat dipilih pada kartu ringkasan; tanggal terbaru menjadi pilihan awal.</li>
      <li><strong>Detail lokasi:</strong> pilih nama lokasi pada ringkasan untuk
        membuka detail lokasi tersebut: rekomendasi, kondisi tiap kamera,
        hasil rekaman, pantauan dari HP, dan foto bukti pengecekan.</li>
      <li><strong>Data Lokasi CCTV</strong> menampilkan lokasi CCTV milik Anda:
        area, jenis sistem, jumlah dan nama kamera, perangkat terpasang,
        media penyimpanan, catatan, serta status dan tanggal pengecekan terakhir.</li>
      <li><strong>Arti kondisi:</strong> Normal = berfungsi baik. Perlu Perhatian = masih
        berfungsi, perlu dipantau atau ditindaklanjuti. Ada Masalah = tidak berfungsi dan perlu perbaikan.</li>
      <li><strong>Riwayat Laporan</strong> untuk membuka hasil pengecekan tanggal sebelumnya.</li>
      <li><strong>Setuju / Ditunda</strong> pada rekomendasi untuk memberi keputusan ke teknisi.</li>
      <li><strong>Tanda Tangan Owner:</strong> laporan tetap bisa dicek tanpa tanda
        tangan. Bila sudah selesai membaca, Anda bisa tanda tangan (gambar di HP)
        pada lembar ringkasan A4 atau detail lokasi sebagai bukti menerima laporan.
        Sesudah tanda tangan, dokumen tanggal itu terkunci dan tidak bisa diedit lagi.</li>
      <li><strong>Unduh Ringkasan Laporan</strong> untuk membuka lembar ringkasan tanggal terpilih ukuran kertas A4
        berisi seluruh lokasi CCTV Anda pada tanggal yang sama. Pada lembar tersebut,
        pilih <strong>Print</strong> atau <strong>Unduh</strong>.</li>
    </ol>`;
  isi.innerHTML = `<section class="kartu-cara">
    <h1>Panduan Laporan Pengecekan CCTV</h1>
    ${isiCara}
    <p>Apabila terdapat pertanyaan mengenai hasil pengecekan, silakan Hubungi Kami melalui WhatsApp <a href="${KONTAK.whatsappLink}" target="_blank" rel="noopener">${KONTAK.whatsappTampil}</a>.</p>
    <p><a class="tombol utama" href="#/">&larr; Kembali</a></p></section>`;
  document.title = "Panduan Laporan Pengecekan CCTV — GTG COMPUTER";
}

/* ---------- Masuk / keluar ---------- */
function halamanMasuk() {
  if (!sesi) { halamanTamu(); return; }
  isi.innerHTML = `<section class="kartu-cara"><h1>Sudah Masuk Laporan</h1>
    <p>Kamu masuk sebagai <strong>${sesi.peran === "admin" ? "Admin/Teknisi GTG" : "Owner " + esc(sesi.nama)}</strong>.</p>
    <p class="aksi-baris"><a class="tombol utama" href="${sesi.peran === "admin" ? "/admin" : "#/"}">${sesi.peran === "admin" ? "Ringkasan Admin" : "Ringkasan Laporan"}</a>
    ${sesi.peran === "admin"
      ? '<a class="tombol" href="#/laporan">Laporan Pengecekan</a><a class="tombol" href="#/admin">Input Pengecekan</a>'
      : '<a class="tombol" href="#/riwayat">Riwayat Laporan</a>'}
    <button class="tombol" type="button" onclick="keluar(this)">Keluar</button></p></section>`;
  document.title = "Masuk Laporan Pengecekan CCTV — GTG COMPUTER";
}
async function masuk(tombol, modeAdmin) {
  const selesai = mulaiProses("masuk", tombol, "Memeriksa…");
  if (!selesai) return; // klik/Enter kedua saat login: abaikan
  try {
    const kode = document.getElementById("kodeMasuk").value.trim();
    const pesan = document.getElementById("pesanMasuk");
    if (!kode) { pesan.textContent = modeAdmin ? "Kode admin wajib diisi." : "Kode owner wajib diisi."; return; }
    pesan.textContent = "Memeriksa kode…";
    try {
      await api(modeAdmin ? "masuk-admin" : "masuk",
        { kode, tujuan: modeAdmin ? "" : (tautanSesudahMasuk || location.hash) });
      await muatServer();
      if (modeAdmin) { location.href = "/admin"; return; }
      // Kembali ke tautan laporan yang tadi dibuka (mis. #/a4/<iso>
      // dari WhatsApp); hash-nya memang masih itu, jadi cukup arahkan
      // ulang sesudah sesi owner ada. Tanpa tautan khusus: beranda.
      const tujuan = tautanSesudahMasuk;
      tautanSesudahMasuk = "";
      location.hash = tujuan || "#/";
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
    if (location.pathname.startsWith("/admin")) { location.href = "/"; return; }
    location.hash = "#/";
    arahkan();
  } finally { selesai(); }
}

/* ---------- Pengarah + menu ---------- */
function arahkan() {
  perbaruiMenu();
  const b = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const peran = sesi?.peran || "tamu";
  const diAdmin = location.pathname.startsWith("/admin");
  // /admin hanya admin: tamu/owner berhenti di layar Masuk Admin.
  if (diAdmin && peran !== "admin" && b[0] !== "masuk") { halamanMasukAdmin(); tutupMenu(); return; }
  if (peran === "tamu") {
    // Halaman awal tamu hanya kode owner: laporan, contoh, tanggal,
    // dan detail tidak ditampilkan sama sekali sebelum masuk.
    if (b[0] === "admin" || b[0] === "dashboard" || b[0] === "lihat-owner")
      halamanMasukAdmin();
    else {
      // Ingat tautan laporan owner yang dibuka (A4/tanggal/detail/
      // bermasalah/riwayat) supaya sesudah login owner langsung
      // sampai ke laporan itu, tidak terlempar ke beranda.
      if (["a4", "tanggal", "bermasalah", "villa", "lokasi", "riwayat", "cara"].includes(b[0]))
        tautanSesudahMasuk = location.hash;
      halamanTamu();
    }
    tutupMenu();
    return;
  }
  if (b[0] === "cara") halamanCara();
  else if (b[0] === "masuk") halamanMasuk();
  else if (b[0] === "admin") {
    if (peran !== "admin") halamanMasukAdmin();
    else if (b[1] === "backup") halamanAdminBackup();
    else if (b[1] === "aktivitas") halamanAdminAktivitas();
    else if (b[1] === "owner" && b[2] === "baru") halamanAdminOwnerBaru();
    else if (b[1] === "owner" && b[2]) halamanAdminEditOwner(b[2]);
    else if (b[1] === "owner") halamanAdminOwner();
    else if (b[1] === "kategori-cctv") halamanAdminKategoriSistem();
    else if (b[1] === "villa" && b[2] === "baru") halamanAdminVillaBaru();
    else if (b[1] === "villa" && b[2]) halamanAdminEditVilla(b[2]);
    else if (b[1] === "villa") halamanAdminVilla();
    else halamanAdmin();
  }
  else if (b[0] === "dashboard" || (diAdmin && !b.length)) {
    if (peran !== "admin") halamanMasukAdmin();
    else halamanDashboardAdmin();
  }
  else if (b[0] === "lihat-owner") {
    if (peran !== "admin") halamanMasukAdmin();
    else halamanLihatOwner(b[1], b[2], b[3]);
  }
  else if (b[0] === "villa" && b[1]) {
    if (peran === "owner" && !semuaVilla().some((v) => v.id === b[1]))
      halamanOwnerBeranda();
    else halamanDetail(b[1], b[2] || "");
  }
  else if (peran === "owner") {
    // Owner hanya melihat lokasi-lokasi miliknya (satu kode, banyak lokasi).
    // Beranda owner: hasil cek terbaru paling atas, bisa dipilih per
    // tanggal laporan (#/tanggal/<iso>, tanggal terbaru urutan pertama).
    if (b[0] === "lokasi") halamanDataLokasiOwner();
    else if (b[0] === "riwayat") halamanRiwayatOwner();
    else if (b[0] === "a4") halamanOwnerA4(semuaVilla(), b[1] || "", {
      namaOwner: sesi?.nama || "",
    });
    else if (b[0] === "bermasalah") halamanOwnerBeranda(b[1] || "", "bermasalah");
    else if (b[0] === "tanggal" && b[1]) halamanOwnerBeranda(b[1]);
    else halamanOwnerBeranda();
  }
  else if (b[0] === "laporan" && b[1] === "bermasalah") halamanKameraBermasalahAdmin(b[2] || "");
  else if (b[0] === "laporan" && b[1] === "tanggal") halamanDaftarTanggal();
  else if (b[0] === "laporan" && b[1] === "villa") halamanSemuaVilla();
  else if (b[0] === "laporan") halamanBeranda();
  else if (b[0] === "tanggal" && b[1]) halamanTanggal(b[1]);
  else if (b[0] === "tanggal") halamanDaftarTanggal();
  else if (b[0] === "semua") halamanSemuaVilla();
  else halamanBeranda(); // admin: semua laporan
  catatHalamanOwnerDibuka();
  tutupMenu();
}
window.addEventListener("hashchange", arahkan);
// Klik logo/Home saat hash sudah sama tidak memicu hashchange,
// jadi dulu terasa tidak terjadi apa-apa/kosong: gambar ulang
// beranda dan kembali ke atas.
document.querySelector(".merek")?.addEventListener("click", (e) => {
  const tujuan = sesi?.peran === "admin" ? "/admin" : "#/";
  if (tujuan === "#/" && ["", "#", "#/"].includes(location.hash) &&
      !location.pathname.startsWith("/admin")) {
    e.preventDefault();
    arahkan();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
});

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
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { tutupMenu(); tutupSheetBuatBaru(); } });

try { if (localStorage.getItem("laporanGtgSidebarCiut") === "1") document.body.classList.add("sidebar-ciut"); } catch (e) {}
gambarTombolCiutkan();
// Muat sesi + data asli dulu, baru tampilkan halaman.
isi.innerHTML = `<section class="kartu-form memuat-awal" role="status">
  <span class="spinner-muat" aria-hidden="true"></span>
  <div><strong>Memuat halaman laporan CCTV…</strong>
  <p class="catatan-kecil">Mengambil sesi dan data lokasi dari server.
    Biasanya beberapa detik; bila lebih dari 15 detik, periksa internet
    lalu muat ulang.</p></div></section>`;
muatServer().then(arahkan);
