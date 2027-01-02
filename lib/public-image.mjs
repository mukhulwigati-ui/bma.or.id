// Resize only media from BMA's own published Sanity image library.
// Keep the original path and aspect ratio; metadata/share URLs are not modified.
const BMA_IMAGE_PATH = '/images/im4qx3kd/production/';

/** @param {unknown} source */
export function bmaImageAsset(source) {
  if (typeof source !== 'string') return null;
  try {
    const url = new URL(source);
    if (url.protocol !== 'https:' || url.hostname !== 'cdn.sanity.io' ||
        url.username || url.password || url.port || url.search ||
        !url.pathname.startsWith(BMA_IMAGE_PATH)) return null;
    const size = /-(\d+)x(\d+)\.(?:jpe?g|png|webp|avif)$/i.exec(url.pathname);
    if (!size) return null;
    return { url, width: Number(size[1]), height: Number(size[2]) };
  } catch {
    return null;
  }
}

/**
 * Generate honest width descriptors, never requesting more pixels than the source.
 * Unknown/legacy media is left alone. The same original remains available on
 * the full campaign or editorial page.
 * @param {string} source
 * @param {number[]} candidates
 * @param {string} sizes
 * @param {number} fallbackWidth
 */
export function responsiveBmaImage(source, candidates, sizes, fallbackWidth) {
  const asset = bmaImageAsset(source);
  if (!asset || !asset.width || !asset.height) return { src: source };
  const widths = [...new Set(candidates.map(w => Math.min(w, asset.width)))]
    .sort((a,b) => a-b);
  const imageURL = width => {
    const url = new URL(asset.url);
    url.searchParams.set('w', String(Math.min(width, asset.width)));
    url.searchParams.set('fit', 'max');
    url.searchParams.set('auto', 'format');
    url.searchParams.set('q', '80');
    return url.href;
  };
  return {
    src: imageURL(fallbackWidth),
    srcSet: widths.map(w => `${imageURL(w)} ${w}w`).join(', '),
    sizes,
  };
}
