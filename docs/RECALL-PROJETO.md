# Recall — consulta.dev.br (produto-vitrine)

Consulta gratuita de campanhas de recall de veículos de todo o Brasil sobre o **Sistema de Acompanhamento de Recall da Fundação Procon-SP** (dados públicos desde 2002), transformado em API nacional de recall. A atribuição à fonte é explícita em toda resposta (`coverage.source`).
Produto-vitrine: SEO/backlinks/leads para o decode pago (Consulta Autofill / API VIO), consumido pelo **viofrota** como cliente nº 1.

Página pública: `/recall` (no domínio principal; mapear `recall.consulta.dev.br` → esta rota no deploy).
API: `GET|POST /api/v1/recall/check`, `GET /api/v1/recall/stats`.

> **Regra de ouro (recall é item de segurança):** nenhuma resposta afirma “sem recall”.
> Sem casamento, o status é `no_match_in_base` (“nenhuma campanha desta base casou”), sempre com
> fonte, versão/data da base, confiança e aviso de escopo. Confirmação definitiva de chassi é sempre na montadora/órgãos oficiais.

## 1. Fonte e importador (o site do Procon-SP virando API)

Fonte: <https://sistemas.procon.sp.gov.br/recall/menu2/menu.php?relatorios> — Sistema de Acompanhamento de Recall da Fundação Procon-SP, dados desde 2002 (2.317 campanhas no total na importação de 2026-12-12; 1.499 de veículos).

Duas camadas, como um site transformado em API:

1. **Base importada (rápida, cacheável):** `npm run recall:import:procon` baixa os relatórios públicos detalhados (`relatoriosPHP/pesquisarecall.inc.php`, campanhas com e sem divulgação na mídia, todo o período), faz parse do HTML legado (`src/lib/recall-procon.ts`: fluxo de `<td>`, entidades, linhas `segmento / marca / modelo`, afetados, subtotal) e grava `src/lib/recall-campaigns.json` somente com campanhas de veículos, uma entrada por modelo (`procon-<id>-<n>`). Saída versionada com `source`/`sourceUrl` (atribuição), `baseVersion`, `importedAt`, `totalCampaignsInSource`, `vehicleCampaigns`.
2. **Enriquecimento ao vivo:** no `check`, campanhas Procon-SP casadas (máx. 5) buscam o texto completo em `menu2/popup_resumo_recall.php` (`src/lib/recall-procon-live.ts`, cache em memória, timeout 8s, falha degrada para a base). O parser extrai por modelo os **padrões de chassi** (`prefixo*` + faixa dos últimos 8 dígitos) e o **período de fabricação**, anexa à resposta e promove o match a nível 1 quando o VIN casa com o padrão.
3. **Front:** a landing `/recall` exibe “Últimas campanhas de veículos” a partir de `menu2/popup_recall_ultimas_dez.php` (cache 1h), filtrando para campanhas de veículos presentes na base importada.

Escopo: **somente veículos** (segmentos veiculares do Procon-SP — passeio/utilitários leves, motos, caminhões etc.). Os demais produtos das campanhas (alimentos, medicamentos, eletrodomésticos…) ficam fora da base consultável; `totalCampaignsInSource` registra o total na fonte para transparência.

### Fontes por montadora: somente links oficiais

Decisão de produto: a API **não** consulta diretamente os sistemas das montadoras. Para confirmação por chassi, a landing exibe o bloco **“Consulte também direto na montadora”** com links oficiais verificados (Fiat, Chevrolet, Volkswagen — `OFFICIAL_BRAND_RECALL_LINKS` em `src/lib/recall-sources.ts`), sem importar nem consultar dado dessas páginas. A base consultável continua sendo a nacional do Procon-SP.

### Testador diário de conexões

`npm run recall:test-connections` (`scripts/test-recall-connections.ts`) sonda as 14 conexões do pacote (Procon-SP base/resumo/últimas-dez, Stellantis por marca, páginas Fiat/Chevrolet, API de VIN GM), imprime OK/FAIL com latência e sai com código 1 se algo falhar. Cron diário sugerido:

```cron
0 8 * * * cd /caminho/zuri-vio && npm run recall:test-connections >> recall-connections.log 2>&1
```

Registro completo das fontes (com atribuição): `GET /api/v1/recall/sources` e `RECALL_SOURCES` em `src/lib/recall-sources.ts`.

Importador alternativo (planilha): `npm run recall:import -- <arquivo.xlsx|csv>` (`src/lib/recall-import.ts`, CSV/XLSX mínimo, id determinístico por hash) — mantido para a planilha SENACON caso seja republicada.

## 2. API aberta e gratuita

`GET /api/v1/recall/check?vin=…&brand=…&model=…&year=…` e `POST /api/v1/recall/check` (`vin|chassi`, `brand|marca`, `model|modelo`, `modelYear|year|ano`).
Sem chave. Rate limit por IP: **60/min** anônimo; chave em `RECALL_PRO_API_KEYS` (header `x-api-key`/`Authorization: Bearer`) → **600/min**. `429` com `Retry-After`.
`GET /api/v1/recall/stats`: totais, campanhas por marca, versão da base (CORS `*`, cache 1h) — base para widgets de terceiros credenciarem a fonte.

Resposta (`data`): `status`, `confidence`, `matches[]` (`level`, `confidence`, `reason`, `campaign`), `coverage` (fonte, `baseVersion`, `importedAt`, totais, `scopeNote`), `disclaimer`.

## 2b. MCP público

`POST https://recall.consulta.dev.br/mcp` (Streamable HTTP stateless, sem chave — SDK oficial, `src/app/mcp/route.ts`). Tools: `check_recall {vin?, brand?, model?, modelYear?}` (mesma base/match da API REST, limite 60/min por IP), `recall_stats {}`, `list_brands {limit?}`, `list_campaigns {brand?, model?, limit?, offset?}`. Toda resposta carrega fonte, versão da base e o aviso de que ausência de casamento não significa ausência de recall.

## 3. Match conservador em 3 níveis

| Nível | Critério | Confiança | Status |
|---|---|---|---|
| 1 | Chassi (VIN 17 chars, sem I/O/Q) dentro de `chassiRanges` ou do padrão Procon-SP (prefixo + faixa dos últimos 8 dígitos, via resumo ao vivo) | high | `confirmed` |
| 2 | Modelo normalizado (sem acento/caixa) + ano dentro de `modelYearFrom..To` (ou `yearsText`) | medium | `confirmed` |
| 3 | Apenas modelo coincide (ano ausente na campanha) | low | `possible` — “confirme na montadora” |

Marca informada e divergente bloqueia os níveis 2/3. Ano informado e fora da campanha exclui a campanha. Sem `vin` nem `model` → `insufficient_input` (HTTP 400 na API).

## 4. Landing `/recall` + scan de CRLV-e

- Formulário marca/modelo/ano/chassi → `GET /api/v1/recall/check`, exibindo status honesto, nível/confiança por campanha, fonte e versão da base.
- Botão **“Ler CRLV-e com Autofill”**: usa o Consulta Autofill público já existente (`getPublicAutofillConfiguration` server-side; a chave fica no proxy `/api/public-autofill`, nunca no browser) e preenche marca/modelo e ano. O `RecallChecker` também lê `chassi`/`vin`/`numero_chassi` do evento `consulta:filled`, caso o motor VIO os devolva: o mapeamento atual do Autofill neste repo (`FIELD_ALIASES` de `crlv-e` em `first-party-autofill-fields.ts`) só cobre placa, RENAVAM, marca_modelo, ano_fabricacao, cor e proprietario — não afirmamos que o QR do CRLV-e não contenha chassi, apenas que ele não está no catálogo mapeado hoje.

## 5. Testes / aceite

`src/lib/recall.test.ts`: 3 níveis, ano fora da campanha, marca divergente, `no_match_in_base` nunca vira “sem recall”, VIN, rate limit (janela), importador CSV (dedup/idempotência, faixa de chassi), XLSX mínimo, parser dos relatórios Procon-SP e extração de padrões de chassi do resumo completo.
Rodar: `npm test -- src/lib/recall.test.ts` e `npm run security:check` antes do deploy.

## 6. Lado viofrota (consumidor nº 1) — especificação para o outro repo

- Env: `RECALL_API_URL` (default `https://recall.consulta.dev.br`) + `RECALL_API_KEY` opcional (plano Pro).
- `lib/recall-client.ts`: timeout curto (ex.: 5s), cache por `chassi + baseVersion` (a versão vem em `coverage.baseVersion` de `GET /api/v1/recall/stats` ou da resposta do check), respeitar `Retry-After` em 429.
- Executor **A052** com fallback honesto: API fora do ar/timeout/5xx → `insufficient_data` (nunca “sem recall”); `no_match_in_base` → selo neutro “nenhuma campanha desta base” com link da fonte; `possible` → selo “confirmar na montadora”; `confirmed` → selo de campanha com link.
- Selo na ficha do veículo exibindo fonte, data da base e confiança; tool MCP `viofrota.check_recall` expondo o mesmo contrato.

## 7. Operação

1. `npm run recall:import:procon` (baixa os relatórios públicos do Procon-SP) e commitar `src/lib/recall-campaigns.json` atualizado.
2. Publicar em `recall.consulta.dev.br` (a landing vive em `/recall` no app):
   - **Cloudflare** (zona `consulta.dev.br`): criar registro DNS `recall` → origem do app (mesmo destino dos demais subdomínios; proxy ativado). O Caddy já tem o bloco `recall.consulta.dev.br` (rewrite `/` → `/recall`, igual ao do Autofill) e emite o certificado sozinho.
   - Opcionalmente `RECALL_PRO_API_KEYS` para parceiros.
3. Reimportar periodicamente (campanhas novas entram no sistema do Procon-SP continuamente); a `baseVersion` muda a cada importação e invalida caches dos consumidores. O enriquecimento ao vivo (resumo completo) não depende da reimportação.
