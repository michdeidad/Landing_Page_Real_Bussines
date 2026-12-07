/**
 * Caché ligera de los trabajos destacados del Hero.
 *
 * Guardamos solo los campos que usa el carrusel para que el JSON sea pequeño
 * y quepa de sobra en localStorage. Al recargar (F5) el Hero pinta de inmediato
 * la última copia conocida mientras la API se revalida en segundo plano.
 */

export const FEATURED_CACHE_KEY = "forros_dynamic_featured_cache_v1";

const CACHE_VERSION = 1;
const MAX_CACHED_ITEMS = 12;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

export interface FeaturedCacheItem {
  id?: number;
  title: string;
  description?: string | null;
  imageUrl: string;
  category: string;
  style: string;
  materials?: string | null;
  tags?: string | null;
  featured?: number | null;
  whatsappMessage?: string | null;
}

type StoredCache = {
  version: number;
  savedAt: number;
  items: unknown;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** Convierte un elemento desconocido en una copia mínima y segura. */
function normalizeItem(value: unknown): FeaturedCacheItem | null {
  if (!isRecord(value)) return null;

  const title = typeof value.title === "string" ? value.title.trim() : "";
  const imageUrl =
    typeof value.imageUrl === "string" ? value.imageUrl.trim() : "";
  if (!title || !imageUrl) return null;

  return {
    id: typeof value.id === "number" ? value.id : undefined,
    title,
    description: optionalText(value.description),
    imageUrl,
    category: typeof value.category === "string" ? value.category : "",
    style: typeof value.style === "string" ? value.style : "",
    materials: optionalText(value.materials),
    tags: optionalText(value.tags),
    featured: typeof value.featured === "number" ? value.featured : null,
    whatsappMessage: optionalText(value.whatsappMessage),
  };
}

/**
 * Devuelve los destacados guardados o `[]` si no hay caché válida
 * (vacía, corrupta, de otra versión o demasiado antigua).
 */
export function readFeaturedCache(): FeaturedCacheItem[] {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(FEATURED_CACHE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== CACHE_VERSION) return [];

    const savedAt = parsed.savedAt;
    if (typeof savedAt !== "number" || Date.now() - savedAt > MAX_AGE_MS) {
      return [];
    }
    if (!Array.isArray(parsed.items)) return [];

    return parsed.items
      .map(normalizeItem)
      .filter((item): item is FeaturedCacheItem => item !== null)
      .slice(0, MAX_CACHED_ITEMS);
  } catch {
    // JSON inválido o localStorage bloqueado: el Hero usará la API.
    return [];
  }
}

/**
 * Guarda una copia ligera de los destacados. Con una lista vacía se borra la
 * caché para no mostrar trabajos que ya se desmarcaron en el panel admin.
 */
export function writeFeaturedCache(items: readonly unknown[]): void {
  if (typeof window === "undefined") return;

  try {
    const normalized = items
      .map(normalizeItem)
      .filter((item): item is FeaturedCacheItem => item !== null)
      .slice(0, MAX_CACHED_ITEMS);

    if (normalized.length === 0) {
      window.localStorage.removeItem(FEATURED_CACHE_KEY);
      return;
    }

    const payload: StoredCache = {
      version: CACHE_VERSION,
      savedAt: Date.now(),
      items: normalized,
    };
    window.localStorage.setItem(FEATURED_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // localStorage lleno o bloqueado: el Hero sigue funcionando con la API.
  }
}
