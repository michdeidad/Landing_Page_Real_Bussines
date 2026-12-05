import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { verifyAdminSecretHash } from "./routers";
import crypto from "node:crypto";
import type { TrpcContext } from "./_core/context";

function createMockContext(isAdmin = false): TrpcContext {
  return {
    user: isAdmin
      ? {
          id: 1,
          openId: "admin-open-id",
          email: "admin@forrosdynamic.com",
          name: "Admin Dynamic",
          loginMethod: "admin_secret",
          role: "admin",
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignedIn: new Date(),
        }
      : null,
    req: {
      protocol: "https",
      headers: {},
    } as TrpcContext["req"],
    res: {
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
  };
}

describe("catalogRouter", () => {
  it("verifies admin secrets with scrypt and timing-safe comparison", () => {
    const secret = "local-test-secret-strong-enough";
    const salt = crypto.randomBytes(16);
    const digest = crypto.scryptSync(secret, salt, 64, {
      N: 16_384,
      r: 8,
      p: 1,
      maxmem: 64 * 1024 * 1024,
    });
    const encoded = `scrypt$16384$8$1$${salt.toString("base64")}$${digest.toString("base64")}`;
    expect(verifyAdminSecretHash(secret, encoded)).toBe(true);
    expect(verifyAdminSecretHash("wrong-secret", encoded)).toBe(false);
  });

  it("allows public access to list catalog items", async () => {
    const ctx = createMockContext(false);
    const caller = appRouter.createCaller(ctx);

    const items = await caller.catalog.list();
    expect(Array.isArray(items)).toBe(true);
    // El catálogo puede estar vacío: el estado vacío limpio es válido.
  });

  it("filters catalog items by category correctly", async () => {
    const ctx = createMockContext(false);
    const caller = appRouter.createCaller(ctx);

    const seatItems = await caller.catalog.list({ category: "asientos" });
    expect(Array.isArray(seatItems)).toBe(true);
    seatItems.forEach(item => {
      expect(item.category).toBe("asientos");
    });
  });

  it("supports the tapetes and accesorios category filters", async () => {
    const caller = appRouter.createCaller(createMockContext(false));

    const tapeteItems = await caller.catalog.list({ category: "tapetes" });
    expect(Array.isArray(tapeteItems)).toBe(true);
    tapeteItems.forEach(item => {
      expect(item.category).toBe("tapetes");
    });

    const accessoryItems = await caller.catalog.list({
      category: "accesorios",
    });
    expect(Array.isArray(accessoryItems)).toBe(true);
    accessoryItems.forEach(item => {
      expect(item.category).toBe("accesorios");
    });
  });

  it("verifies authenticated admin access and rejects invalid public attempts", async () => {
    const adminCaller = appRouter.createCaller(createMockContext(true));

    const validResult = await adminCaller.catalog.verifyAdmin({
      secretKey: "",
    });
    expect(validResult.valid).toBe(true);

    const invalidResult = await appRouter
      .createCaller(createMockContext(false))
      .catalog.verifyAdmin({ secretKey: "wrong-pass" });
    expect(invalidResult.valid).toBe(false);
  });

  it("rechaza en el servidor imágenes con tipo o contenido no permitido", async () => {
    const caller = appRouter.createCaller(createMockContext(true));

    await expect(
      caller.catalog.create({
        title: "Prueba inválida",
        imageData: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
        category: "asientos",
        style: "deportivo_racing",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller.catalog.create({
        title: "Prueba con firma falsa",
        imageData: "data:image/png;base64,bm90LXVuYS1pbWFnZW4=",
        category: "asientos",
        style: "deportivo_racing",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rechaza en el servidor imágenes que superan los 5 MB", async () => {
    const caller = appRouter.createCaller(createMockContext(true));
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1, 0x89).toString("base64");

    await expect(
      caller.catalog.create({
        title: "Prueba demasiado grande",
        imageData: `data:image/png;base64,${oversized}`,
        category: "asientos",
        style: "deportivo_racing",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it.skipIf(!process.env.ADMIN_TEST_KEY)(
    "accepts the configured backend secret through the verifyAdmin endpoint",
    async () => {
      const secret = process.env.ADMIN_TEST_KEY;
      if (!secret)
        throw new Error(
          "ADMIN_TEST_KEY must be supplied only for this integration test"
        );
      const result = await appRouter
        .createCaller(createMockContext(false))
        .catalog.verifyAdmin({ secretKey: secret });
      expect(result.valid).toBe(true);
    }
  );
});
