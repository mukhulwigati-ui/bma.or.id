import { getAccount, resolveOwnership, sanity, json, errorResponse, ApiError } from "@/lib/fundraiser/server";
import { hash } from "@/lib/fundraiser/push";
import { normalizePhone } from "@/lib/fundraiser/core";
export const runtime="nodejs";
export async function POST(request:Request){
 try{
 if(request.headers.get("origin")!==new URL(request.url).origin)throw new ApiError(403,"Origin tidak valid");
 const account=await getAccount();
 const {fundraiser,blocked}=await resolveOwnership(account);
 if(blocked || fundraiser?.supabaseUserId!==account.user.id || fundraiser.status!=="active")throw new ApiError(403,"Fundraiser tidak aktif");
 const same=(p?:string)=>normalizePhone(p).international===account.phone.international;
 if(!(account.user.phone_confirmed_at && same(account.user.phone)) && !same(fundraiser.verifiedPhone))throw new ApiError(403,"Verifikasi nomor terlebih dahulu");
 const {token}=await request.json();
 if(typeof token!=="string" || !/^[A-Za-z0-9_:-]{30,4096}$/.test(token))throw new ApiError(400,"Token tidak valid");
 await sanity.createOrReplace({_id:"pushDevice."+hash(token),_type:"fundraiserPushDevice",token,userId:account.user.id,phone:account.phone.international,expiresAt:new Date(Date.now()+7*86400000).toISOString()});
 return json({success:true});
 }catch(e){return errorResponse(e,"Pendaftaran perangkat gagal");}
}
