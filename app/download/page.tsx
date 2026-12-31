import type { Metadata } from 'next';
import Link from 'next/link';
import Image from 'next/image';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: 'Unduh BMA Mobile',
  description: 'Unduh aplikasi Android BMA Mobile melalui situs resmi Baitul Maal Al Muttaqin.',
  alternates: { canonical: '/download' },
};

const apk = {
  file: '/downloads/BMA-Mobile-0.12.8-43-Website.apk',
  version: '0.12.8',
  versionCode: 43,
  size: '7,8 MB (7.825.028 byte)',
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
          <span className="rounded-full bg-white px-3 py-2">Versi {apk.version} (build {apk.versionCode})</span>
          <span className="rounded-full bg-white px-3 py-2">{apk.size}</span>
          <span className="rounded-full bg-white px-3 py-2">Android 8.0+</span>
        </div>
        <a href={apk.file} download className="mt-5 flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#087b65] px-5 py-3 font-bold text-white shadow-sm hover:bg-[#05624f] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-600">
          Unduh APK Android
        </a>
        <p className="mt-3 text-xs text-slate-600">Gratis · Diunduh langsung melalui situs BMA · Usia 18+</p>
      </section>
      <section className="mt-6 px-1">
        <h2 className="text-lg font-bold">Cara memasang</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm leading-relaxed text-slate-700">
          <li>Ketuk tombol unduh di atas.</li>
          <li>Buka file APK setelah unduhan selesai. Jika diminta, izinkan pemasangan aplikasi dari browser atau pengelola file yang sedang digunakan, lalu nonaktifkan kembali izin tersebut setelah pemasangan. Tetap aktifkan Google Play Protect.</li>
          <li>APK website menggunakan tanda tangan rilis khusus. Jika versi lama memakai tanda tangan berbeda, Android tidak dapat memperbaruinya langsung. Jangan hapus aplikasi atau datanya; hubungi tim BMA terlebih dahulu.</li>
        </ol>
        <details className="mt-5 rounded-xl border border-stone-200 bg-white p-3 text-sm text-slate-600">
          <summary className="cursor-pointer font-semibold text-[#183e32]">Verifikasi file (SHA-256)</summary>
          <p className="mt-2">Cocokkan SHA-256 file unduhan dengan nilai berikut sebelum memasang. Jika berbeda, jangan instal.</p>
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
