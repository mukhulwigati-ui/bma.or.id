module.exports=[468603,a=>{"use strict";var b=a.i(666680),c=a.i(257459);let d="https://oauth2.googleapis.com/token",e=["Tanggal","Order ID","ID Transaksi Casaku","Nama Donatur","Telepon","Email","Program","Nominal","Metode","Fundraiser","Fee Fundraiser","Status"];function f(a,b=500){return String(a??"").trim().slice(0,b)}function g(a){return a instanceof Error?a.message:String(a)}function h(a){return Buffer.from(a,"utf8").toString("base64url")}let i=null;async function j(a,b,c={}){let d=await fetch(b,{method:c.method||"GET",headers:{Authorization:`Bearer ${a}`,"Content-Type":"application/json"},body:void 0===c.body?void 0:JSON.stringify(c.body),cache:"no-store",signal:AbortSignal.timeout(15e3)}),e=await d.text(),g=null;try{g=e?JSON.parse(e):null}catch{}if(!d.ok)throw Error(`Google Sheets HTTP ${d.status}: ${f(g?.error?.message||e,300)}`);return g}async function k(a){return c._.fetch(`*[
      _type == "donationTransaction" &&
      _id == $id
    ][0]{
      _id,
      _rev,

      orderId,
      casakuTransactionId,
      transactionId,

      donorName,
      donorPhone,
      donorEmail,

      amount,
      paidAmount,
      status,
      paymentMethod,
      paidAt,

      "programTitle": programName->title,

      fundraiserPhone,
      fundraiserFeeAmount,

      sheetsSyncStatus,
      sheetsSyncedAt,
      sheetsSyncingAt
    }`,{id:a})}a.s(["syncDonationToSheets",0,async function(a){try{let o=function(){let a=process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim()||process.env.GOOGLE_SHEET_ID?.trim()||"",b=process.env.GOOGLE_SHEETS_TAB?.trim()||process.env.GOOGLE_SHEET_TAB?.trim()||"Donasi",c=process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim()||"",d=process.env.GOOGLE_PRIVATE_KEY||"",e=process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()||"";if(e)try{let a=JSON.parse(e);c=c||f(a.client_email,300),d=d||String(a.private_key||"")}catch{console.error("[CASAKU SHEETS] GOOGLE_SERVICE_ACCOUNT_JSON bukan JSON valid.")}return(d=d.trim().replace(/^"|"$/g,"").replace(/\\n/g,"\n"),a&&c&&d)?{spreadsheetId:a,tab:b,email:c,privateKey:d}:null}();if(!o)return{synced:!1,reason:"sheets_not_configured"};let p=await k(a);if(!p)return{synced:!1,reason:"transaction_not_found"};if("success"!==f(p.status,30).toLowerCase())return{synced:!1,reason:"payment_not_success"};if(!f(p.orderId,250))return{synced:!1,reason:"order_id_missing"};if(p.sheetsSyncedAt)return{synced:!1,reason:"already_synced"};let q=p.sheetsSyncingAt?new Date(p.sheetsSyncingAt).getTime():0;if("syncing"===p.sheetsSyncStatus&&q>0&&Date.now()-q<3e5)return{synced:!1,reason:"sync_in_progress"};if(!p._rev)return{synced:!1,reason:"revision_missing"};try{await c._.patch(p._id).ifRevisionId(p._rev).set({sheetsSyncStatus:"syncing",sheetsSyncingAt:new Date().toISOString(),sheetsSyncError:""}).commit()}catch{let a=await k(p._id);if(a?.sheetsSyncedAt)return{synced:!1,reason:"already_synced"};return{synced:!1,reason:"sheets_lock_conflict"}}try{var l,m,n;let a,g=await async function(a){if(i&&i.expiresAt-6e4>Date.now())return i.value;let c=Math.floor(Date.now()/1e3),e=h(JSON.stringify({alg:"RS256",typ:"JWT"})),g=h(JSON.stringify({iss:a.email,scope:"https://www.googleapis.com/auth/spreadsheets",aud:d,iat:c,exp:c+3600})),j=`${e}.${g}`,k=(0,b.createSign)("RSA-SHA256").update(j).sign(a.privateKey).toString("base64url"),l=await fetch(d,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:`${j}.${k}`}).toString(),cache:"no-store",signal:AbortSignal.timeout(15e3)}),m=await l.text(),n=null;try{n=m?JSON.parse(m):null}catch{}if(!l.ok||!n?.access_token)throw Error(`Token Google gagal (HTTP ${l.status}): ${f(n?.error_description||n?.error||m,300)}`);return(i={value:String(n.access_token),expiresAt:Date.now()+1e3*Number(n.expires_in||3600)}).value}(o),k=(l=o.tab,`'${l.replace(/'/g,"''")}'`),q=`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(o.spreadsheetId)}`,r=await j(g,`${q}/values/${encodeURIComponent(`${k}!B:B`)}`),s=Array.isArray(r?.values)?r.values.map(a=>f(a?.[0],250)):[],t=`${q}/values/${encodeURIComponent(`${k}!A:L`)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;0===s.length&&await j(g,t,{method:"POST",body:{values:[e]}});let u=f(p.orderId,250),v=s.indexOf(u);if(v>=0)a=v+1;else{let b,c;n=await j(g,t,{method:"POST",body:{values:[[(b=new Date(m=p.paidAt||new Date().toISOString()),Number.isNaN(b.getTime())?m:new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Jakarta"}).format(b)),f(p.orderId,250),f(p.casakuTransactionId||p.transactionId,250),f(p.donorName,150)||"Hamba Allah",f(p.donorPhone,30),f(p.donorEmail,200),f(p.programTitle,200),Number(p.amount||0),f(p.paymentMethod,50),f(p.fundraiserPhone,30),Number(p.fundraiserFeeAmount||0),"success"]]}}),a=(c=String(n?.updates?.updatedRange||"").match(/!([A-Z]+)(\d+)/))?Number(c[2]):void 0}return await c._.patch(p._id).set({sheetsSyncStatus:"synced",sheetsSyncedAt:new Date().toISOString(),sheetsSyncingAt:"",sheetsSyncError:"",...a?{sheetsRow:a}:{}}).commit(),{synced:!0,reason:"synced",row:a}}catch(b){let a=g(b);return console.error("[CASAKU SHEETS] Gagal menulis ke Google Sheets:",{orderId:p.orderId,error:a}),await async function(a,b){try{await c._.patch(a).set({sheetsSyncStatus:"failed",sheetsSyncingAt:"",sheetsSyncError:f(b,500)}).commit()}catch(a){console.error("[CASAKU SHEETS] Gagal menyimpan status kegagalan:",g(a))}}(p._id,a),{synced:!1,reason:"sheets_write_failed"}}}catch(a){return console.error("[CASAKU SHEETS] Kesalahan internal:",g(a)),{synced:!1,reason:"sheets_internal_error"}}}])}];

//# sourceMappingURL=lib_payments_casaku-sheets_ts_1xv7w_bzq9o9i._.js.map