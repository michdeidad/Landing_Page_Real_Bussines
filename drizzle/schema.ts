import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Catalog items table for custom upholstery and vehicle tuning showcases.
 */
export const catalogItems = mysqlTable("catalog_items", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  description: text("description"),
  /** Public URL of the image in object storage. Image bytes are not stored in this column. */
  imageUrl: text("imageUrl").notNull(),
  // Element category
  category: mysqlEnum("category", [
    "asientos",
    "volantes",
    "puertas",
    "techo",
    "piso_accesorios",
  ]).notNull(),
  // Visual style
  style: mysqlEnum("style", [
    "deportivo_racing",
    "ejecutivo_elegante",
    "personalizado_custom",
  ]).notNull(),
  // Tapete classification (only applies to category "piso_accesorios")
  tapeteType: mysqlEnum("tapeteType", ["termoformado_3d", "normal"]),
  // Materials and tags (comma-separated or descriptive, e.g. "Sintético, Vinil Cuero, Piso toyota, atrapamugre")
  materials: varchar("materials", { length: 255 }),
  tags: varchar("tags", { length: 255 }),
  featured: int("featured").default(0).notNull(), // 1 for highlight in Hero/Showcase
  whatsappMessage: text("whatsappMessage"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type CatalogItem = typeof catalogItems.$inferSelect;
export type InsertCatalogItem = typeof catalogItems.$inferInsert;
