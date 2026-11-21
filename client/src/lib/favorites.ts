export type SavedStyleFavorite = {
  itemId: number;
  title: string;
  imageUrl: string;
  category: string;
  style: string;
  color?: string;
  blendMode?: string;
  saturation?: number;
  brightness?: number;
  contrast?: number;
  intensity?: number;
  savedAt: number;
};

const STORAGE_KEY = "forros-dynamic:favorites:v1";
const MAX_FAVORITES = 40;

function isSafeFavorite(value: unknown): value is SavedStyleFavorite {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<SavedStyleFavorite>;
  const itemId = candidate.itemId;
  return typeof itemId === "number" && Number.isInteger(itemId) && itemId > 0 &&
    typeof candidate.title === "string" && candidate.title.length <= 255 &&
    typeof candidate.imageUrl === "string" && candidate.imageUrl.length <= 2048 &&
    typeof candidate.category === "string" && candidate.category.length <= 64 &&
    typeof candidate.style === "string" && candidate.style.length <= 64 &&
    typeof candidate.savedAt === "number";
}

export function readSavedFavorites(): SavedStyleFavorite[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter(isSafeFavorite).slice(0, MAX_FAVORITES) : [];
  } catch {
    return [];
  }
}

export function saveFavorites(favorites: SavedStyleFavorite[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites.filter(isSafeFavorite).slice(0, MAX_FAVORITES)));
  } catch {
    // Private browsing/storage-disabled environments should not break the catalog.
  }
}

export function toggleSavedFavorite(favorite: SavedStyleFavorite) {
  const current = readSavedFavorites();
  const exists = current.some((entry) => entry.itemId === favorite.itemId && entry.color === favorite.color);
  const next = exists
    ? current.filter((entry) => !(entry.itemId === favorite.itemId && entry.color === favorite.color))
    : [favorite, ...current].slice(0, MAX_FAVORITES);
  saveFavorites(next);
  return { favorites: next, saved: !exists };
}

export { STORAGE_KEY };
