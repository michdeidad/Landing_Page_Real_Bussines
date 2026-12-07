// Object storage for catalog images.
// The database stores only the public URL. Image bytes never go into MySQL.
//
// El proveedor se elige solo según las variables de entorno, en este orden:
// 1. Cloudinary (principal, plan gratuito): CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET
//    o la variable única CLOUDINARY_URL. Las imágenes se suben a la carpeta
//    CLOUDINARY_UPLOAD_FOLDER (por defecto `forros-dynamic/catalog`).
// 2. Bucket S3-compatible (Backblaze B2, R2, AWS S3, MinIO...): S3_* / R2_*.
// 3. Disco local `/uploads/...`, SOLO fuera de producción (desarrollo).
// En producción se exige Cloudinary o S3: nunca se escribe en el disco local
// (que suele ser efímero) y la subida falla con un error claro.
//
// Cloudinary (ejemplo):
//   CLOUDINARY_CLOUD_NAME=mi-cloud
//   CLOUDINARY_API_KEY=...
//   CLOUDINARY_API_SECRET=...
//   CLOUDINARY_UPLOAD_FOLDER=forros-dynamic/catalog
//
// Backblaze B2 (ejemplo, opción secundaria):
//   S3_ENDPOINT=https://s3.us-west-004.backblazeb2.com
//   S3_REGION=us-west-004
//   S3_BUCKET=forros-dynamic
//   S3_PUBLIC_URL=https://forros-dynamic.s3.us-west-004.backblazeb2.com
//   (o el dominio público/CDN del bucket, sin barra final)

import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const UPLOADS_URL_PREFIX = "/uploads";

function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/**
 * Carpeta local de imágenes. Se puede cambiar con UPLOADS_DIR; por defecto
 * usa `uploads/` en la raíz del proyecto.
 */
export function getUploadsDir(): string {
  const configured = process.env.UPLOADS_DIR?.trim();
  return configured
    ? path.resolve(configured)
    : path.resolve(import.meta.dirname, "..", "uploads");
}

/** El disco local solo se permite fuera de producción. */
export function isLocalStorageEnabled(): boolean {
  return !isProduction();
}

export class ObjectStorageError extends Error {
  readonly code: "NOT_CONFIGURED" | "UPLOAD_FAILED";

  constructor(message: string, code: "NOT_CONFIGURED" | "UPLOAD_FAILED") {
    super(message);
    this.name = "ObjectStorageError";
    this.code = code;
  }
}

type ObjectStorageConfig = {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
};

/**
 * Lee una variable de entorno y, si está vacía, prueba el alias antiguo.
 * Así S3_* tiene prioridad y R2_* sigue funcionando (compatibilidad).
 */
function readEnv(name: string, legacyName?: string): string {
  const value = process.env[name]?.trim();
  if (value) return value;
  return legacyName ? process.env[legacyName]?.trim() ?? "" : "";
}

export function readObjectStorageConfig(): ObjectStorageConfig {
  const endpoint = readEnv("S3_ENDPOINT", "R2_ENDPOINT");
  const region = readEnv("S3_REGION") || "auto";
  const accessKeyId = readEnv("S3_ACCESS_KEY_ID", "R2_ACCESS_KEY_ID");
  const secretAccessKey = readEnv("S3_SECRET_ACCESS_KEY", "R2_SECRET_ACCESS_KEY");
  const bucket = readEnv("S3_BUCKET", "R2_BUCKET_NAME");
  const publicUrl = readEnv("S3_PUBLIC_URL", "R2_PUBLIC_URL").replace(/\/+$/, "");

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    throw new ObjectStorageError(
      "El almacenamiento de objetos no está configurado.",
      "NOT_CONFIGURED",
    );
  }

  return { endpoint, region, accessKeyId, secretAccessKey, bucket, publicUrl };
}

/** Indica si el bucket está completamente configurado (sin lanzar errores). */
export function isObjectStorageConfigured(): boolean {
  return Boolean(
    readEnv("S3_ENDPOINT", "R2_ENDPOINT") &&
      readEnv("S3_ACCESS_KEY_ID", "R2_ACCESS_KEY_ID") &&
      readEnv("S3_SECRET_ACCESS_KEY", "R2_SECRET_ACCESS_KEY") &&
      readEnv("S3_BUCKET", "R2_BUCKET_NAME") &&
      readEnv("S3_PUBLIC_URL", "R2_PUBLIC_URL")
  );
}

type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
};

/** Acepta el formato `cloudinary://api_key:api_secret@cloud_name`. */
function parseCloudinaryUrl(value: string): Partial<CloudinaryConfig> {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "cloudinary:") return {};
    return {
      cloudName: parsed.hostname,
      apiKey: decodeURIComponent(parsed.username),
      apiSecret: decodeURIComponent(parsed.password),
    };
  } catch {
    return {};
  }
}

export function readCloudinaryConfig(): CloudinaryConfig {
  const fromUrl = process.env.CLOUDINARY_URL?.trim()
    ? parseCloudinaryUrl(process.env.CLOUDINARY_URL.trim())
    : {};
  const cloudName =
    process.env.CLOUDINARY_CLOUD_NAME?.trim() || fromUrl.cloudName || "";
  const apiKey =
    process.env.CLOUDINARY_API_KEY?.trim() || fromUrl.apiKey || "";
  const apiSecret =
    process.env.CLOUDINARY_API_SECRET?.trim() || fromUrl.apiSecret || "";
  const folder =
    process.env.CLOUDINARY_UPLOAD_FOLDER?.trim() || "forros-dynamic/catalog";

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ObjectStorageError(
      "Cloudinary no está configurado.",
      "NOT_CONFIGURED",
    );
  }

  return {
    cloudName,
    apiKey,
    apiSecret,
    folder: folder.replace(/\/+$/, ""),
  };
}

/** Indica si Cloudinary tiene cloud name, API key y API secret. */
export function isCloudinaryConfigured(): boolean {
  const fromUrl = process.env.CLOUDINARY_URL?.trim()
    ? parseCloudinaryUrl(process.env.CLOUDINARY_URL.trim())
    : {};
  return Boolean(
    (process.env.CLOUDINARY_CLOUD_NAME?.trim() || fromUrl.cloudName) &&
      (process.env.CLOUDINARY_API_KEY?.trim() || fromUrl.apiKey) &&
      (process.env.CLOUDINARY_API_SECRET?.trim() || fromUrl.apiSecret)
  );
}

function cloudinarySignature(
  params: Record<string, string>,
  apiSecret: string,
): string {
  const toSign = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join("&");
  return crypto.createHash("sha1").update(`${toSign}${apiSecret}`).digest("hex");
}

/**
 * Sube la imagen a Cloudinary con subida firmada (sin SDK) y devuelve la
 * `secure_url` que se guarda en `catalog_items.imageUrl`.
 */
async function storagePutCloudinary(
  key: string,
  body: Buffer,
  contentType: string,
  config: CloudinaryConfig,
): Promise<{ key: string; url: string }> {
  const timestamp = Math.floor(Date.now() / 1000);
  const baseName = (key.split("/").pop() || "image").replace(/\.[^.]+$/, "");
  // Transformación entrante: Cloudinary guarda la versión ya optimizada
  // (máx. 1600 px de ancho, calidad auto y formato WebP) sin castigar
  // costuras, texturas ni colores del tapizado.
  const transformation = "c_limit,w_1600/q_auto:best/f_webp";
  const params = {
    folder: config.folder,
    public_id: baseName,
    timestamp: String(timestamp),
    transformation,
  };
  const signature = cloudinarySignature(params, config.apiSecret);

  const form = new FormData();
  form.append(
    "file",
    `data:${contentType || "image/jpeg"};base64,${body.toString("base64")}`,
  );
  form.append("api_key", config.apiKey);
  form.append("timestamp", params.timestamp);
  form.append("folder", params.folder);
  form.append("public_id", params.public_id);
  form.append("transformation", params.transformation);
  form.append("signature", signature);

  let response: Response;
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`,
      { method: "POST", body: form },
    );
  } catch (error) {
    console.error(
      "[Storage] No se pudo contactar con Cloudinary:",
      error instanceof Error ? error.name : "Error",
    );
    throw new ObjectStorageError(
      "No se pudo contactar con Cloudinary.",
      "UPLOAD_FAILED",
    );
  }

  const payload = (await response.json().catch(() => null)) as
    | {
        secure_url?: string;
        public_id?: string;
        error?: { message?: string };
      }
    | null;

  if (!response.ok || !payload?.secure_url) {
    console.error(
      "[Storage] Cloudinary rechazó la subida:",
      payload?.error?.message || response.status,
    );
    throw new ObjectStorageError(
      "No se pudo subir la imagen a Cloudinary.",
      "UPLOAD_FAILED",
    );
  }

  return {
    key: payload.public_id || `${config.folder}/${baseName}`,
    url: payload.secure_url,
  };
}

/**
 * Extrae el `public_id` de una URL de Cloudinary. Devuelve null si la URL no
 * pertenece a Cloudinary o no tiene el formato esperado.
 */
export function cloudinaryPublicIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== "res.cloudinary.com") return null;

    const marker = "/image/upload/";
    const index = parsed.pathname.indexOf(marker);
    if (index === -1) return null;

    const segments = parsed.pathname
      .slice(index + marker.length)
      .split("/")
      .filter(Boolean);
    if (segments.length === 0) return null;

    // La versión (v123) marca dónde empieza el public_id. Si no hay versión,
    // salta una posible transformación inicial (f_auto,q_auto,w_900...).
    const versionIndex = segments.findIndex((segment) => /^v\d+$/.test(segment));
    let start = versionIndex >= 0 ? versionIndex + 1 : 0;
    if (versionIndex < 0 && segments.length > 1) {
      const first = segments[0];
      if (
        first.includes(",") ||
        /^(?:f_auto|q_auto|w_\d+|c_[a-z]+|h_\d+)$/.test(first)
      ) {
        start = 1;
      }
    }

    const publicIdParts = segments.slice(start);
    if (publicIdParts.length === 0) return null;

    const file = publicIdParts.pop() as string;
    publicIdParts.push(file.replace(/\.[^.]+$/, ""));
    return publicIdParts.join("/");
  } catch {
    return null;
  }
}

/**
 * Borra una imagen de Cloudinary si la URL pertenece a Cloudinary y el
 * proveedor está configurado. Nunca lanza: un fallo de borrado remoto no debe
 * romper la edición o el borrado del catálogo.
 */
export async function storageDelete(url: string): Promise<void> {
  if (!url || !isCloudinaryConfigured()) return;

  const publicId = cloudinaryPublicIdFromUrl(url);
  if (!publicId) return;

  const config = readCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, timestamp: String(timestamp) };
  const signature = cloudinarySignature(params, config.apiSecret);

  const form = new FormData();
  form.append("public_id", publicId);
  form.append("timestamp", params.timestamp);
  form.append("api_key", config.apiKey);
  form.append("signature", signature);

  try {
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/destroy`,
      { method: "POST", body: form },
    );
    if (!response.ok) {
      console.warn(
        "[Storage] Cloudinary no pudo borrar la imagen:",
        response.status,
      );
    }
  } catch (error) {
    console.warn(
      "[Storage] Error al borrar la imagen en Cloudinary:",
      error instanceof Error ? error.name : "Error",
    );
  }
}

let client: S3Client | null = null;
let clientFingerprint = "";

function getClient(config: ObjectStorageConfig): S3Client {
  const fingerprint = `${config.endpoint}\n${config.region}\n${config.accessKeyId}\n${config.secretAccessKey}\n${config.bucket}`;
  if (!client || clientFingerprint !== fingerprint) {
    client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      // Backblaze B2, R2 y MinIO usan URLs con el bucket en el path.
      forcePathStyle: true,
      // R2 rechaza los checksums flexibles que envía por defecto el SDK de AWS.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
    clientFingerprint = fingerprint;
  }
  return client;
}

export function normalizeKey(relKey: string): string {
  const cleaned = relKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = cleaned
    .split("/")
    .filter((part) => part && part !== "." && part !== "..")
    .map((part) => part.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, ""))
    .filter(Boolean);

  return parts.length > 0 ? parts.join("/") : "catalog/image";
}

export function uniqueObjectKey(relKey: string): string {
  const key = normalizeKey(relKey);
  const suffix = crypto.randomUUID();
  const lastSlash = key.lastIndexOf("/");
  const dir = lastSlash === -1 ? "" : key.slice(0, lastSlash + 1);
  const file = lastSlash === -1 ? key : key.slice(lastSlash + 1);
  const lastDot = file.lastIndexOf(".");

  if (lastDot <= 0) return `${dir}${file}-${suffix}`;
  return `${dir}${file.slice(0, lastDot)}-${suffix}${file.slice(lastDot).toLowerCase()}`;
}

export function publicObjectUrl(key: string, publicBase: string): string {
  const encoded = key
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${publicBase.replace(/\/+$/, "")}/${encoded}`;
}

/** URL pública de un archivo guardado en `uploads/`. */
export function localObjectUrl(key: string): string {
  const encoded = normalizeKey(key)
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `${UPLOADS_URL_PREFIX}/${encoded}`;
}

function localObjectPath(key: string): string {
  return path.join(getUploadsDir(), ...normalizeKey(key).split("/"));
}

/**
 * Guarda los bytes originales en disco, sin recortar, redimensionar ni
 * recomprimir la imagen. Devuelve la URL pública relativa (`/uploads/...`).
 */
async function storagePutLocal(
  key: string,
  body: Buffer,
): Promise<{ key: string; url: string }> {
  const target = localObjectPath(key);
  try {
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, body);
  } catch (error) {
    console.error(
      "[Storage] No se pudo guardar la imagen en disco:",
      error instanceof Error ? error.name : "Error",
    );
    throw new ObjectStorageError(
      "No se pudo guardar la imagen en el servidor.",
      "UPLOAD_FAILED",
    );
  }
  return { key, url: localObjectUrl(key) };
}

export async function storagePut(
  relKey: string,
  data: Buffer | Uint8Array | string,
  contentType = "application/octet-stream",
): Promise<{ key: string; url: string }> {
  const key = uniqueObjectKey(relKey);
  const body = typeof data === "string" ? Buffer.from(data) : Buffer.from(data);

  // 1. Cloudinary es el proveedor principal.
  if (isCloudinaryConfigured()) {
    return storagePutCloudinary(key, body, contentType, readCloudinaryConfig());
  }

  // 2. Bucket S3-compatible como opción secundaria.
  if (!isObjectStorageConfigured()) {
    if (!isLocalStorageEnabled()) {
      throw new ObjectStorageError(
        "El almacenamiento local está deshabilitado en producción. Configura Cloudinary (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) o las variables S3_*.",
        "NOT_CONFIGURED",
      );
    }
    return storagePutLocal(key, body);
  }

  const config = readObjectStorageConfig();

  try {
    await getClient(config).send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: body,
        ContentType: contentType || "application/octet-stream",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
  } catch (error) {
    console.error(
      "[Storage] No se pudo subir el objeto:",
      error instanceof Error ? error.name : "Error",
    );
    throw new ObjectStorageError("No se pudo subir la imagen al bucket.", "UPLOAD_FAILED");
  }

  return { key, url: publicObjectUrl(key, config.publicUrl) };
}

export async function storageGet(relKey: string): Promise<{ key: string; url: string }> {
  if (/^https?:\/\//i.test(relKey)) {
    return { key: relKey, url: relKey };
  }

  if (relKey.startsWith(`${UPLOADS_URL_PREFIX}/`)) {
    const key = normalizeKey(relKey.slice(UPLOADS_URL_PREFIX.length));
    return { key, url: localObjectUrl(key) };
  }

  if (!isObjectStorageConfigured()) {
    const key = normalizeKey(relKey);
    return { key, url: localObjectUrl(key) };
  }

  const config = readObjectStorageConfig();
  const key = normalizeKey(relKey);
  return { key, url: publicObjectUrl(key, config.publicUrl) };
}
