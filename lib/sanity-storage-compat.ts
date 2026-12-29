// Canonical access contract for staged BMA private storage migration.
// No database/client side effects. Never use canonical projections in a public DTO.
export const canonicalFilter = '!coalesce(bmaStorageArchived,false) && !(_id in path("drafts.**")) && !(_id in path("versions.**"))';
export const canonicalCreatedAt = 'coalesce(bmaLegacyCreatedAt,_createdAt)';
export const canonicalIdentityQuery = '*[_type == $documentType && ('+canonicalFilter+') && (_id == $id || bmaLegacyId == $id)][0...2]{_id,bmaLegacyId}';

const allowedTypes = new Set(['donationTransaction','donationStatus','fundraiser','fundraiserWithdrawal']);
const idPattern = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
export type CanonicalIdentity = { _id: string; bmaLegacyId?: string };

export function validateIdentityLookup(documentType: string, id: string) {
  if (!allowedTypes.has(documentType) || !idPattern.test(id) || id.includes('..') ||
      id.startsWith('drafts.') || id.startsWith('versions.')) {
    throw new TypeError('Invalid canonical identity lookup');
  }
  return {documentType,id};
}

export function logicalRecordId(record: CanonicalIdentity) {
  // Never change stable job/delivery keys for previously credited donations.
  return record.bmaLegacyId || record._id;
}

export function selectCanonicalIdentity(rows: CanonicalIdentity[], requestedId: string) {
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('Canonical identity conflict');
  const item=rows[0];
  if (!item) return null;
  if (item._id !== requestedId && logicalRecordId(item) !== requestedId) {
    throw new Error('Unexpected canonical identity result');
  }
  return {_id:item._id,logicalId:logicalRecordId(item)};
}

export function newPrivateRecordId(documentType:string) {
  if (!allowedTypes.has(documentType)) throw new TypeError('Unsupported private record type');
  // The ID does not encode an email, phone, bank/payment reference or order ID.
  return 'bmaPrivate.record.'+crypto.randomUUID();
}

export function requireViewerToken(value?: string) {
  const token=value?.trim();
  if (!token) throw new Error('Private Sanity reader is not configured');
  return token;
}
