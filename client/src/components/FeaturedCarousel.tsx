import React, { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Shield,
  CheckCircle2,
  Sparkles,
  MessageSquare,
  Star,
  Loader2,
} from "lucide-react";
import { categoryLabel } from "@/lib/catalog";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary";

interface CatalogItem {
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
  [key: string]: any;
}

interface FeaturedCarouselProps {
  items?: CatalogItem[];
  /** true solo mientras la primera consulta está en curso y no hay caché. */
  isLoading?: boolean;
  onSelectPhoto?: (item: CatalogItem) => void;
}

const AUTO_SLIDE_MS = 3000; // Ritmo ágil pero cómodo para apreciar cada trabajo
const TRANSITION_MS = 600; // Transición suave y rápida entre fotos
const DRAG_THRESHOLD_RATIO = 0.16;
const DRAG_SENSITIVITY_PX = 6;
const HERO_IMAGE_WIDTH = 1200; // ancho suficiente para el Hero en pantallas 2x
const HERO_AMBIENT_WIDTH = 480; // el resplandor va desenfocado: no necesita detalle

/**
 * Escaparate de trabajos destacados del Hero.
 *
 * Movimiento continuo y fluido: el rail duplica los trabajos para lograr un
 * bucle infinito sin saltos visuales al pasar del último al primero (y
 * viceversa). El avance automático avanza cada ~3s con transición suave, se
 * pausa al hacer hover y al arrastrar, y se reanuda al soltar.
 * Solo muestra trabajos reales marcados como destacados (featured = 1) desde
 * el panel /admin. Sin datos simulados ni estados vacíos con enlaces rotos.
 */
/**
 * Esqueleto del carrusel mientras llega la primera respuesta de la API.
 * Mantiene el mismo alto y la estética dark/glass para evitar saltos y que
 * nunca aparezca por error el mensaje de "sin trabajos".
 */
function FeaturedCarouselSkeleton() {
  return (
    <div
      className="relative w-full max-w-full min-w-0 select-none overflow-x-clip"
      role="status"
      aria-live="polite"
      aria-label="Cargando trabajos destacados"
    >
      <span className="sr-only">Cargando trabajos destacados…</span>

      <div className="flex items-center justify-between gap-3 px-1 pb-3">
        <div className="w-full max-w-[220px] min-w-0 space-y-2">
          <Skeleton className="h-2.5 w-28 bg-white/10" />
          <Skeleton className="h-4 w-44 bg-white/10" />
        </div>
        <Skeleton className="h-6 w-16 shrink-0 bg-primary/20" />
      </div>

      <div className="relative rounded-2xl bg-card/90 cyber-panel shadow-2xl border border-white/10 overflow-hidden">
        <div className="relative aspect-[4/3] sm:aspect-[16/10] overflow-hidden bg-neutral-950">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/5 via-transparent to-primary/10" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-6 py-5 backdrop-blur-xl">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <span className="text-[11px] sm:text-xs font-mono uppercase tracking-[0.18em] text-muted-foreground">
                Cargando trabajos
              </span>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/20" />
        </div>

        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="w-full space-y-2">
              <Skeleton className="h-4 w-3/4 bg-white/10" />
              <Skeleton className="h-3 w-1/2 bg-white/10" />
            </div>
            <Skeleton className="h-8 w-24 shrink-0 bg-white/10" />
          </div>

          <div className="flex flex-wrap gap-2">
            <Skeleton className="h-5 w-24 bg-white/10" />
            <Skeleton className="h-5 w-20 bg-white/10" />
          </div>

          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-8 w-20 bg-white/10" />
            <div className="flex items-center gap-1.5">
              <Skeleton className="h-2 w-6 rounded-full bg-primary/40" />
              <Skeleton className="h-2 w-2 rounded-full bg-white/15" />
              <Skeleton className="h-2 w-2 rounded-full bg-white/15" />
            </div>
            <Skeleton className="h-8 w-8 rounded-full bg-white/10" />
          </div>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
            <Skeleton className="h-10 rounded-xl bg-white/[0.06]" />
            <Skeleton className="h-10 rounded-xl bg-white/[0.06]" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FeaturedCarousel({
  items,
  isLoading = false,
  onSelectPhoto,
}: FeaturedCarouselProps) {
  // Only use real items; no mock or fake items allowed
  const baseSlides = items && items.length > 0 ? items : [];
  const slidesCount = baseSlides.length;

  // Rail duplicado: permite bucle infinito sin salto al borde.
  const slides = slidesCount > 1 ? [...baseSlides, ...baseSlides] : baseSlides;

  const [currentIndex, setCurrentIndex] = useState(0); // índice lógico en [0, slidesCount)
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef(0);
  const dragMoved = useRef(false);
  const railRef = useRef<HTMLDivElement>(null);

  /** Posición actual en el rail extendido (índice del medio para empezar). */
  const railIndexRef = useRef(slidesCount); // empieza en la primera copia real
  // Con una sola foto el rail no se duplica: cualquier desplazamiento dejaría
  // el marco en negro. Forzamos la posición 0 y acotamos el índice al rango
  // válido de la segunda copia cuando sí hay varias diapositivas.
  const railPosition =
    slidesCount > 1
      ? Math.max(
          slidesCount,
          Math.min(railIndexRef.current, slidesCount * 2 - 1)
        )
      : 0;

  const goTo = useCallback(
    (logicalIndex: number) => {
      if (slidesCount <= 1) return;
      const normalized = ((logicalIndex % slidesCount) + slidesCount) % slidesCount;
      setCurrentIndex(normalized);
      railIndexRef.current = normalized + slidesCount;
    },
    [slidesCount]
  );

  const nextSlide = useCallback(() => goTo(currentIndex + 1), [goTo, currentIndex]);
  const prevSlide = useCallback(() => goTo(currentIndex - 1), [goTo, currentIndex]);

  // Sincroniza el DOM del rail tras cambios de índice. Con una sola foto no
  // hay bucle: la diapositiva debe quedarse siempre en la posición 0.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;

    if (slidesCount <= 1) {
      railIndexRef.current = 0;
      rail.style.transition = "none";
      rail.style.transform = "translateX(0%)";
      return;
    }

    // Al cambiar la cantidad de destacados, el índice guardado puede quedar
    // fuera de la segunda copia del rail; lo recolocamos sin animar el salto.
    const needsReposition =
      railIndexRef.current < slidesCount ||
      railIndexRef.current >= slidesCount * 2;
    if (needsReposition) {
      railIndexRef.current = currentIndex + slidesCount;
    }

    rail.style.transition = needsReposition
      ? "none"
      : `transform ${TRANSITION_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`;
    rail.style.transform = `translateX(-${railIndexRef.current * 100}%)`;
  }, [currentIndex, slidesCount]);

  // Deslizamiento automático suave; se pausa al interactuar con el puntero.
  useEffect(() => {
    if (isPaused || isDragging || slidesCount <= 1) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => {
        const nextLogical = prev + 1;
        // Cuando llegamos al final del bloque real, hacemos reset instantáneo
        // en el rail extendido para evitar salto visual.
        if (nextLogical >= slidesCount) {
          railIndexRef.current = slidesCount; // primera copia real (idéntica al inicio)
        } else {
          railIndexRef.current = nextLogical + slidesCount;
        }
        return nextLogical % slidesCount;
      });
    }, AUTO_SLIDE_MS);

    return () => clearInterval(interval);
  }, [isPaused, isDragging, slidesCount]);

  // Si la lista de destacados cambia, mantén el índice dentro del rango.
  useEffect(() => {
    if (slidesCount > 0 && currentIndex >= slidesCount) {
      goTo(0);
    }
  }, [slidesCount, currentIndex, goTo]);

  // Arrastre táctil y con ratón unificado a través de Pointer Events.
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (slidesCount <= 1) return;
    dragStartX.current = event.clientX;
    dragMoved.current = false;
    setIsDragging(true);
    setIsPaused(true);
    viewportRef.current?.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const diff = event.clientX - dragStartX.current;
    if (Math.abs(diff) > DRAG_SENSITIVITY_PX) {
      dragMoved.current = true;
    }
    setDragOffset(diff);
  };

  const finishDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;

    const viewportWidth = viewportRef.current?.offsetWidth || 1;
    const diff = event.clientX - dragStartX.current;

    setIsDragging(false);
    setDragOffset(0);
    setIsPaused(false);

    if (Math.abs(diff) > viewportWidth * DRAG_THRESHOLD_RATIO) {
      if (diff < 0) {
        nextSlide();
      } else {
        prevSlide();
      }
    }
  };

  const openPhoto = (item: CatalogItem) => {
    // Tras un arrastre no se debe abrir el visor por el click residual.
    if (dragMoved.current) return;
    onSelectPhoto?.(item);
  };

  // Carga inicial real (sin caché): skeleton, nunca el mensaje de vacío.
  if (isLoading && slidesCount === 0) {
    return <FeaturedCarouselSkeleton />;
  }

  // Empty state only when the API has confirmed there are no featured items.
  if (slidesCount === 0) {
    return (
      <div
        className="relative w-full select-none"
        role="region"
        aria-label="Trabajos Destacados"
      >
        <div className="relative rounded-2xl p-6 sm:p-8 bg-card/90 cyber-panel shadow-2xl border border-primary/20 overflow-hidden flex flex-col items-center text-center justify-center min-w-0 min-h-[360px] sm:min-h-[420px]">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary mb-4 shadow-[0_0_25px_rgba(255,30,39,0.3)]">
            <Sparkles className="w-8 h-8" />
          </div>

          <Badge className="bg-primary/10 text-primary border-primary/30 uppercase tracking-normal sm:tracking-wider text-[9px] min-[400px]:text-[10px] sm:text-xs font-semibold px-2.5 sm:px-4 py-1.5 mb-3 max-w-full whitespace-normal text-center leading-snug break-words min-w-0 overflow-visible">
            Taller Especializado en Bucaramanga
          </Badge>

          <h3 className="text-lg min-[360px]:text-xl sm:text-2xl lg:text-3xl font-heading font-black text-foreground mb-3 uppercase break-words">
            Trabajos <span className="text-primary glow-text">Destacados</span>
          </h3>

          <p className="text-sm sm:text-base text-muted-foreground max-w-md leading-relaxed mb-6 font-normal break-words">
            Cuando marques un trabajo como destacado desde el panel
            administrativo, su fotografía real aparecerá aquí. Mientras tanto,
            escríbenos por WhatsApp y te compartimos fotos de proyectos
            terminados.
          </p>

          <a
            href="https://wa.me/573143179787?text=Hola%20Forros%20Dynamic%2C%20quisiera%20solicitar%20fotos%20de%20trabajos%20recientes%20para%20mi%20veh%C3%ADculo."
            target="_blank"
            rel="noopener noreferrer"
            className="max-w-full"
          >
            <Button className="cyber-button bg-primary hover:bg-primary/90 text-white font-heading font-bold text-[11px] sm:text-sm uppercase px-4 sm:px-6 py-3 sm:py-5 rounded-none shadow-[0_0_20px_rgba(255,30,39,0.4)] whitespace-normal h-auto max-w-full leading-snug text-center">
              <MessageSquare className="w-4 h-4 mr-2 shrink-0" />
              Solicitar Fotos por WhatsApp
            </Button>
          </a>

          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3 mt-6 w-full pt-6 border-t border-border/50 text-left">
            <div className="bg-secondary/40 rounded-xl p-3 flex items-center space-x-2 border border-border/40 min-w-0">
              <Shield className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs sm:text-sm font-medium text-foreground break-words min-w-0">
                Moldes 100% a Medida
              </span>
            </div>
            <div className="bg-secondary/40 rounded-xl p-3 flex items-center space-x-2 border border-border/40 min-w-0">
              <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
              <span className="text-xs sm:text-sm font-medium text-foreground break-words min-w-0">
                Garantía por Escrito
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-full max-w-full min-w-0 select-none overflow-x-clip"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="region"
      aria-label="Escaparate de Trabajos Destacados"
    >
      {/* Encabezado fuera de la fotografía: no tapa la imagen.
          La columna se ajusta al ancho del título para que la etiqueta
          superior quede alineada con su borde derecho, sin desplazarse. */}
      <div className="flex items-center justify-between gap-3 px-1 pb-3">
        <div className="min-w-0">
          <span className="block w-full text-right text-[10px] sm:text-xs font-mono uppercase tracking-[0.18em] sm:tracking-[0.22em] text-primary font-bold leading-none whitespace-normal">
            Escaparate del Taller
          </span>
          <h3 className="mt-1.5 font-heading font-black text-base sm:text-lg text-foreground uppercase leading-tight">
            Trabajos Destacados
          </h3>
        </div>
        <Badge className="shrink-0 bg-primary/10 text-primary border-primary/30 uppercase tracking-widest text-[10px] sm:text-xs font-semibold px-2.5 py-1">
          <Star className="w-3 h-3 mr-1" fill="currentColor" />
          Reales
        </Badge>
      </div>

      {/* Marco del carrusel */}
      <div className="relative rounded-2xl bg-card/90 cyber-panel shadow-2xl border border-white/10 overflow-hidden">
        {/* Vista deslizante */}
        <div className="relative">
          <div
            ref={viewportRef}
            className="relative aspect-[4/3] sm:aspect-[16/10] overflow-hidden bg-neutral-950 cursor-grab active:cursor-grabbing"
            style={{ touchAction: "pan-y" }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishDrag}
            onPointerCancel={finishDrag}
            onLostPointerCapture={() => {
              setIsDragging(false);
              setDragOffset(0);
              setIsPaused(false);
            }}
          >
            {/* Rail de diapositivas con transición suave y bucle infinito */}
            <div
              ref={railRef}
              className="flex h-full w-full"
              style={{
                transform: `translateX(calc(-${railPosition * 100}% + ${dragOffset}px))`,
                transition: isDragging
                  ? "none"
                  : `transform ${TRANSITION_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`,
                willChange: "transform",
              }}
            >
              {slides.map((item, index) => {
                // El rail empieza en la segunda copia (índice slidesCount): esa
                // es la foto visible al abrir. Debe cargarse ya y con prioridad
                // alta para que el Hero no parpadee.
                const isInitialSlide =
                  index === (slidesCount > 1 ? slidesCount : 0);

                return (
                  <div
                    key={`rail-${index}`}
                    className="relative h-full w-full shrink-0 overflow-hidden group"
                    onClick={() => openPhoto(item)}
                  >
                    {/* Resplandor ambiental: la misma foto muy desenfocada aporta
                        el color del tapizado detrás del cristal */}
                    <img
                      src={optimizeCloudinaryUrl(item.imageUrl, HERO_AMBIENT_WIDTH)}
                      alt=""
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl saturate-150 select-none"
                      loading={isInitialSlide ? "eager" : "lazy"}
                      fetchPriority="low"
                      decoding="async"
                      draggable={false}
                      onError={event => {
                        const image = event.currentTarget;
                        if (image.dataset.fallback === "original") return;
                        image.dataset.fallback = "original";
                        image.src = item.imageUrl;
                      }}
                    />

                    {/* Cristal esmerilado: el fondo translúcido + desenfoque deja
                        ver el resplandor sin competir con la foto principal */}
                    <div className="relative flex h-full w-full items-center justify-center overflow-hidden border border-white/15 bg-white/[0.05] backdrop-blur-xl">
                      {/* Highlight superior y viñeta suave con tinte del tema */}
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/10 via-transparent to-primary/10" />
                      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/30" />

                      {/* Foto completa: object-contain evita recortar cabeceras,
                          costuras o bordes importantes del tapizado */}
                      <img
                        src={optimizeCloudinaryUrl(item.imageUrl, HERO_IMAGE_WIDTH)}
                        alt={`${item.title} — ${categoryLabel(item.category)} en Bucaramanga`}
                        className="relative z-10 block h-full w-full max-h-full max-w-full object-contain object-center select-none"
                        loading={isInitialSlide ? "eager" : "lazy"}
                        fetchPriority={isInitialSlide ? "high" : "low"}
                        decoding="async"
                        draggable={false}
                        onError={event => {
                          const image = event.currentTarget;
                          if (image.dataset.fallback === "original") return;
                          image.dataset.fallback = "original";
                          image.src = item.imageUrl;
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Panel de información debajo de la imagen */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg lg:text-xl font-heading font-bold text-foreground leading-tight line-clamp-2">
                {baseSlides[currentIndex]?.title}
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 line-clamp-1">
                {baseSlides[currentIndex]?.materials ||
                  baseSlides[currentIndex]?.description ||
                  ""}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onSelectPhoto?.(baseSlides[currentIndex])}
              className="shrink-0 border-primary/30 text-primary hover:bg-primary/10 text-xs"
            >
              <Eye className="h-3.5 w-3.5 mr-1" />
              Ver foto
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="text-[10px] sm:text-xs capitalize border-border font-semibold px-2 py-0.5"
            >
              {categoryLabel(baseSlides[currentIndex]?.category)}
            </Badge>
            <Badge
              variant="secondary"
              className="text-[10px] sm:text-xs capitalize px-2 py-0.5"
            >
              {String(baseSlides[currentIndex]?.style || "").replace(
                /_/g,
                " "
              )}
            </Badge>
          </div>

          {/* Flechas, contador y puntos: en el panel, nunca sobre la foto */}
          {slidesCount > 1 && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={prevSlide}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/60 text-foreground transition-all hover:bg-secondary hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary active:scale-95"
                  aria-label="Trabajo anterior"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="text-xs font-mono text-muted-foreground font-semibold">
                  <span className="text-primary font-bold">
                    {currentIndex + 1}
                  </span>{" "}
                  / {slidesCount}
                </span>
              </div>

              <div
                className="flex items-center space-x-1.5"
                role="tablist"
                aria-label="Seleccionar diapositiva"
              >
                {baseSlides.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => goTo(idx)}
                    className={`h-2 rounded-full transition-all duration-300 focus:outline-none focus:ring-1 focus:ring-primary ${currentIndex === idx
                      ? "w-6 bg-primary shadow-[0_0_10px_rgba(255,30,39,0.6)]"
                      : "w-2 bg-foreground/20 hover:bg-foreground/40"
                    }`}
                    aria-label={`Ver diapositiva ${idx + 1}`}
                    aria-selected={currentIndex === idx}
                    role="tab"
                  />
                ))}
              </div>

              <button
                type="button"
                onClick={nextSlide}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/60 text-foreground transition-all hover:bg-secondary hover:text-primary focus:outline-none focus:ring-2 focus:ring-primary active:scale-95"
                aria-label="Siguiente trabajo"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Distintivos de calidad */}
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/40">
            <div className="bg-secondary/40 rounded-xl p-2.5 flex items-center space-x-2 border border-border/40">
              <Shield className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs sm:text-sm font-medium leading-snug text-foreground">
                Resistente al Desgaste & UV
              </span>
            </div>
            <div className="bg-secondary/40 rounded-xl p-2.5 flex items-center space-x-2 border border-border/40">
              <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
              <span className="text-xs sm:text-sm font-medium leading-snug text-foreground">
                Ajuste Original de Fábrica
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
