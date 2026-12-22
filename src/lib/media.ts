/**
 * Media lookup for John's photos, project screenshots and the AI-generated place photos.
 * Files live in src/assets/media/ (not public/) so Astro can output WebP at the right sizes
 * (and the 3D panels get build-time textures). Paths in content are relative to that folder, e.g.
 * "work/kyna-ops/cover.webp". The extension is not binding: "cover.webp" also finds
 * cover.png or cover.jpg, so John can drop either. A path with no file behind it returns
 * undefined and the caller shows an honest placeholder. Server-only.
 */
import type { ImageMetadata } from 'astro';
const files = import.meta.glob<{ default: ImageMetadata }>('/src/assets/media/**/*.{webp,png,jpg,jpeg,avif}', { eager: true });
const byKey = new Map<string, ImageMetadata>();
for (const [path, mod] of Object.entries(files)) byKey.set(path.replace('/src/assets/media/', '').replace(/\.[^.]+$/, ''), mod.default);

/** "work/kyna-ops/cover.webp" -> "work/kyna-ops/cover" (the lookup key) */
export const mediaKey = (path?: string) => (path ?? '').replace(/^\/+/, '').replace(/^media\//, '').replace(/\.[^./]+$/, '');

export function media(path?: string): ImageMetadata | undefined {
  if (!path) return undefined;
  return byKey.get(mediaKey(path));
}
/** responsive widths for an image shown at about `vw` of a 1440px screen, at 2x, capped by the source */
export function widthsFor(img: ImageMetadata, vw: number) {
  const target = Math.round(14.4 * vw * 2);
  const steps = [320, 480, 640, 800, 1200, 1600, 2000, 2400].filter((w) => w <= img.width && w <= target * 1.25);
  return steps.length ? steps : [Math.min(img.width, target)];
}
