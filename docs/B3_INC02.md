# Beta 3.0 — Incremento 02: Montagem do Elenco (Mercado Fundador)

Autorizado pelo Game Director em 16/12/2026 (TTT-INC-02 v0.1, passos 0–5), somente na Beta 3.0 e no TTT LAB.

## Fluxo
Organização confirmada → Mercado fundador (02/01): 30 atletas livres → o manager escolhe exatamente 5 → revisão com comparação → confirmação → Central de Comando com o elenco titular.

## Decisões vigentes
- **Economia: modo livre.** Sem dinheiro, salário, folha ou orçamento. `lib/b3/economy.ts` reserva `economy.mode = 'free' | 'budget'`; `budget` fica para depois e hoje apenas recusa.
- **Catálogo provisório, não homologado** (`data/b3/catalog.json`, id `prov-1`), gerado por `scripts/b3-catalog.mjs` (determinístico): reaproveita 58 atletas compatíveis do b80d12e (1 com OVR 80 descartado) e gera 27. A interface o identifica como provisório. O catálogo oficial (P01.D02) o substitui trocando o arquivo; `validateCatalog` impõe as invariantes e `CATALOG.id` diferente do salvo causa reset informado.
- Oito atributos e OVR pela função existente `overall()` (`src/career.ts`). Seis funções preferenciais (Entry, Second Entry, Support, Anchor, Lurker, Main OP); IGL é responsabilidade adicional. Motor e Role Mastery intocados.
- Perfil do atleta (Mecânico, Tático, Estratégico, Comunicador, Competitivo, Versátil, Híbrido): rótulo descritivo candidato (TE-03A), sem efeito no jogo.

## Invariantes (testadas nas duas alternativas NIGHTFALL)
85 atletas únicos · 60 vinculados + 25 livres · após substituir a NIGHTFALL da conferência 55 + 30 · após contratar cinco 60 + 25 · cinco por função entre os 30 · nenhuma composição imposta.

## Persistência
Save schema 8: `data.market = {catalog, selection[], roster|null}`. Cada escolha é gravada (fila serializada com compare-and-set). A contratação grava o elenco e zera a seleção numa única transação. Saves do schema 7 ou de outro catálogo viram reset informado.

## Verificação
`npx tsc --noEmit`, `npm test` (inclui `test/b3-athletes.test.ts`) e `PLAYWRIGHT_MODULE=playwright node validation/b3/browser.mjs` (390 px e 1366 px; mercado, filtros, ordenação, seleção, recarga, revisão, confirmação, persistência).

## Fora de escopo
Reservas/Academy, liberações sazonais, renovação/rescisão, treino/estamina/evolução, salários e economia definitivos, calendário, competições, IA contratando.
