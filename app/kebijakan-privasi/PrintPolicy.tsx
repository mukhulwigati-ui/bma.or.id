'use client';

import { Printer } from 'lucide-react';

export default function PrintPolicy() {
  return <button type="button" onClick={()=>window.print()}
    className="mt-2 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-[#076852] print:hidden">
    <Printer size={18}/> Cetak atau simpan PDF
  </button>;
}
