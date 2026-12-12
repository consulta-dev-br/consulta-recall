import Link from "next/link";
import type { ReactNode } from "react";

/** Casca mínima das páginas do recall.consulta.dev.br (independente, igual ao Autofill). */
export function RecallSiteShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border/60">
        <div className="container mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-extrabold tracking-tight text-foreground">
            <img src="/icons/icon-512.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-lg" />
            <span>recall<span className="text-accent">.consulta.dev.br</span></span>
          </Link>
          <details className="group relative md:hidden">
            <summary className="inline-flex min-h-10 cursor-pointer list-none items-center gap-1 rounded-full bg-accent px-4 text-xs font-extrabold text-accent-foreground [&::-webkit-details-marker]:hidden">
              Consultar <span aria-hidden="true" className="transition-transform group-open:rotate-180">▾</span>
            </summary>
            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-52 rounded-xl border border-border bg-card p-2 shadow-xl">
              <Link href="/" className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary">Consultar veículo</Link>
              <Link href="/marcas" className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary">Marcas</Link>
              <Link href="/modelos" className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary">Modelos</Link>
              <Link href="/#api-docs" className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary">API</Link>
              <a href="https://consulta.dev.br" className="block rounded-lg px-3 py-2.5 text-sm font-semibold text-foreground hover:bg-secondary">consulta.dev.br</a>
            </div>
          </details>
          <nav className="hidden items-center gap-6 text-xs font-semibold text-muted-foreground md:flex" aria-label="Produto">
            <Link href="/" className="hover:text-foreground">Consultar</Link>
            <Link href="/marcas" className="hover:text-foreground">Marcas</Link>
            <Link href="/modelos" className="hover:text-foreground">Modelos</Link>
            <Link href="/#api-docs" className="hover:text-foreground">API</Link>
          </nav>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-border bg-card/50">
        <div className="container mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p><strong className="text-foreground">recall.consulta.dev.br</strong> · API Nacional de Recall de Veículos, gratuita, sobre a base pública do Procon-SP.</p>
          <div className="flex items-center gap-4">
            <Link href="/api/v1/recall/stats" className="font-bold text-foreground hover:text-accent">Stats da base</Link>
            <a href="https://consulta.dev.br" className="font-bold text-foreground hover:text-accent">consulta.dev.br</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
