// Object storage for catalog images (S3-compatible: Backblaze B2, Cloudflare R2,
// AWS S3, MinIO, Supabase Storage...).
// The database stores only the public URL. Image bytes never go into MySQL.
//
// El driver se elige solo según las variables de entorno:
// - Si TODAS las variables S3_* están configuradas, las imágenes se suben al bucket.
// - Si no, en desarrollo se guardan tal cual (bytes originales, sin recorte,
//   redimensión ni recompresión) en `uploads/` y se sirven desde `/uploads/<key>`.
// - En producción el bucket es obligatorio: nunca se escribe en el disco local
//   (que suele ser efímero) y la subida falla con un error claro.
// Las variables R2_* se siguen leyendo como alias si las S3_* no existen, para
// no romper configuraciones antiguas.
//
// Backblaze B2 (ejemplo):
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

  // En desarrollo se usa el disco local; en producción el bucket es obligatorio.
  if (!isObjectStorageConfigured()) {
    if (!isLocalStorageEnabled()) {
      throw new ObjectStorageError(
        "El almacenamiento local está deshabilitado en producción. Configura S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY y S3_PUBLIC_URL.",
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
