import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', '/studio/', '/akun', '/donasi-saya', '/payment', '/pay-qris/', '/kuitansi', '/fundraiser/stats', '/donation/'],
    },
    sitemap: 'https://www.bma.or.id/sitemap.xml',
  };
}
