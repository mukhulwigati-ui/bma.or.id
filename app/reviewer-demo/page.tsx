import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getReviewAccess } from "@/lib/play-reviewer-session";
import ReviewerDemo from "./ReviewerDemo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Simulasi Mitra BMA", robots: { index: false, follow: false } };

export default async function ReviewerDemoPage() {
  const access = await getReviewAccess();
  if (access === "anonymous") redirect("/login?redirect=%2Freviewer-demo");
  if (access !== "allowed") notFound();
  return <ReviewerDemo />;
}
