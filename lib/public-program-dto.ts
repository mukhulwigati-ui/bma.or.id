// Public campaign DTO. Do not forward internal donor/fundraiser ledger rows.
// Preserve the current public aggregates, presentation content and legacy array
// fields so installed apps can still parse the response. Empty arrays are intentional.
const keys = [
  'id','_id','slug','title','category','sectionType','image','updatedAt',
  'shareVersion','collected','collectedRaw','collectedAmount','target',
  'targetAmount','daysLeft','description','donorsCount','fundraisersCount','reports',
] as const;

function obj(value:unknown):Record<string,unknown>|null {
  return value && typeof value==='object' && !Array.isArray(value) ? value as Record<string,unknown> : null;
}
function strings(source:Record<string,unknown>,keys:readonly string[]) {
  const result:Record<string,unknown>={};
  for(const key of keys) if(typeof source[key]==='string') result[key]=source[key];
  return result;
}
function publicContent(value:unknown):unknown {
  if(typeof value==='string') return value; // authored public editorial text
  if(!Array.isArray(value)) return null;
  return value.flatMap<Record<string,unknown>>(item=>{
    const block=obj(item);
    if(!block) return [];
    if(block._type==='block') {
      const children=Array.isArray(block.children)?block.children.flatMap(child=>{
        const span=obj(child);
        if(!span || span._type!=='span' || typeof span.text!=='string') return [];
        return [{...strings(span,['_type','_key','text']),marks:Array.isArray(span.marks)?span.marks.filter(x=>typeof x==='string'):[]}];
      }):[];
      const markDefs=Array.isArray(block.markDefs)?block.markDefs.flatMap(mark=>{
        const value=obj(mark);
        if(!value || value._type!=='link') return [];
        return [strings(value,['_type','_key','href'])];
      }):[];
      return [{...strings(block,['_type','_key','style','listItem']),...(typeof block.level==='number'?{level:block.level}:{}),children,markDefs}];
    }
    // Retain standard editorial image references only, never arbitrary document refs.
    if(block._type==='image') {
      const asset=obj(block.asset);
      if(!asset || typeof asset._ref!=='string' || !/^image-[a-zA-Z0-9-]+$/.test(asset._ref)) return [];
      return [{...strings(block,['_type','_key','alt','caption']),asset:{_type:'reference',_ref:asset._ref}}];
    }
    return [];
  });
}
function publicReports(value:unknown) {
  if(!Array.isArray(value)) return [];
  return value.flatMap(item=>{
    const report=obj(item);
    if(!report) return [];
    const fields=strings(report,['_id','_key','title','date']);
    return [{...fields,...(Object.hasOwn(report,'content')?{content:publicContent(report.content)}:{})}];
  });
}

export function publicProgramDTO(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError('Invalid public campaign');
  }
  const source=value as Record<string,unknown>;
  const result:Record<string,unknown>={};
  for(const key of keys) {
    if(!Object.hasOwn(source,key)) continue;
    const value=source[key];
    if(key==='description') result[key]=publicContent(value);
    else if(key==='reports') result[key]=publicReports(value);
    else if(typeof value==='string'||typeof value==='number'||value===null) result[key]=value;
  }
  // Existing report descriptions are authored public content. Nested shapes
  // above whitelist supported Portable Text fields and editorial image refs.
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
