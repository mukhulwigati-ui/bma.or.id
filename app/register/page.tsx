import {redirect} from 'next/navigation';
import {authDestination} from '@/lib/auth-destination';

export default async function RegisterPage({searchParams}:{searchParams:Promise<{redirect?:string}>}) {
  const {redirect:target}=await searchParams;
  const to=authDestination(typeof target==='string'?target:null);
  redirect('/login?mode=register&redirect='+encodeURIComponent(to));
}
