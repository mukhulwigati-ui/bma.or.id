import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';

export const dynamic = 'force-dynamic';
const downloadUrl = 'https://www.bma.or.id/download';
const shareImage = 'https://www.bma.or.id/images/og-bma-mobile-v1.jpg';
const shareTitle = 'Unduh Aplikasi BMA Mobile';
const shareDescription = 'Unduh BMA Mobile gratis untuk HP Android dari situs resmi BMA. Ikuti petunjuk pemasangan yang mudah.';
const shareAlt = 'Unduh aplikasi BMA Mobile gratis untuk Android';

export const metadata: Metadata = {
  title: shareTitle,
  description: shareDescription,
  alternates: { canonical: '/download' },
  openGraph: {
    type: 'website',
    locale: 'id_ID',
    siteName: 'Baitul Maal Al Muttaqin',
    url: downloadUrl,
    title: shareTitle,
    description: shareDescription,
    images: [{ url: shareImage, secureUrl: shareImage, width: 1200, height: 630, type: 'image/jpeg', alt: shareAlt }],
  },
  twitter: {
    card: 'summary_large_image',
    title: shareTitle,
    description: shareDescription,
    images: [{ url: shareImage, width: 1200, height: 630, alt: shareAlt }],
  },
  // Also override the root layout's compatibility tags for social crawlers.
  other: { 'og:image': shareImage, 'og:image:secure_url': shareImage },
};

const apk = {
  file: '/downloads/BMA-Mobile-0.12.8-43-Website.apk',
  version: '0.12.8',
  versionCode: 43,
  size: '7,8 MB',
  sha256: 'b1ea022ed044a115303f369cb0c3e3c97fd0b660fddd9867bccc12d040b13ed2',
};

export default function DownloadPage() {
  return (
    <main className="mx-auto max-w-lg px-4 pb-8 pt-5 text-[#183e32]">
      <section className="rounded-3xl border border-emerald-100 bg-gradient-to-b from-[#e8f8f2] to-white p-6 text-center shadow-sm">
        <Image src="/images/logo-bma.png" width={104} height={104} alt="Baitul Maal Al Muttaqin" className="mx-auto mb-4 rounded-2xl bg-white object-contain p-2" />
        <p className="text-xs font-bold uppercase tracking-widest text-[#087b65]">Aplikasi Android resmi</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">BMA Mobile</h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">Akses layanan BMA, informasi donasi, dan fitur pendukung ibadah dari ponsel Android Anda.</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2 text-xs font-semibold text-[#076852]">
          <span className="rounded-full bg-white px-3 py-2">Versi {apk.version}</span>
          <span className="rounded-full bg-white px-3 py-2">{apk.size}</span>
          <span className="rounded-full bg-white px-3 py-2">Android 8 ke atas</span>
        </div>
        <a href={apk.file} download className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#087b65] px-5 py-3 font-bold text-white shadow-sm hover:bg-[#05624f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600">
          Unduh BMA Mobile
        </a>
        <p className="mt-3 text-xs text-slate-600">Gratis · Untuk HP Android · Usia 18 tahun ke atas</p>
      </section>
      <section className="mt-6 px-1">
        <h2 className="text-lg font-bold">Cara memasang</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-slate-700">
          <li><strong>Unduh aplikasi.</strong> Tekan tombol Unduh BMA Mobile di atas menggunakan HP Android.</li>
          <li><strong>Buka hasil unduhan.</strong> Setelah selesai, ketuk nama file BMA Mobile di notifikasi atau folder Unduhan.</li>
          <li><strong>Pasang aplikasi.</strong> Tekan Pasang. Jika HP meminta izin, buka Setelan dan pilih Izinkan dari sumber ini (nama menu bisa berbeda). Berikan izin hanya untuk file dari situs resmi BMA. Matikan kembali izin tersebut setelah aplikasi terpasang.</li>
          <li><strong>Buka BMA Mobile.</strong> Setelah pemasangan selesai, tekan Buka atau cari ikon BMA Mobile di layar HP.</li>
        </ol>
        <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-sm leading-relaxed text-slate-700">
          <p className="font-bold text-[#183e32]">Tidak bisa memasang aplikasi?</p>
          <p className="mt-1">Jika BMA sudah terpasang sebelumnya, jangan hapus aplikasi atau datanya. Jika muncul peringatan keamanan, jangan abaikan peringatan atau matikan Google Play Protect.</p>
          <Link href="/bantuan#hubungi" className="mt-2 inline-flex min-h-11 items-center font-semibold text-[#087b65] underline">Hubungi tim BMA</Link>
        </div>
        <details className="mt-5 rounded-xl border border-stone-200 bg-white p-3 text-sm text-slate-600">
          <summary className="cursor-pointer font-semibold text-[#183e32]">Informasi teknis (opsional)</summary>
          <p className="mt-2">Versi {apk.version}, build {apk.versionCode}. Ukuran tepat: 7.825.028 byte. APK website menggunakan tanda tangan rilis khusus; aplikasi lama dengan tanda tangan berbeda tidak dapat diperbarui langsung.</p>
          <p className="mt-2">Kode pemeriksaan file (SHA-256): cocokkan dengan file unduhan bila Anda ingin memeriksa keasliannya. Jika berbeda, jangan pasang.</p>
          <p className="mt-2 break-all font-mono text-xs">{apk.sha256}</p>
        </details>
        <div className="mt-5 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
          <Link href="/bantuan" className="font-semibold text-[#087b65] underline">Bantuan</Link>
          <Link href="/kebijakan-privasi" className="font-semibold text-[#087b65] underline">Privasi</Link>
        </div>
      </section>
    </main>
  );
}
