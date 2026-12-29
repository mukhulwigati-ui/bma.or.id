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
  if(process.env.BMA_REVIEWER_PUSH_DEMO_ENABLED!=='enabled')return <ReviewerDemo />;
  return <div><a className="mx-auto my-3 block max-w-xl rounded-xl bg-emerald-800 p-3 text-center font-semibold text-white" href="/reviewer-demo/push-test">Uji notifikasi dan suara Android (khusus demo)</a><ReviewerDemo /></div>;
}
