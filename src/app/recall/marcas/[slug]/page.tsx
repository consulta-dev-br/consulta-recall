import type { Metadata } from "next";
import Link from "next/link";
import { BrandTile } from "@/components/BrandTile";
import { RecallSiteShell } from "@/components/RecallSiteShell";
import { redirectRecallHome } from "@/lib/recall-redirect";
import { RecallChecker } from "@/components/RecallChecker";
import { getPublicAutofillConfiguration, publicAutofillPublicConfiguration } from "@/lib/public-autofill";
import { createPageMetadata, serializeJsonLd } from "@/lib/seo";
import { breadcrumbJsonLd, findBrandGroup, recallBrandUrl, RECALL_PUBLIC_URL, webSiteJsonLd } from "@/lib/recall-seo";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const brand = findBrandGroup(slug);
  if (!brand) return { title: "Marca não encontrada", robots: { index: false, follow: false } };
  const base = createPageMetadata({
    title: `Recall ${brand.name}: ${brand.campaigns.length} campanhas registradas`,
    description: `Campanhas de recall da ${brand.name} no Brasil registradas na base pública do Procon-SP: ${brand.campaigns.length} campanhas em ${brand.models} modelos. Consulte seu veículo por modelo, ano ou chassi.`,
    pathname: `/recall/marcas/${slug}`,
  });
  return {
    ...base,
    alternates: { canonical: recallBrandUrl(slug) },
    openGraph: { ...(base.openGraph ?? {}), url: recallBrandUrl(slug) },
  };
}

export default async function BrandPage({ params }: Params) {
  const { slug } = await params;
  const brand = findBrandGroup(slug);
  if (!brand) return redirectRecallHome();

  let autofillConfiguration = null;
  try {
    const runtime = getPublicAutofillConfiguration();
    autofillConfiguration = runtime ? publicAutofillPublicConfiguration(runtime) : null;
  } catch { autofillConfiguration = null; }

  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Campanhas de recall ${brand.name}`,
    numberOfItems: brand.campaigns.length,
    itemListElement: brand.campaigns.slice(0, 50).map((campaign, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: `${brand.name} ${campaign.model}`,
      description: campaign.defect || campaign.affectedVehiclesText || undefined,
      url: campaign.sourceUrl,
    })),
  };

  return (
    <RecallSiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(webSiteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd([
        { name: "API Nacional de Recall de Veículos", url: `${RECALL_PUBLIC_URL}/` },
        { name: "Marcas", url: `${RECALL_PUBLIC_URL}/marcas` },
        { name: brand.name, url: recallBrandUrl(slug) },
      ])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemList) }} />
      <section className="container mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14">
        <nav aria-label="Trilha" className="text-xs font-semibold text-muted-foreground">
          <Link href="/" className="hover:text-accent">API Nacional de Recall</Link>
          <span aria-hidden="true"> / </span>
          <Link href="/marcas" className="hover:text-accent">Marcas</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page" className="text-foreground">{brand.name}</span>
        </nav>
        <div className="mt-4 flex items-center gap-4">
          <BrandTile slug={brand.slug} size={64} />
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Recall {brand.name}</h1>
        </div>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          A {brand.name} registra <strong className="text-foreground">{brand.campaigns.length} entradas de campanha</strong> em{" "}
          <strong className="text-foreground">{brand.models} modelos</strong> na base pública do Procon-SP. Campanhas de recall valem para
          todo o Brasil — a verificação definitiva é sempre pelo chassi, na montadora.
        </p>

        <h2 className="mt-10 text-xl font-extrabold text-foreground">Campanhas de {brand.name} nesta base</h2>
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {brand.campaigns.slice(0, 100).map((campaign) => (
            <li key={campaign.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 sm:px-5">
              <span className="text-sm font-semibold text-foreground">{campaign.model}</span>
              {campaign.affectedVehiclesText ? <span className="text-xs text-muted-foreground">{campaign.affectedVehiclesText} afetados</span> : null}
              {campaign.announcementDate ? <span className="text-xs text-muted-foreground">AP {campaign.announcementDate}</span> : null}
              <span className="ml-auto text-xs text-muted-foreground">{campaign.id.replace(/^procon-/, "Procon-SP nº ")}</span>
            </li>
          ))}
        </ul>
        {brand.campaigns.length > 100 ? (
          <p className="mt-3 text-xs text-muted-foreground">Mostrando as 100 primeiras entradas; a consulta por modelo/ano/chassi abaixo cobre todas.</p>
        ) : null}

        <h2 className="mt-12 text-xl font-extrabold text-foreground">Consulte seu {brand.name}</h2>
        <div className="mt-4">
          <RecallChecker autofillConfiguration={autofillConfiguration} />
        </div>
      </section>
    </RecallSiteShell>
  );
}
