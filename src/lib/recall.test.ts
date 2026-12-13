import { describe, expect, it } from "vitest";
import {
  checkRecall,
  checkRecallRateLimit,
  isValidVin,
  normalizeVin,
  type RecallCampaign,
  type RecallDatasetMeta,
} from "./recall";
import { parseCsvText, parseXlsxBuffer, rowsToCampaigns } from "./recall-import";
import { isVehicleSegment, parseProconReportHtml, parseProconResumoHtml, parseUltimasDezHtml, proconCampaignsToRecall } from "./recall-procon";
import { OFFICIAL_BRAND_RECALL_LINKS, RECALL_SOURCES } from "./recall-sources";
import { groupCampaignsByBrand, groupCampaignsByModel, recallBrandUrl, recallModelUrl, recallSlug } from "./recall-seo";
import brandSprite from "./brand-sprite.json";

const META: RecallDatasetMeta = {
  source: "SENACON/MJSP (gov.br) — planilha oficial de campanhas de recall",
  baseVersion: "2026-12-01",
  importedAt: "2026-12-01T00:00:00.000Z",
  totalCampaignsInSource: 3,
  vehicleCampaigns: 3,
};

const CAMPAIGNS: RecallCampaign[] = [
  {
    id: "c1", brand: "Volkswagen", model: "Gol",
    modelYearFrom: 2019, modelYearTo: 2022,
    chassiRanges: [{ from: "9BWZZZ377VT004251", to: "9BWZZZ377VT004999" }],
    defect: "Falha no airbag", remedy: "Substituição gratuita na concessionária",
  },
  { id: "c2", brand: "Honda", model: "Civic", defect: "Problema elétrico" },
];

describe("checkRecall — níveis de confiança", () => {
  it("nível 1: chassi dentro da faixa afetada", () => {
    const result = checkRecall({ vin: "9bwzzz377vt004300" }, CAMPAIGNS, META);
    expect(result.status).toBe("confirmed");
    expect(result.matches[0]?.level).toBe(1);
    expect(result.matches[0]?.confidence).toBe("high");
  });

  it("nível 2: modelo + ano compatíveis", () => {
    const result = checkRecall({ model: "gol", modelYear: 2021 }, CAMPAIGNS, META);
    expect(result.status).toBe("confirmed");
    expect(result.matches[0]?.level).toBe(2);
  });

  it("nível 2 não casa quando o ano está fora da campanha", () => {
    const result = checkRecall({ model: "Gol", modelYear: 2015 }, CAMPAIGNS, META);
    expect(result.status).toBe("no_match_in_base");
    expect(result.matches).toHaveLength(0);
  });

  it("nível 3: só modelo coincide (campanha sem anos)", () => {
    const result = checkRecall({ model: "CIVIC" }, CAMPAIGNS, META);
    expect(result.status).toBe("possible");
    expect(result.matches[0]?.level).toBe(3);
    expect(result.matches[0]?.reason).toContain("montadora");
  });

  it("nunca afirma 'sem recall': sem casamento vira no_match_in_base com escopo", () => {
    const result = checkRecall({ model: "Uno", modelYear: 2010 }, CAMPAIGNS, META);
    expect(result.status).toBe("no_match_in_base");
    expect(result.coverage.scopeNote).toContain("Base importada");
    expect(result.disclaimer).toContain("não significa ausência de recall");
    expect(JSON.stringify(result)).not.toContain('"sem_recall"');
  });

  it("sem vin nem modelo é insufficient_input", () => {
    expect(checkRecall({}, CAMPAIGNS, META).status).toBe("insufficient_input");
  });

  it("marca divergente não casa por modelo", () => {
    const result = checkRecall({ brand: "Fiat", model: "Gol", modelYear: 2021 }, CAMPAIGNS, META);
    expect(result.status).toBe("no_match_in_base");
  });
});

describe("VIN", () => {
  it("normaliza e valida 17 chars sem I/O/Q", () => {
    expect(normalizeVin("9bw zzz 377 vt 004251")).toBe("9BWZZZ377VT004251");
    expect(isValidVin("9BWZZZ377VT004251")).toBe(true);
    expect(isValidVin("9BWIZZZ377VT004251")).toBe(false);
    expect(isValidVin("CURTO")).toBe(false);
  });
});

describe("rate limit", () => {
  it("bloqueia após o limite e libera na próxima janela", () => {
    const key = `test:${Math.random()}`;
    for (let i = 0; i < 3; i += 1) expect(checkRecallRateLimit(key, 3, 1000).allowed).toBe(true);
    expect(checkRecallRateLimit(key, 3, 1001).allowed).toBe(false);
    expect(checkRecallRateLimit(key, 3, 1000 + 60_000).allowed).toBe(true);
  });
});

describe("importador SENACON", () => {
  const CSV = [
    "Marca;Modelo;Anos;Defeito;Risco;Solução;Data;Chassi",
    'Volkswagen;Gol;2019 a 2022;"Falha, grave";Acidente;Troca gratuita;01/12/2024;9BWZZZ377VT004251 a 9BWZZZ377VT004999',
    "Volkswagen;Gol;2019 a 2022;Falha grave;Acidente;Troca gratuita;01/12/2024;9BWZZZ377VT004251 a 9BWZZZ377VT004999",
    "Honda;Civic;;Problema elétrico;Incêndio;Reparo;02/01/2025;",
  ].join("\n");

  it("mapeia colunas por sinônimo, extrai anos/faixa de chassi e deduplica (idempotente)", () => {
    const rows = parseCsvText(CSV);
    const first = rowsToCampaigns(rows);
    const second = rowsToCampaigns(rows);
    expect(first.campaigns).toHaveLength(2);
    expect(second.campaigns).toEqual(first.campaigns);
    const gol = first.campaigns.find((c) => c.model === "Gol")!;
    expect(gol.modelYearFrom).toBe(2019);
    expect(gol.modelYearTo).toBe(2022);
    expect(gol.defect).toBe("Falha, grave");
    expect(gol.chassiRanges).toEqual([{ from: "9BWZZZ377VT004251", to: "9BWZZZ377VT004999" }]);
  });

  it("lê XLSX mínimo (zip stored + sharedStrings)", () => {
    const shared = ["Marca", "Modelo", "Defeito", "Volkswagen", "Ka", "Freios"];
    const sharedXml = `<?xml version="1.0"?><sst>${shared.map((s) => `<si><t>${s}</t></si>`).join("")}</sst>`;
    const sheet = `<?xml version="1.0"?><worksheet><sheetData><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c><c t="s"><v>2</v></c></row><row><c t="s"><v>3</v></c><c t="s"><v>4</v></c><c t="s"><v>5</v></c></row></sheetData></worksheet>`;
    const zip = buildStoredZip([
      ["xl/sharedStrings.xml", sharedXml],
      ["xl/worksheets/sheet1.xml", sheet],
    ]);
    const campaigns = rowsToCampaigns(parseXlsxBuffer(zip));
    expect(campaigns.campaigns[0]?.model).toBe("Ka");
    expect(campaigns.campaigns[0]?.defect).toBe("Freios");
  });
});

// Zip "stored" (sem compressão) mínimo, suficiente para exercitar o parser.
function buildStoredZip(files: Array<[string, string]>): Buffer {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, "utf8");
    const nameBuf = Buffer.from(name, "utf8");
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(0, 6);
    header.writeUInt16LE(0, 8);
    header.writeUInt32LE(data.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    chunks.push(header, nameBuf, data);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBuf.length, 28);
    entry.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([entry, nameBuf]));
    offset += header.length + nameBuf.length + data.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, centralBuf, end]);
}

describe("Procon-SP — relatórios e resumo completo", () => {
  const REPORT = [
    "<td colspan='7'>Recall: Sim</td>",
    "<td align ='center' width='50'><b>ID Recall</td>",
    "<td align ='right' width='50'>1543</font></td>",
    "<td align ='center' width='200'>86.001-1 - 24/01/2019</td>",
    "<td align ='left' width='450'>TOYOTA DO BRASIL LTDA</td>",
    "<td align ='left' width='150'>TOYOTA</td>",
    "<tr><td colspan ='2'></td><td>VEÍCULOS DE PASSEIO E UTILITÁRIOS LEVES / TOYOTA / PICAPE HILUX</td><td>3.801</td>",
    "<tr><td colspan ='2'></td><td>Considerar todos os modelos: Não</td><td><b>Subtotal: 3.801</td>",
  ].join("\n");

  const RESUMO = [
    "FORNECEDOR RAZÃO SOCIAL: TOYOTA DO BRASIL LTDA DIVISÃO: TOYOTA CNPJ: 59.104.760/0001-91",
    "RECALL TEXTO COMPLETO DO RECALL: COMUNICADO DE RECALL - Modelo: Hilux - Data de fabricação: 02/01/2015 a 09/10/2015",
    "- Chassis envolvidos, Código alfanumérico: 8AJDY22G* - Últimos 8 dígitos do chassi: F7007651 a F7010233;",
  ].join(" ");

  it("faz parse da tabela de campanhas (fluxo de células)", () => {
    const campaigns = parseProconReportHtml(REPORT, true);
    expect(campaigns).toHaveLength(1);
    expect(campaigns[0]?.proconId).toBe(1543);
    expect(campaigns[0]?.models[0]).toMatchObject({ brand: "TOYOTA", model: "PICAPE HILUX", affected: "3.801" });
    expect(campaigns[0]?.affectedTotal).toBe("3.801");
    const recall = proconCampaignsToRecall(campaigns, "https://example.invalid");
    expect(recall[0]?.id).toBe("procon-1543-1");
  });

  it("extrai padrões de chassi e período de fabricação do texto completo", () => {
    const resumo = parseProconResumoHtml(RESUMO, 1543);
    expect(resumo.blocks).toHaveLength(1);
    expect(resumo.blocks[0]?.fabricationFrom).toBe("02/01/2015");
    expect(resumo.blocks[0]?.patterns).toEqual([{ prefix: "8AJDY22G", fromLast8: "F7007651", toLast8: "F7010233" }]);
  });

  it("padrão Procon-SP sobe o match para nível 1 (chassi)", () => {
    const result = checkRecall(
      { vin: "8AJDY22GFF7007651", model: "Hilux" },
      [{ id: "procon-1543-1", brand: "TOYOTA", model: "PICAPE HILUX", chassiPatterns: [{ prefix: "8AJDY22G", fromLast8: "F7007651", toLast8: "F7010233" }] }],
      META,
    );
    expect(result.status).toBe("confirmed");
    expect(result.matches[0]?.level).toBe(1);
  });
});

describe("Procon-SP — últimas dez campanhas", () => {
  it("extrai data, razão social e ID do popup", () => {
    const html = [
      `<input type="checkbox" onclick="mostradetalhe('0','2347');">`,
      `<td><b>03/11/2026</b></td>`,
      `<td align ='left' width='450'><b>FORD MOTOR COMPANY BRASIL LTDA </b></td>`,
      `<input type="checkbox" onclick="mostradetalhe('1','2340');">`,
      `<td><b>30/10/2026</b></td>`,
      `<td align ='left' width='450'><b>STELLANTIS AUTOMOVEIS BRASIL LTDA.</b></td>`,
    ].join("\n");
    const items = parseUltimasDezHtml(html);
    expect(items).toEqual([
      { proconId: 2347, date: "03/11/2026", legalName: "FORD MOTOR COMPANY BRASIL LTDA" },
      { proconId: 2340, date: "30/10/2026", legalName: "STELLANTIS AUTOMOVEIS BRASIL LTDA." },
    ]);
  });
});

describe("fontes oficiais por montadora (somente links)", () => {
  it("registro inclui Procon-SP e as páginas oficiais verificadas", () => {
    const ids = RECALL_SOURCES.map((s) => s.id);
    expect(ids).toContain("procon-sp-base");
    expect(ids).toContain("official-fiat");
    expect(ids).toContain("official-chevrolet");
    expect(OFFICIAL_BRAND_RECALL_LINKS.map((l) => l.brand)).toEqual(["Fiat", "Chevrolet", "Volkswagen"]);
    for (const link of OFFICIAL_BRAND_RECALL_LINKS) expect(link.url).toMatch(/^https:\/\//);
  });
});

describe("SEO programático do recall (marcas/modelos)", () => {
  it("slug ignora acentos e pontuação", () => {
    expect(recallSlug("Citroën C3 Aircross!")).toBe("citroen-c3-aircross");
  });

  it("agrupa por marca/modelo respeitando o corte mínimo", () => {
    const campaigns: RecallCampaign[] = [
      { id: "a1", brand: "Volkswagen", model: "Gol" },
      { id: "a2", brand: "Volkswagen", model: "Gol" },
      { id: "a3", brand: "Volkswagen", model: "T-Cross" },
      { id: "b1", brand: "Rara", model: "X" },
    ];
    const brands = groupCampaignsByBrand(campaigns);
    expect(brands.map((b) => b.slug)).toEqual(["volkswagen", "rara"]);
    expect(brands[0]?.models).toBe(2);
    expect(groupCampaignsByModel(campaigns).map((m) => m.slug)).toEqual(["gol", "t-cross", "x"]);
  });

  it("base real tem marcas e modelos suficientes e URLs no subdomínio", () => {
    const brands = groupCampaignsByBrand();
    const models = groupCampaignsByModel();
    expect(brands.length).toBeGreaterThan(40);
    expect(models.length).toBeGreaterThan(100);
    for (const brand of brands) expect((brandSprite.positions as Record<string, number[]>)[brand.slug]).toBeDefined();
    expect(recallBrandUrl(brands[0]!.slug)).toMatch(/^https:\/\/recall\.consulta\.dev\.br\/marcas\//);
    expect(recallModelUrl(models[0]!.slug)).toMatch(/^https:\/\/recall\.consulta\.dev\.br\/modelos\//);
  });
});

describe("filtro de veículos do importador Procon-SP", () => {
  it("cadeirinhas/carrinhos de bebê não são veículos, mesmo citando veículos no segmento", () => {
    expect(isVehicleSegment("CADEIRA PARA TRANSPORTE DE CRIANÇAS EM VEÍCULOS")).toBe(false);
    expect(isVehicleSegment("VEÍCULOS DE PASSEIO E UTILITÁRIOS LEVES")).toBe(true);
    expect(isVehicleSegment("MOTOCICLETAS")).toBe(true);
  });
});
