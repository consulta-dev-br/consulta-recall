import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Camera, Database, FileJson2, ScanLine, ShieldAlert } from "lucide-react";
import { RecallChecker } from "@/components/RecallChecker";
import { RecallMobileMenu } from "@/components/RecallMobileMenu";
import { headers } from "next/headers";
import { getPublicAutofillConfigurationForHost, publicAutofillPublicConfiguration } from "@/lib/public-autofill";
import { proconIdFromCampaignId } from "@/lib/recall-procon";
import { fetchLatestProconCampaigns } from "@/lib/recall-procon-live";
import { recallDataset, recallStats } from "@/lib/recall";
import { BrandTile } from "@/components/BrandTile";
import { groupCampaignsByBrand, groupCampaignsByModel } from "@/lib/recall-seo";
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
            { href: "/developers", label: "API" },
            { href: "/developers#mcp", label: "MCP público" },
            { href: "https://consulta.dev.br", label: "consulta.dev.br", external: true },
          ]} />
          <nav className="hidden items-center gap-6 text-xs font-semibold text-muted-foreground md:flex" aria-label="Produto">
            <a href="#recall-form" className="inline-flex min-h-10 items-center rounded-full bg-accent px-4 text-xs font-extrabold text-accent-foreground">Consultar</a>
            <a href="#como-funciona" className="hover:text-foreground">Como funciona</a>
            <Link href="/marcas" className="hover:text-foreground">Marcas</Link>
            <Link href="/modelos" className="hover:text-foreground">Modelos</Link>
            <Link href="/developers" className="hover:text-foreground">API</Link>
            <Link href="/developers#mcp" className="hover:text-foreground">MCP</Link>
            <a href="https://consulta.dev.br" className="hover:text-foreground">consulta.dev.br</a>
          </nav>
        </div>
      </header>

      {/* Hero no padrão das landings Consulta (Autofill): copy + leitor de CRLV-e */}
      <section className="relative overflow-hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -left-32 -top-32 h-80 w-80 rounded-full bg-accent/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-32 top-24 h-80 w-80 rounded-full bg-accent/10 blur-3xl" />
        <svg aria-hidden="true" className="pointer-events-none absolute -right-6 bottom-6 h-44 w-44 rotate-6 opacity-[0.08] sm:h-56 sm:w-56" viewBox="0 0 120 120" fill="currentColor">
          {Array.from({ length: 144 }, (_, i) => {
            const x = i % 12; const y = Math.floor(i / 12);
            const on = ((x * 7 + y * 13 + x * y) % 5) < 2 || (x < 3 && y < 3) || (x > 8 && y < 3) || (x < 3 && y > 8);
            return on ? <rect key={i} x={x * 10} y={y * 10} width="8" height="8" /> : null;
          })}
        </svg>
        <div className="container relative mx-auto max-w-4xl px-4 pb-16 pt-12 text-center sm:px-8 sm:pt-20">
        <div className="space-y-5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Grátis · Base oficial Procon-SP · desde 2002</p>
          <h1 className="text-balance text-4xl font-semibold leading-[1.08] tracking-tight text-foreground sm:text-6xl">
            API Nacional de Recall de Veículos
          </h1>
          <p className="text-balance text-lg font-medium text-foreground sm:text-xl">Seu veículo tem recall aberto?</p>
        </div>
        {/* No mobile o scan/busca vem antes do texto corrido; no desktop fica à direita */}
        <div className="mx-auto mt-9 w-full max-w-2xl text-left">
          <RecallChecker autofillConfiguration={autofillConfiguration} />
        </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3" aria-label="Principais marcas">
            {groupCampaignsByBrand().slice(0, 12).map((brand) => (
              <Link key={brand.slug} href={`/marcas/${brand.slug}`} title={`Recall ${brand.name}`} className="rounded-xl transition-transform hover:scale-105">
                <BrandTile slug={brand.slug} size={52} />
              </Link>
            ))}
            <Link href="/marcas" className="text-xs font-bold text-accent underline">ver todas as marcas</Link>
          </div>

        </div>
      </section>

      <section aria-label="Números da base" className="border-y border-border/50 bg-card/30 py-8">
        <div className="container mx-auto max-w-6xl px-4 sm:px-8">
          <div className="mx-auto max-w-3xl space-y-5 text-center">
            <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Consulta gratuita, com fonte oficial</h2>
                  <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Transformamos o Sistema de Acompanhamento de Recall do <strong className="text-foreground">Procon-SP</strong> — campanhas de veículos
            de todo o Brasil desde 2002 — numa API aberta. Consulte por modelo, ano ou chassi, ou leia o QR do CRLV-e com o
            Consulta Autofill e veja marca, modelo e ano preenchidos na hora.
          </p>
          <ul className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <li className="flex gap-2.5">
              <Camera className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span><strong className="text-foreground">Leitura de CRLV-e:</strong> o mesmo leitor do Consulta Autofill — a foto fica no seu aparelho.</span>
            </li>
            <li className="flex gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span><strong className="text-foreground">Honesto por desenho:</strong> fonte, data da base e nível de confiança em toda resposta — nunca afirmamos “sem recall”.</span>
            </li>
            <li className="flex gap-2.5">
              <FileJson2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span><strong className="text-foreground">Base oficial:</strong> campanhas comunicadas pelas montadoras ao Procon-SP, com fonte e data em cada resposta.</span>
            </li>
          </ul>

          </div>

          <dl className="grid grid-cols-2 gap-6 text-center lg:grid-cols-4">
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Campanhas de veículos</dt>
              <dd className="mt-1 text-2xl font-extrabold text-foreground sm:text-3xl">{stats.vehicleCampaigns.toLocaleString("pt-BR")}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Marcas</dt>
              <dd className="mt-1 text-2xl font-extrabold text-foreground sm:text-3xl">{groupCampaignsByBrand().length}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Modelos</dt>
              <dd className="mt-1 text-2xl font-extrabold text-foreground sm:text-3xl">{groupCampaignsByModel().length}</dd>
            </div>
            <div>
              <dt className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Base oficial desde</dt>
              <dd className="mt-1 text-2xl font-extrabold text-foreground sm:text-3xl">2002</dd>
            </div>
          </dl>
          <div className="mx-auto mt-8 flex max-w-3xl flex-col items-center justify-between gap-3 rounded-2xl border border-accent/30 bg-accent/5 px-5 py-4 text-center sm:flex-row sm:text-left">
            <p className="text-sm leading-relaxed text-foreground">
              <strong>Tem frota ou locadora?</strong> <span className="text-muted-foreground">Leia o QR do CRLV-e em escala com o Consulta Autofill — sem digitar marca, modelo e ano.</span>
            </p>
            <Link href="/solucoes/gestao-de-frotas-com-crlv" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-accent-foreground shadow transition-colors hover:bg-accent/90">
              Leitura para frotas <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
          <p className="mt-3 text-center text-[11px] text-muted-foreground">Fontes oficiais das montadoras via Sistema de Acompanhamento de Recall do Procon-SP · base {stats.baseVersion}</p>
        </div>
      </section>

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

      {/* Para quem é + desenvolvedores (detalhes técnicos em /docs) */}
      <section className="py-14 sm:py-20" aria-labelledby="para-quem">
        <div className="container mx-auto max-w-6xl px-4 sm:px-8">
          <div className="text-center">
            <span className="text-xs font-bold uppercase tracking-[0.18em] text-accent">Para quem é</span>
            <h2 id="para-quem" className="mt-3 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Segurança em cada etapa da jornada do veículo.
            </h2>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <article className="rounded-2xl border border-border bg-card p-6">
              <h3 className="text-base font-extrabold text-foreground">Para quem tem ou vai comprar um veículo</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Leia o QR do CRLV-e em segundos e descubra se o seu modelo — e, com o chassi, o seu carro específico —
                está numa campanha de recall aberta. Grátis, sem cadastro.
              </p>
              <a href="#recall-form" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-accent">Consultar agora <ArrowRight className="h-4 w-4" aria-hidden="true" /></a>
            </article>
            <article className="rounded-2xl border border-border bg-card p-6">
              <h3 className="text-base font-extrabold text-foreground">Para frotas e locadoras</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Selo de recall direto na ficha do veículo, com fonte, data da base e confiança — e leitura do CRLV-e
                para cadastrar o veículo sem redigitação, via Consulta Autofill.
              </p>
              <Link href="/solucoes/gestao-de-frotas-com-crlv" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-accent">Leitura de CRLV-e para frotas <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </article>
            <article className="rounded-2xl border border-border bg-card p-6">
              <h3 className="text-base font-extrabold text-foreground">Para desenvolvedores</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                API REST aberta e <strong className="text-foreground">MCP público</strong> para plugar o recall no seu sistema, widget ou agente —
                sem chave, com limites claros e resposta sempre atribuída à fonte.
              </p>
              <Link href="/developers" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-accent">Ver API e MCP <ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
            </article>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 rounded-3xl bg-foreground p-6 text-center sm:flex-row sm:p-8 sm:text-left">
            <div>
              <h3 className="text-lg font-semibold text-background">Pronto para integrar?</h3>
              <p className="mt-1 text-sm leading-relaxed text-background/70">
                Exemplos completos (REST, widget e MCP), limites e formato de resposta na página de desenvolvedores.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/developers" className="inline-flex items-center justify-center gap-2 rounded-full bg-background px-6 py-3 text-sm font-semibold text-foreground transition-colors hover:bg-background/85">
                <FileJson2 className="h-4 w-4" aria-hidden="true" /> Documentação da API
              </Link>
              <Link href="/developers#mcp" className="inline-flex items-center justify-center gap-2 rounded-full border border-background/30 px-6 py-3 text-sm font-semibold text-background transition-colors hover:bg-background/10">
                MCP público
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-border/50 bg-card/30 py-14 sm:py-16" aria-labelledby="faq">
        <div className="container mx-auto max-w-3xl px-4 sm:px-8">
          <h2 id="faq" className="text-center text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">Perguntas frequentes</h2>
          <div className="mt-8 space-y-3">
            {[
              ["A consulta é gratuita?", "Sim. A consulta na base do Procon-SP e a leitura do QR do CRLV-e nesta página são gratuitas e sem cadastro."],
              ["Se não aparecer nada, meu veículo está sem recall?", "Não significa isso. Significa apenas que nenhuma campanha desta base casou com os dados informados. Nunca afirmamos “sem recall”: a confirmação definitiva do chassi é sempre na montadora."],
              ["Preciso informar o chassi?", "Não. Marca, modelo e ano já mostram campanhas compatíveis; o chassi (17 caracteres) eleva a resposta ao nível mais preciso, porque o texto completo da campanha declara os padrões de chassi afetados."],
              ["A foto do meu CRLV-e sai do aparelho?", "A imagem fica no seu dispositivo. Somente o conteúdo técnico do QR segue pela ponte segura para a leitura — a chave nunca vai ao navegador."],
              ["E se der positivo? O que eu faço?", "Procure uma concessionária da marca: o reparo de recall é gratuito. Guarde o comprovante — ele acompanha o veículo nas próximas transferências."],
              ["Tenho frota/locadora ou sou desenvolvedor. Como integro?", "Use a API aberta e o MCP público na documentação para desenvolvedores, ou a leitura de CRLV-e em escala do Consulta Autofill para frotas."],
            ].map(([q, a]) => (
              <details key={q} className="border-b border-border px-1 py-4">
                <summary className="cursor-pointer text-sm font-bold text-foreground">{q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
          <div className="mt-10 text-center">
            <a href="#recall-form" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-sm font-bold text-accent-foreground shadow transition-colors hover:bg-accent/90">
              Consultar meu veículo grátis
            </a>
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
