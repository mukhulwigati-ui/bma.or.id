module.exports=[685765,a=>{"use strict";var b,c=a.i(89171),d=a.i(562894);let e="image-Tb9Ew8CXIwaY6R1kjMvI0uRR-2000x3000-jpg";function f(a){return`image-${a.split("/").slice(-1)[0]}`.replace(/\.([a-z]+)$/,"-$1")}let g=[["width","w"],["height","h"],["format","fm"],["download","dl"],["blur","blur"],["sharpen","sharp"],["invert","invert"],["orientation","or"],["minHeight","min-h"],["maxHeight","max-h"],["minWidth","min-w"],["maxWidth","max-w"],["quality","q"],["fit","fit"],["crop","crop"],["saturation","sat"],["auto","auto"],["dpr","dpr"],["pad","pad"],["frame","frame"]],h=["clip","crop","fill","fillmax","max","scale","min"],i=["top","bottom","left","right","center","focalpoint","entropy"],j=["format"];function k(a){let{apiHost:b,projectId:c,dataset:d}=a,e={baseUrl:(b||"https://api.sanity.io").replace(/^https:\/\/api\./,"https://cdn.")},f=a.resource??a["~experimental_resource"];if(f?.type==="media-library"){if("string"!=typeof f.id||0===f.id.length)throw Error('Media library clients must include an id in "resource"');return{...e,mediaLibraryId:f.id}}if(f?.type==="canvas"){if("string"!=typeof f.id||0===f.id.length)throw Error('Canvas clients must include an id in "resource"');return{...e,canvasId:f.id}}if(f?.type==="dataset"){if("string"!=typeof f.id||0===f.id.length)throw Error('Dataset clients must include an id in "resource"');let[a,b]=f.id.split(".");if(!a||!b)throw Error('Dataset resource id must be in the format "projectId.dataset", got: '+f.id);return{...e,projectId:a,dataset:b}}return{...e,projectId:c,dataset:d}}function l(a){return a&&"config"in a&&"function"==typeof a.config?k(a.config()):a&&"clientConfig"in a&&"object"==typeof a.clientConfig?k(a.clientConfig):a||{}}class m{options;constructor(a,b){this.options=a?{...a.options||{},...b||{}}:{...b||{}}}withOptions(a){return new m(this,function(a,b){let c=b.baseUrl||a.baseUrl,d={baseUrl:c};for(let a in b)b.hasOwnProperty(a)&&(d[function(a){for(let b of g){let[c,d]=b;if(a===c||a===d)return c}return a}(a)]=b[a]);return{baseUrl:c,...d}}(this.options,a))}image(a){return this.withOptions({source:a})}dataset(a){return this.withOptions({dataset:a})}projectId(a){return this.withOptions({projectId:a})}withClient(a){let b=l(a),c={...this.options};return delete c.baseUrl,delete c.projectId,delete c.dataset,delete c.mediaLibraryId,delete c.canvasId,new m(null,{...b,...c})}bg(a){return this.withOptions({bg:a})}dpr(a){return this.withOptions(a&&1!==a?{dpr:a}:{})}width(a){return this.withOptions({width:a})}height(a){return this.withOptions({height:a})}focalPoint(a,b){return this.withOptions({focalPoint:{x:a,y:b}})}maxWidth(a){return this.withOptions({maxWidth:a})}minWidth(a){return this.withOptions({minWidth:a})}maxHeight(a){return this.withOptions({maxHeight:a})}minHeight(a){return this.withOptions({minHeight:a})}size(a,b){return this.withOptions({width:a,height:b})}blur(a){return this.withOptions({blur:a})}sharpen(a){return this.withOptions({sharpen:a})}rect(a,b,c,d){return this.withOptions({rect:{left:a,top:b,width:c,height:d}})}format(a){return this.withOptions({format:a})}invert(a){return this.withOptions({invert:a})}orientation(a){return this.withOptions({orientation:a})}quality(a){return this.withOptions({quality:a})}forceDownload(a){return this.withOptions({download:a})}flipHorizontal(){return this.withOptions({flipHorizontal:!0})}flipVertical(){return this.withOptions({flipVertical:!0})}ignoreImageParams(){return this.withOptions({ignoreImageParams:!0})}fit(a){if(-1===h.indexOf(a))throw Error(`Invalid fit mode "${a}"`);return this.withOptions({fit:a})}crop(a){if(-1===i.indexOf(a))throw Error(`Invalid crop mode "${a}"`);return this.withOptions({crop:a})}saturation(a){return this.withOptions({saturation:a})}auto(a){if(-1===j.indexOf(a))throw Error(`Invalid auto mode "${a}"`);return this.withOptions({auto:a})}pad(a){return this.withOptions({pad:a})}vanityName(a){return this.withOptions({vanityName:a})}frame(a){if(1!==a)throw Error(`Invalid frame value "${a}"`);return this.withOptions({frame:a})}url(){return function(a){let b={...a||{}},c=b.source;delete b.source;let d=function(a){var b;let c;if(!a)return null;if("string"==typeof a&&(b=a,/^https?:\/\//.test(`${b}`)))c={asset:{_ref:f(a)}};else if("string"==typeof a)c={asset:{_ref:a}};else if(a&&"string"==typeof a._ref)c={asset:a};else if(a&&"string"==typeof a._id)c={asset:{_ref:a._id||""}};else if(a&&a.asset&&"string"==typeof a.asset.url)c={asset:{_ref:f(a.asset.url)}};else{if("object"!=typeof a.asset)return null;c={...a}}return a.crop&&(c.crop=a.crop),a.hotspot&&(c.hotspot=a.hotspot),function(a){if(a.crop&&a.hotspot)return a;let b={...a};return b.crop||(b.crop={left:0,top:0,bottom:0,right:0}),b.hotspot||(b.hotspot={x:.5,y:.5,height:1,width:1}),b}(c)}(c);if(!d){if(c&&"object"==typeof c&&null!==c&&c._upload&&(!c.asset||!c.asset._ref))return"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8HwQACfsD/QNViZkAAAAASUVORK5CYII=";throw Error(`Unable to resolve image URL from source (${JSON.stringify(c)})`)}let h=function(a){let[,b,c,d]=a.split("-");if(!b||!c||!d)throw Error(`Malformed asset _ref '${a}'. Expected an id like "${e}".`);let[f,g]=c.split("x"),h=+f,i=+g;if(!(isFinite(h)&&isFinite(i)))throw Error(`Malformed asset _ref '${a}'. Expected an id like "${e}".`);return{id:b,width:h,height:i,format:d}}(d.asset._ref||d.asset._id||""),i=Math.round(d.crop.left*h.width),j=Math.round(d.crop.top*h.height),k={left:i,top:j,width:Math.round(h.width-d.crop.right*h.width-i),height:Math.round(h.height-d.crop.bottom*h.height-j)},l=d.hotspot.height*h.height/2,m=d.hotspot.width*h.width/2,n=d.hotspot.x*h.width,o=d.hotspot.y*h.height;return b.rect||b.focalPoint||b.ignoreImageParams||b.crop||(b={...b,...function(a,b){let c,d=b.width,e=b.height;if(!(d&&e))return{width:d,height:e,rect:a.crop};let f=a.crop,g=a.hotspot,h=d/e;if(f.width/f.height>h){let a=Math.round(f.height),b=Math.round(a*h),d=Math.max(0,Math.round(f.top)),e=Math.max(0,Math.round(Math.round((g.right-g.left)/2+g.left)-b/2));e<f.left?e=f.left:e+b>f.left+f.width&&(e=f.left+f.width-b),c={left:e,top:d,width:b,height:a}}else{let a=f.width,b=Math.round(a/h),d=Math.max(0,Math.round(f.left)),e=Math.max(0,Math.round(Math.round((g.bottom-g.top)/2+g.top)-b/2));e<f.top?e=f.top:e+b>f.top+f.height&&(e=f.top+f.height-b),c={left:d,top:e,width:a,height:b}}return{width:d,height:e,rect:c}}({crop:k,hotspot:{left:n-m,top:o-l,right:n+m,bottom:o+l}},b)}),function(a){let b,c=(a.baseUrl||"https://cdn.sanity.io").replace(/\/+$/,""),d=a.vanityName?`/${a.vanityName}`:"",e=`${a.asset.id}-${a.asset.width}x${a.asset.height}.${a.asset.format}${d}`;b=a.mediaLibraryId?`${c}/media-libraries/${a.mediaLibraryId}/images/${e}`:a.canvasId?`${c}/images/canvases/${a.canvasId}/${e}`:`${c}/images/${a.projectId}/${a.dataset}/${e}`;let f=[];if(a.rect){let{left:b,top:c,width:d,height:e}=a.rect;(0!==b||0!==c||e!==a.asset.height||d!==a.asset.width)&&f.push(`rect=${b},${c},${d},${e}`)}a.bg&&f.push(`bg=${a.bg}`),a.focalPoint&&(f.push(`fp-x=${a.focalPoint.x}`),f.push(`fp-y=${a.focalPoint.y}`));let h=[a.flipHorizontal&&"h",a.flipVertical&&"v"].filter(Boolean).join("");return h&&f.push(`flip=${h}`),g.forEach(b=>{let[c,d]=b;"u">typeof a[c]?f.push(`${d}=${encodeURIComponent(a[c])}`):"u">typeof a[d]&&f.push(`${d}=${encodeURIComponent(a[d])}`)}),0===f.length?b:`${b}?${f.join("&")}`}({...b,asset:h})}(this.options)}toString(){return this.url()}}b=["The default export of @sanity/image-url has been deprecated. Use the named export `createImageUrlBuilder` instead."];let n={projectId:"im4qx3kd",dataset:"production",apiVersion:"2026-08-01"},o=(0,d.f)({...n,useCdn:!0,perspective:"published"}),p=(0,d.f)({...n,useCdn:!1,perspective:"published"});(0,d.f)({...n,useCdn:!1,perspective:"published",token:process.env.SANITY_API_WRITE_TOKEN,ignoreBrowserTokenWarning:!0}),new m(null,l(o));let q=process.env.SANITY_API_READ_TOKEN?.trim();o.withConfig({token:q,useCdn:!1});let r=p.withConfig({token:q,useCdn:!1});function s(a,b=0){let c=Number(a);return Number.isFinite(c)?c:b}function t(a){return"string"==typeof a?a.trim():a&&"object"==typeof a&&"string"==typeof a.current?a.current.trim():""}function u(a,b=""){return"string"==typeof a&&a.trim()||b}function v(a){return"string"==typeof a?a.trim():a&&"object"==typeof a&&"string"==typeof a._ref?a._ref.trim():""}function w(a){return u(a).toUpperCase()}function x(a){let b=a.map((a,b)=>b),c=new Map;function d(a){for(;b[a]!==a;)b[a]=b[b[a]],a=b[a];return a}return a.forEach((a,e)=>{let f,g;for(let h of(f=u(a.casakuTransactionId)||u(a.transactionId),g=w(a.orderId),[...f?["casaku:"+f]:[],...g?["order:"+g]:[]])){let a=c.get(h);if(void 0===a)c.set(h,e);else{let c=d(e),f=d(a);c!==f&&(b[Math.max(c,f)]=Math.min(c,f))}}}),a.filter((a,b)=>d(b)===b)}function y(a){let b=String(a??"").replace(/[^0-9]/g,"");return b?(b.startsWith("62")?b=`0${b.slice(2)}`:b.startsWith("8")&&(b=`0${b}`),b):""}function z(a,b){return{id:u(a?.id||a?._key,`manual-${b}`),orderId:u(a?.orderId),transactionId:u(a.transactionId),casakuTransactionId:u(a.casakuTransactionId),name:u(u(a?.name)||u(a?.donorName),"Hamba Allah"),amount:Math.max(0,s(a?.amount,0)),date:u(a?.date,"Tanggal tidak tersedia")}}function A(a){let b=u(a?.orderId);return{id:u(a?._id,b||`transaction-${Date.now()}`),orderId:b,transactionId:u(a.transactionId),casakuTransactionId:u(a.casakuTransactionId),name:u(a?.donorName,"Hamba Allah"),amount:Math.max(0,s(a?.amount,0)),date:function(a){if("string"!=typeof a||!a.trim())return"Tanggal tidak tersedia";let b=new Date(a);return Number.isNaN(b.getTime())?"Tanggal tidak tersedia":b.toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric",timeZone:"Asia/Jakarta"})}(a?.paidAt||a?._createdAt)}}let B=["rejected","blocked","inactive","suspended"];a.s(["f",0,async function(){try{let a=`
      {
        "programs":
          *[
            _type in ["program", "campaign"] && !(_id in path("drafts.**")) && coalesce(active,true) != false && defined(slug.current)
          ]
          | order(_createdAt desc)
          {
            "id": _id,
            "_id": _id,

            "_createdAt": _createdAt,
            "_updatedAt": _updatedAt,

            "slug": slug.current,

            title,

            "category": coalesce(category->title,category,"Program"),

            sectionType,

            "image": coalesce(
              image.asset->url,
              mainImage.asset->url,
              thumbnail.asset->url,
              banner.asset->url
            ),

            collectedAmount,

            collectedRaw,

            collected,

            "targetAmount": coalesce(targetAmount,targetRaw,0),

            daysLeft,

            description,

            "donors": donors[]{_key,id,orderId,transactionId,casakuTransactionId,name,donorName,amount,date},

            reports[]{_id,_key,title,date,content}
          },

        "transactions":
          *[
            _type == "donationTransaction" &&
            status == "success" && !(_id in path("drafts.**"))
          ]
          | order(_createdAt desc)
          {
            _id,

            orderId,
            transactionId,
            casakuTransactionId,

            amount,

            donorName,

            fundraiserPhone,

            _createdAt,

            paidAt,

            programId,

            "programRef": programName._ref,

            programSlug,

            slug,

            status
          },

        "fundraiserDocs":
          *[
            _type == "fundraiser" &&
            !(_id in path("drafts.**"))
          ]
          {
            name,
            phone,
            status
          }
      }
    `,b=await r.fetch(a,{},{cache:"no-store"}),d=Array.isArray(b?.programs)?b.programs:[],e=Array.isArray(b?.transactions)?b.transactions:[],f=new Map;for(let a of Array.isArray(b?.fundraiserDocs)?b.fundraiserDocs:[]){let b=y(a?.phone);b&&f.set(b,{name:u(a?.name),status:u(a?.status).toLowerCase()})}let g=d.map(a=>{let b=u(a?.id||a?._id),c=t(a?.slug),d=u(a?.title,"Program Kebaikan"),g=x(e.filter(a=>{let d=u(a?.programRef)||v(a?.programId),e=t(a?.programSlug||a?.slug);return d?!!d&&d===b:!!e&&!!c&&e===c})),h=function(a,b){let c=new Map;for(let b of a){let a=y(b?.fundraiserPhone);if(!a)continue;let d=c.get(a)||{totalAmount:0,orderIds:new Set,txCount:0},e=w(b?.orderId);if(e){if(d.orderIds.has(e)){c.set(a,d);continue}d.orderIds.add(e)}d.txCount+=1,d.totalAmount+=Math.max(0,s(b?.amount,0)),c.set(a,d)}return Array.from(c.entries()).filter(([a])=>!B.includes(b.get(a)?.status||"")).map(([a,c],d)=>({id:`fr-${d}`,name:b.get(a)?.name||"Fundraiser",phoneMasked:"",totalAmount:c.totalAmount,donorsCount:c.txCount})).sort((a,b)=>b.totalAmount-a.totalAmount)}(g,f),i=Array.isArray(a?.donors)?a.donors.map(z):[],j=x([...i,...e.filter(a=>{let d=u(a.programRef)||v(a.programId);return d?d===b:!!c&&t(a.programSlug||a.slug)===c}).map(A)]),k=new Set,l=j.filter((a,b)=>{let c=w(a?.orderId),d=u(a?.id||a?._key),e=c?`order:${c}`:d?`id:${d}`:`index:${b}`;return!k.has(e)&&(k.add(e),!0)}),m=Math.max(0,s(a?.collectedAmount??a?.collectedRaw??a?.collected??0,0)),n=Math.max(0,s(a?.targetAmount,0)),o=l.length,p=u(a?._updatedAt,a?._createdAt||new Date(0).toISOString()),q=p.replace(/[^0-9A-Za-z]/g,"").slice(0,30)||"1";return{id:b,_id:b,slug:c,title:d,category:u(a?.category,"Program"),sectionType:u(a?.sectionType,""),image:u(a?.image,"/images/banner.png"),updatedAt:p,shareVersion:q,collected:`Rp ${m.toLocaleString("id-ID")}`,collectedRaw:m,collectedAmount:m,target:n>0?`Rp ${n.toLocaleString("id-ID")}`:"Target belum ditetapkan",targetAmount:n,daysLeft:a?.daysLeft??null,description:a?.description??null,donors:l.map((a,b)=>({id:`donor-${b}`,name:u(a.name,"Hamba Allah"),amount:a.amount,date:a.date})),donorsCount:o,fundraisers:h,fundraisersCount:h.length,reports:Array.isArray(a?.reports)?a.reports:[]}});return c.NextResponse.json({success:!0,source:"Baitul Maal Al Muttaqin",count:g.length,data:g},{status:200,headers:{"Content-Type":"application/json","Cache-Control":"no-store, no-cache, must-revalidate, max-age=0",Pragma:"no-cache",Expires:"0"}})}catch(a){return console.error("🔥 BMA Sanity Programs Fetch Error:",a),c.NextResponse.json({success:!1,error:"Gagal mengambil data program."},{status:500,headers:{"Cache-Control":"no-store"}})}}],685765)}];

//# sourceMappingURL=lib_public-programs_ts_18wo7xu3_qitj._.js.map