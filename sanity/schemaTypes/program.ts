
import { defineField, defineType } from 'sanity';

export default defineType({
  name: 'program',
  title: 'Program Donasi',
  type: 'document',

  fields: [
    // =========================================================
    // IDENTITAS PROGRAM
    // =========================================================

    defineField({
      name: 'title',
      title: 'Judul Campaign',
      type: 'string',
      validation: (Rule) =>
        Rule.required().error('Judul wajib diisi'),
    }),

    defineField({
      name: 'slug',
      title: 'Slug (URL)',
      type: 'slug',
      options: {
        source: 'title',
        maxLength: 96,
      },
      validation: (Rule) =>
        Rule.required().error('Slug wajib digenerate'),
    }),

    defineField({
      name: 'category',
      title: 'Kategori',
      type: 'string',
      options: {
        list: [
          { title: 'Kemanusiaan', value: 'Kemanusiaan' },
          { title: 'Pendidikan', value: 'Pendidikan' },
          { title: 'Kesehatan', value: 'Kesehatan' },
          { title: 'Infrastruktur', value: 'Infrastruktur' },
          { title: 'Zakat', value: 'Zakat' },
          { title: 'Infak / Sedekah', value: 'Infak' },
          { title: 'Wakaf', value: 'Wakaf' },
        ],
      },
      initialValue: 'Kemanusiaan',
    }),

    defineField({
      name: 'sectionType',
      title: 'Penempatan Bagian (Section)',
      type: 'string',
      options: {
        list: [
          {
            title: 'Penggalangan Dana Mendesak',
            value: 'mendesak',
          },
          {
            title: 'Program Unggulan',
            value: 'unggulan',
          },
          {
            title: 'Program Pilihan',
            value: 'pilihan',
          },
        ],
        layout: 'radio',
      },
      initialValue: 'pilihan',
      description:
        'Pilih bagian tempat campaign ditampilkan pada halaman utama.',
    }),

    // =========================================================
    // GAMBAR DAN DESKRIPSI
    // =========================================================

    defineField({
      name: 'image',
      title: 'Foto / Cover Utama',
      type: 'image',
      options: {
        hotspot: true,
      },
      validation: (Rule) =>
        Rule.required().error('Foto wajib diunggah'),
    }),

    defineField({
      name: 'description',
      title: 'Cerita / Deskripsi Lengkap',
      type: 'array',
      of: [{ type: 'block' }],
      description:
        'Tulis narasi lengkap atau cerita program donasi di sini.',
    }),

    // =========================================================
    // NOMINAL DONASI
    // =========================================================

    defineField({
      name: 'collectedAmount',
      title: 'Nominal Terkumpul (Otomatis dari Casaku)',
      type: 'number',
      initialValue: 0,
      readOnly: true,
      description:
        'Nominal donasi yang sudah terverifikasi dan berhasil dibayarkan melalui Casaku.',
    }),

    defineField({
      name: 'collectedRaw',
      title: 'Collected Raw Amount',
      type: 'number',
      initialValue: 0,
      readOnly: true,
      description:
        'Cadangan nominal terkumpul untuk proses rekonsiliasi pembayaran.',
    }),

    defineField({
      name: 'targetAmount',
      title: 'Target Donasi (Rupiah)',
      type: 'number',
      initialValue: 50000000,
      description:
        'Contoh: 50000000 untuk target Rp50 juta.',
      validation: (Rule) =>
        Rule.min(0).error('Target donasi tidak boleh negatif'),
    }),

    defineField({
      name: 'daysLeft',
      title: 'Sisa Hari (Opsional)',
      type: 'number',
      description:
        'Jumlah sisa hari penggalangan dana.',
      validation: (Rule) =>
        Rule.min(0).error('Sisa hari tidak boleh negatif'),
    }),

    // =========================================================
    // DAFTAR DONATUR TERVERIFIKASI
    // =========================================================

    defineField({
      name: 'donors',
      title: 'Daftar Donatur Terverifikasi',
      type: 'array',
      readOnly: true,
      description:
        'Daftar donatur yang pembayarannya sudah berhasil diverifikasi oleh sistem Casaku.',
      of: [
        {
          type: 'object',
          name: 'donor',
          title: 'Detail Donatur',

          fields: [
            defineField({
              name: 'name',
              title: 'Nama Donatur',
              type: 'string',
            }),

            defineField({
              name: 'amount',
              title: 'Nominal Donasi',
              type: 'number',
            }),

            defineField({
              name: 'date',
              title: 'Tanggal Donasi',
              type: 'string',
            }),

            defineField({
              name: 'orderId',
              title: 'Order ID / Invoice',
              type: 'string',
            }),

            defineField({
              name: 'transactionId',
              title: 'ID Transaksi Gateway',
              type: 'string',
            }),

            defineField({
              name: 'casakuTransactionId',
              title: 'ID Transaksi Casaku',
              type: 'string',
            }),

            defineField({
              name: 'programSlug',
              title: 'Slug Program',
              type: 'string',
            }),
          ],

          preview: {
            select: {
              title: 'name',
              amount: 'amount',
              date: 'date',
              orderId: 'orderId',
            },

            prepare({ title, amount, date, orderId }) {
              const nominal =
                typeof amount === 'number'
                  ? `Rp ${amount.toLocaleString('id-ID')}`
                  : 'Nominal tidak tersedia';

              return {
                title: title || 'Hamba Allah',
                subtitle: [
                  nominal,
                  date,
                  orderId,
                ]
                  .filter(Boolean)
                  .join(' • '),
              };
            },
          },
        },
      ],
    }),
  ],

  // =========================================================
  // PREVIEW PROGRAM DI SANITY STUDIO
  // =========================================================

  preview: {
    select: {
      title: 'title',
      media: 'image',
      collectedAmount: 'collectedAmount',
      targetAmount: 'targetAmount',
      category: 'category',
    },

    prepare({
      title,
      media,
      collectedAmount,
      targetAmount,
      category,
    }) {
      const terkumpul =
        typeof collectedAmount === 'number'
          ? `Rp ${collectedAmount.toLocaleString('id-ID')}`
          : 'Rp 0';

      const target =
        typeof targetAmount === 'number'
          ? `Rp ${targetAmount.toLocaleString('id-ID')}`
          : 'Target belum ditentukan';

      return {
        title: title || 'Program tanpa judul',
        subtitle: `${category || 'Tanpa kategori'} • ${terkumpul} / ${target}`,
        media,
      };
    },
  },

  orderings: [
    {
      title: 'Judul A-Z',
      name: 'titleAsc',
      by: [{ field: 'title', direction: 'asc' }],
    },
    {
      title: 'Nominal Terkumpul Terbesar',
      name: 'collectedAmountDesc',
      by: [{ field: 'collectedAmount', direction: 'desc' }],
    },
    {
      title: 'Target Donasi Terbesar',
      name: 'targetAmountDesc',
      by: [{ field: 'targetAmount', direction: 'desc' }],
    },
  ],
});
