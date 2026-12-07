import "dotenv/config";
import express from "express";
import path from "node:path";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { getSecurityHeaders } from "./security";
import { isAdminSecretConfigured } from "./adminAuth";
import { getUploadsDir, isCloudinaryConfigured, isObjectStorageConfigured } from "../storage";

function validateProductionEnv() {
  if (process.env.NODE_ENV !== "production") return;

  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error("Falta DATABASE_URL para arrancar en producción.");
  }
  const jwtSecret = process.env.JWT_SECRET?.trim() ?? "";
  if (jwtSecret.length < 32) {
    throw new Error(
      "JWT_SECRET debe existir y tener al menos 32 caracteres para arrancar en producción."
    );
  }
  if (!isAdminSecretConfigured()) {
    throw new Error(
      "Falta ADMIN_SECRET o ADMIN_SECRET_HASH: el panel /admin quedaría inaccesible."
    );
  }
  const plainAdminSecret = process.env.ADMIN_SECRET?.trim();
  if (
    plainAdminSecret &&
    (plainAdminSecret.length < 16 || plainAdminSecret === "TuClaveSecretaAqui")
  ) {
    throw new Error(
      "ADMIN_SECRET es demasiado débil: usa al menos 16 caracteres o, mejor, ADMIN_SECRET_HASH."
    );
  }
  if (!isCloudinaryConfigured() && !isObjectStorageConfigured()) {
    console.warn(
      "[Storage] Ni Cloudinary ni S3_* están configurados: las subidas de imágenes fallarán en producción (el disco local está deshabilitado)."
    );
  }
}

async function startServer() {
  // Render (y otros hostings) no siempre define NODE_ENV. `pnpm dev` lo fija
  // explícitamente en "development", así que si falta asumimos producción:
  // sirve los archivos de dist/public y exige las variables de producción.
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = "production";
  }

  validateProductionEnv();

  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use((_req, res, next) => {
    const isDevelopment = process.env.NODE_ENV === "development";
    for (const [header, value] of Object.entries(
      getSecurityHeaders(isDevelopment)
    )) {
      res.setHeader(header, value);
    }
    next();
  });

  // Keep upload requests bounded: a 5 MB image becomes roughly 6.7 MB in base64.
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: false }));
  app.use("/api", (_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });

  // Legacy local files only. New catalog images are uploaded to the object bucket.
  const uploadsDir = getUploadsDir();
  app.use(
    "/uploads",
    express.static(uploadsDir, {
      dotfiles: "deny",
      index: false,
      redirect: false,
      maxAge: "7d",
      immutable: true,
    })
  );

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // Render inyecta su propio PORT. En producción arrancamos en 3000 si falta;
  // en desarrollo se conserva 3001 para no romper el flujo local.
  const defaultPort = process.env.NODE_ENV === "development" ? "3001" : "3000";
  const port = Number.parseInt(process.env.PORT || defaultPort, 10);
  const host = "0.0.0.0";
  server.on("error", error => {
    console.error(`[Server] Could not bind to port ${port}:`, error);
    process.exit(1);
  });
  server.listen(port, host, () => {
    console.log(`Server running on http://${host}:${port}/`);
  });
}

startServer().catch(error => {
  console.error("[Server] No se pudo iniciar:", error);
  process.exit(1);
});
