import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { TRPCError } from "@trpc/server";
import type { User } from "../../drizzle/schema";
import { ENV } from "./env";

/**
 * Autenticación local del administrador de Forros Dynamic.
 *
 * El acceso al panel /admin depende únicamente de la clave privada configurada
 * en el servidor (ADMIN_SECRET o ADMIN_SECRET_HASH) y de una cookie de sesión
 * firmada con JWT_SECRET. No requiere OAuth ni servicios externos.
 */

export const ADMIN_SESSION_COOKIE = COOKIE_NAME;

const ADMIN_SUBJECT = "forros-dynamic-admin";
const ADMIN_FAILURE_WINDOW_MS = 15 * 60 * 1000;
const ADMIN_MAX_FAILURES = 5;

type AdminFailureRecord = {
  count: number;
  firstFailureAt: number;
  blockedUntil?: number;
};

const adminFailures = new Map<string, AdminFailureRecord>();

const ADMIN_SECRET_HASH = process.env.ADMIN_SECRET_HASH?.trim() || null;
const ADMIN_SECRET = process.env.ADMIN_SECRET?.trim() || null;

export function requestIdentity(ctx: {
  req: { ip?: string; headers: Record<string, unknown> };
}): string {
  const forwarded = ctx.req.headers["x-forwarded-for"];
  const ip =
    ctx.req.ip ||
    (typeof forwarded === "string"
      ? forwarded.split(",")[0].trim()
      : "unknown");
  return ip || "unknown";
}

/** Verifica una clave contra el hash scrypt configurado (formato scrypt$N$r$p$salt$digest). */
export function verifyAdminSecretHash(
  candidate: string,
  encoded: string | null
): boolean {
  if (!encoded || candidate.length < 1) return false;
  const [scheme, nValue, rValue, pValue, saltValue, digestValue] =
    encoded.split("$");
  if (
    scheme !== "scrypt" ||
    !nValue ||
    !rValue ||
    !pValue ||
    !saltValue ||
    !digestValue
  )
    return false;

  const N = Number(nValue);
  const r = Number(rValue);
  const p = Number(pValue);
  if (
    !Number.isInteger(N) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    N < 16_384 ||
    N > 262_144 ||
    r < 1 ||
    r > 16 ||
    p < 1 ||
    p > 8
  )
    return false;

  try {
    const salt = Buffer.from(saltValue, "base64");
    const expected = Buffer.from(digestValue, "base64");
    if (salt.length < 16 || expected.length !== 64) return false;
    const derived = crypto.scryptSync(candidate, salt, expected.length, {
      N,
      r,
      p,
      maxmem: 64 * 1024 * 1024,
    });
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/** Comparación en tiempo constante de la clave en texto plano. */
export function verifyPlaintextSecret(
  candidate: string,
  secret: string | null
): boolean {
  if (!secret || candidate.length < 1) return false;
  if (candidate.length !== secret.length) {
    // Se compara de todos modos para no filtrar información por el tiempo de respuesta.
    const dummy = crypto.randomBytes(candidate.length);
    crypto.timingSafeEqual(Buffer.from(candidate), dummy);
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(secret));
}

export function isAdminSecretConfigured(): boolean {
  return Boolean(ADMIN_SECRET_HASH || ADMIN_SECRET);
}

/**
 * Valida la clave privada del administrador aplicando límite de intentos.
 * Lanza TRPCError si la clave es inválida o si el servidor no tiene credenciales.
 */
export function assertValidAdminSecret(
  candidate: string,
  identity: string
): void {
  if (!isAdminSecretConfigured()) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message:
        "No se ha configurado ninguna clave de administrador en el servidor. Establece ADMIN_SECRET o ADMIN_SECRET_HASH en tu archivo .env",
    });
  }

  const now = Date.now();
  const record = adminFailures.get(identity);

  if (record?.blockedUntil && record.blockedUntil > now) {
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Demasiados intentos. Inténtalo de nuevo más tarde.",
    });
  }

  if (record && now - record.firstFailureAt > ADMIN_FAILURE_WINDOW_MS) {
    adminFailures.delete(identity);
  }

  const valid =
    verifyAdminSecretHash(candidate, ADMIN_SECRET_HASH) ||
    verifyPlaintextSecret(candidate, ADMIN_SECRET);

  if (valid) {
    adminFailures.delete(identity);
    return;
  }

  const current = adminFailures.get(identity) ?? {
    count: 0,
    firstFailureAt: now,
  };
  current.count += 1;
  if (current.count >= ADMIN_MAX_FAILURES) {
    current.blockedUntil = now + ADMIN_FAILURE_WINDOW_MS;
  }
  adminFailures.set(identity, current);

  throw new TRPCError({
    code: "UNAUTHORIZED",
    message: "Clave de administrador inválida o no autorizada.",
  });
}

/**
 * Permite el acceso si ya existe una sesión de administrador válida en el
 * contexto; en caso contrario, exige la clave privada.
 */
export function assertAdminAccess(
  ctx: {
    user: { role?: string } | null;
    req: { ip?: string; headers: Record<string, unknown> };
  },
  secretKey: string
): void {
  if (ctx.user?.role === "admin") return;
  assertValidAdminSecret(secretKey, requestIdentity(ctx));
}

export type AdminSession = {
  role: "admin";
  sub: string;
  name: string;
};

function getJwtSecret(): Uint8Array {
  if (!ENV.cookieSecret) {
    throw new Error("JWT_SECRET no está configurado en el servidor");
  }
  return new TextEncoder().encode(ENV.cookieSecret);
}

/** Firma la cookie de sesión local del administrador (JWT HS256, 1 año). */
export async function createAdminSessionToken(): Promise<string> {
  const issuedAt = Date.now();
  const expirationSeconds = Math.floor((issuedAt + ONE_YEAR_MS) / 1000);

  return new SignJWT({ role: "admin", name: "Administrador" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(ADMIN_SUBJECT)
    .setIssuedAt(Math.floor(issuedAt / 1000))
    .setExpirationTime(expirationSeconds)
    .sign(getJwtSecret());
}

/** Verifica la cookie de sesión local. Devuelve null si no es válida o no existe. */
export async function verifyAdminSession(
  cookieValue: string | null | undefined
): Promise<AdminSession | null> {
  if (!cookieValue) return null;

  try {
    const { payload } = await jwtVerify(cookieValue, getJwtSecret(), {
      algorithms: ["HS256"],
    });

    if (payload.role !== "admin") return null;

    return {
      role: "admin",
      sub:
        typeof payload.sub === "string" && payload.sub
          ? payload.sub
          : ADMIN_SUBJECT,
      name:
        typeof payload.name === "string" && payload.name
          ? payload.name
          : "Administrador",
    };
  } catch {
    return null;
  }
}

/** Construye el usuario de administrador local para el contexto de tRPC. */
export function buildLocalAdminUser(session: AdminSession): User {
  const now = new Date();
  return {
    id: -1,
    openId: `admin:${session.sub}`,
    name: session.name,
    email: null,
    loginMethod: "admin_secret",
    role: "admin",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
  };
}

/** Lee la cookie de sesión del administrador desde la petición HTTP. */
export function readAdminSessionCookie(req: Request): string | undefined {
  return parseCookieHeader(req.headers.cookie ?? "")[ADMIN_SESSION_COOKIE];
}
