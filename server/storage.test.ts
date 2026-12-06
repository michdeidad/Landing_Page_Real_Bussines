import { afterAll, beforeAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  cloudinaryPublicIdFromUrl,
  getUploadsDir,
  isCloudinaryConfigured,
  isLocalStorageEnabled,
  isObjectStorageConfigured,
  readObjectStorageConfig,
  storageDelete,
  storageGet,
  storagePut,
} from "./storage";

const S3_KEYS = [
  "S3_ENDPOINT",
  "S3_REGION",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
  "S3_BUCKET",
  "S3_PUBLIC_URL",
] as const;

const LEGACY_R2_KEYS = [
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_URL",
] as const;

const CLOUDINARY_KEYS = [
  "CLOUDINARY_CLOUD_NAME",
  "CLOUDINARY_API_KEY",
  "CLOUDINARY_API_SECRET",
  "CLOUDINARY_UPLOAD_FOLDER",
  "CLOUDINARY_URL",
] as const;

const ALL_KEYS = [...S3_KEYS, ...LEGACY_R2_KEYS, ...CLOUDINARY_KEYS] as const;

const savedEnv = Object.fromEntries(
  ALL_KEYS.map(key => [key, process.env[key]])
) as Record<(typeof ALL_KEYS)[number], string | undefined>;

const createdFiles: string[] = [];

function clearObjectStorageEnv() {
  for (const key of ALL_KEYS) delete process.env[key];
}

function setFullS3Env() {
  process.env.S3_ENDPOINT = "https://s3.us-west-004.backblazeb2.com";
  process.env.S3_REGION = "us-west-004";
  process.env.S3_ACCESS_KEY_ID = "test-key";
  process.env.S3_SECRET_ACCESS_KEY = "test-secret";
  process.env.S3_BUCKET = "forros-dynamic-test";
  process.env.S3_PUBLIC_URL = "https://cdn.example.com/";
}

beforeAll(() => clearObjectStorageEnv());

afterAll(() => {
  for (const key of ALL_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const file of createdFiles) fs.rmSync(file, { force: true });
});

describe("almacenamiento de imágenes", () => {
  it("detecta Cloudinary por variables separadas o por CLOUDINARY_URL", () => {
    clearObjectStorageEnv();
    expect(isCloudinaryConfigured()).toBe(false);

    process.env.CLOUDINARY_CLOUD_NAME = "demo";
    process.env.CLOUDINARY_API_KEY = "key";
    process.env.CLOUDINARY_API_SECRET = "secret";
    expect(isCloudinaryConfigured()).toBe(true);

    clearObjectStorageEnv();
    process.env.CLOUDINARY_URL = "cloudinary://key:secret@demo";
    expect(isCloudinaryConfigured()).toBe(true);
  });

  it("extrae el public_id de URLs de Cloudinary y no falla al borrar sin configurar", async () => {
    clearObjectStorageEnv();

    expect(
      cloudinaryPublicIdFromUrl(
        "https://res.cloudinary.com/demo/image/upload/v123/forros-dynamic/catalog/foto.jpg"
      )
    ).toBe("forros-dynamic/catalog/foto");
    expect(
      cloudinaryPublicIdFromUrl(
        "https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_900/v123/forros-dynamic/catalog/foto.jpg"
      )
    ).toBe("forros-dynamic/catalog/foto");
    expect(
      cloudinaryPublicIdFromUrl("https://cdn.example.com/catalog/foto.jpg")
    ).toBeNull();

    // Sin Cloudinary configurado no intenta red y no lanza.
    await expect(
      storageDelete(
        "https://res.cloudinary.com/demo/image/upload/v123/forros-dynamic/catalog/foto.jpg"
      )
    ).resolves.toBeUndefined();
  });

  it("detecta si el bucket S3 está configurado", () => {
    clearObjectStorageEnv();
    expect(isObjectStorageConfigured()).toBe(false);

    setFullS3Env();
    expect(isObjectStorageConfigured()).toBe(true);

    delete process.env.S3_PUBLIC_URL;
    expect(isObjectStorageConfigured()).toBe(false);
  });

  it("lee la configuración S3 y normaliza la URL pública", () => {
    clearObjectStorageEnv();
    setFullS3Env();

    expect(readObjectStorageConfig()).toEqual({
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      region: "us-west-004",
      accessKeyId: "test-key",
      secretAccessKey: "test-secret",
      bucket: "forros-dynamic-test",
      publicUrl: "https://cdn.example.com",
    });
  });

  it("acepta las variables R2_* antiguas como alias", () => {
    clearObjectStorageEnv();
    process.env.R2_ENDPOINT = "https://example.r2.cloudflarestorage.com";
    process.env.R2_ACCESS_KEY_ID = "legacy-key";
    process.env.R2_SECRET_ACCESS_KEY = "legacy-secret";
    process.env.R2_BUCKET_NAME = "forros-dynamic-legacy";
    process.env.R2_PUBLIC_URL = "https://legacy.example.com";

    expect(isObjectStorageConfigured()).toBe(true);
    expect(readObjectStorageConfig()).toMatchObject({
      endpoint: "https://example.r2.cloudflarestorage.com",
      region: "auto",
      bucket: "forros-dynamic-legacy",
      publicUrl: "https://legacy.example.com",
    });
  });

  it("guarda los bytes originales en uploads/ cuando S3 no está configurado", async () => {
    clearObjectStorageEnv();

    // Simula un archivo de imagen binario (cabecera PNG + contenido).
    const original = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      crypto.randomBytes(4096),
    ]);

    const uploaded = await storagePut(
      "catalog/prueba-local.png",
      original,
      "image/png"
    );
    const storedPath = path.join(
      getUploadsDir(),
      ...uploaded.key.split("/")
    );
    createdFiles.push(storedPath);

    // URL pública servida por /uploads (aceptada por la validación del router).
    expect(uploaded.key.startsWith("catalog/")).toBe(true);
    expect(uploaded.key.endsWith(".png")).toBe(true);
    expect(uploaded.url).toBe(`/uploads/${uploaded.key}`);

    // El archivo en disco es byte a byte el original: sin recorte ni recompresión.
    const stored = fs.readFileSync(storedPath);
    expect(stored.equals(original)).toBe(true);
    expect(stored.byteLength).toBe(original.byteLength);
  });

  it("deshabilita el disco local en producción para no perder imágenes", async () => {
    clearObjectStorageEnv();
    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    try {
      expect(isLocalStorageEnabled()).toBe(false);
      await expect(
        storagePut(
          "catalog/produccion.png",
          Buffer.from([0x89, 0x50, 0x4e, 0x47]),
          "image/png"
        )
      ).rejects.toMatchObject({ code: "NOT_CONFIGURED" });
    } finally {
      if (previousEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousEnv;
    }
  });

  it("resuelve URLs locales y remotas sin tocar el archivo", async () => {
    clearObjectStorageEnv();
    expect(await storageGet("/uploads/catalog/foto.jpg")).toEqual({
      key: "catalog/foto.jpg",
      url: "/uploads/catalog/foto.jpg",
    });
    expect(await storageGet("https://cdn.example.com/foto.jpg")).toEqual({
      key: "https://cdn.example.com/foto.jpg",
      url: "https://cdn.example.com/foto.jpg",
    });
  });
});
