import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Camera, Database, FileJson2, ScanLine, ShieldAlert } from "lucide-react";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { RecallChecker } from "@/components/RecallChecker";
import { RecallMobileMenu } from "@/components/RecallMobileMenu";
import { headers } from "next/headers";
import { getPublicAutofillConfigurationForHost, publicAutofillPublicConfiguration } from "@/lib/public-autofill";
import { proconIdFromCampaignId } from "@/lib/recall-procon";
import { fetchLatestProconCampaigns } from "@/lib/recall-procon-live";
import { recallDataset, recallStats } from "@/lib/recall";
import { createPageMetadata, serializeJsonLd } from "@/lib/seo";

export const RECALL_PUBLIC_URL = "https://recall.consulta.dev.br";

const baseMetadata = createPageMetadata({
  title: "API Nacional de Recall de Veículos — grátis, baseada no Procon-SP",
  description: "Consulte campanhas de recall de veículos de todo o Brasil por modelo, ano ou chassi — ou lendo o QR do CRLV-e. API construída sobre o Sistema de Acompanhamento de Recall do Procon-SP (dados desde 2002): grátis, sem chave, com fonte, data da base e nível de confiança sempre declarados.",
  pathname: "/recall",
});

export const metadata: Metadata = {
  ...baseMetadata,
  alternates: { canonical: `${RECALL_PUBLIC_URL}/` },
  openGraph: {
    ...(baseMetadata.openGraph ?? {}),
    url: `${RECALL_PUBLIC_URL}/`,
    siteName: "recall.consulta.dev.br",
  },
};

export const dynamic = "force-dynamic";

function CodeBlock({ id, title, code }: { id: string; title: string; code: string }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-background text-left shadow-sm">
      <div className="flex items-center justify-between border-b border-border bg-card px-4 py-2">
        <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{title}</span>
        <CopyCodeButton targetId={id} />
      </div>
      <pre id={id} className="overflow-x-auto p-4 text-[11px] leading-relaxed text-foreground sm:text-[13px]">{code}</pre>
    </div>
  );
}

const EXAMPLE_GET = `curl "https://recall.consulta.dev.br/api/v1/recall/check?model=Hilux&year=2019"`;

const EXAMPLE_POST = `curl -X POST "https://recall.consulta.dev.br/api/v1/recall/check" \\
  -H "Content-Type: application/json" \\
  -d '{"brand": "Toyota", "model": "Hilux", "modelYear": 2019, "vin": "8AJDY22GFF7007651"}'`;

const EXAMPLE_RESPONSE = `{
  "success": true,
  "data": {
    "status": "confirmed",          // confirmed | possible | no_match_in_base
    "confidence": "high",           // high | medium | low | none
    "matches": [
      {
        "level": 1,                 // 1 chassi · 2 modelo+ano · 3 modelo
        "confidence": "high",
        "reason": "Chassi ... dentro do padrão declarado no texto completo da campanha (Procon-SP)",
        "campaign": { "id": "procon-1543-1", "brand": "TOYOTA", "model": "PICAPE HILUX" }
      }
    ],
    "coverage": {
      "source": "Fundação Procon-SP — Sistema de Acompanhamento de Recall ...",
      "baseVersion": "2026-12-12",
      "vehicleCampaigns": 1499,
      "scopeNote": "Base importada em ... com 1499 campanhas de veículos (de 2317 no total na fonte)."
    },
    "disclaimer": "Ausência de casamento nesta base não significa ausência de recall ..."
  }
}`;

const EXAMPLE_MCP = `// MCP público (Streamable HTTP, sem chave) — para clientes MCP/LLM:
{
  "mcpServers": {
    "consulta-recall": { "url": "https://recall.consulta.dev.br/mcp" }
  }
}
// Tools: check_recall {vin?, brand?, model?, modelYear?}
//        recall_stats {} | list_brands {limit?} | list_campaigns {brand?, model?, limit?, offset?}`;

const EXAMPLE_WIDGET = `// Widget mínimo: chame a API do seu backend ou direto do navegador (CORS aberto)
const res = await fetch(
  "https://recall.consulta.dev.br/api/v1/recall/check?brand=" +
  encodeURIComponent(brand) + "&model=" + encodeURIComponent(model)
);
const { data } = await res.json();

if (data.status === "confirmed")      showBadge("Recall encontrado — ver campanha");
else if (data.status === "possible")  showBadge("Possível campanha — confirme na montadora");
else                                  showBadge("Nenhuma campanha desta base casou"); // nunca "sem recall"`;

export default async function RecallPage() {
  let autofillConfiguration = null;
  try {
    const runtime = getPublicAutofillConfigurationForHost((await headers()).get("host"));
    autofillConfiguration = runtime ? publicAutofillPublicConfiguration(runtime) : null;
  } catch {
    autofillConfiguration = null;
  }
  const stats = recallStats();

  // Últimas campanhas publicadas pelo Procon-SP (popup_recall_ultimas_dez.php),
  // filtradas para as campanhas de veículos presentes na base importada.
  const vehicleIds = new Set(recallDataset.campaigns.map((c) => proconIdFromCampaignId(c.id)).filter((id): id is number => id !== null));
  const latestCampaigns = (await fetchLatestProconCampaigns()).filter((c) => vehicleIds.has(c.proconId));

  const webApiJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebAPI",
    name: "API Nacional de Recall de Veículos",
    url: `${RECALL_PUBLIC_URL}/api/v1/recall/check`,
    documentation: `${RECALL_PUBLIC_URL}/`,
    provider: { "@id": "https://consulta.dev.br/#organization" },
  };

  return (
    <div className="flex flex-col">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(webApiJsonLd) }} />

      {/* Header próprio do produto (landing independente, igual à do Autofill) */}
      <header className="border-b border-border/60">
        <div className="container mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <span className="inline-flex items-center gap-1.5 text-sm font-extrabold tracking-tight text-foreground">
            <img src="/icons/icon-512.png" alt="" width={32} height={32} className="h-8 w-8 shrink-0 rounded-lg" />
            <span>recall<span className="text-accent">.consulta.dev.br</span></span>
          </span>
          <RecallMobileMenu links={[
            { href: "#recall-form", label: "Consultar veículo" },
            { href: "#como-funciona", label: "Como funciona" },
            { href: "/marcas", label: "Marcas" },
            { href: "/modelos", label: "Modelos" },
            { href: "#api-docs", label: "API" },
            { href: "#mcp", label: "MCP público" },
            { href: "https://consulta.dev.br", label: "consulta.dev.br", external: true },
          ]} />
          <nav className="hidden items-center gap-6 text-xs font-semibold text-muted-foreground md:flex" aria-label="Produto">
            <a href="#recall-form" className="hover:text-foreground">Consultar</a>
            <a href="#como-funciona" className="hover:text-foreground">Como funciona</a>
            <Link href="/marcas" className="hover:text-foreground">Marcas</Link>
            <Link href="/modelos" className="hover:text-foreground">Modelos</Link>
            <a href="#api-docs" className="hover:text-foreground">API</a>
            <a href="#mcp" className="hover:text-foreground">MCP</a>
            <a href="https://consulta.dev.br" className="hover:text-foreground">consulta.dev.br</a>
          </nav>
        </div>
      </header>

      {/* Hero no padrão das landings Consulta (Autofill): copy + leitor de CRLV-e */}
      <section className="container mx-auto flex max-w-6xl flex-col gap-8 px-4 pb-14 pt-8 sm:px-8 sm:pt-12 lg:grid lg:grid-cols-[1fr_1.15fr] lg:items-start lg:gap-10">
        <div className="space-y-4 lg:col-start-1">
          <span className="inline-flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 text-xs font-bold text-accent">
            <Database className="h-3.5 w-3.5" aria-hidden="true" /> Grátis · recall.consulta.dev.br
          </span>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-5xl">
            API Nacional de Recall de Veículos
          </h1>
          <p className="text-lg font-semibold text-foreground sm:text-xl">Seu veículo tem recall aberto?</p>
        </div>
        {/* No mobile o scan/busca vem antes do texto corrido; no desktop fica à direita */}
        <div className="lg:col-start-2 lg:row-start-1 lg:row-end-3">
          <RecallChecker autofillConfiguration={autofillConfiguration} />
        </div>
        <div className="space-y-5 lg:col-start-1">
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Transformamos o Sistema de Acompanhamento de Recall do <strong className="text-foreground">Procon-SP</strong> — campanhas de veículos
            de todo o Brasil desde 2002 — numa API aberta. Consulte por modelo, ano ou chassi, ou leia o QR do CRLV-e com o
            Consulta Autofill e veja marca, modelo e ano preenchidos na hora.
          </p>
          <ul className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <li className="flex gap-2.5">
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span><strong className="text-foreground">Leitura de CRLV-e:</strong> o mesmo leitor do Consulta Autofill, com a chave sempre no servidor.</span>
            </li>
            <li className="flex gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span><strong className="text-foreground">Honesto por desenho:</strong> fonte, data da base e nível de confiança em toda resposta — nunca afirmamos “sem recall”.</span>
            </li>
            <li className="flex gap-2.5">
              <FileJson2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span><strong className="text-foreground">API aberta:</strong> sem chave, CORS liberado para widgets, limite por IP (plano Pro eleva o teto).</span>
            </li>
          </ul>
          <p className="text-sm text-muted-foreground">
            Base atual: <strong className="text-foreground">{stats.importedAt ? `${stats.vehicleCampaigns} campanhas de veículos` : "ainda não importada neste ambiente"}</strong>
            {stats.importedAt ? ` · versão ${stats.baseVersion}` : ""} · fonte:{" "}
            <a className="font-semibold text-accent underline" href={stats.sourceUrl} target="_blank" rel="noreferrer">Sistema de Acompanhamento de Recall do Procon-SP</a>.
          </p>
        </div>
      </section>

      {latestCampaigns.length > 0 ? (
        <section className="border-y border-border/50 bg-card/30 py-12 sm:py-14" aria-labelledby="ultimas-campanhas">
          <div className="container mx-auto max-w-4xl px-4 sm:px-8">
            <h2 id="ultimas-campanhas" className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              Últimas campanhas de veículos
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Publicadas pelo Sistema de Acompanhamento de Recall do Procon-SP (popup de últimas dez campanhas), filtradas para veículos.
            </p>
            <ul className="mt-6 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-background">
              {latestCampaigns.map((campaign) => (
                <li key={campaign.proconId} className="flex flex-col gap-1.5 px-4 py-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1 sm:px-5">
                  <span className="order-1 min-w-0 flex-1 text-[15px] font-semibold leading-snug text-foreground sm:order-2 sm:truncate sm:text-sm" title={campaign.legalName}>{campaign.legalName}</span>
                  <span className="order-2 flex flex-wrap items-center gap-x-2 gap-y-1 sm:contents">
                    <time className="shrink-0 rounded-full bg-accent/10 px-2.5 py-0.5 text-xs font-bold text-accent sm:order-1">{campaign.date}</time>
                    <span className="text-xs text-muted-foreground sm:order-3">campanha nº {campaign.proconId} no Procon-SP</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
              Campanhas de outros produtos que estejam entre as dez últimas do Procon-SP não aparecem aqui: esta API cobre somente veículos.{" "}
              <a className="font-semibold text-accent underline" href="#recall-form">Consultar meu veículo</a>
            </p>
          </div>
        </section>
      ) : null}

      <section className="border-b border-border/50 bg-card/30 py-14 sm:py-16" aria-labelledby="como-funciona">
        <div className="container mx-auto grid max-w-6xl gap-10 px-4 sm:px-8 lg:grid-cols-[1fr_1.25fr] lg:items-center">
          <div className="space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 text-xs font-bold text-accent">
              <ScanLine className="h-3.5 w-3.5" aria-hidden="true" /> Três níveis de confiança
            </span>
            <h2 id="como-funciona" className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Conservador de propósito: recall é item de segurança.
            </h2>
            <p className="text-base leading-relaxed text-muted-foreground">
              Chassi dentro do padrão declarado na campanha é confirmação forte. Modelo + ano compatíveis indicam provável campanha.
              Só o modelo coincidir é apenas um sinal para confirmar na montadora. Fora isso, dizemos “nenhuma campanha desta base casou” — nunca “este veículo não tem recall”.
            </p>
          </div>
          <ol className="grid gap-2.5 md:grid-cols-3 md:gap-4" aria-label="Níveis de confiança">
            {[
              ["1", "Chassi exato", "O chassi informado está dentro da faixa/padrão afetado declarado na campanha (texto completo do Procon-SP)."],
              ["2", "Modelo + ano", "Modelo e ano de fabricação compatíveis com a campanha."],
              ["3", "Modelo apenas", "Só o modelo coincide: confirme o chassi na montadora."],
            ].map(([number, title, text]) => (
              <li key={number} className="rounded-xl border border-border bg-background p-3 shadow-sm md:rounded-2xl md:p-5">
                <div className="flex items-start gap-3 md:block">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-sm font-extrabold text-accent-foreground md:mb-5 md:h-9 md:w-9 md:rounded-xl">{number}</span>
                  <div>
                    <h3 className="text-sm font-bold text-foreground">{title}</h3>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{text}</p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* API: descrição completa com exemplos */}
      <section className="py-14 sm:py-20" aria-labelledby="api-docs">
        <div className="container mx-auto max-w-4xl px-4 sm:px-8">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-accent">API aberta e gratuita</span>
            <h2 id="api-docs" className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Uma chamada e você sabe em que nível confiar.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground">
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">GET /api/v1/recall/check</code> e{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">POST /api/v1/recall/check</code> em{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">recall.consulta.dev.br</code> — sem chave, parâmetros{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">vin</code>/<code className="rounded bg-secondary px-1.5 py-0.5 text-sm">chassi</code>,{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">brand</code>/<code className="rounded bg-secondary px-1.5 py-0.5 text-sm">marca</code>,{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">model</code>/<code className="rounded bg-secondary px-1.5 py-0.5 text-sm">modelo</code>,{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">year</code>/<code className="rounded bg-secondary px-1.5 py-0.5 text-sm">ano</code>.
              Limite de 60/min por IP (chave Pro eleva para 600/min). Estatísticas públicas em{" "}
              <code className="rounded bg-secondary px-1.5 py-0.5 text-sm">GET /api/v1/recall/stats</code>.
            </p>
          </div>

          <div id="mcp" className="mt-10 rounded-2xl border border-accent/30 bg-accent/5 p-5 text-left sm:p-6">
            <h3 className="text-lg font-extrabold text-foreground">MCP público do recall</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Clientes MCP/LLM podem consultar o recall direto em{" "}
              <code className="rounded bg-background px-1.5 py-0.5 text-xs">https://recall.consulta.dev.br/mcp</code>{" "}
              (Streamable HTTP, sem chave). Tools: <strong className="text-foreground">check_recall</strong> (chassi/marca/modelo/ano),{" "}
              <strong className="text-foreground">recall_stats</strong>, <strong className="text-foreground">list_brands</strong> e{" "}
              <strong className="text-foreground">list_campaigns</strong> — sempre com fonte, versão da base e nível de confiança.
            </p>
          </div>

          <div className="mt-10 grid gap-5">
            <CodeBlock id="recall-example-get" title="Consulta rápida (GET)" code={EXAMPLE_GET} />
            <CodeBlock id="recall-example-post" title="Com chassi (POST)" code={EXAMPLE_POST} />
            <CodeBlock id="recall-example-response" title="Resposta (resumo)" code={EXAMPLE_RESPONSE} />
            <CodeBlock id="recall-example-widget" title="Widget no seu sistema" code={EXAMPLE_WIDGET} />
            <CodeBlock id="recall-example-mcp" title="MCP público" code={EXAMPLE_MCP} />
          </div>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link href={`${RECALL_PUBLIC_URL}/api/v1/recall/stats`} className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-bold text-accent-foreground shadow transition-colors hover:bg-accent/90">
              <FileJson2 className="h-4 w-4" aria-hidden="true" /> Ver stats da base <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link href="/solucoes/gestao-de-frotas-com-crlv" className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-3 text-sm font-bold text-foreground transition-colors hover:bg-secondary">
              Leitura de CRLV-e para frotas
            </Link>
            <Link href="/autofill" className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-3 text-sm font-bold text-foreground transition-colors hover:bg-secondary">
              Conhecer o Consulta Autofill
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-card/50">
        <div className="container mx-auto flex max-w-7xl flex-col gap-3 px-4 py-7 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p><strong className="text-foreground">recall.consulta.dev.br</strong> · API Nacional de Recall de Veículos, gratuita, sobre a base pública do Procon-SP.</p>
          <div className="flex items-center gap-4">
            <Link href="/api/v1/recall/stats" className="font-bold text-foreground hover:text-accent">Stats da base</Link>
            <Link href="/api/v1/recall/sources" className="font-bold text-foreground hover:text-accent">Fontes</Link>
            <a href="https://consulta.dev.br" className="font-bold text-foreground hover:text-accent">consulta.dev.br</a>
            <a href="https://consulta.dev.br/privacidade" className="font-bold text-foreground hover:text-accent">Privacidade</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
