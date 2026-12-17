module.exports=[257459,a=>{"use strict";var b=a.i(666680),c=a.i(562894),d=a.i(224389);let e=process.env.SANITY_API_VERSION?.trim()||"2026-09-24",f=process.env.SANITY_API_WRITE_TOKEN?.trim()||process.env.SANITY_API_TOKEN?.trim()||"";if(!f)throw Error("SANITY_API_WRITE_TOKEN atau SANITY_API_TOKEN belum dikonfigurasi.");let g=(0,c.f)({projectId:"ks29gg6v".trim()||"im4qx3kd",dataset:"production".trim()||"production",apiVersion:e,useCdn:!1,token:f});function h(a,b=500){return String(a??"").trim().slice(0,b)}function i(a){if(null==a||""===a)return 0;let b=Number(a);return!Number.isFinite(b)||b<0?0:b}function j(a){return h(a.casakuTransactionId||a.transactionId,250)}function k(a){return i(a.amount)}function l(a){return Array.from(new Set([a.totalAmount,a.paymentAmount,a.amount].map(i).filter(a=>a>0)))}function m(a,b){let c=l(a);if(0===c.length)throw Error("Nominal pembayaran transaksi tidak valid.");if(!c.includes(b))throw Error(`Nominal pembayaran tidak cocok. Tersimpan: ${c.join(" / ")}, Casaku: ${b}.`)}function n(a){if(!a._rev)throw Error("Revision transaksi Sanity tidak ditemukan.");return a._rev}function o(a){return a instanceof Error?a.message:String(a)}function p(a){return"success"===h(a.status,30).toLowerCase()}function q(a){if("casaku"!==h(a.paymentProvider,50).toLowerCase()&&"casaku"!==h(a.gateway,50).toLowerCase())throw Error("Transaksi ditemukan, tetapi bukan transaksi provider Casaku.")}let r=`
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

  paymentPackageName,
  paymentAppName,

  paidAt,
  expiresAt,
  expiredAt,

  fundraiserPhone,

  campaignSlug,
  programSlug,
  slug,

  programCreditedAt,
  fundraiserCreditedAt,

  lastCasakuCheckAt,

  "programId": programName->_id,
  "programTitle": programName->title
`;async function s(a){let b=h(a,250);if(!b)return null;let c=await g.fetch(`*[
        _type == "donationTransaction" &&
        casakuTransactionId == $transactionId
      ][0]{
        ${r}
      }`,{transactionId:b});return c||g.fetch(`*[
      _type == "donationTransaction" &&
      transactionId == $transactionId
    ][0]{
      ${r}
    }`,{transactionId:b})}async function t(a){let b=h(a,250);return b?g.fetch(`*[
      _type == "donationTransaction" &&
      _id == $id
    ][0]{
      ${r}
    }`,{id:b}):null}async function u(a,b){let c=h(a,250);if(!c)return;let e="https://hpzirilbnkrzcsryzdqn.supabase.co".trim(),f=process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();if(!e||!f)return void console.warn("[CASAKU] Supabase tidak disinkronkan: konfigurasi belum lengkap.");try{let a=(0,d.f)(e,f,{auth:{autoRefreshToken:!1,persistSession:!1}}),{data:g,error:h}=await a.from("donations").update({status:b}).eq("invoice_id",c).select();if(h&&h.message.includes("invoice_id")||!h&&(!g||0===g.length)){let d=await a.from("donations").update({status:b}).eq("order_id",c).select();g=d.data,h=d.error}h?console.error("[CASAKU] Supabase sync gagal:",h.message):g&&0!==g.length||console.warn("[CASAKU] Supabase: tidak ada baris donasi yang cocok untuk order:",c)}catch(a){console.error("[CASAKU] Supabase sync error:",o(a))}}async function v(a,b){if(q(a),0>=k(a))throw Error("Nominal donasi tidak valid.");if(b.amount<=0)throw Error("Casaku tidak mengembalikan nominal pembayaran. Transaksi tidak dapat diverifikasi.");m(a,b.amount);let c=await t(a._id);if(!c)throw Error("Transaksi tidak ditemukan sebelum settlement.");if(q(c),p(c))return void await u(c.orderId,"success");let d={status:"success",paymentProvider:"casaku",gateway:"casaku",paymentVerified:!0,paidAt:b.paidAt||c.paidAt||new Date().toISOString(),paidAmount:b.amount,updatedAt:new Date().toISOString()};!c.casakuTransactionId&&c.transactionId&&(d.casakuTransactionId=c.transactionId),b.packageName&&(d.paymentPackageName=b.packageName),b.appName&&(d.paymentAppName=b.appName);try{await g.patch(c._id).ifRevisionId(n(c)).set(d).commit()}catch(b){let a=await t(c._id);if(!a||!p(a))throw b;q(a)}await u(c.orderId,"success")}async function w(c){q(c);let d=await t(c._id);if(!d)throw Error("Transaksi tidak ditemukan untuk memastikan kredit.");if(q(d),!p(d))throw Error("Transaksi belum berstatus sukses. Kredit tidak dapat diproses.");let e=await async function(a){let c=await t(a._id);if(!c)throw Error("Transaksi tidak ditemukan saat credit program.");if(c.programCreditedAt)return{credited:!1,reason:"already_credited"};if(!p(c))return{credited:!1,reason:"payment_not_success"};if(!(c=await async function(a){if(a.programId)return a;let b=h(a.programSlug||a.campaignSlug||a.slug,200);if(!b)return a;let c=await async function(a){let b=h(a,200);return b?g.fetch(`*[
      _type == "program" &&
      slug.current == $slug
    ][0]{
      _id,
      _rev,
      title,
      "slug": slug.current
    }`,{slug:b}):null}(b);if(!c)return console.warn("[CASAKU] Program tidak ditemukan berdasarkan slug:",b),a;try{await g.patch(a._id).ifRevisionId(n(a)).set({programName:{_type:"reference",_ref:c._id},programSlug:b}).commit()}catch(c){let b=await t(a._id);if(!b?.programId)throw c;return b}let d=await t(a._id);if(!d)throw Error("Transaksi tidak ditemukan setelah perbaikan referensi program.");return d}(c)).programId)return{credited:!1,reason:"no_program_reference"};let d=k(c);if(d<=0)return{credited:!1,reason:"invalid_amount"};let e=j(c);if(await async function(a,b){let c=j(b),d=h(b.orderId,250);if(!c&&!d)return!1;let e=await g.fetch(`*[
      _type == "program" &&
      _id == $programId
    ][0]{
      "alreadyExists": count(
        donors[
          (
            $transactionId != "" &&
            transactionId == $transactionId
          )
          ||
          (
            $orderId != "" &&
            orderId == $orderId
          )
        ]
      ) > 0
    }`,{programId:a,transactionId:c,orderId:d});return e?.alreadyExists===!0}(c.programId,c)){try{await g.patch(c._id).ifRevisionId(n(c)).set({programCreditedAt:new Date().toISOString()}).commit()}catch(b){let a=await t(c._id);if(!a?.programCreditedAt)throw b}return{credited:!1,reason:"donor_already_exists"}}let f={_key:(0,b.randomUUID)(),_type:"verifiedDonor",name:h(c.donorName,150)||"Hamba Allah",amount:d,date:function(a){try{let b=new Date(a);if(Number.isNaN(b.getTime()))return a;return new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"short",year:"numeric",timeZone:"Asia/Jakarta"}).format(b)}catch{return a}}(c.paidAt||new Date().toISOString()),orderId:c.orderId||"",transactionId:e},i=new Date().toISOString();try{return await g.transaction().patch(c.programId,a=>a.setIfMissing({collectedAmount:0,collectedRaw:0,donors:[]}).inc({collectedAmount:d,collectedRaw:d}).append("donors",[f])).patch(c._id,a=>a.ifRevisionId(n(c)).set({programCreditedAt:i})).commit(),{credited:!0,reason:"credited"}}catch(b){let a=await t(c._id);if(a?.programCreditedAt)return{credited:!1,reason:"already_credited"};throw b}}(d);if(!(d=await t(c._id)))throw Error("Transaksi tidak ditemukan setelah kredit program.");q(d);let f=await async function(a){let b,c=await t(a._id);if(!c)throw Error("Transaksi tidak ditemukan saat credit fundraiser.");if(c.fundraiserCreditedAt)return{credited:!1,reason:"already_credited"};if(!p(c))return{credited:!1,reason:"payment_not_success"};let d=((b=h(c.fundraiserPhone,30).replace(/\D/g,"")).startsWith("62")?b=`0${b.slice(2)}`:b.startsWith("8")&&(b=`0${b}`),b);if(!d)return{credited:!1,reason:"no_fundraiser"};let e=d.startsWith("0")?`62${d.slice(1)}`:d,f=`+${e}`,i=await g.fetch(`*[
        _type == "fundraiser" &&
        (
          phone == $phone0 ||
          phone == $phone62 ||
          phone == $phonePlus62
        )
      ][0]{
        _id,
        _rev,

        phone,
        status,

        fundraiserType,
        commissionRate,
        feePercentage,

        "supportedProgramIds":
          supportedPrograms[]._ref,

        totalDanaDihimpun,
        totalTransaksiSukses,

        totalFee,
        sisaSaldoFee,
        feePaid
      }`,{phone0:d,phone62:e,phonePlus62:f});if(!i)return{credited:!1,reason:"fundraiser_not_found"};if(i.status&&"active"!==i.status)return{credited:!1,reason:"fundraiser_inactive"};if(Array.isArray(i.supportedProgramIds)&&i.supportedProgramIds.length>0&&c.programId&&!i.supportedProgramIds.includes(c.programId))return{credited:!1,reason:"program_not_supported"};let j=k(c);if(j<=0)return{credited:!1,reason:"invalid_amount"};let l=h(i.fundraiserType,30).toLowerCase(),m=10;if("bma"===l)m=20;else{let a=Number(i.commissionRate??i.feePercentage);Number.isFinite(a)&&a>0&&(m=a>=1?Math.min(100,a):100*a)}let o=Math.round(m/100*j),q=new Date().toISOString();try{return await g.transaction().patch(i._id,a=>a.setIfMissing({totalDanaDihimpun:0,totalTransaksiSukses:0,totalFee:0,sisaSaldoFee:0,feePaid:0}).inc({totalDanaDihimpun:j,totalTransaksiSukses:1,totalFee:o,sisaSaldoFee:o}).set({updatedAt:q})).patch(c._id,a=>a.ifRevisionId(n(c)).set({fundraiserCreditedAt:q,fundraiserId:i._id,fundraiserType:l||"freelance",fundraiserFeePercentage:m,fundraiserFeeAmount:o})).commit(),{credited:!0,reason:"credited",feeAmount:o}}catch(b){let a=await t(c._id);if(a?.fundraiserCreditedAt)return{credited:!1,reason:"already_credited",feeAmount:o};throw b}}(d);if(f.credited&&d.paymentVerified&&d.fundraiserPhone)try{let{notifyFundraiser:b}=await a.A(12829);await b(d._id,d.fundraiserPhone,k(d))}catch{console.warn("[FCM] Notification failed")}return{program:e,fundraiser:f}}async function x(b){q(b);let c=j(b);if(!c)throw Error("ID transaksi Casaku tidak ditemukan pada data transaksi.");let d=h(b.status,30).toLowerCase();if("success"===d)return{status:"success",casakuStatus:"success",updated:!1};let e=await async function(a){let b=process.env.CASAKU_LICENSE_KEY?.trim();if(!b)throw Error("CASAKU_LICENSE_KEY belum dikonfigurasi.");let c=h(a,250);if(!c)throw Error("ID transaksi Casaku kosong.");let d=new AbortController,e=setTimeout(()=>{d.abort()},15e3);try{let a,e,f=await fetch("https://api.casaku.id/api/generate/check-status",{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json","x-license-key":b},body:JSON.stringify({transactionId:c}),cache:"no-store",signal:d.signal}),g=await f.text();try{a=g?JSON.parse(g):null}catch{throw Error(`Respons Casaku bukan JSON valid. HTTP ${f.status}.`)}if(!f.ok){let b=h(a?.message||a?.error||a?.errors?.[0]?.message,500);throw Error(`Casaku HTTP ${f.status}: ${b||"Gagal memeriksa transaksi."}`)}if(!a||"object"!=typeof a)throw Error("Respons pemeriksaan status Casaku kosong.");if(!1===a.success||!1===a.status)throw Error(h(a.message||a.error||"Casaku menolak pemeriksaan transaksi.",500));let j=a.data&&"object"==typeof a.data?a.data:a.result&&"object"==typeof a.result?a.result:a,k=h(j.transactionId||j.transaction_id,250);if(k&&k!==c)throw Error("ID transaksi yang dikembalikan Casaku tidak cocok.");let l=function(...a){for(let b of a){let a=i(b);if(a>0)return a}return 0}(j.totalAmount,j.total_amount,j.paidAmount,j.paid_amount,j.amount),m=j.status??j.paymentStatus??j.payment_status??j.transactionStatus??j.transaction_status,n=(e=h(m,50).toLowerCase(),["paid","success","successful","settlement","settled","completed","berhasil","sukses","lunas","done"].includes(e)?"paid":["expired","expire"].includes(e)?"expired":["cancel","cancelled","canceled"].includes(e)?"cancel":["failed","failure"].includes(e)?"failed":["pending","unpaid","waiting","created","active","process","processing","menunggu"].includes(e)?"pending":null);if(!n)throw Error(`Status Casaku tidak dikenali: ${h(m,100)||"kosong"}. Transaksi tidak akan diubah.`);let o=j.paidAt||j.paid_at||j.settledAt||j.settled_at,p=j.expiredAt||j.expired_at;return{status:n,transactionId:c,amount:l,paidAt:h(o,100)||null,expiredAt:h(p,100)||null,packageName:h(j.packageName||j.package_name,150),appName:h(j.appName||j.app_name,150)}}catch(a){if(a instanceof Error&&"AbortError"===a.name)throw Error("Permintaan pemeriksaan status Casaku timeout.");throw a}finally{clearTimeout(e)}}(c);console.log("[CASAKU VERIFY] Respons Casaku:",{orderId:b.orderId,casakuTransactionId:c,casakuStatus:e.status,casakuAmount:e.amount,storedAmounts:l(b),bmaStatus:d});try{await g.patch(b._id).ifRevisionId(n(b)).set({lastCasakuCheckAt:new Date().toISOString()}).commit()}catch{}if("paid"===e.status||"success"===e.status){await v(b,e);let c=await t(b._id);if(!c)throw Error("Transaksi tidak ditemukan setelah penyesuaian sukses.");q(c);let d=await w(c);try{let{notifyDonationSuccess:b}=await a.A(962010),d=await b(c._id);console.log("[CASAKU VERIFY] Hasil WhatsApp:",{orderId:c.orderId,sent:d.sent,reason:d.reason})}catch(a){console.error("[CASAKU VERIFY] WhatsApp gagal:",o(a))}try{let{syncDonationToSheets:b}=await a.A(212124),d=await b(c._id);console.log("[CASAKU VERIFY] Hasil Google Sheets:",{orderId:c.orderId,synced:d.synced,reason:d.reason})}catch(a){console.error("[CASAKU VERIFY] Google Sheets gagal:",o(a))}return{status:"success",casakuStatus:e.status,updated:!0,credits:d}}return"expired"===e.status||"cancel"===e.status||"failed"===e.status?(await async function(a,b){q(a);let c=await t(a._id);if(!c)throw Error("Transaksi tidak ditemukan saat memperbarui status gagal.");if(q(c),p(c))return void await u(c.orderId,"success");let d={status:"expired"===b.status?"expired":"cancel"===b.status?"cancel":"failed",paymentProvider:"casaku",gateway:"casaku",updatedAt:new Date().toISOString()};b.expiredAt&&(d.expiresAt=b.expiredAt,d.expiredAt=b.expiredAt);try{await g.patch(c._id).ifRevisionId(n(c)).set(d).commit()}catch(b){let a=await t(c._id);if(a&&p(a)){q(a),await u(a.orderId,"success");return}throw b}await u(c.orderId,"failed")}(b,e),{status:e.status,casakuStatus:e.status,updated:!0}):{status:d||"pending",casakuStatus:e.status,updated:!1}}a.s(["H",0,async function(a=25){let b=await g.fetch(`*[
        _type == "donationTransaction" &&
        (
          paymentProvider == "casaku" ||
          gateway == "casaku"
        ) &&
        status == "pending" &&
        defined(casakuTransactionId) &&
        casakuTransactionId != ""
      ][0...$limit]{
        ${r}
      }`,{limit:a}),c=[],d=0,e=0,f=0,h=0,i=0;for(let a of b){d++;let b=j(a);try{let d=await x(a);"success"===d.status?(e++,c.push({orderId:a.orderId,transactionId:b,status:"success"})):["failed","expired","cancel"].includes(d.status)?(h++,c.push({orderId:a.orderId,transactionId:b,status:d.status})):(f++,c.push({orderId:a.orderId,transactionId:b,status:"pending"}))}catch(e){i++;let d=o(e);console.error(`[CASAKU RECONCILE] Gagal memeriksa transaksi ${b}:`,d),c.push({orderId:a.orderId,transactionId:b,status:"error",error:d})}}return{checked:d,paid:e,pending:f,failed:h,errors:i,results:c}},"I",0,s,"S",0,x,"_",0,g,"d",0,async function(a){let b=h(a,250);return b?g.fetch(`*[
      _type == "donationTransaction" &&
      orderId == $orderId
    ][0]{
      ${r}
    }`,{orderId:b}):null},"s",0,async function({transactionId:a,amount:b,paidAt:c,packageName:d,appName:e}){let f=h(a,250),g=i(b);if(!f)throw Error("ID transaksi Casaku dari webhook kosong.");if(g<=0)throw Error("Nominal pembayaran dari webhook tidak valid.");let j=await s(f);if(!j)throw Error("Transaksi Casaku tidak ditemukan di Sanity.");q(j),m(j,g),await v(j,{status:"paid",transactionId:f,amount:g,paidAt:h(c,100)||null,expiredAt:null,packageName:h(d,150),appName:h(e,150)});let k=await t(j._id);if(!k)throw Error("Transaksi tidak ditemukan setelah settlement webhook.");if(q(k),!p(k))throw Error("Status pembayaran belum berhasil diperbarui di Sanity.");let l=await w(k);return{success:!0,transaction:await t(k._id),credits:l}}])}];

//# sourceMappingURL=lib_payments_casaku-settlement_ts_0-4pmfmb5yazg._.js.map