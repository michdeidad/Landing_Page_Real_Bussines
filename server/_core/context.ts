import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import {
  buildLocalAdminUser,
  readAdminSessionCookie,
  verifyAdminSession,
} from "./adminAuth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: User | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: User | null = null;

  try {
    const session = await verifyAdminSession(readAdminSessionCookie(opts.req));
    if (session) {
      user = buildLocalAdminUser(session);
    }
  } catch (error) {
    // Una cookie inválida o un secreto faltante no deben romper las rutas públicas.
    console.error(
      "[Auth] No se pudo validar la sesión de administrador:",
      error
    );
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
