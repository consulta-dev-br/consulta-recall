/**
 * SEO programático do recall (adaptado do padrão das páginas locais):
 * páginas públicas server-side por marca e por modelo, geradas da base real
 * do Procon-SP importada. Só entra no sitemap o que existe na fonte
 * (marca/modelo com ao menos 1 campanha); o que não existe retorna 404.
 *
 * Geo: as campanhas de recall são nacionais e a fonte não publica incidência
 * por UF/cidade; por isso NÃO há páginas por cidade/estado (seria conteúdo
 * inventado). A área de cobertura é declarada no JSON-LD (areaServed: BR).
 */
import { recallDataset, type RecallCampaign } from "./recall";

export const RECALL_PUBLIC_URL = "https://recall.consulta.dev.br";
// Decisão de produto: TODAS as marcas/modelos da base ganham página
// (tráfego orgânico gratuito); o corte é só a existência da campanha na fonte.
export const MIN_BRAND_CAMPAIGNS = 1;
export const MIN_MODEL_CAMPAIGNS = 1;

export function recallSlug(raw: string): string {
  return raw
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export interface BrandGroup {
  slug: string;
  name: string;
  campaigns: RecallCampaign[];
  models: number;
}

export interface ModelGroup {
  slug: string;
  name: string;
  brand?: string;
  campaigns: RecallCampaign[];
}

function titleCase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/(^|[\s/-])([a-zà-ÿ])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
}

export function groupCampaignsByBrand(campaigns: RecallCampaign[] = recallDataset.campaigns): BrandGroup[] {
  const map = new Map<string, BrandGroup>();
  for (const campaign of campaigns) {
    const name = (campaign.brand || "").trim();
    if (!name) continue;
    const slug = recallSlug(name);
    if (!slug) continue;
    const group = map.get(slug) ?? { slug, name: titleCase(name), campaigns: [], models: 0 };
    group.campaigns.push(campaign);
    map.set(slug, group);
  }
  for (const group of Array.from(map.values())) {
    group.models = new Set(group.campaigns.map((c) => recallSlug(c.model))).size;
  }
  return Array.from(map.values())
    .filter((g) => g.campaigns.length >= MIN_BRAND_CAMPAIGNS)
    .sort((a, b) => b.campaigns.length - a.campaigns.length || a.name.localeCompare(b.name));
}

export function groupCampaignsByModel(campaigns: RecallCampaign[] = recallDataset.campaigns): ModelGroup[] {
  const map = new Map<string, ModelGroup>();
  for (const campaign of campaigns) {
    const name = (campaign.model || "").trim();
    if (!name) continue;
    const slug = recallSlug(name);
    if (!slug) continue;
    const group = map.get(slug) ?? { slug, name: titleCase(name), campaigns: [] };
    group.campaigns.push(campaign);
    if (!group.brand && campaign.brand) group.brand = titleCase(campaign.brand.trim());
    map.set(slug, group);
  }
  return Array.from(map.values())
    .filter((g) => g.campaigns.length >= MIN_MODEL_CAMPAIGNS)
    .sort((a, b) => b.campaigns.length - a.campaigns.length || a.name.localeCompare(b.name));
}

export function findBrandGroup(slug: string): BrandGroup | undefined {
  return groupCampaignsByBrand().find((g) => g.slug === slug);
}

export function findModelGroup(slug: string): ModelGroup | undefined {
  return groupCampaignsByModel().find((g) => g.slug === slug);
}

export function recallBrandUrl(slug: string): string {
  return `${RECALL_PUBLIC_URL}/marcas/${slug}`;
}

export function recallModelUrl(slug: string): string {
  return `${RECALL_PUBLIC_URL}/modelos/${slug}`;
}

export function breadcrumbJsonLd(items: Array<{ name: string; url: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function webSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "API Nacional de Recall de Veículos",
    url: `${RECALL_PUBLIC_URL}/`,
    inLanguage: "pt-BR",
    areaServed: { "@type": "Country", name: "Brasil" },
    publisher: { "@id": "https://consulta.dev.br/#organization" },
  };
}
