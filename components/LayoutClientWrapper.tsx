'use client';
import React from 'react';
import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import BottomNav from '@/components/BottomNav';
import { isCampaignDetail } from '@/lib/public-navigation';

export default function LayoutClientWrapper({children}: {children: React.ReactNode}) {
  const pathname = usePathname() || '/';
  const studio = pathname.startsWith('/studio');
  const auth = pathname.startsWith('/auth/');
  if (pathname === '/login' || pathname === '/register') return <div className="bma-public min-h-screen">{children}</div>;
  if (studio) return <main className="flex-grow">{children}</main>;
  const hasNav = !auth && !isCampaignDetail(pathname);
  return (
    <div className="bma-public min-h-screen flex flex-col">
      <Header />
      <div className={`bma-public-content flex-grow ${hasNav ? 'bma-with-bottom-nav' : ''}`}>{children}</div>
      {hasNav && <BottomNav />}
    </div>
  );
}
