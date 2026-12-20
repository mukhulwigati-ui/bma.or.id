// Keep browser and callback navigation on BMA, even after URL normalization.
export function authDestination(raw: string | null | undefined, fallback='/akun') {
  if (!raw || raw.startsWith('//') || raw.length>1024 || !raw.startsWith('/') || /[\\\u0000-\u001f]/.test(raw)) return fallback;
  try {
    const url=new URL(raw,'https://bma.invalid');
    if (url.origin!=='https://bma.invalid' || url.pathname.startsWith('//') ||
        /^\/(login|register|auth|api)(\/|$)/i.test(url.pathname)) return fallback;
    return url.pathname+url.search+url.hash;
  } catch { return fallback; }
}
