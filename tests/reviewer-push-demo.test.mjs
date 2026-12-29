import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {reviewerPushHandler,DEMO_GRANT_ID,DEMO_GRANT_TYPE} from '../lib/reviewer-push-demo.ts';
const origin='https://www.bma.or.id';
const fixed='a'.repeat(32),secret='b'.repeat(64),binding='c'.repeat(64),token='fixture-device:'+'d'.repeat(32);
function fixture(){
 let now=1700000000000,grant,revision=0,enabled=true,allowed=true,configured=true,owner='fixture-owner',calls=[],reads=0,fail=false;
 const handler=reviewerPushHandler({enabled:()=>enabled,configured:()=>configured,secret:()=>secret,ownerId:()=>owner,allowIssue:async()=>allowed,now:()=>now,random:()=>fixed,
 read:async()=>{reads++;return grant?structuredClone(grant):undefined;},
 save:async(old,fields)=>{if((old?._rev||null)!==(grant?._rev||null))throw Error('revision conflict');grant={_id:DEMO_GRANT_ID,_type:DEMO_GRANT_TYPE,_rev:String(++revision),...structuredClone(fields)};},
 send:async(t,b,e)=>{calls.push({token:t,binding:b,eventId:e});if(fail)throw Error('ambiguous provider');}
 });
 const req=(body,headers={'origin':origin},url=origin+'/api/reviewer-demo/push')=>handler(new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)}));
 return {req,state:()=>({grant,calls,reads}),advance:ms=>{now+=ms},disable:()=>{enabled=false},deny:()=>{allowed=false},newOwner:()=>{owner='other'},fail:()=>{fail=true},unconfigure:()=>{configured=false}};
}
test('flag off, ordinary account, forged origin, invalid public codes do not touch grant storage',async()=>{
 const f=fixture();
 assert.equal((await f.req({action:'issue'},{origin:'https://evil.invalid'})).status,403);
 f.deny();assert.equal((await f.req({action:'issue'})).status,403);
 assert.equal((await f.req({action:'redeem',code:'0'.repeat(96),binding,token},{})).status,403);
 assert.equal(f.state().reads,0);
 f.disable();assert.equal((await f.req({action:'issue'})).status,404);assert.equal(f.state().reads,0);
});
test('single use bound synthetic push, hash only, replay rejection and no token persistence',async()=>{
 const f=fixture();const issue=await f.req({action:'issue'});assert.equal(issue.status,200);assert.match(issue.headers.get('cache-control'),/no-store/);
 const {code}=await issue.json();assert.match(code,/^[a-f0-9]{96}$/);
 assert.notEqual(f.state().grant.codeHash,code);assert(!JSON.stringify(f.state().grant).includes(code));
 const body={action:'redeem',code,binding,token};
 const res=await Promise.all([f.req(body,{}),f.req(body,{})]);
 assert.equal(res.filter(x=>x.status===200).length,1);
 assert.equal(f.state().calls.length,1);assert.equal(f.state().calls[0].binding,binding);
 assert.equal(f.state().grant.used,true);assert.equal(f.state().grant.codeHash,null);assert(!JSON.stringify(f.state().grant).includes(token));
 assert.equal((await f.req(body,{})).status,403);
});
test('expiration and owner rotation reject; no repeat after provider ambiguity',async()=>{
 const f=fixture();let {code}=await(await f.req({action:'issue'})).json();f.advance(180000);
 assert.equal((await f.req({action:'redeem',code,binding,token},{})).status,403);
 ({code}=await(await f.req({action:'issue'})).json());f.newOwner();assert.equal((await f.req({action:'redeem',code,binding,token},{})).status,403);
 const g=fixture();({code}=await(await g.req({action:'issue'})).json());g.fail();
 assert.equal((await g.req({action:'redeem',code,binding,token},{})).status,503);
 assert.equal((await g.req({action:'redeem',code,binding,token},{})).status,403);assert.equal(g.state().calls.length,1);
});
test('cooldown, bounded issuance, correct host and input shape',async()=>{
 const f=fixture();
 assert.equal((await f.req({action:'issue'},undefined,'https://bma.or.id/api/reviewer-demo/push')).status,403);
 assert.equal((await f.req({action:'issue',amount:999})).status,403);
 for(let i=0;i<8;i++){assert.equal((await f.req({action:'issue'})).status,200);assert.equal((await f.req({action:'issue'})).status,429);f.advance(30000);}
 assert.equal((await f.req({action:'issue'})).status,429);assert.equal(f.state().calls.length,0);
 f.advance(3600000);assert.equal((await f.req({action:'issue'})).status,200);
});
test('transport only uses fixed data message, no real payment API or fundraiser write',()=>{
 const source=fs.readFileSync(new URL('../lib/fundraiser/push.ts',import.meta.url),'utf8').split('export async function sendReviewerDemoPush')[1];
 assert.match(source,/type:'bma_reviewer_demo'/);assert.match(source,/amount:'1000'/);assert.match(source,/ttl:'60s'/);
 assert.doesNotMatch(source,/createOrReplace|fundraiser_donation|\.transaction\(|\.patch\(/);
 const route=fs.readFileSync(new URL('../app/api/reviewer-demo/push/route.ts',import.meta.url),'utf8');
 assert.match(route,/BMA_REVIEWER_PUSH_DEMO_ENABLED/);assert.match(route,/getReviewAccess\(\)/);assert.match(route,/ifRevisionId/);
});
