import React, { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Shield,
  CheckCircle2,
  Sparkles,
  MessageSquare,
  Star,
} from "lucide-react";
import { categoryLabel } from "@/lib/catalog";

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
  onSelectPhoto?: (item: CatalogItem) => void;
}

const AUTO_SLIDE_MS = 5000;
const DRAG_THRESHOLD_RATIO = 0.16;
const DRAG_SENSITIVITY_PX = 6;

/**
 * Escaparate de trabajos destacados del Hero.
 * Solo muestra trabajos reales marcados como destacados (featured = 1) desde
 * el panel /admin. Sin datos simulados ni estados vacíos con enlaces rotos.
 */
export default function FeaturedCarousel({
  items,
  onSelectPhoto,
}: FeaturedCarouselProps) {
  // Only use real items; no mock or fake items allowed
  const slides = items && items.length > 0 ? items : [];

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState(0);

  const viewportRef = useRef<HTMLDivElement>(null);
  const dragStartX = useRef(0);
  const dragMoved = useRef(false);

  const goTo = useCallback(
    (index: number) => {
      if (slides.length <= 1) return;
      setCurrentIndex(
        ((index % slides.length) + slides.length) % slides.length
      );
    },
    [slides.length]
  );

  const nextSlide = useCallback(
    () => goTo(currentIndex + 1),
    [goTo, currentIndex]
  );
  const prevSlide = useCallback(
    () => goTo(currentIndex - 1),
    [goTo, currentIndex]
  );

  // Deslizamiento automático suave; se pausa al interactuar con el puntero.
  useEffect(() => {
    if (isPaused || isDragging || slides.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentIndex(prev => (prev + 1) % slides.length);
    }, AUTO_SLIDE_MS);

    return () => clearInterval(interval);
  }, [isPaused, isDragging, slides.length]);

  // Si la lista de destacados cambia, mantén el índice dentro del rango.
  useEffect(() => {
    if (slides.length > 0 && currentIndex >= slides.length) {
      setCurrentIndex(0);
    }
  }, [slides.length, currentIndex]);

  // Arrastre táctil y con ratón unificado a través de Pointer Events.
  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (slides.length <= 1) return;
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

  // Clean empty state when no featured items have been published yet
  if (slides.length === 0) {
    return (
      <div
        className="relative w-full select-none"
        role="region"
        aria-label="Trabajos Destacados"
      >
        <div className="relative rounded-2xl p-6 sm:p-8 bg-card/90 cyber-panel shadow-2xl border border-primary/20 overflow-hidden flex flex-col items-center text-center justify-center min-h-[360px] sm:min-h-[420px]">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary mb-4 shadow-[0_0_25px_rgba(255,30,39,0.3)]">
            <Sparkles className="w-8 h-8" />
          </div>

          <Badge className="bg-primary/10 text-primary border-primary/30 uppercase tracking-widest text-xs sm:text-sm font-semibold px-3 py-1 mb-3">
            Taller Especializado en Bucaramanga
          </Badge>

          <h3 className="text-xl sm:text-2xl lg:text-3xl font-heading font-black text-foreground mb-3 uppercase">
            Trabajos <span className="text-primary glow-text">Destacados</span>
          </h3>

          <p className="text-sm sm:text-base text-muted-foreground max-w-md leading-relaxed mb-6 font-normal">
            Cuando marques un trabajo como destacado desde el panel
            administrativo, su fotografía real aparecerá aquí. Mientras tanto,
            escríbenos por WhatsApp y te compartimos fotos de proyectos
            terminados.
          </p>

          <a
            href="https://wa.me/573143179787?text=Hola%20Forros%20Dynamic%2C%20quisiera%20solicitar%20fotos%20de%20trabajos%20recientes%20para%20mi%20veh%C3%ADculo."
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button className="cyber-button bg-primary hover:bg-primary/90 text-white font-heading font-bold text-xs sm:text-sm uppercase px-6 py-5 rounded-none shadow-[0_0_20px_rgba(255,30,39,0.4)]">
              <MessageSquare className="w-4 h-4 mr-2" />
              Solicitar Fotos por WhatsApp
            </Button>
          </a>

          <div className="grid grid-cols-2 gap-3 mt-6 w-full pt-6 border-t border-border/50 text-left">
            <div className="bg-secondary/40 rounded-xl p-3 flex items-center space-x-2 border border-border/40">
              <Shield className="w-4 h-4 text-primary shrink-0" />
              <span className="text-xs sm:text-sm font-medium text-foreground">
                Moldes 100% a Medida
              </span>
            </div>
            <div className="bg-secondary/40 rounded-xl p-3 flex items-center space-x-2 border border-border/40">
              <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
              <span className="text-xs sm:text-sm font-medium text-foreground">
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
      className="relative w-full select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="region"
      aria-label="Escaparate de Trabajos Destacados"
    >
      {/* Encabezado fuera de la fotografía: no tapa la imagen */}
      <div className="flex items-center justify-between gap-3 px-1 pb-3">
        <div className="min-w-0">
          <span className="block text-[10px] sm:text-xs font-mono uppercase tracking-[0.22em] text-primary font-bold">
            Escaparate del Taller
          </span>
          <h3 className="font-heading font-black text-base sm:text-lg text-foreground uppercase leading-tight">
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
            className="relative aspect-[4/3] sm:aspect-[16/10] overflow-hidden bg-black/60 cursor-grab active:cursor-grabbing"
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
            {/* Rail de diapositivas con transición suave */}
            <div
              className="flex h-full w-full"
              style={{
                transform: `translateX(calc(-${currentIndex * 100}% + ${dragOffset}px))`,
                transition: isDragging
                  ? "none"
                  : "transform 700ms cubic-bezier(0.22, 1, 0.36, 1)",
                willChange: "transform",
              }}
            >
              {slides.map((item, index) => (
                <div
                  key={item.id || index}
                  className="relative h-full w-full shrink-0 overflow-hidden group"
                  onClick={() => openPhoto(item)}
                >
                  {/* Imagen a pantalla completa */}
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    className="photo-zoom-image w-full h-full object-cover transition-transform duration-[450ms] ease-out will-change-transform transform group-hover:scale-[1.06] group-active:scale-[1.06]"
                    loading={index === 0 ? "eager" : "lazy"}
                    draggable={false}
                  />

                  {/* Hover: solo un botón con ícono, sin texto sobre la foto */}
                  <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-black shadow-xl">
                      <Eye className="h-5 w-5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Flechas de navegación (fuera de la zona de arrastre) */}
          {slides.length > 1 && (
            <>
              <button
                onClick={event => {
                  event.stopPropagation();
                  prevSlide();
                }}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur border border-white/20 flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary z-20"
                aria-label="Trabajo anterior"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={event => {
                  event.stopPropagation();
                  nextSlide();
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur border border-white/20 flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary z-20"
                aria-label="Siguiente trabajo"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Panel de información debajo de la imagen */}
        <div className="p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-base sm:text-lg lg:text-xl font-heading font-bold text-foreground leading-tight line-clamp-2">
                {slides[currentIndex]?.title}
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground mt-1 line-clamp-1">
                {slides[currentIndex]?.materials ||
                  slides[currentIndex]?.description ||
                  ""}
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onSelectPhoto?.(slides[currentIndex])}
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
              {categoryLabel(slides[currentIndex]?.category)}
            </Badge>
            <Badge
              variant="secondary"
              className="text-[10px] sm:text-xs capitalize px-2 py-0.5"
            >
              {String(slides[currentIndex]?.style || "").replace(/_/g, " ")}
            </Badge>
          </div>

          {/* Puntos y contador — solo cuando hay varias diapositivas */}
          {slides.length > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground font-semibold">
                <span className="text-primary font-bold">
                  {currentIndex + 1}
                </span>{" "}
                / {slides.length}
              </span>

              <div
                className="flex items-center space-x-1.5"
                role="tablist"
                aria-label="Seleccionar diapositiva"
              >
                {slides.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => goTo(idx)}
                    className={`h-2 rounded-full transition-all duration-300 focus:outline-none focus:ring-1 focus:ring-primary ${
                      currentIndex === idx
                        ? "w-6 bg-primary shadow-[0_0_10px_rgba(255,30,39,0.6)]"
                        : "w-2 bg-foreground/20 hover:bg-foreground/40"
                    }`}
                    aria-label={`Ver diapositiva ${idx + 1}`}
                    aria-selected={currentIndex === idx}
                    role="tab"
                  />
                ))}
              </div>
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
