'use client';

import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { ArrowLeft, Search } from 'lucide-react';
import { isCampaignDetail } from '@/lib/public-navigation';
import NotificationDropdown from './NotificationDropdown';

function SearchBox({initial = ''}: {initial?: string}) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  return (
    <form role="search" className="relative min-w-0 flex-1" onSubmit={event => {
      event.preventDefault();
      const q = value.trim();
      router.replace(q ? '/search?q=' + encodeURIComponent(q) : '/search');
    }}>
      <input type="search" aria-label="Cari program atau berita" autoFocus maxLength={120}
        placeholder="Cari program atau berita" enterKeyHint="search" value={value}
        onChange={event => setValue(event.target.value)}
        className="w-full rounded-full bg-[#f1f5f3] py-2 pl-4 pr-12 text-stone-900" />
      <button aria-label="Cari" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-[#087b65]">
        <Search size={19} />
      </button>
    </form>
  );
}

function SearchField() {
  const q = (useSearchParams().get('q') || '').slice(0,120);
  return <SearchBox key={q} initial={q} />;
}

const pageTitles: Record<string,string> = {
  '/bantuan': 'Pusat Bantuan',
  '/tentang-kami': 'Tentang Kami',
  '/payment': 'Pembayaran',
  '/thank-you': 'Status donasi',
  '/kontak': 'Kontak',
  '/kebijakan-privasi': 'Kebijakan Privasi',
  '/syarat-ketentuan': 'Syarat dan Ketentuan',
  '/refund-policy': 'Pengembalian Dana',
};

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  if (isCampaignDetail(pathname || '')) return null;
  const title = pageTitles[pathname || ''];
  return (
    <header className="bma-header sticky top-0 z-50 border-b border-stone-100 bg-white">
      <div className="bma-header-inner flex h-[59px] items-center gap-3 px-4">
        {title ? <>
          <button aria-label="Kembali" className="grid size-11 place-items-center text-[#144b3d]"
            onClick={() => window.history.length > 1 ? router.back() : router.replace('/')}>
            <ArrowLeft size={22} />
          </button>
          <span className="flex-1 font-bold text-[#183e32]">{title}</span>
          <Link href="/" aria-label="Beranda BMA"><img src="/images/optimized/logo-bma-400-v1.webp" width={400} height={110} decoding="async" alt="BMA" className="h-7 w-auto max-w-20 object-contain" /></Link>
        </> : pathname === '/search' ? <>
          <button aria-label="Kembali" className="grid size-11 place-items-center text-[#144b3d]"
            onClick={() => window.history.length > 1 ? router.back() : router.replace('/')}>
            <ArrowLeft size={22} />
          </button>
          <Suspense fallback={<div className="h-10 flex-1 rounded-full bg-stone-100" />}><SearchField /></Suspense>
        </> : <>
          <Link href="/" aria-label="Beranda Baitul Maal Al Muttaqin" className="bma-header-logo shrink-0">
            <img src="/images/optimized/logo-bma-400-v1.webp" width={400} height={110} decoding="async" alt="Baitul Maal Al Muttaqin" className="h-8 w-auto object-contain" />
          </Link>
          <Link href="/search" aria-label="Cari program atau berita"
            className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-[#f1f5f3] px-3 text-[14px] text-[#546861]">
            <Search size={17} className="shrink-0" />
            <span className="truncate">Cari program atau berita</span>
          </Link>
          <div className="grid size-10 shrink-0 place-items-center"><NotificationDropdown /></div>
        </>}
      </div>
    </header>
  );
}
