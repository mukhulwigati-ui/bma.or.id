import 'server-only';
import { readRealtime, privatePublishedReader } from './sanity-read';
import { requireViewerToken, newPrivateRecordId } from './sanity-storage-compat';

// DO NOT enable until every checkout, legacy callback, ledger and reader
// compatibility gate is deployed and the dedicated Viewer credential is tested.
export function privateStorageEnabled() {
  if (process.env.BMA_PRIVATE_STORAGE_V1 !== 'enabled') return false;
  requireViewerToken(process.env.SANITY_API_READ_TOKEN);
  if(process.env.BMA_PRIVATE_STORAGE_AUTHORITY_READY!=='verified') throw new Error('Private storage authority gate not verified');
  return true;
}
export function storageReader() {
  return privateStorageEnabled() ? privatePublishedReader() : readRealtime;
}
export function newDonationStorageFields(): {_id?:string} {
  return privateStorageEnabled() ? { _id: newPrivateRecordId('donationTransaction') } : {};
}
