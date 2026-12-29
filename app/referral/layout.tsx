import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getReviewAccess } from "@/lib/play-reviewer-session";
export default async function ReferralLayout({ children }: { children: ReactNode }) {
  if (await getReviewAccess() === "allowed") redirect("/reviewer-demo");
  return children;
}
