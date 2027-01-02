// components/Hero.tsx
'use client';

import React, {
  useEffect,
  useMemo,
  useState,
} from 'react';

import Link from 'next/link';
import { bannerLink } from '@/lib/banner-link';
import { responsiveBmaImage } from '@/lib/public-image.mjs';

import {
  X,
  UserPlus,
  ShieldCheck,
  Loader2,
  ImageOff,
} from 'lucide-react';

import {
  createBrowserClient,
} from '@supabase/ssr';

// ============================================================
// IDENTITAS BMA
// ============================================================

const SITE_NAME =
  'Baitul Maal Al Muttaqin';

const SITE_DOMAIN =
  'www.bma.or.id';

// ============================================================
// HERO TYPE
// ============================================================

export interface HeroBanner {
  _id: string;
  title?: string;
  imageUrl: string;
  linkUrl?: string;
}

// ============================================================
// PROPS
// ============================================================

interface HeroProps {
  initialBanners?: HeroBanner[];
  programs?: {title:string;slug:string}[];
}

// ============================================================
// VALIDATE BANNERS
// ============================================================

function getValidBanners(
  value: unknown
): HeroBanner[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (
      item
    ): item is HeroBanner =>
      Boolean(
        item &&
          typeof item === 'object' &&
          '_id' in item &&
          'imageUrl' in item &&
          typeof item._id === 'string' &&
          item._id.trim() &&
          typeof item.imageUrl === 'string' &&
          item.imageUrl.trim()
      )
  );
}

// ============================================================
// HERO
// ============================================================

export default function Hero({
  initialBanners = [],
  programs = [],
}: HeroProps) {
  // ==========================================================
  // INITIAL DATA
  //
  // Kalau homepage sudah membawa banner dari server,
  // banner langsung digunakan tanpa menunggu API client.
  // ==========================================================

  const validInitialBanners =
    useMemo(
      () =>
        getValidBanners(
          initialBanners
        ),
      [initialBanners]
    );

  // ==========================================================
  // STATE
  // ==========================================================

  const [
    banners,
    setBanners,
  ] = useState<HeroBanner[]>(
    validInitialBanners
  );

  const [
    loadingBanner,
    setLoadingBanner,
  ] = useState(
    validInitialBanners.length === 0
  );

  const [
    bannerError,
    setBannerError,
  ] = useState('');

  const [
    currentIndex,
    setCurrentIndex,
  ] = useState(0);

  const start = React.useRef<{x:number;y:number} | null>(null);
  const swiped = React.useRef(false);
  const [paused,setPaused] = useState(false);
  const [
    isExpanded,
    setIsExpanded,
  ] = useState(false);

  const [
    showAuthModal,
    setShowAuthModal,
  ] = useState(false);

  // ==========================================================
  // SUPABASE
  // ==========================================================

  const supabase =
    useMemo(
      () =>
        createBrowserClient(
          process.env
            .NEXT_PUBLIC_SUPABASE_URL!,
          process.env
            .NEXT_PUBLIC_SUPABASE_ANON_KEY!
        ),
      []
    );

  // ==========================================================
  // CATEGORY
  // ==========================================================

  const allCategories = [
    {
      name: 'Zakat',
      icon:
        '/images/optimized/zakat-192-v1.webp',
      href:
        '/campaign/zakat-maal',
      glowing: true,
    },

    {
      name: 'Infaq',
      icon:
        '/images/optimized/infaq-192-v1.webp',
      href:
        '/campaign/infaq-syiar-dakwah',
      glowing: false,
    },

    {
      name:
        'Sedekah Subuh',
      icon:
        '/images/optimized/sedekah-subuh-192-v1.webp',
      href:
        '/campaign/sedekah-subuh',
      glowing: false,
    },

    {
      name: 'Bencana',
      icon:
        '/images/optimized/bencana-192-v1.webp',
      href:
        '/program?cat=bencana',
      glowing: false,
    },

    {
      name: 'Fidyah',
      icon:
        '/images/optimized/fidyah-192-v1.webp',
      href:
        '/campaign/bayar-fidyah-untuk-dhuafa-pelosok',
      glowing: true,
    },

    {
      name: 'Wakaf',
      icon:
        '/images/optimized/wakaf-192-v1.webp',
      href:
        '/campaign/wakaf',
      glowing: false,
    },

    {
      name: 'ORTA',
      icon:
        '/images/optimized/orta-192-v1.webp',
      href:
        '/campaign/jadi-orang-tua-asuh-selamatkan-masa-depan-ribuan-yatim',
      glowing: false,
    },

    {
      name:
        'Sedekah Jumat',
      icon:
        '/images/optimized/sedekah-jumat-192-v1.webp',
      href:
        '/program?cat=sedekah-jumat',
      glowing: false,
    },

    {
      name: 'Kifarat',
      icon:
        '/images/optimized/kifarat-192-v1.webp',
      href:
        '/program?cat=kifarat',
      glowing: false,
    },

    {
      name:
        'Donasi Dari Bunga Bank',
      icon:
        '/images/optimized/bunga-192-v1.webp',
      href:
        '/program?cat=bunga-bank',
      glowing: false,
    },

    {
      name:
        'Gabung Member',
      icon:
        '/images/optimized/fundraiser-192-v1.webp',
      href: '#',
      isAuthBtn: true,
      glowing: false,
    },
  ];

  const displayedCategories =
    isExpanded
      ? allCategories
      : allCategories.slice(
          0,
          7
        );

  // ==========================================================
  // BACKGROUND REFRESH HERO
  //
  // PERUBAHAN PENTING:
  //
  // 1. initialBanners langsung tampil.
  // 2. Kalau initialBanners tersedia, TIDAK menampilkan spinner.
  // 3. API tetap dipanggil di background agar banner terbaru
  //    dari Sanity tetap masuk.
  // 4. Jika API gagal, banner awal tetap dipertahankan.
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    async function refreshHeroBanners() {
      const hasInitial =
        validInitialBanners.length >
        0;

      try {
        // Hanya tampilkan loader jika memang
        // tidak ada banner dari server.
        if (!hasInitial) {
          setLoadingBanner(true);
        }

        setBannerError('');

        const response =
          await fetch(
            '/api/hero-banners',
            {
              method: 'GET',

              cache:
                'no-store',

              headers: {
                Accept:
                  'application/json',
              },
            }
          );

        if (!response.ok) {
          throw new Error(
            'Gagal mengambil banner.'
          );
        }

        const json =
          await response.json();

        if (cancelled) {
          return;
        }

        const valid =
          getValidBanners(
            json?.data
          );

        // Jangan hapus banner lama hanya
        // karena API mengembalikan array kosong.
        if (valid.length > 0) {
          setBanners(valid);

          setCurrentIndex(
            (previous) =>
              previous <
              valid.length
                ? previous
                : 0
          );
        } else if (
          !hasInitial
        ) {
          setBanners([]);

          setBannerError(
            'Belum ada banner aktif dari Sanity.'
          );
        }
      } catch (error) {
        console.error(
          '❌ Hero BMA refresh error:',
          error
        );

        if (
          !cancelled &&
          !hasInitial
        ) {
          setBannerError(
            error instanceof Error
              ? error.message
              : 'Gagal terhubung ke Sanity.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingBanner(
            false
          );
        }
      }
    }

    refreshHeroBanners();

    return () => {
      cancelled = true;
    };
  }, [validInitialBanners]);

  // ==========================================================
  // RESET INDEX
  // ==========================================================

  useEffect(() => {
    if (
      banners.length === 0
    ) {
      setCurrentIndex(0);
      return;
    }

    if (
      currentIndex >=
      banners.length
    ) {
      setCurrentIndex(0);
    }
  }, [
    banners.length,
    currentIndex,
  ]);

  // ==========================================================
  // AUTO SLIDER
  // ==========================================================

  useEffect(() => {
    if (
      paused || banners.length <= 1 ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer =
      window.setInterval(
        () => {
          if (document.hidden) return;
          setCurrentIndex(
            (previous) =>
              (previous + 1) %
              banners.length
          );
        },
        4000
      );

    return () => {
      window.clearInterval(
        timer
      );
    };
  }, [banners.length, paused]);

  // ==========================================================
  // GOOGLE LOGIN
  // ==========================================================

  const handleGoogleLogin =
    async () => {
      try {
        const { error } =
          await supabase.auth
            .signInWithOAuth({
              provider:
                'google',

              options: {
                redirectTo:
                  `${window.location.origin}/auth/callback`,
              },
            });

        if (error) {
          throw error;
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Terjadi kesalahan.';

        alert(
          'Gagal masuk dengan Google: ' +
            message
        );
      }
    };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <div
      className="
        w-full
        bma-shell-width
        bma-hero
        mx-auto
        bg-white
        border
        border-gray-200
        shadow-sm
        overflow-hidden
        p-4
        space-y-4
      "
    >
      {/* ======================================================
          HERO SLIDER
      ====================================================== */}

      <div>
        <div
          role="region" aria-label="Banner program"
          onFocus={() => setPaused(true)}
          onTouchStart={event => {
            swiped.current = false;
            const touch = event.touches[0];
            start.current = event.touches.length === 1 ? {x:touch.clientX,y:touch.clientY} : null;
          }}
          onTouchCancel={() => { start.current = null; }}
          onTouchEnd={event => {
            const from = start.current;
            start.current = null;
            if (!from || banners.length < 2) return;
            const touch = event.changedTouches[0];
            const dx = touch.clientX - from.x;
            if (Math.abs(dx) < 42 || Math.abs(dx) <= Math.abs(touch.clientY - from.y)) return;
            swiped.current = true;
            setPaused(true);
            setCurrentIndex(i => (i + (dx < 0 ? 1 : -1) + banners.length) % banners.length);
          }}
          onClickCapture={event => {
            if (swiped.current && event.detail) event.preventDefault();
            swiped.current = false;
          }}
          className="
            relative touch-[pan-y_pinch-zoom]
            w-full
            aspect-[16/9]
            rounded-lg
            overflow-hidden
            border
            border-gray-200
            bg-[#e5e5e5]
          "
        >
          {/* ================================================
              LOADING

              Hanya muncul apabila server benar-benar
              tidak memberikan initial banner.
          ================================================= */}

          {loadingBanner &&
            banners.length ===
              0 && (
              <div
                className="
                  absolute
                  inset-0
                  z-30
                  flex
                  flex-col
                  items-center
                  justify-center
                  bg-[#e5e5e5]
                "
              >
                <Loader2
                  className="
                    h-6
                    w-6
                    animate-spin
                    text-[#555555]
                  "
                />

                <span
                  className="
                    mt-3
                    text-[9px]
                    font-bold
                    uppercase
                    tracking-[0.15em]
                    text-[#666666]
                  "
                >
                  Memuat banner BMA
                </span>
              </div>
            )}

          {/* ================================================
              EMPTY / ERROR
          ================================================= */}

          {!loadingBanner &&
            banners.length ===
              0 && (
              <div
                className="
                  absolute
                  inset-0
                  flex
                  flex-col
                  items-center
                  justify-center
                  bg-[#e5e5e5]
                  px-6
                  text-center
                "
              >
                <ImageOff
                  className="
                    h-7
                    w-7
                    text-[#777777]
                  "
                />

                <p
                  className="
                    mt-3
                    text-[11px]
                    font-bold
                    text-[#444444]
                  "
                >
                  Banner belum tersedia
                </p>

                <p
                  className="
                    mt-1
                    text-[9px]
                    leading-relaxed
                    text-[#777777]
                  "
                >
                  {bannerError ||
                    'Tidak ada banner aktif.'}
                </p>
              </div>
            )}

          {/* ================================================
              BANNERS

              PENTING:
              imageUrl langsung menuju Sanity CDN.
              Tidak lagi melalui /api/sanity-image.
          ================================================= */}

          {banners.map(
            (
              banner,
              index
            ) => {
              const active =
                index ===
                currentIndex;

              const isFirst =
                index === 0;

              return (
                <div
                  key={
                    banner._id
                  }
                  className={`
                    absolute
                    inset-0
                    transition-opacity
                    duration-700
                    ${
                      active
                        ? 'z-10 opacity-100'
                        : 'z-0 opacity-0 pointer-events-none'
                    }
                  `}
                >
                  <Link
                    tabIndex={active ? 0 : -1}
                    aria-hidden={!active}
                    href={bannerLink(banner.title,banner.linkUrl,programs)}
                    prefetch={false}
                    className="
                      relative
                      block
                      h-full
                      w-full
                    "
                  >
                    <img
                      {...responsiveBmaImage(
                        banner.imageUrl,
                        [320, 480, 640, 768, 960, 1200],
                        '(max-width: 480px) calc(100vw - 32px), 448px',
                        768
                      )}
                      alt={banner.title || 'Banner BMA'}
                      className="absolute inset-0 h-full w-full object-cover object-center"
                      loading={isFirst ? 'eager' : 'lazy'}
                      fetchPriority={isFirst ? 'high' : 'low'}
                      decoding="async"
                    />
                  </Link>
                </div>
              );
            }
          )}
        </div>

        {/* ==================================================
            DOT SLIDER
        ================================================== */}

        {!loadingBanner &&
          banners.length > 1 && (
            <div
              className="
                mt-3
                flex
                items-center
                justify-center
                gap-1.5
              "
            >
              {banners.map(
                (
                  banner,
                  index
                ) => (
                  <button
                    key={
                      banner._id
                    }
                    type="button"
                    aria-pressed={currentIndex === index}
                    onClick={() => {setPaused(true);setCurrentIndex(index);}}
                    aria-label={`Banner ${
                      index + 1
                    }`}
                    className={`
                      h-2 rounded-full relative before:absolute before:-inset-y-2 before:-inset-x-1
                      transition-all
                      duration-300
                      ${
                        index ===
                        currentIndex
                          ? 'w-8 bg-[#087b65]'
                          : 'w-2 bg-[#cccccc] hover:bg-[#999999]'
                      }
                    `}
                  />
                )
              )}
            </div>
          )}
      </div>

      {/* ======================================================
          CATEGORY
      ====================================================== */}

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#d8e9e0] bg-[#f4faf6] px-3 py-3">
        <Link href="/donasi-saya" className="flex items-center gap-2 text-[14px] font-semibold text-[#184c3c]">
          <ShieldCheck size={20} aria-hidden="true"/> Donasi saya
        </Link>
        <Link href="/program" className="rounded-full bg-[#087b65] px-4 py-2 text-[14px] font-semibold text-white">Donasi sekarang</Link>
      </div>
      <div className="bma-kinds">
        <h3
          className="
            mb-4
            text-sm
            font-extrabold
            tracking-tight
            text-[#333333]
            sm:text-base
          "
        >
          Pilih jenis kebaikan
        </h3>

        <div
          className="
            grid
            grid-cols-4
            gap-x-2
            gap-y-4
            text-center
          "
        >
          {displayedCategories.map(
            (
              cat,
              index
            ) => {
              if (
                cat.isAuthBtn
              ) {
                return (
                  <button
                    key={
                      index
                    }
                    type="button"
                    onClick={() =>
                      setShowAuthModal(
                        true
                      )
                    }
                    className="
                      group
                      flex
                      cursor-pointer
                      flex-col
                      items-center
                      focus:outline-none
                    "
                  >
                    <div
                      className="
                        relative
                        flex
                        h-14
                        w-14
                        items-center
                        justify-center
                        overflow-hidden
                        rounded-xl
                        border
                        border-gray-200
                        bg-[#f3f3f3]
                        shadow-sm
                        transition-transform
                        group-hover:scale-105
                        group-active:scale-95
                        sm:h-16
                        sm:w-16
                      "
                    >
                      <img
                        src={
                          cat.icon
                        }
                        alt={
                          cat.name
                        }
                        width={64}
                        height={64}
                        loading="lazy"
                        decoding="async"
                        className="
                          h-full
                          w-full
                          object-cover
                        "
                      />
                    </div>

                    <span
                      className="
                        mt-2
                        text-[11px]
                        font-medium
                        leading-tight
                        tracking-tight
                        text-[#555555]
                        group-hover:text-[#333333]
                        sm:text-xs
                      "
                    >
                      {cat.name}
                    </span>
                  </button>
                );
              }

              return (
                <Link
                  key={index}
                  href={
                    cat.href
                  }
                  className="
                    group
                    flex
                    flex-col
                    items-center
                  "
                >
                  <div
                    className="
                      relative
                      flex
                      h-14
                      w-14
                      items-center
                      justify-center
                      overflow-hidden
                      rounded-xl
                      border
                      border-gray-200
                      bg-[#f3f3f3]
                      shadow-sm
                      transition-transform
                      group-hover:scale-105
                      group-active:scale-95
                      sm:h-16
                      sm:w-16
                    "
                  >
                    <img
                      src={
                        cat.icon
                      }
                      alt=""
                      width={64}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      className="
                        h-full
                        w-full
                        object-cover
                      "
                    />
                  </div>

                  <span
                    className="
                      mt-2
                      text-[11px]
                      font-medium
                      leading-tight
                      tracking-tight
                      text-[#555555]
                      group-hover:text-[#333333]
                      sm:text-xs
                    "
                  >
                    {cat.name}
                  </span>
                </Link>
              );
            }
          )}

          {/* LAINNYA */}

          {!isExpanded && (
            <button
              type="button"
              onClick={() =>
                setIsExpanded(
                  true
                )
              }
              className="
                group
                flex
                cursor-pointer
                flex-col
                items-center
                focus:outline-none
              "
            >
              <div
                className="
                  flex
                  h-14
                  w-14
                  items-center
                  justify-center
                  rounded-full
                  border
                  border-gray-200
                  bg-[#f3f3f3]
                  shadow-sm
                  transition-transform
                  group-hover:scale-105
                  sm:h-16
                  sm:w-16
                "
              >
                <svg
                  className="
                    h-6
                    w-6
                    text-[#555555]
                  "
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={
                      2.5
                    }
                    d="M4 6h16M4 12h16M4 18h16"
                  />
                </svg>
              </div>

              <span
                className="
                  mt-2
                  text-[11px]
                  font-bold
                  text-[#555555]
                  sm:text-xs
                "
              >
                Lainnya
              </span>
            </button>
          )}

          {/* TUTUP */}

          {isExpanded && (
            <button
              type="button"
              onClick={() =>
                setIsExpanded(
                  false
                )
              }
              className="
                group
                flex
                cursor-pointer
                flex-col
                items-center
                focus:outline-none
              "
            >
              <div
                className="
                  flex
                  h-14
                  w-14
                  items-center
                  justify-center
                  rounded-full
                  border
                  border-gray-200
                  bg-[#f3f3f3]
                  shadow-sm
                  sm:h-16
                  sm:w-16
                "
              >
                <X
                  className="
                    h-6
                    w-6
                    text-[#555555]
                  "
                />
              </div>

              <span
                className="
                  mt-2
                  text-[11px]
                  font-bold
                  text-[#555555]
                  sm:text-xs
                "
              >
                Tutup
              </span>
            </button>
          )}
        </div>
      </div>

      {/* ======================================================
          MEMBER MODAL
      ====================================================== */}

      {showAuthModal && (
        <div
          className="
            fixed
            inset-0
            z-[100]
            flex
            items-center
            justify-center
            bg-black/55
            p-4
            backdrop-blur-xs
          "
        >
          <div
            className="
              relative
              w-full
              max-w-sm
              space-y-5
              border
              border-gray-200
              bg-white
              p-6
              text-left
              shadow-2xl
            "
          >
            <button
              type="button"
              onClick={() =>
                setShowAuthModal(
                  false
                )
              }
              aria-label="Tutup"
              className="
                absolute
                right-3.5
                top-3.5
                cursor-pointer
                bg-[#eeeeee]
                p-1.5
                text-gray-500
                transition
                hover:bg-[#dddddd]
                hover:text-gray-700
              "
            >
              <X className="h-4 w-4" />
            </button>

            <div
              className="
                space-y-2
                pt-1
                text-center
              "
            >
              <div
                className="
                  mx-auto
                  flex
                  h-12
                  w-12
                  items-center
                  justify-center
                  border
                  border-gray-200
                  bg-[#eeeeee]
                  text-[#444444]
                "
              >
                <UserPlus className="h-6 w-6" />
              </div>

              <h4
                className="
                  text-base
                  font-extrabold
                  tracking-tight
                  text-[#333333]
                  sm:text-lg
                "
              >
                Gabung Member BMA
              </h4>

              <p
                className="
                  text-xs
                  leading-relaxed
                  text-[#666666]
                "
              >
                Nikmati kemudahan berdonasi,
                catat riwayat amal, dan pantau
                program kebaikan melalui akun{' '}
                {SITE_DOMAIN}.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              <button
                type="button"
                onClick={
                  handleGoogleLogin
                }
                className="
                  flex
                  w-full
                  cursor-pointer
                  items-center
                  justify-center
                  gap-3
                  border
                  border-gray-300
                  bg-white
                  px-4
                  py-3
                  text-xs
                  font-bold
                  text-[#444444]
                  shadow-xs
                  transition
                  hover:bg-[#f5f5f5]
                  sm:text-sm
                "
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                >
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                  />

                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.19v3.15C3.17 21.3 7.28 24 12 24z"
                  />

                  <path
                    fill="#FBBC05"
                    d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.19C.43 8.12 0 9.87 0 12s.43 3.88 1.19 5.42l4.09-3.15z"
                  />

                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.28 0 3.17 2.7 1.19 6.58l4.09 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                  />
                </svg>

                <span>
                  Masuk / Daftar dengan Google
                </span>
              </button>

              <div
                className="
                  flex
                  items-center
                  justify-center
                  gap-2
                  pt-1
                  text-[10px]
                  text-gray-400
                "
              >
                <ShieldCheck
                  className="
                    h-3.5
                    w-3.5
                    text-[#555555]
                  "
                />

                <span>
                  Autentikasi aman &amp; terverifikasi otomatis
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}