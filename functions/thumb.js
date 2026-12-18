import sharp from 'sharp';

// Capa pequena guardada no próprio registro (200 px de largura, JPEG 70), igual à que o app faz no cadastro (cacheCover em app.js).
export const THUMB_W = 200;

/** Largura da imagem (0 se não for imagem). */
export async function widthOf(buf) {
  try { return (await sharp(buf, { failOn: 'none' }).metadata()).width || 0; } catch { return 0; }
}

/** Bytes de uma imagem → data URL da capa pequena. */
export async function thumbOf(buf) {
  const out = await sharp(buf, { failOn: 'none' }).rotate().resize({ width: THUMB_W }).flatten({ background: '#ffffff' }).jpeg({ quality: 70 }).toBuffer();
  return 'data:image/jpeg;base64,' + out.toString('base64');
}
