module.exports=[(()=>{"use strict";return[50708,a=>{var b=a.i(907997),c=a.i(778333),d=a.i(323097),e=a.i(785978);let f=(0,a.i(892277).f)("landmark",[["path",{d:"M10 18v-7",key:"wt116b"}],["path",{d:"M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z",key:"yxxwt6"}],["path",{d:"M14 18v-7",key:"vav6t3"}],["path",{d:"M18 18v-7",key:"aexdmj"}],["path",{d:"M3 22h18",key:"8prr45"}],["path",{d:"M6 18v-7",key:"1ivflk"}]]);var g=a.i(881005),h=a.i(865310),i=a.i(660463),j=a.i(68185),k=a.i(387267),l=a.i(591677);let m="Baitul Maal Al Muttaqin",n="https://www.bma.or.id",o="Jepara",p="Jawa Tengah",q=`${n}/images/og-home.jpg`,r="Baitul Maal Al Muttaqin | Zakat, Infak, Sedekah, Wakaf & Donasi",s="Salurkan zakat, infak, sedekah, wakaf, dan donasi terbaik Anda melalui Baitul Maal Al Muttaqin. Dukung program yatim, dhuafa, santri, dakwah, pendidikan, sosial, dan kemanusiaan dari Jepara, Jawa Tengah.",t="im4qx3kd",u="production",v={metadataBase:new URL(n),title:{default:r,template:`%s | ${m}`},description:s,applicationName:m,authors:[{name:m,url:n}],creator:m,publisher:m,category:"Charity",keywords:["Baitul Maal Al Muttaqin","BMA Jepara","bma.or.id","www.bma.or.id","baitul maal jepara","lembaga zakat jepara","zakat jepara","zakat online","bayar zakat online","infak online","infaq online","sedekah online","sedekah subuh","wakaf online","donasi online","donasi yatim","donasi dhuafa","donasi santri","donasi masjid","donasi dakwah","donasi pendidikan","donasi kemanusiaan","program sosial jepara","amal jariyah"],alternates:{canonical:n,languages:{"id-ID":n}},openGraph:{type:"website",locale:"id_ID",url:n,siteName:m,title:r,description:s,images:[{url:q,secureUrl:q,width:1200,height:630,type:"image/jpeg",alt:`${m} - Menghubungkan Amanah, Menghadirkan Manfaat`}]},twitter:{card:"summary_large_image",title:r,description:s,images:[{url:q,width:1200,height:630,alt:`${m} - Menghubungkan Amanah, Menghadirkan Manfaat`}]},robots:{index:!0,follow:!0,nocache:!1,googleBot:{index:!0,follow:!0,noimageindex:!1,"max-video-preview":-1,"max-image-preview":"large","max-snippet":-1}},referrer:"origin-when-cross-origin",formatDetection:{email:!1,address:!1,telephone:!1},other:{"geo.region":"ID-JT","geo.placename":`${o}, ${p}, Indonesia`,"content-language":"id-ID","og:image":q,"og:image:secure_url":q}},w=(0,d.f)({token:process.env.SANITY_API_READ_TOKEN,projectId:t,dataset:u,apiVersion:"2026-08-01",useCdn:!1,perspective:"published"});function x(a){if(!Array.isArray(a))return[];let b=[];for(let c of a){if(!c||!c.id||!c.title||!c.slug)continue;let a=c.sectionType;("mendesak"===a||"unggulan"===a||"pilihan"===a)&&b.push({id:String(c.id),title:String(c.title),slug:String(c.slug),image:"string"==typeof c.image&&c.image.trim()?c.image:"/images/banner.png",category:"string"==typeof c.category?c.category:void 0,sectionType:a,collectedAmount:Number(c.collectedAmount??0)||0,collectedRaw:Number(c.collectedRaw??c.collectedAmount??0)||0,targetAmount:Number(c.targetAmount??0)||0,daysLeft:void 0!==c.daysLeft&&null!==c.daysLeft?Number(c.daysLeft):void 0,donorsCount:Number(c.donorsCount)>0?Number(c.donorsCount):Number(c.legacyDonorsCount)||0})}return b}a.s(["default",0,async function(){let a=[],d=[],r=[],v=[];try{let b=`
      {
        "heroBanners":
          *[
            _type in [
              "heroBanner",
              "banner"
            ] &&
            active != false
          ]
          | order(
              order asc,
              _createdAt desc
            )
          [0...10]
          {
            "id":
              _id,

            "title":
              coalesce(
                title,
                name,
                "Banner BMA"
              ),

            "imageUrl":
              coalesce(
                image.asset->url,
                banner.asset->url
              ),

            "linkUrl":
              coalesce(
                link,
                linkUrl,
                url
              )
          },


        "mendesak":
          *[
            _type == "program" &&
            sectionType == "mendesak" && coalesce(active,true) != false &&
            defined(slug.current)
          ]
          | order(
              _createdAt desc
            )
          [0...6]
          {
            "id":
              _id,

            title,

            "slug":
              slug.current,

            "image":
              coalesce(
                image.asset->url,
                mainImage.asset->url,
                thumbnail.asset->url
              ),

            "category":
              coalesce(
                category->title,
                category,
                "Program"
              ),

            sectionType,

            "collectedAmount":
              coalesce(
                collectedAmount,
                collectedRaw,
                collected,
                0
              ),

            "collectedRaw":
              coalesce(
                collectedAmount,
                collectedRaw,
                collected,
                0
              ),

            "targetAmount":
              coalesce(
                targetAmount,
                targetRaw,
                0
              ),

            daysLeft,

            "legacyDonorsCount": coalesce(count(donors), 0),

            "donorsCount":
              count(
                *[
                  _type == "donationTransaction" &&
                  status == "success" &&
                  (
                    slug == ^.slug.current ||
                    programSlug == ^.slug.current ||
                    programId == ^._id
                  )
                ]
              )
          },


        "unggulan":
          *[
            _type == "program" &&
            sectionType == "unggulan" && coalesce(active,true) != false &&
            defined(slug.current)
          ]
          | order(
              _createdAt desc
            )
          [0...6]
          {
            "id":
              _id,

            title,

            "slug":
              slug.current,

            "image":
              coalesce(
                image.asset->url,
                mainImage.asset->url,
                thumbnail.asset->url
              ),

            "category":
              coalesce(
                category->title,
                category,
                "Program"
              ),

            sectionType,

            "collectedAmount":
              coalesce(
                collectedAmount,
                collectedRaw,
                collected,
                0
              ),

            "collectedRaw":
              coalesce(
                collectedAmount,
                collectedRaw,
                collected,
                0
              ),

            "targetAmount":
              coalesce(
                targetAmount,
                targetRaw,
                0
              ),

            daysLeft,

            "legacyDonorsCount": coalesce(count(donors), 0),

            "donorsCount":
              count(
                *[
                  _type == "donationTransaction" &&
                  status == "success" &&
                  (
                    slug == ^.slug.current ||
                    programSlug == ^.slug.current ||
                    programId == ^._id
                  )
                ]
              )
          },


        "pilihan":
          *[
            _type == "program" &&
            sectionType == "pilihan" && coalesce(active,true) != false &&
            defined(slug.current)
          ]
          | order(
              _createdAt desc
            )
          [0...8]
          {
            "id":
              _id,

            title,

            "slug":
              slug.current,

            "image":
              coalesce(
                image.asset->url,
                mainImage.asset->url,
                thumbnail.asset->url
              ),

            "category":
              coalesce(
                category->title,
                category,
                "Program"
              ),

            sectionType,

            "collectedAmount":
              coalesce(
                collectedAmount,
                collectedRaw,
                collected,
                0
              ),

            "collectedRaw":
              coalesce(
                collectedAmount,
                collectedRaw,
                collected,
                0
              ),

            "targetAmount":
              coalesce(
                targetAmount,
                targetRaw,
                0
              ),

            daysLeft,

            "legacyDonorsCount": coalesce(count(donors), 0),

            "donorsCount":
              count(
                *[
                  _type == "donationTransaction" &&
                  status == "success" &&
                  (
                    slug == ^.slug.current ||
                    programSlug == ^.slug.current ||
                    programId == ^._id
                  )
                ]
              )
          }
      }
    `,e=await w.fetch(b,{},{cache:"no-store"});if(console.log("=============================================="),console.log("✅ HOMEPAGE BMA SANITY"),console.log("PROJECT ID:",t),console.log("DATASET:",u),console.log("MENDESAK:",Array.isArray(e?.mendesak)?e.mendesak.length:0),console.log("UNGGULAN:",Array.isArray(e?.unggulan)?e.unggulan.length:0),console.log("PILIHAN:",Array.isArray(e?.pilihan)?e.pilihan.length:0),console.log("=============================================="),Array.isArray(e?.heroBanners)){let b=[];for(let a of e.heroBanners)a?.id&&a?.imageUrl&&b.push({_id:String(a.id),title:a.title||"Banner BMA",imageUrl:String(a.imageUrl),linkUrl:a.linkUrl||void 0});a=b}let f=await (0,c.f)();if(!f.ok)throw Error("Program statistics unavailable");let g=await f.json();if(!Array.isArray(g.data))throw Error("Invalid program data");let h=g.data;d=x(h.filter(a=>"mendesak"===a.sectionType)),r=x(h.filter(a=>"unggulan"===a.sectionType)),v=x(h.filter(a=>"pilihan"===a.sectionType))}catch(a){console.error("=============================================="),console.error("🔥 GAGAL MENGAMBIL HOMEPAGE SANITY BMA"),console.error("PROJECT:",t),console.error("DATASET:",u),console.error(a),console.error("==============================================")}let y={"@context":"https://schema.org","@type":"Organization","@id":`${n}/#organization`,name:m,alternateName:"BMA",url:n,logo:`${n}/favicon.ico`,image:q,description:s,address:{"@type":"PostalAddress",addressLocality:o,addressRegion:p,addressCountry:"ID"}},z={"@context":"https://schema.org","@type":"WebSite","@id":`${n}/#website`,url:n,name:m,alternateName:"BMA",inLanguage:"id-ID",publisher:{"@id":`${n}/#organization`}};return(0,b.jsxs)(b.Fragment,{children:[(0,b.jsx)("script",{type:"application/ld+json",dangerouslySetInnerHTML:{__html:JSON.stringify(y)}}),(0,b.jsx)("script",{type:"application/ld+json",dangerouslySetInnerHTML:{__html:JSON.stringify(z)}}),(0,b.jsx)("main",{className:"\n        min-h-screen\n        w-full\n        overflow-x-hidden\n        bg-[#f3f3f3]\n        pb-24\n        flex\n        justify-center\n      ",children:(0,b.jsxs)("div",{className:"\n          w-full\n          max-w-[420px]\n          space-y-4\n          px-0\n          pt-2\n        ",children:[(0,b.jsx)(h.default,{initialBanners:a}),(0,b.jsxs)("section",{className:"\n            relative\n            overflow-hidden\n            border-y\n            border-[#073f2e]/20\n            bg-[#073f2e]\n            px-4\n            py-4\n            shadow-[0_2px_10px_rgba(7,63,46,0.1)]\n          ",children:[(0,b.jsx)("div",{className:"\n              pointer-events-none\n              absolute\n              -right-12\n              -top-14\n              h-32\n              w-32\n              rounded-full\n              border\n              border-white/10\n            "}),(0,b.jsx)("div",{className:"\n              pointer-events-none\n              absolute\n              -bottom-20\n              right-2\n              h-32\n              w-32\n              rounded-full\n              border\n              border-white/10\n            "}),(0,b.jsxs)("div",{className:"\n              relative\n              z-10\n              flex\n              items-center\n              gap-3.5\n            ",children:[(0,b.jsx)("div",{className:"\n                flex\n                h-11\n                w-11\n                shrink-0\n                items-center\n                justify-center\n                border\n                border-white/20\n                bg-white/10\n                shadow-sm\n              ",children:(0,b.jsx)(f,{className:"\n                  h-4.5\n                  w-4.5\n                  text-white\n                ",strokeWidth:1.8})}),(0,b.jsxs)("div",{className:"\n                min-w-0\n                flex-1\n              ",children:[(0,b.jsxs)("div",{className:"\n                  mb-1\n                  flex\n                  items-center\n                  gap-1.5\n                ",children:[(0,b.jsx)(g.f,{className:"\n                    h-3\n                    w-3\n                    text-[#d7b66a]\n                  ",strokeWidth:2.2}),(0,b.jsxs)("p",{className:"\n                    text-[10px]\n                    font-bold\n                    uppercase\n                    tracking-[0.14em]\n                    text-[#d7b66a]\n                  ",children:["BMA"," • ",o]})]}),(0,b.jsx)("h1",{className:"\n                  text-[16px]\n                  font-bold\n                  leading-tight\n                  tracking-tight\n                  text-white\n                ",children:m}),(0,b.jsx)("p",{className:"\n                  mt-1\n                  text-[11px]\n                  font-medium\n                  leading-relaxed\n                  text-slate-200\n                ",children:"Menghubungkan amanah, menghadirkan manfaat."})]})]})]}),(0,b.jsx)(i.default,{}),(0,b.jsx)("section",{className:"\n            border-y\n            border-[#d4d4d4]\n            bg-[#eeeeee]\n            px-4\n            py-3.5\n            shadow-[0_2px_10px_rgba(0,0,0,0.03)]\n          ",children:(0,b.jsxs)("div",{className:"\n              flex\n              items-start\n              gap-3\n            ",children:[(0,b.jsx)("div",{className:"\n                flex\n                h-9\n                w-9\n                shrink-0\n                items-center\n                justify-center\n                border\n                border-[#d0d0d0]\n                bg-[#f7f7f7]\n              ",children:(0,b.jsx)(e.f,{className:"\n                  h-4.5\n                  w-4.5\n                  text-[#555555]\n                ",strokeWidth:2})}),(0,b.jsxs)("div",{className:"\n                min-w-0\n                flex-1\n              ",children:[(0,b.jsx)("p",{className:"\n                  text-[13px]\n                  font-bold\n                  text-[#414141]\n                ",children:"Gerakan Kebaikan Bersama"}),(0,b.jsxs)("p",{className:"\n                  mt-1\n                  text-[11px]\n                  leading-[1.6]\n                  text-[#666666]\n                ",children:["Temukan program zakat, infak, sedekah, wakaf, pendidikan, dakwah, dan kemanusiaan melalui"," ",(0,b.jsx)("span",{className:"\n                    font-bold\n                    text-[#444444]\n                  ",children:"bma.or.id"}),"."]})]})]})}),(0,b.jsx)(j.default,{mendesak:d,unggulan:r,pilihan:v}),(0,b.jsx)(k.default,{}),(0,b.jsx)(l.default,{})]})})]})},"dynamic",0,"force-dynamic","metadata",0,v,"revalidate",0,0],50708)},834497,a=>{let b=(0,a.i(211857).registerClientReference)(function(){throw Error("Attempted to call the default export of [project]/components/Footer.tsx from the server, but it's on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/components/Footer.tsx","default");a.s(["default",0,b])},591677,a=>{var b=a.i(834497);a.n(b)},752031,a=>{let b=(0,a.i(211857).registerClientReference)(function(){throw Error("Attempted to call the default export of [project]/components/Hero.tsx from the server, but it's on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/components/Hero.tsx","default");a.s(["default",0,b])},865310,a=>{var b=a.i(752031);a.n(b)},649902,a=>{let b=(0,a.i(211857).registerClientReference)(function(){throw Error("Attempted to call the default export of [project]/components/News.tsx from the server, but it's on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/components/News.tsx","default");a.s(["default",0,b])},387267,a=>{var b=a.i(649902);a.n(b)},743649,a=>{let b=(0,a.i(211857).registerClientReference)(function(){throw Error("Attempted to call the default export of [project]/components/TotalAccumulationWidget.tsx from the server, but it's on the client. It's not possible to invoke a client function from the server, it can only be rendered as a Component or passed to props of a Client Component.")},"[project]/components/TotalAccumulationWidget.tsx","default");a.s(["default",0,b])},660463,a=>{var b=a.i(743649);a.n(b)}]})(),826030,function(a){a.n(a.i(50708))}];

//# sourceMappingURL=_1id14in1vb88h._.js.map