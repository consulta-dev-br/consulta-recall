/**
 * Testador diário de conexões do pacote geral de recall.
 *
 * Sonda todas as fontes (Procon-SP base/resumo/últimas-dez e as páginas
 * oficiais das montadoras) e imprime um
 * relatório. Uso diário via cron, ex.:
 *   0 8 * * * cd /caminho/zuri-vio && npm run recall:test-connections >> recall-connections.log 2>&1
 * Sai com código 1 se qualquer fonte falhar (bom para alertas de cron/CI).
 * Opções: --json=<arquivo> grava o relatório completo em JSON.
 */
import { writeFileSync } from "node:fs";
import { probeAllRecallSources } from "../src/lib/recall-sources";

async function main() {
  const startedAt = new Date().toISOString();
  console.log(`[recall:test-connections] iniciado em ${startedAt}`);
  const results = await probeAllRecallSources();
  let failures = 0;
  for (const result of results) {
    const mark = result.ok ? "OK  " : "FAIL";
    if (!result.ok) failures += 1;
    console.log(`[${mark}] ${result.sourceId.padEnd(28)} ${String(result.durationMs).padStart(6)}ms  ${result.detail}`);
  }
  const summary = { checkedAt: startedAt, total: results.length, failures, results };
  const jsonArg = process.argv.find((a) => a.startsWith("--json="));
  if (jsonArg) {
    const file = jsonArg.slice("--json=".length);
    writeFileSync(file, `${JSON.stringify(summary, null, 2)}\n`);
    console.log(`Relatório JSON gravado em ${file}`);
  }
  console.log(`[recall:test-connections] ${results.length - failures}/${results.length} fontes OK`);
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
