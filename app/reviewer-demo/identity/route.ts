import { getOwnReviewId } from "@/lib/play-reviewer-session";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function GET() {
  const id = await getOwnReviewId();
  const headers = {"Cache-Control":"private, no-store", "Vary":"Cookie", "X-Robots-Tag":"noindex, nofollow"};
  return id ? Response.json({ id }, { headers }) : new Response(null, { status:404, headers });
}
