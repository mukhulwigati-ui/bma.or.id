// app/kuitansi/ReceiptPrint.tsx
'use client';

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { donationId, donationTitle, formatDate } from '@/lib/member';

const SITE_NAME = 'Baitul Maal Al Muttaqin';
const SITE_SHORT_NAME = 'BMA';
const SITE_DOMAIN = 'bma.or.id';
const SITE_LOCATION = 'Jepara';

// Satu-satunya sumber path logo (dipakai juga oleh page.tsx untuk preload).
// File harus ada di folder public/, mis. public/images/logo.png.
export const LOGO_SRC = '/images/logo.png';

// Angka ke huruf, mis. 150000 -> "seratus lima puluh ribu"
function terbilang(n: number): string {
  const satuan = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
  const gabung = (a: string, sisa: number) => (sisa ? `${a} ${terbilang(sisa)}` : a);

  if (n < 12) return satuan[n];
  if (n < 20) return `${satuan[n - 10]} belas`;
  if (n < 100) return gabung(`${satuan[Math.floor(n / 10)]} puluh`, n % 10);
  if (n < 200) return gabung('seratus', n - 100);
  if (n < 1000) return gabung(`${satuan[Math.floor(n / 100)]} ratus`, n % 100);
  if (n < 2000) return gabung('seribu', n - 1000);
  if (n < 1e6) return gabung(`${terbilang(Math.floor(n / 1e3))} ribu`, n % 1e3);
  if (n < 1e9) return gabung(`${terbilang(Math.floor(n / 1e6))} juta`, n % 1e6);
  if (n < 1e12) return gabung(`${terbilang(Math.floor(n / 1e9))} miliar`, n % 1e9);
  return gabung(`${terbilang(Math.floor(n / 1e12))} triliun`, n % 1e12);
}

const css = `
  #bma-receipt { display: none; }

  @media print {
    @page { size: A4 portrait; margin: 0; }
    html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
    body > *:not(#bma-receipt) { display: none !important; }

    #bma-receipt {
      display: block;
      box-sizing: border-box;
      padding: 14mm;
      color: #102a43;
      font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    #bma-receipt * { box-sizing: border-box; margin: 0; padding: 0; }

    #bma-receipt .card { border: 1px solid #e2e8f0; border-radius: 18px; overflow: hidden; break-inside: avoid; }

    #bma-receipt .head { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 28px 32px; background: #102a43; color: #fff; }
    #bma-receipt .brand { display: flex; align-items: center; gap: 14px; }
    #bma-receipt .logo { width: 56px; height: 56px; padding: 5px; border-radius: 14px; background: #fff; object-fit: contain; flex-shrink: 0; }
    #bma-receipt .logo-fallback { width: 56px; height: 56px; border-radius: 14px; background: #fff; color: #102a43; display: flex; align-items: center; justify-content: center; font-size: 17px; font-weight: 800; letter-spacing: 0.04em; flex-shrink: 0; }
    #bma-receipt .org { font-size: 18px; font-weight: 700; }
    #bma-receipt .site { margin-top: 4px; font-size: 11px; color: #cbd5e1; }
    #bma-receipt .doc { text-align: right; }
    #bma-receipt .doc strong { display: block; font-size: 22px; letter-spacing: 0.18em; color: #e7d5a4; }
    #bma-receipt .doc span { font-size: 11px; color: #cbd5e1; }
    #bma-receipt .gold { height: 5px; background: linear-gradient(90deg, #a37c32, #e0c37e, #a37c32); }

    #bma-receipt .body { padding: 28px 32px 32px; }

    #bma-receipt .label { font-size: 9px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: #94a3b8; }

    #bma-receipt .meta { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; }
    #bma-receipt .id { margin-top: 6px; font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 12px; word-break: break-all; }
    #bma-receipt .badge { white-space: nowrap; border: 1px solid #a7f3d0; background: #ecfdf5; color: #047857; border-radius: 999px; padding: 7px 14px; font-size: 10px; font-weight: 700; letter-spacing: 0.1em; }

    #bma-receipt .amount { margin-top: 22px; padding: 22px 24px; border-radius: 14px; background: #f7f2e7; border-left: 5px solid #a37c32; }
    #bma-receipt .value { margin-top: 8px; font-size: 36px; font-weight: 800; letter-spacing: -0.02em; }
    #bma-receipt .words { margin-top: 6px; font-size: 12px; font-style: italic; color: #64748b; }

    #bma-receipt .row { display: flex; justify-content: space-between; gap: 24px; padding: 14px 2px; border-bottom: 1px solid #eef2f6; font-size: 13px; }
    #bma-receipt .row span { color: #64748b; }
    #bma-receipt .row b { text-align: right; font-weight: 600; }
    #bma-receipt .rows { margin-top: 12px; }

    #bma-receipt .thanks { margin-top: 28px; text-align: center; }
    #bma-receipt .thanks p:first-child { font-size: 14px; font-weight: 700; }
    #bma-receipt .thanks p + p { margin: 8px auto 0; max-width: 420px; font-size: 11px; line-height: 1.7; color: #64748b; }

    #bma-receipt .foot { margin-top: 28px; padding-top: 16px; border-top: 1px dashed #cbd5e1; text-align: center; font-size: 9px; color: #94a3b8; line-height: 1.7; }
  }
`;

export default function ReceiptPrint({
  receipt,
  logoFailed = false,
}: {
  receipt: any;
  logoFailed?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  const showLogo = !logoFailed && !imgError;
  const amount = Number(receipt.amount || 0);
  const words = Math.floor(amount) > 0 ? `${terbilang(Math.floor(amount))} rupiah` : 'nol rupiah';

  return createPortal(
    <div id="bma-receipt">
      <style>{css}</style>

      <div className="card">
        <div className="head">
          <div className="brand">
            {showLogo ? (
              <img
                className="logo"
                src={LOGO_SRC}
                alt={`Logo ${SITE_SHORT_NAME}`}
                onError={() => setImgError(true)}
              />
            ) : (
              <div className="logo-fallback">{SITE_SHORT_NAME}</div>
            )}
            <div>
              <p className="org">{SITE_NAME}</p>
              <p className="site">{SITE_DOMAIN} • {SITE_LOCATION}</p>
            </div>
          </div>
          <div className="doc">
            <strong>KUITANSI</strong>
            <span>Bukti Donasi</span>
          </div>
        </div>
        <div className="gold" />

        <div className="body">
          <div className="meta">
            <div>
              <p className="label">ID Transaksi</p>
              <p className="id">{donationId(receipt) || receipt.id}</p>
            </div>
            <div className="badge">✓ BERHASIL</div>
          </div>

          <div className="amount">
            <p className="label">Nominal Donasi</p>
            <p className="value">Rp {amount.toLocaleString('id-ID')}</p>
            <p className="words">Terbilang: {words}</p>
          </div>

          <div className="rows">
            <div className="row"><span>Telah diterima dari</span><b>{receipt.donor_name || 'Hamba Allah'}</b></div>
            <div className="row"><span>Untuk program</span><b>{donationTitle(receipt)}</b></div>
            <div className="row"><span>Tanggal donasi</span><b>{formatDate(receipt.created_at)}</b></div>
          </div>

          <div className="thanks">
            <p>Jazakumullahu khairan katsiran</p>
            <p>
              Terima kasih atas donasi Anda. Semoga Allah menerima amal kebaikan ini
              dan menggantinya dengan keberkahan yang berlipat.
            </p>
          </div>

          <div className="foot">
            Kuitansi ini diterbitkan secara elektronik oleh {SITE_NAME}.<br />
            Simpan sebagai bukti pencatatan donasi Anda.
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
