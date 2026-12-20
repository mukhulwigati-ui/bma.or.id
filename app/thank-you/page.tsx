import Link from 'next/link';
import { CheckCircle2, Clock3, Heart, MessageCircle, XCircle } from 'lucide-react';
import { action, MissingPayment, PaymentSummary } from '@/components/PaymentSummary';
import { ADMIN_WHATSAPP, formatRupiah, loadPayment, paymentState } from '@/lib/payment-view';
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
  return <main className="bg-white px-5 pb-8 text-[#183e32]">
    <section className={'-mx-5 bg-gradient-to-b to-white px-5 pb-4 pt-7 text-center '+(paid?'from-[#dff6eb]':'from-[#fff5dc]')}>
      <Icon size={54} strokeWidth={1.7} className={'mx-auto mb-4 '+(paid?'text-[#087b65]':'text-[#976419]')}/>
      <h1 className="text-[24px] font-bold leading-tight">{title}</h1>
      {paid&&<p className="mt-3 text-lg font-semibold">Terima kasih, {tx.donorName?.trim()||'Hamba Allah'}.</p>}
      <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{description}</p>
      {paid&&<p className="mt-4 text-[28px] font-bold tabular-nums">{formatRupiah(tx.amount||total)}</p>}
      {tx.programTitle&&<p className="mt-1 font-semibold">{tx.programTitle}</p>}
    </section>
    {paid?<Link href="/kuitansi" prefetch={false} className={action}>Lihat daftar kuitansi</Link>
      :pending?<a href={'/payment?order_id='+encodeURIComponent(tx.orderId)} className={action}>Lanjutkan pembayaran</a>
      :<a href={contact} rel="noopener noreferrer" target="_blank" className={action}>Hubungi admin</a>}
    {paid&&campaign&&<section className="mt-5 rounded-2xl bg-[#edf8f3] p-4">
      <h2 className="flex items-center gap-2 font-bold"><Heart size={18}/> Doa donatur</h2>
      {prayer&&!prayerError(prayer)?<>
        <blockquote className="mt-2 break-words leading-relaxed">{prayer}</blockquote>
        <p className="mt-2 text-[14px] text-slate-600">Dibagikan sebagai Hamba Allah.</p>
      </>:<p className="mt-2 text-[15px]">Mari amini doa para donatur di halaman program.</p>}
      <a href={campaign+'#doa'} className="mt-2 inline-flex min-h-11 items-center gap-2 font-semibold text-[#076852]"><MessageCircle size={18}/> Lihat doa program</a>
    </section>}
    <PaymentSummary tx={tx} paid={paid}/>
    {paid&&campaign&&<a target="_blank" rel="noopener noreferrer"
      href={'https://wa.me/?text='+encodeURIComponent('Mari dukung '+(tx.programTitle||'program BMA')+' https://www.bma.or.id'+campaign)}
      className="block rounded-xl border border-[#087b65] py-3 text-center font-semibold text-[#087b65]">Bagikan program via WhatsApp</a>}
    <nav className="mt-3 divide-y divide-stone-100 text-center font-semibold text-[#087b65]">
      <Link className="block py-3" href="/donasi-saya" prefetch={false}>Donasi Saya</Link>
      <Link className="block py-3" href={program}>{campaign?'Kembali ke program':'Jelajahi program'}</Link>
      <Link className="block py-3" href="/">Kembali ke beranda</Link>
    </nav>
  </main>;
}
