import { deviceLinked } from "@/lib/fundraiser/push-queue";
import { sanity } from "@/lib/fundraiser/server";
import { hash } from "@/lib/fundraiser/push";
export const runtime="nodejs";
export async function POST(request:Request){
 try {
 const {token}=await request.json();
 if(typeof token!=="string" || !/^[A-Za-z0-9_:-]{30,4096}$/.test(token))return Response.json({linked:false},{status:400});
 const doc=await sanity.getDocument("pushDevice."+hash(token)) as {automatic?:boolean;expiresAt?:string}|undefined;
 return Response.json({linked:deviceLinked(doc)},{headers:{"Cache-Control":"no-store"}});
 }catch{return Response.json({linked:false},{status:503});}
}

