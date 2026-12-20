export type CategoryItem = { title: string; slug: string; category?: string };
export function normalizeCategory(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
export function matchesCategory(item: CategoryItem, category: string): boolean {
  const key = normalizeCategory(category);
  if (!key) return true;
  const categoryKey = normalizeCategory(item.category || '');
  const content = normalizeCategory(item.title + ' ' + item.slug);
  const aliases: Record<string, string[]> = {
    bencana: ['bencana', 'tanggap-darurat'],
    'sedekah-jumat': ['sedekah-jumat', 'sedekah-jum-at', 'jumat-berkah'],
    kifarat: ['kifarat', 'kafarat', 'kaffarat'],
    'bunga-bank': ['bunga-bank', 'dana-non-halal'],
  };
  return categoryKey === key || (Object.hasOwn(aliases,key) ? aliases[key] : [key]).some(term =>
    ('-' + categoryKey + '-' + content + '-').includes('-' + term + '-')
  );
}
