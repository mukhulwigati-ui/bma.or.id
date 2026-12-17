import {defineType,defineField} from 'sanity';
import {PhoneClaimAudit} from '../components/PhoneClaimAudit';
export default defineType({
 name:'fundraiserPhoneClaim',title:'Kepemilikan Nomor Fundraiser',type:'document',readOnly:true,components:{input:PhoneClaimAudit},
 fields:[defineField({name:'userId',title:'ID akun Supabase',type:'string',readOnly:true}),defineField({name:'lastWithdrawalId',title:'ID penarikan terakhir',type:'string',readOnly:true})],
 preview:{select:{title:'_id',subtitle:'userId'}}
});
