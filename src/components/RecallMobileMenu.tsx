"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export interface RecallMobileMenuLink {
  href: string;
  label: string;
  external?: boolean;
}

/**
 * Botão "Consultar" do header mobile: expande as opções de navegação e
 * fecha ao clicar fora, apertar Esc ou escolher uma opção.
 */
export function RecallMobileMenu({ links }: { links: RecallMobileMenuLink[] }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative md:hidden">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-10 items-center gap-1 rounded-full bg-accent px-4 text-xs font-extrabold text-accent-foreground"
      >
        Consultar <span aria-hidden="true" className={`transition-transform ${open ? "rotate-180" : ""}`}>▾</span>
      </button>
      {open ? (
        <nav aria-label="Consultas e navegação" className="absolute right-0 top-[calc(100%+8px)] z-50 w-52 rounded-xl border border-border bg-card p-2 shadow-xl">
          {links.map((link) =>
            link.external ? (
              <a key={link.label} href={link.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary">{link.label}</a>
            ) : (
              <Link key={link.label} href={link.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary">{link.label}</Link>
            ),
          )}
        </nav>
      ) : null}
    </div>
  );
}
