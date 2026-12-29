// An assigned user ID always wins over an email fallback. Only unassigned
// historic donations may belong to the same explicitly verified email.
export function ownsDonationRow(row:{user_id?:unknown;donor_email?:unknown},user:{id:string;email?:string|null;email_confirmed_at?:unknown}) {
  if(row.user_id!=null&&row.user_id!=='')return row.user_id===user.id;
  return Boolean(user.email_confirmed_at&&user.email&&typeof row.donor_email==='string'&&row.donor_email.toLowerCase()===user.email.toLowerCase());
}
