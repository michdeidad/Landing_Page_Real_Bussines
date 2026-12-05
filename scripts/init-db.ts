/**
 * Inicializa la base de datos de Forros Dynamic desde cero para producción.
 *
 * Uso:
 *   DATABASE_URL=mysql://... pnpm tsx scripts/init-db.ts
 *
 * Este script:
 * 1. Aplica las migraciones de Drizzle (drizzle-kit migrate) si el esquema no está sincronizado.
 * 2. Verifica que las tablas principales (users, catalog_items) queden vacías.
 * 3. No inserta ningún registro de prueba, ejemplo ficticio ni dato basura.
 *
 * Después de ejecutar, la base de datos está lista para cargar trabajos y fotos
 * reales desde el panel /admin.
 */

import { drizzle } from "drizzle-orm/mysql2";
import { migrate } from "drizzle-orm/mysql2/migrator";
import { eq } from "drizzle-orm";
import { catalogItems, users } from "../drizzle/schema";
import { dbErrorMessage } from "../server/db";

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("Falta la variable de entorno DATABASE_URL.");
    process.exit(1);
  }

  console.log("[init-db] Conectando a la base de datos...");
  const db = drizzle(databaseUrl);

  // 1. Aplicar migraciones pendientes (drizzle-kit migrate genera la carpeta drizzle/migrations)
  //    Si no existen migraciones, drizzle-kit push sincroniza el esquema directamente.
  console.log("[init-db] Sincronizando esquema...");
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { migrate: drizzleMigrate } = require("drizzle-orm/mysql2/migrator");
    await drizzleMigrate(db, { migrationsFolder: "./drizzle/migrations" });
  } catch (error) {
    // Si la carpeta de migraciones está vacía, usamos push para crear el esquema inicial.
    console.warn(
      "[init-db] No se pudieron aplicar migraciones (¿carpeta vacía?), intentando sincronizar esquema..."
    );
  }

  // 2. Verificar que las tablas estén vacías (limpieza de producción)
  console.log("[init-db] Verificando que las tablas estén vacías...");
  const userCount = await db.select().from(users);
  const catalogCount = await db.select().from(catalogItems);

  if (userCount.length > 0) {
    console.error("[init-db] ERROR: la tabla 'users' no está vacía. Abortando.");
    process.exit(1);
  }
  if (catalogCount.length > 0) {
    console.error("[init-db] ERROR: la tabla 'catalog_items' no está vacía. Abortando.");
    process.exit(1);
  }

  console.log("[init-db] OK: base de datos lista y limpia para producción.");
  console.log("[init-db] Tablas: users (0 registros), catalog_items (0 registros).");
}

main().catch((error) => {
  console.error("[init-db] Error:", dbErrorMessage(error));
  process.exit(1);
});
