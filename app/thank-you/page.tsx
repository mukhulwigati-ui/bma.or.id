import Link from 'next/link';
import { CheckCircle2, Clock3, Heart, MessageCircle, XCircle, Share2, ReceiptText, ChevronDown, ChevronRight, History } from 'lucide-react';
import { action, MissingPayment, PaymentSummary } from '@/components/PaymentSummary';
import { ADMIN_WHATSAPP, formatRupiah, loadPayment, paymentDate, paymentState } from '@/lib/payment-view';
import { cleanPrayer, prayerError } from '@/lib/donor-prayer';

export const dynamic='force-dynamic';
export const metadata={title:'Status donasi | BMA',robots:{index:false,follow:false},referrer:'no-referrer' as const};

const views = {
  paid:['Donasi berhasil','Semoga Allah menerima amal Anda dan melimpahkan keberkahan bagi keluarga Anda. Aamiin.'],
  pending:['Menunggu pembayaran','Jika sudah membayar, periksa status sebelum melakukan transaksi lain.'],
  expired:['Waktu pembayaran habis','Jangan gunakan tagihan ini lagi. Jika saldo sudah terpotong, hubungi admin untuk pemeriksaan.'],
  cancelled:['Transaksi dibatalkan','Jika saldo sudah terpotong, hubungi admin sebelum membuat donasi baru.'],
  refunded:['Dana dikembalikan','Hubungi admin jika Anda memerlukan informasi lebih lanjut.'],
  unknown:['Status perlu diperiksa','Jangan membayar lagi. Hubungi admin dengan nomor transaksi di bawah.'],
};

export default async function ThankYouPage({searchParams}:{searchParams:Promise<{order_id?:string;invoice?:string;id?:string}>}){
  const params=await searchParams;
  const tx=await loadPayment(params.order_id||params.invoice||params.id);
  if(!tx?.orderId) return <MissingPayment/>;
  const total=tx.totalAmount||tx.amount||0;
  const status=paymentState(tx);
  const state=status==='pending'&&(!Number.isSafeInteger(total)||total<=0)?'unknown':status;
  const paid=state==='paid', pending=state==='pending';
  const Icon=paid?CheckCircle2:pending?Clock3:XCircle;
  const [title,description]=views[state];
  const campaign=tx.programSlug && !['.','..'].includes(tx.programSlug)?'/campaign/'+encodeURIComponent(tx.programSlug):'';
  const program=campaign||'/program';
  const prayer=cleanPrayer(tx.prayer);
  const contact='https://wa.me/'+ADMIN_WHATSAPP+'?text='+encodeURIComponent('Halo Admin BMA, mohon bantu cek transaksi '+tx.orderId+'.');
  const deadline=paymentDate(tx.expiresAt||tx.expiredAt);
  const confirmed=paymentDate(tx.paidAt);
  const id=encodeURIComponent(tx.orderId);
  const share='https://wa.me/?text='+encodeURIComponent('Mari dukung '+(tx.programTitle||'program BMA')+' https://www.bma.or.id'+campaign);
  return <main className="mx-auto max-w-[480px] bg-white pb-8 text-slate-900">
    <section className={'bg-gradient-to-b to-white px-4 pb-5 pt-6 text-center '+(paid?'from-emerald-50':'from-amber-50')}>
      <div className={'mx-auto mb-4 grid size-16 place-items-center rounded-full bg-white shadow-sm ring-4 '+(paid?'text-emerald-700 ring-emerald-100':'text-amber-800 ring-amber-100')}>
        <Icon size={40} strokeWidth={1.8} aria-hidden/>
      </div>
      <h1 className="text-[22px] font-bold leading-tight">{title}</h1>
      {paid && <p className="mt-2 break-words font-semibold text-emerald-800">Terima kasih, {tx.donorName?.trim()||'Hamba Allah'}!</p>}
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-slate-600">{description}</p>
    </section>
    <div className="px-4">
      <section className="mb-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="p-4">
          <p className="text-sm text-slate-600">{paid?'Nominal donasi':pending?'Total pembayaran':'Program donasi'}</p>
          {(paid||pending) && <p className="break-words text-[26px] font-bold tracking-tight text-emerald-800 tabular-nums">{formatRupiah(paid?tx.amount||total:total)}</p>}
          {tx.programTitle && <p className="mt-1 break-words font-semibold leading-snug">{tx.programTitle}</p>}
          {paid && confirmed && <p className="mt-2 text-sm text-slate-600">Dibayar pada {confirmed}</p>}
          {pending && deadline && <p className="mt-2 text-sm font-semibold text-amber-900">Bayar sebelum {deadline}</p>}
        </div>
        <details className="group border-t border-dashed border-slate-200 px-4" open={!paid && !pending}>
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold text-emerald-800">Lihat rincian transaksi <ChevronDown size={18} className="group-open:rotate-180"/></summary>
          <PaymentSummary tx={tx} paid={paid}/>
        </details>
      </section>
      {paid ? <>
        <Link href={'/kuitansi#transaksi='+id} prefetch={false} className={action}><ReceiptText size={18}/>Lihat kuitansi</Link>
        <p className="mt-2 text-center text-[13px] text-slate-600">Kuitansi tersedia untuk transaksi yang terhubung ke akun Anda.</p>
      </> : pending ? <a href={'/payment?order_id='+id} className={action}>Lanjutkan pembayaran</a>
        : <a href={contact} rel="noopener noreferrer" target="_blank" className={action}>Hubungi admin</a>}
      <Link className="mt-3 flex min-h-12 items-center justify-center gap-2 rounded-xl border border-emerald-700 font-semibold text-emerald-800" href="/donasi-saya" prefetch={false}><History size={18}/>Donasi Saya</Link>
      {paid && campaign && <section className="mt-5 rounded-2xl bg-emerald-50 p-4">
        <h2 className="flex items-center gap-2 font-bold text-emerald-900"><Heart size={18}/> Doa donatur</h2>
        {prayer&&!prayerError(prayer)?<>
          <blockquote className="mt-2 break-words leading-relaxed">{prayer}</blockquote>
          <p className="mt-2 text-sm text-slate-600">Dibagikan sebagai Hamba Allah.</p>
        </>:<p className="mt-2 text-[15px]">Mari amini doa para donatur di halaman program.</p>}
        <a href={campaign+'#doa'} className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-emerald-800"><MessageCircle size={18}/> Lihat doa program</a>
      </section>}
      <nav className="mt-4 divide-y divide-slate-100 text-[15px] font-semibold text-emerald-800">
        {paid && campaign && <a target="_blank" rel="noopener noreferrer" href={share} className="flex min-h-13 items-center gap-2"><Share2 size={17}/>Bagikan program via WhatsApp</a>}
        <Link className="flex min-h-13 items-center justify-between" href={program}>{campaign?'Kembali ke program':'Jelajahi program'}<ChevronRight size={18}/></Link>
        <Link className="flex min-h-13 items-center justify-between" href="/">Kembali ke beranda<ChevronRight size={18}/></Link>
      </nav>
    </div>
  </main>;
}
