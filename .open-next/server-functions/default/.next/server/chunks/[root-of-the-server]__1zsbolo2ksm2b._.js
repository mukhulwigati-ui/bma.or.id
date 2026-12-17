module.exports=[832243,a=>{"use strict";var b=a.i(89171),c=a.i(562894),d=a.i(800314),e=a.i(666680);let f=(0,c.f)({projectId:"ks29gg6v",dataset:"production",apiVersion:"2026-09-24",useCdn:!1,token:process.env.SANITY_API_WRITE_TOKEN||""}),g=process.env.CASAKU_WEBHOOK_SECRET||"",h=process.env.FONNTE_TOKEN||"",i=process.env.GOOGLE_SHEET_ID||"",j="http://bdb.or.id".replace(/\/$/,"");function k(a,c=200){return b.NextResponse.json(a,{status:c,headers:{"Cache-Control":"no-store"}})}function l(a){return"string"==typeof a?a.trim():String(a??"").trim()}function m(a){let b=Number(a);return Number.isFinite(b)?b:0}a.s(["POST",0,async function(a){try{let b;if(!process.env.SANITY_API_WRITE_TOKEN)return console.error("SANITY_API_WRITE_TOKEN belum tersedia."),k({success:!1,message:"Database configuration error."},500);if(!g)return console.error("CASAKU_WEBHOOK_SECRET belum tersedia."),k({success:!1,message:"Webhook configuration error."},500);let c=await a.text();if(!c)return k({success:!1,message:"Empty webhook body."},400);let n=a.headers.get("x-casaku-signature")||"";if(!function(a,b){if(!g||!b)return!1;try{let c=(0,e.createHmac)("sha256",g).update(a,"utf8").digest(),d=b.trim();if(!/^[a-fA-F0-9]{64}$/.test(d))return!1;let f=Buffer.from(d,"hex");if(f.length!==c.length)return!1;return(0,e.timingSafeEqual)(f,c)}catch(a){return console.error("CASAKU SIGNATURE VERIFICATION ERROR:",a),!1}}(c,n))return console.warn("CASAKU WEBHOOK: INVALID SIGNATURE"),k({success:!1,message:"Invalid signature."},401);try{let a=JSON.parse(c);if(!a||"object"!=typeof a||Array.isArray(a))throw Error("Invalid payload");b=a}catch{return k({success:!1,message:"Invalid JSON payload."},400)}let o=l(b.transactionId),p=m(b.amount),q=l(b.status).toLowerCase();if(!o||o.length>250||"string"!=typeof b.transactionId)return k({success:!1,message:"Transaction ID is missing."},400);if("paid"!==q)return console.log("CASAKU STATUS DIABAIKAN:",{casakuTransactionId:o,status:q}),k({success:!0,message:"Non-paid status ignored."});if("number"!=typeof b.amount&&"string"!=typeof b.amount||!p||p<1)return k({success:!1,message:"Invalid payment amount."},400);let r=`
      *[
        _type == "donationTransaction" &&
        casakuTransactionId == $transactionId
      ][0] {
        _id,
        _rev,
        orderId,
        casakuTransactionId,
        donorName,
        donorPhone,
        amount,
        totalAmount,
        paymentMethod,
        status,
        slug,
        programSlug,
        fundraiserPhone
      }
    `,s=await f.fetch(r,{transactionId:o});if(!s)return console.error("TRANSAKSI CASAKU TIDAK DITEMUKAN:",o),k({success:!1,message:"Transaction not found."},404);let t=l(s.orderId);if(!t)return k({success:!1,message:"Internal order ID is missing."},422);let u=l(s.status).toLowerCase();if("success"===u||"paid"===u)return console.log("CASAKU TRANSACTION ALREADY PROCESSED:",t),k({success:!0,message:"Transaction already processed.",orderId:t});if("pending"!==u)return console.warn("TRANSACTION STATUS NOT ELIGIBLE:",{orderId:t,status:u}),k({success:!1,message:"Transaction is not pending."},409);let v=m(s.amount),w=m(s.totalAmount||s.amount);if(!v||p!==w)return console.error("CASAKU PAYMENT AMOUNT MISMATCH:",{orderId:t,casakuTransactionId:o,webhookAmount:p,donationAmount:v,expectedPaymentAmount:w}),k({success:!1,message:"Payment amount mismatch."},422);let x=l(s.programSlug||s.slug).toLowerCase();if(!x)return k({success:!1,message:"Program slug is missing."},422);let y=`
      *[
        _type == "program" &&
        slug.current == $slug
      ][0] {
        _id,
        title,
        collectedRaw,
        donors
      }
    `,z=await f.fetch(y,{slug:x});if(!z)return console.error("PROGRAM BMA TIDAK DITEMUKAN:",x),k({success:!1,message:"Donation program not found."},404);let A=l(s.donorName)||"Hamba Allah",B=l(s.donorPhone),C=(l(s.paymentMethod)||"qris").toUpperCase(),D=l(s.fundraiserPhone),E=new Date,F=l(b.paidAt)||E.toISOString(),G=E.toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Jakarta"}),H=E.toLocaleTimeString("id-ID",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}),I=null;if(D){let a,b,c=(b=(a=String(D??"").trim()).replace(/[^0-9]/g,"")).startsWith("0")?{phone:a,alternative:`62${b.slice(1)}`}:b.startsWith("62")?{phone:a,alternative:`0${b.slice(2)}`}:{phone:a,alternative:b};I=await f.fetch(`
          *[
            _type == "fundraiser" &&
            (
              phone == $phone ||
              phone == $alternative
            )
          ][0] {
            _id,
            name
          }
        `,{phone:c.phone,alternative:c.alternative})}let J=`donor-${t}`.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,120);try{let a=f.transaction();if(a.patch(s._id,a=>a.ifRevisionId(s._rev).set({status:"success",paidAt:F,webhookReceivedAt:E.toISOString(),gateway:"casaku"})),a.patch(z._id,a=>a.setIfMissing({collectedRaw:0,donors:[]}).inc({collectedRaw:v}).append("donors",[{_key:J,orderId:t,name:A,amount:v,date:G}])),I){let b=Math.floor(.1*v);a.patch(I._id,a=>a.setIfMissing({totalDanaDihimpun:0,sisaSaldoFee:0,totalTransaksiSukses:0}).inc({totalDanaDihimpun:v,sisaSaldoFee:b,totalTransaksiSukses:1}))}await a.commit(),console.log("BMA CASAKU SETTLEMENT BERHASIL:",{orderId:t,casakuTransactionId:o,donationAmount:v,programSlug:x,fundraiser:I?.name||"non-afiliasi"})}catch(c){let a=await f.fetch(`*[_type == "donationTransaction" && _id == $id][0] {
            status
          }`,{id:s._id}),b=l(a?.status).toLowerCase();if("success"===b||"paid"===b)return k({success:!0,message:"Transaction already processed.",orderId:t});return console.error("BMA SANITY SETTLEMENT ERROR:",c),k({success:!1,message:"Settlement failed. Please retry."},500)}return await async function(a){if(!i||!process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL||!process.env.GOOGLE_PRIVATE_KEY)return void console.warn("Google Sheets belum dikonfigurasi. Sinkronisasi dilewati.");try{let b,c=new d.google.auth.GoogleAuth({credentials:{client_email:process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL,private_key:process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g,"\n")},scopes:["https://www.googleapis.com/auth/spreadsheets"]}),e=d.google.sheets({version:"v4",auth:c}),f=((b=a.phone.replace(/[^0-9]/g,"")).startsWith("0")&&(b=`62${b.slice(1)}`),b),g=f?`=HYPERLINK("https://wa.me/${f}"; "${a.phone}")`:"-";await e.spreadsheets.values.append({spreadsheetId:i,range:"Sheet1!A:F",valueInputOption:"USER_ENTERED",requestBody:{values:[[a.date,a.orderId,a.name,g,a.amount,a.program]]}}),console.log("BMA GOOGLE SHEETS SYNC BERHASIL:",a.orderId)}catch(a){console.error("BMA GOOGLE SHEETS ERROR:",a)}}({date:G,orderId:t,name:A,phone:B,amount:v,program:l(z.title)}),await async function(a){let b;if(!h||!a.phone)return;let c=((b=String(a.phone??"").replace(/[^0-9]/g,"")).startsWith("0")&&(b=`62${b.slice(1)}`),b);if(!c)return;let d=`*DONASI BERHASIL DITERIMA* 🎉

Jazakumullah khairan, Kak *${a.name}*.

Alhamdulillah, pembayaran donasi Anda di BMA.or.id telah berhasil kami verifikasi.

📝 *No. Invoice:* ${a.orderId}
📌 *Program:* ${a.program}
💰 *Nominal:* Rp ${a.amount.toLocaleString("id-ID")}
💳 *Metode:* ${a.method}
⏰ *Tanggal:* ${a.date} - ${a.time} WIB

Semoga sedekah yang ditunaikan menjadi amal jariyah, penggugur dosa, pembuka pintu rezeki, dan membawa keberkahan bagi Anda beserta keluarga.

Aamiin ya Rabbal 'alamiin.

----------------------------
*BMA.or.id*
Platform Sedekah, Infak & Zakat Online Amanah
${j}`;try{let b=await fetch("https://api.fonnte.com/send",{method:"POST",headers:{Authorization:h},body:new URLSearchParams({target:c,message:d}),cache:"no-store",signal:AbortSignal.timeout(1e4)});if(!b.ok)return void console.error("FONNTE RESPONSE ERROR:",b.status);console.log("BMA WHATSAPP NOTIFICATION SENT:",a.orderId)}catch(a){console.error("BMA FONNTE ERROR:",a)}}({phone:B,name:A,orderId:t,program:l(z.title),amount:v,method:C,date:G,time:H}),k({success:!0,message:"Donation payment successfully processed.",orderId:t,transactionId:o,amount:v,status:"success"})}catch(a){return console.error("BMA CASAKU WEBHOOK CRITICAL ERROR:",a),k({success:!1,message:"Internal webhook processing error."},500)}},"dynamic",0,"force-dynamic","revalidate",0,0,"runtime",0,"nodejs"])},233405,(a,b,c)=>{b.exports=a.x("child_process",()=>require("child_process"))},925328,(a,b,c)=>{b.exports=a.x("http2",()=>require("http2"))},605365,(a,b,c)=>{b.exports=a.x("process",()=>require("process"))}];

//# sourceMappingURL=%5Broot-of-the-server%5D__1zsbolo2ksm2b._.js.map