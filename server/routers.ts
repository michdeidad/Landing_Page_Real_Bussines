import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import {
  assertAdminAccess,
  assertValidAdminSecret,
  createAdminSessionToken,
  requestIdentity,
} from "./_core/adminAuth";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router, adminProcedure } from "./_core/trpc";
import { z } from "zod";
import * as db from "./db";
import { TRPCError } from "@trpc/server";
import { ObjectStorageError, storageDelete, storagePut } from "./storage";

export { verifyAdminSecretHash } from "./_core/adminAuth";

/**
 * Tamaño máximo del archivo ya optimizado en el navegador (8 MB). El JSON en
 * base64 ocupa ~4/3, por eso el límite del body es 12 MB.
 */
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_DATA_CHARS = 11_500_000;

/**
 * Resolves the final public image URL for a catalog item.
 * Accepts an already-hosted URL (kept as-is) or a base64 upload that is sent
 * to Cloudinary (primary), the S3-compatible bucket (secondary) or the local
 * `uploads/` fallback in development. When editing, `fallbackUrl` keeps the
 * current image.
 */
async function resolveCatalogImageUrl(
  input: { title: string; imageUrl?: string; imageData?: string },
  fallbackUrl?: string
) {
  let finalImageUrl = input.imageUrl || fallbackUrl;

  if (input.imageData) {
    const match = input.imageData.match(
      /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/
    );
    if (!match) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "La imagen debe ser un archivo JPG, PNG o WEBP válido.",
      });
    }
    const [, contentType, base64Payload] = match;
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(contentType) ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Payload)
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Solo se permiten imágenes JPG, PNG o WEBP válidas.",
      });
    }
    const imageBuffer = Buffer.from(base64Payload, "base64");

    // Límite explícito tras la compresión del cliente: evita que una petición
    // enorme consuma la RAM de Render. 8 MB es el máximo del archivo ya optimizado.
    if (imageBuffer.byteLength > MAX_IMAGE_BYTES) {
      throw new TRPCError({
        code: "PAYLOAD_TOO_LARGE",
        message:
          "La imagen supera el límite de 8 MB tras la optimización. Vuelve a seleccionarla para comprimirla de nuevo.",
      });
    }

    const isJpeg =
      contentType === "image/jpeg" &&
      imageBuffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
    const isPng =
      contentType === "image/png" &&
      imageBuffer
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    const isWebp =
      contentType === "image/webp" &&
      imageBuffer.subarray(0, 4).toString() === "RIFF" &&
      imageBuffer.subarray(8, 12).toString() === "WEBP";
    if (
      imageBuffer.byteLength === 0 ||
      !(isJpeg || isPng || isWebp)
    ) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message:
          "El contenido de la imagen no coincide con un JPG, PNG o WEBP válido.",
      });
    }
    const extension = contentType.split("/")[1].replace("jpeg", "jpg");
    const safeName = input.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 50);
    try {
      const uploaded = await storagePut(
        `catalog/${safeName}.${extension}`,
        imageBuffer,
        contentType
      );
      finalImageUrl = uploaded.url;
    } catch (error) {
      if (error instanceof ObjectStorageError) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            error.code === "NOT_CONFIGURED"
              ? "El almacenamiento de imágenes no está disponible. En producción configura Cloudinary (CLOUDINARY_*) o las variables S3_*; en desarrollo revisa la carpeta uploads/."
              : "No se pudo guardar la imagen. Inténtalo de nuevo.",
        });
      }
      throw error;
    }
  }

  return finalImageUrl;
}

const tapeteTypeSchema = z
  .enum(["termoformado_3d", "normal"])
  .optional()
  .nullable();

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),

    // Inicio de sesión 100% local: valida la clave privada del servidor y
    // establece una cookie de sesión firmada con JWT_SECRET.
    adminLogin: publicProcedure
      .input(z.object({ secretKey: z.string().max(256) }))
      .mutation(async ({ input, ctx }) => {
        assertValidAdminSecret(input.secretKey, requestIdentity(ctx));

        let sessionToken: string;
        try {
          sessionToken = await createAdminSessionToken();
        } catch {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message:
              "JWT_SECRET no está configurado en el servidor. Revisa tu archivo .env.",
          });
        }

        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie(COOKIE_NAME, sessionToken, {
          ...cookieOptions,
          maxAge: ONE_YEAR_MS,
        });

        return { success: true };
      }),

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
              .enum([
                "all",
                "asientos",
                "volantes",
                "puertas",
                "techo",
                "tapetes",
                "accesorios",
              ])
              .optional(),
            style: z
              .enum([
                "all",
                "deportivo_racing",
                "ejecutivo_elegante",
                "personalizado_custom",
              ])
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

    // Solo trabajos destacados (featured = 1) para el carrusel del Hero.
    featured: publicProcedure.query(async () => {
      return await db.getFeaturedCatalogItems();
    }),

    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(async ({ input }) => {
        const item = await db.getCatalogItemById(input.id);
        if (!item) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Elemento no encontrado",
          });
        }
        return item;
      }),

    // Rutas de administración: solo sesión válida emitida por el servidor.
    create: adminProcedure
      .input(
        z.object({
          title: z.string().trim().min(2).max(255),
          description: z.string().trim().max(5000).optional().nullable(),
          imageUrl: z
            .string()
            .trim()
            .max(2048)
            .refine(
              value =>
                value.startsWith("/uploads/") ||
                value.startsWith("/manus-storage/") ||
                /^https:\/\//i.test(value),
              "URL de imagen no permitida."
            )
            .optional(),
          imageData: z.string().max(MAX_IMAGE_DATA_CHARS).optional(),
          category: z.enum([
            "asientos",
            "volantes",
            "puertas",
            "techo",
            "tapetes",
            "accesorios",
          ]),
          style: z.enum([
            "deportivo_racing",
            "ejecutivo_elegante",
            "personalizado_custom",
          ]),
          tapeteType: tapeteTypeSchema,
          materials: z.string().trim().max(255).optional().nullable(),
          tags: z.string().trim().max(255).optional().nullable(),
          featured: z.number().int().min(0).max(1).default(0),
        })
      )
      .mutation(async ({ input }) => {
        const finalImageUrl = await resolveCatalogImageUrl(input);

        if (!finalImageUrl) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Selecciona una imagen o proporciona una URL válida.",
          });
        }

        const defaultWhatsappMessage = `Hola Forros Dynamic, me interesa el trabajo "${input.title}" (${input.category} - ${input.style}). Quisiera cotizarlo para mi vehículo.`;

        await db.createCatalogItem({
          title: input.title,
          description: db.normalizeOptional(input.description),
          imageUrl: finalImageUrl,
          category: input.category,
          style: input.style,
          tapeteType:
            input.category === "tapetes"
              ? (db.normalizeOptional(input.tapeteType) as
                  | "termoformado_3d"
                  | "normal"
                  | null)
              : null,
          materials: db.normalizeOptional(input.materials) ?? "Sintético (material principal)",
          tags: db.normalizeOptional(input.tags),
          featured: input.featured,
          whatsappMessage: defaultWhatsappMessage,
        });

        return { success: true };
      }),

    update: adminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          title: z.string().trim().min(2).max(255),
          description: z.string().trim().max(5000).optional().nullable(),
          imageUrl: z
            .string()
            .trim()
            .max(2048)
            .refine(
              value =>
                value.startsWith("/uploads/") ||
                value.startsWith("/manus-storage/") ||
                /^https:\/\//i.test(value),
              "URL de imagen no permitida."
            )
            .optional(),
          imageData: z.string().max(MAX_IMAGE_DATA_CHARS).optional(),
          category: z.enum([
            "asientos",
            "volantes",
            "puertas",
            "techo",
            "tapetes",
            "accesorios",
          ]),
          style: z.enum([
            "deportivo_racing",
            "ejecutivo_elegante",
            "personalizado_custom",
          ]),
          tapeteType: tapeteTypeSchema,
          materials: z.string().trim().max(255).optional().nullable(),
          tags: z.string().trim().max(255).optional().nullable(),
          featured: z.number().int().min(0).max(1).default(0),
        })
      )
      .mutation(async ({ input }) => {
        const existing = await db.getCatalogItemById(input.id);
        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "El trabajo que intentas editar ya no existe.",
          });
        }

        const finalImageUrl = await resolveCatalogImageUrl(
          input,
          existing.imageUrl
        );
        if (!finalImageUrl) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Selecciona una imagen o proporciona una URL válida.",
          });
        }

        const defaultWhatsappMessage = `Hola Forros Dynamic, me interesa el trabajo "${input.title}" (${input.category} - ${input.style}). Quisiera cotizarlo para mi vehículo.`;

        await db.updateCatalogItem(input.id, {
          title: input.title,
          description: db.normalizeOptional(input.description),
          imageUrl: finalImageUrl,
          category: input.category,
          style: input.style,
          tapeteType:
            input.category === "tapetes"
              ? (db.normalizeOptional(input.tapeteType) as
                  | "termoformado_3d"
                  | "normal"
                  | null)
              : null,
          materials: db.normalizeOptional(input.materials) ?? "Sintético (material principal)",
          tags: db.normalizeOptional(input.tags),
          featured: input.featured,
          whatsappMessage:
            db.normalizeOptional(existing.whatsappMessage) ?? defaultWhatsappMessage,
        });

        // Si la imagen fue reemplazada, borra la anterior de Cloudinary.
        // Un fallo remoto no debe romper una edición ya guardada.
        if (finalImageUrl !== existing.imageUrl) {
          await storageDelete(existing.imageUrl);
        }

        return { success: true };
      }),

    delete: adminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
        })
      )
      .mutation(async ({ input }) => {
        const existing = await db.getCatalogItemById(input.id);
        const result = await db.deleteCatalogItem(input.id);

        // Borra la imagen de Cloudinary solo después de eliminar el registro.
        // storageDelete no lanza si Cloudinary falla o no está configurado.
        if (existing?.imageUrl) {
          await storageDelete(existing.imageUrl);
        }

        return result;
      }),

    toggleFeatured: adminProcedure
      .input(
        z.object({
          id: z.number().int().positive(),
          featured: z.number().int().min(0).max(1),
        })
      )
      .mutation(async ({ input }) => {
        return await db.toggleFeaturedCatalogItem(input.id, input.featured);
      }),

    verifyAdmin: publicProcedure
      .input(z.object({ secretKey: z.string().max(256) }))
      .mutation(async ({ input, ctx }) => {
        try {
          assertAdminAccess(ctx, input.secretKey);
          return { valid: true };
        } catch (error) {
          if (error instanceof TRPCError && error.code === "TOO_MANY_REQUESTS")
            throw error;
          if (
            error instanceof TRPCError &&
            error.code === "INTERNAL_SERVER_ERROR"
          )
            throw error;
          return { valid: false };
        }
      }),
  }),
});

export type AppRouter = typeof appRouter;
