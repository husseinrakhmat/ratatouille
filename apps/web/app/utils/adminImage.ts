/**
 * Menyu rasmini brauzerning o'zida tayyorlaydi: markazdan kvadrat qilib, so'ng aylana
 * bo'ylab kesiladi, 1200 px gacha kichraytiriladi va WebP'ga o'giriladi. Telefon suratlari
 * (5–12 MB) shunda ~150–300 KB bo'lib yuklanadi va saytni sekinlashtirmaydi.
 */
export const IMAGE_MAX_INPUT = 15 * 1024 * 1024;
const SIDE = 1200;

export async function prepareDishImage(file: File): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp|heic|heif|avif)$/.test(file.type)) throw new Error('type');
  if (file.size > IMAGE_MAX_INPUT) throw new Error('size');
  const bmp = await createImageBitmap(file);
  const s = Math.min(bmp.width, bmp.height);
  const side = Math.min(SIDE, s);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  // Saytdagi barcha taomlar yumaloq likopcha bo'lib turadi: surat aylana bo'ylab
  // kesiladi, tashqarisi shaffof qoladi (WebP alfa kanal bilan).
  ctx.beginPath();
  ctx.arc(side / 2, side / 2, side / 2 - 1, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, side, side);
  bmp.close();
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/webp', 0.86));
  if (!blob) throw new Error('encode');
  return blob;
}

/** Supabase Storage'dagi `menu` bucket'iga yuklaydi va ochiq havolani qaytaradi. */
export async function uploadDishImage(blob: Blob, slug: string, folder: 'items' | 'blog' = 'items'): Promise<string> {
  const sb = useSupabase();
  const path = `${folder}/${slug || 'rasm'}-${Date.now().toString(36)}.webp`;
  const { error } = await sb.storage.from('menu').upload(path, blob, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
  if (error) throw error;
  return sb.storage.from('menu').getPublicUrl(path).data.publicUrl;
}

/** Eski rasmni o'chiradi — faqat o'zimizning bucket'dagi bo'lsa. Xato bo'lsa jim o'tadi. */
export async function removeDishImage(url: string | null | undefined) {
  const m = url?.match(/\/storage\/v1\/object\/public\/menu\/(.+)$/);
  if (!m) return;
  await useSupabase().storage.from('menu').remove([decodeURIComponent(m[1]!)]).catch(() => undefined);
}
