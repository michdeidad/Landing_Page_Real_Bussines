import React, { useEffect, useState, useRef } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Eye, Shield, CheckCircle2, Sparkles, MessageSquare } from "lucide-react";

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

export default function FeaturedCarousel({
  items,
  onSelectPhoto,
}: FeaturedCarouselProps) {
  // Only use real items; no mock or fake items allowed
  const slides = items && items.length > 0 ? items : [];
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  // Auto-slide every 4.5 seconds when there are multiple slides
  useEffect(() => {
    if (isPaused || slides.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % slides.length);
    }, 4500);

    return () => clearInterval(interval);
  }, [isPaused, slides.length]);

  const nextSlide = () => {
    if (slides.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % slides.length);
  };

  const prevSlide = () => {
    if (slides.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    setIsPaused(true);
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    setIsPaused(false);
    if (touchStartX.current !== null && slides.length > 1) {
      const touchEndX = e.changedTouches[0].clientX;
      const diff = touchStartX.current - touchEndX;
      if (diff > 45) {
        nextSlide();
      } else if (diff < -45) {
        prevSlide();
      }
      touchStartX.current = null;
    }
  };

  // Clean empty state when no items have been created/uploaded yet
  if (slides.length === 0) {
    return (
      <div className="relative w-full select-none" role="region" aria-label="Trabajos Destacados">
        <div className="relative rounded-2xl p-6 sm:p-8 bg-card/90 cyber-panel shadow-2xl border border-primary/20 overflow-hidden flex flex-col items-center text-center justify-center min-h-[360px] sm:min-h-[420px]">
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center text-primary mb-4 shadow-[0_0_25px_rgba(255,30,39,0.3)]">
            <Sparkles className="w-8 h-8" />
          </div>

          <Badge className="bg-primary/10 text-primary border-primary/30 uppercase tracking-widest text-xs sm:text-sm font-semibold px-3 py-1 mb-3">
            Taller Especializado en Bucaramanga
          </Badge>

          <h3 className="text-xl sm:text-2xl lg:text-3xl font-heading font-black text-foreground mb-3 uppercase">
            Trabajos <span className="text-primary glow-text">Terminados</span>
          </h3>

          <p className="text-sm sm:text-base text-muted-foreground max-w-md leading-relaxed mb-6 font-normal">
            Hacemos forros para el auto o toda la tapicería automotriz, con Sintético como material principal. Escríbenos por WhatsApp y te enviamos fotografías de trabajos reales para el modelo de tu vehículo.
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
              <span className="text-xs sm:text-sm font-medium text-foreground">Moldes 100% a Medida</span>
            </div>
            <div className="bg-secondary/40 rounded-xl p-3 flex items-center space-x-2 border border-border/40">
              <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
              <span className="text-xs sm:text-sm font-medium text-foreground">Garantía por Escrito</span>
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
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      role="region"
      aria-label="Carrusel de Trabajos Destacados"
    >
      {/* Carrusel Frame */}
      <div className="relative rounded-2xl bg-card/90 cyber-panel shadow-2xl border border-white/10 overflow-hidden">
        {/* Sliding Viewport — full image, no text overlay shrinking it */}
        <div className="relative aspect-[4/3] sm:aspect-[16/10] rounded-t-xl overflow-hidden bg-black/60">
          {/* Inner slide rail with smooth 700ms slide transition */}
          <div
            className="flex h-full w-full transition-transform duration-700 ease-out"
            style={{ transform: `translateX(-${currentIndex * 100}%)` }}
          >
            {slides.map((item, index) => (
              <div
                key={item.id || index}
                className="relative h-full w-full shrink-0 overflow-hidden cursor-pointer group"
                onClick={() => onSelectPhoto?.(item)}
              >
                {/* Full-bleed image — object-cover fills the entire viewport */}
                <img
                  src={item.imageUrl}
                  alt={item.title}
                  className="photo-zoom-image w-full h-full object-cover transition-transform duration-[450ms] ease-out will-change-transform transform group-hover:scale-[1.06] group-active:scale-[1.06]"
                  loading={index === 0 ? "eager" : "lazy"}
                  draggable={false}
                />

                {/* Hover overlay — only the centered button, no extra text */}
                <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 group-active:opacity-100 transition-opacity duration-300 flex items-center justify-center pointer-events-none">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="bg-white/95 text-black hover:bg-white text-xs sm:text-sm font-bold rounded-full shadow-xl pointer-events-auto"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectPhoto?.(item);
                    }}
                  >
                    <Eye className="w-4 h-4 mr-1.5" />
                    Ver en Alta Resolución
                  </Button>
                </div>

                {/* Small top-left badge — doesn't cover the image */}
                <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
                  <Badge className="bg-primary text-white text-[10px] sm:text-xs font-mono font-bold uppercase px-2.5 py-0.5 shadow-md">
                    ★ DESTACADO
                  </Badge>
                  <span className="text-[10px] sm:text-xs font-mono text-white/90 bg-black/50 backdrop-blur px-2 py-0.5 rounded capitalize">
                    {item.category.replace("_", " ")}
                  </span>
                </div>
              </div>
            ))}
          </div>

          {/* Nav Arrows */}
          {slides.length > 1 && (
            <>
              <button
                onClick={(e) => { e.stopPropagation(); prevSlide(); }}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur border border-white/20 flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary z-20"
                aria-label="Trabajo anterior"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                onClick={(e) => { e.stopPropagation(); nextSlide(); }}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 text-white backdrop-blur border border-white/20 flex items-center justify-center shadow-lg transition-all hover:scale-105 active:scale-95 focus:outline-none focus:ring-2 focus:ring-primary z-20"
                aria-label="Siguiente trabajo"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {/* Info panel BELOW the image — title, materials, dots */}
        <div className="p-4 sm:p-5 space-y-3">
          {/* Title & materials of current slide */}
          <div>
            <h3 className="text-base sm:text-lg lg:text-xl font-heading font-bold text-foreground leading-tight truncate">
              {slides[currentIndex]?.title}
            </h3>
            <p className="text-xs sm:text-sm text-muted-foreground font-mono mt-1 truncate">
              {slides[currentIndex]?.materials || slides[currentIndex]?.description || ""}
            </p>
          </div>

          {/* Dots and counter — only when multiple slides */}
          {slides.length > 1 && (
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground font-semibold">
                <span className="text-primary font-bold">{currentIndex + 1}</span> / {slides.length}
              </span>

              <div className="flex items-center space-x-1.5" role="tablist" aria-label="Seleccionar diapositiva">
                {slides.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentIndex(idx)}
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

          {/* Quality badges */}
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
