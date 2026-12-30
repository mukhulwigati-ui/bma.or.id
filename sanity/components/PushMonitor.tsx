import {useEffect, useState} from 'react'
import {useClient} from 'sanity'

type Job = {
  _id: string; state: string; creditedAt: string; attempts: number
  accepted?: number; invalid?: number; unknown?: number; order?: string
}

function status(job: Job) {
  if (job.state === 'pending') return job.attempts ? 'Menunggu percobaan ulang' : 'Dalam antrean'
  if (job.state === 'sending') return 'Sedang diproses'
  if (job.state === 'expired') return 'Batas waktu habis'
  if (job.accepted) return 'Diterima Firebase'
  if (job.unknown) return 'Bukti tidak lengkap'
  if (job.invalid) return 'Perangkat tidak terdaftar'
  if (job.state === 'skipped') return 'Dilewati'
  return 'Riwayat tanpa rincian'
}

const date = new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const query = `*[_type=="fundraiserPushJob" && _id in path("fundraiserPushJob.**")]
  | order(creditedAt desc)[0...50]{
    _id,state,creditedAt,attempts,accepted,invalid,unknown,
    "order": *[_type=="donationTransaction" && !coalesce(bmaStorageArchived,false) && !(_id in path("drafts.**")) && !(_id in path("versions.**")) && (_id==^.donationId || bmaLegacyId==^.donationId)][0].orderId
  }`

export default function PushMonitor() {
  const client = useClient({apiVersion:'2025-02-19'})
  const [rows,setRows] = useState<Job[] | null>(null)
  const [error,setError] = useState(false)
  const [refresh,setRefresh] = useState(0)
  const [updated,setUpdated] = useState('')
  useEffect(()=>{
    let active = true
    client.withConfig({useCdn:false,perspective:'published'}).fetch<Job[]>(query)
      .then(data=>{
        if (!active) return
        setRows(data)
        setError(false)
        setUpdated(date.format(new Date()))
      }).catch(()=>{if(active) setError(true)})
    return ()=>{active=false}
  },[client,refresh])
  return <section style={{padding:20,overflow:'auto',height:'100%',boxSizing:'border-box'}}>
    <h2>Notifikasi Fundraiser</h2>
    <p>50 donasi terbaru dalam antrean dan riwayat. Penerimaan oleh Firebase belum memastikan notifikasi tampil di HP.</p>
    <button type="button" style={{padding:'8px 14px',cursor:'pointer'}} onClick={()=>setRefresh(n=>n+1)}>Perbarui</button>
    {updated && <small>　Data per {updated} WIB</small>}
    {error && <p role="alert">Data gagal dimuat. Periksa akses Studio dan coba lagi.</p>}
    {!error && !rows && <p>Memuat riwayat…</p>}
    {rows?.length===0 && <p>Belum ada riwayat notifikasi.</p>}
    {!!rows?.length && <div style={{overflowX:'auto',marginTop:18}}>
      <table style={{width:'100%',borderCollapse:'collapse',textAlign:'left',whiteSpace:'nowrap',fontSize:14}}>
        <thead><tr>{['Waktu kredit (WIB)','Pesanan','Status','Percobaan','Diterima FCM','Token tidak valid','Tanpa rincian'].map(h=>
          <th key={h} style={{padding:10}}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(j=><tr key={j._id} style={{borderTop:'1px solid #8885'}}>
          {[date.format(new Date(j.creditedAt)),j.order || j._id.slice(-10),status(j),j.attempts,j.accepted??'—',j.invalid??'—',j.unknown??'—'].map((v,i)=>
            <td key={i} style={{padding:10,fontWeight:i===2?600:400}}>{v}</td>)}
        </tr>)}</tbody>
      </table>
    </div>}
  </section>
}
