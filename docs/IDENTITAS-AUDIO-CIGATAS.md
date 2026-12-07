# Identitas Audio Resmi Lelang Kebaikan Cigatas

**CIGATAS — The Sound of Kindness**
Identitas Audio Lelang Kebaikan · **Satu Kepedulian, Banyak Kebaikan.**
Penyelenggara: **Korwil Cigatas**, di bawah **Majelis Pusat QurrotulAin**.

Karakter: Islami, teduh, hangat, elegan, santun, dan modern. Audio menjadi sapaan baik, bukan alarm. Tidak menggunakan azan atau lantunan ayat Al-Qur'an sebagai nada notifikasi.

## Cigatas Kindness Chime

- Bunyi tiga nada naik yang lembut dengan pembuka perkusi kayu sangat halus dan lapisan nada hangat.
- Durasi master: **1,65 detik**.
- Tidak memakai bass/dentuman atau pola alarm.
- Master: `assets/audio/cigatas/masters/signature-chime.wav`.
- Distribusi: `public/audio/cigatas/signature-chime.mp3`.
- Pratinjau dan sakelar tersedia di **Pengaturan → Notifikasi → Identitas Audio Cigatas**.

## Cigatas Warm Islamic Voice

Satu narator perempuan dewasa, bersahabat, tenang, dan jelas dalam Bahasa Indonesia. Voice hanya digunakan untuk kabar yang membutuhkan perhatian; tidak diputar otomatis untuk setiap partisipasi.

| Klip | Naskah | Pemakaian |
| --- | --- | --- |
| `voice-greeting` | Assalamu'alaikum. Ada kabar kebaikan dari Cigatas. | Pratinjau sapaan |
| `voice-participation` | Alhamdulillah, ada sahabat yang ikut mengambil bagian dalam Lelang Kebaikan Cigatas. | Aset suara; tidak otomatis diputar pada setiap partisipasi |
| `voice-fulfilled` | Alhamdulillah, satu lagi kebutuhan kegiatan telah terpenuhi. Terima kasih atas kebersamaan dan kepedulian semuanya. | Push kebutuhan terpenuhi |
| `voice-proposal` | Ada usulan kebutuhan baru untuk kegiatan Cigatas. Mari kita periksa bersama. | Push usulan untuk panitia |
| `voice-information` | Assalamu'alaikum. Ada informasi terbaru mengenai kegiatan Lelang Kebaikan Cigatas. | Informasi baru dari panitia |
| `voice-reminder` | Jangan lupa, kegiatan kebaikan kita semakin dekat. Mari persiapkan segala sesuatunya bersama. | Pengingat acara |
| `voice-important-announcement` | Assalamu'alaikum. Ada pemberitahuan penting dari panitia Cigatas. Silakan buka aplikasi untuk membaca informasi selengkapnya. | Pratinjau/pesan penting khusus |
| `voice-thanks` | Jazakumullahu khairan. Terima kasih telah menjadi bagian dari kebaikan bersama. | Aset ucapan terima kasih |
| `voice-video-outro` | Lelang Kebaikan Cigatas. Hayu Babarengan dina Kahadéan. Satu Kepedulian, Banyak Kebaikan. | Aset penutup video |

File WAV di `assets/audio/cigatas/masters/` adalah master; MP3 distribusi tersedia di `public/audio/cigatas/`. Berkas `sequence-*.mp3` menggabungkan chime lalu voice untuk pemutaran sekali tekan. Klip penting ditargetkan 4–8 detik; frasa yang lebih panjang dirender dengan tempo sedikit disesuaikan tanpa mengubah naskah.

Bangun ulang chime dan MP3 distribusi dengan:

```bash
npm run audio:cigatas
```

Voice WAV master dibuat terpisah dari naskah panduan; skrip build audio tidak mengubah master voice.

## Penerapan notifikasi dan batas PWA

1. Web Push dan `public/sw.js` dirancang menampilkan notifikasi ketika halaman tidak terbuka; pengingat terjadwal dikirim dari backend. Layar mati biasanya tidak menghentikan penerimaan push, tetapi Android dapat menunda atau memblokirnya karena mode Jangan Ganggu, hemat baterai, force-stop, jaringan, atau izin perangkat.
2. Web Notifications API tidak menyediakan cara yang andal untuk memilih file suara kustom pada notifikasi Android. Saat aplikasi tertutup/layar mati, **bunyi push mengikuti kanal Android/browser**, bukan MP3 Cigatas. Aplikasi tidak menjanjikan chime atau voice khusus dapat berbunyi di latar belakang.
3. Saat aplikasi terbuka atau setelah pengguna mengetuk notifikasi, aplikasi menawarkan chime. Voice untuk usulan, kebutuhan terpenuhi, informasi, dan pengingat dapat ikut diputar jika pengguna mengaktifkannya. Browser boleh menolak autoplay; tombol **Putar** menjadi jalur cadangan.
4. Pengaturan bunyi push, chime, voice, dan jam tenang disimpan di perangkat. Jam tenang aktif secara bawaan pukul **22.00–06.00 waktu lokal perangkat** dan dapat diubah atau dimatikan. Push tetap ditampilkan dan service worker meminta perangkat membisukan bunyi kanal; chime/voice aplikasi tidak diputar. Hanya payload yang secara eksplisit ditandai mendesak oleh server dapat melewati rentang ini. Informasi rutin memakai voice `information`; saat menerbitkan informasi baru, panitia dapat memilih **Pemberitahuan mendesak** hanya bila perlu. Pilihan ini memakai voice `important-announcement` dan melewati jam tenang. Pengiriman ulang mendesak juga tersedia lewat endpoint terautentikasi `/api/push/announce?id=N&urgent=1`. Sakelar bunyi push meminta browser mematikan suara kanal bila platform mendukungnya, tetapi setelan kanal OS tetap dapat berpengaruh. Voice default mati; tombol **Semua notifikasi** berhenti berlangganan push, sedangkan bunyi push, chime, dan voice dapat dimatikan terpisah.
5. Payload suara hanya membawa ID klip generik. Nama, nomor, nominal, dan catatan pribadi tidak dibacakan. Tidak ada teks identitas pribadi yang dimasukkan ke URL.

Jika suatu hari bunyi Cigatas yang persis harus diputar oleh kanal push ketika PWA tertutup, hal itu membutuhkan aplikasi Android/native wrapper dan kanal notifikasi yang dikonfigurasi; sebuah PWA saja tidak dapat menjaminnya.

## Identitas audio video

Untuk video, gunakan chime khas dan klip sapaan/penutup di atas. Durasi penutup distribusi sekitar 8 detik. Klip sudah disediakan di folder publik, tetapi penyusunan ulang video dilakukan terpisah dari notifikasi push.
