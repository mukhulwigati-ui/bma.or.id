(()=>{"use strict";module.exports=[551616,a=>{var b=a.i(89171),c=a.i(562894);let d="im4qx3kd",e="production",f=(0,c.f)({token:process.env.SANITY_API_READ_TOKEN,projectId:d,dataset:e,apiVersion:"2026-08-01",useCdn:!1,perspective:"published"});function g(a){if(!a)return"Kabar Terbaru";let b=new Date,c=new Date(a);if(Number.isNaN(c.getTime()))return"Kabar Terbaru";let d=Math.floor(Math.max(0,b.getTime()-c.getTime())/6e4),e=Math.floor(d/60),f=Math.floor(e/24),g=Math.floor(f/30),h=Math.floor(f/365);return d<1?"Baru saja":d<60?`${d} menit lalu`:e<24?`${e} jam lalu`:f<30?`${f} hari lalu`:g<12?`${g} bulan lalu`:`${h} tahun lalu`}a.s(["GET",0,async function(){try{let a=`
      *[
        _type == "news" &&
        defined(slug.current)
      ]
      | order(
          coalesce(
            publishedAt,
            _createdAt
          ) desc
        )
      [0...12] {

        "id": _id,

        "slug":
          slug.current,

        title,

        "image":
          coalesce(
            image.asset->url,
            mainImage.asset->url,
            thumbnail.asset->url,
            coverImage.asset->url,
            banner.asset->url
          ),

        "category":
          coalesce(
            category->title,
            category,
            "Kabar Terbaru"
          ),

        publishedAt,

        "createdAt":
          _createdAt,

        "updatedAt":
          _updatedAt
      }
    `,c=await f.fetch(a,{},{cache:"no-store"}),h=Array.isArray(c)?c.filter(a=>a&&a.id&&a.slug&&a.title).map(a=>{var b;let c=a.publishedAt||a.createdAt,d=(b=a.image,"string"==typeof b&&b.trim()?b.trim():"/images/placeholder.jpg");return{id:String(a.id),_id:String(a.id),slug:String(a.slug),title:String(a.title),image:d,category:a.category||"Kabar Terbaru",publishedAt:c||null,createdAt:a.createdAt||null,updatedAt:a.updatedAt||null,timeAgo:g(c),dateLabel:g(c)}}):[];return console.log("======================================"),console.log("✅ BMA NEWS API"),console.log("Project:",d),console.log("Dataset:",e),console.log("Total:",h.length),h.length>0&&console.log("Contoh gambar:",h[0].image),console.log("======================================"),b.NextResponse.json({success:!0,source:"Sanity BMA",projectId:d,dataset:e,count:h.length,data:h},{status:200,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, no-cache, must-revalidate",Pragma:"no-cache",Expires:"0"}})}catch(a){return console.error("🔥 BMA NEWS API ERROR:",a),b.NextResponse.json({success:!1,source:"Sanity BMA",projectId:d,dataset:e,count:0,data:[],error:"Gagal mengambil berita dari Sanity BMA."},{status:500,headers:{"Cache-Control":"no-store, no-cache, must-revalidate"}})}},"dynamic",0,"force-dynamic","revalidate",0,0])},198996,a=>{var b=a.i(747909),c=a.i(174017),d=a.i(996250),e=a.i(759756),f=a.i(561916),g=a.i(174677),h=a.i(869741),i=a.i(316795),j=a.i(487718),k=a.i(995169),l=a.i(47587),m=a.i(666012),n=a.i(650304),o=a.i(570101),p=a.i(626937),q=a.i(10372),r=a.i(193695),s=a.i(509580);a.i(52474);var t=a.i(257297);let u=new b.AppRouteRouteModule({definition:{kind:c.f.APP_ROUTE,page:"/api/news/route",pathname:"/api/news",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/app/api/news/route.ts",nextConfigOutput:"standalone",userland:()=>a.r(551616),...{}}),{workAsyncStorage:v,workUnitAsyncStorage:w,serverHooks:x}=u;a.s(["handler",0,async function(a,b,d){d.requestMeta&&(0,e.R)(a,d.requestMeta),u.isDev&&(0,e.i)(a,"devRequestTimingInternalsEnd",process.hrtime.bigint());let v="/api/news/route";v=v.replace(/\/index$/,"")||"/";let{instrumentation:w}=await u.ensureInstrumentation(a,{deferSpans:!0});return u.traceRequest(a,{tracer:(0,f.v)(),spanName:`${a.method||"GET"} ${v}`,httpTarget:a.url,instrumentation:w},(w,x)=>(async function(a,b,d,v,w,x,y){let z=await u.prepare(a,b,{srcPage:v,multiZoneDraftMode:w});if(!z)return b.statusCode=400,b.end("Bad Request"),null==d.waitUntil||d.waitUntil.call(d,Promise.resolve()),null;let{buildId:A,deploymentId:B,params:C,nextConfig:D,parsedUrl:E,isDraftMode:F,prerenderManifest:G,routerServerContext:H,isOnDemandRevalidate:I,revalidateOnlyGenerated:J,resolvedPathname:K,clientReferenceManifest:L,serverActionsManifest:M,previewProps:N}=z,O=(0,h.f)(v),P=!!G.routes[K]&&(u.isDev||(0,s.f)(K,u.cacheOwner,G.routes[K])),Q=!!(G.dynamicRoutes[O]||P);if(Q&&!F){let c=G.dynamicRoutes[O];if(c&&!1===c.fallback&&!P){if(D.adapterPath)return await (async()=>((null==H?void 0:H.render404)?await H.render404(a,b,E,!1):b.end("This page could not be found"),null))();throw new r.NoFallbackError}}let R=null;!Q||u.isDev||F||(R="/index"===(R=K)?"/":R),M&&L&&(0,g.f)({page:v,clientReferenceManifest:L,serverActionsManifest:M});let S=a.method||"GET",T=(0,f.v)(),U=!!(null==H?void 0:H.isWrappedByNextServer),V=!!(0,e.w)(a,"minimalMode"),W=(0,e.w)(a,"incrementalCache")||await u.getIncrementalCache(a,D,N,G,V);null==W||W.resetRequestCache(),globalThis.__incrementalCache=W;let X={params:C,previewProps:N,renderOpts:{experimental:{authInterrupts:!!D.experimental.authInterrupts,useCacheTimeout:D.experimental.useCacheTimeout,durableUseCacheEntries:!!D.experimental.durableUseCacheEntries},cacheComponents:!!D.cacheComponents,validationLevel:D.experimental.instantInsights.validationLevel,isDraftMode:F,incrementalCache:W,hmrRefreshHash:(0,e.w)(a,"hmrRefreshHash"),cacheLifeProfiles:D.cacheLife,staticPageGenerationTimeout:D.staticPageGenerationTimeout,waitUntil:d.waitUntil,onClose:a=>{b.closed?a():b.once("close",a)},onAfterTaskError:void 0},sharedContext:{buildId:A,deploymentId:B}},Y=new i.x(a),Z=new i.e(b),$=j.k.fromNodeNextRequest(Y,(0,j.t)(b)),_=async({previousCacheEntry:c})=>{try{if(!V&&I&&J&&!c)return b.statusCode=404,b.setHeader("x-nextjs-cache","REVALIDATED"),b.end("This page could not be found"),null;let e=null===R?await u.handle($,X):await u.prerender($,X);a.fetchMetrics=X.renderOpts.fetchMetrics;let f=X.renderOpts.pendingWaitUntil;f&&d.waitUntil&&(d.waitUntil(f),f=void 0);let g=X.renderOpts.collectedTags;if(!Q)return await (0,m.f)(Y,Z,e,f),null;{let a=await e.blob(),b=(0,o.S)(e.headers);g&&(b[q.M]=g),!b["content-type"]&&a.type&&(b["content-type"]=a.type);let c=void 0!==X.renderOpts.collectedRevalidate&&!(X.renderOpts.collectedRevalidate>=q.Q)&&X.renderOpts.collectedRevalidate,d=void 0===X.renderOpts.collectedExpire||X.renderOpts.collectedExpire>=q.Q?!1!==c&&c>0?D.expireTime:void 0:X.renderOpts.collectedExpire;return{value:{kind:t.x.APP_ROUTE,status:e.status,body:Buffer.from(await a.arrayBuffer()),headers:b},cacheControl:{revalidate:c,expire:d}}}}catch(b){throw(null==c?void 0:c.isStale)&&await u.onRequestError(a,b,{routerKind:"App Router",routePath:v,routeType:"route",revalidateReason:(0,l.f)({isStaticGeneration:null!==R,isOnDemandRevalidate:I})},!1,H),b}};U||void 0===a.url||null==x||x.setAttribute("http.target",a.url),await (async e=>{try{var g,h;let e=await u.handleResponse({req:a,nextConfig:D,cacheKey:R,routeKind:c.f.APP_ROUTE,isFallback:!1,previewProps:N,prerenderManifest:G,isRoutePPREnabled:!1,isOnDemandRevalidate:I,revalidateOnlyGenerated:J,responseGenerator:_,waitUntil:d.waitUntil,isMinimalMode:V});if(null!==e&&"error"in e)throw e.error;if(!Q)return;if((null==e||null==(g=e.value)?void 0:g.kind)!==t.x.APP_ROUTE)throw Error(`Invariant: app-route received invalid cache entry ${null==e||null==(h=e.value)?void 0:h.kind}`);V||b.setHeader("x-nextjs-cache",I?"REVALIDATED":e.isMiss?"MISS":e.isStale?"STALE":"HIT"),F&&b.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let f=(0,o.G)(e.value.headers);V&&Q||f.delete(q.M),!e.cacheControl||b.getHeader("Cache-Control")||f.get("Cache-Control")||f.set("Cache-Control",(0,p.f)(e.cacheControl));let i=e.value.status||200,j=(0,n.f)(i)?null:e.value.body;await (0,m.f)(Y,Z,new Response(j,{headers:f,status:i}));return}catch(c){if(c instanceof r.NoFallbackError||await u.onRequestError(a,c,{routerKind:"App Router",routePath:O,routeType:"route",revalidateReason:(0,l.f)({isStaticGeneration:null!==R,isOnDemandRevalidate:I})},!1,H),Q)throw c;if(b.headersSent){if(e){let a=c instanceof Error?c:Error("Unknown app route error");e.recordException(a),e.setStatus({code:f.J.ERROR,message:a.message}),e.setAttribute("error.type",a.name)}b.writableEnded||b.destroyed||b.end()}else await (0,m.f)(Y,Z,new Response(null,{status:500}));return}finally{(()=>{if(!e)return;let a=b.statusCode;e.setAttributes({"http.status_code":a,"next.rsc":!1}),a&&a>=500&&(e.setStatus({code:f.J.ERROR}),e.setAttribute("error.type",a.toString()));let c=T.getRootSpanAttributes();if(!c)return;if(c.get("next.span_type")!==k.q.handleRequest)return console.warn(`Unexpected root span type '${c.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let d=c.get("next.route")||O,g=`${S} ${d}`;e.setAttributes({"next.route":d,"http.route":d,"next.span_name":g}),e.updateName(g),y&&y!==e&&(y.setAttribute("http.route",d),y.updateName(g))})()}})(x)})(a,b,d,v,!1,w,x))},"patchFetch",0,function(){return(0,d.f)({workAsyncStorage:v,workUnitAsyncStorage:w})},"routeModule",0,u,"serverHooks",0,x,"workAsyncStorage",0,v,"workUnitAsyncStorage",0,w])}];})()

//# sourceMappingURL=_01yy2emo6eq1d._.js.map