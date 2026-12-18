import { toFaDigits } from '@/lib/format';

/**
 * Checks of an admin image before upload (KAN-214, banner: 3:1, ≤2 MB, JPG/PNG/WebP). The server checks the
 * same again (contract). The type comes from the file's own bytes, never from its name, so `x.php.jpg` or a
 * renamed script is refused; the name is never shown as markup nor sent (uploads use `upload.<ext>`).
 */
export interface ImageRule {
  types: readonly ('image/jpeg' | 'image/png' | 'image/webp')[];
  maxBytes: number;
  /** width / height, e.g. 3 for 3:1. */
  ratio?: number;
  /** Allowed relative difference from `ratio` (0.02 = ±2%). */
  tolerance?: number;
}

export const BANNER_IMAGE: ImageRule = {
  types: ['image/jpeg', 'image/png', 'image/webp'],
  maxBytes: 2 * 1024 * 1024,
  ratio: 3,
  tolerance: 0.02,
};

export type ImageCheck =
  | { ok: true; type: ImageRule['types'][number]; width: number; height: number }
  | { ok: false; message: string };

const LABEL = { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP' } as const;

/** The real image type from the first bytes (magic numbers), or null. */
export async function sniffImageType(file: Blob): Promise<ImageRule['types'][number] | null> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  const ascii = (from: number, to: number) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  return null;
}

/** Pixel size of an image (the browser decodes it). */
export async function imageSize(file: Blob): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(file);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close?.();
  return size;
}

export async function checkImage(
  file: File,
  rule: ImageRule,
  readSize: (file: Blob) => Promise<{ width: number; height: number }> = imageSize,
): Promise<ImageCheck> {
  const kinds = rule.types.map((t) => LABEL[t]).join('، ');
  const type = await sniffImageType(file);
  if (!type || !rule.types.includes(type)) return { ok: false, message: `فقط عکس ${kinds} قابل قبول است.` };
  if (file.size > rule.maxBytes) {
    const mb = toFaDigits(Math.round((rule.maxBytes / 1024 / 1024) * 10) / 10);
    return { ok: false, message: `حجم عکس بیشتر از ${mb} مگابایت است.` };
  }
  let size: { width: number; height: number };
  try {
    size = await readSize(file);
  } catch {
    return { ok: false, message: 'خواندن عکس انجام نشد؛ فایل دیگری انتخاب کنید.' };
  }
  if (rule.ratio && size.height > 0) {
    const off = Math.abs(size.width / size.height / rule.ratio - 1);
    if (off > (rule.tolerance ?? 0))
      return {
        ok: false,
        message: `نسبت عکس باید ${toFaDigits(rule.ratio)} به ۱ باشد (مثلاً ۱۲۰۰×۴۰۰)؛ این عکس ${toFaDigits(size.width)}×${toFaDigits(size.height)} است.`,
      };
  }
  return { ok: true, type, ...size };
}
