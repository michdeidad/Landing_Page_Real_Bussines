import { defineConfig } from "vitest/config";
import path from "path";

// Credenciales de prueba: el panel /admin usa una clave local configurable.
// En tests no se depende de OAuth ni de servicios externos.
process.env.ADMIN_SECRET = process.env.ADMIN_SECRET ?? "test-admin-secret";
process.env.JWT_SECRET = process.env.JWT_SECRET ?? "test-jwt-secret";

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    include: ["server/**/*.test.ts", "server/**/*.spec.ts"],
  },
});
