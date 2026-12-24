// ============================================================
// API SERVER LAPORAN CCTV GTG — Vercel (utama) + Cloudflare (cadangan)
// ------------------------------------------------------------
// Satu handler yang sama dipakai dua tempat supaya tidak ada dua
// logika yang bisa berbeda: Vercel memanggil file ini langsung,
// Cloudflare Pages Functions memanggilnya lewat adaptor tipis di
// functions/api/laporan.js. Database Supabase + bucket foto sama,
// jadi data tidak dobel.
// Kunci service_role HANYA dibaca dari env server ini,
// tidak pernah dikirim ke browser. Browser owner/admin memanggil
// endpoint ini; tabel laporan_* di Supabase tetap terkunci RLS.
//
// Env Vercel yang wajib (diisi Diyan sendiri, jangan di chat):
//   SUPABASE_URL                alamat project Supabase GTG
//   SUPABASE_SERVICE_ROLE_KEY   kunci service_role (rahasia)
//   LAPORAN_KODE_ADMIN          kode login admin pilihan Diyan
//                               (minimal 8 karakter)
//
// Login owner: satu kode per owner. Admin bisa membuat kode owner
// sendiri yang mudah diingat owner (Data Lokasi -> Kode Owner), atau
// memakai kode otomatis GTG-XXXX-XXXX-XXXX. Owner memasukkan kode
// itu di halaman awal; kode tersebut membuka semua lokasi CCTV
// dengan nama owner yang sama, dan hanya lokasi itu.
// Admin GTG masuk terpisah lewat /admin.
// ============================================================

// Di Vercel crypto diambil dari Node; di Cloudflare adaptor
// menyuntikkannya lewat globalThis sebelum file ini dimuat,
// karena bundel ESM Cloudflare tidak mendukung require().
const crypto = globalThis.__LAPORAN_CRYPTO || require("node:crypto");

// Env dibaca ulang tiap permintaan: di Vercel dari process.env,
// di Cloudflare dari binding yang diteruskan adaptor (aturEnv).
// Nilai ketiga env WAJIB persis sama di Vercel dan Cloudflare,
// kalau tidak sesi/kode owner/Catatan Rahasia tidak bisa dibuka
// di web cadangan.
let SUPABASE_URL = "";
let SERVICE_KEY = "";
let KODE_ADMIN = "";
function aturEnv(env) {
  const sumber = env || (typeof process !== "undefined" ? process.env : {}) || {};
  SUPABASE_URL = String(sumber.SUPABASE_URL || "").replace(/\/+$/, "");
  SERVICE_KEY = String(sumber.SUPABASE_SERVICE_ROLE_KEY || "");
  KODE_ADMIN = String(sumber.LAPORAN_KODE_ADMIN || "");
}
aturEnv();
const BUCKET_FOTO = "laporan-foto";
const FOTO_MAKS_PER_LAPORAN = 12; // batas foto bukti per laporan lokasi
const NAMA_COOKIE = "laporan_gtg_sesi";
const SESI_HARI = 30;

/* ---------- Util dasar ---------- */
function sha256(teks) {
  return crypto.createHash("sha256")
    .update(Buffer.isBuffer(teks) ? teks : String(teks)).digest();
}
// Rahasia penanda tangan sesi diturunkan dari service_role,
// jadi tidak perlu env tambahan. Bila service_role diganti,
// semua sesi + kode owner lama otomatis tidak berlaku.
function rahasiaSesi() {
  return sha256("laporan-gtg-sesi:" + SERVICE_KEY);
}
function samaAman(a, b) {
  const ha = sha256(a), hb = sha256(b);
  return crypto.timingSafeEqual(ha, hb);
}
function kirim(res, status, isi, headerTambahan) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...(headerTambahan || {}),
  });
  res.end(JSON.stringify(isi));
}
function bacaBody(req) {
  // Adaptor Cloudflare sudah membaca body sebagai teks (req.bodyTeks).
  if (typeof req.bodyTeks === "string") {
    if (req.bodyTeks.length > 6 * 1024 * 1024)
      return Promise.reject(new Error("body terlalu besar"));
    try { return Promise.resolve(req.bodyTeks ? JSON.parse(req.bodyTeks) : {}); }
    catch { return Promise.reject(new Error("body bukan JSON")); }
  }
  return new Promise((selesai, gagal) => {
    let data = "";
    req.on("data", (potong) => {
      data += potong;
      if (data.length > 6 * 1024 * 1024) { gagal(new Error("body terlalu besar")); req.destroy(); }
    });
    req.on("end", () => {
      try { selesai(data ? JSON.parse(data) : {}); }
      catch { gagal(new Error("body bukan JSON")); }
    });
    req.on("error", gagal);
  });
}

/* ---------- Sesi (cookie bertanda tangan) ---------- */
function buatCookieSesi(sesi) {
  const payload = Buffer.from(JSON.stringify({
    ...sesi, exp: Date.now() + SESI_HARI * 24 * 60 * 60 * 1000,
  })).toString("base64url");
  const tanda = crypto.createHmac("sha256", rahasiaSesi())
    .update(payload).digest("base64url");
  return `${NAMA_COOKIE}=${payload}.${tanda}; Path=/; HttpOnly; Secure; ` +
    `SameSite=Lax; Max-Age=${SESI_HARI * 24 * 60 * 60}`;
}
function bacaSesi(req) {
  const cookie = req.headers.cookie || "";
  const cocok = cookie.split(";").map((s) => s.trim())
    .find((s) => s.startsWith(NAMA_COOKIE + "="));
  if (!cocok) return null;
  const [payload, tanda] = cocok.slice(NAMA_COOKIE.length + 1).split(".");
  if (!payload || !tanda) return null;
  const tandaBenar = crypto.createHmac("sha256", rahasiaSesi())
    .update(payload).digest("base64url");
  if (!samaAman(tanda, tandaBenar)) return null;
  try {
    const sesi = JSON.parse(Buffer.from(payload, "base64url").toString());
    if (!sesi.exp || sesi.exp < Date.now()) return null;
    if (sesi.peran !== "admin" && sesi.peran !== "owner") return null;
    return sesi;
  } catch { return null; }
}

/* ---------- Kode owner: satu kode untuk semua lokasinya ---------- */
// Owner dikenali dari nama owner pada data lokasi. Semua lokasi dengan
// nama owner yang sama memakai satu kode dan terbuka bersama. Kode
// diturunkan dari rahasia server + nama owner ternormalisasi, jadi
// admin bisa menampilkannya kapan saja tanpa menyimpan kode di
// database. Bila nama owner kosong, kode lama per lokasi dipakai.
function kunciOwner(namaOwner) {
  return String(namaOwner || "")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\s+/g, " ");
}
function buatKodeOwner(bahan) {
  const h = crypto.createHmac("sha256", rahasiaSesi())
    .update(bahan).digest();
  const abjad = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let kode = "";
  for (let i = 0; i < 12; i++) kode += abjad[h[i] % abjad.length];
  return `GTG-${kode.slice(0, 4)}-${kode.slice(4, 8)}-${kode.slice(8, 12)}`;
}
function kodeOwnerUntuk(villa) {
  const kunci = kunciOwner(villa?.owner_nama || villa?.owner);
  return kunci
    ? buatKodeOwner("owner-group:" + kunci)
    : buatKodeOwner("owner:" + (villa?.id || villa));
}
// Kode lama per lokasi tetap diterima saat login, lalu sesi langsung
// diperluas ke semua lokasi milik owner yang sama.
function kodeOwnerLama(villaId) {
  return buatKodeOwner("owner:" + villaId);
}
function villaMilikOwner(villas, sesi) {
  if (sesi.ownerKey) {
    return villas.filter((v) => kunciOwner(v.owner_nama) === sesi.ownerKey);
  }
  const awal = villas.find((v) => v.id === sesi.villaId);
  const kunci = kunciOwner(awal?.owner_nama);
  return kunci
    ? villas.filter((v) => kunciOwner(v.owner_nama) === kunci)
    : villas.filter((v) => v.id === sesi.villaId);
}

/* ---------- Kode owner buatan admin (mudah diingat) ----------
   Admin bisa membuat kode sendiri per owner, misalnya gabungan kata
   + angka yang mudah diingat owner. Yang disimpan HANYA hash HMAC
   (kunci rahasia server) di app_settings Supabase GTG yang sudah
   ada, kunci "laporan_owner_kode": { ownerKey: {hash, nama, diubah} }.
   Kode aslinya tidak pernah disimpan/ditampilkan lagi; admin yang
   lupa tinggal mengganti kode baru. Satu kode hanya untuk satu
   owner (unik), tidak boleh sama dengan kode admin, dan begitu kode
   buatan sendiri aktif, kode otomatis owner itu tidak berlaku lagi
   (jadi mengganti kode benar-benar mencabut kode lama). */
const KUNCI_SETTING_KODE_OWNER = "laporan_owner_kode";
function normalisasiKodeCustom(kode) {
  // Huruf besar/kecil tidak dibedakan supaya owner tidak salah ketik.
  return String(kode || "").trim().replace(/\s+/g, " ").toUpperCase();
}
function hashKodeCustom(kode) {
  return crypto.createHmac("sha256", rahasiaSesi())
    .update("owner-custom:" + normalisasiKodeCustom(kode)).digest("hex");
}
function pesanKodeCustomTidakSah(kode) {
  const k = normalisasiKodeCustom(kode);
  if (k.length < 8 || k.length > 40)
    return "Kode owner buatan sendiri harus 8-40 karakter, misalnya gabungan kata dan angka yang mudah diingat owner.";
  if (!/^[A-Z0-9][A-Z0-9 ._-]*$/.test(k))
    return "Kode owner hanya boleh huruf, angka, spasi, titik, garis bawah, dan tanda hubung.";
  if (!/[A-Z]/.test(k) || !/[0-9]/.test(k))
    return "Kode owner harus ada huruf dan angkanya, misalnya LokasiBudi2026, supaya tidak mudah ditebak.";
  const lemah = ["12345678", "123456789", "PASSWORD1", "QWERTY123",
    "ABCDEFG1", "OWNER123", "VILLA123", "GTG12345"];
  if (lemah.includes(k.replace(/[^A-Z0-9]/g, "")) || /^(.)\1+$/.test(k))
    return "Kode owner itu terlalu mudah ditebak. Buat gabungan kata dan angka lain.";
  return "";
}
// null = penyimpanan tidak terbaca (tabel app_settings belum ada):
// login tetap jalan dengan kode otomatis, simpan kode custom ditolak
// dengan pesan jelas, bukan diam-diam gagal.
async function bacaKodeCustom() {
  try {
    const baris = await rest(
      `app_settings?select=value&key=eq.${KUNCI_SETTING_KODE_OWNER}`);
    if (!baris.length) return {};
    const nilai = typeof baris[0].value === "string"
      ? JSON.parse(baris[0].value || "{}") : (baris[0].value || {});
    const peta = {};
    for (const [kunci, isi] of Object.entries(nilai || {})) {
      if (isi && typeof isi.hash === "string" && isi.hash)
        peta[kunci] = { hash: isi.hash, nama: String(isi.nama || ""),
          diubah: String(isi.diubah || "") };
    }
    return peta;
  } catch (e) {
    // Tabel app_settings memang belum ada = belum ada kode buatan
    // sendiri yang tersimpan, jadi aman dianggap kosong. Kesalahan
    // lain = tidak terbaca (null), pemanggil harus berhati-hati.
    if (/app_settings|relation|does not exist|schema cache/i.test(e.message))
      return {};
    return null;
  }
}
async function simpanKodeCustom(peta) {
  await rest("app_settings?on_conflict=key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ key: KUNCI_SETTING_KODE_OWNER,
      value: JSON.stringify(peta) }),
  });
}
// Info kode yang sedang berlaku untuk satu lokasi/owner.
async function infoKodeOwner(villa) {
  const ownerKey = kunciOwner(villa?.owner_nama || villa?.owner);
  const peta = ownerKey ? await bacaKodeCustom() : {};
  const customAktif = !!(ownerKey && peta && peta[ownerKey]);
  return { ownerKey, customAktif,
    kodeOwner: customAktif ? "" : kodeOwnerUntuk(villa) };
}

/* ---------- Versi sesi owner: ganti kode = sesi lama putus ----------
   Cookie sesi owner membawa nomor versi (sv per owner + gv global)
   saat login. Setiap kode owner diganti/dihapus, nama owner diganti,
   owner dihapus, atau data direstore/dibersihkan, versinya dinaikkan
   di app_settings kunci "laporan_versi_sesi_owner" (tanpa SQL baru),
   sehingga perangkat yang sudah masuk dengan kode lama langsung
   tidak berlaku lagi dan wajib masuk memakai kode baru. Sesi lama
   sebelum fitur ini (tanpa sv/gv) dianggap versi 0, jadi tidak
   terputus saat deploy, tetapi terputus pada ganti kode pertama. */
const KUNCI_VERSI_SESI = "laporan_versi_sesi_owner";
async function bacaVersiSesi() {
  const { nilai, terbaca } = await bacaSettingJSON(KUNCI_VERSI_SESI);
  if (!terbaca) return null;
  const perOwner = {};
  for (const [k, v] of Object.entries(nilai?.perOwner || {})) {
    const n = Math.floor(Number(v) || 0);
    if (n > 0) perOwner[k] = n;
  }
  return { global: Math.floor(Number(nilai?.global) || 0), perOwner };
}
async function naikkanVersiSesi(ownerKeys = [], global = false) {
  const versi = await bacaVersiSesi();
  if (!versi) throw new Error(
    "Penyimpanan versi sesi owner tidak terbaca (app_settings Supabase GTG).");
  if (global) versi.global += 1;
  for (const k of ownerKeys.filter(Boolean))
    versi.perOwner[k] = (versi.perOwner[k] || 0) + 1;
  await simpanSettingJSON(KUNCI_VERSI_SESI, versi);
  return versi;
}
// true bila sesi owner masih versi yang berlaku. Penyimpanan tidak
// terbaca = sesi ditolak (aman), owner tinggal masuk lagi.
async function sesiOwnerMasihBerlaku(sesi) {
  if (!sesi || sesi.peran !== "owner") return true;
  const versi = await bacaVersiSesi();
  if (!versi) return false;
  return (Math.floor(Number(sesi.gv) || 0) === versi.global) &&
    (Math.floor(Number(sesi.sv) || 0) ===
      (versi.perOwner[sesi.ownerKey] || 0));
}


/* ---------- Aktivitas Owner (khusus admin) ----------
   Admin memonitoring owner: login, durasi sesi, lama tab aktif
   (perkiraan dari heartbeat 60 detik saat tab terlihat), halaman
   terakhir, perangkat/IP, keluar, dan riwayat aksi aman (buka
   halaman, Print, Unduh, keputusan, tanda tangan). Kode owner, isi
   laporan, GPS, catatan rahasia, dan ketikan owner TIDAK dicatat.
   Tersimpan di app_settings kunci "laporan_aktivitas_owner" (tanpa
   SQL baru) sebagai {sesi:[...], aksi:[...]}; bentuk lama berupa
   daftar sesi saja tetap terbaca. Dipangkas 90 hari, maks 1000 sesi
   dan 2000 aksi. IP/perangkat/aksi hanya dikirim ke sesi admin.
   Aktivitas TIDAK ikut backup dan ikut terhapus saat Bersihkan
   Semua Data / restore. */
const KUNCI_AKTIVITAS_OWNER = "laporan_aktivitas_owner";
const AKTIVITAS_BATAS_HARI = 90;
const AKTIVITAS_MAKS_ENTRI = 1000;
const AKTIVITAS_MAKS_AKSI = 2000;
const AKTIVITAS_THROTTLE_MS = 45 * 1000; // heartbeat/data: maks ~1x/menit
const AKTIVITAS_KREDIT_MAKS_DETIK = 90;  // satu heartbeat maks 90 detik aktif
function ringkasPerangkat(userAgent) {
  const ua = String(userAgent || "");
  let alat = "Perangkat lain";
  if (/iPhone/i.test(ua)) alat = "iPhone";
  else if (/iPad/i.test(ua)) alat = "iPad";
  else if (/Android/i.test(ua))
    alat = /Mobile/i.test(ua) ? "HP Android" : "Tablet Android";
  else if (/Windows/i.test(ua)) alat = "Windows";
  else if (/Macintosh|Mac OS/i.test(ua)) alat = "Mac";
  else if (/Linux/i.test(ua)) alat = "Linux";
  let browser = "";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/SamsungBrowser/i.test(ua)) browser = "Samsung Internet";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/CriOS|Chrome\//i.test(ua)) browser = "Chrome";
  else if (/Safari\//i.test(ua)) browser = "Safari";
  return browser ? `${alat} · ${browser}` : alat;
}
// Rute hash owner yang dikenal saja; query/isi lain dibuang.
function tujuanAktivitasBersih(tujuan) {
  const t = String(tujuan || "").trim().slice(0, 100);
  return /^#\/(a4|tanggal|bermasalah|villa|lokasi|riwayat|cara)(\/[\w-]+){0,2}$/.test(t)
    ? t : "#/ (Ringkasan Laporan)";
}
function labelHalamanAktivitas(tujuan, konteks) {
  const t = String(tujuan || "");
  const k = teksBersih(konteks, 160);
  if (t.startsWith("#/a4/")) return "Lembar ringkasan A4" + (k ? " — " + k : "");
  if (t.startsWith("#/tanggal/")) return "Ringkasan Laporan" + (k ? " — " + k : "");
  if (t.startsWith("#/villa/")) return "Detail lokasi" + (k ? " — " + k : "");
  if (t.startsWith("#/lokasi")) return "Data Lokasi CCTV";
  if (t.startsWith("#/riwayat")) return "Riwayat Laporan";
  if (t.startsWith("#/bermasalah")) return "Tindak Lanjut";
  if (t.startsWith("#/cara")) return "Panduan Laporan";
  if (t === "(sesi lama)") return "Sesi lama (sebelum pencatatan)";
  return "Ringkasan Laporan";
}
function kunciHariWita(ms) {
  return new Date(ms + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
function normalisasiAktifHari(nilai, kiniMs) {
  const hasil = {};
  const batas = kunciHariWita(kiniMs - AKTIVITAS_BATAS_HARI * 86400000);
  for (const [hari, detik] of Object.entries(nilai || {})) {
    const n = Math.min(86400, Math.max(0, Math.floor(Number(detik) || 0)));
    if (/^\d{4}-\d{2}-\d{2}$/.test(hari) && hari >= batas && n > 0)
      hasil[hari] = n;
  }
  return hasil;
}
function normalisasiAktivitas(nilai, kiniMs = Date.now()) {
  const daftarSesi = Array.isArray(nilai) ? nilai : (nilai?.sesi || []);
  const daftarAksi = Array.isArray(nilai) ? [] : (nilai?.aksi || []);
  const batas = kiniMs - AKTIVITAS_BATAS_HARI * 86400000;
  const sesi = [];
  for (const e of Array.isArray(daftarSesi) ? daftarSesi : []) {
    const terakhir = Date.parse(e?.terakhirAktif || "");
    if (!e || typeof e.id !== "string" || !e.id ||
        !Number.isFinite(terakhir) || terakhir < batas) continue;
    const aktifHari = normalisasiAktifHari(e.aktifHari, kiniMs);
    const aktifDetik = Math.max(
      Math.min(90 * 86400, Math.max(0, Math.floor(Number(e.aktifDetik) || 0))),
      Object.values(aktifHari).reduce((a, b) => a + b, 0));
    sesi.push({
      id: e.id.slice(0, 80),
      ownerKey: String(e.ownerKey || "").slice(0, 120),
      nama: teksBersih(e.nama, 120),
      loginPada: Number.isFinite(Date.parse(e.loginPada || ""))
        ? new Date(e.loginPada).toISOString() : "",
      terakhirAktif: new Date(terakhir).toISOString(),
      keluarPada: Number.isFinite(Date.parse(e.keluarPada || ""))
        ? new Date(e.keluarPada).toISOString() : "",
      ip: teksBersih(e.ip, 60),
      perangkat: teksBersih(e.perangkat, 60),
      tujuan: teksBersih(e.tujuan, 100),
      halamanTerakhir: teksBersih(e.halamanTerakhir, 200) ||
        labelHalamanAktivitas(e.tujuan),
      halamanPada: Number.isFinite(Date.parse(e.halamanPada || ""))
        ? new Date(e.halamanPada).toISOString() : "",
      aktifDetik, aktifHari,
    });
  }
  sesi.sort((a, b) => Date.parse(b.terakhirAktif) - Date.parse(a.terakhirAktif));
  const sesiTerpangkas = sesi.slice(0, AKTIVITAS_MAKS_ENTRI);
  const idSesi = new Set(sesiTerpangkas.map((e) => e.id));
  const aksi = [];
  for (const a of Array.isArray(daftarAksi) ? daftarAksi : []) {
    const waktu = Date.parse(a?.waktu || "");
    if (!a || !Number.isFinite(waktu) || waktu < batas) continue;
    aksi.push({
      id: teksBersih(a.id, 80) || ("aksi-" + waktu),
      sesiId: teksBersih(a.sesiId, 80),
      ownerKey: String(a.ownerKey || "").slice(0, 120),
      nama: teksBersih(a.nama, 120),
      waktu: new Date(waktu).toISOString(),
      jenis: teksBersih(a.jenis, 30),
      label: teksBersih(a.label, 200),
      konteks: teksBersih(a.konteks, 200),
    });
  }
  aksi.sort((a, b) => Date.parse(b.waktu) - Date.parse(a.waktu));
  return { sesi: sesiTerpangkas,
    aksi: aksi.filter((a) => !a.sesiId || idSesi.has(a.sesiId))
      .slice(0, AKTIVITAS_MAKS_AKSI) };
}
async function bacaAktivitasOwner() {
  const { nilai, terbaca } = await bacaSettingJSON(KUNCI_AKTIVITAS_OWNER);
  const data = terbaca ? normalisasiAktivitas(nilai)
    : { sesi: [], aksi: [] };
  return { daftar: data.sesi, aksi: data.aksi, terbaca };
}
async function simpanAktivitasOwner(data) {
  await simpanSettingJSON(KUNCI_AKTIVITAS_OWNER,
    normalisasiAktivitas(data));
}
const LABEL_AKSI_OWNER = {
  login: "Login", keluar: "Keluar", buka: "Membuka halaman",
  print: "Print", unduh: "Unduh", keputusan: "Memberi keputusan",
  "tanda-tangan": "Tanda tangan",
};
// Tulis diserialkan per instance supaya heartbeat/login bersamaan
// tidak saling menimpa. Kegagalan mencatat tidak menggagalkan
// login/data/keputusan/tanda tangan owner (best effort).
let antreAktivitas = Promise.resolve();
function catatAktivitasOwner(jenis, info) {
  const kerja = async () => {
    const { daftar, aksi, terbaca } = await bacaAktivitasOwner();
    if (!terbaca) return;
    const kiniMs = Date.now();
    const kiniIso = new Date(kiniMs).toISOString();
    const idx = daftar.findIndex((e) => e.id === info.id);
    const lama = idx >= 0 ? daftar[idx] : null;
    const halamanBaru = info.halaman
      ? labelHalamanAktivitas(info.tujuan, info.konteksHalaman) : "";
    // Throttle heartbeat/data tanpa aksi/halaman baru: belum 45 detik
    // sejak terakhir aktif = tidak menulis database lagi.
    if ((jenis === "heartbeat" || jenis === "aktif") && lama &&
        !info.aksiJenis && !lama.keluarPada &&
        kiniMs - Date.parse(lama.terakhirAktif) < AKTIVITAS_THROTTLE_MS &&
        (!halamanBaru || halamanBaru === lama.halamanTerakhir) &&
        lama.ip === info.ip && lama.perangkat === info.perangkat) return;
    // Lama tab aktif: heartbeat berkala 60 detik saat tab terlihat.
    // Jeda yang wajar dikreditkan penuh (maks 90 detik); jeda sangat
    // panjang (tab ditinggal/ditutup) hanya dikreditkan 60 detik
    // terakhir yang terbukti, bukan seluruh jedanya.
    let aktifDetik = lama?.aktifDetik || 0;
    const aktifHari = { ...(lama?.aktifHari || {}) };
    if (jenis === "heartbeat" && lama && !lama.keluarPada) {
      const jeda = Math.floor((kiniMs - Date.parse(lama.terakhirAktif)) / 1000);
      const kredit = jeda <= 0 ? 0
        : jeda <= AKTIVITAS_KREDIT_MAKS_DETIK ? jeda : 60;
      if (kredit > 0) {
        aktifDetik += kredit;
        const hari = kunciHariWita(kiniMs);
        aktifHari[hari] = (aktifHari[hari] || 0) + kredit;
      }
    }
    const entri = {
      id: info.id,
      ownerKey: info.ownerKey || lama?.ownerKey || "",
      nama: info.nama || lama?.nama || "",
      loginPada: jenis === "login" ? kiniIso : (lama?.loginPada || ""),
      terakhirAktif: kiniIso,
      keluarPada: jenis === "keluar" ? kiniIso
        : jenis === "login" ? "" : (lama?.keluarPada || ""),
      ip: info.ip, perangkat: info.perangkat,
      tujuan: jenis === "login" ? info.tujuan
        : (lama?.tujuan || info.tujuan || "(sesi lama)"),
      halamanTerakhir: halamanBaru || lama?.halamanTerakhir ||
        labelHalamanAktivitas(info.tujuan || lama?.tujuan),
      halamanPada: halamanBaru && halamanBaru !== lama?.halamanTerakhir
        ? kiniIso : (lama?.halamanPada || kiniIso),
      aktifDetik: jenis === "login" ? 0 : aktifDetik,
      aktifHari: jenis === "login" ? {} : aktifHari,
    };
    if (idx >= 0) daftar[idx] = entri; else daftar.unshift(entri);
    // Riwayat aksi: login/keluar otomatis; buka/print/unduh dari
    // heartbeat owner; keputusan/tanda tangan dari server sesudah
    // berhasil tersimpan. Buka halaman yang sama berulang dalam
    // 2 menit tidak digandakan.
    const jenisAksi = jenis === "login" ? "login"
      : jenis === "keluar" ? "keluar" : (info.aksiJenis || "");
    if (jenisAksi && LABEL_AKSI_OWNER[jenisAksi]) {
      const label = jenisAksi === "buka"
        ? "Membuka " + entri.halamanTerakhir
        : LABEL_AKSI_OWNER[jenisAksi];
      const konteks = teksBersih(info.konteksAksi, 200);
      const dobel = jenisAksi === "buka" && aksi.some((a) =>
        a.sesiId === info.id && a.jenis === "buka" && a.label === label &&
        kiniMs - Date.parse(a.waktu) < 2 * 60 * 1000);
      if (!dobel) aksi.unshift({
        id: crypto.randomUUID(), sesiId: info.id,
        ownerKey: entri.ownerKey, nama: entri.nama, waktu: kiniIso,
        jenis: jenisAksi, label, konteks });
    }
    await simpanAktivitasOwner({ sesi: daftar, aksi });
  };
  antreAktivitas = antreAktivitas.then(kerja, kerja).catch(() => {});
  return antreAktivitas;
}
function infoAktivitasDariReq(req, ip, sesi, sid) {
  const perangkat = ringkasPerangkat(req.headers["user-agent"]);
  return {
    id: sid || sesi?.sid ||
      "lama-" + sha256([sesi?.ownerKey || "", ip, perangkat].join("|"))
        .toString("hex").slice(0, 24),
    ownerKey: sesi?.ownerKey || "", nama: sesi?.nama || "",
    ip, perangkat,
  };
}
// Ganti nama owner: riwayat sesi + aksi ikut nama/kunci baru.
// Hapus owner: riwayatnya ikut dihapus (data pribadi).
async function sesuaikanAktivitasOwner(kunciLama, kunciBaru, namaBaru) {
  try {
    const { daftar, aksi, terbaca } = await bacaAktivitasOwner();
    if (!terbaca || (!daftar.some((e) => e.ownerKey === kunciLama) &&
        !aksi.some((a) => a.ownerKey === kunciLama))) return;
    const ubah = (e) => e.ownerKey === kunciLama
      ? { ...e, ownerKey: kunciBaru, nama: namaBaru || e.nama } : e;
    await simpanAktivitasOwner(kunciBaru
      ? { sesi: daftar.map(ubah), aksi: aksi.map(ubah) }
      : { sesi: daftar.filter((e) => e.ownerKey !== kunciLama),
          aksi: aksi.filter((a) => a.ownerKey !== kunciLama) });
  } catch { /* best effort, tidak menggagalkan simpan/hapus owner */ }
}

/* ---------- Catatan Rahasia Admin per lokasi (username & password) ----------
   Khusus admin, per lokasi CCTV. TIDAK PERNAH dikirim ke owner/tamu,
   tidak tampil di laporan owner/A4/detail owner/pratinjau owner.
   Isi disimpan TERENKRIPSI AES-256-GCM di app_settings kunci
   "laporan_catatan_rahasia_admin": { villaId: {iv, tag, data, diubah} }
   (base64), IV acak per catatan. Kunci enkripsi diturunkan dari
   rahasia server yang sudah ada di env Vercel (service_role), jadi
   tidak perlu env baru; TETAPI bila rahasia server itu berubah,
   catatan lama tidak bisa dibuka lagi (sama seperti sesi/kode owner).
   Backup hanya membawa bentuk terenkripsinya; Bersihkan Semua Data
   dan hapus lokasi menghapus catatan ini. Plaintext hanya dikirim
   ke sesi admin saat admin menekan Lihat/Salin. */
const KUNCI_CATATAN_RAHASIA = "laporan_catatan_rahasia_admin";
const CATATAN_RAHASIA_MAKS = 2000;
function kunciEnkripsiCatatan() {
  return sha256("laporan-gtg-catatan-rahasia-admin:" + SERVICE_KEY);
}
function enkripsiCatatanRahasia(isi) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm",
    kunciEnkripsiCatatan(), iv);
  const data = Buffer.concat([cipher.update(String(isi), "utf8"),
    cipher.final()]);
  return { iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"), diubah: new Date().toISOString() };
}
function dekripsiCatatanRahasia(entri) {
  const decipher = crypto.createDecipheriv("aes-256-gcm",
    kunciEnkripsiCatatan(), Buffer.from(entri.iv, "base64"));
  decipher.setAuthTag(Buffer.from(entri.tag, "base64"));
  return Buffer.concat([decipher.update(
    Buffer.from(entri.data, "base64")), decipher.final()]).toString("utf8");
}
function entriCatatanRahasiaSah(e) {
  return !!e && typeof e === "object" &&
    /^[A-Za-z0-9+/=]+$/.test(e.iv || "") &&
    /^[A-Za-z0-9+/=]+$/.test(e.tag || "") &&
    /^[A-Za-z0-9+/=]+$/.test(e.data || "") &&
    Buffer.from(e.iv, "base64").length === 12 &&
    Buffer.from(e.tag, "base64").length === 16 &&
    e.data.length <= 8000;
}
function normalisasiCatatanRahasia(peta) {
  if (peta === null || peta === undefined) return { peta: {} };
  if (typeof peta !== "object" || Array.isArray(peta) ||
      Object.keys(peta).length > 5000)
    return { pesan: "Catatan rahasia admin tidak sah." };
  const hasil = {};
  for (const [villaId, entri] of Object.entries(peta)) {
    if (!villaId || villaId.length > 80 || !entriCatatanRahasiaSah(entri))
      return { pesan: "Catatan rahasia admin tidak sah." };
    hasil[villaId] = { iv: entri.iv, tag: entri.tag, data: entri.data,
      diubah: teksBersih(entri.diubah, 40) };
  }
  return { peta: hasil };
}
async function bacaCatatanRahasia() {
  const { nilai, terbaca } = await bacaSettingJSON(KUNCI_CATATAN_RAHASIA);
  if (!terbaca) return { peta: {}, terbaca: false };
  const hasil = normalisasiCatatanRahasia(nilai);
  return hasil.peta
    ? { peta: hasil.peta, terbaca: true }
    : { peta: {}, terbaca: false };
}


/* ---------- Foto Admin per lokasi (hanya admin) ----------
   Foto pribadi teknisi per lokasi, BUKAN foto bukti laporan:
   tidak pernah dikirim ke owner/tamu dan tidak tampil di laporan.
   File di bucket privat laporan-foto folder admin/<villaId>/,
   daftar file di app_settings laporan_foto_admin_lokasi. */
const KUNCI_FOTO_ADMIN = "laporan_foto_admin_lokasi";
const FOTO_ADMIN_MAKS = 12;
async function bacaFotoAdmin() {
  const { nilai, terbaca } = await bacaSettingJSON(KUNCI_FOTO_ADMIN);
  if (!terbaca) return { peta: {}, terbaca: false };
  const peta = {};
  if (nilai && typeof nilai === "object" && !Array.isArray(nilai)) {
    for (const [villaId, daftar] of Object.entries(nilai)) {
      if (Array.isArray(daftar)) peta[villaId] = daftar
        .filter((f) => f && typeof f.path === "string" &&
          f.path.startsWith("admin/" + villaId + "/"))
        .slice(0, FOTO_ADMIN_MAKS)
        .map((f) => ({ path: f.path, nama: teksBersih(f.nama, 160),
          diubah: teksBersih(f.diubah, 40) }));
    }
  }
  return { peta, terbaca: true };
}

/* ---------- Data Owner + detail alat lokasi ----------
   Menu admin Data Owner: owner dibuat DULU (nama, WhatsApp, catatan
   admin, kode owner), baru lokasi memilih owner dari daftar, jadi
   kode tidak tergantung kamera/lokasi dan tidak ada salah tulis nama
   owner. Tersimpan di app_settings kunci "laporan_data_owner"
   (tanpa SQL baru): [{id, nama, wa, catatanAdmin, dibuat, diubah}].
   Owner lama yang belum ada di daftar diturunkan dari nama owner pada
   lokasi yang sudah ada (data lama tetap jalan, laporan/foto utuh).
   Detail alat tiap lokasi (perangkat mis. DVR Dahua 4 Channel /
   Ezviz H3C, penyimpanan HDD/MicroSD/Cloud, aplikasi+akun, catatan
   untuk owner, catatan admin) tersimpan di app_settings kunci
   "laporan_detail_lokasi" per villa_id. Catatan admin + aplikasi/akun
   HANYA dikirim ke admin; owner hanya menerima perangkat,
   penyimpanan, dan catatan owner lokasinya sendiri. Password/IP
   perangkat tidak disimpan di sini. */
const KUNCI_DATA_OWNER = "laporan_data_owner";
const KUNCI_DETAIL_LOKASI = "laporan_detail_lokasi";
async function bacaSettingJSON(kunci) {
  try {
    const baris = await rest(`app_settings?select=value&key=eq.${kunci}`);
    if (!baris.length) return { nilai: null, terbaca: true };
    const nilai = typeof baris[0].value === "string"
      ? JSON.parse(baris[0].value || "null") : baris[0].value;
    return { nilai, terbaca: true };
  } catch { return { nilai: null, terbaca: false }; }
}
async function simpanSettingJSON(kunci, nilai) {
  await rest("app_settings?on_conflict=key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ key: kunci, value: JSON.stringify(nilai) }),
  });
}
function teksBersih(nilai, maks) {
  return String(nilai || "").trim().slice(0, maks);
}
// Memeriksa daftar owner (kiriman admin/backup). {daftar} sah atau {pesan}.
function normalisasiDataOwner(daftar) {
  if (daftar === null || daftar === undefined) return { daftar: [] };
  if (!Array.isArray(daftar) || daftar.length > 500)
    return { pesan: "Data owner tidak sah." };
  const hasil = [], kunciTerpakai = new Set(), idTerpakai = new Set();
  for (const o of daftar) {
    const nama = teksBersih(o?.nama, 120).replace(/\s+/g, " ");
    const kunci = kunciOwner(nama);
    if (!nama || !kunci) return { pesan: "Nama owner wajib diisi." };
    if (kunciTerpakai.has(kunci))
      return { pesan: `Owner "${nama}" sudah ada di Data Owner. Satu owner cukup dibuat sekali.` };
    const id = teksBersih(o?.id, 80) || crypto.randomUUID();
    if (idTerpakai.has(id)) return { pesan: "Data owner rusak: id dobel." };
    kunciTerpakai.add(kunci); idTerpakai.add(id);
    hasil.push({ id, nama, wa: teksBersih(o?.wa, 30),
      catatanAdmin: teksBersih(o?.catatanAdmin, 2000),
      dibuat: teksBersih(o?.dibuat, 40), diubah: teksBersih(o?.diubah, 40) });
  }
  return { daftar: hasil };
}
async function bacaDataOwner() {
  const { nilai, terbaca } = await bacaSettingJSON(KUNCI_DATA_OWNER);
  if (!terbaca) return { daftar: [], terbaca: false };
  const hasil = normalisasiDataOwner(nilai);
  return hasil.daftar
    ? { daftar: hasil.daftar, terbaca: true }
    : { daftar: [], terbaca: false };
}
// Daftar owner lengkap untuk admin: yang terdaftar + owner lama yang
// diturunkan dari lokasi yang sudah ada (belum terdaftar).
function gabungDataOwner(terdaftar, villas, petaCustom) {
  const hasil = terdaftar.map((o) => ({ ...o, terdaftar: true }));
  const ada = new Set(hasil.map((o) => kunciOwner(o.nama)));
  for (const v of villas) {
    const nama = String(v.owner_nama || "").trim();
    const kunci = kunciOwner(nama);
    if (!kunci || ada.has(kunci)) continue;
    ada.add(kunci);
    hasil.push({ id: "turunan-" + sha256(kunci).toString("hex").slice(0, 16),
      nama, wa: "", catatanAdmin: "", dibuat: "", diubah: "",
      terdaftar: false });
  }
  return hasil.map((o) => {
    const kunci = kunciOwner(o.nama);
    const lokasi = villas.filter((v) => kunciOwner(v.owner_nama) === kunci);
    return { ...o, ownerKey: kunci, jumlahLokasi: lokasi.length,
      daftarLokasi: lokasi.map((v) => v.nama),
      kodeCustomAktif: !!(petaCustom && petaCustom[kunci]) };
  }).sort((a, b) => a.nama.localeCompare(b.nama, "id"));
}
const KOLOM_DETAIL_ALAT = [
  ["perangkat", 160], ["penyimpanan", 160], ["aplikasiAkun", 200],
  ["catatanOwner", 2000], ["catatanAdmin", 2000],
];
function normalisasiDetailAlat(detail) {
  const hasil = {};
  for (const [kolom, maks] of KOLOM_DETAIL_ALAT)
    hasil[kolom] = teksBersih(detail?.[kolom], maks);
  return hasil;
}
function normalisasiDetailLokasi(peta) {
  if (peta === null || peta === undefined) return { peta: {} };
  if (typeof peta !== "object" || Array.isArray(peta))
    return { pesan: "Detail alat lokasi tidak sah." };
  const hasil = {};
  for (const [villaId, detail] of Object.entries(peta)) {
    if (!villaId || villaId.length > 80)
      return { pesan: "Detail alat lokasi tidak sah." };
    hasil[villaId] = normalisasiDetailAlat(detail);
  }
  return { peta: hasil };
}
async function bacaDetailLokasi() {
  const { nilai, terbaca } = await bacaSettingJSON(KUNCI_DETAIL_LOKASI);
  if (!terbaca) return { peta: {}, terbaca: false };
  const hasil = normalisasiDetailLokasi(nilai);
  return hasil.peta
    ? { peta: hasil.peta, terbaca: true }
    : { peta: {}, terbaca: false };
}
// Detail yang boleh dilihat owner (tanpa aplikasi/akun + catatan admin).
function detailAlatUntukOwner(detail) {
  const d = normalisasiDetailAlat(detail);
  return { perangkat: d.perangkat, penyimpanan: d.penyimpanan,
    catatanOwner: d.catatanOwner };
}
async function simpanDetailLokasi(villaId, detail) {
  const { peta, terbaca } = await bacaDetailLokasi();
  if (!terbaca) throw new Error("penyimpanan detail alat tidak terbaca");
  peta[villaId] = normalisasiDetailAlat(detail);
  await simpanSettingJSON(KUNCI_DETAIL_LOKASI, peta);
}

/* ---------- Tanda tangan teknisi + owner, dokumen terkunci ----------
   Teknisi: tanda tangan disimpan SEKALI oleh admin (gambar di HP/
   komputer), lalu tampil otomatis di laporan ringkas, detail, dan
   lembar A4. Owner: hanya owner yang sudah masuk dengan kode
   aksesnya yang bisa tanda tangan (gambar langsung di HP) untuk
   dokumen SATU tanggal laporan miliknya; laporan tetap bisa dicek
   tanpa tanda tangan. Sesudah owner tanda tangan, dokumen tanggal
   itu TERKUNCI: laporan, foto bukti, keterangan foto, dan keputusan
   owner pada tanggal tersebut tidak bisa diedit lagi (server
   menolak), dan tanda tangan tidak bisa diganti/dihapus dari
   tampilan owner/admin. Salinan tanda tangan teknisi saat owner
   tanda tangan ikut tersimpan di catatan itu, jadi mengganti tanda
   tangan teknisi sesudahnya tidak mengubah dokumen yang sudah
   ditandatangani. Tersimpan di app_settings kunci
   "laporan_tanda_tangan" (tanpa SQL baru):
   { teknisi: {nama, gambar, diubah} | null,
     owner: { "<ownerKey>|<tanggalISO>": {namaOwner, nama, gambar,
       ditandatanganiPada, teknisi: {nama, gambar} | null} } } */
const KUNCI_TANDA_TANGAN = "laporan_tanda_tangan";
const GAMBAR_TTD_MAKS = 400000; // karakter data URL PNG (gambar kecil)
function gambarTandaTanganSah(gambar) {
  return typeof gambar === "string" &&
    gambar.length >= 100 && gambar.length <= GAMBAR_TTD_MAKS &&
    /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(gambar);
}
function normalisasiTandaTanganSatu(ttd) {
  if (!ttd) return null;
  const nama = teksBersih(ttd.nama, 120);
  if (!nama || !gambarTandaTanganSah(ttd.gambar)) return undefined;
  return { nama, gambar: ttd.gambar,
    diubah: teksBersih(ttd.diubah, 40) };
}
function normalisasiTandaTangan(nilai) {
  if (nilai === null || nilai === undefined)
    return { data: { teknisi: null, owner: {} } };
  if (typeof nilai !== "object" || Array.isArray(nilai))
    return { pesan: "Data tanda tangan tidak sah." };
  const teknisi = normalisasiTandaTanganSatu(nilai.teknisi);
  if (teknisi === undefined)
    return { pesan: "Tanda tangan teknisi tidak sah." };
  const owner = {};
  const peta = nilai.owner || {};
  if (typeof peta !== "object" || Array.isArray(peta) ||
      Object.keys(peta).length > 5000)
    return { pesan: "Data tanda tangan owner tidak sah." };
  for (const [kunci, isi] of Object.entries(peta)) {
    const cocok = /^(.+)\|(\d{4}-\d{2}-\d{2})$/.exec(kunci);
    const satu = normalisasiTandaTanganSatu(isi);
    if (!cocok || satu === undefined || !satu)
      return { pesan: "Data tanda tangan owner tidak sah." };
    const teknisiSalinan = isi.teknisi
      ? normalisasiTandaTanganSatu(isi.teknisi) : null;
    if (teknisiSalinan === undefined)
      return { pesan: "Salinan tanda tangan teknisi tidak sah." };
    owner[kunci] = { namaOwner: teksBersih(isi.namaOwner, 120),
      nama: satu.nama, gambar: satu.gambar,
      ditandatanganiPada: teksBersih(isi.ditandatanganiPada, 40),
      teknisi: teknisiSalinan };
  }
  return { data: { teknisi, owner } };
}
async function bacaTandaTangan() {
  const { nilai, terbaca } = await bacaSettingJSON(KUNCI_TANDA_TANGAN);
  if (!terbaca) return { data: { teknisi: null, owner: {} }, terbaca: false };
  const hasil = normalisasiTandaTangan(nilai);
  return hasil.data
    ? { data: hasil.data, terbaca: true }
    : { data: { teknisi: null, owner: {} }, terbaca: false };
}
function kunciTandaTanganOwner(ownerKey, tanggalISO) {
  return String(ownerKey || "") + "|" + String(tanggalISO || "").slice(0, 10);
}
// Kunci owner untuk tanda tangan: nama owner ternormalisasi, atau
// per lokasi untuk owner lama tanpa nama owner.
function kunciOwnerTandaTangan(villa) {
  return kunciOwner(villa?.owner_nama || villa?.owner) ||
    ("villa:" + (villa?.id || ""));
}
const PESAN_DOKUMEN_TERKUNCI = (tanggalISO) =>
  `Dokumen laporan tanggal ${labelTanggal(tanggalISO)} sudah ` +
  "ditandatangani owner dan terkunci, jadi tidak bisa diedit lagi. " +
  "Perubahan hasil pengecekan dicatat pada laporan tanggal berikutnya.";
// Mengembalikan catatan tanda tangan bila dokumen owner+tanggal itu
// sudah ditandatangani (terkunci), null bila belum. Penyimpanan
// tidak terbaca = lempar error (gagal tertutup) supaya dokumen
// terkunci tidak teredit diam-diam.
async function tandaTanganDokumen(ownerKey, tanggalISO) {
  const { data, terbaca } = await bacaTandaTangan();
  if (!terbaca) throw new Error(
    "Penyimpanan tanda tangan tidak terbaca (app_settings Supabase GTG). " +
    "Perubahan dibatalkan supaya dokumen yang sudah ditandatangani tidak teredit.");
  return data.owner[kunciTandaTanganOwner(ownerKey, tanggalISO)] || null;
}
async function kunciDokumenUntukVilla(villaId, tanggalISO) {
  const [villa] = await rest(
    `laporan_villa?select=id,owner_nama&id=eq.${encodeURIComponent(villaId)}`);
  if (!villa) return null;
  return tandaTanganDokumen(kunciOwnerTandaTangan(villa), tanggalISO);
}
async function kunciDokumenUntukCek(cekId) {
  const [cek] = await rest(
    `laporan_cek?select=id,villa_id,tanggal&id=eq.${encodeURIComponent(cekId)}`);
  if (!cek) return null;
  const ttd = await kunciDokumenUntukVilla(cek.villa_id,
    String(cek.tanggal).slice(0, 10));
  return ttd ? { ttd, tanggalISO: String(cek.tanggal).slice(0, 10) } : null;
}

/* ---------- Jenis sistem CCTV yang bisa di-rename admin ----------
   Tiga jenis bawaan (analog/ip-poe/smart-wifi) nilai internalnya
   tetap, tetapi nama + keterangan kabel, media/alat perekam, dan
   umumnya dipakai di bisa diubah admin sendiri dari Data Lokasi
   CCTV -> Atur Jenis Sistem CCTV. Hasilnya disimpan di app_settings
   Supabase GTG kunci "laporan_kategori_sistem" (tanpa SQL baru) dan
   dikirim bersama data ke admin + owner, jadi nama baru tampil sama
   di form lokasi, daftar lokasi, ringkasan/riwayat owner, detail,
   dan laporan A4. Belum pernah diubah = nama bawaan di bawah. */
const KUNCI_SETTING_KATEGORI = "laporan_kategori_sistem";
const KATEGORI_SISTEM_BAWAAN = [
  { nilai: "analog", nama: "CCTV Analog",
    kabel: "Kabel Koaksial + Kabel Power", perekam: "DVR (wajib)",
    target: "Rumah/lokasi dengan sistem lama" },
  { nilai: "ip-poe", nama: "IP Camera Pro (PoE)",
    kabel: "1 Kabel LAN (data + listrik)", perekam: "NVR (wajib)",
    target: "Kantor, gudang, lokasi besar, area luas" },
  { nilai: "smart-wifi", nama: "Smart IP Camera",
    kabel: "Tanpa kabel data (Wi-Fi) + kabel adaptor / baterai",
    perekam: "MicroSD / Cloud (opsional ke NVR)",
    target: "Rumah, toko kecil, lokasi kecil" },
];
function ringkasKategoriSistem(k) {
  const perekam = String(k.perekam || "").split("(")[0].trim();
  return perekam ? `${k.nama} · ${perekam}` : k.nama;
}
function kategoriSistemBawaan() {
  return KATEGORI_SISTEM_BAWAAN.map((k) =>
    ({ ...k, ringkas: ringkasKategoriSistem(k) }));
}
// Memeriksa + membersihkan kiriman admin/backup. Mengembalikan
// { kategori } bila sah, atau { pesan } bila ada yang tidak benar:
// ketiga jenis wajib ada tepat satu kali, semua kolom terisi,
// nama tidak boleh sama antar jenis.
function normalisasiKategoriSistem(daftar) {
  if (!Array.isArray(daftar) || daftar.length !== KATEGORI_SISTEM_BAWAAN.length)
    return { pesan: "Jenis sistem CCTV harus lengkap tiga jenis. Muat ulang halaman lalu coba lagi." };
  const kolomSah = [
    ["nama", "Nama jenis sistem CCTV", 80],
    ["kabel", "Keterangan kabel yang dipakai", 160],
    ["perekam", "Media/alat perekam", 120],
    ["target", "Umumnya dipakai di", 160],
  ];
  const hasil = [];
  for (const bawaan of KATEGORI_SISTEM_BAWAAN) {
    const cocok = daftar.filter((k) => k && k.nilai === bawaan.nilai);
    if (cocok.length !== 1)
      return { pesan: `Jenis sistem CCTV "${bawaan.nama}" hilang atau dobel. Muat ulang halaman lalu coba lagi.` };
    const bersih = { nilai: bawaan.nilai };
    for (const [kolom, label, maks] of kolomSah) {
      const nilai = String(cocok[0][kolom] || "").trim().replace(/\s+/g, " ");
      if (!nilai)
        return { pesan: `${label} untuk jenis "${bawaan.nama}" wajib diisi.` };
      if (nilai.length > maks)
        return { pesan: `${label} untuk jenis "${bawaan.nama}" terlalu panjang (maksimal ${maks} karakter).` };
      bersih[kolom] = nilai;
    }
    bersih.ringkas = ringkasKategoriSistem(bersih);
    hasil.push(bersih);
  }
  const namaUnik = new Set(hasil.map((k) => k.nama.toLowerCase()));
  if (namaUnik.size !== hasil.length)
    return { pesan: "Nama ketiga jenis sistem CCTV tidak boleh sama. Beri nama berbeda supaya admin dan owner tidak bingung." };
  return { kategori: hasil };
}
// terbaca=false: pengaturan tidak bisa dibaca/diperiksa (tabel
// app_settings belum ada, isi rusak, atau server Supabase gagal).
// Tampilan tetap memakai nama bawaan; simpan/backup pengaman
// memeriksa flag ini supaya ubahan admin tidak hilang diam-diam.
async function bacaKategoriSistem() {
  try {
    const baris = await rest(
      `app_settings?select=value&key=eq.${KUNCI_SETTING_KATEGORI}`);
    if (!baris.length)
      return { kategori: kategoriSistemBawaan(), terbaca: true, diubah: false };
    const nilai = typeof baris[0].value === "string"
      ? JSON.parse(baris[0].value || "null") : baris[0].value;
    const hasil = normalisasiKategoriSistem(nilai);
    if (!hasil.kategori)
      return { kategori: kategoriSistemBawaan(), terbaca: false, diubah: false };
    return { kategori: hasil.kategori, terbaca: true, diubah: true };
  } catch {
    return { kategori: kategoriSistemBawaan(), terbaca: false, diubah: false };
  }
}
async function simpanKategoriSistem(kategori) {
  await rest("app_settings?on_conflict=key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ key: KUNCI_SETTING_KATEGORI,
      value: JSON.stringify(kategori) }),
  });
}

/* ---------- Panggilan Supabase (service_role, server saja) ---------- */
async function supabase(jalur, opsi = {}) {
  const resp = await fetch(SUPABASE_URL + jalur, {
    ...opsi,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      ...(opsi.headers || {}),
    },
  });
  const teks = await resp.text();
  let isi = null;
  try { isi = teks ? JSON.parse(teks) : null; } catch { isi = teks; }
  if (!resp.ok) {
    const pesan = (isi && (isi.message || isi.error)) || teks || resp.status;
    throw new Error("Supabase: " + pesan);
  }
  return isi;
}
const rest = (tabelQuery, opsi) => supabase("/rest/v1/" + tabelQuery, opsi);

async function pastikanBucketFoto() {
  // Bucket privat dibuat otomatis bila belum ada.
  try {
    await supabase("/storage/v1/bucket", {
      method: "POST",
      body: JSON.stringify({ id: BUCKET_FOTO, name: BUCKET_FOTO, public: false }),
    });
  } catch (e) {
    if (!/already exists|duplicate/i.test(e.message)) throw e;
  }
}
async function urlFotoBertanda(path, masaDetik = 60 * 60) {
  try {
    const hasil = await supabase(
      `/storage/v1/object/sign/${BUCKET_FOTO}/${path.split("/").map(encodeURIComponent).join("/")}`,
      { method: "POST", body: JSON.stringify({ expiresIn: masaDetik }) });
    return hasil && hasil.signedURL ? SUPABASE_URL + "/storage/v1" + hasil.signedURL : "";
  } catch { return ""; }
}

/* ---------- Backup, restore, dan bersihkan semua data (admin) ----------
   Backup = satu file JSON berisi SEMUA data laporan: lokasi,
   kamera, laporan cek, item, rekomendasi, foto bukti (isi file
   foto ikut sebagai base64), dan hash kode owner buatan sendiri.
   File backup disimpan di bucket Storage PRIVAT "laporan-backup"
   dan admin bisa mengunduhnya lewat tautan bertanda tangan.
   PERINGATAN: file backup berisi data pelanggan + hash kode owner,
   simpan pribadi, jangan dibagikan.

   Restore MENGGANTI seluruh data sekarang dengan isi backup
   (ID dipertahankan supaya tautan/kode owner tetap sama).
   Sebelum restore maupun sebelum hapus semua, server WAJIB membuat
   backup keadaan sekarang dulu; bila backup gagal, proses dibatalkan
   dan tidak ada data yang dihapus. */
const BUCKET_BACKUP = "laporan-backup";
const FORMAT_BACKUP = "laporan-gtg-backup";
const TABEL_BACKUP = [
  ["villa", "laporan_villa"],
  ["kamera", "laporan_kamera"],
  ["cek", "laporan_cek"],
  ["item", "laporan_item"],
  ["rekomendasi", "laporan_rekomendasi"],
  ["foto", "laporan_foto"],
];
// Kolom yang boleh ditulis saat restore (kolom lain dari file
// backup diabaikan, jadi file asing tidak bisa menyuntik kolom).
const KOLOM_BACKUP = {
  villa: ["id", "nama", "area", "owner_nama", "aktif",
    "kategori_kamera", "jumlah_kamera", "dibuat_pada"],
  kamera: ["id", "villa_id", "lokasi", "urutan", "aktif"],
  cek: ["id", "villa_id", "tanggal", "jam", "teknisi",
    "status_keseluruhan", "ringkasan", "kesimpulan",
    "fokus_berikutnya", "kunjungan_berikutnya", "keputusan_owner",
    "dibuat_pada", "diubah_pada"],
  item: ["id", "cek_id", "jenis", "nama", "status", "nilai",
    "catatan", "urutan"],
  rekomendasi: ["id", "cek_id", "teks", "kapan", "urutan"],
  foto: ["id", "cek_id", "keterangan", "storage_path", "urutan"],
};

async function pastikanBucket(namaBucket) {
  try {
    await supabase("/storage/v1/bucket", {
      method: "POST",
      body: JSON.stringify({ id: namaBucket, name: namaBucket, public: false }),
    });
  } catch (e) {
    if (!/already exists|duplicate/i.test(e.message)) throw e;
  }
}
async function urlBertandaBucket(namaBucket, path, detik) {
  const hasil = await supabase(
    `/storage/v1/object/sign/${namaBucket}/` +
    path.split("/").map(encodeURIComponent).join("/"),
    { method: "POST", body: JSON.stringify({ expiresIn: detik || 3600 }) });
  return hasil && hasil.signedURL
    ? SUPABASE_URL + "/storage/v1" + hasil.signedURL : "";
}
async function unduhObjekStorage(namaBucket, path) {
  const resp = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${namaBucket}/` +
    path.split("/").map(encodeURIComponent).join("/"),
    { headers: { apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY } });
  if (!resp.ok) throw new Error(
    `File ${path} tidak terbaca dari storage (${resp.status}).`);
  return { isi: Buffer.from(await resp.arrayBuffer()),
    mime: resp.headers.get("content-type") || "application/octet-stream" };
}
async function unggahObjekStorage(namaBucket, path, isi, mime) {
  const resp = await fetch(
    `${SUPABASE_URL}/storage/v1/object/${namaBucket}/` +
    path.split("/").map(encodeURIComponent).join("/"),
    { method: "POST",
      headers: { apikey: SERVICE_KEY,
        Authorization: "Bearer " + SERVICE_KEY,
        "Content-Type": mime, "x-upsert": "true" },
      body: isi });
  if (!resp.ok) throw new Error(
    "Unggah ke storage gagal: " + (await resp.text()));
}
async function hapusObjekStorage(namaBucket, daftarPath) {
  // Hapus per kelompok supaya permintaan tidak terlalu besar.
  for (let i = 0; i < daftarPath.length; i += 100) {
    await supabase(`/storage/v1/object/${namaBucket}`, {
      method: "DELETE",
      body: JSON.stringify({ prefixes: daftarPath.slice(i, i + 100) }),
    });
  }
}
async function ambilSemuaBaris(tabel) {
  return rest(`${tabel}?select=*&limit=100000`);
}
async function hitungDataLaporan() {
  const jumlah = {};
  for (const [kunci, tabel] of TABEL_BACKUP) {
    jumlah[kunci] = (await rest(`${tabel}?select=id&limit=100000`)).length;
  }
  const villas = await rest("laporan_villa?select=owner_nama&limit=100000");
  const ownerInfo = await bacaDataOwner();
  jumlah.owner = gabungDataOwner(ownerInfo.daftar, villas, {}).length;
  return jumlah;
}
function namaFileBackup(alasan) {
  const kini = new Date();
  const p = (n) => String(n).padStart(2, "0");
  const cap = `${kini.getUTCFullYear()}${p(kini.getUTCMonth() + 1)}` +
    `${p(kini.getUTCDate())}-${p(kini.getUTCHours())}` +
    `${p(kini.getUTCMinutes())}${p(kini.getUTCSeconds())}`;
  const acak = crypto.randomBytes(3).toString("hex");
  return `backup-laporan-gtg-${cap}-${alasan}-${acak}.json`;
}
// Membuat backup lengkap dan menyimpannya di bucket privat.
// Mengembalikan ringkasan; melempar error bila ada bagian gagal,
// supaya pemanggil (restore/hapus semua) membatalkan prosesnya.
async function buatBackup(alasan) {
  const data = {};
  for (const [kunci, tabel] of TABEL_BACKUP) {
    data[kunci] = await ambilSemuaBaris(tabel);
  }
  // Isi file foto ikut dibackup (base64) supaya restore utuh
  // walau file foto di bucket laporan-foto sudah terhapus.
  const fotoHilang = [];
  for (const f of data.foto) {
    try {
      const objek = await unduhObjekStorage(BUCKET_FOTO, f.storage_path);
      f.mime = objek.mime;
      f.isiBase64 = objek.isi.toString("base64");
    } catch { fotoHilang.push(f.storage_path); }
  }
  const kodeOwnerCustom = await bacaKodeCustom(); // null = tak terbaca
  const kategoriInfo = await bacaKategoriSistem();
  const ownerInfo = await bacaDataOwner();
  const detailInfo = await bacaDetailLokasi();
  const ttdInfo = await bacaTandaTangan();
  const rahasiaInfo = await bacaCatatanRahasia();
  // Backup pengaman sebelum restore/hapus semua wajib UTUH: bila ada
  // file foto tidak terbaca atau kode owner tidak terbaca, batalkan
  // supaya tidak ada data yang terhapus tanpa jalan kembali.
  if (alasan !== "manual" &&
      (fotoHilang.length || kodeOwnerCustom === null || !kategoriInfo.terbaca ||
       !ownerInfo.terbaca || !detailInfo.terbaca || !ttdInfo.terbaca ||
       !rahasiaInfo.terbaca)) {
    const sebab = [
      fotoHilang.length ? fotoHilang.length + " file foto tidak terbaca" : "",
      kodeOwnerCustom === null ? "kode owner tidak terbaca" : "",
      !kategoriInfo.terbaca ? "nama jenis sistem CCTV tidak terbaca" : "",
      !ownerInfo.terbaca ? "data owner tidak terbaca" : "",
      !detailInfo.terbaca ? "detail alat lokasi tidak terbaca" : "",
      !ttdInfo.terbaca ? "tanda tangan tidak terbaca" : "",
      !rahasiaInfo.terbaca ? "catatan rahasia admin tidak terbaca" : "",
    ].filter(Boolean).join(" dan ");
    throw new Error("Backup pengaman tidak utuh (" + sebab +
      "). Proses dibatalkan, tidak ada data yang dihapus. " +
      "Periksa Supabase Storage lalu coba lagi.");
  }
  const isiBackup = {
    format: FORMAT_BACKUP, versi: 1,
    dibuatPada: new Date().toISOString(), alasan,
    jumlah: Object.fromEntries(
      TABEL_BACKUP.map(([kunci]) => [kunci, data[kunci].length])),
    fotoHilang,
    data, kodeOwnerCustom,
    dataOwner: ownerInfo.daftar, dataOwnerTerbaca: ownerInfo.terbaca,
    detailLokasi: detailInfo.peta, detailLokasiTerbaca: detailInfo.terbaca,
    tandaTangan: ttdInfo.data, tandaTanganTerbaca: ttdInfo.terbaca,
    kategoriSistem: kategoriInfo.kategori,
    kategoriSistemTerbaca: kategoriInfo.terbaca,
    // Hanya bentuk terenkripsi (ciphertext), tidak pernah plaintext.
    catatanRahasiaAdmin: rahasiaInfo.peta,
    catatanRahasiaAdminTerbaca: rahasiaInfo.terbaca,
  };
  const teks = JSON.stringify(isiBackup);
  const namaFile = namaFileBackup(alasan);
  await pastikanBucket(BUCKET_BACKUP);
  await unggahObjekStorage(BUCKET_BACKUP, namaFile,
    Buffer.from(teks), "application/json");
  return { namaFile, jumlah: isiBackup.jumlah, fotoHilang,
    ukuran: Buffer.byteLength(teks),
    kodeOwnerTerbaca: kodeOwnerCustom !== null,
    dataOwnerTerbaca: ownerInfo.terbaca,
    detailLokasiTerbaca: detailInfo.terbaca,
    tandaTanganTerbaca: ttdInfo.terbaca,
    kategoriSistemTerbaca: kategoriInfo.terbaca,
    catatanRahasiaAdminTerbaca: rahasiaInfo.terbaca };
}
async function daftarBackupServer() {
  await pastikanBucket(BUCKET_BACKUP);
  const daftar = await supabase(
    `/storage/v1/object/list/${BUCKET_BACKUP}`, {
      method: "POST",
      body: JSON.stringify({ prefix: "", limit: 100,
        sortBy: { column: "created_at", order: "desc" } }),
    });
  return (Array.isArray(daftar) ? daftar : [])
    .filter((o) => o && o.name && o.name.endsWith(".json"))
    .map((o) => ({ namaFile: o.name,
      dibuatPada: o.created_at || o.updated_at || "",
      ukuran: o.metadata?.size || 0 }));
}
// Memeriksa isi backup SEBELUM data sekarang disentuh: format,
// relasi antar tabel, dan nilai yang sah. Mengembalikan pesan
// kesalahan, atau "" bila backup siap direstore.
function periksaIsiBackup(isiBackup) {
  if (!isiBackup || isiBackup.format !== FORMAT_BACKUP ||
      !isiBackup.data || typeof isiBackup.data !== "object") {
    return "File itu bukan backup Laporan CCTV GTG yang sah.";
  }
  const d = isiBackup.data;
  for (const [kunci] of TABEL_BACKUP) {
    if (!Array.isArray(d[kunci]))
      return `Backup tidak lengkap: bagian ${kunci} hilang.`;
    const ids = new Set();
    for (const baris of d[kunci]) {
      if (!baris || typeof baris.id !== "string" || !baris.id)
        return `Backup rusak: ada baris ${kunci} tanpa id.`;
      if (ids.has(baris.id))
        return `Backup rusak: id ${kunci} dobel (${baris.id}).`;
      ids.add(baris.id);
    }
  }
  const villaIds = new Set(d.villa.map((v) => v.id));
  const cekIds = new Set(d.cek.map((c) => c.id));
  const statusSah = ["normal", "perhatian", "offline"];
  for (const v of d.villa) {
    if (!String(v.nama || "").trim())
      return "Backup rusak: ada lokasi tanpa nama.";
    if (v.kategori_kamera &&
        !["analog", "ip-poe", "smart-wifi"].includes(v.kategori_kamera))
      return "Backup rusak: kategori kamera lokasi tidak dikenal.";
  }
  const kameraUnik = new Set();
  for (const k of d.kamera) {
    if (!villaIds.has(k.villa_id))
      return "Backup rusak: kamera menunjuk lokasi yang tidak ada di backup.";
    const kunci = k.villa_id + "|" + String(k.lokasi || "").toLowerCase();
    if (kameraUnik.has(kunci))
      return "Backup rusak: nama kamera dobel pada satu lokasi.";
    kameraUnik.add(kunci);
  }
  const cekUnik = new Set();
  for (const c of d.cek) {
    if (!villaIds.has(c.villa_id))
      return "Backup rusak: laporan menunjuk lokasi yang tidak ada di backup.";
    if (!/^\d{4}-\d{2}-\d{2}/.test(String(c.tanggal || "")))
      return "Backup rusak: tanggal laporan tidak sah.";
    const kunci = c.villa_id + "|" + String(c.tanggal).slice(0, 10);
    if (cekUnik.has(kunci))
      return "Backup rusak: laporan dobel satu lokasi satu tanggal.";
    cekUnik.add(kunci);
    if (c.status_keseluruhan && !statusSah.includes(c.status_keseluruhan))
      return "Backup rusak: status keseluruhan laporan tidak dikenal.";
    if (c.keputusan_owner &&
        !["setuju", "ditunda"].includes(c.keputusan_owner))
      return "Backup rusak: keputusan owner tidak dikenal.";
  }
  const itemUnik = new Set();
  for (const i of d.item) {
    if (!cekIds.has(i.cek_id))
      return "Backup rusak: item menunjuk laporan yang tidak ada di backup.";
    if (!["kamera", "rekaman", "penyimpanan", "lihat_hp",
        "alat_perekam"].includes(i.jenis))
      return "Backup rusak: jenis item tidak dikenal.";
    if (i.status && !statusSah.includes(i.status))
      return "Backup rusak: status item tidak dikenal.";
    const kunci = i.cek_id + "|" + i.jenis + "|" + i.nama;
    if (itemUnik.has(kunci)) return "Backup rusak: item laporan dobel.";
    itemUnik.add(kunci);
  }
  for (const r of d.rekomendasi) {
    if (!cekIds.has(r.cek_id))
      return "Backup rusak: rekomendasi menunjuk laporan yang tidak ada.";
  }
  for (const f of d.foto) {
    if (!cekIds.has(f.cek_id))
      return "Backup rusak: foto menunjuk laporan yang tidak ada.";
    if (!String(f.storage_path || "").trim())
      return "Backup rusak: foto tanpa alamat file.";
  }
  if (isiBackup.kategoriSistem !== undefined) {
    const kategori = normalisasiKategoriSistem(isiBackup.kategoriSistem);
    if (!kategori.kategori)
      return "Backup rusak: nama/keterangan jenis sistem CCTV tidak sah. " +
        kategori.pesan;
    if (isiBackup.kategoriSistemTerbaca === false)
      return "Backup tidak lengkap: nama jenis sistem CCTV saat backup " +
        "dibuat tidak terbaca. Buat backup baru lalu restore dari backup itu.";
  }
  if (isiBackup.dataOwner !== undefined) {
    const owner = normalisasiDataOwner(isiBackup.dataOwner);
    if (!owner.daftar) return "Backup rusak: " + owner.pesan;
    if (isiBackup.dataOwnerTerbaca === false)
      return "Backup tidak lengkap: data owner saat backup dibuat tidak " +
        "terbaca. Buat backup baru lalu restore dari backup itu.";
  }
  if (isiBackup.detailLokasi !== undefined) {
    const detail = normalisasiDetailLokasi(isiBackup.detailLokasi);
    if (!detail.peta) return "Backup rusak: " + detail.pesan;
    if (Object.keys(detail.peta).some((id) => !villaIds.has(id)))
      return "Backup rusak: detail alat menunjuk lokasi yang tidak ada di backup.";
    if (isiBackup.detailLokasiTerbaca === false)
      return "Backup tidak lengkap: detail alat lokasi saat backup dibuat " +
        "tidak terbaca. Buat backup baru lalu restore dari backup itu.";
  }
  if (isiBackup.tandaTangan !== undefined) {
    const ttd = normalisasiTandaTangan(isiBackup.tandaTangan);
    if (!ttd.data) return "Backup rusak: " + ttd.pesan;
    if (isiBackup.tandaTanganTerbaca === false)
      return "Backup tidak lengkap: tanda tangan saat backup dibuat tidak " +
        "terbaca. Buat backup baru lalu restore dari backup itu.";
  }
  if (isiBackup.catatanRahasiaAdmin !== undefined) {
    const rahasia = normalisasiCatatanRahasia(isiBackup.catatanRahasiaAdmin);
    if (!rahasia.peta) return "Backup rusak: " + rahasia.pesan;
    if (Object.keys(rahasia.peta).some((id) => !villaIds.has(id)))
      return "Backup rusak: catatan rahasia menunjuk lokasi yang tidak ada di backup.";
    if (isiBackup.catatanRahasiaAdminTerbaca === false)
      return "Backup tidak lengkap: catatan rahasia admin saat backup dibuat " +
        "tidak terbaca. Buat backup baru lalu restore dari backup itu.";
  }
  if (isiBackup.kodeOwnerCustom !== null &&
      isiBackup.kodeOwnerCustom !== undefined &&
      typeof isiBackup.kodeOwnerCustom !== "object") {
    return "Backup rusak: bagian kode owner tidak sah.";
  }
  return "";
}
function barisBersih(kunci, baris) {
  const hasil = {};
  for (const kolom of KOLOM_BACKUP[kunci]) {
    if (baris[kolom] !== undefined) hasil[kolom] = baris[kolom];
  }
  return hasil;
}
// Menghapus SELURUH data laporan (file foto + semua tabel + kode
// owner buatan sendiri). Kode admin (env) tidak tersentuh.
// Pemanggil wajib membuat backup dulu; fungsi ini tidak membackup.
async function bersihkanSemuaData() {
  // Semua sesi owner lama diputus lebih dulu (gagal di sini =
  // proses batal sebelum data disentuh): sesudah dibersihkan/
  // direstore, owner wajib masuk lagi dengan kode yang berlaku.
  await naikkanVersiSesi([], true);
  // Aktivitas owner (IP/perangkat) adalah data pribadi: ikut
  // terhapus, dan tidak ikut backup, jadi restore tidak
  // menghidupkannya lagi. Gagal di sini = proses batal.
  await simpanSettingJSON(KUNCI_AKTIVITAS_OWNER, { sesi: [], aksi: [] });
  await simpanSettingJSON(KUNCI_CATATAN_RAHASIA, {});
  const foto = await ambilSemuaBaris("laporan_foto");
  if (foto.length) {
    await hapusObjekStorage(BUCKET_FOTO, foto.map((f) => f.storage_path));
  }
  // Urutan anak -> induk supaya tidak melanggar relasi.
  for (const tabel of ["laporan_foto", "laporan_item",
      "laporan_rekomendasi", "laporan_cek", "laporan_kamera",
      "laporan_villa"]) {
    await rest(`${tabel}?id=not.is.null`, { method: "DELETE" });
  }
  let kodeOwnerDibersihkan = true;
  try {
    await simpanKodeCustom({});
    await simpanSettingJSON(KUNCI_DATA_OWNER, []);
    await simpanSettingJSON(KUNCI_DETAIL_LOKASI, {});
    // Tanda tangan owner ikut terhapus bersama datanya; tanda tangan
    // teknisi adalah pengaturan admin, tetap disimpan (seperti nama
    // jenis sistem CCTV) supaya tidak perlu gambar ulang.
    const ttdInfo = await bacaTandaTangan();
    await simpanSettingJSON(KUNCI_TANDA_TANGAN,
      { teknisi: ttdInfo.data.teknisi, owner: {} });
  } catch { kodeOwnerDibersihkan = false; }
  const sisa = await hitungDataLaporan();
  const totalSisa = Object.values(sisa).reduce((a, b) => a + b, 0);
  if (totalSisa > 0) {
    throw new Error("Pembersihan belum tuntas, masih ada " +
      totalSisa + " baris data. Coba lagi atau periksa Supabase.");
  }
  return { kodeOwnerDibersihkan };
}
// Restore: ganti seluruh data sekarang dengan isi backup yang
// sudah diperiksa. File foto diunggah kembali ke bucket privat.
async function terapkanRestore(isiBackup) {
  const d = isiBackup.data;
  await bersihkanSemuaData();
  for (const [kunci, tabel] of TABEL_BACKUP) {
    const baris = d[kunci].map((b) => barisBersih(kunci, b));
    for (let i = 0; i < baris.length; i += 500) {
      try {
        await rest(tabel, { method: "POST",
          body: JSON.stringify(baris.slice(i, i + 500)) });
      } catch (e) {
        // Kolom kategori/jumlah belum ada (SQL aditif belum jalan):
        // lokasi tetap direstore tanpa dua kolom itu.
        if (kunci !== "villa" ||
            !/kategori_kamera|jumlah_kamera|column|schema cache/i
              .test(e.message)) throw e;
        const tanpaKategori = baris.slice(i, i + 500).map((b) => {
          const salin = { ...b };
          delete salin.kategori_kamera;
          delete salin.jumlah_kamera;
          return salin;
        });
        await rest(tabel, { method: "POST",
          body: JSON.stringify(tanpaKategori) });
      }
    }
  }
  let fotoDirestore = 0, fotoTanpaIsi = 0;
  await pastikanBucketFoto();
  for (const f of d.foto) {
    if (f.isiBase64) {
      await unggahObjekStorage(BUCKET_FOTO, f.storage_path,
        Buffer.from(f.isiBase64, "base64"), f.mime || "image/jpeg");
      fotoDirestore += 1;
    } else fotoTanpaIsi += 1;
  }
  if (isiBackup.kodeOwnerCustom &&
      typeof isiBackup.kodeOwnerCustom === "object") {
    await simpanKodeCustom(isiBackup.kodeOwnerCustom);
  }
  // Backup lama (sebelum fitur rename) tidak punya bagian ini:
  // saat itu yang berlaku nama bawaan, jadi restore mengembalikan
  // nama bawaan. Backup pengaman sebelum restore tetap menyimpan
  // nama ubahan admin bila perlu kembali.
  // Backup lama tanpa bagian ini: owner diturunkan lagi dari nama
  // owner pada lokasi hasil restore, detail alat kosong.
  const ownerRestore = isiBackup.dataOwner !== undefined
    ? normalisasiDataOwner(isiBackup.dataOwner).daftar : [];
  await simpanSettingJSON(KUNCI_DATA_OWNER, ownerRestore);
  const detailRestore = isiBackup.detailLokasi !== undefined
    ? normalisasiDetailLokasi(isiBackup.detailLokasi).peta : {};
  await simpanSettingJSON(KUNCI_DETAIL_LOKASI, detailRestore);
  // Backup lama tanpa bagian tanda tangan: tanda tangan owner kosong
  // (saat itu belum ada), tanda tangan teknisi yang sekarang tetap
  // dipakai. Backup baru mengembalikan keduanya persis.
  if (isiBackup.tandaTangan !== undefined) {
    await simpanSettingJSON(KUNCI_TANDA_TANGAN,
      normalisasiTandaTangan(isiBackup.tandaTangan).data);
  } else {
    const ttdInfo = await bacaTandaTangan();
    await simpanSettingJSON(KUNCI_TANDA_TANGAN,
      { teknisi: ttdInfo.data.teknisi, owner: {} });
  }
  const rahasiaRestore = isiBackup.catatanRahasiaAdmin !== undefined
    ? normalisasiCatatanRahasia(isiBackup.catatanRahasiaAdmin).peta : {};
  await simpanSettingJSON(KUNCI_CATATAN_RAHASIA, rahasiaRestore);
  const kategoriRestore = isiBackup.kategoriSistem !== undefined
    ? normalisasiKategoriSistem(isiBackup.kategoriSistem).kategori
    : kategoriSistemBawaan();
  await simpanKategoriSistem(kategoriRestore);
  return { kategoriSistem: kategoriRestore,
    jumlah: Object.fromEntries(
      TABEL_BACKUP.map(([kunci]) => [kunci, d[kunci].length])),
    fotoDirestore, fotoTanpaIsi };
}

/* ---------- Ubah baris database -> bentuk tampilan website ---------- */
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
function labelTanggal(iso) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  return `${d} ${BULAN[m - 1]} ${y}`;
}
const KELAS_KAPAN = { Segera: "offline", Berikutnya: "perhatian", Pantau: "normal" };

async function ambilData(sesi) {
  const semuaVillaAktif = await rest(
    "laporan_villa?select=*&aktif=eq.true&order=dibuat_pada.asc");
  // Owner hanya menerima lokasi-lokasi miliknya (satu kode, banyak lokasi).
  const villas = sesi.peran === "owner"
    ? villaMilikOwner(semuaVillaAktif, sesi)
    : semuaVillaAktif;
  if (!villas.length) return [];
  const ids = villas.map((v) => v.id).join(",");
  const [kamera, cek] = await Promise.all([
    rest(`laporan_kamera?select=*&villa_id=in.(${ids})&aktif=eq.true&order=urutan.asc`),
    rest(`laporan_cek?select=*&villa_id=in.(${ids})&order=tanggal.desc`),
  ]);
  let item = [], rekomendasi = [], foto = [];
  if (cek.length) {
    const cekIds = cek.map((c) => c.id).join(",");
    [item, rekomendasi, foto] = await Promise.all([
      rest(`laporan_item?select=*&cek_id=in.(${cekIds})&order=urutan.asc`),
      rest(`laporan_rekomendasi?select=*&cek_id=in.(${cekIds})&order=urutan.asc`),
      rest(`laporan_foto?select=*&cek_id=in.(${cekIds})&order=urutan.asc`),
    ]);
  }
  const detailInfo = await bacaDetailLokasi();
  const rahasiaInfo = sesi.peran === "admin"
    ? await bacaCatatanRahasia() : null;
  const fotoAdminInfo = sesi.peran === "admin"
    ? await bacaFotoAdmin() : null;
  const fotoDenganUrl = await Promise.all(foto.map(async (f) => ({
    id: f.id, cek_id: f.cek_id, keterangan: f.keterangan || "",
    url: await urlFotoBertanda(f.storage_path),
  })));

  return villas.map((v) => ({
    id: v.id, nama: v.nama, area: v.area, owner: v.owner_nama, asli: true,
    kategoriKamera: v.kategori_kamera || "",
    jumlahKamera: v.jumlah_kamera ||
      kamera.filter((k) => k.villa_id === v.id).length,
    daftarKamera: kamera.filter((k) => k.villa_id === v.id).map((k) => k.lokasi),
    detailAlat: sesi.peran === "admin"
      ? normalisasiDetailAlat(detailInfo.peta[v.id])
      : detailAlatUntukOwner(detailInfo.peta[v.id]),
    // Penanda saja untuk admin; isi catatan rahasia diambil terpisah
    // saat admin menekan Lihat/Salin. Owner tidak menerima field ini.
    ...(sesi.peran === "admin"
      ? { punyaCatatanRahasia: !!rahasiaInfo.peta[v.id],
          jumlahFotoAdmin: (fotoAdminInfo.peta[v.id] || []).length } : {}),
    laporan: cek.filter((c) => c.villa_id === v.id).map((c) => {
      const items = item.filter((i) => i.cek_id === c.id);
      const sistem = (jenis, nilaiBawaan) => {
        const i = items.find((x) => x.jenis === jenis);
        return i
          ? { status: i.status, nilai: i.nilai || nilaiBawaan, keterangan: i.catatan }
          : { status: "normal", nilai: nilaiBawaan, keterangan: "Tidak ada masalah." };
      };
      return {
        id: c.id, villaId: v.id, asli: true,
        tanggalISO: String(c.tanggal).slice(0, 10),
        tanggal: labelTanggal(c.tanggal),
        jam: c.jam || "—", teknisi: c.teknisi,
        kunjunganBerikutnya: labelTanggal(c.kunjungan_berikutnya),
        ringkasan: c.ringkasan, kesimpulan: c.kesimpulan,
        fokusBerikutnya: c.fokus_berikutnya,
        keputusanOwner: c.keputusan_owner || "",
        kamera: items.filter((i) => i.jenis === "kamera").map((i) => ({
          lokasi: i.nama, status: i.status, keterangan: i.catatan,
        })),
        rekaman: sistem("rekaman", "Normal"),
        penyimpanan: sistem("penyimpanan", "—"),
        lihatHp: sistem("lihat_hp", "Bisa"),
        alatPerekam: sistem("alat_perekam", "Normal"),
        rekomendasi: rekomendasi.filter((r) => r.cek_id === c.id).map((r) => ({
          teks: r.teks, kapan: r.kapan, kelas: KELAS_KAPAN[r.kapan] || "perhatian",
        })),
        foto: fotoDenganUrl.filter((f) => f.cek_id === c.id && f.url),
      };
    }),
  }));
}

/* ---------- Batas percobaan login (per alamat, di memori) ---------- */
const percobaan = new Map();
function bolehLogin(ip) {
  const kini = Date.now();
  const daftar = (percobaan.get(ip) || []).filter((t) => kini - t < 15 * 60 * 1000);
  percobaan.set(ip, daftar);
  return daftar.length < 10;
}
function catatGagalLogin(ip) {
  const daftar = percobaan.get(ip) || [];
  daftar.push(Date.now());
  percobaan.set(ip, daftar);
}

/* ---------- Anti double simpan di server ----------
   Browser sudah mematikan tombol saat proses, ini pengaman kedua:
   permintaan yang sama yang datang bersamaan (klik dua kali, dua
   tab, kirim ulang) hanya satu yang jalan, sisanya dijawab 409
   "sedang diproses". Kunci lepas sendiri saat respon selesai. */
const prosesServer = new Map(); // kunci -> waktu mulai
function ambilKunciProses(res, kunci) {
  const kini = Date.now();
  const lama = prosesServer.get(kunci);
  if (lama && kini - lama < 60 * 1000) return false;
  prosesServer.set(kunci, kini);
  let lepas = () => {
    if (prosesServer.get(kunci) === kini) prosesServer.delete(kunci);
  };
  if (res && typeof res.once === "function") {
    res.once("finish", lepas);
    res.once("close", lepas);
  }
  setTimeout(lepas, 60 * 1000).unref?.();
  return true;
}
function tolakSedangProses(res) {
  return kirim(res, 409, { ok: false,
    pesan: "Sedang diproses, jangan klik lagi. Tunggu sampai selesai." });
}
// Hasil simpan lokasi baru diingat sebentar menurut kunci idempoten
// dari form: kirim ulang form yang sama mengembalikan lokasi yang
// sama, bukan membuat lokasi dobel.
const hasilSimpanVilla = new Map(); // kunci -> {hash, hasil, waktu}
function ingatHasilSimpanVilla(kunci, hash, hasil) {
  const kini = Date.now();
  for (const [k, v] of hasilSimpanVilla) {
    if (kini - v.waktu > 30 * 60 * 1000) hasilSimpanVilla.delete(k);
  }
  hasilSimpanVilla.set(kunci, { hash, hasil, waktu: kini });
}

/* ---------- Handler utama ---------- */
async function handlerLaporan(req, res) {
  aturEnv(req.envServer); // Cloudflare: binding; Vercel: process.env
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return kirim(res, 503, { ok: false,
      pesan: "Env SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum lengkap di server." });
  }
  const url = new URL(req.url, "https://laporan.gtg.my.id");
  const aksi = url.searchParams.get("aksi") || "";
  let sesi = bacaSesi(req);
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "anon";

  try {
    /* --- Status + sesi --- */
    if (sesi?.peran === "owner" && !(await sesiOwnerMasihBerlaku(sesi))) {
      sesi = null;
      if (req.method === "GET" && aksi === "status") {
        let database = false;
        try { await rest("laporan_villa?select=id&limit=1"); database = true; }
        catch { database = false; }
        return kirim(res, 200, { ok: true, database,
          adminSiap: KODE_ADMIN.length >= 8, sesi: null }, {
          "Set-Cookie": `${NAMA_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
      }
    }
    if (req.method === "GET" && aksi === "status") {
      let database = false;
      try { await rest("laporan_villa?select=id&limit=1"); database = true; }
      catch { database = false; }
      return kirim(res, 200, {
        ok: true, database,
        adminSiap: KODE_ADMIN.length >= 8,
        sesi: sesi ? { peran: sesi.peran, nama: sesi.nama || "",
          villaId: sesi.villaId || "", ownerKey: sesi.ownerKey || "" } : null,
      });
    }

    /* --- Data laporan (hanya yang sudah login) --- */
    if (req.method === "GET" && aksi === "data") {
      if (!sesi) return kirim(res, 401, { ok: false, pesan: "Belum masuk laporan. Masuk dulu dengan kode akses." });
      if (sesi.peran === "owner")
        await catatAktivitasOwner("aktif", infoAktivitasDariReq(req, ip, sesi));
      const [villa, kategoriInfo, ttdInfo] = await Promise.all([
        ambilData(sesi), bacaKategoriSistem(), bacaTandaTangan(),
      ]);
      // Tanda tangan teknisi tampil ke admin + owner. Tanda tangan
      // owner: owner hanya menerima miliknya sendiri; admin menerima
      // semua (untuk pratinjau owner + tanda dokumen terkunci).
      const kunciTtdSaya = sesi.peran === "owner"
        ? (sesi.ownerKey || ("villa:" + (sesi.villaId || ""))) : "";
      const tandaTangan = { teknisi: ttdInfo.data.teknisi, owner: {} };
      for (const [kunci, isi] of Object.entries(ttdInfo.data.owner)) {
        if (sesi.peran === "admin" ||
            kunci.startsWith(kunciTtdSaya + "|"))
          tandaTangan.owner[kunci] = isi;
      }
      let dataOwner = [];
      if (sesi.peran === "admin") {
        const [ownerInfo, petaCustom, semuaVilla] = await Promise.all([
          bacaDataOwner(), bacaKodeCustom(),
          rest("laporan_villa?select=id,nama,owner_nama&aktif=eq.true"),
        ]);
        dataOwner = gabungDataOwner(ownerInfo.daftar, semuaVilla,
          petaCustom || {});
      }
      return kirim(res, 200, { ok: true, villa, dataOwner,
        kategoriSistem: kategoriInfo.kategori,
        tandaTangan, kunciTandaTanganSaya: kunciTtdSaya });
    }

    if (req.method !== "POST") {
      return kirim(res, 405, { ok: false, pesan: "Metode tidak didukung." });
    }
    const body = await bacaBody(req);

    /* --- Login admin (kode env) / owner (satu kode semua lokasinya) ---
       aksi "masuk-admin" khusus halaman /admin: hanya kode admin yang
       diterima, kode owner ditolak supaya /admin hanya untuk Diyan. */
    if (aksi === "masuk" || aksi === "masuk-admin") {
      const kode = String(body.kode || "").trim();
      if (!kode) return kirim(res, 400, { ok: false, pesan: "Kode akses laporan wajib diisi." });
      if (!bolehLogin(ip)) {
        return kirim(res, 429, { ok: false,
          pesan: "Terlalu banyak percobaan. Tunggu 15 menit lalu coba lagi." });
      }
      if (!ambilKunciProses(res,
          "masuk:" + ip + ":" + sha256(kode).toString("hex").slice(0, 16))) {
        return tolakSedangProses(res);
      }
      await new Promise((r) => setTimeout(r, 500)); // perlambat tebak kode

      if (KODE_ADMIN.length >= 8 && samaAman(kode, KODE_ADMIN)) {
        if (aksi !== "masuk-admin") {
          // Pemisahan tegas: halaman owner hanya menerima kode owner.
          catatGagalLogin(ip);
          return kirim(res, 403, { ok: false,
            pesan: "Kode admin tidak bisa dipakai di halaman owner. Admin GTG masuk lewat /admin; owner memakai kode akses dari GTG COMPUTER." });
        }
        pastikanBucketFoto().catch(() => {}); // siapkan bucket privat
        return kirim(res, 200, { ok: true, peran: "admin" },
          { "Set-Cookie": buatCookieSesi({ peran: "admin", nama: "Admin GTG" }) });
      }
      if (aksi === "masuk-admin") {
        catatGagalLogin(ip);
        return kirim(res, 403, { ok: false,
          pesan: "Halaman /admin hanya untuk admin GTG. Kode owner tidak bisa masuk dari sini." });
      }
      // Kode owner buatan admin dicek dulu: satu kode membuka semua
      // lokasi owner itu. Owner yang sudah punya kode buatan sendiri
      // TIDAK bisa lagi masuk dengan kode otomatis/lama, jadi kode
      // yang diganti benar-benar tercabut.
      const villas = await rest(
        "laporan_villa?select=id,nama,owner_nama&aktif=eq.true");
      const petaCustom = (await bacaKodeCustom()) || {};
      const ownerInfo = await bacaDataOwner();
      const daftarOwner = gabungDataOwner(ownerInfo.daftar, villas, petaCustom);
      const hashMasuk = hashKodeCustom(kode);
      const ownerKeyCustom = Object.keys(petaCustom)
        .find((k) => samaAman(hashMasuk, petaCustom[k].hash));
      // Owner bisa dibuat + diberi kode DULU sebelum punya lokasi:
      // kode custom maupun otomatisnya tetap bisa masuk (lokasi yang
      // nanti dipilihkan owner itu otomatis ikut terbuka).
      let ownerCocok = ownerKeyCustom
        ? daftarOwner.find((o) => o.ownerKey === ownerKeyCustom) : null;
      let villa = ownerKeyCustom
        ? villas.find((v) => kunciOwner(v.owner_nama) === ownerKeyCustom)
        : null;
      if (!ownerCocok && !villa && !ownerKeyCustom) {
        // Kode otomatis: cocokkan owner terdaftar + kelompok owner
        // tiap lokasi aktif. Kode lama per lokasi juga diterima dan
        // membuka semua lokasi milik owner yang sama, kecuali owner
        // itu sudah memakai kode buatan sendiri.
        const kodeBersih = kode.toUpperCase();
        ownerCocok = daftarOwner.find((o) =>
          !petaCustom[o.ownerKey] &&
          samaAman(kodeBersih, buatKodeOwner("owner-group:" + o.ownerKey)));
        villa = villas.find((v) =>
          !petaCustom[kunciOwner(v.owner_nama)] &&
          (samaAman(kodeBersih, kodeOwnerUntuk(v)) ||
           samaAman(kodeBersih, kodeOwnerLama(v.id))));
      }
      if (ownerCocok || villa) {
        const ownerKey = ownerCocok?.ownerKey || kunciOwner(villa.owner_nama);
        const milikOwner = villaMilikOwner(villas,
          { ownerKey, villaId: villa?.id || "" });
        const namaOwner = ownerCocok?.nama ||
          String(villa.owner_nama || "").trim() || villa.nama;
        const versi = (await bacaVersiSesi()) || { global: 0, perOwner: {} };
        const sid = crypto.randomUUID();
        await catatAktivitasOwner("login", {
          ...infoAktivitasDariReq(req, ip,
            { ownerKey, nama: namaOwner }, sid),
          tujuan: tujuanAktivitasBersih(body.tujuan),
          halaman: true });
        return kirim(res, 200, { ok: true, peran: "owner",
            owner: namaOwner, jumlahVilla: milikOwner.length },
          { "Set-Cookie": buatCookieSesi(
            { peran: "owner", nama: namaOwner, ownerKey, sid,
              sv: versi.perOwner[ownerKey] || 0, gv: versi.global,
              villaId: villa?.id || milikOwner[0]?.id || "" }) });
      }
      catatGagalLogin(ip);
      return kirim(res, 401, { ok: false, pesan: "Kode akses tidak dikenal. Periksa lagi kode dari GTG COMPUTER." });
    }

    if (aksi === "keluar") {
      if (sesi?.peran === "owner")
        await catatAktivitasOwner("keluar",
          infoAktivitasDariReq(req, ip, sesi));
      return kirim(res, 200, { ok: true }, {
        "Set-Cookie": `${NAMA_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
      });
    }

    /* --- Semua aksi di bawah wajib login --- */
    if (!sesi) return kirim(res, 401, { ok: false, pesan: "Belum masuk laporan. Masuk dulu dengan kode akses." });
    const wajibAdmin = () => {
      if (sesi.peran !== "admin") {
        kirim(res, 403, { ok: false, pesan: "Menu ini hanya untuk admin/teknisi GTG." });
        return false;
      }
      return true;
    };

    /* --- Owner: heartbeat tab aktif + aksi Print/Unduh/buka halaman ---
       Hanya sesi owner; admin ditolak supaya pratinjau admin tidak
       tercatat sebagai aktivitas owner. Isi yang diterima hanya rute
       halaman yang dikenal + konteks aman pendek. */
    if (aksi === "owner-aktif") {
      if (sesi.peran !== "owner") {
        return kirim(res, 403, { ok: false,
          pesan: "Heartbeat aktivitas hanya untuk sesi owner." });
      }
      const tujuan = tujuanAktivitasBersih(body.halaman);
      const jenisAksi = ["buka", "print", "unduh"].includes(body.aksiJenis)
        ? body.aksiJenis : "";
      await catatAktivitasOwner("heartbeat", {
        ...infoAktivitasDariReq(req, ip, sesi), tujuan, halaman: true,
        konteksHalaman: teksBersih(body.konteksHalaman, 160),
        aksiJenis: jenisAksi,
        konteksAksi: teksBersih(body.konteksAksi, 200) });
      return kirim(res, 200, { ok: true });
    }

    /* --- Admin: Aktivitas Owner (monitoring, khusus admin) --- */
    if (aksi === "aktivitas-owner") {
      if (!wajibAdmin()) return;
      const { daftar, aksi: daftarAksi, terbaca } =
        await bacaAktivitasOwner();
      if (!terbaca) {
        return kirim(res, 503, { ok: false,
          pesan: "Penyimpanan aktivitas owner belum siap (tabel app_settings Supabase GTG tidak terbaca)." });
      }
      // Pangkas >90 hari juga saat dibaca, simpan hasil pangkasnya.
      simpanAktivitasOwner({ sesi: daftar, aksi: daftarAksi }).catch(() => {});
      return kirim(res, 200, { ok: true, aktivitas: daftar,
        aksiOwner: daftarAksi,
        batasHari: AKTIVITAS_BATAS_HARI,
        maksEntri: AKTIVITAS_MAKS_ENTRI,
        maksAksi: AKTIVITAS_MAKS_AKSI,
        sekarang: new Date().toISOString() });
    }

    /* --- Admin: Catatan Rahasia per lokasi (username & password) --- */
    if (aksi === "ambil-catatan-rahasia" ||
        aksi === "simpan-catatan-rahasia") {
      if (!wajibAdmin()) return;
      const villaId = String(body.villaId || "");
      const [villa] = await rest(
        `laporan_villa?select=id,nama&id=eq.${encodeURIComponent(villaId)}`);
      if (!villa) return kirim(res, 404, { ok: false,
        pesan: "Data lokasi tidak ditemukan." });
      const rahasiaInfo = await bacaCatatanRahasia();
      if (!rahasiaInfo.terbaca) {
        return kirim(res, 503, { ok: false,
          pesan: "Penyimpanan catatan rahasia admin belum siap (tabel app_settings Supabase GTG tidak terbaca)." });
      }
      if (aksi === "ambil-catatan-rahasia") {
        const entri = rahasiaInfo.peta[villaId];
        if (!entri) return kirim(res, 200, { ok: true, ada: false, isi: "" });
        try {
          return kirim(res, 200, { ok: true, ada: true,
            isi: dekripsiCatatanRahasia(entri), diubah: entri.diubah || "" });
        } catch {
          return kirim(res, 500, { ok: false,
            pesan: "Catatan rahasia lokasi ini tidak bisa dibuka. Kemungkinan rahasia server berubah sejak catatan disimpan; isi ulang username/password-nya lalu simpan lagi." });
        }
      }
      const isi = String(body.isi || "").trim();
      if (isi.length > CATATAN_RAHASIA_MAKS) {
        return kirim(res, 400, { ok: false,
          pesan: `Catatan rahasia maksimal ${CATATAN_RAHASIA_MAKS} karakter.` });
      }
      if (isi) rahasiaInfo.peta[villaId] = enkripsiCatatanRahasia(isi);
      else delete rahasiaInfo.peta[villaId];
      await simpanSettingJSON(KUNCI_CATATAN_RAHASIA, rahasiaInfo.peta);
      return kirim(res, 200, { ok: true, ada: !!isi,
        pesan: isi
          ? `Catatan rahasia admin lokasi ${villa.nama} tersimpan terenkripsi, hanya admin yang bisa melihatnya.`
          : `Catatan rahasia admin lokasi ${villa.nama} sudah dihapus.` });
    }


    /* --- Admin: foto khusus admin per lokasi --- */
    if (aksi === "ambil-foto-admin" || aksi === "unggah-foto-admin" ||
        aksi === "hapus-foto-admin") {
      if (!wajibAdmin()) return;
      const villaId = String(body.villaId || "");
      const [villa] = await rest(
        `laporan_villa?select=id,nama&id=eq.${encodeURIComponent(villaId)}`);
      if (!villa) return kirim(res, 404, { ok: false,
        pesan: "Data lokasi tidak ditemukan." });
      const info = await bacaFotoAdmin();
      if (!info.terbaca) return kirim(res, 503, { ok: false,
        pesan: "Penyimpanan foto admin belum siap." });
      const daftar = info.peta[villaId] || [];
      if (aksi === "ambil-foto-admin") {
        const masaHari = Math.min(30, Math.max(1,
          Math.floor(Number(body.masaHari) || 0)));
        const foto = await Promise.all(daftar.map(async (f) => ({
          path: f.path, nama: f.nama, diubah: f.diubah,
          url: await urlFotoBertanda(f.path,
            masaHari ? masaHari * 24 * 60 * 60 : 60 * 60) })));
        return kirim(res, 200, { ok: true, foto: foto.filter((f) => f.url),
          maks: FOTO_ADMIN_MAKS });
      }
      if (aksi === "hapus-foto-admin") {
        const path = String(body.path || "");
        if (!daftar.some((f) => f.path === path))
          return kirim(res, 404, { ok: false, pesan: "Foto admin tidak ditemukan." });
        await hapusObjekStorage(BUCKET_FOTO, [path]);
        info.peta[villaId] = daftar.filter((f) => f.path !== path);
        await simpanSettingJSON(KUNCI_FOTO_ADMIN, info.peta);
        return kirim(res, 200, { ok: true,
          pesan: "Foto admin terhapus.", jumlahFoto: info.peta[villaId].length });
      }
      const { dataBase64, mime, nama } = body;
      if (!dataBase64) return kirim(res, 400, { ok: false,
        pesan: "Pilih foto dulu." });
      if (!["image/jpeg", "image/png", "image/webp"].includes(mime || "image/jpeg"))
        return kirim(res, 400, { ok: false,
          pesan: "Format foto tidak didukung. Pakai JPG, PNG, atau WebP." });
      if (daftar.length >= FOTO_ADMIN_MAKS) return kirim(res, 400,
        { ok: false, pesan: `Foto admin lokasi ini sudah ${daftar.length} foto (maksimal ${FOTO_ADMIN_MAKS}).` });
      const isiFoto = Buffer.from(dataBase64, "base64");
      if (!isiFoto.length || isiFoto.length > 5 * 1024 * 1024)
        return kirim(res, 400, { ok: false,
          pesan: "Foto kosong atau terlalu besar sesudah kompresi (maksimal 5 MB per foto)." });
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      const sidik = sha256(isiFoto).toString("hex").slice(0, 32);
      const path = `admin/${villaId}/${sidik}.${ext}`;
      if (daftar.some((f) => f.path === path))
        return kirim(res, 200, { ok: true, sudahAda: true,
          pesan: "Foto yang sama sudah ada.", jumlahFoto: daftar.length });
      await pastikanBucketFoto();
      const resp = await fetch(
        `${SUPABASE_URL}/storage/v1/object/${BUCKET_FOTO}/${path}`, {
          method: "POST",
          headers: { apikey: SERVICE_KEY,
            Authorization: "Bearer " + SERVICE_KEY,
            "Content-Type": mime || "image/jpeg", "x-upsert": "true" },
          body: isiFoto });
      if (!resp.ok) throw new Error("Unggah foto admin gagal: " + (await resp.text()));
      daftar.push({ path, nama: teksBersih(nama, 160) || "Foto admin",
        diubah: new Date().toISOString() });
      info.peta[villaId] = daftar;
      await simpanSettingJSON(KUNCI_FOTO_ADMIN, info.peta);
      return kirim(res, 200, { ok: true,
        pesan: "Foto admin tersimpan, hanya admin yang bisa melihatnya.",
        jumlahFoto: daftar.length });
    }

    /* --- Admin: Data Owner (owner + kode dibuat dulu) ---
       Owner dibuat sebelum lokasi/kamera ada; lokasi memilih owner
       dari daftar ini. Edit nama owner memperbarui nama owner pada
       semua lokasinya dan memindahkan kode custom-nya. Hapus owner
       hanya bila sudah tidak punya lokasi. */
    if (aksi === "simpan-owner" || aksi === "hapus-owner") {
      if (!wajibAdmin()) return;
      if (!ambilKunciProses(res, "data-owner")) return tolakSedangProses(res);
      const ownerInfo = await bacaDataOwner();
      if (!ownerInfo.terbaca) {
        return kirim(res, 503, { ok: false,
          pesan: "Penyimpanan Data Owner belum siap (tabel app_settings Supabase GTG tidak terbaca)." });
      }
      const villas = await rest(
        "laporan_villa?select=id,nama,owner_nama&aktif=eq.true");
      const petaCustom = await bacaKodeCustom();
      const gabungan = gabungDataOwner(ownerInfo.daftar, villas, petaCustom || {});
      if (aksi === "hapus-owner") {
        const target = gabungan.find((o) =>
          o.id === String(body.ownerId || "") ||
          o.ownerKey === String(body.ownerKey || ""));
        if (!target) return kirim(res, 404, { ok: false, pesan: "Data owner tidak ditemukan." });
        if (target.jumlahLokasi > 0) {
          return kirim(res, 409, { ok: false,
            pesan: `Owner ${target.nama} masih punya ${target.jumlahLokasi} lokasi (${target.daftarLokasi.join(", ")}). Pindahkan lokasi itu ke owner lain dulu lewat Edit Data Lokasi, baru owner bisa dihapus.` });
        }
        if (String(body.konfirmasi || "").trim() !== "DELETE" &&
            String(body.konfirmasi || "").trim() !== target.nama) {
          return kirim(res, 400, { ok: false,
            pesan: `Konfirmasi tidak cocok. Ketik DELETE atau nama owner persis: ${target.nama}` });
        }
        await naikkanVersiSesi([target.ownerKey]);
        await sesuaikanAktivitasOwner(target.ownerKey, "", "");
        await simpanSettingJSON(KUNCI_DATA_OWNER,
          ownerInfo.daftar.filter((o) => kunciOwner(o.nama) !== target.ownerKey));
        if (petaCustom && petaCustom[target.ownerKey]) {
          delete petaCustom[target.ownerKey];
          await simpanKodeCustom(petaCustom).catch(() => {});
        }
        return kirim(res, 200, { ok: true, nama: target.nama,
          pesan: `Data owner ${target.nama} dan kode aksesnya sudah dihapus.` });
      }
      const nama = teksBersih(body.nama, 120).replace(/\s+/g, " ");
      const kunciBaru = kunciOwner(nama);
      if (!nama || !kunciBaru)
        return kirim(res, 400, { ok: false, pesan: "Nama owner wajib diisi." });
      const wa = teksBersih(body.wa, 30);
      if (wa && !/^[+0-9][0-9 .()-]*$/.test(wa))
        return kirim(res, 400, { ok: false, pesan: "Nomor WhatsApp owner tidak sah. Isi angka saja, misalnya 081234567890." });
      const ownerId = String(body.ownerId || "");
      const lama = ownerId
        ? gabungan.find((o) => o.id === ownerId) : null;
      if (ownerId && !lama)
        return kirim(res, 404, { ok: false, pesan: "Data owner tidak ditemukan." });
      const bentrok = gabungan.find((o) =>
        o.ownerKey === kunciBaru && o.id !== ownerId);
      if (bentrok) {
        return kirim(res, 409, { ok: false,
          pesan: `Owner "${bentrok.nama}" sudah ada di Data Owner. Pilih owner itu dari daftar, jangan buat dobel.` });
      }
      // Kode buatan sendiri boleh sekalian dibuat saat owner dibuat.
      const kodeBaru = String(body.kodeBaru || "").trim();
      if (kodeBaru) {
        const tidakSah = pesanKodeCustomTidakSah(kodeBaru);
        if (tidakSah) return kirim(res, 400, { ok: false, pesan: tidakSah });
        if (!petaCustom) {
          return kirim(res, 503, { ok: false,
            pesan: "Penyimpanan kode owner belum siap. Owner belum disimpan." });
        }
        if (KODE_ADMIN && samaAman(normalisasiKodeCustom(kodeBaru),
            normalisasiKodeCustom(KODE_ADMIN))) {
          return kirim(res, 400, { ok: false,
            pesan: "Kode owner tidak boleh sama dengan kode admin GTG. Buat kode lain." });
        }
        const hashBaru = hashKodeCustom(kodeBaru);
        const kunciLamaKode = lama?.ownerKey || kunciBaru;
        if (Object.entries(petaCustom).some(([k, isi]) =>
            k !== kunciLamaKode && k !== kunciBaru &&
            samaAman(hashBaru, isi.hash))) {
          return kirim(res, 409, { ok: false,
            pesan: "Kode itu sudah dipakai owner lain. Satu kode hanya untuk satu owner, buat kode yang berbeda." });
        }
        const kodeBersih = normalisasiKodeCustom(kodeBaru);
        if (gabungan.some((o) => samaAman(kodeBersih,
              buatKodeOwner("owner-group:" + o.ownerKey))) ||
            villas.some((v) => samaAman(kodeBersih, kodeOwnerLama(v.id)))) {
          return kirim(res, 409, { ok: false,
            pesan: "Kode itu sama dengan kode otomatis yang sudah ada. Buat kode buatan sendiri yang berbeda." });
        }
      }
      const kini = new Date().toISOString();
      const catatanAdmin = teksBersih(body.catatanAdmin, 2000);
      let daftarBaru;
      if (lama?.terdaftar) {
        daftarBaru = ownerInfo.daftar.map((o) => o.id === lama.id
          ? { ...o, nama, wa, catatanAdmin, diubah: kini } : o);
      } else {
        // Owner baru, atau owner lama turunan yang kini didaftarkan.
        daftarBaru = [...ownerInfo.daftar.filter((o) =>
          kunciOwner(o.nama) !== lama?.ownerKey),
          { id: lama && !lama.id.startsWith("turunan-") ? lama.id
              : crypto.randomUUID(),
            nama, wa, catatanAdmin,
            dibuat: lama?.dibuat || kini, diubah: kini }];
      }
      if (kodeBaru || (lama && lama.ownerKey !== kunciBaru))
        await naikkanVersiSesi([lama?.ownerKey, kunciBaru]);
      await simpanSettingJSON(KUNCI_DATA_OWNER, daftarBaru);
      // Nama owner berubah: semua lokasinya ikut nama baru dan kode
      // custom pindah, jadi owner tidak kehilangan aksesnya.
      if (lama && lama.ownerKey !== kunciBaru) {
        for (const v of villas.filter((x) =>
            kunciOwner(x.owner_nama) === lama.ownerKey)) {
          await rest(`laporan_villa?id=eq.${encodeURIComponent(v.id)}`, {
            method: "PATCH", body: JSON.stringify({ owner_nama: nama }) });
        }
        if (petaCustom && petaCustom[lama.ownerKey] && !kodeBaru) {
          petaCustom[kunciBaru] = { ...petaCustom[lama.ownerKey], nama };
          delete petaCustom[lama.ownerKey];
          await simpanKodeCustom(petaCustom).catch(() => {});
        }
        await sesuaikanAktivitasOwner(lama.ownerKey, kunciBaru, nama);
        // Tanda tangan owner ikut pindah kunci nama baru, supaya
        // dokumen yang sudah ditandatangani tetap terkunci.
        const ttdInfo = await bacaTandaTangan();
        if (ttdInfo.terbaca) {
          let pindah = false;
          for (const kunci of Object.keys(ttdInfo.data.owner)) {
            if (kunci.startsWith(lama.ownerKey + "|")) {
              const kunciBaruTtd = kunciBaru + kunci.slice(lama.ownerKey.length);
              ttdInfo.data.owner[kunciBaruTtd] = {
                ...ttdInfo.data.owner[kunci], namaOwner: nama };
              delete ttdInfo.data.owner[kunci];
              pindah = true;
            }
          }
          if (pindah)
            await simpanSettingJSON(KUNCI_TANDA_TANGAN, ttdInfo.data)
              .catch(() => {});
        }
      }
      if (kodeBaru) {
        if (lama && lama.ownerKey !== kunciBaru)
          delete petaCustom[lama.ownerKey];
        petaCustom[kunciBaru] = { hash: hashKodeCustom(kodeBaru),
          nama, diubah: kini };
        await simpanKodeCustom(petaCustom);
      }
      const tersimpan = daftarBaru.find((o) => kunciOwner(o.nama) === kunciBaru);
      const customAktif = !!(petaCustom && petaCustom[kunciBaru]);
      return kirim(res, 200, { ok: true, ownerId: tersimpan.id,
        owner: nama, ownerKey: kunciBaru, kodeCustomAktif: customAktif,
        kodeOwner: customAktif ? ""
          : buatKodeOwner("owner-group:" + kunciBaru),
        jumlahLokasi: lama?.jumlahLokasi || 0,
        pesan: lama
          ? `Data owner ${nama} tersimpan. Semua lokasinya memakai owner ini dan satu kode akses yang sama.`
          : `Owner ${nama} dibuat. ${customAktif
              ? "Kode buatan sendiri aktif; kirim kode itu ke owner lewat WhatsApp."
              : "Kode otomatisnya tampil di daftar Data Owner; kirim ke owner lewat WhatsApp."} ` +
            "Sekarang buat Data Lokasi CCTV dan pilih owner ini; kamera mengikuti lokasinya." });
    }

    /* --- Admin: data lokasi baru (dibuat sekali) --- */
    if (aksi === "simpan-villa") {
      if (!wajibAdmin()) return;
      const nama = String(body.nama || "").trim();
      const KATEGORI_SAH = ["analog", "ip-poe", "smart-wifi"];
      const kategoriKamera = String(body.kategoriKamera || "").trim();
      const jumlahKamera = Math.floor(Number(body.jumlahKamera) || 0);
      const daftarKamera = (body.daftarKamera || [])
        .map((s, i) => String(s).trim() || `Cam ${i + 1}`);
      if (!nama || !KATEGORI_SAH.includes(kategoriKamera)
          || jumlahKamera < 1 || jumlahKamera > 64
          || daftarKamera.length !== jumlahKamera) {
        return kirim(res, 400, { ok: false,
          pesan: "Nama lokasi, jenis sistem CCTV, dan jumlah kamera terpasang (1-64) wajib benar." });
      }
      if (new Set(daftarKamera.map((n) => n.toLowerCase())).size !== daftarKamera.length) {
        return kirim(res, 400, { ok: false,
          pesan: "Nama/lokasi kamera tidak boleh sama." });
      }
      // Owner dipilih dari Data Owner (ownerKey); teks owner lama
      // tetap diterima. Nama yang disimpan nama owner terdaftar.
      const ownerInfoBaru = await bacaDataOwner();
      const villasAda = await rest(
        "laporan_villa?select=id,nama,owner_nama&aktif=eq.true");
      const ownerDipilih = gabungDataOwner(ownerInfoBaru.daftar, villasAda, {})
        .find((o) => o.ownerKey === String(body.ownerKey || "") ||
          o.id === String(body.ownerId || ""));
      const namaOwnerBaru = ownerDipilih?.nama ||
        String(body.owner || "").trim();
      if (!namaOwnerBaru) {
        return kirim(res, 400, { ok: false,
          pesan: "Pilih owner dari Data Owner dulu. Bila belum ada, buat owner + kodenya di menu Data Owner, baru buat lokasi ini." });
      }
      const barisVilla = {
        nama, area: String(body.area || "Bali").trim(),
        owner_nama: namaOwnerBaru, aktif: true,
      };
      // Idempoten: form yang sama dikirim ulang (klik dua kali /
      // respon hilang) mengembalikan lokasi yang sama, bukan dobel.
      const detailAlatBaru = normalisasiDetailAlat(body.detailAlat);
      const hashIsi = sha256(JSON.stringify([nama, barisVilla.area,
        barisVilla.owner_nama, kategoriKamera, jumlahKamera, daftarKamera,
        detailAlatBaru]))
        .toString("hex");
      const kunciIdempoten = String(body.kunciIdempoten || "").slice(0, 100);
      if (kunciIdempoten) {
        const pernah = hasilSimpanVilla.get(kunciIdempoten);
        if (pernah && pernah.hash === hashIsi
            && Date.now() - pernah.waktu < 30 * 60 * 1000) {
          return kirim(res, 200, pernah.hasil);
        }
      }
      if (!ambilKunciProses(res,
          "simpan-villa:" + (kunciIdempoten || hashIsi))) {
        return tolakSedangProses(res);
      }
      let villa, peringatan = "";
      try {
        [villa] = await rest("laporan_villa", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ ...barisVilla,
            kategori_kamera: kategoriKamera, jumlah_kamera: jumlahKamera }),
        });
      } catch (e) {
        // SQL aditif kategori/jumlah belum dijalankan: lokasi tetap
        // tersimpan, kategori menyusul setelah SQL dijalankan.
        if (!/kategori_kamera|jumlah_kamera|column|schema cache/i.test(e.message)) throw e;
        [villa] = await rest("laporan_villa", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(barisVilla),
        });
        peringatan = "Lokasi tersimpan, tetapi kategori/jumlah kamera belum " +
          "masuk database. Jalankan SQL supabase/laporan-kategori-kamera.sql " +
          "di Supabase GTG, lalu buat ulang/edit data lokasi ini.";
      }
      await rest("laporan_kamera", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates" },
        body: JSON.stringify(daftarKamera.map((lokasi, i) => ({
          villa_id: villa.id, lokasi, urutan: i, aktif: true,
        }))),
      });
      try { await simpanDetailLokasi(villa.id, detailAlatBaru); }
      catch (e) {
        peringatan = (peringatan ? peringatan + " " : "") +
          "Detail alat/catatan lokasi belum tersimpan (" + e.message +
          "). Edit lokasi ini untuk menyimpannya lagi.";
      }
      const infoKode = await infoKodeOwner(
        { ...villa, owner_nama: barisVilla.owner_nama });
      const hasilVilla = { ok: true, villaId: villa.id,
        kodeOwner: infoKode.kodeOwner, kodeCustomAktif: infoKode.customAktif,
        ...(peringatan ? { peringatan } : {}) };
      if (kunciIdempoten) ingatHasilSimpanVilla(kunciIdempoten, hashIsi, hasilVilla);
      return kirim(res, 200, hasilVilla);
    }

    /* --- Admin: edit/update data lokasi (kode owner + riwayat tetap) --- */
    if (aksi === "edit-villa") {
      if (!wajibAdmin()) return;
      const villaId = String(body.villaId || "");
      const nama = String(body.nama || "").trim();
      const KATEGORI_SAH = ["analog", "ip-poe", "smart-wifi"];
      const kategoriKamera = String(body.kategoriKamera || "").trim();
      const jumlahKamera = Math.floor(Number(body.jumlahKamera) || 0);
      const daftarKamera = (body.daftarKamera || [])
        .map((s, i) => String(s).trim() || `Cam ${i + 1}`);
      if (!villaId || !nama || !KATEGORI_SAH.includes(kategoriKamera)
          || jumlahKamera < 1 || jumlahKamera > 64
          || daftarKamera.length !== jumlahKamera) {
        return kirim(res, 400, { ok: false,
          pesan: "Nama lokasi, jenis sistem CCTV, dan jumlah kamera terpasang (1-64) wajib benar." });
      }
      if (new Set(daftarKamera.map((n) => n.toLowerCase())).size !== daftarKamera.length) {
        return kirim(res, 400, { ok: false, pesan: "Nama/lokasi kamera tidak boleh sama." });
      }
      if (!ambilKunciProses(res, "villa:" + villaId)) {
        return tolakSedangProses(res);
      }
      const [ada] = await rest(
        `laporan_villa?select=id,owner_nama&id=eq.${encodeURIComponent(villaId)}`);
      if (!ada) return kirim(res, 404, { ok: false, pesan: "Data lokasi tidak ditemukan." });

      const ownerInfoEdit = await bacaDataOwner();
      const villasAdaEdit = await rest(
        "laporan_villa?select=id,nama,owner_nama&aktif=eq.true");
      const ownerDipilihEdit = gabungDataOwner(ownerInfoEdit.daftar,
        villasAdaEdit, {})
        .find((o) => o.ownerKey === String(body.ownerKey || "") ||
          o.id === String(body.ownerId || ""));
      const namaOwnerEdit = ownerDipilihEdit?.nama ||
        String(body.owner || "").trim();
      if (!namaOwnerEdit) {
        return kirim(res, 400, { ok: false,
          pesan: "Pilih owner dari Data Owner dulu. Bila belum ada, buat owner + kodenya di menu Data Owner." });
      }
      // Lokasi yang dokumennya sudah ditandatangani owner tidak
      // boleh pindah owner: tanda tangan + kunci dokumen melekat
      // pada owner penanda tangan.
      if (kunciOwner(ada.owner_nama) !== kunciOwner(namaOwnerEdit)) {
        const cekVilla = await rest(
          `laporan_cek?select=tanggal&villa_id=eq.${encodeURIComponent(villaId)}`);
        for (const c of cekVilla) {
          const iso = String(c.tanggal).slice(0, 10);
          if (await tandaTanganDokumen(
              kunciOwnerTandaTangan({ id: villaId, owner_nama: ada.owner_nama }), iso)) {
            return kirim(res, 409, { ok: false,
              pesan: "Lokasi ini tidak bisa pindah owner. " +
                PESAN_DOKUMEN_TERKUNCI(iso) });
          }
        }
      }
      const barisVilla = {
        nama, area: String(body.area || "Bali").trim(),
        owner_nama: namaOwnerEdit, aktif: true,
      };
      let peringatan = "";
      try {
        await rest(`laporan_villa?id=eq.${encodeURIComponent(villaId)}`, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ ...barisVilla,
            kategori_kamera: kategoriKamera, jumlah_kamera: jumlahKamera }),
        });
      } catch (e) {
        if (!/kategori_kamera|jumlah_kamera|column|schema cache/i.test(e.message)) throw e;
        await rest(`laporan_villa?id=eq.${encodeURIComponent(villaId)}`, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(barisVilla),
        });
        peringatan = "Data lokasi terupdate, tetapi kategori/jumlah kamera belum " +
          "masuk database. Jalankan SQL supabase/laporan-kategori-kamera.sql " +
          "di Supabase GTG, lalu edit lokasi ini sekali lagi.";
      }

      // Daftar kamera diselaraskan tanpa menghapus baris lama:
      // kamera yang dihilangkan dinonaktifkan (aktif=false), yang
      // ditambah lagi diaktifkan kembali. Riwayat laporan lama tidak
      // tersentuh karena nama kamera tersimpan di laporan_item.
      const kameraLama = await rest(
        `laporan_kamera?select=*&villa_id=eq.${encodeURIComponent(villaId)}`);
      const petaLama = new Map(kameraLama.map((k) => [k.lokasi.toLowerCase(), k]));
      const diinginkan = new Set(daftarKamera.map((n) => n.toLowerCase()));
      for (let i = 0; i < daftarKamera.length; i++) {
        const lama = petaLama.get(daftarKamera[i].toLowerCase());
        if (lama) {
          await rest(`laporan_kamera?id=eq.${lama.id}`, {
            method: "PATCH",
            body: JSON.stringify({ lokasi: daftarKamera[i], urutan: i, aktif: true }),
          });
        } else {
          await rest("laporan_kamera", {
            method: "POST",
            headers: { Prefer: "resolution=ignore-duplicates" },
            body: JSON.stringify({ villa_id: villaId, lokasi: daftarKamera[i],
              urutan: i, aktif: true }),
          });
        }
      }
      for (const lama of kameraLama) {
        if (!diinginkan.has(lama.lokasi.toLowerCase()) && lama.aktif) {
          await rest(`laporan_kamera?id=eq.${lama.id}`, {
            method: "PATCH", body: JSON.stringify({ aktif: false }),
          });
        }
      }
      // Lokasi pindah owner: kode owner lama tetap milik owner lama,
      // lokasi ini kini terbuka dengan kode owner barunya.
      try {
        await simpanDetailLokasi(villaId,
          normalisasiDetailAlat(body.detailAlat));
      } catch (e) {
        peringatan = (peringatan ? peringatan + " " : "") +
          "Detail alat/catatan lokasi belum tersimpan (" + e.message +
          "). Edit lokasi ini untuk menyimpannya lagi.";
      }
      const infoKode = await infoKodeOwner(
        { id: villaId, owner_nama: barisVilla.owner_nama });
      return kirim(res, 200, { ok: true, villaId,
        kodeOwner: infoKode.kodeOwner, kodeCustomAktif: infoKode.customAktif,
        ...(peringatan ? { peringatan } : {}) });
    }

    /* --- Admin: hapus/delete lokasi permanen (wajib konfirmasi) --- */
    if (aksi === "hapus-villa") {
      if (!wajibAdmin()) return;
      const villaId = String(body.villaId || "");
      const konfirmasi = String(body.konfirmasi || "").trim();
      if (!ambilKunciProses(res, "villa:" + villaId)) {
        return tolakSedangProses(res);
      }
      const [villa] = await rest(
        `laporan_villa?select=id,nama,owner_nama&id=eq.${encodeURIComponent(villaId)}`);
      if (!villa) return kirim(res, 404, { ok: false, pesan: "Data lokasi tidak ditemukan." });
      // Lokasi yang laporannya sudah ditandatangani owner tidak bisa
      // dihapus: dokumen tanggal itu terkunci.
      const cekTerkunci = await rest(
        `laporan_cek?select=tanggal&villa_id=eq.${encodeURIComponent(villaId)}`);
      for (const c of cekTerkunci) {
        const iso = String(c.tanggal).slice(0, 10);
        if (await tandaTanganDokumen(kunciOwnerTandaTangan(villa), iso)) {
          return kirim(res, 409, { ok: false,
            pesan: `Lokasi ini tidak bisa dihapus. ` +
              PESAN_DOKUMEN_TERKUNCI(iso) });
        }
      }
      // Konfirmasi wajib: ketik DELETE atau nama lokasi persis.
      if (konfirmasi !== "DELETE" && konfirmasi !== villa.nama) {
        return kirim(res, 400, { ok: false,
          pesan: `Konfirmasi tidak cocok. Ketik DELETE atau nama lokasi persis: ${villa.nama}` });
      }
      // Hapus foto bukti lokasi ini dari bucket privat dulu.
      const cek = await rest(
        `laporan_cek?select=id&villa_id=eq.${encodeURIComponent(villaId)}`);
      if (cek.length) {
        const foto = await rest(
          `laporan_foto?select=storage_path&cek_id=in.(${cek.map((c) => c.id).join(",")})`);
        if (foto.length) {
          await supabase(`/storage/v1/object/${BUCKET_FOTO}`, {
            method: "DELETE",
            body: JSON.stringify({ prefixes: foto.map((f) => f.storage_path) }),
          }).catch(() => {}); // baris database tetap dihapus walau storage gagal
        }
      }
      try {
        const rahasiaInfo = await bacaCatatanRahasia();
        if (rahasiaInfo.terbaca && rahasiaInfo.peta[villaId]) {
          delete rahasiaInfo.peta[villaId];
          await simpanSettingJSON(KUNCI_CATATAN_RAHASIA, rahasiaInfo.peta);
        }
        const detailInfo = await bacaDetailLokasi();
        if (detailInfo.terbaca && detailInfo.peta[villaId]) {
          delete detailInfo.peta[villaId];
          await simpanSettingJSON(KUNCI_DETAIL_LOKASI, detailInfo.peta);
        }
      } catch { /* detail alat yatim tidak menghalangi hapus lokasi */ }
      // Hapus lokasi ini saja (filter id); kamera, laporan/riwayat,
      // item, rekomendasi, dan baris foto ikut terhapus cascade.
      // Lokasi lain + kode owner-nya tidak tersentuh.
      const terhapus = await rest(
        `laporan_villa?id=eq.${encodeURIComponent(villaId)}`, {
          method: "DELETE", headers: { Prefer: "return=representation" },
        });
      if (!terhapus.length) {
        return kirim(res, 404, { ok: false, pesan: "Data lokasi tidak ditemukan." });
      }
      return kirim(res, 200, { ok: true, villaId, nama: villa.nama });
    }

    /* --- Admin: kode owner (otomatis / buatan sendiri) ---
       Per owner dari Data Owner (ownerId/ownerKey), kode bisa dibuat
       sebelum owner punya lokasi; villaId lama tetap diterima.
       "kode-owner" menampilkan kode yang berlaku, "simpan-kode-owner"
       membuat/mengganti kode buatan admin, "hapus-kode-owner"
       kembali ke kode otomatis. Hanya hash yang disimpan. */
    if (aksi === "kode-owner" || aksi === "simpan-kode-owner"
        || aksi === "hapus-kode-owner") {
      if (!wajibAdmin()) return;
      const villas = await rest(
        "laporan_villa?select=id,nama,owner_nama&aktif=eq.true");
      const ownerInfo = await bacaDataOwner();
      const petaAwal = await bacaKodeCustom();
      const gabungan = gabungDataOwner(ownerInfo.daftar, villas, petaAwal || {});
      const villaAcuan = villas.find((v) => v.id === String(body.villaId || ""));
      const owner = gabungan.find((o) =>
        o.id === String(body.ownerId || "") ||
        o.ownerKey === String(body.ownerKey || "") ||
        (villaAcuan && o.ownerKey === kunciOwner(villaAcuan.owner_nama)));
      if (!owner) return kirim(res, 404, { ok: false,
        pesan: "Data owner tidak ditemukan. Buat owner dulu di menu Data Owner." });
      const ownerKey = owner.ownerKey;
      const milikOwner = villas.filter((v) =>
        kunciOwner(v.owner_nama) === ownerKey);
      const dasar = { ok: true, ownerId: owner.id, ownerKey,
        villa: villaAcuan?.nama || milikOwner[0]?.nama || "",
        owner: owner.nama, jumlahVilla: milikOwner.length,
        daftarVilla: milikOwner.map((v) => v.nama) };
      const kodeOtomatis = buatKodeOwner("owner-group:" + ownerKey);
      if (aksi === "kode-owner") {
        const customAktif = !!(petaAwal && petaAwal[ownerKey]);
        return kirim(res, 200, { ...dasar,
          kodeOwner: customAktif ? "" : kodeOtomatis,
          kodeCustomAktif: customAktif });
      }
      if (!ambilKunciProses(res, "kode-owner:" + ownerKey)) {
        return tolakSedangProses(res);
      }
      const peta = petaAwal;
      if (!peta) {
        return kirim(res, 503, { ok: false,
          pesan: "Penyimpanan kode owner belum siap (tabel app_settings Supabase GTG tidak terbaca). Kode otomatis tetap bisa dipakai." });
      }
      if (aksi === "hapus-kode-owner") {
        await naikkanVersiSesi([ownerKey]);
        delete peta[ownerKey];
        await simpanKodeCustom(peta);
        return kirim(res, 200, { ...dasar, kodeCustomAktif: false,
          kodeOwner: kodeOtomatis,
          pesan: "Kode buatan sendiri dihapus. Owner kembali memakai kode otomatis ini; kode buatan sendiri yang lama tidak berlaku lagi dan sesi owner yang sudah masuk diputus, owner wajib masuk lagi dengan kode otomatis." });
      }
      const kodeBaru = String(body.kodeBaru || "");
      const tidakSah = pesanKodeCustomTidakSah(kodeBaru);
      if (tidakSah) return kirim(res, 400, { ok: false, pesan: tidakSah });
      if (KODE_ADMIN && samaAman(normalisasiKodeCustom(kodeBaru),
          normalisasiKodeCustom(KODE_ADMIN))) {
        return kirim(res, 400, { ok: false,
          pesan: "Kode owner tidak boleh sama dengan kode admin GTG. Buat kode lain." });
      }
      const hashBaru = hashKodeCustom(kodeBaru);
      if (Object.entries(peta).some(([k, isi]) =>
          k !== ownerKey && samaAman(hashBaru, isi.hash))) {
        return kirim(res, 409, { ok: false,
          pesan: "Kode itu sudah dipakai owner lain. Satu kode hanya untuk satu owner, buat kode yang berbeda." });
      }
      const kodeBersih = normalisasiKodeCustom(kodeBaru);
      if (gabungan.some((o) => samaAman(kodeBersih,
            buatKodeOwner("owner-group:" + o.ownerKey))) ||
          villas.some((v) => samaAman(kodeBersih, kodeOwnerLama(v.id)))) {
        return kirim(res, 409, { ok: false,
          pesan: "Kode itu sama dengan kode otomatis yang sudah ada. Buat kode buatan sendiri yang berbeda." });
      }
      await naikkanVersiSesi([ownerKey]);
      peta[ownerKey] = { hash: hashBaru, nama: owner.nama,
        diubah: new Date().toISOString() };
      await simpanKodeCustom(peta);
      return kirim(res, 200, { ...dasar, kodeCustomAktif: true,
        kodeOwner: "",
        pesan: `Kode owner buatan sendiri tersimpan untuk ${owner.nama} ` +
          `dan membuka ${milikOwner.length} lokasinya` +
          (milikOwner.length ? "" : " (lokasi yang nanti ditambahkan untuk owner ini otomatis ikut terbuka)") +
          ". Kode otomatis/lama owner ini tidak berlaku lagi dan sesi " +
          "owner yang sudah masuk diputus, owner wajib masuk lagi " +
          "dengan kode baru. Kirim kode barunya ke owner lewat WhatsApp." });
    }

    /* --- Admin: rename jenis sistem CCTV sendiri ---
       Nama + keterangan kabel/perekam/pemakaian ketiga jenis bisa
       diubah admin; nilai internal tetap. "reset": true mengembalikan
       nama bawaan. Owner menerima nama baru lewat aksi "data". */
    if (aksi === "simpan-kategori-sistem") {
      if (!wajibAdmin()) return;
      if (!ambilKunciProses(res, "kategori-sistem")) {
        return tolakSedangProses(res);
      }
      const hasil = body.reset === true
        ? { kategori: kategoriSistemBawaan() }
        : normalisasiKategoriSistem(body.kategoriSistem);
      if (!hasil.kategori)
        return kirim(res, 400, { ok: false, pesan: hasil.pesan });
      try {
        await simpanKategoriSistem(hasil.kategori);
      } catch (e) {
        return kirim(res, 503, { ok: false,
          pesan: "Nama jenis sistem CCTV belum tersimpan: penyimpanan " +
            "pengaturan server (app_settings Supabase GTG) tidak siap. " +
            "Nama yang tampil sekarang tidak berubah. (" + e.message + ")" });
      }
      return kirim(res, 200, { ok: true, kategoriSistem: hasil.kategori,
        pesan: body.reset === true
          ? "Nama dan keterangan jenis sistem CCTV dikembalikan ke bawaan. " +
            "Tampilan admin, owner, dan laporan memakai nama bawaan lagi."
          : "Nama dan keterangan jenis sistem CCTV tersimpan. Nama baru " +
            "langsung tampil di Data Lokasi CCTV, tampilan owner, detail " +
            "laporan, dan laporan ringkas A4." });
    }

    /* --- Admin: simpan laporan satu lokasi satu tanggal --- */
    if (aksi === "simpan-laporan") {
      if (!wajibAdmin()) return;
      const lap = body.laporan || {};
      const statusSah = ["normal", "perhatian", "offline"];
      if (!lap.villaId || !/^\d{4}-\d{2}-\d{2}$/.test(lap.tanggalISO || "")) {
        return kirim(res, 400, { ok: false, pesan: "Lokasi yang dicek dan tanggal pengecekan wajib benar." });
      }
      if (!ambilKunciProses(res,
          `laporan:${lap.villaId}:${lap.tanggalISO}`)) {
        return tolakSedangProses(res);
      }
      const semuaStatus = [...(lap.kamera || []).map((k) => k.status),
        lap.rekaman?.status, lap.penyimpanan?.status,
        lap.lihatHp?.status, lap.alatPerekam?.status];
      const statusKeseluruhan = semuaStatus.includes("offline") ? "offline"
        : semuaStatus.includes("perhatian") ? "perhatian" : "normal";
      const kunjungan = /^\d{4}-\d{2}-\d{2}$/.test(lap.kunjunganBerikutnyaISO || "")
        ? lap.kunjunganBerikutnyaISO : null;

      // Anti-dobel satu lokasi satu tanggal: laporan yang sudah ada
      // hanya boleh DIEDIT (mode "edit" dari form yang memuat laporan
      // itu). Membuat laporan baru pada tanggal yang sama ditolak,
      // jadi tidak pernah ada dua laporan lokasi yang sama hari yang sama.
      const [cekAda] = await rest(
        `laporan_cek?select=id&villa_id=eq.${encodeURIComponent(lap.villaId)}` +
        `&tanggal=eq.${encodeURIComponent(lap.tanggalISO)}`);
      if (cekAda && lap.mode !== "edit") {
        return kirim(res, 409, { ok: false,
          pesan: `Sudah ada laporan lokasi ini tanggal ${labelTanggal(lap.tanggalISO)}. ` +
            "Laporan dobel hari yang sama tidak bisa dibuat; " +
            "muat ulang form Input Laporan lalu edit laporan yang sudah ada." });
      }
      if (await kunciDokumenUntukVilla(lap.villaId, lap.tanggalISO)) {
        return kirim(res, 409, { ok: false,
          pesan: PESAN_DOKUMEN_TERKUNCI(lap.tanggalISO) });
      }
      if (!cekAda && lap.mode === "edit") {
        return kirim(res, 409, { ok: false,
          pesan: `Laporan lokasi ini tanggal ${labelTanggal(lap.tanggalISO)} ` +
            "yang mau diedit tidak ditemukan. Muat ulang form Input Laporan." });
      }

      const [cek] = await rest("laporan_cek?on_conflict=villa_id,tanggal", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify({
          villa_id: lap.villaId, tanggal: lap.tanggalISO,
          jam: lap.jam || "", teknisi: lap.teknisi || "Diyan Santoso",
          status_keseluruhan: statusKeseluruhan,
          ringkasan: lap.ringkasan || "", kesimpulan: lap.kesimpulan || "",
          fokus_berikutnya: lap.fokusBerikutnya || "",
          kunjungan_berikutnya: kunjungan,
          diubah_pada: new Date().toISOString(),
        }),
      });

      const itemBaris = [
        ...(lap.kamera || []).map((k, i) => ({
          cek_id: cek.id, jenis: "kamera", nama: String(k.lokasi),
          status: statusSah.includes(k.status) ? k.status : "normal",
          nilai: "", catatan: k.keterangan || "", urutan: i,
        })),
        ...[["rekaman", lap.rekaman], ["penyimpanan", lap.penyimpanan],
            ["lihat_hp", lap.lihatHp], ["alat_perekam", lap.alatPerekam]]
          .map(([jenis, s], i) => ({
            cek_id: cek.id, jenis,
            nama: { rekaman: "Rekaman", penyimpanan: "Penyimpanan",
              lihat_hp: "Lihat dari HP", alat_perekam: "Alat Perekam" }[jenis],
            status: statusSah.includes(s?.status) ? s.status : "normal",
            nilai: s?.nilai || "", catatan: s?.keterangan || "", urutan: 100 + i,
          })),
      ];
      // Item ditulis idempoten (upsert per cek+jenis+nama): simpan
      // ulang laporan yang sama memperbarui baris yang sama, tidak
      // menggandakan. Item lama yang tidak ada lagi baru dihapus.
      const itemLama = await rest(
        `laporan_item?select=id,jenis,nama&cek_id=eq.${cek.id}`);
      await rest("laporan_item?on_conflict=cek_id,jenis,nama", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify(itemBaris),
      });
      const kunciBaru = new Set(itemBaris.map((i) => i.jenis + "|" + i.nama));
      const basi = itemLama.filter((i) => !kunciBaru.has(i.jenis + "|" + i.nama));
      if (basi.length) {
        await rest(`laporan_item?id=in.(${basi.map((i) => i.id).join(",")})`,
          { method: "DELETE" });
      }
      await rest(`laporan_rekomendasi?cek_id=eq.${cek.id}`, { method: "DELETE" });
      const rekomendasi = (lap.rekomendasi || []).filter((r) => r.teks);
      if (rekomendasi.length) {
        await rest("laporan_rekomendasi", {
          method: "POST",
          body: JSON.stringify(rekomendasi.map((r, i) => ({
            cek_id: cek.id, teks: String(r.teks),
            kapan: ["Segera", "Berikutnya", "Pantau"].includes(r.kapan)
              ? r.kapan : "Berikutnya",
            urutan: i,
          }))),
        });
      }
      return kirim(res, 200, { ok: true, cekId: cek.id, mode: cekAda ? "edit" : "baru" });
    }

    /* --- Admin: unggah foto bukti ke bucket privat --- */
    if (aksi === "unggah-foto") {
      if (!wajibAdmin()) return;
      const { villaId, tanggalISO, keterangan, dataBase64, mime } = body;
      if (!villaId || !tanggalISO || !dataBase64) {
        return kirim(res, 400, { ok: false,
          pesan: "Simpan hasil pengecekan dulu, lalu unggah foto bukti untuk lokasi dan tanggal itu." });
      }
      const [cek] = await rest(
        `laporan_cek?select=id&villa_id=eq.${encodeURIComponent(villaId)}` +
        `&tanggal=eq.${encodeURIComponent(tanggalISO)}`);
      if (!cek) {
        return kirim(res, 404, { ok: false,
          pesan: "Hasil pengecekan lokasi pada tanggal itu belum tersimpan." });
      }
      if (await kunciDokumenUntukVilla(villaId, tanggalISO)) {
        return kirim(res, 409, { ok: false,
          pesan: PESAN_DOKUMEN_TERKUNCI(tanggalISO) });
      }
      if (!["image/jpeg", "image/png", "image/webp"].includes(mime || "image/jpeg")) {
        return kirim(res, 400, { ok: false,
          pesan: "Format foto bukti tidak didukung. Pakai JPG, PNG, atau WebP." });
      }
      const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
      // Nama file dari isi foto + keterangan: unggah foto yang sama
      // dua kali menunjuk file yang sama, tidak menggandakan foto.
      const isiFoto = Buffer.from(dataBase64, "base64");
      if (!isiFoto.length || isiFoto.length > 5 * 1024 * 1024) {
        return kirim(res, 400, { ok: false,
          pesan: "Foto bukti kosong atau terlalu besar sesudah kompresi (maksimal 5 MB per foto)." });
      }
      const sidik = sha256(Buffer.concat([
        isiFoto, Buffer.from("|" + String(keterangan || "Foto bukti")),
      ])).toString("hex").slice(0, 32);
      const path = `${villaId}/${tanggalISO}/${sidik}.${ext}`;
      if (!ambilKunciProses(res, "foto:" + path)) {
        return tolakSedangProses(res);
      }
      const fotoLaporan = await rest(
        `laporan_foto?select=id,storage_path,urutan&cek_id=eq.${cek.id}` +
        `&order=urutan.asc`);
      if (fotoLaporan.some((f) => f.storage_path === path)) {
        return kirim(res, 200, { ok: true, sudahAda: true,
          jumlahFoto: fotoLaporan.length,
          sisaFoto: Math.max(0, FOTO_MAKS_PER_LAPORAN - fotoLaporan.length) });
      }
      if (fotoLaporan.length >= FOTO_MAKS_PER_LAPORAN) {
        return kirim(res, 400, { ok: false,
          pesan: `Foto bukti laporan ini sudah ${fotoLaporan.length} foto ` +
            `(batas maksimal ${FOTO_MAKS_PER_LAPORAN} foto per laporan lokasi).` });
      }
      await pastikanBucketFoto();
      const resp = await fetch(
        `${SUPABASE_URL}/storage/v1/object/${BUCKET_FOTO}/${path}`, {
          method: "POST",
          headers: {
            apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY,
            "Content-Type": mime || "image/jpeg", "x-upsert": "true",
          },
          body: isiFoto,
        });
      if (!resp.ok) throw new Error("Unggah foto gagal: " + (await resp.text()));
      await rest("laporan_foto", {
        method: "POST",
        body: JSON.stringify({
          cek_id: cek.id,
          keterangan: String(keterangan || "Foto bukti").slice(0, 160),
          storage_path: path,
          // Urutan mengikuti urutan unggah (foto berikutnya sesudah
          // foto terakhir), bukan acak dari sidik file.
          urutan: fotoLaporan.reduce(
            (maks, f) => Math.max(maks, Number(f.urutan) || 0), -1) + 1,
        }),
      });
      return kirim(res, 200, { ok: true,
        jumlahFoto: fotoLaporan.length + 1,
        sisaFoto: FOTO_MAKS_PER_LAPORAN - fotoLaporan.length - 1 });
    }

    /* --- Admin: edit keterangan satu foto bukti ---
       Keterangan per foto tampil ke owner di detail + lembar A4,
       dan ikut backup/restore (kolom keterangan laporan_foto). */
    if (aksi === "edit-keterangan-foto") {
      if (!wajibAdmin()) return;
      const fotoId = String(body.fotoId || "").trim();
      const keterangan = String(body.keterangan || "").trim().slice(0, 160);
      if (!/^[0-9a-f-]{36}$/i.test(fotoId)) {
        return kirim(res, 400, { ok: false,
          pesan: "Foto bukti tidak dikenali. Muat ulang halaman lalu coba lagi." });
      }
      if (!ambilKunciProses(res, "ket-foto:" + fotoId)) {
        return tolakSedangProses(res);
      }
      const [fotoAda] = await rest(
        `laporan_foto?select=id,cek_id&id=eq.${encodeURIComponent(fotoId)}`);
      if (!fotoAda) {
        return kirim(res, 404, { ok: false,
          pesan: "Foto bukti tidak ditemukan. Muat ulang halaman lalu coba lagi." });
      }
      const kunciKet = await kunciDokumenUntukCek(fotoAda.cek_id);
      if (kunciKet) {
        return kirim(res, 409, { ok: false,
          pesan: PESAN_DOKUMEN_TERKUNCI(kunciKet.tanggalISO) });
      }
      const hasil = await rest(
        `laporan_foto?id=eq.${encodeURIComponent(fotoId)}`, {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({ keterangan }),
        });
      if (!Array.isArray(hasil) || !hasil.length) {
        return kirim(res, 404, { ok: false,
          pesan: "Foto bukti tidak ditemukan. Muat ulang halaman lalu coba lagi." });
      }
      return kirim(res, 200, { ok: true, fotoId,
        keterangan: hasil[0].keterangan || "" });
    }

    /* --- Admin: hapus satu foto bukti (file + baris) --- */
    if (aksi === "hapus-foto") {
      if (!wajibAdmin()) return;
      const fotoId = String(body.fotoId || "").trim();
      if (!/^[0-9a-f-]{36}$/i.test(fotoId)) {
        return kirim(res, 400, { ok: false,
          pesan: "Foto bukti tidak dikenali. Muat ulang halaman lalu coba lagi." });
      }
      if (!ambilKunciProses(res, "hapus-foto:" + fotoId)) {
        return tolakSedangProses(res);
      }
      const [foto] = await rest(
        `laporan_foto?select=id,cek_id,storage_path,keterangan&id=eq.${encodeURIComponent(fotoId)}`);
      if (!foto) {
        return kirim(res, 404, { ok: false,
          pesan: "Foto bukti sudah tidak ada. Muat ulang halaman." });
      }
      const kunciHapus = await kunciDokumenUntukCek(foto.cek_id);
      if (kunciHapus) {
        return kirim(res, 409, { ok: false,
          pesan: PESAN_DOKUMEN_TERKUNCI(kunciHapus.tanggalISO) });
      }
      // File di bucket privat dihapus dulu, lalu barisnya; bila baris
      // gagal terhapus, hapus ulang tetap bisa (file sudah tidak ada).
      await hapusObjekStorage(BUCKET_FOTO, [foto.storage_path]);
      await rest(`laporan_foto?id=eq.${encodeURIComponent(fotoId)}`,
        { method: "DELETE" });
      const sisa = await rest(
        `laporan_foto?select=id&cek_id=eq.${encodeURIComponent(foto.cek_id)}`);
      return kirim(res, 200, { ok: true, fotoId,
        jumlahFoto: sisa.length,
        sisaFoto: Math.max(0, FOTO_MAKS_PER_LAPORAN - sisa.length) });
    }

    /* --- Admin: backup, restore, bersihkan semua data ---
       Menu admin "Backup & Restore". Semua aksi di sini hanya admin.
       Restore dan hapus semua WAJIB konfirmasi ketik persis dan
       server membuat backup keadaan sekarang dulu; backup gagal =
       proses dibatalkan, tidak ada data yang dihapus. */
    if (aksi === "backup-info" || aksi === "backup-buat" ||
        aksi === "backup-unduh" || aksi === "restore-backup" ||
        aksi === "hapus-semua-data") {
      if (!wajibAdmin()) return;
      if (!ambilKunciProses(res, "backup-restore-hapus")) {
        return tolakSedangProses(res);
      }
      if (aksi === "backup-info") {
        return kirim(res, 200, { ok: true,
          jumlah: await hitungDataLaporan(),
          daftarBackup: await daftarBackupServer() });
      }
      if (aksi === "backup-buat") {
        const hasil = await buatBackup("manual");
        return kirim(res, 200, { ok: true, ...hasil,
          urlUnduh: await urlBertandaBucket(BUCKET_BACKUP, hasil.namaFile),
          pesan: "Backup selesai dibuat dan disimpan di server privat. " +
            "Unduh juga file-nya dan simpan pribadi, karena isinya data " +
            "pelanggan, foto bukti, dan hash kode owner." +
            (hasil.fotoHilang.length
              ? ` Perhatian: ${hasil.fotoHilang.length} file foto tidak ` +
                "terbaca dari storage, jadi tidak ikut isi backup."
              : "") });
      }
      if (aksi === "backup-unduh") {
        const namaFile = String(body.namaFile || "");
        if (!/^backup-laporan-gtg-[A-Za-z0-9-]+\.json$/.test(namaFile)) {
          return kirim(res, 400, { ok: false, pesan: "Nama file backup tidak sah." });
        }
        return kirim(res, 200, { ok: true, namaFile,
          urlUnduh: await urlBertandaBucket(BUCKET_BACKUP, namaFile) });
      }
      if (aksi === "restore-backup") {
        if (String(body.konfirmasi || "").trim() !== "RESTORE") {
          return kirim(res, 400, { ok: false,
            pesan: "Konfirmasi tidak cocok. Ketik RESTORE persis untuk mengganti semua data dengan isi backup." });
        }
        let isiBackup = body.isiBackup || null;
        if (!isiBackup && body.namaFile) {
          const namaFile = String(body.namaFile);
          if (!/^backup-laporan-gtg-[A-Za-z0-9-]+\.json$/.test(namaFile)) {
            return kirim(res, 400, { ok: false, pesan: "Nama file backup tidak sah." });
          }
          const objek = await unduhObjekStorage(BUCKET_BACKUP, namaFile);
          try { isiBackup = JSON.parse(objek.isi.toString()); }
          catch {
            return kirim(res, 400, { ok: false,
              pesan: "File backup di server rusak (bukan JSON). Restore dibatalkan, data sekarang tidak berubah." });
          }
        }
        const tidakSah = periksaIsiBackup(isiBackup);
        if (tidakSah) {
          return kirim(res, 400, { ok: false,
            pesan: tidakSah + " Restore dibatalkan, data sekarang tidak berubah." });
        }
        // Backup keadaan sekarang dulu; gagal = batal, data utuh.
        const sebelum = await buatBackup("sebelum-restore");
        const hasil = await terapkanRestore(isiBackup);
        return kirim(res, 200, { ok: true, ...hasil,
          backupSebelum: sebelum.namaFile,
          pesan: "Restore selesai. Seluruh data sekarang sama dengan isi " +
            `backup (${hasil.jumlah.villa} lokasi, ${hasil.jumlah.cek} laporan, ` +
            `${hasil.fotoDirestore} file foto). Keadaan sebelum restore ` +
            `tersimpan sebagai backup ${sebelum.namaFile} bila perlu kembali.` +
            (hasil.fotoTanpaIsi
              ? ` ${hasil.fotoTanpaIsi} foto di backup tidak ada isi file-nya, jadi fotonya tidak tampil.`
              : "") });
      }
      // hapus-semua-data: bersihkan semua, buat ulang dari awal.
      if (String(body.konfirmasi || "").trim() !== "HAPUS SEMUA") {
        return kirim(res, 400, { ok: false,
          pesan: "Konfirmasi tidak cocok. Ketik HAPUS SEMUA persis untuk membersihkan semua data laporan." });
      }
      const sebelumHapus = await hitungDataLaporan();
      // Backup dulu WAJIB berhasil; gagal = tidak ada yang dihapus.
      const backup = await buatBackup("sebelum-hapus-semua");
      const hasilHapus = await bersihkanSemuaData();
      return kirim(res, 200, { ok: true,
        terhapus: sebelumHapus, backupSebelum: backup.namaFile,
        urlUnduhBackup: await urlBertandaBucket(BUCKET_BACKUP, backup.namaFile),
        pesan: "Semua data laporan sudah dibersihkan " +
          `(${sebelumHapus.villa} lokasi, ${sebelumHapus.cek} laporan, ` +
          `${sebelumHapus.foto} foto). Backup keadaan sebelum dihapus ` +
          `tersimpan di server sebagai ${backup.namaFile} dan bisa ` +
          "direstore dari menu Backup & Restore. Kode admin tetap sama; " +
          "kode owner lama tidak berlaku lagi. Silakan buat data lokasi baru." +
          (hasilHapus.kodeOwnerDibersihkan ? ""
            : " Perhatian: hash kode owner buatan sendiri gagal dibersihkan dari pengaturan server.") });
    }

    /* --- Tanda tangan teknisi (admin, disimpan sekali) --- */
    if (aksi === "tanda-tangan-teknisi") {
      if (!wajibAdmin()) return;
      if (!ambilKunciProses(res, "tanda-tangan-teknisi")) {
        return tolakSedangProses(res);
      }
      const ttdInfo = await bacaTandaTangan();
      if (!ttdInfo.terbaca) {
        return kirim(res, 503, { ok: false,
          pesan: "Penyimpanan tanda tangan belum siap (tabel app_settings Supabase GTG tidak terbaca)." });
      }
      if (body.hapus === true) {
        ttdInfo.data.teknisi = null;
        await simpanSettingJSON(KUNCI_TANDA_TANGAN, ttdInfo.data);
        return kirim(res, 200, { ok: true, teknisi: null,
          pesan: "Tanda tangan teknisi tersimpan dihapus. Laporan yang belum ditandatangani owner tampil tanpa gambar tanda tangan teknisi; dokumen yang sudah ditandatangani owner tidak berubah." });
      }
      const nama = teksBersih(body.nama, 120);
      if (!nama || !gambarTandaTanganSah(body.gambar)) {
        return kirim(res, 400, { ok: false,
          pesan: "Nama teknisi dan gambar tanda tangan wajib diisi. Gambar tanda tangan di kotak yang tersedia, lalu simpan." });
      }
      ttdInfo.data.teknisi = { nama, gambar: body.gambar,
        diubah: new Date().toISOString() };
      await simpanSettingJSON(KUNCI_TANDA_TANGAN, ttdInfo.data);
      return kirim(res, 200, { ok: true, teknisi: ttdInfo.data.teknisi,
        pesan: `Tanda tangan teknisi ${nama} tersimpan dan tampil otomatis di laporan ringkas, detail, dan lembar A4.` });
    }

    /* --- Tanda tangan owner (hanya owner yang sudah masuk) ---
       Satu tanda tangan untuk dokumen satu tanggal laporan miliknya.
       Laporan tetap bisa dicek tanpa tanda tangan. Sesudah tanda
       tangan tersimpan dokumen tanggal itu terkunci: tidak bisa
       diedit, tanda tangan tidak bisa diganti dari tampilan mana pun. */
    if (aksi === "tanda-tangan-owner") {
      if (sesi.peran !== "owner") {
        return kirim(res, 403, { ok: false,
          pesan: "Hanya owner yang sudah masuk dengan kode aksesnya yang bisa tanda tangan laporan ini." });
      }
      const tanggalISO = String(body.tanggalISO || "").slice(0, 10);
      const nama = teksBersih(body.nama, 120);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalISO) || !nama ||
          !gambarTandaTanganSah(body.gambar)) {
        return kirim(res, 400, { ok: false,
          pesan: "Nama penanda tangan dan gambar tanda tangan wajib diisi. Gambar tanda tangan Anda di kotak yang tersedia, lalu simpan." });
      }
      const ownerKey = sesi.ownerKey || ("villa:" + (sesi.villaId || ""));
      if (!ambilKunciProses(res,
          "tanda-tangan-owner:" + ownerKey + ":" + tanggalISO)) {
        return tolakSedangProses(res);
      }
      // Harus ada laporan milik owner ini pada tanggal tersebut.
      const villas = await rest(
        "laporan_villa?select=id,owner_nama&aktif=eq.true");
      const milik = villaMilikOwner(villas, sesi);
      let adaLaporan = false;
      if (milik.length) {
        const cek = await rest(
          `laporan_cek?select=id&villa_id=in.(${milik.map((v) => v.id).join(",")})` +
          `&tanggal=eq.${encodeURIComponent(tanggalISO)}`);
        adaLaporan = cek.length > 0;
      }
      if (!adaLaporan) {
        return kirim(res, 404, { ok: false,
          pesan: `Belum ada laporan Anda tanggal ${labelTanggal(tanggalISO)}, jadi belum ada dokumen yang bisa ditandatangani.` });
      }
      const ttdInfo = await bacaTandaTangan();
      if (!ttdInfo.terbaca) {
        return kirim(res, 503, { ok: false,
          pesan: "Penyimpanan tanda tangan belum siap. Tanda tangan belum tersimpan, coba lagi nanti atau hubungi GTG COMPUTER." });
      }
      const kunci = kunciTandaTanganOwner(ownerKey, tanggalISO);
      if (ttdInfo.data.owner[kunci]) {
        return kirim(res, 409, { ok: false,
          pesan: PESAN_DOKUMEN_TERKUNCI(tanggalISO) });
      }
      const catatan = {
        namaOwner: sesi.nama || nama, nama, gambar: body.gambar,
        ditandatanganiPada: new Date().toISOString(),
        // Salinan tanda tangan teknisi saat ini: dokumen terkunci
        // tidak berubah walau tanda tangan teknisi diganti sesudahnya.
        teknisi: ttdInfo.data.teknisi
          ? { ...ttdInfo.data.teknisi } : null,
      };
      ttdInfo.data.owner[kunci] = catatan;
      await simpanSettingJSON(KUNCI_TANDA_TANGAN, ttdInfo.data);
      await catatAktivitasOwner("aksi", {
        ...infoAktivitasDariReq(req, ip, sesi),
        aksiJenis: "tanda-tangan",
        konteksAksi: "Laporan tanggal " + labelTanggal(tanggalISO) });
      return kirim(res, 200, { ok: true, tandaTangan: catatan,
        pesan: `Terima kasih, laporan tanggal ${labelTanggal(tanggalISO)} sudah ditandatangani ${nama} dan sekarang terkunci, tidak bisa diedit lagi.` });
    }

    /* --- Owner/admin: keputusan Setuju / Ditunda --- */
    if (aksi === "keputusan") {
      const { cekId, keputusan } = body;
      if (!["setuju", "ditunda"].includes(keputusan) || !cekId) {
        return kirim(res, 400, { ok: false, pesan: "Keputusan owner tidak sah." });
      }
      if (!ambilKunciProses(res, "keputusan:" + cekId)) {
        return tolakSedangProses(res);
      }
      if (sesi.peran === "owner") {
        // Owner boleh memutuskan laporan lokasi mana pun miliknya.
        const [cekAwal] = await rest(
          `laporan_cek?select=id,villa_id&id=eq.${encodeURIComponent(cekId)}`);
        const villas = await rest(
          "laporan_villa?select=id,owner_nama&aktif=eq.true");
        const boleh = cekAwal && villaMilikOwner(villas, sesi)
          .some((v) => v.id === cekAwal.villa_id);
        if (!boleh) {
          return kirim(res, 404, { ok: false,
            pesan: "Laporan pengecekan tidak ditemukan." });
        }
      }
      const kunciKeputusan = await kunciDokumenUntukCek(cekId);
      if (kunciKeputusan) {
        return kirim(res, 409, { ok: false,
          pesan: PESAN_DOKUMEN_TERKUNCI(kunciKeputusan.tanggalISO) });
      }
      const query = `laporan_cek?id=eq.${encodeURIComponent(cekId)}`;
      const hasil = await rest(query, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ keputusan_owner: keputusan }),
      });
      if (!hasil.length) {
        return kirim(res, 404, { ok: false, pesan: "Laporan pengecekan tidak ditemukan." });
      }
      if (sesi.peran === "owner") {
        let konteks = keputusan === "setuju"
          ? "Setuju ditindaklanjuti" : "Ditunda";
        try {
          const [cek] = await rest(
            `laporan_cek?select=villa_id,tanggal&id=eq.${encodeURIComponent(cekId)}`);
          const [villa] = cek ? await rest(
            `laporan_villa?select=nama&id=eq.${encodeURIComponent(cek.villa_id)}`) : [];
          if (villa?.nama) konteks += " — " + villa.nama;
          if (cek?.tanggal) konteks += ", " +
            labelTanggal(String(cek.tanggal).slice(0, 10));
        } catch { /* konteks tambahan saja, keputusan sudah tersimpan */ }
        await catatAktivitasOwner("aksi", {
          ...infoAktivitasDariReq(req, ip, sesi),
          aksiJenis: "keputusan", konteksAksi: konteks });
      }
      return kirim(res, 200, { ok: true });
    }

    return kirim(res, 400, { ok: false, pesan: "Aksi tidak dikenal." });
  } catch (e) {
    return kirim(res, 500, { ok: false, pesan: e.message || "Kesalahan server." });
  }
}
module.exports = handlerLaporan;
module.exports.aturEnv = aturEnv;
