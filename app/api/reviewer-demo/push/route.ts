import 'server-only';
import {reviewConfig} from '@/lib/play-reviewer-identity';
import {getReviewAccess} from '@/lib/play-reviewer-session';
import {sanity} from '@/lib/fundraiser/server';
import {configured,sendReviewerDemoPush} from '@/lib/fundraiser/push';
import {reviewerPushHandler,DEMO_GRANT_ID,DEMO_GRANT_TYPE,type Grant} from '@/lib/reviewer-push-demo';

export const runtime='nodejs';
export const dynamic='force-dynamic';
// Feature is off until both actual device and reviewer access are verified/approved.
export const POST=reviewerPushHandler({
 enabled:()=>process.env.BMA_REVIEWER_PUSH_DEMO_ENABLED==='enabled',
 configured,
 secret:()=>process.env.BMA_REVIEWER_PUSH_DEMO_SECRET,
 ownerId:()=>{const c=reviewConfig();return c.email&&c.userId&&/^[0-9a-f-]{36}$/i.test(c.userId)?c.userId.toLowerCase():undefined;},
 allowIssue:async()=>await getReviewAccess()==='allowed',
 read:async()=>await sanity.getDocument<Grant>(DEMO_GRANT_ID),
 save:async(old,fields)=>{
  if(old)await sanity.patch(DEMO_GRANT_ID).ifRevisionId(old._rev!).set(fields).commit();
  else await sanity.create({_id:DEMO_GRANT_ID,_type:DEMO_GRANT_TYPE,...fields});
 },
 send:sendReviewerDemoPush,
});
