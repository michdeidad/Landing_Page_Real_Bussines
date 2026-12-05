import { afterAll, describe, expect, it } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  getUploadsDir,
  isLocalStorageEnabled,
  isObjectStorageConfigured,
  storageGet,
  storagePut,
} from "./storage";

const R2_KEYS = [
  "R2_ENDPOINT",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_PUBLIC_URL",
] as const;

const savedEnv = Object.fromEntries(
  R2_KEYS.map(key => [key, process.env[key]])
) as Record<(typeof R2_KEYS)[number], string | undefined>;

const createdFiles: string[] = [];

function clearR2Env() {
  for (const key of R2_KEYS) delete process.env[key];
}

function setFullR2Env() {
  process.env.R2_ENDPOINT = "https://example.r2.cloudflarestorage.com";
  process.env.R2_ACCESS_KEY_ID = "test-key";
  process.env.R2_SECRET_ACCESS_KEY = "test-secret";
  process.env.R2_BUCKET_NAME = "forros-dynamic-test";
  process.env.R2_PUBLIC_URL = "https://cdn.example.com";
}

afterAll(() => {
  for (const key of R2_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  for (const file of createdFiles) fs.rmSync(file, { force: true });
});

describe("almacenamiento de imágenes", () => {
  it("detecta si el bucket R2 está configurado", () => {
    clearR2Env();
    expect(isObjectStorageConfigured()).toBe(false);

    setFullR2Env();
    expect(isObjectStorageConfigured()).toBe(true);

    delete process.env.R2_PUBLIC_URL;
    expect(isObjectStorageConfigured()).toBe(false);
  });

  it("guarda los bytes originales en uploads/ cuando R2 no está configurado", async () => {
    clearR2Env();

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
    clearR2Env();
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
    clearR2Env();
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
