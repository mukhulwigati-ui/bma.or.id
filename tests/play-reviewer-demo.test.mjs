import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isRestrictedReviewIdentity, mayReadReviewIdentity, mayViewReviewDemo } from "../lib/play-reviewer-identity.ts";
const config = {email:"reviewer@example.test",userId:"00000000-0000-4000-8000-000000000001"};
const user = {email:"reviewer@example.test",id:"00000000-0000-4000-8000-000000000001",email_confirmed_at:"2026-01-01T00:00:00Z"};
test("only exact verified reviewer with required immutable pin may view demo",()=>{
  assert.equal(mayViewReviewDemo(user,config),true);
  assert.equal(mayViewReviewDemo({...user,email:" REVIEWER@EXAMPLE.TEST "},config),true);
  for(const x of [null,{...user,email:"ordinary@example.test"},{...user,email_confirmed_at:null},{...user,email_confirmed_at:"invalid"},{...user,id:"other"}])
    assert.equal(mayViewReviewDemo(x,config),false);
  assert.equal(mayViewReviewDemo(user,{}),false);
  assert.equal(mayViewReviewDemo(user,{email:config.email}),false);
  assert.equal(mayReadReviewIdentity(user,{email:config.email}),true);
  assert.equal(mayReadReviewIdentity({...user,email_confirmed_at:null},{email:config.email}),false);
  assert.equal(mayReadReviewIdentity({...user,email:"other@example.test"},{email:config.email}),false);
  assert.equal(mayReadReviewIdentity({...user,id:"00000000-0000-4000-8000-000000000002"},config),false);
});
test("real fundraiser operations blocked by configured email or pinned id without requiring verification",()=>{
  assert.equal(isRestrictedReviewIdentity({...user,email_confirmed_at:null},config),true);
  assert.equal(isRestrictedReviewIdentity({...user,email:"changed@example.test"},config),true);
  assert.equal(isRestrictedReviewIdentity({...user,id:"different"},config),true);
  assert.equal(isRestrictedReviewIdentity({id:"other",email:"ordinary@example.test"},config),false);
  assert.equal(isRestrictedReviewIdentity(user,{}),false);
});
test("server auth gate, ordinary referral entry, and preview remain isolated",()=>{
  const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
  assert.match(read("lib/play-reviewer-session.ts"),/supabase\.auth\.getUser\(\)/);
  assert.doesNotMatch(read("lib/play-reviewer-session.ts"),/\.from\(|sanity\.|upsert\(|\.insert\(/);
  assert.match(read("app/reviewer-demo/page.tsx"),/access !== "allowed"\) notFound\(\)/);
  assert.match(read("app/referral/layout.tsx"),/getReviewAccess\(\).*"allowed"\) redirect\("\/reviewer-demo"\)/);
  assert.match(read("app/referral/layout.tsx"),/force-dynamic/);
  const identity=read("app/reviewer-demo/identity/route.ts");
  assert.match(identity,/getOwnReviewId\(\)/);
  assert.match(identity,/private, no-store/);
  assert.match(identity,/status:404/);
  const server=read("lib/fundraiser/server.ts");
  assert.match(server,/isRestrictedReviewIdentity\(user, reviewConfig\(\)\).*throw new ApiError\(403/);
  const preview=read("app/reviewer-demo/ReviewerDemo.tsx");
  assert.doesNotMatch(preview,/fetch\s*\(|createClient|\/api\/|sanity\.|localStorage|Notification\(/);
  assert.match(preview,/DEMO — Donasi simulasi Rp1\.000/);
});
