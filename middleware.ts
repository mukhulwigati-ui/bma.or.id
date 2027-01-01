// middleware.ts
import { NextResponse, type NextRequest } from "next/server";
import { attachReferralCookie, cleanReferral } from "./lib/referral";

// Ringan: tanpa fetch / auth Supabase. Pertahankan atribusi referral pada URL berita lama.
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/\/$/, "");
  const news = /^\/news(?:\/([a-z0-9][a-z0-9-]{0,95}))?$/i.exec(path);
  if (news) {
    const ref = cleanReferral(request.nextUrl.searchParams.get("ref"));
    // For legacy apex links, preserve attribution on the canonical donation host.
    // Do not forward referral codes (possibly phone numbers), or any other query,
    // from the donation host to the editorial subdomain.
    const canonicalPath = news[1] ? `/news/${news[1].toLowerCase()}` : "/news";
    const requestHost = (request.headers.get("host") || request.nextUrl.hostname).split(":")[0].toLowerCase();
    const apexWithRef = requestHost === "bma.or.id" && !!ref;
    const target = new URL(apexWithRef ? canonicalPath : (news[1] ? canonicalPath : "/"),
      apexWithRef ? "https://www.bma.or.id" : "https://info.bma.or.id");
    if (apexWithRef) target.searchParams.set("ref", ref);
    const response = NextResponse.redirect(target, apexWithRef ? 307 : 308);
    response.headers.set("Referrer-Policy", "no-referrer");
    if (ref) response.headers.set("Cache-Control", "private, no-store");
    return attachReferralCookie(request, response);
  }
  return attachReferralCookie(request, NextResponse.next({ request }));
}

export const config = {
  matcher: [
    "/news",
    "/news/:slug",
    {
      source: "/((?!api|_next/static|_next/image|.*\\..*).*)",
      has: [{ type: "query", key: "ref" }],
    },
  ],
};
