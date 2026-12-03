
import { defineField, defineType } from 'sanity';

export default defineType({
  name: 'donationTransaction',
  title: 'Transaksi Donasi (Casaku)',
  type: 'document',

  fields: [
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
      readOnly: true,
    }),

    // =========================================================
    // STATUS PEMBAYARAN
    // =========================================================

    defineField({
      name: 'status',
      title: 'Status Pembayaran',
      type: 'string',
      readOnly: true,
      initialValue: 'pending',
      options: {
        list: [
          { title: 'Menunggu Pembayaran', value: 'pending' },
          { title: 'Berhasil', value: 'success' },
          { title: 'Gagal', value: 'failed' },
        ],
        layout: 'radio',
      },
    }),

    defineField({
      name: 'paymentVerified',
      title: 'Pembayaran Terverifikasi',
      type: 'boolean',
      readOnly: true,
      initialValue: false,
    }),

    defineField({
      name: 'paidAt',
      title: 'Waktu Pembayaran Berhasil',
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
      readOnly: true,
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
      readOnly: true,
    }),

    defineField({
      name: 'bankName',
      title: 'Nama Bank',
      type: 'string',
      readOnly: true,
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
      readOnly: true,
    }),

    defineField({
      name: 'accountName',
      title: 'Nama Pemilik Rekening',
      type: 'string',
      readOnly: true,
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
      name: 'fundraiserCreditedAt',
      title: 'Waktu Kredit Fundraiser',
      type: 'datetime',
      readOnly: true,
    }),

    // =========================================================
    // PENCEGAHAN DUPLIKASI KREDIT PROGRAM
    // =========================================================

    defineField({
      name: 'programCreditedAt',
      title: 'Waktu Kredit Program',
      type: 'datetime',
      readOnly: true,
      description: 'Penanda bahwa nominal donasi sudah ditambahkan ke program.',
    }),

    // =========================================================
    // NOTIFIKASI
    // =========================================================

    defineField({
      name: 'fonnteNotificationStatus',
      title: 'Status Notifikasi WhatsApp',
      type: 'string',
      readOnly: true,
    }),

    // =========================================================
    // INFORMASI SUMBER TRANSAKSI
    // =========================================================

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
      readOnly: true,
    }),
  ],

  preview: {
    select: {
      title: 'orderId',
      subtitle: 'donorName',
      status: 'status',
      amount: 'amount',
    },
    prepare({ title, subtitle, status, amount }) {
      const nominal =
        typeof amount === 'number'
          ? `Rp ${amount.toLocaleString('id-ID')}`
          : 'Nominal belum tersedia';

      return {
        title: title || 'Transaksi tanpa invoice',
        subtitle: `${subtitle || 'Hamba Allah'} • ${nominal} • ${
          status || 'pending'
        }`,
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
