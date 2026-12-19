# INC-05 — Challenger regional com integração do motor (LAB)

Escopo: confrontos, séries BO3 entre organizações IA, classificação esportiva (CMP-001 v0.2), confirmação em 28/01 e persistência. Não implementa o sistema estratégico definitivo.

- `lib/b3/standings.ts`: fixtures determinísticos (IDs persistentes, método do círculo), classificação (séries → confronto direto → mapas → rounds → % rounds; empate remanescente = posição compartilhada, sem sorteio), confirmação (Top 3 Masters, 4º–6º Rivals) e validação de integridade.
- `lib/b3/repertory.ts`: repertório PROVISÓRIO (`provisional-1`), substituível via `PlanProvider`; desacoplado da estrutura do campeonato.
- `lib/b3/series.ts`: BO3 na Doca V2 com o motor Beta 2 inalterado; seeds de sha256 do ID.
- Resultados são registros (placar por mapa, `engine`, `repertory`); nunca recalculados, permanecem após trocas de repertório. Save schema 11 (migração 10→11).
- "Simular rodada (provisório)": auxílio de teste que também simula a série do manager; a partida interativa é o INC-06.
- Medição (Chrome headless, sandbox): ~3–6 s por rodada de 6 séries. Android não medido.
