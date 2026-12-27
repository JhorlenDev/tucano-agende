"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/**
 * Linha com rolagem horizontal que indica quando há mais itens:
 * esmaece a borda e mostra uma seta do lado em que o conteúdo continua.
 */
export function ScrollRow({ children, className, label, role = "group" }: { children: React.ReactNode; className?: string; label?: string; role?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft < max - 4 });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    Array.from(el.children).forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  }, [update, children]);

  const scrollBy = (dir: 1 | -1) => {
    const el = ref.current;
    if (el) el.scrollBy({ left: dir * el.clientWidth * 0.7, behavior: "smooth" });
  };

  const fade = "28px";
  const mask = `linear-gradient(to right, ${edges.left ? `transparent, black ${fade}` : "black, black"}, ${edges.right ? `black calc(100% - ${fade}), transparent` : "black, black"})`;

  return (
    <div className="relative min-w-0">
      <div ref={ref} onScroll={update} role={role} aria-label={label}
        style={{ maskImage: mask, WebkitMaskImage: mask }}
        className={cn("flex overflow-x-auto scrollbar-none", className)}>
        {children}
      </div>
      {(["left", "right"] as const).map((side) => (
        <button key={side} type="button" tabIndex={-1} aria-hidden onClick={() => scrollBy(side === "left" ? -1 : 1)}
          className={cn(
            "absolute top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-card text-foreground shadow-md ring-1 ring-foreground/10 transition-opacity duration-200",
            side === "left" ? "left-2" : "right-2",
            edges[side] ? "opacity-100" : "pointer-events-none opacity-0",
          )}>
          {side === "left" ? <ChevronLeft className="size-4" /> : <ChevronRight className="size-4" />}
        </button>
      ))}
    </div>
  );
}
