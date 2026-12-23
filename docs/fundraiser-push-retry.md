# Notifikasi donasi Mitra — pengiriman ulang

- Saat transaksi Casaku terverifikasi dan kredit fundraiser dicatat, Sanity menyimpan satu job notifikasi dalam transaksi database yang sama. Tidak ada kredit/komisi tambahan ketika job dijalankan ulang.
- Percobaan pertama berjalan sesudah kredit berhasil. Job gagal atau terputus dijalankan ulang oleh cron rekonsiliasi Casaku yang sudah ada: `/api/cron/casaku-reconcile` atau `/api/payments/casaku/reconcile`.
- Produksi menggunakan Worker Cloudflare terpisah `bma-fundraiser-cron` dengan Cron Trigger setiap menit. Worker ini memanggil `/api/cron/casaku-reconcile` melalui service binding internal `BMA` menuju `bma-or-id`. Kedua Worker memiliki secret `CRON_SECRET` yang sama; tidak boleh dimasukkan ke repository, URL, atau log. Rute publik dan preview Worker penjadwal dinonaktifkan. Jangan aktifkan sekaligus scheduler eksternal lama (cron-job.org) untuk menghindari duplikasi. Sumber dan panduan deployment penjadwal ada di `ops/bma-fundraiser-cron/scheduler.mjs`.
- Jeda retry 1, 2, 4, 8, kemudian maksimal 15 menit; waktu pengiriman aktual bergantung pada frekuensi cron. Job kedaluwarsa setelah paling lama 24 jam. Donasi sebelum fitur ini dirilis tidak dikirim ulang.
- Setiap job mempunyai lease dua menit dengan precondition revisi Sanity. Receipt per perangkat menggunakan ID yang sama dengan pengiriman sebelumnya. Token yang dinyatakan UNREGISTERED oleh FCM tidak dicoba lagi untuk event tersebut; perangkat yang berhasil tidak dikirimi ulang.
- Setiap percobaan memvalidasi ulang status transaksi, identitas fundraiser, status aktif, versi verifikasi WhatsApp, dan perangkat yang terdaftar ketika kredit dicatat.
- FCM yang sudah menerima pesan tetapi koneksinya terputus sebelum receipt tersimpan dapat menyebabkan pengiriman ulang. Payload mempertahankan eventId yang sama agar aplikasi Android dapat mendeduplikasi.
- Respons cron memuat ringkasan `pushRetry` (checked, completed, skipped, expired, retry, ignored, errors). Ringkasan tidak memuat nomor WhatsApp, token perangkat, maupun kredensial. Endpoint status mobile mengumumkan kapabilitas `pushRetry: true`; ini bukan bukti cron telah berjalan atau HP telah berbunyi.

## Pengujian

`node --experimental-strip-types --test tests/fundraiser-push-queue.test.mjs`

Gunakan Node.js 22.18+ atau 24. Tes ini memakai job dan perangkat fiktif; tidak ada pembayaran asli ataupun pengiriman FCM.
