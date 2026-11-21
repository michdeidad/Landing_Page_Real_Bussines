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
          loginMethod: "manus",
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
    const digest = crypto.scryptSync(secret, salt, 64, { N: 16_384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
    const encoded = `scrypt$16384$8$1$${salt.toString("base64")}$${digest.toString("base64")}`;
    expect(verifyAdminSecretHash(secret, encoded)).toBe(true);
    expect(verifyAdminSecretHash("wrong-secret", encoded)).toBe(false);
  });

  it("allows public access to list catalog items", async () => {
    const ctx = createMockContext(false);
    const caller = appRouter.createCaller(ctx);

    const items = await caller.catalog.list();
    expect(Array.isArray(items)).toBe(true);
    expect(items.length).toBeGreaterThan(0);
  });

  it("filters catalog items by category correctly", async () => {
    const ctx = createMockContext(false);
    const caller = appRouter.createCaller(ctx);

    const seatItems = await caller.catalog.list({ category: "asientos" });
    expect(Array.isArray(seatItems)).toBe(true);
    seatItems.forEach((item) => {
      expect(item.category).toBe("asientos");
    });
  });

  it("verifies authenticated admin access and rejects invalid public attempts", async () => {
    const adminCaller = appRouter.createCaller(createMockContext(true));

    const validResult = await adminCaller.catalog.verifyAdmin({ secretKey: "" });
    expect(validResult.valid).toBe(true);

    const invalidResult = await appRouter.createCaller(createMockContext(false)).catalog.verifyAdmin({ secretKey: "wrong-pass" });
    expect(invalidResult.valid).toBe(false);
  });

  it.skipIf(!process.env.ADMIN_TEST_KEY)("accepts the configured backend secret through the verifyAdmin endpoint", async () => {
    const secret = process.env.ADMIN_TEST_KEY;
    if (!secret) throw new Error("ADMIN_TEST_KEY must be supplied only for this integration test");
    const result = await appRouter.createCaller(createMockContext(false)).catalog.verifyAdmin({ secretKey: secret });
    expect(result.valid).toBe(true);
  });
});
