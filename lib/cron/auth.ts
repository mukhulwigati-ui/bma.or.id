import { timingSafeEqual } from "node:crypto";

export function isAuthorized(request: Request, secret = process.env.CRON_SECRET?.trim()) {
  if (!secret) return false;
  const expected = Buffer.from(secret);
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  return [bearer, request.headers.get("x-cron-secret")].some(value => {
    const received = Buffer.from(value?.trim() || "");
    return received.length === expected.length && timingSafeEqual(received, expected);
  });
}
