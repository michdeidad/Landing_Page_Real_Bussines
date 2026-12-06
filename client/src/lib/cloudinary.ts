/**
 * Optimiza una URL de Cloudinary para servir la imagen con formato y calidad
 * automáticos y un ancho acotado (menos peso en el plan gratuito).
 * Las URLs de otros proveedores (S3, /uploads, etc.) se devuelven sin cambios.
 */
export function optimizeCloudinaryUrl(url: string, width = 900): string {
  if (!url || !url.includes("res.cloudinary.com")) return url;

  const marker = "/image/upload/";
  const index = url.indexOf(marker);
  if (index === -1) return url;

  const afterUpload = url.slice(index + marker.length);
  const firstSegment = afterUpload.split("/")[0] || "";

  // Si ya trae una transformación de Cloudinary, no la duplicamos.
  if (firstSegment.includes("f_auto") || firstSegment.includes("q_auto")) {
    return url;
  }

  return `${url.slice(0, index + marker.length)}f_auto,q_auto,w_${width}/${afterUpload}`;
}
