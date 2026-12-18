// Menyiapkan folder dist/ untuk Cloudflare Pages (web cadangan).
// Hanya aset tampilan yang disalin; kode server (api/, functions/),
// dokumen, dan SQL TIDAK ikut tayang sebagai file statis.
// Jalankan: node scripts/siapkan-cloudflare.js
// Di dashboard Cloudflare, Build command diisi perintah yang sama
// dan Build output directory diisi: dist

const fs = require("node:fs");
const path = require("node:path");

const akar = path.join(__dirname, "..");
const dist = path.join(akar, "dist");

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const nama of ["index.html", "_headers", "_redirects"]) {
  fs.copyFileSync(path.join(akar, nama), path.join(dist, nama));
}
for (const folder of ["css", "js"]) {
  fs.cpSync(path.join(akar, folder), path.join(dist, folder),
    { recursive: true });
}
console.log("dist siap untuk Cloudflare Pages:", fs.readdirSync(dist).join(", "));
