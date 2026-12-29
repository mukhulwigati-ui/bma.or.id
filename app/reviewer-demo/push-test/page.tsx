import type {Metadata} from 'next';
import {notFound,redirect} from 'next/navigation';
import {getReviewAccess} from '@/lib/play-reviewer-session';
import PushTest from './PushTest';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Uji notifikasi demo BMA',robots:{index:false,follow:false}};
export default async function Page(){
 if(process.env.BMA_REVIEWER_PUSH_DEMO_ENABLED!=='enabled')notFound();
 const access=await getReviewAccess();
 if(access==='anonymous')redirect('/login?redirect=%2Freviewer-demo%2Fpush-test');
 if(access!=='allowed')notFound();
 return <PushTest/>;
}
