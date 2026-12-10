import Link from 'next/link';
export const metadata = { title: 'Komunitas dan Relawan BMA', description: 'Berpartisipasi dalam gerakan kebaikan BMA melalui relawan, sedekah rutin dan fundraiser.', alternates: { canonical: '/relawan' } };
const activities = [
  { title: 'BMA Adzan & Jadwal Sholat', description: 'Lihat jadwal lima waktu dan dengarkan suara adzan.', href: '/jadwal-sholat', action: 'Lihat jadwal sholat' },
  { title: 'Relawan BMA', description: 'Tanyakan kebutuhan relawan dan proses pendaftaran kepada tim BMA.', href: 'https://wa.me/6281325182875?text=Assalamualaikum%2C%20saya%20ingin%20mengetahui%20proses%20pendaftaran%20relawan%20BMA.', action: 'Hubungi tim relawan' },
  { title: 'BMA Istiqamah', description: 'Susun target sedekah rutin di perangkat Anda tanpa pendebitan otomatis.', href: '/istiqamah', action: 'Atur target sedekah' },
  { title: 'Fundraiser BMA', description: 'Bagikan program melalui referral dan pantau hasil melalui akun Anda.', href: '/referral', action: 'Buka fundraiser' },
  { title: 'Program donasi', description: 'Temukan program kebaikan yang dapat Anda dukung.', href: '/program', action: 'Lihat program' },
];
export default function Relawan() {
  return <main className="bma-service-screen mx-auto max-w-md p-4 pb-28 space-y-5">
    <header className="rounded-2xl bg-emerald-950 p-5 text-white"><h1 className="text-2xl font-bold">BMA Community</h1><p className="mt-2 text-sm">Gerakan kebaikan bersama Baitul Maal Al Muttaqin.</p></header>
    {activities.map(item => <section key={item.href} className="rounded-xl border p-4 space-y-2"><h2 className="font-bold text-emerald-900">{item.title}</h2><p className="text-sm">{item.description}</p>{item.href.startsWith('https://') ? <a className="inline-block rounded-lg bg-emerald-900 px-4 py-2 text-white" href={item.href} target="_blank" rel="noopener noreferrer">{item.action}</a> : <Link className="inline-block rounded-lg bg-emerald-900 px-4 py-2 text-white" href={item.href}>{item.action}</Link>}</section>)}
    <p className="text-sm">Pengajuan minat bukan konfirmasi penerimaan relawan. Jangan mengirim dokumen identitas atau informasi sensitif sebelum diminta melalui prosedur resmi.</p><Link href="/kontak" className="underline">Kontak resmi BMA</Link>
  </main>;
}
