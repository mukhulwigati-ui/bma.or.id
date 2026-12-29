import { defineField, defineType } from 'sanity';

export default defineType({
  name: 'donationTransaction',
  title: 'Transaksi Donasi (Casaku)',
  type: 'document',
  readOnly: ({document})=>document?.bmaStorageArchived===true,

  fields: [
    defineField({name:'bmaStorageArchived',title:'Arsip privat',type:'boolean',hidden:true,readOnly:true}),
    defineField({name:'bmaLegacyId',title:'ID riwayat',type:'string',hidden:true,readOnly:true}),
    // =========================================================
    // IDENTITAS TRANSAKSI
    // =========================================================

    defineField({
      name: 'orderId',
      title: 'Order ID / Nomor Invoice',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'transactionId',
      title: 'ID Transaksi Gateway (Legacy)',
      type: 'string',
      readOnly: true,
      description: 'Field kompatibilitas untuk transaksi gateway lama.',
    }),

    defineField({
      name: 'casakuTransactionId',
      title: 'ID Transaksi Casaku',
      type: 'string',
      readOnly: true,
    }),

    // =========================================================
    // DATA DONATUR
    // =========================================================

    defineField({
      name: 'donorName',
      title: 'Nama Donatur',
      type: 'string',
    }),

    defineField({
      name: 'donorPhone',
      title: 'Nomor WhatsApp Donatur',
      type: 'string',
    }),

    defineField({
      name: 'donorEmail',
      title: 'Email Donatur',
      type: 'string',
    }),

    // =========================================================
    // PROGRAM DONASI
    // =========================================================

    defineField({
      name: 'programName',
      title: 'Nama Program / Kampanye',
      type: 'reference',
      to: [{ type: 'program' }],
    }),

    defineField({
      name: 'programSlug',
      title: 'Slug Program',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'slug',
      title: 'Slug Campaign (Legacy)',
      type: 'string',
      readOnly: true,
    }),

    // =========================================================
    // NOMINAL
    // =========================================================

    defineField({
      name: 'amount',
      title: 'Nominal Donasi',
      type: 'number',
      readOnly: true,
    }),

    defineField({
      name: 'paymentAmount',
      title: 'Nominal Pembayaran',
      type: 'number',
      readOnly: true,
    }),

    defineField({
      name: 'totalAmount',
      title: 'Total Pembayaran',
      type: 'number',
      readOnly: true,
    }),

    defineField({
      name: 'paidAmount',
      title: 'Nominal Terbayar',
      type: 'number',
    }),

    // =========================================================
    // STATUS PEMBAYARAN (BISA DIUBAH ADMIN)
    // =========================================================

    defineField({
      name: 'status',
      title: 'Status Pembayaran',
      type: 'string',
      initialValue: 'pending',
      options: {
        list: [
          { title: 'Menunggu Pembayaran', value: 'pending' },
          { title: 'Berhasil', value: 'success' },
          { title: 'Gagal', value: 'failed' },
        ],
        layout: 'radio',
      },
      description:
        'Admin dapat mengubah status secara manual jika verifikasi QRIS dilakukan via mutasi manual.',
    }),

    defineField({
      name: 'paymentVerified',
      title: 'Pembayaran Terverifikasi',
      type: 'boolean',
      initialValue: false,
    }),

    defineField({
      name: 'paidAt',
      title: 'Waktu Pembayaran Berhasil',
      type: 'datetime',
    }),

    defineField({
      name: 'lastCasakuCheckAt',
      title: 'Terakhir Dicek ke Casaku',
      type: 'datetime',
      readOnly: true,
    }),

    defineField({
      name: 'expiresAt',
      title: 'Waktu Kedaluwarsa',
      type: 'datetime',
      readOnly: true,
    }),

    defineField({
      name: 'expiredAt',
      title: 'Waktu Kedaluwarsa (Legacy)',
      type: 'datetime',
      readOnly: true,
    }),

    // =========================================================
    // METODE DAN PROVIDER PEMBAYARAN
    // =========================================================

    defineField({
      name: 'paymentProvider',
      title: 'Payment Provider',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'gateway',
      title: 'Payment Gateway',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'paymentMethod',
      title: 'Metode Pembayaran',
      type: 'string',
    }),

    defineField({
      name: 'gatewayPaymentMethod',
      title: 'Metode Pembayaran Gateway',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'bankProvider',
      title: 'Provider Bank / E-Wallet',
      type: 'string',
    }),

    defineField({
      name: 'bankName',
      title: 'Nama Bank',
      type: 'string',
    }),

    defineField({
      name: 'accountId',
      title: 'Account ID Gateway',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'accountNumber',
      title: 'Nomor Rekening / Akun',
      type: 'string',
    }),

    defineField({
      name: 'accountName',
      title: 'Nama Pemilik Rekening',
      type: 'string',
    }),

    // =========================================================
    // INFORMASI QRIS DAN PEMBAYARAN
    // =========================================================

    defineField({
      name: 'qrString',
      title: 'QRIS String',
      type: 'text',
      readOnly: true,
    }),

    defineField({
      name: 'paymentReference',
      title: 'Referensi Pembayaran',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'paymentInstruction',
      title: 'Instruksi Pembayaran',
      type: 'text',
      readOnly: true,
    }),

    defineField({
      name: 'paymentUrl',
      title: 'URL Pembayaran',
      type: 'url',
      readOnly: true,
    }),

    defineField({
      name: 'returnUrl',
      title: 'URL Kembali Setelah Pembayaran',
      type: 'url',
      readOnly: true,
    }),

    // =========================================================
    // FUNDRAISER / RELAWAN
    // =========================================================

    defineField({
      name: 'fundraiserPhone',
      title: 'Nomor WhatsApp Fundraiser (Relawan)',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'fundraiserId',
      title: 'ID Fundraiser',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'fundraiserType',
      title: 'Tipe Fundraiser',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'fundraiserFeePercentage',
      title: 'Persentase Fee Fundraiser (%)',
      type: 'number',
      readOnly: true,
    }),

    defineField({
      name: 'fundraiserFeeAmount',
      title: 'Nominal Fee Fundraiser',
      type: 'number',
      readOnly: true,
    }),

    defineField({
      name: 'fundraiserCreditedAt',
      title: 'Waktu Kredit Fundraiser',
      type: 'datetime',
    }),

    // =========================================================
    // PENCEGAHAN DUPLIKASI KREDIT PROGRAM
    // =========================================================

    defineField({
      name: 'programCreditedAt',
      title: 'Waktu Kredit Program',
      type: 'datetime',
      description: 'Penanda bahwa nominal donasi sudah ditambahkan ke program.',
    }),

    // =========================================================
    // NOTIFIKASI WHATSAPP TERIMA KASIH (FONNTE)
    // Ditulis otomatis oleh lib/payments/casaku-whatsapp.ts
    // =========================================================

    defineField({
      name: 'thankYouWhatsappStatus',
      title: 'Status WhatsApp Terima Kasih',
      type: 'string',
      readOnly: true,
      options: {
        list: [
          { title: 'Menunggu', value: 'pending' },
          { title: 'Sedang dikirim', value: 'sending' },
          { title: 'Terkirim', value: 'sent' },
          { title: 'Gagal', value: 'failed' },
        ],
      },
    }),

    defineField({
      name: 'thankYouWhatsappSentAt',
      title: 'WhatsApp Terkirim Pada',
      type: 'datetime',
      readOnly: true,
    }),

    defineField({
      name: 'thankYouWhatsappSendingAt',
      title: 'WhatsApp Lock Pengiriman',
      type: 'string',
      readOnly: true,
      description: 'Penanda internal anti-kirim-ganda. Kosong jika tidak sedang mengirim.',
    }),

    defineField({
      name: 'thankYouWhatsappError',
      title: 'Error WhatsApp',
      type: 'text',
      readOnly: true,
    }),

    defineField({
      name: 'thankYouWhatsappMessageId',
      title: 'ID Pesan Fonnte',
      type: 'string',
      readOnly: true,
    }),

    defineField({
      name: 'thankYouWhatsappTarget',
      title: 'Nomor Tujuan WhatsApp',
      type: 'string',
      readOnly: true,
    }),

    // Legacy: tidak lagi diperbarui oleh kode. Disembunyikan agar tidak
    // membingungkan dan tidak muncul sebagai "unknown field".
    defineField({
      name: 'fonnteNotificationStatus',
      title: 'Status Notifikasi WhatsApp (Legacy)',
      type: 'string',
      readOnly: true,
      hidden: true,
    }),

    // =========================================================
    // PENCATATAN GOOGLE SHEETS
    // Ditulis otomatis oleh lib/payments/casaku-sheets.ts
    // =========================================================

    defineField({
      name: 'sheetsSyncStatus',
      title: 'Status Google Sheets',
      type: 'string',
      readOnly: true,
      options: {
        list: [
          { title: 'Sedang mencatat', value: 'syncing' },
          { title: 'Tercatat', value: 'synced' },
          { title: 'Gagal', value: 'failed' },
        ],
      },
    }),

    defineField({
      name: 'sheetsSyncedAt',
      title: 'Dicatat ke Sheets Pada',
      type: 'datetime',
      readOnly: true,
    }),

    defineField({
      name: 'sheetsSyncingAt',
      title: 'Sheets Lock Pencatatan',
      type: 'string',
      readOnly: true,
      description: 'Penanda internal anti-catat-ganda. Kosong jika tidak sedang mencatat.',
    }),

    defineField({
      name: 'sheetsSyncError',
      title: 'Error Google Sheets',
      type: 'text',
      readOnly: true,
    }),

    defineField({
      name: 'sheetsRow',
      title: 'Nomor Baris di Sheets',
      type: 'number',
      readOnly: true,
    }),

    // =========================================================
    // INFORMASI SUMBER TRANSAKSI
    // =========================================================

    defineField({ name: 'adminConfirmationAttemptAt', title: 'Percobaan konfirmasi admin', type: 'datetime', readOnly: true }),
    defineField({ name: 'adminConfirmationSentAt', title: 'Konfirmasi admin diterima Fonnte', type: 'datetime', readOnly: true }),
    defineField({
      name: 'source',
      title: 'Sumber Transaksi',
      type: 'string',
      readOnly: true,
    }),

    // =========================================================
    // WAKTU PENCATATAN
    // =========================================================

    defineField({
      name: 'createdAt',
      title: 'Tanggal Dibuat',
      type: 'datetime',
      readOnly: true,
    }),

    defineField({
      name: 'updatedAt',
      title: 'Terakhir Diperbarui',
      type: 'datetime',
    }),
  ],

  preview: {
    select: {
      title: 'orderId',
      subtitle: 'donorName',
      status: 'status',
      amount: 'amount',
      wa: 'thankYouWhatsappStatus',
    },
    prepare({ title, subtitle, status, amount, wa }) {
      const nominal =
        typeof amount === 'number'
          ? `Rp ${amount.toLocaleString('id-ID')}`
          : 'Nominal belum tersedia';

      const waLabel = wa ? ` • WA: ${wa}` : '';

      return {
        title: title || 'Transaksi tanpa invoice',
        subtitle: `${subtitle || 'Hamba Allah'} • ${nominal} • ${
          status || 'pending'
        }${waLabel}`,
      };
    },
  },

  orderings: [
    {
      title: 'Terbaru',
      name: 'createdAtDesc',
      by: [{ field: 'createdAt', direction: 'desc' }],
    },
    {
      title: 'Nominal Terbesar',
      name: 'amountDesc',
      by: [{ field: 'amount', direction: 'desc' }],
    },
  ],
});
