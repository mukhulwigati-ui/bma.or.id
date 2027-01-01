'use client';
import { useState } from 'react';
import Link from 'next/link';
import { CalendarDays, Target, Calculator, ShieldCheck, HeartHandshake, Newspaper, Bookmark, Users } from 'lucide-react';

const services = [
  { href: '/istiqamah', label: 'Sedekah rutin', icon: CalendarDays },
  { href: '/kurban/target', label: 'Target kurban', icon: Target },
  { href: '/kalkulator', label: 'Hitung zakat', icon: Calculator },
  { href: '/amanah', label: 'Laporan dana', icon: ShieldCheck },
  { href: '/referral', label: 'Fundraiser', icon: HeartHandshake },
  { href: '/favorit', label: 'Favorit', icon: Bookmark },
  { href: '/relawan', label: 'Relawan', icon: Users },
  { href: 'https://info.bma.or.id/', label: 'Berita', icon: Newspaper },
];

export default function BmaServices() {
  const [expanded,setExpanded] = useState(false);
  return (
    <section className="bma-home-section px-4 py-4" aria-labelledby="layanan-bma">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="layanan-bma" className="bma-section-title font-bold text-[#183e32]">Layanan BMA</h2>
        <button className="py-1 text-[14px] font-semibold text-[#087b65]" aria-expanded={expanded} aria-controls="service-list"
          onClick={() => setExpanded(open=>!open)}>{expanded ? 'Ringkas' : 'Semua layanan'}</button>
      </div>
      <div id="service-list" data-expanded={expanded} className="grid grid-cols-4 gap-x-2 gap-y-3">
        {services.map(({href, label, icon: Icon}) => (
          <Link key={href} href={href} prefetch={false} className="bma-service-link flex flex-col items-center gap-2 text-center text-[#254b40]">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-[#edf6f0]">
              <Icon className="size-6" strokeWidth={1.8} aria-hidden="true" />
            </div>
            <span className="font-medium">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
