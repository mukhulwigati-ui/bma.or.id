'use client';
import React from 'react';
import { usePathname } from 'next/navigation';
import Header from '@/components/Header';
import BottomNav from '@/components/BottomNav';
export default function LayoutClientWrapper({children}: {children: React.ReactNode}) {
 const pathname = usePathname();
 const studio = pathname?.startsWith('/studio');
 const auth = pathname?.startsWith('/auth/');
 if (studio) return <main className="flex-grow">{children}</main>;
 return <div className="bma-public min-h-screen flex flex-col"><Header/><main className="bma-public-content flex-grow">{children}</main>{!auth && <BottomNav/>}</div>;
}
