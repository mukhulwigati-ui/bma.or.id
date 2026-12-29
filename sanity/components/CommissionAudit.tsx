import {useEffect,useState} from 'react'
import {useClient} from 'sanity'
import {computeBalances,uniqueDonations,creditedDonations,normalizePhone,resolveCommissionRate,SUCCESS_STATUSES,DONATION_TYPES,type CommissionRow,type WithdrawalRow} from '../../lib/fundraiser/core'

type Fund={_id:string;bmaLegacyId?:string;name?:string;phone?:string;supabaseUserId?:string;commissionRate?:number;feePercentage?:number;fundraiserType?:string;feePaid?:number;totalFee?:number;sisaSaldoFee?:number}
type Donation=CommissionRow & {_id:string;_createdAt?:string;fundraiserPhone?:string}
type Payment=WithdrawalRow & {_id:string;userId?:string;phone?:string;fundraiserPhone?:string;owner?:string;ownerPhone?:string}
const money=(n?:number)=>n==null?'—':'Rp'+n.toLocaleString('id-ID')

export function compare(funds:Fund[],docs:Donation[],payments:Payment[]){
 const rows=funds.map(f=>{
  const phones=normalizePhone(f.phone).variants
  const matches=(v?:string)=>!!v&&phones.includes(v)
  const old=uniqueDonations(docs.filter(d=>matches(d.fundraiserPhone)))
  const logical=f.bmaLegacyId||f._id
  const aliases=new Set([f._id,logical])
  const valid=creditedDonations(docs.filter(d=>!!d.fundraiserId&&aliases.has(d.fundraiserId)).map(d=>({...d,fundraiserId:logical})),logical)
  const withdrawals=payments.filter(p=>(!!p.owner&&aliases.has(p.owner))|| (!!f.supabaseUserId&&p.userId===f.supabaseUserId)||matches(p.phone)||matches(p.ownerPhone)||matches(p.fundraiserPhone))
  const b=computeBalances({donations:valid,withdrawals,feePaid:f.feePaid,commissionRate:resolveCommissionRate(f),fundraiserId:logical})
  const oldRate=String(f.fundraiserType||'').trim().toLowerCase()==='bma'?0.2:resolveCommissionRate({commissionRate:f.commissionRate})
  const before=Math.round(old.reduce((a,d)=>a+Math.max(0,Number(d.amount)||0),0)*oldRate)
  const previous=Math.max(0,before-b.totalWithdrawn-b.pendingWithdrawal)
  const delta=b.availableCommission-previous
  const storedDiff=f.totalFee==null?undefined:b.totalCommission-f.totalFee
  const gap=b.totalCommission-b.totalWithdrawn-b.pendingWithdrawal
  const missing=old.filter(d=>!valid.some(v=>(v.key||v._id)===(d.key||d._id))).length
  const review=!!(missing||delta||storedDiff||gap<0||before!==b.totalCommission||
    (f.sisaSaldoFee!=null&&f.sisaSaldoFee!==b.availableCommission))
  return {id:f._id,name:f.name||f._id,before,previous,delta,stored:f.totalFee,remaining:f.sisaSaldoFee,missing,review,gap,...b}
 }).sort((a,b)=>Number(b.review)-Number(a.review))
 const ids=new Set(funds.flatMap(f=>[f._id,f.bmaLegacyId||f._id]))
 const unmatched=docs.filter(d=>!d.fundraiserId||!ids.has(d.fundraiserId)).length
 return {rows,unmatched,transactions:docs.length,withdrawals:payments.length,time:new Date().toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})}
}

export default function CommissionAudit(){
 const client=useClient({apiVersion:'2025-02-19'})
 const [report,setReport]=useState<ReturnType<typeof compare>|null>(null)
 const [error,setError]=useState(false)
 const [rev,refresh]=useState(0)
 useEffect(()=>{
  let active=true
  const api=client.withConfig({useCdn:false,perspective:'published'})
  async function read<T extends {_id:string}>(filter:string,fields:string){
   const rows:T[]=[]
   let cursor=''
   while(active){
    const page:T[]=await api.fetch<T[]>('*[!coalesce(bmaStorageArchived,false) && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && _id > $cursor && ('+filter+')] | order(_id asc)[0...500]{_id,'+fields+'}',{cursor,types:DONATION_TYPES,success:SUCCESS_STATUSES})
    rows.push(...page)
    if(page.length<500)break
    cursor=page[page.length-1]._id
   }
   return rows
  }
  setReport(null);setError(false)
  Promise.all([
   read<Fund>('_type=="fundraiser"','bmaLegacyId,name,phone,supabaseUserId,commissionRate,feePercentage,fundraiserType,feePaid,totalFee,sisaSaldoFee'),
   read<Donation>('_type in $types && status in $success && (length(fundraiserPhone)>0 || defined(fundraiserId))','amount,status,fundraiserPhone,fundraiserId,paymentVerified,fundraiserCreditedAt,fundraiserFeeAmount,fundraiserFeePercentage,"_createdAt":coalesce(bmaLegacyCreatedAt,_createdAt),"key":coalesce(orderId,order_id,bmaLegacyId,_id)'),
   read<Payment>('_type=="fundraiserWithdrawal"','amount,status,phone,fundraiserPhone,userId,"owner":fundraiser._ref,"ownerPhone":fundraiser->phone')
  ]).then(([f,d,w])=>{if(active)setReport(compare(f,d.sort((a,b)=>String(b._createdAt).localeCompare(String(a._createdAt))),w))}).catch(()=>{if(active)setError(true)})
  return ()=>{active=false}
 },[client,rev])
 return <section style={{padding:20,overflow:'auto',height:'100%'}}>
  <h2>Audit komisi</h2>
  <p>Hanya baca. Saldo lama memakai tarif sekarang. Saldo baru memakai kredit terverifikasi per transaksi. Keduanya mengurangi feePaid Sanity dan penarikan dibayar atau tertunda. Pembayaran lama di profil Supabase tidak tercakup.</p>
  <button onClick={()=>refresh(n=>n+1)}>Perbarui audit</button>
  {!report?<p>{error?'Audit gagal dimuat. Periksa akses data.':'Memuat catatan…'}</p>:<>
   <p>{report.time} WIB · {report.rows.length} fundraiser · {report.transactions} dokumen donasi sukses · {report.withdrawals} penarikan · {report.unmatched} dokumen tanpa pemilik yang cocok.</p>
   <p>{report.rows.filter(r=>r.review).length} akun perlu ditinjau · {report.rows.filter(r=>r.delta!==0).length} selisih saldo · {report.rows.filter(r=>r.gap<0).length} melebihi kredit · {report.rows.reduce((n,r)=>n+r.donationCount,0)} kredit sah.</p>
   <p>Komisi lama {money(report.rows.reduce((a,r)=>a+r.before,0))} · Kredit {money(report.rows.reduce((a,r)=>a+r.totalCommission,0))} · Saldo lama {money(report.rows.reduce((a,r)=>a+r.previous,0))} · Saldo baru {money(report.rows.reduce((a,r)=>a+r.availableCommission,0))}</p>
   <table style={{whiteSpace:'nowrap',borderSpacing:12,textAlign:'right'}}><thead><tr>{['Fundraiser','Komisi lama','Kredit','Total admin','Dibayar','Tertunda','Saldo admin','Saldo lama','Saldo baru','Selisih','Tanpa kredit'].map(x=><th key={x}>{x}</th>)}</tr></thead>
   <tbody>{report.rows.map(r=><tr key={r.id}><td>{r.review?'⚠ ':''}{r.name}</td>{[r.before,r.totalCommission,r.stored,r.totalWithdrawn,r.pendingWithdrawal,r.remaining,r.previous,r.availableCommission,r.delta].map((n,i)=><td key={i}>{money(n)}</td>)}<td>{r.missing}</td></tr>)}</tbody></table>
  </>}
 </section>
}
