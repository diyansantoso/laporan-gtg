// ============================================================
// ADAPTOR CLOUDFLARE PAGES — web cadangan laporan CCTV
// ------------------------------------------------------------
// File ini HANYA menerjemahkan permintaan Cloudflare (Web API)
// ke bentuk req/res yang dipakai handler utama api/laporan.js,
// supaya logika laporan tetap SATU untuk Vercel (utama) dan
// Cloudflare (cadangan). Database Supabase + bucket foto sama.
//
// Env yang wajib diisi Diyan di dashboard Cloudflare (secret),
// nilainya PERSIS sama dengan di Vercel:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, LAPORAN_KODE_ADMIN
// Panduan lengkap: docs/WEB-CADANGAN-CLOUDFLARE.md
// ============================================================

import * as nodeCrypto from "node:crypto";

// Suntikkan crypto Node sebelum handler dimuat (lihat api/laporan.js).
globalThis.__LAPORAN_CRYPTO = nodeCrypto.default || nodeCrypto;
let handlerLaporan = null;

export async function onRequest(context) {
  if (!handlerLaporan) {
    const modul = await import("../../api/laporan.js");
    handlerLaporan = modul.default || modul;
  }
  const { request, env } = context;
  const url = new URL(request.url);

  // Header diteruskan sebagai objek biasa huruf kecil, seperti Node.
  const headers = {};
  request.headers.forEach((nilai, nama) => { headers[nama.toLowerCase()] = nilai; });
  // IP asli pengunjung di Cloudflare (untuk Aktivitas Owner + batas login).
  if (!headers["x-forwarded-for"] && headers["cf-connecting-ip"])
    headers["x-forwarded-for"] = headers["cf-connecting-ip"];

  const req = {
    method: request.method,
    url: url.pathname + url.search,
    headers,
    envServer: env, // binding Cloudflare dibaca handler lewat aturEnv
    bodyTeks: request.method === "POST" ? await request.text() : "",
  };

  // Respon palsu bergaya Node: handler menulis status + header + isi,
  // lalu kita kembalikan sebagai Response Cloudflare.
  let status = 200;
  let headerRespon = {};
  let isiRespon = "";
  const pendengar = {};
  const res = {
    writeHead(kode, header) { status = kode; headerRespon = header || {}; },
    end(isi) {
      isiRespon = isi || "";
      (pendengar.finish || []).forEach((fn) => fn());
    },
    once(nama, fn) { (pendengar[nama] = pendengar[nama] || []).push(fn); },
  };

  await handlerLaporan(req, res);
  return new Response(isiRespon, { status, headers: headerRespon });
}
