/**
 * Etiquetas legibles de las categorías del catálogo.
 * Se comparten entre la landing page, el carrusel de destacados y el panel /admin
 * para que el texto visible sea siempre el mismo.
 */
export const CATALOG_CATEGORY_LABELS: Record<string, string> = {
  asientos: "Cojinería / Asientos",
  volantes: "Volantes / Timones",
  puertas: "Paneles de Puertas",
  techo: "Techo & Cielo Raso",
  tapetes: "Tapetes",
  accesorios: "Accesorios",
};

export function categoryLabel(category: string): string {
  return CATALOG_CATEGORY_LABELS[category] ?? category.replace(/_/g, " ");
}
