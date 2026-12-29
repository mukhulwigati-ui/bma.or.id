// URL-only host policy shared by campaign middleware and controlled payment
// entry points. No forwarded-host input, cookie domain change, or network call.
export const BMA_PAYMENT_ORIGIN='https://www.bma.or.id';
const BMA_APEX_ORIGIN='https://bma.or.id';

function exactOrigin(url:URL,origin:string) {
  return url.origin===origin && !url.username && !url.password;
}

// normalizedReferral must already be validated by existing referral policy.
// Keep every other query parameter and path on the same organisation's fixed
// canonical host. A POST (or any non-GET) is NEVER redirected.
export function canonicalCampaignNavigation(url:string,method:string,normalizedReferral:string) {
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
