import { redirect } from 'next/navigation';
import * as QRCode from 'qrcode';
import { ChevronDown, Clock3, Download } from 'lucide-react';
import CopyPayment from './CopyPayment';
import AdminConfirmation from './AdminConfirmation';
import PaymentStatusPoller from './PaymentStatusPoller';
import PaymentCountdown from './PaymentCountdown';
import { action, MissingPayment, PaymentSummary } from '@/components/PaymentSummary';
import { ADMIN_WHATSAPP, formatRupiah, getBank, loadPayment, paymentDate, paymentState } from '@/lib/payment-view';

export const dynamic='force-dynamic';
export const metadata={title:'Pembayaran | BMA',robots:{index:false,follow:false},referrer:'no-referrer' as const};

export default async function PaymentPage({searchParams}:{searchParams:Promise<{order_id?:string}>}){
  const tx=await loadPayment((await searchParams).order_id);
  if(!tx?.orderId) return <MissingPayment/>;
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
  return <main className="bg-white px-5 pb-8 text-[#183e32]">
    <section className="-mx-5 bg-gradient-to-b from-[#e1f6ee] to-white px-5 pb-2 pt-5 text-center">
      <h1 className="text-lg font-bold">Selesaikan pembayaran</h1>
      {tx.programTitle&&<p className="mt-1 text-[15px] text-slate-600">{tx.programTitle}</p>}
      <p className="mt-4 text-[15px]">Total pembayaran</p>
      <p className="text-[30px] font-bold tracking-tight tabular-nums">{formatRupiah(total)}</p>
      <CopyPayment label="Salin nominal" value={String(total)}/>
      <p className="text-[14px] text-slate-600">{tx.amount && total>tx.amount?'Bayar sesuai total, termasuk kode unik.':'Bayar sesuai total yang tertera.'}</p>
    </section>
    {paymentDate(expiry)&&<div className="my-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#fff6df] p-3 text-[#714910]">
      <div><p className="flex items-center gap-1 text-[14px] font-bold"><Clock3 size={16}/> Batas pembayaran</p>
      <p className="mt-1 text-[14px]">{paymentDate(expiry)}</p></div>
      <PaymentCountdown expiresAt={expiry} serverNow={now}/>
    </div>}
    {qris?<section className="mt-4 text-center">
      <h2 className="font-bold">{manual?'QRIS · Konfirmasi manual':'Pindai QRIS'}</h2>
      <img src={image||'/images/qris-statis.jpeg'} alt="QRIS pembayaran donasi BMA" width={480} height={480}
        className="mx-auto my-2 h-auto w-full max-w-[244px]"/>
      <a href={image||'/images/qris-statis.jpeg'} download={image?'QRIS-BMA.png':'QRIS-BMA.jpeg'}
        className="inline-flex min-h-11 items-center gap-2 font-semibold text-[#087b65]"><Download size={18}/> Simpan QRIS</a>
    </section>:bank?<section className="my-4 rounded-2xl border border-stone-200 p-4">
      <h2 className="font-bold">Transfer ke {bank.name}</h2>
      <p className="mt-3 text-[14px] text-slate-600">Nomor rekening</p>
      <p className="break-all text-xl font-bold tabular-nums">{bank.accountNumber}</p>
      <CopyPayment label="Salin nomor rekening" value={String(bank.accountNumber)}/>
      <p className="text-[15px]">Atas nama <strong>{bank.accountName}</strong></p>
    </section>:<p role="alert" className="py-4">Rekening belum tersedia. Hubungi admin sebelum membayar.</p>}
    {manual?<div className="my-3 space-y-3">
      <p className="text-[15px] leading-relaxed">Setelah membayar, lampirkan bukti pembayaran saat menghubungi admin.</p>
      <a className={action} href={waLink} target="_blank" rel="noopener noreferrer">Konfirmasi lewat WhatsApp</a>
    </div>:tx.casakuTransactionId?<div className="my-3 text-center"><PaymentStatusPoller casakuTransactionId={tx.casakuTransactionId} initialStatus={tx.status}/></div>:null}
    <details className="group border-y border-stone-100 py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between font-bold">Cara membayar <ChevronDown size={19} className="group-open:rotate-180"/></summary>
      <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px] leading-relaxed text-slate-600">
        <li>{qris?'Buka menu QRIS di aplikasi bank atau dompet digital.':'Buka menu transfer di aplikasi bank Anda.'}</li>
        <li>{qris?'Pindai kode di atas atau pilih gambar QRIS dari galeri jika tersedia.':'Salin nomor rekening dan total pembayaran di atas.'}</li>
        <li>Periksa penerima dan nominal sebelum membayar. Simpan bukti pembayaran.</li>
      </ol>
    </details>
    <p className="mt-4 text-center text-[15px]">Jika saldo sudah terpotong, jangan bayar lagi.</p>
    <a href={'/payment?order_id='+id} className="mt-3 block rounded-xl border border-[#087b65] py-3 text-center font-bold text-[#087b65]">Cek status pembayaran</a>
    <AdminConfirmation orderId={tx.orderId} waLink={waLink}/>
    <PaymentSummary tx={tx}/>
    <a href={waLink} target="_blank" rel="noopener noreferrer" className="block py-3 text-center font-semibold text-[#087b65]">Hubungi admin</a>
  </main>;
}
