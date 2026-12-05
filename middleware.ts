// middleware.ts
import { NextResponse, type NextRequest } from "next/server";
import { attachReferralCookie } from "./lib/referral";

// Ringan: tanpa fetch / auth Supabase. Hanya menulis cookie referral.
export function middleware(request: NextRequest) {
  return attachReferralCookie(request, NextResponse.next({ request }));
}

export const config = {
  matcher: [
    {
      source: "/((?!api|_next/static|_next/image|.*\\..*).*)",
      has: [{ type: "query", key: "ref" }],
    },
  ],
};
