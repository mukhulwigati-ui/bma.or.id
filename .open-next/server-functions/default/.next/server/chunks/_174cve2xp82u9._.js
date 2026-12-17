(()=>{"use strict";module.exports=[253138,a=>{var b=a.i(89171),c=a.i(666680),d=a.i(257459);let e=`
  _id,
  _rev,

  orderId,
  transactionId,
  casakuTransactionId,

  donorName,
  donorPhone,
  donorEmail,

  amount,
  paymentAmount,
  totalAmount,
  paidAmount,

  status,

  paymentProvider,
  gateway,
  paymentMethod,
  gatewayPaymentMethod,
  paymentVerified,

  paidAt,
  expiresAt,
  expiredAt,

  fundraiserPhone,

  campaignSlug,
  programSlug,
  slug,

  programCreditedAt,
  fundraiserCreditedAt,

  "programId": programName->_id,
  "programTitle": programName->title
`;function f(a,b){let d=Buffer.from(a,"utf8"),e=Buffer.from(b,"utf8");return d.length===e.length&&(0,c.timingSafeEqual)(d,e)}function g(a,c=200){return b.NextResponse.json(a,{status:c,headers:{"Cache-Control":"no-store, no-cache, must-revalidate, max-age=0",Pragma:"no-cache",Expires:"0"}})}function h(a,b=300){return String(a??"").trim().slice(0,b)}function i(a){return a instanceof Error?a.message:String(a)}function j(a){return h(a.casakuTransactionId||a.transactionId,250)}async function k(a,b,c){let e=0;for(let f=0;f<a.length;f++){if(Date.now()-c>=48e3){e+=a.length-f,console.warn("[CASAKU RECONCILE] Batas waktu tercapai. Sisa transaksi akan diproses pada eksekusi berikutnya.");break}let g=a[f];try{await async function(a,b){let c,e,f=h(a.orderId,250),g=j(a);if(c=h(a.paymentProvider,50).toLowerCase(),e=h(a.gateway,50).toLowerCase(),"casaku"!==c&&"casaku"!==e)throw Error("Transaksi bukan milik provider Casaku.");if(!g)throw Error("ID transaksi Casaku tidak ditemukan.");console.info("[CASAKU RECONCILE] Memeriksa transaksi:",{orderId:f,transactionId:g,status:a.status});let i=await (0,d.S)(a);b.checked++,"success"===i.status?b.paid++:"pending"===i.status?b.pending++:"failed"===i.status&&b.failed++,i.credits?.program?.credited===!0&&b.recoveredPrograms++,i.credits?.fundraiser?.credited===!0&&b.recoveredFundraisers++,console.info("[CASAKU RECONCILE] Transaksi selesai:",{orderId:f,transactionId:g,status:i.status,casakuStatus:i.casakuStatus,programCredit:i.credits?.program?.reason,fundraiserCredit:i.credits?.fundraiser?.reason})}(g,b)}catch(e){b.checked++,b.errors++;let a=i(e),c=h(g.orderId,250),d=j(g);console.error("[CASAKU RECONCILE] Gagal memproses transaksi:",{orderId:c,transactionId:d,message:a}),b.errorDetails.push({orderId:c,transactionId:d,message:a.slice(0,300)})}}return e}async function l(a){let b=Date.now();if(!function(a){let b=process.env.CRON_SECRET?.trim();if(!b)return!1;let c=a.headers.get("authorization")?.trim()??"",d=a.headers.get("x-cron-secret")?.trim()??"",e=new URL(a.url),g=e.searchParams.get("secret")?.trim()??"",h=c.match(/^Bearer\s+(.+)$/i),i=h?.[1]?.trim()??"",j=""!==i&&f(i,b),k=""!==d&&f(d,b),l=""!==g&&f(g,b);return j||k||l}(a))return g({success:!1,code:"UNAUTHORIZED",message:"Akses tidak diizinkan."},401);try{if(!process.env.CASAKU_LICENSE_KEY?.trim())return g({success:!1,code:"CASAKU_LICENSE_KEY_MISSING",message:"CASAKU_LICENSE_KEY belum dikonfigurasi di Vercel."},500);if(!process.env.CRON_SECRET?.trim())return g({success:!1,code:"CRON_SECRET_MISSING",message:"CRON_SECRET wajib dikonfigurasi di Vercel."},500);let a={checked:0,paid:0,pending:0,failed:0,errors:0,recoveredPrograms:0,recoveredFundraisers:0,errorDetails:[]},c=0,f=await async function(){return d._.fetch(`*[
      _type == "donationTransaction" &&
      status == "pending" &&
      (
        lower(paymentProvider) == "casaku" ||
        lower(gateway) == "casaku"
      ) &&
      (
        defined(casakuTransactionId) ||
        defined(transactionId)
      )
    ]
    | order(_createdAt asc)
    [0...$limit] {
      ${e}
    }`,{limit:25})}();console.info("[CASAKU RECONCILE] Pending ditemukan:",f.length),c+=await k(f,a,b);let h=Date.now()-b;if(48e3-h>2e3&&0===c){let f=await async function(){return d._.fetch(`*[
      _type == "donationTransaction" &&
      status == "success" &&
      (
        lower(paymentProvider) == "casaku" ||
        lower(gateway) == "casaku"
      ) &&
      (
        !defined(programCreditedAt) ||
        (
          defined(fundraiserPhone) &&
          fundraiserPhone != "" &&
          !defined(fundraiserCreditedAt)
        )
      )
    ]
    | order(_createdAt asc)
    [0...$limit] {
      ${e}
    }`,{limit:15})}();console.info("[CASAKU RECONCILE] Success perlu perbaikan kredit:",f.length),c+=await k(f,a,b)}let i=Date.now()-b,j={success:0===a.errors,message:0===a.errors?"Reconciliation selesai.":"Reconciliation selesai dengan beberapa error.",pendingFound:f.length,checked:a.checked,paid:a.paid,pending:a.pending,failed:a.failed,recoveredPrograms:a.recoveredPrograms,recoveredFundraisers:a.recoveredFundraisers,errorCount:a.errors,errors:a.errorDetails.slice(0,10),skippedDueToTime:c,durationMs:i,timestamp:new Date().toISOString()};return console.info("[CASAKU RECONCILE] Ringkasan:",j),g(j,a.errors>0?207:200)}catch(d){let a=i(d),c=Date.now()-b;return console.error("[CASAKU RECONCILE] Fatal error:",{message:a,durationMs:c}),g({success:!1,code:"RECONCILE_FATAL_ERROR",message:"Reconciliation gagal dijalankan. Periksa log server Vercel.",error:void 0,durationMs:c,timestamp:new Date().toISOString()},500)}}a.s(["GET",0,async function(a){return l(a)},"POST",0,async function(a){return l(a)},"dynamic",0,"force-dynamic","maxDuration",0,60,"revalidate",0,0,"runtime",0,"nodejs"])},80519,a=>{var b=a.i(747909),c=a.i(174017),d=a.i(996250),e=a.i(759756),f=a.i(561916),g=a.i(174677),h=a.i(869741),i=a.i(316795),j=a.i(487718),k=a.i(995169),l=a.i(47587),m=a.i(666012),n=a.i(650304),o=a.i(570101),p=a.i(626937),q=a.i(10372),r=a.i(193695),s=a.i(509580);a.i(52474);var t=a.i(257297);let u=new b.AppRouteRouteModule({definition:{kind:c.f.APP_ROUTE,page:"/api/payments/casaku/reconcile/route",pathname:"/api/payments/casaku/reconcile",filename:"route",bundlePath:""},distDir:".next",relativeProjectDir:"",resolvedPagePath:"[project]/app/api/payments/casaku/reconcile/route.ts",nextConfigOutput:"standalone",userland:()=>a.r(253138),...{}}),{workAsyncStorage:v,workUnitAsyncStorage:w,serverHooks:x}=u;a.s(["handler",0,async function(a,b,d){d.requestMeta&&(0,e.R)(a,d.requestMeta),u.isDev&&(0,e.i)(a,"devRequestTimingInternalsEnd",process.hrtime.bigint());let v="/api/payments/casaku/reconcile/route";v=v.replace(/\/index$/,"")||"/";let{instrumentation:w}=await u.ensureInstrumentation(a,{deferSpans:!0});return u.traceRequest(a,{tracer:(0,f.v)(),spanName:`${a.method||"GET"} ${v}`,httpTarget:a.url,instrumentation:w},(w,x)=>(async function(a,b,d,v,w,x,y){let z=await u.prepare(a,b,{srcPage:v,multiZoneDraftMode:w});if(!z)return b.statusCode=400,b.end("Bad Request"),null==d.waitUntil||d.waitUntil.call(d,Promise.resolve()),null;let{buildId:A,deploymentId:B,params:C,nextConfig:D,parsedUrl:E,isDraftMode:F,prerenderManifest:G,routerServerContext:H,isOnDemandRevalidate:I,revalidateOnlyGenerated:J,resolvedPathname:K,clientReferenceManifest:L,serverActionsManifest:M,previewProps:N}=z,O=(0,h.f)(v),P=!!G.routes[K]&&(u.isDev||(0,s.f)(K,u.cacheOwner,G.routes[K])),Q=!!(G.dynamicRoutes[O]||P);if(Q&&!F){let c=G.dynamicRoutes[O];if(c&&!1===c.fallback&&!P){if(D.adapterPath)return await (async()=>((null==H?void 0:H.render404)?await H.render404(a,b,E,!1):b.end("This page could not be found"),null))();throw new r.NoFallbackError}}let R=null;!Q||u.isDev||F||(R="/index"===(R=K)?"/":R),M&&L&&(0,g.f)({page:v,clientReferenceManifest:L,serverActionsManifest:M});let S=a.method||"GET",T=(0,f.v)(),U=!!(null==H?void 0:H.isWrappedByNextServer),V=!!(0,e.w)(a,"minimalMode"),W=(0,e.w)(a,"incrementalCache")||await u.getIncrementalCache(a,D,N,G,V);null==W||W.resetRequestCache(),globalThis.__incrementalCache=W;let X={params:C,previewProps:N,renderOpts:{experimental:{authInterrupts:!!D.experimental.authInterrupts,useCacheTimeout:D.experimental.useCacheTimeout,durableUseCacheEntries:!!D.experimental.durableUseCacheEntries},cacheComponents:!!D.cacheComponents,validationLevel:D.experimental.instantInsights.validationLevel,isDraftMode:F,incrementalCache:W,hmrRefreshHash:(0,e.w)(a,"hmrRefreshHash"),cacheLifeProfiles:D.cacheLife,staticPageGenerationTimeout:D.staticPageGenerationTimeout,waitUntil:d.waitUntil,onClose:a=>{b.closed?a():b.once("close",a)},onAfterTaskError:void 0},sharedContext:{buildId:A,deploymentId:B}},Y=new i.x(a),Z=new i.e(b),$=j.k.fromNodeNextRequest(Y,(0,j.t)(b)),_=async({previousCacheEntry:c})=>{try{if(!V&&I&&J&&!c)return b.statusCode=404,b.setHeader("x-nextjs-cache","REVALIDATED"),b.end("This page could not be found"),null;let e=null===R?await u.handle($,X):await u.prerender($,X);a.fetchMetrics=X.renderOpts.fetchMetrics;let f=X.renderOpts.pendingWaitUntil;f&&d.waitUntil&&(d.waitUntil(f),f=void 0);let g=X.renderOpts.collectedTags;if(!Q)return await (0,m.f)(Y,Z,e,f),null;{let a=await e.blob(),b=(0,o.S)(e.headers);g&&(b[q.M]=g),!b["content-type"]&&a.type&&(b["content-type"]=a.type);let c=void 0!==X.renderOpts.collectedRevalidate&&!(X.renderOpts.collectedRevalidate>=q.Q)&&X.renderOpts.collectedRevalidate,d=void 0===X.renderOpts.collectedExpire||X.renderOpts.collectedExpire>=q.Q?!1!==c&&c>0?D.expireTime:void 0:X.renderOpts.collectedExpire;return{value:{kind:t.x.APP_ROUTE,status:e.status,body:Buffer.from(await a.arrayBuffer()),headers:b},cacheControl:{revalidate:c,expire:d}}}}catch(b){throw(null==c?void 0:c.isStale)&&await u.onRequestError(a,b,{routerKind:"App Router",routePath:v,routeType:"route",revalidateReason:(0,l.f)({isStaticGeneration:null!==R,isOnDemandRevalidate:I})},!1,H),b}};U||void 0===a.url||null==x||x.setAttribute("http.target",a.url),await (async e=>{try{var g,h;let e=await u.handleResponse({req:a,nextConfig:D,cacheKey:R,routeKind:c.f.APP_ROUTE,isFallback:!1,previewProps:N,prerenderManifest:G,isRoutePPREnabled:!1,isOnDemandRevalidate:I,revalidateOnlyGenerated:J,responseGenerator:_,waitUntil:d.waitUntil,isMinimalMode:V});if(null!==e&&"error"in e)throw e.error;if(!Q)return;if((null==e||null==(g=e.value)?void 0:g.kind)!==t.x.APP_ROUTE)throw Error(`Invariant: app-route received invalid cache entry ${null==e||null==(h=e.value)?void 0:h.kind}`);V||b.setHeader("x-nextjs-cache",I?"REVALIDATED":e.isMiss?"MISS":e.isStale?"STALE":"HIT"),F&&b.setHeader("Cache-Control","private, no-cache, no-store, max-age=0, must-revalidate");let f=(0,o.G)(e.value.headers);V&&Q||f.delete(q.M),!e.cacheControl||b.getHeader("Cache-Control")||f.get("Cache-Control")||f.set("Cache-Control",(0,p.f)(e.cacheControl));let i=e.value.status||200,j=(0,n.f)(i)?null:e.value.body;await (0,m.f)(Y,Z,new Response(j,{headers:f,status:i}));return}catch(c){if(c instanceof r.NoFallbackError||await u.onRequestError(a,c,{routerKind:"App Router",routePath:O,routeType:"route",revalidateReason:(0,l.f)({isStaticGeneration:null!==R,isOnDemandRevalidate:I})},!1,H),Q)throw c;if(b.headersSent){if(e){let a=c instanceof Error?c:Error("Unknown app route error");e.recordException(a),e.setStatus({code:f.J.ERROR,message:a.message}),e.setAttribute("error.type",a.name)}b.writableEnded||b.destroyed||b.end()}else await (0,m.f)(Y,Z,new Response(null,{status:500}));return}finally{(()=>{if(!e)return;let a=b.statusCode;e.setAttributes({"http.status_code":a,"next.rsc":!1}),a&&a>=500&&(e.setStatus({code:f.J.ERROR}),e.setAttribute("error.type",a.toString()));let c=T.getRootSpanAttributes();if(!c)return;if(c.get("next.span_type")!==k.q.handleRequest)return console.warn(`Unexpected root span type '${c.get("next.span_type")}'. Please report this Next.js issue https://github.com/vercel/next.js`);let d=c.get("next.route")||O,g=`${S} ${d}`;e.setAttributes({"next.route":d,"http.route":d,"next.span_name":g}),e.updateName(g),y&&y!==e&&(y.setAttribute("http.route",d),y.updateName(g))})()}})(x)})(a,b,d,v,!1,w,x))},"patchFetch",0,function(){return(0,d.f)({workAsyncStorage:v,workUnitAsyncStorage:w})},"routeModule",0,u,"serverHooks",0,x,"workAsyncStorage",0,v,"workUnitAsyncStorage",0,w])}];})()

//# sourceMappingURL=_174cve2xp82u9._.js.map