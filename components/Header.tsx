'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Search } from 'lucide-react';
import { isCampaignDetail } from '@/lib/public-navigation';
import NotificationDropdown from './NotificationDropdown';

export default function Header() {
  const [searchQuery, setSearchQuery] = useState('');

  const router = useRouter();
  const pathname = usePathname();

  // ============================================================
  // SEMBUNYIKAN HEADER DI HALAMAN DETAIL CAMPAIGN
  // ============================================================
  if (isCampaignDetail(pathname || '')) {
    return null;
  }

  // ============================================================
  // SEARCH
  // ============================================================
  const handleSearchSubmit = (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    const query = searchQuery.trim();

    if (!query || query.length > 120) return;

    router.push(
      `/search?q=${encodeURIComponent(query)}`
    );
  };

  return (
    <header className="bma-header sticky top-0 z-50 w-full border-b border-stone-200 bg-white text-stone-900 shadow-sm">
      
      {/* ========================================================
          HEADER CONTAINER
      ======================================================== */}
      <div className="bma-header-inner mx-auto flex h-16 w-full bma-shell-width items-center gap-3 px-4">

        {/* ======================================================
            LOGO BMA
        ====================================================== */}
        <Link
          href="/"
          aria-label="Beranda Baitul Maal Al Muttaqin"
          className="bma-header-logo flex shrink-0 items-center"
        >
          <div className="relative flex h-9 items-center overflow-hidden">
            <img
              src="/images/logo-bma.png"
              alt="Baitul Maal Al Muttaqin"
              className="h-full w-auto object-contain"
            />
          </div>
        </Link>

        {/* ======================================================
            SEARCH BAR
        ====================================================== */}
        <form
          role="search"
          onSubmit={handleSearchSubmit}
          className="min-w-0 flex-1"
        >
          <div className="relative flex w-full items-center">

            <Search
              className="
                pointer-events-none
                absolute
                left-3.5
                h-4
                w-4
                text-stone-500
                stroke-[2]
              "
            />

            <input
              type="search"
              maxLength={120}
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) =>
                setSearchQuery(e.target.value)
              }
              placeholder="Cari program..."
              aria-label="Cari program"
              className="
                w-full
                rounded-lg
                border
                border-stone-200
                bg-[#f3f6f4]
                py-2.5
                pl-9
                pr-4
                text-sm
                font-medium
                text-stone-900
                outline-none
                transition-all
                placeholder:text-stone-400

                focus:border-stone-300
                focus:bg-white
                focus:ring-2
                focus:ring-stone-100
              "
            />

          </div>
        </form>

        {/* ======================================================
            NOTIFICATION
            NotificationDropdown mengatur gaya tombol dan ikon sendiri
        ====================================================== */}
        <div
          className="
            flex
            h-10
            w-10
            shrink-0
            items-center
            justify-center




          "
        >
          <NotificationDropdown />
        </div>

      </div>
    </header>
  );
}