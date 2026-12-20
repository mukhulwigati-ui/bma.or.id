const monthFmt = new Intl.DateTimeFormat('en-CA', {year:'numeric',month:'2-digit',timeZone:'Asia/Jakarta'});

export function monthKey(value?:string | Date) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = monthFmt.formatToParts(date);
  return ['year','month'].map(k=>parts.find(p=>p.type===k)?.value).join('-');
}

export function monthLabel(key:string) {
  return new Date(key+'-01T00:00:00Z').toLocaleDateString('id-ID',{month:'long',year:'numeric',timeZone:'Asia/Jakarta'});
}

// Quote cells, escape quotes, and neutralize spreadsheet formula prefixes.
export function donationCsv(rows: [string,string,string,string,number][]) {
  const cell = (value:string|number) => {
    const text = String(value).replace(/[\r\n\t\u0000]/g,' ');
    return '"' + (/^\s*[=+@-]/.test(text) ? "'" : '') + text.replace(/"/g,'""') + '"';
  };
  return '\uFEFF' + [['Tanggal WIB','Program','Kategori','Status','Nominal IDR'],...rows]
    .map(row=>row.map(cell).join(',')).join('\r\n');
}
