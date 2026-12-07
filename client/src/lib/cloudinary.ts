/**
 * Optimiza una URL de Cloudinary para servir la imagen con formato y calidad
 * automáticos y un ancho acotado (menos peso en el plan gratuito).
 *
 * Solo modifica URLs absolutas de `res.cloudinary.com`. Rutas locales
 * (`/uploads/...`), enlaces de S3, otros dominios o URLs que ya vienen
 * optimizadas se devuelven tal cual para no romper nada.
 */
const CLOUDINARY_HOST_PATTERN = /^https?:\/\/res\.cloudinary\.com\//i;
const UPLOAD_MARKER = "/image/upload/";
const DEFAULT_WIDTH = 900;

export function optimizeCloudinaryUrl(url: string, width = DEFAULT_WIDTH): string {
  if (!url) return url;
  if (!CLOUDINARY_HOST_PATTERN.test(url)) return url;

  const markerIndex = url.indexOf(UPLOAD_MARKER);
  if (markerIndex === -1) return url;

  const afterUpload = url.slice(markerIndex + UPLOAD_MARKER.length);
  if (!afterUpload) return url;

  const firstSegment = afterUpload.split("/")[0] || "";

  // Si la primera parte ya trae una transformación de formato/calidad, no
  // duplicamos el segmento ni reescribimos la URL existente.
  if (/(^|,)(f_auto|q_auto)(,|$)/.test(firstSegment)) {
    return url;
  }

  const safeWidth =
    Number.isFinite(width) && width > 0 ? Math.round(width) : DEFAULT_WIDTH;

  // Cloudinary admite transformaciones encadenadas separadas por "/": si la
  // URL ya trae una (por ejemplo c_limit,w_1600), anteponemos la nuestra como
  // un segmento más en vez de reemplazar la del usuario.
  return `${url.slice(0, markerIndex + UPLOAD_MARKER.length)}f_auto,q_auto,w_${safeWidth}/${afterUpload}`;
}
