import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { chromium } from "playwright";

const baseUrl = (process.env.TUTORIAL_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
const content = JSON.parse(await fs.readFile(path.resolve("src/lib/tutorial-video-scenes.json"), "utf8"));
const audioPath = path.resolve("public/audio/tutorial-pengguna-id.mp3");
const eventSlug = process.env.TUTORIAL_EVENT_SLUG || "persiapan-acara-cigatas";
const outputDir = path.resolve("scripts/video-assets");
const outputPath = path.join(outputDir, "tutorial-mobile-screen.webm");
const metadataPath = path.join(outputDir, "tutorial-mobile-screen.json");
const captureDir = await fs.mkdtemp(path.join(os.tmpdir(), "lelang-mobile-screen-"));
const timeScale = Number(process.env.TUTORIAL_TIME_SCALE || 1);
const viewport = { width: 480, height: 800 };
const sameOrigin = new URL(baseUrl).origin;

if (!Number.isFinite(timeScale) || timeScale <= 0) throw new Error("TUTORIAL_TIME_SCALE harus angka positif.");
if (content.scenes.length !== 16) throw new Error("Naskah tutorial harus berisi 16 adegan.");

function mediaDuration(filePath) {
  const result = spawnSync(ffmpeg, ["-hide_banner", "-i", filePath, "-f", "null", "-"], { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`FFmpeg gagal membaca ${filePath}:\n${result.stderr || result.stdout}`);
  const match = `${result.stderr || ""}\n${result.stdout || ""}`.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  if (!match) throw new Error(`Durasi media tidak ditemukan: ${filePath}`);
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

const audioSeconds = mediaDuration(audioPath);
const totalWeight = content.scenes.reduce((sum, scene) => sum + scene.narration.length, 0);
const sceneDurations = content.scenes.map((scene) => audioSeconds * scene.narration.length / totalWeight);
const chromiumPath = process.env.TUTORIAL_CHROMIUM_PATH || process.env.CHROMIUM_PATH;
const browser = await chromium.launch({
  headless: true,
  ...(chromiumPath ? { executablePath: chromiumPath } : {}),
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--no-zygote"],
});
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
  recordVideo: { dir: captureDir, size: viewport },
});

// Perekaman hanya membaca halaman. Formulir dibiarkan untuk dilihat, tetapi
// pengiriman/pengajuan dinonaktifkan selama sesi rekaman agar tidak ada data tersimpan.
// Tap ring membantu mengikuti layar tanpa menempelkan teks/subtitel pada rekaman.
await context.route("**/*", async (route) => {
  const request = route.request();
  const method = request.method().toUpperCase();
  const requestUrl = new URL(request.url());
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)
    && requestUrl.origin === sameOrigin
    && !requestUrl.pathname.startsWith("/_next/")
    && !requestUrl.pathname.startsWith("/__nextjs_")) {
    console.warn(`Blocked read-only tutorial request: ${method} ${requestUrl.pathname}`);
    await route.abort();
    return;
  }
  await route.continue();
});

await context.addInitScript(() => {
  document.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('button[type="submit"], input[type="submit"]')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  const showTapMarker = (x, y) => {
    let marker = document.querySelector("[data-tutorial-touch-marker]");
    if (!marker) {
      marker = document.createElement("span");
      marker.setAttribute("data-tutorial-touch-marker", "");
      Object.assign(marker.style, {
        position: "fixed",
        zIndex: "2147483646",
        width: "34px",
        height: "34px",
        border: "3px solid #e6b94e",
        borderRadius: "50%",
        background: "rgba(230, 185, 78, .2)",
        boxShadow: "0 2px 14px rgba(7, 63, 46, .3)",
        pointerEvents: "none",
        opacity: "0",
        transform: "translate(-50%, -50%) scale(.72)",
        transition: "opacity .18s ease, transform .18s ease",
      });
      document.documentElement.appendChild(marker);
    }
    marker.style.left = `${x}px`;
    marker.style.top = `${y}px`;
    marker.style.opacity = "1";
    marker.style.transform = "translate(-50%, -50%) scale(1)";
    clearTimeout(marker.__tutorialTimer);
    marker.__tutorialTimer = setTimeout(() => { marker.style.opacity = "0"; }, 560);
  };
  window.__tutorialMarkTap = showTapMarker;
  window.addEventListener("pointerdown", (event) => {
    if (event.isTrusted) showTapMarker(event.clientX, event.clientY);
  }, { passive: true });
});

const recordingStartedAt = Date.now();
const page = await context.newPage();
page.setDefaultTimeout(20_000);
page.on("pageerror", (error) => console.warn(`Page warning (kept out of the recording UI): ${error.message.split("\n")[0]}`));

async function hideDevIndicator() {
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }).catch(() => {});
}

async function goto(route, expectedText) {
  await page.goto(`${baseUrl}${route}`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.locator("body").waitFor({ state: "visible" });
  if (expectedText) await page.getByText(expectedText, { exact: false }).first().waitFor({ state: "visible", timeout: 45_000 });
  await hideDevIndicator();
  await page.waitForTimeout(250);
}

async function tap(locator) {
  await locator.evaluate((element) => element.scrollIntoView({ behavior: "instant", block: "center", inline: "center" }));
  await page.waitForTimeout(200);
  const href = await locator.getAttribute("href");
  const label = await locator.evaluate((element) => `${element.tagName} ${element.textContent?.trim().replace(/\s+/g, " ").slice(0, 70)}`);
  const before = page.url();
  await locator.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    window.__tutorialMarkTap?.(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    element.click();
  });
  if (href?.startsWith("/")) {
    await page.waitForURL((url) => url.pathname === href.split("?")[0], { timeout: 12_000 }).catch(() => {});
  }
  await page.waitForTimeout(350);
  console.log(`Tapped ${label} (${href || "control"}): ${before} -> ${page.url()}`);
}

async function focus(locator) {
  await locator.evaluate((element) => element.scrollIntoView({ behavior: "instant", block: "center", inline: "nearest" }));
  await page.waitForTimeout(250);
}

async function focusSmooth(locator) {
  await locator.evaluate((element) => element.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" }));
  await page.waitForTimeout(850);
}

async function openHelpForm(itemName, buttonName) {
  const heading = page.getByRole("tabpanel").getByRole("heading", { name: itemName, exact: true });
  await focus(heading);
  const card = heading.locator("..");
  await tap(card.getByRole("button", { name: buttonName, exact: true }));
  const dialog = page.getByRole("dialog");
  await dialog.waitFor({ state: "visible" });
  await page.waitForTimeout(650);
  return dialog;
}

async function closeDialog(dialog) {
  await tap(dialog.getByRole("button", { name: "Tutup" }));
  await dialog.waitFor({ state: "hidden" }).catch(() => {});
  await page.waitForTimeout(300);
}

await goto("/", "Kegiatan Mendatang");
const timelineStart = Date.now();
const preRollSeconds = (timelineStart - recordingStartedAt) / 1000;
let elapsed = 0;

async function scene(index, action) {
  const seconds = sceneDurations[index] * timeScale;
  const deadline = timelineStart + (elapsed + seconds) * 1000;
  console.log(`Scene ${String(index + 1).padStart(2, "0")}: ${content.scenes[index].title} (${seconds.toFixed(1)}s)`);
  await action();
  const remaining = deadline - Date.now();
  if (remaining > 0) await page.waitForTimeout(remaining);
  else console.warn(`Scene ${index + 1} actions ran ${(Math.abs(remaining) / 1000).toFixed(1)}s past its target.`);
  elapsed += seconds;
}

const eventPath = `/kegiatan/${encodeURIComponent(eventSlug)}`;

// 1. Opening still in the final edit; the captured layer begins on the real home page.
await scene(0, async () => { await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })); });

// 2. Beranda is the first page opened from the public site.
await scene(1, async () => { await page.evaluate(() => window.scrollTo({ top: 0, behavior: "smooth" })); });

// 3. Scroll through real event cards and current information on Beranda.
await scene(2, async () => {
  await focus(page.getByText("Kegiatan Mendatang", { exact: true }));
  await page.waitForTimeout(900);
  await focus(page.getByText("Informasi Kegiatan", { exact: true }));
});

// 4. Tap the actual Lelang navigation and inspect its live event list and categories.
await scene(3, async () => {
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await tap(nav.getByRole("link", { name: "Lelang", exact: true }));
  await page.getByRole("heading", { name: "Kebaikan yang sedang berjalan", exact: true }).waitFor();
  const eventLink = page.locator(`a[href="${eventPath}"]`).first();
  await focus(eventLink);
  await page.evaluate(() => window.scrollBy({ top: 230, behavior: "instant" }));
  await page.waitForTimeout(4_000);
  await tap(eventLink);
  await page.getByRole("tablist", { name: "Kategori kebutuhan" }).waitFor();
  await page.getByRole("tab", { name: /Barang/ }).waitFor();
});

// 5. Show the current event and its real open goods/tenaga needs.
await scene(4, async () => {
  await page.getByRole("heading", { name: "Persiapan Acara Cigatas", exact: true }).waitFor();
  await focus(page.getByRole("heading", { name: "Persiapan Acara Cigatas", exact: true }));
  await tap(page.getByRole("tab", { name: /Barang/ }));
  await focus(page.getByRole("tabpanel").getByRole("heading", { name: "Tikar / Karpet", exact: true }));
});

// 6. Hold real Barang and Tenaga forms on screen long enough to inspect; never submit.
await scene(5, async () => {
  await tap(page.getByRole("tab", { name: /Barang/ }));
  const goodsDialog = await openHelpForm("Tikar / Karpet", "Ikut Lelang");
  await goodsDialog.locator('input[name="qty"]').first().fill("2");
  await page.waitForTimeout(8_000);
  await closeDialog(goodsDialog);

  await tap(page.getByRole("tab", { name: /Bantuan Tenaga/ }));
  const tenagaDialog = await openHelpForm("Tenaga Masak (Dapur Umum)", "Ikut Lelang Tenaga");
  await tenagaDialog.locator('input[name="availability"]').fill("Sabtu, 07.00–12.00 WIB");
  await tenagaDialog.locator('input[name="qty"]').first().fill("1");
  await page.waitForTimeout(8_000);
});

// 7. Keep the public-name privacy choices visible; the form is never submitted.
await scene(6, async () => {
  const previousDialog = page.getByRole("dialog");
  if (await previousDialog.count()) await closeDialog(previousDialog.first());
  await tap(page.getByRole("tab", { name: /Barang/ }));
  const dialog = await openHelpForm("Tikar / Karpet", "Ikut Lelang");
  await dialog.locator('input[name="qty"]').first().fill("2");
  await dialog.locator('input[name="public_visibility"][value="anonymous"]').check();
  const formScroller = dialog.locator(".overflow-y-auto").first();
  await formScroller.evaluate((element) => element.scrollTo({ top: 0, behavior: "smooth" }));
  await page.waitForTimeout(1_500);
  await formScroller.evaluate((element) => element.scrollTo({ top: element.scrollHeight, behavior: "smooth" }));
  await page.waitForTimeout(2_000);
});

// 8. Open tracking through the public settings menu; the example code is never submitted.
await scene(7, async () => {
  const previousDialog = page.getByRole("dialog");
  if (await previousDialog.count()) await closeDialog(previousDialog.first());
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await tap(nav.getByRole("link", { name: "Pengaturan", exact: true }));
  await page.getByRole("heading", { name: "Pengaturan", exact: true }).waitFor();
  const menu = page.locator("summary").filter({ hasText: "Menu & informasi" }).first();
  await tap(menu);
  await tap(page.getByRole("link", { name: /Lacak Bantuan Saya/ }));
  await page.getByRole("heading", { name: "Lacak Pengajuan", exact: true }).waitFor();
  await focus(page.getByPlaceholder(/CGT-ABC123/));
});

// 9. Return through Lelang and show aggregate commitment-versus-received progress.
await scene(8, async () => {
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await tap(nav.getByRole("link", { name: "Lelang", exact: true }));
  await page.getByRole("heading", { name: "Kebaikan yang sedang berjalan", exact: true }).waitFor();
  await tap(page.locator(`a[href="${eventPath}"]`).first());
  await page.getByRole("heading", { name: "Persiapan Acara Cigatas", exact: true }).waitFor();
  const status = page.locator('section[aria-label="Status lelang"]');
  await status.waitFor({ state: "visible" });
  await focus(status);
  await page.waitForTimeout(1_500);
  await page.evaluate(() => window.scrollBy({ top: 130, behavior: "smooth" }));
});

// 10. The final edit replaces this segment with the community handover photo.
await scene(9, async () => { await page.waitForTimeout(1_000); });

// 11. Open the actual proposal form, but leave it unsubmitted for panitia review.
await scene(10, async () => {
  const suggest = page.getByRole("button", { name: "Usulkan Item", exact: true }).first();
  await tap(suggest);
  const dialog = page.getByRole("dialog");
  await dialog.waitFor({ state: "visible" });
});

// 12. Browse live information and public archives through the app's own navigation.
await scene(11, async () => {
  const previousDialog = page.getByRole("dialog");
  if (await previousDialog.count()) await closeDialog(previousDialog.first());
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await tap(nav.getByRole("link", { name: "Beranda", exact: true }));
  const infoSection = page.locator("#informasi");
  await focus(infoSection.getByRole("heading", { name: "Informasi Kegiatan", exact: true }));
  await tap(infoSection.getByRole("link", { name: "Lihat Semua", exact: true }));
  await page.getByText("Pengajian Rutin", { exact: true }).waitFor();
  await focus(page.getByText("Pengajian Rutin", { exact: true }));
  await page.waitForTimeout(900);
  await tap(nav.getByRole("link", { name: "Riwayat", exact: true }));
  await page.getByRole("heading", { name: "Arsip Kegiatan Cigatas", exact: true }).waitFor();
  await focus(page.getByRole("heading", { name: "Arsip Kegiatan Cigatas", exact: true }));
});

// 13. Open notification settings without requesting or changing device permission.
await scene(12, async () => {
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await tap(nav.getByRole("link", { name: "Pengaturan", exact: true }));
  await page.getByRole("heading", { name: "Pengaturan", exact: true }).waitFor();
  await tap(page.getByText("Atur kabar penting yang masuk langsung ke perangkat ini.", { exact: true }));
  await page.getByRole("switch", { name: "Aktifkan atau nonaktifkan semua notifikasi" }).waitFor();
  await focus(page.getByRole("switch", { name: "Aktifkan atau nonaktifkan semua notifikasi" }));
});

// 14. Show the official Infaq Dana page, obscuring the changeable account number.
await scene(13, async () => {
  const nav = page.getByRole("navigation", { name: "Navigasi utama" });
  await tap(nav.getByRole("link", { name: "Beranda", exact: true }));
  const infaqLink = page.getByRole("link", { name: /Infaq Dana/ }).last();
  await tap(infaqLink);
  await page.getByRole("heading", { name: "Infaq Dana", exact: true }).waitFor();
  const account = page.locator("main p").filter({ hasText: /^\s*\d{10,16}\s*$/ });
  if (await account.count()) {
    await account.first().evaluate((element) => {
      element.style.filter = "blur(10px)";
      element.style.userSelect = "none";
      element.setAttribute("aria-label", "Periksa rekening terbaru di halaman resmi");
    });
  }
  await focus(page.getByRole("heading", { name: "Infaq Dana", exact: true }));
  await page.waitForTimeout(1_500);
  await focus(page.getByRole("heading", { name: "Cara Infaq Dana", exact: true }));
});

// 15. Open the official directory, then slowly show each organizer's WhatsApp row.
await scene(14, async () => {
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  const contactButton = page.getByRole("button", { name: /Hubungi Narahubung/ }).last();
  await tap(contactButton);
  await tap(page.getByRole("link", { name: /Buka halaman Narahubung/ }));
  await page.getByRole("heading", { name: "Narahubung Cigatas", exact: true }).waitFor();
  const names = [
    "H. Aris Risnandi", "Julian", "Jono Sujono", "Zainal Arifin",
    "Ust. Asep Hidayat", "Aep Saepuloh", "Ust. Dedi / Adi", "Enur & Pian", "Ade Nurman",
  ];
  for (const name of names) {
    const contact = page.getByText(name, { exact: true });
    await focusSmooth(contact);
    await page.waitForTimeout(1_850);
  }
});

// 16. Leave the official directory at the top for a readable closing contact frame.
await scene(15, async () => {
  await page.getByRole("heading", { name: "Narahubung Cigatas", exact: true }).waitFor();
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await focus(page.getByRole("heading", { name: "Narahubung Cigatas", exact: true }));
});

await context.close();
await browser.close();
const recordedPath = await page.video().path();
const recordedSeconds = mediaDuration(recordedPath);
await fs.mkdir(outputDir, { recursive: true });
await fs.copyFile(recordedPath, outputPath);
await fs.writeFile(metadataPath, JSON.stringify({
  baseUrl,
  eventSlug,
  viewport,
  preRollSeconds,
  intendedDurationSeconds: audioSeconds * timeScale,
  recordedDurationSeconds: recordedSeconds,
  sceneTitles: content.scenes.map((scene) => scene.title),
  readOnly: true,
}, null, 2) + "\n");
await fs.rm(captureDir, { recursive: true, force: true });
console.log(`Saved ${outputPath} (${recordedSeconds.toFixed(2)}s; pre-roll ${preRollSeconds.toFixed(2)}s).`);
