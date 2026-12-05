/**
 * Pembuat ikon aplikasi (PWA) dari branding Lelang Kebaikan.
 *
 * Sumber gambar: public/images/gavel.webp — palu lelang resmi yang juga dipakai
 * di seluruh aplikasi (loader, banner Lelang Live, menu utama), sehingga ikon
 * layar utama selaras dengan tampilan di dalam aplikasi.
 *
 * Yang dihasilkan:
 *   icon-192.png / icon-512.png  → ikon standar (sudut membulat, latar brand)
 *   icon-maskable-512.png        → ikon maskable Android (zona aman 80%)
 *   apple-touch-icon.png         → iOS (tanpa transparansi)
 *   badge-96.png                 → siluet putih untuk badge notifikasi Android
 *
 * Jalankan: npm run icons
 */
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const outDir = path.join(process.cwd(), "public");
const gavelPath = path.join(outDir, "images", "gavel.webp");
fs.mkdirSync(outDir, { recursive: true });

/** Palet resmi Cigatas (lihat @theme di globals.css). */
const BRAND = "#078A48";
const BRAND_DEEP = "#054A2B";
const CREAM = "#FFF9EA";
const GOLD = "#E8B83F";

/** Latar kotak membulat dengan gradasi brand + kilau halus di sudut. */
function baseSvg(size, { radius, circleRadius, ringWidth }) {
  const c = size / 2;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${BRAND}"/>
      <stop offset="1" stop-color="${BRAND_DEEP}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.28" cy="0.2" r="0.75">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.18"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#bg)"/>
  <rect width="${size}" height="${size}" rx="${radius}" fill="url(#glow)"/>
  <circle cx="${c}" cy="${c}" r="${circleRadius}" fill="${CREAM}"/>
  <circle cx="${c}" cy="${c}" r="${circleRadius}" fill="none" stroke="${GOLD}" stroke-width="${ringWidth}"/>
</svg>`);
}

/** Palu di tengah lingkaran krem, ukuran relatif terhadap ikon. */
async function composeIcon(size, { radius, circleRadius, ringWidth, gavelRatio }) {
  const gavelSize = Math.round(size * gavelRatio);
  const gavel = await sharp(gavelPath)
    .resize(gavelSize, gavelSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  const offset = Math.round((size - gavelSize) / 2);
  return sharp(baseSvg(size, { radius, circleRadius, ringWidth }))
    .composite([{ input: gavel, left: offset, top: offset }])
    .png()
    .toBuffer();
}

// Ikon standar: sudut membulat seperti aplikasi Android.
const icon512 = await composeIcon(512, { radius: 112, circleRadius: 168, ringWidth: 8, gavelRatio: 0.58 });
await sharp(icon512).toFile(path.join(outDir, "icon-512.png"));
await sharp(icon512).resize(192, 192).png().toFile(path.join(outDir, "icon-192.png"));

// Maskable: latar penuh (tanpa sudut) dan palu di zona aman 80% agar tidak
// terpotong saat Android memakai topeng lingkaran/squircle.
const maskable = await composeIcon(512, { radius: 0, circleRadius: 150, ringWidth: 7, gavelRatio: 0.5 });
await sharp(maskable).toFile(path.join(outDir, "icon-maskable-512.png"));

// iOS memberi sudut sendiri: kirim persegi penuh tanpa transparansi.
const apple = await composeIcon(180, { radius: 0, circleRadius: 60, ringWidth: 3, gavelRatio: 0.52 });
await sharp(apple).flatten({ background: BRAND_DEEP }).png().toFile(path.join(outDir, "apple-touch-icon.png"));

// Badge notifikasi Android harus siluet satu warna di atas transparan.
const gavelAlpha = await sharp(gavelPath)
  .resize(96, 96, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
  .ensureAlpha()
  .extractChannel("alpha")
  .toBuffer();
await sharp({
  create: { width: 96, height: 96, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
})
  .joinChannel(gavelAlpha)
  .png()
  .toFile(path.join(outDir, "badge-96.png"));

console.log("Ikon branding dibuat: icon-192, icon-512, icon-maskable-512, apple-touch-icon, badge-96");
