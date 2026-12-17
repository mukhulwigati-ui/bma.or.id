module.exports=[(()=>{"use strict";return[605492,a=>{var b=a.i(907997),c=a.i(323097),d=a.i(977230);let e="Baitul Maal Al Muttaqin",f="https://www.bma.or.id",g=(0,c.f)({token:process.env.SANITY_API_READ_TOKEN,projectId:"im4qx3kd",dataset:"production",apiVersion:"2026-08-01",useCdn:!1,perspective:"published"});function h(a){try{return decodeURIComponent(a).trim()}catch{return a.trim()}}function i(a,b=180){if("string"!=typeof a)return"";let c=a.replace(/\s+/g," ").trim();return c?c.length<=b?c:`${c.slice(0,b).trimEnd()}...`:""}a.s(["default",0,async function({params:a}){let{slug:c}=await a,e=h(c);return(0,b.jsx)(d.default,{slug:e})},"dynamic",0,"force-dynamic","generateMetadata",0,async function({params:a}){let{slug:b}=await a,c=h(b),d=`${f}/news/${encodeURIComponent(c)}`,j=await async function(a){if(!a)return null;try{return await g.fetch(`
        *[
          _type == "news" &&
          defined(slug.current) &&
          lower(slug.current) == lower($slug)
        ][0] {

          title,

          excerpt,

          description,

          summary,

          content,

          publishedAt,

          "imageUrl":
            coalesce(
              image.asset->url,
              mainImage.asset->url,
              thumbnail.asset->url,
              coverImage.asset->url,
              banner.asset->url
            ),

          "imageAlt":
            coalesce(
              image.alt,
              mainImage.alt,
              thumbnail.alt,
              coverImage.alt,
              banner.alt,
              title
            )
        }
      `,{slug:a},{cache:"no-store"})}catch(a){return console.error("🔥 BMA NEWS METADATA FETCH ERROR:",a),null}}(c),k="string"==typeof j?.title&&j.title.trim()?j.title.trim():`Berita | ${e}`,l="";if(j?.excerpt&&(l=i(j.excerpt)),!l&&j?.description&&(l=i(j.description)),!l&&j?.summary&&(l=i(j.summary)),!l){var m;l=i((m=j?.content)?"string"==typeof m?m.trim():Array.isArray(m)?m.filter(a=>a?._type==="block"&&Array.isArray(a.children)).map(a=>a.children.map(a=>"string"==typeof a?.text?a.text:"").join("")).join(" ").replace(/\s+/g," ").trim():"":"")}l||(l=`Baca berita "${k}" selengkapnya melalui www.bma.or.id.`);let n=function(a){let b=`${f}/images/banner.png`;if("string"!=typeof a||!a.trim())return b;let c=a.trim();return c.startsWith("https://")||c.startsWith("http://")?c:`${f}${c.startsWith("/")?"":"/"}${c}`}(j?.imageUrl),o="string"==typeof j?.imageAlt&&j.imageAlt.trim()?j.imageAlt.trim():k;return console.log("========================================"),console.log("📰 BMA NEWS METADATA"),console.log("Slug:",c),console.log("Article found:",!!j),console.log("Title:",k),console.log("OG Image:",n),console.log("Canonical:",d),console.log("========================================"),{metadataBase:new URL(f),title:k,description:l,alternates:{canonical:d},robots:{index:!0,follow:!0,googleBot:{index:!0,follow:!0,"max-image-preview":"large"}},openGraph:{type:"article",title:k,description:l,url:d,siteName:e,locale:"id_ID",publishedTime:j?.publishedAt||void 0,images:[{url:n,secureUrl:n,alt:o}]},twitter:{card:"summary_large_image",title:k,description:l,images:[n]},other:{"og:image":n,"og:image:url":n,"og:image:secure_url":n,"twitter:image":n}}},"revalidate",0,0])},637699,a=>{let b=(0,a.i(211857).registerClientReference)(function(){throw Error("Attempted to call the default export of [project]/components/BlogDetailClient.tsx from the server, but it's on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/components/BlogDetailClient.tsx","default");a.s(["default",0,b])},977230,a=>{var b=a.i(637699);a.n(b)}]})(),438944,function(a){a.n(a.i(605492))}];

//# sourceMappingURL=_0jp0u9ehcobpa._.js.map