// Public campaign DTO. Do not forward internal donor/fundraiser ledger rows.
// Preserve the current public aggregates, presentation content and legacy array
// fields so installed apps can still parse the response. Empty arrays are intentional.
const keys = [
  'id','_id','slug','title','category','sectionType','image','updatedAt',
  'shareVersion','collected','collectedRaw','collectedAmount','target',
  'targetAmount','daysLeft','description','donorsCount','fundraisersCount','reports',
] as const;

export function publicProgramDTO(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Invalid public campaign');
  }
  const source=value as Record<string,unknown>;
  const result:Record<string,unknown>={};
  for(const key of keys) if(Object.hasOwn(source,key)) result[key]=source[key];
  // Existing reports/description are authored public content, not transaction
  // ledger rows. Do not accept future transaction properties by default.
  return {...result,donors:[],fundraisers:[]};
}

export function publicProgramsPayload(payload:unknown) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new TypeError('Invalid public response');
  const source=payload as Record<string,unknown>;
  if (source.success!==true || !Array.isArray(source.data)) throw new TypeError('Invalid public response');
  return {
    success:true,
    source:typeof source.source==='string'?source.source:'Baitul Maal Al Muttaqin',
    count:source.data.length,
    data:source.data.map(publicProgramDTO),
  };
}
