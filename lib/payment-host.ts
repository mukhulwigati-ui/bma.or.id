// URL-only host policy shared by campaign middleware and controlled payment
// entry points. No forwarded-host input, cookie domain change, or network call.
export const BMA_PAYMENT_ORIGIN='https://www.bma.or.id';
const BMA_APEX_ORIGIN='https://bma.or.id';

function exactOrigin(url:URL,origin:string) {
  return url.origin===origin && !url.username && !url.password;
}

// Presence of a cookie NAME only is a navigation hint, not an authenticated
// identity. Never read or transfer the token value to www. Match the pinned
// Supabase client's exact storage key and numeric SSR chunk names, not PKCE.
export function hasSupabaseSessionHint(cookieHeader:string,projectUrl?:string) {
  if(!projectUrl||!cookieHeader)return false;
  try {
    const host=new URL(projectUrl).hostname.split('.')[0];
    if(!/^[a-z0-9-]+$/.test(host))return false;
    const key='sb-'+host+'-auth-token';
    return cookieHeader.split(';').some(part=>{
      const equals=part.indexOf('=');
      if(equals<1)return false;
      const name=part.slice(0,equals).trim();
      return name===key||(name.startsWith(key+'.')&&/^\d+$/.test(name.slice(key.length+1)));
    });
  } catch {return false;}
}

// normalizedReferral must already be validated by existing referral policy.
// Keep every other query parameter and path on the same organisation's fixed
// canonical host. A POST (or any non-GET) is NEVER redirected.
export function canonicalCampaignNavigation(url:string,method:string,normalizedReferral:string,sessionHint=false) {
  if(method!=='GET')return null;
  try{
    const incoming=new URL(url);
    if(!exactOrigin(incoming,BMA_APEX_ORIGIN) ||
       !(incoming.pathname==='/campaign'||incoming.pathname.startsWith('/campaign/')))return null;
    const target=new URL(BMA_PAYMENT_ORIGIN);
    target.pathname=incoming.pathname;
    target.search=incoming.search;
    if(normalizedReferral)target.searchParams.set('ref',normalizedReferral);
    else target.searchParams.delete('ref');
    if(sessionHint){
      // Apex session cookies are not sent to www. Use the usual www login
      // flow (which reuses an existing verified www session) instead of
      // silently presenting a signed-in apex visitor as a guest.
      const login=new URL('/login',BMA_PAYMENT_ORIGIN);
      let relative=target.pathname+target.search;
      // authDestination accepts at most 1024 chars. Drop excess analytics
      // parameters rather than losing the validated referral and campaign.
      if(relative.length>1024){
        target.search='';
        if(normalizedReferral)target.searchParams.set('ref',normalizedReferral);
        relative=target.pathname+target.search;
      }
      login.searchParams.set('redirect',relative.length<=1024?relative:'/program');
      login.searchParams.set('reason','canonical-payment');
      return login.toString();
    }
    return target.toString();
  }catch{return null;}
}

// Checkout generates payment/thank-you URLs from this deployed site origin.
// Refuse a mismatched or malformed config rather than issue a cookie that
// cannot follow the redirect. In production phase2, both must be exact www.
export function isCanonicalPaymentRequest(url:string,configuredSite?:string) {
  try{
    const incoming=new URL(url),site=new URL(configuredSite||BMA_PAYMENT_ORIGIN);
    return exactOrigin(incoming,BMA_PAYMENT_ORIGIN) && exactOrigin(site,BMA_PAYMENT_ORIGIN) &&
      site.pathname==='/'&&!site.search&&!site.hash;
  }catch{return false;}
}
