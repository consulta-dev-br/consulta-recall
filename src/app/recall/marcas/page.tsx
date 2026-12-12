import type { Metadata } from "next";
import Link from "next/link";
import { BrandTile } from "@/components/BrandTile";
import { RecallSiteShell } from "@/components/RecallSiteShell";
import { redirectRecallHome } from "@/lib/recall-redirect";
import { createPageMetadata, serializeJsonLd } from "@/lib/seo";
import { breadcrumbJsonLd, groupCampaignsByBrand, RECALL_PUBLIC_URL, webSiteJsonLd } from "@/lib/recall-seo";

export const dynamic = "force-dynamic";

const base = createPageMetadata({
  title: "Recall por marca — campanhas por fabricante",
  description: "Veja quantas campanhas de recall cada marca de veículo já teve no Brasil, segundo a base pública do Procon-SP, e consulte a sua pelo modelo, ano ou chassi.",
  pathname: "/recall/marcas",
});

export const metadata: Metadata = {
  ...base,
  alternates: { canonical: `${RECALL_PUBLIC_URL}/marcas` },
  openGraph: { ...(base.openGraph ?? {}), url: `${RECALL_PUBLIC_URL}/marcas` },
};

export default function BrandsIndexPage() {
  const brands = groupCampaignsByBrand();
  if (!brands.length) return redirectRecallHome();
  const totalCampaigns = brands.reduce((sum, b) => sum + b.campaigns.length, 0);

  return (
    <RecallSiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(webSiteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd([
        { name: "API Nacional de Recall de Veículos", url: `${RECALL_PUBLIC_URL}/` },
        { name: "Marcas", url: `${RECALL_PUBLIC_URL}/marcas` },
      ])) }} />
      <section className="container mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14">
        <nav aria-label="Trilha" className="text-xs font-semibold text-muted-foreground">
          <Link href="/" className="hover:text-accent">API Nacional de Recall</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page" className="text-foreground">Marcas</span>
        </nav>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Recall por marca</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          {brands.length} marcas com campanhas registradas na base pública do Procon-SP ({totalCampaigns} entradas por modelo).
          As campanhas são nacionais: não há incidência por cidade/UF na fonte, por isso não inventamos páginas locais.
          Escolha a marca para ver as campanhas — e consulte o seu veículo por modelo, ano ou chassi.
        </p>
        <ul className="mt-8 grid gap-2.5 sm:grid-cols-2">
          {brands.map((brand) => (
            <li key={brand.slug}>
              <Link href={`/marcas/${brand.slug}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:bg-secondary">
                <BrandTile slug={brand.slug} size={44} />
                <span className="flex-1 text-sm font-bold text-foreground">{brand.name}</span>
                <span className="text-xs font-semibold text-muted-foreground">{brand.campaigns.length} campanhas · {brand.models} modelos</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </RecallSiteShell>
  );
}
