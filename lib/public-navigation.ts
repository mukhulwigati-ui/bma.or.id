// Shared route classification: directory pages retain the public shell.
const programDirectories = new Set(['/campaign/mendesak', '/campaign/unggulan', '/campaign/pilihan']);

export function isProgramDirectory(pathname: string): boolean {
  return pathname === '/program' || pathname === '/campaign' || programDirectories.has(pathname);
}
export function isCampaignDetail(pathname: string): boolean {
  return pathname.startsWith('/campaign/') && !programDirectories.has(pathname);
}
