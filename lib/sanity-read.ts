import 'server-only';
import { clientPublik, clientServer } from './sanity';
export { urlFor } from './sanity';
const token = process.env.SANITY_API_READ_TOKEN?.trim();
export const readPublished = clientPublik.withConfig({token, useCdn: false});
export const readRealtime = clientServer.withConfig({token, useCdn: false});
