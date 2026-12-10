import {defineType,defineField} from 'sanity';
export default defineType({
 name:'fundraiserPhoneClaim',title:'Kepemilikan Nomor Fundraiser',type:'document',readOnly:true,
 fields:[defineField({name:'userId',title:'ID akun Supabase',type:'string',readOnly:true}),defineField({name:'lastWithdrawalId',title:'ID penarikan terakhir',type:'string',readOnly:true})],
 preview:{select:{title:'_id',subtitle:'userId'}}
});
