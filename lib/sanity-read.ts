import 'server-only';
import { clientPublik, clientServer } from './sanity';
export { urlFor } from './sanity';
const token = process.env.SANITY_API_READ_TOKEN?.trim();
export const readPublished = clientPublik.withConfig({token, useCdn: false});
export const readRealtime = clientServer.withConfig({token, useCdn: false});

// The existing reader exports retain public-dataset compatibility during staging.
// Private canonical access must be explicit and fail closed; never fall back to
// an anonymous or write/admin token when a private record is required.
import { canonicalIdentityQuery, requireViewerToken, selectCanonicalIdentity, validateIdentityLookup, type CanonicalIdentity } from './sanity-storage-compat';
export function privatePublishedReader() {
  return clientServer.withConfig({
    token:requireViewerToken(process.env.SANITY_API_READ_TOKEN),
    useCdn:false,
    perspective:'published',
  });
}
export async function resolveCanonicalRecord(documentType:string,id:string) {
  const params=validateIdentityLookup(documentType,id);
  const rows=await privatePublishedReader().fetch<CanonicalIdentity[]>(
    canonicalIdentityQuery,params,{cache:'no-store'}
  );
  return selectCanonicalIdentity(rows,id);
}
