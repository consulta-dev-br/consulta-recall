import type { Metadata } from "next";
import Link from "next/link";
import { RecallSiteShell } from "@/components/RecallSiteShell";
import { redirectRecallHome } from "@/lib/recall-redirect";
import { RecallChecker } from "@/components/RecallChecker";
import { getPublicAutofillConfiguration, publicAutofillPublicConfiguration } from "@/lib/public-autofill";
import { createPageMetadata, serializeJsonLd } from "@/lib/seo";
import { breadcrumbJsonLd, findModelGroup, RECALL_PUBLIC_URL, recallBrandUrl, recallModelUrl, recallSlug, webSiteJsonLd } from "@/lib/recall-seo";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const model = findModelGroup(slug);
  if (!model) return { title: "Modelo não encontrado", robots: { index: false, follow: false } };
  const label = [model.brand, model.name].filter(Boolean).join(" ");
  const base = createPageMetadata({
    title: `Recall ${label}: ${model.campaigns.length} campanhas registradas`,
    description: `Campanhas de recall do ${label} na base pública do Procon-SP: ${model.campaigns.length} registros. Consulte pelo ano de fabricação ou chassi e veja o nível de confiança.`,
    pathname: `/recall/modelos/${slug}`,
  });
  return {
    ...base,
    alternates: { canonical: recallModelUrl(slug) },
    openGraph: { ...(base.openGraph ?? {}), url: recallModelUrl(slug) },
  };
}

export default async function ModelPage({ params }: Params) {
  const { slug } = await params;
  const model = findModelGroup(slug);
  if (!model) return redirectRecallHome();
  const label = [model.brand, model.name].filter(Boolean).join(" ");

  let autofillConfiguration = null;
  try {
    const runtime = getPublicAutofillConfiguration();
    autofillConfiguration = runtime ? publicAutofillPublicConfiguration(runtime) : null;
  } catch { autofillConfiguration = null; }

  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Campanhas de recall do ${label}`,
    numberOfItems: model.campaigns.length,
    itemListElement: model.campaigns.slice(0, 50).map((campaign, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: `${label} — campanha ${campaign.id.replace(/^procon-/, "")}`,
      description: campaign.defect || campaign.affectedVehiclesText || undefined,
      url: campaign.sourceUrl,
    })),
  };

  return (
    <RecallSiteShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(webSiteJsonLd()) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbJsonLd([
        { name: "API Nacional de Recall de Veículos", url: `${RECALL_PUBLIC_URL}/` },
        { name: "Modelos", url: `${RECALL_PUBLIC_URL}/modelos` },
        { name: label, url: recallModelUrl(slug) },
      ])) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(itemList) }} />
      <section className="container mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-14">
        <nav aria-label="Trilha" className="text-xs font-semibold text-muted-foreground">
          <Link href="/" className="hover:text-accent">API Nacional de Recall</Link>
          <span aria-hidden="true"> / </span>
          <Link href="/modelos" className="hover:text-accent">Modelos</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page" className="text-foreground">{label}</span>
        </nav>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">Recall {label}</h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
          O {label} aparece em <strong className="text-foreground">{model.campaigns.length} campanhas</strong> registradas na base pública do Procon-SP.
          {model.brand ? (
            <> Veja também a página da marca <Link href={`/marcas/${recallSlug(model.brand)}`} className="font-semibold text-accent underline">{model.brand}</Link>.</>
          ) : null}{" "}
          A conferência definitiva é sempre pelo chassi, na montadora.
        </p>

        <h2 className="mt-10 text-xl font-extrabold text-foreground">Campanhas do {label} nesta base</h2>
        <ul className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {model.campaigns.slice(0, 100).map((campaign) => (
            <li key={campaign.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 sm:px-5">
              <span className="text-sm font-semibold text-foreground">{campaign.id.replace(/^procon-/, "Campanha Procon-SP nº ")}</span>
              {campaign.brand ? <span className="text-xs text-muted-foreground">{campaign.brand}</span> : null}
              {campaign.affectedVehiclesText ? <span className="text-xs text-muted-foreground">{campaign.affectedVehiclesText} afetados</span> : null}
              {campaign.announcementDate ? <span className="ml-auto text-xs text-muted-foreground">AP {campaign.announcementDate}</span> : null}
            </li>
          ))}
        </ul>

        <h2 className="mt-12 text-xl font-extrabold text-foreground">Seu {model.name} está numa delas?</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Informe ano e, se tiver, o chassi — o padrão de chassi declarado na campanha eleva a resposta ao nível mais preciso. Ou leia o QR do CRLV-e.
        </p>
        <div className="mt-4">
          <RecallChecker autofillConfiguration={autofillConfiguration} />
        </div>
        <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
          Outras marcas: <Link href="/marcas" className="font-semibold text-accent underline">ver todas as marcas com recall</Link>
          {model.brand ? <> · Página da marca: <a href={recallBrandUrl(recallSlug(model.brand))} className="font-semibold text-accent underline">{model.brand}</a></> : null}
        </p>
      </section>
    </RecallSiteShell>
  );
}
