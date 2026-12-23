import path from "node:path";

// Картинки плана лежат в data/uploads (папка data/ не попадает в git)
export const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

/** Безопасный путь: берём только имя файла, без папок. */
export function planImagePath(file: string) {
  return path.join(UPLOAD_DIR, path.basename(file));
}

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

/** Тип картинки по первым байтам файла (расширению не доверяем). */
export function sniffImage(
  buf: Uint8Array,
): { ext: string; mime: string } | null {
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47)
    return { ext: "png", mime: "image/png" };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)
    return { ext: "jpg", mime: "image/jpeg" };
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  )
    return { ext: "webp", mime: "image/webp" };
  return null;
}

export const MIME_BY_EXT: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
};
