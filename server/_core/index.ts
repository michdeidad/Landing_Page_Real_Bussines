import "dotenv/config";
import express from "express";
import path from "node:path";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { getSecurityHeaders } from "./security";
import { getUploadsDir } from "../storage";

async function startServer() {
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  app.use((_req, res, next) => {
    const isDevelopment = process.env.NODE_ENV === "development";
    for (const [header, value] of Object.entries(getSecurityHeaders(isDevelopment))) {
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
  app.use("/uploads", express.static(uploadsDir, {
    maxAge: "7d",
    immutable: true,
  }));

  registerOAuthRoutes(app);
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

  const port = Number.parseInt(process.env.PORT || "3000", 10);
  server.on("error", (error) => {
    console.error(`[Server] Could not bind to port ${port}:`, error);
    process.exit(1);
  });
  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

startServer().catch(console.error);
