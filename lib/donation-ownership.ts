// Production donations RLS permits only rows assigned to auth.uid().
// Unassigned historical rows stay untouched and cannot establish ownership.
export function ownsDonationRow(row:{user_id?:unknown}|null|undefined,user:{id?:unknown}|null|undefined) {
  return typeof user?.id==='string'&&user.id.length>0&&row?.user_id===user.id;
}
