import { redirect } from 'next/navigation';
import * as QRCode from 'qrcode';
import { ChevronDown, Clock3, Download } from 'lucide-react';
import CopyPayment from './CopyPayment';
import AdminConfirmation from './AdminConfirmation';
import PaymentStatusPoller from './PaymentStatusPoller';
import PaymentCountdown from './PaymentCountdown';
import { action, MissingPayment, PaymentSummary } from '@/components/PaymentSummary';
import { ADMIN_WHATSAPP, formatRupiah, getBank, paymentDate, paymentState } from '@/lib/payment-view';
import { loadPublicPayment } from '@/lib/payment-public-view';

export const dynamic='force-dynamic';
export const metadata={title:'Pembayaran | BMA',robots:{index:false,follow:false},referrer:'no-referrer' as const};

export default async function PaymentPage({searchParams}:{searchParams:Promise<{order_id?:string}>}){
  const tx=await loadPublicPayment((await searchParams).order_id);
  if(!tx?.orderId) return <MissingPayment/>;
  if(tx.access==='status-only') redirect('/thank-you?order_id='+encodeURIComponent(tx.orderId));
  const now=Date.now();
  const id=encodeURIComponent(tx.orderId);
  const total=tx.totalAmount||tx.amount||0;
  if(paymentState(tx,now)!=='pending'||!Number.isSafeInteger(total)||total<=0) redirect('/thank-you?order_id='+id);

  const qris=(tx.gatewayPaymentMethod||tx.paymentMethod||'').toLowerCase()==='qris';
  const bank=qris?null:getBank(tx);
  const expiry=tx.expiresAt||tx.expiredAt;
  let image='';
  if(qris && tx.qrString?.trim()){
    try{image=await QRCode.toDataURL(tx.qrString.trim(),{width:480,margin:4,errorCorrectionLevel:'M',type:'image/png'})}
    catch{image=''}
  }
  const manual=tx.provider==='manual_fallback'||(qris&&!image);
  const waLink='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent(
    'Halo Admin BMA, mohon periksa pembayaran donasi saya. Nomor transaksi '+tx.orderId+', total '+formatRupiah(total)+'.');
  const code=tx.amount && total>tx.amount ? total-tx.amount : 0;
  const deadline=paymentDate(expiry);
  const instructions=qris ? [
    'Buka menu QRIS di aplikasi bank atau dompet digital.',
    'Pindai kode atau pilih gambar QRIS yang sudah disimpan dari galeri.',
    image?'Cocokkan nominal dengan total di atas.':'Masukkan total pembayaran di atas jika diminta.',
    'Periksa penerima sebelum membayar dan simpan bukti pembayaran.',
  ] : [
    'Buka menu transfer di aplikasi bank Anda.',
    'Pilih '+bank?.name+' lalu masukkan nomor rekening di atas.',
    'Cocokkan nama penerima dan masukkan total pembayaran'+(code?' beserta kode unik.':'.'),
    'Periksa kembali sebelum transfer dan simpan bukti pembayaran.',
  ];
  return <main className="mx-auto max-w-[480px] bg-white pb-8 text-slate-900">
    <section className="bg-gradient-to-b from-emerald-50 to-white px-4 py-5">
      <div className="mb-2 inline-flex rounded-full bg-white px-3 py-1 text-sm font-semibold text-emerald-900">
        {!manual && tx.casakuTransactionId
          ? <PaymentStatusPoller casakuTransactionId={tx.casakuTransactionId} initialStatus={tx.status}/>
          : 'Menunggu pembayaran'}
      </div>
      <h1 className="text-xl font-bold">Selesaikan pembayaran</h1>
      {tx.programTitle && <p className="mt-1 break-words text-[15px] leading-snug text-slate-600">{tx.programTitle}</p>}
      {deadline && <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#efdfbd] bg-[#fff9ec] px-3 py-2.5 text-[#754910]">
        <div><p className="flex items-center gap-1 text-sm font-semibold"><Clock3 size={16}/> Bayar sebelum</p>
          <p className="mt-1 text-[13px]">{deadline}</p></div>
        <PaymentCountdown expiresAt={expiry} serverNow={now}/>
      </div>}
    </section>
    <section className="mx-4 rounded-2xl border border-slate-200 p-4 shadow-sm">
      <h2 className="text-[15px] font-medium text-slate-600">Total pembayaran</h2>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <strong className="select-all text-[26px] font-bold tracking-tight text-emerald-800 tabular-nums">{formatRupiah(total)}</strong>
        <CopyPayment label="Salin nominal" value={String(total)}/>
      </div>
      {code>0 && <div className="mt-2 rounded-lg bg-amber-50 p-3 text-sm leading-relaxed text-amber-950">
        Donasi {formatRupiah(tx.amount)} + kode unik <strong>{formatRupiah(code)}</strong>. Bayar tepat sesuai total di atas.
      </div>}
      <div className="mt-3 border-t border-dashed border-slate-200 pt-4">
        {qris ? <div className="text-center">
          <h3 className="font-bold">{manual?'QRIS · Konfirmasi manual':'Pindai QRIS'}</h3>
          <img src={image||'/images/qris-statis.jpeg'} alt="QRIS pembayaran donasi BMA" width={480} height={480}
            className="mx-auto my-2 h-auto w-full max-w-[244px]"/>
          <a href={image||'/images/qris-statis.jpeg'} download={image?'QRIS-BMA.png':'QRIS-BMA.jpeg'}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-emerald-50 px-4 font-semibold text-[#087b65]"><Download size={18}/> Simpan QRIS</a>
        </div> : bank ? <>
          <h3 className="font-bold">Transfer ke {bank.name}</h3>
          <p className="mt-3 text-sm text-slate-600">Nomor rekening</p>
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <strong className="select-all break-all text-xl tabular-nums">{bank.accountNumber}</strong>
            <CopyPayment label="Salin nomor rekening" value={String(bank.accountNumber)}/>
          </div>
          <p className="break-words text-sm text-slate-600">Atas nama <strong className="text-slate-900">{bank.accountName}</strong></p>
        </> : <p role="alert">Rekening belum tersedia. Hubungi admin sebelum membayar.</p>}
      </div>
    </section>
    <div className="px-4">
      {manual && (qris||bank) && <div className="mt-4 space-y-3">
        <p className="text-[15px] leading-relaxed">Setelah membayar, kirim bukti pembayaran kepada admin untuk verifikasi manual.</p>
        <a className={action} href={waLink} target="_blank" rel="noopener noreferrer">Konfirmasi lewat WhatsApp</a>
      </div>}
      {(qris||bank) && <details className="group mt-4 border-y border-slate-100 py-4">
        <summary className="flex cursor-pointer list-none items-center justify-between font-bold">Cara membayar {qris?'dengan QRIS':'lewat transfer'} <ChevronDown size={19} className="group-open:rotate-180"/></summary>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-slate-600">
          {instructions.map(line=><li key={line}>{line}</li>)}
        </ol>
      </details>}
      <p className="my-4 text-center text-sm text-slate-600">Jika saldo sudah terpotong, jangan bayar lagi.</p>
      <a href={'/payment?order_id='+id} className={manual?'block rounded-xl border border-emerald-700 py-3 text-center font-bold text-emerald-800':action}>Cek status pembayaran</a>
      <AdminConfirmation orderId={tx.orderId} waLink={waLink}/>
      <PaymentSummary tx={tx}/>
      <a href={waLink} target="_blank" rel="noopener noreferrer" className="block py-3 text-center font-semibold text-[#087b65]">Hubungi admin</a>
    </div>
  </main>;
}
