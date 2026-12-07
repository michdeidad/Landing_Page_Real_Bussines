/**
 * Optimización de imágenes del panel administrativo, antes de enviarlas al
 * backend. Reduce el peso en el navegador para que Render no reciba payloads
 * gigantes y para que Cloudinary guarde versiones ligeras sin perder detalle
 * en costuras, texturas ni colores del tapizado.
 */

export const MAX_INPUT_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_IMAGE_SIDE = 1600; // lado mayor en píxeles
const WEBP_QUALITY = 0.82;
const JPEG_QUALITY = 0.84;

const ACCEPTED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export type OptimizedImage = {
  dataUrl: string;
  format: "image/webp" | "image/jpeg";
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  originalBytes: number;
  optimizedBytes: number;
};

/** Indica si el archivo es un formato de imagen admitido. */
export function isAcceptedImage(file: File): boolean {
  if (ACCEPTED_TYPES.has(file.type.toLowerCase())) return true;
  // Algunos navegadores no informan el MIME de los HEIC.
  return file.type === "" && /\.(heic|heif)$/i.test(file.name);
}

/** Formatea bytes como "512 KB" o "2.34 MB". */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

async function decodeImage(
  file: File
): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
    } catch {
      // Navegadores sin soporte para el formato (por ejemplo HEIC): seguimos
      // con el decodificador nativo de <img>.
    }
  }

  const url = URL.createObjectURL(file);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(
          new Error(
            "No se pudo leer la imagen. Si es HEIC, conviértela a JPG o WEBP antes de subirla."
          )
        );
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Redimensiona (solo si hace falta) y recomprime la imagen en WebP.
 * Si el navegador no puede codificar WebP, usa JPEG como respaldo.
 */
export async function optimizeImageForUpload(file: File): Promise<OptimizedImage> {
  if (!isAcceptedImage(file)) {
    throw new Error("Formato no compatible. Usa JPG, PNG, WEBP o HEIC.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error(
      `La imagen pesa ${formatBytes(file.size)} y el máximo permitido es 15 MB.`
    );
  }

  const decoded = await decodeImage(file);
  const originalWidth =
    "naturalWidth" in decoded ? decoded.naturalWidth : decoded.width;
  const originalHeight =
    "naturalHeight" in decoded ? decoded.naturalHeight : decoded.height;

  if (!originalWidth || !originalHeight) {
    throw new Error("No se pudo leer el tamaño de la imagen.");
  }

  // Solo reducimos cuando el lado mayor supera los 1600 px.
  const scale = Math.min(
    1,
    MAX_IMAGE_SIDE / Math.max(originalWidth, originalHeight)
  );
  const width = Math.round(originalWidth * scale);
  const height = Math.round(originalHeight * scale);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("El navegador no pudo procesar la imagen.");
  }
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(decoded, 0, 0, width, height);
  if ("close" in decoded) decoded.close();

  let format: OptimizedImage["format"] = "image/webp";
  let dataUrl = canvas.toDataURL(format, WEBP_QUALITY);

  // Un navegador sin codificador WebP devuelve PNG: usamos JPEG de respaldo.
  if (!dataUrl.startsWith("data:image/webp")) {
    format = "image/jpeg";
    dataUrl = canvas.toDataURL(format, JPEG_QUALITY);
  }

  return {
    dataUrl,
    format,
    width,
    height,
    originalWidth,
    originalHeight,
    originalBytes: file.size,
    optimizedBytes: dataUrlBytes(dataUrl),
  };
}
