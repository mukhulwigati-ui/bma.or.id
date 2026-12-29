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

test("actual route/session entry points run against isolated mocked auth and deny real Mitra access", async()=>{
  const ts = (await import("typescript")).default;
  const identity = await import("../lib/play-reviewer-identity.ts");
  const compatibility=await import("../lib/sanity-storage-compat.ts");
  function moduleFrom(path, mocks) {
    const src=fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
    const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
    const compiled={exports:{}};
    new Function("require","module","exports",js)(key=>{
      assert.ok(Object.hasOwn(mocks,key),"Unexpected dependency: "+key);return mocks[key];
    },compiled,compiled.exports);
    return compiled.exports;
  }
  const settings={
    BMA_PLAY_REVIEWER_EMAIL:config.email,
    BMA_PLAY_REVIEWER_USER_ID:config.userId,
    NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY:"test-only",
    SANITY_API_WRITE_TOKEN:"test-only",
  };
  const before=Object.fromEntries(Object.keys(settings).map(k=>[k,process.env[k]]));
  Object.assign(process.env,settings);
  let current=user, profiles=0, sanityOps=0;
  const fakeClient={
    auth:{getUser:async()=>({data:{user:current},error:current?null:new Error("not signed in")})},
    from:()=>{profiles++;throw Error("Unexpected profile access")}
  };
  const ssr={createServerClient:()=>fakeClient};
  const headers={cookies:async()=>({getAll:()=>[],set:()=>{throw Error("Unexpected cookie mutation")}})};
  try{
    const session=moduleFrom("lib/play-reviewer-session.ts",{"@supabase/ssr":ssr,"next/headers":headers,"./play-reviewer-identity":identity});
    const route=moduleFrom("app/reviewer-demo/identity/route.ts",{"@/lib/play-reviewer-session":session});
    const navigation={redirect:path=>{throw Error("redirect:"+path)},notFound:()=>{throw Error("notFound")}};
    const layout=moduleFrom("app/referral/layout.tsx",{"next/navigation":navigation,"@/lib/play-reviewer-session":session});
    const renderer={jsx:(type,props)=>({type,props})};
    const page=moduleFrom("app/reviewer-demo/page.tsx",{"react/jsx-runtime":renderer,"next/navigation":navigation,"@/lib/play-reviewer-session":session,"./ReviewerDemo":()=>null});
    const actual=moduleFrom("lib/fundraiser/server.ts",{
      "next/server":{NextResponse:{}},
      "next/headers":headers,
      "@/lib/play-reviewer-identity":identity,
      "@supabase/ssr":ssr,
      "@sanity/client":{createClient:()=>({fetch:()=>{sanityOps++;throw Error("Unexpected Sanity access")}})},
      "./core":{},
      "../referral":{},
      "../sanity-storage-compat":compatibility,
    });
    assert.equal(await session.getReviewAccess(),"allowed");
    assert.equal((await route.GET()).headers.get("cache-control"),"private, no-store");
    assert.deepEqual(await (await route.GET()).json(),{id:config.userId});
    await assert.rejects(layout.default({children:"ordinary"}),/redirect:\/reviewer-demo/);
    assert.ok(await page.default());
    await assert.rejects(actual.getAccount(),e=>e.status===403);
    current={...user,email:"changed@example.test"};
    assert.equal(await session.getReviewAccess(),"denied");
    assert.equal((await route.GET()).status,404);
    await assert.rejects(actual.getSessionUser(),e=>e.status===403);
    await assert.rejects(page.default(),/notFound/);
    assert.equal(await layout.default({children:"ordinary"}),"ordinary");
    current={...user,id:"00000000-0000-4000-8000-000000000002",email:"ordinary@example.test"};
    assert.equal(await session.getReviewAccess(),"denied");
    assert.equal((await route.GET()).status,404);
    assert.equal((await actual.getSessionUser()).user.id,current.id);
    current=null;
    assert.equal(await session.getReviewAccess(),"anonymous");
    await assert.rejects(page.default(),/redirect:\/login/);
    assert.equal((await route.GET()).status,404);
    current=user;
    delete process.env.BMA_PLAY_REVIEWER_USER_ID;
    assert.equal(await session.getReviewAccess(),"denied");
    assert.deepEqual(await (await route.GET()).json(),{id:config.userId});
    await assert.rejects(actual.getAccount(),e=>e.status===403);
    assert.equal(profiles,0);
    assert.equal(sanityOps,0);
  }finally{
    for (const [key,val] of Object.entries(before)){if(val===undefined)delete process.env[key];else process.env[key]=val}
  }
});
