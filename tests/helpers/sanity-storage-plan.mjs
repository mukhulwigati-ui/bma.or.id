// BMA storage cutover preflight only. No client, network, or runtime imports.
// These pure helpers plan synthetic, revision-guarded transitions; they are NOT
// a production migration. Do not apply a returned plan before compatibility gates.
import { createHash } from 'node:crypto';

const ROOT_ID = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,127}$/;
const DOC_TYPES = new Set(['donationTransaction','donationStatus','fundraiser','fundraiserWithdrawal']);
const RESERVED = new Set(['_id','_type','_rev','_createdAt','_updatedAt']);
const ARCHIVE_FIELDS = ['bmaStorageArchived','bmaLegacyId','bmaLegacyCreatedAt','bmaLegacyUpdatedAt','bmaLegacyRevision'];

function assertRoot(doc, acceptedTypes) {
  if (!doc || !ROOT_ID.test(doc._id) || !acceptedTypes.has(doc._type) ||
      typeof doc._rev !== 'string' || !doc._rev || doc.bmaStorageArchived ||
      ARCHIVE_FIELDS.some(k=>Object.hasOwn(doc,k))) throw new TypeError('Unsupported or previously migrated root document');
  if (Object.keys(doc).some(k=>k.startsWith('_')&&!RESERVED.has(k))) {
    throw new TypeError('Unexpected system metadata: review before migration');
  }
}
function privateId(namespace, rootId) {
  // Hash an opaque root ID; never put personal data into immutable document IDs.
  return 'bmaPrivate.'+namespace+'.'+createHash('sha256').update(rootId).digest('hex');
}
function metadata(doc) {
  return {
    bmaLegacyId: doc._id,
    bmaLegacyCreatedAt: doc._createdAt ?? null,
    bmaLegacyUpdatedAt: doc._updatedAt ?? null,
    bmaLegacyRevision: doc._rev,
  };
}

/** Model canonical storage move. Existing root remains as a marker, not a payment record.
 * Returned archival payload retains original business fields and source metadata.
 * Source original native history remains accessible to authorized users.
 * A real implementation must apply both operations in ONE atomic transaction and
 * must never retry by overwriting an existing target.
 */
export function planPrivateDocument(doc) {
  assertRoot(doc, DOC_TYPES);
  const fields = Object.fromEntries(Object.entries(doc).filter(([k])=>!RESERVED.has(k)));
  return {
    create: {
      _id: privateId('record', doc._id),
      _type: doc._type,
      ...structuredClone(fields),
      ...metadata(doc),
    },
    patch: {
      id: doc._id,
      ifRevisionID: doc._rev,
      // Unknown future business fields are scrubbed too, rather than a PII denylist.
      unset: Object.keys(fields).sort(),
      set: { bmaStorageArchived: true },
    },
  };
}

/** Preserve the campaign's existing ID/content/totals. Move only its embedded
 * donor ledger to a private companion; server reads/writers must switch before
 * applying. Developer must separately review any other sensitive campaign fields.
 */
export function planProgramDonorLedger(doc) {
  assertRoot(doc, new Set(['program','campaign']));
  if (doc.bmaDonorLedgerPrivate || !Array.isArray(doc.donors)) throw new TypeError('Unexpected donor list');
  return {
    create: {
      _id: privateId('programLedger',doc._id),
      _type: 'bmaPrivateProgramDonorLedger',
      ...metadata(doc),
      donors: structuredClone(doc.donors),
    },
    patch: {
      id: doc._id,
      ifRevisionID: doc._rev,
      unset: ['donors'],
      set: { bmaDonorLedgerPrivate: true },
    },
  };
}
