import type { Metadata } from 'next';
import Link from 'next/link';
import { Mail, ShieldCheck } from 'lucide-react';

const contact = 'arissuharyanto0@gmail.com';
const requestLink = 'mailto:' + contact + '?subject=' + encodeURIComponent('Permintaan penghapusan akun BMA Mobile');

export const metadata: Metadata = {
  title: 'Hapus akun BMA Mobile | Baitul Maal Al Muttaqin',
  description: 'Cara mengajukan penutupan akun BMA Mobile dan penghapusan data pribadi kepada admin BMA.',
  alternates: { canonical: '/hapus-akun' },
};

export default function HapusAkunPage() {
  return (
    <main className="mx-auto max-w-[480px] space-y-5 bg-white px-5 pb-8 pt-6 text-[#183e32]">
      <header>
        <ShieldCheck size={32} className="mb-2 text-[#087b65]" aria-hidden="true" />
        <h1 className="text-2xl font-bold">Hapus akun BMA Mobile</h1>
        <p className="mt-3 leading-relaxed text-slate-700">
          Baitul Maal Al Muttaqin menerima permintaan penutupan akun BMA dan penghapusan data pribadi yang terkait dengan akun tersebut. Anda dapat mengajukan permintaan tanpa harus masuk ke aplikasi.
        </p>
      </header>
      <section aria-labelledby="cara-pengajuan">
        <h2 id="cara-pengajuan" className="text-lg font-bold">Cara mengajukan permintaan</h2>
        <ol className="mt-3 list-decimal space-y-3 pl-5 leading-relaxed text-slate-700">
          <li>Gunakan alamat email yang terdaftar pada akun BMA dan kirim permintaan penghapusan akun ke admin BMA melalui email di bawah.</li>
          <li>Sebutkan bahwa Anda ingin menutup akun dan menghapus data pribadi terkait. Jangan kirim kata sandi, PIN, kode OTP, atau data rekening dalam email permintaan.</li>
          <li>Admin BMA akan memeriksa identitas pemilik akun dan menindaklanjuti permintaan. Permintaan yang telah terverifikasi diproses paling lambat 30 hari kalender setelah verifikasi; admin akan mengirim konfirmasi melalui email.</li>
        </ol>
        <a href={requestLink} className="mt-4 flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#087b65] px-3 py-3 text-center font-bold text-white hover:bg-[#05624f]">
          <Mail size={18} aria-hidden="true" /> Ajukan penghapusan akun
        </a>
        <p className="mt-2 break-all text-sm text-slate-700">Kontak admin: {contact}</p>
      </section>
      <section aria-labelledby="data-yang-dihapus">
        <h2 id="data-yang-dihapus" className="text-lg font-bold">Data yang dihapus dan disimpan</h2>
        <p className="mt-2 leading-relaxed text-slate-700">
          Setelah identitas terverifikasi, akun ditutup dan data pribadi terkait yang tidak lagi diperlukan untuk kewajiban hukum akan dihapus, termasuk data profil serta kaitan perangkat notifikasi akun. Catatan transaksi yang wajib disimpan berdasarkan hukum dipertahankan hanya selama diwajibkan oleh hukum.
        </p>
        <p className="mt-2 leading-relaxed text-slate-700">
          Penghapusan akun berbeda dari menghapus aplikasi di perangkat. Untuk mengetahui cara data ditangani, baca <Link href="/kebijakan-privasi" className="font-semibold text-[#076852] underline">Kebijakan Privasi BMA</Link>.
        </p>
      </section>
      <Link href="/bantuan" className="block min-h-11 rounded-xl border border-[#d8e9df] px-4 py-3 text-center font-semibold text-[#076852]">Kembali ke pusat bantuan</Link>
    </main>
  );
}
