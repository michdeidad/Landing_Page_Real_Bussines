import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { TRPCError } from "@trpc/server";
import { ObjectStorageError, storagePut } from "./storage";
import crypto from "node:crypto";

// --- Admin Authentication ---
// Supports two modes (at least one must be set):
//   1) ADMIN_SECRET_HASH — the scrypt hash (most secure, for production)
//   2) ADMIN_SECRET      — plaintext secret (simple setup, dev/local)
// The server checks scrypt hash first, then falls back to constant-time
// comparison against the plaintext secret.
const ADMIN_SECRET_HASH = process.env.ADMIN_SECRET_HASH?.trim() || null;
const ADMIN_SECRET      = process.env.ADMIN_SECRET?.trim()      || null;

const ADMIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_MAX_FAILURES = 5;
const adminFailures = new Map<string, { count: number; firstFailureAt: number; blockedUntil?: number }>();

function requestIdentity(ctx: { req: { ip?: string; headers: Record<string, unknown> } }) {
  return ctx.req.ip || String(ctx.req.headers["x-forwarded-for"] || "unknown").split(",")[0].trim();
}

export function verifyAdminSecretHash(candidate: string, encoded: string | null) {
  if (!encoded || candidate.length < 1) return false;
  const [scheme, nValue, rValue, pValue, saltValue, digestValue] = encoded.split("$");
  if (scheme !== "scrypt" || !nValue || !rValue || !pValue || !saltValue || !digestValue) return false;
  const N = Number(nValue);
  const r = Number(rValue);
  const p = Number(pValue);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p) || N < 16_384 || N > 262_144 || r < 1 || r > 16 || p < 1 || p > 8) return false;
  try {
    const salt = Buffer.from(saltValue, "base64");
    const expected = Buffer.from(digestValue, "base64");
    if (salt.length < 16 || expected.length !== 64) return false;
    const derived = crypto.scryptSync(candidate, salt, expected.length, { N, r, p, maxmem: 64 * 1024 * 1024 });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** Constant-time comparison of plaintext secret */
function verifyPlaintextSecret(candidate: string, secret: string | null): boolean {
  if (!secret || candidate.length < 1) return false;
  if (candidate.length !== secret.length) {
    // Still do a comparison to avoid timing leaks on the length branch
    const dummy = crypto.randomBytes(candidate.length);
    crypto.timingSafeEqual(Buffer.from(candidate), dummy);
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(secret));
}

function assertAdminAccess(ctx: { user: { role?: string } | null; req: { ip?: string; headers: Record<string, unknown> } }, secretKey: string) {
  if (ctx.user?.role === "admin") return;

  // Check that at least one admin credential method is configured
  if (!ADMIN_SECRET_HASH && !ADMIN_SECRET) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "No se ha configurado ninguna clave de administrador en el servidor. Establece ADMIN_SECRET o ADMIN_SECRET_HASH en tu archivo .env",
    });
  }

  const identity = requestIdentity(ctx);
  const now = Date.now();
  const record = adminFailures.get(identity);
  if (record?.blockedUntil && record.blockedUntil > now) {
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Demasiados intentos. Inténtalo de nuevo más tarde." });
  }
  if (record && now - record.firstFailureAt > ADMIN_FAILURE_WINDOW_MS) adminFailures.delete(identity);

  // Try scrypt hash first, then plaintext fallback
  if (verifyAdminSecretHash(secretKey, ADMIN_SECRET_HASH) || verifyPlaintextSecret(secretKey, ADMIN_SECRET)) {
    adminFailures.delete(identity);
    return;
  }

  const current = adminFailures.get(identity) || { count: 0, firstFailureAt: now };
  current.count += 1;
  if (current.count >= ADMIN_MAX_FAILURES) current.blockedUntil = now + ADMIN_FAILURE_WINDOW_MS;
  adminFailures.set(identity, current);
  throw new TRPCError({ code: "UNAUTHORIZED", message: "Clave de administrador inválida o no autorizada." });
}

/**
 * Resolves the final public image URL for a catalog item.
 * Accepts an already-hosted URL (kept as-is) or a base64 upload that is sent
 * to object storage. When editing, `fallbackUrl` keeps the current image.
 */
async function resolveCatalogImageUrl(
  input: { title: string; imageUrl?: string; imageData?: string },
  fallbackUrl?: string
) {
  let finalImageUrl = input.imageUrl || fallbackUrl;

  if (input.imageData) {
    const match = input.imageData.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "La imagen debe ser un archivo JPG, PNG o WEBP válido." });
    }
    const [, contentType, base64Payload] = match;
    if (!["image/jpeg", "image/png", "image/webp"].includes(contentType) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Payload)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "Solo se permiten imágenes JPG, PNG o WEBP válidas." });
    }
    const imageBuffer = Buffer.from(base64Payload, "base64");
    const isJpeg = contentType === "image/jpeg" && imageBuffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    const isPng = contentType === "image/png" && imageBuffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isWebp = contentType === "image/webp" && imageBuffer.subarray(0, 4).toString() === "RIFF" && imageBuffer.subarray(8, 12).toString() === "WEBP";
    if (imageBuffer.byteLength === 0 || imageBuffer.byteLength > 5 * 1024 * 1024 || !(isJpeg || isPng || isWebp)) {
      throw new TRPCError({ code: "BAD_REQUEST", message: "El contenido de la imagen no coincide con un JPG, PNG o WEBP válido de máximo 5 MB." });
    }
    const extension = contentType.split("/")[1].replace("jpeg", "jpg");
    const safeName = input.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50);
    try {
      const uploaded = await storagePut(`catalog/${safeName}.${extension}`, imageBuffer, contentType);
      finalImageUrl = uploaded.url;
    } catch (error) {
      if (error instanceof ObjectStorageError) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            error.code === "NOT_CONFIGURED"
              ? "El almacenamiento de imágenes no está configurado. Revisa las variables R2_* del servidor."
              : "No se pudo subir la imagen al bucket. Inténtalo de nuevo.",
        });
      }
      throw error;
    }
  }

  return finalImageUrl;
}

const tapeteTypeSchema = z.enum(["termoformado_3d", "normal"]).optional().nullable();

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  catalog: router({
    list: publicProcedure
      .input(
        z
          .object({
            category: z
              .enum(["all", "asientos", "volantes", "puertas", "techo", "piso_accesorios"])
              .optional(),
            style: z
              .enum(["all", "deportivo_racing", "ejecutivo_elegante", "personalizado_custom"])
              .optional(),
          })
          .optional()
      )
      .query(async ({ input }) => {
        return await db.getCatalogItems({
          category: input?.category,
          style: input?.style,
        });
      }),

    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const item = await db.getCatalogItemById(input.id);
        if (!item) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Elemento no encontrado" });
        }
        return item;
      }),

    // Admin endpoint protected by secret key or owner auth
    create: publicProcedure
      .input(
        z.object({
          secretKey: z.string().max(256),
          title: z.string().trim().min(2).max(255),
          description: z.string().trim().max(5000).optional(),
          imageUrl: z.string().trim().max(2048).refine(
            (value) => value.startsWith("/uploads/") || value.startsWith("/manus-storage/") || /^https:\/\//i.test(value),
            "URL de imagen no permitida."
          ).optional(),
          imageData: z.string().max(8_000_000).optional(),
          category: z.enum(["asientos", "volantes", "puertas", "techo", "piso_accesorios"]),
          style: z.enum(["deportivo_racing", "ejecutivo_elegante", "personalizado_custom"]),
          tapeteType: tapeteTypeSchema,
          materials: z.string().trim().max(255).optional(),
          tags: z.string().trim().max(255).optional(),
          featured: z.number().int().min(0).max(1).default(0),
        })
      )
      .mutation(async ({ input, ctx }) => {
        assertAdminAccess(ctx, input.secretKey);

        const finalImageUrl = await resolveCatalogImageUrl(input);

        if (!finalImageUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Selecciona una imagen o proporciona una URL válida." });
        }

        const defaultWhatsappMessage = `Hola Forros Dynamic, me interesa el trabajo "${input.title}" (${input.category} - ${input.style}). Quisiera cotizarlo para mi vehículo.`;

        await db.createCatalogItem({
          title: input.title,
          description: input.description || "",
          imageUrl: finalImageUrl,
          category: input.category,
          style: input.style,
          tapeteType: input.category === "piso_accesorios" ? input.tapeteType ?? null : null,
          materials: input.materials || "Sintético (material principal)",
          tags: input.tags || "",
          featured: input.featured,
          whatsappMessage: defaultWhatsappMessage,
        });

        return { success: true };
      }),

    update: publicProcedure
      .input(
        z.object({
          secretKey: z.string().max(256),
          id: z.number().int().positive(),
          title: z.string().trim().min(2).max(255),
          description: z.string().trim().max(5000).optional(),
          imageUrl: z.string().trim().max(2048).refine(
            (value) => value.startsWith("/uploads/") || value.startsWith("/manus-storage/") || /^https:\/\//i.test(value),
            "URL de imagen no permitida."
          ).optional(),
          imageData: z.string().max(8_000_000).optional(),
          category: z.enum(["asientos", "volantes", "puertas", "techo", "piso_accesorios"]),
          style: z.enum(["deportivo_racing", "ejecutivo_elegante", "personalizado_custom"]),
          tapeteType: tapeteTypeSchema,
          materials: z.string().trim().max(255).optional(),
          tags: z.string().trim().max(255).optional(),
          featured: z.number().int().min(0).max(1).default(0),
        })
      )
      .mutation(async ({ input, ctx }) => {
        assertAdminAccess(ctx, input.secretKey);

        const existing = await db.getCatalogItemById(input.id);
        if (!existing) {
          throw new TRPCError({ code: "NOT_FOUND", message: "El trabajo que intentas editar ya no existe." });
        }

        const finalImageUrl = await resolveCatalogImageUrl(input, existing.imageUrl);
        if (!finalImageUrl) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Selecciona una imagen o proporciona una URL válida." });
        }

        const defaultWhatsappMessage = `Hola Forros Dynamic, me interesa el trabajo "${input.title}" (${input.category} - ${input.style}). Quisiera cotizarlo para mi vehículo.`;

        await db.updateCatalogItem(input.id, {
          title: input.title,
          description: input.description || "",
          imageUrl: finalImageUrl,
          category: input.category,
          style: input.style,
          tapeteType: input.category === "piso_accesorios" ? input.tapeteType ?? null : null,
          materials: input.materials || "Sintético (material principal)",
          tags: input.tags || "",
          featured: input.featured,
          whatsappMessage: existing.whatsappMessage || defaultWhatsappMessage,
        });

        return { success: true };
      }),

    delete: publicProcedure
      .input(
        z.object({
          secretKey: z.string().max(256),
          id: z.number().int().positive(),
        })
      )
      .mutation(async ({ input, ctx }) => {
        assertAdminAccess(ctx, input.secretKey);
        return await db.deleteCatalogItem(input.id);
      }),

    toggleFeatured: publicProcedure
      .input(
        z.object({
          secretKey: z.string().max(256),
          id: z.number().int().positive(),
          featured: z.number().int().min(0).max(1),
        })
      )
      .mutation(async ({ input, ctx }) => {
        assertAdminAccess(ctx, input.secretKey);
        return await db.toggleFeaturedCatalogItem(input.id, input.featured);
      }),

    verifyAdmin: publicProcedure
      .input(z.object({ secretKey: z.string().max(256) }))
      .mutation(async ({ input, ctx }) => {
        try {
          assertAdminAccess(ctx, input.secretKey);
          return { valid: true };
        } catch (error) {
          if (error instanceof TRPCError && error.code === "TOO_MANY_REQUESTS") throw error;
          if (error instanceof TRPCError && error.code === "INTERNAL_SERVER_ERROR") throw error;
          return { valid: false };
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
