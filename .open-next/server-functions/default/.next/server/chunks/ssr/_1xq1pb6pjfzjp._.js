module.exports=[(()=>{"use strict";return[879111,a=>{var b=a.i(907997),c=a.i(323097),d=a.i(458795);let e="Baitul Maal Al Muttaqin",f="http://bdb.or.id".replace(/\/$/,""),g=(0,c.f)({token:process.env.SANITY_API_READ_TOKEN,projectId:"ks29gg6v",dataset:"production",apiVersion:"2026-08-01",useCdn:!1,perspective:"published"});function h(a){try{return decodeURIComponent(a).trim()}catch{return a.trim()}}function i(a,b,c=180){let d=a?"string"==typeof a?a.replace(/<[^>]*>/g," ").replace(/\s+/g," ").trim():Array.isArray(a)?a.filter(a=>a?._type==="block"&&Array.isArray(a.children)).map(a=>a.children.map(a=>"string"==typeof a?.text?a.text:"").join("")).join(" ").replace(/\s+/g," ").trim():"":"";return d?d.length<=c?d:`${d.slice(0,c).trimEnd()}...`:b}a.s(["default",0,async function({params:a,searchParams:c}){let{slug:e}=await a,{ref:f}=await c,g=h(e);return(0,b.jsx)(d.default,{slug:g,referral:f??null})},"dynamic",0,"force-dynamic","generateMetadata",0,async function({params:a}){let{slug:b}=await a,c=h(b),d=`${f}/campaign/${encodeURIComponent(c)}`,j=await async function(a){if(!a)return null;try{return await g.fetch(`
          *[
            _type in ["program", "campaign"] &&
            defined(slug.current) &&
            lower(slug.current) == lower($slug)
          ][0] {
            _id,

            title,

            "slug": slug.current,

            description,

            excerpt,

            shortDescription,

            publishedAt,

            _updatedAt,

            "imageUrl": coalesce(
              image.asset->url,
              mainImage.asset->url,
              thumbnail.asset->url,
              coverImage.asset->url,
              banner.asset->url
            ),

            "imageAlt": coalesce(
              image.alt,
              mainImage.alt,
              thumbnail.alt,
              coverImage.alt,
              banner.alt,
              title
            )
          }
        `,{slug:a},{cache:"no-store"})||null}catch(a){return console.error("🔥 BMA CAMPAIGN METADATA FETCH ERROR:",a),null}}(c),k="string"==typeof j?.title&&j.title.trim()?j.title.trim():`Program Donasi | ${e}`,l=`Salurkan zakat, infak, sedekah, wakaf, dan donasi melalui ${e}.`,m="";j?.excerpt&&(m=i(j.excerpt,"")),!m&&j?.shortDescription&&(m=i(j.shortDescription,"")),!m&&j?.description&&(m=i(j.description,"")),m||(m=l);let n=function(a){let b=`${f}/images/banner.png`;if("string"!=typeof a||!a.trim())return b;let c=a.trim();return c.startsWith("https://")||c.startsWith("http://")?c:`${f}${c.startsWith("/")?"":"/"}${c}`}(j?.imageUrl),o=function(a){if(!a)return`${f}/images/banner.png`;if(a.includes("cdn.sanity.io/images/"))try{let b=new URL(a);return b.searchParams.set("fm","jpg"),b.searchParams.set("w","1200"),b.searchParams.set("h","630"),b.searchParams.set("fit","crop"),b.searchParams.set("q","85"),b.toString()}catch{}return a}(n),p="string"==typeof j?.imageAlt&&j.imageAlt.trim()?j.imageAlt.trim():k;return console.log("========================================"),console.log("💚 BMA CAMPAIGN METADATA"),console.log("Slug:",c),console.log("Campaign found:",!!j),console.log("Campaign ID:",j?._id||"NOT FOUND"),console.log("Title:",k),console.log("Original Image:",n),console.log("Social OG Image:",o),console.log("Canonical:",d),console.log("========================================"),{metadataBase:new URL(f),title:k,description:m,alternates:{canonical:d},robots:{index:!0,follow:!0,googleBot:{index:!0,follow:!0,"max-image-preview":"large"}},openGraph:{type:"article",title:k,description:m,url:d,siteName:e,locale:"id_ID",images:[{url:o,secureUrl:o,width:1200,height:630,type:"image/jpeg",alt:p}],...j?.publishedAt?{publishedTime:j.publishedAt}:{}},twitter:{card:"summary_large_image",title:k,description:m,images:[{url:o,alt:p}]},other:{"og:image":o,"og:image:secure_url":o}}},"revalidate",0,0])},147750,a=>{let b=(0,a.i(211857).registerClientReference)(function(){throw Error("Attempted to call the default export of [project]/components/CampaignDetailClient.tsx from the server, but it's on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/components/CampaignDetailClient.tsx","default");a.s(["default",0,b])},458795,a=>{var b=a.i(147750);a.n(b)}]})(),763915,function(a){a.n(a.i(879111))}];

//# sourceMappingURL=_1xq1pb6pjfzjp._.js.map