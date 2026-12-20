export const prayerLimit = 280;
export function cleanPrayer(value:unknown) {
  if(typeof value!=='string') return '';
  return value.normalize('NFC').replace(/\s+/g,' ').trim();
}

export function prayerError(text:string) {
  if(!text) return 'Tulis doa atau kosongkan kolom untuk melanjutkan tanpa doa.';
  if(text.length>prayerLimit) return 'Doa maksimal 280 karakter.';
  if(!/\p{L}/u.test(text) || /[<>@\p{Cc}\p{Cf}]|(?:\p{N}[ .()+-]*){6}|https?:|www\.|\w\.[a-z]{2,}\b/iu.test(text))
    return 'Gunakan teks doa tanpa tautan, nomor kontak, atau alamat email.';
  return '';
}

export const confirmedStatuses = ['success','paid','completed','settlement','settled','capture'];
