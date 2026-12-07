/* Service Worker Lelang Kebaikan Cigatas — push Android: aktivitas lelang + RSVP acara. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

async function getNickname() {
  try {
    const cache = await caches.open("cigatas-meta");
    const r = await cache.match("/__nickname");
    return r ? await r.text() : "";
  } catch {
    return "";
  }
}

async function getAudioPreferences() {
  const fallback = {
    pushSound: true,
    quietHoursEnabled: true,
    quietHoursStart: "22:00",
    quietHoursEnd: "06:00",
  };
  try {
    const cache = await caches.open("cigatas-meta");
    const response = await cache.match("/__audio-preferences");
    if (!response) return fallback;
    const saved = await response.json();
    const validTime = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
    return {
      pushSound: saved.pushSound !== false,
      quietHoursEnabled: saved.quietHoursEnabled !== false,
      quietHoursStart: validTime(saved.quietHoursStart) ? saved.quietHoursStart : fallback.quietHoursStart,
      quietHoursEnd: validTime(saved.quietHoursEnd) ? saved.quietHoursEnd : fallback.quietHoursEnd,
    };
  } catch {
    return fallback;
  }
}

function isQuietTime(preferences, now = new Date()) {
  if (!preferences.quietHoursEnabled) return false;
  const toMinutes = (value) => {
    const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  };
  const start = toMinutes(preferences.quietHoursStart);
  const end = toMinutes(preferences.quietHoursEnd);
  if (start === null || end === null || start === end) return false;
  const current = now.getHours() * 60 + now.getMinutes();
  return start < end ? current >= start && current < end : current >= start || current < end;
}

const CIGATAS_VOICE_IDS = new Set([
  "greeting",
  "participation",
  "fulfilled",
  "proposal",
  "information",
  "reminder",
  "important-announcement",
  "thanks",
  "video-outro",
]);

function validVoiceId(value) {
  return typeof value === "string" && CIGATAS_VOICE_IDS.has(value);
}

function notificationTargetUrl(data) {
  let target;
  try {
    target = new URL(typeof data.url === "string" ? data.url : "/", self.location.origin);
  } catch {
    target = new URL("/", self.location.origin);
  }
  if (target.origin !== self.location.origin) target = new URL("/", self.location.origin);
  target.searchParams.set("cigatasAudio", "1");
  if (validVoiceId(data.voiceId)) target.searchParams.set("cigatasVoice", data.voiceId);
  if (data.urgent === true) target.searchParams.set("cigatasUrgent", "1");
  return target.href;
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Lelang Kebaikan Cigatas";
  const isActivity = data.type === "activity";
  const hasEvent = Boolean(data.eventId);
  const urgent = data.urgent === true;
  // Tombol Hadir/Tidak hanya untuk pengingat acara. Kabar aktivitas lelang
  // (ikut lelang, usulan, disetujui, terpenuhi) cukup dibuka — bukan RSVP.
  const askRsvp = !isActivity && hasEvent && data.askRsvp !== false;
  const options = {
    body: data.body || "Ada informasi baru dari panitia.",
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    image: data.image || undefined,
    tag: data.tag || "cigatas",
    // Ordinary same-tag updates stay quiet; only an explicit urgent notice may re-alert.
    renotify: urgent,
    data: {
      url: data.url || "/",
      eventId: data.eventId || null,
      type: data.type || "info",
      kind: data.kind || null,
      voiceId: validVoiceId(data.voiceId) ? data.voiceId : null,
      urgent: data.urgent === true,
    },
    actions: askRsvp
      ? [
          { action: "hadir", title: "✅ Hadir" },
          { action: "tidak", title: "🙏 Tidak" },
        ]
      : [{ action: "buka", title: isActivity ? "Lihat Lelang" : "Buka" }],
  };
  // Waktu aktivitas ikut ditampilkan Android (mis. 19:20:02 · Sabtu, 5 Desember 2026).
  if (typeof data.timestamp === "number" && Number.isFinite(data.timestamp)) {
    options.timestamp = data.timestamp;
  }
  const audioMessage = {
    type: "cigatas:push",
    chime: true,
    voiceId: validVoiceId(data.voiceId) ? data.voiceId : null,
    urgent,
  };
  const notifyOpenApp = async () => {
    const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clients) client.postMessage(audioMessage);
  };
  // Push notifications are still shown by the service worker when no page is open.
  // Android/browser owns the actual sound; `silent` only offers a supported mute setting.
  event.waitUntil((async () => {
    const preferences = await getAudioPreferences();
    if (!preferences.pushSound || (isQuietTime(preferences) && !urgent)) options.silent = true;
    await Promise.all([
      self.registration.showNotification(title, options),
      notifyOpenApp(),
    ]);
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const action = event.action;
  event.waitUntil(
    (async () => {
      if ((action === "hadir" || action === "tidak") && d.eventId) {
        let endpoint = "";
        try {
          const sub = await self.registration.pushManager.getSubscription();
          endpoint = sub ? sub.endpoint : "";
        } catch {}
        const nickname = await getNickname();
        try {
          await fetch("/api/rsvp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ eventId: d.eventId, endpoint, nickname, answer: action }),
            keepalive: true,
          });
        } catch {}
        await self.registration.showNotification(
          action === "hadir" ? "Alhamdulillah, konfirmasi hadir tercatat ✅" : "Konfirmasi tercatat 🙏",
          {
            body:
              action === "hadir"
                ? "Jazakumullah khairan. Sampai jumpa di lokasi acara."
                : "Terima kasih sudah mengonfirmasi. Semoga bisa ikut di kegiatan berikutnya.",
            icon: "/icon-192.png",
            badge: "/badge-96.png",
            tag: "rsvp-" + d.eventId,
            silent: true,
            data: { url: d.url || "/", voiceId: "thanks" },
          }
        );
        return;
      }
      const url = notificationTargetUrl(d);
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = all.find((client) => {
        try {
          return new URL(client.url).origin === self.location.origin;
        } catch {
          return false;
        }
      });
      if (existing) {
        try {
          if ("navigate" in existing) {
            await existing.navigate(url);
            return existing.focus();
          }
        } catch {}
      }
      return self.clients.openWindow(url);
    })()
  );
});

/* Langganan kedaluwarsa / diganti browser: daftar ulang otomatis. */
/* Kunci VAPID base64url harus jadi Uint8Array; string mentah ditolak browser. */
function vapidKeyBytes(base64url) {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      try {
        const res = await fetch("/api/push/vapid");
        const { publicKey } = await res.json();
        const sub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: vapidKeyBytes(publicKey),
        });
        const nickname = await getNickname();
        await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ subscription: sub.toJSON(), nickname }),
        });
      } catch {}
    })()
  );
});
