import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileJson2 } from "lucide-react";
import { CopyCodeButton } from "@/components/CopyCodeButton";
import { RecallSiteShell } from "@/components/RecallSiteShell";
import { createPageMetadata, serializeJsonLd } from "@/lib/seo";
import { breadcrumbJsonLd, RECALL_PUBLIC_URL, webSiteJsonLd } from "@/lib/recall-seo";
import { recallStats } from "@/lib/recall";

export const dynamic = "force-dynamic";

const base = createPageMetadata({
  title: "API e MCP de Recall de Veículos — documentação",
  description: "Documentação da API pública e gratuita de recall de veículos (base Procon-SP): endpoints, exemplos curl/widget, formato de resposta com níveis de confiança e servidor MCP público em /mcp.",
  pathname: "/recall/api-docs",
});

export const metadata: Metadata = {
  ...base,
  alternates: { canonical: `${RECALL_PUBLIC_URL}/developers` },
  openGraph: { ...(base.openGraph ?? {}), url: `${RECALL_PUBLIC_URL}/developers` },
};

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

const EXAMPLE_WIDGET = `// Widget mínimo: chame a API do seu backend ou direto do navegador (CORS aberto)
const res = await fetch(
  "https://recall.consulta.dev.br/api/v1/recall/check?brand=" +
  encodeURIComponent(brand) + "&model=" + encodeURIComponent(model)
);
const { data } = await res.json();

if (data.status === "confirmed")      showBadge("Recall encontrado — ver campanha");
else if (data.status === "possible")  showBadge("Possível campanha — confirme na montadora");
else                                  showBadge("Nenhuma campanha desta base casou"); // nunca "sem recall"`;

const EXAMPLE_MCP = `// MCP público (Streamable HTTP, sem chave) — para clientes MCP/LLM:
{
  "mcpServers": {
    "consulta-recall": { "url": "https://recall.consulta.dev.br/mcp" }
  }
}
// Tools: check_recall {vin?, brand?, model?, modelYear?}
//        recall_stats {} | list_brands {limit?} | list_campaigns {brand?, model?, limit?, offset?}`;

export default function ApiDocsPage() {
  const stats = recallStats();
  return (
    <RecallSiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(webSiteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd([
        { name: "API Nacional de Recall de Veículos", url: `${RECALL_PUBLIC_URL}/` },
        { name: "Documentação para desenvolvedores", url: `${RECALL_PUBLIC_URL}/developers` },
      ])) }} />
      <section className="container mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14">
        <nav aria-label="Trilha" className="text-xs font-semibold text-muted-foreground">
          <Link href="/" className="hover:text-accent">API Nacional de Recall</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page" className="text-foreground">Desenvolvedores</span>
        </nav>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">API e MCP de Recall</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          API REST aberta e gratuita sobre a base pública do Procon-SP ({stats.vehicleCampaigns} campanhas de veículos, base {stats.baseVersion}),
          mais servidor <strong className="text-foreground">MCP público</strong>. Sem chave; CORS liberado para widgets. Toda resposta traz fonte, versão da base, nível de confiança
          e o aviso de escopo — ausência de casamento nunca significa ausência de recall.
        </p>

        <h2 className="mt-10 text-xl font-extrabold text-foreground">Endpoints</h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground">
          <li><code className="rounded bg-secondary px-1.5 py-0.5 text-xs">GET /api/v1/recall/check</code> — parâmetros <code className="rounded bg-secondary px-1">vin|chassi</code>, <code className="rounded bg-secondary px-1">brand|marca</code>, <code className="rounded bg-secondary px-1">model|modelo</code>, <code className="rounded bg-secondary px-1">year|ano</code>.</li>
          <li><code className="rounded bg-secondary px-1.5 py-0.5 text-xs">POST /api/v1/recall/check</code> — JSON com os mesmos campos (<code className="rounded bg-secondary px-1">modelYear</code> aceito).</li>
          <li><code className="rounded bg-secondary px-1.5 py-0.5 text-xs">GET /api/v1/recall/stats</code> — estatísticas públicas da base.</li>
          <li><code className="rounded bg-secondary px-1.5 py-0.5 text-xs">GET /api/v1/recall/sources</code> — registro de fontes do pacote geral.</li>
          <li><code className="rounded bg-secondary px-1.5 py-0.5 text-xs">POST /mcp</code> — servidor MCP (tools abaixo).</li>
        </ul>

        <h2 className="mt-10 text-xl font-extrabold text-foreground">Limites</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>Consulta (check): <strong className="text-foreground">60/min por IP</strong> anônimo; <strong className="text-foreground">600/min</strong> com chave Pro.</li>
          <li>Scan de QR (decode via Autofill) no recall: <strong className="text-foreground">10 leituras/hora por IP</strong> anônimo.</li>
          <li>429 vem com <code className="rounded bg-secondary px-1">Retry-After</code>.</li>
        </ul>

        <div className="mt-10 grid gap-5">
          <CodeBlock id="recall-docs-get" title="Consulta rápida (GET)" code={EXAMPLE_GET} />
          <CodeBlock id="recall-docs-post" title="Com chassi (POST)" code={EXAMPLE_POST} />
          <CodeBlock id="recall-docs-response" title="Resposta (resumo)" code={EXAMPLE_RESPONSE} />
          <CodeBlock id="recall-docs-widget" title="Widget no seu sistema" code={EXAMPLE_WIDGET} />
        </div>

        <div id="mcp" className="mt-10 rounded-2xl border border-accent/30 bg-accent/5 p-5 sm:p-6">
          <h2 className="text-lg font-extrabold text-foreground">MCP público do recall</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Clientes MCP/LLM podem consultar o recall direto em{" "}
            <code className="rounded bg-background px-1.5 py-0.5 text-xs">https://recall.consulta.dev.br/mcp</code>{" "}
            (Streamable HTTP, sem chave). Tools: <strong className="text-foreground">check_recall</strong> (chassi/marca/modelo/ano),{" "}
            <strong className="text-foreground">recall_stats</strong>, <strong className="text-foreground">list_brands</strong> e{" "}
            <strong className="text-foreground">list_campaigns</strong> — sempre com fonte, versão da base e nível de confiança.
          </p>
        </div>
        <div className="mt-5">
          <CodeBlock id="recall-docs-mcp" title="Configuração MCP" code={EXAMPLE_MCP} />
        </div>

        <div className="mt-10 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/api/v1/recall/stats" className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-bold text-accent-foreground shadow transition-colors hover:bg-accent/90">
            <FileJson2 className="h-4 w-4" aria-hidden="true" /> Ver stats da base <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link href="/" className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-6 py-3 text-sm font-bold text-foreground transition-colors hover:bg-secondary">
            Consultar um veículo
          </Link>
        </div>
      </section>
    </RecallSiteShell>
  );
}
