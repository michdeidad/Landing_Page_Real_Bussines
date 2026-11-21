import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import {
  createAdminSessionToken,
  verifyAdminSession,
} from "./_core/adminAuth";
import { COOKIE_NAME } from "../shared/const";
import type { TrpcContext } from "./_core/context";

type CookieCall = {
  name: string;
  value: string;
  options: Record<string, unknown>;
};

function createMockContext(cookieHeader = ""): {
  ctx: TrpcContext;
  cookies: CookieCall[];
} {
  const cookies: CookieCall[] = [];
  const ctx: TrpcContext = {
    user: null,
    req: {
      protocol: "https",
      headers: cookieHeader ? { cookie: cookieHeader } : {},
    } as TrpcContext["req"],
    res: {
      cookie: (name: string, value: string, options: Record<string, unknown>) => {
        cookies.push({ name, value, options });
      },
      clearCookie: () => {},
    } as unknown as TrpcContext["res"],
  };

  return { ctx, cookies };
}

describe("administración local (sin OAuth)", () => {
  it("inicia sesión con la clave configurada y firma una cookie httpOnly", async () => {
    const { ctx, cookies } = createMockContext();
    const caller = appRouter.createCaller(ctx);

    const result = await caller.auth.adminLogin({
      secretKey: process.env.ADMIN_SECRET!,
    });

    expect(result.success).toBe(true);
    expect(cookies).toHaveLength(1);
    expect(cookies[0]?.name).toBe(COOKIE_NAME);
    expect(cookies[0]?.options).toMatchObject({
      httpOnly: true,
      path: "/",
    });
  });

  it("rechaza una clave inválida", async () => {
    const { ctx } = createMockContext();
    const caller = appRouter.createCaller(ctx);

    await expect(
      caller.auth.adminLogin({ secretKey: "clave-incorrecta" })
    ).rejects.toThrow();
  });

  it("crea y verifica la sesión JWT local", async () => {
    const token = await createAdminSessionToken();

    const session = await verifyAdminSession(token);
    expect(session?.role).toBe("admin");

    expect(await verifyAdminSession("token-invalido")).toBeNull();
    expect(await verifyAdminSession(undefined)).toBeNull();
  });
});
