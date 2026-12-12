/**
 * Parser da planilha SENACON/MJSP para src/lib/recall-campaigns.json.
 * Aceita CSV (qualquer delimitador comum) e XLSX (zip + XML, sem dependência
 * nova — só zlib nativo). O mapeamento de colunas é por sinônimos no cabeçalho,
 * tolerante a variações de nome/ordem da planilha oficial.
 */
import { inflateRawSync } from "node:zlib";
import { createHash } from "node:crypto";
import { normalizeModelText, normalizeVin, type RecallCampaign } from "./recall";

function stripAccents(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delimiter) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}

export function parseCsvText(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] || "";
  const delimiter = [";", ",", "\t"].sort((a, b) => firstLine.split(b).length - firstLine.split(a).length)[0];
  return parseDelimited(clean, delimiter);
}

/* ---------------- XLSX mínimo (zip local + sharedStrings + sheet1) ---------------- */

function zipEntries(buf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 30 <= buf.length) {
    if (buf.readUInt32LE(offset) !== 0x04034b50) break;
    const method = buf.readUInt16LE(offset + 8);
    const compressedSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const name = buf.subarray(offset + 30, offset + 30 + nameLen).toString("utf8");
    const dataStart = offset + 30 + nameLen + extraLen;
    const raw = buf.subarray(dataStart, dataStart + compressedSize);
    try {
      entries.set(name, method === 8 ? inflateRawSync(raw) : Buffer.from(raw));
    } catch { /* entrada corrompida é ignorada */ }
    offset = dataStart + compressedSize;
  }
  return entries;
}

function decodeXml(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

export function parseXlsxBuffer(buf: Buffer): string[][] {
  const entries = zipEntries(buf);
  const shared: string[] = [];
  const sharedXml = entries.get("xl/sharedStrings.xml")?.toString("utf8") || "";
  for (const si of Array.from(sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g))) {
    shared.push(decodeXml(si[1].replace(/<[^>]+>/g, "")));
  }
  const sheetName = Array.from(entries.keys()).find((k) => /^xl\/worksheets\/sheet1\.xml$/i.test(k))
    || Array.from(entries.keys()).find((k) => /^xl\/worksheets\/.*\.xml$/i.test(k));
  if (!sheetName) throw new Error("XLSX sem planilha legível (xl/worksheets/sheet*.xml).");
  const xml = entries.get(sheetName)!.toString("utf8");
  const rows: string[][] = [];
  for (const rowMatch of Array.from(xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g))) {
    const cells: string[] = [];
    for (const cell of Array.from(rowMatch[1].matchAll(/<c[^>]*?(?:\st="([^"]+)")?[^>]*>(?:[\s\S]*?<v>([\s\S]*?)<\/v>)?/g))) {
      const type = cell[1];
      const value = decodeXml(cell[2] || "");
      cells.push(type === "s" ? shared[Number(value)] || "" : value);
    }
    if (cells.some((c) => c.trim())) rows.push(cells);
  }
  return rows;
}

/* ---------------- Mapeamento para campanhas ---------------- */

const COLUMN_SYNONYMS: Array<{ field: string; keys: string[] }> = [
  { field: "brand", keys: ["marca", "fabricante", "empresa", "fornecedor"] },
  { field: "model", keys: ["modelo", "veiculo", "produto"] },
  { field: "yearsText", keys: ["ano", "anos", "fabricacao", "modelos anos"] },
  { field: "defect", keys: ["defeito", "problema", "descricao do defeito", "falha"] },
  { field: "risk", keys: ["risco", "consequencia"] },
  { field: "remedy", keys: ["solucao", "servico", "reparo", "medida"] },
  { field: "announcementDate", keys: ["data", "publicacao", "comunicado"] },
  { field: "chassiText", keys: ["chassi", "vin", "serie"] },
  { field: "affectedVehiclesText", keys: ["afetados", "unidades", "quantidade"] },
  { field: "category", keys: ["categoria", "tipo", "segmento"] },
];

export function campaignId(input: { brand?: string; model: string; yearsText?: string; defect?: string; announcementDate?: string }): string {
  const raw = [input.brand, input.model, input.yearsText, input.announcementDate, input.defect].map((v) => normalizeModelText(v)).join("|");
  return `senacon-${createHash("sha256").update(raw).digest("hex").slice(0, 16)}`;
}

const VEHICLE_BRAND_HINT = /(auto|motor|veic|toyota|volkswagen|vw|ford|general motors|gm|chevrolet|fiat|stellantis|jeep|honda|hyundai|kia|nissan|renault|peugeot|citroen|bmw|mercedes|audi|volvo|scania|truck|caoa|troller|land rover|jaguar|porsche|ferrari|maserati|bentley|rolls|mini|smart|chery|jac|haval|byd|gwm|ram|dodge|chrysler|mitsubishi|suzuki|subaru|mazda|tesla)/i;

export function rowsToCampaigns(rows: string[][]): { campaigns: RecallCampaign[]; vehicleCampaigns: number } {
  if (rows.length < 2) throw new Error("Planilha sem linhas de dados.");
  const headers = rows[0].map((h) => stripAccents(h).trim());
  const columnFor = (field: string, keys: string[]): number => {
    const wanted = COLUMN_SYNONYMS.find((c) => c.field === field)?.keys ?? keys;
    return headers.findIndex((h) => wanted.some((k) => h.includes(k)));
  };
  const idx = Object.fromEntries(COLUMN_SYNONYMS.map((c) => [c.field, columnFor(c.field, c.keys)]));
  if (idx.model < 0) throw new Error(`Coluna de modelo não encontrada. Cabeçalhos: ${rows[0].join(" | ")}`);

  const byId = new Map<string, RecallCampaign>();
  let vehicleCampaigns = 0;
  for (const row of rows.slice(1)) {
    const get = (field: string) => {
      const i = idx[field];
      return i >= 0 ? (row[i] || "").trim() : "";
    };
    const model = get("model");
    if (!model) continue;
    const years = get("yearsText").match(/\b(19|20)\d{2}\b/g)?.map(Number) ?? [];
    const chassiText = get("chassiText");
    const vins = chassiText.match(/[A-HJ-NPR-Z0-9]{17}/gi)?.map(normalizeVin) ?? [];
    const chassiRanges = [];
    for (let i = 0; i + 1 < vins.length; i += 2) chassiRanges.push({ from: vins[i], to: vins[i + 1] });
    const campaign: RecallCampaign = {
      id: campaignId({ brand: get("brand") || undefined, model, yearsText: get("yearsText") || undefined, defect: get("defect") || undefined, announcementDate: get("announcementDate") || undefined }),
      brand: get("brand") || undefined,
      model,
      modelYearFrom: years.length ? Math.min(...years) : undefined,
      modelYearTo: years.length ? Math.max(...years) : undefined,
      yearsText: get("yearsText") || undefined,
      chassiRanges: chassiRanges.length ? chassiRanges : undefined,
      defect: get("defect") || undefined,
      risk: get("risk") || undefined,
      remedy: get("remedy") || undefined,
      announcementDate: get("announcementDate") || undefined,
      affectedVehiclesText: get("affectedVehiclesText") || undefined,
    };
    if (!byId.has(campaign.id)) {
      byId.set(campaign.id, campaign);
      const category = get("category");
      if (/veicul|auto/i.test(category) || (years.length > 0 && VEHICLE_BRAND_HINT.test(`${campaign.brand || ""} ${model}`)) || VEHICLE_BRAND_HINT.test(campaign.brand || "")) {
        vehicleCampaigns += 1;
      }
    }
  }
  const campaigns = Array.from(byId.values()).sort((a, b) => a.id.localeCompare(b.id));
  return { campaigns, vehicleCampaigns };
}
