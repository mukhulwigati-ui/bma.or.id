'use client';
import {useState} from 'react';
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'});
function key(d:Date){const p=fmt.formatToParts(d);return ['year','month','day'].map(t=>p.find(x=>x.type===t)?.value).join('-');}
export default function KindnessCalendar({donations}:{donations:{created_at?:string;amount?:unknown}[]}){
 const [month,setMonth]=useState(()=>key(new Date()).slice(0,7));
 const [year,m]=month.split('-').map(Number);const days=new Date(Date.UTC(year,m,0)).getUTCDate();const offset=(new Date(Date.UTC(year,m-1,1)).getUTCDay()+6)%7;
 const counts=new Map<string,number>();let total=0;
 for(const row of donations){if(!row.created_at)continue;const date=new Date(row.created_at);if(!Number.isFinite(date.getTime()))continue;const k=key(date);if(k.startsWith(month+'-')){counts.set(k,(counts.get(k)||0)+1);const amount=Number(row.amount);if(Number.isFinite(amount))total+=amount;}}
 function move(delta:number){const d=new Date(Date.UTC(year,m-1+delta,1));setMonth(d.toISOString().slice(0,7));}
 return <section className="bg-white border border-slate-200 p-4 space-y-3"><h2 className="font-bold text-emerald-900">Kalender Kebaikan</h2><p className="text-xs text-slate-600">Donasi berhasil • waktu Indonesia Barat</p><div className="flex justify-between items-center"><button type="button" aria-label="Bulan sebelumnya" onClick={()=>move(-1)} className="p-2 border">‹</button><strong>{new Date(Date.UTC(year,m-1,1)).toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'UTC'})}</strong><button type="button" aria-label="Bulan berikutnya" onClick={()=>move(1)} className="p-2 border">›</button></div><div className="grid grid-cols-7 gap-1 text-center text-xs">{['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map(d=><span key={d}>{d}</span>)}{Array.from({length:offset},(_,i)=><span key={'blank'+i}/>)}{Array.from({length:days},(_,i)=>{const day=i+1;const n=counts.get(month+'-'+String(day).padStart(2,'0'))||0;return <span key={day} aria-label={day+': '+n+' donasi'} className={'p-2 '+(n?'bg-emerald-900 text-white':'bg-slate-50')}>{day}</span>;})}</div><p className="text-sm">{counts.size} hari berdonasi · Rp {total.toLocaleString('id-ID')}</p></section>;
}
