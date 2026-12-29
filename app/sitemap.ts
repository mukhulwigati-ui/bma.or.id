import 'server-only';
// app/sitemap.ts
import type { MetadataRoute } from 'next';
import { createClient } from '@sanity/client';

const SITE_NAME = 'Baitul Maal Al Muttaqin';
const SITE_DOMAIN = 'bma.or.id';
const BASE_URL = 'https://www.bma.or.id';

// ============================================================
// SANITY CONFIG
// ============================================================
const projectId =
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||
  'im4qx3kd';

const dataset =
  process.env.NEXT_PUBLIC_SANITY_DATASET ||
  'production';

if (!projectId) {
  throw new Error(
    'NEXT_PUBLIC_SANITY_PROJECT_ID belum disetel di environment variables.'
  );
}

const sanityClient = createClient({
  // Published content only; never attach the private Viewer credential.
  token: undefined,
  projectId,
  dataset,
  apiVersion: '2026-08-01',
  useCdn: false,
  perspective: 'published',
});

// ============================================================
// TYPES
// ============================================================
interface ProgramSitemapItem {
  slug: string;
  _updatedAt?: string;
}

interface NewsSitemapItem {
  slug: string;
  publishedAt?: string;
  _updatedAt?: string;
}

interface SitemapSanityData {
  programs?: ProgramSitemapItem[];
  news?: NewsSitemapItem[];
}

// ============================================================
// HELPER
// ============================================================
function safeDate(
  value?: string
): Date | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = new Date(value);

  return Number.isNaN(
    parsed.getTime()
  )
    ? undefined
    : parsed;
}

// ============================================================
// SITEMAP
// ============================================================
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {

  // ==========================================================
  // STATIC ROUTES
  // ==========================================================
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL + '/campaign/mendesak', changeFrequency: 'daily' },
    { url: BASE_URL + '/campaign/unggulan', changeFrequency: 'daily' },
    { url: BASE_URL + '/campaign/pilihan', changeFrequency: 'daily' },
    { url: BASE_URL + '/relawan', changeFrequency: 'monthly' },
    { url: BASE_URL + '/amanah', changeFrequency: 'weekly' },
    { url: BASE_URL + '/kalkulator', changeFrequency: 'monthly' },
    {
      url: BASE_URL,
      changeFrequency: 'daily',
      priority: 1,
    },

    {
      url: `${BASE_URL}/program`,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${BASE_URL}/news`,
      changeFrequency: 'daily',
      priority: 0.8,
    },

    {
      url: `${BASE_URL}/tentang-kami`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },

    {
      url: `${BASE_URL}/kontak`,
      changeFrequency: 'monthly',
      priority: 0.8,
    },

    {
      url: `${BASE_URL}/faq`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },

    {
      url: `${BASE_URL}/bantuan`,
      changeFrequency: 'monthly',
      priority: 0.7,
    },

    {
      url: `${BASE_URL}/peta-situs`,
      changeFrequency: 'weekly',
      priority: 0.6,
    },

    {
      url: `${BASE_URL}/kebijakan-privasi`,
      changeFrequency: 'yearly',
      priority: 0.4,
    },

    {
      url: `${BASE_URL}/hapus-akun`,
      changeFrequency: 'yearly',
      priority: 0.4,
    },

    {
      url: `${BASE_URL}/syarat-ketentuan`,
      changeFrequency: 'yearly',
      priority: 0.4,
    },

    {
      url: `${BASE_URL}/refund-policy`,
      changeFrequency: 'yearly',
      priority: 0.4,
    },
  ];

  let campaignRoutes: MetadataRoute.Sitemap =
    [];

  let newsRoutes: MetadataRoute.Sitemap =
    [];

  try {
    // ========================================================
    // SANITY QUERY
    // ========================================================
    const query = `{
      "programs":
        *[
          _type == "program" && coalesce(active,true) != false &&
          defined(slug.current)
        ]
        | order(_updatedAt desc) {
          "slug": slug.current,
          _updatedAt
        },

      "news":
        *[
          _type == "news" &&
          defined(slug.current)
        ]
        | order(
          coalesce(
            publishedAt,
            _updatedAt
          ) desc
        ) {
          "slug": slug.current,
          publishedAt,
          _updatedAt
        }
    }`;

    const data =
      await sanityClient.fetch<SitemapSanityData>(
        query
      );

    // ========================================================
    // CAMPAIGN ROUTES
    // ========================================================
    if (
      Array.isArray(
        data?.programs
      )
    ) {
      campaignRoutes =
        data.programs
          .filter(
            (program) =>
              Boolean(
                program?.slug
              )
          )
          .map(
            (
              program
            ): MetadataRoute.Sitemap[number] => ({
              url:
                `${BASE_URL}/campaign/${encodeURIComponent(program.slug)}`,

              lastModified:
                safeDate(
                  program._updatedAt
                ),

              changeFrequency:
                'daily',

              priority: 0.9,
            })
          );
    }

    // ========================================================
    // NEWS ROUTES
    // ========================================================
    if (
      Array.isArray(
        data?.news
      )
    ) {
      newsRoutes =
        data.news
          .filter(
            (article) =>
              Boolean(
                article?.slug
              )
          )
          .map(
            (
              article
            ): MetadataRoute.Sitemap[number] => ({
              url:
                `${BASE_URL}/news/${encodeURIComponent(article.slug)}`,

              lastModified:
                safeDate(
                  article._updatedAt ||
                    article.publishedAt
                ),

              changeFrequency:
                'weekly',

              priority: 0.7,
            })
          );
    }
  } catch (error) {
    console.error(
      `Gagal mengambil data sitemap ${SITE_NAME} (${SITE_DOMAIN}) dari Sanity:`,
      error
    );
  }

  // ==========================================================
  // FINAL SITEMAP
  // ==========================================================
  return Array.from(new Map([
    ...staticRoutes,
    ...campaignRoutes,
    ...newsRoutes,
  ].map((entry) => [entry.url, entry])).values());
}