import {useClient, type DocumentActionComponent} from 'sanity';

export const auditPhoneClaim: DocumentActionComponent = (props) => {
  const client = useClient({apiVersion:'2024-01-01'}).withConfig({useCdn:false, perspective:'raw'});
  return {
    label:'Periksa riwayat nomor',
    onHandle: async () => {
      try {
        const id=props.id.replace(/^drafts\./,'');
        if(!/^fundraiserPhone\.62\d+$/.test(id)) throw new Error('ID nomor tidak valid');
        const n=id.split('.')[1];
        const phones=[n,'0'+n.slice(2),'+'+n,n.slice(2)];
        const result=await client.fetch(`{
          "fundraiser":count(*[_type=="fundraiser" && (phone in $phones || verifiedPhone in $phones)]),
          "donasiReferral":count(*[_type in ["donationStatus","donationTransaction"] && fundraiserPhone in $phones]),
          "penarikan":count(*[_type=="fundraiserWithdrawal" && (fundraiserPhone in $phones || phone in $phones || fundraiser->phone in $phones)]),
          "perangkat":count(*[_type=="fundraiserPushDevice" && phone in $phones]),
          "draftKunci":count(*[_id=="drafts."+$id])
        }`,{phones,id});
        window.alert('Hasil pemeriksaan (semua status):\n'+JSON.stringify(result,null,2)+'\nTidak ada data yang diubah. Kirim hasil kepada admin untuk pemeriksaan sebelum pelepasan.');
      } catch(e){window.alert('Pemeriksaan gagal: '+(e instanceof Error?e.message:'Kesalahan database'));}
      finally{props.onComplete();}
    }
  };
};
