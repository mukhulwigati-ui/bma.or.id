import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPushJob, pushJobId, pushDeliveryId, retryDelay, runPushJob,
  matchesPushOwner, deliverDevices, PUSH_LEASE_MS, PUSH_WINDOW_MS,
} from "../lib/fundraiser/push-queue.ts";

const start = Date.parse("2026-12-23T10:00:00Z");
const input = {
  donationId: "test-donation", fundraiserId: "test-fundraiser",
  userId: "test-user", phone: "6281234567890", waVersion: "v1",
  amount: 10000, creditedAt: new Date(start).toISOString(),
};

function fixture() {
  let now = start;
  let version = 0;
  let job = { ...buildPushJob(input), _rev: "0" };
  const store = {
    async claim(previous, patch) {
      if (previous._rev !== job._rev) return null;
      job = { ...job, ...patch, _rev: String(++version) };
      return { ...job };
    },
    async finish(previous, patch) {
      assert.equal(previous._rev, job._rev, "must hold the current lease");
      job = { ...job, ...patch, _rev: String(++version) };
    },
  };
  return {
    get job() { return { ...job }; },
    advance(ms) { now += ms; },
    clock: () => now,
    store,
  };
}

test("deterministic job ID, delivery ID and bounded retry window", () => {
  const job = buildPushJob(input);
  assert.equal(job._id, pushJobId(input.donationId));
  assert.equal(job.state, "pending");
  assert.equal(Date.parse(job.expiresAt) - start, PUSH_WINDOW_MS);
  assert.equal(pushDeliveryId(input.donationId, "a"), pushDeliveryId(input.donationId, "a"));
  assert.notEqual(pushDeliveryId(input.donationId, "a"), pushDeliveryId(input.donationId, "b"));
  assert.deepEqual([1, 2, 3, 4, 5, 100].map(retryDelay), [1, 2, 4, 8, 15, 15].map(n => n * 60000));
});

test("temporary FCM failure retries when due, then stops after completion", async () => {
  const f = fixture();
  let sends = 0;
  const send = async () => {
    sends++;
    if (sends === 1) throw new Error("temporary failure");
    return "completed";
  };
  assert.equal(await runPushJob(f.job, f.store, send, f.clock), "retry");
  assert.equal(f.job.state, "pending");
  assert.equal(Date.parse(f.job.nextAt), start + 60000);
  assert.equal(await runPushJob(f.job, f.store, send, f.clock), "ignored");
  f.advance(60000);
  assert.equal(await runPushJob(f.job, f.store, send, f.clock), "completed");
  assert.equal(await runPushJob(f.job, f.store, send, f.clock), "ignored");
  assert.equal(sends, 2);
  assert.equal(f.job.attempts, 2);
});

test("concurrent webhook and cron cannot claim the same job revision", async () => {
  const f = fixture();
  let sends = 0;
  const snapshot = f.job;
  const send = async () => { sends++; return "completed"; };
  const results = await Promise.all([
    runPushJob(snapshot, f.store, send, f.clock),
    runPushJob(snapshot, f.store, send, f.clock),
  ]);
  assert.deepEqual(results.sort(), ["completed", "ignored"]);
  assert.equal(sends, 1);
});

test("interrupted worker resumes only after its lease expires", async () => {
  const f = fixture();
  await f.store.claim(f.job, { state: "sending", attempts: 1, nextAt: new Date(start + PUSH_LEASE_MS).toISOString() });
  const send = async () => "completed";
  assert.equal(await runPushJob(f.job, f.store, send, f.clock), "ignored");
  f.advance(PUSH_LEASE_MS);
  assert.equal(await runPushJob(f.job, f.store, send, f.clock), "completed");
  assert.equal(f.job.attempts, 2);
});

test("expired event is not delivered, even when never processed", async () => {
  const f = fixture();
  f.advance(PUSH_WINDOW_MS);
  const send = async () => assert.fail("old notification must not be sent");
  assert.equal(await runPushJob(f.job, f.store, send, f.clock), "expired");
  assert.equal(f.job.state, "expired");
});

test("skipped event does not retry or deliver later", async () => {
  const f = fixture();
  assert.equal(await runPushJob(f.job, f.store, async () => "skipped", f.clock), "skipped");
  f.advance(600000);
  assert.equal(await runPushJob(f.job, f.store, async () => assert.fail("no resend"), f.clock), "ignored");
});

test("retry validates owner, unique phone ownership and verification version", () => {
  const job = buildPushJob(input);
  const owner = {_id: input.fundraiserId, supabaseUserId: input.userId, status: "active", waVersion: "v1"};
  assert.equal(matchesPushOwner(job, [owner]), true);
  for (const owners of [[], [owner, owner], [{...owner, waRevoked: true}],
    [{...owner, status: "inactive"}], [{...owner, waVersion: "v2"}],
    [{...owner, _id: "different"}], [{...owner, supabaseUserId: "different"}]]) {
    assert.equal(matchesPushOwner(job, owners), false);
  }
});

test("partial delivery retries only failed device; rejected token is terminal", async () => {
  const devices = [{_id: "first"}, {_id: "temporary"}, {_id: "unregistered"}];
  const recorded = new Map();
  const calls = [];
  let fail = true;
  const send = async device => {
    calls.push(device._id);
    if (device._id === "temporary" && fail) throw new Error("503");
    return device._id === "unregistered" ? "skipped" : "sent";
  };
  const save = async (device, state) => { recorded.set(device._id, state); };
  await assert.rejects(deliverDevices(devices, new Set(recorded.keys()), send, save));
  assert.equal(recorded.get("first"), "sent");
  assert.equal(recorded.get("unregistered"), "skipped");
  fail = false;
  await deliverDevices(devices, new Set(recorded.keys()), send, save);
  assert.equal(recorded.get("temporary"), "sent");
  assert.deepEqual(calls, ["first", "temporary", "unregistered", "temporary"]);
});

import { deviceLinked, deliveryReport } from "../lib/fundraiser/push-queue.ts";
import { isAuthorized } from "../lib/cron/auth.ts";

test("automatic links do not require expiry and temporary links do", () => {
  assert.equal(deviceLinked({automatic:true}, start), true);
  assert.equal(deviceLinked({expiresAt:input.creditedAt}, start), false);
  assert.equal(deviceLinked({expiresAt:input.creditedAt}, start-1), true);
  assert.equal(deviceLinked(undefined), false);
});

test("only header credentials grant cron access", () => {
  const request = headers => new Request("https://example.org/?secret=test", {headers});
  assert.equal(isAuthorized(request({}), "test"), false);
  assert.equal(isAuthorized(request({Authorization:"Bearer test"}), "test"), true);
  assert.equal(isAuthorized(request({"x-cron-secret":"test"}), "test"), true);
  assert.equal(isAuthorized(request({Authorization:"Bearer nope"}), "test"), false);
  assert.equal(isAuthorized(request({}), ""), false);
});

test("no accepted receipt cannot mark delivery completed", async () => {
  const f = fixture();
  assert.equal(await runPushJob(f.job,f.store,async()=>deliveryReport(["skipped","skipped"]),f.clock),"skipped");
  assert.equal(f.job.invalid,2);
  assert.equal(f.job.accepted,0);
  assert.equal(deliveryReport([undefined]).unknown,1);
});

test("mixed device receipts keep both counts on the job", async () => {
  const f = fixture();
  assert.equal(await runPushJob(f.job,f.store,async()=>deliveryReport(["sent","skipped"]),f.clock),"completed");
  assert.equal(f.job.accepted,1);
  assert.equal(f.job.invalid,1);
});
