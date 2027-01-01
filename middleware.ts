// middleware.ts
import { NextResponse, type NextRequest } from "next/server";
import { attachReferralCookie } from "./lib/referral";

// Ringan: tanpa fetch / auth Supabase. Pertahankan atribusi referral pada URL berita lama.
export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname.replace(/\/$/, "");
  const news = /^\/news(?:\/([a-z0-9][a-z0-9-]{0,95}))?$/i.exec(path);
  if (news) {
    const target = new URL(news[1] ? `/news/${news[1].toLowerCase()}` : "/", "https://info.bma.or.id");
    target.search = request.nextUrl.search;
    return attachReferralCookie(request, NextResponse.redirect(target, 308));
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
