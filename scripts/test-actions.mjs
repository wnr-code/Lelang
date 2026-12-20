// Uji end-to-end logika bisnis server actions asli (dengan mock Next.js).
// Jalankan: node --import ./scripts/test-hooks.mjs scripts/test-actions.mjs
// Mode SQLite (tanpa env Supabase) — query/action async, semua di-await.
import assert from "node:assert";

const A = await import("../src/lib/actions.ts");
const Q = await import("../src/lib/queries.ts");
const { getDb, resetDb } = await import("../src/lib/db.ts");

let passed = 0;
function check(name, cond) {
  assert.ok(cond, "GAGAL: " + name);
  passed++;
  console.log("  ✓", name);
}
function fd(obj) {
  const f = new FormData();
  // Field anti-spam default: honeypot kosong + jebakan waktu sudah "diisi" 5 detik lalu.
  f.set("company", "");
  f.set("_ts", String(Date.now() - 5000));
  for (const [k, v] of Object.entries(obj)) f.set(k, String(v));
  return f;
}
const jar = globalThis.__cookieJar;

console.log("== Reset & seed ==");
resetDb();
getDb();
check("seed: 2 kegiatan", (await Q.getAllEvents()).length === 2);
const seedItems = await Q.getItemsWithStatus(1);
check("seed: 10 kebutuhan barang", seedItems.filter((i) => i.kind === "barang").length === 10);
check("seed: 5 kebutuhan tenaga", seedItems.filter((i) => i.kind === "tenaga").length === 5);
check("seed: kategori sembako", seedItems.find((i) => i.name === "Beras").category === "sembako");
check("seed: kategori barang", seedItems.find((i) => i.name === "Kantong Plastik").category === "barang");
check("seed: kategori tenaga", seedItems.find((i) => i.kind === "tenaga").category === "tenaga");
check("seed: kategori lainnya", seedItems.find((i) => i.name === "Kebutuhan Lainnya").category === "lainnya");
check("seed: juru parkir ada", seedItems.some((i) => i.name === "Juru Parkir"));

console.log("== Auth ==");
let r = await A.loginAction(null, fd({ password: "salah" }));
check("login salah ditolak", r.ok === false);
try {
  await A.loginAction(null, fd({ password: "cigatas-berbagi" }));
} catch (e) {
  check("login benar → redirect /panitia", String(e.digest).includes("/panitia"));
}
check("cookie sesi terpasang", jar.has("cigatas_panitia"));
const { isPanitia, verifyPassword, createSession } = await import("../src/lib/auth.ts");
check("isPanitia true", await isPanitia());

console.log("== Guard: konfigurasi auth produksi ==");
{
  const saved = {
    nodeEnv: process.env.NODE_ENV,
    password: process.env.PANITIA_PASSWORD,
    secret: process.env.SESSION_SECRET,
  };
  process.env.NODE_ENV = "production";
  delete process.env.PANITIA_PASSWORD;
  delete process.env.SESSION_SECRET;
  let passwordRejected = false;
  let sessionRejected = false;
  try { verifyPassword("cigatas-berbagi"); } catch { passwordRejected = true; }
  try { await createSession(); } catch { sessionRejected = true; }
  const originalConsoleError = console.error;
  console.error = () => {};
  let unavailableLogin;
  try {
    unavailableLogin = await A.loginAction(null, fd({ password: "cigatas-berbagi" }));
  } finally {
    console.error = originalConsoleError;
  }
  check("password default lokal tidak diterima di produksi", passwordRejected);
  check("secret sesi default lokal tidak dipakai di produksi", sessionRejected);
  check("login menampilkan kegagalan ramah saat secret produksi hilang", unavailableLogin.ok === false && /belum siap/.test(unavailableLogin.error || ""));
  if (saved.nodeEnv === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = saved.nodeEnv;
  if (saved.password === undefined) delete process.env.PANITIA_PASSWORD;
  else process.env.PANITIA_PASSWORD = saved.password;
  if (saved.secret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = saved.secret;
}

console.log("== Audit navigasi admin ==");
{
  const fs = await import("node:fs");
  const nav = await import("../src/lib/admin-navigation.ts");
  const entries = ["/panitia", "/panitia/infaq-dana", "/panitia/infaq-dana/rekap"];
  check("menu orang tua tidak aktif bersama submenu rekap", !nav.isActiveNavPath("/panitia/infaq-dana/rekap", "/panitia/infaq-dana", entries));
  check("submenu rekap menjadi menu aktif", nav.isActiveNavPath("/panitia/infaq-dana/rekap", "/panitia/infaq-dana/rekap", entries));
  check("rute dashboard tidak aktif pada halaman turunan", !nav.isActiveNavPath("/panitia/infaq-dana", "/panitia", entries));
  check("pencocokan rute memakai batas segmen", !nav.isActiveNavPath("/panitia/infaq-danax", "/panitia/infaq-dana", entries));

  const adminNav = fs.readFileSync("src/components/admin-nav.tsx", "utf8");
  check("pintasan situs publik tersedia di menu Lainnya mobile", adminNav.includes('href: "/", label: "Situs Publik"') && adminNav.includes("Buka halaman utama"));
  const loginPage = fs.readFileSync("src/app/panitia/login/page.tsx", "utf8");
  check("halaman login mengalihkan sesi yang sudah aktif", loginPage.includes("if (await isPanitia()) redirect(\"/panitia\")"));

  const health = fs.readFileSync("src/app/api/health/route.ts", "utf8");
  check("readiness produksi mewajibkan dua secret autentikasi", health.includes("Boolean(env.SESSION_SECRET && env.PANITIA_PASSWORD)") && health.includes("&& authReady"));

  const dashboardWork = await import("../src/lib/dashboard-event.ts");
  const dashboardSummary = dashboardWork.summarizeDashboardEventWork([
    { status: "open", pending_count: 2, delivery_count: 3, received_count: 1 },
    { status: "fulfilled", pending_count: 0, delivery_count: 2, received_count: 2 },
    { status: "closed", pending_count: 0, delivery_count: 1, received_count: 3 },
  ], 1);
  check("dashboard menghitung status per item kegiatan", dashboardSummary.totalItems === 3 && dashboardSummary.fulfilledItems === 1);
  check("dashboard memisahkan pengajuan, penyerahan, dan usulan", dashboardSummary.pendingSubmissions === 2 && dashboardSummary.pendingFulfillments === 2 && dashboardSummary.pendingProposals === 1);
  check("dashboard tidak menghitung penerimaan berlebih sebagai antrean negatif", dashboardSummary.pendingFulfillments >= 0);
  const dashboardPage = fs.readFileSync("src/app/panitia/page.tsx", "utf8");
  const worklist = fs.readFileSync("src/components/dashboard-worklist.tsx", "utf8");
  check("dashboard memakai ringkasan item massal untuk banyak kegiatan", dashboardPage.includes("getItemsWithStatusForEvents") && dashboardPage.includes("summarizeDashboardEventWork"));
  check("dashboard menautkan tindakan dengan ID kegiatan", worklist.includes("/panitia/pengajuan?event=${event.id}") && worklist.includes("/panitia/barang?event=${event.id}") && worklist.includes("/panitia/usulan?event=${event.id}"));
  check("dashboard mengutamakan antrean dan memisahkan draft", worklist.includes("Yang perlu ditindaklanjuti ditampilkan lebih dulu") && worklist.includes("Persiapan draft"));
  check("dashboard tidak menampilkan konten publik/announcements di kartu", !dashboardPage.includes("getLatestAnnouncement") && !dashboardPage.includes("Informasi & Pengumuman"));
  check("dashboard tidak mencampur kartu terbaru lintas kegiatan", !dashboardPage.includes("Pengajuan Terbaru") && !dashboardPage.includes("getSubmissions(undefined"));
  const proposalPage = fs.readFileSync("src/app/panitia/usulan/page.tsx", "utf8");
  check("usulan bisa difilter per kegiatan dari dashboard", proposalPage.includes("getProposals(selectedEvent?.id, filter)") && proposalPage.includes('params.set("event", String(selectedEvent.id))'));
  const announcementNav = fs.readFileSync("src/components/admin-nav.tsx", "utf8");
  const announcementPage = fs.readFileSync("src/app/panitia/informasi/page.tsx", "utf8");
  check("fungsi mengelola pengumuman tetap tersedia terpisah dari dashboard", announcementNav.includes('href: "/panitia/informasi", label: "Kelola Pengumuman"') && announcementPage.includes("<InformationManager"));
}

console.log("== Guard: mutasi tanpa login ==");
jar.clear();
r = await A.createEventAction(null, fd({ title: "X" }));
check("createEvent tanpa login ditolak", r.ok === false);
// login lagi
try { await A.loginAction(null, fd({ password: "cigatas-berbagi" })); } catch {}

console.log("== Publik: ajukan bantuan ==");
const longMessage = "snack 15 bungkus. " + "A".repeat(1500);
r = await A.submitHelpAction(null, fd({ item_id: 6, nickname: "Teh Uji", qty: 15, message: longMessage, contact: "081234567890" }));
check("submit berhasil", r.ok === true);
check("dapat kode lacak", /^CGT-/.test(r.code || ""));
const subCode = r.code;
const tracked = await Q.getSubmissionByCode(subCode);
check("lacak: status pending", tracked.status === "pending");
check("lacak: item benar", tracked.item_name === "Snack Anak");
check("pesan panjang tersimpan (>1000)", tracked.message.length > 1000);

console.log("== Panitia: setujui pengajuan ==");
r = await A.decideSubmissionAction(tracked.id, "approved", "Silakan antar ke balai warga.");
check("approve berhasil", r.ok === true);
check("status jadi approved", (await Q.getSubmissionByCode(subCode)).status === "approved");
const ful = await Q.getFulfillments(6);
check("fulfillment otomatis dibuat", ful.some((f) => f.person_name === "Teh Uji"));

console.log("== Panitia: terima barang & tetapkan PJ ==");
const fUji = ful.find((f) => f.person_name === "Teh Uji");
r = await A.toggleReceivedAction(fUji.id, true);
check("tandai diterima", r.ok === true);
r = await A.setPicAction(6, fUji.id);
check("tetapkan PJ", r.ok === true);
const item6 = (await Q.getItemsWithStatus(1)).find((i) => i.id === 6);
check("PJ tercatat", item6.pic_name === "Teh Uji");
check("received_qty bertambah", item6.received_qty >= 15);
check("jumlah pengajuan tercatat", item6.submitted_count >= 1);
check("jumlah disetujui tercatat", item6.approved_count >= 1);
check("tanggal penerimaan tercatat", item6.received_at !== null);
check("status pengajuan jadi selesai setelah diverifikasi", (await Q.getSubmissionByCode(subCode)).status === "done");

console.log("== Patungan: satu item, banyak donatur ==");
// Donatur kedua mengajukan pada item yang SAMA (Snack Anak) — tidak boleh ditolak.
r = await A.submitHelpAction(null, fd({ item_id: 6, nickname: "Pak Patungan", qty: 20, message: "Ikut patungan snack", contact: "081200000010" }));
check("donatur kedua pada item sama diterima", r.ok === true);
const subPatungan = await Q.getSubmissionByCode(r.code);
r = await A.decideSubmissionAction(subPatungan.id, "approved", "Silakan, terima kasih.");
check("approve donatur kedua", r.ok === true);
const fulPatungan = await Q.getFulfillments(6);
check("dua donatur tercatat pada satu item", fulPatungan.length >= 2);
check("donatur pertama tidak terhapus", fulPatungan.some((f) => f.person_name === "Teh Uji"));
check("donatur kedua tercatat", fulPatungan.some((f) => f.person_name === "Pak Patungan"));
const fPatungan = fulPatungan.find((f) => f.person_name === "Pak Patungan");
r = await A.toggleReceivedAction(fPatungan.id, true);
check("terima fisik donatur kedua", r.ok === true);
const item6Patungan = (await Q.getItemsWithStatus(1)).find((i) => i.id === 6);
check("received_qty menjumlahkan semua donatur (15+20)", item6Patungan.received_qty >= 35);
check("approved_count menghitung semua donatur", item6Patungan.approved_count >= 2);
check("status item tetap process (target 60 belum penuh)", item6Patungan.status === "process");
// Ganti koordinator: donatur lain TIDAK boleh hilang.
r = await A.setPicAction(6, fPatungan.id);
check("ganti koordinator berhasil", r.ok === true);
const fulAfterPic = await Q.getFulfillments(6);
check("ganti koordinator tidak menghapus donatur lain", fulAfterPic.length >= 2 && fulAfterPic.some((f) => f.person_name === "Teh Uji"));
check("koordinator baru tercatat", (await Q.getItemsWithStatus(1)).find((i) => i.id === 6).pic_name === "Pak Patungan");
// Donatur ketiga via input manual panitia.
r = await A.addFulfillmentAction(null, fd({ item_id: 6, person_name: "Bu Manual", qty: 5 }));
check("tambah donatur manual berhasil", r.ok === true);
check("tiga donatur pada satu item", (await Q.getFulfillments(6)).length >= 3);
// Donatur keempat masih boleh mengajukan (tidak ada batas 1 orang per item).
r = await A.submitHelpAction(null, fd({ item_id: 6, nickname: "Donatur Keempat", qty: 5, contact: "081200000011" }));
check("donatur keempat tetap bisa mengajukan", r.ok === true);

// Nama donatur patungan & progres komitmen terlihat publik.
const item6Names = (await Q.getItemsWithStatus(1)).find((i) => i.id === 6);
check("daftar nama donatur memuat semua patungan", ["Teh Uji", "Pak Patungan", "Bu Manual"].every((n) => item6Names.donors.some((d) => d.name === n)));
check("donatur punya label jumlah", item6Names.donors.every((d) => typeof d.qty_label === "string"));
check("koordinator ditandai is_pic pada daftar donatur", item6Names.donors.some((d) => d.is_pic && d.name === "Pak Patungan"));
check("committed_qty menjumlah semua komitmen (>=40)", item6Names.committed_qty >= 40);
check("committed_qty >= received_qty (janji >= diterima)", item6Names.committed_qty >= item6Names.received_qty);
check("donor_count sesuai panjang daftar donors", item6Names.donor_count === item6Names.donors.length);

console.log("== Panitia: tolak pengajuan lain ==");
const pendingAir = (await Q.getSubmissions(1, "pending")).find((s) => s.item_name === "Air Mineral");
if (pendingAir) {
  r = await A.decideSubmissionAction(pendingAir.id, "rejected", "Sudah cukup, terima kasih.");
  check("reject berhasil", r.ok === true);
  check("status jadi rejected", (await Q.getSubmissionByCode(pendingAir.track_code)).status === "rejected");
}

console.log("== Infaq barang: jumlah + satuan ==");
r = await A.submitHelpAction(null, fd({ item_id: 7, nickname: "Bu Uji", qty: 5, unit: "Pcs", message: "Kantong plastik 5 pcs", contact: "081200000001" }));
check("ajukan barang berhasil", r.ok === true);
const trackedUnit = await Q.getSubmissionByCode(r.code);
check("satuan tersimpan", trackedUnit.unit === "Pcs");
check("label memakai satuan", trackedUnit.qty_label.includes("Pcs"));

console.log("== Bantuan tenaga ==");
const tenagaItem = (await Q.getItemsWithStatus(1)).find((i) => i.kind === "tenaga");
check("ada kebutuhan tenaga", Boolean(tenagaItem));
r = await A.submitHelpAction(null, fd({ item_id: tenagaItem.id, nickname: "Mas Tenaga", contact: "081200000002" }));
check("tenaga tanpa waktu ketersediaan ditolak", r.ok === false);
r = await A.submitHelpAction(null, fd({ item_id: tenagaItem.id, nickname: "Mas Tenaga", availability: "Sabtu, 07.00-12.00 WIB", qty: 1, contact: "081200000002" }));
check("tenaga dengan waktu berhasil", r.ok === true);
const tenagaSub = await Q.getSubmissionByCode(r.code);
check("pengajuan bertipe tenaga", tenagaSub.item_kind === "tenaga");
check("waktu ketersediaan tersimpan", tenagaSub.availability.includes("Sabtu"));

console.log("== Status: perlu konfirmasi -> disetujui -> selesai ==");
r = await A.decideSubmissionAction(tenagaSub.id, "needs_confirmation", "Mohon konfirmasi jamnya.");
check("tandai perlu konfirmasi", r.ok === true);
check("status perlu konfirmasi", (await Q.getSubmissionByCode(tenagaSub.track_code)).status === "needs_confirmation");
r = await A.decideSubmissionAction(tenagaSub.id, "approved", "Sudah jelas, silakan hadir.");
check("setujui bantuan tenaga", r.ok === true);
const fulTenaga = (await Q.getFulfillments(tenagaItem.id)).find((f) => f.person_name === "Mas Tenaga");
check("kesediaan tenaga tercatat", Boolean(fulTenaga));
check("disetujui belum berarti diterima", fulTenaga.received === 0);
r = await A.toggleReceivedAction(fulTenaga.id, true);
check("verifikasi penerimaan tenaga", r.ok === true);
check("status selesai setelah verifikasi", (await Q.getSubmissionByCode(tenagaSub.track_code)).status === "done");
const tenagaAfter = (await Q.getItemsWithStatus(1)).find((i) => i.id === tenagaItem.id);
check("tanggal penerimaan tenaga tercatat", tenagaAfter.received_at !== null);
check("jumlah diterima tenaga bertambah", tenagaAfter.received_qty >= 1);
r = await A.decideSubmissionAction(tenagaSub.id, "status-ngawur", "");
check("status keputusan tidak valid ditolak", r.ok === false);

console.log("== Panitia: buat kegiatan baru + item ==");
const longDesc = "Bersih-bersih. " + "B".repeat(3000);
r = await A.createEventAction(null, fd({ title: "Kerja Bakti Cigatas", description: longDesc, event_date: "2026-12-01", location: "Balai Warga" }));
check("create event berhasil", r.ok === true);
const newEventId = r.id;
check("deskripsi panjang tersimpan (>3000)", (await Q.getEventById(newEventId)).description.length > 3000);
r = await A.addItemAction(null, fd({ event_id: newEventId, name: "Sapu", target_label: "10 Buah", unit: "Buah" }));
check("add item berhasil", r.ok === true);
const newItems = await Q.getItemsWithStatus(newEventId);
check("item punya target_qty numerik", newItems[0].target_qty === 10);
r = await A.setEventStatusAction(newEventId, "active");
check("aktifkan kegiatan", r.ok === true);
check("status active", (await Q.getEventById(newEventId)).status === "active");

console.log("== Panitia: sisa barang ==");
r = await A.addSurplusAction(null, fd({ event_id: 1, item_name: "Beras", qty: 2, qty_label: "2 Kg", condition: "sisa", decision: "disimpan", pic_name: "Panitia", outcome: "" }));
check("catat sisa berhasil", r.ok === true);
const surplus = await Q.getSurplus(1);
const newSurplus = surplus[surplus.length - 1];
check("sisa tercatat", newSurplus.item_name === "Beras");
r = await A.updateSurplusAction(null, fd({ id: newSurplus.id, decision: "disimpan", decision_note: "Masih layak", pic_name: "Panitia", outcome: "Disimpan di gudang" }));
check("update hasil sisa", r.ok === true);
check("outcome tersimpan", (await Q.getSurplus(1)).find((s) => s.id === newSurplus.id).outcome === "Disimpan di gudang");
r = await A.addSurplusAction(null, fd({ event_id: 1, item_name: "Kopi", qty: 1, qty_label: "1 Dus", condition: "sisa", decision: "disalurkan", pic_name: "Panitia", outcome: "Disalurkan ke warga sekitar" }));
check("sisa barang bisa disalurkan", r.ok === true);
check("keputusan disalurkan tersimpan", (await Q.getSurplus(1)).some((s) => s.decision === "disalurkan"));
r = await A.addSurplusAction(null, fd({ event_id: 1, item_name: "Uji", decision: "ngawur" }));
check("keputusan sisa tidak valid ditolak", r.ok === false);

console.log("== Panitia: selesaikan kegiatan → arsip ==");
r = await A.setEventStatusAction(1, "completed");
check("selesaikan kegiatan", r.ok === true);
check("masuk arsip", (await Q.getArchivedEvents()).some((e) => e.id === 1));
check("completed_at terisi", (await Q.getEventById(1)).completed_at !== null);

console.log("== Upload foto (kompres photon → WebP) ==");
// buat gambar uji kecil dengan sharp (hanya untuk test, bukan runtime)
const sharp = (await import("sharp")).default;
const imgBuf = await sharp({ create: { width: 2400, height: 1600, channels: 3, background: { r: 5, g: 150, b: 105 } } }).jpeg().toBuffer();
const file = new File([imgBuf], "uji.jpg", { type: "image/jpeg" });
const fdf = new FormData();
fdf.set("event_id", "1");
fdf.set("caption", "Foto uji");
fdf.set("photo", file);
r = await A.uploadPhotoAction(null, fdf);
check("upload foto berhasil", r.ok === true);
const photos = await Q.getPhotos(1);
check("foto tersimpan di DB", photos.some((p) => p.caption === "Foto uji"));
const uploaded = photos.find((p) => p.caption === "Foto uji");
check("path pakai /api/uploads/", uploaded.file_path.startsWith("/api/uploads/"));
// verifikasi file fisik ada & terkompres
const fs = await import("node:fs");
const path = await import("node:path");
const fname = path.basename(uploaded.file_path);
const fpath = path.join(process.cwd(), "data", "uploads", fname);
check("file fisik ada", fs.existsSync(fpath));
const meta = await sharp(fpath).metadata();
check("terkompres ≤1600px", meta.width <= 1600);
check("format webp", meta.format === "webp");

console.log("== Route sajian foto (/api/foto) ==");
const fotoRoute = await import("../src/app/api/foto/[...key]/route.ts");
const fotoRes = await fotoRoute.GET(new Request("http://localhost/api/foto/" + fname), {
  params: Promise.resolve({ key: [fname] }),
});
check("route foto 200", fotoRes.status === 200);
check("content-type image/webp", fotoRes.headers.get("content-type") === "image/webp");
const fotoBytes = new Uint8Array(await fotoRes.arrayBuffer());
check("isi foto sama dengan file tersimpan", fotoBytes.length === fs.statSync(fpath).size);
const fotoMissing = await fotoRoute.GET(new Request("http://localhost/api/foto/tidak-ada.webp"), {
  params: Promise.resolve({ key: ["tidak-ada.webp"] }),
});
check("foto tidak ada → 404", fotoMissing.status === 404);
const { isWorkerd } = await import("../src/lib/storage.ts");
check("preview Node terdeteksi bukan workerd", isWorkerd() === false);

console.log("== Batas upload foto 5 MB ==");
const { randomBytes } = await import("node:crypto");
const raw = randomBytes(3200 * 3200 * 3);
const bigBuf = await sharp(raw, { raw: { width: 3200, height: 3200, channels: 3 } }).jpeg({ quality: 98 }).toBuffer();
check("foto uji >5 MB", bigBuf.length > 5 * 1024 * 1024);
const bigFile = new File([bigBuf], "besar.jpg", { type: "image/jpeg" });
const fdBig = new FormData();
fdBig.set("event_id", "1");
fdBig.set("caption", "Foto besar");
fdBig.set("photo", bigFile);
r = await A.uploadPhotoAction(null, fdBig);
check("upload >5 MB ditolak", r.ok === false);
check("pesan error menyebut 5 MB", /5 MB/.test(r.error || ""));

console.log("== Upload 5 MB: jalur hemat CPU & fallback ==");
// (a) WebP kecil → simpan langsung tanpa photon (tidak diresize ulang).
const smallWebp = await sharp({ create: { width: 400, height: 300, channels: 3, background: { r: 7, g: 91, b: 53 } } }).webp().toBuffer();
const fdSmall = new FormData();
fdSmall.set("event_id", "1"); fdSmall.set("caption", "WebP kecil");
fdSmall.set("photo", new File([smallWebp], "kecil.webp", { type: "image/webp" }));
r = await A.uploadPhotoAction(null, fdSmall);
check("webp kecil diterima", r.ok === true);
check("webp kecil tidak diproses ulang (pesan tanpa 'dikompres')", !/dikompres/.test(r.message || ""));
const pSmall = (await Q.getPhotos(1)).find((p) => p.caption === "WebP kecil");
check("webp kecil disimpan apa adanya (.webp)", pSmall.file_path.endsWith(".webp"));
const mSmall = await sharp(path.join(process.cwd(), "data", "uploads", path.basename(pSmall.file_path))).metadata();
check("webp kecil tetap 400px", mSmall.width === 400);
// (b) Flag client_compressed=1 → WebP besar dari HP disimpan langsung (hemat CPU Worker).
const bigWebp = await sharp({ create: { width: 2000, height: 1200, channels: 3, background: { r: 232, g: 184, b: 63 } } }).webp().toBuffer();
const fdCC = new FormData();
fdCC.set("event_id", "1"); fdCC.set("caption", "Hasil kompres HP");
fdCC.set("client_compressed", "1");
fdCC.set("photo", new File([bigWebp], "hp.webp", { type: "image/webp" }));
r = await A.uploadPhotoAction(null, fdCC);
check("webp hasil kompres HP diterima", r.ok === true);
const pCC = (await Q.getPhotos(1)).find((p) => p.caption === "Hasil kompres HP");
const mCC = await sharp(path.join(process.cwd(), "data", "uploads", path.basename(pCC.file_path))).metadata();
check("flag kompres HP: tidak diproses ulang (tetap 2000px)", mCC.width === 2000);
// (c) Fallback: magic bytes JPEG valid tapi gagal didecode WASM → simpan asli, upload tetap sukses.
const fakeJpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), randomBytes(5000)]);
const fdFb = new FormData();
fdFb.set("event_id", "1"); fdFb.set("caption", "Fallback asli");
fdFb.set("photo", new File([fakeJpeg], "susah.jpg", { type: "image/jpeg" }));
r = await A.uploadPhotoAction(null, fdFb);
check("fallback: upload tetap berhasil", r.ok === true);
check("fallback: pesan menyebut tanpa kompresi", /tanpa kompresi/.test(r.message || ""));
const pFb = (await Q.getPhotos(1)).find((p) => p.caption === "Fallback asli");
check("fallback: disimpan dengan ekstensi .jpg", pFb.file_path.endsWith(".jpg"));
const fbBytes = fs.readFileSync(path.join(process.cwd(), "data", "uploads", path.basename(pFb.file_path)));
check("fallback: isi file sama dengan aslinya", fbBytes.length === fakeJpeg.length);
// (d) File bukan gambar (magic bytes tidak dikenal) → tetap ditolak dengan pesan diagnostik.
const fdBad = new FormData();
fdBad.set("event_id", "1"); fdBad.set("caption", "Bukan gambar");
fdBad.set("photo", new File([randomBytes(1000)], "palsu.jpg", { type: "image/jpeg" }));
r = await A.uploadPhotoAction(null, fdBad);
check("file bukan gambar ditolak", r.ok === false);
check("pesan gagal memproses menyertakan penyebab", /Gagal memproses foto:/.test(r.error || ""));

console.log("== Edit / ganti foto ==");
// (a) Ubah keterangan saja — file tidak berubah.
const target = (await Q.getPhotos(1)).find((p) => p.caption === "Foto uji");
const fdCap = new FormData();
fdCap.set("id", String(target.id));
fdCap.set("caption", "Keterangan baru");
r = await A.updatePhotoAction(null, fdCap);
check("edit keterangan berhasil", r.ok === true);
const afterCap = (await Q.getPhotos(1)).find((p) => p.id === target.id);
check("keterangan berubah", afterCap.caption === "Keterangan baru");
check("file tidak berubah saat hanya edit keterangan", afterCap.file_path === target.file_path);
// (b) Ganti file foto — file lama dihapus, file baru tersimpan.
const oldPath = path.join(process.cwd(), "data", "uploads", path.basename(afterCap.file_path));
const newImg = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 232, g: 184, b: 63 } } }).jpeg().toBuffer();
const fdRep = new FormData();
fdRep.set("id", String(target.id));
fdRep.set("caption", "Foto diganti");
fdRep.set("photo", new File([newImg], "ganti.jpg", { type: "image/jpeg" }));
r = await A.updatePhotoAction(null, fdRep);
check("ganti foto berhasil", r.ok === true);
const afterRep = (await Q.getPhotos(1)).find((p) => p.id === target.id);
check("path file berubah setelah diganti", afterRep.file_path !== afterCap.file_path);
check("file lama dihapus dari penyimpanan", !fs.existsSync(oldPath));
check("file baru ada di penyimpanan", fs.existsSync(path.join(process.cwd(), "data", "uploads", path.basename(afterRep.file_path))));
check("keterangan ikut diperbarui saat ganti foto", afterRep.caption === "Foto diganti");
// (c) Foto tidak ditemukan → ditolak.
const fdNone = new FormData();
fdNone.set("id", "999999");
fdNone.set("caption", "x");
r = await A.updatePhotoAction(null, fdNone);
check("edit foto tak ditemukan ditolak", r.ok === false);
check("pesan foto tidak ditemukan", /tidak ditemukan/.test(r.error || ""));

console.log("== Kelola Informasi (CRUD terpisah dari lelang) ==");
check("belum ada informasi", (await Q.getAnnouncements()).length === 0);
const fdAnn = new FormData();
fdAnn.set("title", "Jadwal Pengajian");
fdAnn.set("body", "Pengajian bulan ini Kamis 24 Desember 2026, 19.30 WIB.");
r = await A.createAnnouncementAction(null, fdAnn);
check("buat informasi berhasil", r.ok === true);
let anns = await Q.getAnnouncements();
check("informasi masuk daftar", anns.length === 1 && anns[0].title === "Jadwal Pengajian");
const annId = anns[0].id;
const latestAnn = await Q.getLatestAnnouncement();
check("informasi terbaru utk beranda", !!latestAnn && latestAnn.body.includes("24 Desember"));
const fdAnn2 = new FormData();
fdAnn2.set("body", "Info kedua lebih baru.");
r = await A.createAnnouncementAction(null, fdAnn2);
check("buat informasi kedua berhasil", r.ok === true);
anns = await Q.getAnnouncements();
check("urutan terbaru dulu", anns.length === 2 && anns[0].body === "Info kedua lebih baru.");
const fdEditAnn = new FormData();
fdEditAnn.set("id", String(annId));
fdEditAnn.set("title", "Jadwal Pengajian (revisi)");
fdEditAnn.set("body", "Pengajian maju satu hari.");
r = await A.updateAnnouncementAction(null, fdEditAnn);
check("edit informasi berhasil", r.ok === true);
const editedAnn = (await Q.getAnnouncements()).find((a) => a.id === annId);
check("judul & isi berubah", editedAnn.title === "Jadwal Pengajian (revisi)" && editedAnn.body === "Pengajian maju satu hari.");
const fdAnnEmpty = new FormData();
fdAnnEmpty.set("title", "x");
fdAnnEmpty.set("body", "   ");
r = await A.createAnnouncementAction(null, fdAnnEmpty);
check("isi kosong ditolak", r.ok === false);
r = await A.deleteAnnouncementAction(annId);
check("hapus informasi berhasil", r.ok === true);
anns = await Q.getAnnouncements();
check("informasi terhapus dari daftar", anns.length === 1 && anns.every((a) => a.id !== annId));
const fdAnnNone = new FormData();
fdAnnNone.set("id", "999999");
fdAnnNone.set("body", "x");
r = await A.updateAnnouncementAction(null, fdAnnNone);
check("edit informasi tak ditemukan ditolak", r.ok === false);
// Gambar ilustrasi pada informasi (buat bergambar + hapus gambar via edit).
const annImg = await sharp({ create: { width: 900, height: 500, channels: 3, background: { r: 7, g: 91, b: 53 } } }).jpeg().toBuffer();
const fdAnnImg = new FormData();
fdAnnImg.set("title", "Rajaban & Haul");
fdAnnImg.set("body", "Acara Rajaban & Haul Ummi, Minggu 27 Desember 2026.");
fdAnnImg.set("photo", new File([annImg], "rajaban.jpg", { type: "image/jpeg" }));
r = await A.createAnnouncementAction(null, fdAnnImg);
check("buat informasi bergambar berhasil", r.ok === true);
const withImg = (await Q.getAnnouncements()).find((a) => a.title === "Rajaban & Haul");
check("gambar informasi tersimpan", !!withImg && withImg.image_path.startsWith("/api/uploads/"));
const fdRmImg = new FormData();
fdRmImg.set("id", String(withImg.id));
fdRmImg.set("title", withImg.title);
fdRmImg.set("body", withImg.body);
fdRmImg.set("remove_image", "1");
r = await A.updateAnnouncementAction(null, fdRmImg);
check("hapus gambar informasi berhasil", r.ok === true);
check("gambar informasi dikosongkan", (await Q.getAnnouncements()).find((a) => a.id === withImg.id).image_path === "");

console.log("== Validasi input ==");
r = await A.submitHelpAction(null, fd({ item_id: 6, nickname: "", qty: 5, contact: "081234567890" }));
check("nama kosong ditolak", r.ok === false);
r = await A.submitHelpAction(null, fd({ item_id: 6, nickname: "Tanpa WA", qty: 5 }));
check("tanpa nomor WA ditolak", r.ok === false);
r = await A.submitHelpAction(null, fd({ item_id: 6, nickname: "WA Salah", qty: 5, contact: "123" }));
check("nomor WA tidak valid ditolak", r.ok === false);
r = await A.addItemAction(null, fd({ event_id: 1, name: "", target_label: "5 Kg" }));
check("nama item kosong ditolak", r.ok === false);

console.log("== Kelola Kebutuhan: parsing target & validasi (audit bug) ==");
const QTY = await import("../src/lib/qty.ts");
check("1.000 Pcs → 1000 (bukan 1)", QTY.parseTargetQty("1.000 Pcs") === 1000);
check("2.500 Dus → 2500 (bukan 2.5)", QTY.parseTargetQty("2.500 Dus") === 2500);
check("1.234.567 → 1234567", QTY.parseTargetQty("1.234.567") === 1234567);
check("1,5 Kg → 1.5", QTY.parseTargetQty("1,5 Kg") === 1.5);
check("0,5 Kg → 0.5", QTY.parseTargetQty("0,5 Kg") === 0.5);
check("1.234,5 Kg → 1234.5", QTY.parseTargetQty("1.234,5 Kg") === 1234.5);
check("1.5 Kg → 1.5 (desimal, bukan ribuan)", QTY.parseTargetQty("1.5 Kg") === 1.5);
check("40 Kg → 40", QTY.parseTargetQty("40 Kg") === 40);
check("12 → 12", QTY.parseTargetQty("12") === 12);
check("Secukupnya → null", QTY.parseTargetQty("Secukupnya") === null);
check("kosong → null", QTY.parseTargetQty("") === null && QTY.parseTargetQty(null) === null);
check("pemisah menggantung 40. → 40", QTY.parseTargetQty("40.") === 40);
check("1,000 → 1000", QTY.parseTargetQty("1,000") === 1000);
check("guessUnit '40 Kg' → Kg", QTY.guessUnit("40 Kg") === "Kg");
check("guessUnit 'Secukupnya' → kosong", QTY.guessUnit("Secukupnya") === "");
{
  r = await A.createEventAction(null, fd({ title: "Audit Kelola", description: "x", event_date: "2026-12-23", event_time: "19:00", location: "Masjid" }));
  const ev = (await Q.getAllEvents()).find((e) => e.title === "Audit Kelola");
  check("kegiatan audit dibuat", r.ok === true && !!ev);

  r = await A.addItemAction(null, fd({ event_id: ev.id, name: "Kopi Audit", target_label: "1.000 Pcs" }));
  check("tambah item target 1.000 Pcs", r.ok === true);
  let kopi = (await Q.getItemsWithStatus(ev.id)).find((i) => i.name === "Kopi Audit");
  check("target_qty tersimpan 1000", kopi.target_qty === 1000);
  check("satuan otomatis dari target (Pcs)", kopi.unit === "Pcs");

  r = await A.addItemAction(null, fd({ event_id: ev.id, name: "Kopi Audit", target_label: "5 Pcs" }));
  check("nama kembar satu kegiatan ditolak", r.ok === false && /sudah ada/.test(r.error));
  r = await A.addItemAction(null, fd({ event_id: ev.id, name: "  kopi audit  ", target_label: "5 Pcs" }));
  check("nama kembar beda kapital/spasi ditolak", r.ok === false);

  r = await A.addItemAction(null, fd({ event_id: 999999, name: "Yatim", target_label: "1 Kg" }));
  check("event tidak ada → error ramah, bukan crash", r.ok === false && /Kegiatan tidak ditemukan/.test(r.error));
  r = await A.addItemAction(null, fd({ event_id: 0, name: "Nol", target_label: "1 Kg" }));
  check("event_id 0 → error ramah", r.ok === false);
  r = await A.addItemAction(null, fd({ name: "Tanpa Event", target_label: "1 Kg" }));
  check("event_id kosong → error ramah", r.ok === false);

  r = await A.updateItemAction(null, fd({ id: 999999, name: "Hantu", target_label: "1 Kg" }));
  check("update id tidak ada → gagal (bukan sukses palsu)", r.ok === false);
  r = await A.toggleItemOpenAction(999999, false);
  check("tutup id tidak ada → gagal", r.ok === false);
  r = await A.deleteItemAction(999999);
  check("hapus id tidak ada → gagal", r.ok === false);

  r = await A.updateItemAction(null, fd({ id: kopi.id, name: "Kopi Audit", target_label: "2.500 Pcs", unit: "Pcs", category: "sembako" }));
  check("update target ke 2.500 Pcs", r.ok === true);
  kopi = (await Q.getItemsWithStatus(ev.id)).find((i) => i.id === kopi.id);
  check("target_qty ter-update 2500", kopi.target_qty === 2500);
  check("kategori berubah ke sembako", kopi.category === "sembako");

  r = await A.addItemAction(null, fd({ event_id: ev.id, name: "Gula Audit", target_label: "10 Kg" }));
  check("item kedua dibuat", r.ok === true);
  r = await A.updateItemAction(null, fd({ id: kopi.id, name: "Gula Audit", target_label: "1 Kg" }));
  check("rename ke nama kembar ditolak", r.ok === false);
  r = await A.updateItemAction(null, fd({ id: kopi.id, name: "Kopi Audit", target_label: "1 Kg" }));
  check("rename ke nama sendiri diperbolehkan", r.ok === true);

  r = await A.deleteItemAction(kopi.id);
  check("hapus item nyata berhasil & menyebut nama", r.ok === true && /Kopi Audit/.test(r.message));
  await A.deleteEventAction(ev.id);
  check("kegiatan audit dibersihkan", !(await Q.getAllEvents()).some((e) => e.id === ev.id));
}

console.log("== Ekspor PDF/Excel ==");
const E = await import("../src/lib/export.ts");
for (const scope of E.EXPORT_SCOPES) {
  const data = await E.buildExportData(1, scope);
  check(`buildExportData ${scope} ada`, data != null && Array.isArray(data.rows));
  check(`export ${scope} memuat satuan/pengajuan/disetujui/tgl terima`, data.rows.every((row) => "unit" in row && "submitted" in row && "approved" in row && "receivedAt" in row));
  const pdf = await E.generatePdf(data);
  check(`PDF ${scope} valid (%PDF)`, pdf.subarray(0, 4).toString() === "%PDF");
  check(`PDF ${scope} menyertakan logo (image XObject)`, /\/Subtype\s*\/Image/.test(pdf.toString("latin1")));
  const xlsx = await E.generateExcel(data);
  check(`XLSX ${scope} valid (PK)`, xlsx.subarray(0, 2).toString() === "PK");
  check(`XLSX ${scope} menyertakan logo (media PNG)`, xlsx.toString("latin1").includes("xl/media/image1.png"));
}
{
  const LOGO = await import("../src/lib/report-logo.ts");
  check("logo laporan PNG base64 valid", LOGO.REPORT_LOGO_PNG_BASE64.length > 1000 && Buffer.from(LOGO.REPORT_LOGO_PNG_BASE64, "base64").subarray(1, 4).toString() === "PNG");
  check("logo laporan rasio sesuai sumber", LOGO.REPORT_LOGO_WIDTH === 400 && LOGO.REPORT_LOGO_HEIGHT === 266);
}
{
  // Regresi: teks panjang harus di-wrap, bukan dipotong "..." (kehilangan data).
  const measure = (s) => s.length * 5;
  const long = "Tenaga Masak (Dapur Umum) (tenaga)";
  const lines = E.wrapLines(long, 50, measure);
  check("wrap teks panjang jadi multi-baris", lines.length > 1);
  check("wrap tidak menghilangkan teks", lines.join(" ") === long);
  check("wrap tidak memotong dengan ellipsis", !lines.some((l) => l.includes("…")));
  check("tiap baris wrap muat kolom", lines.every((l) => measure(l) <= 50));
  const word = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const wl = E.wrapLines(word, 50, measure);
  check("kata panjang dipecah tanpa hilang", wl.join("") === word && wl.length > 1);
  check("wrap teks pendek satu baris", E.wrapLines("Beras", 200, measure).join(" ") === "Beras");
  check("wrap kosong aman", E.wrapLines("", 50, measure).length === 1);
  const all = await E.buildExportData(1, "all");
  check("tanggal terima ringkas (muat kolom)", all.rows.every((r) => r.receivedAt === "—" || r.receivedAt.length <= 12));
}
{
  const all = await E.buildExportData(1, "all");
  const collected = await E.buildExportData(1, "collected");
  const pending = await E.buildExportData(1, "pending");
  check("scope collected hanya terpenuhi", collected.rows.every((r) => r.status === "Terpenuhi"));
  check("scope pending tanpa terpenuhi", pending.rows.every((r) => r.status !== "Terpenuhi"));
  const closed = await E.buildExportData(1, "closed");
  const partial = await E.buildExportData(1, "partial");
  check("collected + pending + closed = all", collected.rows.length + pending.rows.length + closed.rows.length === all.rows.length);
  check("scope closed hanya ditutup", closed.rows.every((r) => r.status === "Ditutup"));
  check("scope partial bagian dari pending", partial.rows.every((r) => r.status !== "Terpenuhi" && r.status !== "Ditutup"));
  check("scope partial sudah ada penerimaan", partial.rows.every((r) => r.collected !== "Belum ada"));
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(await E.generatePdf(all));
  check("PDF bisa dibaca ulang", doc.getPageCount() >= 1);
}

console.log("== Indeks rekap publik untuk semua kegiatan aktif ==");
{
  const fs = await import("node:fs");
  const rd = (file) => fs.readFileSync(file, "utf8");
  const { filterPublicRecapIndexEvents } = await import("../src/lib/public-recap-index.ts");
  const recaps = [
    { slug: "pengajian-cigatas", title: "Pengajian Cigatas", location: "Masjid Cigatas", event_type: "pengajian", dateLabel: "Minggu, 20 Desember 2026", endDateLabel: "", timeLabel: "08.00", dateSearchText: "2026-12-20 08:00" },
    { slug: "renovasi-masjid", title: "Renovasi Masjid", location: "Masjid Cigatas", event_type: "pembangunan", dateLabel: "Tanggal menyusul", endDateLabel: "", timeLabel: "", dateSearchText: "" },
  ];
  check("indeks rekap tanpa pencarian memuat semua kegiatan", filterPublicRecapIndexEvents(recaps, "").length === 2);
  check("indeks rekap dapat dicari berdasarkan lokasi", filterPublicRecapIndexEvents(recaps, "Cigatas").length === 2);
  check("indeks rekap dapat dicari berdasarkan jenis", filterPublicRecapIndexEvents(recaps, "pembangunan").length === 1);
  check("indeks rekap dapat dicari berdasarkan tanggal", filterPublicRecapIndexEvents(recaps, "2026-12-20").length === 1);
  check("indeks rekap memberi hasil kosong untuk pencarian tak cocok", filterPublicRecapIndexEvents(recaps, "tidak ada").length === 0);

  const home = rd("src/app/page.tsx");
  const index = rd("src/app/rekap/page.tsx");
  const cards = rd("src/components/public-recap-index.tsx");
  const archive = rd("src/app/arsip/page.tsx");
  const detail = rd("src/app/rekap/[slug]/page.tsx");
  check("indeks rekap mengambil seluruh kegiatan aktif", index.includes("getActiveEvents()") && index.includes("<PublicRecapIndex events={recapEvents} />"));
  check("setiap kartu indeks membuka rekap sesuai slug", cards.includes("href={`/rekap/${encodeURIComponent(event.slug)}`}"));
  check("beranda membuka indeks saat ada kegiatan aktif dan arsip bila kosong", home.includes('const recapHref = events.length > 0 ? "/rekap" : "/arsip"'));
  check("kedua CTA beranda memakai tujuan rekap yang sama", home.includes("<PublicImpactStrip impact={impact} recapHref={recapHref} />") && home.includes("href={recapHref}"));
  check("indeks rekap tetap menautkan arsip kegiatan selesai", index.includes('href="/arsip"'));
  check("halaman arsip memberi jalan ke rekap kegiatan aktif", archive.includes('href="/rekap"') && archive.includes("Rekap kegiatan aktif"));
  check("rekap kegiatan aktif bisa kembali ke indeks", detail.includes('event.status === "active" ? "/rekap"'));
}

console.log("== Rekap publik: unduh PDF tanpa login ==");
{
  const ev1 = await Q.getEventById(1);
  const pub = await E.buildPublicExportData(ev1.slug, "all");
  check("rekap publik tersedia untuk kegiatan aktif", pub != null && pub.variant === "public");
  check("baris rekap publik tanpa kolom kontak/WA", pub.rows.every((row) => !("contact" in row) && !("wa" in row) && !("nickname" in row)));
  const pdf = await E.generatePdf(pub);
  check("PDF rekap publik valid (%PDF)", pdf.subarray(0, 4).toString() === "%PDF");
  check("PDF rekap publik menyertakan logo", /\/Subtype\s*\/Image/.test(pdf.toString("latin1")));
  check("nama file publik memakai prefix rekap", E.exportFileName(pub, "pdf").startsWith("rekap-"));
  const adm = await E.buildExportData(1, "all");
  check("nama file panitia tetap prefix laporan", E.exportFileName(adm, "pdf").startsWith("laporan-"));
  const pc = await E.buildPublicExportData(ev1.slug, "collected");
  check("scope collected publik hanya terpenuhi", pc.rows.every((row) => row.status === "Terpenuhi"));
  const pp = await E.buildPublicExportData(ev1.slug, "pending");
  check("scope pending publik tanpa terpenuhi", pp.rows.every((row) => row.status !== "Terpenuhi"));
  check("slug tidak dikenal → null", (await E.buildPublicExportData("slug-tidak-ada-xyz", "all")) === null);

  await A.createEventAction(null, fd({ title: "Draft Rekap Uji", description: "x" }));
  const dev = (await Q.getAllEvents()).find((e) => e.title === "Draft Rekap Uji");
  check("kegiatan draft dibuat", !!dev && dev.status === "draft");
  check("rekap kegiatan draft ditolak (tidak bocor)", (await E.buildPublicExportData(dev.slug, "all")) === null);
  await A.deleteEventAction(dev.id);

  const RL = await import("../src/lib/spam.ts");
  const lim1 = await RL.checkPublicDownload("uji-rekap-pdf", 2);
  const lim2 = await RL.checkPublicDownload("uji-rekap-pdf", 2);
  const blocked = await RL.checkPublicDownload("uji-rekap-pdf", 2);
  check("rate limit unduhan mengizinkan tepat dua pemanggilan", lim1.ok === true && lim2.ok === true);
  check("rate limit unduhan memblokir setelah batas", blocked.ok === false);
  const pushTestBurst = await Promise.all(
    Array.from({ length: 11 }, () => RL.checkPublicDownload("uji-push-test-limit", 10)),
  );
  check("uji push mengizinkan 10 percobaan per jam per IP", pushTestBurst.filter((result) => result.ok).length === 10);

  const concurrent = await Promise.all(
    Array.from({ length: 12 }, () => RL.checkPublicDownload("uji-rekap-pdf-race", 2)),
  );
  check("rate limit atomik: hanya dua request serentak lolos", concurrent.filter((result) => result.ok).length === 2);

  globalThis.__requestHeaders = new Headers({
    "cf-connecting-ip": "203.0.113.4",
    "x-real-ip": "10.0.0.1",
    "x-forwarded-for": "198.51.100.9, 203.0.113.6",
  });
  const cfIp = await RL.checkPublicDownload("uji-ip-cloudflare", 2);
  globalThis.__requestHeaders = new Headers({ "x-forwarded-for": "198.51.100.9, 203.0.113.6" });
  const proxyIp = await RL.checkPublicDownload("uji-ip-proxy", 2);
  delete globalThis.__requestHeaders;
  check("rate limit mengutamakan IP asli Cloudflare", cfIp.ok && cfIp.key === "uji-ip-cloudflare:203.0.113.4");
  check("fallback X-Forwarded-For memakai hop tepercaya paling akhir", proxyIp.ok && proxyIp.key === "uji-ip-proxy:203.0.113.6");

  const fs = await import("node:fs");
  const limiter = fs.readFileSync("src/lib/spam.ts", "utf8");
  const migration = fs.readFileSync("supabase/migrations/20261206113007_audit_admin_atomic_rate_limit.sql", "utf8");
  check("Supabase rate limit memakai RPC atomik", limiter.includes('.rpc("consume_rate_limit"') && migration.includes("ON CONFLICT (key) DO UPDATE"));
  check("RPC rate limit hanya dapat dipanggil service_role", migration.includes("TO service_role") && migration.includes("FROM PUBLIC, anon, authenticated"));
}


console.log("== Fase 3: kategori, jam acara, countdown ==");
const ET = await import("../src/lib/event-time.ts");
r = await A.addItemAction(null, fd({ event_id: 1, name: "Juru Parkir Tambahan", target_label: "2 Orang", unit: "Orang", category: "tenaga" }));
check("tambah item kategori tenaga", r.ok === true);
{
  const it = (await Q.getItemsWithStatus(1)).find((i) => i.name === "Juru Parkir Tambahan");
  check("kind mengikuti kategori tenaga", it.kind === "tenaga" && it.category === "tenaga");
}
r = await A.addItemAction(null, fd({ event_id: 1, name: "Teh Celup", target_label: "5 Dus", unit: "Dus", category: "sembako" }));
check("tambah item kategori sembako", r.ok === true);
{
  const it = (await Q.getItemsWithStatus(1)).find((i) => i.name === "Teh Celup");
  check("kind barang untuk sembako", it.kind === "barang" && it.category === "sembako");
}
r = await A.createEventAction(null, fd({ title: "Uji Jam Acara", description: "x", event_date: "2026-12-23", event_time: "19:00", location: "Masjid" }));
check("buat acara dengan jam", r.ok === true);
{
  const ev = (await Q.getAllEvents()).find((e) => e.title === "Uji Jam Acara");
  check("event_time tersimpan 19:00", ev.event_time === "19:00");
  const starts = ET.eventStartsAt(ev);
  check("eventStartsAt WIB", starts.toISOString() === "2026-12-23T12:00:00.000Z");
  const remind = ET.reminderAt(starts);
  check("pengingat 4 jam sebelum (15:00 WIB)", remind.toISOString() === "2026-12-23T08:00:00.000Z");
  const c = ET.countdownParts(starts, new Date("2026-12-23T07:00:00.000Z"));
  check("countdown 5 jam", c.hours === 5 && c.days === 0 && c.past === false);
  check("formatEventTime", ET.formatEventTime("19:00") === "19.00 WIB");
  const thanksMidnight = ET.eventThanksAt({ event_date: "2026-12-23", end_date: "2026-12-23" });
  check("ucapan tanggal 23 dijadwalkan 24 Des pukul 00.00 WIB", thanksMidnight.toISOString() === "2026-12-23T17:00:00.000Z");
  const multiDayThanks = ET.eventThanksAt({ event_date: "2026-12-22", end_date: "2026-12-23" });
  check("acara multi-hari memakai tanggal akhir", multiDayThanks.toISOString() === "2026-12-23T17:00:00.000Z");
  check("tanpa tanggal akhir memakai tanggal mulai", ET.eventThanksAt({ event_date: "2026-12-23", end_date: null }).toISOString() === "2026-12-23T17:00:00.000Z");
  check("tanggal akhir rusak tidak menjadwalkan ucapan", ET.eventThanksAt({ event_date: "2026-12-23", end_date: "2026-02-30" }) === null);
  const activeProjectThanks = ET.eventThanksAt({ event_type: "pembangunan", status: "active", event_date: "2026-12-10", end_date: "2026-12-23", completed_at: null });
  check("proyek pembangunan aktif belum menjadwalkan ucapan", activeProjectThanks === null);
  const completedProjectThanks = ET.eventThanksAt({ event_type: "pembangunan", status: "completed", event_date: "2026-12-10", end_date: "2026-12-23", completed_at: "2026-12-26 17:05:00" });
  check("jadwal ucapan pembangunan mengikuti konfirmasi selesai WIB, bukan tanggal perkiraan", completedProjectThanks?.toISOString() === "2026-12-27T17:00:00.000Z");
  r = await A.updateEventAction(null, fd({ id: ev.id, title: "Uji Jam Acara", description: "x", event_date: "2026-12-23", event_time: "20:30", location: "Masjid" }));
  check("ubah jam acara", r.ok === true && (await Q.getEventById(ev.id)).event_time === "20:30");
}

console.log("== Gotong Royong: target pemenuhan H-2 (sebelum acara) ==");
{
  check("FULFILLMENT_LEAD_DAYS = 2", ET.FULFILLMENT_LEAD_DAYS === 2);
  check("label target = H-2", ET.FULFILLMENT_DEADLINE_LABEL === "H-2");
  const dl = ET.fulfillmentDeadline("2026-12-23");
  // H-2 tetap berlaku sepanjang 21 Desember: 23:59:59.999 WIB = 16:59:59.999 UTC.
  check("H-2 dari 23 Des = akhir 21 Des WIB", dl.toISOString() === "2026-12-21T16:59:59.999Z");
  check("formatDeadlineWIB 21 Desember 2026", ET.formatDeadlineWIB(dl) === "21 Desember 2026");
  check("target selalu SEBELUM tanggal acara", dl.getTime() < new Date("2026-12-23T00:00:00+07:00").getTime());
  const screenshotTime = new Date("2026-12-06T11:41:00.000Z");
  const bannerCountdown = ET.countdownParts(dl, screenshotTime);
  check("countdown banner menuju akhir H-2 (15 hari 5 jam 18 menit)", bannerCountdown.days === 15 && bannerCountdown.hours === 5 && bannerCountdown.minutes === 18);
  const eventStart = ET.eventStartsAt({ event_date: "2026-12-23", event_time: "19:30" });
  const eventCountdown = ET.countdownParts(eventStart, screenshotTime);
  check("countdown acara tetap menuju tanggal dan jam mulai (17 hari 49 menit)", eventCountdown.days === 17 && eventCountdown.hours === 0 && eventCountdown.minutes === 49);
  const fs = await import("node:fs");
  const lelangLive = fs.readFileSync("src/components/lelang-live.tsx", "utf8");
  const eventCountdownComponent = fs.readFileSync("src/components/event-countdown.tsx", "utf8");
  const eventPage = fs.readFileSync("src/app/kegiatan/[slug]/page.tsx", "utf8");
  check("banner lelang memakai timestamp H-2", lelangLive.includes("new Date(deadlineAt)") && lelangLive.includes("countdownParts(target, new Date(now))"));
  check("banner lelang menyebut target, bukan waktu berakhir", lelangLive.includes("Target pemenuhan (H-2) dalam") && !lelangLive.includes("Berakhir dalam"));
  check("banner menjelaskan batas penyerahan saat acara dimulai", lelangLive.includes("Batas akhir penyerahan: saat acara dimulai"));
  check("countdown acara tetap memakai startsAt", eventCountdownComponent.includes("new Date(startsAt)") && eventCountdownComponent.includes("countdownParts(target, new Date(now))"));
  check("event countdown mendapat tanggal dan jam mulai WIB", eventPage.includes("EventCountdown startsAt={starts.toISOString()}") && eventPage.includes("eventStartLabel={starts ? formatWIBDateTime(starts) : \"\"}"));
  check("lelang aktif tidak ditutup otomatis oleh hitungan target", eventPage.includes('const isActive = event.status === "active"') && eventPage.includes("{isActive && ("));
  check("deadline null bila tanggal kosong", ET.fulfillmentDeadline(null) === null && ET.fulfillmentDeadline("") === null);
  check("deadline null bila tanggal rusak", ET.fulfillmentDeadline("bukan-tanggal") === null);
  const dl2 = ET.fulfillmentDeadline("2027-01-01");
  check("H-2 lintas tahun = 30 Desember 2026", ET.formatDeadlineWIB(dl2) === "30 Desember 2026");
  check("tanggal dengan jam tetap dipakai harinya saja", ET.formatDeadlineWIB(ET.fulfillmentDeadline("2026-12-23T19:30:00")) === "21 Desember 2026");

  // Batas keras = tanggal dan jam mulai acara; bila jam kosong, eventStartsAt memakai 00:00 WIB.
  const cut = ET.fulfillmentCutoff("2026-12-23", "19:30");
  check("batas keras mengikuti jam mulai 19:30 WIB", cut.toISOString() === "2026-12-23T12:30:00.000Z");
  const cutNoTime = ET.fulfillmentCutoff("2026-12-23");
  check("batas keras mempertahankan fallback 00:00 WIB", cutNoTime.toISOString() === "2026-12-22T17:00:00.000Z");
  check("batas keras null bila tanggal kosong", ET.fulfillmentCutoff(null) === null);

  // Fase: target H-2 berakhir setelah hari H-2, lalu cutoff persis saat acara dimulai.
  const jam = (s) => new Date(s + "+07:00");
  check("sebelum target = tepat-waktu", ET.deadlinePhase("2026-12-23", "19:30", jam("2026-12-20T10:00:00")) === "tepat-waktu");
  check("akhir H-2 masih tepat-waktu", ET.deadlinePhase("2026-12-23", "19:30", jam("2026-12-21T23:59:59.999")) === "tepat-waktu");
  check("setelah akhir H-2 = lewat-target", ET.deadlinePhase("2026-12-23", "19:30", jam("2026-12-22T00:00:00")) === "lewat-target");
  check("hari acara sebelum mulai = hari-acara", ET.deadlinePhase("2026-12-23", "19:30", jam("2026-12-23T08:00:00")) === "hari-acara");
  check("tepat saat mulai acara = lewat-batas", ET.deadlinePhase("2026-12-23", "19:30", jam("2026-12-23T19:30:00")) === "lewat-batas");
  check("sesudah jam acara pada hari yang sama = lewat-batas", ET.deadlinePhase("2026-12-23", "19:30", jam("2026-12-23T20:00:00")) === "lewat-batas");
  check("hari setelah acara = lewat-acara", ET.deadlinePhase("2026-12-23", "19:30", jam("2026-12-24T01:00:00")) === "lewat-acara");
  check("API fase lama dengan Date sebagai argumen kedua tetap didukung", ET.deadlinePhase("2026-12-23", jam("2026-12-22T10:00:00")) === "lewat-target");
  check("jam kosong mengikuti cutoff 00:00 WIB", ET.deadlinePhase("2026-12-23", null, jam("2026-12-23T00:00:00")) === "lewat-batas");
  check("fase null bila tanggal kosong", ET.deadlinePhase(null) === null);
}

console.log("== Fase 3: push, RSVP, pengingat ==");
const P = await import("../src/lib/push.ts");
const W = await import("../src/lib/webpush.ts");
const infaqPushPayload = P.buildInfaqDonationPayload();
check("payload push Infaq Dana bersifat umum dan menjaga nominal", infaqPushPayload.type === "info" && infaqPushPayload.url === "/infaq-dana" && infaqPushPayload.title.includes("Infaq Dana") && infaqPushPayload.body.includes("Jumlah infaq tetap dirahasiakan"));
check("payload push Infaq Dana tidak memuat identitas atau nominal donor", !("eventId" in infaqPushPayload) && !/donor_name|public_name|amount|Rp\d/i.test(JSON.stringify(infaqPushPayload)));
check("push Infaq Dana hanya chime, tidak voice setiap penerimaan", !infaqPushPayload.voiceId);
const vapid1 = await P.getVapidKeys();
const vapid2 = await P.getVapidKeys();
check("kunci VAPID dibuat & stabil", vapid1.publicKey.length > 40 && vapid1.publicKey === vapid2.publicKey);
const cron1 = await P.getCronSecret();
const cron2 = await P.getCronSecret();
check("cron secret stabil", cron1.length >= 32 && cron1 === cron2);
const fakeSub = { endpoint: "https://push.example.com/sub-1", keys: { p256dh: "BPx" + "A".repeat(80), auth: "AUTH1234567890ab" } };
await P.saveSubscription(fakeSub, "Ikhwan Uji");
check("langganan tersimpan", (await P.listSubscriptions()).some((s) => s.endpoint === fakeSub.endpoint));
await P.saveSubscription(fakeSub, "Nama Baru");
check("langganan upsert (tidak ganda)", (await P.listSubscriptions()).filter((s) => s.endpoint === fakeSub.endpoint).length === 1);
await P.recordRsvp({ eventId: 1, endpoint: fakeSub.endpoint, nickname: "Ikhwan Uji", answer: "hadir" });
await P.recordRsvp({ eventId: 1, endpoint: fakeSub.endpoint, nickname: "Ikhwan Uji", answer: "tidak" });
{
  const sum = await P.getRsvpSummary(1);
  check("RSVP upsert jawaban terakhir", sum.tidak === 1 && sum.hadir === 0);
  check("RSVP recent ada", sum.recent.length === 1 && sum.recent[0].nickname === "Ikhwan Uji");
}
await P.recordRsvp({ eventId: 1, nickname: "Akhwat Uji", answer: "hadir" });
check("RSVP manual tanpa endpoint", (await P.getRsvpSummary(1)).hadir === 1);
check("getRsvpAnswer perangkat (endpoint)", (await P.getRsvpAnswer(1, fakeSub.endpoint, "Ikhwan Uji")) === "tidak");
check("getRsvpAnswer manual (nickname)", (await P.getRsvpAnswer(1, "", "Akhwat Uji")) === "hadir");
check("getRsvpAnswer belum konfirmasi = null", (await P.getRsvpAnswer(1, "https://push.example.com/belum", "Baru")) === null);
check("rsvpKey konsisten endpoint vs manual", P.rsvpKey(fakeSub.endpoint, "X") === fakeSub.endpoint && P.rsvpKey("", "Akhwat Uji") === "manual:akhwat uji");
await P.removeSubscription(fakeSub.endpoint);
check("langganan dihapus", !(await P.listSubscriptions()).some((s) => s.endpoint === fakeSub.endpoint));
{
  const due = await P.sendDueReminders(new Date("2026-12-23T08:30:00.000Z"));
  check("sendDueReminders berjalan tanpa error", typeof due.sent === "number" && typeof due.checked === "number");
}
const N = await import("../src/lib/notifications.ts");
{
  const list = await N.getMemberNotifications();
  check("notifikasi anggota ada", list.length >= 2);
  check("notifikasi punya judul+desc+waktu", list.every((n) => n.title && n.desc && n.timeLabel));
  check("badge jumlah nyata", (await N.getMemberNotifCount()) >= 1);
}

console.log("== Fase 3: enkripsi Web Push (RFC 8291) ==");
{
  const clientKp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const clientPub = new Uint8Array(await crypto.subtle.exportKey("raw", clientKp.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const sub = { endpoint: "https://push.example.com/x", keys: { p256dh: W.bytesToB64url(clientPub), auth: W.bytesToB64url(auth) } };
  const payload = JSON.stringify({ title: "Uji", body: "Hadir?", eventId: 1 });
  const body = await W.encryptPayload(sub, payload);
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const serverPub = body.slice(21, 21 + idlen);
  const ciphertext = body.slice(21 + idlen);
  const serverKey = await crypto.subtle.importKey("raw", serverPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: serverKey }, clientKp.privateKey, 256));
  const enc2 = new TextEncoder();
  const concat2 = (...ps) => { const n = ps.reduce((a, p) => a + p.length, 0); const o = new Uint8Array(n); let k = 0; for (const p of ps) { o.set(p, k); k += p.length; } return o; };
  const hkdf2 = async (s, ikm, info, len) => { const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]); return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: s, info }, k, len * 8)); };
  const ikm = await hkdf2(auth, shared, concat2(enc2.encode("WebPush: info\0"), clientPub, serverPub), 32);
  const cek = await hkdf2(salt, ikm, enc2.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf2(salt, ikm, enc2.encode("Content-Encoding: nonce\0"), 12);
  const aes = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["decrypt"]);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, aes, ciphertext));
  const text = new TextDecoder().decode(plain.slice(0, -1));
  check("payload terenkripsi bisa didekripsi klien", text === payload && plain[plain.length - 1] === 2);
  const keys = await W.generateVapidKeys();
  check("VAPID public key 65 byte", W.b64urlToBytes(keys.publicKey).length === 65);
}


console.log("== Fase 4: usulan item baru (proposal) ==");
const SL = await import("../src/lib/status-log.ts");
// Pastikan event 1 aktif kembali (uji sebelumnya mungkin mengarsipkan).
await A.setEventStatusAction(1, "active");
r = await A.submitProposalAction(null, fd({ event_id: 1, name: "", nickname: "Pengusul" }));
check("usulan tanpa nama ditolak", r.ok === false);
r = await A.submitProposalAction(null, fd({ event_id: 1, name: "Terpal", nickname: "" }));
check("usulan tanpa nama panggilan ditolak", r.ok === false);
r = await A.submitProposalAction(null, fd({ event_id: 1, name: "Terpal Bambu", qty: 4, unit: "Lembar", category: "barang", nickname: "Ikhwan Pengusul", contact: "081234500001", note: "Untuk alas duduk" }));
check("usulan valid berhasil", r.ok === true);
check("kode usulan prefix CGU-", /^CGU-/.test(r.code || ""));
const propCode = r.code;
{
  const prop = await Q.getProposalByCode(propCode);
  check("usulan tercatat pending", prop.status === "pending");
  check("usulan punya kegiatan & tanggal", Boolean(prop.event_title) && Boolean(prop.created_at));
  const logs = await SL.getStatusLogs("proposal", prop.id);
  check("usulan punya riwayat status", logs.length === 1 && logs[0].status === "pending");
}
// honeypot terisi → ditolak
r = await A.submitProposalAction(null, fd({ event_id: 1, name: "Bot Item", nickname: "Bot", company: "http://spam.example" }));
check("honeypot terisi ditolak", r.ok === false && /otomatis/.test(r.error));
// jebakan waktu: terlalu instan
{
  const f = new FormData();
  f.set("company", ""); f.set("_ts", String(Date.now()));
  f.set("event_id", "1"); f.set("name", "Instan"); f.set("nickname", "Cepat");
  r = await A.submitProposalAction(null, f);
  check("submit terlalu cepat ditolak", r.ok === false && /cepat/.test(r.error));
}
// ubah usulan oleh panitia
{
  const prop = await Q.getProposalByCode(propCode);
  r = await A.updateProposalAction(null, fd({ id: prop.id, name: "Terpal Bambu Tebal", qty_label: "4 Lembar", unit: "Lembar", category: "barang", note: "Diperbarui" }));
  check("panitia bisa mengubah usulan", r.ok === true);
  check("nama usulan berubah", (await Q.getProposalByCode(propCode)).name === "Terpal Bambu Tebal");
}
// setujui → jadi item resmi
{
  const prop = await Q.getProposalByCode(propCode);
  const before = (await Q.getItemsWithStatus(1)).length;
  r = await A.decideProposalAction(null, fd({ id: prop.id, decision: "approved", note: "Silakan, bermanfaat" }));
  check("setujui usulan berhasil", r.ok === true);
  const after = await Q.getItemsWithStatus(1);
  check("usulan disetujui jadi item resmi", after.length === before + 1 && after.some((i) => i.name === "Terpal Bambu Tebal"));
  const prop2 = await Q.getProposalByCode(propCode);
  check("status usulan approved + link item", prop2.status === "approved" && prop2.approved_item_id != null);
  check("riwayat usulan bertambah", (await SL.getStatusLogs("proposal", prop.id)).length >= 2);
  // tidak bisa diputuskan dua kali
  r = await A.decideProposalAction(null, fd({ id: prop.id, decision: "rejected" }));
  check("usulan sudah diputuskan tidak bisa diubah lagi", r.ok === false);
}
// tolak usulan lain
r = await A.submitProposalAction(null, fd({ event_id: 1, name: "Barang Tidak Perlu", nickname: "Pengusul 2", contact: "081234500002" }));
{
  const prop = await Q.getProposalByCode(r.code);
  const rej = await A.decideProposalAction(null, fd({ id: prop.id, decision: "rejected", note: "Belum dibutuhkan" }));
  check("tolak usulan berhasil", rej.ok === true && (await Q.getProposalByCode(r.code)).status === "rejected");
}
// guard: usulan tanpa login tidak bisa diputuskan
{
  jar.clear();
  const prop = await Q.getProposalByCode(propCode);
  r = await A.decideProposalAction(null, fd({ id: prop.id, decision: "approved" }));
  check("putuskan usulan tanpa login ditolak", r.ok === false);
  try { await A.loginAction(null, fd({ password: "cigatas-berbagi" })); } catch {}
}
// rate limit: batas dilonggarkan 8 → 20 per jam agar satu orang bisa bantu banyak item.
{
  let okCount = 0;
  let blocked = false;
  for (let i = 0; i < 24; i++) {
    const rr = await A.submitProposalAction(null, fd({ event_id: 1, name: "Spam " + i, nickname: "Spammer", contact: "089999999999" }));
    if (rr.ok) okCount++;
    else if (/jam/.test(rr.error || "")) { blocked = true; break; }
  }
  check("rate limit memblokir spam", blocked);
  check("batas 20 per jam (bukan 8)", okCount === 20);
}

console.log("== Multi-item: satu orang ikut lelang banyak kebutuhan ==");
{
  const openItems = (await Q.getItemsWithStatus(1)).filter((i) => i.is_open && i.kind === "barang").slice(0, 6);
  const waMulti = "081277788899";
  const codesMulti = [];
  for (const it of openItems) {
    const rr = await A.submitHelpAction(null, fd({ item_id: it.id, nickname: "Ikhwan Multi", qty: 1, unit: it.unit || "Kg", contact: waMulti }));
    check(`ikut item "${it.name}" berhasil`, rr.ok === true);
    if (rr.ok) codesMulti.push(rr.code);
  }
  check("satu orang punya banyak resi berbeda", new Set(codesMulti).size === openItems.length && openItems.length >= 3);
  const first = await Q.getSubmissionByCode(codesMulti[0]);
  const last = await Q.getSubmissionByCode(codesMulti[codesMulti.length - 1]);
  check("resi berbeda menunjuk item berbeda", first.item_id !== last.item_id);
  check("semua resi memakai nama orang yang sama", first.nickname === last.nickname && first.nickname === "Ikhwan Multi");
  check("resi tersimpan permanen di tabel submissions", !!getDb().prepare("SELECT track_code FROM submissions WHERE track_code=?").get(codesMulti[0]));
}

console.log("== Barang & Patungan: validasi koordinator dan jumlah ==");
{
  const itemsB = await Q.getItemsWithStatus(1);
  const itA = itemsB[0];
  const itB = itemsB.find((i) => i.id !== itA.id);
  const fA = await Q.getFulfillments(itA.id);
  const fB = await Q.getFulfillments(itB.id);
  if (fA.length && fB.length) {
    const pjBefore = fA.filter((f) => f.is_pic === 1).map((f) => f.id);
    // Regresi: dulu setPic lintas item menghapus PJ lama lalu lapor sukses.
    const rr = await A.setPicAction(itA.id, fB[0].id);
    check("setPic lintas item ditolak", rr.ok === false);
    const after = await Q.getFulfillments(itA.id);
    check("koordinator lama TIDAK terhapus", after.filter((f) => f.is_pic === 1).map((f) => f.id).join(",") === pjBefore.join(","));
    const rr2 = await A.setPicAction(itA.id, 999999);
    check("setPic id tak ada ditolak", rr2.ok === false);
    const rr3 = await A.setPicAction(itA.id, fA[0].id);
    check("setPic sah berhasil & menyebut nama", rr3.ok === true && /PJ \(Penanggung Jawab\)/.test(rr3.message));
    const after3 = await Q.getFulfillments(itA.id);
    check("hanya satu koordinator per item", after3.filter((f) => f.is_pic === 1).length === 1);
  }
  const rr4 = await A.addFulfillmentAction(null, fd({ item_id: itA.id, person_name: "Nol Uji", qty: 0 }));
  check("jumlah 0 tanpa label ditolak", rr4.ok === false);
  const rr4b = await A.addFulfillmentAction(null, fd({ item_id: itA.id, person_name: "Nol Berlabel Uji", qty: 0, qty_label: "2 karung" }));
  check("jumlah 0 dengan label ditolak agar tidak tampak seperti penyerahan tanpa angka", rr4b.ok === false);
  const rr4c = await A.addFulfillmentAction(null, fd({ item_id: itA.id, person_name: "Label Nol Uji", qty_label: "0 Kg" }));
  check("label tanpa angka yang menyatakan nol ditolak", rr4c.ok === false);
  const rr5 = await A.addFulfillmentAction(null, fd({ item_id: itA.id, person_name: "Label Uji", qty_label: "2 karung" }));
  check("label tanpa angka diterima", rr5.ok === true);
  const rr6 = await A.addFulfillmentAction(null, fd({ item_id: itA.id, person_name: "Ribuan Uji", qty: "1.000" }));
  check("jumlah 1.000 terbaca 1000", rr6.ok === true);
  const fuls6 = await Q.getFulfillments(itA.id);
  check("qty tersimpan 1000 bukan 1", fuls6.find((f) => f.person_name === "Ribuan Uji")?.qty === 1000);
}

console.log("== Resi perangkat: simpan, baca, hapus ==");
{
  const R = await import("../src/lib/receipts.ts");
  const store = new Map();
  globalThis.window = { localStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  } };
  check("awal kosong", R.loadReceipts().length === 0);
  R.saveReceipt({ code: "CGT-AAA111", kind: "infaq", itemName: "Beras" });
  R.saveReceipt({ code: "CGU-BBB222", kind: "usulan", itemName: "Tenda" });
  const l1 = R.loadReceipts();
  check("dua resi tersimpan", l1.length === 2);
  check("jenis usulan dikenali", l1.find((x) => x.code === "CGU-BBB222").kind === "usulan");
  R.saveReceipt({ code: "CGT-AAA111", kind: "infaq", itemName: "Beras" });
  check("kode sama tidak dobel", R.loadReceipts().length === 2);
  R.removeReceipt("CGT-AAA111");
  check("hapus satu resi", R.loadReceipts().length === 1 && R.loadReceipts()[0].code === "CGU-BBB222");
  R.clearReceipts();
  check("bersihkan semua", R.loadReceipts().length === 0);
  store.set(R.RECEIPTS_KEY, "{bukan json");
  check("data rusak tidak membuat crash", R.loadReceipts().length === 0);
  delete globalThis.window;
}

console.log("== Fase 4: riwayat status pengajuan infaq ==");
{
  const openItem = (await Q.getItemsWithStatus(1)).find((i) => i.is_open) || (await Q.getItemsWithStatus(1))[0];
  const rr = await A.submitHelpAction(null, fd({ item_id: openItem.id, nickname: "Ikhwan Riwayat", qty: 2, unit: "Kg", contact: "081234500010" }));
  check("pengajuan infaq berhasil", rr.ok === true);
  const tracked = await Q.getSubmissionByCode(rr.code);
  const logs = await SL.getStatusLogs("submission", tracked.id);
  check("pengajuan infaq punya riwayat awal", logs.length >= 1 && logs[0].status === "pending");
  await A.decideSubmissionAction(tracked.id, "approved", "Disetujui");
  const logs2 = await SL.getStatusLogs("submission", tracked.id);
  check("riwayat bertambah setelah keputusan", logs2.length >= 2 && logs2.some((l) => l.status === "approved"));
}

console.log("== Fase 4: WhatsApp panitia & dashboard ==");
r = await A.setPanitiaWaAction(null, fd({ panitia_wa: "0812-3456-7890" }));
check("set WA panitia berhasil", r.ok === true);
check("WA panitia ternormalisasi 62", (await Q.getPanitiaWa()) === "6281234567890");
{
  const counts = await Q.getDashboardCounts();
  check("dashboard punya proposalsPending", typeof counts.proposalsPending === "number");
}

console.log("== Kelola Pengajuan: satu tombol & konsistensi alur ==");
{
  const FLOW = await import("../src/lib/submission-flow.ts");
  // Transisi sah
  check("advance pending→approved", FLOW.resolveTransition("pending", "advance").to === "approved");
  check("advance approved→done", FLOW.resolveTransition("approved", "advance").to === "done");
  check("advance needs_confirmation→approved", FLOW.resolveTransition("needs_confirmation", "advance").to === "approved");
  check("advance rejected→approved", FLOW.resolveTransition("rejected", "advance").to === "approved");
  check("advance done→null (selesai)", FLOW.resolveTransition("done", "advance").error);
  // Transisi tidak sah (jangan asal-asalan)
  check("receive dari pending ditolak", FLOW.resolveTransition("pending", "receive").error);
  check("receive dari rejected ditolak", FLOW.resolveTransition("rejected", "receive").error);
  check("reject pengajuan done ditolak", FLOW.resolveTransition("done", "reject").error);
  check("approve pengajuan done ditolak", FLOW.resolveTransition("done", "approve").error);
  check("undo_receive hanya dari done/approved", FLOW.resolveTransition("pending", "undo_receive").error);
  check("label utama pending = Setujui", FLOW.primaryActionLabel("pending") === "Setujui Pengajuan");
  check("label utama approved = Tandai Diterima", FLOW.primaryActionLabel("approved") === "Tandai Diterima Fisik");
  check("label utama done = null", FLOW.primaryActionLabel("done") === null);

  // End-to-end via server action (SQLite)
  const item = (await Q.getItemsWithStatus(1)).find((i) => i.is_open) || (await Q.getItemsWithStatus(1))[0];
  const rr = await A.submitHelpAction(null, fd({ item_id: item.id, nickname: "Uji Satu Tombol", qty: 3, unit: "Kg", contact: "081234500099" }));
  check("pengajuan uji dibuat", rr.ok === true);
  const t0 = await Q.getSubmissionByCode(rr.code);
  check("awal pending", t0.status === "pending");
  check("pending belum punya catatan pemenuhan", !(await Q.getFulfillments(item.id)).some((f) => f.submission_id === t0.id));
  const receivedBefore = (await Q.getItemsWithStatus(1)).find((i) => i.id === item.id).received_qty;

  // Tidak boleh langsung diterima dari pending
  const badReceive = await A.decideSubmissionAction(t0.id, "done", "lompat");
  check("server menolak pending→done langsung", badReceive.ok === false);
  check("status tetap pending setelah aksi tak sah", (await Q.getSubmissionByCode(rr.code)).status === "pending");

  // Satu tombol: pending → approved (belum diterima)
  const a1 = await A.advanceSubmissionAction(t0.id, "catat kesediaan");
  check("advance ke approved berhasil", a1.ok === true && a1.status === "approved");
  const t1 = await Q.getSubmissionByCode(rr.code);
  check("status approved di tempat", t1.status === "approved");
  const f1 = (await Q.getFulfillments(item.id)).find((f) => f.submission_id === t0.id);
  check("approved membuat tepat satu catatan pemenuhan", Boolean(f1) && f1.received === 0);
  const itemAfterApprove = (await Q.getItemsWithStatus(1)).find((i) => i.id === item.id);
  check("approved TIDAK menambah jumlah diterima", itemAfterApprove.received_qty === receivedBefore);

  // Tidak boleh menolak/mengubah yang sudah diterima nanti; tapi approved masih bisa ditolak
  const rej = await A.decideSubmissionAction(t0.id, "rejected", "batal");
  check("approved bisa ditolak", rej.ok === true && rej.status === "rejected");
  check("rejected menghapus catatan pemenuhan belum diterima", !(await Q.getFulfillments(item.id)).some((f) => f.submission_id === t0.id));
  const a2 = await A.advanceSubmissionAction(t0.id);
  check("advance rejected→approved", a2.ok === true && a2.status === "approved");

  // Satu tombol: approved → done (diterima fisik)
  const a3 = await A.advanceSubmissionAction(t0.id);
  check("advance ke done berhasil", a3.ok === true && a3.status === "done");
  const t2 = await Q.getSubmissionByCode(rr.code);
  check("status done di tempat", t2.status === "done");
  const f2 = (await Q.getFulfillments(item.id)).find((f) => f.submission_id === t0.id);
  check("done = diterima fisik + tanggal", f2 && f2.received === 1 && f2.received_at);
  check("getSubmissions membawa received_at", (await Q.getSubmissions(1, "done")).find((s) => s.id === t0.id)?.received_at);

  // done tidak boleh ditolak / disetujui ulang tanpa batalkan terima
  check("server menolak reject pada done", (await A.decideSubmissionAction(t0.id, "rejected", "")).ok === false);
  check("server menolak approve pada done", (await A.decideSubmissionAction(t0.id, "approved", "")).ok === false);
  check("advance pada done ditolak (sudah selesai)", (await A.advanceSubmissionAction(t0.id)).ok === false);
  check("status tetap done setelah aksi tak sah", (await Q.getSubmissionByCode(rr.code)).status === "done");

  // Batalkan diterima → approved (belum diterima)
  const undo = await A.undoReceiveSubmissionAction(t0.id);
  check("batalkan diterima berhasil", undo.ok === true && undo.status === "approved");
  const f3 = (await Q.getFulfillments(item.id)).find((f) => f.submission_id === t0.id);
  check("setelah batal: catatan tetap ada, belum diterima", f3 && f3.received === 0 && !f3.received_at);
  check("status kembali approved", (await Q.getSubmissionByCode(rr.code)).status === "approved");

  // Hapus catatan pemenuhan → pengajuan kembali menunggu (konsisten)
  const del = await A.deleteFulfillmentAction(f3.id);
  check("hapus catatan pemenuhan berhasil", del.ok === true);
  check("pengajuan kembali pending setelah catatan dihapus", (await Q.getSubmissionByCode(rr.code)).status === "pending");
  check("catatan pemenuhan terhapus", !(await Q.getFulfillments(item.id)).some((f) => f.submission_id === t0.id));

  // Invarian: tidak ada duplikat catatan pemenuhan per pengajuan (indeks unik)
  const allFul = await Q.getFulfillments(item.id);
  const bySub = allFul.filter((f) => f.submission_id != null).map((f) => f.submission_id);
  check("tidak ada duplikat submission_id pada pemenuhan", new Set(bySub).size === bySub.length);

  // Riwayat status tercatat untuk transisi
  const logs = await SL.getStatusLogs("submission", t0.id);
  check("riwayat memuat approved & done", logs.some((l) => l.status === "approved") && logs.some((l) => l.status === "done"));

  // Jalur needs_confirmation → approved (satu tombol)
  const rr2 = await A.submitHelpAction(null, fd({ item_id: item.id, nickname: "Uji Konfirmasi", qty: 1, contact: "081234500098" }));
  const t3 = await Q.getSubmissionByCode(rr2.code);
  const nc = await A.decideSubmissionAction(t3.id, "needs_confirmation", "cek dulu");
  check("tandai perlu konfirmasi", nc.ok === true && nc.status === "needs_confirmation");
  check("needs_confirmation belum punya pemenuhan", !(await Q.getFulfillments(item.id)).some((f) => f.submission_id === t3.id));
  const a4 = await A.advanceSubmissionAction(t3.id);
  check("advance needs_confirmation→approved", a4.ok === true && a4.status === "approved");
  check("approved dari konfirmasi punya pemenuhan belum diterima", (await Q.getFulfillments(item.id)).find((f) => f.submission_id === t3.id)?.received === 0);
}

console.log("== Papan lelang: urutan & ikon ==");
const { auctionSort, summarizeAuction, isCommittedFull, itemPercents } = await import("../src/lib/item-status.ts");
const { itemIconKey } = await import("../src/lib/item-icon.ts");
const mk = (id, pic, status, sort_order) => ({ id, pic_name: pic, status, sort_order });
const ordered = auctionSort([
  mk(1, "Budi", "process", 1),
  mk(2, "", "open", 5),
  mk(3, "", "process", 2),
  mk(4, "Siti", "fulfilled", 0),
  mk(5, "", "fulfilled", 9),
]);
check("tanpa koordinator tampil paling atas", ordered[0].pic_name === "" && ordered[1].pic_name === "" && ordered[2].pic_name === "");
check("tanpa koordinator: terbuka sebelum proses", ordered[0].id === 2 && ordered[1].id === 3);
check("terpenuhi tanpa koordinator tetap di atas berkoordinator", ordered[2].id === 5);
check("berkoordinator: proses sebelum terpenuhi", ordered[3].id === 1 && ordered[4].id === 4);
check("ikon beras = wheat", itemIconKey("Beras", "sembako").key === "wheat");
check("ikon kopi = coffee", itemIconKey("Kopi", "sembako").key === "coffee");
check("ikon air mineral = glassWater", itemIconKey("Air Mineral", "sembako").key === "glassWater");
check("ikon sendok plastik = utensils", itemIconKey("Sendok Plastik", "barang").key === "utensils");
check("ikon mangkok styrofoam = soup", itemIconKey("Mangkok Styrofoam", "barang").key === "soup");
check("ikon daging ayam = drumstick", itemIconKey("Daging Ayam", "sembako").key === "drumstick");
check("ikon gas = flame", itemIconKey("Gas", "barang").key === "flame");
check("ikon rokok = cigarette", itemIconKey("Rokok", "barang").key === "cigarette");
check("ikon tenda / panggung = tent", itemIconKey("Tenda / Panggung", "barang").key === "tent");
check("ikon team parkir = parkingCircle", itemIconKey("Team Parkir", "tenaga", "tenaga").key === "parkingCircle");
check("ikon bumbu dapur = chefHat", itemIconKey("Bumbu Dapur", "sembako").key === "chefHat");
check("ikon buah-buahan = apple", itemIconKey("Buah-buahan", "sembako").key === "apple");
check("ikon fallback sembako = shoppingBasket", itemIconKey("Barang Misterius", "sembako").key === "shoppingBasket");
check("ikon fallback tenaga = handHelping", itemIconKey("Bantuan Apa Saja", "tenaga", "tenaga").key === "handHelping");
// Ringkasan progres: komitmen penuh vs diterima fisik (janji ≠ diterima).
const sumItems = [
  { id: 1, status: "process", target_qty: 40, committed_qty: 40, received_qty: 0, donor_count: 2, donors: [{ name: "MANG ONI" }, { name: "H. HADIS" }] },
  { id: 2, status: "fulfilled", target_qty: 10, committed_qty: 10, received_qty: 10, donor_count: 1, donors: [{ name: "Julian" }] },
  { id: 3, status: "open", target_qty: 5, committed_qty: 0, received_qty: 0, donor_count: 0, donors: [] },
  // Orang yang sama membantu item lain, ditulis beda spasi/kapital.
  { id: 4, status: "process", target_qty: null, committed_qty: 0, received_qty: 0, donor_count: 1, donors: [{ name: " julian " }] },
];
const sum = summarizeAuction(sumItems);
check("summary total item", sum.total === 4);
check("summary komitmen penuh (40/40, 10/10, secukupnya ada donatur)", sum.committedFull === 3);
check("summary diterima fisik hanya yang received penuh", sum.fulfilled === 1);
// Dulu 4 (jumlah per item) padahal hanya 3 orang — Julian membantu dua kebutuhan.
check("summary donatur = orang unik, bukan jumlah kesediaan", sum.donors === 3);
check("summary kesediaan tetap dihitung per item", sum.commitments === 4);
check("donatur dinormalkan trim + huruf kecil", summarizeAuction([
  { ...sumItems[1], donors: [{ name: "ADE" }] },
  { ...sumItems[2], donors: [{ name: " ade " }] },
]).donors === 1);
check("summary needHelp = dibuka + proses", sum.needHelp === 3);
check("summary tanpa daftar donatur tidak crash", summarizeAuction([{ id: 9, status: "open", target_qty: 1, committed_qty: 0, donor_count: 0 }]).donors === 0);
check("isCommittedFull: komitmen=target walau belum diterima", isCommittedFull(sumItems[0]) === true);
check("isCommittedFull: secukupnya dengan donatur dianggap penuh", isCommittedFull(sumItems[3]) === true);
check("isCommittedFull: tanpa donatur belum penuh", isCommittedFull(sumItems[2]) === false);
// Target 0 dulu selalu dianggap komitmen penuh walau kosong.
check("isCommittedFull: target 0 tanpa donatur TIDAK penuh", isCommittedFull({ ...sumItems[2], target_qty: 0 }) === false);
check("itemPercents: target 0 tanpa donatur = 0%", itemPercents({ ...sumItems[2], target_qty: 0 }).committed === 0);

console.log("== Ketahanan error server action (anti-crash upload) ==");
const AE = await import("../src/lib/action-error.ts");
check("stale: Failed to find Server Action terdeteksi", AE.isStaleVersionError(new Error("Failed to find Server Action \"abc123\". This request might be an older or newer deployment.")) === true);
check("stale: ChunkLoadError terdeteksi", AE.isStaleVersionError(new Error("ChunkLoadError: Loading chunk 42 failed.")) === true);
check("stale: error jaringan biasa bukan stale", AE.isStaleVersionError(new TypeError("Failed to fetch")) === false);
check("pesan jaringan ramah", AE.actionErrorMessage(new TypeError("Failed to fetch")).includes("Koneksi internet"));
check("pesan file besar ramah", AE.actionErrorMessage(new Error("Body exceeded 413 entity too large")).includes("terlalu besar"));
check("pesan tak dikenal tetap ramah", AE.actionErrorMessage(new Error("weird")).includes("Gagal terhubung ke server"));
check("reportActionError tanpa window (node) tidak crash", typeof AE.reportActionError(new Error("Failed to find Server Action x")) === "string");

console.log("== Informasi & Narahubung: validasi nomor WhatsApp ==");
{
  const C = await import("../src/lib/contacts.ts");
  const all = [C.MAJELIS_PUSAT, ...C.PENGURUS_KORWIL, ...C.PENGHUBUNG_WILAYAH.flatMap((g) => g.contacts)];
  const expected = {
    "H. Aris Risnandi": "6281321772790",
    "Julian": "6282215668707",
    "Jono Sujono": "6285320199545",
    "Zainal Arifin": "6282321911113",
    "Ust. Asep Hidayat": "6282295184841",
    "Aep Saepuloh": "6282127526055",
    "Ust. Dedi / Adi": "6289602851888",
    "Enur & Pian": "6285322068937",
    "Ade Nurman": "6285220512080",
  };
  check("jumlah narahubung = 9", all.length === 9);
  const digits = [];
  for (const c of all) {
    const d = C.contactWaDigits(c.wa);
    check(`nomor ${c.name} benar (${d})`, d === expected[c.name]);
    check(`link WA ${c.name} benar`, C.contactWaLink(c.wa) === `https://wa.me/${expected[c.name]}?text=${encodeURIComponent(C.CONTACT_MESSAGE)}`);
    digits.push(d);
  }
  check("semua nomor unik (tidak tertukar)", new Set(digits).size === 9);
  check("3 wilayah terpisah berurutan", C.PENGHUBUNG_WILAYAH.map((g) => g.region).join(",") === "Ciamis,Garut,Tasik Cineam");
  check("pengurus 3 jabatan berurutan", C.PENGURUS_KORWIL.map((c) => c.role).join(",") === "Ketua,Bendahara,Sekretaris");
  check("validasi tolak nomor pendek", C.isValidWa("62812") === false && C.contactWaLink("0812") === "");
  check("validasi terima nomor benar", C.isValidWa("6281321772790") === true);
  check("pesan awal sopan", C.CONTACT_MESSAGE.startsWith("Assalamu'alaikum"));
  // Koreksi nomor Aep Saepuloh: dulu 628212752055 (kurang satu digit), kini 6282127526055.
  const aep = all.find((c) => c.name === "Aep Saepuloh");
  check("Aep Saepuloh = 6282127526055", C.contactWaDigits(aep.wa) === "6282127526055");
  check("nomor lama Aep tidak dipakai lagi", !all.some((c) => C.contactWaDigits(c.wa) === "628212752055"));
  check("semua nomor 12–14 digit", digits.every((d) => d.length >= 12 && d.length <= 14));
}

console.log("== Barang ringkas, Palu Kebaikan, dan resi donatur ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const goods = rd("src/components/panitia-goods.tsx");
  const page = rd("src/app/panitia/barang/page.tsx");
  const loader = rd("src/components/gavel-loader.tsx");
  const css = rd("src/app/globals.css");

  check("barang: cari + filter", goods.includes("setQuery") && goods.includes("setFilter"));
  check("barang: rincian lengkap bisa dibuka", goods.includes("setDetail") && goods.includes("Jumlah disetujui") && goods.includes("Tanggal penerimaan"));
  check("barang: tetap ada Terima/Batal/PJ/Hapus/WA/Tambah", ["toggleReceivedAction","setPicAction","deleteFulfillmentAction","waFollowUp","addFulfillmentAction"].every((t) => goods.includes(t)));
  check("barang: progres ganda emas/hijau", goods.includes("CommitBar"));
  check("barang: hint patungan bertahap", goods.includes("Penyerahan bertahap"));
  check("barang: tombol tidak bisa dobel klik", goods.includes("useAction") && goods.includes("isBusy"));
  check("barang: kueri massal bukan per item", page.includes("getFulfillmentsWithContactForEvent") && !page.includes("await getFulfillmentsWithContact(item.id)"));

  check("loader Palu Kebaikan ada", loader.includes('LOADER_NAME = "Palu Kebaikan"') && loader.includes("{LOADER_NAME}") && loader.includes("AnimatedGavel") && loader.includes("Zap"));
  check("nama loader satu sumber teks", loader.includes("export const LOADER_NAME"));
  check("loader dipakai halaman publik", rd("src/app/loading.tsx").includes("GavelLoader"));
  check("loader dipakai halaman panitia", rd("src/app/panitia/loading.tsx").includes("GavelLoader"));
  check("CSS animasi petir + gelombang", css.includes("cigatasIkhlasBolt") && css.includes("cigatasIkhlasRing") && css.includes(".animate-ikhlas-bolt"));

  check("resi: helper simpan/baca/hapus", rd("src/lib/receipts.ts").includes("RECEIPTS_KEY") && rd("src/lib/receipts.ts").includes("loadReceipts"));
  check("resi: disimpan saat infaq berhasil", rd("src/components/help-form.tsx").includes("saveReceipt"));
  check("resi: disimpan saat usulan berhasil", rd("src/components/proposal-form.tsx").includes("saveReceipt"));
  check("resi: daftar di halaman lacak", rd("src/app/lacak/page.tsx").includes("MyReceipts"));
  check("resi: kartu sukses memberi tahu tersimpan", rd("src/components/submission-success.tsx").includes("tersimpan otomatis"));
  check("multi-item: hint di form lelang", rd("src/components/help-form.tsx").includes("Bisa ikut beberapa item"));
  check("multi-item: batas 20 per jam", rd("src/lib/spam.ts").includes("MAX_PER_WINDOW = 20"));
}

console.log("== Label PJ: singkat, keterangan tersembunyi, tanpa kata Koordinator ==");
{
  const fs = await import("node:fs");
  const path = await import("node:path");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const pj = rd("src/components/pj-label.tsx");

  check("komponen PjLabel ada", pj.includes("export function PjLabel"));
  check("label ditulis PJ", pj.includes(">\n        PJ\n      </button>") || />\s*PJ\s*</.test(pj));
  check("keterangan Penanggung Jawab tersembunyi", pj.includes("(Penanggung Jawab)") && pj.includes("useState(false)"));
  check("keterangan muncul saat diketuk", pj.includes("setOpen((v) => !v)") && pj.includes("aria-expanded"));
  check("keterangan juga lewat title (desktop)", pj.includes('title="Penanggung Jawab"'));
  check("ada legenda untuk dokumen cetak", pj.includes('PJ_LEGEND = "PJ = Penanggung Jawab"'));

  // Semua tampilan yang dulu menulis "Koordinator" kini memakai PjLabel.
  const pakai = [
    "src/components/event-recap.tsx",
    "src/components/auction-card.tsx",
    "src/components/auction-board.tsx",
    "src/components/panitia-goods.tsx",
    "src/components/panitia-items.tsx",
    "src/components/panitia-surplus.tsx",
    "src/app/panitia/laporan/page.tsx",
  ];
  for (const f of pakai) check(`${path.basename(f)} memakai PjLabel`, rd(f).includes("PjLabel"));

  // Tidak boleh ada lagi kata "Koordinator" di seluruh src (kecuali catatan sejarah komponen).
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) walk(fp);
      else if (/\.(ts|tsx)$/.test(e.name)) files.push(fp);
    }
  };
  walk("src");
  const sisa = files.filter((f) => f !== "src/components/pj-label.tsx" && /koordinator/i.test(rd(f)));
  check("tidak ada kata Koordinator tersisa di src", sisa.length === 0);

  const ex = rd("src/lib/export.ts");
  check("XLSX header pakai PJ", ex.includes('"Tgl Terima", "PJ"'));
  check("PDF kolom pakai PJ", ex.includes('{ label: "PJ", w: pageW'));
  check("legenda menyebut PJ = Penanggung Jawab", ex.includes("PJ = Penanggung Jawab"));
  check("PDF mencetak legenda", ex.includes("paragraph(LEGEND"));
  check("XLSX punya legenda PJ", ex.includes('["Legenda", LEGEND]'));
  check("pesan aksi menyebut PJ", rd("src/lib/actions.ts").includes("ditetapkan sebagai PJ (Penanggung Jawab)"));
  check("pesan aksi Supabase menyebut PJ", rd("src/lib/supabase-actions.ts").includes("ditetapkan sebagai PJ (Penanggung Jawab)"));
  check("lacak menyebut PJ", rd("src/app/lacak/[code]/page.tsx").includes("PJ (Penanggung Jawab)"));
  check("node:sqlite tidak dimuat di jalur Supabase", /if \(isSupabaseConfigured\(\)\)[\s\S]{0,220}const \{ getDb \} = await loadSqliteDb\(\)/.test(rd("src/lib/actions.ts")));
}

console.log("== Audit menyeluruh: parser, id hantu, FK, dan logika status ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const items = await Q.getItemsWithStatus(1);
  const itB = items.find((i) => i.kind === "barang" && i.is_open) || items[0];

  // --- Parser jumlah harus sama dengan target/rekap di SEMUA form ---
  for (const [raw, want] of [["1.000", 1000], ["1.234,5", 1234.5], ["2,5", 2.5], ["1000", 1000]]) {
    const rr = await A.submitHelpAction(null, fd({ item_id: itB.id, nickname: "Parse " + raw, qty: raw, unit: "Pcs", contact: "0812" + String(Math.floor(Math.random() * 90000000) + 10000000) }));
    check(`submitHelp "${raw}" terbaca ${want}`, rr.ok === true && (await Q.getSubmissionByCode(rr.code)).qty === want);
  }
  const rp = await A.submitProposalAction(null, fd({ event_id: 1, name: "Parse Usulan", nickname: "Penguji", qty: "1.000", unit: "Pcs", contact: "0813" + String(Math.floor(Math.random() * 90000000) + 10000000) }));
  check("submitProposal 1.000 = 1000", rp.ok === true && getDb().prepare("SELECT qty FROM item_proposals WHERE track_code=?").get(rp.code).qty === 1000);
  const rs = await A.addSurplusAction(null, fd({ event_id: 1, item_name: "Sisa Parse", qty: "1.000", decision: "disimpan" }));
  check("addSurplus 1.000 = 1000", rs.ok === true && getDb().prepare("SELECT qty FROM surplus WHERE item_name='Sisa Parse'").get().qty === 1000);

  // --- Id hantu / NaN tidak boleh lapor sukses ---
  const ghost = [
    ["updateEvent", () => A.updateEventAction(null, fd({ id: 999999, title: "Hantu" }))],
    ["setEventStatus", () => A.setEventStatusAction(999999, "active")],
    ["deleteEvent", () => A.deleteEventAction(999999)],
    ["updateProposal", () => A.updateProposalAction(null, fd({ id: 999999, name: "Hantu" }))],
    ["deleteAnnouncement", () => A.deleteAnnouncementAction(999999)],
    ["updateSurplus", () => A.updateSurplusAction(null, fd({ id: 999999, decision: "disimpan" }))],
    ["deleteSurplus", () => A.deleteSurplusAction(999999)],
    ["deletePhoto", () => A.deletePhotoAction(999999)],
  ];
  for (const [n, fn] of ghost) check(`${n} id hantu ditolak`, (await fn()).ok === false);
  const nans = [
    ["deleteSurplus", () => A.deleteSurplusAction(NaN)],
    ["deletePhoto", () => A.deletePhotoAction(NaN)],
    ["deleteAnnouncement", () => A.deleteAnnouncementAction(NaN)],
    ["setEventStatus", () => A.setEventStatusAction(NaN, "active")],
    ["deleteEvent", () => A.deleteEventAction(NaN)],
  ];
  for (const [n, fn] of nans) check(`${n} NaN ditolak`, (await fn()).ok === false);

  // --- addSurplus: dulu FOREIGN KEY / CHECK mentah (aplikasi tampak crash) ---
  check("addSurplus event hantu ditolak ramah", (await A.addSurplusAction(null, fd({ event_id: 999999, item_name: "X", decision: "disimpan" }))).ok === false);
  check("addSurplus item hantu ditolak ramah", (await A.addSurplusAction(null, fd({ event_id: 1, item_id: 999999, item_name: "X", decision: "disimpan" }))).ok === false);
  check("addSurplus kondisi ngawur ditolak", (await A.addSurplusAction(null, fd({ event_id: 1, item_name: "X", condition: "ngawur", decision: "disimpan" }))).ok === false);
  const otherEvItem = getDb().prepare("SELECT id FROM items WHERE event_id<>1 LIMIT 1").get();
  if (otherEvItem) check("addSurplus item beda kegiatan ditolak", (await A.addSurplusAction(null, fd({ event_id: 1, item_id: otherEvItem.id, item_name: "X", decision: "disimpan" }))).ok === false);

  // --- donor_count = orang unik, bukan jumlah catatan penyerahan ---
  const itD = items[0];
  const before = (await Q.getItemsWithStatus(1)).find((i) => i.id === itD.id);
  for (let i = 0; i < 3; i++) await A.addFulfillmentAction(null, fd({ item_id: itD.id, person_name: "Bertahap Uji", qty: 2 }));
  const after = (await Q.getItemsWithStatus(1)).find((i) => i.id === itD.id);
  const rows = await Q.getFulfillments(itD.id);
  const uniq = new Set(rows.map((f) => f.person_name.trim().toLowerCase())).size;
  check("donor_count = orang unik", after.donor_count === uniq);
  check("delivery_count = jumlah catatan", after.delivery_count === rows.length);
  check("penyerahan bertahap tidak menambah jumlah orang", after.donor_count === before.donor_count + 1 && after.delivery_count === before.delivery_count + 3);
  {
    const IS = await import("../src/lib/item-status.ts");
    const row = { id: 1, event_id: 1, kind: "barang", category: "sembako", name: "Uji", target_qty: 10, target_label: "10 Kg", unit: "Kg", note: "", sort_order: 1, is_open: 1, created_at: "" };
    const ful = (id, nama) => ({ id, item_id: 1, submission_id: null, person_name: nama, qty: 1, qty_label: "", note: "", received: 0, received_at: null, is_pic: 0, created_at: "2026-01-01 00:00:00" });
    const r = IS.computeItemsWithStatus([row], [ful(1, "Budi"), ful(2, "budi "), ful(3, "BUDI"), ful(4, "Sari")], [])[0];
    check("nama sama beda huruf besar/spasi = satu orang", r.donor_count === 2);
    check("catatan tetap 4 penyerahan", r.delivery_count === 4);
    check("target 0 tidak otomatis terpenuhi", IS.deriveItemStatus({ is_open: 1, target_qty: 0 }, 0, 0) === "open");
    check("tanpa target & tanpa donatur = open", IS.deriveItemStatus({ is_open: 1, target_qty: null }, 0, 0) === "open");
    check("closed dengan penerimaan = fulfilled", IS.deriveItemStatus({ is_open: 0, target_qty: 10 }, 4, 1) === "fulfilled");
    check("closed tanpa penerimaan = closed", IS.deriveItemStatus({ is_open: 0, target_qty: 10 }, 0, 3) === "closed");
  }

  // --- Item ditutup tanpa penerimaan tidak boleh mengaku terpenuhi ---
  const zero = (await Q.getItemsWithStatus(1)).find((i) => i.received_qty === 0 && i.is_open);
  if (zero) {
    await A.toggleItemOpenAction(zero.id, false);
    const closed = (await Q.getItemsWithStatus(1)).find((i) => i.id === zero.id);
    check("ditutup tanpa penerimaan = closed", closed.status === "closed");
    check("closed tidak dihitung terpenuhi", (await Q.getEventProgress(1)).fulfilled === (await Q.getItemsWithStatus(1)).filter((i) => i.status === "fulfilled").length);
    await A.toggleItemOpenAction(zero.id, true);
    check("dibuka lagi kembali bukan closed", (await Q.getItemsWithStatus(1)).find((i) => i.id === zero.id).status !== "closed");
  }

  // --- Usulan yang sudah diputuskan tidak boleh diubah (riwayat) ---
  const decided = getDb().prepare("SELECT id,name FROM item_proposals WHERE status!='pending' LIMIT 1").get();
  if (decided) {
    const rr = await A.updateProposalAction(null, fd({ id: decided.id, name: "DIUBAH SETELAH PUTUS" }));
    check("usulan sudah diputuskan tidak bisa diubah", rr.ok === false);
    check("nama usulan riwayat tetap", getDb().prepare("SELECT name FROM item_proposals WHERE id=?").get(decided.id).name === decided.name);
  }

  // --- Kode: transaksi & parity Supabase ---
  const act = rd("src/lib/actions.ts");
  const sbAct = rd("src/lib/supabase-actions.ts");
  check("decideProposal SQLite pakai transaksi", /decideProposalAction[\s\S]{0,4000}BEGIN IMMEDIATE/.test(act));
  check("sbDecideProposal syarat status pending", sbAct.includes('.eq("status", "pending")'));
  check("sbDecideProposal menarik item bila kalah race", sbAct.includes("batalkan item ganda"));
  check("Supabase delete pakai select id (deteksi 0 baris)", (sbAct.match(/\.delete\(\)\.eq\("id", [^)]*\)\.select\("id"\)/g) || []).length >= 3);
  check("node:sqlite tidak dimuat sebelum cabang Supabase", !/const \{ getDb \} = await loadSqliteDb\(\);\s*\n\s*if \(isSupabaseConfigured\(\)\)/.test(act));
  const pushTestRoute = rd("src/app/api/push/test/route.ts");
  check("push/test dibatasi 10 kali per jam per IP", pushTestRoute.includes("PUSH_TEST_LIMIT_PER_HOUR = 10") && pushTestRoute.includes('checkPublicDownload("push-test", PUSH_TEST_LIMIT_PER_HOUR)'));
  check("batas uji push menyebut notifikasi, bukan unduhan", pushTestRoute.includes("Terlalu banyak percobaan uji notifikasi dari jaringan ini") && pushTestRoute.includes("maks. ${PUSH_TEST_LIMIT_PER_HOUR} per jam"));
  check("uploads tolak nama tanpa alfanumerik", rd("src/app/api/uploads/[name]/route.ts").includes('!/[a-zA-Z0-9]/.test(name)'));
  check("foto tolak segmen ..", rd("src/app/api/foto/[...key]/route.ts").includes('seg === ".."'));
  check("useAction pakai kumpulan key sibuk", rd("src/components/use-action.ts").includes("busyRef") && rd("src/components/use-action.ts").includes("busyKeys"));
  check("dashboard members SQLite trim+lower", rd("src/lib/queries.ts").includes("COUNT(DISTINCT LOWER(TRIM(nickname)))"));
  check("normalizeWa tangani nomor tanpa 0", rd("src/lib/wa.ts").includes('d.startsWith("8")'));
  check("export summary satu sumber dengan publik", rd("src/lib/export.ts").includes("summarizeAuction(items)") && rd("src/lib/item-status.ts").includes("closed: items.filter"));
}

console.log("== Pengunjung online: hitung sesi aktif tanpa identitas pribadi ==");
{
  const fs = await import("node:fs");
  const rd = (file) => fs.readFileSync(file, "utf8");
  const { getDb } = await import("../src/lib/db.ts");
  const { ONLINE_VISITOR_TTL_MS, recordOnlineVisitor } = await import("../src/lib/online-visitors.ts");
  const db = getDb();
  db.prepare("DELETE FROM online_visitors").run();
  const base = new Date("2026-11-27T00:00:00.000Z");
  const visitorA = "00000000-0000-4000-8000-000000000001";
  const visitorB = "00000000-0000-4000-8000-000000000002";
  const visitorC = "00000000-0000-4000-8000-000000000003";
  check("TTL pengunjung online 90 detik", ONLINE_VISITOR_TTL_MS === 90_000);
  check("pengunjung pertama dihitung", await recordOnlineVisitor(visitorA, base) === 1);
  check("heartbeat sesi sama tidak menggandakan pengunjung", await recordOnlineVisitor(visitorA, new Date(base.getTime() + 20_000)) === 1);
  check("sesi browser lain menambah hitungan", await recordOnlineVisitor(visitorB, new Date(base.getTime() + 30_000)) === 2);
  check("sesi lebih lama terhapus dari hitungan setelah TTL", await recordOnlineVisitor(visitorC, new Date(base.getTime() + 121_000)) === 1);
  let invalidIdRejected = false;
  try { await recordOnlineVisitor("bukan-uuid", base); } catch { invalidIdRejected = true; }
  check("ID sesi bukan UUID ditolak", invalidIdRejected);

  const { POST } = await import("../src/app/api/presence/route.ts");
  const { NextRequest } = await import("next/server");
  db.prepare("DELETE FROM online_visitors").run();
  const firstResponse = await POST(new NextRequest("https://lelang.test/api/presence", {
    method: "POST",
    headers: { origin: "https://lelang.test", "content-type": "application/json" },
  }));
  const firstBody = await firstResponse.json();
  const visitorCookie = firstResponse.cookies.get("cigatas_live_visitor");
  check("heartbeat API mengembalikan jumlah aktif", firstResponse.status === 200 && firstBody.count === 1);
  check("ID pengunjung disimpan sebagai cookie HttpOnly sementara", !!visitorCookie && visitorCookie.httpOnly === true && visitorCookie.sameSite === "lax" && visitorCookie.maxAge === 180);

  const secondResponse = await POST(new NextRequest("https://lelang.test/api/presence", {
    method: "POST",
    headers: {
      origin: "https://lelang.test",
      cookie: `cigatas_live_visitor=${visitorCookie.value}`,
      "content-type": "application/json",
    },
  }));
  const secondBody = await secondResponse.json();
  check("browser yang sama pada heartbeat berikutnya tetap satu pengunjung", secondBody.count === 1);
  const crossOrigin = await POST(new NextRequest("https://lelang.test/api/presence", {
    method: "POST",
    headers: { origin: "https://pihak-lain.test", "content-type": "application/json" },
  }));
  check("heartbeat lintas situs ditolak", crossOrigin.status === 403);

  const footer = rd("src/components/site-footer.tsx");
  const counter = rd("src/components/online-visitor-count.tsx");
  const route = rd("src/app/api/presence/route.ts");
  const sqlite = rd("src/lib/db.ts");
  const supabase = rd("src/lib/supabase.ts");
  const migration = rd("supabase/migrations/20261209063513_online_visitors_presence.sql");
  check("footer menampilkan hitungan pengunjung aktif", footer.includes("<OnlineVisitorCount />") && counter.includes("pengunjung online"));
  check("counter mengirim heartbeat berkala ke endpoint same-origin", counter.includes('fetch("/api/presence"') && counter.includes("HEARTBEAT_INTERVAL_MS = 30_000") && counter.includes('credentials: "same-origin"'));
  check("endpoint hanya mengirim hitungan, cookie tidak memuat identitas pribadi", route.includes("cigatas_live_visitor") && route.includes("httpOnly: true") && !route.includes("cf-connecting-ip"));
  check("sesi disimpan di SQLite dan Supabase", sqlite.includes("CREATE TABLE IF NOT EXISTS online_visitors") && supabase.includes('online_visitors: "online_visitors"'));
  const migrationLower = migration.toLowerCase();
  check("migrasi melindungi tabel dari akses anonim", migrationLower.includes("enable row level security") && migrationLower.includes("revoke all") && migrationLower.includes("to service_role"));
}

console.log("== Footer ringkas: tagline, kredit, tagar + sponsor ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const src = rd("src/components/site-footer.tsx");

  check("tagline Ulah Tinggal Angger", src.includes('FOOTER_TAGLINE = "Ulah Tinggal Angger"'));
  check("judul Lelang Kebaikan Bersama", src.includes('FOOTER_TITLE = "Lelang Kebaikan Bersama"'));
  check("kredit Powered by Cigatas", src.includes("Powered by Cigatas"));
  check("hitungan pengunjung online berada di samping kredit", src.includes("<OnlineVisitorCount />") && src.indexOf("Powered by Cigatas") < src.indexOf("<OnlineVisitorCount />"));
  check("tahun 2026", src.includes("FOOTER_YEAR = 2026"));
  check("tagar #TongEureunNgaji", src.includes('FOOTER_HASHTAG = "#TongEureunNgaji"') && src.includes("{FOOTER_HASHTAG}"));
  check("label lama Sponsored by sudah diganti", !src.includes("Sponsored by"));
  check("tagar di baris terakhir, setelah kredit", src.indexOf("Powered by Cigatas") < src.indexOf("{FOOTER_HASHTAG}"));
  check("tautan sponsor tetap ada setelah ganti label", src.indexOf("{FOOTER_HASHTAG}") < src.indexOf("{SPONSOR_NAME}"));
  check("URL sponsor tepat", src.includes('SPONSOR_URL = "https://play.google.com/store/apps/details?id=id.cgs.quranku"'));
  check("nama sponsor QuranKu", src.includes('SPONSOR_NAME = "QuranKu — Al-Quran Digital"'));
  check("tautan sponsor tab baru + aman", src.includes('target="_blank"') && src.includes('rel="noopener noreferrer"'));
  check("footer tidak lagi memuat kaligrafi", !src.includes("يَجْزِيكُمْ"));
  check("footer beri ruang nav melayang", src.includes("pb-24"));

  check("PublicFooter memakai SiteFooter", rd("src/components/ui.tsx").includes("return <SiteFooter contact={contact} />;"));
  const adminLayout = rd("src/app/panitia/layout.tsx");
  check("layout panitia tidak menampilkan footer publik", !adminLayout.includes("<SiteFooter") && !adminLayout.includes("<PublicFooter"));
  check("grafis daun mati dihapus", !fs.existsSync("src/components/footer-leaves.tsx"));
  check("gambar daun untuk notifikasi tetap ada", fs.existsSync("public/images/footer-leaves.webp"));

  // Fungsi navigasi lama tidak boleh hilang: semua tujuan masih punya pintu lain.
  const pages = ["src/app/page.tsx", "src/app/tentang/page.tsx", "src/app/informasi/page.tsx", "src/app/not-found.tsx", "src/components/contact-sheet.tsx"].map(rd).join("\n");
  check("pintu masuk Panitia masih ada", pages.includes('href="/panitia"'));
  check("pintu masuk Lacak masih ada", pages.includes('href="/lacak"'));
  check("pintu masuk Arsip masih ada", pages.includes('href="/arsip"'));
  check("pintu masuk Narahubung masih ada", pages.includes('href="/narahubung"'));
  check("pintu masuk Tentang masih ada", pages.includes('href="/tentang"'));

  // Footer dipakai di semua halaman publik yang sebelumnya ber-PublicFooter.
  const pemakai = ["src/app/page.tsx","src/app/tentang/page.tsx","src/app/narahubung/page.tsx","src/app/lacak/page.tsx","src/app/lacak/[code]/page.tsx","src/app/rekap/[slug]/page.tsx","src/app/arsip/page.tsx","src/app/arsip/[slug]/page.tsx","src/app/informasi/page.tsx","src/app/notifikasi/page.tsx","src/app/pengaturan/page.tsx","src/app/kegiatan/[slug]/page.tsx","src/app/not-found.tsx"];
  check("13 halaman publik tetap berfooter", pemakai.every((f) => rd(f).includes("PublicFooter")));
}

console.log("== Palu Kebaikan & judul Informasi + Narahubung ==");
{
  const fs = await import("node:fs");
  const path = await import("node:path");
  const rd = (f) => fs.readFileSync(f, "utf8");

  // Nama lama tidak boleh tersisa di teks yang dilihat pengguna maupun komentar.
  const berkas = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) walk(fp);
      else if (/\.(tsx|ts|css|mjs)$/.test(e.name)) berkas.push(fp);
    }
  };
  walk("src");
  const sisa = berkas.filter((f) => /Petir Keikhlasan/i.test(rd(f)));
  if (sisa.length) console.log("   nama lama tersisa di:", sisa.join(", "));
  check("tidak ada teks 'Petir Keikhlasan' tersisa di src", sisa.length === 0);

  // Judul seksi dipakai bersama, bukan disalin manual di tiap komponen.
  const C = await import("../src/lib/contacts.ts");
  check("judul seksi = Informasi & Narahubung", C.CONTACT_SECTION_TITLE === "Informasi & Narahubung");
  for (const f of ["src/components/footer-contact.tsx", "src/components/contact-sheet.tsx", "src/components/contact-directory.tsx"]) {
    check(`${path.basename(f)} memakai judul bersama`, rd(f).includes("CONTACT_SECTION_TITLE"));
  }

  // Judul di footer: ada, di atas tombol, dan ikut mati saat contact={false}.
  const fc = rd("src/components/footer-contact.tsx");
  check("judul footer dirender sebagai h2", fc.includes("<h2") && fc.includes("{CONTACT_SECTION_TITLE}"));
  check("judul berada di atas tombol", fc.indexOf("{CONTACT_SECTION_TITLE}") < fc.indexOf("Hubungi Narahubung"));
  check("judul terhubung ke tombol (aria)", fc.includes('aria-labelledby="narahubung-footer-title"') && fc.includes('id="narahubung-footer-title"'));
  check("judul sheet pakai teks yang sama", fc.includes("title={CONTACT_SECTION_TITLE}"));
  const sf = rd("src/components/site-footer.tsx");
  check("judul ikut saklar anti-dobel", sf.indexOf("{contact && (") < sf.indexOf("<FooterContact />"));
}

console.log("== Narahubung: satu pintu per halaman, isi dari bawah ==");
{
  const fs = await import("node:fs");
  const path = await import("node:path");
  const rd = (f) => fs.readFileSync(f, "utf8");

  const fc = rd("src/components/footer-contact.tsx");
  check("tombol Narahubung footer ada", fc.includes("Hubungi Narahubung"));
  check("isi muncul lewat BottomSheet", fc.includes("<BottomSheet") && fc.includes("ContactDirectory embedded"));
  check("BottomSheet animasi dari bawah", rd("src/components/bottom-sheet.tsx").includes("translate-y-full") && rd("src/components/bottom-sheet.tsx").includes("bottom-0"));
  check("jumlah kontak dihitung dari data", fc.includes("CONTACT_TOTAL") && fc.includes("PENGHUBUNG_WILAYAH.reduce"));
  check("tautan halaman penuh di dalam sheet", fc.includes('href="/narahubung"'));

  const sf = rd("src/components/site-footer.tsx");
  check("tombol ditaruh di atas blok footer", sf.indexOf("<FooterContact />") < sf.indexOf("Powered by Cigatas"));
  check("SiteFooter punya saklar contact", sf.includes("contact = true") && sf.includes("{contact && ("));
  check("PublicFooter meneruskan saklar", rd("src/components/ui.tsx").includes("SiteFooter contact={contact}"));

  // Anti-dobel: halaman dengan pintu sendiri WAJIB mematikan tombol footer.
  const punyaSendiri = {
    "src/app/tentang/page.tsx": "ContactSheet",
    "src/app/narahubung/page.tsx": "ContactDirectory",
  };
  for (const [f, marker] of Object.entries(punyaSendiri)) {
    const t = rd(f);
    check(`${path.basename(path.dirname(f))} punya pintu sendiri (${marker})`, t.includes(marker));
    check(`${path.basename(path.dirname(f))} mematikan tombol footer`, t.includes("<PublicFooter contact={false} />"));
  }

  // Semua halaman publik lain: tepat satu pintu (dari footer), tanpa pintu ganda.
  const semua = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const fp = path.join(d, e.name);
      if (e.isDirectory()) walk(fp);
      else if (e.name === "page.tsx") semua.push(fp);
    }
  };
  walk("src/app");
  let ganda = 0;
  for (const f of semua) {
    const t = rd(f);
    const pintuSendiri = (t.includes("<ContactSheet") ? 1 : 0) + (t.includes("<ContactDirectory") ? 1 : 0);
    const footer = t.includes("<PublicFooter") || t.includes("<SiteFooter");
    const footerNyala = footer && !t.includes("contact={false}");
    const total = pintuSendiri + (footerNyala ? 1 : 0);
    if (total > 1) { console.log("   pintu ganda di", f); ganda++; }
  }
  check("tidak ada halaman dengan dua pintu Narahubung", ganda === 0);

  // Komponen direktori tidak boleh dipakai di lebih dari dua tempat.
  const pemakaiDirektori = semua.filter((f) => rd(f).includes("<ContactDirectory"));
  check("direktori penuh hanya di /narahubung", pemakaiDirektori.length === 1 && pemakaiDirektori[0].includes("narahubung"));
  const pemakaiSheet = semua.filter((f) => rd(f).includes("<ContactSheet"));
  check("ContactSheet hanya di /tentang", pemakaiSheet.length === 1 && pemakaiSheet[0].includes("tentang"));
}

console.log("== Stempel ARSIP & tagar footer ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const st = rd("src/components/arsip-stamp.tsx");

  check("stempel berupa SVG (tajam di semua ukuran)", st.includes("<svg") && st.includes('viewBox="0 0 440 160"'));
  // Semua rect seluas kanvas harus berada di dalam <mask>, bukan latar terlihat.
  const blokMask = [...st.matchAll(/<mask[\s\S]*?<\/mask>/g)].map((m) => m[0]).join("");
  const rectKanvas = (s) => (s.match(/<rect[^>]*width="440" height="160"/g) || []).length;
  check("latar transparan: rect kanvas hanya di dalam mask", rectKanvas(st) === rectKanvas(blokMask) && rectKanvas(st) > 0);
  check("tidak ada warna latar pada svg", !st.includes("background"));
  check("tulisan berupa path, bukan bergantung font", st.includes("ARSIP_PATH") && !st.includes("<text"));
  check("tidak ada fontFamily pada cap", !st.includes("fontFamily"));
  check("bentuk huruf tertanam sebagai path", /const ARSIP_PATH =\s*\n?\s*"M/.test(st));
  check("bintik usang tetap (bukan acak saat render)", st.includes("WEAR_PATH") && !st.includes("Math.random"));
  check("bingkai ganda cap", (st.match(/<rect /g) || []).length >= 3);
  check("ikon folder + centang", st.includes("mask") && st.includes("M68 89.5"));
  check("tekstur usang: noise + lubang", st.includes("feTurbulence") && st.includes("feComposite") && st.includes('operator="out"'));
  check("tepi kasar seperti karet", st.includes("feDisplacementMap"));
  check("cap dimiringkan", st.includes("rotate(${rotate}deg)"));
  check("id filter unik per stempel (anti tabrakan)", st.includes("useId") && st.includes("arsip-worn-${uid}"));
  check("filter bisa dimatikan untuk cap kecil", st.includes("grunge = true") && st.includes("grunge ? `url(#${filterId})` : undefined"));
  check("cap kecil memang mematikan filter", rd("src/components/pengajuan-arsip.tsx").includes("grunge={false}"));
  check("aksesibel: role img + label", st.includes('role="img"') && st.includes('aria-label="Arsip"'));

  const fl = rd("src/components/submission-filters.tsx");
  check("saklar arsip pakai ikon, bukan emoji", fl.includes('label: "Arsip"') && fl.includes("Icon: Archive") && !fl.includes("🚫"));

  const sf = rd("src/components/site-footer.tsx");
  check("tagar benar: #TongEureunNgaji", sf.includes('FOOTER_HASHTAG = "#TongEureunNgaji"'));
  check("typo lama #TongEurunNgaji hilang", !sf.includes("TongEurunNgaji"));
}

console.log("== Pengajuan: arsip dipisah dari dasbor aktif ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const EA = await import("../src/lib/event-archive.ts");
  const EP = await import("../src/lib/event-period.ts");

  const hariIni = EP.wibToday();
  const shiftDate = (date, days) => {
    const d = new Date(`${date}T00:00:00.000Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const besok = shiftDate(hariIni, 1);
  const kemarin = shiftDate(hariIni, -1);

  check("status completed = arsip", EA.isEventArchived({ status: "completed" }));
  check("status archived = arsip", EA.isEventArchived({ status: "archived" }));
  check("status cancelled = arsip", EA.isEventArchived({ status: "cancelled" }));
  check("kegiatan aktif tetap aktif walau tanggal mulai dan akhir sudah lewat", !EA.isEventArchived({ status: "active", event_date: kemarin, end_date: kemarin }));
  check("kegiatan aktif tetap aktif sebelum tanggal akhir", !EA.isEventArchived({ status: "active", event_date: kemarin, end_date: besok }));
  check("kegiatan aktif tanpa tanggal tetap bukan arsip", !EA.isEventArchived({ status: "active", event_date: null }));
  check("draft bukan arsip meski tanggal rencana lewat", !EA.isEventArchived({ status: "draft", event_date: kemarin, end_date: kemarin }));
  check("tanggal akhir yang lewat ditandai sebagai pengingat", EP.isPlannedEventEndDatePassed({ event_date: kemarin, end_date: kemarin }));
  check("tanggal akhir hari ini belum dianggap lewat dalam WIB", !EP.isPlannedEventEndDatePassed({ event_date: kemarin, end_date: hariIni }));
  check("tanpa tanggal tidak menampilkan pengingat lewat", !EP.isPlannedEventEndDatePassed({ event_date: null, end_date: null }));
  check("tanggal kalender rusak diabaikan", EP.plannedEventEndDate({ event_date: "2026-02-30", end_date: "2026-02-30" }) === null);
  check("end date rusak memakai tanggal mulai untuk pengingat", EP.plannedEventEndDate({ event_date: kemarin, end_date: "bukan-tanggal" }) === kemarin);
  check("end date sebelum mulai tidak mempercepat tanggal rencana", EP.plannedEventEndDate({ event_date: hariIni, end_date: kemarin }) === hariIni);
  check("sebab arsip hanya berasal dari status selesai", EA.archiveReason({ status: "completed" }) === "completed");
  check("status aktif tidak punya sebab arsip", EA.archiveReason({ status: "active" }) === null);
  check("label sebab selesai terbaca manusia", EA.archiveReasonLabel("completed") === "Kegiatan selesai");
  check("label sebab batal terbaca manusia", EA.archiveReasonLabel("cancelled") === "Kegiatan dibatalkan");
  check("wibToday format YYYY-MM-DD", /^\d{4}-\d{2}-\d{2}$/.test(hariIni));
  check("status menunggu tindakan lengkap", EA.NEEDS_ACTION.has("pending") && EA.NEEDS_ACTION.has("needs_confirmation") && !EA.NEEDS_ACTION.has("done"));

  // Reproduksi laporan: proyek masih dikerjakan walau tanggal rencana berakhir.
  const database = getDb();
  const queueBefore = await Q.getActionQueue();
  const dashboardBefore = await Q.getDashboardCounts();
  const testSlug = `uji-periode-aktif-${Date.now()}`;
  const testEventId = Number(database.prepare(
    "INSERT INTO events (slug,title,event_type,event_date,end_date,location,status) VALUES (?,?, 'pembangunan', ?, ?, 'Cigatas', 'active')",
  ).run(testSlug, "Uji Proyek Multi-Hari", kemarin, besok).lastInsertRowid);
  const testItemId = Number(database.prepare(
    "INSERT INTO items (event_id,kind,category,name,target_qty,target_label,unit,sort_order,is_open) VALUES (?,'barang','barang','Material uji',1,'1 Pcs','Pcs',0,1)",
  ).run(testEventId).lastInsertRowid);
  const testSubmissionId = Number(database.prepare(
    "INSERT INTO submissions (event_id,item_id,nickname,qty,qty_label,contact,status,track_code) VALUES (?,?, 'Anggota Uji',1,'1 Pcs','081200000991','pending',?)",
  ).run(testEventId, testItemId, `CGT-UJI-${Date.now()}`).lastInsertRowid);
  const activePeriodQueue = await Q.getActionQueue();
  check("pengajuan proyek live muncul di antrean aktif admin", activePeriodQueue.rows.some((s) => s.id === testSubmissionId));
  check("pengajuan proyek live tidak dihitung sebagai arsip", activePeriodQueue.archived === queueBefore.archived);
  database.prepare("UPDATE events SET end_date=? WHERE id=?").run(kemarin, testEventId);
  const overdueActiveQueue = await Q.getActionQueue();
  check("pengajuan tetap aktif meski tanggal akhir rencana lewat", overdueActiveQueue.rows.some((s) => s.id === testSubmissionId) && overdueActiveQueue.archived === activePeriodQueue.archived);
  check("hitungan arsip dashboard tidak mengarsipkan proyek aktif", (await Q.getDashboardCounts()).archived === dashboardBefore.archived);
  database.prepare("UPDATE events SET status='completed' WHERE id=?").run(testEventId);
  const completedQueue = await Q.getActionQueue();
  check("pengajuan pindah ke arsip hanya setelah panitia menandai selesai", !completedQueue.rows.some((s) => s.id === testSubmissionId) && completedQueue.archived === activePeriodQueue.archived + 1);
  check("hitungan arsip dashboard bertambah saat ditandai selesai", (await Q.getDashboardCounts()).archived === dashboardBefore.archived + 1);
  database.prepare("UPDATE events SET status='active' WHERE id=?").run(testEventId);
  check("mengaktifkan kembali mengembalikan proyek ke daftar aktif", (await Q.getActionQueue()).rows.some((s) => s.id === testSubmissionId) && (await Q.getDashboardCounts()).archived === dashboardBefore.archived);
  database.prepare("UPDATE events SET status='cancelled' WHERE id=?").run(testEventId);
  const cancelledQueue = await Q.getActionQueue();
  check("pengajuan batal masuk arsip admin", !cancelledQueue.rows.some((s) => s.id === testSubmissionId) && cancelledQueue.archived === activePeriodQueue.archived + 1);
  check("hitungan arsip dashboard memasukkan kegiatan batal", (await Q.getDashboardCounts()).archived === dashboardBefore.archived + 1);
  database.prepare("DELETE FROM events WHERE id=?").run(testEventId);

  const page = rd("src/app/panitia/pengajuan/page.tsx");
  check("halaman membagi aktif vs arsip", page.includes("isArchived(s.event_id) === wantArchive"));
  check("cakupan bawaan = aktif", page.includes('sp.arsip === "1"') && page.includes('? "arsip" : "aktif"'));
  check("tautan kegiatan arsip otomatis pindah cakupan", page.includes("isArchived(requested.id)"));
  check("daftar kegiatan mengikuti cakupan", page.includes("events.filter((e) => isArchived(e.id) === wantArchive)"));
  check("label besar ARSIP dipakai", page.includes("<ArchiveBanner"));
  check("kartu arsip simple dipakai", page.includes("<ArchivedSubmissionCard"));
  check("kartu pintu arsip di dasbor aktif", page.includes("{!wantArchive && <ArchiveNoticeCard"));
  check("satu kueri saja (jumlah tab & daftar cocok)", (page.match(/await getSubmissions\(/g) || []).length === 1);
  check("grup arsip per kegiatan + sebab status", page.includes("archiveReasonLabel") && page.includes("<ArsipGroupBadge />"));
  check("header arsip menampilkan rentang tanggal kegiatan", page.includes("event.end_date && event.end_date !== event.event_date"));
  check("petunjuk admin menjelaskan status aktif tidak pindah otomatis", page.includes("berstatus Aktif tetap di sini sampai panitia mengubah statusnya."));
  const eventCard = rd("src/components/panitia-events.tsx");
  const eventsPage = rd("src/app/panitia/kegiatan/page.tsx");
  check("kegiatan aktif lewat tanggal rencana mendapat peringatan, bukan arsip", eventsPage.includes('ev.status === "active" && isPlannedEventEndDatePassed(ev)') && eventCard.includes("plannedEndPassed &&") && eventCard.includes("Tanggal akhir rencana sudah lewat"));

  const ars = rd("src/components/pengajuan-arsip.tsx");
  check("kartu arsip menuju ?arsip=1", ars.includes('href="/panitia/pengajuan?arsip=1"'));
  check("label besar berupa stempel grafis", ars.includes("<ArsipStamp") && ars.includes("ArsipStamp width={206}"));
  check("cap kecil per kegiatan", ars.includes("export function ArsipGroupBadge") && ars.includes("width={92}"));
  check("emoji larangan tidak dipakai lagi sebagai label", !ars.includes("🚫"));
  check("jumlah menunggu tetap disebut di arsip", ars.includes("masih menunggu"));
  check("fungsi tidak hilang: detail buka kartu penuh", ars.includes("<SubmissionCard sub={sub}") && ars.includes("aria-expanded"));
  check("kartu arsip ringkas (nama + kebutuhan + status)", ars.includes("sub.nickname") && ars.includes("sub.item_name") && ars.includes("<SubmissionStatusChip"));

  const fl = rd("src/components/submission-filters.tsx");
  check("saklar cakupan Aktif/Arsip", fl.includes('key: "aktif"') && fl.includes('key: "arsip"'));
  check("pindah cakupan lepas filter kegiatan", fl.includes("go(status, undefined, s.key)"));
  check("URL arsip memakai arsip=1", fl.includes('p.set("arsip", "1")'));
  check("filter status lama tetap utuh", fl.includes('aria-label="Filter status pengajuan"'));
}

console.log("== Sinkron progres: diterima fisik tanpa angka tetap terhitung ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const IS = await import("../src/lib/item-status.ts");

  const dasar = { id: 1, event_id: 1, kind: "barang", category: "sembako", name: "Uji", target_label: "", unit: "Kg", note: "", sort_order: 0, is_open: 1, created_at: "" };
  const itemAngka = { ...dasar, target_qty: 10 };
  const itemTanpa = { ...dasar, target_qty: null, target_label: "Secukupnya", unit: "" };

  // Inti bug produksi: penyerahan diterima dengan qty null (mis. "Team Randegan").
  check("diterima tanpa angka, target angka: belum terpenuhi (angka belum dicatat)",
    IS.deriveItemStatus(itemAngka, 0, 1, 1) === "process");
  check("diterima tanpa angka, target Secukupnya: TERPENUHI",
    IS.deriveItemStatus(itemTanpa, 0, 1, 1) === "fulfilled");
  check("ditutup + diterima tanpa angka: terpenuhi, bukan Ditutup",
    IS.deriveItemStatus({ ...itemTanpa, is_open: 0 }, 0, 1, 1) === "fulfilled");
  check("ditutup tanpa penerimaan sama sekali: tetap Ditutup",
    IS.deriveItemStatus({ ...itemTanpa, is_open: 0 }, 0, 0, 0) === "closed");
  check("janji saja belum diterima: Dalam proses",
    IS.deriveItemStatus(itemTanpa, 0, 1, 0) === "process");
  check("target angka tercapai: terpenuhi", IS.deriveItemStatus(itemAngka, 10, 1, 1) === "fulfilled");
  check("target angka belum tercapai: proses", IS.deriveItemStatus(itemAngka, 4, 1, 1) === "process");
  check("belum ada apa-apa: Dibuka", IS.deriveItemStatus(itemAngka, 0, 0, 0) === "open");

  // Persentase satu rumus untuk kartu & banner.
  const mk = (o) => ({
    ...itemTanpa,
    donors: [], pic_name: "", received_at: null, received_label: "", committed_label: "",
    submitted_count: 0, approved_count: 0, approved_qty: 0, pending_count: 0,
    received_qty: 0, committed_qty: 0, delivery_count: 0, received_count: 0, donor_count: 0,
    status: "open",
    ...o, // nilai uji harus menang atas nilai bawaan
  });
  const janji = mk({ donor_count: 1, delivery_count: 1, committed_qty: 0 });
  const terima = mk({ donor_count: 1, delivery_count: 1, received_count: 1 });
  check("Secukupnya: janji = emas 100%, hijau 0%", JSON.stringify(IS.itemPercents(janji)) === '{"committed":100,"received":0}');
  check("Secukupnya: diterima = hijau 100% (tidak macet di 0)", IS.itemPercents(terima).received === 100);
  check("target angka: persentase dari qty", IS.itemPercents(mk({ target_qty: 10, committed_qty: 5, received_qty: 5 })).received === 50);
  check("persentase tidak lebih dari 100", IS.itemPercents(mk({ target_qty: 10, received_qty: 99 })).received === 100);

  // computeItemsWithStatus menghitung received_count dari baris nyata.
  const rows = IS.computeItemsWithStatus(
    [itemTanpa],
    [{ id: 1, item_id: 1, submission_id: null, person_name: "H ARIS", qty: null, qty_label: "Team Randegan", note: "", received: 1, received_at: "2026-11-28 18:40:06", is_pic: 1, created_at: "" }],
    []
  );
  check("received_count terhitung dari baris diterima", rows[0].received_count === 1);
  check("received_qty tetap 0 bila qty null (tidak mengarang angka)", rows[0].received_qty === 0);
  check("status akhir terpenuhi", rows[0].status === "fulfilled");
  check("summarizeAuction ikut menghitung", IS.summarizeAuction(rows).fulfilled === 1);

  // Anti-desync struktural: satu sumber angka & satu rumus.
  const page = rd("src/app/kegiatan/[slug]/page.tsx");
  check("halaman kegiatan: progres dari ringkasan yang sama", page.includes("const progress = { total: stats.total, fulfilled: stats.fulfilled }"));
  check("halaman kegiatan: tidak lagi dua kueri progres", !page.includes("getEventProgress"));
  check("banner Live: angka utama = diterima fisik", rd("src/components/lelang-live.tsx").includes("{stats.fulfilled}/{stats.total} item · {recvPct}%"));
  check("banner Live: komitmen ditampilkan terpisah", rd("src/components/lelang-live.tsx").includes("{stats.committedFull} komitmen penuh · {commitPct}%"));
  const card = rd("src/components/auction-card.tsx");
  check("kartu memakai rumus persentase bersama", card.includes("itemPercents(item)"));
  check("kartu: Ditutup tidak disapu sebagai terpenuhi", card.includes("Ditutup panitia — belum ada yang diterima") && !card.includes('const fulfilled = item.status === "fulfilled" || item.status === "closed"'));

  // Alat panitia untuk mencatat jumlah nyata.
  const act = rd("src/lib/actions.ts");
  check("aksi catat jumlah nyata ada", act.includes("export async function setFulfillmentQtyAction"));
  check("aksi catat jumlah memvalidasi id, angka, dan status diterima", act.includes("if (!validId(id))") && act.includes("qty == null || qty <= 0") && act.includes("if (!row.received)"));
  check("Supabase hanya mengubah jumlah setelah diterima fisik", rd("src/lib/supabase-actions.ts").includes('.eq("received", true)'));
  check("padanan Supabase ada", rd("src/lib/supabase-actions.ts").includes("export async function sbSetFulfillmentQty"));
  const goods = rd("src/components/panitia-goods.tsx");
  check("UI panitia: peringatan diterima tanpa angka", goods.includes("sudah diterima tapi jumlahnya belum dicatat"));
  check("UI panitia: tombol Isi jumlah", goods.includes("Isi jumlah") && goods.includes("setFulfillmentQtyAction(f.id, qtyInput)"));
}

console.log("== Tentang: kata-kata sesuai alur nyata ==");
{
  const fs = await import("node:fs");
  const t = fs.readFileSync("src/app/tentang/page.tsx", "utf8");
  check("arti Lelang dijelaskan (bukan uang)", t.includes("Kenapa disebut") && t.includes("bukan dengan uang"));
  check("tombol Ikut Lelang disebut di langkah", t.includes("Ikut Lelang"));
  check("WA wajib disebut di langkah", t.includes("nomor WhatsApp (wajib"));
  check("waktu ketersediaan tenaga disebut", t.includes("waktu ketersediaanmu"));
  check("resi otomatis disebut", t.includes("otomatis tersimpan di HP-mu"));
  check("usulan kebutuhan disebut", t.includes("Usulkan lewat form usulan"));
  check("patungan disebut", t.includes("Gotong royong & patungan"));
  check("status Ditutup ikut disebut", t.includes("Ditutup"));
  check("cara membaca progres emas/hijau ada", t.includes("Cara Membaca Progres") && t.includes("Emas = komitmen") && t.includes("Hijau = diterima fisik"));
  check("target H-2 disebut", t.includes("H-2"));
  check("tidak lagi menjanjikan H+2", !t.includes("H+2"));
  check("target H-2 sampai akhir hari dan batas akhir saat acara dimulai dijelaskan", t.includes("sampai 23.59 WIB") && t.includes("Batas akhir penyerahan adalah saat acara dimulai"));
  check("FAQ menjelaskan bantuan masih bisa dipenuhi setelah target H-2", t.includes("Bantuan masih bisa dipenuhi sampai acara dimulai"));
  check("notifikasi di Pengaturan disebut", t.includes("notifikasi di menu Pengaturan"));
  check("rekap publik tanpa login disebut", t.includes("tanpa login"));
  check("tidak memakai label Koordinator", !t.includes("Koordinator"));
  check("hanya aksara Latin/Indonesia", !/[\u0400-\u04FF\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(t));
}

console.log("== Angka kebaikan publik (dulu hanya di dasbor panitia) ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const PI = await import("../src/lib/public-impact.ts");
  const IS = await import("../src/lib/item-status.ts");

  const barang = { id: 1, event_id: 1, kind: "barang", category: "sembako", name: "Beras", target_qty: 10, target_label: "10 Kg", unit: "Kg", note: "", sort_order: 0, is_open: 1, created_at: "" };
  const rows = IS.computeItemsWithStatus(
    [barang, { ...barang, id: 2, name: "Kopi", target_qty: null, target_label: "Secukupnya", unit: "" }],
    [
      { id: 1, item_id: 1, submission_id: null, person_name: "MANG ONI", qty: 10, qty_label: "", note: "", received: 1, received_at: "2026-11-20 08:00:00", is_pic: 1, created_at: "" },
      { id: 2, item_id: 2, submission_id: null, person_name: " mang oni ", qty: null, qty_label: "Secukupnya", note: "", received: 1, received_at: "2026-11-21 08:00:00", is_pic: 0, created_at: "" },
      { id: 3, item_id: 2, submission_id: null, person_name: "OPAN", qty: null, qty_label: "Secukupnya", note: "", received: 0, received_at: null, is_pic: 0, created_at: "" },
    ],
    []
  );
  const imp = PI.tallyPublicImpact(3, rows);
  check("impact: total kebutuhan", imp.items === 2);
  check("impact: terpenuhi memakai status yang sama", imp.fulfilled === 2);
  check("impact: bantuan diterima = jumlah catatan diterima", imp.received === 2);
  check("impact: donatur unik lintas kebutuhan", imp.donors === 2);
  check("impact: jumlah kegiatan diteruskan", imp.events === 3);
  check("impact kosong aman", JSON.stringify(PI.tallyPublicImpact(0, [])) === '{"events":0,"donors":0,"items":0,"fulfilled":0,"received":0}');

  // Angka publik tidak boleh membocorkan kegiatan draft.
  const q = rd("src/lib/queries.ts");
  check("SQLite: draft dikecualikan dari angka publik", q.includes("WHERE e.status <> 'draft'"));
  check("SQLite: jumlah kegiatan publik tanpa draft", q.includes("SELECT COUNT(*) AS c FROM events WHERE status <> 'draft'"));
  const sq = rd("src/lib/supabase-queries.ts");
  check("Supabase: draft dikecualikan dari angka publik", sq.includes('.neq("status", "draft")'));
  check("Supabase: memakai helper tally yang sama", sq.includes("tallyPublicImpact("));
  check("angka publik hanya jumlah, tanpa nama/WA", !rd("src/components/public-impact.tsx").includes("contact"));
  check("beranda menampilkan strip kebaikan", rd("src/app/page.tsx").includes("<PublicImpactStrip impact={impact}"));
  check("dasbor panitia tidak lagi mengulang angka komunitas", !rd("src/app/panitia/page.tsx").includes('label="Anggota"'));
  check("dasbor fokus kerja: antrean pengajuan per kegiatan", rd("src/components/dashboard-worklist.tsx").includes('label="Pengajuan"') && rd("src/components/dashboard-worklist.tsx").includes("perlu ditinjau"));
}

console.log("== Antrean kerja panitia: badge = isi halaman tujuan ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const Q = await import("../src/lib/queries.ts");
  const EA = await import("../src/lib/event-archive.ts");

  const q = await Q.getActionQueue();
  check("getActionQueue mengembalikan active/archived/rows", typeof q.active === "number" && typeof q.archived === "number" && Array.isArray(q.rows));
  check("jumlah active = panjang rows", q.active === q.rows.length);
  check("antrean aktif hanya status yang menuntut tindakan", q.rows.every((s) => EA.NEEDS_ACTION.has(s.status)));
  const events = await Q.getAllEvents();
  const arsip = new Set(events.filter((e) => EA.isEventArchived(e)).map((e) => e.id));
  check("antrean aktif tidak memuat kegiatan arsip", q.rows.every((s) => !arsip.has(s.event_id)));

  const layout = rd("src/app/panitia/layout.tsx");
  check("badge navigasi pakai antrean aktif", layout.includes("pendingCount={queue.active}"));
  check("lonceng pakai antrean aktif", layout.includes("<NotifBell count={queue.active}"));
  check("layout tidak lagi memakai counts.pending untuk badge", !layout.includes("pendingCount={counts.pending}"));
  const notif = rd("src/app/panitia/notifikasi/page.tsx");
  check("halaman Notifikasi pakai antrean yang sama", notif.includes("{queue.active} pengajuan perlu ditinjau"));
  check("arsip tetap bisa ditemukan dari Notifikasi", notif.includes('/panitia/pengajuan?arsip=1'));
}

console.log("== Papan publik: tab kategori jujur ==");
{
  const fs = await import("node:fs");
  const board = fs.readFileSync("src/components/auction-board.tsx", "utf8");
  check("tab menghitung yang masih butuh bantuan", board.includes('i.status === "open" || i.status === "process"'));
  check("tab tidak lagi memakai flag is_open", !board.includes("list.filter((i) => i.is_open)"));
  const items = fs.readFileSync("src/components/panitia-items.tsx", "utf8");
  check("panel kebutuhan memakai rumus persentase bersama", items.includes("itemPercents(i).received"));
}

console.log("== Panel panitia: ringkas, tanpa mengulang halaman publik ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const SP = await import("../src/lib/spam.ts");

  const set = rd("src/app/panitia/pengaturan/page.tsx");
  check("batas form diambil dari konstanta, bukan angka tulis tangan", set.includes("{MAX_PER_WINDOW} pengajuan/jam"));
  check("tidak lagi menyebut batas 8/jam yang salah", !set.includes("8 pengajuan/jam"));
  check("konstanta rate limit = 20", SP.MAX_PER_WINDOW === 20);
  check("alur setujui lalu diterima dijelaskan benar", set.includes("Barang &amp; Patungan"));
  check("aturan publik dipindah ke tautan Tentang", set.includes('href="/tentang"'));
  check("konten publik Pengajian Rutin tidak lagi di Pengaturan", !set.includes("Pengajian Rutin"));
  check("target H-2 disebut di aturan kerja", set.includes("{FULFILLMENT_DEADLINE_LABEL}"));

  const barang = rd("src/app/panitia/barang/page.tsx");
  check("kartu target menyebut H-2 dan akhir hari", barang.includes("Target H-2:") && barang.includes("sampai 23.59 WIB"));
  check("kartu target memakai jam acara sebagai batas penyerahan", barang.includes("batas akhir penyerahan") && barang.includes("formatWIBDateTime(cutoff)"));
  check("tidak lagi menjanjikan H+2", !barang.includes("H+2"));
  check("peringatan target tetap membolehkan pemenuhan sebelum acara", barang.includes("target ${FULFILLMENT_DEADLINE_LABEL} terlewati, tetapi masih bisa dipenuhi sebelum acara dimulai"));
  check("peringatan setelah cutoff dibedakan dari target H-2", barang.includes("batas penyerahan saat acara dimulai sudah lewat"));
  check("peringatan hanya bila masih kurang", barang.includes("!allFulfilled && sisa > 0"));

  // Tidak ada paragraf penjelasan panjang yang mengulang halaman publik.
  for (const f of ["barang", "kebutuhan", "usulan", "informasi", "kegiatan", "laporan"]) {
    const src = rd(`src/app/panitia/${f}/page.tsx`);
    const sub = /<h1[^>]*>[\s\S]{0,200}?<\/h1>\s*<p[^>]*>([^<]{0,400})<\/p>/.exec(src);
    check(`subtitle ${f} ringkas (<= 80 huruf)`, !sub || sub[1].trim().length <= 80);
  }
  check("penjelasan meta antar-menu dibuang", !rd("src/components/panitia-events.tsx").includes("agar tiap menu tetap terpisah"));
}

console.log("== Catatan kebutuhan: bisa diketuk & tampil di publik ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");

  const note = rd("src/components/item-note.tsx");
  check("komponen catatan ada & client", note.includes('"use client"'));
  check("catatan dibuka lewat tombol", note.includes("onClick={() => setOpen(true)}"));
  check("memakai BottomSheet (pola yang sama dgn tombol bantu)", note.includes("<BottomSheet open={open}"));
  check("aksesibilitas: dialog + label item", note.includes('aria-haspopup="dialog"') && note.includes("aria-label={`Lihat catatan untuk ${name}`}"));
  check("teks catatan utuh, tidak dipotong", note.includes("whitespace-pre-line") && !note.includes("line-clamp") && !note.includes("truncate"));
  check("catatan kosong tidak menampilkan tombol", note.includes("if (!text) return null"));
  check("ada versi teks untuk dokumen", note.includes("export function ItemNoteText"));

  const card = rd("src/components/auction-card.tsx");
  check("kartu lelang menampilkan chip catatan", card.includes("<ItemNote"));
  check("kartu hanya bila catatan terisi", card.includes("item.note?.trim()"));
  check("kartu mengirim catatan & target ke sheet", card.includes("note={item.note}") && card.includes("targetLabel={item.target_label}"));
  check("chip catatan tidak mengubah tinggi kartu saat ditutup", card.includes('compact className="mt-1.5 self-start"'));

  const recap = rd("src/components/event-recap.tsx");
  check("rekap publik menampilkan catatan", recap.includes("<ItemNoteText note={item.note} />"));

  const form = rd("src/components/help-form.tsx");
  check("form bantu menampilkan catatan untuk barang & tenaga", form.includes("Catatan panitia") && form.includes("{item.note}"));
  check("catatan tidak lagi hanya di cabang tenaga", !form.includes("{item.note && <p className=\"mt-1 text-[12px] text-stone-400\">{item.note}</p>}"));

  const lacak = rd("src/app/lacak/[code]/page.tsx");
  check("resi lacak menampilkan catatan panitia", lacak.includes("Catatan panitia") && lacak.includes("sub.item_note"));
  check("SQLite resi membawa catatan item", rd("src/lib/queries.ts").includes("i.note AS item_note"));
  const sq = rd("src/lib/supabase-queries.ts");
  check("Supabase resi membawa catatan item", sq.includes("items(name, kind, target_label, unit, note)") && sq.includes("item_note: String(item.note"));

  const admin = rd("src/components/panitia-items.tsx");
  check("input catatan bisa multi-baris", admin.includes("<textarea") && admin.includes('name="note"'));
  check("panitia diberi tahu catatan tampil publik", admin.includes("chip <b>Catatan</b>"));

  // Aksi menyimpan catatan tetap utuh (batas 1000 huruf, dua mesin).
  const act = rd("src/lib/actions.ts");
  check("catatan item dibatasi 1000 huruf", (act.match(/get\("note"\) \|\| ""\)\.trim\(\)\.slice\(0, 1000\)/g) || []).length >= 4);
}

console.log("== Catatan item tersimpan & terbaca kembali (SQLite) ==");
{
  const A = await import("../src/lib/actions.ts");
  const Q = await import("../src/lib/queries.ts");
  const ev = (await Q.getActiveEvents())[0];
  const teks = "Ukuran 4x6 m.\nBisa lebih/kurang sesuai lapangan.";
  const dibuat = await A.addItemAction(null, fd({
    event_id: ev.id, name: "Uji Catatan Panitia", target_label: "2 Unit", unit: "Unit", note: teks, category: "barang",
  }));
  check("item dengan catatan berhasil dibuat", dibuat.ok === true);
  const items = await Q.getItemsWithStatus(ev.id);
  const uji = items.find((i) => i.name === "Uji Catatan Panitia");
  check("catatan terbaca kembali utuh (termasuk baris baru)", uji && uji.note === teks);
  check("item baru tetap masuk perhitungan progres", uji && uji.status === "open");

  const panjang = "x".repeat(1000);
  const ubah = await A.updateItemAction(null, fd({
    id: uji.id, name: "Uji Catatan Panitia", target_label: "2 Unit", unit: "Unit", note: panjang, category: "barang",
  }));
  check("catatan 1000 huruf diterima", ubah.ok === true);
  const setelah = (await Q.getItemsWithStatus(ev.id)).find((i) => i.id === uji.id);
  check("catatan 1000 huruf tersimpan utuh", setelah.note.length === 1000);

  // Kelebihan dipotong di batas, bukan menolak seluruh form.
  await A.updateItemAction(null, fd({
    id: uji.id, name: "Uji Catatan Panitia", target_label: "2 Unit", unit: "Unit", note: "y".repeat(1200), category: "barang",
  }));
  check("catatan kelebihan dipotong ke 1000", (await Q.getItemsWithStatus(ev.id)).find((i) => i.id === uji.id).note.length === 1000);

  // Catatan dikosongkan -> chip tidak boleh muncul.
  await A.updateItemAction(null, fd({
    id: uji.id, name: "Uji Catatan Panitia", target_label: "2 Unit", unit: "Unit", note: "   ", category: "barang",
  }));
  check("catatan spasi dianggap kosong", (await Q.getItemsWithStatus(ev.id)).find((i) => i.id === uji.id).note.trim() === "");

  // Resi lacak ikut membawa catatan item.
  await A.updateItemAction(null, fd({
    id: uji.id, name: "Uji Catatan Panitia", target_label: "2 Unit", unit: "Unit", note: "Bawa sebelum H-2", category: "barang",
  }));
  const sub = await A.submitHelpAction(null, fd({
    item_id: uji.id, nickname: "Penguji Catatan", contact: "081234567890", qty: 1, unit: "Unit",
  }));
  check("pengajuan pada item bercatatan berhasil", sub.ok === true && /^CGT-/.test(sub.code || ""));
  const tracked = await Q.getSubmissionByCode(sub.code);
  check("resi lacak membawa catatan item", tracked && tracked.item_note === "Bawa sebelum H-2");

  await A.deleteItemAction(uji.id);
  check("item uji dibersihkan", !(await Q.getItemsWithStatus(ev.id)).some((i) => i.id === uji.id));
  check("pengajuan anak ikut terhapus sesuai peringatan cascade", !(await Q.getSubmissionByCode(sub.code)));
}

console.log("== Jumlah tercatat mengalahkan label janji yang berbeda ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const IS = await import("../src/lib/item-status.ts");
  const L = IS.fulfillmentQtyLabel;
  const S = IS.staleQtyLabel;

  // Kasus nyata produksi: baner diajukan "2", yang dibuat & dipasang 1.
  const baner = { qty: 1, qty_label: "2" };
  check("baner: jumlah tercatat menang atas label", L(baner, "Baner") === "1 Baner");
  check("baner: label lama dilaporkan untuk panitia", S(baner, "Baner") === "2");

  // Label yang angkanya cocok & membawa keterangan harus DIPERTAHANKAN.
  check("merek tetap tampil (1 Pak Esse)", L({ qty: 1, qty_label: "1 Pak Esse" }, "Pak") === "1 Pak Esse");
  check("merek tetap tampil (4 Pak Samsu)", L({ qty: 4, qty_label: "4 Pak Samsu" }, "Pak") === "4 Pak Samsu");
  check("ukuran tetap tampil (5 Tabung 3 Kg)", L({ qty: 5, qty_label: "5 Tabung 3 Kg" }, "Tabung") === "5 Tabung 3 Kg");
  check("ribuan Indonesia tetap tampil", L({ qty: 1000, qty_label: "1.000 Pcs" }, "Pcs") === "1.000 Pcs");
  check("label cocok tidak dianggap basi", S({ qty: 1, qty_label: "1 Pak Esse" }, "Pak") === "");

  // Bantuan tanpa angka: label satu-satunya keterangan.
  check("tanpa angka: label dipakai apa adanya", L({ qty: null, qty_label: "Team Randegan" }, "Team") === "Team Randegan");
  check("tanpa angka: tidak ada label basi", S({ qty: null, qty_label: "Team Randegan" }, "Team") === "");
  check("label tanpa angka tidak dianggap bertentangan", L({ qty: 100, qty_label: "K" }, "Kg") === "K");
  check("label kosong -> jumlah tercatat", L({ qty: 1, qty_label: "" }, "Baner") === "1 Baner");
  check("label kosong & tanpa angka -> kosong", L({ qty: null, qty_label: "  " }, "Kg") === "");
  check("satuan kosong tetap rapi", L({ qty: 2, qty_label: "5" }, "") === "2");
  check("desimal dibulatkan rapi", L({ qty: 1.5, qty_label: "3" }, "Kg") === "1.5 Kg");

  // Kartu publik memakai helper yang sama.
  const rows = IS.computeItemsWithStatus(
    [{ id: 1, event_id: 1, kind: "barang", category: "barang", name: "Baner", target_qty: 1, target_label: "1", unit: "Baner", note: "", sort_order: 0, is_open: 1, created_at: "" }],
    [{ id: 1, item_id: 1, submission_id: 1, person_name: "AEP", qty: 1, qty_label: "2", note: "", received: 1, received_at: "2026-12-05 08:21:04", is_pic: 1, created_at: "" }],
    []
  );
  check("kartu: donatur menulis jumlah tercatat", rows[0].donors[0].qty_label === "1 Baner");
  check("kartu: progres tetap 1 Baner", rows[0].received_label === "1 Baner");
  check("kartu: angka donatur & progres tidak bertentangan", rows[0].donors[0].qty_label === rows[0].received_label);
  check("kartu: status terpenuhi", rows[0].status === "fulfilled");

  // Satu sumber untuk kartu, panel panitia, dan pesan WhatsApp.
  const goods = rd("src/components/panitia-goods.tsx");
  check("panel panitia memakai helper yang sama", goods.includes("const qtyText = fulfillmentQtyLabel(f, item.unit)"));
  check("panel panitia menampilkan label semula", goods.includes("(semula ditulis: {labelLama})"));
  check("pesan WA ikut jumlah yang benar", goods.includes("qty: qtyText"));
  const lacak = rd("src/app/lacak/[code]/page.tsx");
  check("resi menampilkan jumlah diterima panitia", lacak.includes('label="Diterima panitia"') && lacak.includes("fulfillmentQtyLabel("));
  check("resi hanya bila benar-benar diterima", lacak.includes("sub.received_flag === 1"));
  check("SQLite resi membawa jumlah diterima", rd("src/lib/queries.ts").includes("AS received_qty"));
  const sq = rd("src/lib/supabase-queries.ts");
  check("Supabase resi membawa jumlah diterima", sq.includes("received_qty:") && sq.includes("received_flag:"));
  check("Supabase tidak lagi membatasi ke is_pic saja", sq.includes('.select("person_name, is_pic, qty, qty_label, received")'));
}

console.log("== Resi: jumlah diterima vs janji awal (SQLite) ==");
{
  const A = await import("../src/lib/actions.ts");
  const Q = await import("../src/lib/queries.ts");
  const ev = (await Q.getActiveEvents())[0];
  await A.addItemAction(null, fd({ event_id: ev.id, name: "Uji Jumlah Belum Diterima", target_label: "5 Pcs", unit: "Pcs", category: "barang" }));
  const belumItem = (await Q.getItemsWithStatus(ev.id)).find((i) => i.name === "Uji Jumlah Belum Diterima");
  await A.addFulfillmentAction(null, fd({ item_id: belumItem.id, person_name: "Belum Diterima", qty_label: "Secukupnya" }));
  const belum = (await Q.getFulfillments(belumItem.id))[0];
  const belumBefore = await A.setFulfillmentQtyAction(belum.id, "3");
  check("jumlah nyata ditolak sebelum penerimaan fisik", belumBefore.ok === false);
  check("jumlah catatan belum diterima tidak berubah", (await Q.getFulfillments(belumItem.id))[0].qty == null);
  await A.deleteItemAction(belumItem.id);

  await A.addItemAction(null, fd({ event_id: ev.id, name: "Uji Baner", target_label: "1 Baner", unit: "Baner", category: "barang" }));
  const item = (await Q.getItemsWithStatus(ev.id)).find((i) => i.name === "Uji Baner");
  // Anggota menjanjikan "2" lewat label teks.
  const sub = await A.submitHelpAction(null, fd({ item_id: item.id, nickname: "Penguji Baner", contact: "081234567899", qty: 2, unit: "Baner" }));
  check("pengajuan baner terkirim", sub.ok === true);
  await A.decideSubmissionAction(sub.id, "approved", "");
  await A.decideSubmissionAction(sub.id, "done", "");
  const f = (await Q.getFulfillments(item.id))[0];
  // Panitia mencatat jumlah nyata = 1 (yang dibuat & dipasang).
  const catat = await A.setFulfillmentQtyAction(f.id, "1");
  check("panitia mencatat jumlah nyata 1", catat.ok === true);
  const tracked = await Q.getSubmissionByCode(sub.code);
  check("resi: janji awal tetap terlihat", tracked.qty_label === "2 Baner" || tracked.qty_label === "2");
  check("resi: jumlah diterima = 1", tracked.received_qty === 1);
  check("resi: ditandai sudah diterima", tracked.received_flag === 1);
  const rows = await Q.getItemsWithStatus(ev.id);
  const uji = rows.find((i) => i.id === item.id);
  check("kartu: donatur & progres sama-sama 1 Baner", uji.donors[0].qty_label === "1 Baner" && uji.received_label === "1 Baner");
  check("kartu: terpenuhi walau janji awal 2", uji.status === "fulfilled");
  await A.deleteItemAction(item.id);
  check("item uji dibersihkan", !(await Q.getItemsWithStatus(ev.id)).some((i) => i.id === item.id));
}

console.log("== Edit data donatur: validasi & wording (murni) ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const DE = await import("../src/lib/donor-edit.ts");

  // Nama wajib; jumlah boleh tanpa angka asal ada keterangan.
  check("nama kosong ditolak", DE.parseFulfillmentEdit({ person_name: "  ", qty: 1 }, { unit: "Kg", currentItemId: 1, hasSubmission: false }).ok === false);
  check("tanpa jumlah & tanpa keterangan ditolak", DE.parseFulfillmentEdit({ person_name: "Aep", qty: "", qty_label: "" }, { unit: "Kg", currentItemId: 1, hasSubmission: false }).ok === false);
  const tanpaAngka = DE.parseFulfillmentEdit({ person_name: "H ARIS", qty: "", qty_label: "Team Randegan" }, { unit: "Team", currentItemId: 1, hasSubmission: false });
  check("bantuan tanpa angka boleh", tanpaAngka.ok === true && tanpaAngka.value.patch.qty === null && tanpaAngka.value.patch.qty_label === "Team Randegan");
  const labelKosong = DE.parseFulfillmentEdit({ person_name: "Aep", qty: "1", qty_label: "" }, { unit: "Baner", currentItemId: 1, hasSubmission: false });
  check("label kosong dibangun dari jumlah + satuan", labelKosong.value.patch.qty_label === "1 Baner");
  const ribuan = DE.parseFulfillmentEdit({ person_name: "Aep", qty: "1.000", qty_label: "" }, { unit: "Pcs", currentItemId: 1, hasSubmission: false });
  check("ribuan Indonesia terbaca 1000", ribuan.value.patch.qty === 1000);
  check("jumlah negatif ditolak", DE.parseFulfillmentEdit({ person_name: "Aep", qty: "-3" }, { unit: "Kg", currentItemId: 1, hasSubmission: false }).ok === false);
  check("jumlah nol berlabel ditolak", DE.parseFulfillmentEdit({ person_name: "Aep", qty: "0", qty_label: "2 karung" }, { unit: "Kg", currentItemId: 1, hasSubmission: false }).ok === false);
  check("label-only yang menyatakan nol ditolak", DE.parseFulfillmentEdit({ person_name: "Aep", qty: "", qty_label: "0 Kg" }, { unit: "Kg", currentItemId: 1, hasSubmission: false }).ok === false);
  check("label angka otomatis mengikuti satuan tujuan", DE.rebaseGeneratedQtyLabel("5 Kg", 5, "Kg", "Dus") === "5 Dus");
  check("format ribuan otomatis juga mengikuti satuan tujuan", DE.rebaseGeneratedQtyLabel("1.000 Kg", 1000, "Kg", "Dus") === "1000 Dus");
  check("label deskriptif dipertahankan saat pindah", DE.rebaseGeneratedQtyLabel("2 karung", 5, "Kg", "Dus") === "2 karung");

  // Kontak hanya wajib bila catatan terhubung ke pengajuan.
  check("catatan manual tidak minta kontak", DE.parseFulfillmentEdit({ person_name: "Rendi", qty: 100, qty_label: "K" }, { unit: "Kg", currentItemId: 1, hasSubmission: false }).value.contact === null);
  check("kontak kosong boleh (pengajuan lama tanpa nomor)", DE.parseFulfillmentEdit({ person_name: "Aep", qty: 1, contact: "" }, { unit: "Baner", currentItemId: 1, hasSubmission: true }).ok === true);
  check("kontak terlalu pendek ditolak", DE.parseFulfillmentEdit({ person_name: "Aep", qty: 1, contact: "0812" }, { unit: "Baner", currentItemId: 1, hasSubmission: true }).ok === false);
  check("kontak valid diterima", DE.parseFulfillmentEdit({ person_name: "Aep", qty: 1, contact: "081234567890" }, { unit: "Baner", currentItemId: 1, hasSubmission: true }).value.contact === "081234567890");

  // Pengajuan tenaga wajib waktu tersedia.
  check("tenaga: menghapus waktu yang sudah ada ditolak", DE.parseSubmissionEdit({ nickname: "Aep", contact: "081234567890", qty_label: "Siap membantu", availability: "" }, { isTenaga: true, fallbackUnit: "Orang", hadAvailability: true }).ok === false);
  check("tenaga lama tanpa waktu tetap bisa disunting", DE.parseSubmissionEdit({ nickname: "H ARIS", contact: "", qty_label: "Team Randegan" }, { isTenaga: true, fallbackUnit: "Team", hadAvailability: false }).ok === true);
  check("tenaga dengan waktu diterima", DE.parseSubmissionEdit({ nickname: "Aep", contact: "081234567890", qty_label: "Siap membantu", availability: "Sabtu 07.00-12.00" }, { isTenaga: true, fallbackUnit: "Orang", hadAvailability: false }).ok === true);
  check("satuan kosong pakai satuan item", DE.parseSubmissionEdit({ nickname: "Aep", contact: "081234567890", qty: 5 }, { isTenaga: false, fallbackUnit: "Dus", hadAvailability: false }).value.unit === "Dus");

  // Wording audit spesifik, bukan sekadar "diperbarui".
  const ch = DE.fulfillmentChanges({ person_name: "AEP", qty: 2, qty_label: "2", note: "", item_id: 5 }, { person_name: "AEP", qty: 1, qty_label: "1 Baner", note: "", item_id: 5 });
  check("audit menyebut perubahan jumlah", DE.describeEdit(ch).includes('jumlah "2" menjadi "1"'));
  check("audit menyebut perubahan keterangan", DE.describeEdit(ch).includes("keterangan jumlah"));
  check("tanpa perubahan -> wording khusus", DE.describeEdit([]).includes("tanpa mengubah isi"));
  check("audit pindah kebutuhan disebut", DE.fulfillmentChanges({ person_name: "A", qty: 1, qty_label: "1", note: "", item_id: 5 }, { person_name: "A", qty: 1, qty_label: "1", note: "", item_id: 9 }, { itemLabel: "Gula Pasir" }).some((c) => c.includes("dipindah ke Gula Pasir")));

  // Aturan sinkron jumlah: hanya sebelum diterima fisik.
  check("belum diterima -> jumlah boleh diselaraskan", DE.maySyncQty(false) === true);
  check("sudah diterima -> jumlah terverifikasi tidak ditimpa", DE.maySyncQty(true) === false);
  check("nama publik bernama ikut koreksi nama", DE.publicNameAfterEdit(1, "Nama Lama", "Nama Baru") === "Nama Baru");
  check("nama anonim tetap Hamba Allah", DE.publicNameAfterEdit(1, "Hamba Allah", "Nama Privat") === "Hamba Allah");
  check("pilihan tersembunyi tetap tersembunyi", DE.publicNameAfterEdit(0, "", "Nama Privat") === "");

  // Satu sumber aturan untuk kedua backend.
  const dm = rd("src/lib/donor-mutations.ts");
  check("SQLite memakai aturan sinkron yang sama", dm.includes("maySyncQty(f.received === 1)"));
  check("SQLite menjaga transaksi", dm.includes("BEGIN IMMEDIATE") && dm.includes("ROLLBACK"));
  check("pindah kebutuhan melepas PJ", dm.includes("moved ? 0 : f.is_pic"));
  const sql = rd("supabase/migrations/20261205112038_edit_donatur.sql");
  check("RPC Supabase menjaga jumlah terverifikasi", sql.includes("v_sync_qty := not f.received"));
  check("RPC Supabase melepas PJ saat pindah", sql.includes("case when v_moved then false else f.is_pic end"));
  check("RPC Supabase membatasi pindah satu kegiatan", sql.includes("v_event_asal is distinct from v_event_tujuan"));
  check("RPC Supabase menyelaraskan satuan saat pindah", sql.includes("case when v_moved and p_unit is not null then p_unit else s.unit end"));
  check("SQLite menyelaraskan satuan saat pindah", dm.includes("moved && targetUnit != null ? targetUnit : s.unit"));
  check("RPC hanya untuk service-role", sql.includes("grant execute on function public.panitia_update_fulfillment") && sql.includes("to service_role"));
  const publicNameMigration = rd("supabase/migrations/20261208132444_sync_nama_publik_donatur.sql");
  check("migrasi memulihkan nama publik bernama yang tertinggal", publicNameMigration.includes("set public_name = nickname") && publicNameMigration.includes("set public_name = person_name"));
  check("migrasi mempertahankan Hamba Allah", publicNameMigration.includes("btrim(s.public_name) <> 'Hamba Allah'"));
  check("RPC Supabase ikut menyimpan nama publik", publicNameMigration.includes("public_name = coalesce(v_public_name, '')"));
  const allocationGuard = rd("supabase/migrations/20261209002737_guard_cash_linked_fulfillment_delete.sql");
  check("migrasi Supabase melarang hapus bukti penerimaan tertaut", allocationGuard.includes("before delete on public.fulfillments") && allocationGuard.includes("old.cash_allocation_id is not null"));
  check("RPC unlink Supabase mencatat alasan dalam transaksi yang sama", allocationGuard.includes("panitia_unlink_cash_allocation") && allocationGuard.includes("status_logs") && allocationGuard.includes("v_reason"));
  check("RPC hapus fulfillment menolak tautan dana", allocationGuard.includes("if f.cash_allocation_id is not null") && allocationGuard.includes("Lepas tautan dengan alasan"));
  const gx = rd("src/components/panitia-goods.tsx");
  check("panel Barang punya tombol edit donatur", gx.includes("<EditTrigger onClick={() => setEditFor(f)} />"));
  check("form edit di-remount per donatur", gx.includes("key={editFor.id}"));
  check("daftar penyerahan dan aksi dibuka per item", gx.includes("aria-controls={`penyerahan-${item.id}`}") && gx.includes("hidden={!detail}"));
  check("filter dibatasi jelas ke penyerahan menunggu", gx.includes("Ada penyerahan menunggu") && gx.includes("item tanpa donatur tetap ada di “Semua item”"));
  const donorEdit = rd("src/components/donor-edit.tsx");
  check("form pengajuan hanya menampilkan waktu untuk tenaga", donorEdit.includes("{isTenaga && (") && donorEdit.includes("Waktu tersedia"));
  check("form edit menjelaskan beda kesediaan dan penerimaan", donorEdit.includes("Jumlah diterima") && donorEdit.includes("Jumlah kesediaan") && donorEdit.includes("Jumlah janji awal"));
  check("form edit menunjukkan izin nama publik yang dipertahankan", donorEdit.includes("PublicVisibilitySummary") && donorEdit.includes("Nama pada catatan publik"));
  check("form edit menunjukkan sumber alokasi tanpa mengubah buku uang", donorEdit.includes("Barang dari Infaq Dana?") && donorEdit.includes("buku uang"));
  check("form edit menampilkan satuan tujuan saat donatur dipindah", donorEdit.includes("selectedItem.unit") && donorEdit.includes("angka tidak dikonversi otomatis"));
  check("form edit hanya menawarkan kebutuhan sejenis", gx.includes("rows.filter((r) => r.item.kind === item.kind)"));
  check("UI mengarahkan unlink sebelum menghapus catatan tertaut", gx.includes("Lepas tautan dengan alasan terlebih dahulu"));
  const itemForm = rd("src/components/panitia-items.tsx");
  check("UI mengunci perpindahan barang/tenaga setelah ada data", itemForm.includes("disabled={kindLocked && (c === \"tenaga\") !== currentKindIsTenaga}") && itemForm.includes("kategori lain pada jenis yang sama tetap bisa dipilih"));
  const sx = rd("src/components/panitia-submissions.tsx");
  check("kartu pengajuan punya edit atas nama donatur", sx.includes('label="Edit atas nama donatur"'));
}

console.log("== Edit donatur: sinkron dua tabel & jejak audit (SQLite) ==");
{
  const A = await import("../src/lib/actions.ts");
  const Q = await import("../src/lib/queries.ts");
  const SL = await import("../src/lib/status-log.ts");
  const ev = (await Q.getActiveEvents())[0];
  await A.addItemAction(null, fd({ event_id: ev.id, name: "Uji Edit Beras", target_label: "40 Kg", unit: "Kg", category: "sembako" }));
  await A.addItemAction(null, fd({ event_id: ev.id, name: "Uji Edit Gula", target_label: "10 Kg", unit: "Kg", category: "sembako" }));
  await A.addItemAction(null, fd({ event_id: ev.id, name: "Uji Edit Satuan Beda", target_label: "10 Dus", unit: "Dus", category: "barang" }));
  await A.addItemAction(null, fd({ event_id: ev.id, name: "Uji Edit Tenaga", target_label: "2 Orang", unit: "Orang", category: "tenaga" }));
  const items = await Q.getItemsWithStatus(ev.id);
  const beras = items.find((i) => i.name === "Uji Edit Beras");
  const gula = items.find((i) => i.name === "Uji Edit Gula");
  const bedaSatuan = items.find((i) => i.name === "Uji Edit Satuan Beda");
  const tenagaTujuan = items.find((i) => i.name === "Uji Edit Tenaga");

  const sub = await A.submitHelpAction(null, fd({ item_id: beras.id, nickname: "Nama Salah", qty: 20, unit: "Kg", contact: "081234567890" }));
  check("pengajuan uji terkirim", sub.ok === true);
  const kindChange = await A.updateItemAction(null, fd({ id: beras.id, name: beras.name, target_label: beras.target_label, unit: beras.unit, category: "tenaga" }));
  check("jenis barang tidak bisa diubah setelah ada pengajuan", kindChange.ok === false && /Jenis kebutuhan tidak bisa diubah/.test(kindChange.error));
  check("jenis item tetap barang setelah perubahan ditolak", (await Q.getItemsWithStatus(ev.id)).find((i) => i.id === beras.id).kind === "barang");
  const categoryChange = await A.updateItemAction(null, fd({ id: beras.id, name: beras.name, target_label: beras.target_label, unit: beras.unit, category: "barang" }));
  check("kategori dapat diubah selama jenis barang/tenaga tetap sama", categoryChange.ok === true && (await Q.getItemsWithStatus(ev.id)).find((i) => i.id === beras.id).kind === "barang");
  // Data barang seharusnya tidak menampilkan kolom waktu tersedia, tetapi nilai
  // lama tetap dipertahankan jika ada.
  getDb().prepare("UPDATE submissions SET availability=? WHERE id=?").run("Data lama", sub.id);

  // Sunting pengajuan SEBELUM disetujui: nama & jumlah berubah, belum ada pemenuhan.
  let e = await A.updateSubmissionAction(null, fd({ id: sub.id, nickname: "Nama Benar", qty: 25, qty_label: "25 Kg", unit: "Kg", contact: "081299998888", message: "diantar Sabtu" }));
  check("edit pengajuan menunggu berhasil", e.ok === true);
  let tracked = await Q.getSubmissionByCode(sub.code);
  check("nama pengajuan diperbarui", tracked.nickname === "Nama Benar");
  check("nama publik pengajuan ikut diperbarui", tracked.public_name === "Nama Benar");
  check("jumlah pengajuan diperbarui", tracked.qty === 25);
  check("kontak pengajuan diperbarui", tracked.contact === "081299998888");
  check("edit barang mempertahankan waktu tersedia lama", tracked.availability === "Data lama");

  // Setujui -> catatan pemenuhan dibuat dari data terbaru.
  await A.decideSubmissionAction(sub.id, "approved", "");
  let f = (await Q.getFulfillments(beras.id))[0];
  check("pemenuhan memakai nama terbaru", f.person_name === "Nama Benar");
  check("pemenuhan memakai jumlah terbaru", f.qty === 25);
  let publicRows = await Q.getItemsWithStatus(ev.id, "public");
  check("nama donatur tampak di kartu publik", publicRows.find((i) => i.id === beras.id).donors.some((d) => d.name === "Nama Benar"));

  // Edit catatan donatur SEBELUM diterima: jumlah ikut ke pengajuan (masih satu angka kesediaan).
  e = await A.updateFulfillmentAction(null, fd({ id: f.id, person_name: "Nama Final", qty: 30, qty_label: "30 Kg", note: "diantar 10 Des", contact: "081211112222", item_id: beras.id }));
  check("edit catatan donatur berhasil", e.ok === true);
  f = (await Q.getFulfillments(beras.id))[0];
  tracked = await Q.getSubmissionByCode(sub.code);
  check("nama selaras ke pengajuan", f.person_name === "Nama Final" && tracked.nickname === "Nama Final");
  check("nama publik fulfillment ikut koreksi", f.public_name === "Nama Final" && tracked.public_name === "Nama Final");
  publicRows = await Q.getItemsWithStatus(ev.id, "public");
  check("nama baru langsung keluar pada data halaman publik", publicRows.find((i) => i.id === beras.id).donors.some((d) => d.name === "Nama Final"));
  check("kontak selaras ke pengajuan", tracked.contact === "081211112222");
  check("jumlah selaras sebelum diterima", f.qty === 30 && tracked.qty === 30);
  check("catatan panitia tersimpan", f.note === "diantar 10 Des");

  // Tandai diterima, lalu koreksi jumlah nyata menjadi 12.
  await A.toggleReceivedAction(f.id, true);
  e = await A.updateFulfillmentAction(null, fd({ id: f.id, person_name: "Nama Final", qty: 12, qty_label: "12 Kg", note: "diantar 10 Des", contact: "081211112222", item_id: beras.id }));
  check("koreksi jumlah diterima berhasil", e.ok === true);
  f = (await Q.getFulfillments(beras.id))[0];
  tracked = await Q.getSubmissionByCode(sub.code);
  check("jumlah terverifikasi berubah", f.qty === 12);
  check("janji awal TIDAK ditimpa setelah diterima", tracked.qty === 30);
  check("resi menunjukkan jumlah diterima", tracked.received_qty === 12 && tracked.received_flag === 1);
  let rows = await Q.getItemsWithStatus(ev.id);
  check("progres ikut jumlah terkoreksi", rows.find((i) => i.id === beras.id).received_label === "12 Kg");

  // Edit pengajuan SETELAH diterima: nama ikut, jumlah terverifikasi tetap.
  e = await A.updateSubmissionAction(null, fd({ id: sub.id, nickname: "Nama Resi", qty: 99, qty_label: "99 Kg", unit: "Kg", contact: "081211112222", message: "diantar Sabtu" }));
  check("edit pengajuan selesai berhasil", e.ok === true);
  f = (await Q.getFulfillments(beras.id))[0];
  check("nama ikut ke catatan penerimaan", f.person_name === "Nama Resi");
  check("nama publik ikut setelah edit pengajuan diterima", f.public_name === "Nama Resi" && (await Q.getSubmissionByCode(sub.code)).public_name === "Nama Resi");
  check("jumlah terverifikasi tidak ditimpa janji", f.qty === 12);
  rows = await Q.getItemsWithStatus(ev.id);
  check("progres tetap 12 Kg", rows.find((i) => i.id === beras.id).received_label === "12 Kg");

  // Jejak audit tercatat dan bisa dibaca donatur.
  const logs = await SL.getStatusLogs("submission", sub.id);
  check("jejak audit suntingan tercatat", logs.some((l) => l.note.includes("Disunting panitia")));
  check("jejak audit menyebut aktor panitia", logs.filter((l) => l.note.includes("Disunting panitia")).every((l) => l.actor === "panitia"));
  const before = logs.length;
  e = await A.updateSubmissionAction(null, fd({ id: sub.id, nickname: "Nama Resi", qty: 99, qty_label: "99 Kg", unit: "Kg", contact: "081211112222", message: "diantar Sabtu" }));
  check("simpan tanpa perubahan diterima", e.ok === true);
  check("tanpa perubahan tidak menambah log", (await SL.getStatusLogs("submission", sub.id)).length === before);

  // Pindah kebutuhan dalam satu kegiatan: PJ dilepas, satuan ikut item tujuan.
  await A.setPicAction(beras.id, f.id);
  f = (await Q.getFulfillments(beras.id))[0];
  check("PJ ditetapkan sebelum pindah", f.is_pic === 1);
  e = await A.updateFulfillmentAction(null, fd({ id: f.id, person_name: "Nama Resi", qty: 12, qty_label: "", note: "", contact: "081211112222", item_id: gula.id }));
  check("pindah kebutuhan berhasil", e.ok === true);
  check("catatan hilang dari item asal", (await Q.getFulfillments(beras.id)).length === 0);
  const pindah = (await Q.getFulfillments(gula.id))[0];
  check("catatan muncul di item tujuan", pindah != null && pindah.id === f.id);
  check("PJ dilepas saat pindah", pindah.is_pic === 0);
  check("label memakai satuan item tujuan", pindah.qty_label === "12 Kg");
  check("satuan pengajuan ikut item tujuan", (await Q.getSubmissionByCode(sub.code)).unit === "Kg");
  tracked = await Q.getSubmissionByCode(sub.code);
  check("pengajuan ikut pindah item", tracked.item_name === "Uji Edit Gula");
  rows = await Q.getItemsWithStatus(ev.id);
  check("progres item asal kembali nol", rows.find((i) => i.id === beras.id).received_qty === 0);
  check("progres item tujuan bertambah", rows.find((i) => i.id === gula.id).received_qty === 12);

  // Pindah ke unit berbeda menjaga keterangan otomatis tetap sesuai item tujuan.
  e = await A.updateFulfillmentAction(null, fd({ id: pindah.id, person_name: "Nama Resi", qty: 12, qty_label: "12 Kg", note: "", contact: "081211112222", item_id: bedaSatuan.id }));
  check("pindah ke kebutuhan dengan satuan berbeda berhasil", e.ok === true);
  check("label angka mengikuti satuan tujuan tanpa konversi angka", (await Q.getFulfillments(bedaSatuan.id))[0].qty_label === "12 Dus");
  check("satuan pengajuan ikut satuan tujuan baru", (await Q.getSubmissionByCode(sub.code)).unit === "Dus");

  // Pindah lintas kegiatan ditolak.
  const ev2 = (await Q.getAllEvents()).find((x) => x.id !== ev.id);
  const other = (await Q.getItemsWithStatus(ev2.id))[0];
  e = await A.updateFulfillmentAction(null, fd({ id: pindah.id, person_name: "Nama Resi", qty: 12, qty_label: "12 Dus", note: "", contact: "081211112222", item_id: other.id }));
  check("pindah lintas kegiatan ditolak", e.ok === false);
  check("catatan tetap di item semula", (await Q.getFulfillments(bedaSatuan.id)).length === 1);
  e = await A.updateFulfillmentAction(null, fd({ id: pindah.id, person_name: "Nama Resi", qty: 12, qty_label: "12 Dus", note: "", contact: "081211112222", item_id: tenagaTujuan.id }));
  check("pindah antarjenis barang ke tenaga ditolak", e.ok === false);
  check("catatan tetap pada jenis kebutuhan semula", (await Q.getFulfillments(bedaSatuan.id)).length === 1);

  // Validasi id & guard.
  check("id tidak valid ditolak", (await A.updateFulfillmentAction(null, fd({ id: 0, person_name: "X", qty: 1 }))).ok === false);
  check("id hantu ditolak", (await A.updateFulfillmentAction(null, fd({ id: 999999, person_name: "X", qty: 1 }))).ok === false);
  check("pengajuan hantu ditolak", (await A.updateSubmissionAction(null, fd({ id: 999999, nickname: "X", contact: "081234567890", qty: 1 }))).ok === false);
  const jar2 = globalThis.__cookieJar;
  jar2.clear();
  check("edit tanpa login ditolak", (await A.updateFulfillmentAction(null, fd({ id: pindah.id, person_name: "X", qty: 1 }))).ok === false);
  check("edit pengajuan tanpa login ditolak", (await A.updateSubmissionAction(null, fd({ id: sub.id, nickname: "X", contact: "081234567890", qty: 1 }))).ok === false);
  try { await A.loginAction(null, fd({ password: "cigatas-berbagi" })); } catch {}

  // Catatan manual (tanpa pengajuan) tetap bisa disunting & punya jejak sendiri.
  await A.addFulfillmentAction(null, fd({ item_id: gula.id, person_name: "Manual Salah", qty: 3, qty_label: "3 Kg" }));
  const manual = (await Q.getFulfillments(gula.id)).find((x) => x.submission_id == null);
  e = await A.updateFulfillmentAction(null, fd({ id: manual.id, person_name: "Manual Benar", qty: 4, qty_label: "4 Kg", note: "titip masjid" }));
  check("catatan manual bisa disunting", e.ok === true);
  const manualAfter = (await Q.getFulfillments(gula.id)).find((x) => x.id === manual.id);
  check("nama manual diperbarui", manualAfter.person_name === "Manual Benar" && manualAfter.qty === 4);
  check("nama publik catatan manual ikut koreksi", manualAfter.public_name === "Manual Benar");
  publicRows = await Q.getItemsWithStatus(ev.id, "public");
  check("nama manual yang dikoreksi terlihat di halaman publik", publicRows.find((i) => i.id === gula.id).donors.some((d) => d.name === "Manual Benar"));
  const mlogs = await SL.getStatusLogs("fulfillment", manual.id);
  check("catatan manual punya jejak audit sendiri", mlogs.length > 0 && mlogs[0].actor === "panitia");

  await A.deleteItemAction(beras.id);
  await A.deleteItemAction(gula.id);
  await A.deleteItemAction(bedaSatuan.id);
  await A.deleteItemAction(tenagaTujuan.id);
  check("item uji edit dibersihkan", !(await Q.getItemsWithStatus(ev.id)).some((i) => i.name.startsWith("Uji Edit")));
}

console.log("== Audit lanjutan: stepper, terima manual, dan pengumuman ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const A = await import("../src/lib/actions.ts");
  const Q = await import("../src/lib/queries.ts");

  // Ringkasan dashboard: catatan manual ikut antrean per kegiatan, tanpa stepper kegiatan pilihan.
  const dash = rd("src/app/panitia/page.tsx");
  check("dashboard memakai ringkasan antrean per kegiatan", dash.includes("getItemsWithStatusForEvents") && dash.includes("summarizeDashboardEventWork"));

  // Terima/batal pada catatan manual: baca+tulis dalam transaksi & lapor bila 0 baris.
  const sm = rd("src/lib/submission-mutations.ts");
  check("terima manual SQLite ditransaksikan", sm.includes('db.exec("BEGIN IMMEDIATE");\n  let changed = 0;'));
  check("terima manual lapor bila baris hilang", sm.includes('if (changed === 0) return fail'));
  check("terima manual Supabase lapor bila baris hilang", sm.includes('if (!upData || upData.length === 0) return fail'));

  // Perilaku nyata: catatan manual diterima lalu dibatalkan, tanggal ikut bersih.
  const ev = (await Q.getActiveEvents())[0];
  await A.addItemAction(null, fd({ event_id: ev.id, name: "Uji Audit Manual", target_label: "5 Kg", unit: "Kg", category: "sembako" }));
  const item = (await Q.getItemsWithStatus(ev.id)).find((i) => i.name === "Uji Audit Manual");
  await A.addFulfillmentAction(null, fd({ item_id: item.id, person_name: "Manual Audit", qty: 5, qty_label: "5 Kg" }));
  const dashboardItem = (await Q.getItemsWithStatusForEvents([ev.id])).find((row) => row.id === item.id);
  check("dashboard massal menghitung catatan manual belum diterima", dashboardItem?.delivery_count === 1 && dashboardItem.received_count === 0);
  const f = (await Q.getFulfillments(item.id))[0];
  check("catatan manual belum diterima", f.received === 0);
  check("terima manual berhasil", (await A.toggleReceivedAction(f.id, true)).ok === true);
  let after = (await Q.getFulfillments(item.id))[0];
  check("tanggal penerimaan terisi", after.received === 1 && after.received_at != null);
  check("batal terima manual berhasil", (await A.toggleReceivedAction(f.id, false)).ok === true);
  after = (await Q.getFulfillments(item.id))[0];
  check("tanggal penerimaan dibersihkan", after.received === 0 && after.received_at == null);
  check("catatan hantu ditolak", (await A.toggleReceivedAction(999999, true)).ok === false);

  // Pengumuman: image_path null pada baris lama tidak boleh membuat aksi crash.
  const acts = rd("src/lib/actions.ts");
  check("image_path null aman", acts.includes('old?.image_path?.startsWith("/api/uploads/")'));
  check("id tujuan edit divalidasi sebelum kueri", acts.includes('if (!validId(targetId)) return fail'));

  await A.deleteItemAction(item.id);
  check("item uji audit dibersihkan", !(await Q.getItemsWithStatus(ev.id)).some((i) => i.name === "Uji Audit Manual"));
}

console.log("== Kerapian kartu Android: badge utuh, donatur ringkas, progres jelas ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const card = rd("src/components/auction-card.tsx");
  const ui = rd("src/components/ui.tsx");
  const dl = rd("src/components/donor-list.tsx");

  // 1. Badge status: tulisan lengkap, ukuran responsif, tidak pernah dipotong.
  const chip = ui.slice(ui.indexOf("export function ItemStatusChip"), ui.indexOf("export function SubmissionStatusChip"));
  check("badge status punya ukuran responsif", chip.includes('size?: "sm" | "md"') && chip.includes("sm:text-[11px]"));
  check("badge status tidak dipotong", chip.includes("whitespace-nowrap") && !chip.includes("truncate"));
  check("badge status tidak menyusut sampai teks pecah", chip.includes("shrink-0"));
  check("kartu memakai badge bersama (bukan gaya ganda)", card.includes('<ItemStatusChip status={item.status} size="sm"') && !card.includes("STATUS_STYLE"));
  check("baris badge boleh turun baris, bukan terpotong", card.includes('className="flex flex-wrap items-center gap-x-2 gap-y-1.5"'));
  check("ikon kartu mengecil dulu di HP", card.includes('className="h-8 w-8 shrink-0 sm:h-10 sm:w-10"'));
  check("tidak ada truncate/line-clamp di kartu lelang", !card.includes("truncate") && !card.includes("line-clamp"));
  check("nama item & target ditulis utuh", (card.match(/break-words/g) ?? []).length >= 2);
  check("label status tetap satu sumber", rd("src/lib/types.ts").includes('process: "Dalam proses"'));

  // 2. Progres: bar tetap, dua angka tidak bertabrakan, warna dibedakan.
  check("kartu tetap memakai CommitBar", card.includes("<CommitBar committed={barCommitted} received={barReceived} max={barMax} />"));
  check("legenda progres boleh turun baris", card.includes('className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] font-bold"'));
  check("tiap angka progres utuh (tidak pecah di tengah)", (card.match(/whitespace-nowrap/g) ?? []).length >= 2);
  check("angka progres selebar tetap", (card.match(/tabular-nums/g) ?? []).length >= 2);
  check("komitmen diberi swatch emas", card.includes("rounded-full bg-amber-300"));
  check("diterima diberi swatch hijau", card.includes("rounded-full bg-gradient-to-r from-emerald-700 to-emerald-500"));
  check("rincian jumlah tetap tampil", card.includes("komitmen ·") && card.includes("penyerahan diterima"));

  // 3. Donatur & patungan: maksimal 2–3 di kartu, sisanya lewat "Lihat semua".
  check("daftar donatur komponen client", dl.includes('"use client"'));
  check("kartu hanya menampilkan 1 nama", dl.includes("const INLINE_LIMIT = 1") && dl.includes("urut.slice(0, Math.max(1, limit))"));
  check("yang tampil adalah PJ, bukan sekadar urutan pertama", dl.includes("donors.find((d) => d.is_pic) ?? donors[0]"));
  check("PJ ditaruh paling depan tanpa menghapus yang lain", dl.includes("const urut = [utama, ...donors.filter((d) => d !== utama)]"));
  check("jumlah nama di kartu bisa diatur", dl.includes("limit = INLINE_LIMIT"));
  check("tombol Lihat semua hanya bila ada sisanya", dl.includes("hidden > 0 &&") && dl.includes("Lihat semua ({donors.length})"));
  check("Lihat semua membuka bottom sheet", dl.includes("<BottomSheet open={open}") && dl.includes('aria-haspopup="dialog"'));
  check("tombol punya label aksesibel", dl.includes("aria-label={`Lihat semua ${donors.length} donatur untuk ${itemName}`}"));
  check("nama & keterangan donatur tidak dipotong", !dl.includes("truncate") && !dl.includes("line-clamp") && (dl.match(/break-words/g) ?? []).length >= 4);
  check("keterangan komitmen multi-baris tetap utuh", (dl.match(/whitespace-pre-line/g) ?? []).length >= 2);
  check("jumlah/komitmen tetap tampil di kartu", dl.includes("{d.qty_label}"));
  check("sheet memuat semua donatur", dl.includes("{donors.map((d, i) => ("));
  check("status terima dibedakan di sheet", dl.includes("Diterima panitia") && dl.includes("Menunggu penyerahan"));
  check("PJ tetap ditandai", dl.includes("<Crown") && dl.includes("<PjLabel icon={false} />"));
  check("daftar kosong tidak render apa pun", dl.includes("if (!donors || donors.length === 0) return null"));
  check("tidak membocorkan kontak di publik", !dl.includes("wa.me") && !/\.contact|contact=|contact:|panitiaWa/.test(dl));
  check("kartu mengirim data donatur apa adanya", card.includes("donors={item.donors}") && card.includes("donorCount={item.donor_count}"));
  check("kartu tidak lagi merender semua donatur inline", !card.includes("item.donors.map"));
  check("kartu tidak menampilkan dua donatur sekaligus", !dl.includes("INLINE_LIMIT = 2"));
  check("PJ tetap teratas sehingga terlihat di kartu", rd("src/lib/item-status.ts").includes("(b.is_pic - a.is_pic) || (b.received - a.received)"));
  check("judul patungan tetap menyebut jumlah orang", dl.includes("`Patungan · ${donorCount} orang`"));

  // 4. Fitur lama tidak hilang.
  check("tombol Ikut Lelang tetap ada", card.includes("<HelpForm item={item} eventSlug={slug} panitiaWa={panitiaWa} compact />"));
  check("chip catatan tetap ada", card.includes("<ItemNote"));
  check("chip Butuh PJ tetap ada", card.includes('<PjLabel prefix="Butuh"'));
  check("pesan terpenuhi & ditutup tetap ada", card.includes("Terpenuhi, terima kasih!") && card.includes("Ditutup panitia — belum ada yang diterima"));
  check("papan tetap grid 2 kolom + carousel", rd("src/components/auction-board.tsx").includes("grid grid-cols-2 gap-3") && rd("src/components/auction-board.tsx").includes("snap-x snap-mandatory"));
  check("badge panitia ikut kebal terhadap potong teks", rd("src/components/panitia-goods.tsx").includes("<ItemStatusChip status={item.status} />"));
  const succ = rd("src/components/submission-success.tsx");
  check("kode resi tidak dipotong", succ.includes("min-w-0 break-all") && !succ.includes("truncate"));
  check("baris kode resi boleh turun baris", succ.includes('className="mt-3 flex flex-wrap items-center gap-2"'));
  check("riwayat: nama kebutuhan utuh", rd("src/components/my-receipts.tsx").includes("break-words text-[13px] font-extrabold"));
}

console.log("== Tab status (Semua & sudah diterima) + tombol usulan ringkas ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const board = rd("src/components/auction-board.tsx");
  const pf = rd("src/components/proposal-form.tsx");
  const page = rd("src/app/kegiatan/[slug]/page.tsx");

  // 1. Saringan status.
  check("tipe saringan status satu sumber", rd("src/lib/item-status.ts").includes('export type StatusFilter = ItemStatus | "all"') && board.includes("type StatusFilter }"));
  check("bawaan membuka tab Semua", board.includes('useState<StatusFilter>("all")'));
  check("tab Semua selalu ada dengan jumlah total", board.includes('{ key: "all", label: "Semua", count: items.length }'));
  check("ada tab barang yang sudah diterima", board.includes('const STATUS_ORDER: ItemStatus[] = ["open", "process", "fulfilled", "closed"]'));
  check("label status satu sumber dengan badge", board.includes("label: ITEM_STATUS_LABEL[s]"));
  check("tab Ditutup hanya bila memang ada", board.includes('s !== "closed" || statusCounts.closed > 0'));
  check("jumlah per status dihitung dari data", rd("src/lib/item-status.ts").includes("for (const i of items) m[i.status] += 1") && board.includes("countItemStatuses(items)"));
  check("grid disaring menurut status", board.includes("filterItemsByStatus(items, status)"));
  {
    const IS = await import("../src/lib/item-status.ts");
    const nyata = await Q.getItemsWithStatus(1);
    const semua = IS.filterItemsByStatus(nyata, "all");
    check("tab Semua mengembalikan seluruh kebutuhan", semua.length === nyata.length && semua === nyata);
    const hitung = IS.countItemStatuses(nyata);
    check("jumlah per status cocok dengan data", Object.values(hitung).reduce((a, b) => a + b, 0) === nyata.length);
    for (const st of ["open", "process", "fulfilled", "closed"]) {
      const hasil = IS.filterItemsByStatus(nyata, st);
      check(`saringan ${st}: hanya status itu`, hasil.every((i) => i.status === st));
      check(`saringan ${st}: jumlahnya cocok dengan tab`, hasil.length === hitung[st]);
    }
    const terpenuhi = IS.filterItemsByStatus(nyata, "fulfilled");
    check("tab Terpenuhi = sudah diterima panitia", terpenuhi.every((i) => (i.target_qty != null ? i.received_qty >= i.target_qty : i.received_count > 0)));
    check("saringan tidak mengubah data asli", nyata.length === semua.length && IS.filterItemsByStatus(nyata, "all") === nyata);
  }
  check("saringan punya peran tablist sendiri", board.includes('aria-label="Status kebutuhan"') && board.includes("aria-selected={on}"));
  check("status kosong menampilkan pesan, bukan panel kosong", board.includes("filtered.length === 0 ?") && board.includes("<EmptyState"));
  check("pesan kosong spesifik per status", board.includes('fulfilled: { title: "Belum ada yang terpenuhi"'));
  check("keterangan status hanya saat disaring", board.includes('status !== "all" &&'));
  check("kategori jatuh ke yang tersedia saat disaring", board.includes("available.includes(active) ? active : available[0] ?? active"));
  check("tab kategori memakai kategori aktif hasil fallback", board.includes("const isActiveTab = c === activeCat") && board.includes("categoryDescription(activeCat, isProject)"));
  check("hitungan kategori menyesuaikan saringan", board.includes('status === "all" ? `${butuh}/${list.length}` : list.length'));
  check("warna titik status sama dengan badge", board.includes("fulfilled: \"bg-emerald-500\"") && board.includes("process: \"bg-amber-500\""));

  // 2. Tombol usulan ringkas di samping Butuh PJ.
  check("papan menerima eventId", board.includes("eventId?: number"));
  check("halaman mengirim eventId", page.includes("eventId={event.id}"));
  check("tombol usulan ringkas dipasang di papan", board.includes("<ProposalForm eventId={eventId} panitiaWa={panitiaWa} compact />"));
  check("tombol hanya untuk kegiatan aktif", board.includes("isActive && eventId ?"));
  check("tombol satu baris dengan judul Butuh PJ", board.includes("ml-auto flex shrink-0 items-center gap-1.5") && board.includes("{needCoordinator.length} item"));
  check("tombol tetap ada walau tidak ada yang butuh PJ", board.includes("(showButuh || usulkan) &&"));
  check("judul Butuh PJ tetap memakai PjLabel", board.includes('<PjLabel prefix="Butuh" icon={false} />'));
  check("form punya varian ringkas", pf.includes("compact?: boolean") && pf.includes("compact = false"));
  check("tombol ringkas berlabel singkat", pf.includes('compact ? "Usulkan Item" : "Usulkan Item Baru"'));
  check("tombol ringkas tetap membuka sheet yang sama", pf.includes("<BottomSheet open={open} onClose={close}"));
  check("tombol ringkas punya aria dialog", pf.includes('aria-haspopup="dialog"') && pf.includes("aria-expanded={open}"));
  check("id field unik per instance", pf.includes("const uid = useId()") && pf.includes('const fid = (n: string) => `${uid}-${n}`'));
  check("tidak ada id field statis tersisa", !pf.includes('id="prop-') && !pf.includes('htmlFor="prop-'));
  check("form usulan bawah tidak dihapus", page.includes("<ProposalForm eventId={event.id} panitiaWa={panitiaWa} />") && page.includes("Tidak menemukan yang kamu cari?"));

  // 3. Fitur lama papan tetap utuh.
  check("carousel butuh PJ tetap ada", board.includes("snap-x snap-mandatory") && board.includes("w-[190px] shrink-0 snap-start"));
  check("grid 2 kolom tetap ada", board.includes("grid grid-cols-2 gap-3"));
  const projectNeedTypes = rd("src/lib/types.ts");
  check("tab kategori acara dan proyek memakai urutan kategori masing-masing", board.includes("categoryOrder.filter((c) => (groups.get(c)?.length ?? 0) > 0)") && board.includes("PROJECT_ITEM_CATEGORY_ORDER") && projectNeedTypes.includes("PROJECT_ITEM_CATEGORY_ORDER"));
  check("kartu tetap dikirim slug & WA panitia", board.includes("slug={slug} panitiaWa={panitiaWa}"));
}

console.log("== Hapus massal pengajuan DITOLAK (ikon sampah) ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const db = getDb();
  const item = (await Q.getItemsWithStatus(1))[0];

  // Tiga pengajuan baru: satu ditolak, satu disetujui, satu diterima fisik.
  const buat = async (nama, keputusan) => {
    const rr = await A.submitHelpAction(null, fd({ item_id: item.id, nickname: nama, qty: 3, message: "Uji hapus ditolak", contact: "081200009911" }));
    assert.ok(rr.ok, rr.error);
    const sub = await Q.getSubmissionByCode(rr.code);
    if (keputusan === "done") {
      // Alur nyata: setujui dulu, baru tandai diterima fisik.
      await A.decideSubmissionAction(sub.id, "approved", "Uji");
      await A.decideSubmissionAction(sub.id, "done", "Uji");
    } else if (keputusan) {
      await A.decideSubmissionAction(sub.id, keputusan, "Uji");
    }
    return sub;
  };
  const subTolak = await buat("Uji Ditolak Satu", "rejected");
  const subTolak2 = await buat("Uji Ditolak Dua", "rejected");
  const subSetuju = await buat("Uji Disetujui", "approved");
  const subTerima = await buat("Uji Diterima", "done");
  const sebelum = await Q.getItemsWithStatus(1);
  const itemSebelum = sebelum.find((i) => i.id === item.id);

  // Tanpa login tidak boleh menghapus.
  const sesi = jar.get("cigatas_panitia");
  jar.clear();
  const tanpaLogin = await A.purgeRejectedSubmissionsAction("aktif");
  check("hapus ditolak tanpa login ditolak", tanpaLogin.ok === false);
  jar.set("cigatas_panitia", sesi);

  // Cakupan tidak valid / id kegiatan tidak valid.
  check("cakupan tidak valid ditolak", (await A.purgeRejectedSubmissionsAction("semua")).ok === false);
  check("id kegiatan tidak valid ditolak", (await A.purgeRejectedSubmissionsAction("aktif", Number.NaN)).ok === false);

  // Kegiatan arsip: pengajuan ditolak di sana tidak boleh ikut terhapus.
  // Pakai aturan arsip yang sama dengan aplikasi (draft bukan arsip).
  const EA = await import("../src/lib/event-archive.ts");
  const evArsip = (await Q.getAllEvents()).find((e) => EA.archiveReason(e) != null);
  let itemArsip = (await Q.getItemsWithStatus(evArsip.id))[0];
  if (!itemArsip) {
    // Uji sebelumnya bisa saja sudah menghapus kebutuhan kegiatan arsip.
    const tambah = await A.addItemAction(null, fd({ event_id: evArsip.id, name: "Uji Kebutuhan Arsip", target_label: "5 Pcs", unit: "Pcs", category: "barang" }));
    assert.ok(tambah.ok, tambah.error);
    itemArsip = (await Q.getItemsWithStatus(evArsip.id)).find((i) => i.name === "Uji Kebutuhan Arsip");
  }
  // Kegiatan arsip tidak menerima pengajuan publik, jadi fixture ditulis langsung.
  const idArsip = Number(db.prepare(
    `INSERT INTO submissions (event_id,item_id,nickname,qty,qty_label,message,contact,status,track_code)
     VALUES (?,?,?,?,?,?,?,?,?)`
  ).run(evArsip.id, itemArsip.id, "Uji Ditolak Arsip", 1, "1 Pcs", "Uji arsip", "081200009912", "rejected", "CGT-UJI-ARSIP").lastInsertRowid);
  const subArsip = { id: idArsip };

  const logsSebelum = db.prepare("SELECT COUNT(*) c FROM status_logs").get().c;
  const rPurge = await A.purgeRejectedSubmissionsAction("aktif");
  check("hapus ditolak berhasil", rPurge.ok === true);
  check("pesan menyebut jumlah yang dihapus", /pengajuan ditolak dihapus permanen/.test(rPurge.message ?? ""));
  check("pengajuan ditolak hilang dari database", db.prepare("SELECT COUNT(*) c FROM submissions WHERE id IN (?,?)").get(subTolak.id, subTolak2.id).c === 0);
  check("pengajuan disetujui TIDAK ikut terhapus", db.prepare("SELECT status FROM submissions WHERE id=?").get(subSetuju.id).status === "approved");
  const rowTerima = db.prepare("SELECT status FROM submissions WHERE id=?").get(subTerima.id);
  check("pengajuan diterima TIDAK ikut terhapus", rowTerima != null && rowTerima.status === "done");
  check("pengajuan menunggu TIDAK ikut terhapus", db.prepare("SELECT COUNT(*) c FROM submissions WHERE status='pending'").get().c > 0);
  check("ditolak di kegiatan arsip tidak ikut terhapus", db.prepare("SELECT status FROM submissions WHERE id=?").get(subArsip.id).status === "rejected");
  check("catatan pemenuhan yang sah tetap ada", db.prepare("SELECT COUNT(*) c FROM fulfillments WHERE submission_id IN (?,?)").get(subSetuju.id, subTerima.id).c === 2);
  const itemSesudah = (await Q.getItemsWithStatus(1)).find((i) => i.id === item.id);
  check("jumlah diterima tidak berubah", itemSesudah.received_qty === itemSebelum.received_qty);
  check("jumlah komitmen tidak berubah", itemSesudah.committed_qty === itemSebelum.committed_qty);
  check("jejak audit penghapusan ditulis", db.prepare("SELECT COUNT(*) c FROM status_logs WHERE entity_id IN (?,?) AND note LIKE 'Dihapus permanen (ditolak)%'").get(subTolak.id, subTolak2.id).c === 2);
  const notePurge = db.prepare("SELECT note FROM status_logs WHERE entity_type='submission' AND entity_id=? ORDER BY id DESC LIMIT 1").get(subTolak.id).note;
  check("jejak hapus menyebut nama donatur", notePurge.includes("Uji Ditolak Satu"));
  check("jejak hapus menyebut kebutuhan & jumlah", notePurge.includes(item.name) && /\d/.test(notePurge));
  check("jejak audit bertambah", db.prepare("SELECT COUNT(*) c FROM status_logs").get().c > logsSebelum);
  check("kode lacak yang dihapus tidak ditemukan", (await Q.getSubmissionByCode(subTolak.track_code)) == null);

  // Idempoten: tidak ada lagi yang ditolak di cakupan aktif.
  const lagi = await A.purgeRejectedSubmissionsAction("aktif");
  check("panggilan kedua tidak menghapus apa pun", lagi.ok === true && /Tidak ada/.test(lagi.message ?? ""));

  // Data lama yang menyimpang: ditolak tapi masih tercatat diterima → dilewati.
  const aneh = await buat("Uji Ditolak Terima", "approved");
  const fulAneh = db.prepare("SELECT id FROM fulfillments WHERE submission_id=?").get(aneh.id);
  db.prepare("UPDATE fulfillments SET received=1, received_at=? WHERE id=?").run("2026-11-01 10:00:00", fulAneh.id);
  db.prepare("UPDATE submissions SET status='rejected' WHERE id=?").run(aneh.id);
  const rAneh = await A.purgeRejectedSubmissionsAction("aktif");
  check("ditolak yang masih diterima fisik dilewati", /dilewati karena masih tercatat diterima fisik/.test(rAneh.message ?? ""));
  check("datanya tetap utuh", db.prepare("SELECT status FROM submissions WHERE id=?").get(aneh.id).status === "rejected");
  check("catatan diterimanya tidak dihapus", db.prepare("SELECT received FROM fulfillments WHERE id=?").get(fulAneh.id).received === 1);
  // Bersihkan fixture menyimpang itu lewat jalur normal.
  db.prepare("UPDATE fulfillments SET received=0, received_at=NULL WHERE id=?").run(fulAneh.id);
  await A.purgeRejectedSubmissionsAction("aktif");

  // Data lama: ditolak tapi masih punya catatan pemenuhan BELUM diterima →
  // catatan yatim itu ikut dibersihkan, dan progres komitmen turun karenanya.
  const yatim = await buat("Uji Yatim Belum Terima", "approved");
  const fulYatim = db.prepare("SELECT id FROM fulfillments WHERE submission_id=?").get(yatim.id);
  const sebelumYatim = (await Q.getItemsWithStatus(1)).find((i) => i.id === item.id);
  db.prepare("UPDATE submissions SET status='rejected' WHERE id=?").run(yatim.id);
  const rYatim = await A.purgeRejectedSubmissionsAction("aktif");
  check("ditolak dengan catatan belum-diterima ikut dihapus", rYatim.ok === true && db.prepare("SELECT COUNT(*) c FROM submissions WHERE id=?").get(yatim.id).c === 0);
  check("catatan pemenuhan yatimnya ikut hilang", db.prepare("SELECT COUNT(*) c FROM fulfillments WHERE id=?").get(fulYatim.id).c === 0);
  const sesudahYatim = (await Q.getItemsWithStatus(1)).find((i) => i.id === item.id);
  check("komitmen berkurang sesuai catatan yang dihapus", sesudahYatim.committed_qty === sebelumYatim.committed_qty - 3);
  check("jumlah diterima tetap tidak berubah", sesudahYatim.received_qty === sebelumYatim.received_qty);

  // Cakupan arsip + filter satu kegiatan.
  const rArsip = await A.purgeRejectedSubmissionsAction("arsip", evArsip.id);
  check("hapus ditolak cakupan arsip berhasil", rArsip.ok === true);
  check("ditolak arsip terhapus saat cakupannya arsip", db.prepare("SELECT COUNT(*) c FROM submissions WHERE id=?").get(subArsip.id).c === 0);
  const rKegiatanLain = await A.purgeRejectedSubmissionsAction("aktif", evArsip.id);
  check("filter kegiatan di luar cakupan tidak menghapus apa pun", rKegiatanLain.ok === true && /Tidak ada/.test(rKegiatanLain.message ?? ""));

  // Struktur: dua backend memakai aturan yang sama.
  const sm = rd("src/lib/submission-mutations.ts");
  const sql = rd("supabase/migrations/20261205130343_hapus_ditolak.sql");
  const comp = rd("src/components/purge-rejected.tsx");
  const page = rd("src/app/panitia/pengajuan/page.tsx");
  check("SQLite hanya menyentuh status rejected", sm.includes("WHERE s.status='rejected' AND s.event_id IN") && sm.includes("DELETE FROM submissions WHERE id=? AND status='rejected'"));
  check("SQLite ditransaksikan", /sqlitePurgeRejected[\s\S]{0,900}BEGIN IMMEDIATE/.test(sm));
  check("SQLite melewati yang sudah diterima", sm.includes("if (f && f.received) { skipped += 1; continue; }"));
  check("RPC hanya menyentuh status rejected", sql.includes("where status = 'rejected' and event_id = any(p_event_ids)") && sql.includes("delete from public.submissions where id = s.id and status = 'rejected'"));
  check("RPC mengunci baris", sql.includes("for update"));
  check("RPC melewati yang sudah diterima", sql.includes("if v_ful_id is not null and v_received then"));
  check("RPC hanya untuk service_role", sql.includes("grant execute on function public.panitia_purge_rejected(bigint[]) to service_role") && sql.includes("revoke all on function public.panitia_purge_rejected(bigint[]) from public, anon, authenticated"));
  check("aksi menurunkan cakupan di server berdasarkan status", rd("src/lib/actions.ts").includes("const scoped = events.filter((e) => (archiveReason(e) != null) === wantArchive)"));
  check("aksi menolak cakupan & id tak valid", rd("src/lib/actions.ts").includes('if (scope !== "aktif" && scope !== "arsip")') && rd("src/lib/actions.ts").includes("if (eventId != null && !validId(eventId))"));
  check("tombol memakai ikon sampah", comp.includes("<Trash2") && comp.includes("Hapus {count} ditolak"));
  check("tombol hanya muncul bila ada yang ditolak", comp.includes("if (!count || count <= 0) return null"));
  check("konfirmasi lewat bottom sheet", comp.includes("<BottomSheet open={open}"));
  check("hapus perlu centang paham", comp.includes("disabled={!paham || busy}") && comp.includes("Saya paham data yang dihapus tidak bisa dikembalikan."));
  check("tombol sibuk tidak bisa diketuk ganda", comp.includes("if (!paham || busy) return") && comp.includes('isBusy("purge")'));
  check("halaman mengirim cakupan & jumlah nyata", page.includes("<PurgeRejectedButton count={rejectedCount} scope={scope} eventId={eventId} eventTitle={eventTitle} />"));
  check("jumlah ditolak dihitung sebelum saringan status", page.includes('const rejectedCount = inScope.filter((s) => s.status === "rejected").length'));
  check("kartu pengajuan lama tetap ada", page.includes("<SubmissionCard key={s.id} sub={s} />"));
}

console.log("== Laporan transparan: angka jujur, WIB, lampiran & jejak audit ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const IS = await import("../src/lib/item-status.ts");
  const ET = await import("../src/lib/event-time.ts");
  const QY = await import("../src/lib/qty.ts");
  const SF = await import("../src/lib/submission-flow.ts");
  const AU = await import("../src/lib/audit.ts");
  const CD = await import("../src/lib/client-download.ts");
  const { pdfTextOf } = await import("./pdf-text.mjs");

  // --- Fungsi murni: tampilan "Diterima" tidak boleh menipu ---
  const dasar = { received_count: 0, received_qty: 0, received_label: "", received_unnumbered: 0, received_labels: [] };
  check("belum ada penyerahan → 'Belum ada'", IS.receivedDisplay(dasar).text === "Belum ada");
  check("angka saja tampil apa adanya", IS.receivedDisplay({ ...dasar, received_count: 1, received_qty: 10, received_label: "10 Team" }).text === "10 Team");
  const tanpaAngka = IS.receivedDisplay({ ...dasar, received_count: 1, received_unnumbered: 1, received_labels: ["Team Randegan"] });
  check("penyerahan tanpa angka tidak ditulis 0", tanpaAngka.text === "Team Randegan (tanpa angka)" && tanpaAngka.unnumbered === 1);
  const campur = IS.receivedDisplay({ ...dasar, received_count: 3, received_qty: 10, received_label: "10 Team", received_unnumbered: 2 });
  check("angka + tanpa angka digabung jujur", campur.text === "10 Team + 2 tanpa angka");

  // --- Cakupan laporan membagi habis, bukan saling menutupi ---
  const contoh = [
    { id: 1, status: "fulfilled", received_count: 2, received_qty: 5 },
    { id: 2, status: "process", received_count: 1, received_qty: 2 },
    { id: 3, status: "open", received_count: 0, received_qty: 0 },
    { id: 4, status: "closed", received_count: 0, received_qty: 0 },
  ];
  const cAll = IS.filterForReportScope(contoh, "all").length;
  const cCol = IS.filterForReportScope(contoh, "collected").map((i) => i.id);
  const cPar = IS.filterForReportScope(contoh, "partial").map((i) => i.id);
  const cPen = IS.filterForReportScope(contoh, "pending").map((i) => i.id);
  const cClo = IS.filterForReportScope(contoh, "closed").map((i) => i.id);
  check("collected hanya terpenuhi", cCol.join() === "1");
  check("partial = sudah diterima sebagian", cPar.join() === "2");
  check("pending = dibuka + proses", cPen.join() === "2,3");
  check("closed terpisah dari pending", cClo.join() === "4");
  check("collected + pending + closed = all", cCol.length + cPen.length + cClo.length === cAll);
  check("label & deskripsi cakupan lengkap", IS.REPORT_SCOPE_LABEL.partial === "Sebagian Diterima" && !!IS.REPORT_SCOPE_DESC.closed);

  // --- Waktu selalu WIB, apa pun zona server ---
  check("timestamp UTC dibaca sebagai WIB", ET.formatWIBDateTime("2026-12-05 13:13:52") === "5 Desember 2026 pukul 20.13 WIB");
  check("tanggal saja tidak mundur sehari", ET.formatWIBDate("2026-12-23") === "23 Desember 2026");
  check("batas hari UTC → WIB benar", ET.formatWIBDate("2026-12-05 17:30:00", true) === "6 Des 2026");
  check("nama berkas pakai tanggal WIB", ET.wibDateKey("2026-12-05 17:30:00") === "2026-12-06");
  check("timestamp kosong aman", ET.formatWIBDateTime("") === "-" && ET.wibDateKey(null) === "");

  // --- Satuan berbeda ditandai, tidak diam-diam mengubah data ---
  check("satuan beda dengan target ditandai", QY.unitConflict("250 Mter", "Persegi") === "Mter");
  check("satuan beda huruf besar/kecil dianggap sama", QY.unitConflict("10 kg", "Kg") === "");
  check("satuan dengan keterangan tambahan bukan konflik", QY.unitConflict("5 Tabung 3 Kg", "Tabung") === "");
  check("satuan kosong tidak ditandai", QY.unitConflict("250 Mter", "") === "");
  check("satuan sama tidak ditandai", QY.unitConflict("250 Mter", "Mter") === "");
  check("target tanpa satuan tidak ditandai", QY.unitConflict("Secukupnya", "Pcs") === "");

  // --- Catatan hapus menyebut siapa & apa ---
  const noteHapus = SF.describePurge("MANG AEP", "Team Parkir", 10, "", "Team");
  check("catatan hapus memuat nama, item, jumlah", noteHapus.includes("MANG AEP") && noteHapus.includes("Team Parkir") && noteHapus.includes("10 Team"));
  check("catatan hapus pakai label bila tanpa angka", SF.describePurge("Iki", "Bumbu Dapur", null, "Secukupnya", "").includes("Secukupnya"));
  check("catatan hapus tetap ≤300 karakter", SF.describePurge("X".repeat(400), "Y".repeat(400), 1, "", "Kg").length <= 300);

  // --- Nama berkas unduhan diambil dari server ---
  check("nama berkas dari Content-Disposition", CD.filenameFromDisposition('attachment; filename="laporan-liqo-akbar-semua-2026-12-05.pdf"', "cadangan.pdf") === "laporan-liqo-akbar-semua-2026-12-05.pdf");
  check("nama berkas UTF-8 diurai", CD.filenameFromDisposition("attachment; filename*=UTF-8''rekap%20uji.pdf", "x.pdf") === "rekap uji.pdf");
  check("nama berkas cadangan bila header kosong", CD.filenameFromDisposition(null, "rekap-uji.pdf") === "rekap-uji.pdf");
  check("nama berkas menolak pemisah path", !CD.filenameFromDisposition('attachment; filename="../../etc/passwd"', "x.pdf").includes("/"));

  // --- Fixture kegiatan nyata: donatur manual + penyerahan tanpa angka ---
  await A.createEventAction(null, fd({ title: "Uji Laporan Transparan", description: "x", event_date: "2026-12-23", event_time: "19:30", location: "Masjid Uji" }));
  const evLap = (await Q.getAllEvents()).find((e) => e.title === "Uji Laporan Transparan");
  await A.setEventStatusAction(evLap.id, "active");
  await A.addItemAction(null, fd({ event_id: evLap.id, name: "Beras Uji Laporan", target_label: "10 Kg", unit: "Kg", category: "sembako" }));
  await A.addItemAction(null, fd({ event_id: evLap.id, name: "Tenda Uji Laporan", target_label: "250 Mter", unit: "Persegi", category: "barang" }));
  await A.addItemAction(null, fd({ event_id: evLap.id, name: "Tenaga Uji Laporan", target_label: "5 Orang", category: "tenaga" }));
  const itemsLap = await Q.getItemsWithStatus(evLap.id);
  const beras = itemsLap.find((i) => i.name === "Beras Uji Laporan");

  // (a) donatur dicatat langsung panitia, tanpa angka, lalu diterima fisik
  await A.addFulfillmentAction(null, fd({ item_id: beras.id, person_name: "Donatur Manual Panitia", qty_label: "2 karung" }));
  const fulManual = (await Q.getFulfillmentsForEvent(evLap.id)).find((f) => f.person_name === "Donatur Manual Panitia");
  check("donatur manual tanpa pengajuan anggota", fulManual.submission_id == null);
  await A.toggleReceivedAction(fulManual.id, true);
  // (b) anggota mengajukan lewat jalur publik, disetujui, lalu diterima
  const rBantu = await A.submitHelpAction(null, fd({ item_id: beras.id, nickname: "Anggota Uji Laporan", qty: 5, contact: "081234567890", message: "Beras 5 kg" }));
  check("pengajuan anggota terkirim", rBantu.ok === true);
  const subBeras = (await Q.getSubmissions(evLap.id)).find((s) => s.nickname === "Anggota Uji Laporan");
  await A.decideSubmissionAction(subBeras.id, "approved", "");
  await A.decideSubmissionAction(subBeras.id, "done", "");
  await A.setPicAction(beras.id, fulManual.id);

  const berasKini = (await Q.getItemsWithStatus(evLap.id)).find((i) => i.id === beras.id);
  check("donatur manual ikut terhitung", berasKini.donor_count === 2 && berasKini.submitted_count === 1);
  check("penyerahan tanpa angka terhitung diterima", berasKini.received_count === 2 && berasKini.received_unnumbered === 1);
  check("target angka belum tercapai tetap dalam proses", berasKini.status === "process");

  // Target "secukupnya": bukti pemenuhannya penyerahan diterima, bukan angka.
  await A.addItemAction(null, fd({ event_id: evLap.id, name: "Bumbu Uji Laporan", target_label: "Secukupnya", category: "sembako" }));
  const bumbu = (await Q.getItemsWithStatus(evLap.id)).find((i) => i.name === "Bumbu Uji Laporan");
  await A.addFulfillmentAction(null, fd({ item_id: bumbu.id, person_name: "Team Dapur Uji", qty_label: "Bumbu lengkap" }));
  const fulBumbu = (await Q.getFulfillmentsForEvent(evLap.id)).find((f) => f.person_name === "Team Dapur Uji");
  await A.toggleReceivedAction(fulBumbu.id, true);
  const bumbuKini = (await Q.getItemsWithStatus(evLap.id)).find((i) => i.id === bumbu.id);
  check("target secukupnya terpenuhi lewat penyerahan diterima", bumbuKini.status === "fulfilled" && bumbuKini.received_qty === 0);
  check("Diterima menyebut label, bukan nol", IS.receivedDisplay(bumbuKini).text === "Bumbu lengkap (tanpa angka)");

  // --- Isi laporan panitia ---
  const adm = await E.buildAdminExportData(evLap.id, "all");
  check("laporan panitia bertanda admin", adm.variant === "admin");
  const barisBeras = adm.rows.find((r) => r.name === "Beras Uji Laporan");
  check("kolom Donatur menghitung semua orang", barisBeras.donors === "2");
  check("kolom Ajuan tetap hanya pengajuan anggota", barisBeras.submitted === "1" && barisBeras.approved === "1");
  check("kolom Diterima jujur menyebut tanpa angka", barisBeras.collected.includes("tanpa angka") && barisBeras.collected !== "0");
  check("kolom Serah = diterima/total catatan", barisBeras.deliveries === "2/2");
  check("lampiran donatur memuat kedua nama", adm.donorRows.some((d) => d.name === "Donatur Manual Panitia") && adm.donorRows.some((d) => d.name === "Anggota Uji Laporan"));
  check("lampiran donatur menandai PJ", adm.donorRows.find((d) => d.name === "Donatur Manual Panitia").pic === "PJ");
  check("lampiran donatur mencatat tanggal terima WIB", adm.donorRows.every((d) => d.receivedAt === "—" || /\d{4}$/.test(d.receivedAt)));
  check("catatan data menyebut donatur manual", adm.notes.some((n) => /dicatat langsung oleh panitia/.test(n)));
  check("catatan data menyebut satuan berbeda", adm.notes.some((n) => /Satuan berbeda/.test(n) && n.includes("Tenda Uji Laporan")));
  check("catatan data menyebut penyerahan tanpa angka", adm.notes.some((n) => /tanpa angka/.test(n)));
  check("jejak audit panitia terisi", adm.auditRows.length > 0);
  check("jejak audit memuat nama & kebutuhan", adm.auditRows.some((r) => r.entity.includes("Beras Uji Laporan")));
  check("jejak audit berwaktu WIB", adm.auditRows.every((r) => /WIB$/.test(r.time)));
  check("waktu pembuatan laporan WIB", /WIB$/.test(adm.generatedAt));
  check("tautan verifikasi menuju rekap publik", adm.publicUrl === `https://lelang.cgs.my.id/rekap/${evLap.slug}`);
  check("nama berkas panitia bertanggal WIB", E.exportFileName(adm, "pdf") === `laporan-${evLap.slug}-semua-${ET.wibDateKey(new Date())}.pdf`);
  check("nama berkas Excel bertanggal WIB", E.exportFileName(adm, "xlsx").endsWith(".xlsx"));

  // --- PDF panitia: teks benar-benar tercetak ---
  const pdfAdm = await E.generatePdf(adm);
  const teksAdm = pdfTextOf(pdfAdm);
  check("PDF panitia valid", pdfAdm.subarray(0, 4).toString() === "%PDF");
  check("PDF panitia memuat nama donatur manual", teksAdm.includes("Donatur Manual Panitia"));
  check("PDF panitia memuat lampiran donatur", teksAdm.includes("Rincian Donatur & Penyerahan"));
  check("lampiran menjelaskan catatan vs kesediaan", teksAdm.includes("catatan penyerahan dari") && teksAdm.includes("kesediaan"));
  check("PDF panitia memuat jejak audit", teksAdm.includes("Jejak Audit"));
  check("PDF panitia memuat catatan data", teksAdm.includes("Catatan Data"));
  check("PDF panitia memuat tautan verifikasi", teksAdm.includes(adm.publicUrl));
  check("PDF panitia menyebut WIB", teksAdm.includes("WIB"));
  check("PDF panitia tanpa nomor WA anggota", !teksAdm.includes("081234567890"));
  check("PDF panitia tanpa tautan foto", !teksAdm.includes("/api/foto/") && !teksAdm.includes("Dokumentasi Kegiatan"));
  check("PDF panitia multi-halaman bernomor", /Halaman 1\/\d+/.test(teksAdm));
  // Judul kolom tidak boleh pecah jadi potongan satu huruf ("Donatu" + "r").
  const { PDFDocument: PD, StandardFonts: SF2 } = await import("pdf-lib");
  const dok = await PD.create();
  const tebal = await dok.embedFont(SF2.HelveticaBold);
  const judul = ["No", "Barang / Tenaga", "Target", "Ajuan", "Setuju", "Donatur", "Diterima", "Serah", "Kurang", "Status", "Tgl Terima", "PJ"];
  const lebar = [24, 145, 76, 36, 36, 44, 92, 36, 62, 64, 68, 841.89 - 80 - 683];
  check("judul kolom muat satu baris", judul.every((j, i) => tebal.widthOfTextAtSize(j, 8.5) <= lebar[i] - 8));
  check("PDF tidak memuat judul terpenggal", !teksAdm.includes("Donatu\nr") && !teksAdm.includes("Tgl Terim\na"));

  // --- Excel panitia: lembar lampiran ikut ---
  const xlsxAdm = await E.generateExcel(adm);
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(xlsxAdm);
  const namaSheet = wb.worksheets.map((w) => w.name);
  check("Excel punya lembar Laporan", namaSheet.includes("Laporan"));
  check("Excel punya lembar Donatur", namaSheet.includes("Donatur"));
  check("Excel punya lembar Jejak Audit", namaSheet.includes("Jejak Audit"));
  check("Excel punya lembar Info", namaSheet.includes("Info"));
  const sheetDonatur = wb.getWorksheet("Donatur");
  const namaDiExcel = sheetDonatur.getSheetValues().flat().filter((v) => typeof v === "string").join("|");
  check("Excel memuat donatur manual", namaDiExcel.includes("Donatur Manual Panitia"));
  const sheetInfo = wb.getWorksheet("Info").getSheetValues().flat().filter((v) => typeof v === "string").join("|");
  check("Excel memuat tautan verifikasi", sheetInfo.includes(adm.publicUrl));
  check("Excel memuat catatan satuan", sheetInfo.includes("Satuan berbeda"));
  check("Excel tanpa tautan foto", !sheetInfo.includes("/api/foto/") && !sheetInfo.includes("Dokumentasi"));

  // --- Rekap publik: lampiran ikut, jejak internal tidak ---
  await A.addSurplusAction(null, fd({ event_id: evLap.id, item_name: "Beras sisa uji", qty_label: "3 Kg", condition: "sisa", decision: "disalurkan", outcome: "Disalurkan ke jamaah", pic_name: "PJ Uji" }));
  const fotoUji = await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 7, g: 91, b: 53 } } }).webp().toBuffer();
  const fdFoto = new FormData();
  fdFoto.set("event_id", String(evLap.id));
  fdFoto.set("caption", "Dokumentasi uji laporan");
  fdFoto.set("photo", new File([fotoUji], "uji-laporan.webp", { type: "image/webp" }));
  await A.uploadPhotoAction(null, fdFoto);

  const pub = await E.buildPublicExportData(evLap.slug, "all");
  check("rekap publik tersedia", pub != null && pub.variant === "public");
  check("rekap publik tanpa jejak audit internal", pub.auditRows.length === 0 && pub.detachedAuditRows.length === 0);
  check("rekap publik tetap memuat donatur", pub.donorRows.length === adm.donorRows.length);
  check("rekap publik memuat kelebihan barang", pub.surplusRows.length === 1 && pub.surplusRows[0].outcome === "Disalurkan ke jamaah");
  // Foto tetap tersimpan & tampil di halaman rekap web, tetapi tidak ikut ke dokumen.
  check("foto tetap tersimpan di kegiatan", (await Q.getPhotos(evLap.id)).some((p) => p.caption === "Dokumentasi uji laporan"));
  check("data dokumen tidak lagi memuat tautan foto", !("photoRows" in pub));
  const pdfPub = await E.generatePdf(pub);
  const teksPub = pdfTextOf(pdfPub);
  check("PDF publik memuat kelebihan barang", teksPub.includes("Kelebihan Barang & Pemanfaatannya") && teksPub.includes("Disalurkan ke jamaah"));
  check("PDF publik tanpa lampiran tautan foto", !teksPub.includes("Dokumentasi Kegiatan") && !teksPub.includes("/api/foto/"));
  check("PDF publik memuat rincian donatur", teksPub.includes("Donatur Manual Panitia"));
  check("PDF publik TIDAK memuat jejak audit", !teksPub.includes("Jejak Audit"));
  check("PDF publik tanpa nomor WA", !teksPub.includes("081234567890"));
  check("nama berkas publik bertanggal", E.exportFileName(pub, "pdf").startsWith(`rekap-${evLap.slug}-semua-`));

  // --- Cakupan baru pada data nyata ---
  const pubCol = await E.buildPublicExportData(evLap.slug, "collected");
  const pubPen = await E.buildPublicExportData(evLap.slug, "pending");
  const pubClo = await E.buildPublicExportData(evLap.slug, "closed");
  check("cakupan collected publik hanya terpenuhi", pubCol.rows.every((r) => r.status === "Terpenuhi") && pubCol.rows.length === 1);
  check("cakupan pending publik tanpa terpenuhi", pubPen.rows.every((r) => r.status !== "Terpenuhi"));
  check("cakupan closed publik kosong bila tak ada ditutup", pubClo.rows.length === 0);
  check("cakupan membagi habis pada data nyata", pubCol.rows.length + pubPen.rows.length + pubClo.rows.length === pub.rows.length);

  // --- Aksara non-Latin tidak boleh menggagalkan unduhan ---
  check("pdfText mempertahankan Latin", E.pdfText("Beras 5 Kg — siap") === "Beras 5 Kg — siap");
  check("pdfText mengurai aksen", E.pdfText("ā ē ḋ") === "a e d");
  check("pdfText membuang aksara non-Latin", E.pdfText("ᮞᮔ᮪ᮓ") === "" && E.pdfText("قرة العين") === "");
  check("pdfText membuang emoji", E.pdfText("Beras 😊") === "Beras");
  await A.addItemAction(null, fd({ event_id: evLap.id, name: "Beras ᮞᮥ᮪ᮓ 😊", target_label: "Secukupnya", category: "sembako" }));
  const itemAksara = (await Q.getItemsWithStatus(evLap.id)).find((i) => i.name.includes("ᮞ"));
  await A.addFulfillmentAction(null, fd({ item_id: itemAksara.id, person_name: "ᮞᮔ᮪ᮓ قرة 😊", qty_label: "Secukupnya" }));
  const pdfAksara = await E.generatePdf(await E.buildAdminExportData(evLap.id, "all"));
  check("PDF tetap jadi walau ada aksara non-Latin", pdfAksara.subarray(0, 4).toString() === "%PDF");
  check("PDF menandai teks yang tak bisa dicetak", pdfTextOf(pdfAksara).includes("(aksara non-Latin)"));

  // --- Jejak audit: penghapusan tetap terlacak ---
  const rDitolak = await A.submitHelpAction(null, fd({ item_id: beras.id, nickname: "Ditolak Uji Laporan", qty: 1, contact: "081234567891", message: "uji" }));
  check("pengajuan untuk dihapus terkirim", rDitolak.ok === true);
  const subTolak = (await Q.getSubmissions(evLap.id)).find((s) => s.nickname === "Ditolak Uji Laporan");
  await A.decideSubmissionAction(subTolak.id, "rejected", "");
  const rPurge = await A.purgeRejectedSubmissionsAction("aktif", evLap.id);
  check("hapus ditolak berhasil", rPurge.ok === true && /1 pengajuan ditolak dihapus permanen/.test(rPurge.message ?? ""));
  const trail = await AU.getAuditTrail(evLap.id, 50);
  check("jejak audit kegiatan terisi", trail.length > 0);
  check("jejak audit terurut terbaru dulu", trail.every((l, i) => i === 0 || trail[i - 1].id > l.id));
  check("jejak audit memuat jenis & pelaku", trail.every((l) => !!l.entity_type && !!l.actor));
  check("jejak audit menautkan kebutuhan", trail.some((l) => l.item_name === "Beras Uji Laporan"));
  // Baris yang dihapus tidak lagi tertaut kegiatan — jejaknya pindah ke "lepas".
  const lepas = await AU.getDetachedAudit(50);
  const logHapus = lepas.find((l) => l.note.includes("Ditolak Uji Laporan"));
  check("jejak hapus tetap tersimpan", !!logHapus);
  check("jejak hapus menyebut nama donatur", logHapus.note.includes("Ditolak Uji Laporan"));
  check("jejak hapus menyebut kebutuhan", logHapus.note.includes("Beras Uji Laporan"));
  check("jejak hapus menyebut jumlah", /1 Kg/.test(logHapus.note));
  check("catatan lepas tidak tertaut kegiatan", lepas.every((l) => l.event_id == null));
  const admLepas = await E.buildAdminExportData(evLap.id, "all");
  check("laporan memuat catatan yang datanya dihapus", admLepas.detachedAuditRows.some((r) => r.note.includes("Ditolak Uji Laporan")));

  // --- Dokumen tidak boleh membocorkan kontak & uang ---
  check("sensor nomor 08xx", E.redactSensitive('nomor WhatsApp "081234567890" menjadi "081299998888"') === 'nomor WhatsApp "[nomor disamarkan]" menjadi "[nomor disamarkan]"');
  check("sensor nomor +62", E.redactSensitive("hubungi +62 812-3456-7890 ya").includes("[nomor disamarkan]"));
  check("sensor nominal uang", E.redactSensitive("Rp 150.000 diterima").includes("[nominal disamarkan]"));
  check("sensor tidak merusak tanggal & jumlah", E.redactSensitive("5 Desember 2026 — 10 Kg") === "5 Desember 2026 — 10 Kg");
  check("catatan yatim kegiatan lain tidak ikut", AU.detachedForEvent([{ note: 'Dihapus permanen (ditolak): "X" pada "Beras Acara Lain".' }], ["Beras Uji Laporan"]).length === 0);
  check("catatan yatim kegiatan ini ikut", AU.detachedForEvent([{ note: 'Dihapus permanen (ditolak): "X" pada "Beras Uji Laporan".' }], ["Beras Uji Laporan"]).length === 1);

  // --- Struktur: UI & dua backend memakai sumber yang sama ---
  const exp = rd("src/lib/export.ts");
  const panel = rd("src/components/panitia-export.tsx");
  const recap = rd("src/components/recap-download.tsx");
  const lapPage = rd("src/app/panitia/laporan/page.tsx");
  const auditComp = rd("src/components/audit-trail.tsx");
  const routeAdm = rd("src/app/api/export/route.ts");
  const routePub = rd("src/app/api/rekap/export/route.ts");
  const mig = rd("supabase/migrations/20261205134913_laporan_transparan.sql");
  check("ekspor memakai saringan cakupan bersama", exp.includes("filterForReportScope(items, scope)"));
  check("ekspor memakai ringkasan publik", exp.includes("summarizeAuction(items)"));
  check("ekspor tidak lagi memakai slice tanggal UTC", !exp.includes("received_at.slice(0, 10)"));
  check("route panitia menerima semua cakupan", routeAdm.includes("EXPORT_SCOPES.includes(scope)") && routeAdm.includes("buildAdminExportData"));
  check("route publik menerima semua cakupan", routePub.includes("EXPORT_SCOPES.includes(scope)"));
  check("route publik tetap menolak draft", exp.includes('event.status === "draft"'));
  check("panel panitia tidak lagi navigasi langsung", !panel.includes("window.location.href") && panel.includes("downloadFile("));
  check("panel panitia punya keadaan sibuk & galat", panel.includes("Menyiapkan PDF…") && panel.includes('role="alert"'));
  check("panel panitia memakai label cakupan bersama", panel.includes("REPORT_SCOPE_LABEL[s]") && panel.includes("REPORT_SCOPE_DESC[scope]"));
  check("unduh publik memakai helper yang sama", recap.includes("downloadFile(") && recap.includes("REPORT_SCOPE_LABEL[s]"));
  check("dokumen tidak lagi mengambil foto", !exp.includes("getPhotos") && !exp.includes("photoRows"));
  check("teks panel tidak menjanjikan dokumentasi", !panel.includes("dokumentasi,") && !recap.includes("dan dokumentasi"));
  check("halaman laporan menampilkan jejak audit", lapPage.includes("<AuditTrailPanel rows={audit} detached={detachedForEvent(detached, items.map((i) => i.name))} />"));
  check("halaman laporan memakai Diterima jujur", lapPage.includes("receivedDisplay(i)"));
  check("panel audit read-only", !auditComp.includes("Action") && auditComp.includes("formatWIBDateTime(row.created_at)"));
  check("panel audit punya saringan jenis", auditComp.includes('useState<"all" | StatusEntity>') && auditComp.includes("Lihat"));
  check("migrasi membuat view audit", mig.includes("create or replace view public.audit_trail") && mig.includes("security_invoker = true"));
  check("view audit hanya untuk service_role", mig.includes("grant select on public.audit_trail to service_role") && mig.includes("revoke all on public.audit_trail from public, anon, authenticated"));
  check("RPC hapus menulis catatan rinci", mig.includes("Dihapus permanen (ditolak)") && mig.includes("v_note"));
  check("RPC hapus tetap hanya rejected", mig.includes("where sub.status = 'rejected' and sub.event_id = any(p_event_ids)") && mig.includes("delete from public.submissions where id = s.id and status = 'rejected'"));
  check("RPC hapus mengunci baris", mig.includes("for update of sub"));
  check("RPC hapus melewati yang diterima fisik", mig.includes("if v_ful_id is not null and v_received then"));
  check("RPC hapus hanya service_role", mig.includes("grant execute on function public.panitia_purge_rejected(bigint[]) to service_role"));

  // Bersihkan fixture.
  await A.deleteEventAction(evLap.id);
  check("kegiatan uji laporan dibersihkan", !(await Q.getAllEvents()).some((e) => e.id === evLap.id));
}

console.log("== Notifikasi aktivitas: dispatcher, sasaran, format WIB, PWA ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const NT = await import("../src/lib/notify-types.ts");
  const N = await import("../src/lib/notify.ts");
  const ET = await import("../src/lib/event-time.ts");
  const P = await import("../src/lib/push.ts");
  const Audio = await import("../src/lib/cigatas-audio.ts");
  const AudioPrefs = await import("../src/lib/cigatas-audio-preferences.ts");
  const defaultAudioPreferences = AudioPrefs.readCigatasAudioPreferences();
  check("push memakai bunyi perangkat, chime aplikasi aktif, dan voice default mati", defaultAudioPreferences.pushSound === true && defaultAudioPreferences.chime === true && defaultAudioPreferences.voice === false);
  check("jam tenang default aktif 22.00–06.00 waktu lokal", defaultAudioPreferences.quietHoursEnabled && defaultAudioPreferences.quietHoursStart === "22:00" && defaultAudioPreferences.quietHoursEnd === "06:00");
  check("jam tenang lintas tengah malam dan menghormati batas akhir", AudioPrefs.isCigatasQuietTime(defaultAudioPreferences, new Date(2026, 0, 1, 22, 0)) && AudioPrefs.isCigatasQuietTime(defaultAudioPreferences, new Date(2026, 0, 2, 5, 59)) && !AudioPrefs.isCigatasQuietTime(defaultAudioPreferences, new Date(2026, 0, 2, 6, 0)));
  check("ID voice dibatasi ke klip resmi", Audio.isCigatasVoiceId("fulfilled") && Audio.isCigatasVoiceId("important-announcement") && !Audio.isCigatasVoiceId("nama-peserta"));

  // --- Jalur Web Push identik untuk tab web dan jendela PWA ---
  {
    const PC = await import("../src/lib/push-client.ts");
    const globalNames = ["window", "navigator", "Notification", "fetch", "caches"];
    const originalGlobals = new Map(globalNames.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
    const setGlobal = (name, value) => Object.defineProperty(globalThis, name, {
      configurable: true,
      enumerable: true,
      writable: true,
      value,
    });
    try {
      for (const mode of ["web", "pwa"]) {
        let permission = "default";
        let localSubscription = null;
        let allowServerSave = true;
        let registrationCount = 0;
        let subscriptionOptions = null;
        let savedSubscription = null;
        let unsubscribed = 0;
        const endpoint = `https://push.example.com/${mode}`;
        const subscription = {
          endpoint,
          toJSON: () => ({ endpoint, keys: { p256dh: "PUBKEY", auth: "AUTHKEY" } }),
          unsubscribe: async () => {
            localSubscription = null;
            unsubscribed++;
            return true;
          },
        };
        const activeRegistration = {
          scope: "https://cigatas.test/",
          active: { state: "activated" },
          pushManager: {
            getSubscription: async () => localSubscription,
            subscribe: async (options) => {
              subscriptionOptions = options;
              localSubscription = subscription;
              return subscription;
            },
          },
        };
        const unreadyRegistration = {
          scope: activeRegistration.scope,
          active: null,
          pushManager: {
            getSubscription: async () => { throw new Error("registration yang belum aktif tidak boleh dipakai"); },
          },
        };
        const notificationApi = {
          get permission() { return permission; },
          requestPermission: async () => { permission = "granted"; return permission; },
        };
        setGlobal("window", {
          isSecureContext: true,
          PushManager: function PushManager() {},
          Notification: notificationApi,
          matchMedia: (query) => ({ matches: mode === "pwa" && query === "(display-mode: standalone)" }),
        });
        setGlobal("Notification", notificationApi);
        setGlobal("navigator", {
          serviceWorker: {
            register: async (script, options) => {
              registrationCount++;
              check(`service worker root terdaftar di ${mode}`, script === "/sw.js" && options.scope === "/");
              return unreadyRegistration;
            },
            ready: Promise.resolve(activeRegistration),
            getRegistration: async () => activeRegistration,
          },
        });
        setGlobal("caches", { open: async () => ({ put: async () => {} }) });
        setGlobal("fetch", async (url, options = {}) => {
          if (url === "/api/push/vapid") return { ok: true, json: async () => ({ publicKey: "AQAB" }) };
          if (url === "/api/push/subscribe") {
            savedSubscription = JSON.parse(options.body).subscription;
            return allowServerSave
              ? { ok: true, json: async () => ({ ok: true }) }
              : { ok: false, json: async () => ({ error: "server tidak tersedia" }) };
          }
          if (url === "/api/push/unsubscribe") return { ok: true, json: async () => ({ ok: true }) };
          throw new Error(`URL uji tidak dikenal: ${url}`);
        });

        check(`Web Push didukung pada konteks ${mode}`, PC.pushSupported());
        const initialStatus = await PC.readPushStatus();
        check(`status notifikasi nonaktif terbaca di ${mode}`, initialStatus.status === "off");
        const enabled = await PC.enablePush(`Pengguna ${mode}`);
        check(`langganan push aktif di ${mode}`, enabled.ok && enabled.endpoint === endpoint && permission === "granted");
        check(`subscribe memakai registration aktif di ${mode}`, !!activeRegistration.active && !!subscriptionOptions && subscriptionOptions.userVisibleOnly === true);
        check(`langganan ${mode} disimpan ke server`, savedSubscription?.endpoint === endpoint && savedSubscription?.keys?.p256dh === "PUBKEY");
        check(`status aktif terbaca kembali di ${mode}`, (await PC.readPushStatus()).status === "on");
        check(`registration siap dipakai di ${mode}`, registrationCount >= 3);

        await PC.disablePush();
        allowServerSave = false;
        const failedEnable = await PC.enablePush(`Pengguna ${mode}`);
        check(`gagal simpan di ${mode} membersihkan subscription lokal baru`, !failedEnable.ok && localSubscription === null && unsubscribed === 2);
      }
    } finally {
      for (const [name, descriptor] of [...originalGlobals].reverse()) {
        if (descriptor) Object.defineProperty(globalThis, name, descriptor);
        else delete globalThis[name];
      }
    }
  }

  // Service Worker menampilkan push baik halaman browser/PWA terbuka maupun tertutup.
  {
    const fs = await import("node:fs");
    const vm = await import("node:vm");
    const workerSource = fs.readFileSync("public/sw.js", "utf8");
    for (const surface of ["web", "pwa", "tertutup"]) {
      const handlers = new Map();
      const shown = [];
      const messages = [];
      const openClients = surface === "tertutup" ? [] : [{ postMessage: (message) => messages.push(message) }];
      const workerSelf = {
        addEventListener: (type, callback) => handlers.set(type, callback),
        skipWaiting: async () => {},
        clients: { matchAll: async () => openClients, openWindow: async () => {} },
        registration: {
          showNotification: async (title, options) => { shown.push({ title, options }); },
          pushManager: { getSubscription: async () => null, subscribe: async () => null },
        },
        location: { origin: "https://cigatas.test" },
      };
      vm.runInNewContext(workerSource, {
        self: workerSelf,
        URL,
        Date,
        atob,
        fetch: async () => { throw new Error("fetch tidak diharapkan pada push biasa"); },
        caches: { open: async () => ({ match: async () => null }) },
      });
      let pushWork;
      handlers.get("push")({
        data: { json: () => ({ title: `Kabar ${surface}`, body: "Uji notifikasi", type: "info" }) },
        waitUntil: (work) => { pushWork = work; },
      });
      await pushWork;
      check(`service worker menampilkan push di ${surface}`, shown.length === 1 && shown[0].title === `Kabar ${surface}`);
      check(`push ${surface} dikirim ke halaman aktif bila terbuka`, surface === "tertutup" ? messages.length === 0 : messages[0]?.type === "cigatas:push");
    }
  }

  // --- Format waktu persis seperti contoh notifikasi lintas platform ---
  const contoh = new Date("2026-12-05T12:20:02Z"); // 19:20:02 WIB
  check("jam WIB memakai titik dua + detik", ET.formatWIBClock(contoh) === "19:20:02");
  check("jam pendek tanpa detik", ET.formatWIBClock(contoh, false) === "19:20");
  check("hari + tanggal lengkap WIB", ET.formatWIBDayDate(contoh) === "Sabtu, 5 Desember 2026");
  check("baris waktu notifikasi", ET.formatWIBStamp(contoh) === "19:20:02 · Sabtu, 5 Desember 2026");
  check("waktu naive UTC dibaca sebagai UTC", ET.formatWIBStamp("2026-12-05 12:20:02") === "19:20:02 · Sabtu, 5 Desember 2026");
  check("waktu kosong tidak melempar", ET.formatWIBStamp(null) === "-");

  // --- Bentuk kabar sesuai contoh pengguna ---
  const bid = N.buildActivityPayload("bid", { nickname: "Aep Saepuloh", itemName: "Tisu Makan & Tisu Halus", eventSlug: "liqo-akbar", refId: 77, at: contoh });
  check("judul ikut lelang sesuai contoh", bid.title === "🎯 Aep Saepuloh Ikut Lelang Tisu Makan & Tisu Halus!");
  check("isi ikut lelang = jam + tanggal WIB", bid.body === "19:20:02 · Sabtu, 5 Desember 2026");
  check("kabar ikut lelang menuju kegiatan", bid.url === "/kegiatan/liqo-akbar");
  check("kabar membawa timestamp Android", bid.timestamp === contoh.getTime());
  check("jenis kabar ditandai activity", bid.type === "activity" && bid.kind === "bid");
  check("partisipasi biasa tidak memutar voice panjang", bid.voiceId === undefined);
  check("tag kabar unik per kesediaan", bid.tag === "lelang-77");

  const prop = N.buildActivityPayload("proposal", { nickname: "Zainal Arifin", itemName: "Air Mineral", qtyLabel: "10 Dus", refId: 12, at: new Date("2026-12-05T12:18:00Z") });
  check("judul usulan sesuai contoh", prop.title === "📦 Pengajuan Item Baru dari Zainal Arifin");
  check("isi usulan = item · jam WIB", prop.body === "Air Mineral 10 Dus · 19:18");
  check("usulan menuju halaman panitia", prop.url === "/panitia/usulan");
  check("voice proposal generik tanpa nama peserta", prop.voiceId === "proposal" && !prop.voiceId.includes("Zainal"));

  const apr = N.buildActivityPayload("approved", { nickname: "Aep Saepuloh", itemName: "Tisu Makan", qtyLabel: "2 Pack", refId: 77, at: contoh });
  check("judul kesediaan disetujui", apr.title === "✅ Kesediaan Aep Saepuloh Disetujui");
  const aprItem = N.buildActivityPayload("approved", { nickname: "Zainal Arifin", itemName: "Air Mineral", refId: 12, source: "proposal", at: contoh });
  check("judul item baru disetujui", aprItem.title === "✅ Item Baru Disetujui: Air Mineral");
  check("tag usulan berbeda dari kesediaan", aprItem.tag !== apr.tag);

  const ful = N.buildActivityPayload("fulfilled", { nickname: "Aep", itemName: "Air Mineral 10 Dus", eventSlug: "liqo-akbar", refId: 46, at: contoh });
  check("judul item terpenuhi", ful.title === "🎉 Air Mineral 10 Dus Terpenuhi!");
  check("kabar terpenuhi menuju rekap", ful.url === "/rekap/liqo-akbar");
  check("voice terpenuhi hanya membawa ID klip generik", ful.voiceId === "fulfilled" && !JSON.stringify(ful).includes("Aep"));
  check("tag terpenuhi per item", ful.tag === "penuhi-46");

  const panjang = N.buildActivityPayload("bid", { nickname: "N".repeat(120), itemName: "I".repeat(200), at: contoh });
  check("nama panjang dipotong", panjang.title.length < 130);
  check("judul panjang memakai elipsis", panjang.title.includes("…"));

  // --- Matriks sasaran: pengajuan item baru TIDAK ke anggota ---
  check("ikut lelang → panitia & anggota", NT.ACTIVITY_AUDIENCE.bid.panitia && NT.ACTIVITY_AUDIENCE.bid.anggota);
  check("pengajuan item baru → panitia saja", NT.ACTIVITY_AUDIENCE.proposal.panitia && !NT.ACTIVITY_AUDIENCE.proposal.anggota);
  check("item disetujui → keduanya", NT.ACTIVITY_AUDIENCE.approved.panitia && NT.ACTIVITY_AUDIENCE.approved.anggota);
  check("item terpenuhi → keduanya", NT.ACTIVITY_AUDIENCE.fulfilled.panitia && NT.ACTIVITY_AUDIENCE.fulfilled.anggota);
  check("tabel panitia memakai matriks yang sama", NT.ACTIVITY_ROWS.length === 4 && NT.ACTIVITY_ROWS[1].anggota === false);

  const subs = [
    { id: 1, endpoint: "https://a/1", p256dh: "x", auth: "y", nickname: "Panitia", role: "panitia" },
    { id: 2, endpoint: "https://a/2", p256dh: "x", auth: "y", nickname: "Aep", role: "anggota" },
    { id: 3, endpoint: "https://a/3", p256dh: "x", auth: "y", nickname: "Zainal", role: "anggota" },
  ];
  check("usulan hanya ke perangkat panitia", N.audienceFor("proposal", subs).map((s) => s.id).join(",") === "1");
  check("ikut lelang ke semua perangkat", N.audienceFor("bid", subs).length === 3);
  check("disetujui ke semua perangkat", N.audienceFor("approved", subs).length === 3);
  check("terpenuhi ke semua perangkat", N.audienceFor("fulfilled", subs).length === 3);
  check("tanpa langganan tidak ada sasaran", N.audienceFor("bid", []).length === 0);

  // --- Peran perangkat: default aman & tersimpan ---
  await P.saveSubscription({ endpoint: "https://uji.example/anggota", keys: { p256dh: "k", auth: "a" } }, "Aep");
  await P.saveSubscription({ endpoint: "https://uji.example/panitia", keys: { p256dh: "k", auth: "a" } }, "Panitia", "panitia");
  const semua = await P.listSubscriptions();
  check("langganan tanpa peran dianggap anggota", semua.find((s) => s.endpoint.endsWith("/anggota")).role === "anggota");
  check("peran panitia tersimpan", semua.find((s) => s.endpoint.endsWith("/panitia")).role === "panitia");
  check("saring peran panitia", (await P.listSubscriptions("panitia")).every((s) => s.role === "panitia"));
  const hitung = await N.countSubscribers();
  check("hitung perangkat per peran", hitung.panitia >= 1 && hitung.anggota >= 1);
  await P.saveSubscription({ endpoint: "https://uji.example/panitia", keys: { p256dh: "k2", auth: "a2" } }, "Panitia", "anggota");
  check("peran bisa turun saat sesi berakhir", (await P.listSubscriptions()).find((s) => s.endpoint.endsWith("/panitia")).role === "anggota");
  await P.removeSubscription("https://uji.example/anggota");
  await P.removeSubscription("https://uji.example/panitia");
  check("langganan uji dibersihkan", !(await P.listSubscriptions()).some((s) => s.endpoint.includes("uji.example")));

  // --- Riwayat pengiriman tercatat walau belum ada perangkat ---
  const kosong = await N.dispatchActivity("bid", { nickname: "Uji Dispatcher", itemName: "Beras Uji", refId: 999991, at: contoh });
  check("dispatcher tanpa perangkat tetap sukses", kosong.ok === true && kosong.sent === 0);
  const riwayat = await N.getNotifyLog(5);
  check("riwayat mencatat kabar terakhir", riwayat.some((r) => r.title.includes("Uji Dispatcher")));
  check("riwayat memuat tag pencegah ganda", riwayat.every((r) => typeof r.tag === "string"));
  check("riwayat terbaru lebih dulu", riwayat.length < 2 || riwayat[0].id > riwayat[1].id);

  // --- Struktur: hook aktivitas, keamanan, dan PWA ---
  const acts = rd("src/lib/actions.ts");
  const notify = rd("src/lib/notify.ts");
  const subRoute = rd("src/app/api/push/subscribe/route.ts");
  const sw = rd("public/sw.js");
  const onb = rd("src/components/pwa-onboarding.tsx");
  const ilus = rd("src/components/auction-illustration.tsx");
  const css = rd("src/app/globals.css");
  const layout = rd("src/app/layout.tsx");
  const panel = rd("src/components/panitia-push-panel.tsx");
  const halNotif = rd("src/app/panitia/notifikasi/page.tsx");
  const dbSrc = rd("src/lib/db.ts");
  const migN = rd("supabase/migrations/20261205154352_notif_aktivitas.sql");
  const pwaClient = rd("src/lib/pwa-client.ts");
  const audioBridge = rd("src/components/notification-audio-bridge.tsx");
  const audioIdentity = rd("src/lib/cigatas-audio.ts");
  const audioPreferences = rd("src/lib/cigatas-audio-preferences.ts");
  const pushSource = rd("src/lib/push.ts");
  const audioGuide = rd("docs/IDENTITAS-AUDIO-CIGATAS.md");
  const audioBuild = rd("scripts/build-cigatas-audio.mjs");

  check("ikut lelang memicu kabar (dua backend)", (acts.match(/notifyActivity\("bid"/g) || []).length === 2);
  check("usulan item memicu kabar (dua backend)", (acts.match(/notifyActivity\("proposal"/g) || []).length === 2);
  check("kesediaan disetujui memicu kabar", acts.includes('notifyActivity("approved"'));
  check("usulan disetujui memicu kabar item", acts.includes("notifyProposalApproved(id, name)"));
  check("penerimaan barang memeriksa terpenuhi", acts.includes("notifyItemIfFulfilled(f.item_id)") && acts.includes("notifyItemIfFulfilled(sub.item_id)"));
  check("catat jumlah juga memeriksa terpenuhi", acts.includes("notifyItemIfFulfilled(row.item_id)"));
  check("kabar tidak menggagalkan aksi utama", acts.includes('console.error("[actions] notifikasi aktivitas gagal"'));
  check("dispatcher memakai rumus status publik", notify.includes('now.status !== "fulfilled"') && notify.includes("getItemsWithStatus"));
  check("kabar ganda dicegah lewat tag", notify.includes("wasNotified(payload.tag)") && notify.includes("sent > 0"));
  check("langganan mati dibersihkan", notify.includes("if (res.gone) await removeSubscription"));
  check("dispatcher tidak memakai FCM", !notify.includes("fcm") && !notify.includes("firebase"));
  check("kirim push punya batas waktu", rd("src/lib/webpush.ts").includes("AbortSignal.timeout(10_000)"));
  check("pratinjau onboarding untuk panitia", onb.includes('get("onboarding") === "1"'));
  check("peran ditentukan server, bukan browser", subRoute.includes('const role = (await isPanitia()) ? "panitia" : "anggota"') && !subRoute.includes("body.role"));
  check("sw membedakan kabar aktivitas dari RSVP", sw.includes('const isActivity = data.type === "activity"') && sw.includes("!isActivity && hasEvent"));
  check("sw menampilkan waktu aktivitas", sw.includes("options.timestamp = data.timestamp"));
  check("sw memperbaiki kunci VAPID saat perpanjangan", sw.includes("function vapidKeyBytes(") && sw.includes("applicationServerKey: vapidKeyBytes(publicKey)"));
  check("service worker menampilkan push tanpa halaman terbuka", sw.includes('self.addEventListener("push"') && sw.includes("self.registration.showNotification(title, options)") && sw.includes("event.waitUntil((async () => {"));
  check("bunyi push dibiarkan ke kanal Android/browser tanpa pola alarm", sw.includes("renotify: urgent") && !sw.includes("vibrate:") && !sw.includes("sound:") && sw.includes("options.silent = true"));
  check("setelan senyap dan jam tenang tersimpan untuk service worker", audioPreferences.includes("/__audio-preferences") && sw.includes("getAudioPreferences") && sw.includes("saved.pushSound !== false") && sw.includes("isQuietTime(preferences)"));
  check("push menawarkan chime ke aplikasi terbuka", sw.includes('type: "cigatas:push"') && sw.includes("client.postMessage(audioMessage)") && sw.includes("chime: true"));
  check("klik push hanya membuka URL lokal dan membawa ID suara", sw.includes("notificationTargetUrl(d)") && sw.includes("target.origin !== self.location.origin") && sw.includes('searchParams.set("cigatasVoice", data.voiceId)'));
  check("urgent server bisa melewati jam tenang", sw.includes("isQuietTime(preferences) && !urgent") && sw.includes('searchParams.set("cigatasUrgent", "1")') && audioBridge.includes("isCigatasQuietTime(preferences) && !urgent"));
  check("pengumuman rutin memakai info, urgent memakai voice khusus", pushSource.includes('urgent ? "important-announcement" : "information"') && pushSource.includes("...(urgent ? { urgent: true } : {})") && rd("src/app/api/push/announce/route.ts").includes('searchParams.get("urgent") === "1"'));
  check("panitia dapat menandai pengumuman yang benar-benar mendesak", rd("src/components/panitia-information.tsx").includes("Pemberitahuan mendesak") && acts.includes('formData.get("urgent") === "1"') && acts.includes('sendAnnouncementPush({ id, title, body, image_path: imagePath }, { urgent })'));
  check("pengingat lokal mengikuti jam tenang", rd("src/components/event-rsvp.tsx").includes("isCigatasQuietTime(audioPreferences)") && rd("src/components/event-rsvp.tsx").includes("silent,"));
  check("ID voice generik diatur untuk kebutuhan penting", notify.includes('voiceId: "proposal"') && notify.includes('voiceId: "fulfilled"') && pushSource.includes('urgent ? "important-announcement" : "information"') && pushSource.includes('voiceId: "reminder"'));
  const testPushImplementation = pushSource.slice(pushSource.indexOf("export async function sendTestPush"));
  check("uji push memakai alur chime tanpa voice khusus", testPushImplementation.includes('type: "test"') && !testPushImplementation.includes("voiceId:") && sw.includes('type: "cigatas:push"') && sw.includes("chime: true"));
  check("durasi render voice menjaga sasaran pengingat dan penutup", audioBuild.includes('["voice-reminder", 1.17]') && audioBuild.includes('["voice-video-outro", 1.32]'));
  check("penyimpan suara push tidak membawa nama pada klip", sw.includes("validVoiceId(data.voiceId) ? data.voiceId : null") && audioIdentity.includes("isCigatasVoiceId"));
  check("bridge audio terpasang dan memakai pref lokal", layout.includes("<NotificationAudioBridge />") && audioBridge.includes("navigator.serviceWorker?.addEventListener(\"message\"") && audioPreferences.includes("localStorage.setItem"));
  check("identitas audio memakai penyelenggara dan slogan resmi", audioGuide.includes("Korwil Cigatas") && audioGuide.includes("Majelis Pusat QurrotulAin") && audioGuide.includes("Satu Kepedulian, Banyak Kebaikan"));
  check("PWA menjelaskan batas suara saat tertutup", audioGuide.includes("bunyi push mengikuti kanal browser/sistem") && audioGuide.includes("tidak menjanjikan chime atau voice khusus dapat berbunyi di latar belakang"));
  const voiceFilesPresent = Object.values(Audio.CIGATAS_VOICE_CLIPS).every((clip) => fs.existsSync(`public${clip.src}`) && fs.existsSync(`public${clip.sequenceSrc}`));
  check("semua voice MP3 dan urutan chime-plus-voice tersedia", voiceFilesPresent);
  check("master WAV dan chime distribusi tersedia", fs.existsSync("assets/audio/cigatas/masters/signature-chime.wav") && Object.keys(Audio.CIGATAS_VOICE_CLIPS).every((id) => fs.existsSync(`assets/audio/cigatas/masters/voice-${id}.wav`)) && fs.statSync("public/audio/cigatas/signature-chime.mp3").size > 1000);
  check("skrip audio dapat dibuat ulang", audioBuild.includes("durationSeconds = 1.65") && audioBuild.includes("concat=n=2:v=0:a=1") && rd("package.json").includes('"audio:cigatas"'));
  check("onboarding hanya untuk aplikasi terpasang", onb.includes("isStandalone()") && onb.includes("onboardingDone()"));
  check("onboarding mengajak mengaktifkan notifikasi", onb.includes("Aktifkan Notifikasi") && onb.includes("await enablePush(clean)"));
  check("onboarding menandai selesai hanya setelah aktif", onb.includes("markOnboardingDone();") && onb.includes("setStep(3)"));
  check("onboarding memberi jalan keluar bila diblokir", onb.includes("snoozeOnboarding()") && onb.includes('status === "denied"'));
  // Bahasa untuk umum: tidak ada istilah internal (panitia/admin/dispatcher).
  check("onboarding bebas istilah internal", !/panitia|admin|dispatcher|subscriber/i.test(onb));
  check("onboarding menyapa pengguna umum", onb.includes("Selamat Datang") && onb.includes("Lelang Kebaikan Cigatas") && onb.includes("Satu Kepedulian, Banyak Kebaikan"));
  const aboutCopy = rd("src/app/tentang/page.tsx");
  const tutorialCopy = rd("src/app/tutorial/page.tsx");
  const pushPanelCopy = rd("src/components/panitia-push-panel.tsx");
  check("Tentang menjelaskan akses tautan dan PWA opsional", aboutCopy.includes("Situs dapat digunakan langsung") && aboutCopy.includes("pemasangan sebagai PWA ke layar utama tersedia sebagai pilihan"));
  check("Tutorial menjelaskan akses browser dan pemasangan PWA opsional", tutorialCopy.includes("Situs dapat digunakan langsung") && tutorialCopy.includes("memasangnya ke layar utama sebagai PWA") && tutorialCopy.includes("Pemasangan opsional"));
  check("informasi akun membedakan akun dari data formulir bantuan", aboutCopy.includes("tanpa akun atau login") && aboutCopy.includes("formulir meminta nama panggilan dan nomor WhatsApp") && tutorialCopy.includes("Formulir pengajuan bantuan meminta nama panggilan dan nomor WhatsApp"));
  check("salinan onboarding tidak menjanjikan pembaruan realtime atau push pasti", !onb.includes("diperbarui langsung") && !onb.includes("kapan pun") && !onb.includes("akan sampai ke layar Anda") && onb.includes("Penerimaan bergantung pada dukungan browser"));
  check("keterangan notifikasi panitia mengakui izin dan batas perangkat", pushPanelCopy.includes("memerlukan izin") && pushPanelCopy.includes("koneksi") && pushPanelCopy.includes("setelan browser/perangkat"));
  check("onboarding punya tutorial tiga langkah", onb.includes("Tiga Langkah Ikut Lelang") && onb.includes("Pilih kebutuhan") && onb.includes("Serahkan & pantau"));
  check("onboarding punya ajakan bertindak", onb.includes("Lihat Cara Ikut Lelang") && onb.includes("Mulai Ikut Lelang"));
  check("onboarding menyebut akun tidak diperlukan dan field pengajuan", onb.includes("Gratis · Tanpa akun · Pengajuan bantuan meminta nama & WhatsApp") && onb.includes("Nomor WhatsApp wajib") && !onb.includes("Cukup nama panggilan"));
  check("ajakan PWA menjelaskan pemasangan opsional tanpa menjanjikan notifikasi", onb.includes("Pasang Lelang Kebaikan") && onb.includes("Buka lelang lebih cepat dari layar utama") && onb.includes("layar utama (opsional)") && !onb.includes("kabar kebaikan langsung ke layar"));
  check("ilustrasi meniru layar aplikasi lelang", ilus.includes("Lelang Kebaikan") && ilus.includes("Kebutuhan sedang dibuka") && ilus.includes("Ikut Lelang"));
  check("ilustrasi memakai palu brand beranimasi", ilus.includes("/images/gavel.webp") && ilus.includes("animate-gavel") && ilus.includes("animate-bid-float"));
  check("ilustrasi memakai bar progres ganda asli", ilus.includes("bg-amber-300") && ilus.includes("from-emerald-700 to-emerald-500"));
  check("ilustrasi punya badge status seperti aplikasi", ilus.includes("Dalam proses") && ilus.includes("Terpenuhi"));
  check("ilustrasi menampilkan kabar masuk ke layar", ilus.includes("animate-notif-in") && ilus.includes("/icon-192.png"));
  check("ilustrasi punya contoh notifikasi", ilus.includes("NotificationPreview") && ilus.includes("19:20:02 · Sabtu, 5 Desember 2026"));
  check("animasi baru punya keyframes", css.includes("@keyframes cigatasBidFloat") && css.includes("@keyframes cigatasNotifIn"));
  check("animasi tetap hormati kurangi animasi", css.includes("@media (prefers-reduced-motion: reduce)"));
  check("onboarding dipasang di layout", layout.includes("<PwaOnboarding />"));
  check("ajakan pasang menangkap beforeinstallprompt", pwaClient.includes('window.addEventListener("beforeinstallprompt"') && pwaClient.includes("e.preventDefault()"));
  check("panel panitia memakai matriks bersama", panel.includes("ACTIVITY_ROWS") && panel.includes("Siapa Menerima Apa"));
  check("panel panitia tidak mengirim peran dari browser", !panel.includes("role: \"panitia\"") && panel.includes('enablePush("Panitia")'));
  check("halaman notifikasi panitia memuat panel", halNotif.includes("<PanitiaPushPanel counts={subs} log={notifyLog} />"));
  check("skema SQLite punya peran & riwayat", dbSrc.includes("role TEXT NOT NULL DEFAULT 'anggota'") && dbSrc.includes("CREATE TABLE IF NOT EXISTS notify_log"));
  check("versi skema SQLite naik untuk migrasi pengingat harian", Number(dbSrc.match(/const SCHEMA_VERSION = (\d+)/)?.[1] ?? 0) >= 20 && dbSrc.includes("eventOverdueRemindersDDL"));
  const prefs = rd("src/lib/member-prefs.ts");
  const memberSet = rd("src/components/member-settings.tsx");
  const settingsDisclosure = rd("src/components/settings-disclosure.tsx");
  check("panel pengaturan tertutup secara default", settingsDisclosure.includes("<details") && !/<details\b[^>]*\bopen(?:=|\s|>)/.test(settingsDisclosure));
  check("ringkasan panel menampilkan judul, keterangan, dan indikator buka", settingsDisclosure.includes("<summary") && settingsDisclosure.includes("{title}") && settingsDisclosure.includes("{description}") && settingsDisclosure.includes("group-open:rotate-180"));
  check("Data diri diringkas dalam panel lipat", memberSet.includes('title="Data diri untuk pengajuan"') && memberSet.includes('description="Isi sekali agar formulir bantuan lebih cepat."'));
  check("Menu dan Tentang Aplikasi juga bisa dilipat", memberSet.includes('title="Menu & informasi"') && memberSet.includes('title="Tentang Aplikasi"'));
  check("kunci data diri satu sumber", prefs.includes('export const NICKNAME_KEY = "cigatas.nickname"') && memberSet.includes('export { NICKNAME_KEY, CONTACT_KEY } from "@/lib/member-prefs"'));
  check("onboarding tidak menarik layar pengaturan", onb.includes('from "@/lib/member-prefs"') && !onb.includes('from "@/components/member-settings"'));
  check("gerbang muncul lagi bila izin dicabut", onb.includes('if (st === "off" || st === "denied")') && onb.includes("setStep(2)"));
  const notificationSettings = rd("src/components/notification-settings.tsx");
  check("panel notifikasi diringkas saat pertama dibuka", notificationSettings.includes('<SettingsDisclosure') && notificationSettings.includes('title="Notifikasi"'));
  check("pengaturan menyebut kategori kabar secara ringkas", ["Kabar lelang", "Pengingat acara", "Info panitia", "Infaq Dana publik", "Pengajian rutin"].every((label) => notificationSettings.includes(label)));
  check("switch semua notifikasi tetap aksesibel", notificationSettings.includes('role="switch"') && notificationSettings.includes("aria-checked={on}"));
  check("pengaturan senyap push, chime, voice, dan jam tenang terpisah", notificationSettings.includes('aria-label="Aktifkan bunyi push dari kanal browser atau perangkat"') && notificationSettings.includes('aria-label="Aktifkan bunyi khas Cigatas di dalam aplikasi"') && notificationSettings.includes('aria-label="Aktifkan voice untuk kabar penting di dalam aplikasi"') && notificationSettings.includes('aria-label="Aktifkan jam tenang"'));
  check("pengaturan menyediakan rentang jam tenang yang dapat diedit", notificationSettings.includes('aria-label="Mulai jam tenang"') && notificationSettings.includes('aria-label="Selesai jam tenang"') && notificationSettings.includes("22.00–06.00"));
  check("pengaturan menyediakan pratinjau bunyi dan sapaan", notificationSettings.includes("Coba chime") && notificationSettings.includes("Coba sapaan voice"));
  check("pengaturan menjelaskan dukungan Web Push berbeda per platform", notificationSettings.includes("browser web atau PWA") && notificationSettings.includes("berbeda menurut platform") && notificationSettings.includes("izin, koneksi, dan sistem perangkat mengizinkan"));
  check("data pribadi menekankan penyimpanan lokal", memberSet.includes("Disimpan di HP ini") && memberSet.includes("tidak tampil di halaman publik"));
  check("dokumentasi notifikasi tersedia", rd("docs/NOTIFIKASI-PWA.md").includes("Pengajuan item baru  |   ya    |  tidak") && rd("docs/NOTIFIKASI-PWA.md").includes("IDENTITAS-AUDIO-CIGATAS.md"));

  // --- Ikon PWA memakai branding palu lelang ---
  const iconScript = rd("scripts/generate-icons.mjs");
  const manifest = JSON.parse(rd("public/manifest.webmanifest"));
  check("ikon dibuat dari palu brand", iconScript.includes('images", "gavel.webp"') && !iconScript.includes("M12 21.35"));
  check("ikon memakai palet resmi", iconScript.includes('const BRAND = "#078A48"') && iconScript.includes('const GOLD = "#E8B83F"'));
  check("ikon maskable terpisah zona aman", iconScript.includes("icon-maskable-512.png") && manifest.icons.some((i) => i.purpose === "maskable" && i.src === "/icon-maskable-512.png"));
  check("badge notifikasi siluet satu warna", iconScript.includes("badge-96.png") && iconScript.includes('extractChannel("alpha")'));
  check("sw memakai badge siluet", (sw.match(/badge: "\/badge-96.png"/g) || []).length === 2);
  check("manifest bernama brand lelang", manifest.short_name === "Lelang Kebaikan" && manifest.theme_color === "#078A48");
  check("manifest punya pintasan ikut lelang", manifest.shortcuts.some((s) => s.name === "Ikut Lelang") && manifest.shortcuts.some((s) => s.url === "/lacak"));
  for (const f of ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "badge-96.png"]) {
    check(`berkas ikon ${f} ada`, fs.existsSync("public/" + f) && fs.statSync("public/" + f).size > 200);
  }
  check("migrasi menambah peran aman", migN.includes("add column if not exists role text not null default 'anggota'"));
  check("migrasi membatasi nilai peran", migN.includes("check (role in ('anggota', 'panitia'))"));
  check("riwayat hanya untuk server", migN.includes("revoke all on public.notify_log from public, anon, authenticated") && migN.includes("grant select, insert on public.notify_log to service_role"));
}

console.log("== Banner beranda: jarak, tombol Tentang, palu animasi, pita acara ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const home = rd("src/app/page.tsx");
  const carousel = rd("src/components/event-carousel.tsx");
  const heroArtwork = rd("src/components/home-hero-illustrations.tsx");
  const css = rd("src/app/globals.css");
  const wave = rd("src/components/organic-wave-divider.tsx");
  const leaves = rd("src/components/floating-leaves.tsx");

  // --- Banner header elegan & tombol ---
  check("baris CIGATAS · Korwil dihapus dari banner", !home.includes("CIGATAS · Korwil Cigatas"));
  check("tombol diganti Tentang", home.includes("Tentang <ChevronRight") && !home.includes("Korwil Cigatas <ChevronRight"));
  check("tombol tetap menuju halaman tentang", home.includes('href="/tentang"'));
  check("tombol berbagi tetap ada", home.includes('<ShareBanner url="/" label="Bagikan"'));
  check("palu banner beranimasi", home.includes("<AnimatedGavel") && home.includes('from "@/components/animated-gavel"'));
  check("palu banner tidak lagi gambar diam", !home.includes('src="/images/gavel.webp"\n                  alt=""'));

  // --- Banner ringkas; semua acara aktif hanya tampil di marquee ---
  check("kartu kegiatan tidak diulang di dalam banner", !home.includes("Acara Terdekat") && !home.includes("Proyek Pembangunan Aktif"));
  check("proyek tidak punya bagian khusus di beranda", !home.includes('id="proyek"') && !home.includes("home-projects-title"));
  check("judul marquee sesuai untuk semua kegiatan", home.includes("Kegiatan Lelang Aktif") && home.includes("Acara dan proyek aktif tampil bersama di sini."));
  check("marquee beranda menerima semua kegiatan aktif", home.includes("<EventCarousel events={events} />"));
  check("banner tidak lagi memakai tinggi paksa", !home.includes("min-h-[344px]") && !home.includes("pb-20"));
  check("baris tombol punya jarak antar tombol", home.includes('mt-4 flex flex-wrap items-center gap-2.5'));
  const newIllustrations = [
    "hero-illustration-ikhwan.webp",
    "hero-illustration-akhwat.webp",
    "hero-illustration-lelang-majelis.webp",
    "hero-illustration-panitia-majelis.webp",
  ];
  const oldIllustrations = [
    "hero-illustration-giving.webp",
    "hero-illustration-gotong-royong.webp",
    "hero-illustration-learning.webp",
    "hero-illustration-bazaar.webp",
  ];
  check("masjid lama tetap menjadi ilustrasi pertama", heroArtwork.includes('src: "/images/hero-mosque.webp"'));
  check("empat ilustrasi baru sesuai acara Majelis dan Cigatas", newIllustrations.every((name) => heroArtwork.includes(`/images/${name}`) && fs.existsSync(`public/images/${name}`)));
  check("carousel menyebut kajian Ikhwan, Akhwat, lelang dan panitia Majelis", heroArtwork.includes("Kajian Ikhwan Majelis Qurrotul'ain") && heroArtwork.includes("Pengajian Akhwat Korwil Cigatas") && heroArtwork.includes("Lelang kebaikan saat kajian") && heroArtwork.includes("Persiapan panitia acara Majelis") && !heroArtwork.includes("Bazar kebaikan warga"));
  check("ilustrasi generik yang ditolak tidak ikut terpaket", oldIllustrations.every((name) => !fs.existsSync(`public/images/${name}`)));
  check("empat WebP bertema tetap ringan untuk HP", newIllustrations.reduce((total, name) => total + fs.statSync(`public/images/${name}`).size, 0) < 300_000);
  check("beranda memakai rotasi lima gambar, bukan kartu thumbnail", home.includes("<HomeHeroIllustrations />") && !home.includes("hero-gotong-royong.webp"));
  check("rotasi ilustrasi berjalan otomatis", heroArtwork.includes("ROTATION_INTERVAL_MS = 7000") && heroArtwork.includes("setTimeout(() => showSlide(nextIndex)"));
  check("rotasi punya tombol pilih dan jeda yang bisa diakses", heroArtwork.includes('role="group"') && heroArtwork.includes("Tampilkan ilustrasi") && heroArtwork.includes("Jeda pergantian ilustrasi"));
  check("rotasi berhenti untuk reduced-motion", heroArtwork.includes('matchMedia("(prefers-reduced-motion: reduce)")') && heroArtwork.includes("if (paused) return"));
  check("gelombang SVG punya kurva hero lebar dan variasi lain", wave.includes('"calm" | "flow" | "dune" | "hero"') && wave.includes("M0 54 C120 54 150 22 270 22"));
  check("gelombang hero terlihat tanpa ruang divider berlebihan", wave.includes('lg: "h-12 sm:h-14"') && home.includes('variant="hero"') && home.includes('size="lg"'));
  check("ruang bawah banner dipangkas", home.includes('relative z-10 px-4 pb-1 pt-8') && home.includes('<section id="kegiatan" className="scroll-mt-24 px-4 pt-1">'));
  check("gelombang memakai warna section tujuan dan aksen mint", home.includes("color={ORGANIC_WAVE_COLORS.page}") && home.includes('accent="#c6ebd3"'));
  check("daun banner tetap beranimasi", home.includes("<FloatingLeaves") && leaves.includes("leaf-sway") && css.includes("@keyframes cigatasLeafSway"));
  check("animasi daun hormati prefers-reduced-motion", css.includes("@media (prefers-reduced-motion: reduce)") && css.includes(".leaf-sway-slow"));

  // --- Pita kegiatan berjalan walau hanya satu kegiatan aktif ---
  check("keyframes pita acara benar-benar ada", css.includes("@keyframes cigatasMarquee") && css.includes("translateX(-50%)"));
  check("pita tidak lagi bersyarat lebih dari satu", !carousel.includes("events.length > 1 ?"));
  check("kegiatan tunggal digandakan agar pita penuh", carousel.includes("MIN_CARDS") && carousel.includes("Math.ceil(MIN_CARDS / events.length)"));
  check("pita memuat proyek aktif tanpa memfilter jenis kegiatan", !carousel.includes("events.filter((event) => !isProjectEvent") && carousel.includes("const project = isProjectEvent(ev.event_type)"));
  check("proyek menampilkan periode rencana tanpa countdown atau RSVP", carousel.includes("starts = project ? null") && carousel.includes("projectPeriod(ev)") && carousel.includes("<Building2") && carousel.includes("<CalendarPlus"));
  check("loop digandakan dua kali agar sambungan mulus", carousel.includes("const loop = [...base, ...base]"));
  check("animasi selalu dipasang", carousel.includes("animation: `cigatasMarquee ${duration}s linear infinite`"));
  check("kecepatan pita tetap", carousel.includes("(base.length * CARD_STEP) / 40"));
  check("pita berhenti saat disentuh", carousel.includes("onTouchStart={holdBriefly}") && carousel.includes("animationPlayState"));
  check("pita berhenti saat hover & fokus", carousel.includes("onMouseEnter") && carousel.includes("onFocusCapture"));
  check("pita hormati kurangi animasi", carousel.includes("prefers-reduced-motion: reduce") && carousel.includes("!reduced && !paused"));
  check("duplikat tidak mengganggu keyboard", carousel.includes("tabIndex={duplicate ? -1 : 0}") && carousel.includes("aria-hidden={duplicate || undefined}"));
  check("tepi pudar mengikuti latar halaman", carousel.includes("from-[#f7fcf8]"));
}

console.log("== Infaq Dana manual: terpisah dari lelang ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const ID = await import("../src/lib/infaq-dana.ts");

  // Helper murni: nominal rupiah bulat, format internal, tanggal & rekening.
  check("parser menerima nominal biasa", ID.parseRupiah("150000") === 150000);
  check("parser menerima pemisah ribuan", ID.parseRupiah("1.500.000") === 1500000);
  check("parser menerima awalan Rp", ID.parseRupiah("Rp 2.750.000") === 2750000);
  check("nominal nol/negatif/desimal ditolak", ID.parseRupiah("0") === null && ID.parseRupiah("-5") === null && ID.parseRupiah("1,5") === null);
  check("nominal bukan angka ditolak", ID.parseRupiah("seratus") === null && ID.parseRupiah("") === null);
  check("format rupiah internal", ID.formatRupiah(1500000) === "Rp1.500.000");
  check("tanggal transfer tervalidasi", ID.isDateOnly("2026-12-06") && !ID.isDateOnly("2026-02-31") && !ID.isDateOnly("06-12-2026"));
  const confirmationLink = ID.infaqWhatsappLink({
    purpose: "Infaq umum",
    donorName: "Ayu Pertiwi",
    transferDate: "2026-11-27",
    amount: "Rp150.000",
    bankAccount: "Mandiri 1770020743396 a.n. Jono Sujono",
    nameDisplayChoice: "Hamba Allah",
  });
  const confirmationMessage = decodeURIComponent(confirmationLink.split("?text=")[1]);
  check("tautan WA mengarah ke nomor konfirmasi", confirmationLink.startsWith("https://wa.me/6285320199545?text="));
  check("pesan WA memuat tujuan dan rincian formulir", ["Tujuan infaq: Infaq umum", "Nama pengirim: Ayu Pertiwi", "Tanggal transfer: 2026-11-27", "Jumlah transfer: Rp150.000", "Mandiri 1770020743396", "Hamba Allah"].every((detail) => confirmationMessage.includes(detail)));
  check("pesan WA mengingatkan lampiran bukti transfer setelah chat terbuka", confirmationMessage.includes("Setelah WhatsApp terbuka, saya akan melampirkan bukti transfer sendiri di chat"));
  check("nomor Admin Infaq Dana sesuai permintaan", ID.INFAQ_ADMIN_WA === "6282127526055" && ID.INFAQ_ADMIN_WA_DISPLAY === "0821-2752-6055");
  const transparencyTreasurerLink = ID.infaqTransparencyWhatsappLink("bendahara");
  const transparencyAdminLink = ID.infaqTransparencyWhatsappLink("admin");
  check("tautan laporan transparansi menuju Bendahara", transparencyTreasurerLink.startsWith("https://wa.me/6285320199545?text=") && decodeURIComponent(transparencyTreasurerLink).includes("penggunaan/alokasi dana"));
  check("tautan laporan transparansi menuju Admin", transparencyAdminLink.startsWith("https://wa.me/6282127526055?text=") && decodeURIComponent(transparencyAdminLink).includes("laporan transparansi Infaq Dana"));

  // Catat transfer hanya setelah panitia memeriksa rekening.
  const impactBefore = await Q.getPublicImpact();
  const itemsBefore = await Q.getItemsWithStatus(1);
  const countBefore = (await Q.getPublicCashDonations(1)).length;
  const infaqClientKey = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const infaqClientPub = new Uint8Array(await crypto.subtle.exportKey("raw", infaqClientKey.publicKey));
  const infaqAuth = crypto.getRandomValues(new Uint8Array(16));
  const infaqPushSub = {
    endpoint: "https://push.example.com/infaq-notification-test",
    keys: { p256dh: W.bytesToB64url(infaqClientPub), auth: W.bytesToB64url(infaqAuth) },
  };
  await P.saveSubscription(infaqPushSub, "PWA Infaq Uji");
  const originalFetch = globalThis.fetch;
  let infaqPushRequests = 0;
  let infaqPushFailureMode = false;
  globalThis.fetch = async (input, init) => {
    if (String(input) === infaqPushSub.endpoint && init?.method === "POST") {
      infaqPushRequests++;
      if (infaqPushFailureMode) throw new Error("layanan push tidak tersedia");
      return new Response(null, { status: 201 });
    }
    return originalFetch(input, init);
  };
  r = await A.createCashDonationAction(null, fd({
    event_id: 1,
    donor_name: "Bapak Uji Internal",
    amount: "1.500.000",
    donated_on: "2026-12-06",
    payment_method: "transfer",
    bank: "BCA",
    reference: "UJI-001",
    purpose: "Dana konsumsi",
    show_public: "1",
    public_name: "Keluarga Uji",
    note: "Catatan privat panitia",
  }));
  check("catat infaq dana berhasil", r.ok === true);
  const cashId = r.id;
  const internal = (await Q.getCashDonations(1)).find((d) => d.id === cashId);
  check("nominal tersimpan untuk internal", internal && internal.amount === 1500000);
  check("nama pengirim hanya di data internal", internal && internal.donor_name === "Bapak Uji Internal");
  check("catatan privat tersimpan", internal && internal.note === "Catatan privat panitia");
  check("status awal terverifikasi", internal && internal.status === "verified");
  check("cara penerimaan transfer tersimpan", internal && internal.payment_method === "transfer");

  const directCashResult = await A.createCashDonationAction(null, fd({
    event_id: 1,
    donor_name: "Pemberi Tunai Uji",
    amount: "275000",
    donated_on: "2026-12-06",
    payment_method: "cash",
    bank: "BCA seharusnya diabaikan",
    reference: "REF-TUNAI-SEHARUSNYA-DIABAIKAN",
    show_public: "0",
    note: "Diserahkan langsung",
  }));
  const directCash = await Q.getCashDonationById(directCashResult.id);
  check("penerimaan tunai langsung tersimpan", directCashResult.ok && directCash?.payment_method === "cash");
  check("penerimaan tunai tidak menyimpan bank/referensi transfer", directCash?.bank === "" && directCash.reference === "");

  // Tampilan publik tidak membawa nominal maupun nama asli rekening.
  let publik = await Q.getPublicCashDonations(1);
  const publicRow = publik.find((d) => d.id === cashId);
  check("catatan publik memakai nama tampilan", publicRow && publicRow.public_name === "Keluarga Uji");
  check("catatan publik tidak punya field nominal", publicRow && !Object.hasOwn(publicRow, "amount"));
  check("catatan publik tidak punya nama asli", publicRow && !Object.hasOwn(publicRow, "donor_name"));
  check("catatan publik tidak punya catatan internal", publicRow && !Object.hasOwn(publicRow, "note"));
  check("catatan publik tidak punya referensi", publicRow && !Object.hasOwn(publicRow, "reference"));
  check("cara penerimaan tetap internal", publicRow && !Object.hasOwn(publicRow, "payment_method"));

  // Paling penting: uang tidak bercampur dengan statistik lelang.
  const impactAfter = await Q.getPublicImpact();
  const itemsAfter = await Q.getItemsWithStatus(1);
  check("dampak publik tidak berubah", JSON.stringify(impactAfter) === JSON.stringify(impactBefore));
  check("progres item tidak berubah", JSON.stringify(itemsAfter) === JSON.stringify(itemsBefore));
  let summary = await Q.getCashDonationSummary(1);
  check("ringkasan internal menjumlah nominal", summary.total >= 1500000 && summary.count >= 1);

  // Edit manual tetap diperbolehkan; void menyembunyikan dari publik & total.
  r = await A.updateCashDonationAction(null, fd({
    id: cashId,
    event_id: 1,
    donor_name: "Bapak Uji Internal",
    amount: "1750000",
    donated_on: "2026-12-06",
    bank: "BCA",
    reference: "UJI-001-R",
    purpose: "Dana konsumsi",
    show_public: "1",
    public_name: "Keluarga Uji",
    note: "Dikoreksi setelah cocok mutasi",
  }));
  check("edit infaq dana berhasil", r.ok === true);
  check("nominal terkoreksi", (await Q.getCashDonations(1)).find((d) => d.id === cashId).amount === 1750000);

  r = await A.voidCashDonationAction(cashId, "Uji pembatalan");
  check("void berhasil", r.ok === true);
  check("void hilang dari publik", !(await Q.getPublicCashDonations(1)).some((d) => d.id === cashId));
  check("void tidak masuk ringkasan", (await Q.getCashDonationSummary(1)).total === summary.total - 1500000);
  r = await A.restoreCashDonationAction(cashId);
  check("pulihkan berhasil", r.ok === true);
  publik = await Q.getPublicCashDonations(1);
  check("pulihan kembali ke publik", publik.some((d) => d.id === cashId));
  const restoredCash = await Q.getCashDonationById(cashId);
  check("alasan batal tetap menjadi riwayat setelah dipulihkan", restoredCash?.status === "verified" && restoredCash.void_reason === "Uji pembatalan");

  // Anonim & privasi.
  r = await A.createCashDonationAction(null, fd({
    event_id: 1,
    donor_name: "Nama Asli Rahasia",
    amount: "100000",
    donated_on: "2026-12-06",
    show_public: "1",
    public_name: "",
  }));
  const anon = (await Q.getPublicCashDonations(1)).find((d) => d.id === r.id);
  check("nama publik kosong menjadi Hamba Allah", anon && anon.public_name === "Hamba Allah");
  check("nama asli anonim tidak bocor", anon && !JSON.stringify(anon).includes("Nama Asli Rahasia"));

  r = await A.createCashDonationAction(null, fd({
    event_id: 1,
    donor_name: "Tidak Mau Tampil",
    amount: "50000",
    donated_on: "2026-12-06",
  }));
  check("pilihan tanpa publik tersimpan", r.ok === true);
  check("form lama tanpa cara penerimaan tetap tercatat sebagai transfer", (await Q.getCashDonationById(r.id))?.payment_method === "transfer");
  check("tidak tampil bila show_public mati", !(await Q.getPublicCashDonations(1)).some((d) => d.id === r.id));
  check("push hanya terkirim untuk ucapan infaq yang tampil publik", infaqPushRequests === 2);
  infaqPushFailureMode = true;
  r = await A.createCashDonationAction(null, fd({
    event_id: 1,
    donor_name: "Uji Push Gagal",
    amount: "75000",
    donated_on: "2026-12-06",
    show_public: "1",
    public_name: "Keluarga Uji",
  }));
  check("kegagalan layanan push tidak membatalkan pencatatan", r.ok === true && (await Q.getCashDonationById(r.id))?.status === "verified");
  check("kegagalan push hanya terjadi pada percobaan catat publik", infaqPushRequests === 3);
  globalThis.fetch = originalFetch;
  await P.removeSubscription(infaqPushSub.endpoint);
  check("perangkat uji push infaq dibersihkan", !(await P.listSubscriptions()).some((s) => s.endpoint === infaqPushSub.endpoint));
  check("nominal tidak valid ditolak", (await A.createCashDonationAction(null, fd({ donor_name: "X", amount: "0", donated_on: "2026-12-06" }))).ok === false);
  check("tanggal tidak valid ditolak", (await A.createCashDonationAction(null, fd({ donor_name: "X", amount: "1000", donated_on: "2026-02-31" }))).ok === false);
  check("cara penerimaan tidak dikenal ditolak", (await A.createCashDonationAction(null, fd({ donor_name: "X", amount: "1000", donated_on: "2026-12-06", payment_method: "kartu" }))).ok === false);

  // Struktur: tabel & halaman terpisah, nominal tidak ditampilkan publik.
  const schema = rd("supabase/migrations/20261206004230_infaq_dana_manual.sql");
  const pub = rd("src/app/infaq-dana/page.tsx");
  const q = rd("src/lib/queries.ts");
  check("skema infaq dana terpisah", rd("src/lib/db.ts").includes("CREATE TABLE IF NOT EXISTS cash_donations"));
  const methodMigration = rd("supabase/migrations/20261206225523_infaq_dana_payment_method.sql");
  check("skema membedakan penerimaan tunai dan transfer", methodMigration.includes("payment_method") && methodMigration.includes("'cash'") && methodMigration.includes("'transfer'") && rd("src/lib/db.ts").includes("payment_method TEXT NOT NULL DEFAULT 'transfer'"));
  check("form panitia dapat memilih tunai langsung atau transfer", rd("src/components/panitia-cash-donations.tsx").includes('name="payment_method"') && rd("src/components/panitia-cash-donations.tsx").includes("Tunai langsung") && rd("src/components/panitia-cash-donations.tsx").includes("Transfer bank"));
  check("migrasi melindungi nominal dari anon", schema.includes("revoke all on public.cash_donations from public, anon, authenticated") && schema.includes("amount bigint not null"));
  check("kueri publik tidak memilih nominal", !q.includes("d.amount") || q.includes("d.status = 'verified'"));
  check("halaman publik menampilkan daftar rekening BCA dan Mandiri", pub.includes("INFAQ_BANK_ACCOUNTS") && pub.includes("account.number") && pub.includes("account.holder"));
  const infaqForm = rd("src/components/infaq-confirmation-form.tsx");
  check("formulir konfirmasi menyediakan infaq umum, kegiatan, dan kegiatan lain", infaqForm.includes("Infaq umum") && infaqForm.includes("Pilih kegiatan") && infaqForm.includes("Kegiatan lain (tulis sendiri)"));
  check("formulir meminta rincian transfer dan izin nama", ["donorName", "transferDate", "amount", "bankName", "nameDisplayChoice"].every((field) => infaqForm.includes(`name=\"${field}\"`)) && infaqForm.includes("Tampilkan sebagai Hamba Allah"));
  check("formulir konfirmasi dibuka sebagai bottom sheet dari tombol", infaqForm.includes('import { BottomSheet }') && infaqForm.includes("<BottomSheet open={open}") && infaqForm.includes('aria-haspopup=\"dialog\"') && infaqForm.includes("Konfirmasi via WhatsApp"));
  check("formulir membuka WhatsApp dengan pesan terisi dan mengingatkan lampiran", infaqForm.includes("infaqWhatsappLink({") && infaqForm.includes("window.open(link") && infaqForm.includes("unggah bukti transfer sendiri di chat"));
  const homePage = rd("src/app/page.tsx");
  check("kartu Infaq Dana beranda membuka pilihan umum tanpa kegiatan terpilih", homePage.includes('href=\"/infaq-dana\"') && !homePage.includes("donationEvent"));
  check("halaman Infaq Dana menawarkan laporan penerimaan dan penggunaan/alokasi", pub.includes("Laporan &amp; Transparansi Infaq Dana") && pub.includes("ringkasan penerimaan, penggunaan, atau alokasi dana"));
  check("halaman publik mencantumkan kontak Bendahara dan Admin", pub.includes("WhatsApp Bendahara") && pub.includes("WhatsApp Admin") && pub.includes("INFAQ_CONFIRM_WA_DISPLAY") && pub.includes("INFAQ_ADMIN_WA_DISPLAY"));
  check("halaman publik tidak memformat rupiah", !pub.includes("formatRupiah") && !pub.includes("d.amount"));
  check("panitia punya halaman khusus", rd("src/app/panitia/infaq-dana/page.tsx").includes("CashDonationManager"));
  check("navigasi panitia memuat Infaq Dana", rd("src/components/admin-nav.tsx").includes('href: "/panitia/infaq-dana"'));
  const infaqLinkCard = rd("src/components/infaq-dana-link.tsx");
  check("kartu Infaq Dana memakai latar krem dan aksen amber berbeda", infaqLinkCard.includes("bg-amber-50") && infaqLinkCard.includes("ring-amber-200/80") && infaqLinkCard.includes("text-amber-700"));
  check("pengaturan notifikasi mencantumkan Infaq Dana publik", rd("src/components/notification-settings.tsx").includes("Infaq Dana publik"));
  check("onboarding menampilkan contoh push Infaq Dana", rd("src/components/pwa-onboarding.tsx").includes("Kabar Infaq Dana") && rd("src/components/pwa-onboarding.tsx").includes("Jumlah infaq tetap dirahasiakan"));
  const tentangPublik = rd("src/app/tentang/page.tsx");
  check("penjelasan Tentang membedakan dua jalur", tentangPublik.includes("Infaq Dana") && tentangPublik.includes("Jumlah infaq tidak ditampilkan"));
  const bahasaPublik = [
    pub,
    rd("src/components/infaq-dana-link.tsx"),
    rd("src/components/infaq-copy-account.tsx"),
    rd("src/components/infaq-confirmation-form.tsx"),
    tentangPublik,
    rd("src/app/page.tsx"),
    rd("src/app/kegiatan/[slug]/page.tsx"),
    rd("src/components/pwa-onboarding.tsx"),
    rd("src/app/layout.tsx"),
    rd("src/app/rekap/[slug]/page.tsx"),
    rd("src/components/public-impact.tsx"),
  ].join("\n");
  check("bahasa publik bebas istilah internal", !/\b(manual|pembukuan|nominal|verifikasi|terverifikasi|diverifikasi|payment gateway|kode bayar|target rupiah|catatan publik|papan peringkat|dicatat terpisah|tercatat terpisah|pencatatan internal|jalur bantuan|internal)\b/i.test(bahasaPublik));
  check("halaman infaq memakai sapaan yang hangat", pub.includes("Terima Kasih, Orang Baik") && pub.includes("Nama boleh tampil, jumlah infaq tidak"));
  check("langkah infaq memakai bahasa sehari-hari", pub.includes("Transfer sesuai kemampuan") && pub.includes("Kirim konfirmasi") && pub.includes("Dana sudah masuk") && pub.includes("Pengurus memeriksa rekening"));
  check("penjelasan nama mengikuti izin donatur", pub.includes("jika Anda izinkan") && pub.includes("nama rekening pengirim tidak ditampilkan"));
  check("template WhatsApp mencantumkan pilihan dan nama yang boleh ditampilkan", confirmationMessage.includes("Pilihan nama di halaman ucapan terima kasih: Hamba Allah") && confirmationMessage.includes("Nama untuk ditampilkan: -"));
}

console.log("== Rekap Bendahara, multi-acara & nama tanpa pengakuan ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const R = await import("../src/lib/cash-recap.ts");
  const ID = await import("../src/lib/infaq-dana.ts");
  const E = await import("../src/lib/export.ts");
  const CE = await import("../src/lib/cash-recap-export.ts");

  // Tiga pilihan nama: publik tidak pernah menerima nama asli untuk anonim/tanpa nama.
  let r = await A.submitHelpAction(null, fd({
    item_id: 6,
    nickname: "Nama Rahasia Anonim",
    qty: 1,
    contact: "081200009901",
    public_visibility: "anonymous",
  }));
  check("pilihan Hamba Allah tersimpan", r.ok === true);
  const anonSub = await Q.getSubmissionByCode(r.code);
  r = await A.decideSubmissionAction(anonSub.id, "approved", "Silakan, terima kasih.");
  check("pengajuan anonim disetujui", r.ok === true);
  let publik = (await Q.getItemsWithStatus(1, "public")).find((i) => i.id === 6);
  check("anonim tampil sebagai Hamba Allah", !!publik && publik.donors.some((d) => d.name === "Hamba Allah"));
  check("nama asli anonim tidak bocor", !!publik && !JSON.stringify(publik).includes("Nama Rahasia Anonim"));
  r = await A.updateSubmissionAction(null, fd({
    id: anonSub.id,
    nickname: "Nama Privat Anonim Diedit",
    qty: anonSub.qty,
    qty_label: anonSub.qty_label,
    unit: anonSub.unit,
    availability: anonSub.availability,
    message: anonSub.message,
    contact: anonSub.contact,
  }));
  check("edit nama pengajuan anonim berhasil", r.ok === true);
  publik = (await Q.getItemsWithStatus(1, "public")).find((i) => i.id === 6);
  check("anonim tetap Hamba Allah setelah koreksi nama", !!publik && publik.donors.some((d) => d.name === "Hamba Allah"));
  check("nama baru anonim tidak bocor", !!publik && !JSON.stringify(publik).includes("Nama Privat Anonim Diedit"));

  r = await A.submitHelpAction(null, fd({
    item_id: 6,
    nickname: "Nama Rahasia Tersembunyi",
    qty: 1,
    qty_label: "Team Rahasia",
    contact: "081200009902",
    public_visibility: "hidden",
  }));
  check("pilihan tanpa nama tersimpan", r.ok === true);
  const hiddenSub = await Q.getSubmissionByCode(r.code);
  r = await A.decideSubmissionAction(hiddenSub.id, "approved", "Diterima untuk uji.");
  check("pengajuan tanpa nama disetujui", r.ok === true);
  const hiddenFul = (await Q.getFulfillments(6)).find((f) => f.submission_id === hiddenSub.id);
  r = await A.toggleReceivedAction(hiddenFul.id, true);
  check("pengajuan tanpa nama dapat diterima", r.ok === true);
  const hiddenAfterReceive = (await Q.getFulfillments(6)).find((f) => f.id === hiddenFul.id);
  r = await A.updateFulfillmentAction(null, fd({
    id: hiddenFul.id,
    person_name: "Nama Privat Tanpa Nama Diedit",
    qty: hiddenAfterReceive.qty,
    qty_label: hiddenAfterReceive.qty_label,
    note: hiddenAfterReceive.note,
    contact: hiddenSub.contact,
    item_id: 6,
  }));
  check("edit catatan tersembunyi berhasil", r.ok === true);
  publik = (await Q.getItemsWithStatus(1, "public")).find((i) => i.id === 6);
  check("tanpa nama tidak masuk daftar publik", !!publik && !publik.donors.some((d) => d.name === "Nama Rahasia Tersembunyi"));
  check("tanpa nama tetap dihitung sebagai orang", !!publik && publik.hidden_donor_count >= 1 && publik.donor_count > publik.donors.length);
  check("keterangan tanpa nama tidak bocor", !!publik && !publik.received_labels.some((x) => x.includes("Team Rahasia")));
  check("payload publik tanpa nama tidak memuat identitas", !!publik && !JSON.stringify(publik).includes("Nama Rahasia Tersembunyi") && !JSON.stringify(publik).includes("Nama Privat Tanpa Nama Diedit"));

  // Buku uang masuk dan keluar dipisah per kegiatan; alokasi bukan penerimaan.
  const before1 = R.summarizeCashRecap(await Q.getCashDonations(1), await Q.getCashAllocations(1));
  r = await A.createCashDonationAction(null, fd({
    event_id: 1,
    donor_name: "Donatur Rekap Satu",
    public_visibility: "anonymous",
    amount: "1.000.000",
    donated_on: "2026-12-06",
    bank: "BCA",
    reference: "REKAP-1",
  }));
  check("uang masuk rekap tercatat", r.ok === true);
  const don1 = r.id;
  r = await A.updateCashDonationAction(null, fd({
    id: don1,
    event_id: 2,
    donor_name: "Donatur Rekap Satu",
    amount: "1000000",
    donated_on: "2026-12-06",
    public_visibility: "anonymous",
  }));
  check("donasi acara tidak bisa dipindah dengan edit", r.ok === false);
  let donationScopeBlocked = false;
  try {
    getDb().prepare("UPDATE cash_donations SET event_id=2 WHERE id=?").run(don1);
  } catch { donationScopeBlocked = true; }
  check("database mengunci cakupan donasi", donationScopeBlocked);
  let donationDeleteBlocked = false;
  try {
    getDb().prepare("DELETE FROM cash_donations WHERE id=?").run(don1);
  } catch { donationDeleteBlocked = true; }
  check("catatan infaq tidak dihapus tanpa jejak", donationDeleteBlocked);

  r = await A.createCashAllocationAction(null, fd({
    event_id: 1,
    amount: "400.000",
    allocated_on: "2026-12-06",
    spent_on: "2026-12-06",
    status: "spent",
    purpose: "Belanja konsumsi acara satu",
    recipient: "Toko Uji",
    note: "Nota di bendahara",
  }));
  check("penggunaan dana tercatat", r.ok === true);
  const alloc1 = r.id;
  let alloc = await Q.getCashAllocationById(alloc1);
  check("status penggunaan tersimpan", alloc && alloc.status === "spent" && alloc.amount === 400000);
  let recap1 = R.summarizeCashRecap(await Q.getCashDonations(1), await Q.getCashAllocations(1));
  check("uang masuk bertambah sekali", recap1.incomeTotal === before1.incomeTotal + 1000000);
  check("uang keluar bukan penerimaan", recap1.spentTotal === before1.spentTotal + 400000);
  check("saldo kas sesuai uang masuk dikurangi penggunaan", recap1.cashBalance === recap1.incomeTotal - recap1.spentTotal);

  // Alokasi acara lain tidak boleh menutup/mengotori acara pertama.
  const before2 = R.summarizeCashRecap(await Q.getCashDonations(2), await Q.getCashAllocations(2));
  r = await A.createCashDonationAction(null, fd({
    event_id: 2,
    donor_name: "Donatur Rekap Dua",
    amount: "500000",
    donated_on: "2026-12-06",
    show_public: "1",
    public_name: "Keluarga Dua",
  }));
  check("uang masuk acara kedua tercatat", r.ok === true);
  r = await A.createCashAllocationAction(null, fd({
    event_id: 2,
    amount: "700000",
    allocated_on: "2026-12-06",
    status: "allocated",
    purpose: "Alokasi melebihi acara dua",
  }));
  check("alokasi acara kedua tercatat", r.ok === true);
  const alloc2 = r.id;
  r = await A.updateCashAllocationAction(null, fd({
    id: alloc2,
    event_id: 1,
    amount: "700000",
    allocated_on: "2026-12-06",
    status: "allocated",
    purpose: "Alokasi melebihi acara dua",
  }));
  check("alokasi tidak bisa dipindah acara dengan edit", r.ok === false);
  const after2 = R.summarizeCashRecap(await Q.getCashDonations(2), await Q.getCashAllocations(2));
  const after1 = R.summarizeCashRecap(await Q.getCashDonations(1), await Q.getCashAllocations(1));
  check("saldo acara pertama tidak tercampur", after1.incomeTotal === before1.incomeTotal + 1000000 && after1.spentTotal === before1.spentTotal + 400000);
  check("kelebihan alokasi acara kedua terdeteksi", after2.overAllocated === true && after2.incomeTotal === before2.incomeTotal + 500000);
  const balances = R.summarizeCashByScope(await Q.getCashDonations(), await Q.getCashAllocations(), await Q.getAllEvents());
  check("rekap per acara memisahkan saldo", balances.find((b) => b.eventId === 2)?.summary.overAllocated === true);
  check("parse cakupan rekap", R.parseCashScope("general") === "general" && R.parseCashScope("2") === 2 && R.parseCashScope("x") === "all");

  // Penerimaan barang hasil pembelian: tautan saja, nominal tidak disalin.
  r = await A.addFulfillmentAction(null, fd({
    item_id: 1,
    person_name: "Pembeli Rahasia",
    qty: 2,
    public_visibility: "anonymous",
    cash_allocation_id: alloc1,
  }));
  check("penerimaan barang tertaut ke alokasi", r.ok === true);
  const receipts = await Q.getCashAllocationReceipts(1);
  const linkedReceipt = receipts.find((x) => x.allocation_id === alloc1);
  check("tautan penerimaan terbaca", !!linkedReceipt);
  check("nominal alokasi tidak masuk fulfillment", !Object.hasOwn(linkedReceipt || {}, "amount"));
  const pubItem1 = (await Q.getItemsWithStatus(1, "public")).find((i) => i.id === 1);
  check("barang hasil pembelian tetap memakai pilihan nama", !!pubItem1 && !JSON.stringify(pubItem1).includes("Pembeli Rahasia"));
  const item2 = (await Q.getItemsWithStatus(2))[0];
  r = await A.addFulfillmentAction(null, fd({
    item_id: item2.id,
    person_name: "Penjaga Acara",
    qty: 1,
    cash_allocation_id: alloc1,
  }));
  check("alokasi tidak bisa dipakai lintas acara", r.ok === false);
  r = await A.setCashAllocationStatusAction(alloc1, "void", "Coba batalkan setelah barang diterima");
  check("alokasi bertautan tidak bisa dibatalkan tanpa melepas barang", r.ok === false);
  let allocationStatusBlocked = false;
  try {
    getDb().prepare("UPDATE cash_allocations SET status='void' WHERE id=?").run(alloc1);
  } catch { allocationStatusBlocked = true; }
  check("database menjaga status alokasi bertautan", allocationStatusBlocked);
  let allocationDeleteBlocked = false;
  try {
    getDb().prepare("DELETE FROM cash_allocations WHERE id=?").run(alloc1);
  } catch { allocationDeleteBlocked = true; }
  check("catatan penggunaan tidak dihapus tanpa jejak", allocationDeleteBlocked);
  r = await A.setCashAllocationStatusAction(alloc1, "allocated");
  check("alokasi bertautan tidak bisa kembali menjadi belum digunakan", r.ok === false);
  r = await A.deleteFulfillmentAction(linkedReceipt.fulfillment_id);
  check("penerimaan tertaut tidak bisa dihapus sebelum unlink beralasan", r.ok === false && /Lepas tautan dengan alasan/.test(r.error));
  let linkedReceiptDeleteBlocked = false;
  try { getDb().prepare("DELETE FROM fulfillments WHERE id=?").run(linkedReceipt.fulfillment_id); }
  catch { linkedReceiptDeleteBlocked = true; }
  check("database menjaga penerimaan tertaut dari penghapusan langsung", linkedReceiptDeleteBlocked);
  check("penerimaan dan tautan tetap ada setelah penghapusan ditolak", (await Q.getFulfillments(1)).find((f) => f.id === linkedReceipt.fulfillment_id)?.cash_allocation_id === alloc1);
  r = await A.updateCashAllocationAction(null, fd({
    id: alloc1,
    event_id: 1,
    amount: "400000",
    allocated_on: "2026-12-06",
    status: "allocated",
    purpose: "Belanja konsumsi acara satu",
  }));
  check("edit tidak bisa melepas status penggunaan yang sudah diterima", r.ok === false);

  // Tautan yang keliru hanya dapat dilepas dengan alasan; status alokasi tidak
  // berubah dan riwayat pelepasan disimpan bersama perubahan tautannya.
  r = await A.unlinkCashAllocationAction(linkedReceipt.fulfillment_id, "   ");
  check("alasan unlink kosong ditolak", r.ok === false);
  check("tautan tidak berubah saat alasan unlink kosong", (await Q.getFulfillments(1)).find((f) => f.id === linkedReceipt.fulfillment_id)?.cash_allocation_id === alloc1);
  r = await A.unlinkCashAllocationAction(linkedReceipt.fulfillment_id, "Salah memilih alokasi");
  check("tautan penerimaan dapat dilepas", r.ok === true);
  check("penerimaan tidak lagi menautkan alokasi", (await Q.getCashAllocationReceipts(1)).every((x) => x.fulfillment_id !== linkedReceipt.fulfillment_id));
  r = await A.setCashAllocationStatusAction(alloc1, "void", "Pembatalan setelah tautan dilepas");
  check("alokasi dapat dibatalkan setelah tautan dilepas", r.ok === true);
  r = await A.setCashAllocationStatusAction(alloc1, "allocated");
  check("alokasi dapat diaktifkan setelah tautan dilepas", r.ok === true && (await Q.getCashAllocationById(alloc1))?.void_reason === "Pembatalan setelah tautan dilepas");
  r = await A.setCashAllocationStatusAction(alloc1, "spent", "", "2026-12-06");
  check("alokasi dapat ditandai digunakan kembali", r.ok === true && (await Q.getCashAllocationById(alloc1))?.status === "spent");

  r = await A.addItemAction(null, fd({ event_id: 1, name: "Uji Hapus Tautan Dana", target_label: "1 Pcs", unit: "Pcs", category: "barang" }));
  const linkedItem = (await Q.getItemsWithStatus(1)).find((i) => i.name === "Uji Hapus Tautan Dana");
  r = await A.addFulfillmentAction(null, fd({ item_id: linkedItem.id, person_name: "Catatan Tertaut", qty: 1, cash_allocation_id: alloc1 }));
  check("penerimaan uji untuk penghapusan tertaut dibuat", r.ok === true);
  const linkedForDelete = (await Q.getFulfillments(linkedItem.id))[0];
  r = await A.deleteItemAction(linkedItem.id);
  check("kebutuhan tertaut tidak bisa dihapus sebelum unlink", r.ok === false && /Lepas tautan dengan alasan/.test(r.error));
  let linkedItemCascadeBlocked = false;
  try { getDb().prepare("DELETE FROM items WHERE id=?").run(linkedItem.id); }
  catch { linkedItemCascadeBlocked = true; }
  check("trigger database juga menahan cascade penghapusan kebutuhan", linkedItemCascadeBlocked);
  check("kebutuhan dan penyerahan tetap ada setelah cascade ditolak", !!(await Q.getFulfillments(linkedItem.id)).find((f) => f.id === linkedForDelete.id));
  r = await A.unlinkCashAllocationAction(linkedForDelete.id, "Catatan pembelian dipindahkan");
  check("tautan untuk catatan yang akan dihapus dilepas dengan alasan", r.ok === true);
  check("alasan unlink tersimpan di riwayat fulfillment", getDb().prepare("SELECT note FROM status_logs WHERE entity_type='fulfillment' AND entity_id=? AND status='tautan-infaq-dilepas'").get(linkedForDelete.id)?.note.includes("Catatan pembelian dipindahkan"));
  r = await A.deleteItemAction(linkedItem.id);
  check("kebutuhan dapat dihapus setelah tautan dilepas", r.ok === true && !(await Q.getItemsWithStatus(1)).some((i) => i.id === linkedItem.id));

  // Infaq umum tidak bisa menjadi sumber barang acara.
  r = await A.createCashAllocationAction(null, fd({
    event_id: "",
    amount: "50000",
    allocated_on: "2026-12-06",
    spent_on: "2026-12-06",
    status: "spent",
    purpose: "Dana umum",
  }));
  const allocGeneral = r.id;
  r = await A.addFulfillmentAction(null, fd({
    item_id: 1,
    person_name: "Penjaga Acara",
    qty: 1,
    cash_allocation_id: allocGeneral,
  }));
  check("infaq umum tidak otomatis menjadi barang acara", r.ok === false);
  check("infaq umum masuk cakupan terpisah", (await Q.getCashDonations(null)).every((d) => d.event_id === null));
  check("alokasi umum masuk cakupan terpisah", (await Q.getCashAllocations(null)).some((a) => a.id === allocGeneral));

  // Koreksi tetap berupa pembatalan ber-alasan dan tidak ikut dihitung.
  r = await A.setCashAllocationStatusAction(alloc2, "void", "Salah alokasi acara");
  check("pembatalan penggunaan berhasil", r.ok === true);
  alloc = await Q.getCashAllocationById(alloc2);
  check("alasan pembatalan tersimpan", alloc && alloc.status === "void" && alloc.void_reason === "Salah alokasi acara");
  check("void tidak mengurangi saldo", R.summarizeCashRecap([], [alloc]).allocatedTotal === 0);
  r = await A.setCashAllocationStatusAction(alloc2, "allocated");
  check("pemulihan alokasi berhasil", r.ok === true);
  alloc = await Q.getCashAllocationById(alloc2);
  check("alasan batal alokasi tetap menjadi riwayat setelah dipulihkan", alloc && alloc.status === "allocated" && alloc.void_reason === "Salah alokasi acara");
  r = await A.setCashAllocationStatusAction(alloc2, "void", "Dibatalkan kembali setelah pemeriksaan");
  check("pembatalan ulang tetap memakai alasan baru", r.ok === true && (await Q.getCashAllocationById(alloc2))?.void_reason === "Dibatalkan kembali setelah pemeriksaan");

  // Kegiatan dengan buku uang tidak boleh dihapus lalu dananya jadi infaq umum.
  r = await A.deleteEventAction(2);
  check("kegiatan bercatatan uang tidak bisa dihapus", r.ok === false);
  let directDeleteBlocked = false;
  try {
    getDb().prepare("DELETE FROM events WHERE id=2").run();
  } catch {
    directDeleteBlocked = true;
  }
  check("trigger database juga menjaga buku acara", directDeleteBlocked);

  // Realokasi resmi: infaq umum <-> acara, bukan donasi dan bukan pengeluaran.
  r = await A.createCashDonationAction(null, fd({
    event_id: "",
    donor_name: "Donatur Infaq Umum",
    amount: "1000000",
    donated_on: "2026-12-06",
    public_visibility: "hidden",
  }));
  check("donasi infaq umum untuk realokasi tercatat", r.ok === true);
  const generalBefore = R.summarizeCashRecap(await Q.getCashDonations(null), await Q.getCashAllocations(null), await Q.getCashReallocations(null), "general");
  const eventBefore = R.summarizeCashRecap(await Q.getCashDonations(1), await Q.getCashAllocations(1), await Q.getCashReallocations(1), 1);

  r = await A.createCashReallocationAction(null, fd({
    direction: "to_event",
    event_id: 1,
    amount: "500000",
    reallocated_on: "2026-12-06",
    reason: "Menunjang konsumsi acara sesuai keputusan pengurus",
    recorded_by: "Jono Sujono",
    approved_by: "Jono Sujono",
  }));
  check("realokasi infaq umum ke acara tercatat", r.ok === true);
  const reallocId = r.id;
  const realloc = await Q.getCashReallocationById(reallocId);
  check("arah, pencatat, dan penyetuju realokasi tersimpan", realloc?.from_event_id === null && realloc?.to_event_id === 1 && realloc.recorded_by === "Jono Sujono" && realloc.approved_by === "Jono Sujono");
  check("realokasi terbaca pada cakupan umum", (await Q.getCashReallocations(null)).some((x) => x.id === reallocId));
  check("realokasi terbaca pada cakupan acara", (await Q.getCashReallocations(1)).some((x) => x.id === reallocId));
  const generalAfterIn = R.summarizeCashRecap(await Q.getCashDonations(null), await Q.getCashAllocations(null), await Q.getCashReallocations(null), "general");
  const eventAfterIn = R.summarizeCashRecap(await Q.getCashDonations(1), await Q.getCashAllocations(1), await Q.getCashReallocations(1), 1);
  check("realokasi keluar mengurangi dana tersedia umum", generalAfterIn.availableTotal === generalBefore.availableTotal - 500000 && generalAfterIn.reallocatedOutTotal === 500000);
  check("penerimaan realokasi menambah dana tersedia acara", eventAfterIn.availableTotal === eventBefore.availableTotal + 500000 && eventAfterIn.reallocatedInTotal === 500000);
  check("realokasi tidak menjadi donasi baru", eventAfterIn.incomeTotal === eventBefore.incomeTotal && generalAfterIn.incomeTotal === generalBefore.incomeTotal);

  // Kegiatan yang HANYA punya realokasi tetap tidak boleh dihapus. Uji dilakukan
  // dalam transaksi lalu di-rollback agar tidak meninggalkan data uji.
  getDb().exec("BEGIN IMMEDIATE");
  try {
    const reallocOnlyEventId = Number(getDb().prepare(
      "INSERT INTO events (slug,title,status) VALUES ('uji-hapus-realokasi','Uji Hapus Realokasi','draft')"
    ).run().lastInsertRowid);
    getDb().prepare(
      "INSERT INTO cash_reallocations (from_event_id,to_event_id,amount,reallocated_on,reason,recorded_by,approved_by) VALUES (NULL,?,1000,'2026-12-06','Uji penjaga hapus','Uji','Uji')"
    ).run(reallocOnlyEventId);
    check("realokasi menjadi satu-satunya buku pada kegiatan uji", (await Q.getCashDonations(reallocOnlyEventId)).length === 0 && (await Q.getCashAllocations(reallocOnlyEventId)).length === 0 && (await Q.getCashReallocations(reallocOnlyEventId)).length === 1);
    r = await A.deleteEventAction(reallocOnlyEventId);
    check("kegiatan dengan realokasi saja tidak dapat dihapus", r.ok === false);
    let reallocEventDeleteBlocked = false;
    try {
      getDb().prepare("DELETE FROM events WHERE id=?").run(reallocOnlyEventId);
    } catch { reallocEventDeleteBlocked = true; }
    check("database juga menolak hapus kegiatan yang hanya memiliki realokasi", reallocEventDeleteBlocked);
    check("kegagalan hapus tidak menghilangkan kegiatan", !!(await Q.getEventById(reallocOnlyEventId)));
  } finally {
    getDb().exec("ROLLBACK");
  }

  r = await A.createCashReallocationAction(null, fd({
    direction: "to_event",
    event_id: 1,
    amount: "999999999",
    reallocated_on: "2026-12-06",
    reason: "Melebihi saldo sumber",
    recorded_by: "Jono Sujono",
    approved_by: "Jono Sujono",
  }));
  check("realokasi melebihi saldo sumber ditolak", r.ok === false);
  let generalOverdrawBlocked = false;
  try {
    getDb().prepare("INSERT INTO cash_reallocations (from_event_id,to_event_id,amount,reallocated_on,reason,recorded_by) VALUES (NULL,1,999999999,'2026-12-06','Uji','Uji')").run();
  } catch { generalOverdrawBlocked = true; }
  check("database menolak realokasi yang melebihi saldo umum", generalOverdrawBlocked);
  check("saldo negatif ditandai perlu diperiksa", R.summarizeCashRecap([], [], [
    { from_event_id: null, to_event_id: 1, amount: 1000, status: "posted" },
  ], "general").overAllocated === true);

  r = await A.createCashReallocationAction(null, fd({
    direction: "to_general",
    event_id: 1,
    amount: "100000",
    reallocated_on: "2026-12-06",
    reason: "Pengembalian sisa bantuan acara",
    recorded_by: "Jono Sujono",
    approved_by: "Jono Sujono",
  }));
  check("pengembalian acara ke infaq umum tercatat", r.ok === true);
  const returnId = r.id;
  const generalAfterReturn = R.summarizeCashRecap(await Q.getCashDonations(null), await Q.getCashAllocations(null), await Q.getCashReallocations(null), "general");
  check("pengembalian menambah dana tersedia umum", generalAfterReturn.availableTotal === generalAfterIn.availableTotal + 100000 && generalAfterReturn.reallocatedInTotal === 100000);
  check("batas pengembalian hanya bantuan umum yang belum terpakai", eventAfterIn.returnableGeneralSupportTotal === 100000);

  r = await A.createCashReallocationAction(null, fd({
    direction: "to_general",
    event_id: 1,
    amount: "1",
    reallocated_on: "2026-12-06",
    reason: "Mencoba memindahkan donasi khusus acara",
    recorded_by: "Jono Sujono",
    approved_by: "Jono Sujono",
  }));
  check("donasi khusus acara tidak dapat ikut kembali ke infaq umum", r.ok === false);
  r = await A.createCashReallocationAction(null, fd({
    direction: "to_general",
    event_id: 2,
    amount: "100000",
    reallocated_on: "2026-12-06",
    reason: "Acara tanpa bantuan umum",
    recorded_by: "Jono Sujono",
    approved_by: "Jono Sujono",
  }));
  check("acara tanpa bantuan umum tidak dapat mengembalikan donasi khusus", r.ok === false);
  let directEventReturnBlocked = false;
  try {
    getDb().prepare("INSERT INTO cash_reallocations (from_event_id,to_event_id,amount,reallocated_on,reason,recorded_by) VALUES (2,NULL,1000,'2026-12-06','Uji','Uji')").run();
  } catch { directEventReturnBlocked = true; }
  check("database juga menolak donasi khusus acara kembali ke umum", directEventReturnBlocked);

  r = await A.voidCashReallocationAction(returnId, "Salah nominal pengembalian", "Jono Sujono");
  check("pembatalan realokasi berhasil", r.ok === true);
  const voidedRealloc = await Q.getCashReallocationById(returnId);
  check("alasan dan pelaku pembatalan tersimpan", voidedRealloc?.status === "void" && voidedRealloc.void_reason === "Salah nominal pengembalian" && voidedRealloc.voided_by === "Jono Sujono");
  const generalAfterVoid = R.summarizeCashRecap(await Q.getCashDonations(null), await Q.getCashAllocations(null), await Q.getCashReallocations(null), "general");
  check("realokasi void tidak mengubah saldo", generalAfterVoid.availableTotal === generalAfterIn.availableTotal && generalAfterVoid.reallocatedInTotal === 0);
  let reallocRepostBlocked = false;
  try {
    getDb().prepare("UPDATE cash_reallocations SET status='posted' WHERE id=?").run(returnId);
  } catch { reallocRepostBlocked = true; }
  check("realokasi batal tidak dapat diaktifkan kembali diam-diam", reallocRepostBlocked);

  r = await A.createCashReallocationAction(null, fd({
    direction: "to_event", event_id: 1, amount: "1000", reallocated_on: "2026-12-06", reason: "", recorded_by: "Jono Sujono",
    approved_by: "Jono Sujono",
  }));
  check("realokasi tanpa alasan ditolak", r.ok === false);
  r = await A.createCashReallocationAction(null, fd({
    direction: "to_event", event_id: 1, amount: "1000", reallocated_on: "2026-12-06", reason: "Uji tanpa pencatat", recorded_by: "", approved_by: "Jono Sujono",
  }));
  check("realokasi tanpa pencatat ditolak", r.ok === false);
  r = await A.createCashReallocationAction(null, fd({
    direction: "to_event", event_id: 1, amount: "1000", reallocated_on: "2026-12-06",
    reason: "Uji tanpa penyetuju", recorded_by: "Jono Sujono", approved_by: "",
  }));
  check("realokasi tanpa penyetuju ditolak", r.ok === false);

  let reallocEditBlocked = false;
  try {
    getDb().prepare("UPDATE cash_reallocations SET amount=1 WHERE id=?").run(reallocId);
  } catch { reallocEditBlocked = true; }
  check("realokasi tidak bisa diedit langsung", reallocEditBlocked);
  let reallocDeleteBlocked = false;
  try {
    getDb().prepare("DELETE FROM cash_reallocations WHERE id=?").run(reallocId);
  } catch { reallocDeleteBlocked = true; }
  check("realokasi tidak bisa dihapus langsung", reallocDeleteBlocked);
  let eventToEventBlocked = false;
  try {
    getDb().prepare("INSERT INTO cash_reallocations (from_event_id,to_event_id,amount,reallocated_on,reason,recorded_by) VALUES (1,2,1000,'2026-12-06','Uji','Uji')").run();
  } catch { eventToEventBlocked = true; }
  check("realokasi acara ke acara ditolak database", eventToEventBlocked);

  const allScope = R.summarizeCashRecap(
    await Q.getCashDonations(),
    await Q.getCashAllocations(),
    await Q.getCashReallocations(),
    "all"
  );
  check("rekap gabungan tidak menggandakan penerimaan", allScope.availableTotal === allScope.incomeTotal);
  const scopeBalances = R.summarizeCashByScope(
    await Q.getCashDonations(),
    await Q.getCashAllocations(),
    await Q.getAllEvents(),
    await Q.getCashReallocations()
  );
  check("saldo per cakupan memasukkan realokasi", scopeBalances.find((b) => b.eventId === 1)?.summary.availableTotal === eventAfterIn.availableTotal);

  const exportDonations = await Q.getCashDonations();
  const methodTotals = R.summarizeCashDonationsByMethod(exportDonations);
  const directCashTotals = methodTotals.find((row) => row.paymentMethod === "cash");
  const transferTotals = methodTotals.find((row) => row.paymentMethod === "transfer");
  check("rekap menghitung tunai dan transfer secara terpisah", directCashTotals?.verifiedTotal >= 275000 && transferTotals?.verifiedCount > 0);
  const exportAllocations = await Q.getCashAllocations();
  const exportReallocations = await Q.getCashReallocations();
  const exportEvents = await Q.getAllEvents();
  const exportRecap = await CE.generateCashRecapExcel({
    scope: "all",
    scopeTitle: "Semua kegiatan & infaq umum",
    summary: R.summarizeCashRecap(exportDonations, exportAllocations, exportReallocations, "all"),
    balances: R.summarizeCashByScope(exportDonations, exportAllocations, exportEvents, exportReallocations),
    donations: exportDonations,
    reallocations: exportReallocations,
    allocations: exportAllocations,
    receipts: [...await Q.getCashAllocationReceipts(), linkedReceipt],
    generatedAt: new Date("2026-12-06T12:00:00Z"),
  });
  check("Excel rekap Infaq Dana valid", exportRecap.subarray(0, 2).toString() === "PK");
  const ExcelJS = (await import("exceljs")).default;
  const recapWorkbook = new ExcelJS.Workbook();
  await recapWorkbook.xlsx.load(exportRecap);
  check("Excel rekap memuat ringkasan dan semua rincian", ["Ringkasan", "Donasi", "Realokasi", "Penggunaan", "Barang Terkait", "Info"].every((name) => !!recapWorkbook.getWorksheet(name)));
  const excelDonations = recapWorkbook.getWorksheet("Donasi").getSheetValues().flat().join("|");
  const excelMethodSummary = recapWorkbook.getWorksheet("Ringkasan").getSheetValues().flat().join("|");
  const excelAllocations = recapWorkbook.getWorksheet("Penggunaan").getSheetValues().flat().join("|");
  const excelReceipts = recapWorkbook.getWorksheet("Barang Terkait").getSheetValues().flat().join("|");
  check("Excel memuat rincian donasi internal untuk panitia", excelDonations.includes("Donatur Rekap Satu") && excelDonations.includes("REKAP-1"));
  check("Excel membedakan uang tunai langsung dan transfer pada rincian serta ringkasan", excelDonations.includes("Tunai langsung") && excelDonations.includes("Transfer") && excelMethodSummary.includes("Tunai langsung") && excelMethodSummary.includes("Transfer"));
  check("Excel memuat catatan penggunaan dan nota", excelAllocations.includes("Belanja konsumsi acara satu") && excelAllocations.includes("Nota di bendahara"));
  check("Excel memuat tautan penerimaan barang", excelReceipts.includes("Beras") && excelReceipts.includes("Pembeli Rahasia"));
  check("nama file Excel aman dan bertanggal", CE.cashRecapExcelFileName("Liqo Akbar / Infaq umum", "2026-12-06") === "rekap-infaq-dana-liqo-akbar-infaq-umum-2026-12-06.xlsx");
  const recapRoute = rd("src/app/api/panitia/infaq-dana/rekap/export/route.ts");
  const recapButton = rd("src/components/cash-recap-excel-button.tsx");
  const recapPage = rd("src/app/panitia/infaq-dana/rekap/page.tsx");
  check("endpoint Excel rekap wajib sesi panitia", recapRoute.includes("isPanitia()") && recapRoute.includes("401") && recapRoute.includes("Cache-Control") && recapRoute.includes("no-store"));
  check("tombol Excel mengunduh cakupan rekap aktif", recapButton.includes("/api/panitia/infaq-dana/rekap/export?event=") && recapPage.includes("CashRecapExcelButton"));
  check("cetak rekap memuat seluruh rincian serta pemisahan tunai/transfer", recapPage.includes("cash-recap-print") && ["Uang masuk", "Uang masuk menurut cara penerimaan", "Cara diterima / bank", "Realokasi", "Penggunaan dana", "Barang terkait"].every((label) => recapPage.includes(label)));
  check("gaya cetak landscape dan hemat ruang", rd("src/app/globals.css").includes("size: A4 landscape") && rd("src/app/globals.css").includes("cash-recap-print th"));
  check("halaman semua acara tidak menampilkan saldo operasional gabungan", rd("src/app/panitia/infaq-dana/rekap/page.tsx").includes("Saldo per Kegiatan") && rd("src/components/panitia-cash-recap.tsx").includes("Saldo operasional tidak digabung"));
  check("penerimaan realokasi disebut bukan donasi", rd("src/components/panitia-cash-reallocation.tsx").includes("Penerimaan realokasi") && rd("src/app/panitia/infaq-dana/rekap/page.tsx").includes("penerimaan realokasi"));
  check("rekening BCA bendahara yang lama tetap tersedia", ID.INFAQ_BANK_NAME === "BCA" && ID.INFAQ_BANK_ACCOUNT === "0540911088" && ID.INFAQ_BANK_HOLDER === "Jono Sujono, Bendahara Cigatas");
  check("rekening Mandiri tambahan memuat nomor dan nama yang diminta", ID.INFAQ_BANK_ACCOUNTS.some((account) => account.name === "Mandiri" && account.number === "1770020743396" && account.holder === "Jono Sujono"));
  check("rekap Bendahara mencantumkan kedua rekening", rd("src/app/panitia/infaq-dana/rekap/page.tsx").includes("INFAQ_BANK_ACCOUNTS.map"));
  const realokasiMigration = rd("supabase/migrations/20261206023727_realokasi_infaq.sql");
  check("migrasi realokasi tersedia", realokasiMigration.includes("cash_reallocations_scope_check"));
  check("realokasi menjaga kegiatan dari penghapusan", (realokasiMigration.match(/references public\.events\(id\) on delete restrict/g) || []).length === 2);
  const freshSchema = rd("supabase/schema.sql");
  check("skema pemasangan baru juga menjaga realokasi", (freshSchema.match(/(?:from|to)_event_id bigint references public\.events\(id\) on delete restrict/g) || []).length === 2);
  const migrationOrder = fs.readdirSync("supabase/migrations").filter((f) => f.startsWith("20261206") && f.endsWith(".sql")).sort();
  const migrationAt = (name) => migrationOrder.indexOf(name);
  const before = (a, b) => migrationAt(a) >= 0 && migrationAt(a) < migrationAt(b);
  check(
    "urutan pemasangan baru menyediakan tabel sebelum penjaga dan pengunci terakhir",
    before("20261206004230_infaq_dana_manual.sql", "20261206023717_rekap_bendahara_multi_acara.sql")
      && before("20261206023727_realokasi_infaq.sql", "20261206023738_kunci_cakupan_dana.sql")
      && before("20261206023717_rekap_bendahara_multi_acara.sql", "20261206023738_kunci_cakupan_dana.sql")
      && before("20261206023738_kunci_cakupan_dana.sql", "20261206025832_audit_jejak_dan_batas_realokasi.sql")
  );
  check("migrasi pengunci cakupan tersedia", rd("supabase/migrations/20261206023738_kunci_cakupan_dana.sql").includes("cash_donations_lock_event") && rd("supabase/migrations/20261206023738_kunci_cakupan_dana.sql").includes("cash_allocations_lock_status"));
  check("migrasi audit jejak dan batas realokasi tersedia", rd("supabase/migrations/20261206025832_audit_jejak_dan_batas_realokasi.sql").includes("cash_reallocations_guard_balance") && rd("supabase/migrations/20261206025832_audit_jejak_dan_batas_realokasi.sql").includes("cash_reallocations_prevent_repost"));

  // Dokumen publik tidak membawa nama asli untuk pilihan anonim/tanpa nama.
  const ev1 = await Q.getEventById(1);
  const doc = await E.buildPublicExportData(ev1.slug, "all");
  const docJson = JSON.stringify(doc);
  check("rekap publik tidak memuat nama anonim", !docJson.includes("Nama Rahasia Anonim"));
  check("rekap publik tidak memuat nama tersembunyi", !docJson.includes("Nama Rahasia Tersembunyi"));
  check("rekap publik tidak memuat pembeli rahasia", !docJson.includes("Pembeli Rahasia"));
  check("rekap publik tidak memuat referensi transfer", !docJson.includes("REKAP-1"));
  check("rekap publik tidak memuat catatan internal", !docJson.includes("Nota di bendahara") && !docJson.includes("Donatur Rekap Satu"));

  // Struktur, RLS, filosofi, dan halaman rekap.
  check("halaman rekap bendahara tersedia", rd("src/app/panitia/infaq-dana/rekap/page.tsx").includes("CashAllocationManager"));
  check("buku penggunaan memakai query khusus", rd("src/lib/queries.ts").includes("getCashAllocations"));
  check("migrasi membuat buku penggunaan", rd("supabase/migrations/20261206023717_rekap_bendahara_multi_acara.sql").includes("create table if not exists public.cash_allocations"));
  check("migrasi melindungi buku penggunaan", rd("supabase/migrations/20261206023717_rekap_bendahara_multi_acara.sql").includes("revoke all on public.cash_allocations from public, anon, authenticated"));
  const H = await import("../src/lib/hikam.ts");
  check("lima prinsip hikam", H.HIKAM_PRINCIPLES.map((p) => p.name).join(",") === "Ikhlas,Tawadhu,Ta’awun,Syukur,Amanah");
  check("pesan hikmah bergantian", H.HIKMAH_MESSAGES.length >= 3);
  check("pesan hikmah stabil per hari", H.hikmahForDate(new Date("2026-12-06T01:00:00Z")).title === H.hikmahForDate(new Date("2026-12-06T02:00:00Z")).title);
  const home = rd("src/app/page.tsx");
  const tentang = rd("src/app/tentang/page.tsx");
  check("konsep Lelang Kebaikan Bersama tampil", home.includes("HikmahCard") && tentang.includes("LELANG_KEBAIKAN_BERSAMA"));
  check("hikmah disebut pengingat Cigatas bukan kutipan kitab", rd("src/components/hikmah-card.tsx").includes("bukan kutipan kitab") && tentang.includes("atribusi kepada ulama tertentu"));
  check("tagline Bersama dalam Kebaikan tampil", tentang.includes("LELANG_KEBAIKAN_TAGLINE"));
  check("metrik Kebaikan Bersama tetap ada", rd("src/components/public-impact.tsx").includes("Kebaikan Bersama"));
  check("penjelasan membedakan konsep dan metrik", tentang.includes("bukan nama acara") && tentang.includes("bukan peringkat"));
  check("pilihan Hamba Allah tersedia", rd("src/lib/public-name.ts").includes("Tampilkan sebagai Hamba Allah"));
}

console.log("== Bahasa publik ringkas & ikon informasi ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const info = rd("src/components/info-hint.tsx");
  check("ikon info dan bantuan dapat diklik", info.includes("CircleHelp") && info.includes("<Info className=") && !info.includes("CircleAlert") && info.includes("onClick={() => setOpen(true)}") && info.includes("aria-haspopup=\"dialog\""));
  check("penjelasan muncul dari bawah", info.includes("BottomSheet") && info.includes("aria-expanded={open}"));

  const tentang = rd("src/app/tentang/page.tsx");
  const pub = rd("src/app/infaq-dana/page.tsx");
  const home = rd("src/app/page.tsx");
  const informasi = rd("src/app/informasi/page.tsx");
  const announcementBody = rd("src/components/announcement-body.tsx");
  const kegiatan = rd("src/app/kegiatan/[slug]/page.tsx");
  const rekap = rd("src/app/rekap/[slug]/page.tsx");
  check("pengumuman di halaman informasi ringkas dan detail dibuka saat diminta", informasi.includes("<details key={a.id}") && informasi.includes("<summary className=") && informasi.includes("line-clamp-2") && informasi.includes("Lihat detail") && informasi.includes("Tutup detail") && informasi.includes("group-open:hidden"));
  const { parseAnnouncementLinks } = await import("../src/lib/announcement-links.ts");
  const { parseAnnouncementBlocks } = await import("../src/lib/announcement-format.ts");
  const { absoluteShareUrl, canonicalHostname, normalizeHttpUrlHostname } = await import("../src/lib/site.ts");
  const parsedInfoLinks = parseAnnouncementLinks("Daftar: https://contoh.id/daftar_(resmi). atau www.cigatas.id/agenda!").filter((part) => part.type === "link");
  check("URL pengumuman otomatis dikenali, aman, dan tanda baca kalimat tetap utuh", parsedInfoLinks.length === 2 && parsedInfoLinks[0].href === "https://contoh.id/daftar_(resmi)" && parsedInfoLinks[1].href === "https://www.cigatas.id/agenda" && parseAnnouncementLinks("javascript:alert(1)").every((part) => part.type === "text"));
  const malformedEventUrl = "https://lelang.cgs.my.id./kegiatan/liqo-akbar";
  const canonicalEventUrl = "https://lelang.cgs.my.id/kegiatan/liqo-akbar";
  const parsedMalformedUrl = parseAnnouncementLinks(`Audit: ${malformedEventUrl}`).find((part) => part.type === "link");
  check("titik root terselip dibuang dari hostname URL pengumuman", parsedMalformedUrl?.type === "link" && parsedMalformedUrl.value === canonicalEventUrl && parsedMalformedUrl.href === canonicalEventUrl && normalizeHttpUrlHostname(malformedEventUrl) === canonicalEventUrl);
  check("hostname kanonis menghapus titik penutup saja", canonicalHostname("lelang.cgs.my.id.") === "lelang.cgs.my.id" && canonicalHostname("lelang.cgs.my.id") === "lelang.cgs.my.id");
  check("URL tombol Bagikan ke WhatsApp selalu tanpa titik terselip", absoluteShareUrl("/kegiatan/liqo-akbar", "https://lelang.cgs.my.id.") === canonicalEventUrl && absoluteShareUrl(malformedEventUrl) === canonicalEventUrl);
  const middleware = rd("src/middleware.ts");
  const shareBanner = rd("src/components/share-banner.tsx");
  check("request host bertitik diarahkan ke hostname kanonis", middleware.includes('request.headers.get("host")') && middleware.includes("canonicalHostname(requestUrl.hostname)") && middleware.includes("canonicalHost !== CANONICAL_SITE_HOSTNAME") && middleware.includes("NextResponse.redirect(requestUrl, 308)"));
  check("tautan berbagi memakai URL kanonis dari origin", shareBanner.includes("absoluteShareUrl(url, origin)") && shareBanner.includes("SITE_URL"));
  const sampleAnnouncementBlocks = parseAnnouncementBlocks("Contoh pengumuman.\n\n📅 Minggu, 20 Januari 2025.\n\n🏦 BCA\n💳 1234567890\n👤 Contoh Nama\n\nKonfirmasi panitia:\n📞 +6281234567890");
  const samplePaymentBlock = sampleAnnouncementBlocks.find((block) => block.type === "payment");
  check("format khusus otomatis mengenali tanggal, rekening, penerima, dan telepon pengumuman", sampleAnnouncementBlocks.some((block) => block.type === "date" && block.text.includes("20 Januari 2025")) && samplePaymentBlock?.type === "payment" && samplePaymentBlock.rows.map((row) => row.value).join("|") === "BCA|1234567890|Contoh Nama" && sampleAnnouncementBlocks.some((block) => block.type === "phone" && block.text === "+6281234567890"));
  const greetingBlocks = parseAnnouncementBlocks("Assalamualaikum Wr.Wb.\nAssalamu’alaikum warahmatullahi wabarakatuh\nWassalamu'alaikum\nWassalamu’alaikum warahmatullahi wabarakatuh").filter((block) => block.type === "greeting");
  check("salam pembuka dan penutup otomatis menjadi teks Arab sesuai panjang ucapan", greetingBlocks.length === 4 && greetingBlocks[0].variant === "opening" && greetingBlocks[0].text === "السَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ" && greetingBlocks[1].text === greetingBlocks[0].text && greetingBlocks[2].variant === "closing" && greetingBlocks[2].text === "وَالسَّلَامُ عَلَيْكُمْ" && greetingBlocks[3].text === "وَالسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ اللَّهِ وَبَرَكَاتُهُ");
  const inlineGreeting = parseAnnouncementBlocks("Assalamualaikum Wr.Wb, dulur sadayana.");
  check("deteksi salam tetap memisahkan sapaan dari teks lain tanpa menghilangkan isi", inlineGreeting[0]?.type === "greeting" && inlineGreeting.some((block) => block.type === "paragraph" && block.text === "dulur sadayana."));
  const urlGreeting = parseAnnouncementBlocks("Tautan: https://contoh.id/Assalamualaikum.");
  check("deteksi salam tidak mengubah kata di dalam URL", urlGreeting.every((block) => block.type === "paragraph") && urlGreeting[0]?.type === "paragraph" && urlGreeting[0].text.includes("https://contoh.id/Assalamualaikum"));
  const { getAnnouncementContactTarget, isAnnouncementContactLine } = await import("../src/lib/announcement-contact.ts");
  const confirmationWhatsApp = getAnnouncementContactTarget("Konfirmasi Jono: +6281234567890");
  const localWhatsApp = getAnnouncementContactTarget("WA: 081234567890");
  const explicitTelephone = getAnnouncementContactTarget("Tlp: 081234567890");
  check("kontak konfirmasi default ke WhatsApp, nomor lokal dinormalisasi, dan label Tlp membuka telepon", confirmationWhatsApp.channel === "whatsapp" && confirmationWhatsApp.href === "https://wa.me/6281234567890" && localWhatsApp.channel === "whatsapp" && localWhatsApp.href === "https://wa.me/6281234567890" && explicitTelephone.channel === "phone" && explicitTelephone.href === "tel:081234567890");
  const labeledContacts = parseAnnouncementBlocks("Konfirmasi Jono: +6281234567890\nTlp: 081234567890").filter((block) => block.type === "phone");
  check("baris WA/Konfirmasi atau Tlp dikenali otomatis meski tanpa ikon kontak", labeledContacts.length === 2 && isAnnouncementContactLine("Konfirmasi Jono: +6281234567890") && !isAnnouncementContactLine("Jadwal acara 27 Desember 2026"));
  const panitiaInfo = rd("src/components/panitia-information.tsx");
  const layout = rd("src/app/layout.tsx");
  check("desain pengumuman bertema Cigatas otomatis dipakai dengan pratinjau saat edit/buat", informasi.includes("<AnnouncementBody body={a.body}") && announcementBody.includes("Informasi Korwil Cigatas") && announcementBody.includes("Rekening tujuan") && announcementBody.includes("Tanggal acara") && announcementBody.includes("border-emerald-200") && panitiaInfo.includes("URL lengkap (https://…)") && panitiaInfo.includes("📅 untuk tanggal") && panitiaInfo.includes("kaligrafi Arab") && panitiaInfo.includes("WA membuka WhatsApp") && announcementBody.includes("Konfirmasi via WhatsApp") && panitiaInfo.includes("<AnnouncementBody body={body}") && panitiaInfo.includes("aria-expanded={previewOpen}") && panitiaInfo.includes("Belum diterbitkan") && panitiaInfo.includes("Perubahan belum disimpan") && layout.includes("@fontsource/amiri/arabic-400.css") && announcementBody.includes('lang="ar"') && announcementBody.includes('dir="rtl"') && announcementBody.includes("font-arabic"));
  check("tautan pengumuman tampil sebagai link tema hijau dengan ikon dan tab baru", announcementBody.includes("ExternalLink") && announcementBody.includes('target="_blank"') && announcementBody.includes('rel="noopener noreferrer"'));
  check("halaman publik memakai ikon informasi", [tentang, pub, home, kegiatan, rekap].every((x) => x.includes("InfoHint")));
  check("FAQ publik ringkas memakai ikon bantuan", tentang.includes('variant="row"') && tentang.includes("Pertanyaan Umum") && info.includes("CircleHelp"));

  const bahasaPublik = [
    tentang,
    pub,
    home,
    kegiatan,
    rekap,
    rd("src/components/hikmah-card.tsx"),
    rd("src/components/public-impact.tsx"),
    rd("src/components/infaq-dana-link.tsx"),
    rd("src/components/recap-download.tsx"),
    info,
  ].join("\n");
  check("bahasa publik bebas istilah teknis pembukuan", !/\b(agregat|realokasi|saldo|verified|cakupan)\b/i.test(bahasaPublik));
  check("teks hikmah di lembar info tetap terbaca", !rd("src/components/hikmah-card.tsx").includes("text-emerald-50/95"));
  check("pembatalan Supabase membersihkan tanggal pakai", rd("src/lib/supabase-actions.ts").includes("patch.spent_on = null"));
  const CR = await import("../src/lib/cash-recap.ts");
  check("jumlah realokasi mengikuti cakupan", CR.summarizeCashRecap([], [], [
    { from_event_id: null, to_event_id: 1, amount: 1000, status: "posted" },
    { from_event_id: 2, to_event_id: null, amount: 2000, status: "posted" },
  ], 1).reallocationCount === 1);
  check("barang bertaut punya jalur pelepasan", rd("src/components/panitia-goods.tsx").includes("unlinkCashAllocationAction") && rd("src/components/panitia-goods.tsx").includes("Lepas dana"));
  check("Supabase tidak menghapus alasan saat memulihkan", !rd("src/lib/supabase-actions.ts").includes('patch.void_reason = ""'));
}

console.log("== Navigasi daftar lelang ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const nav = rd("src/components/mobile-nav.tsx");
  const list = rd("src/app/lelang/page.tsx");
  const detail = rd("src/app/kegiatan/[slug]/page.tsx");
  const brandIcon = rd("src/components/gavel-brand-icon.tsx");
  check("tab bawah Lelang menuju daftar dan memakai ikon palu brand", nav.includes('href: "/lelang", label: "Lelang", brandIcon: true') && nav.includes("GavelBrandIcon"));
  check("ikon palu memakai aset resmi Lelang Cigatas", brandIcon.includes('src="/images/gavel.webp"'));
  check("tab Lelang tetap aktif saat membuka detail acara", nav.includes('pathname.startsWith("/kegiatan")'));
  check("daftar hanya mengambil kegiatan aktif", list.includes("getActiveEvents") && !list.includes("getArchivedEvents"));
  const eventCard = rd("src/components/public-event-card.tsx");
  check("kartu acara biasa memakai palu brand dan proyek memakai ikon pembangunan", eventCard.includes("<GavelBrandIcon") && eventCard.includes("<Building2"));
  check("progres kebutuhan punya nilai aksesibel", eventCard.includes('role="progressbar"') && eventCard.includes("aria-valuenow={summary.fulfilled}"));
  check("setiap kartu daftar membuka detail acara/proyek yang sesuai", eventCard.includes('href={`/kegiatan/${event.slug}`}') && list.includes("<PublicEventCard"));
  check("detail acara kembali ke daftar lelang", detail.includes('href="/lelang"') && detail.includes("Kembali ke daftar lelang"));
}

console.log("== Tutorial publik anggota ==");
{
  const fs = await import("node:fs");
  const rd = (f) => fs.readFileSync(f, "utf8");
  const tutorial = rd("src/app/tutorial/page.tsx");
  const globalCss = rd("src/app/globals.css");
  check("tautan cepat #video/#langkah memiliki target dan offset header di halaman tutorial", tutorial.includes('href="#video"') && tutorial.includes('<section id="video" className="mt-7 scroll-mt-24"') && tutorial.includes('href="#langkah"') && tutorial.includes('<section id="langkah" className="mt-9 scroll-mt-24"') && globalCss.includes("scroll-behavior: smooth"));
  check("tutorial memakai contoh kegiatan dan kebutuhan aktif", tutorial.includes("getActiveEvents") && tutorial.includes("getItemsWithStatus") && tutorial.includes("exampleItem"));
  const stepIllustration = rd("src/components/tutorial-step-illustration.tsx");
  check("ilustrasi langkah tampil lebih lebar dan dapat diperbesar dengan modal aksesibel", tutorial.includes("TutorialStepIllustration") && tutorial.includes("Ketuk gambar untuk melihatnya lebih besar") && stepIllustration.includes('w-[calc(100%+1.75rem)]') && stepIllustration.includes('aria-haspopup="dialog"') && stepIllustration.includes('role="dialog"') && stepIllustration.includes("Perbesar detail") && stepIllustration.includes("w-[200%]") && stepIllustration.includes("Escape"));
  const stepFocusEffect = stepIllustration.slice(stepIllustration.indexOf("useEffect"), stepIllustration.indexOf("function openImage"));
  check("ilustrasi tidak mencuri fokus saat halaman dibuka dan memulihkannya setelah modal ditutup", stepIllustration.includes("const triggerRef = useRef<HTMLButtonElement>(null)") && stepIllustration.includes("const wasOpenRef = useRef(false)") && stepFocusEffect.includes("if (wasOpenRef.current) returnFocusRef.current?.focus()") && stepIllustration.includes("returnFocusRef.current = triggerRef.current;") && stepIllustration.includes("ref={triggerRef}"));
  check("video ilustrasi delapan langkah tersedia dan diputar hemat data", tutorial.includes('src="/videos/8-panduan-lelang-kebaikan.mp4"') && tutorial.includes('preload="metadata"') && tutorial.includes('poster="/images/tutorial/step-01-beranda.webp"') && tutorial.includes("controls") && tutorial.includes("playsInline") && fs.statSync("public/videos/8-panduan-lelang-kebaikan.mp4").size > 1_000_000);
  check("tutorial hanya mengarahkan fitur publik, bukan menu panitia", tutorial.includes("Bukan panduan panitia atau bendahara") && !tutorial.includes('href="/panitia'));
  check("tutorial mencakup kirim bantuan, usulan, resi, dan pelacakan", ["Ikut Lelang", "Usulkan kebutuhan", "Lacak", "kode CGT"].every((term) => tutorial.includes(term)));
  const shareBanner = rd("src/components/share-banner.tsx");
  check("tombol tutorial membagikan gambar dan tautan ke WA/media sosial", tutorial.includes("<ShareBanner") && tutorial.includes('url="https://lelang.cgs.my.id/tutorial"') && tutorial.includes('image="/images/tutorial-share.jpg"') && tutorial.includes('imageFilename="panduan-lelang-kebaikan-cigatas.jpg"') && tutorial.includes("Bagikan ke WA / media sosial") && shareBanner.includes("navigator.share({ ...data, files: [file] })"));
  check("pratinjau tautan sosial memakai gambar tutorial", tutorial.includes("openGraph:") && tutorial.includes('url: "/images/tutorial-share.jpg"') && tutorial.includes('images: ["/images/tutorial-share.jpg"]') && fs.existsSync("public/images/tutorial-share.jpg"));
  const videoContent = JSON.parse(rd("src/lib/tutorial-video-scenes.json"));
  const videoTimeline = JSON.parse(rd("src/lib/tutorial-video-timeline.json"));
  const videoBuilder = rd("scripts/build-tutorial-video.mjs");
  const sceneGenerator = rd("scripts/generate-tutorial-video-scenes.mjs");
  const videoPlayer = rd("src/components/tutorial-video-player.tsx");
  function readMp4Box(buffer, type, start = 0, end = buffer.length) {
    for (let offset = start; offset + 8 <= end;) {
      let size = buffer.readUInt32BE(offset);
      const boxType = buffer.toString("ascii", offset + 4, offset + 8);
      let headerSize = 8;
      if (size === 1) {
        if (offset + 16 > end) break;
        const largeSize = buffer.readBigUInt64BE(offset + 8);
        if (largeSize > BigInt(Number.MAX_SAFE_INTEGER)) break;
        size = Number(largeSize);
        headerSize = 16;
      } else if (size === 0) {
        size = end - offset;
      }
      if (size < headerSize || offset + size > end) break;
      if (boxType === type) return { contentStart: offset + headerSize, end: offset + size };
      offset += size;
    }
    return null;
  }
  function readMp4DurationSeconds(filePath) {
    const buffer = fs.readFileSync(filePath);
    const moov = readMp4Box(buffer, "moov");
    const mvhd = moov && readMp4Box(buffer, "mvhd", moov.contentStart, moov.end);
    if (!mvhd) return NaN;
    const version = buffer[mvhd.contentStart];
    const timescaleOffset = mvhd.contentStart + (version === 1 ? 20 : 12);
    const durationOffset = mvhd.contentStart + (version === 1 ? 24 : 16);
    const timescale = buffer.readUInt32BE(timescaleOffset);
    const duration = version === 1
      ? Number(buffer.readBigUInt64BE(durationOffset))
      : buffer.readUInt32BE(durationOffset);
    return timescale > 0 ? duration / timescale : NaN;
  }
  const videoDurationSeconds = readMp4DurationSeconds("public/videos/panduan-lelang-kebaikan.mp4");
  const { parseVideoByteRange } = await import("../src/lib/video-byte-range.ts");
  const { playTutorialVideoAt } = await import("../src/lib/tutorial-video-playback.ts");
  function createTutorialVideoMock({ readyState = 2, duration = 462.24, currentTime = 0, paused = true, playError = null, seekError = null } = {}) {
    const listeners = new Map();
    const operations = [];
    let time = currentTime;
    const video = {
      readyState,
      duration,
      paused,
      operations,
      get currentTime() { return time; },
      set currentTime(value) {
        if (seekError) throw seekError;
        time = value;
        operations.push({ type: "seek", time: value });
        queueMicrotask(() => this.emit("seeked"));
      },
      pause() { this.paused = true; operations.push({ type: "pause", time }); },
      play() {
        operations.push({ type: "play", time });
        this.paused = Boolean(playError);
        return playError ? Promise.reject(playError) : Promise.resolve();
      },
      addEventListener(type, listener, options) {
        const entries = listeners.get(type) ?? [];
        entries.push({ listener, once: Boolean(options?.once) });
        listeners.set(type, entries);
      },
      removeEventListener(type, listener) {
        const entries = listeners.get(type) ?? [];
        listeners.set(type, entries.filter((entry) => entry.listener !== listener));
      },
      emit(type) {
        const entries = listeners.get(type) ?? [];
        listeners.set(type, entries.filter((entry) => !entry.once));
        if (type === "seeked") operations.push({ type, time });
        for (const entry of entries) entry.listener();
      },
    };
    return video;
  }
  check("video narasi lengkap memuat 16 adegan", videoContent.scenes.length === 16 && videoContent.scenes.every((scene) => scene.narration && scene.visual));
  check("judul narasi, timeline, dan ilustrasi cocok menurut urutan adegan", videoTimeline.scenes.length === 16 && videoTimeline.scenes.every((scene, index) => scene.index === index && scene.title === videoContent.scenes[index]?.title) && tutorial.includes("startSeconds: VIDEO_TIMELINE.scenes[index]?.startSeconds ?? 0"));
  check("video bersuara tanpa teks subtitle yang menempel", videoPlayer.includes("panduan-lelang-kebaikan.mp4") && videoBuilder.includes("tutorial-pengguna-id.mp3") && !videoPlayer.includes("<track") && !tutorial.includes("panduan-lelang-id.vtt") && !videoBuilder.includes(".vtt"));
  check("video memakai ilustrasi vektor animasi tanpa rekaman atau foto orang", videoBuilder.includes("zoompan") && sceneGenerator.includes("sharp(Buffer.from(svg))") && !videoBuilder.includes("tutorial-mobile-screen") && !sceneGenerator.includes("hero-gotong-royong.webp") && !sceneGenerator.includes("arsip-1.webp"));
  check("pergantian 16 adegan mengikuti jeda narasi", videoBuilder.includes("silencedetect") && videoTimeline.scenes.length === 16 && videoTimeline.scenes[0].startSeconds === 0 && videoTimeline.scenes.every((scene, index, scenes) => scene.endSeconds > scene.startSeconds && (index === scenes.length - 1 || scene.endSeconds === scenes[index + 1].startSeconds)));
  check("video tetap berdurasi 7–9 menit", videoTimeline.durationSeconds >= 7 * 60 && videoTimeline.durationSeconds <= 9 * 60 && Math.abs(videoTimeline.scenes.at(-1).endSeconds - videoTimeline.durationSeconds) < 0.01);
  check("durasi file video cocok dengan timeline narasi 16 adegan", Number.isFinite(videoDurationSeconds) && Math.abs(videoDurationSeconds - videoTimeline.durationSeconds) < 1.5);
  const sceneThreeVideo = createTutorialVideoMock();
  playTutorialVideoAt(sceneThreeVideo, videoTimeline.scenes[2].startSeconds, () => true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const sceneThreeSeekOperation = sceneThreeVideo.operations.findIndex((operation) => operation.type === "seek" && operation.time === videoTimeline.scenes[2].startSeconds);
  const sceneThreeSeekedOperation = sceneThreeVideo.operations.findIndex((operation) => operation.type === "seeked" && operation.time === videoTimeline.scenes[2].startSeconds);
  const sceneThreePlayOperation = sceneThreeVideo.operations.findIndex((operation) => operation.type === "play" && operation.time === videoTimeline.scenes[2].startSeconds);
  check("video menunggu seeked pada waktu adegan yang dipilih sebelum diputar", sceneThreeVideo.currentTime === 65.087 && sceneThreeSeekOperation >= 0 && sceneThreeSeekedOperation > sceneThreeSeekOperation && sceneThreePlayOperation > sceneThreeSeekedOperation);
  const earlySceneTargets = [];
  for (const scene of videoTimeline.scenes.slice(1, 5)) {
    const video = createTutorialVideoMock({ currentTime: 31, paused: false });
    playTutorialVideoAt(video, scene.startSeconds, () => true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    earlySceneTargets.push(video.currentTime);
  }
  check("pilihan adegan 2–5 mencari waktu masing-masing meski video sedang berjalan", earlySceneTargets.every((time, index) => time === videoTimeline.scenes[index + 1].startSeconds));
  const metadataOnlyVideo = createTutorialVideoMock({ readyState: 1, paused: true });
  playTutorialVideoAt(metadataOnlyVideo, videoTimeline.scenes[9].startSeconds, () => true);
  const startedLoadingBeforeSeek = metadataOnlyVideo.operations.some((operation) => operation.type === "play") && !metadataOnlyVideo.operations.some((operation) => operation.type === "seek");
  metadataOnlyVideo.readyState = 2;
  metadataOnlyVideo.emit("loadeddata");
  await new Promise((resolve) => setTimeout(resolve, 0));
  check("video yang baru memuat metadata memulai loading, lalu melompat setelah frame siap", startedLoadingBeforeSeek && metadataOnlyVideo.currentTime === videoTimeline.scenes[9].startSeconds);
  const pendingVideo = createTutorialVideoMock({ readyState: 0, duration: NaN });
  let latestRequest = 0;
  const staleRequest = ++latestRequest;
  playTutorialVideoAt(pendingVideo, videoTimeline.scenes[1].startSeconds, () => staleRequest === latestRequest);
  const currentRequest = ++latestRequest;
  playTutorialVideoAt(pendingVideo, videoTimeline.scenes[2].startSeconds, () => currentRequest === latestRequest);
  pendingVideo.readyState = 2;
  pendingVideo.duration = videoTimeline.durationSeconds;
  pendingVideo.emit("loadeddata");
  await new Promise((resolve) => setTimeout(resolve, 0));
  check("permintaan adegan terbaru menang saat frame video masih dimuat", pendingVideo.currentTime === videoTimeline.scenes[2].startSeconds && !pendingVideo.operations.some((operation) => operation.type === "seek" && operation.time === videoTimeline.scenes[1].startSeconds));
  const playDeniedVideo = createTutorialVideoMock({ playError: Object.assign(new Error("gesture required"), { name: "NotAllowedError" }) });
  let reportedPlayError = null;
  playTutorialVideoAt(playDeniedVideo, videoTimeline.scenes[2].startSeconds, () => true, (error) => { reportedPlayError = error; });
  await new Promise((resolve) => setTimeout(resolve, 0));
  check("kegagalan play dilaporkan agar pengguna tidak mendapat tombol adegan aktif palsu", reportedPlayError?.name === "NotAllowedError");
  const rejectedSeekVideo = createTutorialVideoMock({ seekError: Object.assign(new Error("not seekable"), { name: "InvalidStateError" }) });
  let reportedSeekError = null;
  playTutorialVideoAt(rejectedSeekVideo, videoTimeline.scenes[2].startSeconds, () => true, (error) => { reportedSeekError = error; });
  check("kegagalan mengubah posisi adegan dilaporkan", reportedSeekError?.name === "InvalidStateError");
  check("tombol Putar membawa pengguna ke video dan navigasi galeri hanya menggeser kartu", videoPlayer.includes("overflow-x-auto") && videoPlayer.includes("snap-x snap-mandatory") && videoPlayer.includes("goToCard") && videoPlayer.includes("slider.scrollTo(") && !videoPlayer.includes("card?.scrollIntoView") && videoPlayer.includes('onClick={() => playScene(scene, index)}') && videoPlayer.includes("playScene(lightboxScene, lightboxIndex)") && videoPlayer.includes('onClick={(event) => openLightbox(index, event.currentTarget)}') && videoPlayer.includes("video.scrollIntoView({ behavior: \"auto\", block: \"start\" })") && videoPlayer.includes("returnFocusRef.current = videoRef.current") && videoPlayer.includes("playTutorialVideoAt(video, scene.startSeconds") && videoPlayer.includes("seekRequestRef.current") && videoPlayer.includes('role="dialog"') && videoPlayer.includes("Escape"));
  check("state awal tidak mengaku sedang memutar dan error pemutar memberi umpan balik", videoPlayer.includes("useState<number | null>(null)") && videoPlayer.includes("setActiveSceneIndex(null)") && videoPlayer.includes('{isActive ? "Posisi video" : "Adegan panduan"}') && videoPlayer.includes('role="alert"') && videoPlayer.includes("onError={() => {") && videoPlayer.includes("onPlay={() => setPlaybackError(null)}") && videoPlayer.includes("errorName.startsWith(\"TutorialSeek\")"));
  const videoSceneFiles = Array.from({ length: 16 }, (_, index) => `video-scene-${String(index + 1).padStart(2, "0")}.webp`);
  check("semua ilustrasi 16 adegan tersedia untuk video dan galeri", videoSceneFiles.every((file) => fs.existsSync(`public/images/tutorial/${file}`)) && tutorial.includes("TutorialVideoPlayer scenes={VIDEO_SCENES}"));
  check("halaman tutorial menaut ke direktori WhatsApp resmi", tutorial.includes('href: "/narahubung"') && tutorial.includes("Hubungi narahubung"));
  check("fragmen Pi tidak tertinggal di akhir Scene 9", !/\bPi$/.test(videoContent.scenes[8].narration));
  check("bagian Audio saja dan transkrip narasi dihilangkan dari halaman", !tutorial.includes("Narasi suara Bahasa Indonesia") && !tutorial.includes("Audio saja") && !tutorial.includes("Baca transkrip narasi lengkap") && !tutorial.includes('href="/audio/tutorial-pengguna-id.mp3"'));
  const narration = videoContent.scenes.map((scene) => scene.narration).join(" ");
  check("naskah mengarahkan rekening dan kontak ke halaman resmi, bukan mengunci nomor", !/(?:\+62|0\d{9,}|\b\d{10,}\b)/.test(narration) && narration.includes("periksa halaman resmi"));
  check("video asli delapan menit memakai nama kanonis dan audio tersedia", fs.statSync("public/videos/panduan-lelang-kebaikan.mp4").size > 8_000_000 && !fs.existsSync("public/videos/panduan-lelang-kebaikan (2).mp4") && fs.statSync("public/audio/tutorial-pengguna-id.mp3").size > 500_000);
  const sampleVideoSize = fs.statSync("public/videos/panduan-lelang-kebaikan.mp4").size;
  const byteRange = parseVideoByteRange("bytes=100-199", sampleVideoSize);
  const suffixRange = parseVideoByteRange("bytes=-100", sampleVideoSize);
  const openEndedRange = parseVideoByteRange("bytes=100-", sampleVideoSize);
  const videoRoute = rd("src/app/api/videos/[...path]/route.ts");
  check("handler video memproses byte range standar, suffix, dan open-ended secara aman", byteRange?.start === 100 && byteRange?.end === 199 && suffixRange?.start === sampleVideoSize - 100 && suffixRange?.end === sampleVideoSize - 1 && openEndedRange?.start === 100 && openEndedRange?.end === sampleVideoSize - 1 && parseVideoByteRange(`bytes=${sampleVideoSize}-`, sampleVideoSize) === null && parseVideoByteRange("bytes=0-1,4-5", sampleVideoSize) === null);
  check("sumber video memakai route dinamis agar worker dapat mengirim respons byte range", videoPlayer.includes('<source src="/api/videos/panduan-lelang-kebaikan.mp4"') && videoRoute.includes('"Accept-Ranges": "bytes"') && videoRoute.includes("ASSETS?.fetch") && videoRoute.includes("Content-Range") && videoRoute.includes("status: 206") && videoRoute.includes("status: 416") && videoRoute.includes("export async function HEAD"));
  const slideFiles = ["step-01-beranda.webp", "step-02-menu-lelang.webp", "step-03-kegiatan.webp", "step-04-kebutuhan.webp", "step-05-formulir.webp", "step-06-kode-lacak.webp", "step-07-pantau.webp", "step-08-fitur-lain.webp"];
  check("ilustrasi delapan langkah tersedia", slideFiles.every((file) => fs.existsSync(`public/images/tutorial/${file}`)));
  const slideGenerator = rd("scripts/generate-tutorial-slides.mjs");
  check("ilustrasi tidak mengunci tanggal, progres, target, atau lokasi yang berubah", !/Rabu,\s*23\s*Desember\s*2026|3\s*\/\s*21|3\s+dari\s+21\s+kebutuhan|Target:\s*1000|Masjid Cutnyakdhien/.test(slideGenerator));
  check("kode resi contoh pada ilustrasi disamarkan", !slideGenerator.includes("CGT-ABC123") && slideGenerator.includes("CGT-••••••"));
  check("tautan tutorial mudah ditemukan", rd("src/components/public-header.tsx").includes('href="/tutorial"') && rd("src/app/page.tsx").includes('href="/tutorial"') && rd("src/components/member-settings.tsx").includes('href: "/tutorial"'));
}

console.log("== Otomatisasi pengingat & ucapan acara ==");
{
  const testDb = getDb();
  const originalEvents = testDb.prepare("SELECT id,status,auto_thanks,completed_at FROM events").all();
  const testEventIds = [];
  const testEndpoint = "https://push.example.com/event-automation-test";
  const testOverduePanitiaEndpoints = [
    "https://push.example.com/overdue-panitia-device-1",
    "https://push.example.com/overdue-panitia-device-2",
  ];
  const testPushEndpoints = new Set([testEndpoint, ...testOverduePanitiaEndpoints]);
  const pushCallsByEndpoint = new Map();
  const originalFetchForEvents = globalThis.fetch;
  let pushCalls = 0;
  const responseStatuses = [];
  try {
    const sqliteVersion = testDb.prepare("PRAGMA user_version").get().user_version;
    const overdueReminderTableInfo = testDb.prepare("PRAGMA table_info(event_overdue_reminders)").all();
    const overdueReminderColumns = overdueReminderTableInfo.map((column) => column.name);
    const overdueReminderPrimaryKey = overdueReminderTableInfo.filter((column) => Number(column.pk) > 0).sort((a, b) => a.pk - b.pk).map((column) => column.name);
    check("migrasi SQLite v20 menyediakan tabel deduplikasi harian", sqliteVersion >= 20 && ["event_id", "endpoint", "reminder_date", "status", "attempted_at", "sent_at"].every((column) => overdueReminderColumns.includes(column)) && overdueReminderPrimaryKey.join(",") === "event_id,endpoint,reminder_date");

    // Isolasi cron dari fixture lama agar waktu uji benar-benar deterministik.
    for (const event of originalEvents) {
      testDb.prepare("UPDATE events SET status='draft', auto_thanks=0 WHERE id=?").run(event.id);
    }
    r = await A.createEventAction(null, fd({
      title: "Uji Tanggal Akhir Terbalik",
      event_date: "2026-12-23",
      end_date: "2026-12-22",
    }));
    check("tanggal akhir sebelum tanggal mulai ditolak", r.ok === false);

    const clientKeyPair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const clientPublicKey = new Uint8Array(await crypto.subtle.exportKey("raw", clientKeyPair.publicKey));
    const clientAuth = crypto.getRandomValues(new Uint8Array(16));
    await P.saveSubscription({
      endpoint: testEndpoint,
      keys: { p256dh: W.bytesToB64url(clientPublicKey), auth: W.bytesToB64url(clientAuth) },
    }, "Perangkat Otomatisasi Uji");
    globalThis.fetch = async (input, init) => {
      const endpoint = String(input);
      if (testPushEndpoints.has(endpoint) && init?.method === "POST") {
        pushCalls++;
        pushCallsByEndpoint.set(endpoint, (pushCallsByEndpoint.get(endpoint) ?? 0) + 1);
        return new Response(null, { status: responseStatuses.shift() ?? 201 });
      }
      return originalFetchForEvents(input, init);
    };

    const createActiveEvent = async (title, eventDate, endDate, eventTime = "19:00", autoThanks = true, eventType = "lainnya") => {
      const created = await A.createEventAction(null, fd({
        title,
        description: "Uji notifikasi acara",
        event_type: eventType,
        event_date: eventDate,
        end_date: endDate,
        event_time: eventTime,
        location: "Cigatas",
        ...(autoThanks ? {} : { auto_thanks: false }),
      }));
      if (!created.ok) throw new Error(`Gagal membuat fixture: ${created.error}`);
      testEventIds.push(created.id);
      const active = await A.setEventStatusAction(created.id, "active");
      if (!active.ok) throw new Error(`Gagal mengaktifkan fixture: ${active.error}`);
      return created.id;
    };

    const thanksEventId = await createActiveEvent("Uji Ucapan 23-24", "2026-12-23", "2026-12-23");
    const thanksEvent = await Q.getEventById(thanksEventId);
    check("acara baru memakai ucapan otomatis secara default", thanksEvent.auto_thanks === 1 && thanksEvent.end_date === "2026-12-23");
    const archivedThanksId = await createActiveEvent("Uji Ucapan Arsip", "2026-12-23", "2026-12-23");
    await A.setEventStatusAction(archivedThanksId, "archived");
    const cancelledThanksId = await createActiveEvent("Uji Ucapan Batal", "2026-12-23", "2026-12-23");
    await A.setEventStatusAction(cancelledThanksId, "cancelled");
    const disabledThanksId = await createActiveEvent("Uji Ucapan Nonaktif", "2026-12-23", "2026-12-23", "19:00", false);
    check("admin dapat menonaktifkan ucapan otomatis", (await Q.getEventById(disabledThanksId)).auto_thanks === 0);

    const thanksPayload = P.buildEventThanksPayload({ id: thanksEventId, slug: thanksEvent.slug });
    const expectedThanksBody = `Alhamdulillah, rangkaian acara telah terlaksana. Keluarga Besar Cigatas mengucapkan terima kasih kepada seluruh donatur, peserta Amal Lelang Kebaikan, dan semua pihak yang telah berpartisipasi melalui barang, dana, maupun tenaga.

Semoga setiap kebaikan menjadi amal jariyah, dilipatgandakan pahalanya, serta membawa keberkahan bagi kita semua.

Jazakumullahu Khairan Katsiran.`;
    check("judul dan isi ucapan persis sesuai naskah", thanksPayload.title === "🤲 Jazakumullahu Khairan!" && thanksPayload.body === expectedThanksBody);
    check("payload ucapan tidak memuat nama atau nominal donor", !/donor_name|public_name|amount|Rp\s?\d/i.test(JSON.stringify(thanksPayload)) && thanksPayload.askRsvp === false && thanksPayload.voiceId === "thanks");

    const beforeMidnight = await P.sendDueEventThanks(new Date("2026-12-23T16:59:59.999Z"));
    check("ucapan belum dikirim sebelum tengah malam WIB", beforeMidnight.sent === 0 && pushCalls === 0);
    const midnight = new Date("2026-12-23T17:00:00.000Z");
    const firstThanks = await P.sendDueEventThanks(midnight);
    check("ucapan tanggal 23 dikirim mulai 24 pukul 00.00 WIB", firstThanks.sent === 1 && firstThanks.events.includes("Uji Ucapan 23-24") && pushCalls === 1);
    const repeatedThanks = await P.sendDueEventThanks(midnight);
    check("cron berulang tidak menggandakan ucapan", repeatedThanks.sent === 0 && pushCalls === 1);
    check("arsip, batal, dan pengaturan nonaktif tidak menerima ucapan", [archivedThanksId, cancelledThanksId, disabledThanksId].every((id) =>
      !testDb.prepare("SELECT event_id FROM event_thank_jobs WHERE event_id=?").get(id)
    ));
    const thanksJob = testDb.prepare("SELECT status,sent_count FROM event_thank_jobs WHERE event_id=?").get(thanksEventId);
    check("status/riwayat ucapan tersimpan per acara dan langganan", thanksJob?.status === "sent" && thanksJob.sent_count === 1 &&
      testDb.prepare("SELECT status FROM event_thank_deliveries WHERE event_id=? AND endpoint=?").get(thanksEventId, testEndpoint)?.status === "sent");

    const retryThanksId = await createActiveEvent("Uji Ucapan Retry", "2026-12-22", "2026-12-23");
    await A.setEventStatusAction(retryThanksId, "completed");
    responseStatuses.push(500);
    const failedThanks = await P.sendDueEventThanks(midnight);
    check("kegagalan ucapan tercatat untuk retry", failedThanks.failed === 1 && pushCalls === 2 &&
      testDb.prepare("SELECT status FROM event_thank_deliveries WHERE event_id=? AND endpoint=?").get(retryThanksId, testEndpoint)?.status === "pending");
    const sameCronRetry = await P.sendDueEventThanks(midnight);
    check("retry tidak berjalan sebelum jeda 15 menit", sameCronRetry.sent === 0 && pushCalls === 2);
    responseStatuses.push(201);
    const retriedThanks = await P.sendDueEventThanks(new Date("2026-12-23T17:15:00.000Z"));
    check("retry berhasil tanpa mengirim ulang yang sudah sukses", retriedThanks.sent === 1 && pushCalls === 3 &&
      testDb.prepare("SELECT status,attempts FROM event_thank_deliveries WHERE event_id=? AND endpoint=?").get(retryThanksId, testEndpoint)?.status === "sent");

    const reminderEventId = await createActiveEvent("Uji Jadwal Pengingat", "2026-12-24", "2026-12-24");
    const archivedReminderId = await createActiveEvent("Uji Pengingat Arsip", "2026-12-24", "2026-12-24");
    await A.setEventStatusAction(archivedReminderId, "archived");
    const cancelledReminderId = await createActiveEvent("Uji Pengingat Batal", "2026-12-24", "2026-12-24");
    await A.setEventStatusAction(cancelledReminderId, "cancelled");

    const reminderCallsBefore = pushCalls;
    const dueReminder = await P.sendDueReminders(new Date("2026-12-24T08:00:00.000Z"));
    check("pengingat memakai jam mulai WIB dan tidak mengirim ke arsip/batal", dueReminder.sent === 1 && dueReminder.events.includes("Uji Jadwal Pengingat") && pushCalls === reminderCallsBefore + 1 &&
      !testDb.prepare("SELECT id FROM push_reminders WHERE event_id IN (?,?)").get(archivedReminderId, cancelledReminderId));
    r = await A.updateEventAction(null, fd({
      id: reminderEventId,
      title: "Uji Jadwal Pengingat",
      description: "Uji notifikasi acara",
      event_date: "2026-12-24",
      end_date: "2026-12-24",
      event_time: "20:00",
      location: "Cigatas",
    }));
    check("perubahan jam menghapus status pengingat jadwal lama", r.ok && !testDb.prepare("SELECT id FROM push_reminders WHERE event_id=?").get(reminderEventId));
    const oldReminderTime = await P.sendDueReminders(new Date("2026-12-24T08:00:00.000Z"));
    check("jam baru mencegah pengiriman pada jadwal lama", oldReminderTime.sent === 0 && pushCalls === reminderCallsBefore + 1);
    const newReminderTime = await P.sendDueReminders(new Date("2026-12-24T09:00:00.000Z"));
    check("pengingat mengikuti jam mulai yang diperbarui", newReminderTime.sent === 1 && pushCalls === reminderCallsBefore + 2);
    const duplicateReminder = await P.sendDueReminders(new Date("2026-12-24T09:00:00.000Z"));
    check("cron pengingat berulang tidak menggandakan push", duplicateReminder.sent === 0 && pushCalls === reminderCallsBefore + 2);

    // Matikan fixture lama supaya pengujian proyek memakai jadwal tetap.
    for (const id of testEventIds) testDb.prepare("UPDATE events SET auto_thanks=0 WHERE id=?").run(id);
    const projectId = await createActiveEvent("Uji Proyek Pembangunan WC", "2026-12-10", "2026-12-23", "19:00", true, "pembangunan");
    let project = await Q.getEventById(projectId);
    const eventTypes = await import("../src/lib/event-type.ts");
    const projectCategories = await import("../src/lib/types.ts");
    check("jenis Pembangunan/Renovasi tersimpan pada kegiatan", project.event_type === "pembangunan" && eventTypes.eventTypeLabel(project.event_type) === "Pembangunan / Renovasi");
    const publicGroups = eventTypes.groupPublicEvents([
      { event_type: "pengajian" },
      { event_type: "sosial" },
      { event_type: "pembangunan" },
      { event_type: "gotong_royong" },
      { event_type: "lainnya" },
    ]);
    check("agenda publik memisahkan proyek dari semua acara non-proyek", publicGroups.projects.length === 1 && publicGroups.events.length === 4);
    check("tenaga tetap kategori kebutuhan, bukan jenis kegiatan", !eventTypes.isEventType("tenaga") && projectCategories.PROJECT_ITEM_CATEGORY_LABEL.tenaga === "Tenaga & Keahlian");
    check("kategori proyek memuat material, konsumsi pekerja, dan tenaga", projectCategories.PROJECT_ITEM_CATEGORY_LABEL.barang === "Material & Perlengkapan" && projectCategories.PROJECT_ITEM_CATEGORY_LABEL.sembako === "Konsumsi Pekerja" && projectCategories.PROJECT_ITEM_CATEGORY_LABEL.tenaga === "Tenaga & Keahlian");
    const projectReminderCallsBefore = pushCalls;
    const projectReminder = await P.sendDueReminders(new Date("2026-12-10T08:00:00.000Z"));
    check("pengingat RSVP tidak dikirim untuk proyek pembangunan", projectReminder.sent === 0 && !projectReminder.events.includes(project.title) && pushCalls === projectReminderCallsBefore && !testDb.prepare("SELECT id FROM push_reminders WHERE event_id=?").get(projectId));
    const projectNotification = (await N.getMemberNotifications()).find((item) => item.id === `proyek-${projectId}`);
    check("notifikasi proyek menampilkan periode rencana tanpa countdown acara", projectNotification?.kind === "proyek" && projectNotification.timeLabel.startsWith("Rencana pengerjaan ") && !projectNotification.timeLabel.includes("lagi"));
    check("tanggal akhir perkiraan tidak menjadwalkan ucapan saat proyek aktif", ET.eventThanksAt(project) === null);
    const projectCallsBefore = pushCalls;
    const afterEstimate = await P.sendDueEventThanks(new Date("2026-12-23T17:00:00.000Z"));
    check("proyek belum menerima ucapan setelah tanggal perkiraan lewat", afterEstimate.sent === 0 && pushCalls === projectCallsBefore && !testDb.prepare("SELECT event_id FROM event_thank_jobs WHERE event_id=?").get(projectId));

    testDb.prepare("INSERT INTO event_thank_jobs (event_id,scheduled_for,status) VALUES (?,?,'pending')")
      .run(projectId, "2026-12-23T17:00:00.000Z");
    const projectCompleted = await A.setEventStatusAction(projectId, "completed");
    project = await Q.getEventById(projectId);
    const confirmedDue = ET.eventThanksAt(project);
    const scheduledJob = testDb.prepare("SELECT scheduled_for,status FROM event_thank_jobs WHERE event_id=?").get(projectId);
    check("konfirmasi admin mencatat selesai dan menjadwalkan ucapan setelahnya", projectCompleted.ok && project.status === "completed" && !!project.completed_at && confirmedDue && scheduledJob?.scheduled_for === confirmedDue.toISOString());
    const projectThanksPayload = P.buildEventThanksPayload(project);
    check("ucapan proyek menyebut dukungan proyek dan menuju arsip tanpa RSVP", projectThanksPayload.title === P.EVENT_THANKS_TITLE && projectThanksPayload.body === P.PROJECT_THANKS_BODY && projectThanksPayload.url === `/arsip/${project.slug}` && projectThanksPayload.tag === `project-thanks-${projectId}` && projectThanksPayload.askRsvp === false);

    testDb.prepare("UPDATE events SET completed_at=? WHERE id=?").run("2026-12-26 17:05:00", projectId);
    project = await Q.getEventById(projectId);
    const fixedProjectDue = ET.eventThanksAt(project);
    check("tanggal konfirmasi proyek dihitung dalam WIB", fixedProjectDue?.toISOString() === "2026-12-27T17:00:00.000Z");
    const beforeProjectThanks = await P.sendDueEventThanks(new Date("2026-12-27T16:59:59.999Z"));
    check("proyek tidak mengirim sebelum tengah malam setelah konfirmasi", beforeProjectThanks.sent === 0 && pushCalls === projectCallsBefore);
    const confirmedProjectThanks = await P.sendDueEventThanks(new Date("2026-12-27T17:00:00.000Z"));
    check("ucapan proyek dikirim tengah malam WIB setelah admin mengonfirmasi selesai", confirmedProjectThanks.sent === 1 && pushCalls === projectCallsBefore + 1);
    const duplicateProjectThanks = await P.sendDueEventThanks(new Date("2026-12-27T17:00:00.000Z"));
    check("cron berulang tidak menggandakan ucapan proyek", duplicateProjectThanks.sent === 0 && pushCalls === projectCallsBefore + 1);

    // Pengingat harian tanggal akhir: hanya panitia, satu perangkat per hari WIB.
    for (const id of testEventIds) {
      testDb.prepare("UPDATE events SET status='draft', auto_thanks=0 WHERE id=?").run(id);
    }
    for (const endpoint of testOverduePanitiaEndpoints) {
      await P.saveSubscription({
        endpoint,
        keys: { p256dh: W.bytesToB64url(clientPublicKey), auth: W.bytesToB64url(clientAuth) },
      }, "Perangkat Panitia Uji", "panitia");
    }

    const dailyReminderEventId = await createActiveEvent("Uji Pengingat Tanggal Lewat", "2026-12-22", "2026-12-23", "19:00", false);
    const dailyProjectId = await createActiveEvent("Uji Pengingat Proyek Lewat", "2026-12-10", "2026-12-23", "19:00", false, "pembangunan");
    const notYetOverdueId = await createActiveEvent("Uji Tanggal Berakhir Hari Ini", "2026-12-20", "2026-12-24", "19:00", false);
    const completedOverdueId = await createActiveEvent("Uji Pengingat Selesai", "2026-12-20", "2026-12-23", "19:00", false);
    await A.setEventStatusAction(completedOverdueId, "completed");
    const archivedOverdueId = await createActiveEvent("Uji Pengingat Arsip Lewat", "2026-12-20", "2026-12-23", "19:00", false);
    await A.setEventStatusAction(archivedOverdueId, "archived");
    const cancelledOverdueId = await createActiveEvent("Uji Pengingat Batal Lewat", "2026-12-20", "2026-12-23", "19:00", false);
    await A.setEventStatusAction(cancelledOverdueId, "cancelled");
    const draftOverdueId = await createActiveEvent("Uji Pengingat Draft Lewat", "2026-12-20", "2026-12-23", "19:00", false);
    await A.setEventStatusAction(draftOverdueId, "draft");

    const EventPeriod = await import("../src/lib/event-period.ts");
    const firstOverdueDay = new Date("2026-12-24T16:59:59.000Z");
    const repeatOverdueDay = new Date("2026-12-24T16:59:59.500Z");
    const nextOverdueDay = new Date("2026-12-24T17:00:00.000Z");
    const afterProjectCompletionDay = new Date("2026-12-25T17:00:00.000Z");
    check("kunci tanggal pengingat berganti pada tengah malam WIB", EventPeriod.wibToday(firstOverdueDay) === "2026-12-24" && EventPeriod.wibToday(nextOverdueDay) === "2026-12-25");
    const dailyPayload = P.buildOverdueEventReminderPayload(await Q.getEventById(dailyReminderEventId), "2026-12-24");
    const dailyProjectPayload = P.buildOverdueEventReminderPayload(await Q.getEventById(dailyProjectId), "2026-12-24");
    check("pengingat tanggal lewat menuju kelola kegiatan tanpa tombol RSVP", dailyPayload.url === "/panitia/kegiatan" && dailyPayload.askRsvp === false && dailyPayload.eventId === dailyReminderEventId && dailyPayload.tag === `event-overdue-${dailyReminderEventId}-2026-12-24` && dailyPayload.body.includes("perpanjang tanggal"));
    check("pengingat proyek menunggu konfirmasi panitia", dailyProjectPayload.body.includes("hanya selesai setelah dikonfirmasi panitia") && dailyProjectPayload.askRsvp === false);

    const overdueCallsBefore = pushCalls;
    const memberCallsBefore = pushCallsByEndpoint.get(testEndpoint) ?? 0;
    const firstDailyOverdue = await P.sendDailyOverdueEventReminders(firstOverdueDay);
    check("pengingat harian mengirim untuk acara dan proyek aktif yang lewat", firstDailyOverdue.checked === 2 && firstDailyOverdue.sent === 4 && firstDailyOverdue.failed === 0 && firstDailyOverdue.events.includes("Uji Pengingat Tanggal Lewat") && firstDailyOverdue.events.includes("Uji Pengingat Proyek Lewat") && pushCalls === overdueCallsBefore + 4);
    check("push tanggal lewat hanya menuju dua perangkat panitia, bukan anggota", testOverduePanitiaEndpoints.every((endpoint) => pushCallsByEndpoint.get(endpoint) === 2) && (pushCallsByEndpoint.get(testEndpoint) ?? 0) === memberCallsBefore);
    check("kegiatan dan proyek tidak diarsipkan otomatis", (await Q.getEventById(dailyReminderEventId)).status === "active" && (await Q.getEventById(dailyProjectId)).status === "active");
    const firstDayRows = testDb.prepare(
      "SELECT event_id,endpoint,reminder_date,status FROM event_overdue_reminders WHERE event_id IN (?,?) ORDER BY event_id,endpoint"
    ).all(dailyReminderEventId, dailyProjectId);
    check("catatan SQLite tersimpan sekali per kegiatan, perangkat, dan tanggal WIB", firstDayRows.length === 4 && firstDayRows.every((row) => row.reminder_date === "2026-12-24" && row.status === "sent") && new Set(firstDayRows.map((row) => `${row.event_id}:${row.endpoint}:${row.reminder_date}`)).size === 4);
    check("tanggal hari ini, draft, selesai, arsip, dan batal tidak menerima pengingat", !testDb.prepare(
      "SELECT 1 FROM event_overdue_reminders WHERE event_id IN (?,?,?,?,?) LIMIT 1"
    ).get(notYetOverdueId, completedOverdueId, archivedOverdueId, cancelledOverdueId, draftOverdueId));

    const duplicateDailyOverdue = await P.sendDailyOverdueEventReminders(repeatOverdueDay);
    check("cron berulang pada hari WIB yang sama tidak menggandakan pengingat", duplicateDailyOverdue.sent === 0 && pushCalls === overdueCallsBefore + 4 && testOverduePanitiaEndpoints.every((endpoint) => pushCallsByEndpoint.get(endpoint) === 2));

    r = await A.updateEventAction(null, fd({
      id: dailyReminderEventId,
      title: "Uji Pengingat Tanggal Lewat",
      description: "Uji notifikasi acara",
      event_type: "lainnya",
      event_date: "2026-12-22",
      end_date: "2026-12-25",
      event_time: "19:00",
      location: "Cigatas",
      auto_thanks: false,
    }));
    check("panitia dapat memperpanjang tanggal rencana", r.ok && (await Q.getEventById(dailyReminderEventId)).end_date === "2026-12-25");
    await A.setEventStatusAction(notYetOverdueId, "draft");
    const nextDayOverdueCalls = pushCalls;
    const concurrentNextDayRuns = await Promise.all([
      P.sendDailyOverdueEventReminders(nextOverdueDay),
      P.sendDailyOverdueEventReminders(nextOverdueDay),
    ]);
    const concurrentNextDaySent = concurrentNextDayRuns.reduce((total, result) => total + result.sent, 0);
    const concurrentNextDayEvents = concurrentNextDayRuns.flatMap((result) => result.events);
    check("dua cron bersamaan tetap hanya mengirim satu pengingat per perangkat", concurrentNextDayRuns.every((result) => result.checked === 1 && result.failed === 0) && concurrentNextDaySent === 2 && concurrentNextDayEvents.includes("Uji Pengingat Proyek Lewat") && !concurrentNextDayEvents.includes("Uji Pengingat Tanggal Lewat") && pushCalls === nextDayOverdueCalls + 2);
    check("tanggal yang diperpanjang hingga hari ini menghentikan pengingat tanpa mengubah status aktif", (await Q.getEventById(dailyReminderEventId)).status === "active" && !testDb.prepare("SELECT 1 FROM event_overdue_reminders WHERE event_id=? AND reminder_date='2026-12-25'").get(dailyReminderEventId));
    const nextDayRows = testDb.prepare(
      "SELECT event_id,endpoint,reminder_date,status FROM event_overdue_reminders WHERE reminder_date='2026-12-25'"
    ).all();
    check("hari WIB baru memberi satu pengingat proyek per perangkat", nextDayRows.length === 2 && nextDayRows.every((row) => row.event_id === dailyProjectId && row.status === "sent") && testOverduePanitiaEndpoints.every((endpoint) => pushCallsByEndpoint.get(endpoint) === 3));
    const duplicateNextDay = await P.sendDailyOverdueEventReminders(nextOverdueDay);
    check("cron kedua pada hari WIB baru tetap terdeduplikasi", duplicateNextDay.sent === 0 && pushCalls === nextDayOverdueCalls + 2);

    await A.setEventStatusAction(dailyProjectId, "completed");
    await A.setEventStatusAction(dailyReminderEventId, "draft");
    const afterCompletionCalls = pushCalls;
    const afterCompletion = await P.sendDailyOverdueEventReminders(afterProjectCompletionDay);
    check("proyek berhenti menerima pengingat setelah dikonfirmasi selesai", (await Q.getEventById(dailyProjectId)).status === "completed" && afterCompletion.checked === 0 && afterCompletion.sent === 0 && pushCalls === afterCompletionCalls);

    const fs = await import("node:fs");
    const overdueMigration = fs.readFileSync("supabase/migrations/20261220194936_event_overdue_reminders.sql", "utf8");
    const overdueUniqueKey = /primary key\s*\(\s*event_id\s*,\s*endpoint\s*,\s*reminder_date\s*\)/i;
    const overdueMigrationLower = overdueMigration.toLowerCase();
    check("migrasi Supabase mendeduplikasi per kegiatan, perangkat, dan tanggal WIB", overdueMigrationLower.includes("reminder_date date not null") && overdueUniqueKey.test(overdueMigration) && overdueMigrationLower.includes("enable row level security") && overdueMigrationLower.includes("to service_role"));
    check("skema Supabase baru memuat tabel pengingat harian", fs.readFileSync("supabase/schema.sql", "utf8").includes("create table if not exists public.event_overdue_reminders") && fs.readFileSync("supabase/schema.sql", "utf8").includes("idx_event_overdue_reminders_date"));
    const cronRoute = fs.readFileSync("src/app/api/cron/reminders/route.ts", "utf8");
    check("cron pengingat yang sudah ada menjalankan pengingat harian panitia", cronRoute.includes("sendDailyOverdueEventReminders") && cronRoute.includes("overdueReminders"));
    const thankMigration = fs.readFileSync("supabase/migrations/20261208002927_event_thanks_automation.sql", "utf8");
    check("migrasi Supabase menambah job dan riwayat pengiriman", thankMigration.includes("CREATE TABLE IF NOT EXISTS public.event_thank_jobs") && thankMigration.includes("CREATE TABLE IF NOT EXISTS public.event_thank_deliveries"));
    const eventTypeMigration = fs.readFileSync("supabase/migrations/20261208002933_event_type_completion_gate.sql", "utf8");
    const freshSchema = fs.readFileSync("supabase/schema.sql", "utf8");
    check("migrasi dan skema Supabase menyediakan lima jenis kegiatan", eventTypeMigration.includes("DEFAULT 'lainnya'") && eventTypeMigration.includes("'pembangunan'") && freshSchema.includes("event_type text not null default 'lainnya'"));
    const publicEventCard = fs.readFileSync("src/components/public-event-card.tsx", "utf8");
    check("form panitia dan kartu publik menampilkan jenis kegiatan", fs.readFileSync("src/components/panitia-events.tsx", "utf8").includes("name=\"event_type\"") && publicEventCard.includes("eventTypeLabel(event.event_type)"));
    check("API RSVP menolak proyek pembangunan", fs.readFileSync("src/app/api/rsvp/route.ts", "utf8").includes("isProjectEvent(ev.event_type)") && fs.readFileSync("src/app/api/rsvp/route.ts", "utf8").includes("bukan proyek pembangunan"));
    const pushImplementation = fs.readFileSync("src/lib/push.ts", "utf8");
    check("ucapan hanya memproses aktif/selesai, bukan arsip/batal", pushImplementation.includes('(event.status === "active" || event.status === "completed")') && !pushImplementation.includes('event.status === "archived" &&'));
    check("skema Supabase mengaktifkan ucapan secara default", thankMigration.includes("ADD COLUMN IF NOT EXISTS auto_thanks boolean NOT NULL DEFAULT true") && fs.readFileSync("supabase/schema.sql", "utf8").includes("auto_thanks boolean not null default true"));
  } finally {
    globalThis.fetch = originalFetchForEvents;
    await P.removeSubscription(testEndpoint).catch(() => {});
    for (const endpoint of testOverduePanitiaEndpoints) await P.removeSubscription(endpoint).catch(() => {});
    for (const id of testEventIds) testDb.prepare("DELETE FROM events WHERE id=?").run(id);
    for (const event of originalEvents) {
      testDb.prepare("UPDATE events SET status=?, auto_thanks=?, completed_at=? WHERE id=?")
        .run(event.status, event.auto_thanks, event.completed_at, event.id);
    }
  }
}

console.log("== Logout ==");
await A.logoutAction().catch(() => {});
check("cookie dihapus", !jar.has("cigatas_panitia"));

console.log(`\n✅ SEMUA ${passed} PEMERIKSAAN LULUS`);
