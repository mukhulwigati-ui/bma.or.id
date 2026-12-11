'use client';

import React, { useMemo, useState } from 'react';
import {
  BriefcaseBusiness,
  CircleDollarSign,
  Coins,
  Info,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  Calculator,
} from 'lucide-react';

type ZakatType = 'penghasilan' | 'maal' | 'emas';

const SITE_NAME = 'Baitul Maal Al Muttaqin';
const SITE_SHORT_NAME = 'BMA';
const SITE_DOMAIN = 'bma.or.id';

export default function ZakatCalculator() {
  const [activeTab, setActiveTab] =
    useState<ZakatType>('penghasilan');

  const [penghasilan, setPenghasilan] =
    useState('');

  const [bonus, setBonus] =
    useState('');

  const [tabungan, setTabungan] =
    useState('');

  const [investasi, setInvestasi] =
    useState('');

  const [beratEmas, setBeratEmas] =
    useState('');

  // ============================================================
  // KONFIGURASI NISHAB
  // ============================================================
  const [hargaEmas, setHargaEmas] = useState('');
  const HARGA_EMAS = Number(hargaEmas.replace(/\./g, '')) || 0;
  const validPrice = Number.isSafeInteger(HARGA_EMAS) && HARGA_EMAS >= 1000 && HARGA_EMAS <= 10000000;
  const NISHAB_EMAS_GRAM = 85;

  const NISHAB_TAHUNAN =
    NISHAB_EMAS_GRAM * HARGA_EMAS;

  const NISHAB_BULANAN =
    Math.ceil(NISHAB_TAHUNAN / 12);

  // ============================================================
  // FORMAT RUPIAH
  // ============================================================
  const formatRupiah = (
    value: string
  ) => {
    const raw =
      value.replace(/[^0-9]/g, '').slice(0, 15);

    return raw
      ? Number(
          raw
        ).toLocaleString('id-ID')
      : '';
  };

  const getCleanNumber = (
    value: string
  ) =>
    Number(
      value.replace(/\./g, '')
    ) || 0;

  // ============================================================
  // KALKULASI
  // ============================================================
  const calculation = useMemo(() => {
    let totalWajibZakat = 0;
    let isWajib = false;
    let deskripsiNishab = '';
    let nilaiDasar = 0;

    if (
      activeTab === 'penghasilan'
    ) {
      nilaiDasar =
        getCleanNumber(
          penghasilan
        ) +
        getCleanNumber(
          bonus
        );

      isWajib =
        nilaiDasar >=
        NISHAB_BULANAN;

      totalWajibZakat =
        isWajib
          ? Math.round(
              nilaiDasar * 0.025
            )
          : 0;

      deskripsiNishab =
        `Nishab zakat penghasilan bulanan adalah Rp ${NISHAB_BULANAN.toLocaleString(
          'id-ID'
        )}, setara 1/12 dari nishab 85 gram emas.`;
    }

    if (activeTab === 'maal') {
      nilaiDasar =
        getCleanNumber(
          tabungan
        ) +
        getCleanNumber(
          investasi
        );

      isWajib =
        nilaiDasar >=
        NISHAB_TAHUNAN;

      totalWajibZakat =
        isWajib
          ? Math.round(
              nilaiDasar * 0.025
            )
          : 0;

      deskripsiNishab =
        `Nishab zakat maal tahunan adalah Rp ${NISHAB_TAHUNAN.toLocaleString(
          'id-ID'
        )}, setara 85 gram emas.`;
    }

    if (activeTab === 'emas') {
      const berat =
        Number(beratEmas.replace(',', '.')) || 0;

      nilaiDasar =
        berat * HARGA_EMAS;

      isWajib =
        berat >=
        NISHAB_EMAS_GRAM;

      totalWajibZakat =
        isWajib
          ? Math.round(
              nilaiDasar * 0.025
            )
          : 0;

      deskripsiNishab =
        `Nishab zakat emas simpanan adalah ${NISHAB_EMAS_GRAM} gram emas.`;
    }

    return {
      totalWajibZakat: validPrice ? totalWajibZakat : 0,
      isWajib: validPrice && isWajib,
      deskripsiNishab,
      nilaiDasar,
    };
  }, [
    activeTab,
    penghasilan,
    bonus,
    tabungan,
    investasi,
    beratEmas,
    NISHAB_BULANAN,
    NISHAB_TAHUNAN,
    HARGA_EMAS,
    validPrice,
  ]);

  const validWeight = /^(?:\d{1,8})(?:[.,]\d{1,2})?$/.test(beratEmas);
  const hasInput = activeTab === 'penghasilan' ? !!(penghasilan || bonus) : activeTab === 'maal' ? !!(tabungan || investasi) : validWeight;
  const ready = validPrice && hasInput;
  const {
    totalWajibZakat,
    isWajib,
    deskripsiNishab,
    nilaiDasar,
  } = calculation;

  // ============================================================
  // REDIRECT ZAKAT
  // ============================================================
  const handleRedirectZakat =
    () => {
      if (
        !ready || totalWajibZakat <= 0
      ) {
        return;
      }

      window.location.href =
        `/campaign/zakat-maal-dan-penghasilan?amount=${totalWajibZakat}`;
    };

  // ============================================================
  // TAB CONFIG
  // ============================================================
  const tabs = [
    {
      id: 'penghasilan' as ZakatType,
      title: 'Penghasilan',
      shortTitle: 'Penghasilan',
      icon: BriefcaseBusiness,
    },
    {
      id: 'maal' as ZakatType,
      title: 'Maal',
      shortTitle: 'Maal',
      icon: CircleDollarSign,
    },
    {
      id: 'emas' as ZakatType,
      title: 'Emas',
      shortTitle: 'Emas',
      icon: Coins,
    },
  ];

  return (
    <div className="w-full space-y-4">
      <label className="block text-sm font-semibold text-slate-800">Harga emas acuan per gram (Rp)<input type="text" inputMode="numeric" placeholder="Contoh: 1.500.000" value={hargaEmas} onChange={e=>setHargaEmas(formatRupiah(e.target.value))} className="mt-2 block h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base focus:border-emerald-700" /></label><p className="text-xs text-slate-600">Masukkan harga satu gram emas, bukan harga 85 gram, berdasarkan acuan terbaru BMA atau otoritas zakat. Hasil adalah estimasi; ketentuan haul dan jenis harta perlu diperhatikan.</p>{!validPrice&&<p role="status" className="text-sm">Masukkan harga emas per gram antara Rp1.000 dan Rp10.000.000. Jangan masukkan harga total 85 gram.</p>}

      {/* =====================================================
          TAB MENU
      ====================================================== */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">

        {tabs.map((tab) => {
          const Icon = tab.icon;

          const active =
            activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              onClick={() =>
                setActiveTab(
                  tab.id
                )
              }
              className={`rounded-xl px-2 py-3 transition ${
                active
                  ? 'bg-white text-[#073f2e] shadow-sm'
                  : 'text-slate-600 hover:text-slate-600'
              }`}
            >
              <div className="flex flex-col items-center gap-1.5">

                <Icon
                  className={`w-4 h-4 ${
                    active
                      ? 'text-[#a37c32]'
                      : 'text-slate-600'
                  }`}
                />

                <span className="text-xs font-bold uppercase tracking-[0.12em]">
                  {tab.shortTitle}
                </span>

              </div>
            </button>
          );
        })}

      </div>

      {/* =====================================================
          NISHAB INFO
      ====================================================== */}
      <div className="rounded-2xl border border-[#eadfca] bg-[#f7f2e7]/60 p-4">

        <div className="flex items-start gap-3">

          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#a37c32]" />

          <div>

            <p className="text-xs font-bold uppercase tracking-[0.15em] text-[#98752d]">
              Informasi Nishab
            </p>

            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              {validPrice ? deskripsiNishab : "Nishab menunggu harga emas acuan."}
            </p>

          </div>

        </div>

      </div>

      {/* =====================================================
          FORM
      ====================================================== */}
      <div className="space-y-4">

        {/* ===================================================
            PENGHASILAN
        =================================================== */}
        {activeTab ===
          'penghasilan' && (
          <>
            <div>

              <label className="block text-sm font-bold uppercase tracking-[0.13em] text-slate-600">
                Pendapatan Bulanan
              </label>

              <p className="mt-1 text-xs text-slate-600">
                Gaji pokok atau pendapatan utama
              </p>

              <div className="mt-2 flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-emerald-700"><span className="shrink-0 px-3 text-sm font-semibold text-slate-600">Rp</span>

                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="10.000.000"
                  value={
                    penghasilan
                  }
                  onChange={(e) =>
                    setPenghasilan(
                      formatRupiah(
                        e.target
                          .value
                      )
                    )
                  }
                  style={{paddingLeft: 8, border: 0, boxShadow: "none"}} className="h-12 min-w-0 flex-1 bg-transparent pr-3 text-base font-semibold text-slate-800 outline-none"
                />

              </div>

            </div>

            <div>

              <label className="block text-sm font-bold uppercase tracking-[0.13em] text-slate-600">
                Bonus / Pendapatan Lain
              </label>

              <p className="mt-1 text-xs text-slate-600">
                Opsional
              </p>

              <div className="mt-2 flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-emerald-700"><span className="shrink-0 px-3 text-sm font-semibold text-slate-600">Rp</span>

                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={bonus}
                  onChange={(e) =>
                    setBonus(
                      formatRupiah(
                        e.target
                          .value
                      )
                    )
                  }
                  style={{paddingLeft: 8, border: 0, boxShadow: "none"}} className="h-12 min-w-0 flex-1 bg-transparent pr-3 text-base font-semibold text-slate-800 outline-none"
                />

              </div>

            </div>
          </>
        )}

        {/* ===================================================
            MAAL
        =================================================== */}
        {activeTab ===
          'maal' && (
          <>
            <div>

              <label className="block text-sm font-bold uppercase tracking-[0.13em] text-slate-600">
                Uang Simpanan
              </label>

              <p className="mt-1 text-xs text-slate-600">
                Tabungan, deposito, dan uang tunai
              </p>

              <div className="mt-2 flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-emerald-700"><span className="shrink-0 px-3 text-sm font-semibold text-slate-600">Rp</span>

                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="150.000.000"
                  value={tabungan}
                  onChange={(e) =>
                    setTabungan(
                      formatRupiah(
                        e.target
                          .value
                      )
                    )
                  }
                  style={{paddingLeft: 8, border: 0, boxShadow: "none"}} className="h-12 min-w-0 flex-1 bg-transparent pr-3 text-base font-semibold text-slate-800 outline-none"
                />

              </div>

            </div>

            <div>

              <label className="block text-sm font-bold uppercase tracking-[0.13em] text-slate-600">
                Investasi & Aset Likuid
              </label>

              <p className="mt-1 text-xs text-slate-600">
                Saham, reksa dana, emas batangan, dan aset sejenis
              </p>

              <div className="mt-2 flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-emerald-700"><span className="shrink-0 px-3 text-sm font-semibold text-slate-600">Rp</span>

                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="0"
                  value={investasi}
                  onChange={(e) =>
                    setInvestasi(
                      formatRupiah(
                        e.target
                          .value
                      )
                    )
                  }
                  style={{paddingLeft: 8, border: 0, boxShadow: "none"}} className="h-12 min-w-0 flex-1 bg-transparent pr-3 text-base font-semibold text-slate-800 outline-none"
                />

              </div>

            </div>
          </>
        )}

        {/* ===================================================
            EMAS
        =================================================== */}
        {activeTab ===
          'emas' && (
          <div>

            <label className="block text-sm font-bold uppercase tracking-[0.13em] text-slate-600">
              Berat Emas Simpanan
            </label>

            <p className="mt-1 text-xs text-slate-600">
              Total emas yang dimiliki dalam gram
            </p>

            <div className="relative mt-2">

              <input
                type="text"
                inputMode="decimal"
                placeholder="90"
                value={beratEmas}
                onChange={(e) =>
                  setBeratEmas(e.target.value.slice(0, 12))
                }
                className="h-12 w-full rounded-2xl border border-slate-200 bg-[#f8f8f6] px-4 pr-16 text-base font-semibold text-slate-800 outline-none transition placeholder:text-slate-300 focus:border-[#a37c32] focus:bg-white focus:ring-4 focus:ring-[#a37c32]/8"
              />

              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-bold uppercase tracking-wider text-slate-600">
                Gram
              </span>

            </div>

          </div>
        )}

      </div>

      {/* =====================================================
          RESULT CARD
      ====================================================== */}
      <div className="relative overflow-hidden rounded-[26px] bg-[#073f2e] shadow-[0_14px_40px_rgba(16,42,67,0.14)]">

        <div className="absolute -right-12 -top-12 w-36 h-36 rounded-full border border-white/8" />

        <div className="relative z-10 p-5">

          <div className="flex items-center justify-between gap-3">

            <div className="flex items-center gap-3">

              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/10">
                <Calculator className="h-4 w-4 text-[#d7b66a]" />
              </div>

              <div>

                <p className="text-xs font-bold uppercase tracking-[0.17em] text-[#d7b66a]">
                  Hasil Perhitungan
                </p>

                <p className="mt-0.5 text-base font-bold text-white">
                  Estimasi Zakat Anda
                </p>

              </div>

            </div>

            <ShieldCheck className="h-4 w-4 text-[#d7b66a]" />

          </div>

          <div className="mt-5">

            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-200">
              {activeTab === 'penghasilan' ? 'Total penghasilan bulanan' : 'Nilai harta dihitung'}
            </p>

            <p className="mt-1 text-base font-semibold text-slate-300">
              {hasInput && (activeTab !== 'emas' || validPrice) ? `Rp ${nilaiDasar.toLocaleString('id-ID')}` : '—'}
            </p>

          </div>

          <div className="mt-4 border-t border-white/10 pt-4">

            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-200">
              {!ready && hasInput && activeTab !== 'emas' ? 'Estimasi 2,5% sebelum verifikasi nisab' : 'Besaran Zakat'}
            </p>

            <p className="mt-2 text-[28px] leading-none font-bold tracking-tight text-white">
              {ready ? `Rp ${totalWajibZakat.toLocaleString('id-ID')}` : hasInput && activeTab !== 'emas' ? `Rp ${Math.round(nilaiDasar * 0.025).toLocaleString('id-ID')}` : '—'}
            </p>

            <p className="mt-2 text-xs text-slate-200">
              Perhitungan 2,5%
            </p>

          </div>

          <div className="mt-4">

            {!ready ? (<p role="status" className="text-sm text-slate-200">{!validPrice ? "Estimasi belum menentukan kewajiban zakat. Isi harga emas per gram untuk memeriksa nisab dan mengaktifkan pembayaran." : "Isi nilai harta atau berat emas yang valid."}</p>) : isWajib ? (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-400/15 bg-emerald-400/10 p-3">

                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />

                <div>

                  <p className="text-sm font-bold text-emerald-200">
                    Telah Mencapai Nishab
                  </p>

                  <p className="mt-1 text-xs leading-relaxed text-emerald-100/70">
                    Berdasarkan data yang dimasukkan, harta Anda telah
                    mencapai batas nishab pada kalkulator ini.
                  </p>

                </div>

              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-3">

                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#d7b66a]" />

                <p className="text-xs leading-relaxed text-slate-300">
                  {activeTab === 'emas' ? `Berat emas belum mencapai 85 gram.` : `Nilai belum mencapai nisab ${activeTab === 'penghasilan' ? 'bulanan' : 'tahunan'} Rp ${(activeTab === 'penghasilan' ? NISHAB_BULANAN : NISHAB_TAHUNAN).toLocaleString('id-ID')}. Periksa kembali harga emas per gram yang Anda masukkan.`}
                </p>

              </div>
            )}

          </div>

        </div>

        <div className="h-[3px] bg-gradient-to-r from-[#a37c32] via-[#dfc27e] to-[#a37c32]" />

      </div>

      {/* =====================================================
          ACTION
      ====================================================== */}
      <button
        type="button"
        onClick={
          handleRedirectZakat
        }
        disabled={
          totalWajibZakat <= 0
        }
        className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#b08a3d] via-[#efd99d] to-[#b08a3d] text-sm font-bold uppercase tracking-[0.08em] text-[#073f2e] shadow-lg shadow-[#102a43]/10 transition hover:bg-[#173d5d] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-600 disabled:shadow-none"
      >
        <Sparkles className="h-4 w-4" />

        Tunaikan Zakat Sekarang

        <ArrowRight className="h-4 w-4" />
      </button>

      {/* =====================================================
          FOOTER NOTE
      ====================================================== */}
      <div className="text-center">

        <p className="text-xs leading-relaxed text-slate-600">
          Kalkulator zakat digital {SITE_NAME} • {SITE_DOMAIN}
        </p>

      </div>

    </div>
  );
}