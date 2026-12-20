import Link from 'next/link';
import CopyPayment from '@/app/payment/CopyPayment';
import { formatRupiah, paymentDate, getBank, type PaymentTransaction } from '@/lib/payment-view';

export const action='flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#087b65] px-4 py-3 text-center font-bold text-white hover:bg-[#05634f]';

export function MissingPayment(){
  return <main className="px-5 py-12 text-center text-[#183e32]">
    <h1 className="text-xl font-bold">Transaksi tidak ditemukan</h1>
    <p className="my-4 leading-relaxed text-slate-600">Buka tautan pembayaran lengkap atau periksa transaksi di Donasi Saya.</p>
    <Link href="/donasi-saya" className={action}>Donasi Saya</Link>
    <Link href="/bantuan" className="block py-4 font-semibold text-[#087b65]">Pusat Bantuan</Link>
  </main>;
}

export function PaymentSummary({tx,paid=false}:{tx:PaymentTransaction;paid?:boolean}){
  const method=(tx.gatewayPaymentMethod||tx.paymentMethod||'').toLowerCase();
  const total=tx.totalAmount||tx.amount||0;
  const code=total-(tx.amount||total);
  const date=paid && paymentDate(tx.paidAt);
  const rows=[
    ['Program',tx.programTitle],
    ['Metode',method==='qris'?'QRIS':getBank(tx)?.name||tx.bankName||(method?'Transfer bank':'Belum tersedia')],
    ['Verifikasi',tx.provider==='manual_fallback'?'Manual':tx.provider==='casaku'?'Casaku':''],
    ['Nominal donasi',formatRupiah(tx.amount||total)],
    ['Kode unik',code>0?formatRupiah(code):''],
    ['Total pembayaran',formatRupiah(total)],
    ['Dibayar pada',date||''],
  ];
  return <section className="my-5 rounded-2xl border border-[#dde9e2] p-4">
    <h2 className="mb-3 font-bold">Rincian transaksi</h2>
    <dl className="space-y-3 text-[15px]">
      {rows.map(([label,value])=>value?<div key={label} className="flex justify-between gap-3">
        <dt className="shrink-0 text-slate-600">{label}</dt>
        <dd className="min-w-0 break-words text-right font-semibold">{value}</dd>
      </div>:null)}
      <div className="border-t border-stone-100 pt-3">
        <dt className="text-slate-600">Nomor transaksi</dt>
        <dd className="break-all font-semibold">{tx.orderId}</dd>
        <dd><CopyPayment value={tx.orderId||''} label="Salin nomor transaksi"/></dd>
      </div>
    </dl>
  </section>;
}
