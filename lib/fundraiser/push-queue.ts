import { createHash } from "node:crypto";

const MINUTE = 60_000;
export const PUSH_WINDOW_MS = 24 * 60 * MINUTE;
export const PUSH_LEASE_MS = 2 * MINUTE;
export const hash = (value: string) => createHash("sha256").update(value).digest("hex");
export const pushJobId = (donationId: string) => "fundraiserPushJob." + hash(donationId);
export const pushDeliveryId = (donationId: string, deviceId: string) =>
  "pushDelivery." + hash(donationId + ":" + deviceId);

type JobState = "pending" | "sending" | "completed" | "skipped" | "expired";
export function deviceLinked(doc?: {automatic?: boolean; expiresAt?: string}, now = Date.now()) {
  return doc?.automatic === true || (!!doc?.expiresAt && Date.parse(doc.expiresAt) > now);
}

export function deliveryReport(states: unknown[]) {
  const accepted = states.filter(x => x === "sent").length;
  const invalid = states.filter(x => x === "skipped").length;
  return {state: accepted ? "completed" as const : "skipped" as const, accepted, invalid,
    unknown: states.length - accepted - invalid};
}

export type PushJob = {
  _id: string;
  _type: "fundraiserPushJob";
  _rev?: string;
  donationId: string;
  fundraiserId: string;
  userId: string;
  phone: string;
  waVersion: string;
  amount: number;
  creditedAt: string;
  state: JobState;
  attempts: number;
  nextAt: string;
  expiresAt: string;
  finishedAt?: string;
  accepted?: number; invalid?: number; unknown?: number;
};
type JobInput = Pick<PushJob, "donationId" | "fundraiserId" | "userId" | "phone" | "waVersion" | "amount" | "creditedAt">;
type JobPatch = Partial<Pick<PushJob, "state" | "attempts" | "nextAt" | "finishedAt" | "accepted" | "invalid" | "unknown">>;
export type PushResult = "completed" | "skipped" | "expired" | "retry" | "ignored";

export function buildPushJob(input: JobInput): PushJob {
  return {
    ...input,
    _id: pushJobId(input.donationId),
    _type: "fundraiserPushJob",
    state: "pending",
    attempts: 0,
    nextAt: input.creditedAt,
    expiresAt: new Date(Date.parse(input.creditedAt) + PUSH_WINDOW_MS).toISOString(),
  };
}

export function retryDelay(attempts: number) {
  return Math.min(15, 2 ** Math.min(Math.max(attempts - 1, 0), 4)) * MINUTE;
}

export type PushOwner = {_id: string; supabaseUserId?: string; status?: string; waRevoked?: boolean; waVersion?: string};
export function matchesPushOwner(job: PushJob, owners: PushOwner[]): boolean {
  const owner = owners[0];
  return owners.length === 1 && owner._id === job.fundraiserId &&
    owner.supabaseUserId === job.userId && owner.status === "active" &&
    !owner.waRevoked && (owner.waVersion || "") === job.waVersion;
}

// Migration can preserve the old fundraiser ID while changing the storage ID.
// Do not weaken the existing user, active status or WhatsApp-version checks.
export function matchesCanonicalPushOwner(job:PushJob,paymentFundraiserId:string|undefined,owners:(PushOwner & {bmaLegacyId?:string})[]) {
  if(owners.length!==1 || !paymentFundraiserId) return false;
  const owner=owners[0];
  const aliases=new Set([owner._id,owner.bmaLegacyId||owner._id]);
  return aliases.has(job.fundraiserId) && aliases.has(paymentFundraiserId) &&
    matchesPushOwner(job,[{...owner,_id:job.fundraiserId}]);
}

// Persist receipts individually so a failure on one phone does not resend a
// donation to the other phones that already received it.
export async function deliverDevices<T extends {_id: string}>(
  devices: T[],
  receipts: Set<string>,
  send: (device: T) => Promise<"sent" | "skipped">,
  saveReceipt: (device: T, state: "sent" | "skipped") => Promise<void>,
): Promise<void> {
  const results = await Promise.allSettled(
    devices.filter(device => !receipts.has(device._id)).map(async device => {
      const state = await send(device);
      await saveReceipt(device, state);
    }),
  );
  if (results.some(result => result.status === "rejected")) throw new Error("FCM delivery incomplete");
}

export interface PushJobStore {
  // Claim must use the previous revision; a revision conflict returns null.
  claim(job: PushJob, patch: JobPatch): Promise<PushJob | null>;
  finish(job: PushJob, patch: JobPatch): Promise<void>;
}

// A durable lease recovers interrupted requests. The payment/commission is
// already committed; job transitions never touch financial records.
export async function runPushJob(
  job: PushJob | undefined,
  store: PushJobStore,
  deliver: (claimed: PushJob) => Promise<"completed" | "skipped" | ReturnType<typeof deliveryReport>>,
  clock: () => number = Date.now,
): Promise<PushResult> {
  const now = clock();
  if (!job?._rev || !["pending", "sending"].includes(job.state) ||
      !(Date.parse(job.nextAt) <= now)) return "ignored";
  const claimed = await store.claim(job, {
    state: "sending",
    attempts: job.attempts + 1,
    nextAt: new Date(now + PUSH_LEASE_MS).toISOString(),
  });
  if (!claimed) return "ignored";
  const finish = (state: "completed" | "skipped" | "expired") =>
    store.finish(claimed, { state, finishedAt: new Date(clock()).toISOString() });
  if (!(Date.parse(claimed.expiresAt) > now)) {
    await finish("expired");
    return "expired";
  }
  let result: Awaited<ReturnType<typeof deliver>>;
  try {
    result = await deliver(claimed);
  } catch {
    const failedAt = clock();
    const next = failedAt + retryDelay(claimed.attempts);
    if (next >= Date.parse(claimed.expiresAt)) {
      await finish("expired");
      return "expired";
    }
    await store.finish(claimed, {
      state: "pending",
      nextAt: new Date(next).toISOString(),
    });
    return "retry";
  }
  if (typeof result !== "string") {
    await store.finish(claimed, {...result, finishedAt: new Date(clock()).toISOString()});
    return result.state;
  }
  await finish(result);
  return result;
}

