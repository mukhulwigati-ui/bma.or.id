type Program = {title:string; slug:string};

export function bannerLink(title: string | undefined, url: string | undefined, programs: Program[]) {
  const link = typeof url === 'string' ? url.trim() : '';
  if (/^\/(?![\/\\])/.test(link) || /^https?:\/\//i.test(link)) return link;
  const key = title?.trim().toLowerCase();
  if (!key) return '/program';
  const match = programs.find(p => p.title.toLowerCase().trim() === key || p.slug === key.replace(/\s+/g,'-'));
  if (match) return '/campaign/' + match.slug;
  if (key === 'zakat' && programs.some(p => p.slug === 'zakat-maal')) return '/campaign/zakat-maal';
  return '/program';
}
