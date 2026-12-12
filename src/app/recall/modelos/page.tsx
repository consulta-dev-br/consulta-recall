import type { Metadata } from "next";
import Link from "next/link";
import { RecallSiteShell } from "@/components/RecallSiteShell";
import { redirectRecallHome } from "@/lib/recall-redirect";
import { createPageMetadata, serializeJsonLd } from "@/lib/seo";
import { breadcrumbJsonLd, groupCampaignsByModel, RECALL_PUBLIC_URL, webSiteJsonLd } from "@/lib/recall-seo";

export const dynamic = "force-dynamic";

const base = createPageMetadata({
  title: "Recall por modelo — campanhas por modelo de veículo",
  description: "Modelos de veículos com campanhas de recall registradas na base pública do Procon-SP. Consulte o seu por ano ou chassi e veja o nível de confiança da resposta.",
  pathname: "/recall/modelos",
});

export const metadata: Metadata = {
  ...base,
  alternates: { canonical: `${RECALL_PUBLIC_URL}/modelos` },
  openGraph: { ...(base.openGraph ?? {}), url: `${RECALL_PUBLIC_URL}/modelos` },
};

export default async function ModelsIndexPage() {
  const models = groupCampaignsByModel();
  if (!models.length) return redirectRecallHome();

  return (
    <RecallSiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(webSiteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd([
        { name: "API Nacional de Recall de Veículos", url: `${RECALL_PUBLIC_URL}/` },
        { name: "Modelos", url: `${RECALL_PUBLIC_URL}/modelos` },
      ])) }} />
      <section className="container mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14">
        <nav aria-label="Trilha" className="text-xs font-semibold text-muted-foreground">
          <Link href="/" className="hover:text-accent">API Nacional de Recall</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page" className="text-foreground">Modelos</span>
        </nav>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Recall por modelo</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          {models.length} modelos com campanhas registradas na base pública do Procon-SP.
          Só listamos modelos com histórico real na fonte — nada de página por cidade ou modelo sem campanha.
        </p>
        <ul className="mt-8 grid gap-2.5 sm:grid-cols-2">
          {models.map((model) => (
            <li key={model.slug}>
              <Link href={`/modelos/${model.slug}`} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:bg-secondary">
                <span className="text-sm font-bold text-foreground">{[model.brand, model.name].filter(Boolean).join(" ")}</span>
                <span className="text-xs font-semibold text-muted-foreground">{model.campaigns.length} campanhas</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </RecallSiteShell>
  );
}
