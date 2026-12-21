import React,{useState} from 'react'
import {useClient,useCurrentUser,useFormValue,type StringInputProps} from 'sanity'
import {normalizePhone} from '../lib/fundraiser/core'

type Profile={_type:string;_id:string;_rev:string;phone?:string;name?:string;supabaseUserId?:string;status?:string;waRevoked?:boolean;verifiedPhone?:string}

export default function WhatsAppVerification({value}:StringInputProps){
 const client=useClient({apiVersion:'2025-02-19'}).withConfig({useCdn:false,perspective:'raw'})
 const admin=useCurrentUser()?.roles.some(r=>r.name==='administrator')
 const doc=useFormValue([]) as Profile
 const [pending,setPending]=useState(false)
 const [notice,setNotice]=useState('')
 const phone=normalizePhone(doc.phone)
 const id=(doc._id||'').replace(/^drafts\./,'')
 const verified=!doc.waRevoked && phone.valid && normalizePhone(value).international===phone.international
 const canVerify=!!doc.supabaseUserId && doc.status==='active' && phone.valid && /^628[0-9]{7,12}$/.test(phone.international)
 async function change(revoke:boolean){
   if(!admin||pending||!id||(!revoke&&!canVerify))return
   const who=(doc.name||'Fundraiser')+' · '+phone.local
   if(!window.confirm(revoke?'Cabut verifikasi '+who+'? Penarikan baru dan notifikasi perangkat lama akan diblokir.':
     'Saya sudah mengonfirmasi kepemilikan nomor WhatsApp melalui percakapan langsung dengan '+who+'. Verifikasi sekarang?'))return
   setPending(true);setNotice('')
   try{
     const [current,draft]=await Promise.all([client.getDocument<Profile>(id),client.getDocument('drafts.'+id)])
     if(draft||!current||current._type!=='fundraiser'||current._rev!==doc._rev||current.phone!==doc.phone||current.supabaseUserId!==doc.supabaseUserId){
       setNotice('Terbitkan atau selesaikan draf, lalu muat ulang dokumen sebelum melanjutkan.');return
     }
     if(!revoke){
       const [matches,claim]=await Promise.all([
         client.fetch<string[]>('*[_type=="fundraiser" && !(_id in path("drafts.**")) && (phone in $phones || supabaseUserId==$uid)][0...2]._id',{phones:phone.variants,uid:doc.supabaseUserId}),
         client.getDocument<{userId:string}>('fundraiserPhone.'+phone.international)
       ])
       if(matches.length!==1||matches[0]!==id||claim?.userId!==doc.supabaseUserId){
         setNotice('Kepemilikan nomor belum cocok atau ada profil ganda. Minta mitra membuka Fundraiser Center dan periksa data akun.');return
       }
     }
     const patch=client.patch(id).ifRevisionId(current._rev)
     if(revoke)patch.unset(['verifiedPhone']).set({waRevoked:true,waVersion:crypto.randomUUID()})
     else patch.set({verifiedPhone:phone.international,waRevoked:false})
     await patch.commit({visibility:'sync'})
     setNotice(revoke?'Verifikasi dicabut.':'Nomor WhatsApp terverifikasi.')
   }catch{setNotice('Belum tersimpan. Muat ulang dan periksa izin administrator.')}
   finally{setPending(false)}
 }
 return <div style={{display:'grid',gap:10,padding:14,border:'1px solid #8696a366',borderRadius:8}}>
   <div><strong style={{display:'inline-block',background:verified?'#dcfce7':'#ffedd5',color:verified?'#166534':'#9a3412',padding:'5px 10px',borderRadius:16}}>
     {verified?'✓ Terverifikasi':doc.waRevoked?'Verifikasi dicabut':'Belum diverifikasi admin'}
   </strong> {phone.local}</div>
   <small>Periksa identitas dan kepemilikan nomor langsung lewat WhatsApp. Perubahan berlaku langsung pada profil yang sudah terbit.</small>
   {admin?<div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
     {!verified&&<button type="button" disabled={pending||!canVerify} style={{border:0,borderRadius:6,padding:12,background:'#07634c',color:'white',opacity:canVerify?1:0.55}} onClick={()=>change(false)}>Verifikasi WhatsApp</button>}
     {!doc.waRevoked&&<button type="button" disabled={pending} style={{padding:11,borderRadius:6,border:'1px solid #b91c1c',color:'#991b1b',background:'#fff'}} onClick={()=>change(true)}>Cabut verifikasi</button>}
   </div>:<small>Hanya administrator Studio yang dapat memproses verifikasi.</small>}
   {!canVerify&&!verified&&<small>Pastikan status aktif, nomor valid dan akun Supabase sudah terhubung.</small>}
   <div role="status">{pending?'Menyimpan…':notice}</div>
 </div>
}
