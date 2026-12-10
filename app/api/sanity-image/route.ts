// app/api/sanity-image/route.ts

import { NextRequest, NextResponse } from 'next/server';

// ============================================================
// HOST YANG DIIZINKAN
// ============================================================

const ALLOWED_HOSTS = new Set([
  'cdn.sanity.io',
]);

// ============================================================
// GET IMAGE
// ============================================================

export async function GET(
  request: NextRequest
) {
  try {
    const src =
      request.nextUrl.searchParams.get(
        'src'
      );

    if (!src || src.length > 4096) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Parameter src diperlukan.',
        },
        {
          status: 400,
        }
      );
    }

    let imageUrl: URL;

    try {
      imageUrl = new URL(src);
    } catch {
      return NextResponse.json(
        {
          success: false,
          message:
            'URL gambar tidak valid.',
        },
        {
          status: 400,
        }
      );
    }

    // ========================================================
    // SECURITY
    // Hanya izinkan CDN Sanity
    // ========================================================

    if (
      imageUrl.protocol !== 'https:' ||
      imageUrl.port !== '' ||
      imageUrl.username !== '' ||
      imageUrl.password !== '' ||
      !ALLOWED_HOSTS.has(imageUrl.hostname) ||
      !imageUrl.pathname.startsWith('/images/')
    ) {
      return NextResponse.json(
        {
          success: false,
          message:
            'Host gambar tidak diizinkan.',
        },
        {
          status: 403,
        }
      );
    }

    // ========================================================
    // FETCH SANITY IMAGE
    // ========================================================

    const response = await fetch(
      imageUrl.toString(),
      {
        cache: 'force-cache',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),

        headers: {
          Accept: 'image/*',
        },
      }
    );

    if (!response.ok) {
      console.error(
        'Sanity image error:',
        response.status,
        imageUrl.hostname
      );

      return NextResponse.json(
        {
          success: false,
          message:
            'Gambar Sanity tidak dapat dimuat.',
        },
        {
          status: response.status,
        }
      );
    }

    const contentType =
      response.headers.get(
        'content-type'
      ) || '';

    if (!/^image\/(jpeg|png|gif|webp|avif|bmp|tiff|x-icon|vnd\.microsoft\.icon)(?:;|$)/i.test(contentType)) {
      return NextResponse.json(
        { success: false, message: 'Format gambar tidak didukung.' },
        { status: 415 }
      );
    }

    const maxBytes = 10 * 1024 * 1024;
    const declaredSize = Number(response.headers.get('content-length') || 0);
    if (declaredSize > maxBytes) {
      await response.body?.cancel();
      return NextResponse.json({ success: false, message: 'Gambar terlalu besar.' }, { status: 413 });
    }
    const reader = response.body?.getReader();
    if (!reader) return NextResponse.json({ success: false, message: 'Gambar kosong.' }, { status: 502 });
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) {
          await reader.cancel();
          return NextResponse.json({ success: false, message: 'Gambar terlalu besar.' }, { status: 413 });
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    if (!size) return NextResponse.json({ success: false, message: 'Gambar kosong.' }, { status: 502 });
    const imageBuffer = new ArrayBuffer(size);
    const bytes = new Uint8Array(imageBuffer);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }

    // ========================================================
    // RETURN IMAGE
    // ========================================================

    return new NextResponse(
      imageBuffer,
      {
        status: 200,

        headers: {
          'Content-Type':
            contentType,
          'X-Content-Type-Options': 'nosniff',

          'Cache-Control':
            'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
        },
      }
    );
  } catch (error) {
    console.error(
      '❌ Sanity image proxy error:',
      error
    );

    return NextResponse.json(
      {
        success: false,
        message:
          'Terjadi kesalahan saat memuat gambar.',
      },
      {
        status: 500,
      }
    );
  }
}