import 'server-only';
import { randomUUID } from 'node:crypto';
import type { SanityClient } from '@sanity/client';
import { cleanPrayer, prayerError } from './donor-prayer';

// Legacy cached clients may still send the old opt-in. Never publish it.
export function readPrayerSubmission(body: Record<string, unknown>) {
  const optedIn = body.prayerPrivate === true || body.prayerPublic === true;
  const text = optedIn ? cleanPrayer(body.prayerText) : '';
  return {text, error: optedIn ? prayerError(text) : ''};
}

// Sanity documents with dotted IDs require authentication even in a public
// dataset. Do not put the message on the public donation or use drafts.*.
// https://www.sanity.io/docs/content-lake/ids
export async function saveDonationWithPrivatePrayer(
  client: SanityClient,
  donation: {_type: 'donationTransaction'; orderId: string; [key: string]: unknown},
  text: string,
): Promise<{_id:string}> {
  if (!text) return client.create(donation);
  const id = randomUUID();
  const privateId = 'private.bma.prayer.' + randomUUID();
  await client.transaction()
    .create({...donation, _id: id, prayerPublic: false})
    .create({
      _id: privateId, _type: 'bmaPrivatePrayer',
      donationId: id, orderId: donation.orderId,
      prayerText: text,
      createdAt: new Date().toISOString(),
    })
    .commit();
  return {_id:id};
}
