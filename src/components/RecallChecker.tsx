"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { Camera, CarFront, LoaderCircle, Search, ShieldAlert, ShieldCheck, Info } from "lucide-react";
import type { PublicAutofillClientConfiguration } from "./public-autofill-types";

type ScannerElement = HTMLElement & { open?: () => Promise<void> };

interface RecallMatchView {
  level: number;
  confidence: string;
  reason: string;
  campaign: { id: string; brand?: string; model: string; defect?: string; risk?: string; remedy?: string; announcementDate?: string };
}

interface RecallResultView {
  status: "confirmed" | "possible" | "no_match_in_base" | "insufficient_input";
  confidence: string;
  matches: RecallMatchView[];
  coverage: { source: string; baseVersion: string; importedAt: string | null; vehicleCampaigns: number; scopeNote: string };
  disclaimer: string;
}

const STATUS_COPY: Record<RecallResultView["status"], { title: string; tone: string }> = {
  confirmed: { title: "Campanha compatível encontrada nesta base", tone: "border-destructive/60 bg-destructive/10 text-destructive" },
  possible: { title: "Possível campanha para este modelo — confirme na montadora", tone: "border-amber-500/60 bg-amber-500/10 text-amber-700 dark:text-amber-400" },
  no_match_in_base: { title: "Nenhuma campanha desta base casou com os dados informados", tone: "border-border bg-card text-foreground" },
  insufficient_input: { title: "Dados insuficientes para consultar", tone: "border-border bg-card text-foreground" },
};

export function RecallChecker({ autofillConfiguration }: { autofillConfiguration: PublicAutofillClientConfiguration | null }) {
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [vin, setVin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [scanNotice, setScanNotice] = useState("");
  const [showManual, setShowManual] = useState(false);
  const [result, setResult] = useState<RecallResultView | null>(null);
  const [scannerReady, setScannerReady] = useState(false);
  const scannerRef = useRef<ScannerElement | null>(null);
  const scannerHostRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const host = scannerHostRef.current;
    if (!autofillConfiguration || !host) return;
    const scanner = document.createElement("consulta-autofill") as ScannerElement;
    scanner.setAttribute("project-id", autofillConfiguration.projectId);
    scanner.setAttribute("endpoint", autofillConfiguration.endpoint);
    scanner.setAttribute("metrics-endpoint", autofillConfiguration.metricsEndpoint);
    scanner.setAttribute("document-type", "crlv-e");
    scanner.setAttribute("target-form", "#recall-form");
    scanner.setAttribute("label", "Abrir câmera");
    scannerRef.current = scanner;
    const onReady = () => {
      const trigger = scanner.shadowRoot?.querySelector<HTMLButtonElement>(".trigger");
      if (trigger) trigger.style.display = "none";
      setScannerReady(Boolean(window.customElements.get("consulta-autofill")));
    };
    const onError = (event: Event) => {
      const detail = (event as CustomEvent<unknown>).detail;
      setError(detail && typeof detail === "object" && "message" in detail && typeof detail.message === "string" ? detail.message.slice(0, 280) : "Não foi possível concluir a leitura do CRLV-e.");
    };
    const onFilled = (event: Event) => {
      const fields = (event as CustomEvent<{ fields: Record<string, unknown> }>).detail?.fields;
      if (!fields || typeof fields !== "object") return;
      const pick = (...keys: string[]) => {
        for (const key of keys) {
          const value = fields[key];
          if (typeof value === "string" && value.trim()) return value.trim();
        }
        return "";
      };
      const marcaModelo = pick("marca_modelo", "marca_modelo_versao", "marcaModelo");
      if (marcaModelo) {
        // Formatos vistos no CRLV-e: "MARCA/MODELO" (ex.: SCANIA/G 380 A4X2),
        // "MARCA - MODELO" e "MARCA  MODELO" (espaço duplo).
        const slash = marcaModelo.indexOf("/");
        const parts = marcaModelo.split(/\s{2,}| - /);
        if (slash > 0) {
          setBrand(marcaModelo.slice(0, slash).trim());
          setModel(marcaModelo.slice(slash + 1).trim().replace(/\s*\/\s*/g, " "));
        } else if (parts.length > 1) { setBrand(parts[0]); setModel(parts.slice(1).join(" - ")); }
        else setModel(marcaModelo);
      }
      const chassi = pick("chassi", "vin", "numero_chassi");
      if (chassi) setVin(chassi.replace(/[^A-Za-z0-9]/g, "").toUpperCase());
      const ano = pick("ano_fabricacao", "ano_fabricacao_modelo", "ano");
      if (ano) setYear(ano.replace(/\D/g, "").slice(0, 4));
      setError("");
      setScanNotice("");
      setShowManual(true);
    };
    scanner.addEventListener("consulta:ready", onReady);
    scanner.addEventListener("consulta:error", onError);
    scanner.addEventListener("consulta:filled", onFilled);
    host.replaceChildren(scanner);
    if (window.customElements.get("consulta-autofill")) onReady();
    return () => {
      scanner.removeEventListener("consulta:ready", onReady);
      scanner.removeEventListener("consulta:error", onError);
      scanner.removeEventListener("consulta:filled", onFilled);
      scanner.remove();
      host.replaceChildren();
    };
  }, [autofillConfiguration]);

  function openScanner() {
    if (!autofillConfiguration) {
      setScanNotice("O scanner público com câmera está sendo preparado neste ambiente. Em produção, ele abre aqui mesmo — igual ao Consulta Autofill — e preenche marca/modelo e ano automaticamente. Por enquanto, digite os dados do veículo abaixo.");
      return;
    }
    if (!scannerReady) {
      setScanNotice("Preparando o scanner oficial… aguarde um instante e toque novamente.");
      return;
    }
    setScanNotice("");
    scannerRef.current?.setAttribute("target-form", "#recall-form");
    void scannerRef.current?.open?.();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const params = new URLSearchParams();
      if (vin) params.set("vin", vin);
      if (brand) params.set("brand", brand);
      if (model) params.set("model", model);
      if (year) params.set("year", year);
      const res = await fetch(`/api/v1/recall/check?${params.toString()}`, { headers: { Accept: "application/json" } });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.success) {
        setError(typeof body?.error === "string" ? body.error : "Não foi possível consultar agora. Tente novamente em instantes.");
        return;
      }
      setResult(body.data as RecallResultView);
    } catch {
      setError("Não foi possível consultar agora. Verifique sua conexão e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  const status = result ? STATUS_COPY[result.status] : null;
  const inputClass = "w-full rounded-lg border border-border bg-background px-3 py-2.5 text-[16px] leading-snug text-foreground placeholder:text-muted-foreground focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20 sm:text-xs sm:py-2";

  return (
    <div>
      {autofillConfiguration ? (
        <>
          <Script src={autofillConfiguration.componentUrl} integrity={autofillConfiguration.componentIntegrity} crossOrigin="anonymous" strategy="afterInteractive" type="module" onReady={() => setScannerReady(Boolean(window.customElements.get("consulta-autofill")))} />
          <span ref={scannerHostRef} className="absolute -left-[10000px] top-0 h-px w-px overflow-visible" aria-hidden="true" />
        </>
      ) : null}

      {/* Card no mesmo padrão visual do hero do Consulta Autofill */}
      <div className="rounded-[28px] border border-border bg-card shadow-[0_1px_2px_rgba(12,18,34,0.06),0_12px_32px_rgba(12,18,34,0.10)]">
        <form id="recall-form" onSubmit={submit} className="px-5 py-6 sm:px-8 sm:py-7">
          <div className="text-center">
            <p className="text-xl font-semibold tracking-tight text-foreground">Verifique pelo CRLV-e</p>
            <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-muted-foreground">Leia o QR oficial do documento — ou digite os dados do veículo</p>
          </div>

          {/* Barra única estilo Google: chassi (VIN) | câmera | consultar */}
          <div className="mt-6">
            <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-1.5 min-[480px]:rounded-full min-[480px]:border min-[480px]:border-border min-[480px]:bg-background min-[480px]:p-1.5 min-[480px]:shadow-sm min-[480px]:focus-within:border-foreground/40 min-[480px]:focus-within:shadow-md">
              <div className="flex min-w-0 flex-1 items-center gap-1.5 rounded-full border border-border bg-background px-1.5 py-1 shadow-sm focus-within:border-foreground/40 min-[480px]:rounded-none min-[480px]:border-0 min-[480px]:bg-transparent min-[480px]:py-0 min-[480px]:shadow-none">
                <Search className="ml-2.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <label htmlFor="recall-vin" className="sr-only">Chassi (VIN)</label>
                <input
                  id="recall-vin"
                  name="chassi"
                  autoComplete="off"
                  className="min-w-0 flex-1 bg-transparent px-1 py-2 text-[16px] uppercase leading-snug tracking-wide text-foreground outline-none placeholder:normal-case placeholder:text-muted-foreground"
                  placeholder="Chassi (VIN)"
                  value={vin}
                  onChange={(e) => setVin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 17))}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openScanner}
                  aria-label="Abrir câmera para ler o QR do CRLV-e"
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-accent/10 px-3 text-xs font-extrabold text-accent transition-colors hover:bg-accent/20 min-[480px]:flex-none sm:px-4"
                >
                  {autofillConfiguration && !scannerReady ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera className="h-4 w-4" aria-hidden="true" />}
                  Câmera
                </button>
                <span aria-hidden="true" className="hidden h-6 w-px shrink-0 bg-border min-[480px]:block" />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-foreground px-4 text-xs font-semibold text-background transition-colors hover:bg-foreground/85 disabled:opacity-60 min-[480px]:flex-none sm:px-5 sm:text-sm"
                >
                  {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  Consultar
                </button>
              </div>
            </div>
            <p className="mx-auto mt-3 flex max-w-sm items-center justify-center gap-1.5 text-center text-xs leading-relaxed text-muted-foreground"><CarFront className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" /> Use a câmera para ler o QR oficial e preencher marca/modelo e ano automaticamente.</p>
          </div>
          {scanNotice ? <p className="mt-3 rounded-lg border border-border bg-background px-3 py-2 text-[11px] leading-relaxed text-muted-foreground" role="status">{scanNotice}</p> : null}

          <button
            type="button"
            aria-expanded={showManual}
            onClick={() => setShowManual((v) => !v)}
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full border border-border bg-background px-4 text-sm font-semibold text-foreground transition-colors hover:border-accent hover:text-accent"
          >
            Sem o CRLV-e agora? Digite os dados do veículo <span aria-hidden="true" className={`transition-transform ${showManual ? "rotate-180" : ""}`}>▾</span>
          </button>
          {showManual ? (
          <div className="mt-4 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
            <label className="col-span-2">
              <span className="mb-1 block text-[10px] font-bold text-foreground">Modelo do veículo</span>
              <input id="recall-model" name="modelo" className={inputClass} placeholder="Ex.: Gol, Onix, Hilux…" value={model} onChange={(e) => setModel(e.target.value)} />
            </label>
            <label>
              <span className="mb-1 block text-[10px] font-bold text-foreground">Marca</span>
              <input id="recall-brand" name="marca" className={inputClass} placeholder="Ex.: Volkswagen" value={brand} onChange={(e) => setBrand(e.target.value)} />
            </label>
            <label>
              <span className="mb-1 block text-[10px] font-bold text-foreground">Ano de fabricação</span>
              <input id="recall-year" name="ano" inputMode="numeric" className={inputClass} placeholder="Ex.: 2021" value={year} onChange={(e) => setYear(e.target.value.replace(/[^\d]/g, "").slice(0, 4))} />
            </label>
          </div>

          ) : null}

          {showManual ? (
            <button type="submit" disabled={loading} className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-foreground px-6 py-3 text-base font-semibold text-background shadow transition-colors hover:bg-foreground/85 disabled:opacity-60">
              {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
              Consultar recall
            </button>
          ) : null}
        </form>
      </div>

      {error ? <p role="alert" className="mt-4 rounded-xl border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">{error}</p> : null}

      {result && status ? (
        <section aria-live="polite" className={`mt-4 rounded-2xl border p-5 sm:p-6 ${status.tone}`}>
          <h2 className="flex items-center gap-2 text-base font-extrabold sm:text-lg">
            {result.status === "confirmed" ? <ShieldAlert className="h-5 w-5 shrink-0" aria-hidden="true" /> : result.status === "possible" ? <Info className="h-5 w-5 shrink-0" aria-hidden="true" /> : <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />}
            {status.title}
          </h2>
          {result.status === "no_match_in_base" ? (
            <p className="mt-2 text-sm leading-relaxed">
              Isso <strong>não</strong> significa “sem recall”: significa apenas que nenhuma campanha da base importada casou com modelo/ano/chassi informados. Para qualquer veículo, confirme sempre o chassi na montadora ou no serviço oficial do governo.
            </p>
          ) : null}
          {result.matches.length > 0 ? (
            <ul className="mt-4 space-y-3">
              {result.matches.map((match) => (
                <li key={match.campaign.id} className="rounded-xl border border-border/70 bg-background/60 p-4 text-foreground">
                  <p className="text-sm font-bold">
                    {[match.campaign.brand, match.campaign.model].filter(Boolean).join(" ")}
                    <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-bold text-accent">nível {match.level} · confiança {match.confidence}</span>
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">{match.reason}</p>
                  {match.campaign.defect ? <p className="mt-2 text-sm"><strong>Defeito:</strong> {match.campaign.defect}</p> : null}
                  {match.campaign.remedy ? <p className="mt-1 text-sm"><strong>Como resolver:</strong> {match.campaign.remedy}</p> : null}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="mt-4 text-xs leading-relaxed opacity-80">
            Fonte: {result.coverage.source} · base {result.coverage.baseVersion}{result.coverage.importedAt ? ` (importada em ${result.coverage.importedAt.slice(0, 10)})` : " (ainda não importada neste ambiente)"} · {result.coverage.vehicleCampaigns} campanhas de veículos. {result.coverage.scopeNote}
          </p>
          <p className="mt-2 text-xs leading-relaxed opacity-80">{result.disclaimer}</p>
        </section>
      ) : null}
    </div>
  );
}
