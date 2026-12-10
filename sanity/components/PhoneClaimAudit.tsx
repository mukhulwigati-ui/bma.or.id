import React,{useState} from 'react';
import {useClient,type ObjectInputProps} from 'sanity';
export function PhoneClaimAudit(props:ObjectInputProps){
 const client=useClient({apiVersion:'2024-01-01'}).withConfig({useCdn:false,perspective:'raw'});
 const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const id=String(props.value?._id||'').replace(/^drafts\./,'');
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
 return <div><section style={{padding:20,border:'1px solid #aaa',borderRadius:12,marginBottom:20}}><h2>Manajemen kepemilikan nomor</h2><p>Periksa riwayat sebelum melepas kunci. Tidak mengubah data.</p><button type="button" disabled={busy} onClick={audit} style={{background:'#075e49',color:'white',padding:'14px 20px',border:0,borderRadius:8,cursor:'pointer',fontSize:16}}>{busy?'Memeriksa...':'Periksa riwayat nomor'}</button>{message&&<pre style={{whiteSpace:'pre-wrap'}}>{message}</pre>}</section>{props.renderDefault(props)}</div>;
}
