/**
 * Helper PWA sisi-klien: mode tampilan, ajakan pasang, dan penyimpanan status
 * onboarding. Tidak memakai pustaka tambahan — cukup API standar browser.
 */

export const ONBOARDING_KEY = "cigatas.onboarding.v1";
/** Penanda "sudah diingatkan sesi ini" supaya gerbang tidak mengunci terus. */
export const ONBOARDING_SNOOZE_KEY = "cigatas.onboarding.snooze";

export type InstallOutcome = "accepted" | "dismissed" | "unavailable";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();

/** Dipanggil sekali oleh SwRegister agar ajakan pasang tersedia di seluruh app. */
export function watchInstallPrompt(): () => void {
  if (typeof window === "undefined") return () => {};
  const onPrompt = (e: Event) => {
    // Jangan tampilkan mini-infobar bawaan; kita punya ajakan sendiri.
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    listeners.forEach((fn) => fn());
  };
  const onInstalled = () => {
    deferredPrompt = null;
    listeners.forEach((fn) => fn());
  };
  window.addEventListener("beforeinstallprompt", onPrompt);
  window.addEventListener("appinstalled", onInstalled);
  return () => {
    window.removeEventListener("beforeinstallprompt", onPrompt);
    window.removeEventListener("appinstalled", onInstalled);
  };
}

export function onInstallAvailabilityChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function canInstall(): boolean {
  return deferredPrompt !== null;
}

/** Tampilkan dialog pasang bawaan browser (harus dari klik pengguna). */
export async function promptInstall(): Promise<InstallOutcome> {
  if (!deferredPrompt) return "unavailable";
  try {
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    deferredPrompt = null;
    listeners.forEach((fn) => fn());
    return outcome;
  } catch {
    return "unavailable";
  }
}

/** true bila aplikasi dibuka dari ikon layar utama (bukan tab browser). */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return window.matchMedia?.("(display-mode: standalone)")?.matches === true || nav.standalone === true;
}

export function isIOS(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && "ontouchend" in document);
}

export function isAndroid(): boolean {
  if (typeof window === "undefined") return false;
  return /Android/i.test(window.navigator.userAgent);
}

export function onboardingDone(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === "done";
  } catch {
    return false;
  }
}

export function markOnboardingDone(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, "done");
    sessionStorage.removeItem(ONBOARDING_SNOOZE_KEY);
  } catch {}
}

/**
 * Tunda sampai sesi berikutnya. Dipakai hanya bila browser memblokir izin:
 * tanpa jalan keluar, anggota yang menolak sekali tidak bisa memakai aplikasi.
 */
export function snoozeOnboarding(): void {
  try {
    sessionStorage.setItem(ONBOARDING_SNOOZE_KEY, "1");
  } catch {}
}

export function onboardingSnoozed(): boolean {
  try {
    return sessionStorage.getItem(ONBOARDING_SNOOZE_KEY) === "1";
  } catch {
    return false;
  }
}
