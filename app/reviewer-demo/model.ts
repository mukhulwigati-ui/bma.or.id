/**
 * Pure synthetic reviewer model. No network, persistent storage, production
 * identifiers, account data, real payments, or privileges.
 */
export const PROGRAMS = [
  { id: "sedekah-contoh", title: "Contoh Sedekah Pagi" },
  { id: "pendidikan-contoh", title: "Contoh Pendidikan" },
  { id: "pangan-contoh", title: "Contoh Bantuan Pangan" },
] as const;
export const DEMO_RATE = 10;
export const DEMO_MIN = 10000;
export const DEMO_MAX = 100000;
export type DemoStatus = "paid" | "pending" | "expired";
export type DemoDonation = { id: string; title: string; amount: number; status: DemoStatus; date: string };
export type DemoPayout = { id: string; amount: number; status: "pending" | "paid"; date: string };
export type DemoAlert = { id: string; kind: "donasi" | "mitra" | "kabar"; title: string; detail: string; read: boolean };
export type DemoState = {
  mitra: DemoDonation[];
  personal: DemoDonation[];
  payouts: DemoPayout[];
  alerts: DemoAlert[];
  verified: boolean;
  bank: boolean;
  device: boolean;
  voice: boolean;
  speakLocked: boolean;
  favoriteIds: string[];
  name: string;
  nickname: string;
  goal: number;
  sequence: number;
};
const EXAMPLE_DATE = "2026-12-20";
export function createDemoState(): DemoState {
  return {
    mitra: [
      { id:"DEMO-M-001", title:PROGRAMS[0].title, amount:200000, status:"paid", date:EXAMPLE_DATE },
      { id:"DEMO-M-002", title:PROGRAMS[1].title, amount:150000, status:"paid", date:EXAMPLE_DATE },
      { id:"DEMO-M-003", title:PROGRAMS[2].title, amount:150000, status:"paid", date:EXAMPLE_DATE },
    ],
    personal: [
      { id:"DEMO-D-001", title:PROGRAMS[0].title, amount:25000, status:"paid", date:EXAMPLE_DATE },
      { id:"DEMO-D-002", title:PROGRAMS[1].title, amount:10000, status:"paid", date:EXAMPLE_DATE },
      { id:"DEMO-D-003", title:PROGRAMS[2].title, amount:5000, status:"pending", date:EXAMPLE_DATE },
      { id:"DEMO-D-004", title:PROGRAMS[0].title, amount:1000, status:"expired", date:EXAMPLE_DATE },
    ],
    payouts:[{id:"DEMO-W-001",amount:20000,status:"paid",date:EXAMPLE_DATE}],
    alerts:[
      {id:"DEMO-N-001",kind:"donasi",title:"DEMO — Donasi berhasil",detail:"Contoh kuitansi tersedia.",read:false},
      {id:"DEMO-N-002",kind:"donasi",title:"DEMO — Menunggu pembayaran",detail:"Contoh status, tidak ada tagihan.",read:false},
      {id:"DEMO-N-003",kind:"kabar",title:"DEMO — Kabar BMA",detail:"Contoh pemberitahuan layanan.",read:false},
    ],
    verified:true, bank:true, device:false, voice:true, speakLocked:false,
    favoriteIds:[PROGRAMS[0].id], name:"Peninjau Demo", nickname:"demo", goal:50000, sequence:10,
  };
}
export function totalPaid(rows: DemoDonation[]) {
  return rows.filter(x=>x.status==="paid").reduce((n,x)=>n+x.amount,0);
}
export function summary(s: DemoState) {
  const raised=totalPaid(s.mitra);
  const commission=s.mitra.filter(x=>x.status==="paid").reduce((n,x)=>n+Math.round(x.amount*DEMO_RATE/100),0);
  const paid=s.payouts.filter(x=>x.status==="paid").reduce((n,x)=>n+x.amount,0);
  const pending=s.payouts.filter(x=>x.status==="pending").reduce((n,x)=>n+x.amount,0);
  return { raised, count:s.mitra.filter(x=>x.status==="paid").length, commission, paid, pending,
    available:Math.max(0,commission-paid-pending), personal:totalPaid(s.personal), views:24 };
}
export function rupiah(n: number) { return "Rp"+n.toLocaleString("id-ID"); }
export function referralExample(program?: string) {
  const slug=PROGRAMS.find(p=>p.id===program)?.id;
  return "https://example.invalid/bma-demo/"+(slug||"program")+"?ref=DEMO-TIDAK-AKTIF";
}
export function filterHistory(rows: DemoDonation[], filter: "all" | DemoStatus, q: string) {
  const search=q.trim().toLowerCase();
  return rows.filter(x=>(filter==="all"||x.status===filter)&&(!search||(x.id+" "+x.title).toLowerCase().includes(search)));
}
export function payoutError(s: DemoState, amount: number) {
  if(!s.verified) return "Aktifkan verifikasi Mitra contoh terlebih dahulu.";
  if(!s.bank) return "Lengkapi rekening contoh terlebih dahulu.";
  if(s.payouts.some(x=>x.status==="pending")) return "Ada pengajuan demo yang masih menunggu.";
  if(!Number.isSafeInteger(amount)||amount<=0) return "Masukkan nominal penarikan yang benar.";
  if(amount<DEMO_MIN) return "Minimal contoh "+rupiah(DEMO_MIN)+".";
  if(amount>DEMO_MAX) return "Maksimal contoh "+rupiah(DEMO_MAX)+".";
  if(amount>summary(s).available) return "Nominal melebihi saldo komisi contoh.";
  return "";
}
type Result = {state:DemoState;error:string};
export function requestDemoPayout(s: DemoState, amount: number):Result {
  const error=payoutError(s,amount);
  if(error) return {state:s,error};
  const id="DEMO-W-"+s.sequence;
  return {state:{...s,sequence:s.sequence+1,payouts:[{id,amount,status:"pending",date:EXAMPLE_DATE},...s.payouts]},error:""};
}
export function toggleDemoDevice(s: DemoState):Result {
  if(!s.device&&!s.verified) return {state:s,error:"Verifikasi Mitra contoh diperlukan sebelum menghubungkan perangkat."};
  return {state:{...s,device:!s.device},error:""};
}
export function simulateDonationAlert(s: DemoState):Result {
  if(!s.verified) return {state:s,error:"Verifikasi Mitra contoh belum aktif."};
  if(!s.device) return {state:s,error:"Hubungkan perangkat contoh dahulu."};
  const id="DEMO-M-"+s.sequence;
  return {state:{...s,sequence:s.sequence+1,
    mitra:[{id,title:PROGRAMS[0].title,amount:1000,status:"paid",date:EXAMPLE_DATE},...s.mitra],
    alerts:[{id:"DEMO-N-"+s.sequence,kind:"mitra",title:"DEMO — Donasi simulasi Rp1.000",detail:"Contoh lokal, bukan FCM atau transaksi.",read:false},...s.alerts]},error:""};
}
export function simulatePersonalDonation(s:DemoState, program:string, amount:number, method:"qris"|"bank"):Result {
  const title=PROGRAMS.find(x=>x.id===program)?.title;
  if(!title||!Number.isSafeInteger(amount)||amount<1000||amount>100000000||!["qris","bank"].includes(method))
    return {state:s,error:"Pilih program dan nilai contoh Rp1.000–Rp100.000.000."};
  const id="DEMO-D-"+s.sequence;
  return {state:{...s,sequence:s.sequence+1,
    personal:[{id,title,amount,status:"paid",date:EXAMPLE_DATE},...s.personal],
    alerts:[{id:"DEMO-N-"+s.sequence,kind:"donasi",title:"DEMO — Pembayaran contoh berhasil",detail:"Tidak ada dana yang dipindahkan.",read:false},...s.alerts]},error:""};
}
export function toggleDemoFavorite(s:DemoState,id:string):DemoState {
  if(!PROGRAMS.some(p=>p.id===id))return s;
  return {...s,favoriteIds:s.favoriteIds.includes(id)?s.favoriteIds.filter(x=>x!==id):[...s.favoriteIds,id]};
}
export function markDemoAlert(s:DemoState,id?:string):DemoState {
  return {...s,alerts:s.alerts.map(x=>!id||x.id===id?{...x,read:true}:x)};
}
export function demoReceipt(row:DemoDonation) {
  return row.status==="paid"?"DEMO — BUKAN KUITANSI SAH\n"+row.id+"\n"+row.title+"\n"+rupiah(row.amount)+"\nTidak ada pembayaran nyata.":"";
}
