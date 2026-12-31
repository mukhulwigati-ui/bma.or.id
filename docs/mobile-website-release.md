# Distribusi BMA Mobile melalui website

Halaman resmi: https://bma.or.id/download (domain kanonis www.bma.or.id).
Rilis website 0.12.8 (versionCode 43), package id.or.bma.mobile, minimum Android 8/API 26, target API 36.
APK: public/downloads/BMA-Mobile-0.12.8-43-Website.apk (7.825.028 byte).
SHA-256 file: b1ea022ed044a115303f369cb0c3e3c97fd0b660fddd9867bccc12d040b13ed2
SHA-256 sertifikat penandatangan website: e523d110507de9612fe73e1412fd7cff10e524df790a3a85b0fa6409a1443d2b

Pemilik harus menyimpan keystore rilis website dan kredensialnya secara aman di luar repository. Jangan memasukkan keystore, password, atau kredensial ke GitHub.
Gunakan kunci website yang sama untuk setiap versi berikutnya. Android tidak dapat memperbarui APK dengan sertifikat yang berbeda; jangan meminta pengguna menghapus aplikasi lama tanpa panduan pemindahan yang aman.

Untuk rilis berikutnya:
- Naikkan versionCode; pertahankan application ID dan tanda tangan yang sama.
- Gunakan nama file baru yang memuat versi dan build. Jangan menimpa URL ber-cache immutable.
- Verifikasi APK dengan apksigner verify --verbose --print-certs dan aapt dump badging; cocokkan sertifikat dengan nilai di atas.
- Perbarui metadata halaman unduh, header MIME/attachment, dan tes untuk nama, ukuran, dan SHA-256 terbaru.
- Uji instalasi/pembaruan dari versi website sebelumnya, buka aplikasi, login Mitra, callback, registrasi perangkat, dan notifikasi dengan akun uji yang diizinkan. Jangan membuat donasi riil.
- Setelah tes lulus, deploy melalui Cloudflare yang sama dan verifikasi file HTTP 200, MIME, byte, hash dan cache dari domain produksi.
