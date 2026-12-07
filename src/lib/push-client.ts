/** Helper push sisi-klien (dipakai EventRsvp & NotificationSettings). Hanya dipanggil di browser. */

export type PushStatus = "loading" | "unsupported" | "off" | "on" | "denied";

const PUSH_WORKER_URL = "/sw.js";
const PUSH_WORKER_SCOPE = "/";

export function urlB64ToUint8(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Web Push bekerja di tab web maupun PWA pada origin HTTPS yang sama. */
export function pushSupported(): boolean {
  return typeof window !== "undefined"
    && typeof navigator !== "undefined"
    && window.isSecureContext
    && "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window;
}

/**
 * Selalu gunakan registration yang sudah aktif. `register()` dapat selesai
 * sebelum worker aktif; `navigator.serviceWorker.ready` adalah penghalang
 * aktivasi yang sama untuk tab web dan jendela PWA.
 */
async function getActivePushRegistration(): Promise<ServiceWorkerRegistration> {
  const registered = await navigator.serviceWorker.register(PUSH_WORKER_URL, { scope: PUSH_WORKER_SCOPE });
  const ready = await navigator.serviceWorker.ready;
  const registration = ready.scope === registered.scope ? ready : registered;
  if (!registration.active) {
    throw new Error("Service Worker belum siap. Muat ulang halaman lalu coba lagi.");
  }
  return registration;
}

export async function readPushStatus(): Promise<{ status: PushStatus; endpoint: string }> {
  if (!pushSupported()) return { status: "unsupported", endpoint: "" };
  if (Notification.permission === "denied") return { status: "denied", endpoint: "" };
  try {
    const registration = await getActivePushRegistration();
    const subscription = await registration.pushManager.getSubscription();
    if (subscription && Notification.permission === "granted") {
      return { status: "on", endpoint: subscription.endpoint };
    }
    return { status: "off", endpoint: "" };
  } catch {
    return { status: "off", endpoint: "" };
  }
}

export async function enablePush(nickname: string): Promise<{ ok: boolean; endpoint?: string; error?: string; denied?: boolean }> {
  if (!pushSupported()) {
    return { ok: false, error: "Browser ini belum mendukung Web Push. Coba browser modern dengan HTTPS." };
  }
  if (Notification.permission === "denied") {
    return { ok: false, denied: true, error: "Izin notifikasi diblokir. Izinkan dari pengaturan situs browser, lalu coba lagi." };
  }

  let createdSubscription: PushSubscription | null = null;
  try {
    const permission = Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
    if (permission !== "granted") {
      return {
        ok: false,
        denied: permission === "denied",
        error: "Izin notifikasi belum diberikan. Izinkan notifikasi untuk situs ini di browser atau PWA.",
      };
    }

    const registration = await getActivePushRegistration();
    const keyResponse = await fetch("/api/push/vapid", { cache: "no-store" });
    const keyData = await keyResponse.json().catch(() => ({})) as { publicKey?: unknown; error?: string };
    if (!keyResponse.ok || typeof keyData.publicKey !== "string" || !keyData.publicKey) {
      throw new Error(keyData.error || "Kunci Web Push tidak tersedia.");
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlB64ToUint8(keyData.publicKey) as BufferSource,
      });
      createdSubscription = subscription;
    }

    try {
      const save = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON(), nickname }),
      });
      const saved = await save.json().catch(() => ({})) as { ok?: unknown; error?: string };
      if (!save.ok || saved.ok !== true) {
        throw new Error(saved.error || "Gagal menyimpan langganan notifikasi ke server.");
      }
    } catch (error) {
      // Jangan tinggalkan langganan lokal yang tampak aktif, tetapi belum
      // pernah tercatat di server. Existing subscription tetap dipertahankan
      // agar pengguna dapat mencoba menyinkronkannya lagi.
      if (createdSubscription) await createdSubscription.unsubscribe().catch(() => false);
      throw error;
    }

    try {
      const cache = await caches.open("cigatas-meta");
      await cache.put("/__nickname", new Response(nickname));
    } catch {}
    return { ok: true, endpoint: subscription.endpoint };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Gagal mengaktifkan notifikasi." };
  }
}

export async function disablePush(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker.getRegistration(PUSH_WORKER_SCOPE);
    const subscription = registration ? await registration.pushManager.getSubscription() : null;
    if (subscription) {
      // Berhenti lokal meski server sedang tak terjangkau; push provider akan
      // membersihkan endpoint server saat mendeteksi langganan sudah kedaluwarsa.
      try {
        await fetch("/api/push/unsubscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
      } catch {}
      await subscription.unsubscribe();
    }
  } catch {}
}

export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const response = await fetch("/api/push/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint }),
    });
    const data = await response.json().catch(() => ({})) as { ok?: boolean; error?: string; status?: number };
    return { ok: response.ok && !!data.ok, error: data.ok ? undefined : data.error || String(data.status || response.status) };
  } catch {
    return { ok: false, error: "Gagal mengirim notifikasi uji." };
  }
}
