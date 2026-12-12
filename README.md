# recall.consulta.dev.br — API Nacional de Recall de Veículos

API aberta e gratuita de consulta a campanhas de recall de veículos de todo o Brasil, construída sobre o **Sistema de Acompanhamento de Recall da Fundação Procon-SP** (dados públicos desde 2002), com a base transformada em API: importação dos relatórios públicos, enriquecimento ao vivo pelo texto completo de cada campanha (padrões de chassi declarados pelas montadoras) e match conservador em 3 níveis. Respostas sempre com fonte, data da base e nível de confiança — nunca afirmando “sem recall”.

Landing com leitor de QR do CRLV-e (Consulta Autofill) em https://recall.consulta.dev.br · API em `/api/v1/recall/check`, `/api/v1/recall/stats` e `/api/v1/recall/sources`. Projeto completo e operação: [`docs/RECALL-PROJETO.md`](docs/RECALL-PROJETO.md).

Este repositório é o recorte open source do produto recall extraído do app `consulta.dev.br` (mesma disciplina do repositório do Consulta Autofill): aqui vivem a API, a landing, o importador do Procon-SP e o testador diário de conexões.

## Uso rápido

```bash
npm run recall:import:procon        # baixa os relatórios do Procon-SP e atualiza src/lib/recall-campaigns.json
npm run recall:test-connections     # sonda diária das fontes (Procon-SP + páginas oficiais)
npm test -- src/lib/recall.test.ts  # testes do match, importadores e parsers
```

## Licença

Apache-2.0 — veja [LICENSE](LICENSE). Os dados de campanhas pertencem às suas fontes públicas (Fundação Procon-SP); este código apenas os transforma em API, com atribuição obrigatória em toda resposta.
