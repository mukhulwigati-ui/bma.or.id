// components/BottomNav.tsx

'use client';

import type React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

import {
  HeartHandshake,
  Home,
  Bell,
  LayoutGrid,
  User,

} from 'lucide-react';

import { isCampaignDetail, isProgramDirectory } from '@/lib/public-navigation';


// ============================================================
// TYPES
// ============================================================

interface NavItem {
  label: string;
  href: string;

  icon: React.ComponentType<{
    className?: string;
    strokeWidth?: number;
  }>;

}

// ============================================================
// COMPONENT
// ============================================================

export default function BottomNav() {
  const pathname = usePathname();
  const isLoginPage = pathname === '/login';
  if (
    !pathname ||
    isCampaignDetail(pathname) ||
    pathname.startsWith('/studio') ||
    pathname.startsWith('/auth/')
  ) {
    return null;
  }

  // ==========================================================
  // NAVIGATION ITEMS
  // ==========================================================

  const navItems: NavItem[] = [
    {
      label: 'Beranda',
      href: '/',
      icon: Home,
    },
    {
      label: 'Program',
      href: '/program',
      icon: LayoutGrid,
    },
    {
      label: 'Donasi Saya',
      href: '/donasi-saya',
      icon: HeartHandshake,
    },
    {
      label: 'Notifikasi',
      href: '/notifikasi',
      icon: Bell,
    },
    {
      label: 'Akun',
      href: '/akun',
      icon: User,
    },
  ];

  // ==========================================================
  const checkIsActive = (
    href: string
  ) => {
    // Home
    if (href === '/') {
      return pathname === '/';
    }

    if (href === '/program') return isProgramDirectory(pathname);

    // Akun juga dianggap aktif ketika berada di halaman login
    if (
      href === '/akun' &&
      isLoginPage
    ) {
      return true;
    }

    return (
      pathname === href ||
      pathname.startsWith(`${href}/`)
    );
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <>
      {/* ======================================================
          BOTTOM NAVIGATION
      ====================================================== */}

      <div
        className="
          pointer-events-none
          fixed
          bottom-0
          left-0
          right-0
          z-50
          flex
          justify-center
        "
      >
        <nav
          aria-label="Navigasi bawah"
          className="
            pointer-events-auto
            flex
            w-full
            bma-bottom-nav
            items-center
            border-x
            border-t
            border-[#d6ddd9]
            bg-white
            px-1
            py-1
            shadow-[0_-4px_14px_rgba(0,0,0,0.06)]
          "
        >
          {navItems.map(
            (
              item,
              index
            ) => {
              const Icon =
                item.icon;

              const isActive =
                checkIsActive(
                  item.href
                );

              return (
                <Link
                  key={`${item.href}-${index}`}
                  href={item.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`
                    flex
                    min-w-0
                    flex-1
                    flex-col
                    items-center
                    justify-center
                    py-1
                    transition-colors
                    duration-200

                    ${
                      isActive
                        ? 'text-[#073f2e]'
                        : 'text-[#6f8196] hover:text-[#073f2e]'
                    }
                  `}
                >
                  {/* ===========================================
                      ICON
                  ============================================ */}

                  <div
                    className="
                      relative
                      flex
                      h-6
                      items-center
                      justify-center
                    "
                  >
                    <Icon
                      className="
                        h-[21px]
                        w-[21px]
                      "
                      strokeWidth={
                        isActive
                          ? 2.4
                          : 1.8
                      }
                    />

                  </div>

                  {/* ===========================================
                      LABEL
                  ============================================ */}

                  <span
                    className={`
                      bma-nav-label
                      mt-0.5
                      max-w-full
                      truncate
                      text-[11px]
                      leading-tight
                      tracking-tight

                      ${
                        isActive
                          ? 'font-semibold'
                          : 'font-normal'
                      }
                    `}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            }
          )}
        </nav>
      </div>
    </>
  );
}
