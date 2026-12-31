// next.config.ts

import type { NextConfig } from "next";
import withPWA from "@ducanh2912/next-pwa";

// ============================================================================
// NEXT.JS CONFIGURATION - BMA
// ============================================================================

const nextConfig: NextConfig = {
  // ==========================================================================
  // IMAGE OPTIMIZATION
  // ==========================================================================

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.sanity.io",
        port: "",
        pathname: "/images/**",
      },
      {
        protocol: "https",
        hostname: "*.googleusercontent.com",
        port: "",
        pathname: "/**",
      },
    ],
  },

  // ==========================================================================
  // TURBOPACK
  // ==========================================================================

  turbopack: {},

  // ==========================================================================
  // HTML LIMITED BOTS
  // ==========================================================================
  //
  // Next.js secara default dapat melakukan streaming metadata.
  //
  // Browser biasa:
  //   HTML dapat dikirim lebih dahulu, metadata menyusul.
  //
  // Social crawler:
  //   kita ingin Next.js MENUNGGU generateMetadata()
  //   sebelum HTML dikirim.
  //
  // Ini penting untuk:
  // - WhatsApp
  // - Facebook
  // - Meta crawler
  // - Messenger
  // - Twitter / X
  // - Telegram
  // - LinkedIn
  // - Slack
  // - Discord
  //
  // Meta memakai beberapa User-Agent berbeda, antara lain:
  // facebookexternalhit
  // Facebot
  // Meta-ExternalAgent
  // Meta-ExternalFetcher
  //
  // Jangan hapus konfigurasi ini karena sangat penting
  // untuk Open Graph halaman News dan Campaign.
  // ==========================================================================

  htmlLimitedBots:
    /facebookexternalhit|Facebot|Meta-ExternalAgent|Meta-ExternalFetcher|WhatsApp|WhatsApp\/|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot/i,

  // ==========================================================================
  // SECURITY HEADERS
  // ==========================================================================

  async headers() {
    return [
      {
        source: "/:path*",

        headers: [
          {
            key: "Content-Security-Policy",

            value: `
              default-src 'self';

              script-src
                'self'
                'unsafe-inline'
                'unsafe-eval'
                https://*.sanity.io;

              style-src
                'self'
                'unsafe-inline';

              font-src
                'self'
                data:
                https://design-system-static.sanity.io;

              img-src
                'self'
                data:
                blob:
                https://cdn.sanity.io
                https://*.googleusercontent.com
                https://*.gstatic.com
                https://*.sanity.io;

              frame-src 'self';

              connect-src
                'self'
                https://hpzirilbnkrzcsryzdqn.supabase.co
                https://vnneqinjvfxqkukvcyzm.supabase.co
                https://*.sanity.io
                wss://*.sanity.io;
            `
              .replace(/\s{2,}/g, " ")
              .trim(),
          },
        ],
      },
      {
        source: "/download",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
      {
        source: "/downloads/BMA-Mobile-0.12.8-43-Website.apk",
        headers: [
          { key: "Content-Type", value: "application/vnd.android.package-archive" },
          { key: "Content-Disposition", value: 'attachment; filename="BMA-Mobile-0.12.8-43-Website.apk"' },
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
};

// ============================================================================
// PWA
// ============================================================================

export default withPWA({
  dest: "public",

  cacheOnFrontEndNav: true,

  aggressiveFrontEndNavCaching: true,

  reloadOnOnline: true,

  disable:
    process.env.NODE_ENV === "development",
})(nextConfig);