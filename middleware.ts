// middleware.ts
import { NextResponse, type NextRequest } from "next/server";
import { attachReferralCookie, cleanReferral, readReferral } from "./lib/referral";
import { canonicalCampaignNavigation, hasSupabaseSessionHint } from "./lib/payment-host";

// Keep ordinary referral handling unchanged before private-storage cutover.
// Stage-enabled GET campaign navigation moves to www before checkout so the
// host-only payment cookie and return URL use the same host and browser jar.
// Valid new referral wins, otherwise preserve the previously validated apex
// referral across this same-organisation host transition. The www request
// writes its own host-only referral cookie via ordinary middleware.
export function middleware(request: NextRequest) {
  if(process.env.BMA_PRIVATE_STORAGE_V1==='enabled'){
    const referral=cleanReferral(request.nextUrl.searchParams.get('ref'))||readReferral(request);
    const existingSessionHint=hasSupabaseSessionHint(request.headers.get('cookie')||'',process.env.NEXT_PUBLIC_SUPABASE_URL);
    const canonical=canonicalCampaignNavigation(request.url,request.method,referral,existingSessionHint);
    if(canonical)return NextResponse.redirect(canonical,{status:307,headers:{'Cache-Control':'private, no-store'}});
  }
  return attachReferralCookie(request, NextResponse.next({ request }));
}

export const config = {
  matcher: [
    "/campaign/:path*",
    {
      source: "/((?!api|_next/static|_next/image|.*\\..*).*)",
      has: [{ type: "query", key: "ref" }],
    },
  ],
};
