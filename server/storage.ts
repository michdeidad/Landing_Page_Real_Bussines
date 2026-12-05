// Object storage for catalog images (S3-compatible, including Cloudflare R2).
// The database stores only the public URL. Image bytes never go into MySQL.
//
// El driver se elige solo según las variables de entorno:
// - Si TODAS las variables R2_* están configuradas, las imágenes se suben al bucket.
// - Si no, en desarrollo se guardan tal cual (bytes originales, sin recorte,
//   redimensión ni recompresión) en `uploads/` y se sirven desde `/uploads/<key>`.
// - En producción el bucket es obligatorio: nunca se escribe en el disco local
//   (que suele ser efímero) y la subida falla con un error claro.
// Para pasar a R2 (o cualquier proveedor S3-compatible: AWS S3, MinIO,
// Supabase Storage) basta con definir las variables R2_*: no hay que cambiar código.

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
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicUrl: string;
};

export function readObjectStorageConfig(): ObjectStorageConfig {
  const endpoint = process.env.R2_ENDPOINT?.trim() ?? "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() ?? "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() ?? "";
  const bucket = process.env.R2_BUCKET_NAME?.trim() ?? "";
  const publicUrl = (process.env.R2_PUBLIC_URL?.trim() ?? "").replace(/\/+$/, "");

  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    throw new ObjectStorageError(
      "El almacenamiento de objetos no está configurado.",
      "NOT_CONFIGURED",
    );
  }

  return { endpoint, accessKeyId, secretAccessKey, bucket, publicUrl };
}

/** Indica si el bucket está completamente configurado (sin lanzar errores). */
export function isObjectStorageConfigured(): boolean {
  return Boolean(
    process.env.R2_ENDPOINT?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET_NAME?.trim() &&
      process.env.R2_PUBLIC_URL?.trim()
  );
}

let client: S3Client | null = null;
let clientFingerprint = "";

function getClient(config: ObjectStorageConfig): S3Client {
  const fingerprint = `${config.endpoint}\n${config.accessKeyId}\n${config.secretAccessKey}\n${config.bucket}`;
  if (!client || clientFingerprint !== fingerprint) {
    client = new S3Client({
      region: "auto",
      endpoint: config.endpoint,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      // Path-style works for R2 and other S3-compatible endpoints.
      forcePathStyle: true,
      // R2 rejects the default flexible checksums sent by recent AWS SDK versions.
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
        "El almacenamiento local está deshabilitado en producción. Configura R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME y R2_PUBLIC_URL.",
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
