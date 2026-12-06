import { eq, desc, and } from "drizzle-orm";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import {
  InsertUser,
  users,
  catalogItems,
  InsertCatalogItem,
  CatalogItem,
} from "../drizzle/schema";

let _db: MySql2Database | null = null;

function isLocalDatabaseHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0"
  );
}

/**
 * TiDB Cloud y casi todos los MySQL remotos exigen TLS. Se activa si la URL
 * trae parámetros `ssl`/`tls` o si el host no es local. No se desactiva la
 * verificación del certificado; para una CA privada, añádela a DATABASE_URL.
 */
export function databaseNeedsSsl(databaseUrl: string): boolean {
  if (/[?&](ssl|tls)(=|&|$)/i.test(databaseUrl)) return true;
  try {
    const { hostname } = new URL(databaseUrl);
    return hostname !== "" && !isLocalDatabaseHost(hostname);
  } catch {
    return false;
  }
}

export async function getDb() {
  const connectionString = process.env.DATABASE_URL;
  if (!_db && connectionString) {
    try {
      const pool = mysql.createPool({
        uri: connectionString,
        ssl: databaseNeedsSsl(connectionString)
          ? { rejectUnauthorized: true }
          : undefined,
        connectionLimit: 10,
      });
      _db = drizzle(pool);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

/** Extrae el mensaje legible de un error de base de datos (MySQL / drizzle). */
export function dbErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    // drizzle-orm / mysql2 envuelve el error SQL en `cause` o expone `sqlMessage`.
    const cause = (error as { cause?: unknown }).cause;
    if (cause instanceof Error) {
      return cause.message;
    }
    const typed = error as { sqlMessage?: string; code?: string; errno?: number };
    if (typed.sqlMessage) return typed.sqlMessage;
    return error.message;
  }
  return String(error);
}

/** Normaliza strings vacíos a null para columnas opcionales de MySQL. */
export function normalizeOptional(value: string | undefined | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db
    .select()
    .from(users)
    .where(eq(users.openId, openId))
    .limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// -------------------------------------------------------------
// Catalog Queries & Mutations
// -------------------------------------------------------------

export async function getCatalogItems(filters?: {
  category?: CatalogItem["category"] | "all";
  style?: CatalogItem["style"] | "all";
}) {
  const db = await getDb();
  if (!db) return [];

  const conditions = [];
  if (filters?.category && filters.category !== "all") {
    conditions.push(eq(catalogItems.category, filters.category));
  }
  if (filters?.style && filters.style !== "all") {
    conditions.push(eq(catalogItems.style, filters.style));
  }

  if (conditions.length > 0) {
    return await db
      .select()
      .from(catalogItems)
      .where(and(...conditions))
      .orderBy(desc(catalogItems.featured), desc(catalogItems.createdAt));
  }

  return await db
    .select()
    .from(catalogItems)
    .orderBy(desc(catalogItems.featured), desc(catalogItems.createdAt));
}

/** Solo los trabajos marcados como destacados (featured = 1) para el Hero. */
export async function getFeaturedCatalogItems() {
  const db = await getDb();
  if (!db) return [];

  return await db
    .select()
    .from(catalogItems)
    .where(eq(catalogItems.featured, 1))
    .orderBy(desc(catalogItems.createdAt));
}

export async function getCatalogItemById(id: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db
    .select()
    .from(catalogItems)
    .where(eq(catalogItems.id, id))
    .limit(1);
  return result[0];
}

export async function createCatalogItem(item: InsertCatalogItem) {
  const db = await getDb();
  if (!db) throw new Error("Database not connected");
  try {
    const result = await db.insert(catalogItems).values(item);
    return result;
  } catch (error) {
    throw new Error(`Failed query: insert into catalog_items ... ${dbErrorMessage(error)}`);
  }
}

export async function deleteCatalogItem(id: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not connected");
  try {
    await db.delete(catalogItems).where(eq(catalogItems.id, id));
    return { success: true };
  } catch (error) {
    throw new Error(`Failed query: delete from catalog_items where id=${id} ... ${dbErrorMessage(error)}`);
  }
}

export async function updateCatalogItem(
  id: number,
  patch: Partial<InsertCatalogItem>
) {
  const db = await getDb();
  if (!db) throw new Error("Database not connected");
  try {
    await db.update(catalogItems).set(patch).where(eq(catalogItems.id, id));
    return { success: true };
  } catch (error) {
    throw new Error(`Failed query: update catalog_items set ... where id=${id} ... ${dbErrorMessage(error)}`);
  }
}

export async function toggleFeaturedCatalogItem(id: number, featured: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not connected");
  try {
    await db
      .update(catalogItems)
      .set({ featured })
      .where(eq(catalogItems.id, id));
    return { success: true };
  } catch (error) {
    throw new Error(`Failed query: update catalog_items set featured=${featured} where id=${id} ... ${dbErrorMessage(error)}`);
  }
}
