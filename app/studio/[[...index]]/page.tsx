'use client';

import loadStudio from 'next/dynamic';

export const dynamic = 'force-dynamic';

// Both the Studio and its schema/config must stay out of the SSR bundle.
const StudioClient = loadStudio(() => import('./StudioClient'), {
  ssr: false,
});

export default function StudioPage() {
  return <StudioClient />;
}
