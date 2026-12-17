import React,{useState} from 'react';
import {useClient,type ObjectInputProps} from 'sanity';
export function PhoneClaimAudit(props:ObjectInputProps){
 const client=useClient({apiVersion:'2024-01-01'}).withConfig({useCdn:false,perspective:'raw'});
 const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const id=String(props.value?._id||'').replace(/^drafts\./,'');
 async function release(){
 if(id!=='fundraiserPhone.62895324383400')return;
 if(!window.confirm('Lepaskan kunci nomor 0895324383400? Akun baru dapat mengakses riwayat komisi terkait nomor ini.'))return;
 setBusy(true);
 try{
 const docs=await client.fetch<Array<{_id:string;_rev:string;userId?:string}>>('*[_id in $ids]{_id,_rev,userId}',{ids:[id,'drafts.'+id]});
 if(!docs.length){setMessage('Kunci sudah tidak ada. Silakan login dengan akun baru.');return;}
 if(docs.some(doc=>!doc._rev||![id,'drafts.'+id].includes(doc._id)))throw new Error('Dokumen tidak valid.');
 const owners=docs.map(doc=>doc._id+': '+(doc.userId||'(kosong)')).join('\n');
 if(!window.confirm('Konfirmasi pelepasan pemilik aktual nomor 0895324383400:\n'+owners+'\nLanjutkan hanya jika nomor memang akan dipindahkan ke akun lain.'))return;
 let tx=client.transaction();
 for(const doc of docs){tx=tx.patch(doc._id,p=>p.ifRevisionId(doc._rev).set({releaseRequestedAt:new Date().toISOString()})).delete(doc._id);}
 await tx.commit();
 const remaining=await client.fetch<number>('count(*[_id in $ids])',{ids:[id,'drafts.'+id]});
 setMessage(remaining===0?'Kunci berhasil dilepaskan. Silakan login dengan akun baru.':'Kunci masih ada atau dibuat ulang. Muat ulang halaman dan periksa akun lama.');

 }catch(e){setMessage(e instanceof Error?e.message:'Pelepasan gagal');}finally{setBusy(false);}
 }
 async function audit(){
 setBusy(true);try{
 if(!/^fundraiserPhone\.62\d+$/.test(id))throw new Error('Dokumen tidak valid');
 const n=id.split('.')[1],phones=[n,'0'+n.slice(2),'+'+n,n.slice(2)];
 const result=await client.fetch(`{
 "fundraiser":count(*[_type=="fundraiser" && (phone in $phones || verifiedPhone in $phones)]),
 "donasiReferral":count(*[_type in ["donationStatus","donationTransaction"] && fundraiserPhone in $phones]),
 "penarikan":count(*[_type=="fundraiserWithdrawal" && (fundraiserPhone in $phones || phone in $phones || fundraiser->phone in $phones)]),
 "perangkat":count(*[_type=="fundraiserPushDevice" && phone in $phones]),
 "draftKunci":count(*[_id=="drafts."+$id])
 }`,{phones,id});
 setMessage(JSON.stringify(result,null,2));
 }catch(e){setMessage(e instanceof Error?e.message:'Pemeriksaan gagal');}finally{setBusy(false);}
 }
 return <div><section style={{padding:20,border:'1px solid #aaa',borderRadius:12,marginBottom:20}}><h2>Manajemen kepemilikan nomor</h2><p>Periksa riwayat sebelum melepas kunci. Tidak mengubah data.</p><button type="button" disabled={busy} onClick={audit} style={{background:'#075e49',color:'white',padding:'14px 20px',border:0,borderRadius:8,cursor:'pointer',fontSize:16}}>{busy?'Memeriksa...':'Periksa riwayat nomor'}</button>{id==='fundraiserPhone.62895324383400'&&<button type="button" disabled={busy} onClick={release} style={{background:'#b42318',color:'white',padding:14,border:0,borderRadius:8,margin:12}}>Lepaskan kunci nomor</button>}{message&&<pre style={{whiteSpace:'pre-wrap'}}>{message}</pre>}</section>{props.renderDefault(props)}</div>;
}
