import { headers } from "next/headers";
import { redirect } from "next/navigation";

/**
 * Comportamento geral do app para endereço desconhecido: voltar para a home
 * (catch-all 307). Nas páginas do recall, slug inexistente faz o mesmo:
 * na raiz do recall.consulta.dev.br vai para "/" (a landing, via rewrite do
 * Caddy); no domínio principal vai para "/recall".
 */
export async function redirectRecallHome(): Promise<never> {
  const host = (await headers()).get("host") || "";
  redirect(host.includes("recall.consulta.dev.br") ? "/" : "/recall");
}
