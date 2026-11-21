import React, { useState, useRef, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MessageSquare, Sparkles, Sliders, ShieldCheck, RefreshCw, Palette } from "lucide-react";

type ElementType = "asiento" | "timon" | "puerta";
type ColorType = "negro" | "gris" | "rojo" | "beige" | "bicolor";
type StitchType = "diamante" | "doble" | "liso";

interface SimulatorConfig {
  element: ElementType;
  color: ColorType;
  stitch: StitchType;
  accentColor: string;
}

const colorMap: Record<ColorType, { name: string; hex: string; secondary?: string }> = {
  negro: { name: "Negro Carbón Mate", hex: "#151518" },
  gris: { name: "Gris Asfalto Titanio", hex: "#3A3D46" },
  rojo: { name: "Rojo Deportivo Neón", hex: "#C8161D" },
  beige: { name: "Beige Crema Imperial", hex: "#D6C6B2" },
  bicolor: { name: "Bicolor Racing (Negro / Rojo)", hex: "#151518", secondary: "#D9141E" },
};

const stitchMap: Record<StitchType, { name: string; desc: string }> = {
  diamante: { name: "Costura Diamante / Rombos", desc: "Patrón acolchado de lujo y estilo tuning" },
  doble: { name: "Doble Costura Deportiva", desc: "Líneas de tensión estilo competición" },
  liso: { name: "Estilo Liso Premium", desc: "Superficie minimalista y ejecutiva" },
};

export default function InteriorSimulator() {
  const [config, setConfig] = useState<SimulatorConfig>({
    element: "asiento",
    color: "bicolor",
    stitch: "diamante",
    accentColor: "#FF1E27",
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render SVG/Canvas 2D representation based on selected parameters
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Background of viewport
    ctx.clearRect(0, 0, width, height);

    // Radial shadow / ambient backlight
    const radGlow = ctx.createRadialGradient(width / 2, height / 2, 50, width / 2, height / 2, width / 1.5);
    radGlow.addColorStop(0, "rgba(255, 30, 39, 0.16)");
    radGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = radGlow;
    ctx.fillRect(0, 0, width, height);

    const baseColor = colorMap[config.color].hex;
    const secColor = colorMap[config.color].secondary || colorMap[config.color].hex;
    const threadColor = config.accentColor;

    if (config.element === "asiento") {
      drawSeat(ctx, width, height, baseColor, secColor, threadColor, config.stitch);
    } else if (config.element === "timon") {
      drawSteeringWheel(ctx, width, height, baseColor, secColor, threadColor, config.stitch);
    } else {
      drawDoorPanel(ctx, width, height, baseColor, secColor, threadColor, config.stitch);
    }
  }, [config]);

  // Canvas drawing functions for high fidelity 2D automotive elements
  const drawSeat = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    baseColor: string,
    secColor: string,
    threadColor: string,
    stitch: StitchType
  ) => {
    const cx = w / 2;
    const cy = h / 2;

    // Headrest
    ctx.save();
    ctx.fillStyle = baseColor;
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(cx - 50, cy - 180, 100, 60, [20, 20, 10, 10]);
    ctx.fill();
    ctx.stroke();

    // Headrest accent line
    ctx.strokeStyle = threadColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy - 150, 25, 0.2, Math.PI - 0.2);
    ctx.stroke();
    ctx.restore();

    // Seat backrest bolsters (laterals)
    ctx.save();
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.moveTo(cx - 100, cy - 110);
    ctx.quadraticCurveTo(cx - 130, cy, cx - 110, cy + 90);
    ctx.lineTo(cx + 110, cy + 90);
    ctx.quadraticCurveTo(cx + 130, cy, cx + 100, cy - 110);
    ctx.closePath();
    ctx.fill();

    // Central insert
    const insertGrad = ctx.createLinearGradient(cx - 60, 0, cx + 60, 0);
    insertGrad.addColorStop(0, secColor);
    insertGrad.addColorStop(0.5, lightenColor(secColor, 20));
    insertGrad.addColorStop(1, secColor);

    ctx.fillStyle = insertGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 55, cy - 105, 110, 185, [15, 15, 8, 8]);
    ctx.fill();

    // Seat base cushion
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.moveTo(cx - 115, cy + 95);
    ctx.quadraticCurveTo(cx, cy + 85, cx + 115, cy + 95);
    ctx.lineTo(cx + 100, cy + 180);
    ctx.quadraticCurveTo(cx, cy + 195, cx - 100, cy + 180);
    ctx.closePath();
    ctx.fill();

    // Central seat base insert
    ctx.fillStyle = insertGrad;
    ctx.beginPath();
    ctx.roundRect(cx - 50, cy + 100, 100, 75, [8, 8, 12, 12]);
    ctx.fill();

    // Stitching logic
    ctx.strokeStyle = threadColor;
    ctx.lineWidth = 1.5;

    if (stitch === "diamante") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 50, cy - 95, 100, 165);
      ctx.clip();
      ctx.setLineDash([4, 3]);

      const step = 20;
      for (let x = -100; x < 100; x += step) {
        ctx.beginPath();
        ctx.moveTo(cx + x - 100, cy - 100);
        ctx.lineTo(cx + x + 100, cy + 100);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + x + 100, cy - 100);
        ctx.lineTo(cx + x - 100, cy + 100);
        ctx.stroke();
      }
      ctx.restore();

      // Lower base diamond
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 45, cy + 105, 90, 65);
      ctx.clip();
      ctx.setLineDash([4, 3]);
      for (let x = -60; x < 60; x += step) {
        ctx.beginPath();
        ctx.moveTo(cx + x - 50, cy + 80);
        ctx.lineTo(cx + x + 50, cy + 180);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + x + 50, cy + 80);
        ctx.lineTo(cx + x - 50, cy + 180);
        ctx.stroke();
      }
      ctx.restore();
    } else if (stitch === "doble") {
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(cx - 48, cy - 95);
      ctx.lineTo(cx - 48, cy + 70);
      ctx.moveTo(cx - 42, cy - 95);
      ctx.lineTo(cx - 42, cy + 70);

      ctx.moveTo(cx + 48, cy - 95);
      ctx.lineTo(cx + 48, cy + 70);
      ctx.moveTo(cx + 42, cy - 95);
      ctx.lineTo(cx + 42, cy + 70);
      ctx.stroke();

      // Cushion double lines
      ctx.beginPath();
      ctx.moveTo(cx - 40, cy + 105);
      ctx.lineTo(cx - 40, cy + 170);
      ctx.moveTo(cx + 40, cy + 105);
      ctx.lineTo(cx + 40, cy + 170);
      ctx.stroke();
    } else {
      // Liso: perimeter delicate accent line
      ctx.setLineDash([]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - 52, cy - 100, 104, 175, [12, 12, 8, 8]);
      ctx.stroke();
    }

    // Dynamic brand badge on seat
    ctx.fillStyle = "#FF1E27";
    ctx.font = "bold 10px 'Orbitron', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("DYNAMIC", cx, cy - 70);
    ctx.restore();
  };

  const drawSteeringWheel = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    baseColor: string,
    secColor: string,
    threadColor: string,
    stitch: StitchType
  ) => {
    const cx = w / 2;
    const cy = h / 2;
    const radius = 130;

    // Outer ring shadow
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.6)";
    ctx.shadowBlur = 15;

    // Outer Ring
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.lineWidth = 36;
    ctx.strokeStyle = baseColor;
    ctx.stroke();
    ctx.restore();

    // Side grips (secColor)
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0.7 * Math.PI, 1.3 * Math.PI);
    ctx.lineWidth = 37;
    ctx.strokeStyle = secColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, cy, radius, -0.3 * Math.PI, 0.3 * Math.PI);
    ctx.lineWidth = 37;
    ctx.strokeStyle = secColor;
    ctx.stroke();
    ctx.restore();

    // 12 o'clock racing stripe marker
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, -0.55 * Math.PI, -0.45 * Math.PI);
    ctx.lineWidth = 37;
    ctx.strokeStyle = threadColor;
    ctx.stroke();
    ctx.restore();

    // Inner stitching on ring
    ctx.save();
    ctx.strokeStyle = threadColor;
    ctx.lineWidth = 2;
    ctx.setLineDash(stitch === "diamante" ? [3, 2] : stitch === "doble" ? [6, 4] : [2, 2]);
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Center Horn / Hub
    ctx.fillStyle = "#16161C";
    ctx.beginPath();
    ctx.arc(cx, cy, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2D2D38";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Steering spokes (3 spokes)
    ctx.fillStyle = "#1C1C24";
    // Left spoke
    ctx.fillRect(cx - radius + 18, cy - 14, radius - 55, 28);
    // Right spoke
    ctx.fillRect(cx + 38, cy - 14, radius - 55, 28);
    // Bottom spoke
    ctx.fillRect(cx - 14, cy + 30, 28, radius - 45);

    // Dynamic brand badge center
    ctx.fillStyle = "#FF1E27";
    ctx.font = "bold 11px 'Orbitron', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("DYNAMIC", cx, cy + 4);
  };

  const drawDoorPanel = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    baseColor: string,
    secColor: string,
    threadColor: string,
    stitch: StitchType
  ) => {
    const cx = w / 2;
    const cy = h / 2;

    // Outer door shell outline
    ctx.save();
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.moveTo(cx - 150, cy - 110);
    ctx.lineTo(cx + 150, cy - 90);
    ctx.lineTo(cx + 130, cy + 110);
    ctx.lineTo(cx - 140, cy + 110);
    ctx.closePath();
    ctx.fill();

    // Center insert upholstered
    ctx.fillStyle = secColor;
    ctx.beginPath();
    ctx.roundRect(cx - 120, cy - 60, 240, 110, [15, 15, 15, 15]);
    ctx.fill();

    // Armrest
    ctx.fillStyle = lightenColor(baseColor, 15);
    ctx.beginPath();
    ctx.roundRect(cx - 100, cy + 10, 200, 35, [8, 8, 8, 8]);
    ctx.fill();

    // Door handle mockup
    ctx.fillStyle = "#A0A5B2";
    ctx.beginPath();
    ctx.roundRect(cx - 90, cy - 40, 50, 18, [6, 6, 6, 6]);
    ctx.fill();

    // Stitches
    ctx.strokeStyle = threadColor;
    ctx.lineWidth = 1.5;

    if (stitch === "diamante") {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - 115, cy - 55, 230, 60);
      ctx.clip();
      ctx.setLineDash([4, 3]);

      for (let x = -150; x < 150; x += 18) {
        ctx.beginPath();
        ctx.moveTo(cx + x - 80, cy - 70);
        ctx.lineTo(cx + x + 80, cy + 30);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx + x + 80, cy - 70);
        ctx.lineTo(cx + x - 80, cy + 30);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(cx - 110, cy - 5);
      ctx.lineTo(cx + 110, cy - 5);
      ctx.moveTo(cx - 110, cy + 42);
      ctx.lineTo(cx + 90, cy + 42);
      ctx.stroke();
    }

    ctx.restore();
  };

  const lightenColor = (col: string, amt: number) => {
    let usePound = false;
    if (col[0] === "#") {
      col = col.slice(1);
      usePound = true;
    }
    const num = parseInt(col, 16);
    let r = (num >> 16) + amt;
    if (r > 255) r = 255;
    else if (r < 0) r = 0;
    let b = ((num >> 8) & 0x00ff) + amt;
    if (b > 255) b = 255;
    else if (b < 0) b = 0;
    let g = (num & 0x0000ff) + amt;
    if (g > 255) g = 255;
    else if (g < 0) g = 0;
    return (usePound ? "#" : "") + (g | (b << 8) | (r << 16)).toString(16).padStart(6, "0");
  };

  // WhatsApp Structured Link Generator
  const generateWhatsAppLink = () => {
    const elementName =
      config.element === "asiento"
        ? "Cojinería / Asientos Completos"
        : config.element === "timon"
        ? "Volante / Timón Anatómico"
        : "Paneles de Puertas Custom";

    const colorName = colorMap[config.color].name;
    const stitchName = stitchMap[config.stitch].name;
    const accentName =
      config.accentColor === "#FF1E27"
        ? "Rojo Neón Deportivo"
        : config.accentColor === "#FFFFFF"
        ? "Blanco Neón"
        : "Gris Titanio";

    const message = `¡Hola Forros Dynamic! Configuré una personalización en su Simulador Web y deseo cotizarla:\n\n` +
      `🚗 *Elemento:* ${elementName}\n` +
      `🎨 *Color Base:* ${colorName}\n` +
      `🧵 *Estilo de Costura:* ${stitchName}\n` +
      `⚡ *Color de Hilo:* ${accentName}\n\n` +
      `¿Qué opciones de materiales y costo manejan para mi vehículo?`;

    return `https://wa.me/573143179787?text=${encodeURIComponent(message)}`;
  };

  return (
    <div id="simulador" className="w-full py-16 scroll-mt-20">
      <div className="container">
        {/* Section Header */}
        <div className="flex flex-col items-center text-center mb-12">
          <Badge className="bg-primary/10 text-primary border-primary/30 uppercase tracking-widest text-xs px-3 py-1 mb-3">
            <Sparkles className="w-3.5 h-3.5 mr-1 inline" /> Simulador 2D Interactivo
          </Badge>
          <h2 className="text-3xl md:text-5xl font-black font-heading tracking-tight">
            CONFIGURA TU <span className="text-primary glow-text">INTERIOR</span>
          </h2>
          <p className="text-muted-foreground max-w-2xl mt-3 text-sm md:text-base">
            Elige el elemento, personaliza el tono del material y el patrón de costura en tiempo real. El material principal del taller es el Sintético; también hay Vinil Cuero, Vinil Ferro, Pranna y muchos otros.
          </p>
        </div>

        {/* Interactive Studio Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Canvas Showcase Viewport */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <Card className="w-full bg-[#0E0E14] border border-white/10 p-4 md:p-8 rounded-2xl relative overflow-hidden shadow-2xl flex flex-col items-center justify-center">
              {/* Telemetry Corner Accents */}
              <div className="absolute top-3 left-3 flex items-center space-x-2 text-[10px] font-mono text-muted-foreground/70">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse"></span>
                <span>SIMULATOR_CORE // ACTIVE</span>
              </div>
              <div className="absolute top-3 right-3 text-[10px] font-mono text-muted-foreground/70">
                FD-STUDIO v2.6
              </div>

              {/* 2D Canvas */}
              <div className="relative my-4 flex justify-center items-center w-full max-w-[420px] aspect-square">
                <canvas
                  ref={canvasRef}
                  width={420}
                  height={420}
                  className="w-full h-full object-contain filter drop-shadow-[0_10px_25px_rgba(0,0,0,0.8)]"
                />
              </div>

              {/* Active Specs HUD Bar */}
              <div className="w-full grid grid-cols-3 gap-2 bg-[#181820]/80 backdrop-blur border border-white/5 rounded-xl p-3 text-center text-xs">
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-mono">Elemento</span>
                  <span className="font-semibold capitalize text-foreground">{config.element}</span>
                </div>
                <div className="border-x border-white/5">
                  <span className="text-muted-foreground block text-[10px] uppercase font-mono">Tono</span>
                  <span className="font-semibold text-primary truncate block px-1">{colorMap[config.color].name}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[10px] uppercase font-mono">Costura</span>
                  <span className="font-semibold capitalize text-foreground">{config.stitch}</span>
                </div>
              </div>
            </Card>
          </div>

          {/* Configuration Controls */}
          <div className="lg:col-span-5 space-y-6">
            <Card className="p-6 bg-card border-border/60 shadow-xl rounded-2xl">
              <div className="flex items-center space-x-2 pb-4 mb-4 border-b border-border">
                <Sliders className="w-5 h-5 text-primary" />
                <h3 className="font-heading font-bold text-lg tracking-wide uppercase">Controles de Personalización</h3>
              </div>

              {/* Step 1: Element Selector */}
              <div className="mb-6">
                <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2.5">
                  1. Seleccionar Elemento
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["asiento", "timon", "puerta"] as ElementType[]).map((elem) => (
                    <button
                      key={elem}
                      onClick={() => setConfig((prev) => ({ ...prev, element: elem }))}
                      className={`py-2.5 px-3 text-xs md:text-sm font-semibold rounded-lg border transition-all text-center capitalize ${
                        config.element === elem
                          ? "bg-primary text-white border-primary shadow-[0_0_15px_rgba(255,30,39,0.4)]"
                          : "bg-secondary/40 hover:bg-secondary border-border text-foreground"
                      }`}
                    >
                      {elem === "asiento" ? "Asientos" : elem === "timon" ? "Volante" : "Puertas"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 2: Color Base */}
              <div className="mb-6">
                <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2.5">
                  2. Color del material
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(colorMap) as ColorType[]).map((key) => {
                    const c = colorMap[key];
                    const isSelected = config.color === key;
                    return (
                      <button
                        key={key}
                        onClick={() => setConfig((prev) => ({ ...prev, color: key }))}
                        className={`flex items-center space-x-2.5 p-2.5 rounded-lg border text-left transition-all ${
                          isSelected
                            ? "border-primary bg-primary/10 shadow-sm"
                            : "border-border/60 hover:border-border bg-secondary/30"
                        }`}
                      >
                        <span
                          className="w-5 h-5 rounded-full border border-white/20 shrink-0 shadow-inner"
                          style={{
                            background: c.secondary
                              ? `linear-gradient(135deg, ${c.hex} 50%, ${c.secondary} 50%)`
                              : c.hex,
                          }}
                        />
                        <span className="text-xs font-medium truncate text-foreground">{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Stitch Style */}
              <div className="mb-6">
                <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2.5">
                  3. Patrón y Estilo de Costura
                </label>
                <div className="space-y-2">
                  {(Object.keys(stitchMap) as StitchType[]).map((sKey) => {
                    const st = stitchMap[sKey];
                    const isSelected = config.stitch === sKey;
                    return (
                      <div
                        key={sKey}
                        onClick={() => setConfig((prev) => ({ ...prev, stitch: sKey }))}
                        className={`p-3 rounded-lg border cursor-pointer transition-all ${
                          isSelected
                            ? "border-primary bg-primary/10 shadow-sm"
                            : "border-border/60 hover:border-border bg-secondary/30"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold font-heading text-foreground">{st.name}</span>
                          {isSelected && <Badge className="bg-primary text-[10px] py-0">Activo</Badge>}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1">{st.desc}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 4: Accent Thread Color */}
              <div className="mb-6">
                <label className="text-xs font-mono uppercase tracking-wider text-muted-foreground block mb-2.5">
                  4. Color de Hilo de Costura
                </label>
                <div className="flex items-center space-x-3">
                  {[
                    { label: "Rojo Neón", hex: "#FF1E27" },
                    { label: "Blanco Neón", hex: "#FFFFFF" },
                    { label: "Titanio", hex: "#8A92A6" },
                  ].map((t) => (
                    <button
                      key={t.hex}
                      onClick={() => setConfig((prev) => ({ ...prev, accentColor: t.hex }))}
                      className={`flex items-center space-x-2 px-3 py-2 rounded-lg border text-xs font-medium transition-all ${
                        config.accentColor === t.hex
                          ? "border-primary bg-primary/15 font-bold text-foreground"
                          : "border-border/60 bg-secondary/30 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/40 shadow-sm"
                        style={{ backgroundColor: t.hex }}
                      />
                      <span>{t.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* CTA WhatsApp Generator */}
              <div className="pt-2">
                <a
                  href={generateWhatsAppLink()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-block"
                >
                  <Button className="w-full bg-primary hover:bg-primary/90 text-white font-heading font-bold text-sm tracking-wide uppercase py-6 rounded-xl shadow-[0_0_25px_rgba(255,30,39,0.35)] hover:shadow-[0_0_35px_rgba(255,30,39,0.55)] transition-all">
                    <MessageSquare className="w-4 h-4 mr-2" />
                    Consultar esta combinación por WhatsApp
                  </Button>
                </a>
                <p className="text-center text-[11px] text-muted-foreground mt-2">
                  ⚡ Genera mensaje con todas tus especificaciones para atención inmediata.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
