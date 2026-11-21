import React, { useEffect, useRef } from "react";
import { useTheme } from "@/contexts/ThemeContext";

interface Particle {
  x: number;
  y: number;
  radius: number;
  speedY: number;
  speedX: number;
  opacity: number;
  baseOpacity: number;
  pulseSpeed: number;
  pulseAngle: number;
}

export default function BackgroundParticles() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    let width = 0;
    let height = 0;

    // Create particles collection
    let particles: Particle[] = [];

    const setupDimensions = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.scale(dpr, dpr);

      // Re-populate particles uniformly across full width (0% to 100%)
      // Density: approx 1 particle per 25-30px of width
      const targetCount = Math.max(45, Math.min(110, Math.floor(width / 26)));
      particles = [];

      for (let i = 0; i < targetCount; i++) {
        // Uniform distribution across 100% of screen width
        const x = Math.random() * width;
        // Start scattered at various vertical heights so screen isn't empty initially
        const y = Math.random() * height;
        // Fine particles: 1.5px to 3.0px
        const radius = 1.5 + Math.random() * 1.5;
        // Float from bottom upwards
        const speedY = -(0.35 + Math.random() * 0.75);
        // Slight organic horizontal sway
        const speedX = (Math.random() - 0.5) * 0.35;
        const baseOpacity = isDark
          ? 0.35 + Math.random() * 0.45
          : 0.25 + Math.random() * 0.35;

        particles.push({
          x,
          y,
          radius,
          speedY,
          speedX,
          opacity: baseOpacity,
          baseOpacity,
          pulseSpeed: 0.02 + Math.random() * 0.03,
          pulseAngle: Math.random() * Math.PI * 2,
        });
      }
    };

    setupDimensions();
    window.addEventListener("resize", setupDimensions);

    const render = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        // Move upward
        p.y += p.speedY;
        p.x += p.speedX;

        // Subtle pulsing opacity
        p.pulseAngle += p.pulseSpeed;
        p.opacity = p.baseOpacity + Math.sin(p.pulseAngle) * 0.15;

        // When reaching the top edge, respawn from the bottom edge
        // distributing uniformly across the full width (0% to 100%)
        if (p.y < -10) {
          p.y = height + Math.random() * 15;
          p.x = Math.random() * width; // Guaranteed uniform horizontal distribution
          p.speedY = -(0.35 + Math.random() * 0.75);
          p.speedX = (Math.random() - 0.5) * 0.35;
        }

        // Horizontal bounce/wrap to avoid losing particles outside viewport
        if (p.x < -10) p.x = width + 5;
        if (p.x > width + 10) p.x = -5;

        // Draw glowing particle
        ctx.save();
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);

        if (isDark) {
          // Vibrant Cyber Red with soft glow for dark mode
          ctx.fillStyle = `rgba(255, 30, 39, ${Math.max(0.1, Math.min(0.9, p.opacity))})`;
          ctx.shadowColor = "rgba(255, 45, 55, 0.75)";
          ctx.shadowBlur = p.radius * 3.5;
        } else {
          // Soft refined crimson with subtle glow for light mode
          ctx.fillStyle = `rgba(220, 38, 38, ${Math.max(0.1, Math.min(0.7, p.opacity))})`;
          ctx.shadowColor = "rgba(239, 68, 68, 0.4)";
          ctx.shadowBlur = p.radius * 2;
        }

        ctx.fill();
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(render);
    };

    render();

    return () => {
      window.removeEventListener("resize", setupDimensions);
      cancelAnimationFrame(animationFrameId);
    };
  }, [isDark]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
    >
      {/* Base Background Color: #0D0D11 for Dark, #F3F3F5 for Light */}
      <div
        className={`absolute inset-0 transition-colors duration-500 ${
          isDark ? "bg-[#0D0D11]" : "bg-[#F3F3F5]"
        }`}
      />

      {/* Balanced Sporty Reddish Gradient */}
      <div
        className="absolute inset-0 transition-opacity duration-500"
        style={{
          background: isDark
            ? `
              radial-gradient(ellipse 90% 55% at 50% -12%, rgba(255, 30, 39, 0.17) 0%, transparent 72%),
              radial-gradient(ellipse 85% 50% at 50% 108%, rgba(220, 20, 60, 0.14) 0%, transparent 68%),
              radial-gradient(circle at 10% 45%, rgba(255, 30, 39, 0.05) 0%, transparent 45%),
              radial-gradient(circle at 90% 55%, rgba(255, 30, 39, 0.05) 0%, transparent 45%),
              linear-gradient(180deg, rgba(13, 13, 17, 0.2) 0%, rgba(25, 12, 14, 0.35) 50%, rgba(13, 13, 17, 0.2) 100%)
            `
            : `
              radial-gradient(ellipse 85% 50% at 50% -10%, rgba(255, 30, 39, 0.08) 0%, transparent 68%),
              radial-gradient(ellipse 80% 45% at 50% 105%, rgba(220, 38, 38, 0.06) 0%, transparent 64%),
              radial-gradient(circle at 88% 30%, rgba(255, 30, 39, 0.04) 0%, transparent 40%),
              radial-gradient(circle at 12% 70%, rgba(255, 30, 39, 0.04) 0%, transparent 40%),
              linear-gradient(180deg, rgba(243, 243, 245, 0.6) 0%, rgba(254, 242, 242, 0.45) 50%, rgba(243, 243, 245, 0.7) 100%)
            `,
        }}
      />

      {/* High-tech Cyber Grid Texture */}
      <div
        className={`absolute inset-0 bg-grid-cyber ${
          isDark ? "opacity-70" : "opacity-45"
        }`}
      />

      {/* Floating Canvas Particles across 100% width, floating upward */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full block"
      />
    </div>
  );
}
