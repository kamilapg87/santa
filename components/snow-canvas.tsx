"use client";

import { useEffect, useRef } from "react";

type Flake = {
  x: number;
  y: number;
  size: number;
  speed: number;
  drift: number;
  phase: number;
  angle: number;
  spin: number;
  opacity: number;
  sprite: number;
};

/** Рисует одну шестилучевую снежинку с веточками в отдельный canvas-спрайт. */
function makeSprite(variant: number, px: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const g = c.getContext("2d")!;
  const r = px / 2 - 1;
  g.translate(px / 2, px / 2);
  g.strokeStyle = "#ffffff";
  g.lineCap = "round";
  g.lineWidth = Math.max(1, px / 22);
  g.shadowColor = "rgba(200,225,255,0.9)";
  g.shadowBlur = px / 10;

  for (let arm = 0; arm < 6; arm++) {
    g.save();
    g.rotate((Math.PI / 3) * arm);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -r);
    // веточки — разные у разных вариантов
    const branches = variant === 0 ? [0.45, 0.7] : variant === 1 ? [0.35, 0.55, 0.75] : [0.6];
    for (const at of branches) {
      const len = r * (variant === 2 ? 0.38 : 0.24) * (1.1 - at * 0.6);
      g.moveTo(0, -r * at);
      g.lineTo(-len, -r * at - len);
      g.moveTo(0, -r * at);
      g.lineTo(len, -r * at - len);
    }
    g.stroke();
    if (variant === 2) {
      g.beginPath();
      g.arc(0, -r * 0.92, px / 28, 0, Math.PI * 2);
      g.fillStyle = "#ffffff";
      g.fill();
    }
    g.restore();
  }
  // серединка
  g.beginPath();
  g.arc(0, 0, px / 14, 0, Math.PI * 2);
  g.fillStyle = "#ffffff";
  g.fill();
  return c;
}

export default function SnowCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sprites = [0, 1, 2].map((v) => makeSprite(v, 64));
    let width = 0;
    let height = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const spawn = (anywhere: boolean): Flake => {
      // Большие снежинки редки и падают быстрее — так появляется глубина.
      const depth = Math.random();
      const size = depth > 0.92 ? 18 + Math.random() * 10 : depth > 0.6 ? 10 + Math.random() * 6 : 5 + Math.random() * 4;
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -size,
        size,
        speed: 0.25 + size * 0.045 + Math.random() * 0.3,
        drift: 0.3 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
        angle: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 0.02,
        opacity: size > 16 ? 0.55 + Math.random() * 0.3 : 0.45 + Math.random() * 0.45,
        sprite: Math.floor(Math.random() * sprites.length),
      };
    };

    const target = () => Math.min(110, Math.round((width * height) / 16000));
    const flakes: Flake[] = Array.from({ length: target() }, () => spawn(true));

    let raf = 0;
    let last = performance.now();
    const render = (t: number) => {
      const dt = Math.min(3, (t - last) / 16.7);
      last = t;
      ctx.clearRect(0, 0, width, height);
      for (const f of flakes) {
        f.y += f.speed * dt;
        f.x += Math.sin(t / 1600 + f.phase) * f.drift * 0.5 * dt;
        f.angle += f.spin * dt;
        if (f.y > height + f.size) Object.assign(f, spawn(false));
        if (f.x > width + f.size) f.x = -f.size;
        if (f.x < -f.size) f.x = width + f.size;

        ctx.globalAlpha = f.opacity;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.angle);
        ctx.drawImage(sprites[f.sprite], -f.size / 2, -f.size / 2, f.size, f.size);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    const onResize = () => {
      resize();
      const need = target();
      while (flakes.length < need) flakes.push(spawn(true));
      flakes.length = Math.min(flakes.length, need);
    };
    // Во вкладке в фоне не тратим батарею.
    const onVisibility = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(render);
      }
    };
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-10" />;
}
