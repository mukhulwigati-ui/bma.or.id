import { NextRequest, NextResponse } from 'next/server';
const cities=['Jepara','Semarang','Kudus','Demak','Jakarta','Surabaya','Yogyakarta','Bandung'];
export async function GET(req:NextRequest){
 const city=req.nextUrl.searchParams.get('city')||'',date=req.nextUrl.searchParams.get('date')||'';
 if(!cities.includes(city)||!/^\d{2}-\d{2}-\d{4}$/.test(date))return NextResponse.json({error:'Parameter tidak valid'},{status:400});
 try{const url=new URL('https://api.aladhan.com/v1/timingsByCity/'+date);url.searchParams.set('city',city);url.searchParams.set('country','Indonesia');url.searchParams.set('method','20');const res=await fetch(url,{next:{revalidate:3600},signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error();const data=await res.json();const times:Record<string,string>={};for(const p of ['Fajr','Dhuhr','Asr','Maghrib','Isha']){const t=String(data.data?.timings?.[p]||'').slice(0,5);if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))throw Error();times[p]=t;}return NextResponse.json({times},{headers:{'Cache-Control':'public, s-maxage=3600'}});
 }catch{return NextResponse.json({error:'Jadwal tidak tersedia'},{status:502});}
}
