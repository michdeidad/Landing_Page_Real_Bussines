import { drizzle } from "drizzle-orm/mysql2";
import { catalogItems } from "../drizzle/schema";
import dotenv from "dotenv";

dotenv.config();

const db = drizzle(process.env.DATABASE_URL!);

/**
 * Sin datos simulados: el catálogo de la landing page se administra únicamente
 * desde el panel /admin, con los trabajos y materiales reales del taller.
 * La galería debe conservar su estado vacío limpio hasta que se publiquen
 * trabajos propios.
 */
const initialItems: (typeof catalogItems.$inferInsert)[] = [];

async function seed() {
  if (initialItems.length === 0) {
    console.log("Carga semilla deshabilitada: el catálogo se gestiona desde el panel /admin.");
    process.exit(0);
  }

  console.log("Iniciando carga de catálogo semilla...");
  for (const item of initialItems) {
    await db.insert(catalogItems).values(item);
  }
  console.log("¡Carga completada con éxito!");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Error al cargar semilla:", err);
  process.exit(1);
});
