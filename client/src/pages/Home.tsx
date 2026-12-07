import React, { useCallback, useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useTheme } from "@/contexts/ThemeContext";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import BackgroundParticles from "@/components/BackgroundParticles";
import FeaturedCarousel from "@/components/FeaturedCarousel";
import { readSavedFavorites, toggleSavedFavorite } from "@/lib/favorites";
import {
  readFeaturedCache,
  writeFeaturedCache,
  type FeaturedCacheItem,
} from "@/lib/featuredCache";
import { Link } from "wouter";
import {
  Sun,
  Moon,
  MessageSquare,
  Shield,
  Layers,
  Sparkles,
  Zap,
  Eye,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Clock,
  Phone,
  Compass,
  Scissors,
  Wrench,
  CheckCircle2,
  Lock,
  ExternalLink,
  Filter,
  Star,
  Award,
  HelpCircle,
  Armchair,
  SprayCan,
  MonitorPlay,
  ShoppingBag,
  Package,
  Menu,
  X,
} from "lucide-react";
import { categoryLabel } from "@/lib/catalog";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary";

const NAV_LINKS: Array<{ href: string; label: string; icon?: boolean }> = [
  { href: "#inicio", label: "Inicio" },
  { href: "#nosotros", label: "Quiénes Somos" },
  { href: "#catalogo", label: "Catálogo" },
  { href: "#accesorios", label: "Accesorios" },
  { href: "#comparativa", label: "Forros vs Tapicería", icon: true },
  { href: "#servicios", label: "Servicios & Proceso" },
  { href: "#contacto", label: "Ubicación" },
];

/** Marca la entrada de historial que añadimos al abrir el visor ampliado. */
const LIGHTBOX_HISTORY_KEY = "forrosDynamicLightbox";

/** Fecha de subida en milisegundos, sea Date o texto según la serialización. */
function uploadedAt(item: { createdAt?: unknown }): number {
  const value = item.createdAt;
  if (value instanceof Date) return value.getTime();
  const time = new Date(String(value)).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export default function Home() {
  const { theme, toggleTheme } = useTheme();

  // Catalog Filters State
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedStyle, setSelectedStyle] = useState<string>("all");
  const [selectedTapeteType, setSelectedTapeteType] = useState<
    "all" | "termoformado_3d" | "normal"
  >("all");

  // Mobile / tablet navigation menu
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Barra de enlaces: detección de desbordamiento y flechas de desplazamiento
  const navRef = useRef<HTMLElement | null>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const syncNavScroll = useCallback(() => {
    const nav = navRef.current;
    if (!nav) return;
    const maxScroll = nav.scrollWidth - nav.clientWidth;
    setCanScrollLeft(maxScroll > 1 && nav.scrollLeft > 1);
    setCanScrollRight(maxScroll > 1 && nav.scrollLeft < maxScroll - 1);
  }, []);

  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    syncNavScroll();
    nav.addEventListener("scroll", syncNavScroll, { passive: true });
    const observer = new ResizeObserver(syncNavScroll);
    observer.observe(nav);
    window.addEventListener("resize", syncNavScroll);
    return () => {
      nav.removeEventListener("scroll", syncNavScroll);
      observer.disconnect();
      window.removeEventListener("resize", syncNavScroll);
    };
  }, [syncNavScroll]);

  const scrollNav = (direction: 1 | -1) => {
    const nav = navRef.current;
    if (!nav) return;
    const amount = Math.max(120, Math.round(nav.clientWidth * 0.6));
    nav.scrollBy({ left: direction * amount, behavior: "smooth" });
  };

  // Lightbox Modal State
  const [activeItem, setActiveItem] = useState<any | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);
  const [showFavorites, setShowFavorites] = useState(false);
  // El inicio muestra solo 3 trabajos; este estado abre la galería completa.
  const [showFullCatalog, setShowFullCatalog] = useState(false);

  // Franja decorativa de capas: se desplaza suavemente al hacer scroll.
  const catalogDepthRef = useRef<HTMLDivElement | null>(null);

  // Entrada de historial propia del visor: mientras esté activa, el gesto
  // "atrás" del móvil cierra solo el lightbox y no abandona la página.
  const lightboxHistoryRef = useRef(false);

  const openLightbox = useCallback((item: any) => {
    if (!lightboxHistoryRef.current) {
      const currentState = window.history.state;
      const nextState =
        currentState && typeof currentState === "object"
          ? { ...currentState }
          : {};
      nextState[LIGHTBOX_HISTORY_KEY] = true;
      window.history.pushState(nextState, "");
      lightboxHistoryRef.current = true;
    }
    setActiveItem(item);
  }, []);

  const closeLightbox = useCallback(() => {
    setActiveItem(null);
    // Si la entrada la creamos nosotros, la retiramos para no dejar pasos
    // extra en el historial. El popstate resultante se ignora porque la marca
    // ya está desactivada.
    if (lightboxHistoryRef.current) {
      lightboxHistoryRef.current = false;
      window.history.back();
    }
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      if (!lightboxHistoryRef.current) return;
      lightboxHistoryRef.current = false;
      setActiveItem(null);
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Profundidad sutil: cada capa de la franja sube a distinta velocidad al
  // hacer scroll. Solo mueve decoración con transform, no afecta al layout.
  useEffect(() => {
    const band = catalogDepthRef.current;
    if (!band) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const layers = Array.from(
      band.querySelectorAll<HTMLElement>("[data-depth-layer]")
    );
    let frame = 0;

    const paint = () => {
      frame = 0;
      const rect = band.getBoundingClientRect();
      const viewport = window.innerHeight || 1;
      const progress = Math.max(
        0,
        Math.min(1, (viewport - rect.top) / (viewport + rect.height))
      );
      const shift = (progress - 0.5) * 2;

      layers.forEach((layer, index) => {
        const depth = (index + 1) * 7;
        layer.style.transform = `translate3d(0, ${(shift * depth).toFixed(2)}px, 0)`;
      });
    };

    const requestPaint = () => {
      if (!frame) frame = window.requestAnimationFrame(paint);
    };

    paint();
    window.addEventListener("scroll", requestPaint, { passive: true });
    window.addEventListener("resize", requestPaint);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", requestPaint);
      window.removeEventListener("resize", requestPaint);
    };
  }, []);

  useEffect(() => {
    setFavoriteIds(readSavedFavorites().map(favorite => favorite.itemId));
  }, []);

  // Si el menú móvil está abierto y la ventana crece a escritorio, se cierra.
  useEffect(() => {
    const closeOnDesktop = () => {
      if (window.innerWidth >= 1024) setMobileMenuOpen(false);
    };
    window.addEventListener("resize", closeOnDesktop);
    return () => window.removeEventListener("resize", closeOnDesktop);
  }, []);

  // TRPC Query for Catalog with Filters
  const { data: catalogItems, isLoading } = trpc.catalog.list.useQuery({
    category:
      selectedCategory === "all" ? undefined : (selectedCategory as any),
    style: selectedStyle === "all" ? undefined : (selectedStyle as any),
  });

  // Featured items for Hero Carousel: solo los trabajos reales marcados como
  // destacados (featured = 1), independientes de los filtros del catálogo.
  const { data: featuredItems, isLoading: isFeaturedLoading } =
    trpc.catalog.featured.useQuery(undefined, { staleTime: 60_000 });

  // Caché instantánea: en una recarga (F5) el Hero pinta de inmediato la última
  // copia guardada mientras la API se revalida en segundo plano. Cuando llega
  // la respuesta real, esa manda y actualiza la caché (o la borra si está vacía).
  const [cachedFeaturedItems] = useState<FeaturedCacheItem[]>(() =>
    readFeaturedCache()
  );
  const heroItems = featuredItems ?? cachedFeaturedItems;
  const isHeroLoading = isFeaturedLoading && heroItems.length === 0;

  useEffect(() => {
    if (featuredItems) writeFeaturedCache(featuredItems);
  }, [featuredItems]);

  const visibleCatalogItems = (
    showFavorites
      ? catalogItems?.filter(item => favoriteIds.includes(item.id))
      : catalogItems
  )?.filter(
    item =>
      selectedTapeteType === "all" || item.tapeteType === selectedTapeteType
  );

  // Vista previa compacta: los 3 trabajos subidos más recientemente.
  const previewCatalogItems = React.useMemo(() => {
    const items = (catalogItems ?? []).filter(
      item =>
        selectedTapeteType === "all" || item.tapeteType === selectedTapeteType
    );
    return [...items].sort((a, b) => uploadedAt(b) - uploadedAt(a)).slice(0, 3);
  }, [catalogItems, selectedTapeteType]);

  // La galería completa se abre con el botón o al aplicar cualquier filtro.
  const catalogFiltersActive =
    showFavorites ||
    selectedCategory !== "all" ||
    selectedStyle !== "all" ||
    selectedTapeteType !== "all";
  const isCatalogExpanded = showFullCatalog || catalogFiltersActive;
  const displayedCatalogItems = isCatalogExpanded
    ? visibleCatalogItems
    : previewCatalogItems;

  const handleFavoriteToggle = (item: any) => {
    const result = toggleSavedFavorite({
      itemId: item.id,
      title: item.title,
      imageUrl: item.imageUrl,
      category: item.category,
      style: item.style,
      savedAt: Date.now(),
    });
    setFavoriteIds(result.favorites.map(favorite => favorite.itemId));
  };

  const categories = [
    { id: "all", label: "Todo el Catálogo" },
    { id: "asientos", label: "Cojinería / Asientos" },
    { id: "volantes", label: "Volantes / Timones" },
    { id: "puertas", label: "Paneles de Puertas" },
    { id: "techo", label: "Techo & Cielo Raso" },
    { id: "tapetes", label: "Tapetes" },
    { id: "accesorios", label: "Accesorios" },
  ];

  const styles = [
    { id: "all", label: "Todos los Estilos" },
    { id: "deportivo_racing", label: "Deportivo Racing (Diamante / Bicolor)" },
    { id: "ejecutivo_elegante", label: "Ejecutivo / Elegante (Liso)" },
    { id: "personalizado_custom", label: "Personalizado / Custom VIP" },
  ];

  const generateWhatsAppDirect = (
    text?: string,
    phone: string = "573143179787"
  ) => {
    const msg =
      text ||
      "¡Hola Forros Dynamic! Quiero cotizar forros para el auto o toda la tapicería automotriz.";
    return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
  };

  /**
   * Lleva al catálogo completo aplicando la categoría indicada y limpiando
   * los demás filtros, para que el visitante vea exactamente lo que pidió.
   */
  const goToCatalogCategory = (categoryId: string) => {
    setShowFullCatalog(true);
    setSelectedCategory(categoryId);
    setSelectedStyle("all");
    setSelectedTapeteType("all");
    setShowFavorites(false);
    document
      .getElementById("catalogo")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /** Abre la galería completa y vuelve al inicio de la sección. */
  const openFullCatalog = () => {
    setShowFullCatalog(true);
    document
      .getElementById("catalogo")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /** Regresa a la vista previa de 3 trabajos y limpia los filtros. */
  const collapseCatalog = () => {
    setShowFullCatalog(false);
    setSelectedCategory("all");
    setSelectedStyle("all");
    setSelectedTapeteType("all");
    setShowFavorites(false);
    document
      .getElementById("catalogo")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-300 relative selection:bg-primary selection:text-white w-full overflow-x-clip">
      {/* Background Particles Canvas with Balanced Sporty Reddish Gradients across 100% viewport */}
      <BackgroundParticles />

      {/* ========================================================= */}
      {/* HEADER / NAVEGACIÓN */}
      {/* ========================================================= */}
      <header className="sticky top-0 z-50 bg-background border-b border-border transition-all w-full">
        <div className="mx-auto flex h-20 w-full max-w-full min-w-0 items-center justify-between gap-3 xl:gap-5 px-5 sm:px-6 lg:px-8 xl:px-10">
          {/* Logo Neón */}
          <a
            href="#"
            onClick={() => setMobileMenuOpen(false)}
            className="flex min-w-0 items-center space-x-2 sm:space-x-3 group shrink-0"
          >
            <div className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-xl bg-primary flex items-center justify-center text-white shadow-[0_0_20px_rgba(255,30,39,0.6)] group-hover:shadow-[0_0_30px_rgba(255,30,39,0.9)] transition-all">
              <Zap className="w-5 h-5 sm:w-6 sm:h-6 fill-white" />
            </div>
            <span className="font-brand font-black text-base min-[380px]:text-lg sm:text-xl lg:text-2xl tracking-wider text-foreground leading-none whitespace-nowrap">
              FORROS <span className="text-primary glow-text">DYNAMIC</span>
            </span>
          </a>

          {/* Nav Links Desktop: carril deslizable con flechas hermanas */}
          <div className="flex flex-1 min-w-0 items-center gap-1">
            <button
              type="button"
              aria-label="Ver enlaces anteriores"
              aria-hidden={!canScrollLeft}
              tabIndex={canScrollLeft ? 0 : -1}
              onClick={() => scrollNav(-1)}
              className={
                "hidden lg:flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-background text-primary shadow-[0_0_10px_rgba(255,30,39,0.35)] transition-all hover:bg-primary hover:text-white " +
                (canScrollLeft
                  ? "visible opacity-100"
                  : "invisible opacity-0 pointer-events-none")
              }
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="relative flex flex-1 min-w-0">
              <nav
                ref={navRef}
                aria-label="Navegación principal"
                className="hidden lg:flex flex-1 min-w-0 overflow-x-auto no-scrollbar scroll-smooth items-center justify-between whitespace-nowrap gap-6 lg:gap-8 text-sm lg:text-base font-semibold tracking-wide px-1"
              >
                {NAV_LINKS.map(link => (
                  <a
                    key={link.href}
                    href={link.href}
                    className="hover:text-primary transition-colors flex items-center gap-1.5 text-foreground shrink-0 whitespace-nowrap"
                  >
                    {link.icon && <Sparkles className="w-4 h-4 shrink-0 text-primary" />}
                    <span>{link.label}</span>
                  </a>
                ))}
              </nav>

              {canScrollLeft && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-8 xl:w-10 bg-gradient-to-r from-background via-background/90 to-transparent"
                />
              )}

              {canScrollRight && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-8 xl:w-10 bg-gradient-to-l from-background via-background/90 to-transparent"
                />
              )}
            </div>

            <button
              type="button"
              aria-label="Ver más enlaces"
              aria-hidden={!canScrollRight}
              tabIndex={canScrollRight ? 0 : -1}
              onClick={() => scrollNav(1)}
              className={
                "hidden lg:flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/50 bg-background text-primary shadow-[0_0_10px_rgba(255,30,39,0.35)] transition-all hover:bg-primary hover:text-white " +
                (canScrollRight
                  ? "visible opacity-100"
                  : "invisible opacity-0 pointer-events-none")
              }
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Action Header Group */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
            {/* Theme Toggle Button */}
            {toggleTheme && (
              <Button
                variant="outline"
                size="icon"
                onClick={toggleTheme}
                className="rounded-xl border-border bg-card/60 hover:border-primary/50 text-foreground transition-all h-10 w-10 hidden sm:inline-flex shrink-0"
                title={
                  theme === "dark"
                    ? "Cambiar a Modo Claro (Titanium)"
                    : "Cambiar a Modo Oscuro"
                }
              >
                {theme === "dark" ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-primary" />
                )}
              </Button>
            )}

            {/* Direct WhatsApp Button in Neon Red */}
            <a
              href={generateWhatsAppDirect()}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-block shrink-0 min-w-0"
            >
              <Button className="cyber-button bg-primary hover:bg-primary/90 text-white font-heading font-bold text-xs sm:text-sm 2xl:text-base uppercase px-3 sm:px-4 xl:px-6 py-2.5 sm:py-3 shadow-[0_0_20px_rgba(255,30,39,0.45)] hover:shadow-[0_0_30px_rgba(255,30,39,0.7)] transition-all whitespace-nowrap shrink-0 min-w-0">
                <MessageSquare className="w-4 h-4 mr-2 shrink-0" />
                <span className="min-w-0 truncate">Cotizar por WhatsApp</span>
              </Button>
            </a>

            {/* Menú móvil: solo por debajo de lg (la barra de enlaces aparece desde 1024px) */}
            <Button
              variant="outline"
              size="icon"
              onClick={() => setMobileMenuOpen(open => !open)}
              aria-label={
                mobileMenuOpen
                  ? "Cerrar menú de navegación"
                  : "Abrir menú de navegación"
              }
              aria-expanded={mobileMenuOpen}
              aria-controls="menu-responsive"
              className="lg:hidden rounded-xl border-border bg-card/60 hover:border-primary/50 text-foreground h-10 w-10 shrink-0"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </Button>
          </div>
        </div>

        {/* Menú desplegable: móvil, tablet y portátiles pequeños */}
        <div
          id="menu-responsive"
          className={
            "lg:hidden grid bg-background transition-all duration-[600ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none " +
            (mobileMenuOpen
              ? "grid-rows-[1fr] opacity-100 pointer-events-auto"
              : "grid-rows-[0fr] opacity-0 pointer-events-none")
          }
        >
          {/*
            La animación va sobre la fila del grid (0fr → 1fr), así el alto real
            se abre y se cierra de forma continua. El recorte queda en este
            contenedor interno y el borde inferior del header nunca se corta.
          */}
          <div className="min-h-0 overflow-hidden">
            <nav className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-10 pt-4 pb-8 border-t border-border flex flex-col gap-1 max-h-[calc(100dvh-5.5rem)] overflow-y-auto">
              {NAV_LINKS.map((link, i) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={
                    "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm sm:text-base font-semibold " +
                    "hover:bg-primary/10 hover:text-primary transition-colors " +
                    "opacity-0 translate-y-2 transition-all duration-300 ease-out " +
                    (mobileMenuOpen ? "opacity-100 translate-y-0" : "")
                  }
                  style={{ transitionDelay: mobileMenuOpen ? `${i * 40}ms` : "0ms" }}
                >
                  {link.icon && (
                    <Sparkles className="w-4 h-4 shrink-0 text-primary" />
                  )}
                  {link.label}
                </a>
              ))}
              {toggleTheme && (
                <button
                  type="button"
                  onClick={() => {
                    toggleTheme();
                    setMobileMenuOpen(false);
                  }}
                  className={
                    "sm:hidden flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-semibold text-left " +
                    "hover:bg-primary/10 hover:text-primary transition-colors " +
                    "opacity-0 translate-y-2 transition-all duration-300 ease-out " +
                    (mobileMenuOpen ? "opacity-100 translate-y-0" : "")
                  }
                  style={{ transitionDelay: mobileMenuOpen ? "280ms" : "0ms" }}
                >
                  {theme === "dark" ? (
                    <Sun className="w-4 h-4 shrink-0 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 shrink-0 text-primary" />
                  )}
                  {theme === "dark"
                    ? "Cambiar a modo claro"
                    : "Cambiar a modo oscuro"}
                </button>
              )}
              <a
                href={generateWhatsAppDirect()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setMobileMenuOpen(false)}
                className={
                  "sm:hidden mt-2 " +
                  "opacity-0 translate-y-2 transition-all duration-300 ease-out " +
                  (mobileMenuOpen ? "opacity-100 translate-y-0" : "")
                }
                style={{ transitionDelay: mobileMenuOpen ? "320ms" : "0ms" }}
              >
                <Button className="cyber-button w-full bg-primary hover:bg-primary/90 text-white font-heading font-bold text-sm uppercase px-5 py-3 shadow-[0_0_20px_rgba(255,30,39,0.45)]">
                  <MessageSquare className="w-4 h-4 mr-2" />
                  Cotizar por WhatsApp
                </Button>
              </a>
            </nav>
          </div>
        </div>
      </header>

      <main className="relative z-10 w-full overflow-x-hidden overflow-x-clip">
        {/* ========================================================= */}
        {/* HERO SECTION */}
        {/* ========================================================= */}
        <section
          id="inicio"
          className="pt-12 pb-20 md:pt-20 md:pb-32 overflow-hidden overflow-x-clip relative w-full"
        >
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16 overflow-x-clip">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-10 xl:gap-16 items-center overflow-x-clip">
              {/* Left Column: Headlines & Call to Actions */}
              <div className="xl:col-span-7 space-y-6 text-left min-w-0">
                {/* Brand Slogan Badge */}
                <div className="inline-flex w-fit max-w-full items-center justify-start gap-2 px-3 py-1 sm:px-4 sm:py-1.5 rounded-xl sm:rounded-full border border-primary/30 bg-primary/10 text-primary font-mono text-[9px] sm:text-xs font-semibold uppercase tracking-normal sm:tracking-widest backdrop-blur shadow-sm min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary animate-ping shrink-0" />
                  <span className="whitespace-normal break-words max-w-full min-w-0 leading-tight text-left">
                    Slogan: Versatilidad · Calidad · Protección
                  </span>
                </div>

                {/* Main Headline */}
                <h1 className="text-[clamp(1.85rem,8vw,2.25rem)] sm:text-5xl md:text-6xl xl:text-[4.5rem] 2xl:text-[5rem] font-black font-heading leading-[1.08] tracking-tight uppercase break-words">
                  Transformamos el interior de tu vehículo{" "}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-red-600 to-foreground dark:via-red-500">
                    a otro nivel
                  </span>
                </h1>

                {/* Subtitle / Value proposition */}
                <p className="text-base sm:text-lg md:text-xl lg:text-[22px] text-muted-foreground max-w-3xl font-normal leading-relaxed">
                  Taller en Bucaramanga con dos modalidades principales: forros
                  para el auto o toda la tapicería automotriz. El material
                  principal es el Sintético; también trabajamos Vinil Cuero,
                  Vinil Ferro, Pranna y muchos otros.
                </p>

                {/* CTA Buttons */}
                <div className="flex flex-wrap items-center gap-4 pt-4">
                  <a href="#catalogo">
                    <Button className="cyber-button bg-primary hover:bg-primary/90 text-white font-heading font-bold text-sm sm:text-base lg:text-lg tracking-wide uppercase px-8 sm:px-9 py-6 sm:py-7 rounded-none shadow-[0_0_25px_rgba(255,30,39,0.5)]">
                      Explorar Catálogo
                      <ArrowRight className="w-5 h-5 ml-2" />
                    </Button>
                  </a>

                  <a href="#comparativa">
                    <Button
                      variant="outline"
                      className="cyber-button border-border/80 hover:border-primary/80 bg-card/60 backdrop-blur font-heading font-bold text-sm sm:text-base lg:text-lg tracking-wide uppercase px-7 sm:px-8 py-6 sm:py-7 rounded-none text-foreground hover:bg-primary/10"
                    >
                      <HelpCircle className="w-5 h-5 mr-2 text-primary" />
                      ¿Forros o tapicería?
                    </Button>
                  </a>
                </div>

                {/* Trust Badges */}
                <div className="pt-8 border-t border-border/60 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-6 text-left">
                  <div className="flex items-baseline justify-between gap-4 sm:block min-w-0">
                    <div className="font-heading font-black text-3xl sm:text-4xl 2xl:text-5xl text-primary shrink-0">
                      100%
                    </div>
                    <div className="text-sm sm:text-base lg:text-lg text-muted-foreground uppercase font-mono font-medium sm:mt-1 text-right sm:text-left">
                      Moldes a Medida
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 sm:block min-w-0">
                    <div className="font-heading font-black text-3xl sm:text-4xl 2xl:text-5xl text-foreground shrink-0">
                      +5 Años
                    </div>
                    <div className="text-sm sm:text-base lg:text-lg text-muted-foreground uppercase font-mono font-medium sm:mt-1 text-right sm:text-left">
                      Garantía Escrita
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 sm:block min-w-0">
                    <div className="font-heading font-black text-3xl sm:text-4xl 2xl:text-5xl text-primary shrink-0">
                      Sintético
                    </div>
                    <div className="text-sm sm:text-base lg:text-lg text-muted-foreground uppercase font-mono font-medium sm:mt-1 text-right sm:text-left">
                      Material principal
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column: Showcase / Carrusel de Destacados Reales */}
              <div className="xl:col-span-5 relative min-w-0">
                <div className="relative mx-auto max-w-md xl:max-w-none">
                  {/* Glowing Ambient Backdrop */}
                  <div className="absolute -inset-2 bg-gradient-to-r from-primary to-red-600 rounded-3xl blur-2xl opacity-20 -z-10 animate-pulse" />

                  {/* Carrusel Automático de Trabajos Destacados Reales */}
                  <FeaturedCarousel
                    items={heroItems}
                    isLoading={isHeroLoading}
                    onSelectPhoto={openLightbox}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* SECCIÓN QUIÉNES SOMOS / TALLER ARTESANAL */}
        {/* ========================================================= */}
        <section
          id="nosotros"
          className="py-20 md:py-28 scroll-mt-20 border-t border-border/50 bg-card/60 backdrop-blur-sm relative w-full"
        >
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
            <div className="text-center max-w-4xl mx-auto mb-16">
              <Badge className="bg-primary/10 text-primary border-primary/30 uppercase sm:tracking-widest text-sm sm:text-base lg:text-lg px-4 py-1.5 mb-3 font-semibold whitespace-normal max-w-full">
                <Award className="w-4 h-4 mr-1.5 inline" /> Maestría &
                Confección Especializada
              </Badge>
              <h2 className="text-3xl md:text-5xl lg:text-6xl font-black font-heading tracking-tight uppercase">
                QUIÉNES <span className="text-primary glow-text">SOMOS</span>
              </h2>
              <p className="text-base sm:text-lg md:text-xl lg:text-[21px] text-muted-foreground mt-4 leading-relaxed font-normal">
                En <strong className="text-foreground">Forros Dynamic</strong>{" "}
                trabajamos principalmente dos tipos de trabajo: forros para el
                auto o toda la tapicería automotriz. El material principal es el
                Sintético, y también confeccionamos en Vinil Cuero, Vinil Ferro,
                Pranna y muchos otros disponibles en el taller.
              </p>
            </div>

            {/* 3 Brand Pillars Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 mb-12">
              <Card className="cyber-panel p-6 sm:p-8 lg:p-9 rounded-2xl bg-card border-border flex flex-col justify-between shadow-sm">
                <div>
                  <div className="w-14 h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5 shadow-sm">
                    <Zap className="w-7 h-7" />
                  </div>
                  <Badge
                    variant="outline"
                    className="text-xs sm:text-sm font-semibold uppercase mb-3 text-primary border-primary/30"
                  >
                    Pilar 01
                  </Badge>
                  <h3 className="font-heading font-bold text-xl sm:text-2xl lg:text-3xl text-foreground mb-3">
                    Versatilidad Total
                  </h3>
                  <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed">
                    Dos modalidades para cualquier vehículo: forros para el auto
                    o toda la tapicería automotriz, en compactos, sedanes,
                    camionetas SUV y camperos. Personalización en colores,
                    costuras y combinaciones.
                  </p>
                </div>
              </Card>

              <Card className="cyber-panel p-6 sm:p-8 lg:p-9 rounded-2xl bg-card border-border flex flex-col justify-between shadow-sm">
                <div>
                  <div className="w-14 h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5 shadow-sm">
                    <Shield className="w-7 h-7" />
                  </div>
                  <Badge
                    variant="outline"
                    className="text-xs sm:text-sm font-semibold uppercase mb-3 text-primary border-primary/30"
                  >
                    Pilar 02
                  </Badge>
                  <h3 className="font-heading font-bold text-xl sm:text-2xl lg:text-3xl text-foreground mb-3">
                    Calidad de Concesionario
                  </h3>
                  <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed">
                    El Sintético es el material principal. También trabajamos
                    Vinil Cuero, Vinil Ferro, Pranna y muchos otros materiales
                    del taller, con costura reforzada pensada para el uso diario
                    del vehículo.
                  </p>
                </div>
              </Card>

              <Card className="cyber-panel p-6 sm:p-8 lg:p-9 rounded-2xl bg-card border-border flex flex-col justify-between shadow-sm">
                <div>
                  <div className="w-14 h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-5 shadow-sm">
                    <CheckCircle2 className="w-7 h-7 text-green-500" />
                  </div>
                  <Badge
                    variant="outline"
                    className="text-xs sm:text-sm font-semibold uppercase mb-3 text-green-500 border-green-500/30"
                  >
                    Pilar 03
                  </Badge>
                  <h3 className="font-heading font-bold text-xl sm:text-2xl lg:text-3xl text-foreground mb-3">
                    Protección Sin Daños
                  </h3>
                  <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed">
                    Nuestros forros a medida protegen la tapicería original
                    contra derrames, rayos UV y desgaste diario, preservando el
                    valor de reventa de tu automóvil con instalación profesional
                    garantizada.
                  </p>
                </div>
              </Card>
            </div>

            {/* Direct Workshop & Location Information Card */}
            <div className="rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/10 via-card to-primary/5 p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row items-center justify-between gap-6 shadow-md">
              <div className="space-y-2 text-left">
                <span className="text-xs sm:text-sm font-mono uppercase tracking-widest text-primary font-bold block">
                  Taller Principal & Atención Especializada
                </span>
                <h4 className="text-xl sm:text-2xl lg:text-3xl font-heading font-bold text-foreground">
                  Taller Especializado & Fabricación Directa
                </h4>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6 text-sm sm:text-base lg:text-[17px] text-muted-foreground pt-1">
                  <a
                    href="https://share.google/exC9LRd2gCqGdJyZF"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-2 text-foreground font-semibold hover:text-primary transition-colors underline decoration-primary/40 underline-offset-4 group"
                    title="Abrir ubicación oficial en Google Maps"
                  >
                    <MapPin className="w-5 h-5 text-primary shrink-0 group-hover:scale-110 transition-transform" />
                    <span>
                      Cll 21 N° 18 - 56, Barrio San Francisco, Bucaramanga
                    </span>
                    <ExternalLink className="w-4 h-4 text-primary shrink-0" />
                  </a>
                  <div className="flex items-start space-x-2">
                    <Phone className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-0.5">
                      <span className="whitespace-nowrap">314 317 9787</span>
                      <span className="whitespace-nowrap">311 273 4249</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <a
                  href="https://share.google/exC9LRd2gCqGdJyZF"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    variant="outline"
                    className="cyber-button border-primary/40 hover:border-primary bg-card text-foreground font-heading font-bold text-xs sm:text-sm lg:text-base uppercase px-5 py-5 sm:py-6 shadow-sm"
                  >
                    <MapPin className="w-4 h-4 mr-2 text-primary" />
                    Ver Mapa / GPS
                  </Button>
                </a>
                <a
                  href={generateWhatsAppDirect(
                    "¡Hola Forros Dynamic! Deseo solicitar información sobre forros y tapicería para mi vehículo.",
                    "573143179787"
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button className="cyber-button bg-primary hover:bg-primary/90 text-white font-heading font-bold text-xs sm:text-sm lg:text-base uppercase px-6 py-5 sm:py-6 shadow-[0_0_20px_rgba(255,30,39,0.35)]">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Escribir por WhatsApp
                  </Button>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* CATÁLOGO DINÁMICO CON FILTROS INTELIGENTES */}
        {/* ========================================================= */}
        <section
          id="catalogo"
          className="relative py-20 md:py-28 scroll-mt-20 bg-secondary/10 w-full"
        >
          {/* Transición en capas: la galería parece una hoja que se desliza
              sobre el bloque anterior. Solo es decoración y se mueve con el
              scroll, sin tocar el layout ni las fotografías. */}
          <div
            ref={catalogDepthRef}
            aria-hidden="true"
            className="pointer-events-none relative -mt-4 sm:-mt-6 mb-5 sm:mb-6 h-12 sm:h-14 w-full overflow-x-clip"
          >
            <div
              data-depth-layer
              className="absolute inset-x-3 sm:inset-x-8 top-0 h-10 rounded-b-[2rem] border-b border-primary/20 bg-gradient-to-b from-transparent via-card/35 to-secondary/20 will-change-transform"
            />
            <div
              data-depth-layer
              className="absolute inset-x-8 sm:inset-x-20 top-2 h-8 rounded-b-[1.75rem] border-b border-primary/30 bg-gradient-to-b from-transparent to-primary/[0.07] will-change-transform"
            />
            <div
              data-depth-layer
              className="absolute inset-x-14 sm:inset-x-32 top-4 h-6 rounded-b-[1.5rem] border-b border-white/10 bg-primary/[0.04] will-change-transform"
            />
          </div>
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
            {/* Catalog Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 gap-4">
              <div>
                <Badge className="bg-primary/10 text-primary border-primary/30 uppercase sm:tracking-widest text-sm sm:text-base lg:text-lg px-4 py-1.5 mb-3 font-semibold whitespace-normal max-w-full">
                  <Layers className="w-4 h-4 mr-1.5 inline" /> Galería de
                  Trabajos Reales
                </Badge>
                <h2 className="text-3xl md:text-5xl lg:text-6xl font-black font-heading tracking-tight uppercase">
                  CATÁLOGO{" "}
                  <span className="text-primary glow-text">EXCLUSIVO</span>
                </h2>
                <p className="text-base sm:text-lg md:text-xl lg:text-[20px] text-muted-foreground mt-3 max-w-3xl leading-relaxed font-normal">
                  Explora los trabajos reales del taller. Cada pieza corresponde
                  a forros para el auto o a toda la tapicería automotriz,
                  confeccionada a la medida del vehículo.
                </p>
              </div>

              {/* Public Favorites */}
              <div className="flex items-center gap-3 shrink-0">
                {favoriteIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowFavorites(current => !current)}
                    className={`inline-flex items-center rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors shadow-sm ${
                      showFavorites
                        ? "border-primary bg-primary text-white"
                        : "border-primary/30 bg-card text-primary hover:bg-primary/10"
                    }`}
                    aria-pressed={showFavorites}
                  >
                    <Star
                      className="mr-1.5 h-3.5 w-3.5"
                      fill={showFavorites ? "currentColor" : "none"}
                    />{" "}
                    Favoritos ({favoriteIds.length})
                  </button>
                )}
              </div>
            </div>

            {/* Smart Filters Bar (solo en la galería completa) */}
            {isCatalogExpanded && (
              <div className="space-y-5 mb-10 p-6 sm:p-7 rounded-2xl bg-card border border-border shadow-sm">
              {/* Filter Row 1: By Element */}
              <div>
                <span className="text-sm lg:text-base font-mono uppercase tracking-wider text-muted-foreground block mb-2.5 flex items-center font-semibold">
                  <Filter className="w-4 h-4 mr-2 text-primary" /> 1. Filtrar
                  por Elemento:
                </span>
                <div className="flex flex-wrap gap-2.5">
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        if (cat.id !== "tapetes") setSelectedTapeteType("all");
                      }}
                      className={`text-sm sm:text-base lg:text-[17px] font-semibold px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl transition-all border ${
                        selectedCategory === cat.id
                          ? "bg-primary text-white border-primary shadow-[0_0_15px_rgba(255,30,39,0.35)]"
                          : "bg-secondary/40 text-foreground border-border hover:bg-secondary"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter Row 2: By Style */}
              <div className="pt-4 border-t border-border/40">
                <span className="text-sm lg:text-base font-mono uppercase tracking-wider text-muted-foreground block mb-2.5 font-semibold">
                  2. Filtrar por Estilo Visual:
                </span>
                <div className="flex flex-wrap gap-2.5">
                  {styles.map(st => (
                    <button
                      key={st.id}
                      onClick={() => setSelectedStyle(st.id)}
                      className={`text-sm sm:text-base lg:text-[17px] font-semibold px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl transition-all border ${
                        selectedStyle === st.id
                          ? "bg-foreground text-background border-foreground shadow-sm"
                          : "bg-secondary/40 text-muted-foreground border-border hover:text-foreground hover:bg-secondary"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
              {/* Filter Row 3: Tapete classification (only for the Tapetes category) */}
              {selectedCategory === "tapetes" && (
                <div className="pt-4 border-t border-border/40">
                  <span className="text-sm lg:text-base font-mono uppercase tracking-wider text-muted-foreground block mb-2.5 font-semibold">
                    3. Tipo de Tapete:
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {[
                      { id: "all", label: "Todos los Tapetes" },
                      {
                        id: "termoformado_3d",
                        label: "Tapetes Termoformados 3D",
                      },
                      { id: "normal", label: "Tapetes normales" },
                    ].map(tapete => (
                      <button
                        key={tapete.id}
                        onClick={() =>
                          setSelectedTapeteType(
                            tapete.id as "all" | "termoformado_3d" | "normal"
                          )
                        }
                        className={`text-sm sm:text-base lg:text-[17px] font-semibold px-4 sm:px-5 py-2.5 sm:py-3 rounded-xl transition-all border ${
                          selectedTapeteType === tapete.id
                            ? "bg-primary text-white border-primary shadow-[0_0_15px_rgba(255,30,39,0.35)]"
                            : "bg-secondary/40 text-foreground border-border hover:bg-secondary"
                        }`}
                      >
                        {tapete.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              </div>
            )}

            {!isCatalogExpanded && (
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <p className="flex items-center gap-2 font-mono text-xs sm:text-sm uppercase tracking-wider text-muted-foreground">
                  <Sparkles className="h-4 w-4 text-primary" />
                  Vista previa · 3 trabajos más recientes
                </p>
                <button
                  type="button"
                  onClick={openFullCatalog}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-card px-3.5 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/10"
                >
                  Ver todos
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                {(isCatalogExpanded ? [1, 2, 3, 4, 5, 6] : [1, 2, 3]).map(i => (
                  <div key={i} className="space-y-3">
                    <Skeleton className="h-56 w-full rounded-2xl" />
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ))}
              </div>
            ) : displayedCatalogItems &&
              displayedCatalogItems.length > 0 ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                  {displayedCatalogItems.map(item => (
                  <Card
                    key={item.id}
                    className="cyber-panel overflow-hidden rounded-2xl border-border bg-card flex flex-col justify-between group shadow-sm hover:shadow-xl transition-all"
                  >
                    {/* Foto completa con cristal esmerilado: la imagen no se
                        recorta y el espacio sobrante conserva el color de la foto */}
                    <div
                      className="relative aspect-4/3 w-full overflow-hidden cursor-pointer bg-slate-950/45"
                      onClick={() => openLightbox(item)}
                    >
                      {/* Resplandor ambiental con la misma foto desenfocada */}
                      <img
                        src={optimizeCloudinaryUrl(item.imageUrl, 600)}
                        alt=""
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl saturate-150 select-none"
                        loading="lazy"
                      />
                      <div className="relative flex h-full w-full items-center justify-center overflow-hidden border border-white/15 bg-white/[0.05] backdrop-blur-xl">
                        {/* Highlight superior y viñeta suave con tinte del tema */}
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-primary/10" />
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/30" />

                        <img
                          src={optimizeCloudinaryUrl(item.imageUrl, 600)}
                          alt={`${item.title} — ${categoryLabel(item.category)} en Bucaramanga`}
                          className="relative z-10 block h-full w-full max-h-full max-w-full object-contain object-center select-none"
                          loading="lazy"
                        />
                      </div>
                    </div>

                    {/* Card Content & Direct WhatsApp Action */}
                    <div className="p-5 sm:p-6 lg:p-7 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                          {item.featured === 1 && (
                            <Badge className="text-xs sm:text-sm bg-primary/10 text-primary border-primary/30 font-semibold px-2.5 py-0.5">
                              ★ Destacado
                            </Badge>
                          )}
                          <Badge
                            variant="outline"
                            className="text-xs sm:text-sm capitalize border-border font-semibold px-2.5 py-0.5"
                          >
                            {item.style.replace("_", " ")}
                          </Badge>
                          <Badge
                            variant="secondary"
                            className="text-xs sm:text-sm capitalize px-2.5 py-0.5"
                          >
                            {categoryLabel(item.category)}
                          </Badge>
                          {item.tapeteType && (
                            <Badge className="text-xs sm:text-sm bg-primary/10 text-primary border-primary/30 font-semibold px-2.5 py-0.5">
                              {item.tapeteType === "termoformado_3d"
                                ? "Tapete 3D"
                                : "Tapete normal"}
                            </Badge>
                          )}
                        </div>
                        <h3 className="font-heading font-bold text-lg sm:text-xl lg:text-2xl text-foreground mb-2.5 leading-snug group-hover:text-primary transition-colors">
                          {item.title}
                        </h3>
                        <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground line-clamp-3 leading-relaxed mb-3">
                          {item.description}
                        </p>
                        {item.materials && (
                          <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-4">
                            <span className="font-semibold text-foreground">
                              Materiales:{" "}
                            </span>
                            {item.materials}
                          </p>
                        )}
                      </div>

                      {/* Bottom Actions: visor y favoritos, siempre fuera de la foto */}
                      <div className="pt-3.5 border-t border-border/50 space-y-3">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => openLightbox(item)}
                            className="flex-1 border-primary/30 text-primary hover:bg-primary/10"
                          >
                            <Eye className="w-4 h-4 mr-1.5" />
                            Ver en Alta Resolución
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleFavoriteToggle(item)}
                            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-all ${favoriteIds.includes(item.id) ? "border-amber-300 bg-amber-300 text-black shadow-[0_0_18px_rgba(252,211,77,0.45)]" : "border-border bg-secondary/60 text-foreground hover:border-amber-300 hover:text-amber-300"}`}
                            aria-label={
                              favoriteIds.includes(item.id)
                                ? `Quitar ${item.title} de favoritos`
                                : `Guardar ${item.title} en favoritos`
                            }
                            aria-pressed={favoriteIds.includes(item.id)}
                          >
                            <Star
                              className="h-4 w-4"
                              fill={
                                favoriteIds.includes(item.id)
                                  ? "currentColor"
                                  : "none"
                              }
                            />
                          </button>
                        </div>

                        <a
                          href={`https://wa.me/573143179787?text=${encodeURIComponent(
                            item.whatsappMessage ||
                              `Hola Forros Dynamic, me interesa el trabajo "${item.title}". ¿Podrían brindarme información y cotización?`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full block"
                        >
                          <Button className="w-full max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm lg:text-base uppercase rounded-xl transition-all shadow-[0_0_15px_rgba(255,30,39,0.25)]">
                            <MessageSquare className="w-4 h-4 mr-1.5" />
                            Me interesa este trabajo (Cotizar)
                          </Button>
                        </a>
                      </div>
                    </div>
                  </Card>
                  ))}
                </div>

                {!isCatalogExpanded && (
                  <div className="relative mt-10 sm:mt-12 overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-card via-card to-primary/[0.08] px-6 py-8 sm:px-10 sm:py-10 text-center shadow-[0_24px_70px_-40px_rgba(0,0,0,0.95)]">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
                    <p className="font-mono text-[11px] sm:text-xs font-bold uppercase tracking-[0.22em] text-primary">
                      Galería completa
                    </p>
                    <p className="mx-auto mt-3 max-w-xl text-sm sm:text-base leading-relaxed text-muted-foreground">
                      Hay muchos más trabajos en el taller. Abre el catálogo
                      completo para verlos todos y filtrar por elemento, estilo
                      o tipo de tapete.
                    </p>
                    <Button
                      type="button"
                      onClick={openFullCatalog}
                      className="mt-6 h-auto whitespace-normal rounded-xl px-6 py-3 text-xs sm:text-sm font-heading font-bold uppercase shadow-[0_0_25px_rgba(255,30,39,0.3)]"
                    >
                      <Layers className="mr-2 h-4 w-4" />
                      Explorar catálogo completo
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </Button>
                  </div>
                )}

                {isCatalogExpanded && (
                  <div className="mt-10 flex justify-center">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={collapseCatalog}
                      className="rounded-xl border-border"
                    >
                      <ChevronLeft className="mr-2 h-4 w-4" />
                      Volver a la vista previa
                    </Button>
                  </div>
                )}
              </>
            ) : (
              /* Clean Empty State without mock or broken images */
              <div className="text-center py-16 px-6 bg-card/60 backdrop-blur rounded-2xl border border-dashed border-border max-w-2xl mx-auto shadow-sm">
                <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mx-auto mb-4">
                  <Layers className="w-7 h-7" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold font-heading text-foreground">
                  {showFavorites
                    ? "No tienes estilos guardados como favoritos"
                    : "Galería en Actualización"}
                </h3>
                <p className="text-sm sm:text-base text-muted-foreground mt-2 max-w-md mx-auto leading-relaxed">
                  {showFavorites
                    ? "Haz clic en la estrella de cualquier trabajo para guardarlo y revisarlo luego aquí."
                    : "Actualmente estamos subiendo nuevas fotografías de proyectos terminados en nuestro taller. Escríbenos por WhatsApp y te compartiremos fotos de trabajos para tu modelo."}
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  {showFavorites ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowFavorites(false)}
                    >
                      Ver Todo el Catálogo
                    </Button>
                  ) : (
                    <a
                      href={generateWhatsAppDirect(
                        "¡Hola Forros Dynamic! Me gustaría ver fotografías de trabajos recientes para mi vehículo."
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button className="cyber-button bg-primary text-white font-heading font-bold text-xs sm:text-sm uppercase px-6 py-5">
                        <MessageSquare className="w-4 h-4 mr-2" />
                        Solicitar Fotos por WhatsApp
                      </Button>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* ========================================================= */}
        {/* ACCESORIOS AUTOMOTRICES */}
        {/* ========================================================= */}
        <section
          id="accesorios"
          className="py-20 md:py-28 border-t border-border/50 bg-card/60 backdrop-blur-sm w-full scroll-mt-20"
        >
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
            <div className="text-center max-w-4xl mx-auto mb-14">
              <Badge className="bg-primary/10 text-primary border-primary/30 uppercase sm:tracking-widest text-sm sm:text-base lg:text-lg px-4 py-1.5 mb-3 font-semibold whitespace-normal max-w-full">
                <Package className="w-4 h-4 mr-1.5 inline" /> Equipamiento &
                Confort
              </Badge>
              <h2 className="text-3xl md:text-5xl lg:text-6xl font-black font-heading tracking-tight uppercase">
                ACCESORIOS{" "}
                <span className="text-primary glow-text">AUTOMOTRICES</span>
              </h2>
              <p className="text-base sm:text-lg md:text-xl lg:text-[20px] text-muted-foreground mt-4 leading-relaxed font-normal">
                En <strong className="text-foreground">Forros Dynamic</strong>{" "}
                no solo realizamos tapicería y personalización integral de la
                cojinería automotriz: también contamos con una amplia variedad
                de accesorios para equipar y dar confort a tu vehículo.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {[
                {
                  icon: Armchair,
                  title: "Cabeceros cervicales",
                  desc: "Soporte ergonómico para el cuello, ideal para viajes largos y trayectos diarios.",
                },
                {
                  icon: SprayCan,
                  title: "Ambientadores",
                  desc: "Aromas y difusores para mantener el interior de tu vehículo fresco y agradable.",
                },
                {
                  icon: MonitorPlay,
                  title: "Pantallas multimedia",
                  desc: "Entretenimiento y conectividad para acompañantes y pasajeros durante el recorrido.",
                },
                {
                  icon: ShoppingBag,
                  title: "Bolsitas organizadoras en tela",
                  desc: "Orden y practicidad para guardar objetos pequeños sin ocupar los asientos.",
                },
              ].map(accessory => {
                const Icon = accessory.icon;
                return (
                  <Card
                    key={accessory.title}
                    className="cyber-panel p-6 sm:p-7 lg:p-8 rounded-2xl bg-card border-border shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="w-12 h-12 lg:w-14 lg:h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4 shadow-sm">
                        <Icon className="w-6 h-6 lg:w-7 lg:h-7" />
                      </div>
                      <h3 className="font-heading font-bold text-lg sm:text-xl lg:text-2xl text-foreground mb-2.5">
                        {accessory.title}
                      </h3>
                      <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed font-normal">
                        {accessory.desc}
                      </p>
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="mt-10 rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/15 via-card to-primary/10 p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row items-center justify-between gap-6 shadow-md">
              <div className="space-y-2 text-left">
                <Badge className="bg-primary/20 text-primary border-primary/40 text-xs sm:text-sm font-semibold uppercase px-3 py-0.5">
                  Catálogo de accesorios
                </Badge>
                <h4 className="text-xl sm:text-2xl lg:text-3xl font-heading font-bold text-foreground">
                  Equipa tu vehículo con accesorios del taller
                </h4>
                <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground max-w-2xl leading-relaxed">
                  Además de cabeceros cervicales, ambientadores, pantallas
                  multimedia y bolsitas organizadoras en tela, manejamos muchos
                  otros accesorios. Consulta disponibilidad y cotiza
                  directamente con nosotros.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0 max-w-full">
                <Button
                  onClick={() => goToCatalogCategory("accesorios")}
                  className="cyber-button flex-1 max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm lg:text-base uppercase font-heading font-bold text-white rounded-xl shadow-[0_0_20px_rgba(255,30,39,0.35)]">
                  <Filter className="w-4 h-4 mr-2" />
                  Ver accesorios en el catálogo
                </Button>
                <a
                  href={generateWhatsAppDirect(
                    "¡Hola Forros Dynamic! Deseo cotizar accesorios automotrices (cabeceros cervicales, ambientadores, pantallas multimedia, bolsitas organizadoras en tela y otros)."
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Button
                    variant="outline"
                    className="cyber-button border-primary/40 hover:border-primary bg-card text-foreground font-heading font-bold text-xs sm:text-sm lg:text-base uppercase whitespace-normal h-auto py-2.5 leading-snug px-6"
                  >
                    <MessageSquare className="w-4 h-4 mr-2 text-primary" />
                    Cotizar accesorios
                  </Button>
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* CLASIFICACIÓN DE TAPETES: 3D Y NORMALES */}
        {/* ========================================================= */}
        <section
          id="tapetes"
          className="py-20 md:py-28 border-t border-border/50 bg-secondary/10 w-full scroll-mt-20"
        >
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
            <div className="text-center max-w-4xl mx-auto mb-14">
              <Badge className="bg-primary/10 text-primary border-primary/30 uppercase sm:tracking-widest text-sm sm:text-base lg:text-lg px-4 py-1.5 mb-3 font-semibold whitespace-normal max-w-full">
                <Layers className="w-4 h-4 mr-1.5 inline" /> Clasificación de
                Tapetes
              </Badge>
              <h2 className="text-3xl md:text-5xl lg:text-6xl font-black font-heading tracking-tight uppercase">
                TAPETES{" "}
                <span className="text-primary glow-text">3D Y NORMALES</span>
              </h2>
              <p className="text-base sm:text-lg md:text-xl lg:text-[20px] text-muted-foreground mt-4 leading-relaxed font-normal">
                En el catálogo clasificamos los tapetes en dos tipos para que
                encuentres exactamente lo que buscas. Ambos se confeccionan a la
                medida con{" "}
                <strong className="text-foreground">atrapamugre</strong> y otros
                materiales disponibles en el taller, según el uso que le quieras
                dar.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
              {/* Tapetes Termoformados 3D */}
              <Card className="cyber-panel p-6 sm:p-8 lg:p-10 rounded-3xl bg-card border-border shadow-lg flex flex-col justify-between">
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <Badge className="bg-primary/10 text-primary border-primary/30 text-xs sm:text-sm font-semibold uppercase px-3.5 py-1">
                      Clasificación 01
                    </Badge>
                    <Layers className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-2xl sm:text-3xl lg:text-4xl text-foreground mb-2">
                      Tapetes Termoformados 3D
                    </h3>
                    <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed">
                      Moldeado térmico que copia las cavidades del piso del
                      vehículo, con bordes altos de contención.
                    </p>
                  </div>
                  <ul className="space-y-3 text-sm sm:text-base text-muted-foreground">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Ajuste milimétrico:</strong> Sigue la forma
                        exacta del piso, sin pliegues ni movimientos.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Bordes altos:</strong> Retienen líquidos, barro
                        y residuos para proteger la alfombra original.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Materiales del taller:</strong> Con opción de
                        atrapamugre y otros materiales disponibles.
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="pt-8 mt-6 border-t border-border/50">
                  <a
                    href={generateWhatsAppDirect(
                      "¡Hola Forros Dynamic! Deseo cotizar Tapetes Termoformados 3D para mi vehículo."
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full block"
                  >
                    <Button className="w-full max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm lg:text-base uppercase rounded-xl shadow-[0_0_20px_rgba(255,30,39,0.35)]">
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Cotizar tapetes 3D
                    </Button>
                  </a>
                </div>
              </Card>

              {/* Tapetes normales */}
              <Card className="cyber-panel p-6 sm:p-8 lg:p-10 rounded-3xl bg-card border-border shadow-lg flex flex-col justify-between">
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-xs sm:text-sm font-semibold uppercase px-3.5 py-1">
                      Clasificación 02
                    </Badge>
                    <Layers className="w-6 h-6 text-emerald-500" />
                  </div>
                  <div>
                    <h3 className="font-heading font-black text-2xl sm:text-3xl lg:text-4xl text-foreground mb-2">
                      Tapetes normales
                    </h3>
                    <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed">
                      Corte a medida, plano y de fácil manejo, pensado para el
                      uso diario del vehículo.
                    </p>
                  </div>
                  <ul className="space-y-3 text-sm sm:text-base text-muted-foreground">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Confección a medida:</strong> Se adapta a la
                        medida del piso de tu auto.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Fáciles de retirar y limpiar:</strong> Ideales
                        para el día a día y la limpieza rápida.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Materiales del taller:</strong> Disponibles en
                        atrapamugre y otros materiales.
                      </span>
                    </li>
                  </ul>
                </div>
                <div className="pt-8 mt-6 border-t border-border/50">
                  <a
                    href={generateWhatsAppDirect(
                      "¡Hola Forros Dynamic! Deseo cotizar tapetes normales para mi vehículo."
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full block"
                  >
                    <Button className="w-full max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm lg:text-base uppercase rounded-xl shadow-md">
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Cotizar tapetes normales
                    </Button>
                  </a>
                </div>
              </Card>
            </div>

            <p className="text-center text-xs sm:text-sm text-muted-foreground mt-8 max-w-3xl mx-auto leading-relaxed">
              El material de cada tapete (por ejemplo, atrapamugre u otros) se
              indica en el título y en los materiales de cada trabajo publicado.
              Si no ves tu modelo, escríbenos por WhatsApp y te confirmamos
              disponibilidad.
            </p>

            <div className="mt-6 flex justify-center">
              <Button
                onClick={() => goToCatalogCategory("tapetes")}
                variant="outline"
                className="cyber-button border-primary/40 hover:border-primary bg-card text-foreground font-heading font-bold text-xs sm:text-sm lg:text-base uppercase px-6 py-5"
              >
                <Filter className="w-4 h-4 mr-2 text-primary" />
                Ver tapetes en el catálogo
              </Button>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* PROPUESTA DE VALOR: COMPARATIVA FORROS VS RETAPIZADO */}
        {/* ========================================================= */}
        <section
          id="comparativa"
          className="py-20 md:py-28 border-t border-border/50 bg-card/60 backdrop-blur-sm relative w-full scroll-mt-20"
        >
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
            {/* Header */}
            <div className="text-center max-w-4xl mx-auto mb-16">
              <Badge className="bg-primary/10 text-primary border-primary/30 uppercase sm:tracking-widest text-sm sm:text-base lg:text-lg px-4 py-1.5 mb-3 font-semibold whitespace-normal max-w-full">
                <HelpCircle className="w-4 h-4 mr-1.5 inline" /> Guía de
                Elección Profesional
              </Badge>
              <h2 className="text-3xl md:text-5xl lg:text-6xl font-black font-heading tracking-tight uppercase">
                ¿FORROS PARA EL AUTO O{" "}
                <span className="text-primary glow-text">
                  TODA LA TAPICERÍA?
                </span>
              </h2>
              <p className="text-base sm:text-lg md:text-xl lg:text-[21px] text-muted-foreground mt-4 leading-relaxed font-normal">
                El taller maneja principalmente dos tipos de trabajo: forros
                para el auto, cuando quieres cubrir y proteger el interior, o
                toda la tapicería automotriz, cuando el trabajo cubre el
                interior completo.
              </p>
            </div>

            {/* 2 Comparison Columns */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 mb-12">
              {/* Option 1: Forros a Medida */}
              <Card className="cyber-panel p-6 sm:p-8 lg:p-10 rounded-3xl bg-card border-border flex flex-col justify-between shadow-lg relative overflow-hidden group">
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge className="bg-emerald-500/10 text-emerald-500 border-emerald-500/30 text-xs sm:text-sm font-semibold uppercase px-3.5 py-1">
                      Protección & Conservación
                    </Badge>
                    <span className="text-xs sm:text-sm font-mono text-muted-foreground uppercase font-bold">
                      Opción 01
                    </span>
                  </div>

                  <div>
                    <h3 className="font-heading font-black text-2xl sm:text-3xl lg:text-4xl text-foreground mb-2">
                      Forros para el auto
                    </h3>
                    <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed">
                      Fundas confeccionadas a la medida para cubrir el interior,
                      con ajuste preciso y sin reemplazar toda la tapicería.
                    </p>
                  </div>

                  {/* Estado del vehículo */}
                  <div className="p-4 rounded-2xl bg-secondary/40 border border-border/50">
                    <span className="text-xs font-mono uppercase tracking-wider text-primary font-bold block mb-1">
                      Ideal según el estado de tu auto:
                    </span>
                    <p className="text-sm sm:text-base text-foreground font-medium">
                      Vehículos nuevos (0 km), seminuevos o con cojinería
                      original en buen estado que deseas proteger del desgaste,
                      manchas, sol, niños o mascotas para mantener el valor de
                      reventa.
                    </p>
                  </div>

                  {/* Checklist Ventajas */}
                  <ul className="space-y-3 text-sm sm:text-base text-muted-foreground">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Sin desarmar el tapizado original:</strong> Se
                        instala encima, sin romper ni perforar el tapizado de
                        fábrica.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>100% reversible:</strong> Puedes retirarlos en
                        cualquier momento y la cojinería original estará
                        intacta.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Material principal, Sintético:</strong> También
                        hay Vinil Cuero, Vinil Ferro, Pranna y muchos otros
                        disponibles en el taller.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>
                        <strong>Instalación rápida:</strong> Tiempo de
                        colocación menor que el de toda la tapicería automotriz.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="pt-8 mt-6 border-t border-border/50">
                  <a
                    href={generateWhatsAppDirect(
                      "¡Hola Forros Dynamic! Deseo cotizar forros para el auto."
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full block"
                  >
                    <Button className="w-full max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm lg:text-base uppercase rounded-xl shadow-md">
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Cotizar forros para el auto
                    </Button>
                  </a>
                </div>
              </Card>

              {/* Option 2: Retapizado Integral */}
              <Card className="cyber-panel p-6 sm:p-8 lg:p-10 rounded-3xl bg-card border-border flex flex-col justify-between shadow-lg relative overflow-hidden group">
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge className="bg-primary/10 text-primary border-primary/30 text-xs sm:text-sm font-semibold uppercase px-3.5 py-1 whitespace-normal max-w-full">
                      Restauración & Personalización VIP
                    </Badge>
                    <span className="text-xs sm:text-sm font-mono text-muted-foreground uppercase font-bold">
                      Opción 02
                    </span>
                  </div>

                  <div>
                    <h3 className="font-heading font-black text-2xl sm:text-3xl lg:text-4xl text-foreground mb-2">
                      Toda la tapicería automotriz
                    </h3>
                    <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed">
                      Trabajo del interior completo del vehículo, con el
                      Sintético como material principal y la opción de Vinil
                      Cuero, Vinil Ferro, Pranna y muchos otros.
                    </p>
                  </div>

                  {/* Estado del vehículo */}
                  <div className="p-4 rounded-2xl bg-secondary/40 border border-border/50">
                    <span className="text-xs font-mono uppercase tracking-wider text-primary font-bold block mb-1">
                      Ideal según el estado de tu auto:
                    </span>
                    <p className="text-sm sm:text-base text-foreground font-medium">
                      Vehículos con cojinería desgastada, rasgada, espumas
                      vencidas o deformadas, o para dueños exigentes que buscan
                      una transformación exclusiva de lujo interior.
                    </p>
                  </div>

                  {/* Checklist Ventajas */}
                  <ul className="space-y-3 text-sm sm:text-base text-muted-foreground">
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Restauración total de espumas:</strong>{" "}
                        Recuperamos la ergonomía y firmeza original del asiento.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Interior completo:</strong> Asientos y demás
                        piezas de la tapicería, con diseños, costuras y
                        combinaciones a la medida.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Materiales del taller:</strong> Sintético como
                        base, más Vinil Cuero, Vinil Ferro, Pranna y muchos
                        otros.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                      <span>
                        <strong>Acabado de concesionario:</strong> Costuras
                        computarizadas milimétricas garantizadas por escrito.
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="pt-8 mt-6 border-t border-border/50">
                  <a
                    href={generateWhatsAppDirect(
                      "¡Hola Forros Dynamic! Deseo cotizar toda la tapicería automotriz de mi vehículo."
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full block"
                  >
                    <Button className="w-full max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm lg:text-base uppercase rounded-xl shadow-[0_0_20px_rgba(255,30,39,0.35)]">
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Cotizar toda la tapicería
                    </Button>
                  </a>
                </div>
              </Card>
            </div>

            {/* Asesoría y Diagnóstico Directo por WhatsApp */}
            <div className="rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/15 via-card to-primary/10 p-5 sm:p-8 lg:p-10 flex flex-col lg:flex-row items-center justify-between gap-6 shadow-md">
              <div className="space-y-2 text-left min-w-0">
                <Badge className="bg-primary/20 text-primary border-primary/40 text-xs sm:text-sm font-semibold uppercase px-3 py-0.5 whitespace-normal max-w-full">
                  ¿Dudas sobre cuál opción elegir?
                </Badge>
                <h4 className="text-xl sm:text-2xl lg:text-3xl font-heading font-bold text-foreground leading-snug">
                  Diagnóstico y Asesoría Técnica Sin Costo
                </h4>
                <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground max-w-full leading-relaxed">
                  Envíanos 2 o 3 fotos de los asientos y el interior actual de
                  tu vehículo por WhatsApp. Nuestros maestros tapiceros
                  evaluarán el estado de tus espumas y telas para recomendarte
                  la alternativa ideal con cotización exacta.
                </p>
              </div>

              <a
                href={generateWhatsAppDirect(
                  "¡Hola Forros Dynamic! Les adjunto fotos del interior de mi vehículo para que me asesoren entre forros para el auto o toda la tapicería automotriz."
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full"
              >
                <Button className="cyber-button w-full max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm lg:text-base uppercase font-heading font-bold text-white rounded-xl shadow-[0_0_20px_rgba(255,30,39,0.4)]">
                  <Phone className="w-4 h-4 mr-2" />
                  Enviar Fotos por WhatsApp
                </Button>
              </a>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* SECCIÓN DE SERVICIOS Y PROCESO ARTESANAL */}
        {/* ========================================================= */}
        <section
          id="servicios"
          className="py-20 md:py-28 border-t border-border/50 bg-card/40 backdrop-blur-sm w-full"
        >
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
            {/* Header */}
            <div className="text-center max-w-4xl mx-auto mb-16">
              <Badge className="bg-primary/10 text-primary border-primary/30 uppercase sm:tracking-widest text-sm sm:text-base lg:text-lg px-4 py-1.5 mb-3 font-semibold whitespace-normal max-w-full">
                <Scissors className="w-4 h-4 mr-1.5 inline" /> Alta Artesanía
                Automotriz
              </Badge>
              <h2 className="text-3xl md:text-5xl lg:text-6xl font-black font-heading tracking-tight uppercase">
                NUESTRO <span className="text-primary glow-text">PROCESO</span>
              </h2>
              <p className="text-base sm:text-lg md:text-xl lg:text-[20px] text-muted-foreground mt-3 max-w-3xl mx-auto leading-relaxed font-normal">
                Cuidamos cada costura, curva y ensamble para garantizar un
                acabado de concesionario que resiste años de uso extremo.
              </p>
            </div>

            {/* 4 Steps Visual Flow */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
              {[
                {
                  step: "01",
                  title: "Toma de Moldes a Medida",
                  desc: "Desmontamos patrones originales o tomamos moldes milimétricos directos para evitar cualquier tipo de arruga o holgura.",
                  icon: Compass,
                },
                {
                  step: "02",
                  title: "Selección de Materiales",
                  desc: "Asesoría con muestras físicas. El material principal es el Sintético; también hay Vinil Cuero, Vinil Ferro, Pranna y muchos otros.",
                  icon: Layers,
                },
                {
                  step: "03",
                  title: "Costura & Personalización",
                  desc: "Corte digital y confección artesanal con hilos de nylon reforzado, bordados computarizados y patrones diamante.",
                  icon: Scissors,
                },
                {
                  step: "04",
                  title: "Instalación Impecable",
                  desc: "Montaje profesional en nuestro taller garantizando el funcionamiento de airbags, sensores y calefacción de asientos.",
                  icon: Wrench,
                },
              ].map(item => {
                const Icon = item.icon;
                return (
                  <Card
                    key={item.step}
                    className="cyber-panel p-6 sm:p-7 lg:p-8 rounded-2xl bg-card border-border relative overflow-hidden group shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="font-brand font-black text-4xl sm:text-5xl lg:text-6xl text-primary/20 group-hover:text-primary/40 transition-colors mb-4">
                        {item.step}
                      </div>
                      <div className="w-12 h-12 lg:w-14 lg:h-14 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4 shadow-sm">
                        <Icon className="w-6 h-6 lg:w-7 lg:h-7" />
                      </div>
                      <h3 className="font-heading font-bold text-lg sm:text-xl lg:text-2xl text-foreground mb-2.5">
                        {item.title}
                      </h3>
                      <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground leading-relaxed font-normal">
                        {item.desc}
                      </p>
                    </div>
                  </Card>
                );
              })}
            </div>

            {/* Quality Commitment Banner */}
            <div className="mt-12 p-6 sm:p-8 lg:p-10 rounded-2xl bg-gradient-to-r from-primary/15 via-card to-primary/10 border border-primary/30 flex flex-col md:flex-row items-center justify-between gap-6 shadow-md">
              <div className="flex items-center space-x-5">
                <div className="w-14 h-14 lg:w-16 lg:h-16 rounded-2xl bg-primary flex items-center justify-center text-white shrink-0 shadow-lg">
                  <Shield className="w-7 h-7 lg:w-8 lg:h-8" />
                </div>
                <div>
                  <h4 className="font-heading font-bold text-lg sm:text-xl lg:text-2xl text-foreground">
                    Compromiso Forros Dynamic
                  </h4>
                  <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground mt-1 leading-relaxed">
                    No dañamos la tapicería original de tu vehículo. Diseñamos
                    fundas y tapizados desmontables o fijos según tu
                    preferencia.
                  </p>
                </div>
              </div>
              <a
                href={generateWhatsAppDirect(
                  "¡Hola Forros Dynamic! Deseo agendar una cita para tomar moldes de mi auto en su taller de Bucaramanga."
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button className="cyber-button bg-primary hover:bg-primary/90 text-white font-heading font-bold text-xs sm:text-sm lg:text-base uppercase px-7 sm:px-8 py-5 sm:py-6 shrink-0 shadow-md">
                  Agendar Cita en Taller
                </Button>
              </a>
            </div>
          </div>
        </section>

        {/* ========================================================= */}
        {/* FOOTER & CONTACTO DIRECTO */}
        {/* ========================================================= */}
        <footer
          id="contacto"
          className="border-t border-border bg-background py-16 md:py-24 w-full"
        >
          <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-12 pb-12 border-b border-border">
              {/* Brand Col */}
              <div className="lg:col-span-5 space-y-4">
                <div className="flex items-center space-x-3">
                  <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center text-white shadow-[0_0_15px_rgba(255,30,39,0.5)]">
                    <Zap className="w-6 h-6 fill-white" />
                  </div>
                  <span className="font-brand font-black text-2xl lg:text-3xl tracking-wider text-foreground">
                    FORROS{" "}
                    <span className="text-primary glow-text">DYNAMIC</span>
                  </span>
                </div>
                <p className="text-sm sm:text-base lg:text-[17px] text-muted-foreground max-w-lg leading-relaxed font-normal">
                  Taller en Bucaramanga especializado en dos modalidades: forros
                  para el auto y toda la tapicería automotriz. El material
                  principal es el Sintético; también trabajamos Vinil Cuero,
                  Vinil Ferro, Pranna y muchos otros.
                </p>
                <div className="pt-1">
                  <span className="font-mono text-sm lg:text-base text-primary font-bold tracking-wider uppercase">
                    "VERSATILIDAD, CALIDAD, PROTECCIÓN"
                  </span>
                </div>
                <div
                  className="flex flex-wrap gap-2.5 pt-2"
                  aria-label="Distintivos de seguridad"
                >
                  <span className="inline-flex items-center rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3.5 py-1 text-xs sm:text-sm font-semibold text-emerald-400">
                    <Shield className="mr-1.5 h-3.5 w-3.5" /> Conexión protegida
                  </span>
                  <span className="inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-3.5 py-1 text-xs sm:text-sm font-semibold text-primary">
                    <Lock className="mr-1.5 h-3.5 w-3.5" /> Cotización privada
                  </span>
                </div>
              </div>

              {/* Direct Info with Real Business Data */}
              <div className="lg:col-span-4 space-y-3.5">
                <h4 className="font-heading font-bold text-base lg:text-lg uppercase tracking-wider text-foreground">
                  Atención & Taller Principal
                </h4>
                <div className="text-xs sm:text-sm lg:text-base font-mono text-primary font-bold">
                  Forros para el auto y tapicería automotriz
                </div>
                <ul className="space-y-3 text-sm sm:text-base lg:text-[17px] text-muted-foreground">
                  <li className="flex items-start space-x-2.5">
                    <MapPin className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <a
                      href="https://share.google/exC9LRd2gCqGdJyZF"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-primary transition-colors flex items-start gap-1.5 group"
                      title="Abrir ubicación oficial en Google Maps"
                    >
                      <span className="underline decoration-primary/40 underline-offset-4 font-medium text-foreground group-hover:text-primary">
                        Cll 21 N° 18 - 56, Barrio San Francisco, Bucaramanga,
                        Santander, Colombia
                      </span>
                      <ExternalLink className="w-4 h-4 text-primary shrink-0 mt-1" />
                    </a>
                  </li>
                  <li className="flex items-center space-x-2.5">
                    <Clock className="w-5 h-5 text-primary shrink-0" />
                    <span>
                      Lunes a Sábado: 8:00 AM - 6:30 PM (Jornada Continua)
                    </span>
                  </li>
                  <li className="flex items-start space-x-2.5">
                    <Phone className="w-5 h-5 text-primary shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div>
                        WhatsApp / Móvil:{" "}
                        <a
                          href="https://wa.me/573143179787"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-foreground font-semibold hover:text-primary transition-colors underline decoration-primary/40 underline-offset-4"
                        >
                          314 317 9787
                        </a>
                      </div>
                      <div>
                        Línea de Atención:{" "}
                        <a
                          href="https://wa.me/573112734249"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-foreground font-semibold hover:text-primary transition-colors underline decoration-primary/40 underline-offset-4"
                        >
                          311 273 4249
                        </a>
                      </div>
                    </div>
                  </li>
                </ul>
              </div>

              {/* Social and Privacy */}
              <div className="lg:col-span-3 space-y-3.5">
                <h4 className="font-heading font-bold text-base lg:text-lg uppercase tracking-wider text-foreground">
                  Canales Oficiales
                </h4>
                <div className="flex flex-col space-y-2.5 text-sm sm:text-base lg:text-[17px]">
                  <a
                    href="https://instagram.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-primary transition-colors flex items-center space-x-2"
                  >
                    <span>Instagram: @forrosdynamic</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href="https://facebook.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-muted-foreground hover:text-primary transition-colors flex items-center space-x-2"
                  >
                    <span>Facebook: /ForrosDynamicOficial</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>

                {/* Privacy Guarantee */}
                <div className="pt-3 border-t border-border/40 text-xs sm:text-sm lg:text-base text-muted-foreground leading-relaxed">
                  <Shield className="mr-1 inline h-4 w-4 text-emerald-400" />{" "}
                  <strong>Privacidad garantizada:</strong> Este sitio no
                  almacena datos financieros ni bancarios.{" "}
                  <Link
                    href="/privacidad"
                    className="ml-1 font-semibold text-primary underline-offset-2 hover:underline"
                  >
                    Política de privacidad
                  </Link>
                </div>
              </div>
            </div>

            {/* Bottom Credits & Info */}
            <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs sm:text-sm lg:text-base text-muted-foreground gap-4">
              <div>
                © {new Date().getFullYear()} Forros Dynamic. Todos los derechos
                reservados.
              </div>
              <div className="flex items-center space-x-4 font-mono text-xs sm:text-sm">
                <a
                  href="https://share.google/exC9LRd2gCqGdJyZF"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hover:text-primary transition-colors"
                >
                  Cll 21 N° 18 - 56, Bucaramanga
                </a>
              </div>
            </div>
          </div>
        </footer>
      </main>

      {/* ========================================================= */}
      {/* LIGHTBOX MODAL EN ALTA RESOLUCIÓN */}
      {/* ========================================================= */}
      <Dialog
        open={!!activeItem}
        onOpenChange={open => {
          if (!open) closeLightbox();
        }}
      >
        <DialogContent
          className="max-w-4xl sm:max-w-4xl gap-0 p-0 max-h-[calc(100vh-2rem)] overflow-y-auto overflow-x-hidden bg-card border-border"
          overlayClassName="bg-black/70 backdrop-blur-[2px]"
          aria-describedby={undefined}
          showCloseButton={false}
        >
          {/* Cierre táctil: 44×44 px, alto contraste y cristal oscuro para que
              se vea sobre fotos claras sin alterar el resto del modal. */}
          <DialogClose
            aria-label="Cerrar vista ampliada"
            title="Cerrar"
            className="absolute right-3 top-3 z-20 inline-flex h-11 w-11 touch-manipulation select-none items-center justify-center rounded-full border border-white/25 bg-slate-950/70 text-white shadow-[0_4px_20px_rgba(0,0,0,0.5)] backdrop-blur-xl transition-colors hover:border-primary/60 hover:bg-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 active:scale-95 sm:right-4 sm:top-4"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </DialogClose>

          {activeItem && (
            <div className="flex min-w-0 flex-col md:flex-row">
              {/* Foto completa: la caja no fija relación de aspecto (aspect-ratio
                  en flex/grid transfirió anchos mínimos que desbordaban el
                  diálogo); la imagen se adapta con object-contain y el límite de
                  alto va en la imagen para que nunca se recorte. */}
              <div className="relative flex w-full min-h-[260px] min-w-0 shrink-0 items-center justify-center overflow-hidden bg-black p-4 pt-14 md:w-3/5 md:pt-4">
                <img
                  src={optimizeCloudinaryUrl(activeItem.imageUrl, 1400)}
                  alt={`${activeItem.title} — ${categoryLabel(activeItem.category)} en Bucaramanga`}
                  className="block h-auto max-h-[45vh] max-w-full object-contain md:max-h-[75vh]"
                />
              </div>

              {/* Detalles: todo el texto vive aquí, fuera de la foto */}
              <div className="min-w-0 md:w-2/5 p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-3 pr-12">
                    {activeItem.featured === 1 && (
                      <Badge className="text-xs sm:text-sm bg-primary text-white font-semibold px-2.5 py-0.5">
                        ★ Trabajo Destacado
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className="text-xs sm:text-sm uppercase font-mono px-2.5 py-0.5"
                    >
                      {categoryLabel(activeItem.category)}
                    </Badge>
                    <Badge
                      variant="secondary"
                      className="text-xs sm:text-sm capitalize px-2.5 py-0.5"
                    >
                      {activeItem.style.replace("_", " ")}
                    </Badge>
                  </div>

                  <DialogTitle className="mb-3 font-heading font-black leading-snug text-foreground text-xl sm:text-2xl">
                    {activeItem.title}
                  </DialogTitle>

                  <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-4">
                    {activeItem.description}
                  </p>

                  <div className="space-y-2 text-sm sm:text-base border-t border-border pt-3">
                    {activeItem.tapeteType && (
                      <div>
                        <span className="font-bold text-foreground">
                          Tipo de tapete:{" "}
                        </span>
                        <span className="text-muted-foreground">
                          {activeItem.tapeteType === "termoformado_3d"
                            ? "Tapete Termoformado 3D"
                            : "Tapete normal"}
                        </span>
                      </div>
                    )}
                    <div>
                      <span className="font-bold text-foreground">
                        Materiales:{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {activeItem.materials || "Sintético"}
                      </span>
                    </div>
                    {activeItem.tags && (
                      <div>
                        <span className="font-bold text-foreground">
                          Etiquetas:{" "}
                        </span>
                        <span className="text-muted-foreground">
                          {activeItem.tags}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-6">
                  <a
                    href={`https://wa.me/573143179787?text=${encodeURIComponent(
                      activeItem.whatsappMessage ||
                        `Hola Forros Dynamic, me interesa el trabajo "${activeItem.title}" que vi en su catálogo web en alta resolución.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full block"
                  >
                    <Button className="w-full max-w-full whitespace-normal h-auto py-2.5 leading-snug text-xs sm:text-sm uppercase rounded-xl shadow-[0_0_20px_rgba(255,30,39,0.35)]">
                      <MessageSquare className="w-4 h-4 mr-2" />
                      Me interesa este trabajo (Cotizar)
                    </Button>
                  </a>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
