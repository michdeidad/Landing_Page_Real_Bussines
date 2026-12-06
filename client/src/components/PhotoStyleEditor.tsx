import React, { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Brush, Check, MessageSquare, Palette, RotateCcw, SlidersHorizontal, Sparkles, Star } from "lucide-react";
import { readSavedFavorites, toggleSavedFavorite } from "@/lib/favorites";
import { optimizeCloudinaryUrl } from "@/lib/cloudinary";

type BlendMode = "color" | "hue" | "soft-light" | "multiply" | "screen";

type EditorItem = {
  id: number;
  title: string;
  imageUrl: string;
  category: string;
  style: string;
  materials?: string | null;
};

interface PhotoStyleEditorProps {
  featuredItem: EditorItem | null;
  item: EditorItem | null;
  onOpen: (item: EditorItem) => void;
  onClose: () => void;
}

const blendModes: Array<{ value: BlendMode; label: string; hint: string }> = [
  { value: "color", label: "Color realista", hint: "Conserva textura y luces" },
  { value: "hue", label: "Tono", hint: "Cambia el tono de la superficie" },
  { value: "soft-light", label: "Soft light", hint: "Acabado sutil de showroom" },
  { value: "multiply", label: "Multiply", hint: "Color profundo y deportivo" },
  { value: "screen", label: "Screen", hint: "Acabado luminoso" },
];

const defaultEditor = {
  color: "#FF1E27",
  blendMode: "color" as BlendMode,
  saturation: 115,
  brightness: 105,
  contrast: 110,
  intensity: 58,
};

export default function PhotoStyleEditor({ featuredItem, item, onOpen, onClose }: PhotoStyleEditorProps) {
  const [color, setColor] = useState(defaultEditor.color);
  const [blendMode, setBlendMode] = useState<BlendMode>(defaultEditor.blendMode);
  const [saturation, setSaturation] = useState(defaultEditor.saturation);
  const [brightness, setBrightness] = useState(defaultEditor.brightness);
  const [contrast, setContrast] = useState(defaultEditor.contrast);
  const [intensity, setIntensity] = useState(defaultEditor.intensity);
  const [savedCurrent, setSavedCurrent] = useState(false);

  const selected = item || featuredItem;

  useEffect(() => {
    setSavedCurrent(Boolean(item && readSavedFavorites().some((favorite) =>
      favorite.itemId === item.id &&
      favorite.color === color &&
      favorite.blendMode === blendMode &&
      favorite.saturation === saturation &&
      favorite.brightness === brightness &&
      favorite.contrast === contrast &&
      favorite.intensity === intensity
    )));
  }, [item, color, blendMode, saturation, brightness, contrast, intensity]);

  const resetEditor = () => {
    setColor(defaultEditor.color);
    setBlendMode(defaultEditor.blendMode);
    setSaturation(defaultEditor.saturation);
    setBrightness(defaultEditor.brightness);
    setContrast(defaultEditor.contrast);
    setIntensity(defaultEditor.intensity);
  };

  const saveCurrentCombination = () => {
    if (!item) return;
    const result = toggleSavedFavorite({
      itemId: item.id,
      title: item.title,
      imageUrl: item.imageUrl,
      category: item.category,
      style: item.style,
      color,
      blendMode,
      saturation,
      brightness,
      contrast,
      intensity,
      savedAt: Date.now(),
    });
    setSavedCurrent(result.saved);
  };

  const imageFilter = useMemo(
    () => `saturate(${saturation}%) brightness(${brightness}%) contrast(${contrast}%)`,
    [saturation, brightness, contrast]
  );

  const whatsappHref = selected
    ? `https://wa.me/573143179787?text=${encodeURIComponent(
      `Hola Forros Dynamic, quiero cotizar una personalización basada en la foto "${selected.title}".\n\n` +
      `Foto base: ${selected.imageUrl}\n` +
      `Color elegido: ${color.toUpperCase()}\n` +
      `Blend mode: ${blendMode}\n` +
      `Saturación: ${saturation}% · Brillo: ${brightness}% · Contraste: ${contrast}% · Intensidad: ${intensity}%\n\n` +
      `Deseo recibir opciones de materiales, costuras y precio para mi vehículo.`
    )}`
    : "#";

  return (
    <>
      <section id="simulador" className="border-t border-border/50 bg-background py-20 scroll-mt-20">
        <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 2xl:px-16">
          <div className="grid items-center gap-8 rounded-3xl border border-primary/25 bg-card/70 p-6 sm:p-8 md:p-10 lg:p-12 shadow-[0_0_35px_rgba(255,30,39,0.12)] md:grid-cols-[1.1fr_0.9fr]">
            <div>
              <Badge className="mb-4 border-primary/30 bg-primary/10 text-primary text-xs sm:text-sm lg:text-base font-semibold px-3 py-1">
                <Palette className="mr-1.5 h-4 w-4" /> Editor de estilos sobre fotos reales
              </Badge>
              <h2 className="font-heading text-3xl md:text-5xl lg:text-6xl font-black uppercase tracking-tight">
                Experimenta antes de <span className="text-primary glow-text">cotizar</span>
              </h2>
              <p className="mt-4 max-w-2xl text-base sm:text-lg md:text-xl lg:text-[20px] leading-relaxed text-muted-foreground">
                Abre cualquier trabajo de la galería y prueba colores, mezcla, saturación, brillo y contraste directamente sobre la fotografía real del catálogo.
              </p>
              <div className="mt-6 flex flex-wrap gap-3 text-sm lg:text-base text-muted-foreground">
                {["Picker hexadecimal", "Blend modes", "Ajustes de imagen", "WhatsApp con especificaciones"].map((feature) => (
                  <span key={feature} className="inline-flex items-center rounded-full border border-border bg-secondary/40 px-3.5 py-1.5 font-medium text-xs sm:text-sm lg:text-base">
                    <Check className="mr-1.5 h-4 w-4 text-primary" /> {feature}
                  </span>
                ))}
              </div>
              {featuredItem && (
                <Button onClick={() => onOpen(featuredItem)} className="mt-8 cyber-button bg-primary px-7 py-6 font-heading font-bold text-sm sm:text-base uppercase text-white shadow-[0_0_22px_rgba(255,30,39,0.35)]">
                  <Sparkles className="mr-2 h-5 w-5" /> Abrir estilo destacado
                </Button>
              )}
            </div>
            <div
              className="photo-zoom-container group relative overflow-hidden rounded-2xl border border-border bg-black/40 cursor-pointer"
              onClick={() => featuredItem && onOpen(featuredItem)}
            >
              {featuredItem ? (
                <img
                  src={optimizeCloudinaryUrl(featuredItem.imageUrl, 900)}
                  alt={featuredItem.title}
                  className="photo-zoom-image aspect-[4/3] w-full max-w-full object-cover opacity-85 transition-transform duration-[450ms] ease-out will-change-transform transform hover:scale-[1.06] active:scale-[1.06] group-hover:scale-[1.06] group-active:scale-[1.06]"
                />
              ) : (
                <div className="flex aspect-[4/3] items-center justify-center text-sm text-muted-foreground">Selecciona una foto de la galería</div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent p-5 pt-12">
                <p className="font-heading text-sm font-bold uppercase text-white">Vista base de catálogo</p>
                <p className="mt-1 text-xs text-zinc-300">La edición se abre al pulsar “Probar / Experimentar” en cualquier tarjeta.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="max-h-[94vh] max-w-6xl overflow-y-auto border-border bg-card p-0">
          {item && (
            <div className="grid md:grid-cols-[1.2fr_0.8fr]">
              <div className="relative flex min-h-[360px] items-center justify-center overflow-hidden bg-[#09090d] p-4 md:min-h-[620px] md:p-8">
                <div className="relative w-full overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl">
                  <img src={optimizeCloudinaryUrl(item.imageUrl, 1200)} alt={item.title} className="block aspect-[4/3] w-full max-w-full object-cover" style={{ filter: imageFilter }} />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 transition-opacity duration-200"
                    style={{ backgroundColor: color, mixBlendMode: blendMode, opacity: intensity / 100 }}
                  />
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_20%,rgba(255,255,255,0.18),transparent_42%)]" />
                  <Badge className="absolute left-4 top-4 bg-primary font-mono text-white">LIVE STYLE PREVIEW</Badge>
                  <div className="absolute bottom-4 left-4 right-4 rounded-xl border border-white/10 bg-black/65 p-3 backdrop-blur">
                    <p className="font-heading text-sm sm:text-base font-bold uppercase text-white">{item.title}</p>
                    <p className="mt-1 text-xs sm:text-sm text-zinc-300">La textura, iluminación y detalles de la foto base permanecen visibles.</p>
                  </div>
                </div>
              </div>

              <div className="p-6 md:p-8">
                <DialogHeader className="text-left">
                  <DialogTitle className="font-heading text-2xl md:text-3xl font-black uppercase">Editor de estilo</DialogTitle>
                  <DialogDescription className="text-sm sm:text-base leading-relaxed text-muted-foreground">Ajusta la combinación visual y envía el resultado al equipo de Forros Dynamic.</DialogDescription>
                </DialogHeader>

                <div className="mt-6 space-y-6">
                  <Card className="border-border bg-secondary/20 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <Label htmlFor="style-color" className="flex items-center text-xs sm:text-sm font-bold uppercase tracking-wide"><Brush className="mr-2 h-4 w-4 text-primary" /> Color hexadecimal</Label>
                      <span className="font-mono text-sm text-primary font-bold">{color.toUpperCase()}</span>
                    </div>
                    <div className="flex gap-3">
                      <input id="style-color" type="color" value={color} onChange={(event) => setColor(event.target.value)} className="h-11 w-14 cursor-pointer rounded-lg border border-border bg-transparent p-1" />
                      <Input value={color} onChange={(event) => setColor(event.target.value)} pattern="^#[0-9A-Fa-f]{6}$" className="font-mono uppercase text-sm" aria-label="Código hexadecimal" />
                    </div>
                  </Card>

                  <div>
                    <Label className="mb-2 block text-xs sm:text-sm font-bold uppercase tracking-wide">Capa de ajuste / Blend mode</Label>
                    <select value={blendMode} onChange={(event) => setBlendMode(event.target.value as BlendMode)} className="h-10 w-full rounded-lg border border-border bg-secondary/30 px-3 text-sm text-foreground outline-none focus:border-primary">
                      {blendModes.map((mode) => <option key={mode.value} value={mode.value}>{mode.label} — {mode.hint}</option>)}
                    </select>
                  </div>

                  <div className="space-y-4">
                    <Label className="flex items-center text-xs sm:text-sm font-bold uppercase tracking-wide"><SlidersHorizontal className="mr-2 h-4 w-4 text-primary" /> Ajustes de intensidad</Label>
                    {[
                      ["Saturación", saturation, setSaturation, "%"],
                      ["Brillo", brightness, setBrightness, "%"],
                      ["Contraste", contrast, setContrast, "%"],
                      ["Intensidad de color", intensity, setIntensity, "%"],
                    ].map(([label, value, setter, suffix]) => (
                      <div key={label as string}>
                        <div className="mb-1 flex justify-between text-xs sm:text-sm text-muted-foreground"><span>{label as string}</span><span className="font-mono text-foreground font-medium">{value as number}{suffix as string}</span></div>
                        <input type="range" min={0} max={200} value={value as number} onChange={(event) => (setter as React.Dispatch<React.SetStateAction<number>>)(Number(event.target.value))} className="w-full accent-[#FF1E27]" />
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-col gap-3 border-t border-border pt-5">
                    <a href={whatsappHref} target="_blank" rel="noopener noreferrer" className="block">
                      <Button className="w-full bg-primary py-6 font-heading font-bold uppercase text-white text-xs sm:text-sm shadow-[0_0_25px_rgba(255,30,39,0.35)]"><MessageSquare className="mr-2 h-4 w-4" /> Cotizar este estilo personalizado por WhatsApp</Button>
                    </a>
                    <Button variant="outline" onClick={resetEditor} className="w-full"><RotateCcw className="mr-2 h-4 w-4" /> Restablecer ajustes</Button>
                    <Button variant="outline" onClick={saveCurrentCombination} className={`w-full ${savedCurrent ? "border-amber-300 bg-amber-300/10 text-amber-200" : ""}`}>
                      <Star className="mr-2 h-4 w-4" fill={savedCurrent ? "currentColor" : "none"} /> {savedCurrent ? "Combinación guardada localmente" : "Guardar combinación favorita"}
                    </Button>
                    <p className="text-center text-[11px] text-muted-foreground">El mensaje incluye la foto base, el código de color y todos los ajustes seleccionados.</p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
