export type Favorite = { slug: string; title: string };
const KEY = 'bma-favorites-v1';
export function readFavorites(): Favorite[] {
  try {
    const rows: unknown = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(rows) ? rows.filter((r): r is Favorite => !!r && typeof r.slug === 'string' && r.slug.length > 0 && r.slug.length <= 300 && typeof r.title === 'string').slice(0, 200) : [];
  } catch { return []; }
}
export function writeFavorites(rows: Favorite[]) {
  localStorage.setItem(KEY, JSON.stringify(rows.slice(0, 200)));
  window.dispatchEvent(new Event('bma-favorites-change'));
}
