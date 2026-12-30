// Studio UI safety only (not a Sanity ACL). Prevent ordinary publish/schedule
// from materializing a public root document for sensitive data. Do not mutate
// or discard drafts; migration can create a reviewed private canonical target.
const SENSITIVE_STUDIO_TYPES=new Set([
  'donationTransaction','donationStatus','fundraiser','fundraiserWithdrawal',
  'fundraiserPhoneClaim','fundraiserPushDevice','fundraiserPushJob','fundraiserPushDelivery',
  'bmaPrivatePrayer','bmaMobileGrant','referralCode','bmaPrivateProgramDonorLedger',
]);
export function isSensitiveStudioType(schemaType:unknown) {
  return typeof schemaType==='string'&&SENSITIVE_STUDIO_TYPES.has(schemaType);
}

export function privateStudioPublishTarget(documentId:unknown) {
  if(typeof documentId!=='string'||!documentId)return false;
  let target=documentId;
  if(target.startsWith('drafts.'))target=target.slice('drafts.'.length);
  else if(target.startsWith('versions.')){
    const segments=target.split('.');
    if(segments.length<3||!segments[1])return false;
    target=segments.slice(2).join('.');
  }
  // A dot on a draft/version prefix is NOT a private published ID.
  // Permit only a valid, non-reserved dotted target.
  return target.length<=128 && /^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(target) &&
    target.includes('.') && !target.includes('..') && !target.endsWith('.') &&
    !target.startsWith('drafts.')&&!target.startsWith('versions.')&&!target.startsWith('_.');
}

export function guardSensitiveStudioActions<T extends {action?:string}>(
  actions:T[],context:{schemaType?:unknown;documentId?:unknown}
):T[] {
  if(!isSensitiveStudioType(context.schemaType))return actions;
  const privateTarget=privateStudioPublishTarget(context.documentId);
  return actions.filter(action=>action.action!=='duplicate' &&
    (privateTarget||!(action.action==='publish'||action.action==='schedule')));
}
